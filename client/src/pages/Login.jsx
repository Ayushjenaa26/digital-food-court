import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import useAuth from '../hooks/useAuth'
import FormField from '../components/FormField'
import Logo from '../components/Logo'
import { getErrorMessage, getFieldErrors } from '../services/api'
import { ROLE_HOME } from '../utils/roles'

export default function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [form, setForm] = useState({ email: '', password: '' })
  const [errors, setErrors] = useState({})
  const [submitting, setSubmitting] = useState(false)

  const onChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }))

  const onSubmit = async (e) => {
    e.preventDefault()
    setErrors({})
    setSubmitting(true)
    try {
      const user = await login(form)
      toast.success(`Welcome back, ${user.name}`)
      const from = location.state?.from?.pathname
      const home = ROLE_HOME[user.role]
      // Only honour the redirect target if it belongs to this user's area.
      navigate(from && from.startsWith(home) ? from : home, { replace: true })
    } catch (err) {
      setErrors(getFieldErrors(err))
      toast.error(getErrorMessage(err, 'Login failed'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6 flex justify-center"><Logo /></div>
        <h1 className="mb-6 text-center text-xl font-semibold">Sign in to your account</h1>
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <FormField label="Email" id="email" type="email" autoComplete="email" value={form.email} onChange={onChange} error={errors.email} />
          <FormField label="Password" id="password" type="password" autoComplete="current-password" value={form.password} onChange={onChange} error={errors.password} />
          <button disabled={submitting} className="w-full rounded-lg bg-orange-500 py-2.5 font-semibold text-white hover:bg-orange-600 disabled:opacity-60">
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
        <p className="mt-6 text-center text-sm text-slate-600">
          New here? <Link to="/register" className="font-medium text-orange-600 hover:underline">Create an account</Link>
        </p>
      </div>
    </div>
  )
}
