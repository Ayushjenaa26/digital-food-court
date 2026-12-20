const router = require('express').Router();
const { rateLimit } = require('express-rate-limit');
const { protect, authorize } = require('../middleware/auth');
const ctrl = require('../controllers/checkout.controller');
const { ROLES } = require('../utils/constants');

// Payment is the most sensitive endpoint: per-customer limit (the idempotency key already makes retries safe).
const payLimiter = rateLimit({
  windowMs: 60 * 1000, limit: 60, standardHeaders: true, legacyHeaders: false,
  keyGenerator: (req) => String(req.user._id), validate: { keyGeneratorIpFallback: false },
  message: { success: false, message: 'Too many payment attempts, please wait a minute' },
});

router.use(protect, authorize(ROLES.CUSTOMER));
router.get('/', ctrl.preview);
router.post('/pay', payLimiter, ctrl.pay);

module.exports = router;
