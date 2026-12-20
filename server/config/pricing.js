// Checkout pricing rules - the ONLY place tax / fee / discount assumptions live.
// Override per environment in server/.env (see .env.example). All money is integer paise.
const num = (v, d) => (v !== undefined && v !== '' && Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : d);

module.exports = Object.freeze({
  taxLabel: process.env.TAX_LABEL || 'GST',
  taxRatePercent: num(process.env.TAX_RATE_PERCENT, 5), // % of (subtotal - discount), per restaurant
  convenienceFeePaise: Math.round(num(process.env.CONVENIENCE_FEE_PAISE, 1000)), // flat, once per checkout (platform revenue)
  discountPercent: Math.min(100, num(process.env.DISCOUNT_PERCENT, 0)), // % off the food subtotal; 0 = no promotion
});
