import { useState } from 'react'
import toast from 'react-hot-toast'
import Spinner from '../../components/Spinner'
import useFetch from '../../hooks/useFetch'
import StatCard, { Section } from '../../components/admin/StatCard'
import SimulationBanner from '../../components/admin/SimulationBanner'
import * as admin from '../../services/adminService'
import { getErrorMessage } from '../../services/api'
import { formatDateTime } from '../../utils/orders'
import { formatPrice } from '../../utils/format'

const LABEL = { PENDING: 'Pending', SIMULATED_SETTLED: 'Settled (simulated)' }
const STYLE = { PENDING: 'bg-amber-100 text-amber-800', SIMULATED_SETTLED: 'bg-slate-200 text-slate-700' }

export default function Settlements() {
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [busy, setBusy] = useState(false)
  const ledger = useFetch(() => admin.getLedger(), 'ledger')
  const list = useFetch(() => admin.listSettlements({ status, page, limit: 15 }), `l${status}-${page}`)

  const refresh = () => { ledger.reload(); list.reload() }
  const run = async (fn, done) => {
    setBusy(true)
    try { toast.success(done(await fn())); refresh() } catch (e) { toast.error(getErrorMessage(e)) } finally { setBusy(false) }
  }

  const L = ledger.data?.ledger
  const rows = list.data?.settlements
  const pg = list.data?.pagination

  return (
    <div>
      <h1 className="text-2xl font-bold">Settlements</h1>
      <p className="mb-3 text-slate-600">What each restaurant is owed for orders the customer has collected (completed).</p>
      <SimulationBanner />

      {(ledger.error || list.error) && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{getErrorMessage(ledger.error || list.error)}</p>}
      {!L && <div className="mt-8 flex justify-center"><Spinner /></div>}
      {L && (
        <>
          <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard testId="led-inprogress" label="In progress" value={formatPrice(L.inProgress)} hint="Accepted, not yet completed" />
            <StatCard testId="led-earned" label="Earned" value={formatPrice(L.earned)} hint="Completed orders" />
            <StatCard testId="led-settled" label="Marked settled" value={formatPrice(L.settled)} hint="Simulated, no transfer" />
            <StatCard testId="led-outstanding" label="Outstanding" value={formatPrice(L.outstanding)} tone="warn" />
          </div>
          <Section title="By restaurant">
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Restaurant</th><th className="px-4 py-3 text-right">In progress</th><th className="px-4 py-3 text-right">Earned</th><th className="px-4 py-3 text-right">Settled</th><th className="px-4 py-3 text-right">Outstanding</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {L.rows.length === 0 && <tr><td colSpan="5" className="px-4 py-6 text-center text-slate-500">No accepted orders yet.</td></tr>}
                  {L.rows.map((r) => (
                    <tr key={r.restaurantId}><td className="px-4 py-3 font-medium">{r.name}</td><td className="px-4 py-3 text-right">{formatPrice(r.inProgress)}</td><td className="px-4 py-3 text-right">{formatPrice(r.earned)}</td><td className="px-4 py-3 text-right">{formatPrice(r.settled)}</td><td className="px-4 py-3 text-right font-semibold">{formatPrice(r.outstanding)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        </>
      )}

      <Section
        title="Settlement records"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label="Filter by status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }} className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm">
              <option value="">All statuses</option><option value="PENDING">Pending</option><option value="SIMULATED_SETTLED">Settled (simulated)</option>
            </select>
            <button disabled={busy} onClick={() => run(admin.generateSettlements, (r) => (r.created ? `Created ${r.created} settlement record${r.created === 1 ? '' : 's'}` : 'Nothing new to create'))} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-100 disabled:opacity-50">Create records for completed orders</button>
            <button disabled={busy} onClick={() => window.confirm('Mark all pending settlements as settled (simulated)? No money will be transferred.') && run(() => admin.settleAll(), (r) => `${r.settled} marked settled (simulated)`)} className="rounded-lg bg-orange-500 px-3 py-1.5 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-50">Mark all settled (simulated)</button>
          </div>
        }
      >
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[760px] text-left text-sm" data-testid="settlement-table">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Order</th><th className="px-4 py-3">Restaurant</th><th className="px-4 py-3 text-right">Gross</th><th className="px-4 py-3 text-right">Commission</th><th className="px-4 py-3 text-right">Net</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Reference</th><th className="px-4 py-3" /></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {!rows && <tr><td colSpan="8" className="px-4 py-6 text-center"><Spinner /></td></tr>}
              {rows?.length === 0 && <tr><td colSpan="8" className="px-4 py-6 text-center text-slate-500">No settlement records yet. Create them once restaurants hand orders over.</td></tr>}
              {rows?.map((s) => (
                <tr key={s._id} data-testid="settlement-row">
                  <td className="px-4 py-3 font-mono text-xs">{s.orderNumber}</td>
                  <td className="px-4 py-3">{s.restaurantName}</td>
                  <td className="px-4 py-3 text-right">{formatPrice(s.grossAmount)}</td>
                  <td className="px-4 py-3 text-right">{formatPrice(s.commissionAmount)}</td>
                  <td className="px-4 py-3 text-right font-semibold">{formatPrice(s.netAmount)}</td>
                  <td className="px-4 py-3"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STYLE[s.status]}`}>{LABEL[s.status]}</span></td>
                  <td className="px-4 py-3 text-xs text-slate-500">{s.providerReference ? <>{s.providerReference}<br />{formatDateTime(s.settledAt)}</> : '—'}</td>
                  <td className="px-4 py-3 text-right">{s.status === 'PENDING' && <button disabled={busy} onClick={() => run(() => admin.settleOne(s._id), () => 'Marked settled (simulated)')} className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-medium hover:bg-slate-100 disabled:opacity-50">Mark settled</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {pg && pg.pages > 1 && (
          <div className="mt-3 flex items-center justify-center gap-3 text-sm">
            <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-lg border border-slate-300 px-3 py-1 disabled:opacity-40">Previous</button>
            <span>Page {pg.page} of {pg.pages}</span>
            <button disabled={page >= pg.pages} onClick={() => setPage(page + 1)} className="rounded-lg border border-slate-300 px-3 py-1 disabled:opacity-40">Next</button>
          </div>
        )}
      </Section>
    </div>
  )
}
