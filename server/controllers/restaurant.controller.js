// Public (customer-facing) browsing. Only ACTIVE restaurants are ever returned.
const Restaurant = require('../models/Restaurant');
const MenuCategory = require('../models/MenuCategory');
const MenuItem = require('../models/MenuItem');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const SponsoredListing = require('../models/SponsoredListing');
const { escapeRegex } = require('../services/restaurant.service');

const q = (v) => (typeof v === 'string' ? v.trim() : ''); // ignore array/object query params
const flag = (v) => v === 'true' || v === '1';

exports.list = asyncHandler(async (req, res) => {
  const { search, cuisine } = { search: q(req.query.search), cuisine: q(req.query.cuisine) };
  const filter = { isActive: true };

  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: rx }, { description: rx }, { cuisineTypes: rx }, { location: rx }];
  }
  if (cuisine) filter.cuisineTypes = new RegExp(`^${escapeRegex(cuisine)}$`, 'i');
  if (flag(req.query.vegetarian)) {
    // Restaurants that currently serve at least one available vegetarian item.
    filter._id = { $in: await MenuItem.distinct('restaurantId', { isVegetarian: true, isAvailable: true }) };
  }

  let restaurants = await Restaurant.find(filter).sort({ name: 1 });
  if (flag(req.query.open)) restaurants = restaurants.filter((r) => r.isOpenNow);
  const now = new Date();
  const sponsored = new Set((await SponsoredListing.distinct('restaurantId', { status: 'ACTIVE', startsAt: { $lte: now }, endsAt: { $gte: now } })).map(String));
  const isSponsored = (r) => sponsored.has(String(r._id));
  // open first, then paid placements, then by name
  restaurants.sort((a, b) => Number(b.isOpenNow) - Number(a.isOpenNow) || Number(isSponsored(b)) - Number(isSponsored(a)) || a.name.localeCompare(b.name));

  res.json({ success: true, count: restaurants.length, restaurants: restaurants.map((r) => ({ ...r.toPublic(), isSponsored: isSponsored(r) })) });
});

exports.cuisines = asyncHandler(async (_req, res) => {
  const cuisines = (await Restaurant.distinct('cuisineTypes', { isActive: true })).sort((a, b) => a.localeCompare(b));
  res.json({ success: true, cuisines });
});

exports.detail = asyncHandler(async (req, res) => {
  const restaurant = await Restaurant.findOne({ _id: req.params.id, isActive: true });
  if (!restaurant) throw new AppError('Restaurant not found', 404);

  const itemFilter = { restaurantId: restaurant._id };
  if (flag(req.query.vegetarian)) itemFilter.isVegetarian = true;
  const [categories, items] = await Promise.all([
    MenuCategory.find({ restaurantId: restaurant._id }).sort({ createdAt: 1 }),
    MenuItem.find(itemFilter).sort({ createdAt: 1 }),
  ]);

  const menu = categories
    .map((c) => ({ ...c.toJSON(), items: items.filter((i) => String(i.categoryId) === String(c._id)).map((i) => i.toJSON()) }))
    .filter((c) => c.items.length); // hide empty categories from customers

  res.json({ success: true, restaurant: restaurant.toPublic(), menu });
});
