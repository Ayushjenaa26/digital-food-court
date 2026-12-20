const mongoose = require('mongoose');
const AppError = require('../utils/AppError');
const Order = require('../models/Order');
const RestaurantOrder = require('../models/RestaurantOrder');
const Payment = require('../models/Payment');
const Refund = require('../models/Refund');
const { runInTransaction } = require('./transaction');
const notifications = require('./notification.service');

// ---- workflow ------------------------------------------------------------------------------
// target status -> the ONLY status it may be reached from. No skipping, no going back.
const ALLOWED_FROM = Object.freeze({
  ACCEPTED: 'PENDING',
  REJECTED: 'PENDING', // a restaurant can only turn down an order it has not accepted yet
  PREPARING: 'ACCEPTED',
  READY_FOR_PICKUP: 'PREPARING',
  COMPLETED: 'READY_FOR_PICKUP', // the customer collected it from the restaurant
});

// Dashboard sections -> statuses
const GROUPS = Object.freeze({
  new: ['PENDING'],
  accepted: ['ACCEPTED'],
  preparing: ['PREPARING'],
  ready: ['READY_FOR_PICKUP'],
  completed: ['COMPLETED'],
  rejected: ['REJECTED'],
  history: ['COMPLETED', 'REJECTED'],
});
const GROUP_OF = { PENDING: 'new', ACCEPTED: 'accepted', PREPARING: 'preparing', READY_FOR_PICKUP: 'ready', COMPLETED: 'completed', REJECTED: 'rejected' };
const CONFIRMED = ['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'COMPLETED']; // accepted at some point and not rejected

const STAGE = { PENDING: 0, ACCEPTED: 1, PREPARING: 2, READY_FOR_PICKUP: 3, COMPLETED: 4 };

// Parent order status, derived from its restaurant orders only. Every restaurant works (and is collected from) on
// its own; rejected ones are ignored (they are refunded) so the rest keep going.
//   CANCELLED            every restaurant rejected
//   COMPLETED            every non-rejected restaurant order is COMPLETED
//   PARTIALLY_COMPLETED  at least one is COMPLETED, others are still open
//   PREPARING            at least one restaurant has accepted, none completed yet
//   PLACED               nothing accepted yet
function aggregateStatus(children) {
  const active = children.filter((c) => c.preparationStatus !== 'REJECTED');
  if (!active.length) return 'CANCELLED';
  const stages = active.map((c) => STAGE[c.preparationStatus]);
  const done = stages.filter((s) => s === 4).length;
  if (done === active.length) return 'COMPLETED';
  if (done > 0) return 'PARTIALLY_COMPLETED';
  return Math.max(...stages) >= 1 ? 'PREPARING' : 'PLACED';
}

// What the customer paid for one restaurant's part of the order (food after discount + its tax).
const childTotal = (c) => c.subtotal - c.discountAmount + c.taxAmount;

// ---- state change (one transaction: child + parent + refund stay consistent) ----------------
// `restaurantId` MUST come from the authenticated account (req.restaurant), never from the request.
async function applyStatusChange(restaurantId, id, to, reason) {
  const from = ALLOWED_FROM[to];
  if (!from) throw new AppError(`Status must be one of ${Object.keys(ALLOWED_FROM).join(', ')}`, 400);
  let cleanReason;
  if (to === 'REJECTED') {
    cleanReason = typeof reason === 'string' ? reason.trim() : '';
    if (cleanReason.length < 3 || cleanReason.length > 300) throw new AppError('Please give a reason (3-300 characters) for rejecting the order', 400, { reason: 'Reason is required (3-300 characters)' });
  }

  return runInTransaction(async (session) => {
    const child = await RestaurantOrder.findOne({ _id: id, restaurantId }).session(session);
    if (!child) throw new AppError('Order not found', 404); // other restaurants' orders look exactly like missing ones
    if (child.preparationStatus !== from) {
      throw new AppError(`Cannot change an order from ${child.preparationStatus} to ${to}. It must be ${from} first`, 409);
    }
    const now = new Date();
    const set = { preparationStatus: to };

    let refund = null;
    if (to === 'REJECTED') {
      const order = await Order.findById(child.parentOrderId).session(session);
      const siblings = await RestaurantOrder.find({ parentOrderId: child.parentOrderId, _id: { $ne: child._id } }).session(session);
      const everyoneRejected = siblings.every((s) => s.preparationStatus === 'REJECTED');
      // The convenience fee is only given back when nothing at all will be served.
      const fee = everyoneRejected ? order.pricing.convenienceFee || 0 : 0;
      const amount = childTotal(child) + fee;
      const payment = await Payment.findById(order.paymentId).session(session);
      const refundedTotal = Math.min(payment.amount, payment.refundedAmount + amount);

      Object.assign(set, {
        rejectionReason: cleanReason,
        rejectedAt: now,
        refundedAmount: amount,
        commissionReversedAmount: child.commissionAmount, // the platform gives back the commission it would have kept
        payableReversedAmount: child.restaurantPayableAmount,
      });
      [refund] = await Refund.create(
        [{ paymentId: payment._id, orderId: order._id, restaurantOrderId: child._id, userId: order.customerId, amount, includesConvenienceFee: fee > 0, reason: cleanReason, status: 'PROCESSED', processedAt: now }],
        { session },
      );
      await Payment.updateOne(
        { _id: payment._id },
        { $set: { refundedAmount: refundedTotal, status: refundedTotal >= payment.amount ? 'REFUNDED' : 'PARTIALLY_REFUNDED' } },
        { session },
      );
    }

    // Conditional write: if two requests race, only one still matches `from`.
    const res = await RestaurantOrder.updateOne(
      { _id: child._id, restaurantId, preparationStatus: from },
      { $set: set, $push: { statusHistory: { status: to, at: now } } },
      { session },
    );
    if (!res.modifiedCount) throw new AppError('This order was just updated by someone else. Refresh and try again', 409);

    // Parent aggregate. Always written (revision bump) so two restaurants updating at once can't overwrite each other.
    const before = await Order.findById(child.parentOrderId).select('overallStatus').session(session);
    const children = await RestaurantOrder.find({ parentOrderId: child.parentOrderId }).session(session);
    const overallStatus = aggregateStatus(children);
    await Order.updateOne({ _id: child.parentOrderId }, { $set: { overallStatus }, $inc: { statusRevision: 1 } }, { session });

    return { id: child._id, status: to, overallStatus, previousOverall: before.overallStatus, refund: refund && { amount: refund.amount, includesConvenienceFee: refund.includesConvenienceFee } };
  });
}

// Same as applyStatusChange, then tells the people involved. Notifications are written after the commit and can
// never make a successful status change fail. `by: 'CUSTOMER'` marks a cancellation made by the customer.
async function changeStatus(restaurantId, id, to, reason, { by } = {}) {
  const result = await applyStatusChange(restaurantId, id, to, reason);
  await notifications.statusChanged(result, { by });
  return result;
}

// ---- reading -------------------------------------------------------------------------------
// The restaurant sees its own order plus just enough about the parent: no customer contact details and
// nothing else about the customer.
const POPULATE = { path: 'parentOrderId', select: 'orderNumber createdAt customerId', populate: { path: 'customerId', select: 'name' } };

function view(c) {
  const parent = c.parentOrderId && c.parentOrderId.orderNumber ? c.parentOrderId : null;
  const full = String((parent && parent.customerId && parent.customerId.name) || 'Customer');
  return {
    _id: c._id,
    orderNumber: c.orderNumber,
    parentOrderNumber: parent && parent.orderNumber,
    pickupReference: parent && parent.orderNumber, // what the customer quotes when collecting
    customerFirstName: full.split(' ')[0],
    status: c.preparationStatus,
    items: c.items,
    itemCount: c.items.reduce((s, i) => s + i.quantity, 0),
    subtotal: c.subtotal,
    discountAmount: c.discountAmount,
    taxAmount: c.taxAmount,
    commissionPercentage: c.commissionPercentageSnapshot,
    commissionAmount: c.commissionAmount,
    restaurantPayableAmount: c.restaurantPayableAmount,
    rejectionReason: c.rejectionReason,
    refundedAmount: c.refundedAmount,
    commissionReversedAmount: c.commissionReversedAmount,
    statusHistory: c.statusHistory,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
}

async function counts(restaurantId) {
  const rows = await RestaurantOrder.aggregate([{ $match: { restaurantId: new mongoose.Types.ObjectId(String(restaurantId)) } }, { $group: { _id: '$preparationStatus', n: { $sum: 1 } } }]);
  const out = { new: 0, accepted: 0, preparing: 0, ready: 0, completed: 0, rejected: 0 };
  for (const r of rows) out[GROUP_OF[r._id]] = r.n;
  return out;
}

async function list(restaurantId, { group = 'new', page = 1, limit = 20 } = {}) {
  const statuses = GROUPS[group];
  if (!statuses) throw new AppError(`group must be one of ${Object.keys(GROUPS).join(', ')}`, 400);
  page = Math.max(1, parseInt(page, 10) || 1);
  limit = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));
  const filter = { restaurantId, preparationStatus: { $in: statuses } };
  const active = !['history', 'completed', 'rejected'].includes(group);
  const [docs, total] = await Promise.all([
    RestaurantOrder.find(filter).sort({ createdAt: active ? 1 : -1 }).skip((page - 1) * limit).limit(limit).populate(POPULATE), // live queues: oldest first
    RestaurantOrder.countDocuments(filter),
  ]);
  return { orders: docs.map(view), total, page, pages: Math.max(1, Math.ceil(total / limit)), counts: await counts(restaurantId) };
}

async function getOne(restaurantId, id) {
  const doc = await RestaurantOrder.findOne({ _id: id, restaurantId }).populate(POPULATE);
  if (!doc) throw new AppError('Order not found', 404);
  return view(doc);
}

// Sales figures are based on CONFIRMED orders (accepted or later). Rejected orders earn nothing: their commission
// and payable were reversed and the customer was refunded. Pending orders are not counted until accepted.
async function summary(restaurantId) {
  const rows = await RestaurantOrder.aggregate([
    { $match: { restaurantId: new mongoose.Types.ObjectId(String(restaurantId)) } },
    {
      $group: {
        _id: '$preparationStatus',
        orders: { $sum: 1 },
        sales: { $sum: { $subtract: ['$subtotal', '$discountAmount'] } }, // food value after discount, before tax
        commission: { $sum: '$commissionAmount' },
        payable: { $sum: '$restaurantPayableAmount' },
        refunded: { $sum: '$refundedAmount' },
        commissionReversed: { $sum: '$commissionReversedAmount' },
      },
    },
  ]);
  const by = Object.fromEntries(rows.map((r) => [r._id, r]));
  const sum = (statuses, key) => statuses.reduce((s, st) => s + ((by[st] && by[st][key]) || 0), 0);
  const rejected = by.REJECTED || { orders: 0, sales: 0 };
  return {
    totalOrders: rows.reduce((s, r) => s + r.orders, 0),
    pendingOrders: sum(['PENDING'], 'orders'),
    acceptedOrders: sum(CONFIRMED, 'orders'), // accepted at some point and not rejected (includes completed)
    inProgressOrders: sum(['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP'], 'orders'),
    rejectedOrders: rejected.orders,
    completedOrders: sum(['COMPLETED'], 'orders'),
    totalSales: sum(CONFIRMED, 'sales'),
    commissionDeducted: sum(CONFIRMED, 'commission'),
    estimatedPayable: sum(CONFIRMED, 'payable'),
    rejectedSalesValue: rejected.sales, // food value turned away
    refundedToCustomers: sum(['REJECTED'], 'refunded'),
    commissionReversed: sum(['REJECTED'], 'commissionReversed'),
  };
}

module.exports = { ALLOWED_FROM, GROUPS, CONFIRMED, aggregateStatus, childTotal, changeStatus, list, getOne, summary, view, counts };
