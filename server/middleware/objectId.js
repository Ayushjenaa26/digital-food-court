const mongoose = require('mongoose');
const AppError = require('../utils/AppError');

// router.param('id', validateObjectId) -> 400 instead of a Mongoose CastError for malformed ids.
module.exports = (req, _res, next, value) => (mongoose.isValidObjectId(value) ? next() : next(new AppError('Invalid id', 400)));
