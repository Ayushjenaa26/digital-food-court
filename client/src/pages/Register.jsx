import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import useAuth from '../hooks/useAuth'
import FormField from '../components/FormField'
import Logo from '../components/Logo'
import { getErrorMessage, getFieldErrors } from '../services/api'
import { ROLE_HOME } from '../utils/roles'

export default function Register() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', confirm: '' })
  const [errors, setErrors] = useState({})
  const [submitting, setSubmitting] = useState(false)

  const onChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }))

  const onSubmit = async (e) => {
    e.preventDefault()
    if (form.password !== form.confirm) {
      setErrors({ confirm: 'Passwords do not match' })
      return
    }
    setErrors({})
    setSubmitting(true)
    try {
      const { confirm: _c, ...payload } = form
      const user = await register(payload)
      toast.success('Account created')
      navigate(ROLE_HOME[user.role], { replace: true })
    } catch (err) {
      setErrors(getFieldErrors(err))
      toast.error(getErrorMessage(err, 'Registration failed'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-8">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6 flex justify-center"><Logo /></div>
        <h1 className="mb-6 text-center text-xl font-semibold">Create a customer account</h1>
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <FormField label="Full name" id="name" autoComplete="name" value={form.name} onChange={onChange} error={errors.name} />
          <FormField label="Email" id="email" type="email" autoComplete="email" value={form.email} onChange={onChange} error={errors.email} />
          <FormField label="Phone" id="phone" type="tel" autoComplete="tel" value={form.phone} onChange={onChange} error={errors.phone} />
          <FormField label="Password" id="password" type="password" autoComplete="new-password" value={form.password} onChange={onChange} error={errors.password} />
          <FormField label="Confirm password" id="confirm" type="password" autoComplete="new-password" value={form.confirm} onChange={onChange} error={errors.confirm} />
          <p className="text-xs text-slate-500">At least 8 characters, with letters and numbers.</p>
          <button disabled={submitting} className="w-full rounded-lg bg-orange-500 py-2.5 font-semibold text-white hover:bg-orange-600 disabled:opacity-60">
            {submitting ? 'Creating account…' : 'Create account'}
          </button>
        </form>
        <p className="mt-6 text-center text-sm text-slate-600">
          Already have an account? <Link to="/login" className="font-medium text-orange-600 hover:underline">Sign in</Link>
        </p>
      </div>
    </div>
  )
}
