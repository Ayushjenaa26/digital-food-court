const AppError = require('../utils/AppError');
const pick = require('../utils/pick');

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const str = (v) => (typeof v === 'string' ? v.trim() : v);

// Turns untrusted request data into a clean update object. Unknown / forbidden fields are dropped.
// `allowed` decides which fields the caller (restaurant owner vs admin) may set.
function cleanRestaurantInput(body, allowed) {
  const data = pick(body || {}, allowed);
  const errors = {};
  for (const k of ['name', 'description', 'logo', 'coverImage', 'location']) {
    if (data[k] !== undefined) {
      if (typeof data[k] !== 'string') errors[k] = 'Must be text';
      else data[k] = data[k].trim();
    }
  }
  if (data.cuisineTypes !== undefined) {
    const raw = Array.isArray(data.cuisineTypes) ? data.cuisineTypes : typeof data.cuisineTypes === 'string' ? data.cuisineTypes.split(',') : null;
    if (!raw || raw.some((c) => typeof c !== 'string')) errors.cuisineTypes = 'Must be a list of cuisines';
    else data.cuisineTypes = [...new Set(raw.map((c) => c.trim()).filter(Boolean))];
  }
  if (data.openingHours !== undefined) {
    const { open, close } = data.openingHours || {};
    if (!HHMM.test(str(open) || '') || !HHMM.test(str(close) || '')) errors.openingHours = 'Opening and closing times must be HH:MM';
    else data.openingHours = { open: open.trim(), close: close.trim() };
  }
  if (data.commissionPercentage !== undefined) {
    const n = Number(data.commissionPercentage);
    if (data.commissionPercentage === '' || !Number.isFinite(n) || n < 0 || n > 100) errors.commissionPercentage = 'Commission must be between 0 and 100';
    else data.commissionPercentage = n;
  }
  for (const k of ['isOpen', 'isActive']) {
    if (data[k] !== undefined && typeof data[k] !== 'boolean') errors[k] = 'Must be true or false';
  }
  if (Object.keys(errors).length) throw new AppError('Validation failed', 400, errors);
  return data;
}

const OWNER_FIELDS = ['name', 'description', 'logo', 'coverImage', 'location', 'cuisineTypes', 'openingHours', 'isOpen'];
const ADMIN_FIELDS = [...OWNER_FIELDS, 'commissionPercentage', 'isActive'];

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

module.exports = { cleanRestaurantInput, OWNER_FIELDS, ADMIN_FIELDS, escapeRegex };
