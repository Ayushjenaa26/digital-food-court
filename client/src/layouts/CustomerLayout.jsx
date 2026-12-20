import { Store } from 'lucide-react'
import DashboardLayout from './DashboardLayout'

const links = [{ to: '/restaurants', label: 'Restaurants', icon: Store }]
export default function CustomerLayout() {
  return <DashboardLayout links={links} home="/restaurants" />
}
