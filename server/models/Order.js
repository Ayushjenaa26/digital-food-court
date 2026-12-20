const mongoose = require('mongoose');

const OVERALL_STATUS = Object.freeze(['PLACED', 'PREPARING', 'PARTIALLY_COMPLETED', 'COMPLETED', 'CANCELLED']);

// Parent order: one per successful checkout, spanning every restaurant in the cart.
const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true }, // human readable, e.g. DFC-7K3QX9PA
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    totalAmount: { type: Number, required: true, min: 1, validate: Number.isInteger }, // paise, what the customer paid
    paymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment', required: true, unique: true },
    overallStatus: { type: String, enum: OVERALL_STATUS, default: 'PLACED', required: true },
    pricing: {
      subtotal: Number,
      discount: Number,
      tax: Number,
      convenienceFee: Number,
      taxLabel: String,
      taxRatePercent: Number,
      discountPercent: Number,
    },
    statusRevision: { type: Number, default: 0 }, // bumped on every child status change so concurrent updates conflict instead of overwriting
    restaurantOrderIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'RestaurantOrder' }],
  },
  { timestamps: true },
);

module.exports = mongoose.model('Order', orderSchema);
module.exports.OVERALL_STATUS = OVERALL_STATUS;
