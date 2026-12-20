// Phase 8 tests: Socket.IO auth + rooms, live events for customer / restaurant, persistent
// notifications, reconnect handling. Uses real socket connections against the running API.
// Needs the API running and a seeded DB. Removes what it creates.  Usage: npm run test:phase8
const { io } = require('socket.io-client');
const mongoose = require('mongoose');
const env = require('../config/env');
const Order = require('../models/Order');
const RestaurantOrder = require('../models/RestaurantOrder');
const Payment = require('../models/Payment');
const Refund = require('../models/Refund');
const User = require('../models/User');
const Notification = require('../models/Notification');

const HOST = process.env.API_HOST || 'http://localhost:5000';
const API = HOST + '/api';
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
const is = (name, res, status) => check(name, res.status === status, `expected ${status}, got ${res.status} ${JSON.stringify(res.body)?.slice(0, 200)}`);
const eq = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
const key = () => 'p8-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 4000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await fn()) return true; await sleep(40); }
  return false;
}

// A connected socket that records everything it receives.
function listen(token, auth = true) {
  const s = io(HOST, { auth: auth ? { token } : {}, transports: ['websocket'], reconnection: false });
  s.notes = [];
  s.updates = [];
  s.on('notification', (n) => s.notes.push(n));
  s.on('order:update', (u) => s.updates.push(u));
  s.on('ready', (r) => { s.rooms = r.rooms; });
  s.types = () => s.notes.map((n) => n.type);
  return s;
}
const opened = (s) => new Promise((res) => { s.once('connect', () => res(true)); s.once('connect_error', (e) => res(e.message)); });
const count = (arr, v) => arr.filter((x) => x === v).length;

async function main() {
  await mongoose.connect(env.mongoUri);
  const aliceU = await User.findOne({ email: 'alice@foodcourt.local' });
  const bobU = await User.findOne({ email: 'bob@foodcourt.local' });
  const names = ['alice', 'bob', 'spiceroute', 'dragonwok', 'pizzapiazza', 'admin'];
  const [alice, bob, spiceT, wokT, pizzaT, adminT] = await Promise.all(names.map((n) => login(`${n}@foodcourt.local`)));
  const users = await User.find({ email: { $in: names.map((n) => `${n}@foodcourt.local`) } });
  const restaurants = (await call('GET', '/restaurants')).body.restaurants;
  const rid = Object.fromEntries(restaurants.map((r) => [r.name, r._id]));
  const T = { 'Spice Route': spiceT, 'Dragon Wok': wokT, 'Pizza Piazza': pizzaT };
  const firstItem = async (n) => (await call('GET', `/restaurants/${rid[n]}`)).body.menu.flatMap((c) => c.items).find((i) => i.isAvailable);
  const dish = { 'Spice Route': await firstItem('Spice Route'), 'Dragon Wok': await firstItem('Dragon Wok'), 'Pizza Piazza': await firstItem('Pizza Piazza') };
  const sockets = [];
  const track = (s) => { sockets.push(s); return s; };

  async function order(token, list) {
    await call('DELETE', '/cart', { token });
    for (const n of list) await call('POST', '/cart/items', { token, body: { menuItemId: dish[n]._id, quantity: 1 } });
    const r = await call('POST', '/checkout/pay', { token, body: { idempotencyKey: key(), paymentMethod: 'CARD', simulateOutcome: 'SUCCESS' } });
    if (r.status !== 201) throw new Error('could not place order: ' + JSON.stringify(r.body));
    return { parent: r.body.order, kid: (n) => r.body.restaurantOrders.find((c) => c.restaurantName === n) };
  }
  const st = (n, id, to, reason) => call('PATCH', `/my-restaurant/orders/${id}/status`, { token: T[n], body: { status: to, reason } });
  const run = async (n, id, steps) => { for (const s of steps) { const r = await st(n, id, s); if (r.status !== 200) throw new Error(`${n} ${s}: ${JSON.stringify(r.body)}`); } };
  const cleanup = async () => {
    const os = await Order.find({ customerId: { $in: [aliceU._id, bobU._id] } }).distinct('_id');
    await Notification.deleteMany({ $or: [{ 'data.orderId': { $in: os } }, { userId: { $in: users.map((u) => u._id) }, createdAt: { $gte: startedAt } }] });
    await Refund.deleteMany({ orderId: { $in: os } });
    await RestaurantOrder.deleteMany({ parentOrderId: { $in: os } });
    await Order.deleteMany({ _id: { $in: os } });
    await Payment.deleteMany({ userId: { $in: [aliceU._id, bobU._id] } });
    await call('DELETE', '/cart', { token: alice });
    await call('DELETE', '/cart', { token: bob });
  };
  const startedAt = new Date();
  await cleanup();

  try {
    console.log('\n[1] Socket authentication and rooms');
    const anon = track(listen(null, false));
    check('no token: refused', (await opened(anon)) === 'Not authenticated');
    const junk = track(listen('not-a-jwt'));
    check('garbage token: refused', (await opened(junk)) === 'Not authenticated');
    const forged = track(listen(require('jsonwebtoken').sign({ sub: String(aliceU._id) }, 'wrong-secret')));
    check('token signed with another secret: refused', (await opened(forged)) === 'Not authenticated');
    const ghost = track(listen(require('jsonwebtoken').sign({ sub: String(new mongoose.Types.ObjectId()) }, env.jwtSecret)));
    check('valid signature but unknown user: refused', (await opened(ghost)) === 'Not authenticated');
    const cookieSock = track(io(HOST, { extraHeaders: { cookie: `token=${alice}` }, transports: ['websocket'], reconnection: false }));
    check('the httpOnly cookie works as well as an explicit token', (await opened(cookieSock)) === true);

    const S = {};
    for (const [k, t] of Object.entries({ alice, bob, spice: spiceT, wok: wokT, pizza: pizzaT, admin: adminT })) { S[k] = track(listen(t)); }
    check('all seven real accounts connect', (await Promise.all(Object.values(S).map(opened))).every((x) => x === true));
    await until(() => Object.values(S).every((s) => s.rooms));
    const roomsOf = (k) => [...S[k].rooms].sort();
    eq('customer rooms: private + customer:{id}', roomsOf('alice'), [`customer:${aliceU._id}`, `user:${aliceU._id}`].sort());
    eq('restaurant rooms: only its own restaurant', roomsOf('spice'), [`restaurant:${rid['Spice Route']}`, `user:${users.find((u) => u.email.startsWith('spice'))._id}`].sort());
    check('admin is in the admin room; customers and restaurants are not', S.admin.rooms.includes('admin') && !S.alice.rooms.includes('admin') && !S.spice.rooms.includes('admin'));
    check('nobody sits in another restaurant or customer room', !S.wok.rooms.includes(`restaurant:${rid['Spice Route']}`) && !S.bob.rooms.includes(`customer:${aliceU._id}`));
    // A client tries to subscribe itself to rooms it does not own. The server has no join handler.
    for (const ev of ['join', 'join-room', 'subscribe', 'joinRoom']) S.bob.emit(ev, `customer:${aliceU._id}`);
    for (const ev of ['join', 'join-room', 'subscribe', 'joinRoom']) S.pizza.emit(ev, `restaurant:${rid['Spice Route']}`);
    S.bob.emit('join', 'admin'); S.alice.emit('join', 'admin');
    await sleep(300);

    console.log('\n[2] Order placed -> customer confirmation + only the relevant restaurants');
    const A = await order(alice, ['Spice Route', 'Dragon Wok']);
    await until(() => S.alice.notes.length >= 1 && S.spice.notes.length >= 1 && S.wok.notes.length >= 1);
    eq('customer: ORDER_CONFIRMED', S.alice.types(), ['ORDER_CONFIRMED']);
    eq('Spice Route: its own NEW_ORDER', S.spice.types(), ['NEW_ORDER']);
    eq('Dragon Wok: its own NEW_ORDER', S.wok.types(), ['NEW_ORDER']);
    check('each restaurant gets only its own child order number', S.spice.notes[0].message.includes(A.kid('Spice Route').orderNumber) && !S.spice.notes[0].message.includes(A.kid('Dragon Wok').orderNumber) && S.wok.notes[0].message.includes(A.kid('Dragon Wok').orderNumber));
    await sleep(300);
    check('Pizza Piazza, Bob and admin receive no notifications', [S.pizza, S.bob, S.admin].every((s) => s.notes.length === 0));
    check('and no order:update leaks to unrelated rooms', S.pizza.updates.length === 0 && S.bob.updates.length === 0);
    check('the live notification is the persisted record', (await Notification.countDocuments({ userId: aliceU._id, type: 'ORDER_CONFIRMED', 'data.orderId': A.parent._id })) === 1 && S.alice.notes[0].userId === String(aliceU._id));

    console.log('\n[3] Each restaurant order is announced on its own; collection happens at the restaurant');
    const spiceKid = A.kid('Spice Route')._id, wokKid = A.kid('Dragon Wok')._id;
    S.alice.notes.length = 0;
    await run('Spice Route', spiceKid, ['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP']);
    await until(() => S.alice.notes.length >= 3);
    eq('customer: accepted, preparing, food ready (Spice Route only)', S.alice.types(), ['ORDER_ACCEPTED', 'PREPARATION_STARTED', 'FOOD_READY']);
    check('"ready" tells the customer to collect from that restaurant', /Collect it from Spice Route/.test(S.alice.notes[2].message) && S.alice.notes.every((n) => !/Dragon Wok/.test(n.message)));
    await run('Spice Route', spiceKid, ['COMPLETED']);
    await until(() => S.alice.types().includes('ORDER_COLLECTED'));
    eq('Spice Route collected: customer told for that restaurant only', S.alice.types().slice(3), ['ORDER_COLLECTED']);
    check('the order is not complete while Dragon Wok has not finished', !S.alice.types().includes('ORDER_COMPLETED') && (await Order.findById(A.parent._id)).overallStatus === 'PARTIALLY_COMPLETED');
    await run('Dragon Wok', wokKid, ['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'COMPLETED']);
    await until(() => S.alice.types().includes('ORDER_COMPLETED'));
    eq('parent order complete, announced exactly once', count(S.alice.types(), 'ORDER_COMPLETED'), 1);
    eq('each stage reached the customer once, in order', S.alice.types(), ['ORDER_ACCEPTED', 'PREPARATION_STARTED', 'FOOD_READY', 'ORDER_COLLECTED', 'ORDER_ACCEPTED', 'PREPARATION_STARTED', 'FOOD_READY', 'ORDER_COLLECTED', 'ORDER_COMPLETED']);
    check('restaurants were not notified about their own actions', S.spice.types().join() === 'NEW_ORDER' && S.wok.types().join() === 'NEW_ORDER');
    await sleep(200);
    check('live order:update reached the customer, admin and the right restaurant', S.alice.updates.length >= 8 && S.admin.updates.length >= 8 && S.spice.updates.some((u) => u.status === 'COMPLETED') && S.wok.updates.some((u) => u.status === 'COMPLETED'));
    check('updates for this order never reached Bob or Pizza Piazza', S.bob.updates.length === 0 && S.pizza.updates.length === 0);
    check('update payloads carry ids/statuses only', S.alice.updates.every((u) => Object.keys(u).every((k) => ['orderId', 'orderNumber', 'restaurantOrderId', 'status', 'overallStatus'].includes(k))));

    console.log('\n[4] No central pickup anywhere');
    is('/api/pickup does not exist', await call('GET', '/pickup/orders', { token: adminT }), 404);
    is('there is no pickup staff login', await call('POST', '/auth/login', { body: { email: 'pickup@foodcourt.local', password: PW } }), 401);
    check('no pickup room, no pickup notification types', !Object.values(S).some((s) => (s.rooms || []).includes('pickup_staff')) && !Notification.TYPES.some((t) => /PICKUP|COUNTER|ORDER_READY/.test(t)));
    check('orders have no pickup code / collection fields', !JSON.stringify((await call('GET', `/orders/${A.parent._id}`, { token: alice })).body).match(/pickupCode|pickupStatus|collectedAt/));
    const early = await order(alice, ['Spice Route']);
    is('a restaurant cannot complete an order that is not ready (409)', await st('Spice Route', early.kid('Spice Route')._id, 'COMPLETED'), 409);
    is('a customer cannot complete any order (403)', await call('PATCH', `/my-restaurant/orders/${early.kid('Spice Route')._id}/status`, { token: alice, body: { status: 'COMPLETED' } }), 403);

    const B = await order(alice, ['Spice Route', 'Pizza Piazza']);
    S.alice.notes.length = 0;
    await st('Pizza Piazza', B.kid('Pizza Piazza')._id, 'REJECTED', 'Out of dough');
    await until(() => S.alice.notes.length >= 1);
    check('customer: ORDER_REJECTED with the reason and refund', S.alice.types().join() === 'ORDER_REJECTED' && S.alice.notes[0].message.includes('Out of dough') && /₹/.test(S.alice.notes[0].message));
    await run('Spice Route', B.kid('Spice Route')._id, ['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'COMPLETED']);
    await until(() => S.alice.types().includes('ORDER_COMPLETED'));
    check('after a rejection the order is COMPLETED once the remaining restaurant is collected', S.alice.types().includes('ORDER_COMPLETED') && (await Order.findById(B.parent._id)).overallStatus === 'COMPLETED');

    const C = await order(alice, ['Spice Route', 'Dragon Wok']);
    S.alice.notes.length = 0; S.spice.notes.length = 0; S.wok.notes.length = 0; S.pizza.notes.length = 0;
    is("Bob cannot cancel Alice's order (404)", await call('POST', `/orders/${C.parent._id}/cancel`, { token: bob }), 404);
    is('a restaurant cannot use the customer cancel endpoint', await call('POST', `/orders/${C.parent._id}/cancel`, { token: spiceT }), 403);
    const cancel = await call('POST', `/orders/${C.parent._id}/cancel`, { token: alice });
    is('customer cancels a not-yet-accepted order', cancel, 200);
    await until(() => S.spice.notes.length >= 1 && S.wok.notes.length >= 1 && S.alice.notes.length >= 1);
    eq('both restaurants are told the customer cancelled', [S.spice.types(), S.wok.types()], [['CUSTOMER_CANCELLED'], ['CUSTOMER_CANCELLED']]);
    eq('customer gets one ORDER_CANCELLED (not one rejection per restaurant)', S.alice.types(), ['ORDER_CANCELLED']);
    check('Pizza Piazza is not told', S.pizza.notes.length === 0);
    const cancelled = await Order.findById(C.parent._id);
    const payC = await Payment.findById(cancelled.paymentId);
    check('order CANCELLED and fully refunded (food, tax and fee)', cancelled.overallStatus === 'CANCELLED' && payC.status === 'REFUNDED' && payC.refundedAmount === payC.amount);
    is('cancelling again -> 409', await call('POST', `/orders/${C.parent._id}/cancel`, { token: alice }), 409);
    const D = await order(alice, ['Spice Route', 'Dragon Wok']);
    await st('Dragon Wok', D.kid('Dragon Wok')._id, 'ACCEPTED');
    is('cannot cancel once a restaurant accepted (409)', await call('POST', `/orders/${D.parent._id}/cancel`, { token: alice }), 409);
    eq('and nothing was cancelled by the failed attempt', (await RestaurantOrder.find({ parentOrderId: D.parent._id })).map((k) => k.preparationStatus).sort(), ['ACCEPTED', 'PENDING']);
    check('"order modified" is not offered: there is no edit-order endpoint', (await call('PUT', `/orders/${D.parent._id}`, { token: alice, body: {} })).status === 404);

    console.log('\n[6] Notifications are persistent and the API is the source of truth');
    const list = await call('GET', '/notifications?limit=100', { token: alice });
    is('history endpoint', list, 200);
    const dbAlice = await Notification.countDocuments({ userId: aliceU._id });
    eq('history = everything stored in MongoDB for Alice', list.body.pagination.total, dbAlice);
    check('every notification Alice received live is in her history', S.alice.notes.every((n) => list.body.notifications.some((x) => x._id === n._id)));
    eq('unread count equals the stored unread', list.body.unreadCount, await Notification.countDocuments({ userId: aliceU._id, readAt: null }));
    check('newest first', list.body.notifications.every((n, i, a) => i === 0 || new Date(a[i - 1].createdAt) >= new Date(n.createdAt)));
    check("Alice's history contains only Alice's", list.body.notifications.every((n) => n.userId === String(aliceU._id)));
    const bobList = await call('GET', '/notifications', { token: bob });
    eq("Bob's history is empty and separate", [bobList.body.notifications.length, bobList.body.unreadCount], [0, 0]);
    const spiceList = (await call('GET', '/notifications?limit=100', { token: spiceT })).body;
    check('restaurant history has its own new/cancelled orders only', spiceList.notifications.length > 0 && spiceList.notifications.every((n) => ['NEW_ORDER', 'CUSTOMER_CANCELLED'].includes(n.type)));
    is('notifications need login', await call('GET', '/notifications'), 401);
    const page2 = await call('GET', '/notifications?limit=3&page=2', { token: alice });
    eq('paging', [page2.body.notifications.length, page2.body.pagination.page], [3, 2]);

    const one = list.body.notifications.find((n) => !n.readAt);
    const marked = await call('PATCH', `/notifications/${one._id}/read`, { token: alice });
    is('mark one read', marked, 200);
    eq('unread count dropped by one', marked.body.unreadCount, list.body.unreadCount - 1);
    const readAt1 = marked.body.notification.readAt;
    const again = await call('PATCH', `/notifications/${one._id}/read`, { token: alice });
    check('marking read twice is harmless', again.status === 200 && again.body.unreadCount === marked.body.unreadCount);
    is("Bob cannot read Alice's notification (404)", await call('PATCH', `/notifications/${one._id}/read`, { token: bob }), 404);
    is('bad id -> 400', await call('PATCH', '/notifications/xyz/read', { token: alice }), 400);
    check('unread filter', (await call('GET', '/notifications?unread=true&limit=100', { token: alice })).body.notifications.every((n) => !n.readAt));
    const all = await call('POST', '/notifications/read-all', { token: alice });
    eq('read-all', [all.status, all.body.unreadCount, await Notification.countDocuments({ userId: aliceU._id, readAt: null })], [200, 0, 0]);
    eq("read-all did not touch Spice Route's notifications", (await Notification.countDocuments({ userId: users.find((u) => u.email.startsWith('spice'))._id, readAt: null })) > 0, true);
    void readAt1;

    console.log('\n[7] Reliability: missed events, reconnect, no socket at all');
    S.alice.disconnect();
    await sleep(200);
    const E = await order(alice, ['Spice Route']); // placed while Alice has no live connection
    await st('Spice Route', E.kid('Spice Route')._id, 'ACCEPTED');
    const missed = await call('GET', '/notifications?unread=true', { token: alice });
    eq('the events she missed are waiting in her history', missed.body.notifications.map((n) => n.type).sort(), ['ORDER_ACCEPTED', 'ORDER_CONFIRMED']);
    eq('and counted as unread', missed.body.unreadCount, 2);
    const back = track(listen(alice));
    check('she reconnects with the same token', (await opened(back)) === true);
    await until(() => back.rooms);
    check('rooms are restored on reconnect', back.rooms.includes(`customer:${aliceU._id}`));
    check('the order status from the API is current (accepted)', (await call('GET', `/orders/${E.parent._id}`, { token: alice })).body.restaurantOrders[0].preparationStatus === 'ACCEPTED');
    await st('Spice Route', E.kid('Spice Route')._id, 'PREPARING');
    await until(() => back.notes.length >= 1);
    eq('live delivery continues after reconnecting', back.types(), ['PREPARATION_STARTED']);
    // dropped connection (network loss) with automatic reconnection, as the browser client does
    const auto = track(io(HOST, { auth: { token: alice }, transports: ['websocket'], reconnectionDelay: 100, reconnectionDelayMax: 200 }));
    await opened(auto);
    let reconnects = 0;
    auto.io.on('reconnect', () => reconnects++);
    auto.io.engine.close();
    await until(() => reconnects >= 1, 5000);
    check('socket.io reconnects by itself after the transport drops', reconnects >= 1 && auto.connected);
    // socket.io never blocks business actions when nobody is connected
    sockets.forEach((s) => s.disconnect());
    await sleep(300);
    const F = await order(bob, ['Pizza Piazza']);
    check('an order placed with NO sockets connected still creates its notifications', (await Notification.countDocuments({ 'data.orderId': F.parent._id })) === 2);
    await st('Pizza Piazza', F.kid('Pizza Piazza')._id, 'ACCEPTED');
    check('and status changes still succeed and notify', (await Notification.countDocuments({ userId: bobU._id, type: 'ORDER_ACCEPTED' })) === 1);
    const dupe = await Notification.countDocuments({ dedupeKey: /./ });
    const dupeCheck = await Notification.aggregate([{ $group: { _id: { u: '$userId', k: '$dedupeKey' }, n: { $sum: 1 } } }, { $match: { n: { $gt: 1 } } }]);
    check('no duplicate notification for the same user and event', dupe > 0 && dupeCheck.length === 0);
  } finally {
    sockets.forEach((s) => s.disconnect());
    await cleanup();
    await mongoose.disconnect();
  }
  console.log(`\n${passed} passed, ${failures.length} failed`);
  if (failures.length) { console.log('Failures:\n - ' + failures.join('\n - ')); process.exit(1); }
}
main().catch((e) => { console.error(e); process.exit(1); });
