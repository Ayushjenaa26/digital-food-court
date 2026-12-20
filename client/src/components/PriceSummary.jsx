import { formatPrice } from '../utils/format'

// Subtotal / discount / tax / fee / total. `pricing` is the server's breakdown (checkout preview or a stored order).
export default function PriceSummary({ subtotal, discount, tax, taxLabel, taxRatePercent, convenienceFee, total, totalLabel = 'Total' }) {
  const row = (label, value, cls = '') => (
    <div className={`flex justify-between gap-3 ${cls}`}><dt className="text-slate-600">{label}</dt><dd className="tabular-nums">{value}</dd></div>
  )
  return (
    <dl className="space-y-2 text-sm">
      {row('Items subtotal', formatPrice(subtotal))}
      {discount > 0 && row('Discount', `− ${formatPrice(discount)}`, 'text-green-700')}
      {row(`${taxLabel || 'Tax'}${taxRatePercent !== undefined ? ` (${taxRatePercent}%)` : ''}`, formatPrice(tax))}
      {row('Convenience fee', formatPrice(convenienceFee))}
      <div className="flex justify-between gap-3 border-t border-slate-200 pt-3 text-base font-bold">
        <dt>{totalLabel}</dt><dd className="tabular-nums" data-testid="payable-total">{formatPrice(total)}</dd>
      </div>
    </dl>
  )
}
