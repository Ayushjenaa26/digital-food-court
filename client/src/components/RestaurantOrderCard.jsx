import { Clock, Hash, User } from 'lucide-react'
import { NEXT_ACTION, STATUS_LABEL, STATUS_STYLE, formatDateTime, timeAgo } from '../utils/orders'
import { formatPrice } from '../utils/format'

export default function RestaurantOrderCard({ order, busy, onAction, onReject }) {
  const next = NEXT_ACTION[order.status]
  return (
    <article className="rounded-xl border border-slate-200 bg-white" data-testid="order-card" data-order={order.orderNumber} aria-label={`Order ${order.orderNumber}`}>
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <div>
          <p className="font-mono text-sm font-semibold text-slate-900" data-testid="child-id">{order.orderNumber}</p>
          <p className="text-xs text-slate-500">Parent order <span className="font-mono" data-testid="parent-id">{order.parentOrderNumber}</span></p>
        </div>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[order.status]}`} data-testid="order-status">{STATUS_LABEL[order.status]}</span>
      </header>

      <div className="grid gap-4 px-4 py-3 md:grid-cols-3">
        <div className="md:col-span-2">
          <ul className="divide-y divide-slate-100 text-sm">
            {order.items.map((it) => (
              <li key={it.menuItemId} className="flex justify-between gap-3 py-1.5">
                <span>
                  <span className="font-semibold tabular-nums">{it.quantity} ×</span> {it.name}
                  {it.addons?.length > 0 && <span className="block text-xs text-slate-500">Add-ons: {it.addons.join(', ')}</span>}
                </span>
                <span className="tabular-nums text-slate-600">{formatPrice(it.lineTotal)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-slate-400">Add-ons: {order.items.some((i) => i.addons?.length) ? 'see items' : 'none'}</p>
        </div>
        <dl className="space-y-1.5 text-sm">
          <div className="flex items-center gap-1.5 text-slate-600"><Hash size={14} /> <dt className="sr-only">Pickup reference</dt><dd>Pickup ref <span className="font-mono font-semibold text-slate-900" data-testid="pickup-ref">{order.pickupReference}</span></dd></div>
          <div className="flex items-center gap-1.5 text-slate-600"><User size={14} /> <dd>{order.customerFirstName}</dd></div>
          <div className="flex items-center gap-1.5 text-slate-600"><Clock size={14} /> <dd title={new Date(order.createdAt).toLocaleString()}>{formatDateTime(order.createdAt)} · {timeAgo(order.createdAt)}</dd></div>
          <div className="flex justify-between border-t border-slate-100 pt-1.5"><dt className="text-slate-500">Restaurant subtotal</dt><dd className="font-bold tabular-nums" data-testid="order-subtotal">{formatPrice(order.subtotal)}</dd></div>
          {order.discountAmount > 0 && <div className="flex justify-between text-xs text-slate-500"><dt>After discount</dt><dd>{formatPrice(order.subtotal - order.discountAmount)}</dd></div>}
        </dl>
      </div>

      {order.status === 'REJECTED' && (
        <div className="border-t border-red-100 bg-red-50 px-4 py-2 text-sm text-red-800" data-testid="reject-note">
          <strong>Rejected:</strong> {order.rejectionReason}
          <span className="block text-xs">Customer refunded {formatPrice(order.refundedAmount)} (simulated) · your commission of {formatPrice(order.commissionReversedAmount)} was reversed</span>
        </div>
      )}

      {(next || order.status === 'PENDING') && onAction && (
        <footer className="flex flex-wrap gap-2 border-t border-slate-100 bg-slate-50 px-4 py-3">
          {next && (
            <button type="button" disabled={busy} onClick={() => onAction(order, next.to)} data-action={next.to} className="rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-60">
              {next.label}
            </button>
          )}
          {order.status === 'PENDING' && (
            <button type="button" disabled={busy} onClick={() => onReject(order)} data-action="REJECTED" className="rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60">Reject…</button>
          )}
        </footer>
      )}
    </article>
  )
}
