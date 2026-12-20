import { Link, useParams } from 'react-router-dom'
import { CheckCircle2, MapPin, Store } from 'lucide-react'
import useFetch from '../../hooks/useFetch'
import Spinner from '../../components/Spinner'
import PriceSummary from '../../components/PriceSummary'
import DevPaymentBanner from '../../components/DevPaymentBanner'
import { getOrder } from '../../services/checkoutService'
import { getErrorMessage } from '../../services/api'
import { formatPrice } from '../../utils/format'

export default function OrderConfirmation() {
  const { id } = useParams()
  const { data, error, loading } = useFetch(() => getOrder(id), id)

  if (loading) return <div className="flex justify-center py-20"><Spinner /></div>
  if (error) return <p className="text-center text-red-600">{getErrorMessage(error, 'Order not found')}</p>
  const { order, restaurantOrders, payment } = data

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="rounded-xl border border-green-200 bg-green-50 p-5 text-center">
        <CheckCircle2 className="mx-auto text-green-600" size={44} />
        <h1 className="mt-2 text-2xl font-bold text-slate-900">Order confirmed</h1>
        <p className="mt-1 text-sm text-slate-600">Order ID <span className="font-mono font-semibold text-slate-900" data-testid="order-number">{order.orderNumber}</span></p>
        <p className="mt-3 flex items-center justify-center gap-1 text-sm text-slate-600" data-testid="collect-note"><MapPin size={14} /> Collect each restaurant&apos;s food directly from that restaurant when it is ready. Quote your order ID.</p>
        <Link to={`/orders/${order._id}/track`} className="mt-4 inline-block rounded-lg bg-orange-500 px-5 py-2 font-semibold text-white hover:bg-orange-600">Track your order</Link>
      </div>

      <div className="grid gap-5 md:grid-cols-3">
        <div className="space-y-4 md:col-span-2">
          <h2 className="font-semibold text-slate-900">Your {restaurantOrders.length} restaurant {restaurantOrders.length === 1 ? 'order' : 'orders'}</h2>
          {restaurantOrders.map((r) => (
            <section key={r._id} className="rounded-xl border border-slate-200 bg-white" data-testid="restaurant-order" aria-label={r.restaurantName}>
              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
                <span className="flex items-center gap-2 font-semibold text-slate-900"><Store size={16} /> {r.restaurantName}</span>
                <span className="flex items-center gap-2">
                  {r.preparationStatus === 'REJECTED' && <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">Rejected · refunded</span>}
                  <span className="font-mono text-xs text-slate-500" data-testid="child-number">{r.orderNumber}</span>
                </span>
              </header>
              <ul className="divide-y divide-slate-100 px-4">
                {r.items.map((it) => (
                  <li key={it.menuItemId} className="flex justify-between gap-3 py-2 text-sm">
                    <span>{it.name} <span className="text-slate-500">× {it.quantity}</span></span>
                    <span className="tabular-nums">{formatPrice(it.lineTotal)}</span>
                  </li>
                ))}
              </ul>
              <footer className="flex justify-between border-t border-slate-100 bg-slate-50 px-4 py-2 text-sm">
                <span className="text-slate-600">Subtotal</span><span className="font-semibold tabular-nums">{formatPrice(r.subtotal)}</span>
              </footer>
            </section>
          ))}
        </div>

        <aside className="h-fit space-y-4 rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="font-semibold text-slate-900">Payment</h2>
          <PriceSummary {...order.pricing} total={order.totalAmount} totalLabel="Total paid" />
          <dl className="space-y-1 border-t border-slate-100 pt-3 text-sm">
            <div className="flex justify-between gap-2"><dt className="text-slate-500">Status</dt><dd className="font-semibold text-green-700" data-testid="payment-status">{payment.status}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-slate-500">Transaction</dt><dd className="font-mono text-xs">{payment.transactionId}</dd></div>
          </dl>
          {payment.simulated && <DevPaymentBanner />}
        </aside>
      </div>
      <p className="text-center"><Link to="/restaurants" className="text-sm font-medium text-slate-600 hover:text-slate-900">Continue shopping</Link></p>
    </div>
  )
}
