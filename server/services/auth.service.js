const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const { ROLES } = require('../utils/constants');

const SALT_ROUNDS = 12;
// Pre-computed hash used to keep login timing similar when the email doesn't exist.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', SALT_ROUNDS);

const hashPassword = (plain) => bcrypt.hash(plain, SALT_ROUNDS);

const signToken = (user) =>
  jwt.sign({ sub: user._id.toString(), role: user.role }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });

async function registerCustomer({ name, email, phone, password }) {
  const existing = await User.findOne({ email: String(email).toLowerCase().trim() });
  if (existing) throw new AppError('Email is already registered', 409);

  // Role is forced to CUSTOMER: public registration can never create privileged accounts.
  const user = await User.create({
    name,
    email,
    phone,
    password: await hashPassword(password),
    role: ROLES.CUSTOMER,
  });
  return user;
}

async function login({ email, password }) {
  const user = await User.findOne({ email: String(email).toLowerCase().trim() }).select('+password');
  const ok = await bcrypt.compare(password, user ? user.password : DUMMY_HASH);
  if (!user || !ok) throw new AppError('Invalid email or password', 401);
  if (!user.isActive) throw new AppError('Account is deactivated. Contact support.', 403);
  return user;
}

module.exports = { hashPassword, signToken, registerCustomer, login };
