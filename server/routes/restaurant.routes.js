const router = require('express').Router();
const ctrl = require('../controllers/restaurant.controller');
const objectId = require('../middleware/objectId');

router.param('id', objectId);
router.get('/', ctrl.list);
router.get('/cuisines', ctrl.cuisines);
router.get('/:id', ctrl.detail);

module.exports = router;
