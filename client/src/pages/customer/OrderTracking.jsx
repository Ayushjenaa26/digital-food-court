import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Check, RefreshCw, Store } from 'lucide-react'
import useFetch from '../../hooks/useFetch'
import { useLiveUpdates } from '../../hooks/useNotifications'
import { cancelOrder } from '../../services/notificationService'
import Spinner from '../../components/Spinner'
import { getOrder } from '../../services/checkoutService'
import { getErrorMessage } from '../../services/api'
import { formatPrice } from '../../utils/format'

const STAGES = ['Placed', 'Accepted', 'Preparing', 'Ready', 'Collected']
const STAGE_INDEX = { PENDING: 0, ACCEPTED: 1, PREPARING: 2, READY_FOR_PICKUP: 3, COMPLETED: 4 }
const stageOf = (r) => (r.preparationStatus === 'REJECTED' ? -1 : STAGE_INDEX[r.preparationStatus] ?? 0)
const OVERALL = { PLACED: 'Placed', PREPARING: 'Being prepared', PARTIALLY_COMPLETED: 'Partly collected', COMPLETED: 'Completed', CANCELLED: 'Cancelled and refunded' }

export default function OrderTracking() {
  const { id } = useParams()
  const { data, error, loading, reload } = useFetch(() => getOrder(id), id)

  const [cancelling, setCancelling] = useState(false)
  // Live: reload from the API when this order changes or the connection came back. Polling stays as a safety net.
  useLiveUpdates((e) => { if (e.type === 'reconnect' || e.orderId === id) reload() })

  useEffect(() => {
    const t = setInterval(reload, 60000) // statuses change as restaurants work on the order
    return () => clearInterval(t)
  }, [reload])

  if (loading && !data) return <div className="flex justify-center py-20"><Spinner /></div>
  if (error) return <p className="text-center text-red-600">{getErrorMessage(error, 'Order not found')}</p>
  if (!data) return <div className="flex justify-center py-20"><Spinner /></div>
  const { order, restaurantOrders } = data
  const canCancel = restaurantOrders.every((r) => r.preparationStatus === 'PENDING')
  const cancel = async () => {
    if (!window.confirm('Cancel this order? You will get a full refund (simulated).')) return
    setCancelling(true)
    try { await cancelOrder(order._id); toast.success('Order cancelled and refunded') } catch (e) { toast.error(getErrorMessage(e)) } finally { setCancelling(false); reload() }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link to={`/orders/${order._id}`} className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-slate-900"><ArrowLeft size={16} /> Order details</Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Track order</h1>
          <p className="font-mono text-sm text-slate-600">{order.orderNumber}</p>
        </div>
      </div>
      <p className="flex items-center justify-between rounded-lg bg-white px-4 py-2 text-sm ring-1 ring-slate-200">
        <span>Overall status: <strong data-testid="overall-status">{OVERALL[order.overallStatus] || order.overallStatus}</strong></span>
        <button type="button" onClick={reload} className="flex items-center gap-1 text-slate-600 hover:text-slate-900"><RefreshCw size={14} /> Refresh</button>
      </p>

      {canCancel && <button type="button" data-testid="cancel-order" disabled={cancelling} onClick={cancel} className="w-full rounded-lg border border-red-300 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50">Cancel order (until a restaurant accepts it)</button>}

      {restaurantOrders.map((r) => {
        const stage = stageOf(r)
        return (
          <section key={r._id} className="rounded-xl border border-slate-200 bg-white p-4" data-testid="track-restaurant" aria-label={r.restaurantName}>
            <h2 className="flex items-center gap-2 font-semibold text-slate-900"><Store size={16} /> {r.restaurantName} <span className="font-mono text-xs font-normal text-slate-500">{r.orderNumber}</span></h2>
            {stage < 0 ? (
              <p className="mt-3 text-sm text-red-700" data-testid="rejected-note">
                <strong>{r.rejectionReason === 'Cancelled by the customer' ? 'Cancelled by you:' : 'Rejected by the restaurant:'}</strong> {r.rejectionReason}<br />
                Refunded {formatPrice(r.refundedAmount)} (simulated). The rest of your order is not affected.
              </p>
            ) : (
              <ol className="mt-4 grid grid-cols-5 gap-2 text-center text-xs">
                {STAGES.map((label, i) => (
                  <li key={label} className={i <= stage ? 'text-green-700' : 'text-slate-400'}>
                    <span className={`mx-auto mb-1 flex h-7 w-7 items-center justify-center rounded-full ${i <= stage ? 'bg-green-100' : 'bg-slate-100'}`}>{i <= stage ? <Check size={14} /> : i + 1}</span>
                    {label}
                  </li>
                ))}
              </ol>
            )}
            {r.preparationStatus === 'READY_FOR_PICKUP' && <p className="mt-3 rounded-lg bg-green-50 px-3 py-2 text-sm font-medium text-green-800" data-testid="collect-from">Ready! Collect it from {r.restaurantName}{r.restaurantLocation ? ` (${r.restaurantLocation})` : ''}. Quote order {order.orderNumber}.</p>}
            <p className="mt-3 text-sm text-slate-600">{r.items.map((it) => `${it.name} × ${it.quantity}`).join(', ')}</p>
          </section>
        )
      })}
    </div>
  )
}
