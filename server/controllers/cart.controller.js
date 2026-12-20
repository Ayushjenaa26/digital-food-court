const mongoose = require('mongoose');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const Cart = require('../models/Cart');
const MenuItem = require('../models/MenuItem');
const Restaurant = require('../models/Restaurant');
const { MAX_QTY, MAX_LINES } = require('../models/Cart');
const { buildCheckoutLines, assertRestaurantAcceptsOrders } = require('../services/menu.service');
const { buildCartView } = require('../services/cart.service');

const isId = (v) => typeof v === 'string' && mongoose.isValidObjectId(v);
const parseQty = (q) => {
  if (!Number.isInteger(q) || q < 1 || q > MAX_QTY) throw new AppError(`quantity must be a whole number from 1 to ${MAX_QTY}`, 400);
  return q;
};
const send = async (res, cart, extra = {}) => res.json({ success: true, ...extra, cart: await buildCartView(cart) });

// GET /api/cart
exports.getCart = asyncHandler(async (req, res) => {
  await send(res, await Cart.findOne({ userId: req.user._id }));
});

// POST /api/cart/items  { menuItemId, quantity? = 1 }  - adds, or increases the quantity if already in the cart
exports.addItem = asyncHandler(async (req, res) => {
  const { menuItemId, quantity = 1, restaurantId } = req.body || {};
  if (!isId(menuItemId)) throw new AppError('A valid menuItemId is required', 400);
  const qty = parseQty(quantity);
  if (restaurantId !== undefined && !isId(restaurantId)) throw new AppError('Invalid restaurantId', 400);

  const item = await MenuItem.findById(menuItemId);
  if (!item) throw new AppError('Menu item not found', 404);
  // Ownership: the restaurant always comes from the menu item itself. A client-supplied one must agree.
  if (restaurantId !== undefined && restaurantId !== String(item.restaurantId)) throw new AppError('This item does not belong to that restaurant', 400);
  const restaurant = await Restaurant.findById(item.restaurantId);
  assertRestaurantAcceptsOrders(restaurant);
  if (!item.isAvailable) throw new AppError(`${item.name} is currently unavailable`, 409);

  const userId = req.user._id;
  const snap = { 'items.$.itemNameSnapshot': item.name, 'items.$.priceSnapshot': item.price };
  const line = { restaurantId: item.restaurantId, menuItemId: item._id, itemNameSnapshot: item.name, priceSnapshot: item.price, quantity: qty };

  // Every write is a single atomic MongoDB update, so double clicks / two tabs can't lose an update
  // or create a duplicate line.
  for (let attempt = 0; ; attempt++) {
    if (attempt > 5) throw new AppError('Your cart is busy, please try again', 409);
    // 1) already in the cart and still under the cap -> increment
    const inc = await Cart.updateOne(
      { userId, items: { $elemMatch: { menuItemId: item._id, quantity: { $lte: MAX_QTY - qty } } } },
      { $inc: { 'items.$.quantity': qty }, $set: snap },
    );
    if (inc.matchedCount) break;
    const existing = await Cart.findOne({ userId, 'items.menuItemId': item._id }, { 'items.$': 1 });
    if (existing && existing.items[0].quantity + qty > MAX_QTY) throw new AppError(`You can order at most ${MAX_QTY} of one item`, 400);
    if (existing) continue; // changed under us; try the increment again
    // 2) not in the cart -> push a new line (creating the cart if needed), unless it is full
    try {
      await Cart.updateOne(
        { userId, 'items.menuItemId': { $ne: item._id }, [`items.${MAX_LINES - 1}`]: { $exists: false } },
        { $push: { items: line } },
        { upsert: true },
      );
      break;
    } catch (err) {
      if (err.code !== 11000) throw err;
      // The filter did not match an existing cart: it is full, or another request just added this item.
      const c = await Cart.findOne({ userId });
      if (c && c.items.length >= MAX_LINES && !c.items.some((i) => String(i.menuItemId) === String(item._id))) {
        throw new AppError(`A cart can hold at most ${MAX_LINES} different items`, 400);
      }
    }
  }
  await send(res.status(201), await Cart.findOne({ userId }), { message: `${item.name} added to cart` });
});

// PUT /api/cart/items/:id  { quantity }  (:id = menu item id)  - sets the quantity; use DELETE to remove
exports.updateItem = asyncHandler(async (req, res) => {
  const qty = parseQty(req.body?.quantity);
  const userId = req.user._id;
  const current = await Cart.findOne({ userId, 'items.menuItemId': req.params.id }, { 'items.$': 1 });
  if (!current) throw new AppError('That item is not in your cart', 404);
  const set = { 'items.$.quantity': qty };
  if (qty > current.items[0].quantity) {
    // Increasing needs a currently orderable item. Decreasing is always allowed, so the customer can fix a stale cart.
    const item = await MenuItem.findById(req.params.id);
    if (!item) throw new AppError('This item is no longer on the menu', 409);
    assertRestaurantAcceptsOrders(await Restaurant.findById(item.restaurantId));
    if (!item.isAvailable) throw new AppError(`${item.name} is currently unavailable`, 409);
    set['items.$.itemNameSnapshot'] = item.name;
    set['items.$.priceSnapshot'] = item.price;
  }
  const r = await Cart.updateOne({ userId, 'items.menuItemId': req.params.id }, { $set: set });
  if (!r.matchedCount) throw new AppError('That item is not in your cart', 404);
  await send(res, await Cart.findOne({ userId }));
});

// DELETE /api/cart/items/:id  (:id = menu item id)
exports.removeItem = asyncHandler(async (req, res) => {
  const r = await Cart.updateOne({ userId: req.user._id, 'items.menuItemId': req.params.id }, { $pull: { items: { menuItemId: req.params.id } } });
  if (!r.matchedCount) throw new AppError('That item is not in your cart', 404);
  await send(res, await Cart.findOne({ userId: req.user._id }));
});

// DELETE /api/cart/restaurant/:restaurantId  - removes every item of one restaurant
exports.removeRestaurant = asyncHandler(async (req, res) => {
  const { restaurantId } = req.params;
  const r = await Cart.updateOne({ userId: req.user._id, 'items.restaurantId': restaurantId }, { $pull: { items: { restaurantId } } });
  if (!r.matchedCount) throw new AppError('You have no items from that restaurant in your cart', 404);
  await send(res, await Cart.findOne({ userId: req.user._id }));
});

// DELETE /api/cart  - empties the cart (idempotent)
exports.clearCart = asyncHandler(async (req, res) => {
  const cart = await Cart.findOneAndUpdate({ userId: req.user._id }, { $set: { items: [] } }, { returnDocument: 'after' });
  await send(res, cart);
});

// POST /api/cart/validate  - stateless check of a client-supplied list (kept from Phase 2)
exports.validate = asyncHandler(async (req, res) => {
  const items = req.body?.items;
  if (!Array.isArray(items) || !items.length || items.length > 50) throw new AppError('items must be a list of 1-50 entries', 400);
  const seen = new Set();
  for (const it of items) {
    if (!it || !isId(it.menuItemId)) throw new AppError('Each item needs a valid menuItemId', 400);
    parseQty(it.quantity);
    if (seen.has(it.menuItemId)) throw new AppError('Duplicate menuItemId in cart', 400);
    seen.add(it.menuItemId);
  }
  const lines = await buildCheckoutLines(items);
  res.json({ success: true, valid: true, lines, total: lines.reduce((s, l) => s + l.lineTotal, 0) });
});
