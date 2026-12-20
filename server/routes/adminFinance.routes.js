// Admin-only financial endpoints. Mounted inside admin.routes.js, after protect + authorize(ADMIN).
const router = require('express').Router();
const ctrl = require('../controllers/adminFinance.controller');
const objectId = require('../middleware/objectId');

router.param('id', objectId);

router.get('/dashboard/summary', ctrl.summary);
router.get('/dashboard/charts', ctrl.charts);

router.get('/reports/revenue', ctrl.revenue); // ?period=daily|weekly|monthly&from&to
router.get('/reports/restaurant-sales', ctrl.restaurantSales);
router.get('/reports/commission', ctrl.commission);
router.get('/reports/refunds', ctrl.refunds);

router.get('/performance/restaurants', ctrl.performance);
router.get('/restaurants/:id/sales', ctrl.restaurantDetail);

router.get('/settlements/ledger', ctrl.settlementLedger);
router.post('/settlements/generate', ctrl.generateSettlements);
router.post('/settlements/simulate-settle', ctrl.settleAll);
router.get('/settlements', ctrl.listSettlements);
router.post('/settlements/:id/simulate-settle', ctrl.settleOne);

router.route('/sponsored').get(ctrl.listSponsored).post(ctrl.createSponsored);
router.patch('/sponsored/:id/cancel', ctrl.cancelSponsored);

module.exports = router;
