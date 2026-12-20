const crypto = require('crypto');
const env = require('../config/env');
const AppError = require('../utils/AppError');

// ---- DEVELOPMENT-ONLY simulated payment gateway ----------------------------------------------
// No money moves and no card data is handled. The caller (the checkout page) simply tells the
// "gateway" whether the payment should succeed or fail so both paths can be tested.
// Refuses to run in production unless ALLOW_SIMULATED_PAYMENTS=true.

const newTransactionId = () => `SIM-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

function assertEnabled() {
  if (!env.simulatedPayments) throw new AppError('The simulated payment gateway is disabled in this environment', 403);
}

// Returns the gateway's verdict for a payment. A real gateway would be a network call here.
function charge({ outcome }) {
  assertEnabled();
  if (outcome === 'FAILED') return { status: 'FAILED', failureReason: 'Simulated payment failure (card declined)' };
  return { status: 'SUCCESS' };
}

module.exports = { charge, newTransactionId, assertEnabled };
