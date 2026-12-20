import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowLeft, ImageOff, ShoppingBag, Store, Trash2 } from 'lucide-react'
import useCart from '../../hooks/useCart'
import QuantityStepper from '../../components/QuantityStepper'
import VegMark from '../../components/VegMark'
import Spinner from '../../components/Spinner'
import { formatPrice } from '../../utils/format'

function CartLine({ line }) {
  const { busy, setQuantity, removeItem } = useCart()
  const pending = Boolean(busy[line.menuItemId])
  return (
    <li className={`flex gap-3 py-3 ${line.available ? '' : 'opacity-70'}`} data-testid="cart-line">
      <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-slate-100">
        {line.image ? <img src={line.image} alt="" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-slate-400"><ImageOff size={18} /></div>}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          {line.isVegetarian !== undefined && <VegMark veg={line.isVegetarian} />}
          <p className="font-medium leading-tight text-slate-900">{line.name}</p>
        </div>
        <p className="mt-0.5 text-sm text-slate-500">
          {formatPrice(line.unitPrice)} each
          {line.priceChanged && <span className="ml-2 font-medium text-amber-700">price changed from {formatPrice(line.previousPrice)}</span>}
        </p>
        {line.issue && <p className="mt-1 flex items-center gap-1 text-sm font-medium text-red-600"><AlertTriangle size={14} /> {line.issue} - not included in your total</p>}
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <QuantityStepper quantity={line.quantity} size="sm" disabled={pending} onChange={(q) => setQuantity(line.menuItemId, q)} onRemove={() => removeItem(line.menuItemId)} />
          <button type="button" onClick={() => removeItem(line.menuItemId)} disabled={pending} className="flex items-center gap-1 text-sm text-red-600 hover:underline disabled:opacity-50">
            <Trash2 size={14} /> Remove
          </button>
        </div>
      </div>
      <p className="shrink-0 font-semibold tabular-nums text-slate-900">{line.available ? formatPrice(line.lineTotal) : '—'}</p>
    </li>
  )
}

function RestaurantGroup({ group }) {
  const { busy, removeRestaurant } = useCart()
  const r = group.restaurant
  return (
    <section className="rounded-xl border border-slate-200 bg-white" data-testid="cart-group" aria-label={r.name}>
      <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
        <Link to={`/restaurants/${r._id}`} className="flex min-w-0 items-center gap-2 font-semibold text-slate-900 hover:text-orange-600">
          {r.logo ? <img src={r.logo} alt="" className="h-8 w-8 rounded-full object-cover" /> : <Store size={18} />}
          <span className="truncate">{r.name}</span>
        </Link>
        <button type="button" disabled={Boolean(busy[r._id])} onClick={() => removeRestaurant(r._id, r.name)} className="flex shrink-0 items-center gap-1 text-sm text-red-600 hover:underline disabled:opacity-50">
          <Trash2 size={14} /> Remove all
        </button>
      </header>
      <ul className="divide-y divide-slate-100 px-4">
        {group.items.map((line) => <CartLine key={line.menuItemId} line={line} />)}
      </ul>
      <footer className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-4 py-3 text-sm">
        <span className="text-slate-600">Subtotal · {r.name}</span>
        <span className="font-semibold tabular-nums" data-testid="group-subtotal">{formatPrice(group.subtotal)}</span>
      </footer>
    </section>
  )
}

export default function CartPage() {
  const { cart, loading, busy, clear } = useCart()

  if (loading || !cart) return <Spinner />

  if (!cart.groups.length) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center" data-testid="empty-cart">
        <ShoppingBag className="mx-auto text-slate-300" size={48} />
        <h1 className="mt-4 text-xl font-bold text-slate-900">Your cart is empty</h1>
        <p className="mt-1 text-slate-600">Add dishes from any restaurants - you can mix as many as you like.</p>
        <Link to="/restaurants" className="mt-5 inline-block rounded-lg bg-orange-500 px-5 py-2.5 font-semibold text-white hover:bg-orange-600">Browse restaurants</Link>
      </div>
    )
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Your cart</h1>
          <p className="text-sm text-slate-600">{cart.itemCount} {cart.itemCount === 1 ? 'item' : 'items'} from {cart.restaurantCount} {cart.restaurantCount === 1 ? 'restaurant' : 'restaurants'}</p>
        </div>
        <div className="flex items-center gap-4">
          <Link to="/restaurants" className="flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-slate-900"><ArrowLeft size={16} /> Continue shopping</Link>
          <button type="button" disabled={Boolean(busy.all)} onClick={() => { if (window.confirm('Remove everything from your cart?')) clear() }} className="flex items-center gap-1 text-sm font-medium text-red-600 hover:underline disabled:opacity-50">
            <Trash2 size={14} /> Clear cart
          </button>
        </div>
      </div>

      {cart.hasIssues && (
        <div role="alert" className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          Some items are no longer available. They are left out of your total - remove them to keep your cart tidy.
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">{cart.groups.map((g) => <RestaurantGroup key={g.restaurant._id} group={g} />)}</div>

        <aside className="h-fit rounded-xl border border-slate-200 bg-white p-4 lg:sticky lg:top-20" aria-label="Price breakdown">
          <h2 className="font-semibold text-slate-900">Price breakdown</h2>
          <dl className="mt-3 space-y-2 text-sm">
            {cart.groups.map((g) => (
              <div key={g.restaurant._id} className="flex justify-between gap-3">
                <dt className="truncate text-slate-600">{g.restaurant.name}</dt>
                <dd className="tabular-nums">{formatPrice(g.subtotal)}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-3 flex justify-between border-t border-slate-200 pt-3 text-base font-bold">
            <span>Combined subtotal</span>
            <span className="tabular-nums" data-testid="combined-subtotal">{formatPrice(cart.subtotal)}</span>
          </div>
          {cart.itemCount > 0 ? (
            <Link to="/checkout" className="mt-4 block rounded-lg bg-orange-500 px-4 py-2.5 text-center font-semibold text-white hover:bg-orange-600">Proceed to checkout</Link>
          ) : (
            <p className="mt-4 rounded-lg bg-slate-100 p-2 text-center text-sm text-slate-500">Nothing orderable in your cart</p>
          )}
          <p className="mt-3 text-xs text-slate-500">Tax and fees are added at checkout. Prices are confirmed by the server each time.</p>
        </aside>
      </div>
    </div>
  )
}
