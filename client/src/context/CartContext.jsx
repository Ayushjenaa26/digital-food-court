import { createContext, useCallback, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import useAuth from '../hooks/useAuth'
import * as cartService from '../services/cartService'
import { getErrorMessage } from '../services/api'
import { ROLES } from '../utils/roles'

export const CartContext = createContext(null)

// The cart lives in MongoDB (one per customer), so it survives refreshes, new tabs and re-login.
// This context only mirrors the server's latest view and exposes the actions.
export function CartProvider({ children }) {
  const { user } = useAuth()
  const uid = user?.role === ROLES.CUSTOMER ? user._id || user.id : null
  const [state, setState] = useState({ uid: null, cart: null })
  const [busy, setBusy] = useState({}) // menuItemId / restaurantId / 'all' -> true while a request is in flight
  const [version, setVersion] = useState(0)

  // Fetch after login / on page load (once the session is restored); a new user never sees the previous user's cart.
  useEffect(() => {
    if (!uid) return undefined
    let active = true
    cartService
      .fetchCart()
      .then((cart) => active && setState({ uid, cart }))
      .catch((err) => active && toast.error(getErrorMessage(err, 'Could not load your cart')))
    return () => {
      active = false
    }
  }, [uid, version])

  const cart = state.uid === uid ? state.cart : null
  const loading = Boolean(uid) && cart === null

  const run = useCallback(
    async (key, fn, successMsg) => {
      setBusy((b) => ({ ...b, [key]: true }))
      try {
        const next = await fn()
        setState({ uid, cart: next })
        if (successMsg) toast.success(successMsg)
        return true
      } catch (err) {
        toast.error(getErrorMessage(err, 'Cart update failed'))
        setVersion((v) => v + 1) // our copy may be stale (price/availability changed) - resync
        return false
      } finally {
        setBusy((b) => {
          const { [key]: _done, ...rest } = b
          return rest
        })
      }
    },
    [uid],
  )

  const value = useMemo(() => {
    const lines = new Map((cart?.groups || []).flatMap((g) => g.items.map((i) => [String(i.menuItemId), i])))
    return {
      cart,
      loading,
      count: cart?.itemCount || 0,
      busy,
      quantityOf: (menuItemId) => lines.get(String(menuItemId))?.quantity || 0,
      addItem: (item) => run(item._id, () => cartService.addToCart(item._id, 1), `${item.name} added to cart`),
      setQuantity: (menuItemId, qty) => run(menuItemId, () => cartService.setCartQuantity(menuItemId, qty)),
      removeItem: (menuItemId) => run(menuItemId, () => cartService.removeCartItem(menuItemId)),
      removeRestaurant: (restaurantId, name) => run(restaurantId, () => cartService.removeCartRestaurant(restaurantId), `Removed ${name} items`),
      clear: () => run('all', () => cartService.clearCart(), 'Cart cleared'),
      refresh: () => setVersion((v) => v + 1),
    }
  }, [cart, loading, busy, run])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}
