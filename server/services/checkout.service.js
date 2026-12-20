const crypto = require('crypto');
const AppError = require('../utils/AppError');
const Cart = require('../models/Cart');
const Restaurant = require('../models/Restaurant');
const Payment = require('../models/Payment');
const Order = require('../models/Order');
const RestaurantOrder = require('../models/RestaurantOrder');
const { PAYMENT_METHODS } = require('../models/Payment');
const { buildCheckoutLines } = require('./menu.service');
const { calculatePricing } = require('./pricing.service');
const gateway = require('./paymentGateway.service');
const notifications = require('./notification.service');
const { runInTransaction } = require('./transaction');

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O/1/I/L - easy to read out
const code = (n) => Array.from(crypto.randomBytes(n), (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
const PENDING_TIMEOUT_MS = 2 * 60 * 1000;

// Prices a cart entirely from MongoDB (never from the client): live prices, availability, restaurant status,
// commission rates. Throws 400 for an empty cart and 409 (with a reasons list) when something can't be ordered.
async function priceCart(cartItems) {
  if (!cartItems || !cartItems.length) throw new AppError('Your cart is empty', 400);
  const lines = await buildCheckoutLines(cartItems.map((i) => ({ menuItemId: String(i.menuItemId), quantity: i.quantity })));
  const restaurants = await Restaurant.find({ _id: { $in: [...new Set(lines.map((l) => String(l.restaurantId)))] } });
  const commission = new Map(restaurants.map((r) => [String(r._id), r.commissionPercentage]));

  const groups = new Map(); // keeps first-added order
  for (const l of lines) {
    const key = String(l.restaurantId);
    if (!groups.has(key)) groups.set(key, { restaurantId: l.restaurantId, restaurantName: l.restaurantName, commissionPercentage: commission.get(key), items: [] });
    groups.get(key).items.push({ menuItemId: l.menuItemId, name: l.name, unitPrice: l.unitPrice, quantity: l.quantity, lineTotal: l.lineTotal });
  }
  return calculatePricing([...groups.values()]);
}

// ---- views (what the customer may see: no commission / payable figures) ----------------------
const paymentView = (p) => ({
  _id: p._id,
  orderId: p.orderId,
  amount: p.amount,
  paymentMethod: p.paymentMethod,
  transactionId: p.transactionId,
  status: p.status,
  failureReason: p.failureReason,
  refundedAmount: p.refundedAmount,
  simulated: p.simulated,
  createdAt: p.createdAt,
});

const orderView = (order, restaurantOrders, payment, locations) => ({
  order: {
    _id: order._id,
    orderNumber: order.orderNumber,
    totalAmount: order.totalAmount,
    overallStatus: order.overallStatus,
    pricing: order.pricing,
    createdAt: order.createdAt,
  },
  restaurantOrders: restaurantOrders.map((r) => ({
    _id: r._id,
    orderNumber: r.orderNumber,
    restaurantId: r.restaurantId,
    restaurantName: r.restaurantNameSnapshot,
    items: r.items,
    subtotal: r.subtotal,
    discountAmount: r.discountAmount,
    taxAmount: r.taxAmount,
    total: r.subtotal - r.discountAmount + r.taxAmount,
    preparationStatus: r.preparationStatus,
    restaurantLocation: (locations && locations.get(String(r.restaurantId))) || '', // where the customer collects this part of the order
    rejectionReason: r.rejectionReason,
    refundedAmount: r.refundedAmount,
  })),
  payment: payment ? paymentView(payment) : undefined,
});

async function loadOrderResult(orderId, payment) {
  const order = await Order.findById(orderId);
  const children = await RestaurantOrder.find({ parentOrderId: orderId }).sort({ orderNumber: 1 });
  const restaurants = await Restaurant.find({ _id: { $in: children.map((c) => c.restaurantId) } }).select('location');
  return orderView(order, children, payment, new Map(restaurants.map((r) => [String(r._id), r.location])));
}

// ---- order creation ---------------------------------------------------------------------------
// Runs inside ONE transaction: verify payment -> claim the cart -> re-price -> create parent + child orders.
// If anything throws, MongoDB rolls everything back (including the cart claim), so nothing is half-created.
async function placeOrder(paymentId, session) {
  const payment = await Payment.findById(paymentId).session(session);
  if (!payment || payment.status !== 'SUCCESS') throw new AppError('Payment has not been confirmed', 409); // verified from the DB, never from the client
  if (payment.orderId) return { orderId: payment.orderId, created: false };

  // Atomically empty the cart. Whoever empties it owns these items - a second checkout finds nothing.
  const cart = await Cart.findOneAndUpdate({ userId: payment.userId, 'items.0': { $exists: true } }, { $set: { items: [] } }, { returnDocument: 'before', session });
  if (!cart) throw new AppError('Your cart is empty or was already checked out', 409);

  const pricing = await priceCart(cart.items);
  if (pricing.total !== payment.amount) throw new AppError('Prices changed while you were paying. Please review your cart and try again', 409);

  const order = new Order({
    orderNumber: `DFC-${code(8)}`,
    customerId: payment.userId,
    totalAmount: pricing.total,
    paymentId: payment._id,
    pricing: {
      subtotal: pricing.subtotal,
      discount: pricing.discount,
      tax: pricing.tax,
      convenienceFee: pricing.convenienceFee,
      taxLabel: pricing.rates.taxLabel,
      taxRatePercent: pricing.rates.taxRatePercent,
      discountPercent: pricing.rates.discountPercent,
    },
  });
  const children = pricing.restaurants.map(
    (r, i) =>
      new RestaurantOrder({
        parentOrderId: order._id,
        orderNumber: `${order.orderNumber}-${i + 1}`,
        restaurantId: r.restaurantId,
        restaurantNameSnapshot: r.restaurantName,
        items: r.items,
        subtotal: r.subtotal,
        discountAmount: r.discount,
        taxAmount: r.tax,
        commissionPercentageSnapshot: r.commissionPercentage,
        commissionAmount: r.commissionAmount,
        restaurantPayableAmount: r.restaurantPayableAmount,
      }),
  );
  order.restaurantOrderIds = children.map((c) => c._id);
  await order.save({ session });
  for (const c of children) await c.save({ session });
  payment.orderId = order._id;
  await payment.save({ session });
  return { orderId: order._id, created: true };
}

// Payment is SUCCESS -> create the orders. If that fails (stock changed, price moved...) the customer must not
// keep a charge for nothing, so the payment is refunded and the cart is left untouched.
async function completeOrder(paymentId) {
  try {
    for (let attempt = 0; ; attempt++) {
      try {
        const placed = await runInTransaction((session) => placeOrder(paymentId, session));
        if (placed.created) await notifications.orderPlaced(placed.orderId); // never throws
        return placed;
      } catch (err) {
        const codeCollision = err.code === 11000 && /orderNumber/.test(`${err.message}`);
        if (!codeCollision || attempt >= 3) throw err;
      }
    }
  } catch (err) {
    const stuck = await Payment.findOne({ _id: paymentId, status: 'SUCCESS', orderId: null });
    if (stuck) {
      const refunded = await Payment.findOneAndUpdate(
        { _id: stuck._id, status: 'SUCCESS', orderId: null },
        { $set: { status: 'REFUNDED', refundedAmount: stuck.amount, failureReason: `Refunded: order could not be placed (${err.message})` } },
      );
      if (refunded) err.refunded = true;
    }
    throw err;
  }
}

const KEY_RE = /^[A-Za-z0-9_-]{8,64}$/;

// Full checkout: validate -> create PENDING payment -> (simulated) gateway -> on SUCCESS create orders.
async function pay(userId, { idempotencyKey, paymentMethod, simulateOutcome = 'SUCCESS' } = {}) {
  if (typeof idempotencyKey !== 'string' || !KEY_RE.test(idempotencyKey)) throw new AppError('idempotencyKey must be 8-64 letters, digits, - or _', 400);
  if (!PAYMENT_METHODS.includes(paymentMethod)) throw new AppError(`paymentMethod must be one of ${PAYMENT_METHODS.join(', ')}`, 400);
  if (!['SUCCESS', 'FAILED'].includes(simulateOutcome)) throw new AppError('simulateOutcome must be SUCCESS or FAILED', 400);
  gateway.assertEnabled();

  // Duplicate submit (double click, retry after a network error): replay the original result, charge nothing new.
  const prior = await Payment.findOne({ userId, idempotencyKey });
  if (prior) return replay(prior);

  const cart = await Cart.findOne({ userId });
  const pricing = await priceCart(cart && cart.items); // fails early: empty cart (400) / unavailable item (409)

  await Payment.updateMany({ userId, status: 'PENDING', createdAt: { $lt: new Date(Date.now() - PENDING_TIMEOUT_MS) } }, { $set: { status: 'FAILED', failureReason: 'Timed out' } });
  let payment;
  try {
    payment = await Payment.create({ userId, amount: pricing.total, paymentMethod, transactionId: gateway.newTransactionId(), idempotencyKey });
  } catch (err) {
    if (err.code !== 11000) throw err;
    if (err.keyPattern && err.keyPattern.idempotencyKey) return replay(await Payment.findOne({ userId, idempotencyKey })); // lost a race with the same key
    throw new AppError('Another payment is already in progress. Please wait a moment', 409);
  }

  // The cart may have been checked out by a parallel request while we were setting up. Re-verify against the
  // payment amount BEFORE charging, so a customer is never charged for a cart that no longer exists.
  try {
    const fresh = await Cart.findOne({ userId });
    const again = await priceCart(fresh && fresh.items);
    if (again.total !== payment.amount) throw new AppError('Your cart changed. Please review it and try again', 409);
  } catch (err) {
    await Payment.updateOne({ _id: payment._id, status: 'PENDING' }, { $set: { status: 'FAILED', failureReason: `Not charged: ${err.message}` } });
    throw err;
  }

  const verdict = gateway.charge({ amount: payment.amount, method: paymentMethod, outcome: simulateOutcome });
  payment = await Payment.findOneAndUpdate({ _id: payment._id, status: 'PENDING' }, { $set: { status: verdict.status, failureReason: verdict.failureReason } }, { returnDocument: 'after' });
  if (payment.status !== 'SUCCESS') return { payment, order: null, duplicate: false };

  const { orderId } = await completeOrder(payment._id);
  payment = await Payment.findById(payment._id);
  return { payment, order: await loadOrderResult(orderId, payment), duplicate: false };
}

async function replay(prior) {
  if (prior.status === 'PENDING') throw new AppError('This payment is still being processed', 409);
  if (prior.status === 'SUCCESS') {
    const { orderId } = prior.orderId ? { orderId: prior.orderId } : await completeOrder(prior._id); // recovers a crash between payment and order
    const payment = await Payment.findById(prior._id);
    return { payment, order: await loadOrderResult(orderId, payment), duplicate: true };
  }
  return { payment: prior, order: null, duplicate: true };
}

module.exports = { priceCart, pay, completeOrder, paymentView, orderView, loadOrderResult, placeOrder };
