import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, CheckCheck } from 'lucide-react'
import Spinner from '../components/Spinner'
import useAuth from '../hooks/useAuth'
import useFetch from '../hooks/useFetch'
import useNotifications, { useLiveUpdates } from '../hooks/useNotifications'
import { listNotifications } from '../services/notificationService'
import { getErrorMessage } from '../services/api'
import { formatDateTime } from '../utils/orders'
import { ROLE_HOME } from '../utils/roles'

export default function NotificationsPage() {
  const { user } = useAuth()
  const { markRead, markAllRead, unread } = useNotifications()
  const navigate = useNavigate()
  const [page, setPage] = useState(1)
  const [onlyUnread, setOnlyUnread] = useState(false)
  const { data, error, loading, reload } = useFetch(() => listNotifications({ page, limit: 15, unread: onlyUnread }), `${page}-${onlyUnread}`)
  useLiveUpdates(() => reload()) // new notifications and reconnects refresh the list

  const open = async (n) => {
    if (!n.readAt) { await markRead(n._id); reload() }
    if (n.link) navigate(n.link)
  }

  return (
    <div className="mx-auto max-w-2xl">
      <Link to={ROLE_HOME[user.role]} className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"><ArrowLeft size={16} /> Back</Link>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Notifications</h1>
        <div className="flex items-center gap-3 text-sm">
          <label className="flex items-center gap-1"><input type="checkbox" checked={onlyUnread} onChange={(e) => { setOnlyUnread(e.target.checked); setPage(1) }} /> Unread only</label>
          <button type="button" disabled={unread === 0} onClick={async () => { await markAllRead(); reload() }} className="flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 font-medium hover:bg-slate-100 disabled:opacity-40"><CheckCheck size={14} /> Mark all read</button>
        </div>
      </div>
      {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{getErrorMessage(error)}</p>}
      {loading && !data && <div className="mt-10 flex justify-center"><Spinner /></div>}
      {data && (
        <>
          <ul className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white" data-testid="history-list">
            {data.notifications.length === 0 && <li className="px-4 py-10 text-center text-slate-500">{onlyUnread ? 'No unread notifications.' : 'No notifications yet.'}</li>}
            {data.notifications.map((n) => (
              <li key={n._id}>
                <button type="button" onClick={() => open(n)} data-testid="history-item" data-unread={!n.readAt} className={`flex w-full gap-3 px-4 py-3 text-left hover:bg-slate-50 ${n.readAt ? '' : 'bg-orange-50/60'}`}>
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.readAt ? 'bg-transparent' : 'bg-orange-500'}`} aria-hidden="true" />
                  <span className="flex-1">
                    <span className="block font-semibold text-slate-900">{n.title}</span>
                    <span className="block text-sm text-slate-600">{n.message}</span>
                  </span>
                  <span className="shrink-0 text-xs text-slate-400">{formatDateTime(n.createdAt)}</span>
                </button>
              </li>
            ))}
          </ul>
          {data.pagination.pages > 1 && (
            <div className="mt-4 flex items-center justify-center gap-3 text-sm">
              <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-lg border border-slate-300 px-3 py-1 disabled:opacity-40">Previous</button>
              <span>Page {data.pagination.page} of {data.pagination.pages}</span>
              <button disabled={page >= data.pagination.pages} onClick={() => setPage(page + 1)} className="rounded-lg border border-slate-300 px-3 py-1 disabled:opacity-40">Next</button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
