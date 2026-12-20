import api from './api'

// The API is the source of truth; the socket only makes it arrive sooner.
export const listNotifications = ({ page = 1, limit = 20, unread = false } = {}) =>
  api.get('/notifications', { params: { page, limit, ...(unread && { unread: true }) } }).then((r) => r.data)
export const markNotificationRead = (id) => api.patch(`/notifications/${id}/read`).then((r) => r.data)
export const markAllNotificationsRead = () => api.post('/notifications/read-all').then((r) => r.data)

// ---- customer ----
export const cancelOrder = (id) => api.post(`/orders/${id}/cancel`).then((r) => r.data)
