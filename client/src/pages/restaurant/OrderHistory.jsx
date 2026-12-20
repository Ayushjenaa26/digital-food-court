import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Ban, CheckCircle2, ClipboardList, Percent, ThumbsUp, Wallet, Banknote } from 'lucide-react'
import useFetch from '../../hooks/useFetch'
import Spinner from '../../components/Spinner'
import RestaurantOrderCard from '../../components/RestaurantOrderCard'
import { getOrderSummary, listOrders } from '../../services/restaurantOrderService'
import { getErrorMessage } from '../../services/api'
import { formatPrice } from '../../utils/format'

function Stat({ icon: Icon, label, value, hint, tone = 'text-orange-500', id }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <Icon size={20} className={tone} />
      <p className="mt-2 text-2xl font-bold tabular-nums" data-testid={id}>{value}</p>
      <p className="text-sm text-slate-500">{label}</p>
      {hint && <p className="mt-0.5 text-xs text-slate-400">{hint}</p>}
    </div>
  )
}

export default function OrderHistory() {
  const [page, setPage] = useState(1)
  const summary = useFetch(getOrderSummary, 'summary')
  const history = useFetch(() => listOrders({ group: 'history', page, limit: 10 }), `history-${page}`)
  const s = summary.data

  return (
    <div className="space-y-6">
      <Link to="/restaurant/orders" className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-slate-900"><ArrowLeft size={16} /> Back to orders</Link>
      <h1 className="text-2xl font-bold">Order history &amp; sales</h1>

      {summary.error ? <p className="rounded-lg bg-red-50 p-4 text-red-700">{getErrorMessage(summary.error)}</p> : !s ? <Spinner /> : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat icon={ClipboardList} id="stat-total" label="Total orders" value={s.totalOrders} hint={`${s.pendingOrders} waiting for you`} />
            <Stat icon={ThumbsUp} id="stat-accepted" label="Accepted orders" value={s.acceptedOrders} hint={`${s.inProgressOrders} in progress`} tone="text-indigo-500" />
            <Stat icon={Ban} id="stat-rejected" label="Rejected orders" value={s.rejectedOrders} hint={`${formatPrice(s.rejectedSalesValue)} turned away`} tone="text-red-500" />
            <Stat icon={CheckCircle2} id="stat-completed" label="Completed orders" value={s.completedOrders} tone="text-green-600" />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat icon={Wallet} id="stat-sales" label="Total restaurant sales" value={formatPrice(s.totalSales)} hint="Accepted orders, after discount, before tax" tone="text-green-600" />
            <Stat icon={Percent} id="stat-commission" label="Commission deducted" value={formatPrice(s.commissionDeducted)} hint={s.commissionReversed ? `${formatPrice(s.commissionReversed)} reversed on rejected orders` : 'Platform share'} tone="text-amber-600" />
            <Stat icon={Banknote} id="stat-payable" label="Estimated payable amount" value={formatPrice(s.estimatedPayable)} hint="Sales minus commission. Payouts are not automated yet" tone="text-orange-500" />
          </div>
        </>
      )}

      <section>
        <h2 className="mb-3 text-lg font-semibold">Previous orders</h2>
        {history.loading ? <Spinner /> : history.error ? <p className="text-red-600">{getErrorMessage(history.error)}</p> : history.data.orders.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white py-10 text-center text-slate-500">No completed or rejected orders yet.</p>
        ) : (
          <div className="space-y-4">
            {history.data.orders.map((o) => <RestaurantOrderCard key={o._id} order={o} />)}
            {history.data.pages > 1 && (
              <div className="flex items-center justify-center gap-3 text-sm">
                <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40">Previous</button>
                <span>Page {history.data.page} of {history.data.pages}</span>
                <button disabled={page >= history.data.pages} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40">Next</button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
