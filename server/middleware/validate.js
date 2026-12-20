const AppError = require('../utils/AppError');

const isStr = (v) => typeof v === 'string';

function fail(errors) {
  return new AppError('Validation failed', 400, errors);
}

exports.validateRegister = (req, _res, next) => {
  const { name, email, phone, password } = req.body || {};
  const errors = {};
  if (!isStr(name) || name.trim().length < 2) errors.name = 'Name must be at least 2 characters';
  if (!isStr(email) || !/^\S+@\S+\.\S+$/.test(email.trim())) errors.email = 'Valid email is required';
  if (!isStr(phone) || !/^[0-9+\-\s]{7,15}$/.test(phone.trim())) errors.phone = 'Valid phone number is required';
  if (!isStr(password) || password.length < 8) errors.password = 'Password must be at least 8 characters';
  else if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) errors.password = 'Password must contain letters and numbers';
  if (Object.keys(errors).length) return next(fail(errors));
  req.body = { name: name.trim(), email: email.trim(), phone: phone.trim(), password };
  next();
};

exports.validateLogin = (req, _res, next) => {
  const { email, password } = req.body || {};
  const errors = {};
  if (!isStr(email) || !email.trim()) errors.email = 'Email is required';
  if (!isStr(password) || !password) errors.password = 'Password is required';
  if (Object.keys(errors).length) return next(fail(errors));
  req.body = { email: email.trim(), password };
  next();
};
