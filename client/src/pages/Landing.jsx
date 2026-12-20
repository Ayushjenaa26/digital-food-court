import { Link } from 'react-router-dom'
import { ShoppingBag, Store, Clock } from 'lucide-react'
import useAuth from '../hooks/useAuth'
import { ROLE_HOME } from '../utils/roles'

const features = [
  { icon: Store, title: 'Many restaurants, one order', text: 'Browse every counter in the food court and order from several at once.' },
  { icon: Clock, title: 'Skip the queue', text: 'Order from your phone and collect when it is ready.' },
  { icon: ShoppingBag, title: 'Simple pickup', text: 'Collect each restaurant\'s food straight from that restaurant when it is ready.' },
]

export default function Landing() {
  const { user } = useAuth()
  return (
    <>
      <section className="mx-auto max-w-6xl px-4 py-20 text-center">
        <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
          Your food court, <span className="text-orange-500">digitised</span>
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-lg text-slate-600">
          Order from your favourite counters and get a live update as each one is ready.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link to="/restaurants" className="rounded-lg bg-slate-900 px-6 py-3 font-semibold text-white hover:bg-slate-700">Browse restaurants</Link>
          {user ? (
            <Link to={ROLE_HOME[user.role]} className="rounded-lg bg-orange-500 px-6 py-3 font-semibold text-white hover:bg-orange-600">Go to dashboard</Link>
          ) : (
            <>
              <Link to="/register" className="rounded-lg bg-orange-500 px-6 py-3 font-semibold text-white hover:bg-orange-600">Get started</Link>
              <Link to="/login" className="rounded-lg border border-slate-300 px-6 py-3 font-semibold hover:bg-slate-100">Login</Link>
            </>
          )}
        </div>
      </section>
      <section className="mx-auto grid max-w-6xl gap-6 px-4 pb-20 md:grid-cols-3">
        {features.map(({ icon: Icon, title, text }) => (
          <div key={title} className="rounded-xl border border-slate-200 bg-white p-6">
            <Icon className="mb-3 text-orange-500" />
            <h3 className="font-semibold">{title}</h3>
            <p className="mt-1 text-sm text-slate-600">{text}</p>
          </div>
        ))}
      </section>
    </>
  )
}
