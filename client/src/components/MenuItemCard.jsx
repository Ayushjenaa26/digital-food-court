import { Clock, ImageOff, Plus } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import VegMark from './VegMark'
import QuantityStepper from './QuantityStepper'
import useAuth from '../hooks/useAuth'
import useCart from '../hooks/useCart'
import { ROLES } from '../utils/roles'
import { formatPrice } from '../utils/format'

// Customer-facing menu item. Unavailable items are shown but clearly marked.
export default function MenuItemCard({ item }) {
  const { user } = useAuth()
  const { quantityOf, busy, addItem, setQuantity, removeItem } = useCart()
  const navigate = useNavigate()
  const qty = quantityOf(item._id)
  const pending = Boolean(busy[item._id])
  const canOrder = !user || user.role === ROLES.CUSTOMER // restaurant/admin accounts don't order

  const add = () => {
    if (!user) {
      toast('Please log in to add items to your cart')
      navigate('/login', { state: { from: { pathname: window.location.pathname } } })
      return
    }
    addItem(item)
  }

  return (
    <div className={`flex gap-3 rounded-xl border border-slate-200 bg-white p-3 ${item.isAvailable ? '' : 'opacity-60'}`}>
      <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-lg bg-slate-100">
        {item.image ? <img src={item.image} alt={item.name} loading="lazy" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-slate-400"><ImageOff size={20} /></div>}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <VegMark veg={item.isVegetarian} />
          <h4 className="font-semibold leading-tight text-slate-900">{item.name}</h4>
        </div>
        {item.description && <p className="mt-1 line-clamp-2 text-sm text-slate-600">{item.description}</p>}
        <div className="mt-2 flex items-center justify-between">
          <span className="font-bold text-slate-900">{formatPrice(item.price)}</span>
          <span className="flex items-center gap-1 text-xs text-slate-500"><Clock size={12} /> {item.preparationTime} min</span>
        </div>
        {!item.isAvailable && <span className="mt-1 inline-block rounded bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-600">Currently unavailable</span>}
        {item.isAvailable && canOrder && (
          <div className="mt-2">
            {qty > 0 ? (
              <QuantityStepper quantity={qty} disabled={pending} onChange={(q) => setQuantity(item._id, q)} onRemove={() => removeItem(item._id)} />
            ) : (
              <button type="button" onClick={add} disabled={pending} className="inline-flex items-center gap-1 rounded-lg bg-orange-500 px-3 py-1.5 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-60">
                <Plus size={14} /> Add to cart
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
