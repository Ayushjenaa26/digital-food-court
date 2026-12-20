require('dotenv').config();

const required = ['MONGODB_URI', 'JWT_SECRET'];
const missing = required.filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`Missing required environment variables: ${missing.join(', ')}`);
  console.error('Copy server/.env.example to server/.env and fill in the values.');
  process.exit(1);
}

if (process.env.JWT_SECRET.length < 32) {
  console.error('JWT_SECRET is too short: use at least 32 random characters.');
  console.error('Generate one with: node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"');
  process.exit(1);
}
if ((process.env.NODE_ENV || 'development') === 'production' && !process.env.CLIENT_URL) {
  console.error('CLIENT_URL must be set in production (it is the only origin allowed by CORS).');
  process.exit(1);
}

module.exports = {
  trustProxy: process.env.TRUST_PROXY ? (Number.isNaN(Number(process.env.TRUST_PROXY)) ? process.env.TRUST_PROXY : Number(process.env.TRUST_PROXY)) : false,
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGODB_URI,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  // The payment gateway is a development-only simulation. It is OFF in production unless explicitly enabled.
  simulatedPayments: process.env.ALLOW_SIMULATED_PAYMENTS
    ? process.env.ALLOW_SIMULATED_PAYMENTS === 'true'
    : (process.env.NODE_ENV || 'development') !== 'production',
};
