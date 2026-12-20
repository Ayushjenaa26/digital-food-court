// Admin financial reporting. Every figure is computed by MongoDB aggregation; nothing is summed in the client.
//
// Definitions (all money in paise):
//  - A "confirmed" child order is one the restaurant accepted (ACCEPTED or later, not rejected).
//  - Gross food sales   = subtotal - discount of confirmed child orders (food value, before tax).
//  - Commission revenue = commissionAmount of confirmed child orders (each child uses its own snapshot %).
//  - Convenience fee    = pricing.convenienceFee of orders that are not CANCELLED (a fully rejected order gets it back).
//  - Sponsored revenue  = feeAmount of ACTIVE sponsored listings, dated by their start.
//  - Platform revenue   = commission + convenience fee + sponsored.
//  - Restaurant payable = restaurantPayableAmount of confirmed child orders (gross food sales - commission).
//  - Refunds            = PROCESSED (simulated) refund records.
// Tax collected is a liability to the tax authority, so it is reported but is not platform revenue.
// Dates are order-creation dates, bucketed in REPORT_TIMEZONE.
const Order = require('../models/Order');
const RestaurantOrder = require('../models/RestaurantOrder');
const Refund = require('../models/Refund');
const Restaurant = require('../models/Restaurant');
const User = require('../models/User');
const Settlement = require('../models/Settlement');
const SponsoredListing = require('../models/SponsoredListing');
const MenuItem = require('../models/MenuItem');
const AppError = require('../utils/AppError');
const { ROLES } = require('../utils/constants');
const { CONFIRMED } = require('./restaurantOrder.service');

const TZ = process.env.REPORT_TIMEZONE || 'Asia/Kolkata';
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DAYS = 731;
const COMPLETED = ['COMPLETED'];
const IN_PROGRESS = ['PLACED', 'PREPARING', 'PARTIALLY_COMPLETED'];
const PERIODS = { daily: 'day', weekly: 'week', monthly: 'month' };

const validDay = (s) => {
  if (!DAY.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};
const addDays = (s, n) => {
  const d = new Date(`${s}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
const str = (v) => (typeof v === 'string' ? v.trim() : '');

// ?from=YYYY-MM-DD&to=YYYY-MM-DD (inclusive, in REPORT_TIMEZONE) or ?range=all. Default: the last 30 days.
function parseRange(query = {}) {
  if (str(query.range) === 'all') return { all: true, from: null, to: null };
  const to = str(query.to) || today();
  const days = parseInt(query.days, 10); // ?days=7 -> the last 7 days ending at `to`
  const from = str(query.from) || addDays(to, -((days >= 1 && days <= MAX_DAYS ? days : 30) - 1));
  const errors = {};
  if (!validDay(from)) errors.from = 'Use a valid date (YYYY-MM-DD)';
  if (!validDay(to)) errors.to = 'Use a valid date (YYYY-MM-DD)';
  if (Object.keys(errors).length) throw new AppError('Validation failed', 400, errors);
  if (from > to) throw new AppError('Validation failed', 400, { from: 'Start date must not be after the end date' });
  if ((new Date(`${to}T00:00:00Z`) - new Date(`${from}T00:00:00Z`)) / 86400000 > MAX_DAYS) throw new AppError('Validation failed', 400, { to: `Date range cannot exceed ${MAX_DAYS} days` });
  return { all: false, from, to };
}

// $match fragment restricting `field` to the range (day boundaries are midnight in TZ).
function inRange(field, range) {
  if (range.all) return {};
  const at = (day) => ({ $dateFromString: { dateString: `${day}T00:00:00`, timezone: TZ } });
  return { $expr: { $and: [{ $gte: [`$${field}`, at(range.from)] }, { $lt: [`$${field}`, at(addDays(range.to, 1))] }] } };
}
const bucketOf = (field, unit) => ({
  $dateToString: { format: '%Y-%m-%d', timezone: TZ, date: { $dateTrunc: { date: `$${field}`, unit, timezone: TZ, ...(unit === 'week' ? { startOfWeek: 'monday' } : {}) } } },
});
const foodValue = { $subtract: ['$subtotal', { $ifNull: ['$discountAmount', 0] }] };
const sumIf = (cond, value = 1) => ({ $sum: { $cond: [cond, value, 0] } });
const feeOf = { $cond: [{ $eq: ['$overallStatus', 'CANCELLED'] }, 0, { $ifNull: ['$pricing.convenienceFee', 0] }] };

function pageArgs(query) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  return { page, limit, skip: (page - 1) * limit };
}
function restaurantFilter(query) {
  const id = str(query.restaurantId);
  if (!id) return {};
  if (!require('mongoose').isValidObjectId(id)) throw new AppError('Invalid restaurantId', 400);
  return { restaurantId: new (require('mongoose').Types.ObjectId)(id) };
}

const ZERO = { orders: 0, completedOrders: 0, cancelledOrders: 0, pendingOrders: 0, grossOrderValue: 0, convenienceFee: 0, confirmedChildOrders: 0, grossFoodSales: 0, commission: 0, restaurantPayable: 0, taxCollected: 0, refunds: 0, refundCount: 0, sponsored: 0 };

// One group per bucket (or one overall row when `bucket` is null), merged from four collections.
async function facts(range, unit) {
  const key = (f) => (unit ? bucketOf(f, unit) : null);
  const [orders, children, refunds, sponsored] = await Promise.all([
    Order.aggregate([
      { $match: inRange('createdAt', range) },
      { $group: {
        _id: key('createdAt'),
        orders: { $sum: 1 },
        completedOrders: sumIf({ $in: ['$overallStatus', COMPLETED] }),
        cancelledOrders: sumIf({ $eq: ['$overallStatus', 'CANCELLED'] }),
        pendingOrders: sumIf({ $in: ['$overallStatus', IN_PROGRESS] }),
        grossOrderValue: { $sum: '$totalAmount' },
        convenienceFee: { $sum: feeOf },
      } },
    ]),
    RestaurantOrder.aggregate([
      { $match: { preparationStatus: { $in: CONFIRMED }, ...inRange('createdAt', range) } },
      { $group: {
        _id: key('createdAt'),
        confirmedChildOrders: { $sum: 1 },
        grossFoodSales: { $sum: foodValue },
        commission: { $sum: '$commissionAmount' },
        restaurantPayable: { $sum: '$restaurantPayableAmount' },
        taxCollected: { $sum: { $ifNull: ['$taxAmount', 0] } },
      } },
    ]),
    Refund.aggregate([
      { $match: { status: 'PROCESSED', ...inRange('createdAt', range) } },
      { $group: { _id: key('createdAt'), refunds: { $sum: '$amount' }, refundCount: { $sum: 1 } } },
    ]),
    SponsoredListing.aggregate([
      { $match: { status: 'ACTIVE', ...inRange('startsAt', range) } },
      { $group: { _id: key('startsAt'), sponsored: { $sum: '$feeAmount' } } },
    ]),
  ]);
  const rows = new Map();
  for (const set of [orders, children, refunds, sponsored]) {
    for (const r of set) {
      const k = r._id ?? 'all';
      rows.set(k, { ...(rows.get(k) || { ...ZERO }), ...r, _id: undefined });
    }
  }
  for (const [k, r] of rows) {
    delete r._id;
    r.platformRevenue = r.commission + r.convenienceFee + r.sponsored;
    r.bucket = k;
  }
  return rows;
}
const withZero = (row = {}) => {
  const r = { ...ZERO, ...row };
  r.platformRevenue = r.commission + r.convenienceFee + r.sponsored;
  return r;
};

function fillDays(rowsByDay, range) {
  const keys = [...rowsByDay.keys()].sort();
  const from = range.all ? keys[0] : range.from;
  const to = range.all ? keys[keys.length - 1] : range.to;
  if (!from) return [];
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push({ ...withZero(rowsByDay.get(d)), bucket: d });
  return out;
}

// ---- revenue over time (daily / weekly / monthly) ----
async function revenueReport(query) {
  const period = str(query.period) || 'daily';
  if (!PERIODS[period]) throw new AppError('Validation failed', 400, { period: 'Use daily, weekly or monthly' });
  const range = parseRange(query);
  const rows = await facts(range, PERIODS[period]);
  const series = period === 'daily' ? fillDays(rows, range) : [...rows.values()].sort((a, b) => a.bucket.localeCompare(b.bucket)).map(withZero);
  const totals = withZero(series.reduce((t, r) => { for (const k of Object.keys(ZERO)) t[k] = (t[k] || 0) + r[k]; return t; }, {}));
  return { period, range, timezone: TZ, series, totals };
}

// ---- headline numbers ----
async function summary(query) {
  const range = parseRange(query);
  const [rows, statusRows, customers, restaurants, ledger] = await Promise.all([
    facts(range, null),
    Order.aggregate([{ $match: inRange('createdAt', range) }, { $group: { _id: '$overallStatus', count: { $sum: 1 }, value: { $sum: '$totalAmount' } } }]),
    User.countDocuments({ role: ROLES.CUSTOMER }),
    Restaurant.aggregate([{ $group: { _id: '$isActive', n: { $sum: 1 } } }]),
    settlementLedger(),
  ]);
  const t = withZero(rows.get('all'));
  const active = restaurants.find((r) => r._id === true)?.n || 0;
  const inactive = restaurants.find((r) => r._id === false)?.n || 0;
  return {
    range, timezone: TZ,
    customers: { total: customers },
    restaurants: { total: active + inactive, active, inactive },
    orders: { total: t.orders, completed: t.completedOrders, pending: t.pendingOrders, cancelled: t.cancelledOrders, byStatus: Object.fromEntries(statusRows.map((s) => [s._id, { count: s.count, value: s.value }])) },
    money: {
      grossOrderValue: t.grossOrderValue, // what customers paid (food + tax + convenience fee)
      refunds: t.refunds, refundCount: t.refundCount,
      netOrderValue: t.grossOrderValue - t.refunds,
      grossFoodSales: t.grossFoodSales,
      commissionRevenue: t.commission, convenienceFeeRevenue: t.convenienceFee, sponsoredRevenue: t.sponsored,
      platformRevenue: t.platformRevenue,
      restaurantPayable: t.restaurantPayable,
      taxCollected: t.taxCollected,
    },
    settlements: ledger, // balances: not limited to the date range
  };
}

// Balances owed to restaurants. Money is only owed once the restaurant marked the order COMPLETED (collected by the customer).
//   inProgress  : confirmed but not yet handed over (not settleable yet)
//   earned      : handed over (payable to the restaurant)
//   settled     : earned amounts marked as SIMULATED_SETTLED (a bookkeeping mark - no bank transfer ever happened)
//   outstanding : earned - settled
async function settlementLedger(restaurantId) {
  const match = restaurantId ? { restaurantId } : {};
  const [children, settled] = await Promise.all([
    RestaurantOrder.aggregate([
      { $match: { preparationStatus: { $in: CONFIRMED }, ...match } },
      { $group: { _id: '$restaurantId', inProgress: sumIf({ $ne: ['$preparationStatus', 'COMPLETED'] }, '$restaurantPayableAmount'), earned: sumIf({ $eq: ['$preparationStatus', 'COMPLETED'] }, '$restaurantPayableAmount') } },
    ]),
    Settlement.aggregate([{ $match: { status: 'SIMULATED_SETTLED', ...match } }, { $group: { _id: '$restaurantId', settled: { $sum: '$netAmount' } } }]),
  ]);
  const byRestaurant = new Map();
  for (const c of children) byRestaurant.set(String(c._id), { restaurantId: c._id, inProgress: c.inProgress, earned: c.earned, settled: 0 });
  for (const s of settled) {
    const row = byRestaurant.get(String(s._id)) || { restaurantId: s._id, inProgress: 0, earned: 0, settled: 0 };
    row.settled = s.settled;
    byRestaurant.set(String(s._id), row);
  }
  const rows = [...byRestaurant.values()].map((r) => ({ ...r, outstanding: r.earned - r.settled }));
  const total = rows.reduce((t, r) => ({ inProgress: t.inProgress + r.inProgress, earned: t.earned + r.earned, settled: t.settled + r.settled, outstanding: t.outstanding + r.outstanding }), { inProgress: 0, earned: 0, settled: 0, outstanding: 0 });
  return { ...total, simulated: true, rows };
}

// ---- per-restaurant statistics ----
async function restaurantRows(range, only) {
  const match = { ...(only ? { restaurantId: only } : {}), ...inRange('createdAt', range) };
  const stats = await RestaurantOrder.aggregate([
    { $match: match },
    { $group: {
      _id: '$restaurantId',
      totalOrders: { $sum: 1 },
      confirmedOrders: sumIf({ $in: ['$preparationStatus', CONFIRMED] }),
      rejectedOrders: sumIf({ $eq: ['$preparationStatus', 'REJECTED'] }),
      completedOrders: sumIf({ $eq: ['$preparationStatus', 'COMPLETED'] }),
      grossFoodSales: sumIf({ $in: ['$preparationStatus', CONFIRMED] }, foodValue),
      commission: sumIf({ $in: ['$preparationStatus', CONFIRMED] }, '$commissionAmount'),
      restaurantPayable: sumIf({ $in: ['$preparationStatus', CONFIRMED] }, '$restaurantPayableAmount'),
      refunds: { $sum: { $ifNull: ['$refundedAmount', 0] } },
    } },
  ]);
  const byId = new Map(stats.map((s) => [String(s._id), s]));
  const restaurants = await Restaurant.find(only ? { _id: only } : {}).select('name isActive commissionPercentage').sort({ name: 1 });
  return restaurants.map((r) => {
    const s = byId.get(String(r._id)) || {};
    const confirmed = s.confirmedOrders || 0;
    const sales = s.grossFoodSales || 0;
    return {
      restaurantId: r._id, name: r.name, isActive: r.isActive, commissionPercentage: r.commissionPercentage,
      totalOrders: s.totalOrders || 0, confirmedOrders: confirmed, rejectedOrders: s.rejectedOrders || 0, completedOrders: s.completedOrders || 0,
      grossFoodSales: sales, commission: s.commission || 0, restaurantPayable: s.restaurantPayable || 0, refunds: s.refunds || 0,
      averageOrderValue: confirmed ? Math.round(sales / confirmed) : 0,
      acceptanceRate: s.totalOrders ? Math.round(((confirmed) / s.totalOrders) * 1000) / 10 : null,
    };
  });
}

async function restaurantSales(query) {
  const range = parseRange(query);
  const rows = (await restaurantRows(range)).sort((a, b) => b.grossFoodSales - a.grossFoodSales || a.name.localeCompare(b.name));
  const totals = rows.reduce((t, r) => { for (const k of ['totalOrders', 'confirmedOrders', 'rejectedOrders', 'completedOrders', 'grossFoodSales', 'commission', 'restaurantPayable', 'refunds']) t[k] = (t[k] || 0) + r[k]; return t; }, {});
  return { range, timezone: TZ, rows, totals };
}

async function restaurantDetail(id, query) {
  const restaurant = await Restaurant.findById(id).select('name isActive commissionPercentage');
  if (!restaurant) throw new AppError('Restaurant not found', 404);
  const range = parseRange(query);
  const oid = restaurant._id;
  const [[row], daily, topItems, ledger] = await Promise.all([
    restaurantRows(range, oid),
    RestaurantOrder.aggregate([
      { $match: { restaurantId: oid, preparationStatus: { $in: CONFIRMED }, ...inRange('createdAt', range) } },
      { $group: { _id: bucketOf('createdAt', 'day'), orders: { $sum: 1 }, grossFoodSales: { $sum: foodValue }, commission: { $sum: '$commissionAmount' } } },
    ]),
    RestaurantOrder.aggregate([
      { $match: { restaurantId: oid, preparationStatus: { $in: CONFIRMED }, ...inRange('createdAt', range) } },
      { $unwind: '$items' },
      { $group: { _id: '$items.menuItemId', name: { $first: '$items.name' }, quantity: { $sum: '$items.quantity' }, revenue: { $sum: '$items.lineTotal' } } },
      { $sort: { quantity: -1, revenue: -1, name: 1 } },
      { $limit: 5 },
    ]),
    settlementLedger(oid),
  ]);
  const byDay = new Map(daily.map((d) => [d._id, { bucket: d._id, orders: d.orders, grossFoodSales: d.grossFoodSales, commission: d.commission }]));
  const keys = [...byDay.keys()].sort();
  const from = range.all ? keys[0] : range.from;
  const to = range.all ? keys[keys.length - 1] : range.to;
  const series = [];
  if (from) for (let d = from; d <= to; d = addDays(d, 1)) series.push(byDay.get(d) || { bucket: d, orders: 0, grossFoodSales: 0, commission: 0 });
  return { range, timezone: TZ, restaurant: row, series, topItems: topItems.map((i) => ({ menuItemId: i._id, name: i.name, quantity: i.quantity, revenue: i.revenue })), settlement: { ...ledger, rows: undefined } };
}

// ---- commission report: per restaurant + every commission line ----
async function commissionReport(query) {
  const range = parseRange(query);
  const only = restaurantFilter(query);
  const { page, limit, skip } = pageArgs(query);
  const match = { preparationStatus: { $in: CONFIRMED }, ...only, ...inRange('createdAt', range) };
  const [byRestaurant, total, lines] = await Promise.all([
    restaurantRows(range, only.restaurantId),
    RestaurantOrder.countDocuments(match),
    RestaurantOrder.aggregate([
      { $match: match },
      { $sort: { createdAt: -1, _id: -1 } },
      { $skip: skip }, { $limit: limit },
      { $project: { orderNumber: 1, restaurantId: 1, restaurantName: '$restaurantNameSnapshot', createdAt: 1, status: '$preparationStatus', commissionPercentage: '$commissionPercentageSnapshot', commissionBase: foodValue, commissionAmount: 1, restaurantPayableAmount: 1 } },
    ]),
  ]);
  const rows = byRestaurant.filter((r) => r.confirmedOrders > 0 || only.restaurantId).map((r) => ({ restaurantId: r.restaurantId, name: r.name, currentCommissionPercentage: r.commissionPercentage, confirmedOrders: r.confirmedOrders, grossFoodSales: r.grossFoodSales, commission: r.commission, restaurantPayable: r.restaurantPayable }));
  const totals = rows.reduce((t, r) => ({ confirmedOrders: t.confirmedOrders + r.confirmedOrders, grossFoodSales: t.grossFoodSales + r.grossFoodSales, commission: t.commission + r.commission, restaurantPayable: t.restaurantPayable + r.restaurantPayable }), { confirmedOrders: 0, grossFoodSales: 0, commission: 0, restaurantPayable: 0 });
  return { range, timezone: TZ, totals, byRestaurant: rows, lines, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
}

// ---- refund report ----
async function refundReport(query) {
  const range = parseRange(query);
  const only = restaurantFilter(query);
  const { page, limit, skip } = pageArgs(query);
  const child = only.restaurantId ? await RestaurantOrder.distinct('_id', { restaurantId: only.restaurantId }) : null;
  const match = { status: 'PROCESSED', ...(child ? { restaurantOrderId: { $in: child } } : {}), ...inRange('createdAt', range) };
  const [[t], byRestaurant, total, lines] = await Promise.all([
    Refund.aggregate([{ $match: match }, { $group: { _id: null, amount: { $sum: '$amount' }, count: { $sum: 1 }, convenienceFeeRefunds: sumIf('$includesConvenienceFee') } }]).then((r) => (r.length ? r : [{}])),
    Refund.aggregate([
      { $match: match },
      { $lookup: { from: RestaurantOrder.collection.name, localField: 'restaurantOrderId', foreignField: '_id', as: 'c' } },
      { $unwind: '$c' },
      { $group: { _id: '$c.restaurantId', name: { $first: '$c.restaurantNameSnapshot' }, amount: { $sum: '$amount' }, count: { $sum: 1 } } },
      { $sort: { amount: -1, name: 1 } },
    ]),
    Refund.countDocuments(match),
    Refund.aggregate([
      { $match: match },
      { $sort: { createdAt: -1, _id: -1 } },
      { $skip: skip }, { $limit: limit },
      { $lookup: { from: RestaurantOrder.collection.name, localField: 'restaurantOrderId', foreignField: '_id', as: 'c' } },
      { $unwind: '$c' },
      { $project: { amount: 1, reason: 1, createdAt: 1, includesConvenienceFee: 1, simulated: 1, orderNumber: '$c.orderNumber', restaurantId: '$c.restaurantId', restaurantName: '$c.restaurantNameSnapshot' } },
    ]),
  ]);
  return {
    range, timezone: TZ,
    totals: { amount: t.amount || 0, count: t.count || 0, convenienceFeeRefunds: t.convenienceFeeRefunds || 0 },
    byRestaurant: byRestaurant.map((r) => ({ restaurantId: r._id, name: r.name, amount: r.amount, count: r.count })),
    lines, pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  };
}

// ---- popular food categories (by quantity sold, confirmed orders only) ----
async function popularCategories(range, limit = 8) {
  return RestaurantOrder.aggregate([
    { $match: { preparationStatus: { $in: CONFIRMED }, ...inRange('createdAt', range) } },
    { $unwind: '$items' },
    { $lookup: { from: MenuItem.collection.name, localField: 'items.menuItemId', foreignField: '_id', as: 'mi' } },
    { $lookup: { from: require('../models/MenuCategory').collection.name, localField: 'mi.categoryId', foreignField: '_id', as: 'cat' } },
    { $group: { _id: { $toLower: { $ifNull: [{ $first: '$cat.name' }, 'Uncategorised'] } }, name: { $first: { $ifNull: [{ $first: '$cat.name' }, 'Uncategorised'] } }, quantity: { $sum: '$items.quantity' }, revenue: { $sum: '$items.lineTotal' } } },
    { $sort: { quantity: -1, revenue: -1, name: 1 } },
    { $limit: limit },
    { $project: { _id: 0, name: 1, quantity: 1, revenue: 1 } },
  ]);
}

// ---- everything the dashboard charts need in one call ----
async function charts(query) {
  const range = parseRange(query);
  const [rows, restaurants, categories] = await Promise.all([facts(range, 'day'), restaurantRows(range), popularCategories(range)]);
  const series = fillDays(rows, range).map((r) => ({ date: r.bucket, orders: r.orders, grossOrderValue: r.grossOrderValue, platformRevenue: r.platformRevenue, commission: r.commission, convenienceFee: r.convenienceFee, sponsored: r.sponsored, refunds: r.refunds }));
  const restaurantSalesRows = restaurants.filter((r) => r.grossFoodSales > 0).sort((a, b) => b.grossFoodSales - a.grossFoodSales).map((r) => ({ name: r.name, grossFoodSales: r.grossFoodSales, commission: r.commission }));
  return { range, timezone: TZ, ordersOverTime: series, revenueOverTime: series, restaurantSales: restaurantSalesRows, popularCategories: categories };
}

module.exports = { TZ, parseRange, inRange, summary, revenueReport, restaurantSales, restaurantDetail, restaurantRows, commissionReport, refundReport, charts, settlementLedger, popularCategories };
