import api from './api'

const clean = (params) => Object.fromEntries(Object.entries(params || {}).filter(([, v]) => v !== '' && v !== undefined && v !== false))

// ---- customer browsing (public) ----
export const listRestaurants = (params) => api.get('/restaurants', { params: clean(params) }).then((r) => r.data.restaurants)
export const getCuisines = () => api.get('/restaurants/cuisines').then((r) => r.data.cuisines)
export const getRestaurant = (id, params) => api.get(`/restaurants/${id}`, { params: clean(params) }).then((r) => r.data)

// ---- restaurant dashboard (own restaurant only) ----
export const getMyRestaurant = () => api.get('/my-restaurant').then((r) => r.data.restaurant)
export const updateMyRestaurant = (data) => api.put('/my-restaurant', data).then((r) => r.data.restaurant)
export const getMyStats = () => api.get('/my-restaurant/stats').then((r) => r.data.stats)
export const getMyMenu = () => api.get('/my-restaurant/menu').then((r) => r.data.menu)
export const createCategory = (data) => api.post('/my-restaurant/categories', data).then((r) => r.data.category)
export const updateCategory = (id, data) => api.put(`/my-restaurant/categories/${id}`, data).then((r) => r.data.category)
export const deleteCategory = (id) => api.delete(`/my-restaurant/categories/${id}`).then((r) => r.data)
export const createItem = (data) => api.post('/my-restaurant/items', data).then((r) => r.data.item)
export const updateItem = (id, data) => api.put(`/my-restaurant/items/${id}`, data).then((r) => r.data.item)
export const deleteItem = (id) => api.delete(`/my-restaurant/items/${id}`).then((r) => r.data)
export const setItemAvailability = (id, isAvailable) => api.patch(`/my-restaurant/items/${id}/availability`, { isAvailable }).then((r) => r.data.item)

export const uploadImage = (file) => {
  const form = new FormData()
  form.append('image', file)
  return api.post('/uploads', form).then((r) => r.data.url)
}

// ---- admin ----
export const adminListRestaurants = () => api.get('/admin/restaurants').then((r) => r.data.restaurants)
export const adminCreateRestaurant = (data) => api.post('/admin/restaurants', data).then((r) => r.data.restaurant)
export const adminUpdateRestaurant = (id, data) => api.put(`/admin/restaurants/${id}`, data).then((r) => r.data.restaurant)
export const adminSetStatus = (id, isActive) => api.patch(`/admin/restaurants/${id}/status`, { isActive }).then((r) => r.data.restaurant)
export const adminSetCommission = (id, commissionPercentage) => api.patch(`/admin/restaurants/${id}/commission`, { commissionPercentage }).then((r) => r.data.restaurant)
export const adminDeleteRestaurant = (id) => api.delete(`/admin/restaurants/${id}`).then((r) => r.data)
