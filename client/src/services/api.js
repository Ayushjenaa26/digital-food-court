import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  withCredentials: true, // JWT lives in an httpOnly cookie set by the server
})

export const getErrorMessage = (err, fallback = 'Something went wrong') =>
  err?.response?.data?.message || (err?.request ? 'Cannot reach the server' : fallback)

export const getFieldErrors = (err) => err?.response?.data?.errors || {}

export default api
