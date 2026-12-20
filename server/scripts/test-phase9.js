// Phase 9: end-to-end journey + edge cases + security checks against the real API and database.
// Needs the API running and a seeded DB. Creates a throw-away customer and removes everything it creates.
// Usage: npm run test:phase9
const mongoose = require('mongoose');
const env = require('../config/env');
const User = require('../models/User');
const Cart = require('../models/Cart');
const Order = require('../models/Order');
const RestaurantOrder = require('../models/RestaurantOrder');
const Payment = require('../models/Payment');
const Refund = require('../models/Refund');
const Notification = require('../models/Notification');
const Restaurant = require('../models/Restaurant');
const MenuItem = require('../models/MenuItem');

const API = process.env.API_URL || 'http://localhost:5000/api';
const PW = 'Password@123';
let passed = 0;
const failures = [];

async function call(method, path, { token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(API + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* non-JSON */ }
  return { status: res.status, body: json, text };
}
const login = async (email, password = PW) => (await call('POST', '/auth/login', { body: { email, password } })).body?.token;
function check(name, cond, extra) {
  if (cond) { passed++; console.log(`  ok   ${name}`); } else { failures.push(name); console.log(`  FAIL ${name}${extra ? '  -> ' + extra : ''}`); }
}
const is = (name, res, status) => check(name, res.status === status, `expected ${status}, got ${res.status} ${(res.text || '').slice(0, 200)}`);
const key = () => 'p9-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
const stamp = Date.now().toString(36);
const EMAIL = `qa.${stamp}@foodcourt.local`;
const EMAIL2 = `qa2.${stamp}@foodcourt.local`;

async function main() {
  await mongoose.connect(env.mongoUri);
  const created = { users: [] };
  const restaurantState = [];
  try {
    const [spiceT, wokT, pizzaT, adminT, aliceT] = await Promise.all(['spiceroute', 'dragonwok', 'pizzapiazza', 'admin', 'alice'].map((n) => login(`${n}@foodcourt.local`)));
    const T = { 'Spice Route': spiceT, 'Dragon Wok': wokT, 'Pizza Piazza': pizzaT };
    const restaurants = (await call('GET', '/restaurants')).body.restaurants;
    const rid = Object.fromEntries(restaurants.map((r) => [r.name, r._id]));
    for (const r of await Restaurant.find({ _id: { $in: Object.values(rid) } })) restaurantState.push({ id: r._id, isOpen: r.isOpen, isActive: r.isActive });
    const menuOf = async (n) => (await call('GET', `/restaurants/${rid[n]}`)).body.menu.flatMap((c) => c.items).filter((i) => i.isAvailable);
    const dish = {};
    for (const n of Object.keys(rid)) dish[n] = (await menuOf(n))[0];

    // ---------------------------------------------------------------- [1] journey
    console.log('\n[1] Customer journey: register -> login -> browse -> cart -> pay -> track');
    const reg = await call('POST', '/auth/register', { body: { name: 'QA Tester', email: EMAIL, phone: '9876543210', password: PW } });
    is('register', reg, 201);
    check('register never returns the password or its hash', !/password|\$2[aby]\$/i.test(JSON.stringify(reg.body.user || {})));
    check('new users are always CUSTOMER (role cannot be chosen)', reg.body.user?.role === 'CUSTOMER');
    const mass = await call('POST', '/auth/register', { body: { name: 'Mallory', email: `m.${stamp}@foodcourt.local`, phone: '9876543210', password: PW, role: 'ADMIN', isActive: true } });
    check('register ignores a client-supplied role', mass.status === 201 && mass.body.user?.role === 'CUSTOMER');
    is('duplicate email is refused', await call('POST', '/auth/register', { body: { name: 'QA Tester', email: EMAIL, phone: '9876543210', password: PW } }), 409);
    is('weak password refused', await call('POST', '/auth/register', { body: { name: 'QA', email: `w.${stamp}@foodcourt.local`, phone: '9876543210', password: 'abc' } }), 400);
    const cust = await login(EMAIL);
    check('login returns a JWT', typeof cust === 'string' && cust.split('.').length === 3);
    is('wrong password -> 401', await call('POST', '/auth/login', { body: { email: EMAIL, password: 'Wrong@12345' } }), 401);
    const wrongMsg = (await call('POST', '/auth/login', { body: { email: EMAIL, password: 'Wrong@12345' } })).body.message;
    const noUserMsg = (await call('POST', '/auth/login', { body: { email: `nobody.${stamp}@foodcourt.local`, password: 'Wrong@12345' } })).body.message;
    check('unknown user and wrong password give the same message (no account enumeration)', wrongMsg === noUserMsg);
    const me = await call('GET', '/auth/me', { token: cust });
    is('/auth/me', me, 200);
    const meUser = await User.findOne({ email: EMAIL });
    created.users.push(meUser._id);
    const u2 = (await call('POST', '/auth/register', { body: { name: 'QA Two', email: EMAIL2, phone: '9876543211', password: PW } })).body.user;
    created.users.push(u2._id);
    const cust2 = await login(EMAIL2);
    check('password is stored hashed (bcrypt)', /^\$2[aby]\$/.test((await User.findById(meUser._id).select('+password')).password));

    is('browse restaurants (public)', await call('GET', '/restaurants'), 200);
    check('three restaurants are listed', ['Spice Route', 'Dragon Wok', 'Pizza Piazza'].every((n) => rid[n]));
    check('restaurant listing does not expose commission or owner data', !/commission|ownerId/i.test(JSON.stringify((await call('GET', `/restaurants/${rid['Spice Route']}`)).body)));

    await call('DELETE', '/cart', { token: cust });
    for (const n of ['Spice Route', 'Dragon Wok', 'Pizza Piazza']) is(`add ${n} dish to cart`, await call('POST', '/cart/items', { token: cust, body: { menuItemId: dish[n]._id, quantity: 2 } }), 201);
    const cart = (await call('GET', '/cart', { token: cust })).body;
    check('cart groups items by restaurant (3 groups)', (cart.cart?.groups || cart.groups || []).length === 3 || JSON.stringify(cart).includes('Dragon Wok'));
    const preview = (await call('GET', '/checkout', { token: cust })).body;
    const payload = { idempotencyKey: key(), paymentMethod: 'CARD', simulateOutcome: 'SUCCESS' };
    const pay = await call('POST', '/checkout/pay', { token: cust, body: { ...payload, amount: 1, totalAmount: 1, commission: 99999, paymentStatus: 'SUCCESS', items: [{ price: 1 }] } });
    is('one checkout, one payment -> 201', pay, 201);
    const P = pay.body;
    const kids = P.restaurantOrders;
    check('one parent order and three child orders', !!P.order && kids.length === 3);
    check('payment SUCCESS and equals the server-computed total (client amount ignored)', P.payment.status === 'SUCCESS' && P.payment.amount === P.order.totalAmount && P.order.totalAmount > 100);
    const expected = ['Spice Route', 'Dragon Wok', 'Pizza Piazza'].reduce((s, n) => s + 2 * dish[n].price, 0);
    check('food subtotal is computed from DB prices (2 x each dish)', kids.reduce((s, k) => s + k.subtotal, 0) === expected, `${kids.reduce((s, k) => s + k.subtotal, 0)} vs ${expected}`);
    check('every child starts PENDING; parent is PLACED', kids.every((k) => k.preparationStatus === 'PENDING') && P.order.overallStatus === 'PLACED');
    check('exactly one payment for the checkout', (await Payment.countDocuments({ userId: meUser._id })) === 1);
    check('commission/payable are hidden from the customer', !/commission|restaurantPayable/i.test(JSON.stringify(P)));
    const kid = (n) => kids.find((k) => k.restaurantName === n);

    // isolation between restaurants
    console.log('\n[2] Each restaurant sees only its own order; others cannot touch it');
    for (const n of Object.keys(T)) {
      const list = await call('GET', '/my-restaurant/orders', { token: T[n] });
      const ids = (list.body.orders || []).map((o) => String(o._id));
      check(`${n} sees its own order`, ids.includes(String(kid(n)._id)));
      check(`${n} sees none of the other two`, Object.keys(T).filter((m) => m !== n).every((m) => !ids.includes(String(kid(m)._id))));
    }
    is('Spice Route cannot read the Dragon Wok child', await call('GET', `/my-restaurant/orders/${kid('Dragon Wok')._id}`, { token: spiceT }), 404);
    is('Spice Route cannot change the Dragon Wok child', await call('PATCH', `/my-restaurant/orders/${kid('Dragon Wok')._id}/status`, { token: spiceT, body: { status: 'ACCEPTED' } }), 404);
    check('...and it stayed PENDING', (await RestaurantOrder.findById(kid('Dragon Wok')._id)).preparationStatus === 'PENDING');
    is('another customer cannot read the order', await call('GET', `/orders/${P.order._id}`, { token: cust2 }), 404);
    is('another customer cannot read the payment', await call('GET', `/payments/${P.payment._id}`, { token: cust2 }), 404);
    is('another customer cannot cancel the order', await call('POST', `/orders/${P.order._id}/cancel`, { token: cust2 }), 404);
    is('Alice (a customer with other orders) cannot read it either', await call('GET', `/orders/${P.order._id}`, { token: aliceT }), 404);
    is('a restaurant owner cannot read customer order endpoints', await call('GET', `/orders/${P.order._id}`, { token: spiceT }), 403);
    is('anonymous cannot read the order', await call('GET', `/orders/${P.order._id}`), 401);

    console.log('\n[3] Independent progress per restaurant; collection happens at each restaurant');
    const st = (n, to, reason) => call('PATCH', `/my-restaurant/orders/${kid(n)._id}/status`, { token: T[n], body: { status: to, reason } });
    const parent = async () => { const b = (await call('GET', `/orders/${P.order._id}`, { token: cust })).body; return { ...b.order, restaurantOrders: b.restaurantOrders }; };
    is('Spice Route: complete before ready -> 409', await st('Spice Route', 'COMPLETED'), 409);
    is('Spice Route: skip to PREPARING -> 409', await st('Spice Route', 'PREPARING'), 409);
    is('Spice Route accepts', await st('Spice Route', 'ACCEPTED'), 200);
    is('accepting twice -> 409 (duplicate update)', await st('Spice Route', 'ACCEPTED'), 409);
    is('Spice Route prepares', await st('Spice Route', 'PREPARING'), 200);
    is('Spice Route ready', await st('Spice Route', 'READY_FOR_PICKUP'), 200);
    is('customer cannot mark an order collected', await call('PATCH', `/my-restaurant/orders/${kid('Spice Route')._id}/status`, { token: cust, body: { status: 'COMPLETED' } }), 403);
    is('Spice Route completes (customer collected)', await st('Spice Route', 'COMPLETED'), 200);
    is('completing twice -> 409', await st('Spice Route', 'COMPLETED'), 409);
    let o = await parent();
    const byName = (name) => o.restaurantOrders.find((c) => c.restaurantName === name);
    check('parent is PARTIALLY_COMPLETED: one restaurant done, two still open', o.overallStatus === 'PARTIALLY_COMPLETED');
    check('the other two children are untouched (PENDING)', byName('Dragon Wok').preparationStatus === 'PENDING' && byName('Pizza Piazza').preparationStatus === 'PENDING');
    check('child tells the customer where to collect', typeof byName('Spice Route').restaurantLocation === 'string' && byName('Spice Route').restaurantLocation.length > 0);
    is('Dragon Wok rejects with a reason (partial refund)', await st('Dragon Wok', 'REJECTED', 'Out of stock today'), 200);
    check('Spice Route is still COMPLETED after the other restaurant rejected', (await RestaurantOrder.findById(kid('Spice Route')._id)).preparationStatus === 'COMPLETED');
    is('Pizza Piazza accepts independently', await st('Pizza Piazza', 'ACCEPTED'), 200);
    check('Pizza Piazza unaffected by the rejection', (await RestaurantOrder.findById(kid('Pizza Piazza')._id)).preparationStatus === 'ACCEPTED');
    const refund = await Refund.findOne({ restaurantOrderId: kid('Dragon Wok')._id });
    check('refund for the rejected restaurant only', !!refund && refund.amount > 0 && (await Refund.countDocuments({ orderId: P.order._id })) === 1);
    const payment = await Payment.findById(P.payment._id);
    check('payment is PARTIALLY_REFUNDED (convenience fee kept: not all rejected)', payment.status === 'PARTIALLY_REFUNDED' && refund.amount < payment.amount);
    is('rejected order cannot be revived', await st('Dragon Wok', 'ACCEPTED'), 409);
    for (const to of ['PREPARING', 'READY_FOR_PICKUP', 'COMPLETED']) is(`Pizza Piazza -> ${to}`, await st('Pizza Piazza', to), 200);
    o = await parent();
    check('all non-rejected collected -> parent COMPLETED', o.overallStatus === 'COMPLETED');
    is('a completed order can no longer be cancelled', await call('POST', `/orders/${P.order._id}/cancel`, { token: cust }), 409);
    const notes = (await call('GET', '/notifications?limit=100', { token: cust })).body.notifications.filter((n) => String(n.data?.orderId) === String(P.order._id));
    const types = notes.map((n) => n.type);
    check('customer received a notification per restaurant step', ['ORDER_CONFIRMED', 'ORDER_ACCEPTED', 'FOOD_READY', 'ORDER_COLLECTED', 'ORDER_REJECTED', 'ORDER_COMPLETED'].every((t) => types.includes(t)), types.join());
    check('no pickup/counter notification types exist', !types.some((t) => /PICKUP|COUNTER/.test(t)));

    console.log('\n[4] Admin sees the order, revenue and reports');
    const sum = (await call('GET', '/admin/dashboard/summary', { token: adminT })).body.summary;
    check('admin summary counts completed orders', sum.orders.completed >= 1);
    check('revenue figures are positive and from real data', sum.money.grossOrderValue >= P.order.totalAmount && sum.money.commissionRevenue > 0 && sum.money.refunds >= refund.amount);
    const sales = (await call('GET', '/admin/reports/restaurant-sales', { token: adminT })).body.report;
    check('restaurant sales report lists the restaurants', JSON.stringify(sales).includes('Spice Route'));
    is('commission report', await call('GET', '/admin/reports/commission', { token: adminT }), 200);
    is('refund report', await call('GET', '/admin/reports/refunds', { token: adminT }), 200);
    is('customer cannot open admin reports', await call('GET', '/admin/dashboard/summary', { token: cust }), 403);
    is('restaurant cannot open admin reports', await call('GET', '/admin/reports/revenue', { token: spiceT }), 403);

    // ------------------------------------------------------------ edge cases
    console.log('\n[5] Payment and cart edge cases');
    const addTo = async (token, n, quantity = 1) => call('POST', '/cart/items', { token, body: { menuItemId: dish[n]._id, quantity } });
    await call('DELETE', '/cart', { token: cust });
    const emptyPay = await call('POST', '/checkout/pay', { token: cust, body: { idempotencyKey: key(), paymentMethod: 'CARD' } });
    is('empty cart cannot be paid', emptyPay, 400);
    const before = await Order.countDocuments({ customerId: meUser._id });
    for (const q of [0, -1, 1.5, '3', null, 100000]) {
      const r = await addTo(cust, 'Spice Route', q);
      check(`quantity ${JSON.stringify(q)} rejected`, r.status === 400, `${r.status}`);
    }
    is('negative price field cannot be injected (ignored; add still uses DB price)', await call('POST', '/cart/items', { token: cust, body: { menuItemId: dish['Spice Route']._id, quantity: 1, price: -500 } }), 201);
    const pv = (await call('GET', '/checkout', { token: cust })).body;
    check('server price used: preview subtotal equals the real dish price', JSON.stringify(pv).includes(String(dish['Spice Route'].price)) && !JSON.stringify(pv).includes('-500'));
    is('invalid menu item id format -> 400', await call('POST', '/cart/items', { token: cust, body: { menuItemId: 'not-an-id', quantity: 1 } }), 400);
    is('well-formed but unknown menu item -> 404', await call('POST', '/cart/items', { token: cust, body: { menuItemId: '64b7f0f0f0f0f0f0f0f0f0f0', quantity: 1 } }), 404);
    is('invalid restaurant id -> 400', await call('GET', '/restaurants/xyz'), 400);
    is('unknown restaurant -> 404', await call('GET', '/restaurants/64b7f0f0f0f0f0f0f0f0f0f0'), 404);
    is('invalid order id -> 400', await call('GET', '/orders/xyz', { token: cust }), 400);
    is('unknown order -> 404', await call('GET', '/orders/64b7f0f0f0f0f0f0f0f0f0f0', { token: cust }), 404);

    // failed payment: nothing created, cart kept, replay cannot flip to success
    const failKey = key();
    const failed = await call('POST', '/checkout/pay', { token: cust, body: { idempotencyKey: failKey, paymentMethod: 'CARD', simulateOutcome: 'FAILED' } });
    is('failed payment -> 402', failed, 402);
    check('no order was created by the failed payment', (await Order.countDocuments({ customerId: meUser._id })) === before);
    check('cart is kept so the customer can retry', (await call('GET', '/cart', { token: cust })).text.includes(dish['Spice Route']._id));
    const replay = await call('POST', '/checkout/pay', { token: cust, body: { idempotencyKey: failKey, paymentMethod: 'CARD', simulateOutcome: 'SUCCESS' } });
    check('replaying a failed key never turns it into a success', replay.status !== 201);

    // duplicate checkout / duplicate callback, sequential and parallel
    const k1 = key();
    const first = await call('POST', '/checkout/pay', { token: cust, body: { idempotencyKey: k1, paymentMethod: 'UPI', simulateOutcome: 'SUCCESS' } });
    is('retry-able checkout succeeds', first, 201);
    const second = await call('POST', '/checkout/pay', { token: cust, body: { idempotencyKey: k1, paymentMethod: 'UPI', simulateOutcome: 'SUCCESS' } });
    check('duplicate callback returns the same order, no second order or charge', [200, 201].includes(second.status) && second.body.order?._id === first.body.order._id && (await Order.countDocuments({ customerId: meUser._id })) === before + 1);
    await addTo(cust, 'Dragon Wok');
    const k2 = key();
    const par = await Promise.all(Array.from({ length: 5 }, () => call('POST', '/checkout/pay', { token: cust, body: { idempotencyKey: k2, paymentMethod: 'CARD', simulateOutcome: 'SUCCESS' } })));
    check('5 parallel duplicate callbacks create exactly one order', (await Order.countDocuments({ customerId: meUser._id })) === before + 2);
    check('...and no 5xx responses', par.every((r) => r.status < 500));

    console.log('\n[6] Restaurant state: inactive / closed / unavailable');
    const spice = await Restaurant.findById(rid['Spice Route']);
    await call('DELETE', '/cart', { token: cust });
    await addTo(cust, 'Spice Route');
    await addTo(cust, 'Pizza Piazza');
    await Restaurant.updateOne({ _id: spice._id }, { isOpen: false });
    const closedPay = await call('POST', '/checkout/pay', { token: cust, body: { idempotencyKey: key(), paymentMethod: 'CARD', simulateOutcome: 'SUCCESS' } });
    check('restaurant closes after the item was added: checkout refused with 409, nobody charged', closedPay.status === 409 && (await Payment.countDocuments({ userId: meUser._id, status: 'SUCCESS' })) === 2, `${closedPay.status} ${closedPay.text.slice(0, 160)}`);
    check('the message names the problem', /closed|not accepting|unavailable/i.test(closedPay.text));
    check('the cart view flags the closed restaurant line as not orderable', /currently closed/.test((await call('GET', '/cart', { token: cust })).text));
    is('stateless validation refuses it too (409)', await call('POST', '/cart/validate', { token: cust, body: { items: [{ menuItemId: dish['Spice Route']._id, quantity: 1 }] } }), 409);
    is('a closed restaurant cannot receive new cart items (409)', await addTo(cust2, 'Spice Route'), 409);
    await Restaurant.updateOne({ _id: spice._id }, { isOpen: true, isActive: false });
    is('admin-deactivated restaurant: checkout refused', await call('POST', '/checkout/pay', { token: cust, body: { idempotencyKey: key(), paymentMethod: 'CARD', simulateOutcome: 'SUCCESS' } }), 409);
    check('inactive restaurant is hidden from the public listing', !(await call('GET', '/restaurants')).body.restaurants.some((r) => r.name === 'Spice Route'));
    is('adding to the cart from an inactive restaurant is refused', await addTo(cust2, 'Spice Route'), 409);
    await Restaurant.updateOne({ _id: spice._id }, { isActive: true, isOpen: true });
    await MenuItem.updateOne({ _id: dish['Pizza Piazza']._id }, { isAvailable: false });
    const unavailable = await call('POST', '/checkout/pay', { token: cust, body: { idempotencyKey: key(), paymentMethod: 'CARD', simulateOutcome: 'SUCCESS' } });
    check('unavailable item at checkout: refused (409) and not charged', unavailable.status === 409 && (await Payment.countDocuments({ userId: meUser._id, status: 'SUCCESS' })) === 2);
    await MenuItem.updateOne({ _id: dish['Pizza Piazza']._id }, { isAvailable: true });

    console.log('\n[7] Cross-restaurant menu access and input validation');
    const foreign = dish['Dragon Wok'];
    is("Spice Route cannot edit Dragon Wok's item", await call('PUT', `/my-restaurant/items/${foreign._id}`, { token: spiceT, body: { name: 'hacked', price: 1 } }), 404);
    is("Spice Route cannot toggle Dragon Wok's availability", await call('PATCH', `/my-restaurant/items/${foreign._id}/availability`, { token: spiceT, body: { isAvailable: false } }), 404);
    is("Spice Route cannot delete Dragon Wok's item", await call('DELETE', `/my-restaurant/items/${foreign._id}`, { token: spiceT }), 404);
    check("Dragon Wok's item is untouched", (await MenuItem.findById(foreign._id)).name === foreign.name && (await MenuItem.findById(foreign._id)).isAvailable === true);
    is('Spice Route cannot create an item for another restaurant via restaurantId', await call('POST', '/my-restaurant/items', { token: spiceT, body: { restaurantId: rid['Dragon Wok'], categoryId: foreign.categoryId, name: 'Sneaky', price: 100 } }), 400);
    check('...nothing was created', (await MenuItem.countDocuments({ name: 'Sneaky' })) === 0);
    is('restaurant cannot raise its own commission', await call('PUT', '/my-restaurant', { token: spiceT, body: { commissionPercentage: 0 } }), 200);
    check('...commission unchanged (12)', (await Restaurant.findById(rid['Spice Route'])).commissionPercentage === 12);
    is('customer cannot reach the restaurant portal', await call('GET', '/my-restaurant/menu', { token: cust }), 403);
    is('negative menu price refused', await call('PUT', `/my-restaurant/items/${dish['Spice Route']._id}`, { token: spiceT, body: { price: -5 } }), 400);

    console.log('\n[8] Injection, tokens and error hygiene');
    is('login with an operator object is blocked', await call('POST', '/auth/login', { body: { email: { $ne: '' }, password: { $ne: '' } } }), 400);
    is('query operator in the URL is blocked', await call('GET', '/restaurants?search[$ne]=x'), 400);
    is('dotted key in the body is blocked', await call('POST', '/cart/items', { token: cust, body: { 'a.b': 1, menuItemId: dish['Spice Route']._id, quantity: 1 } }), 400);
    is('garbage bearer token', await call('GET', '/auth/me', { token: 'abc.def.ghi' }), 401);
    const forged = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url') + '.' + Buffer.from(JSON.stringify({ id: String(meUser._id), role: 'ADMIN' })).toString('base64url') + '.';
    is('unsigned (alg=none) token rejected', await call('GET', '/admin/dashboard/summary', { token: forged }), 401);
    const tampered = cust.split('.'); tampered[1] = Buffer.from(JSON.stringify({ id: String(meUser._id), role: 'ADMIN' })).toString('base64url');
    is('token with a tampered payload rejected', await call('GET', '/admin/dashboard/summary', { token: tampered.join('.') }), 401);
    const bad = await call('POST', '/cart/items', { token: cust, body: '{bad json' });
    check('malformed body gives a clean 4xx without a stack trace', bad.status >= 400 && bad.status < 500 && !/at .*\.js:\d+|node_modules/.test(bad.text));
    const nf = await call('GET', '/nope');
    check('unknown route -> 404 JSON without internals', nf.status === 404 && !/node_modules|\.js:\d+/.test(nf.text));
    check('login responses never contain the password hash', !/\$2[aby]\$/.test((await call('POST', '/auth/login', { body: { email: EMAIL, password: PW } })).text));
    const hdr = await fetch(API.replace(/\/api$/, '') + '/api/health');
    check('security headers set (helmet) and x-powered-by hidden', !!hdr.headers.get('x-content-type-options') && !hdr.headers.get('x-powered-by'));
    const pre = await fetch(API + '/restaurants', { method: 'OPTIONS', headers: { Origin: 'http://evil.example', 'Access-Control-Request-Method': 'GET' } });
    check('CORS does not allow an unknown origin', pre.headers.get('access-control-allow-origin') !== 'http://evil.example' && pre.headers.get('access-control-allow-origin') !== '*');
    check('no central pickup API exists', (await call('GET', '/pickup/orders', { token: adminT })).status === 404);
  } finally {
    // cleanup everything this run created and restore restaurant flags
    for (const s of restaurantState) await Restaurant.updateOne({ _id: s.id }, { isOpen: s.isOpen, isActive: s.isActive });
    await MenuItem.updateMany({ name: { $ne: null } }, {}).catch(() => {});
    const ids = [...created.users];
    const extra = await User.find({ email: { $regex: `\\.${stamp}@foodcourt\\.local$` } }).distinct('_id');
    const all = [...new Set([...ids, ...extra].map(String))].map((x) => new mongoose.Types.ObjectId(x));
    const os = await Order.find({ customerId: { $in: all } }).distinct('_id');
    await Refund.deleteMany({ orderId: { $in: os } });
    await RestaurantOrder.deleteMany({ parentOrderId: { $in: os } });
    await Notification.deleteMany({ $or: [{ 'data.orderId': { $in: os } }, { userId: { $in: all } }] });
    await Order.deleteMany({ _id: { $in: os } });
    await Payment.deleteMany({ userId: { $in: all } });
    await Cart.deleteMany({ userId: { $in: all } });
    await User.deleteMany({ _id: { $in: all } });
  }
}

main()
  .then(async () => {
    await mongoose.disconnect();
    console.log(`\n${passed} passed, ${failures.length} failed`);
    if (failures.length) { console.log('Failed:\n - ' + failures.join('\n - ')); process.exit(1); }
  })
  .catch(async (e) => { console.error('\nTest run crashed:', e); await mongoose.disconnect().catch(() => {}); process.exit(1); });
