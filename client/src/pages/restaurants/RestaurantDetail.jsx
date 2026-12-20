import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Clock, Leaf, MapPin, Store } from 'lucide-react'
import MenuItemCard from '../../components/MenuItemCard'
import StatusBadge from '../../components/StatusBadge'
import Spinner from '../../components/Spinner'
import { getRestaurant } from '../../services/restaurantService'
import { formatHours } from '../../utils/format'

export default function RestaurantDetail() {
  const { id } = useParams()
  const [vegOnly, setVegOnly] = useState(false)
  const [state, setState] = useState({ id: null, data: null, notFound: false, error: '' })

  useEffect(() => {
    let active = true
    getRestaurant(id, { vegetarian: vegOnly })
      .then((data) => active && setState({ id, data, notFound: false, error: '' }))
      .catch((e) => active && setState({ id, data: null, notFound: e?.response?.status === 404 || e?.response?.status === 400, error: e?.response ? '' : 'Cannot reach the server' }))
    return () => {
      active = false
    }
  }, [id, vegOnly])

  const loading = state.id !== id // results belong to a different restaurant (or none yet)

  if (loading) return <div className="flex justify-center py-24"><Spinner /></div>
  if (state.notFound || state.error || !state.data) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <Store className="mx-auto mb-3 text-slate-400" size={36} />
        <h1 className="text-xl font-bold">{state.error || 'Restaurant not found'}</h1>
        <p className="mt-1 text-slate-600">{state.error ? 'Please try again in a moment.' : 'It may have been removed or is currently unavailable.'}</p>
        <Link to="/restaurants" className="mt-4 inline-block font-semibold text-orange-600 hover:underline">← Back to restaurants</Link>
      </div>
    )
  }

  const { restaurant: r, menu } = state.data
  return (
    <div>
      <div className="relative h-48 bg-gradient-to-br from-orange-200 to-orange-400 sm:h-64">
        {r.coverImage && <img src={r.coverImage} alt="" className="h-full w-full object-cover" />}
        <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
      </div>

      <div className="mx-auto max-w-6xl px-4">
        <div className="relative -mt-12 flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-orange-100 text-orange-500 shadow">
            {r.logo ? <img src={r.logo} alt={`${r.name} logo`} className="h-full w-full object-cover" /> : <Store />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-extrabold">{r.name}</h1>
              <StatusBadge status={r.status} reason={r.statusReason} />
            </div>
            <div className="mt-1 flex flex-wrap gap-1">{r.cuisineTypes.map((c) => <span key={c} className="rounded-full bg-orange-50 px-2 py-0.5 text-xs font-medium text-orange-700">{c}</span>)}</div>
            {r.description && <p className="mt-2 text-slate-600">{r.description}</p>}
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-500">
              {r.location && <span className="flex items-center gap-1"><MapPin size={14} /> {r.location}</span>}
              <span className="flex items-center gap-1"><Clock size={14} /> {formatHours(r.openingHours)}</span>
              {!r.isOpenNow && r.statusReason && <span className="font-medium text-red-600">{r.statusReason}</span>}
            </div>
          </div>
        </div>

        <div className="my-6 flex flex-wrap items-center justify-between gap-3">
          <Link to="/restaurants" className="flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-slate-900"><ArrowLeft size={16} /> All restaurants</Link>
          <button onClick={() => setVegOnly((x) => !x)} aria-pressed={vegOnly} className={`flex items-center gap-1 rounded-full border px-3 py-1 text-sm font-medium ${vegOnly ? 'border-green-600 bg-green-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>
            <Leaf size={14} /> Vegetarian only
          </button>
        </div>

        {menu.length > 1 && (
          <nav aria-label="Menu categories" className="sticky top-16 z-10 -mx-4 mb-6 flex gap-2 overflow-x-auto border-b border-slate-200 bg-slate-50/95 px-4 py-2 backdrop-blur">
            {menu.map((c) => <a key={c._id} href={`#cat-${c._id}`} className="whitespace-nowrap rounded-full bg-white px-3 py-1 text-sm font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-orange-50">{c.name}</a>)}
          </nav>
        )}

        {menu.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-slate-500">{vegOnly ? 'No vegetarian items on this menu.' : 'The menu is empty right now.'}</p>
        ) : (
          <div className="space-y-10 pb-16">
            {menu.map((c) => (
              <section key={c._id} id={`cat-${c._id}`} className="scroll-mt-32">
                <h2 className="text-xl font-bold">{c.name}</h2>
                {c.description && <p className="text-sm text-slate-500">{c.description}</p>}
                <div className="mt-3 grid gap-3 md:grid-cols-2">{c.items.map((i) => <MenuItemCard key={i._id} item={i} />)}</div>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
