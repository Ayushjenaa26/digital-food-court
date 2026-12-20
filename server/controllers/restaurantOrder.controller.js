const asyncHandler = require('../utils/asyncHandler');
const svc = require('../services/restaurantOrder.service');

// Every handler below uses req.restaurant._id, which restaurantOwner middleware loaded from the LOGGED-IN
// user's own account. Any restaurantId in the query string, URL or body is ignored.
exports.list = asyncHandler(async (req, res) => {
  const { group, page, limit } = req.query;
  res.json({ success: true, ...(await svc.list(req.restaurant._id, { group: typeof group === 'string' ? group : undefined, page, limit })) });
});

exports.summary = asyncHandler(async (req, res) => res.json({ success: true, summary: await svc.summary(req.restaurant._id) }));

exports.get = asyncHandler(async (req, res) => res.json({ success: true, order: await svc.getOne(req.restaurant._id, req.params.id) }));

// PATCH /my-restaurant/orders/:id/status  { status, reason? }
exports.setStatus = asyncHandler(async (req, res) => {
  const { status, reason } = req.body || {};
  const result = await svc.changeStatus(req.restaurant._id, req.params.id, typeof status === 'string' ? status : undefined, reason);
  res.json({ success: true, ...result, order: await svc.getOne(req.restaurant._id, req.params.id) });
});
