const mongoose = require('mongoose');

// Restaurant workflow: PENDING -> ACCEPTED -> PREPARING -> READY_FOR_PICKUP -> COMPLETED (or PENDING -> REJECTED).
// The customer collects the food directly from the restaurant; the restaurant marks the order COMPLETED.
const PREPARATION_STATUS = Object.freeze(['PENDING', 'ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'COMPLETED', 'REJECTED']);

const lineSchema = new mongoose.Schema(
  {
    menuItemId: { type: mongoose.Schema.Types.ObjectId, ref: 'MenuItem', required: true },
    name: { type: String, required: true }, // snapshots: later menu edits never change a placed order
    unitPrice: { type: Number, required: true, validate: Number.isInteger },
    quantity: { type: Number, required: true, min: 1, validate: Number.isInteger },
    lineTotal: { type: Number, required: true, validate: Number.isInteger },
    addons: { type: [String], default: undefined }, // add-ons are not offered yet; shown when present
  },
  { _id: false },
);

// Child order: the part of a parent order that one restaurant prepares.
const restaurantOrderSchema = new mongoose.Schema(
  {
    parentOrderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    orderNumber: { type: String, required: true, unique: true }, // parent number + suffix, e.g. DFC-7K3QX9PA-1
    restaurantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true },
    restaurantNameSnapshot: { type: String, required: true },
    items: { type: [lineSchema], validate: (v) => v.length > 0 },
    subtotal: { type: Number, required: true, validate: Number.isInteger },
    discountAmount: { type: Number, default: 0, validate: Number.isInteger },
    taxAmount: { type: Number, default: 0, validate: Number.isInteger },
    commissionPercentageSnapshot: { type: Number, required: true, min: 0, max: 100 },
    commissionAmount: { type: Number, required: true, min: 0, validate: Number.isInteger },
    restaurantPayableAmount: { type: Number, required: true, min: 0, validate: Number.isInteger },
    preparationStatus: { type: String, enum: PREPARATION_STATUS, default: 'PENDING' },
    statusHistory: {
      type: [new mongoose.Schema({ status: { type: String, enum: PREPARATION_STATUS }, at: { type: Date, default: Date.now } }, { _id: false })],
      default: () => [{ status: 'PENDING', at: new Date() }],
    },
    // rejection bookkeeping
    rejectionReason: String,
    rejectedAt: Date,
    refundedAmount: { type: Number, default: 0, min: 0, validate: Number.isInteger }, // paise refunded to the customer for this order
    commissionReversedAmount: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    payableReversedAmount: { type: Number, default: 0, min: 0, validate: Number.isInteger },
  },
  { timestamps: true },
);

restaurantOrderSchema.index({ restaurantId: 1, preparationStatus: 1, createdAt: -1 });

module.exports = mongoose.model('RestaurantOrder', restaurantOrderSchema);
module.exports.PREPARATION_STATUS = PREPARATION_STATUS;
