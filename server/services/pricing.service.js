const defaults = require('../config/pricing');

// Reusable, side-effect-free pricing. Everything is integer paise; percentages are applied with
// basis-point integer maths and rounded half-up, so totals always add up exactly.
//
//   groups: [{ restaurantId, restaurantName, commissionPercentage, items: [{ unitPrice, quantity, ... }] }]
//
// Rules
//   discount   = discountPercent of the food subtotal, shared across restaurants pro-rata (largest remainder)
//   taxable    = restaurant subtotal - its discount share
//   tax        = taxRatePercent of taxable (per restaurant)
//   commission = restaurant commission % of taxable            (platform keeps it)
//   payable    = taxable - commission                          (what the restaurant earns; tax & fee stay with the platform)
//   total      = sum(taxable) + sum(tax) + convenience fee     (what the customer pays)

const assertPaise = (n, what) => {
  if (!Number.isSafeInteger(n) || n < 0) throw new Error(`Pricing: ${what} must be a non-negative integer (paise), got ${n}`);
  return n;
};
const percentOf = (amount, percent) => Math.round((amount * Math.round(percent * 100)) / 10000);

// Splits `total` across `weights` so the parts are integers that sum exactly to `total`.
function allocate(total, weights) {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (!sum || !total) return weights.map(() => 0);
  const raw = weights.map((w) => (total * w) / sum);
  const parts = raw.map(Math.floor);
  let left = total - parts.reduce((a, b) => a + b, 0);
  raw
    .map((r, i) => ({ i, frac: r - Math.floor(r) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i)
    .forEach(({ i }) => {
      if (left-- > 0) parts[i] += 1;
    });
  return parts;
}

function calculatePricing(groups, config = defaults) {
  const subtotals = groups.map((g) =>
    g.items.reduce((s, it) => s + assertPaise(it.unitPrice, 'unitPrice') * (Number.isInteger(it.quantity) && it.quantity > 0 ? it.quantity : assertPaise(-1, 'quantity')), 0),
  );
  const subtotal = subtotals.reduce((a, b) => a + b, 0);
  const discount = Math.min(subtotal, percentOf(subtotal, config.discountPercent));
  const discounts = allocate(discount, subtotals);

  const restaurants = groups.map((g, i) => {
    const taxable = subtotals[i] - discounts[i];
    const tax = percentOf(taxable, config.taxRatePercent);
    const commissionPercentage = g.commissionPercentage ?? 0;
    const commissionAmount = percentOf(taxable, commissionPercentage);
    return {
      restaurantId: g.restaurantId,
      restaurantName: g.restaurantName,
      items: g.items,
      subtotal: subtotals[i],
      discount: discounts[i],
      taxableAmount: taxable,
      tax,
      total: taxable + tax,
      commissionPercentage,
      commissionAmount,
      restaurantPayableAmount: taxable - commissionAmount,
    };
  });

  const tax = restaurants.reduce((s, r) => s + r.tax, 0);
  const convenienceFee = restaurants.length ? assertPaise(config.convenienceFeePaise, 'convenienceFee') : 0;
  const total = subtotal - discount + tax + convenienceFee;
  return {
    restaurants,
    subtotal,
    discount,
    tax,
    convenienceFee,
    total,
    rates: { taxLabel: config.taxLabel, taxRatePercent: config.taxRatePercent, discountPercent: config.discountPercent },
  };
}

// What a customer may see: the same breakdown without the platform's commission figures.
function toCustomerPricing(p) {
  return {
    ...p,
    restaurants: p.restaurants.map(({ commissionPercentage, commissionAmount, restaurantPayableAmount, ...rest }) => rest), // eslint-disable-line no-unused-vars
  };
}

module.exports = { calculatePricing, toCustomerPricing, allocate, percentOf };
