import { Outlet } from 'react-router-dom'
import Navbar from '../components/Navbar'

export default function PublicLayout() {
  return (
    <div className="min-h-screen">
      <Navbar links={[{ to: '/', label: 'Home' }, { to: '/restaurants', label: 'Restaurants' }]} />
      <Outlet />
    </div>
  )
}
