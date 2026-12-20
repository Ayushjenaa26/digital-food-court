const mongoose = require('mongoose');

const menuCategorySchema = new mongoose.Schema(
  {
    restaurantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true },
    name: { type: String, required: [true, 'Category name is required'], trim: true, minlength: 2, maxlength: 60 },
    description: { type: String, trim: true, maxlength: 300, default: '' },
  },
  { timestamps: true }
);
// Category names are unique within one restaurant (two restaurants may both have "Desserts").
menuCategorySchema.index({ restaurantId: 1, name: 1 }, { unique: true });
menuCategorySchema.set('toJSON', { transform: (_d, r) => { delete r.__v; return r; } });

module.exports = mongoose.model('MenuCategory', menuCategorySchema);
