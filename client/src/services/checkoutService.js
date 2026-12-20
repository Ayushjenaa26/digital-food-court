import api from './api'

export const getCheckout = () => api.get('/checkout').then((r) => r.data)
export const getPayment = (id) => api.get(`/payments/${id}`).then((r) => r.data.payment)
export const getOrder = (id) => api.get(`/orders/${id}`).then((r) => r.data)

// A declined payment is an expected outcome, not an exception: resolves with { payment } and no order.
export async function payNow(body) {
  try {
    const { data } = await api.post('/checkout/pay', body)
    return { ok: true, payment: data.payment, order: data.order, duplicate: data.duplicate }
  } catch (err) {
    if (err.response?.status === 402) return { ok: false, payment: err.response.data.payment, message: err.response.data.message }
    throw err
  }
}
