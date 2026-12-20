// Phase 7 tests: admin dashboard, revenue streams, settlements (simulated), reports, admin-only access.
// Every API figure is compared with a total computed independently in JS from the raw MongoDB documents.
// Needs the API running and a seeded DB. Removes what it creates.  Usage: npm run test:phase7
const mongoose = require('mongoose');
const env = require('../config/env');
const Order = require('../models/Order');
const RestaurantOrder = require('../models/RestaurantOrder');
const Payment = require('../models/Payment');
const Refund = require('../models/Refund');
const User = require('../models/User');
const Restaurant = require('../models/Restaurant');
const Settlement = require('../models/Settlement');
const SponsoredListing = require('../models/SponsoredListing');
const MenuItem = require('../models/MenuItem');
const MenuCategory = require('../models/MenuCategory');

const API = process.env.API_URL || 'http://localhost:5000/api';
const PW = 'Password@123';
const TZ = process.env.REPORT_TIMEZONE || 'Asia/Kolkata';
const CONFIRMED = ['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'COMPLETED'];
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
const eq = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
const key = () => 'p7-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
const sum = (xs, f) => xs.reduce((t, x) => t + f(x), 0);
const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
const dayOf = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(d));

async function main() {
  await mongoose.connect(env.mongoUri);
  const aliceU = await User.findOne({ email: 'alice@foodcourt.local' });
  const bobU = await User.findOne({ email: 'bob@foodcourt.local' });
  const [alice, bob, spiceT, wokT, pizzaT, admin] = await Promise.all(['alice', 'bob', 'spiceroute', 'dragonwok', 'pizzapiazza', 'admin'].map((n) => login(`${n}@foodcourt.local`)));
  const T = { 'Spice Route': spiceT, 'Dragon Wok': wokT, 'Pizza Piazza': pizzaT };
  const restaurants = (await call('GET', '/restaurants')).body.restaurants;
  const rid = Object.fromEntries(restaurants.map((r) => [r.name, r._id]));
  const spiceDoc = await Restaurant.findById(rid['Spice Route']);
  const originalCommission = spiceDoc.commissionPercentage;
  const firstItem = async (name) => (await call('GET', `/restaurants/${rid[name]}`)).body.menu.flatMap((c) => c.items).find((i) => i.isAvailable);
  const dish = { 'Spice Route': await firstItem('Spice Route'), 'Dragon Wok': await firstItem('Dragon Wok'), 'Pizza Piazza': await firstItem('Pizza Piazza') };
  const createdSponsored = [];

  async function order(token, names, qty = 1) {
    await call('DELETE', '/cart', { token });
    for (const n of names) await call('POST', '/cart/items', { token, body: { menuItemId: dish[n]._id, quantity: qty } });
    const r = await call('POST', '/checkout/pay', { token, body: { idempotencyKey: key(), paymentMethod: 'CARD', simulateOutcome: 'SUCCESS' } });
    if (r.status !== 201) throw new Error('could not place order: ' + JSON.stringify(r.body));
    return { parent: r.body.order, kid: (n) => r.body.restaurantOrders.find((c) => c.restaurantName === n) };
  }
  const st = (name, id, to, reason) => call('PATCH', `/my-restaurant/orders/${id}/status`, { token: T[name], body: { status: to, reason } });
  const advance = async (name, id, upTo) => {
    for (const s of ['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'COMPLETED']) { await st(name, id, s); if (s === upTo) break; }
  };
  const cleanup = async () => {
    const users = [aliceU._id, bobU._id];
    const os = await Order.find({ customerId: { $in: users } }).distinct('_id');
    const kids = await RestaurantOrder.find({ parentOrderId: { $in: os } }).distinct('_id');
    await Settlement.deleteMany({ restaurantOrderId: { $in: kids } });
    await Refund.deleteMany({ orderId: { $in: os } });
    await RestaurantOrder.deleteMany({ parentOrderId: { $in: os } });
    await require('../models/Notification').deleteMany({ 'data.orderId': { $in: os } });
    await Order.deleteMany({ _id: { $in: os } });
    await Payment.deleteMany({ userId: { $in: users } });
    await SponsoredListing.deleteMany({ _id: { $in: createdSponsored } });
    await Restaurant.updateOne({ _id: spiceDoc._id }, { commissionPercentage: originalCommission });
    await call('DELETE', '/cart', { token: alice });
    await call('DELETE', '/cart', { token: bob });
  };
  await cleanup();

  // independent ground truth from the raw documents
  async function truth(filter = () => true) {
    const orders = (await Order.find().lean()).filter((o) => filter(o.createdAt));
    const kids = (await RestaurantOrder.find().lean()).filter((k) => filter(k.createdAt));
    const refunds = (await Refund.find({ status: 'PROCESSED' }).lean()).filter((r) => filter(r.createdAt));
    const spons = (await SponsoredListing.find({ status: 'ACTIVE' }).lean()).filter((s) => filter(s.startsAt));
    const conf = kids.filter((k) => CONFIRMED.includes(k.preparationStatus));
    const t = {
      orders: orders.length,
      completed: orders.filter((o) => o.overallStatus === 'COMPLETED').length,
      cancelled: orders.filter((o) => o.overallStatus === 'CANCELLED').length,
      pending: orders.filter((o) => ['PLACED', 'PREPARING', 'PARTIALLY_COMPLETED'].includes(o.overallStatus)).length,
      gross: sum(orders, (o) => o.totalAmount),
      fee: sum(orders.filter((o) => o.overallStatus !== 'CANCELLED'), (o) => o.pricing.convenienceFee),
      food: sum(conf, (k) => k.subtotal - k.discountAmount),
      commission: sum(conf, (k) => k.commissionAmount),
      payable: sum(conf, (k) => k.restaurantPayableAmount),
      refunds: sum(refunds, (r) => r.amount),
      sponsored: sum(spons, (s) => s.feeAmount),
    };
    t.platform = t.commission + t.fee + t.sponsored;
    return { t, orders, kids, conf, refunds };
  }
  const moneyOf = (s) => ({ orders: s.orders.total, completed: s.orders.completed, cancelled: s.orders.cancelled, pending: s.orders.pending, gross: s.money.grossOrderValue, fee: s.money.convenienceFeeRevenue, food: s.money.grossFoodSales, commission: s.money.commissionRevenue, payable: s.money.restaurantPayable, refunds: s.money.refunds, sponsored: s.money.sponsoredRevenue, platform: s.money.platformRevenue });

  try {
    console.log('\n[1] Build a realistic order mix');
    const o1 = await order(alice, ['Spice Route', 'Dragon Wok', 'Pizza Piazza'], 2); // two handed over, one rejected
    await advance('Spice Route', o1.kid('Spice Route')._id, 'COMPLETED');
    await advance('Dragon Wok', o1.kid('Dragon Wok')._id, 'COMPLETED');
    await st('Pizza Piazza', o1.kid('Pizza Piazza')._id, 'REJECTED', 'Out of stock');
    const o2 = await order(bob, ['Spice Route', 'Dragon Wok']); // everything rejected -> CANCELLED, fee refunded
    await st('Spice Route', o2.kid('Spice Route')._id, 'REJECTED', 'Too busy');
    await st('Dragon Wok', o2.kid('Dragon Wok')._id, 'REJECTED', 'Too busy');
    const o3 = await order(alice, ['Pizza Piazza']); // still pending
    const o4 = await order(bob, ['Spice Route'], 3); // accepted only
    await st('Spice Route', o4.kid('Spice Route')._id, 'ACCEPTED');
    const status = async (id) => (await Order.findById(id).lean()).overallStatus;
    eq('statuses: completed / cancelled / placed / preparing', [await status(o1.parent._id), await status(o2.parent._id), await status(o3.parent._id), await status(o4.parent._id)], ['COMPLETED', 'CANCELLED', 'PLACED', 'PREPARING']);

    console.log('\n[2] Dashboard summary matches the raw data');
    const all = await call('GET', '/admin/dashboard/summary?range=all', { token: admin });
    is('summary 200', all, 200);
    const s = all.body.summary;
    const g = await truth();
    eq('orders / money figures equal the independent totals', moneyOf(s), g.t);
    check('cancelled order lost its convenience fee, others kept it', s.money.convenienceFeeRevenue > 0 && g.orders.some((o) => o.overallStatus === 'CANCELLED' && o.pricing.convenienceFee > 0));
    check('platform revenue = commission + convenience fee + sponsored', s.money.platformRevenue === s.money.commissionRevenue + s.money.convenienceFeeRevenue + s.money.sponsoredRevenue);
    check('net order value = gross - refunds', s.money.netOrderValue === s.money.grossOrderValue - s.money.refunds);
    check('refunds exist and the cancelled order refunded its fee too', s.money.refundCount >= 3 && g.refunds.some((r) => r.includesConvenienceFee));
    eq('customers / restaurants counts', [s.customers.total, s.restaurants.total], [await User.countDocuments({ role: 'CUSTOMER' }), await Restaurant.countDocuments()]);
    eq('restaurants active+inactive add up', s.restaurants.active + s.restaurants.inactive, s.restaurants.total);
    eq('status breakdown counts', sorted(Object.fromEntries(Object.entries(s.orders.byStatus).map(([k, v]) => [k, v.count]))), sorted(Object.fromEntries(['COMPLETED', 'CANCELLED', 'PLACED', 'PREPARING'].map((k) => [k, g.orders.filter((o) => o.overallStatus === k).length]))));
    const identity = g.orders.every((o) => {
      const ks = g.kids.filter((k) => String(k.parentOrderId) === String(o._id));
      return o.totalAmount === sum(ks, (k) => k.subtotal - k.discountAmount + k.taxAmount) + o.pricing.convenienceFee;
    });
    check('every order total = food after discount + tax + convenience fee', identity);

    console.log('\n[3] Commission is calculated per restaurant child order');
    await call('PATCH', `/admin/restaurants/${rid['Spice Route']}/commission`, { token: admin, body: { commissionPercentage: 20 } });
    const o5 = await order(alice, ['Spice Route', 'Dragon Wok']);
    await advance('Spice Route', o5.kid('Spice Route')._id, 'ACCEPTED');
    await advance('Dragon Wok', o5.kid('Dragon Wok')._id, 'ACCEPTED');
    const k5s = await RestaurantOrder.findById(o5.kid('Spice Route')._id).lean();
    const k5d = await RestaurantOrder.findById(o5.kid('Dragon Wok')._id).lean();
    const wokPct = (await Restaurant.findById(rid['Dragon Wok'])).commissionPercentage;
    check('new Spice Route child uses 20%, Dragon Wok child its own %', k5s.commissionPercentageSnapshot === 20 && k5d.commissionPercentageSnapshot === wokPct && wokPct !== 20);
    const cr = await call('GET', '/admin/reports/commission?range=all&limit=100', { token: admin });
    is('commission report 200', cr, 200);
    const lines = cr.body.report.lines;
    const g2 = await truth();
    eq('one commission line per confirmed child order', lines.length, g2.conf.length);
    const line = (id) => lines.find((l) => String(l._id) === String(id));
    check('lines carry each child own %, base and commission', g2.conf.every((k) => { const l = line(k._id); return l && l.commissionPercentage === k.commissionPercentageSnapshot && l.commissionAmount === k.commissionAmount && l.commissionBase === k.subtotal - k.discountAmount; }));
    check('older Spice Route orders keep their old %, new one is 20%', lines.some((l) => l.restaurantName === 'Spice Route' && l.commissionPercentage === originalCommission) && line(k5s._id).commissionPercentage === 20);
    eq('commission report totals', [cr.body.report.totals.commission, cr.body.report.totals.grossFoodSales, cr.body.report.totals.restaurantPayable], [g2.t.commission, g2.t.food, g2.t.payable]);
    eq('per-restaurant commission rows', sorted(Object.fromEntries(cr.body.report.byRestaurant.map((r) => [r.name, r.commission]))), sorted(Object.fromEntries(['Spice Route', 'Dragon Wok', 'Pizza Piazza'].map((n) => [n, sum(g2.conf.filter((k) => k.restaurantNameSnapshot === n), (k) => k.commissionAmount)]).filter(([, v]) => v > 0))));
    const filtered = await call('GET', `/admin/reports/commission?range=all&restaurantId=${rid['Dragon Wok']}`, { token: admin });
    check('commission report filters by restaurant', filtered.body.report.lines.length > 0 && filtered.body.report.lines.every((l) => l.restaurantName === 'Dragon Wok'));
    await call('PATCH', `/admin/restaurants/${rid['Spice Route']}/commission`, { token: admin, body: { commissionPercentage: originalCommission } });
    is('bad commission rejected', await call('PATCH', `/admin/restaurants/${rid['Spice Route']}/commission`, { token: admin, body: { commissionPercentage: 150 } }), 400);

    console.log('\n[4] Sponsored listings (third revenue stream)');
    const now = Date.now();
    const sp = await call('POST', '/admin/sponsored', { token: admin, body: { restaurantId: rid['Pizza Piazza'], feeAmount: 50000, startsAt: new Date(now - 3600e3).toISOString(), endsAt: new Date(now + 86400e3).toISOString(), note: 'test' } });
    is('create sponsored listing', sp, 201);
    createdSponsored.push(sp.body.sponsored?._id);
    check('listing is live', sp.body.sponsored.isLive === true && sp.body.sponsored.restaurantName === 'Pizza Piazza');
    const pub = (await call('GET', '/restaurants')).body.restaurants;
    check('customers see Pizza Piazza tagged sponsored, and no commission data', pub.find((r) => r.name === 'Pizza Piazza').isSponsored === true && pub.filter((r) => r.isSponsored).length === 1 && pub.every((r) => r.commissionPercentage === undefined));
    const openFirst = pub.filter((r) => r.isOpenNow);
    check('sponsored restaurant sorts first among open ones', !openFirst.some((r) => r.name === 'Pizza Piazza') || openFirst[0].name === 'Pizza Piazza');
    const s2 = (await call('GET', '/admin/dashboard/summary?range=all', { token: admin })).body.summary;
    const g3 = await truth();
    eq('sponsored revenue appears in the totals', [s2.money.sponsoredRevenue, s2.money.platformRevenue], [50000, g3.t.commission + g3.t.fee + 50000]);
    const future = await call('POST', '/admin/sponsored', { token: admin, body: { restaurantId: rid['Dragon Wok'], feeAmount: 10000, startsAt: new Date(now + 5 * 86400e3).toISOString(), endsAt: new Date(now + 9 * 86400e3).toISOString() } });
    createdSponsored.push(future.body.sponsored?._id);
    check('a future listing is not live yet', future.body.sponsored.isLive === false && (await call('GET', '/restaurants')).body.restaurants.filter((r) => r.isSponsored).length === 1);
    is('cancel a listing', await call('PATCH', `/admin/sponsored/${future.body.sponsored._id}/cancel`, { token: admin }), 200);
    is('cancelling twice -> 409', await call('PATCH', `/admin/sponsored/${future.body.sponsored._id}/cancel`, { token: admin }), 409);
    eq('cancelled listing earns nothing', (await call('GET', '/admin/dashboard/summary?range=all', { token: admin })).body.summary.money.sponsoredRevenue, 50000);
    const bad = (b) => call('POST', '/admin/sponsored', { token: admin, body: { restaurantId: rid['Pizza Piazza'], feeAmount: 100, startsAt: '2026-01-01', endsAt: '2026-02-01', ...b } });
    is('fraction of paise rejected', await bad({ feeAmount: 12.5 }), 400);
    is('zero fee rejected', await bad({ feeAmount: 0 }), 400);
    is('string fee rejected', await bad({ feeAmount: '100' }), 400);
    is('end before start rejected', await bad({ endsAt: '2025-01-01' }), 400);
    is('unknown restaurant -> 404', await bad({ restaurantId: new mongoose.Types.ObjectId().toString() }), 404);
    is('malformed restaurant id -> 400', await bad({ restaurantId: 'abc' }), 400);
    check('listing appears in the admin list', (await call('GET', '/admin/sponsored', { token: admin })).body.sponsored.some((l) => l._id === sp.body.sponsored._id));

    console.log('\n[5] Revenue reports: daily, weekly, monthly');
    const g4 = await truth();
    for (const period of ['daily', 'weekly', 'monthly']) {
      const r = await call('GET', `/admin/reports/revenue?period=${period}&range=all`, { token: admin });
      is(`${period} report 200`, r, 200);
      const t = r.body.report.totals;
      eq(`${period} totals equal raw totals`, [t.orders, t.grossOrderValue, t.grossFoodSales, t.commission, t.convenienceFee, t.sponsored, t.platformRevenue, t.restaurantPayable, t.refunds], [g4.t.orders, g4.t.gross, g4.t.food, g4.t.commission, g4.t.fee, g4.t.sponsored, g4.t.platform, g4.t.payable, g4.t.refunds]);
    }
    const daily = (await call('GET', '/admin/reports/revenue?period=daily&range=all', { token: admin })).body.report;
    const todayKey = dayOf(Date.now());
    check('daily buckets are dated in the report timezone', daily.series.some((r) => r.bucket === todayKey && r.orders === g4.t.orders));
    const weekly = (await call('GET', '/admin/reports/revenue?period=weekly&range=all', { token: admin })).body.report.series;
    check('weekly bucket starts on a Monday', weekly.length > 0 && weekly.every((r) => new Date(`${r.bucket}T00:00:00Z`).getUTCDay() === 1));
    const monthly = (await call('GET', '/admin/reports/revenue?period=monthly&range=all', { token: admin })).body.report.series;
    check('monthly bucket is the 1st', monthly.length > 0 && monthly.every((r) => r.bucket.endsWith('-01')));
    is('unknown period -> 400', await call('GET', '/admin/reports/revenue?period=hourly', { token: admin }), 400);

    console.log('\n[6] Date filters');
    const onlyToday = await call('GET', `/admin/dashboard/summary?from=${todayKey}&to=${todayKey}`, { token: admin });
    const gToday = await truth((d) => dayOf(d) === todayKey);
    eq("today's filter equals today's raw totals", moneyOf(onlyToday.body.summary), gToday.t);
    const old = await call('GET', '/admin/dashboard/summary?from=2000-01-01&to=2000-01-31', { token: admin });
    eq('an old window has no orders or money', [old.body.summary.orders.total, old.body.summary.money.grossOrderValue, old.body.summary.money.platformRevenue], [0, 0, 0]);
    const def = await call('GET', '/admin/dashboard/summary', { token: admin });
    eq('default window is the last 30 days and includes today', [def.body.summary.range.to, def.body.summary.orders.total >= g4.t.orders], [todayKey, true]);
    const dd = (await call('GET', '/admin/reports/revenue?period=daily&from=2000-01-01&to=2000-01-05', { token: admin })).body.report;
    eq('empty days are filled with zeros', [dd.series.length, dd.series.every((r) => r.orders === 0 && r.platformRevenue === 0)], [5, true]);
    is('invalid date -> 400', await call('GET', '/admin/dashboard/summary?from=2026-13-45', { token: admin }), 400);
    is('text date -> 400', await call('GET', '/admin/reports/commission?from=yesterday', { token: admin }), 400);
    is('from after to -> 400', await call('GET', '/admin/dashboard/summary?from=2026-02-01&to=2026-01-01', { token: admin }), 400);
    is('range over two years -> 400', await call('GET', '/admin/dashboard/summary?from=2020-01-01&to=2026-01-01', { token: admin }), 400);

    console.log('\n[7] Restaurant sales, performance and charts');
    const rs = (await call('GET', '/admin/reports/restaurant-sales?range=all', { token: admin })).body.report;
    const g5 = await truth();
    for (const name of ['Spice Route', 'Dragon Wok', 'Pizza Piazza']) {
      const row = rs.rows.find((r) => r.name === name);
      const ks = g5.kids.filter((k) => k.restaurantNameSnapshot === name);
      const cf = ks.filter((k) => CONFIRMED.includes(k.preparationStatus));
      eq(`${name}: orders, sales, commission, payable, refunds`, [row.totalOrders, row.confirmedOrders, row.rejectedOrders, row.grossFoodSales, row.commission, row.restaurantPayable, row.refunds],
        [ks.length, cf.length, ks.filter((k) => k.preparationStatus === 'REJECTED').length, sum(cf, (k) => k.subtotal - k.discountAmount), sum(cf, (k) => k.commissionAmount), sum(cf, (k) => k.restaurantPayableAmount), sum(ks, (k) => k.refundedAmount || 0)]);
    }
    eq('restaurant sales are sorted high to low', rs.rows.map((r) => r.grossFoodSales), [...rs.rows.map((r) => r.grossFoodSales)].sort((a, b) => b - a));
    eq('sales totals', rs.totals.grossFoodSales, g5.t.food);
    const perf = await call('GET', '/admin/performance/restaurants?range=all', { token: admin });
    check('performance lists every restaurant (even with no orders)', perf.body.rows.length === (await Restaurant.countDocuments()));
    const detail = await call('GET', `/admin/restaurants/${rid['Dragon Wok']}/sales?range=all`, { token: admin });
    is('restaurant detail 200', detail, 200);
    const dRow = rs.rows.find((r) => r.name === 'Dragon Wok');
    eq('detail totals equal the sales report row', detail.body.report.restaurant.grossFoodSales, dRow.grossFoodSales);
    eq('detail daily series adds up', sum(detail.body.report.series, (d) => d.grossFoodSales), dRow.grossFoodSales);
    check('top items listed, best seller first', detail.body.report.topItems.length > 0 && detail.body.report.topItems.every((i, n, a) => n === 0 || a[n - 1].quantity >= i.quantity));
    is('detail: bad id -> 400', await call('GET', '/admin/restaurants/xyz/sales', { token: admin }), 400);
    is('detail: unknown id -> 404', await call('GET', `/admin/restaurants/${new mongoose.Types.ObjectId()}/sales`, { token: admin }), 404);

    const ch = (await call('GET', '/admin/dashboard/charts?range=all', { token: admin })).body.charts;
    eq('orders-over-time adds up to total orders', sum(ch.ordersOverTime, (d) => d.orders), g5.t.orders);
    eq('revenue-over-time adds up to platform revenue', sum(ch.revenueOverTime, (d) => d.platformRevenue), g5.t.platform);
    eq('restaurant-wise chart adds up to gross food sales', sum(ch.restaurantSales, (r) => r.grossFoodSales), g5.t.food);
    const itemQty = sum(g5.conf, (k) => sum(k.items, (i) => i.quantity));
    eq('popular categories add up to items sold', sum(ch.popularCategories, (c) => c.quantity), itemQty);
    eq('popular categories sorted by quantity', ch.popularCategories.map((c) => c.quantity), [...ch.popularCategories.map((c) => c.quantity)].sort((a, b) => b - a));
    const cat = await MenuCategory.findById((await MenuItem.findById(dish['Spice Route']._id)).categoryId);
    check('category names come from the menu', ch.popularCategories.some((c) => c.name.toLowerCase() === cat.name.toLowerCase()));

    console.log('\n[8] Refund report');
    const rr = (await call('GET', '/admin/reports/refunds?range=all&limit=100', { token: admin })).body.report;
    const g6 = await truth();
    eq('refund totals', [rr.totals.amount, rr.totals.count], [g6.t.refunds, g6.refunds.length]);
    eq('refund lines', rr.lines.length, g6.refunds.length);
    eq('refunds per restaurant add up', sum(rr.byRestaurant, (r) => r.amount), g6.t.refunds);
    check('lines show order number, reason, simulated', rr.lines.every((l) => l.orderNumber && l.reason && l.simulated === true));
    const rf = (await call('GET', `/admin/reports/refunds?range=all&restaurantId=${rid['Pizza Piazza']}`, { token: admin })).body.report;
    check('refund report filters by restaurant', rf.lines.length > 0 && rf.lines.every((l) => l.restaurantName === 'Pizza Piazza'));
    eq('paging', (await call('GET', '/admin/reports/refunds?range=all&limit=2&page=2', { token: admin })).body.report.pagination.page, 2);

    console.log('\n[9] Settlements are simulated records');
    const handed = g6.kids.filter((k) => k.preparationStatus === 'COMPLETED');
    let ledger = (await call('GET', '/admin/settlements/ledger', { token: admin })).body;
    check('ledger is flagged as simulated', ledger.ledger.simulated === true && /no money/i.test(ledger.notice));
    eq('earned/outstanding come from handed-over orders only', [ledger.ledger.earned, ledger.ledger.outstanding, ledger.ledger.settled], [sum(handed, (k) => k.restaurantPayableAmount), sum(handed, (k) => k.restaurantPayableAmount), 0]);
    eq('in-progress = confirmed but not handed over', ledger.ledger.inProgress, sum(g6.conf.filter((k) => k.preparationStatus !== 'COMPLETED'), (k) => k.restaurantPayableAmount));
    eq('no settlement rows exist before generating', await Settlement.countDocuments({ restaurantOrderId: { $in: g6.kids.map((k) => k._id) } }), 0);
    const gen = await call('POST', '/admin/settlements/generate', { token: admin, body: {} });
    is('generate 200', gen, 200);
    eq('one settlement per handed-over child', gen.body.created, handed.length);
    eq('generate is idempotent', (await call('POST', '/admin/settlements/generate', { token: admin, body: {} })).body.created, 0);
    const parallel = await Promise.all([call('POST', '/admin/settlements/generate', { token: admin, body: {} }), call('POST', '/admin/settlements/generate', { token: admin, body: {} })]);
    check('parallel generates never duplicate', parallel.every((r) => r.status === 200) && (await Settlement.countDocuments({ restaurantOrderId: { $in: handed.map((k) => k._id) } })) === handed.length);
    const list = (await call('GET', '/admin/settlements', { token: admin })).body;
    check('records are PENDING + simulated, amounts consistent', list.settlements.length === handed.length && list.settlements.every((x) => x.status === 'PENDING' && x.simulated === true && x.providerReference === null && x.grossAmount - x.commissionAmount === x.netAmount && x.orderNumber && x.restaurantName));
    const k0 = handed[0];
    const rec = list.settlements.find((x) => String(x.restaurantOrderId) === String(k0._id));
    eq('settlement amounts equal the child order', [rec.grossAmount, rec.commissionAmount, rec.netAmount], [k0.subtotal - k0.discountAmount, k0.commissionAmount, k0.restaurantPayableAmount]);
    check('accepted-only / rejected orders have no settlement', (await Settlement.countDocuments({ restaurantOrderId: { $in: g6.kids.filter((k) => k.preparationStatus !== 'COMPLETED').map((k) => k._id) } })) === 0);
    const one = await call('POST', `/admin/settlements/${rec._id}/simulate-settle`, { token: admin });
    is('mark one as simulated-settled', one, 200);
    check('has SIM reference, simulated flag, never a real transfer status', /^SIM-[0-9A-F]{10}$/.test(one.body.settlement.providerReference) && one.body.settlement.simulated === true && one.body.settlement.status === 'SIMULATED_SETTLED' && one.body.settlement.settledAt && /no money/i.test(one.body.notice));
    is('settling twice -> 409', await call('POST', `/admin/settlements/${rec._id}/simulate-settle`, { token: admin }), 409);
    const other = list.settlements.find((x) => x._id !== rec._id);
    const race = await Promise.all([1, 2, 3].map(() => call('POST', `/admin/settlements/${other._id}/simulate-settle`, { token: admin })));
    eq('concurrent settle: exactly one wins', race.filter((r) => r.status === 200).length, 1);
    is('unknown settlement -> 404', await call('POST', `/admin/settlements/${new mongoose.Types.ObjectId()}/simulate-settle`, { token: admin }), 404);
    ledger = (await call('GET', '/admin/settlements/ledger', { token: admin })).body.ledger;
    const settledNow = sum(await Settlement.find({ status: 'SIMULATED_SETTLED', restaurantOrderId: { $in: handed.map((k) => k._id) } }).lean(), (x) => x.netAmount);
    eq('ledger settled/outstanding follow the marks', [ledger.settled, ledger.outstanding], [settledNow, sum(handed, (k) => k.restaurantPayableAmount) - settledNow]);
    check('status filter works', (await call('GET', '/admin/settlements?status=PENDING', { token: admin })).body.settlements.every((x) => x.status === 'PENDING'));
    is('bad status filter -> 400', await call('GET', '/admin/settlements?status=PAID', { token: admin }), 400);
    await call('POST', '/admin/settlements/simulate-settle', { token: admin, body: { restaurantId: rid['Dragon Wok'] } });
    check('settle-all for one restaurant leaves the others pending', (await Settlement.countDocuments({ status: 'PENDING', restaurantId: rid['Dragon Wok'] })) === 0 && (await Settlement.countDocuments({ status: 'PENDING', restaurantId: rid['Spice Route'], restaurantOrderId: { $in: handed.map((k) => k._id) } })) + (await Settlement.countDocuments({ status: 'SIMULATED_SETTLED', restaurantId: rid['Spice Route'], restaurantOrderId: { $in: handed.map((k) => k._id) } })) === handed.filter((k) => String(k.restaurantId) === rid['Spice Route']).length);
    check('model offers no completed-bank-transfer status', !Settlement.schema.path('status').enumValues.some((v) => /PAID|COMPLETED|TRANSFER/.test(v)) && Settlement.schema.path('simulated').options.immutable === true);

    console.log('\n[10] Only admins may call these endpoints');
    const paths = [
      ['GET', '/admin/dashboard/summary'], ['GET', '/admin/dashboard/charts'], ['GET', '/admin/reports/revenue'], ['GET', '/admin/reports/restaurant-sales'],
      ['GET', '/admin/reports/commission'], ['GET', '/admin/reports/refunds'], ['GET', '/admin/performance/restaurants'], ['GET', `/admin/restaurants/${rid['Dragon Wok']}/sales`],
      ['GET', '/admin/settlements'], ['GET', '/admin/settlements/ledger'], ['POST', '/admin/settlements/generate'], ['POST', '/admin/settlements/simulate-settle'],
      ['POST', `/admin/settlements/${new mongoose.Types.ObjectId()}/simulate-settle`], ['GET', '/admin/sponsored'], ['POST', '/admin/sponsored'], ['PATCH', `/admin/sponsored/${new mongoose.Types.ObjectId()}/cancel`],
    ];
    const before = await Settlement.countDocuments();
    const sponsoredBefore = await SponsoredListing.countDocuments();
    for (const [who, token] of [['no login', undefined], ['customer', alice], ['restaurant', spiceT]]) {
      const codes = [];
      for (const [m, p] of paths) codes.push((await call(m, p, { token, body: m === 'GET' ? undefined : {} })).status);
      check(`${who}: all ${paths.length} endpoints refused`, codes.every((c) => c === (token ? 403 : 401)), codes.join());
    }
    eq('refused calls changed nothing', [await Settlement.countDocuments(), await SponsoredListing.countDocuments()], [before, sponsoredBefore]);
    check('admin passes the same gate', (await Promise.all(paths.filter(([m]) => m === 'GET').map(([m, p]) => call(m, p, { token: admin })))).every((r) => r.status === 200));
    is('restaurant cannot read the admin summary even with its own ?restaurantId', await call('GET', `/admin/dashboard/summary?restaurantId=${rid['Spice Route']}`, { token: spiceT }), 403);
  } finally {
    await cleanup();
    await mongoose.disconnect();
  }
  console.log(`\n${passed} passed, ${failures.length} failed`);
  if (failures.length) { console.log('Failures:\n - ' + failures.join('\n - ')); process.exit(1); }
}
main().catch((e) => { console.error(e); process.exit(1); });
