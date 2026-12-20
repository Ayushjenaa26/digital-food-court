const router = require('express').Router();
const { rateLimit } = require('express-rate-limit');
const { protect, authorize } = require('../middleware/auth');
const { upload } = require('../middleware/upload');
const { uploadImage } = require('../controllers/upload.controller');
const { ROLES } = require('../utils/constants');

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 100, standardHeaders: true, legacyHeaders: false, message: { success: false, message: 'Too many uploads, try again later' } });

router.post('/', limiter, protect, authorize(ROLES.RESTAURANT, ROLES.ADMIN), upload.single('image'), uploadImage);

module.exports = router;
