import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bell, CheckCheck } from 'lucide-react'
import useNotifications from '../hooks/useNotifications'
import { timeAgo } from '../utils/orders'

export default function NotificationBell({ testId }) {
  const { recent, unread, connected, markRead, markAllRead } = useNotifications()
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  const navigate = useNavigate()

  useEffect(() => {
    if (!open) return undefined
    const away = (e) => box.current && !box.current.contains(e.target) && setOpen(false)
    const esc = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc) }
  }, [open])

  const openOne = (n) => {
    if (!n.readAt) markRead(n._id)
    setOpen(false)
    if (n.link) navigate(n.link)
  }

  return (
    <div className="relative" ref={box}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-label={`Notifications, ${unread} unread`} aria-expanded={open} data-testid={testId && `${testId}-button`} className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100">
        <Bell size={20} />
        {unread > 0 && <span data-testid={testId} className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-orange-500 px-1 text-xs font-bold text-white">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {open && (
        <div role="dialog" aria-label="Notifications" data-testid="bell-panel" className="absolute right-0 z-30 mt-2 w-80 max-w-[90vw] rounded-xl border border-slate-200 bg-white shadow-lg">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2">
            <p className="font-semibold">Notifications</p>
            <button type="button" disabled={unread === 0} onClick={markAllRead} className="flex items-center gap-1 text-xs font-medium text-orange-600 hover:underline disabled:text-slate-400 disabled:no-underline"><CheckCheck size={14} /> Mark all read</button>
          </div>
          <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
            {recent.length === 0 && <li className="px-4 py-6 text-center text-sm text-slate-500">Nothing yet. Order updates will show up here.</li>}
            {recent.map((n) => (
              <li key={n._id}>
                <button type="button" onClick={() => openOne(n)} data-testid="bell-item" data-unread={!n.readAt} className={`flex w-full gap-2 px-4 py-3 text-left hover:bg-slate-50 ${n.readAt ? '' : 'bg-orange-50/60'}`}>
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.readAt ? 'bg-transparent' : 'bg-orange-500'}`} aria-hidden="true" />
                  <span>
                    <span className="block text-sm font-semibold text-slate-900">{n.title}</span>
                    <span className="block text-sm text-slate-600">{n.message}</span>
                    <span className="block text-xs text-slate-400">{timeAgo(n.createdAt)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2 text-xs">
            <span data-testid="live-status" className={connected ? 'text-green-600' : 'text-amber-600'}>{connected ? '● Live' : '○ Reconnecting…'}</span>
            <Link to="/notifications" onClick={() => setOpen(false)} className="font-medium text-orange-600 hover:underline">View all</Link>
          </div>
        </div>
      )}
    </div>
  )
}
