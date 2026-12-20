const Notification = require('../models/Notification');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

// Everything is scoped to req.user: a notification id that belongs to someone else is simply "not found".
exports.list = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20));
  const filter = { userId: req.user._id, ...(req.query.unread === 'true' ? { readAt: null } : {}) };
  const [items, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit),
    Notification.countDocuments(filter),
    Notification.countDocuments({ userId: req.user._id, readAt: null }),
  ]);
  res.json({ success: true, notifications: items, unreadCount, pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) } });
});

exports.markRead = asyncHandler(async (req, res) => {
  const n = await Notification.findOneAndUpdate({ _id: req.params.id, userId: req.user._id }, { $set: { readAt: new Date() } }, { returnDocument: 'after' });
  if (!n) throw new AppError('Notification not found', 404);
  // keep the first read time if it was already read
  res.json({ success: true, notification: n, unreadCount: await Notification.countDocuments({ userId: req.user._id, readAt: null }) });
});

exports.markAllRead = asyncHandler(async (req, res) => {
  const r = await Notification.updateMany({ userId: req.user._id, readAt: null }, { $set: { readAt: new Date() } });
  res.json({ success: true, updated: r.modifiedCount, unreadCount: 0 });
});
