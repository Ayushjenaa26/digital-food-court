import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import { History, RefreshCw } from 'lucide-react'
import useFetch from '../../hooks/useFetch'
import { useLiveUpdates } from '../../hooks/useNotifications'
import Spinner from '../../components/Spinner'
import Modal from '../../components/Modal'
import RestaurantOrderCard from '../../components/RestaurantOrderCard'
import { changeOrderStatus, listOrders } from '../../services/restaurantOrderService'
import { getErrorMessage } from '../../services/api'
import { formatPrice } from '../../utils/format'

const TABS = [
  { key: 'new', label: 'New orders', empty: 'No new orders right now. They will appear here automatically.' },
  { key: 'accepted', label: 'Accepted', empty: 'No accepted orders waiting to be started.' },
  { key: 'preparing', label: 'Preparing', empty: 'Nothing is being prepared.' },
  { key: 'ready', label: 'Ready for pickup', empty: 'No orders waiting to be collected.' },
  { key: 'rejected', label: 'Rejected', empty: 'You have not rejected any orders.' },
  { key: 'completed', label: 'Completed', empty: 'No completed orders yet.' },
]
const POLL_MS = 15000

export default function Orders() {
  const [params, setParams] = useSearchParams()
  const tab = TABS.some((t) => t.key === params.get('tab')) ? params.get('tab') : 'new'
  const list = useFetch(() => listOrders({ group: tab }), tab)
  const counts = useFetch(() => listOrders({ group: 'new', limit: 1 }).then((r) => r.counts), 'counts')
  const [busyId, setBusyId] = useState(null)
  const [rejecting, setRejecting] = useState(null)
  const [reason, setReason] = useState('')
  const reloadList = list.reload
  const reloadCounts = counts.reload

  useEffect(() => {
    const t = setInterval(() => { reloadList(); reloadCounts() }, POLL_MS) // new orders arrive while the page is open
    return () => clearInterval(t)
  }, [reloadList, reloadCounts])

  const refresh = () => { reloadList(); reloadCounts() }
  useLiveUpdates(refresh) // a new or cancelled order shows up instantly; polling stays as a safety net

  const act = async (order, to, why) => {
    setBusyId(order._id)
    try {
      const res = await changeOrderStatus(order._id, to, why)
      toast.success(to === 'REJECTED' ? `Order rejected. ${formatPrice(res.refund.amount)} refunded to the customer` : `Order ${order.orderNumber}: ${to.replace(/_/g, ' ').toLowerCase()}`)
      setRejecting(null)
      setReason('')
    } catch (e) {
      toast.error(getErrorMessage(e))
    } finally {
      setBusyId(null)
      refresh() // always resync (another device may have changed it)
    }
  }

  const current = TABS.find((t) => t.key === tab)
  const total = (o) => o.subtotal - o.discountAmount + o.taxAmount

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Orders</h1>
          <p className="text-sm text-slate-600">Only orders for your restaurant are shown. Updates every 15 seconds.</p>
        </div>
        <div className="flex items-center gap-3">
          <button type="button" onClick={refresh} className="flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"><RefreshCw size={14} /> Refresh</button>
          <Link to="/restaurant/history" className="flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"><History size={14} /> Order history &amp; sales</Link>
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto border-b border-slate-200 pb-2" role="tablist">
        {TABS.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} data-tab={t.key} onClick={() => setParams(t.key === 'new' ? {} : { tab: t.key })}
            className={`flex items-center gap-2 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium ${tab === t.key ? 'bg-orange-500 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-orange-50'}`}>
            {t.label}
            {counts.data && <span data-testid={`count-${t.key}`} className={`rounded-full px-1.5 text-xs font-bold ${tab === t.key ? 'bg-white/25' : 'bg-slate-100 text-slate-600'}`}>{counts.data[t.key]}</span>}
          </button>
        ))}
      </div>

      {list.loading ? <div className="flex justify-center py-12"><Spinner /></div> : list.error ? (
        <p className="rounded-lg bg-red-50 p-4 text-red-700">{getErrorMessage(list.error, 'Could not load orders')}</p>
      ) : list.data.orders.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white py-12 text-center text-slate-500">{current.empty}</p>
      ) : (
        <div className="space-y-4">
          {list.data.orders.map((o) => (
            <RestaurantOrderCard key={o._id} order={o} busy={busyId === o._id} onAction={(order, to) => act(order, to)} onReject={(order) => { setReason(''); setRejecting(order) }} />
          ))}
          {list.data.pages > 1 && <p className="text-center text-sm text-slate-500">Showing the first {list.data.orders.length} of {list.data.total}. Older ones are in <Link to="/restaurant/history" className="underline">history</Link>.</p>}
        </div>
      )}

      {rejecting && (
        <Modal title={`Reject order ${rejecting.orderNumber}`} onClose={() => setRejecting(null)}>
          <form onSubmit={(e) => { e.preventDefault(); act(rejecting, 'REJECTED', reason) }} className="space-y-4">
            <p className="text-sm text-slate-600">
              The customer will be refunded <strong>{formatPrice(total(rejecting))}</strong> (simulated) for this order and your commission on it is reversed.
              Other restaurants&apos; parts of their order are not affected.
            </p>
            <label className="block text-sm font-medium text-slate-700">Reason (shown to the customer)
              <textarea autoFocus value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} rows={3} placeholder="e.g. An ingredient ran out"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRejecting(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Keep order</button>
              <button type="submit" disabled={busyId === rejecting._id || reason.trim().length < 3} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50">Reject &amp; refund</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
