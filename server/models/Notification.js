const mongoose = require('mongoose');

const TYPES = Object.freeze([
  'ORDER_CONFIRMED', 'ORDER_ACCEPTED', 'ORDER_REJECTED', 'PREPARATION_STARTED', 'FOOD_READY', 'ORDER_COLLECTED', 'ORDER_COMPLETED', 'ORDER_CANCELLED', // customer
  'NEW_ORDER', 'CUSTOMER_CANCELLED', // restaurant
]);

// The persistent record. Socket.IO only delivers it live; this collection is the source of truth.
const notificationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: TYPES, required: true },
    title: { type: String, required: true, maxlength: 120 },
    message: { type: String, required: true, maxlength: 500 },
    link: { type: String, default: '' }, // in-app path to open
    data: {
      orderId: { type: mongoose.Schema.Types.ObjectId },
      restaurantOrderId: { type: mongoose.Schema.Types.ObjectId },
      orderNumber: String,
    },
    dedupeKey: { type: String, required: true }, // the same event can never notify the same user twice
    readAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
notificationSchema.index({ userId: 1, dedupeKey: 1 }, { unique: true });
notificationSchema.index({ userId: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, readAt: 1 });
notificationSchema.set('toJSON', { transform: (_d, r) => { delete r.__v; delete r.dedupeKey; return r; } });

module.exports = mongoose.model('Notification', notificationSchema);
module.exports.TYPES = TYPES;
