const router = require('express').Router();
const ctrl = require('../controllers/adminRestaurant.controller');
const { protect, authorize } = require('../middleware/auth');
const objectId = require('../middleware/objectId');
const { ROLES } = require('../utils/constants');

router.param('id', objectId);
router.use(protect, authorize(ROLES.ADMIN));

router.route('/restaurants').get(ctrl.list).post(ctrl.create);
router.route('/restaurants/:id').get(ctrl.get).put(ctrl.update).delete(ctrl.remove);
router.patch('/restaurants/:id/status', ctrl.setStatus);
router.patch('/restaurants/:id/commission', ctrl.setCommission);

router.use(require('./adminFinance.routes'));

module.exports = router;
