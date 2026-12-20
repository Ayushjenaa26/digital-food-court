import api from './api'

// Restaurant-side order management. The restaurant is identified by the logged-in account on the server;
// nothing here sends (or could send) a restaurantId.
export const listOrders = ({ group = 'new', page = 1, limit = 20 } = {}) => api.get('/my-restaurant/orders', { params: { group, page, limit } }).then((r) => r.data)
export const getOrderSummary = () => api.get('/my-restaurant/orders/summary').then((r) => r.data.summary)
export const changeOrderStatus = (id, status, reason) => api.patch(`/my-restaurant/orders/${id}/status`, { status, reason }).then((r) => r.data)
