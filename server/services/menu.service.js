const Restaurant = require('../models/Restaurant');
const MenuItem = require('../models/MenuItem');
const AppError = require('../utils/AppError');

// Business rule: inactive restaurants must not accept new orders.
function assertRestaurantAcceptsOrders(restaurant) {
  if (!restaurant || !restaurant.isActive) throw new AppError(`${restaurant ? restaurant.name : 'This restaurant'} is not accepting orders`, 409);
  if (!restaurant.isOpen) throw new AppError(`${restaurant.name} is currently closed and not accepting orders`, 409);
}

// Business rule: unavailable menu items cannot be added to checkout.
// Re-used by the cart validation endpoint now and by order placement later.
// Returns priced lines (server-side prices only - never trust a client price).
async function buildCheckoutLines(items) {
  const ids = items.map((i) => i.menuItemId);
  const docs = await MenuItem.find({ _id: { $in: ids } });
  const byId = new Map(docs.map((d) => [String(d._id), d]));
  const restaurants = new Map((await Restaurant.find({ _id: { $in: docs.map((d) => d.restaurantId) } })).map((r) => [String(r._id), r]));

  const problems = [];
  const lines = [];
  for (const { menuItemId, quantity } of items) {
    const item = byId.get(String(menuItemId));
    if (!item) {
      problems.push({ menuItemId, reason: 'Menu item not found' });
      continue;
    }
    const restaurant = restaurants.get(String(item.restaurantId));
    if (!restaurant || !restaurant.isActive) {
      problems.push({ menuItemId, name: item.name, reason: `${restaurant ? restaurant.name : 'Restaurant'} is not accepting orders` });
      continue;
    }
    if (!restaurant.isOpen) {
      problems.push({ menuItemId, name: item.name, reason: `${restaurant.name} is currently closed and not accepting orders` });
      continue;
    }
    if (!item.isAvailable) {
      problems.push({ menuItemId, name: item.name, reason: `${item.name} is currently unavailable` });
      continue;
    }
    lines.push({ menuItemId: item._id, restaurantId: restaurant._id, restaurantName: restaurant.name, name: item.name, unitPrice: item.price, quantity, lineTotal: item.price * quantity });
  }
  if (problems.length) throw new AppError('Some items cannot be checked out', 409, problems);
  return lines;
}

module.exports = { assertRestaurantAcceptsOrders, buildCheckoutLines };
