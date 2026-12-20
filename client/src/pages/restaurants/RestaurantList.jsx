import { useEffect, useState } from 'react'
import { Leaf, Search, Store } from 'lucide-react'
import RestaurantCard from '../../components/RestaurantCard'
import Spinner from '../../components/Spinner'
import { getCuisines, listRestaurants } from '../../services/restaurantService'
import { getErrorMessage } from '../../services/api'

function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

const chip = (on) => `rounded-full border px-3 py-1 text-sm font-medium transition ${on ? 'border-orange-500 bg-orange-500 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-orange-400'}`

export default function RestaurantList() {
  const [search, setSearch] = useState('')
  const [cuisine, setCuisine] = useState('')
  const [veg, setVeg] = useState(false)
  const [openOnly, setOpenOnly] = useState(false)
  const [cuisines, setCuisines] = useState([])
  const [state, setState] = useState({ key: null, restaurants: [], error: '' })
  const debounced = useDebounced(search)

  useEffect(() => {
    getCuisines().then(setCuisines).catch(() => {})
  }, [])

  // `key` identifies which filter combination the stored results belong to; a mismatch means "loading".
  const key = JSON.stringify([debounced, cuisine, veg, openOnly])
  const loading = state.key !== key
  useEffect(() => {
    let active = true
    listRestaurants({ search: debounced, cuisine, vegetarian: veg, open: openOnly })
      .then((restaurants) => active && setState({ key, restaurants, error: '' }))
      .catch((e) => active && setState({ key, restaurants: [], error: getErrorMessage(e, 'Could not load restaurants') }))
    return () => {
      active = false
    }
  }, [key, debounced, cuisine, veg, openOnly])

  const filtered = search || cuisine || veg || openOnly
  const clear = () => { setSearch(''); setCuisine(''); setVeg(false); setOpenOnly(false) }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="text-3xl font-extrabold tracking-tight">Restaurants</h1>
      <p className="mt-1 text-slate-600">Every counter in the food court, in one place.</p>

      <div className="mt-6 space-y-3">
        <div className="relative">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search restaurants, cuisines or locations"
            aria-label="Search restaurants"
            className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-3 outline-none focus:ring-2 focus:ring-orange-400"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button className={chip(!cuisine)} onClick={() => setCuisine('')}>All cuisines</button>
          {cuisines.map((c) => <button key={c} className={chip(cuisine === c)} onClick={() => setCuisine(cuisine === c ? '' : c)}>{c}</button>)}
          <span className="mx-1 hidden h-5 w-px bg-slate-300 sm:block" />
          <button className={`${chip(veg)} flex items-center gap-1`} onClick={() => setVeg((x) => !x)} aria-pressed={veg}><Leaf size={14} /> Vegetarian options</button>
          <button className={chip(openOnly)} onClick={() => setOpenOnly((x) => !x)} aria-pressed={openOnly}>Open now</button>
        </div>
      </div>

      <div className="mt-6" aria-live="polite">
        {loading && <div className="flex justify-center py-16"><Spinner /></div>}
        {!loading && state.error && <p className="rounded-lg bg-red-50 p-4 text-red-700">{state.error}</p>}
        {!loading && !state.error && state.restaurants.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <Store className="mx-auto mb-2 text-slate-400" />
            <p className="font-medium">No restaurants found</p>
            {filtered && <button onClick={clear} className="mt-2 text-sm font-semibold text-orange-600 hover:underline">Clear filters</button>}
          </div>
        )}
        {!loading && state.restaurants.length > 0 && (
          <>
            <p className="mb-3 text-sm text-slate-500">{state.restaurants.length} restaurant{state.restaurants.length > 1 ? 's' : ''}</p>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{state.restaurants.map((r) => <RestaurantCard key={r._id} restaurant={r} />)}</div>
          </>
        )}
      </div>
    </div>
  )
}
