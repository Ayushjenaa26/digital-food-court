import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { io } from 'socket.io-client'
import toast from 'react-hot-toast'
import { Bell } from 'lucide-react'
import useAuth from '../hooks/useAuth'
import { NotificationContext } from './notificationCtx'
import * as svc from '../services/notificationService'

const RECENT = 10

// Live connection + notification state for the logged-in user.
//  - History and the unread count always come from the API (MongoDB).
//  - The socket only pushes new items sooner and tells open screens to reload.
//  - After a reconnect everything is re-fetched, because events can be missed while offline.
export function NotificationProvider({ children }) {
  const { user } = useAuth()
  const userId = user?._id
  const [recent, setRecent] = useState([])
  const [unread, setUnread] = useState(0)
  const [connected, setConnected] = useState(false)
  const listeners = useRef(new Set())

  const refresh = useCallback(async () => {
    try {
      const d = await svc.listNotifications({ limit: RECENT })
      setRecent(d.notifications)
      setUnread(d.unreadCount)
    } catch { /* offline: keep what we have */ }
  }, [])

  const emit = useCallback((event) => listeners.current.forEach((fn) => { try { fn(event) } catch { /* a screen must not break the others */ } }), [])
  const subscribe = useCallback((fn) => { listeners.current.add(fn); return () => listeners.current.delete(fn) }, [])

  useEffect(() => {
    if (!userId) return undefined // logged out: no connection, and the context exposes empty values
    svc.listNotifications({ limit: RECENT }).then((d) => { setRecent(d.notifications); setUnread(d.unreadCount) }, () => {}) // initial load
    const socket = io(import.meta.env.VITE_SOCKET_URL || '/', { withCredentials: true })
    let seenConnect = false

    socket.on('connect', () => {
      setConnected(true)
      if (seenConnect) { // this is a RE-connection: catch up on whatever was missed
        refresh()
        emit({ type: 'reconnect' })
      }
      seenConnect = true
    })
    socket.on('disconnect', () => setConnected(false))
    socket.on('notification', (n) => {
      setRecent((list) => (list.some((x) => x._id === n._id) ? list : [n, ...list].slice(0, RECENT)))
      setUnread((u) => u + 1)
      toast(
        <div data-testid="notification-toast">
          <p className="font-semibold">{n.title}</p>
          <p className="text-sm text-slate-600">{n.message}</p>
        </div>,
        { icon: <Bell size={18} className="text-orange-500" />, duration: 6000, id: n._id },
      )
    })
    socket.on('order:update', (u) => emit({ type: 'order', ...u }))
    return () => { socket.disconnect(); setConnected(false) }
  }, [userId, refresh, emit])

  const markRead = useCallback(async (id) => {
    setRecent((list) => list.map((n) => (n._id === id && !n.readAt ? { ...n, readAt: new Date().toISOString() } : n)))
    try { setUnread((await svc.markNotificationRead(id)).unreadCount) } catch { refresh() }
  }, [refresh])
  const markAllRead = useCallback(async () => {
    setRecent((list) => list.map((n) => ({ ...n, readAt: n.readAt || new Date().toISOString() })))
    setUnread(0)
    try { await svc.markAllNotificationsRead() } catch { refresh() }
  }, [refresh])

  const value = useMemo(
    () => ({ recent: userId ? recent : [], unread: userId ? unread : 0, connected, markRead, markAllRead, refresh, subscribe }),
    [recent, unread, connected, userId, markRead, markAllRead, refresh, subscribe],
  )
  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>
}
