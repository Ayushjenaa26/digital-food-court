const router = require('express').Router();
const { protect, authorize } = require('../middleware/auth');
const objectId = require('../middleware/objectId');
const ctrl = require('../controllers/cart.controller');
const { ROLES } = require('../utils/constants');

router.param('id', objectId);
router.param('restaurantId', objectId);
router.use(protect, authorize(ROLES.CUSTOMER));

router.route('/').get(ctrl.getCart).delete(ctrl.clearCart);
router.post('/items', ctrl.addItem);
router.route('/items/:id').put(ctrl.updateItem).delete(ctrl.removeItem);
router.delete('/restaurant/:restaurantId', ctrl.removeRestaurant);
router.post('/validate', ctrl.validate);

module.exports = router;
