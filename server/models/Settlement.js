const mongoose = require('mongoose');

// Settlement = what the platform owes a restaurant for one child order once the food is handed over.
// SIMULATED: no money moves. SIMULATED_SETTLED is a bookkeeping mark, never a completed bank transfer.
const SETTLEMENT_STATUS = Object.freeze(['PENDING', 'SIMULATED_SETTLED']);

const settlementSchema = new mongoose.Schema(
  {
    restaurantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true },
    restaurantOrderId: { type: mongoose.Schema.Types.ObjectId, ref: 'RestaurantOrder', required: true, unique: true }, // one settlement per child order
    grossAmount: { type: Number, required: true, min: 0, validate: Number.isInteger }, // food value after discount, before tax (paise)
    commissionAmount: { type: Number, required: true, min: 0, validate: Number.isInteger },
    netAmount: { type: Number, required: true, min: 0, validate: Number.isInteger }, // gross - commission
    status: { type: String, enum: SETTLEMENT_STATUS, default: 'PENDING', required: true },
    providerReference: { type: String, default: null }, // simulated reference (SIM-...), set when marked settled
    simulated: { type: Boolean, default: true, immutable: true },
    settledAt: { type: Date, default: null },
  },
  { timestamps: true },
);
settlementSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('Settlement', settlementSchema);
module.exports.SETTLEMENT_STATUS = SETTLEMENT_STATUS;
