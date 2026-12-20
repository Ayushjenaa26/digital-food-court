import { FlaskConical } from 'lucide-react'

// Shown wherever the simulated gateway appears, so nobody mistakes it for real payments.
export default function DevPaymentBanner({ className = '' }) {
  return (
    <div role="note" className={`flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 ${className}`}>
      <FlaskConical size={16} className="mt-0.5 shrink-0" />
      <p><strong>Development-only payment simulation.</strong> No real money is charged and no card details are collected. This is a test gateway.</p>
    </div>
  )
}
