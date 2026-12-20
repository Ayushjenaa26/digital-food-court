// Restaurant dashboard API. Every query is scoped to req.restaurant (the caller's own restaurant).
const MenuCategory = require('../models/MenuCategory');
const MenuItem = require('../models/MenuItem');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const pick = require('../utils/pick');
const { cleanRestaurantInput, OWNER_FIELDS } = require('../services/restaurant.service');

// ---- profile ----
exports.getProfile = (req, res) => res.json({ success: true, restaurant: req.restaurant });

exports.updateProfile = asyncHandler(async (req, res) => {
  // commissionPercentage / isActive / ownerId are NOT editable by the restaurant itself.
  req.restaurant.set(cleanRestaurantInput(req.body, OWNER_FIELDS));
  await req.restaurant.save();
  res.json({ success: true, restaurant: req.restaurant });
});

// ---- menu overview ----
exports.getMenu = asyncHandler(async (req, res) => {
  const [categories, items] = await Promise.all([
    MenuCategory.find({ restaurantId: req.restaurant._id }).sort({ createdAt: 1 }),
    MenuItem.find({ restaurantId: req.restaurant._id }).sort({ createdAt: 1 }),
  ]);
  const menu = categories.map((c) => ({ ...c.toJSON(), items: items.filter((i) => String(i.categoryId) === String(c._id)).map((i) => i.toJSON()) }));
  res.json({ success: true, menu });
});

exports.getStats = asyncHandler(async (req, res) => {
  const [categories, items] = await Promise.all([
    MenuCategory.find({ restaurantId: req.restaurant._id }),
    MenuItem.find({ restaurantId: req.restaurant._id }),
  ]);
  const prices = items.map((i) => i.price);
  res.json({
    success: true,
    stats: {
      totalCategories: categories.length,
      totalItems: items.length,
      availableItems: items.filter((i) => i.isAvailable).length,
      unavailableItems: items.filter((i) => !i.isAvailable).length,
      vegetarianItems: items.filter((i) => i.isVegetarian).length,
      nonVegetarianItems: items.filter((i) => !i.isVegetarian).length,
      averagePrice: prices.length ? Math.round(prices.reduce((a, b) => a + b, 0) / prices.length) : 0,
      minPrice: prices.length ? Math.min(...prices) : 0,
      maxPrice: prices.length ? Math.max(...prices) : 0,
      itemsPerCategory: categories.map((c) => ({ categoryId: c._id, name: c.name, count: items.filter((i) => String(i.categoryId) === String(c._id)).length })),
    },
  });
});

// ---- categories ----
const categoryInput = (body) => pick(body || {}, ['name', 'description']);

exports.createCategory = asyncHandler(async (req, res) => {
  const category = await MenuCategory.create({ ...categoryInput(req.body), restaurantId: req.restaurant._id });
  res.status(201).json({ success: true, category });
});

async function ownCategory(req) {
  const category = await MenuCategory.findOne({ _id: req.params.id, restaurantId: req.restaurant._id });
  if (!category) throw new AppError('Category not found', 404); // other restaurants' ids look like "not found"
  return category;
}

exports.updateCategory = asyncHandler(async (req, res) => {
  const category = await ownCategory(req);
  category.set(categoryInput(req.body));
  await category.save();
  res.json({ success: true, category });
});

exports.deleteCategory = asyncHandler(async (req, res) => {
  const category = await ownCategory(req);
  const count = await MenuItem.countDocuments({ categoryId: category._id });
  if (count) throw new AppError(`This category still has ${count} item${count > 1 ? 's' : ''}. Move or delete them first.`, 409);
  await category.deleteOne();
  res.json({ success: true, message: 'Category deleted' });
});

// ---- items ----
const ITEM_FIELDS = ['categoryId', 'name', 'description', 'price', 'image', 'isAvailable', 'preparationTime', 'isVegetarian'];

function itemInput(body) {
  const data = pick(body || {}, ITEM_FIELDS);
  const errors = {};
  if (data.price !== undefined) {
    const n = Number(data.price);
    if (data.price === '' || data.price === null || !Number.isInteger(n)) errors.price = 'Price must be a whole number of paise';
    else data.price = n;
  }
  if (data.preparationTime !== undefined) {
    const n = Number(data.preparationTime);
    if (data.preparationTime === '' || data.preparationTime === null || !Number.isInteger(n)) errors.preparationTime = 'Preparation time must be whole minutes';
    else data.preparationTime = n;
  }
  for (const k of ['isAvailable', 'isVegetarian']) if (data[k] !== undefined && typeof data[k] !== 'boolean') errors[k] = 'Must be true or false';
  for (const k of ['name', 'description', 'image']) if (data[k] !== undefined && typeof data[k] !== 'string') errors[k] = 'Must be text';
  if (typeof data.categoryId !== 'string' && data.categoryId !== undefined) errors.categoryId = 'Invalid category';
  if (Object.keys(errors).length) throw new AppError('Validation failed', 400, errors);
  return data;
}

// A menu item may only be placed in a category of the SAME restaurant.
async function assertOwnCategory(restaurantId, categoryId) {
  const ok = categoryId && require('mongoose').isValidObjectId(categoryId) && (await MenuCategory.exists({ _id: categoryId, restaurantId }));
  if (!ok) throw new AppError('Validation failed', 400, { categoryId: 'Choose one of your own categories' });
}

async function ownItem(req) {
  const item = await MenuItem.findOne({ _id: req.params.id, restaurantId: req.restaurant._id });
  if (!item) throw new AppError('Menu item not found', 404);
  return item;
}

exports.createItem = asyncHandler(async (req, res) => {
  const data = itemInput(req.body);
  await assertOwnCategory(req.restaurant._id, data.categoryId);
  const item = await MenuItem.create({ ...data, restaurantId: req.restaurant._id });
  res.status(201).json({ success: true, item });
});

exports.updateItem = asyncHandler(async (req, res) => {
  const item = await ownItem(req);
  const data = itemInput(req.body);
  if (data.categoryId !== undefined) await assertOwnCategory(req.restaurant._id, data.categoryId);
  item.set(data); // restaurantId is immutable, an item can never move to another restaurant
  await item.save();
  res.json({ success: true, item });
});

exports.setAvailability = asyncHandler(async (req, res) => {
  const item = await ownItem(req);
  if (typeof req.body?.isAvailable !== 'boolean') throw new AppError('Validation failed', 400, { isAvailable: 'Must be true or false' });
  item.isAvailable = req.body.isAvailable;
  await item.save();
  res.json({ success: true, item });
});

exports.deleteItem = asyncHandler(async (req, res) => {
  const item = await ownItem(req);
  await item.deleteOne();
  res.json({ success: true, message: 'Item deleted' });
});
