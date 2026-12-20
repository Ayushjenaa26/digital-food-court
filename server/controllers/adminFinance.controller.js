const mongoose = require('mongoose');
const Restaurant = require('../models/Restaurant');
const SponsoredListing = require('../models/SponsoredListing');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const report = require('../services/adminReport.service');
const settlements = require('../services/settlement.service');

const send = (res, data) => res.json({ success: true, ...data });

// ---- dashboard & reports (read-only aggregations) ----
exports.summary = asyncHandler(async (req, res) => send(res, { summary: await report.summary(req.query) }));
exports.charts = asyncHandler(async (req, res) => send(res, { charts: await report.charts(req.query) }));
exports.revenue = asyncHandler(async (req, res) => send(res, { report: await report.revenueReport(req.query) }));
exports.restaurantSales = asyncHandler(async (req, res) => send(res, { report: await report.restaurantSales(req.query) }));
exports.commission = asyncHandler(async (req, res) => send(res, { report: await report.commissionReport(req.query) }));
exports.refunds = asyncHandler(async (req, res) => send(res, { report: await report.refundReport(req.query) }));
exports.restaurantDetail = asyncHandler(async (req, res) => send(res, { report: await report.restaurantDetail(req.params.id, req.query) }));
exports.performance = asyncHandler(async (req, res) => {
  const range = report.parseRange(req.query);
  send(res, { range, rows: await report.restaurantRows(range) });
});

// ---- settlements (simulated) ----
exports.settlementLedger = asyncHandler(async (req, res) => {
  const ledger = await report.settlementLedger();
  const names = new Map((await Restaurant.find().select('name').lean()).map((r) => [String(r._id), r.name]));
  send(res, { notice: settlements.NOTICE, ledger: { ...ledger, rows: ledger.rows.map((r) => ({ ...r, name: names.get(String(r.restaurantId)) || 'Unknown' })) } });
});
exports.listSettlements = asyncHandler(async (req, res) => send(res, await settlements.list(req.query)));
exports.generateSettlements = asyncHandler(async (req, res) => send(res, { notice: settlements.NOTICE, ...(await settlements.generate(req.body?.restaurantId)) }));
exports.settleOne = asyncHandler(async (req, res) => send(res, { notice: settlements.NOTICE, settlement: await settlements.simulateSettle(req.params.id) }));
exports.settleAll = asyncHandler(async (req, res) => send(res, { notice: settlements.NOTICE, ...(await settlements.simulateSettleAll(req.body?.restaurantId)) }));

// ---- sponsored listings (third revenue stream) ----
const decorate = (l, restaurants) => {
  const now = Date.now();
  return { ...l, restaurantName: restaurants.get(String(l.restaurantId)) || 'Unknown', isLive: l.status === 'ACTIVE' && l.startsAt <= now && l.endsAt >= now };
};
exports.listSponsored = asyncHandler(async (_req, res) => {
  const [rows, restaurants] = await Promise.all([SponsoredListing.find().sort({ startsAt: -1 }).lean(), Restaurant.find().select('name').lean()]);
  const names = new Map(restaurants.map((r) => [String(r._id), r.name]));
  send(res, { sponsored: rows.map((l) => decorate(l, names)) });
});
exports.createSponsored = asyncHandler(async (req, res) => {
  const { restaurantId, feeAmount, startsAt, endsAt, note } = req.body || {};
  const errors = {};
  if (!mongoose.isValidObjectId(restaurantId)) errors.restaurantId = 'Choose a restaurant';
  if (!Number.isInteger(feeAmount) || feeAmount < 1 || feeAmount > 100000000) errors.feeAmount = 'Fee must be a positive whole number of paise';
  const s = new Date(startsAt);
  const e = new Date(endsAt);
  if (!startsAt || Number.isNaN(s.getTime())) errors.startsAt = 'Valid start date required';
  if (!endsAt || Number.isNaN(e.getTime())) errors.endsAt = 'Valid end date required';
  if (!errors.startsAt && !errors.endsAt && e <= s) errors.endsAt = 'End must be after the start';
  if (note !== undefined && (typeof note !== 'string' || note.length > 200)) errors.note = 'Note must be at most 200 characters';
  if (Object.keys(errors).length) throw new AppError('Validation failed', 400, errors);
  const restaurant = await Restaurant.findById(restaurantId).select('name');
  if (!restaurant) throw new AppError('Restaurant not found', 404);
  const listing = await SponsoredListing.create({ restaurantId, feeAmount, startsAt: s, endsAt: e, note, createdBy: req.user._id });
  send(res.status(201), { sponsored: decorate(listing.toObject(), new Map([[String(restaurant._id), restaurant.name]])) });
});
exports.cancelSponsored = asyncHandler(async (req, res) => {
  const listing = await SponsoredListing.findOneAndUpdate({ _id: req.params.id, status: 'ACTIVE' }, { status: 'CANCELLED' }, { returnDocument: 'after' }).lean();
  if (!listing) throw new AppError((await SponsoredListing.exists({ _id: req.params.id })) ? 'Listing is already cancelled' : 'Listing not found', (await SponsoredListing.exists({ _id: req.params.id })) ? 409 : 404);
  const r = await Restaurant.findById(listing.restaurantId).select('name');
  send(res, { sponsored: decorate(listing, new Map([[String(listing.restaurantId), r?.name]])) });
});
