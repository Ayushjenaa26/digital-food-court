// Role-gated probe endpoints. They let the frontend (and tests) verify that
// role-based authorisation works end-to-end; real feature routes arrive in Phase 2+.
const router = require('express').Router();
const { protect, authorize } = require('../middleware/auth');
const { ROLES } = require('../utils/constants');

router.use(protect);

const probe = (role) => (req, res) => res.json({ success: true, message: `${role} area`, user: req.user });

router.get('/customer', authorize(ROLES.CUSTOMER), probe('CUSTOMER'));
router.get('/restaurant', authorize(ROLES.RESTAURANT), probe('RESTAURANT'));
router.get('/admin', authorize(ROLES.ADMIN), probe('ADMIN'));

module.exports = router;
