// SIMULATED settlements. A settlement is a bookkeeping record of what a restaurant is owed for one completed
// child order. Marking it SIMULATED_SETTLED does NOT move money and is not a bank transfer.
const crypto = require('crypto');
const mongoose = require('mongoose');
const Settlement = require('../models/Settlement');
const RestaurantOrder = require('../models/RestaurantOrder');
const Restaurant = require('../models/Restaurant');
const AppError = require('../utils/AppError');

const NOTICE = 'Simulated settlement: no money has been transferred.';
const objectId = (v, label) => {
  if (v === undefined || v === null || v === '') return null;
  if (!mongoose.isValidObjectId(v)) throw new AppError(`Invalid ${label}`, 400);
  return new mongoose.Types.ObjectId(String(v));
};

// Creates a PENDING settlement for every completed child order that has none yet. Safe to call repeatedly.
async function generate(restaurantId) {
  const only = objectId(restaurantId, 'restaurantId');
  const missing = await RestaurantOrder.aggregate([
    { $match: { preparationStatus: 'COMPLETED', ...(only ? { restaurantId: only } : {}) } },
    { $lookup: { from: Settlement.collection.name, localField: '_id', foreignField: 'restaurantOrderId', as: 's' } },
    { $match: { s: { $size: 0 } } },
    { $project: { restaurantId: 1, subtotal: 1, discountAmount: 1, commissionAmount: 1, restaurantPayableAmount: 1 } },
  ]);
  if (!missing.length) return { created: 0 };
  const docs = missing.map((c) => {
    const grossAmount = c.subtotal - (c.discountAmount || 0);
    return { restaurantId: c.restaurantId, restaurantOrderId: c._id, grossAmount, commissionAmount: c.commissionAmount, netAmount: grossAmount - c.commissionAmount };
  });
  let created = docs.length;
  try {
    await Settlement.insertMany(docs, { ordered: false });
  } catch (err) {
    if (err.code !== 11000 && !err.writeErrors) throw err; // a concurrent generate won the race for some rows
    created = err.insertedDocs?.length ?? docs.length - (err.writeErrors?.length || 0);
  }
  return { created };
}

async function list({ status, restaurantId, page = 1, limit = 20 }) {
  const match = {};
  if (status) {
    if (!Settlement.schema.path('status').enumValues.includes(status)) throw new AppError('Validation failed', 400, { status: 'Unknown status' });
    match.status = status;
  }
  const only = objectId(restaurantId, 'restaurantId');
  if (only) match.restaurantId = only;
  page = Math.max(1, parseInt(page, 10) || 1);
  limit = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
  const [total, rows, restaurants] = await Promise.all([
    Settlement.countDocuments(match),
    Settlement.find(match).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).populate('restaurantOrderId', 'orderNumber').lean(),
    Restaurant.find().select('name').lean(),
  ]);
  const names = new Map(restaurants.map((r) => [String(r._id), r.name]));
  return {
    notice: NOTICE,
    settlements: rows.map((s) => ({ ...s, restaurantName: names.get(String(s.restaurantId)) || 'Unknown', orderNumber: s.restaurantOrderId?.orderNumber, restaurantOrderId: s.restaurantOrderId?._id || s.restaurantOrderId })),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  };
}

const reference = () => `SIM-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;

async function simulateSettle(id) {
  const done = await Settlement.findOneAndUpdate({ _id: id, status: 'PENDING' }, { $set: { status: 'SIMULATED_SETTLED', providerReference: reference(), settledAt: new Date() } }, { returnDocument: 'after' });
  if (done) return done;
  if (await Settlement.exists({ _id: id })) throw new AppError('This settlement is already marked as settled (simulated)', 409);
  throw new AppError('Settlement not found', 404);
}

// Marks every PENDING settlement (optionally of one restaurant) as simulated-settled.
async function simulateSettleAll(restaurantId) {
  const only = objectId(restaurantId, 'restaurantId');
  const pending = await Settlement.find({ status: 'PENDING', ...(only ? { restaurantId: only } : {}) }).select('_id');
  let settled = 0;
  for (const p of pending) {
    try { await simulateSettle(p._id); settled++; } catch (e) { if (e.statusCode !== 409) throw e; }
  }
  return { settled };
}

module.exports = { NOTICE, generate, list, simulateSettle, simulateSettleAll };
