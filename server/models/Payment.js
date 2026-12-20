const mongoose = require('mongoose');

const PAYMENT_STATUS = Object.freeze(['PENDING', 'SUCCESS', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED']);
const PAYMENT_METHODS = Object.freeze(['CARD', 'UPI', 'NETBANKING', 'WALLET']);

const paymentSchema = new mongoose.Schema(
  {
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', default: null, index: true }, // set once the order exists
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    amount: { type: Number, required: true, min: 1, validate: Number.isInteger }, // paise
    paymentMethod: { type: String, enum: PAYMENT_METHODS, required: true },
    transactionId: { type: String, required: true, unique: true },
    status: { type: String, enum: PAYMENT_STATUS, default: 'PENDING', required: true },
    idempotencyKey: { type: String, required: true }, // one checkout attempt = one key (duplicate submits are replayed)
    failureReason: String,
    refundedAmount: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    simulated: { type: Boolean, default: true }, // development-only gateway
  },
  { timestamps: true },
);

paymentSchema.index({ userId: 1, idempotencyKey: 1 }, { unique: true });
// At most one in-flight payment per customer: blocks double-submits that use different keys.
paymentSchema.index({ userId: 1 }, { unique: true, partialFilterExpression: { status: 'PENDING' }, name: 'one_pending_payment_per_user' });

module.exports = mongoose.model('Payment', paymentSchema);
module.exports.PAYMENT_STATUS = PAYMENT_STATUS;
module.exports.PAYMENT_METHODS = PAYMENT_METHODS;
