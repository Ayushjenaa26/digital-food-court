// Phase 5 tests: restaurant order management, workflow rules, isolation, rejection + partial refund, sales figures.
// Needs the API running and a seeded DB. Removes the orders/payments/refunds it creates.  Usage: npm run test:phase5
const mongoose = require('mongoose');
const env = require('../config/env');
const Order = require('../models/Order');
const RestaurantOrder = require('../models/RestaurantOrder');
const Payment = require('../models/Payment');
const Refund = require('../models/Refund');
const User = require('../models/User');
const { aggregateStatus } = require('../services/restaurantOrder.service');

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
const key = () => 'p5-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
const rs = (p) => `Rs ${(p / 100).toFixed(2)}`;

async function main() {
  await mongoose.connect(env.mongoUri);
  const aliceUser = await User.findOne({ email: 'alice@foodcourt.local' });
  const [alice, spiceT, wokT, pizzaT, admin] = await Promise.all(['alice', 'spiceroute', 'dragonwok', 'pizzapiazza', 'admin'].map((n) => login(`${n}@foodcourt.local`)));
  const T = { 'Spice Route': spiceT, 'Dragon Wok': wokT, 'Pizza Piazza': pizzaT };
  const restaurants = (await call('GET', '/restaurants')).body.restaurants;
  const rid = Object.fromEntries(restaurants.map((r) => [r.name, r._id]));
  const firstItem = async (name) => (await call('GET', `/restaurants/${rid[name]}`)).body.menu.flatMap((c) => c.items).find((i) => i.isAvailable);
  const dish = { 'Spice Route': await firstItem('Spice Route'), 'Dragon Wok': await firstItem('Dragon Wok'), 'Pizza Piazza': await firstItem('Pizza Piazza') };

  // places a real order for Alice through the normal cart + checkout API
  async function order(names, qty = 1) {
    await call('DELETE', '/cart', { token: alice });
    for (const n of names) await call('POST', '/cart/items', { token: alice, body: { menuItemId: dish[n]._id, quantity: qty } });
    const r = await call('POST', '/checkout/pay', { token: alice, body: { idempotencyKey: key(), paymentMethod: 'CARD', simulateOutcome: 'SUCCESS' } });
    if (r.status !== 201) throw new Error('could not place order: ' + JSON.stringify(r.body));
    const kid = (n) => r.body.restaurantOrders.find((c) => c.restaurantName === n);
    return { parent: r.body.order, payment: r.body.payment, kid };
  }
  const status = (token, id, to, reason) => call('PATCH', `/my-restaurant/orders/${id}/status`, { token, body: { status: to, reason } });
  const parentStatus = async (id) => (await call('GET', `/orders/${id}`, { token: alice })).body.order.overallStatus;
  const cleanup = async () => {
    const os = await Order.find({ customerId: aliceUser._id }).distinct('_id');
    await Refund.deleteMany({ orderId: { $in: os } });
    await RestaurantOrder.deleteMany({ parentOrderId: { $in: os } });
    await require('../models/Notification').deleteMany({ 'data.orderId': { $in: os } });
    await Order.deleteMany({ _id: { $in: os } });
    await Payment.deleteMany({ userId: aliceUser._id });
    await call('DELETE', '/cart', { token: alice });
  };
  await cleanup();

  try {
    console.log('\n[1] Parent status aggregation (unit)');
    const c = (...st) => st.map((s) => ({ preparationStatus: s }));
    check('all pending -> PLACED', aggregateStatus(c('PENDING', 'PENDING')) === 'PLACED');
    check('one accepted -> PREPARING', aggregateStatus(c('ACCEPTED', 'PENDING')) === 'PREPARING');
    check('ready or cooking, none collected -> PREPARING (no combined-readiness state)', aggregateStatus(c('READY_FOR_PICKUP', 'PREPARING')) === 'PREPARING' && aggregateStatus(c('READY_FOR_PICKUP', 'READY_FOR_PICKUP')) === 'PREPARING');
    check('one completed, one still open -> PARTIALLY_COMPLETED', aggregateStatus(c('READY_FOR_PICKUP', 'COMPLETED')) === 'PARTIALLY_COMPLETED' && aggregateStatus(c('COMPLETED', 'PENDING')) === 'PARTIALLY_COMPLETED');
    check('all collected -> COMPLETED', aggregateStatus(c('COMPLETED', 'COMPLETED')) === 'COMPLETED');
    check('rejected ones are ignored while others continue', aggregateStatus(c('REJECTED', 'PREPARING')) === 'PREPARING');
    check('rest collected after a rejection -> COMPLETED', aggregateStatus(c('REJECTED', 'COMPLETED')) === 'COMPLETED');
    check('rejected + still open -> follows the open one', aggregateStatus(c('REJECTED', 'PENDING')) === 'PLACED');
    check('everything rejected -> CANCELLED', aggregateStatus(c('REJECTED', 'REJECTED')) === 'CANCELLED');

    console.log('\n[2] Placing a 3-restaurant order');
    const o1 = await order(['Spice Route', 'Dragon Wok', 'Pizza Piazza']);
    const [kS, kW, kP] = ['Spice Route', 'Dragon Wok', 'Pizza Piazza'].map((n) => o1.kid(n));
    check('3 child orders created, all PENDING', [kS, kW, kP].every((k) => k && k.preparationStatus === 'PENDING'));

    console.log('\n[3] Security: access control');
    is('anonymous cannot list orders', await call('GET', '/my-restaurant/orders'), 401);
    is('customer cannot list restaurant orders', await call('GET', '/my-restaurant/orders', { token: alice }), 403);
    is('admin has no restaurant -> 403', await call('GET', '/my-restaurant/orders', { token: admin }), 403);
    is('customer cannot change a status', await status(alice, kS._id, 'ACCEPTED'), 403);
    let r = await call('GET', '/my-restaurant/orders?group=new', { token: spiceT });
    is('Spice Route lists its new orders', r, 200);
    check('...sees exactly its own child order', r.body.orders.length === 1 && r.body.orders[0]._id === kS._id && r.body.orders[0].parentOrderNumber === o1.parent.orderNumber);
    r = await call('GET', '/my-restaurant/orders?group=new', { token: wokT });
    check('Dragon Wok sees only its own', r.body.orders.length === 1 && r.body.orders[0]._id === kW._id);
    r = await call('GET', `/my-restaurant/orders?group=new&restaurantId=${rid['Dragon Wok']}`, { token: spiceT });
    check('?restaurantId=<other> is ignored: still only Spice Route data', r.body.orders.length === 1 && r.body.orders[0]._id === kS._id);
    is("Spice Route cannot read Dragon Wok's order", await call('GET', `/my-restaurant/orders/${kW._id}`, { token: spiceT }), 404);
    is("Spice Route cannot read Pizza Piazza's order", await call('GET', `/my-restaurant/orders/${kP._id}`, { token: spiceT }), 404);
    is("Spice Route cannot accept Dragon Wok's order", await status(spiceT, kW._id, 'ACCEPTED'), 404);
    r = await call('PATCH', `/my-restaurant/orders/${kW._id}/status`, { token: spiceT, body: { status: 'ACCEPTED', restaurantId: rid['Dragon Wok'] } });
    is('...even when the body claims to be Dragon Wok', r, 404);
    is("Spice Route cannot reject Dragon Wok's order", await status(spiceT, kW._id, 'REJECTED', 'not mine to reject'), 404);
    const wokDb = await RestaurantOrder.findById(kW._id);
    check("Dragon Wok's order is untouched by all those attempts", wokDb.preparationStatus === 'PENDING' && wokDb.statusHistory.length === 1);
    is('unknown id -> 404', await call('GET', '/my-restaurant/orders/64b000000000000000000000', { token: spiceT }), 404);
    is('malformed id -> 400', await call('GET', '/my-restaurant/orders/xyz', { token: spiceT }), 400);
    is('bad group -> 400', await call('GET', '/my-restaurant/orders?group=everything', { token: spiceT }), 400);
    r = await call('GET', `/my-restaurant/orders/${kS._id}`, { token: spiceT });
    const dtl = r.body.order;
    check('order detail: child id, parent id, items, qty, subtotal, reference, created time', dtl.orderNumber === kS.orderNumber && dtl.parentOrderNumber === o1.parent.orderNumber && dtl.items.length === 1 && dtl.items[0].quantity === 1 && dtl.subtotal === kS.subtotal && dtl.pickupReference === o1.parent.orderNumber && dtl.pickupStatus === undefined && !!dtl.createdAt);
    check('restaurant sees customer first name only; no email/phone', dtl.customerFirstName === 'Alice' && !JSON.stringify(r.body).match(/@foodcourt|9000000|pickupCode|"customerId"/i));

    console.log('\n[4] Workflow: only valid transitions');
    is('PENDING -> PREPARING refused', await status(spiceT, kS._id, 'PREPARING'), 409);
    is('PENDING -> READY_FOR_PICKUP refused', await status(spiceT, kS._id, 'READY_FOR_PICKUP'), 409);
    is('PENDING -> COMPLETED refused', await status(spiceT, kS._id, 'COMPLETED'), 409);
    is('PENDING is not a target status', await status(spiceT, kS._id, 'PENDING'), 400);
    is('unknown status', await status(spiceT, kS._id, 'COOKED'), 400);
    is('missing status', await call('PATCH', `/my-restaurant/orders/${kS._id}/status`, { token: spiceT, body: {} }), 400);
    is('accept', r = await status(spiceT, kS._id, 'ACCEPTED'), 200);
    check('parent now PREPARING (one restaurant started)', r.body.overallStatus === 'PREPARING' && (await parentStatus(o1.parent._id)) === 'PREPARING');
    is('accept twice refused', await status(spiceT, kS._id, 'ACCEPTED'), 409);
    is('ACCEPTED -> READY_FOR_PICKUP (skipping PREPARING) refused', await status(spiceT, kS._id, 'READY_FOR_PICKUP'), 409);
    is('cannot reject after accepting', await status(spiceT, kS._id, 'REJECTED', 'changed my mind'), 409);
    is('start preparation', await status(spiceT, kS._id, 'PREPARING'), 200);
    is('mark ready', r = await status(spiceT, kS._id, 'READY_FOR_PICKUP'), 200);
    check('parent stays PREPARING while this restaurant is only ready', r.body.overallStatus === 'PREPARING' && r.body.status === 'READY_FOR_PICKUP');
    is('customer collected: complete', r = await status(spiceT, kS._id, 'COMPLETED'), 200);
    check('parent PARTIALLY_COMPLETED: one restaurant done, the others still open', r.body.overallStatus === 'PARTIALLY_COMPLETED');
    is('final state cannot move', await status(spiceT, kS._id, 'PREPARING'), 409);
    is('final state cannot be completed twice', await status(spiceT, kS._id, 'COMPLETED'), 409);
    const hist = (await RestaurantOrder.findById(kS._id)).statusHistory.map((h) => h.status).join('>');
    check('status history recorded in order', hist === 'PENDING>ACCEPTED>PREPARING>READY_FOR_PICKUP>COMPLETED', hist);

    console.log('\n[5] Rejection: partial refund, commission reversal, others keep going');
    is('reject without a reason refused', await call('PATCH', `/my-restaurant/orders/${kW._id}/status`, { token: wokT, body: { status: 'REJECTED' } }), 400);
    is('reject with a 1-char reason refused', await status(wokT, kW._id, 'REJECTED', 'x'), 400);
    is('reject with whitespace reason refused', await status(wokT, kW._id, 'REJECTED', '   '), 400);
    check('...nothing changed by the refused attempts', (await RestaurantOrder.findById(kW._id)).preparationStatus === 'PENDING' && (await Refund.countDocuments({ restaurantOrderId: kW._id })) === 0);
    is('Dragon Wok rejects with a reason', r = await status(wokT, kW._id, 'REJECTED', 'Out of noodles'), 200);
    const wok = await RestaurantOrder.findById(kW._id);
    const expRefund = wok.subtotal - wok.discountAmount + wok.taxAmount;
    check('child REJECTED with reason + time recorded', wok.preparationStatus === 'REJECTED' && wok.rejectionReason === 'Out of noodles' && !!wok.rejectedAt);
    check(`refund = food + tax of that restaurant (${rs(expRefund)}), fee kept`, r.body.refund.amount === expRefund && wok.refundedAmount === expRefund && r.body.refund.includesConvenienceFee === false, JSON.stringify(r.body.refund));
    const refund = await Refund.findOne({ restaurantOrderId: kW._id });
    check('Refund record: simulated, linked to payment + order + child', refund && refund.simulated && String(refund.paymentId) === o1.payment._id && String(refund.orderId) === o1.parent._id && refund.amount === expRefund && refund.reason === 'Out of noodles');
    const pay1 = await Payment.findById(o1.payment._id);
    check('payment -> PARTIALLY_REFUNDED with the refunded amount', pay1.status === 'PARTIALLY_REFUNDED' && pay1.refundedAmount === expRefund && pay1.amount === o1.payment.amount);
    check('commission + payable reversed on the rejected child', wok.commissionReversedAmount === wok.commissionAmount && wok.payableReversedAmount === wok.restaurantPayableAmount && wok.commissionAmount > 0);
    const pizza = await RestaurantOrder.findById(kP._id);
    check('Pizza Piazza order still active and untouched', pizza.preparationStatus === 'PENDING' && pizza.refundedAmount === 0 && pizza.commissionReversedAmount === 0);
    check('Spice Route order still completed', (await RestaurantOrder.findById(kS._id)).preparationStatus === 'COMPLETED');
    check('parent is NOT cancelled; it follows the remaining restaurants (Spice done, Pizza waiting)', r.body.overallStatus === 'PARTIALLY_COMPLETED' && (await parentStatus(o1.parent._id)) === 'PARTIALLY_COMPLETED', r.body.overallStatus);
    is('reject twice refused', await status(wokT, kW._id, 'REJECTED', 'again'), 409);
    is('cannot accept a rejected order', await status(wokT, kW._id, 'ACCEPTED'), 409);
    check('still exactly one refund for that child', (await Refund.countDocuments({ restaurantOrderId: kW._id })) === 1);
    r = await call('GET', `/orders/${o1.parent._id}`, { token: alice });
    const cw = r.body.restaurantOrders.find((x) => x.restaurantName === 'Dragon Wok');
    check('customer sees the rejection, reason and refund; no commission data', cw.preparationStatus === 'REJECTED' && cw.rejectionReason === 'Out of noodles' && cw.refundedAmount === expRefund && r.body.payment.status === 'PARTIALLY_REFUNDED' && !JSON.stringify(r.body).match(/commission|payable/i));

    console.log('\n[6] Every restaurant rejects -> full refund, order CANCELLED');
    const o2 = await order(['Dragon Wok', 'Pizza Piazza']);
    is('Dragon Wok rejects', r = await status(wokT, o2.kid('Dragon Wok')._id, 'REJECTED', 'Closing early'), 200);
    check('first rejection: parent keeps going on the other restaurant', r.body.overallStatus === 'PLACED' && r.body.refund.includesConvenienceFee === false);
    is('Pizza Piazza rejects too', r = await status(pizzaT, o2.kid('Pizza Piazza')._id, 'REJECTED', 'Oven broken'), 200);
    check('parent CANCELLED', r.body.overallStatus === 'CANCELLED' && (await parentStatus(o2.parent._id)) === 'CANCELLED');
    check('last refund includes the convenience fee', r.body.refund.includesConvenienceFee === true);
    const pay2 = await Payment.findById(o2.payment._id);
    check('payment REFUNDED in full (nothing left over)', pay2.status === 'REFUNDED' && pay2.refundedAmount === pay2.amount, `${pay2.refundedAmount}/${pay2.amount}`);
    check('refunds add up to the amount paid', (await Refund.find({ orderId: o2.parent._id })).reduce((s, x) => s + x.amount, 0) === pay2.amount);

    console.log('\n[7] Lists, history and sales figures');
    const o3 = await order(['Spice Route'], 2); // Spice Route: left PENDING
    const o4 = await order(['Spice Route']);
    await status(spiceT, o4.kid('Spice Route')._id, 'ACCEPTED');
    r = await call('GET', '/my-restaurant/orders?group=new', { token: spiceT });
    check('New section lists pending only', r.body.orders.every((x) => x.status === 'PENDING') && r.body.orders.length === 1 && r.body.orders[0]._id === o3.kid('Spice Route')._id);
    r = await call('GET', '/my-restaurant/orders?group=accepted', { token: spiceT });
    check('Accepted section', r.body.orders.length === 1 && r.body.orders[0].status === 'ACCEPTED');
    check('each section answers with counts for the tabs', JSON.stringify(Object.keys(r.body.counts)) === JSON.stringify(['new', 'accepted', 'preparing', 'ready', 'completed', 'rejected']) && r.body.counts.new === 1 && r.body.counts.accepted === 1 && r.body.counts.completed === 1);
    r = await call('GET', '/my-restaurant/orders?group=completed', { token: spiceT });
    check('Completed section', r.body.orders.length === 1 && r.body.orders[0]._id === kS._id);
    r = await call('GET', '/my-restaurant/orders?group=rejected', { token: wokT });
    check('Dragon Wok Rejected section (2 orders, reasons shown)', r.body.orders.length === 2 && r.body.orders.every((x) => x.rejectionReason));
    r = await call('GET', '/my-restaurant/orders?group=history&limit=1&page=1', { token: wokT });
    check('History is paginated (limit 1 of 2)', r.body.orders.length === 1 && r.body.total === 2 && r.body.pages === 2);

    r = await call('GET', '/my-restaurant/orders/summary', { token: spiceT });
    is('sales summary', r, 200);
    const sm = r.body.summary;
    const mine = await RestaurantOrder.find({ restaurantId: rid['Spice Route'] });
    const conf = mine.filter((x) => ['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'COMPLETED'].includes(x.preparationStatus));
    console.log(`       Spice Route: ${sm.totalOrders} orders, ${sm.acceptedOrders} accepted, ${sm.completedOrders} completed, sales ${rs(sm.totalSales)}, commission ${rs(sm.commissionDeducted)}, payable ${rs(sm.estimatedPayable)}`);
    check('counts: total 3 (1 pending, 1 accepted, 1 completed), 0 rejected', sm.totalOrders === 3 && sm.pendingOrders === 1 && sm.acceptedOrders === 2 && sm.completedOrders === 1 && sm.rejectedOrders === 0);
    check('sales = food value of accepted/completed orders (pending not counted)', sm.totalSales === conf.reduce((s, x) => s + x.subtotal - x.discountAmount, 0) && sm.totalSales > 0);
    check('commission deducted + estimated payable = sales', sm.commissionDeducted === conf.reduce((s, x) => s + x.commissionAmount, 0) && sm.estimatedPayable === conf.reduce((s, x) => s + x.restaurantPayableAmount, 0) && sm.commissionDeducted + sm.estimatedPayable === sm.totalSales);
    r = await call('GET', '/my-restaurant/orders/summary', { token: wokT });
    const sw = r.body.summary;
    check('Dragon Wok: 2 rejected, no sales, no commission, nothing payable', sw.totalOrders === 2 && sw.rejectedOrders === 2 && sw.totalSales === 0 && sw.commissionDeducted === 0 && sw.estimatedPayable === 0);
    check('Dragon Wok: refunds and reversed commission are reported', sw.refundedToCustomers > 0 && sw.commissionReversed > 0 && sw.rejectedSalesValue > 0, JSON.stringify(sw));
    r = await call('GET', '/my-restaurant/orders/summary', { token: pizzaT });
    check('Pizza Piazza has its own numbers (1 pending + 1 rejected)', r.body.summary.totalOrders === 2 && r.body.summary.rejectedOrders === 1 && r.body.summary.pendingOrders === 1);

    console.log('\n[8] Races');
    const o5 = await order(['Spice Route']);
    const id5 = o5.kid('Spice Route')._id;
    const burst = await Promise.all(Array.from({ length: 5 }, () => status(spiceT, id5, 'ACCEPTED')));
    console.log('       5 parallel accepts ->', burst.map((x) => x.status).join(' '));
    check('exactly one accept wins', burst.filter((x) => x.status === 200).length === 1 && burst.every((x) => [200, 409].includes(x.status)));
    check('history has a single ACCEPTED entry', (await RestaurantOrder.findById(id5)).statusHistory.filter((h) => h.status === 'ACCEPTED').length === 1);
    const o6 = await order(['Spice Route', 'Dragon Wok']);
    const [a6, b6] = [o6.kid('Spice Route')._id, o6.kid('Dragon Wok')._id];
    for (const [t, id] of [[spiceT, a6], [wokT, b6]]) { await status(t, id, 'ACCEPTED'); await status(t, id, 'PREPARING'); }
    const both = await Promise.all([status(spiceT, a6, 'READY_FOR_PICKUP'), status(wokT, b6, 'READY_FOR_PICKUP')]);
    check('two restaurants marking ready at the same moment both succeed', both.every((x) => x.status === 200), both.map((x) => x.status).join());
    check('no lost update: parent PREPARING and all 6 changes counted', (await parentStatus(o6.parent._id)) === 'PREPARING' && (await Order.findById(o6.parent._id)).statusRevision === 6);
    const rej = await Promise.all([status(spiceT, o3.kid('Spice Route')._id, 'REJECTED', 'busy'), status(spiceT, o3.kid('Spice Route')._id, 'REJECTED', 'busy')]);
    check('double reject refunds once', rej.filter((x) => x.status === 200).length === 1 && (await Refund.countDocuments({ restaurantOrderId: o3.kid('Spice Route')._id })) === 1);
  } finally {
    await cleanup();
    await mongoose.disconnect();
  }
  console.log(`\n${passed} passed, ${failures.length} failed`);
  if (failures.length) { console.log('Failures:\n - ' + failures.join('\n - ')); process.exit(1); }
}
main().catch((e) => { console.error(e); process.exit(1); });
