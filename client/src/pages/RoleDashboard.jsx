import { useEffect, useState } from 'react'
import { CheckCircle2, XCircle } from 'lucide-react'
import useAuth from '../hooks/useAuth'
import Spinner from '../components/Spinner'
import { fetchRoleArea } from '../services/authService'
import { ROLE_LABEL } from '../utils/roles'

// Phase-1 landing page for every role. It calls a role-gated backend endpoint
// to prove that authentication + authorisation work end-to-end.
export default function RoleDashboard({ area }) {
  const { user } = useAuth()
  const [state, setState] = useState({ status: 'loading' })

  useEffect(() => {
    let active = true
    fetchRoleArea(area)
      .then((d) => active && setState({ status: 'ok', message: d.message }))
      .catch((e) => active && setState({ status: 'error', message: e?.response?.data?.message || 'Request failed' }))
    return () => {
      active = false
    }
  }, [area])

  return (
    <div>
      <h1 className="text-2xl font-bold">{ROLE_LABEL[user.role]} dashboard</h1>
      <p className="mt-1 text-slate-600">Signed in as {user.name} ({user.email})</p>
      {user.restaurantId?.name && <p className="text-slate-600">Restaurant: {user.restaurantId.name}</p>}

      <div className="mt-6 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Backend access check</h2>
        {state.status === 'loading' && <Spinner />}
        {state.status === 'ok' && <p className="flex items-center gap-2 text-green-700"><CheckCircle2 size={18} /> Server confirmed: {state.message}</p>}
        {state.status === 'error' && <p className="flex items-center gap-2 text-red-600"><XCircle size={18} /> {state.message}</p>}
      </div>
      <p className="mt-6 text-sm text-slate-500">Features for this role arrive in the next phases.</p>
    </div>
  )
}
