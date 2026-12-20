const mongoose = require('mongoose');

let warned = false;

// Runs fn(session) inside a MongoDB transaction (all-or-nothing). Transactions need a replica set
// (Atlas always is). On a standalone mongod they are unsupported, so we fall back to running without
// one (session = null) and say so once - the cart claim + idempotency still protect against duplicates.
async function runInTransaction(fn) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } catch (err) {
    if (/Transaction numbers are only allowed|replica set|IllegalOperation/i.test(err.message) && err.codeName !== 'WriteConflict') {
      if (!warned) console.warn('MongoDB transactions are not supported here; running checkout without one.');
      warned = true;
      return fn(null);
    }
    throw err;
  } finally {
    await session.endSession();
  }
}

module.exports = { runInTransaction };
