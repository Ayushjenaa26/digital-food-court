const env = require('../config/env');
const authService = require('../services/auth.service');
const asyncHandler = require('../utils/asyncHandler');
const { COOKIE_NAME } = require('../middleware/auth');

const cookieOptions = () => ({
  httpOnly: true,
  secure: env.nodeEnv === 'production',
  sameSite: env.nodeEnv === 'production' ? 'none' : 'lax',
  path: '/',
});

function sendAuth(res, status, user) {
  const token = authService.signToken(user);
  res.cookie(COOKIE_NAME, token, { ...cookieOptions(), maxAge: 7 * 24 * 60 * 60 * 1000 });
  res.status(status).json({ success: true, token, user });
}

exports.register = asyncHandler(async (req, res) => {
  const user = await authService.registerCustomer(req.body);
  sendAuth(res, 201, user);
});

exports.login = asyncHandler(async (req, res) => {
  const user = await authService.login(req.body);
  sendAuth(res, 200, user);
});

exports.logout = (_req, res) => {
  res.clearCookie(COOKIE_NAME, cookieOptions());
  res.json({ success: true, message: 'Logged out' });
};

exports.me = asyncHandler(async (req, res) => {
  await req.user.populate('restaurantId', 'name cuisineTypes isActive');
  res.json({ success: true, user: req.user });
});
