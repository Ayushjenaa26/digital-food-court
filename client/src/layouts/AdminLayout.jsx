import { BarChart3, Banknote, FileText, LayoutDashboard, Store } from 'lucide-react'
import DashboardLayout from './DashboardLayout'

const links = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/admin/restaurants', label: 'Restaurants', icon: Store },
  { to: '/admin/revenue', label: 'Revenue', icon: BarChart3 },
  { to: '/admin/settlements', label: 'Settlements', icon: Banknote },
  { to: '/admin/reports', label: 'Reports', icon: FileText },
]
export default function AdminLayout() {
  return <DashboardLayout links={links} home="/admin" />
}
