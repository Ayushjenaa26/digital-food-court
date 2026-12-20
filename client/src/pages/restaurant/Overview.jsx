import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { CheckCircle2, ExternalLink, Leaf, ListChecks, PackageX, Rows3, Tag, UtensilsCrossed } from 'lucide-react'
import Spinner from '../../components/Spinner'
import StatusBadge from '../../components/StatusBadge'
import { Toggle } from '../../components/Fields'
import { getMyRestaurant, getMyStats, updateMyRestaurant } from '../../services/restaurantService'
import { getErrorMessage } from '../../services/api'
import { formatHours, formatPrice } from '../../utils/format'

function Stat({ icon: Icon, label, value, tone = 'text-orange-500' }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <Icon size={20} className={tone} />
      <p className="mt-2 text-2xl font-bold">{value}</p>
      <p className="text-sm text-slate-500">{label}</p>
    </div>
  )
}

export default function Overview() {
  const [restaurant, setRestaurant] = useState(null)
  const [stats, setStats] = useState(null)
  const [error, setError] = useState('')
  const [toggling, setToggling] = useState(false)

  useEffect(() => {
    Promise.all([getMyRestaurant(), getMyStats()])
      .then(([r, s]) => { setRestaurant(r); setStats(s) })
      .catch((e) => setError(getErrorMessage(e, 'Could not load dashboard')))
  }, [])

  const toggleOpen = async (isOpen) => {
    setToggling(true)
    try {
      setRestaurant(await updateMyRestaurant({ isOpen }))
      toast.success(isOpen ? 'Now accepting orders' : 'Marked as closed')
    } catch (e) {
      toast.error(getErrorMessage(e))
    } finally {
      setToggling(false)
    }
  }

  if (error) return <p className="rounded-lg bg-red-50 p-4 text-red-700">{error}</p>
  if (!restaurant || !stats) return <Spinner />

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{restaurant.name}</h1>
          <p className="text-slate-600">{restaurant.location || 'No location set'} · {formatHours(restaurant.openingHours)}</p>
          <div className="mt-2 flex items-center gap-2"><StatusBadge status={restaurant.status} reason={restaurant.statusReason} /><span className="text-sm text-slate-500">{restaurant.statusReason}</span></div>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
          <div>
            <p className="text-sm font-semibold">Accepting orders</p>
            <p className="text-xs text-slate-500">Quickly close the counter</p>
          </div>
          <Toggle checked={restaurant.isOpen} onChange={toggleOpen} disabled={toggling || !restaurant.isActive} label="Accepting orders" />
        </div>
      </div>

      {!restaurant.isActive && (
        <p className="rounded-lg bg-amber-50 p-4 text-sm text-amber-800">Your restaurant is currently <b>deactivated</b> by the administrator, so it is hidden from customers and cannot take orders. Contact the food court admin.</p>
      )}

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat icon={Rows3} label="Categories" value={stats.totalCategories} />
        <Stat icon={UtensilsCrossed} label="Menu items" value={stats.totalItems} />
        <Stat icon={CheckCircle2} label="Available" value={stats.availableItems} tone="text-green-600" />
        <Stat icon={PackageX} label="Unavailable" value={stats.unavailableItems} tone="text-red-500" />
        <Stat icon={Leaf} label="Vegetarian" value={stats.vegetarianItems} tone="text-green-600" />
        <Stat icon={ListChecks} label="Non-vegetarian" value={stats.nonVegetarianItems} tone="text-red-500" />
        <Stat icon={Tag} label="Average price" value={stats.totalItems ? formatPrice(stats.averagePrice) : '—'} />
        <Stat icon={Tag} label="Price range" value={stats.totalItems ? `${formatPrice(stats.minPrice)} – ${formatPrice(stats.maxPrice)}` : '—'} />
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="mb-3 font-semibold">Items per category</h2>
          {stats.itemsPerCategory.length === 0 && <p className="text-sm text-slate-500">No categories yet. <Link to="/restaurant/menu" className="font-semibold text-orange-600">Create one</Link>.</p>}
          <ul className="space-y-2">
            {stats.itemsPerCategory.map((c) => (
              <li key={c.categoryId} className="text-sm">
                <div className="flex justify-between"><span>{c.name}</span><span className="text-slate-500">{c.count}</span></div>
                <div className="mt-1 h-2 rounded bg-slate-100"><div className="h-2 rounded bg-orange-400" style={{ width: `${stats.totalItems ? (c.count / stats.totalItems) * 100 : 0}%` }} /></div>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="mb-3 font-semibold">Quick actions</h2>
          <div className="flex flex-col gap-2 text-sm">
            <Link to="/restaurant/menu" className="rounded-lg bg-orange-500 px-4 py-2 text-center font-semibold text-white hover:bg-orange-600">Manage menu</Link>
            <Link to="/restaurant/profile" className="rounded-lg border border-slate-300 px-4 py-2 text-center font-medium hover:bg-slate-100">Edit restaurant profile</Link>
            {restaurant.isActive && <Link to={`/restaurants/${restaurant._id}`} className="flex items-center justify-center gap-1 rounded-lg border border-slate-300 px-4 py-2 font-medium hover:bg-slate-100">View as customer <ExternalLink size={14} /></Link>}
          </div>
        </div>
      </div>
    </div>
  )
}
