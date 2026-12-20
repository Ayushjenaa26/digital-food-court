const router = require('express').Router();
const ctrl = require('../controllers/portal.controller');
const orders = require('../controllers/restaurantOrder.controller');
const { protect, authorize } = require('../middleware/auth');
const restaurantOwner = require('../middleware/restaurantOwner');
const objectId = require('../middleware/objectId');
const { ROLES } = require('../utils/constants');

router.param('id', objectId);
router.use(protect, authorize(ROLES.RESTAURANT), restaurantOwner);

router.route('/').get(ctrl.getProfile).put(ctrl.updateProfile);
router.get('/stats', ctrl.getStats);
router.get('/menu', ctrl.getMenu);

router.post('/categories', ctrl.createCategory);
router.route('/categories/:id').put(ctrl.updateCategory).delete(ctrl.deleteCategory);

router.post('/items', ctrl.createItem);
router.route('/items/:id').put(ctrl.updateItem).delete(ctrl.deleteItem);
router.patch('/items/:id/availability', ctrl.setAvailability);

router.get('/orders', orders.list);
router.get('/orders/summary', orders.summary);
router.get('/orders/:id', orders.get);
router.patch('/orders/:id/status', orders.setStatus);

module.exports = router;
