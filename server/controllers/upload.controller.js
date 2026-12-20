const fs = require('fs');
const AppError = require('../utils/AppError');
const { hasImageSignature } = require('../middleware/upload');

exports.uploadImage = (req, res) => {
  if (!req.file) throw new AppError('No image uploaded (field name: image)', 400);
  if (!hasImageSignature(req.file)) {
    fs.unlink(req.file.path, () => {});
    throw new AppError('File is not a valid image', 400);
  }
  res.status(201).json({ success: true, url: `/uploads/${req.file.filename}` });
};
