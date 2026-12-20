const Restaurant = require('../models/Restaurant');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

// Must run after protect + authorize(RESTAURANT). The restaurant is ALWAYS taken from the
// logged-in user's own account (never from the URL/body), so a restaurant user can only
// ever touch their own restaurant and menu.
module.exports = asyncHandler(async (req, _res, next) => {
  if (!req.user.restaurantId) throw new AppError('Your account is not linked to a restaurant', 403);
  const restaurant = await Restaurant.findById(req.user.restaurantId);
  if (!restaurant) throw new AppError('Restaurant not found', 404);
  req.restaurant = restaurant;
  next();
});
