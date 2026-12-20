const mongoose = require('mongoose');

// A paid placement: while live, the restaurant is shown first (among open ones) and tagged "Sponsored".
// The fee is a platform revenue record only; no payment is collected in this simulated system.
const sponsoredListingSchema = new mongoose.Schema(
  {
    restaurantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true },
    feeAmount: { type: Number, required: true, min: 1, max: 100000000, validate: Number.isInteger }, // paise
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    status: { type: String, enum: ['ACTIVE', 'CANCELLED'], default: 'ACTIVE' },
    note: { type: String, trim: true, maxlength: 200, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);
sponsoredListingSchema.index({ status: 1, startsAt: 1, endsAt: 1 });

module.exports = mongoose.model('SponsoredListing', sponsoredListingSchema);
