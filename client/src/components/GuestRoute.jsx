import { Navigate, Outlet } from 'react-router-dom'
import useAuth from '../hooks/useAuth'
import Spinner from './Spinner'
import { ROLE_HOME } from '../utils/roles'

// Login/register are only for logged-out users.
export default function GuestRoute() {
  const { user, loading } = useAuth()
  if (loading) return <Spinner fullScreen />
  if (user) return <Navigate to={ROLE_HOME[user.role] || '/'} replace />
  return <Outlet />
}
