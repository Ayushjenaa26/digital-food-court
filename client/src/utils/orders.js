export const STATUS_LABEL = {
  PENDING: 'New',
  ACCEPTED: 'Accepted',
  PREPARING: 'Preparing',
  READY_FOR_PICKUP: 'Ready for pickup',
  COMPLETED: 'Completed (collected)',
  REJECTED: 'Rejected',
}

export const STATUS_STYLE = {
  PENDING: 'bg-blue-100 text-blue-700',
  ACCEPTED: 'bg-indigo-100 text-indigo-700',
  PREPARING: 'bg-amber-100 text-amber-800',
  READY_FOR_PICKUP: 'bg-green-100 text-green-700',
  COMPLETED: 'bg-slate-200 text-slate-700',
  REJECTED: 'bg-red-100 text-red-700',
}

// The single next step the restaurant can take (rejection is offered separately, for new orders only).
export const NEXT_ACTION = {
  PENDING: { to: 'ACCEPTED', label: 'Accept order' },
  ACCEPTED: { to: 'PREPARING', label: 'Start preparing' },
  PREPARING: { to: 'READY_FOR_PICKUP', label: 'Mark ready for pickup' },
  READY_FOR_PICKUP: { to: 'COMPLETED', label: 'Customer collected: complete' },
}

export const timeAgo = (iso) => {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const h = Math.floor(mins / 60)
  return h < 24 ? `${h} h ${mins % 60} min ago` : new Date(iso).toLocaleDateString('en-IN')
}
export const formatDateTime = (iso) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
