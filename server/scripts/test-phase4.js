// Phase 4 tests: checkout pricing, simulated payment, parent/child orders, idempotency.
// Needs the API running (default http://localhost:5000/api) and a seeded DB. Cleans up everything it creates.
// Usage: npm run test:phase4
const mongoose = require('mongoose');
const env = require('../config/env');
const Payment = require('../models/Payment');
const Order = require('../models/Order');
const RestaurantOrder = require('../models/RestaurantOrder');
const { calculatePricing, allocate } = require('../services/pricing.service');
const checkoutService = require('../services/checkout.service');

const API = process.env.API_URL || 'http://localhost:5000/api';
const PW = 'Password@123';
let passed = 0;
const failures = [];

async function call(method, path, { token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(API + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  let json = null;
  try { json = await res.json(); } catch { /* non-JSON */ }
  return { status: res.status, body: json };
}
const login = async (email) => (await call('POST', '/auth/login', { body: { email, password: PW } })).body.token;
function check(name, cond, extra) {
  if (cond) { passed++; console.log(`  ok   ${name}`); } else { failures.push(name); console.log(`  FAIL ${name}${extra ? '  -> ' + extra : ''}`); }
}
const is = (name, res, status) => check(name, res.status === status, `expected ${status}, got ${res.status} ${JSON.stringify(res.body)?.slice(0, 220)}`);
const key = () => 'test-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
const rs = (p) => `Rs ${(p / 100).toFixed(2)}`;

async function main() {
  await mongoose.connect(env.mongoUri);
  const created = { orders: [], payments: [], items: [] };
  const toRestore = [];
  const [alice, bob, admin, spiceT, wokT, pizzaT] = await Promise.all(
    ['alice', 'bob', 'admin', 'spiceroute', 'dragonwok', 'pizzapiazza'].map((n) => login(`${n}@foodcourt.local`)),
  );
  const owners = { 'Spice Route': spiceT, 'Dragon Wok': wokT, 'Pizza Piazza': pizzaT };
  const clear = (t) => call('DELETE', '/cart', { token: t });
  const pay = (token, over = {}) => call('POST', '/checkout/pay', { token, body: { idempotencyKey: key(), paymentMethod: 'CARD', simulateOutcome: 'SUCCESS', ...over } });
  await clear(alice); await clear(bob);

  try {
    console.log('\n[1] Pricing service (unit)');
    const g = (id, c, ...prices) => ({ restaurantId: id, restaurantName: id, commissionPercentage: c, items: prices.map((p) => ({ unitPrice: p, quantity: 1 })) });
    check('allocate shares sum exactly', allocate(100, [1, 1, 1]).reduce((a, b) => a + b) === 100 && allocate(7, [3, 3, 3]).reduce((a, b) => a + b) === 7);
    const cfg = { taxLabel: 'GST', taxRatePercent: 5, convenienceFeePaise: 1000, discountPercent: 10 };
    const p = calculatePricing([g('A', 10, 33333), g('B', 12.5, 33333), g('C', 0, 33334)], cfg);
    const sumParts = p.restaurants.reduce((s, r) => s + r.taxableAmount + r.tax, 0) + p.convenienceFee;
    check('discount shared across restaurants adds up exactly', p.discount === p.restaurants.reduce((s, r) => s + r.discount, 0), `${p.discount}`);
    check('grand total = taxable + tax + fee (rounding never drifts)', p.total === sumParts && Number.isInteger(p.total), `${p.total} vs ${sumParts}`);
    check('every amount is an integer', p.restaurants.every((r) => [r.subtotal, r.discount, r.tax, r.commissionAmount, r.restaurantPayableAmount].every(Number.isInteger)));
    check('payable + commission = taxable', p.restaurants.every((r) => r.restaurantPayableAmount + r.commissionAmount === r.taxableAmount));
    check('rates come from config (0% tax, no fee)', calculatePricing([g('A', 10, 10000)], { taxRatePercent: 0, convenienceFeePaise: 0, discountPercent: 0 }).total === 10000);
    check('no fee on an empty checkout', calculatePricing([], cfg).total === 0);
    let threw = false; try { calculatePricing([{ items: [{ unitPrice: 10.5, quantity: 1 }] }], cfg); } catch { threw = true; }
    check('non-integer paise rejected', threw);

    console.log('\n[2] Access and empty cart');
    is('anonymous cannot preview checkout', await call('GET', '/checkout'), 401);
    is('anonymous cannot pay', await call('POST', '/checkout/pay', { body: {} }), 401);
    is('restaurant user cannot checkout', await call('GET', '/checkout', { token: spiceT }), 403);
    is('empty cart cannot be previewed', await call('GET', '/checkout', { token: alice }), 400);
    const payBefore = await Payment.countDocuments({ userId: (await call('GET', '/auth/me', { token: alice })).body.user._id });
    is('empty cart cannot be paid', await pay(alice), 400);
    check('no payment row for an empty cart', (await Payment.countDocuments({ userId: (await call('GET', '/auth/me', { token: alice })).body.user._id })) === payBefore);

    console.log('\n[3] Test scenario setup: A = Rs 200, B = Rs 250, C = Rs 100 with different commissions');
    const adminList = (await call('GET', '/admin/restaurants', { token: admin })).body.restaurants;
    const plan = [['Spice Route', 20000, 10], ['Dragon Wok', 25000, 15], ['Pizza Piazza', 10000, 20]];
    const ids = {};
    for (const [name, price, pct] of plan) {
      const r = adminList.find((x) => x.name === name);
      ids[name] = r._id;
      toRestore.push([r._id, r.commissionPercentage]);
      is(`${name}: commission set to ${pct}%`, await call('PATCH', `/admin/restaurants/${r._id}/commission`, { token: admin, body: { commissionPercentage: pct } }), 200);
      const cat = (await call('GET', '/my-restaurant/menu', { token: owners[name] })).body.menu[0];
      const it = await call('POST', '/my-restaurant/items', { token: owners[name], body: { categoryId: cat._id, name: `ZZ Test Dish ${name}`, description: 'phase 4 test', price, isVegetarian: true, preparationTime: 5 } });
      is(`${name}: test dish at ${rs(price)}`, it, 201);
      created.items.push([name, it.body.item._id]);
      is(`add ${name} dish to Alice's cart`, await call('POST', '/cart/items', { token: alice, body: { menuItemId: it.body.item._id } }), 201);
    }

    console.log('\n[4] Checkout preview (server-priced)');
    let r = await call('GET', '/checkout', { token: alice });
    is('preview', r, 200);
    const pv = r.body;
    check('customer details present', pv.customer.email === 'alice@foodcourt.local' && !!pv.customer.name);
    check('3 restaurant groups with the right subtotals', pv.pricing.restaurants.length === 3 && [20000, 25000, 10000].every((v, i) => pv.pricing.restaurants[i].subtotal === v));
    const rate = pv.pricing.rates.taxRatePercent, fee = pv.pricing.convenienceFee;
    const expTax = [20000, 25000, 10000].map((v) => Math.round((v * Math.round(rate * 100)) / 10000));
    check(`tax is ${rate}% per restaurant`, pv.pricing.restaurants.every((x, i) => x.tax === expTax[i]), JSON.stringify(pv.pricing.restaurants.map((x) => x.tax)));
    check('convenience fee applied once', fee > 0 && pv.pricing.convenienceFee === fee);
    const expTotal = 55000 + expTax.reduce((a, b) => a + b) + fee;
    check('final payable = subtotals + tax + fee', pv.pricing.total === expTotal, `${pv.pricing.total} vs ${expTotal}`);
    check('commission/payable are NOT exposed to the customer', !JSON.stringify(pv).match(/commission|restaurantPayable/i));
    check('simulation flagged on', pv.simulation.enabled === true);

    console.log('\n[5] Request validation (no payment must be created)');
    const nPay = await Payment.countDocuments();
    is('missing idempotency key', await call('POST', '/checkout/pay', { token: alice, body: { paymentMethod: 'CARD' } }), 400);
    is('short idempotency key', await pay(alice, { idempotencyKey: 'abc' }), 400);
    is('unknown payment method', await pay(alice, { paymentMethod: 'BITCOIN' }), 400);
    is('bad simulateOutcome', await pay(alice, { simulateOutcome: 'MAYBE' }), 400);
    is('client-supplied amount is not a thing (ignored)', r = await pay(alice, { simulateOutcome: 'FAILED', amount: 1, total: 1 }), 402);
    created.payments.push(r.body.payment._id);
    check('only the one failed attempt created a payment', (await Payment.countDocuments()) === nPay + 1);

    console.log('\n[6] Failed payment');
    const nOrders = await Order.countDocuments(), nChildren = await RestaurantOrder.countDocuments();
    const failKey = key();
    r = await pay(alice, { idempotencyKey: failKey, simulateOutcome: 'FAILED', paymentMethod: 'UPI' });
    is('failed payment -> 402', r, 402);
    created.payments.push(r.body.payment._id);
    check('payment FAILED with a transaction id and the server-side amount', r.body.payment.status === 'FAILED' && /^SIM-/.test(r.body.payment.transactionId) && r.body.payment.amount === expTotal, JSON.stringify(r.body.payment));
    check('no order or child order created', (await Order.countDocuments()) === nOrders && (await RestaurantOrder.countDocuments()) === nChildren);
    check('cart untouched after failure', (await call('GET', '/cart', { token: alice })).body.cart.groups.length === 3);
    r = await pay(alice, { idempotencyKey: failKey, simulateOutcome: 'SUCCESS', paymentMethod: 'UPI' });
    is('replaying a failed key returns the same failure (cannot flip it to success)', r, 402);
    check('...flagged as duplicate', r.body.duplicate === true);
    check('still no order', (await Order.countDocuments()) === nOrders);

    console.log('\n[7] Successful payment -> one parent, three children');
    const payKey = key();
    r = await pay(alice, { idempotencyKey: payKey, paymentMethod: 'CARD' });
    is('successful payment -> 201', r, 201);
    const ok = r.body;
    created.payments.push(ok.payment._id); created.orders.push(ok.order._id);
    check('payment SUCCESS, amount = preview total, linked to the order', ok.payment.status === 'SUCCESS' && ok.payment.amount === expTotal && ok.payment.orderId === ok.order._id);
    check('parent order total = amount paid', ok.order.totalAmount === expTotal);
    check('3 restaurant orders returned', ok.restaurantOrders.length === 3);
    check('no pickup code or central-pickup data in the order', ok.order.pickupCode === undefined && !JSON.stringify(ok).includes('pickupStatus'));
    check('order numbers: parent DFC-xxxxxxxx, children -1/-2/-3', /^DFC-[A-Z0-9]{8}$/.test(ok.order.orderNumber) && ok.restaurantOrders.every((c, i) => c.orderNumber === `${ok.order.orderNumber}-${i + 1}`));
    check('customer response hides commission', !JSON.stringify(ok).match(/commission|restaurantPayable/i));
    check('exactly one new parent and three new children', (await Order.countDocuments()) === nOrders + 1 && (await RestaurantOrder.countDocuments()) === nChildren + 3);

    const parent = await Order.findById(ok.order._id);
    const kids = await RestaurantOrder.find({ parentOrderId: parent._id });
    const dbPay = await Payment.findById(ok.payment._id);
    check('DB: payment.orderId <-> order.paymentId', String(dbPay.orderId) === String(parent._id) && String(parent.paymentId) === String(dbPay._id));
    check('DB: parent lists exactly its children', parent.restaurantOrderIds.length === 3 && kids.every((k) => parent.restaurantOrderIds.some((id) => String(id) === String(k._id))));
    console.log('       restaurant        subtotal  comm%   commission   payable');
    for (const [name, price, pct] of plan) {
      const k = kids.find((x) => String(x.restaurantId) === ids[name]);
      const expComm = Math.round(price * pct / 100);
      console.log(`       ${name.padEnd(14)} ${rs(k.subtotal).padStart(10)} ${String(k.commissionPercentageSnapshot).padStart(6)} ${rs(k.commissionAmount).padStart(12)} ${rs(k.restaurantPayableAmount).padStart(9)}`);
      check(`${name}: subtotal ${rs(price)}`, k.subtotal === price);
      check(`${name}: commission ${pct}% = ${rs(expComm)}`, k.commissionPercentageSnapshot === pct && k.commissionAmount === expComm);
      check(`${name}: payable = ${rs(price - expComm)}`, k.restaurantPayableAmount === price - expComm);
      check(`${name}: item snapshot + initial statuses`, k.items.length === 1 && k.items[0].name === `ZZ Test Dish ${name}` && k.items[0].unitPrice === price && k.items[0].quantity === 1 && k.preparationStatus === 'PENDING' && k.restaurantNameSnapshot === name);
    }
    check('payables + commissions + tax + fee = total paid', kids.reduce((s, k) => s + k.restaurantPayableAmount + k.commissionAmount + k.taxAmount, 0) + parent.pricing.convenienceFee === parent.totalAmount);
    check('cart cleared after order', (await call('GET', '/cart', { token: alice })).body.cart.groups.length === 0);

    console.log('\n[8] Snapshots survive later menu changes');
    is('owner raises price afterwards', await call('PUT', `/my-restaurant/items/${created.items[0][1]}`, { token: owners['Spice Route'], body: { price: 99900 } }), 200);
    r = await call('GET', `/orders/${ok.order._id}`, { token: alice });
    check('placed order still shows the old price', r.body.restaurantOrders.find((c) => c.restaurantName === 'Spice Route').items[0].unitPrice === 20000);
    await call('PUT', `/my-restaurant/items/${created.items[0][1]}`, { token: owners['Spice Route'], body: { price: 20000 } });

    console.log('\n[9] Duplicate checkout requests');
    r = await pay(alice, { idempotencyKey: payKey, paymentMethod: 'CARD' });
    is('same key again -> 200 replay', r, 200);
    check('...same order and payment, flagged duplicate', r.body.duplicate === true && r.body.order._id === ok.order._id && r.body.payment._id === ok.payment._id);
    check('no extra order, child or payment created', (await Order.countDocuments()) === nOrders + 1 && (await RestaurantOrder.countDocuments()) === nChildren + 3 && (await Payment.countDocuments({ transactionId: ok.payment.transactionId })) === 1);
    is('new key on the now-empty cart -> 400', await pay(alice), 400);

    // refill Bob's cart for the concurrency tests
    const bobAdd = () => call('POST', '/cart/items', { token: bob, body: { menuItemId: created.items[1][1], quantity: 2 } });
    is("fill Bob's cart", await bobAdd(), 201);
    const before = await Order.countDocuments();
    const sameKey = key();
    const burst = await Promise.all(Array.from({ length: 6 }, () => pay(bob, { idempotencyKey: sameKey })));
    console.log('       6 parallel requests, same key ->', burst.map((x) => x.status).join(' '));
    check('same key x6: exactly one order created', (await Order.countDocuments()) === before + 1);
    check('same key x6: every response is a success or a "still processing" 409', burst.every((x) => [200, 201, 409].includes(x.status)) && burst.filter((x) => x.status === 201).length === 1);
    burst.filter((x) => x.body.order).forEach((x) => created.orders.push(x.body.order._id));

    is("refill Bob's cart", await bobAdd(), 201);
    const before2 = await Order.countDocuments();
    const burst2 = await Promise.all(Array.from({ length: 6 }, () => pay(bob)));
    console.log('       6 parallel requests, different keys ->', burst2.map((x) => x.status).join(' '));
    check('different keys x6: exactly one order', (await Order.countDocuments()) === before2 + 1);
    check('different keys x6: exactly one successful payment, nobody charged-then-refunded', burst2.filter((x) => x.status === 201).length === 1 && burst2.every((x) => x.body.payment?.status !== 'REFUNDED'));
    check('different keys x6: no 500s', burst2.every((x) => x.status < 500) && burst.every((x) => x.status < 500), burst2.map((x) => x.status).join(','));
    check('every SUCCESS payment has an order (nobody charged for nothing)', (await Payment.countDocuments({ status: 'SUCCESS', orderId: null })) === 0);
    burst2.filter((x) => x.body.order).forEach((x) => created.orders.push(x.body.order._id));

    console.log('\n[10] Item becomes unavailable before payment');
    is('add Dragon Wok dish', await call('POST', '/cart/items', { token: alice, body: { menuItemId: created.items[1][1] } }), 201);
    is('owner marks it unavailable', await call('PATCH', `/my-restaurant/items/${created.items[1][1]}/availability`, { token: wokT, body: { isAvailable: false } }), 200);
    const nPay2 = await Payment.countDocuments();
    r = await pay(alice);
    is('checkout refused with 409', r, 409);
    check('reason listed, no payment created, cart kept', Array.isArray(r.body.errors) && (await Payment.countDocuments()) === nPay2 && (await call('GET', '/cart', { token: alice })).body.cart.groups.length === 1);
    is('preview also refuses', await call('GET', '/checkout', { token: alice }), 409);
    await call('PATCH', `/my-restaurant/items/${created.items[1][1]}/availability`, { token: wokT, body: { isAvailable: true } });
    await clear(alice);

    console.log('\n[11] Reading orders and payments');
    r = await call('GET', `/orders/${ok.order._id}`, { token: alice });
    is('customer reads own order', r, 200);
    check('order view has items per restaurant, payment status and collection location', r.body.restaurantOrders.length === 3 && r.body.payment.status === 'SUCCESS' && r.body.restaurantOrders.every((k) => typeof k.restaurantLocation === 'string'));
    is("Bob cannot read Alice's order", await call('GET', `/orders/${ok.order._id}`, { token: bob }), 404);
    is("Bob cannot read Alice's payment", await call('GET', `/payments/${ok.payment._id}`, { token: bob }), 404);
    is('Alice reads her payment', await call('GET', `/payments/${ok.payment._id}`, { token: alice }), 200);
    is('bad order id', await call('GET', '/orders/xyz', { token: alice }), 400);
    is('restaurant user cannot read orders here', await call('GET', `/orders/${ok.order._id}`, { token: spiceT }), 403);

    console.log('\n[12] Payment succeeded but the order cannot be placed -> rolled back and refunded');
    const aliceId = (await call('GET', '/auth/me', { token: alice })).body.user._id;
    is('Alice adds a dish', await call('POST', '/cart/items', { token: alice, body: { menuItemId: created.items[2][1] } }), 201);
    const stuck = await Payment.create({ userId: aliceId, amount: 1234, paymentMethod: 'CARD', transactionId: 'SIM-TEST-' + Date.now(), status: 'SUCCESS', idempotencyKey: key() });
    created.payments.push(stuck._id);
    const nOrders2 = await Order.countDocuments();
    let err; try { await checkoutService.completeOrder(stuck._id); } catch (e) { err = e; }
    check('order placement refused (amount no longer matches the cart)', err && err.statusCode === 409, err && err.message);
    const after = await Payment.findById(stuck._id);
    check('payment automatically REFUNDED in full with a reason', after.status === 'REFUNDED' && after.refundedAmount === 1234 && /Refunded/.test(after.failureReason), JSON.stringify(after));
    check('transaction rolled back: no order, cart still has the dish', (await Order.countDocuments()) === nOrders2 && (await call('GET', '/cart', { token: alice })).body.cart.groups.length === 1);
    await clear(alice);
  } finally {
    // ---- cleanup: leave the database as we found it ----
    await clear(alice); await clear(bob);
    const testKids = await RestaurantOrder.find({ 'items.name': /^ZZ Test Dish/ }).distinct('parentOrderId');
    const orderIds = [...new Set([...created.orders, ...testKids].map(String))];
    const paymentIds = await Payment.find({ $or: [{ _id: { $in: created.payments } }, { orderId: { $in: orderIds } }] }).distinct('_id');
    await RestaurantOrder.deleteMany({ parentOrderId: { $in: orderIds } });
    await require('../models/Notification').deleteMany({ 'data.orderId': { $in: orderIds } });
    await Order.deleteMany({ _id: { $in: orderIds } });
    await Payment.deleteMany({ $or: [{ _id: { $in: paymentIds } }, { idempotencyKey: /^test-/ }] }); // also payments stopped by the race guard
    for (const [name, id] of created.items) await call('DELETE', `/my-restaurant/items/${id}`, { token: owners[name] });
    for (const [id, pct] of toRestore) await call('PATCH', `/admin/restaurants/${id}/commission`, { token: admin, body: { commissionPercentage: pct } });
    await mongoose.disconnect();
  }
  console.log(`\n${passed} passed, ${failures.length} failed`);
  if (failures.length) { console.log('Failures:\n - ' + failures.join('\n - ')); process.exit(1); }
}
main().catch((e) => { console.error(e); process.exit(1); });
