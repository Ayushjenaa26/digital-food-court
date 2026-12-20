const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const env = require('../config/env');
const Cart = require('../models/Cart');
const Payment = require('../models/Payment');
const Order = require('../models/Order');
const { PAYMENT_METHODS } = require('../models/Payment');
const checkout = require('../services/checkout.service');
const { toCustomerPricing } = require('../services/pricing.service');

// GET /api/checkout - server-side priced summary of the current cart (nothing is stored)
exports.preview = asyncHandler(async (req, res) => {
  const cart = await Cart.findOne({ userId: req.user._id });
  const pricing = await checkout.priceCart(cart && cart.items);
  const { name, email, phone } = req.user;
  res.json({
    success: true,
    customer: { name, email, phone },
    pricing: toCustomerPricing(pricing),
    simulation: { enabled: env.simulatedPayments, methods: PAYMENT_METHODS },
  });
});

// POST /api/checkout/pay { idempotencyKey, paymentMethod, simulateOutcome }
exports.pay = asyncHandler(async (req, res) => {
  const result = await checkout.pay(req.user._id, req.body || {});
  const payment = checkout.paymentView(result.payment);
  if (!result.order) {
    return res.status(402).json({ success: false, message: `Payment failed: ${payment.failureReason || 'declined'}. You were not charged and no order was created.`, duplicate: result.duplicate, payment });
  }
  res.status(result.duplicate ? 200 : 201).json({ success: true, duplicate: result.duplicate, payment, ...result.order });
});

// GET /api/payments/:id (own payments only)
exports.getPayment = asyncHandler(async (req, res) => {
  const payment = await Payment.findOne({ _id: req.params.id, userId: req.user._id });
  if (!payment) throw new AppError('Payment not found', 404);
  res.json({ success: true, payment: checkout.paymentView(payment) });
});

// GET /api/orders/:id (own orders only) - parent order + one entry per restaurant
exports.getOrder = asyncHandler(async (req, res) => {
  const order = await Order.findOne({ _id: req.params.id, customerId: req.user._id });
  if (!order) throw new AppError('Order not found', 404);
  const payment = await Payment.findById(order.paymentId);
  res.json({ success: true, ...(await checkout.loadOrderResult(order._id, payment)) });
});

// POST /api/orders/:id/cancel - only while no restaurant has accepted anything yet
exports.cancelOrder = asyncHandler(async (req, res) => {
  const result = await require('../services/orderCancel.service').cancelOrder(req.user._id, req.params.id);
  res.json({ success: true, ...result, ...(await checkout.loadOrderResult(req.params.id, await Payment.findOne({ orderId: req.params.id }))) });
});
