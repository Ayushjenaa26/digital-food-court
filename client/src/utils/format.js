// Prices are stored and transferred in paise (integer); only the UI shows rupees.
export const formatPrice = (paise) =>
  `₹${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 })}`

export const paiseToRupees = (paise) => String(paise / 100)

// Returns paise, or null when the text is not a valid rupee amount (max 2 decimals).
export const rupeesToPaise = (text) => {
  const t = String(text).trim()
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null
  return Math.round(parseFloat(t) * 100)
}

export const formatHours = ({ open, close } = {}) => (open === close ? 'Open 24 hours' : `${open} – ${close}`)
