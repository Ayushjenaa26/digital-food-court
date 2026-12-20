const mongoose = require('mongoose');

const MAX_QTY = 20; // per line
const MAX_LINES = 50; // distinct items per cart

const cartItemSchema = new mongoose.Schema(
  {
    restaurantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true },
    menuItemId: { type: mongoose.Schema.Types.ObjectId, ref: 'MenuItem', required: true },
    // Snapshots are refreshed from MongoDB whenever the customer adds/changes the line.
    // The cart view always re-prices from the live menu, so these are never charged blindly.
    itemNameSnapshot: { type: String, required: true },
    priceSnapshot: { type: Number, required: true, min: 0, validate: Number.isInteger }, // paise
    quantity: { type: Number, required: true, min: 1, max: MAX_QTY, validate: Number.isInteger },
    selectedAddons: { type: [String], default: undefined }, // add-ons are not supported yet
  },
  { _id: false },
);

// One active cart per customer (unique userId); it may hold items from many restaurants.
const cartSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    items: {
      type: [cartItemSchema],
      validate: [(v) => v.length <= MAX_LINES, `A cart can hold at most ${MAX_LINES} different items`],
    },
  },
  { timestamps: true },
);

module.exports = mongoose.model('Cart', cartSchema);
module.exports.MAX_QTY = MAX_QTY;
module.exports.MAX_LINES = MAX_LINES;
