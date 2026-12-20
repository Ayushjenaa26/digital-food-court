const router = require('express').Router();
const { protect, authorize } = require('../middleware/auth');
const objectId = require('../middleware/objectId');
const ctrl = require('../controllers/checkout.controller');
const { ROLES } = require('../utils/constants');

router.param('id', objectId);
router.use(protect, authorize(ROLES.CUSTOMER));
router.get('/:id', ctrl.getOrder);
router.post('/:id/cancel', ctrl.cancelOrder);

module.exports = router;
