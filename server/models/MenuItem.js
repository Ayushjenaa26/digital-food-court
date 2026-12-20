const mongoose = require('mongoose');

const IMAGE_URL = /^(https?:\/\/\S+|\/uploads\/[\w.-]+)$/;

const menuItemSchema = new mongoose.Schema(
  {
    // An item belongs to exactly one restaurant (and one category of that restaurant).
    restaurantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true, immutable: true },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'MenuCategory', required: [true, 'Category is required'], index: true },
    name: { type: String, required: [true, 'Item name is required'], trim: true, minlength: 2, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    // Price is stored in paise (integer) to avoid floating point money errors: Rs 249.00 = 24900.
    price: {
      type: Number,
      required: [true, 'Price is required'],
      min: [1, 'Price must be greater than 0'],
      max: [10000000, 'Price is too large'],
      validate: { validator: Number.isInteger, message: 'Price must be a whole number of paise' },
    },
    image: { type: String, trim: true, maxlength: 600, default: '', validate: { validator: (v) => !v || IMAGE_URL.test(v), message: 'Must be an http(s) URL or an uploaded image path' } },
    isAvailable: { type: Boolean, default: true },
    preparationTime: { type: Number, default: 15, min: [1, 'Preparation time must be at least 1 minute'], max: [240, 'Preparation time too long'], validate: { validator: Number.isInteger, message: 'Preparation time must be whole minutes' } },
    isVegetarian: { type: Boolean, default: false },
  },
  { timestamps: true }
);
menuItemSchema.index({ restaurantId: 1, name: 1 }, { unique: true });
menuItemSchema.set('toJSON', { transform: (_d, r) => { delete r.__v; return r; } });

module.exports = mongoose.model('MenuItem', menuItemSchema);
