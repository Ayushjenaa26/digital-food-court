import { Link } from 'react-router-dom'
import { Clock, MapPin, Store } from 'lucide-react'
import StatusBadge from './StatusBadge'
import { formatHours } from '../utils/format'

export default function RestaurantCard({ restaurant: r }) {
  return (
    <Link to={`/restaurants/${r._id}`} className="group block overflow-hidden rounded-xl border border-slate-200 bg-white transition hover:shadow-md">
      <div className="relative h-36 bg-gradient-to-br from-orange-200 to-orange-400">
        {r.coverImage && <img src={r.coverImage} alt="" loading="lazy" className={`h-full w-full object-cover transition group-hover:scale-105 ${r.isOpenNow ? '' : 'grayscale-[40%]'}`} />}
        {r.isSponsored && <span data-testid="sponsored-tag" className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-xs font-semibold text-violet-700 shadow">Sponsored</span>}
        <div className="absolute right-2 top-2"><StatusBadge status={r.status} reason={r.statusReason} /></div>
      </div>
      <div className="relative p-4 pt-8">
        <div className="absolute -top-7 left-4 flex h-14 w-14 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-orange-100 text-orange-500 shadow">
          {r.logo ? <img src={r.logo} alt={`${r.name} logo`} className="h-full w-full object-cover" /> : <Store size={22} />}
        </div>
        <h3 className="text-lg font-bold text-slate-900">{r.name}</h3>
        <div className="mt-1 flex flex-wrap gap-1">
          {r.cuisineTypes.map((c) => <span key={c} className="rounded-full bg-orange-50 px-2 py-0.5 text-xs font-medium text-orange-700">{c}</span>)}
        </div>
        {r.description && <p className="mt-2 line-clamp-2 text-sm text-slate-600">{r.description}</p>}
        <div className="mt-3 space-y-1 text-xs text-slate-500">
          {r.location && <p className="flex items-center gap-1"><MapPin size={13} /> {r.location}</p>}
          <p className="flex items-center gap-1"><Clock size={13} /> {formatHours(r.openingHours)}{r.statusReason && !r.isOpenNow ? ` · ${r.statusReason}` : ''}</p>
        </div>
      </div>
    </Link>
  )
}
