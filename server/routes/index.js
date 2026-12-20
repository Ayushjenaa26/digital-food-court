const router = require('express').Router();

router.get('/health', (_req, res) => res.json({ success: true, status: 'ok', time: new Date().toISOString() }));
router.use('/auth', require('./auth.routes'));
router.use('/protected', require('./protected.routes'));
router.use('/restaurants', require('./restaurant.routes'));
router.use('/my-restaurant', require('./portal.routes'));
router.use('/admin', require('./admin.routes'));
router.use('/uploads', require('./upload.routes'));
router.use('/cart', require('./cart.routes'));
router.use('/checkout', require('./checkout.routes'));
router.use('/payments', require('./payment.routes'));
router.use('/orders', require('./order.routes'));
router.use('/notifications', require('./notification.routes'));

module.exports = router;
