import api from './api'

// Every call returns the full, server-priced cart view ({ groups, subtotal, itemCount, ... }).
export const fetchCart = () => api.get('/cart').then((r) => r.data.cart)
export const addToCart = (menuItemId, quantity = 1) => api.post('/cart/items', { menuItemId, quantity }).then((r) => r.data.cart)
export const setCartQuantity = (menuItemId, quantity) => api.put(`/cart/items/${menuItemId}`, { quantity }).then((r) => r.data.cart)
export const removeCartItem = (menuItemId) => api.delete(`/cart/items/${menuItemId}`).then((r) => r.data.cart)
export const removeCartRestaurant = (restaurantId) => api.delete(`/cart/restaurant/${restaurantId}`).then((r) => r.data.cart)
export const clearCart = () => api.delete('/cart').then((r) => r.data.cart)
