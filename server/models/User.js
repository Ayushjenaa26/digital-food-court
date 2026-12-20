const mongoose = require('mongoose');
require('./Restaurant'); // ensure the ref'd model is registered for populate()
const { ROLES, ROLE_LIST } = require('../utils/constants');

const userSchema = new mongoose.Schema({
  name: { type: String, required: [true, 'Name is required'], trim: true, minlength: 2, maxlength: 80 },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email'],
  },
  phone: {
    type: String,
    required: [true, 'Phone is required'],
    trim: true,
    match: [/^[0-9+\-\s]{7,15}$/, 'Please provide a valid phone number'],
  },
  password: { type: String, required: true, select: false }, // always a bcrypt hash
  role: { type: String, enum: ROLE_LIST, default: ROLES.CUSTOMER, required: true },
  restaurantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Restaurant',
    required: function () {
      return this.role === ROLES.RESTAURANT;
    },
    validate: {
      validator: function (v) {
        return this.role === ROLES.RESTAURANT || v == null;
      },
      message: 'restaurantId is only allowed for RESTAURANT users',
    },
  },
  isActive: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now, immutable: true },
});

userSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.password;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('User', userSchema);
