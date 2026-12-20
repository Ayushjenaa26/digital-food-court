import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Link } from 'react-router-dom'
import { BarChart3, Check, Pencil, Plus, Store, Trash2, X } from 'lucide-react'
import Modal from '../../components/Modal'
import RestaurantForm from '../../components/RestaurantForm'
import Spinner from '../../components/Spinner'
import StatusBadge from '../../components/StatusBadge'
import { Toggle } from '../../components/Fields'
import * as svc from '../../services/restaurantService'
import * as adminSvc from '../../services/adminService'
import { formatPrice } from '../../utils/format'
import { getErrorMessage } from '../../services/api'

function CommissionCell({ restaurant, onSaved }) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(String(restaurant.commissionPercentage))

  const save = async () => {
    const n = Number(value)
    if (value === '' || Number.isNaN(n) || n < 0 || n > 100) return toast.error('Commission must be between 0 and 100')
    try {
      onSaved(await svc.adminSetCommission(restaurant._id, n))
      toast.success('Commission updated')
      setEditing(false)
    } catch (e) {
      toast.error(getErrorMessage(e))
    }
  }

  if (!editing) {
    return (
      <button onClick={() => { setValue(String(restaurant.commissionPercentage)); setEditing(true) }} className="group flex items-center gap-1 font-medium hover:text-orange-600" aria-label={`Edit commission for ${restaurant.name}`}>
        {restaurant.commissionPercentage}% <Pencil size={12} className="opacity-0 group-hover:opacity-100" />
      </button>
    )
  }
  return (
    <span className="flex items-center gap-1">
      <input type="number" min="0" max="100" step="0.1" value={value} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} aria-label="Commission percentage" className="w-16 rounded border border-slate-300 px-1 py-0.5 text-sm" autoFocus />
      <button onClick={save} aria-label="Save commission" className="rounded p-1 text-green-600 hover:bg-green-50"><Check size={14} /></button>
      <button onClick={() => setEditing(false)} aria-label="Cancel" className="rounded p-1 text-slate-500 hover:bg-slate-100"><X size={14} /></button>
    </span>
  )
}

export default function AdminRestaurants() {
  const [restaurants, setRestaurants] = useState(null)
  const [error, setError] = useState('')
  const [modal, setModal] = useState(null) // { restaurant? }
  const [busyId, setBusyId] = useState(null)

  const load = useCallback(() => svc.adminListRestaurants().then(setRestaurants).catch((e) => setError(getErrorMessage(e, 'Could not load restaurants'))), [])
  useEffect(() => { load() }, [load])
  const [perf, setPerf] = useState({}) // last 30 days, from the server's aggregation
  useEffect(() => {
    adminSvc.getPerformance({ days: 30 }).then((rows) => setPerf(Object.fromEntries(rows.map((r) => [r.restaurantId, r])))).catch(() => {})
  }, [])

  const replace = (updated) => setRestaurants((list) => list.map((r) => (r._id === updated._id ? updated : r)))

  const toggleActive = async (r, isActive) => {
    if (!isActive && !window.confirm(`Deactivate ${r.name}? It will be hidden from customers and stop accepting orders.`)) return
    setBusyId(r._id)
    try {
      replace(await svc.adminSetStatus(r._id, isActive))
      toast.success(`${r.name} ${isActive ? 'activated' : 'deactivated'}`)
    } catch (e) {
      toast.error(getErrorMessage(e))
    } finally {
      setBusyId(null)
    }
  }

  const remove = async (r) => {
    if (!window.confirm(`Permanently delete ${r.name} and its menu?`)) return
    try { await svc.adminDeleteRestaurant(r._id); toast.success('Restaurant deleted'); load() } catch (e) { toast.error(getErrorMessage(e)) }
  }

  if (error) return <p className="rounded-lg bg-red-50 p-4 text-red-700">{error}</p>
  if (!restaurants) return <Spinner />

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Restaurants</h1>
          <p className="text-slate-600">{restaurants.length} total · {restaurants.filter((r) => r.isActive).length} active</p>
        </div>
        <button onClick={() => setModal({})} className="flex items-center gap-1 rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600"><Plus size={16} /> Add restaurant</button>
      </div>

      <div className="mt-6 overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[960px] text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Restaurant</th><th className="px-4 py-3">Owner</th><th className="px-4 py-3">Menu</th>
              <th className="px-4 py-3">Commission</th><th className="px-4 py-3">Last 30 days</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Active</th><th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {restaurants.map((r) => (
              <tr key={r._id} className={r.isActive ? '' : 'bg-slate-50 text-slate-500'}>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-orange-100 text-orange-500">
                      {r.logo ? <img src={r.logo} alt="" className="h-full w-full object-cover" /> : <Store size={16} />}
                    </div>
                    <div>
                      <p className="font-semibold text-slate-900">{r.name}</p>
                      <p className="text-xs text-slate-500">{r.cuisineTypes.join(', ') || 'No cuisine'}{r.location ? ` · ${r.location}` : ''}</p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3">{r.owners.length ? r.owners.map((o) => <div key={o._id}><p>{o.name}</p><p className="text-xs text-slate-500">{o.email}</p></div>) : <span className="text-slate-400">No owner</span>}</td>
                <td className="px-4 py-3">{r.categoryCount} cat · {r.itemCount} items</td>
                <td className="px-4 py-3"><CommissionCell restaurant={r} onSaved={replace} /></td>
                <td className="px-4 py-3" data-testid={`perf-${r._id}`}>{perf[r._id] ? <><p className="font-medium">{formatPrice(perf[r._id].grossFoodSales)}</p><p className="text-xs text-slate-500">{perf[r._id].confirmedOrders} accepted · {perf[r._id].rejectedOrders} rejected</p></> : <span className="text-slate-400">…</span>}</td>
                <td className="px-4 py-3"><StatusBadge status={r.status} reason={r.statusReason} /></td>
                <td className="px-4 py-3"><Toggle checked={r.isActive} disabled={busyId === r._id} onChange={(v) => toggleActive(r, v)} label={`${r.name} active`} /></td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1">
                    <Link to={`/admin/restaurants/${r._id}`} aria-label={`Performance of ${r.name}`} title="Performance and sales" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><BarChart3 size={16} /></Link>
                    <button onClick={() => setModal({ restaurant: r })} aria-label={`Edit ${r.name}`} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><Pencil size={16} /></button>
                    {r.owners.length === 0 && <button onClick={() => remove(r)} aria-label={`Delete ${r.name}`} className="rounded-lg p-2 text-red-500 hover:bg-red-50"><Trash2 size={16} /></button>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal && (
        <Modal title={modal.restaurant ? `Edit ${modal.restaurant.name}` : 'Add restaurant'} onClose={() => setModal(null)} wide>
          <RestaurantForm
            mode={modal.restaurant ? 'admin-edit' : 'admin-create'}
            initial={modal.restaurant}
            submitLabel={modal.restaurant ? 'Save changes' : 'Create restaurant'}
            onCancel={() => setModal(null)}
            onSubmit={async (payload) => {
              if (modal.restaurant) await svc.adminUpdateRestaurant(modal.restaurant._id, payload)
              else await svc.adminCreateRestaurant(payload)
              toast.success(modal.restaurant ? 'Restaurant updated' : 'Restaurant created')
              setModal(null)
              load()
            }}
          />
        </Modal>
      )}
    </div>
  )
}
