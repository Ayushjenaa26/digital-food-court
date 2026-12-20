import { ClipboardList, History, LayoutDashboard, Settings, UtensilsCrossed } from 'lucide-react'
import DashboardLayout from './DashboardLayout'

const links = [
  { to: '/restaurant', label: 'Overview', icon: LayoutDashboard },
  { to: '/restaurant/orders', label: 'Orders', icon: ClipboardList },
  { to: '/restaurant/history', label: 'History & sales', icon: History },
  { to: '/restaurant/menu', label: 'Menu', icon: UtensilsCrossed },
  { to: '/restaurant/profile', label: 'Profile', icon: Settings },
]
export default function RestaurantLayout() {
  return <DashboardLayout links={links} home="/restaurant" />
}
