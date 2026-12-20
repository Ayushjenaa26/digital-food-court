// Local-development seed. Sample credentials ONLY - never run against production.
const mongoose = require('mongoose');
const env = require('../config/env');
const connectDB = require('../config/db');
const User = require('../models/User');
const Restaurant = require('../models/Restaurant');
const MenuCategory = require('../models/MenuCategory');
const MenuItem = require('../models/MenuItem');
const seedData = require('./seedData');
const { hashPassword } = require('../services/auth.service');
const { ROLES } = require('../utils/constants');

const SAMPLE_PASSWORD = 'Password@123';


async function upsertUser(data) {
  const password = await hashPassword(SAMPLE_PASSWORD);
  const user = await User.findOne({ email: data.email });
  if (user) {
    Object.assign(user, data, { password });
    await user.save();
    return 'updated';
  }
  await User.create({ ...data, password });
  return 'created';
}

async function seed() {
  if (env.nodeEnv === 'production') {
    console.error('Refusing to seed sample credentials in production.');
    process.exit(1);
  }
  await connectDB();

  // Phase 2: full restaurant profiles (upsert by name; safe to re-run).
  const restaurantDocs = [];
  for (const { restaurant } of seedData) {
    restaurantDocs.push(
      await Restaurant.findOneAndUpdate({ name: restaurant.name }, { ...restaurant, isActive: true, isOpen: true }, { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true, runValidators: true })
    );
  }
  await Restaurant.collection.updateMany({}, { $unset: { cuisine: '' } }); // Phase 1 field replaced by cuisineTypes

  const users = [
    { name: 'Admin User', email: 'admin@foodcourt.local', phone: '9000000001', role: ROLES.ADMIN },
    { name: 'Spice Route Owner', email: 'spiceroute@foodcourt.local', phone: '9000000003', role: ROLES.RESTAURANT, restaurantId: restaurantDocs[0]._id },
    { name: 'Dragon Wok Owner', email: 'dragonwok@foodcourt.local', phone: '9000000004', role: ROLES.RESTAURANT, restaurantId: restaurantDocs[1]._id },
    { name: 'Pizza Piazza Owner', email: 'pizzapiazza@foodcourt.local', phone: '9000000005', role: ROLES.RESTAURANT, restaurantId: restaurantDocs[2]._id },
    { name: 'Alice Customer', email: 'alice@foodcourt.local', phone: '9000000006', role: ROLES.CUSTOMER },
    { name: 'Bob Customer', email: 'bob@foodcourt.local', phone: '9000000007', role: ROLES.CUSTOMER },
  ];

  for (const u of users) {
    const result = await upsertUser(u);
    console.log(`${result.padEnd(8)} ${u.role.padEnd(13)} ${u.email}`);
  }
  // Link each restaurant to its owner, then (upsert) categories and items.
  for (const [i, { ownerEmail, menu }] of seedData.entries()) {
    const owner = await User.findOne({ email: ownerEmail });
    const restaurant = restaurantDocs[i];
    restaurant.ownerId = owner._id;
    await restaurant.save();

    let itemCount = 0;
    for (const { category, description, items } of menu) {
      const cat = await MenuCategory.findOneAndUpdate({ restaurantId: restaurant._id, name: category }, { description }, { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true });
      for (const item of items) {
        await MenuItem.findOneAndUpdate({ restaurantId: restaurant._id, name: item.name }, { isAvailable: true, ...item, categoryId: cat._id }, { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true, runValidators: true });
        itemCount++;
      }
    }
    console.log(`menu     ${restaurant.name.padEnd(13)} ${menu.length} categories, ${itemCount} items`);
  }

  console.log(`\nSample password for all seeded accounts: ${SAMPLE_PASSWORD}`);
  await mongoose.disconnect();
}

seed().catch(async (err) => {
  console.error('Seed failed:', err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
