import api from './api'

// Admin-only reporting. Every number shown on these pages is returned by these endpoints (MongoDB aggregations).
const get = (url, params) => api.get(url, { params }).then((r) => r.data)

export const getSummary = (range) => get('/admin/dashboard/summary', range).then((d) => d.summary)
export const getCharts = (range) => get('/admin/dashboard/charts', range).then((d) => d.charts)
export const getRevenueReport = (range, period) => get('/admin/reports/revenue', { ...range, period }).then((d) => d.report)
export const getRestaurantSales = (range) => get('/admin/reports/restaurant-sales', range).then((d) => d.report)
export const getCommissionReport = (range, extra) => get('/admin/reports/commission', { ...range, ...extra }).then((d) => d.report)
export const getRefundReport = (range, extra) => get('/admin/reports/refunds', { ...range, ...extra }).then((d) => d.report)
export const getPerformance = (range) => get('/admin/performance/restaurants', range).then((d) => d.rows)
export const getRestaurantDetail = (id, range) => get(`/admin/restaurants/${id}/sales`, range).then((d) => d.report)

export const getLedger = () => get('/admin/settlements/ledger')
export const listSettlements = (params) => get('/admin/settlements', params)
export const generateSettlements = () => api.post('/admin/settlements/generate', {}).then((r) => r.data)
export const settleOne = (id) => api.post(`/admin/settlements/${id}/simulate-settle`).then((r) => r.data)
export const settleAll = (restaurantId) => api.post('/admin/settlements/simulate-settle', restaurantId ? { restaurantId } : {}).then((r) => r.data)

export const listSponsored = () => get('/admin/sponsored').then((d) => d.sponsored)
export const createSponsored = (data) => api.post('/admin/sponsored', data).then((r) => r.data.sponsored)
export const cancelSponsored = (id) => api.patch(`/admin/sponsored/${id}/cancel`).then((r) => r.data.sponsored)
