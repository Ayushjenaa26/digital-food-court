const Restaurant = require('../models/Restaurant');
const MenuCategory = require('../models/MenuCategory');
const MenuItem = require('../models/MenuItem');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { ROLES } = require('../utils/constants');
const { hashPassword } = require('../services/auth.service');
const { cleanRestaurantInput, ADMIN_FIELDS } = require('../services/restaurant.service');

const EMAIL = /^\S+@\S+\.\S+$/;
const PHONE = /^[0-9+\-\s]{7,15}$/;

function cleanOwner(owner) {
  if (owner === undefined || owner === null) return null;
  const { name, email, phone, password } = owner;
  const errors = {};
  if (typeof name !== 'string' || name.trim().length < 2) errors['owner.name'] = 'Owner name must be at least 2 characters';
  if (typeof email !== 'string' || !EMAIL.test(email.trim())) errors['owner.email'] = 'Valid owner email is required';
  if (typeof phone !== 'string' || !PHONE.test(phone.trim())) errors['owner.phone'] = 'Valid owner phone is required';
  if (typeof password !== 'string' || password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) errors['owner.password'] = 'Password needs 8+ characters with letters and numbers';
  if (Object.keys(errors).length) throw new AppError('Validation failed', 400, errors);
  return { name: name.trim(), email: email.trim(), phone: phone.trim(), password };
}

async function withOwnerAndCounts(restaurants) {
  const ids = restaurants.map((r) => r._id);
  const [owners, itemCounts, categoryCounts] = await Promise.all([
    User.find({ restaurantId: { $in: ids } }).select('name email phone isActive restaurantId'),
    MenuItem.aggregate([{ $match: { restaurantId: { $in: ids } } }, { $group: { _id: '$restaurantId', n: { $sum: 1 } } }]),
    MenuCategory.aggregate([{ $match: { restaurantId: { $in: ids } } }, { $group: { _id: '$restaurantId', n: { $sum: 1 } } }]),
  ]);
  const n = (rows, id) => rows.find((r) => String(r._id) === String(id))?.n || 0;
  return restaurants.map((r) => ({
    ...r.toJSON(),
    owners: owners.filter((u) => String(u.restaurantId) === String(r._id)),
    itemCount: n(itemCounts, r._id),
    categoryCount: n(categoryCounts, r._id),
  }));
}

exports.list = asyncHandler(async (_req, res) => {
  const restaurants = await Restaurant.find().sort({ createdAt: -1 });
  res.json({ success: true, count: restaurants.length, restaurants: await withOwnerAndCounts(restaurants) });
});

exports.get = asyncHandler(async (req, res) => {
  const restaurant = await Restaurant.findById(req.params.id);
  if (!restaurant) throw new AppError('Restaurant not found', 404);
  res.json({ success: true, restaurant: (await withOwnerAndCounts([restaurant]))[0] });
});

// Creates a restaurant, optionally together with its owner login (role RESTAURANT).
exports.create = asyncHandler(async (req, res) => {
  const data = cleanRestaurantInput(req.body, ADMIN_FIELDS);
  const owner = cleanOwner(req.body?.owner);
  if (owner && (await User.exists({ email: owner.email.toLowerCase() }))) throw new AppError('Validation failed', 400, { 'owner.email': 'Email is already registered' });

  const restaurant = await Restaurant.create(data);
  if (owner) {
    try {
      const user = await User.create({ ...owner, password: await hashPassword(owner.password), role: ROLES.RESTAURANT, restaurantId: restaurant._id });
      restaurant.ownerId = user._id;
      await restaurant.save();
    } catch (err) {
      await restaurant.deleteOne(); // don't leave an owner-less restaurant behind
      throw err;
    }
  }
  res.status(201).json({ success: true, restaurant: (await withOwnerAndCounts([restaurant]))[0] });
});

exports.update = asyncHandler(async (req, res) => {
  const restaurant = await Restaurant.findById(req.params.id);
  if (!restaurant) throw new AppError('Restaurant not found', 404);
  restaurant.set(cleanRestaurantInput(req.body, ADMIN_FIELDS));
  await restaurant.save();
  res.json({ success: true, restaurant: (await withOwnerAndCounts([restaurant]))[0] });
});

exports.setStatus = asyncHandler(async (req, res) => {
  if (typeof req.body?.isActive !== 'boolean') throw new AppError('Validation failed', 400, { isActive: 'Must be true or false' });
  const restaurant = await Restaurant.findById(req.params.id);
  if (!restaurant) throw new AppError('Restaurant not found', 404);
  restaurant.isActive = req.body.isActive;
  await restaurant.save();
  res.json({ success: true, restaurant: (await withOwnerAndCounts([restaurant]))[0] });
});

exports.setCommission = asyncHandler(async (req, res) => {
  const { commissionPercentage } = cleanRestaurantInput({ commissionPercentage: req.body?.commissionPercentage }, ['commissionPercentage']);
  if (commissionPercentage === undefined) throw new AppError('Validation failed', 400, { commissionPercentage: 'Commission is required' });
  const restaurant = await Restaurant.findById(req.params.id);
  if (!restaurant) throw new AppError('Restaurant not found', 404);
  restaurant.commissionPercentage = commissionPercentage;
  await restaurant.save();
  res.json({ success: true, restaurant: (await withOwnerAndCounts([restaurant]))[0] });
});

// Hard delete only for restaurants without owner accounts; otherwise deactivate instead.
exports.remove = asyncHandler(async (req, res) => {
  const restaurant = await Restaurant.findById(req.params.id);
  if (!restaurant) throw new AppError('Restaurant not found', 404);
  if (await User.exists({ restaurantId: restaurant._id })) throw new AppError('This restaurant still has owner accounts. Deactivate it instead.', 409);
  await Promise.all([MenuItem.deleteMany({ restaurantId: restaurant._id }), MenuCategory.deleteMany({ restaurantId: restaurant._id })]);
  await restaurant.deleteOne();
  res.json({ success: true, message: 'Restaurant deleted' });
});
