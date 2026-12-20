const mongoose = require('mongoose');
const { withinHours } = require('../utils/time');

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
// Uploaded files (/uploads/..) or absolute http(s) URLs.
const IMAGE_URL = /^(https?:\/\/\S+|\/uploads\/[\w.-]+)$/;
const imageField = { type: String, trim: true, maxlength: 600, default: '', validate: { validator: (v) => !v || IMAGE_URL.test(v), message: 'Must be an http(s) URL or an uploaded image path' } };

const restaurantSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Restaurant name is required'], trim: true, minlength: 2, maxlength: 80, unique: true },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    logo: imageField,
    coverImage: imageField,
    location: { type: String, trim: true, maxlength: 120, default: '' }, // e.g. "Counter 3, Level 2"
    cuisineTypes: {
      type: [{ type: String, trim: true, maxlength: 40 }],
      validate: { validator: (v) => v.length <= 10, message: 'At most 10 cuisine types' },
      default: [],
    },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    commissionPercentage: { type: Number, default: 10, min: [0, 'Commission cannot be negative'], max: [100, 'Commission cannot exceed 100%'] },
    openingHours: {
      open: { type: String, default: '09:00', match: [HHMM, 'Use HH:MM (24h)'] },
      close: { type: String, default: '22:00', match: [HHMM, 'Use HH:MM (24h)'] },
    },
    isOpen: { type: Boolean, default: true }, // manual switch controlled by the restaurant
    isActive: { type: Boolean, default: true }, // admin switch; inactive = hidden and cannot take orders
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

// Live status shown to customers: INACTIVE | CLOSED | OPEN.
restaurantSchema.virtual('status').get(function () {
  if (!this.isActive) return 'INACTIVE';
  if (!this.isOpen) return 'CLOSED';
  return withinHours(this.openingHours) ? 'OPEN' : 'CLOSED';
});
restaurantSchema.virtual('statusReason').get(function () {
  if (!this.isActive) return 'Currently unavailable';
  if (!this.isOpen) return 'Closed by the restaurant';
  return withinHours(this.openingHours) ? '' : `Opens at ${this.openingHours.open}`;
});
restaurantSchema.virtual('isOpenNow').get(function () {
  return this.status === 'OPEN';
});

restaurantSchema.set('toJSON', {
  virtuals: true,
  transform: (_doc, ret) => {
    delete ret.id;
    delete ret.__v;
    return ret;
  },
});

// What an unauthenticated visitor / customer may see (no commission, no owner).
restaurantSchema.methods.toPublic = function () {
  const o = this.toJSON();
  delete o.commissionPercentage;
  delete o.ownerId;
  return o;
};

module.exports = mongoose.model('Restaurant', restaurantSchema);
