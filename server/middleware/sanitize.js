const AppError = require('../utils/AppError');

// NoSQL-injection guard. Payloads such as {"email":{"$ne":""}} or ?search[$gt]= try to smuggle MongoDB
// operators into a query. No legitimate request of this API contains a key starting with "$" or containing ".",
// so such requests are refused outright instead of being silently rewritten.
function hasOperatorKey(value, depth = 0) {
  if (!value || typeof value !== 'object' || depth > 10) return false;
  for (const [k, v] of Object.entries(value)) {
    if (k.startsWith('$') || k.includes('.') || /\[\s*\$/.test(k)) return true;
    if (hasOperatorKey(v, depth + 1)) return true;
  }
  return false;
}

module.exports = (req, _res, next) => {
  if (hasOperatorKey(req.body) || hasOperatorKey(req.query) || hasOperatorKey(req.params)) {
    return next(new AppError('Invalid request: field names may not start with "$" or contain "."', 400));
  }
  next();
};
