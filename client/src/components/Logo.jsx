import { Link } from 'react-router-dom'
import logo from '../assets/logo.svg'

export default function Logo({ to = '/' }) {
  return (
    <Link to={to} className="flex items-center gap-2 text-lg font-bold text-slate-900">
      <img src={logo} alt="" className="h-8 w-8" />
      Digital Food Court
    </Link>
  )
}
