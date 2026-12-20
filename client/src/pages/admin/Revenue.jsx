import { useState } from 'react'
import toast from 'react-hot-toast'
import Spinner from '../../components/Spinner'
import useFetch from '../../hooks/useFetch'
import DateRangeFilter from '../../components/admin/DateRangeFilter'
import { defaultRange, rangeKey, rangeParams } from '../../utils/dateRange'
import StatCard, { Section } from '../../components/admin/StatCard'
import * as admin from '../../services/adminService'
import * as restaurantService from '../../services/restaurantService'
import { getErrorMessage } from '../../services/api'
import { formatPrice, rupeesToPaise } from '../../utils/format'
import { formatDateTime } from '../../utils/orders'

function SponsoredForm({ restaurants, onCreated }) {
  const [form, setForm] = useState({ restaurantId: '', fee: '', startsAt: '', endsAt: '', note: '' })
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const submit = async (e) => {
    e.preventDefault()
    const errs = {}
    const fee = rupeesToPaise(form.fee)
    if (!form.restaurantId) errs.restaurantId = 'Choose a restaurant'
    if (!fee || fee < 1) errs.fee = 'Enter an amount in rupees, e.g. 500 or 499.50'
    if (!form.startsAt) errs.startsAt = 'Pick a start'
    if (!form.endsAt) errs.endsAt = 'Pick an end'
    if (form.startsAt && form.endsAt && new Date(form.endsAt) <= new Date(form.startsAt)) errs.endsAt = 'End must be after the start'
    setErrors(errs)
    if (Object.keys(errs).length) return
    setSaving(true)
    try {
      await admin.createSponsored({ restaurantId: form.restaurantId, feeAmount: fee, startsAt: new Date(form.startsAt).toISOString(), endsAt: new Date(form.endsAt).toISOString(), note: form.note })
      toast.success('Sponsored listing created')
      setForm({ restaurantId: '', fee: '', startsAt: '', endsAt: '', note: '' })
      onCreated()
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }
  const input = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm'
  const err = (k) => errors[k] && <p className="mt-1 text-xs text-red-600">{errors[k]}</p>

  return (
    <form onSubmit={submit} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-5" noValidate aria-label="New sponsored listing">
      <label className="text-sm font-medium md:col-span-2">Restaurant
        <select value={form.restaurantId} onChange={set('restaurantId')} className={input}><option value="">Select…</option>{restaurants.map((r) => <option key={r._id} value={r._id}>{r.name}</option>)}</select>{err('restaurantId')}
      </label>
      <label className="text-sm font-medium">Fee (₹)<input inputMode="decimal" value={form.fee} onChange={set('fee')} className={input} placeholder="500" />{err('fee')}</label>
      <label className="text-sm font-medium">Starts<input type="datetime-local" value={form.startsAt} onChange={set('startsAt')} className={input} />{err('startsAt')}</label>
      <label className="text-sm font-medium">Ends<input type="datetime-local" value={form.endsAt} onChange={set('endsAt')} className={input} />{err('endsAt')}</label>
      <label className="text-sm font-medium md:col-span-4">Note (optional)<input maxLength={200} value={form.note} onChange={set('note')} className={input} /></label>
      <div className="flex items-end"><button disabled={saving} className="w-full rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-50">Add listing</button></div>
    </form>
  )
}

export default function Revenue() {
  const [range, setRange] = useState(defaultRange)
  const summary = useFetch(() => admin.getSummary(rangeParams(range)), `s${rangeKey(range)}`)
  const sponsored = useFetch(() => admin.listSponsored(), 'sponsored')
  const restaurants = useFetch(() => restaurantService.adminListRestaurants(), 'restaurants')
  const m = summary.data?.money

  const cancel = async (l) => {
    if (!window.confirm(`Cancel the sponsored listing for ${l.restaurantName}? It will stop counting as revenue.`)) return
    try { await admin.cancelSponsored(l._id); toast.success('Listing cancelled'); sponsored.reload(); summary.reload() } catch (e) { toast.error(getErrorMessage(e)) }
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Revenue</h1>
          <p className="text-slate-600">The platform earns from three streams.</p>
        </div>
        <DateRangeFilter value={range} onChange={setRange} />
      </div>
      {summary.error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{getErrorMessage(summary.error)}</p>}
      {!m && !summary.error && <div className="mt-8 flex justify-center"><Spinner /></div>}
      {m && (
        <>
          <Section title="Revenue streams">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <StatCard testId="rev-commission" label="1. Restaurant commission" value={formatPrice(m.commissionRevenue)} hint="Per child order, at that restaurant’s rate" />
              <StatCard testId="rev-fee" label="2. Convenience fee" value={formatPrice(m.convenienceFeeRevenue)} hint="Returned if every restaurant rejects" />
              <StatCard testId="rev-sponsored" label="3. Sponsored listings" value={formatPrice(m.sponsoredRevenue)} />
              <StatCard testId="rev-total" label="Platform revenue" value={formatPrice(m.platformRevenue)} tone="good" />
            </div>
          </Section>
          <Section title="Where the customer’s money goes" subtitle="Orders in the selected period">
            <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white text-sm">
              {[
                ['Gross order value (paid by customers)', m.grossOrderValue],
                ['Refunds to customers (simulated)', -m.refunds],
                ['Net order value', m.netOrderValue, true],
                ['Gross food sales (after discount, before tax)', m.grossFoodSales],
                ['Restaurant payable (food sales − commission)', m.restaurantPayable],
                ['Tax collected (not platform revenue)', m.taxCollected],
              ].map(([label, v, strong]) => (
                <div key={label} className={`flex justify-between px-4 py-2 ${strong ? 'font-semibold' : ''}`}><dt>{label}</dt><dd>{v < 0 ? `−${formatPrice(-v)}` : formatPrice(v)}</dd></div>
              ))}
            </dl>
          </Section>
          <Section title="Settlement balances" subtitle="Simulated bookkeeping, all time. No money is transferred.">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <StatCard label="In progress" value={formatPrice(summary.data.settlements.inProgress)} />
              <StatCard label="Earned by restaurants" value={formatPrice(summary.data.settlements.earned)} />
              <StatCard label="Marked settled (simulated)" value={formatPrice(summary.data.settlements.settled)} />
              <StatCard testId="rev-outstanding" label="Outstanding" value={formatPrice(summary.data.settlements.outstanding)} tone="warn" />
            </div>
          </Section>
        </>
      )}

      <Section title="Sponsored restaurant listings" subtitle="A live listing shows the restaurant first (among open ones) with a “Sponsored” tag. The fee is a revenue record dated from the start; no payment is collected here.">
        {restaurants.data && <SponsoredForm restaurants={restaurants.data} onCreated={() => { sponsored.reload(); summary.reload() }} />}
        <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[640px] text-left text-sm" data-testid="sponsored-table">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Restaurant</th><th className="px-4 py-3 text-right">Fee</th><th className="px-4 py-3">Starts</th><th className="px-4 py-3">Ends</th><th className="px-4 py-3">Status</th><th className="px-4 py-3" /></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {sponsored.data?.length === 0 && <tr><td colSpan="6" className="px-4 py-6 text-center text-slate-500">No sponsored listings yet.</td></tr>}
              {sponsored.data?.map((l) => {
                const live = l.isLive
                const label = l.status === 'CANCELLED' ? 'Cancelled' : live ? 'Live' : new Date(l.startsAt) > new Date() ? 'Scheduled' : 'Ended'
                return (
                  <tr key={l._id}>
                    <td className="px-4 py-3 font-medium">{l.restaurantName}</td>
                    <td className="px-4 py-3 text-right">{formatPrice(l.feeAmount)}</td>
                    <td className="px-4 py-3">{formatDateTime(l.startsAt)}</td>
                    <td className="px-4 py-3">{formatDateTime(l.endsAt)}</td>
                    <td className="px-4 py-3"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${live ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{label}</span></td>
                    <td className="px-4 py-3 text-right">{l.status === 'ACTIVE' && <button onClick={() => cancel(l)} className="rounded-lg border border-slate-300 px-2 py-1 text-xs hover:bg-slate-100">Cancel</button>}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  )
}
