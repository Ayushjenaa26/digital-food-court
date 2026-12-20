// One-off clean-up after the central pickup counter was removed. Safe to run more than once.
//   - deletes pickup-staff accounts
//   - maps old HANDED_TO_COUNTER orders to COMPLETED and recomputes parent statuses
//   - drops the pickupCode unique index and removes the retired fields
//   - deletes notifications of retired types
const mongoose = require('mongoose');
const env = require('../config/env');

(async () => {
  await mongoose.connect(env.mongoUri);
  const db = mongoose.connection.db;
  const out = {};
  out.pickupUsers = (await db.collection('users').deleteMany({ role: 'PICKUP_STAFF' })).deletedCount;
  out.childrenRenamed = (await db.collection('restaurantorders').updateMany({ preparationStatus: 'HANDED_TO_COUNTER' }, { $set: { 'statusHistory.$[h].status': 'COMPLETED', preparationStatus: 'COMPLETED' } }, { arrayFilters: [{ 'h.status': 'HANDED_TO_COUNTER' }] })).modifiedCount;
  await db.collection('restaurantorders').updateMany({}, { $unset: { pickupStatus: '' } });
  try { await db.collection('orders').dropIndex('pickupCode_1'); out.droppedIndex = true; } catch { out.droppedIndex = false; }
  await db.collection('orders').updateMany({}, { $unset: { pickupCode: '', collectedAt: '', collectedBy: '' } });
  const { aggregateStatus } = require('../services/restaurantOrder.service');
  const RestaurantOrder = require('../models/RestaurantOrder');
  const Order = require('../models/Order');
  let recomputed = 0;
  for (const o of await Order.find({}).select('_id overallStatus')) {
    const status = aggregateStatus(await RestaurantOrder.find({ parentOrderId: o._id }));
    if (status !== o.overallStatus) { await Order.updateOne({ _id: o._id }, { $set: { overallStatus: status } }); recomputed++; }
  }
  out.parentStatusesRecomputed = recomputed;
  out.notificationsRemoved = (await db.collection('notifications').deleteMany({ type: { $in: ['AT_PICKUP_COUNTER', 'ORDER_READY', 'PICKUP_FOOD_READY', 'PICKUP_HANDOFF', 'PICKUP_ORDER_READY'] } })).deletedCount;
  console.log(out);
  await mongoose.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
