import { useContext, useEffect, useRef } from 'react'
import { NotificationContext } from '../context/notificationCtx'

export default function useNotifications() {
  const ctx = useContext(NotificationContext)
  if (!ctx) throw new Error('useNotifications must be used inside <NotificationProvider>')
  return ctx
}

// Calls `onChange` when an order changes live or the connection came back after a drop.
// Screens use it to reload from the API, so what they show never depends on a single socket message.
export function useLiveUpdates(onChange) {
  const { subscribe } = useNotifications()
  const ref = useRef(onChange)
  useEffect(() => { ref.current = onChange })
  useEffect(() => subscribe((e) => ref.current(e)), [subscribe])
}
