import { useRef, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { AlertTriangle, ArrowLeft, Lock, Store } from 'lucide-react'
import toast from 'react-hot-toast'
import useFetch from '../../hooks/useFetch'
import useCart from '../../hooks/useCart'
import Spinner from '../../components/Spinner'
import DevPaymentBanner from '../../components/DevPaymentBanner'
import PriceSummary from '../../components/PriceSummary'
import { getCheckout, payNow } from '../../services/checkoutService'
import { getErrorMessage } from '../../services/api'
import { formatPrice } from '../../utils/format'

const METHODS = { CARD: 'Card', UPI: 'UPI', NETBANKING: 'Net banking', WALLET: 'Wallet' }
// One key per checkout attempt: a double click or a retry after a dropped connection replays the same payment.
const newKey = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `k-${Date.now()}-${Math.random().toString(36).slice(2)}`)

export default function Checkout() {
  const { data, error, loading } = useFetch(getCheckout, 'checkout')
  const { refresh } = useCart()
  const navigate = useNavigate()
  const keyRef = useRef(newKey())
  const [paying, setPaying] = useState(false)
  const inFlight = useRef(false) // blocks a second click in the same tick, before React re-renders
  const [outcome, setOutcome] = useState('SUCCESS')
  const [method, setMethod] = useState('CARD')

  if (loading) return <div className="flex justify-center py-20"><Spinner /></div>
  if (error?.response?.status === 400) return <Navigate to="/cart" replace /> // empty cart
  if (error) {
    const reasons = error.response?.data?.errors
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-red-200 bg-red-50 p-6" role="alert">
        <h1 className="flex items-center gap-2 text-lg font-bold text-red-800"><AlertTriangle size={18} /> Can&apos;t check out yet</h1>
        <p className="mt-1 text-sm text-red-800">{getErrorMessage(error)}</p>
        {Array.isArray(reasons) && <ul className="mt-2 list-disc pl-5 text-sm text-red-800">{reasons.map((r, i) => <li key={i}>{r.reason}</li>)}</ul>}
        <Link to="/cart" className="mt-4 inline-block rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600">Back to cart</Link>
      </div>
    )
  }

  const { customer, pricing, simulation } = data

  const pay = async () => {
    if (inFlight.current) return
    inFlight.current = true
    setPaying(true)
    try {
      const res = await payNow({ idempotencyKey: keyRef.current, paymentMethod: method, simulateOutcome: outcome })
      refresh() // cart is cleared on success
      navigate(`/payment/${res.payment._id}`, { replace: true })
    } catch (err) {
      toast.error(getErrorMessage(err, 'Payment could not be completed'))
      inFlight.current = false
      setPaying(false) // same key is kept: retrying is safe and can never charge twice
    }
  }

  return (
    <div>
      <Link to="/cart" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-slate-900"><ArrowLeft size={16} /> Back to cart</Link>
      <h1 className="mb-5 text-2xl font-bold text-slate-900">Checkout</h1>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <section className="rounded-xl border border-slate-200 bg-white p-4" aria-label="Customer details">
            <h2 className="font-semibold text-slate-900">Customer details</h2>
            <dl className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
              <div><dt className="text-slate-500">Name</dt><dd className="font-medium" data-testid="cust-name">{customer.name}</dd></div>
              <div><dt className="text-slate-500">Email</dt><dd className="font-medium break-all">{customer.email}</dd></div>
              <div><dt className="text-slate-500">Phone</dt><dd className="font-medium">{customer.phone || '—'}</dd></div>
            </dl>
            <p className="mt-2 text-xs text-slate-500">Pickup order: you collect each restaurant&apos;s food directly from that restaurant when it is ready. Quote your order number.</p>
          </section>

          {pricing.restaurants.map((r) => (
            <section key={r.restaurantId} className="rounded-xl border border-slate-200 bg-white" data-testid="checkout-group" aria-label={r.restaurantName}>
              <header className="flex items-center gap-2 border-b border-slate-100 px-4 py-3 font-semibold text-slate-900"><Store size={16} /> {r.restaurantName}</header>
              <ul className="divide-y divide-slate-100 px-4">
                {r.items.map((it) => (
                  <li key={it.menuItemId} className="flex justify-between gap-3 py-2 text-sm">
                    <span>{it.name} <span className="text-slate-500">× {it.quantity}</span></span>
                    <span className="tabular-nums">{formatPrice(it.lineTotal)}</span>
                  </li>
                ))}
              </ul>
              <footer className="flex justify-between border-t border-slate-100 bg-slate-50 px-4 py-2 text-sm">
                <span className="text-slate-600">Subtotal · {r.restaurantName}</span>
                <span className="font-semibold tabular-nums" data-testid="group-subtotal">{formatPrice(r.subtotal)}</span>
              </footer>
            </section>
          ))}
        </div>

        <aside className="h-fit space-y-4 rounded-xl border border-slate-200 bg-white p-4 lg:sticky lg:top-20" aria-label="Payment">
          <h2 className="font-semibold text-slate-900">Price details</h2>
          <PriceSummary {...pricing} taxLabel={pricing.rates.taxLabel} taxRatePercent={pricing.rates.taxRatePercent} totalLabel="Final payable amount" />

          {simulation.enabled ? (
            <>
              <DevPaymentBanner />
              <fieldset className="space-y-2 text-sm" disabled={paying}>
                <legend className="mb-1 font-medium text-slate-700">Simulate this payment</legend>
                <label className="flex items-center gap-2"><input type="radio" name="outcome" checked={outcome === 'SUCCESS'} onChange={() => setOutcome('SUCCESS')} /> Payment succeeds</label>
                <label className="flex items-center gap-2"><input type="radio" name="outcome" checked={outcome === 'FAILED'} onChange={() => setOutcome('FAILED')} /> Payment fails</label>
                <label className="mt-2 block text-slate-700">Method
                  <select value={method} onChange={(e) => setMethod(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5">
                    {simulation.methods.map((m) => <option key={m} value={m}>{METHODS[m] || m}</option>)}
                  </select>
                </label>
              </fieldset>
              <button type="button" onClick={pay} disabled={paying} className="flex w-full items-center justify-center gap-2 rounded-lg bg-orange-500 px-4 py-3 font-semibold text-white hover:bg-orange-600 disabled:opacity-60">
                <Lock size={16} /> {paying ? 'Processing…' : `Pay Now · ${formatPrice(pricing.total)}`}
              </button>
            </>
          ) : (
            <p className="rounded-lg bg-slate-100 p-3 text-sm text-slate-600">Online payment is not available in this environment.</p>
          )}
          <p className="text-xs text-slate-500">Amounts are calculated on the server from current menu prices.</p>
        </aside>
      </div>
    </div>
  )
}
