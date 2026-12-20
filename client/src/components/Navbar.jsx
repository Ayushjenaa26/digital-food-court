import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { LogOut, Menu, ShoppingCart, X } from 'lucide-react'
import toast from 'react-hot-toast'
import useAuth from '../hooks/useAuth'
import useCart from '../hooks/useCart'
import Logo from './Logo'
import NotificationBell from './NotificationBell'
import { ROLES, ROLE_HOME, ROLE_LABEL } from '../utils/roles'

// Responsive top navigation shared by every layout. `links` = [{ to, label, icon }]
export default function Navbar({ links = [], home = '/' }) {
  const [open, setOpen] = useState(false)
  const { user, logout } = useAuth()
  const { count } = useCart()
  const isCustomer = user?.role === ROLES.CUSTOMER
  const navigate = useNavigate()

  const handleLogout = async () => {
    await logout()
    toast.success('Logged out')
    navigate('/login', { replace: true })
  }

  const linkClass = ({ isActive }) =>
    `flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${isActive ? 'bg-orange-100 text-orange-700' : 'text-slate-600 hover:bg-slate-100'}`

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <Logo to={user ? ROLE_HOME[user.role] : home} />

        <nav className="hidden items-center gap-1 md:flex">
          {links.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end className={linkClass}>
              {Icon && <Icon size={16} />} {label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          {isCustomer && <NavLink to="/cart" className={linkClass} aria-label={`Cart, ${count} items`}>
              <ShoppingCart size={16} /> Cart
              {count > 0 && <span data-testid="cart-count" className="rounded-full bg-orange-500 px-1.5 text-xs font-bold text-white">{count}</span>}
            </NavLink>}
          {user ? (
            <>
              <NotificationBell testId="bell-count" />
              <span className="text-sm text-slate-500">{user.name} · {ROLE_LABEL[user.role]}</span>
              <button onClick={handleLogout} className="flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100">
                <LogOut size={16} /> Logout
              </button>
            </>
          ) : (
            <>
              <NavLink to="/login" className="text-sm font-medium text-slate-600 hover:text-slate-900">Login</NavLink>
              <NavLink to="/register" className="rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600">Sign up</NavLink>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 md:hidden">
        {user && <NotificationBell />}
        <button onClick={() => setOpen((o) => !o)} aria-label="Toggle menu" aria-expanded={open}>
          {open ? <X /> : <Menu />}
        </button>
        </div>
      </div>

      {open && (
        <div className="space-y-1 border-t border-slate-200 bg-white px-4 py-3 md:hidden">
          {links.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end className={linkClass} onClick={() => setOpen(false)}>
              {Icon && <Icon size={16} />} {label}
            </NavLink>
          ))}
          {isCustomer && <NavLink to="/cart" className={linkClass} onClick={() => setOpen(false)}><ShoppingCart size={16} /> Cart{count > 0 && ` (${count})`}</NavLink>}
          {user ? (
            <button onClick={handleLogout} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-red-600 hover:bg-red-50">
              <LogOut size={16} /> Logout ({user.name})
            </button>
          ) : (
            <>
              <NavLink to="/login" className={linkClass} onClick={() => setOpen(false)}>Login</NavLink>
              <NavLink to="/register" className={linkClass} onClick={() => setOpen(false)}>Sign up</NavLink>
            </>
          )}
        </div>
      )}
    </header>
  )
}
