const MenuItem = require('../models/MenuItem');
const Restaurant = require('../models/Restaurant');

// Turns a stored cart into the response the UI renders: grouped by restaurant and re-priced
// from the live menu. Prices from the client are never used anywhere.
async function buildCartView(cart) {
  const items = cart ? cart.items : [];
  const menuDocs = await MenuItem.find({ _id: { $in: items.map((i) => i.menuItemId) } });
  const menuById = new Map(menuDocs.map((m) => [String(m._id), m]));
  const restaurantIds = [...new Set(items.map((i) => String(i.restaurantId)))];
  const restaurants = await Restaurant.find({ _id: { $in: restaurantIds } });
  const restById = new Map(restaurants.map((r) => [String(r._id), r]));

  const groups = new Map(); // keeps first-added order
  for (const line of items) {
    const rid = String(line.restaurantId);
    const rest = restById.get(rid);
    const menu = menuById.get(String(line.menuItemId));
    let issue = null;
    if (!rest) issue = 'This restaurant no longer exists';
    else if (!rest.isActive) issue = `${rest.name} is not accepting orders`;
    else if (!rest.isOpen) issue = `${rest.name} is currently closed`;
    else if (!menu) issue = 'This item is no longer on the menu';
    else if (String(menu.restaurantId) !== rid) issue = 'This item is no longer available';
    else if (!menu.isAvailable) issue = 'Currently unavailable';

    const live = !issue;
    const unitPrice = menu ? menu.price : line.priceSnapshot;
    if (!groups.has(rid)) {
      groups.set(rid, {
        restaurant: rest
          ? { _id: rest._id, name: rest.name, logo: rest.logo, location: rest.location, isActive: rest.isActive, status: rest.status }
          : { _id: line.restaurantId, name: 'Unknown restaurant', isActive: false },
        items: [],
        subtotal: 0,
        itemCount: 0,
      });
    }
    const g = groups.get(rid);
    const lineTotal = live ? unitPrice * line.quantity : 0;
    g.items.push({
      menuItemId: line.menuItemId,
      name: menu ? menu.name : line.itemNameSnapshot,
      image: menu ? menu.image : undefined,
      isVegetarian: menu ? menu.isVegetarian : undefined,
      quantity: line.quantity,
      unitPrice,
      lineTotal, // 0 for lines that cannot be ordered; they are excluded from totals
      available: live,
      issue,
      priceChanged: live && unitPrice !== line.priceSnapshot,
      previousPrice: live && unitPrice !== line.priceSnapshot ? line.priceSnapshot : undefined,
    });
    g.subtotal += lineTotal;
    if (live) g.itemCount += line.quantity;
  }

  const list = [...groups.values()];
  return {
    groups: list,
    restaurantCount: list.length,
    itemCount: list.reduce((s, g) => s + g.itemCount, 0), // units that can actually be ordered
    lineCount: items.length,
    subtotal: list.reduce((s, g) => s + g.subtotal, 0),
    hasIssues: list.some((g) => g.items.some((i) => !i.available)),
    updatedAt: cart ? cart.updatedAt : null,
  };
}

module.exports = { buildCartView };
