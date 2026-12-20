const mongoose = require('mongoose');

// Simulated refund created when a restaurant rejects its part of an order. No money actually moves.
const refundSchema = new mongoose.Schema(
  {
    paymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment', required: true, index: true },
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    restaurantOrderId: { type: mongoose.Schema.Types.ObjectId, ref: 'RestaurantOrder', required: true, unique: true }, // one refund per child order
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    amount: { type: Number, required: true, min: 1, validate: Number.isInteger }, // paise
    includesConvenienceFee: { type: Boolean, default: false }, // true only when every restaurant order was rejected
    reason: { type: String, required: true },
    status: { type: String, enum: ['REQUESTED', 'PROCESSED'], default: 'PROCESSED' }, // simulated gateway processes instantly
    simulated: { type: Boolean, default: true },
    processedAt: Date,
  },
  { timestamps: true },
);

module.exports = mongoose.model('Refund', refundSchema);
