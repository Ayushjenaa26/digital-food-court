const STYLES = {
  OPEN: 'bg-green-100 text-green-700',
  CLOSED: 'bg-red-100 text-red-700',
  INACTIVE: 'bg-slate-200 text-slate-600',
}
const LABELS = { OPEN: 'Open now', CLOSED: 'Closed', INACTIVE: 'Inactive' }

export default function StatusBadge({ status, reason }) {
  return (
    <span title={reason || undefined} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${STYLES[status] || STYLES.INACTIVE}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${status === 'OPEN' ? 'bg-green-500' : status === 'CLOSED' ? 'bg-red-500' : 'bg-slate-500'}`} />
      {LABELS[status] || status}
    </span>
  )
}
