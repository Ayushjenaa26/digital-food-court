import { useState } from 'react'
import Spinner from '../../components/Spinner'
import useFetch from '../../hooks/useFetch'
import DateRangeFilter from '../../components/admin/DateRangeFilter'
import { defaultRange, rangeKey, rangeParams } from '../../utils/dateRange'
import * as admin from '../../services/adminService'
import { getErrorMessage } from '../../services/api'
import { formatPrice } from '../../utils/format'
import { formatDateTime } from '../../utils/orders'

const TABS = [
  { id: 'revenue', label: 'Revenue' },
  { id: 'restaurants', label: 'Restaurant sales' },
  { id: 'commission', label: 'Commission' },
  { id: 'refunds', label: 'Refunds' },
]
const PERIODS = [{ id: 'daily', label: 'Daily' }, { id: 'weekly', label: 'Weekly' }, { id: 'monthly', label: 'Monthly' }]

const Table = ({ head, children, testId }) => (
  <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
    <table className="w-full min-w-[640px] text-left text-sm" data-testid={testId}>
      <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr>{head.map((h, i) => <th key={i} className={`px-4 py-3 ${h.right ? 'text-right' : ''}`}>{h.label ?? h}</th>)}</tr></thead>
      <tbody className="divide-y divide-slate-100">{children}</tbody>
    </table>
  </div>
)
const R = (label) => ({ label, right: true })
const num = 'px-4 py-2 text-right'
const money = (v) => formatPrice(v)
const Empty = ({ cols }) => <tr><td colSpan={cols} className="px-4 py-6 text-center text-slate-500">No data for this period.</td></tr>

function bucketLabel(period, b) {
  const d = new Date(`${b}T00:00:00Z`)
  if (period === 'monthly') return d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  const day = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
  return period === 'weekly' ? `Week of ${day}` : day
}

function Pager({ pagination, onPage }) {
  if (!pagination || pagination.pages <= 1) return null
  return (
    <div className="mt-3 flex items-center justify-center gap-3 text-sm">
      <button disabled={pagination.page <= 1} onClick={() => onPage(pagination.page - 1)} className="rounded-lg border border-slate-300 px-3 py-1 disabled:opacity-40">Previous</button>
      <span>Page {pagination.page} of {pagination.pages}</span>
      <button disabled={pagination.page >= pagination.pages} onClick={() => onPage(pagination.page + 1)} className="rounded-lg border border-slate-300 px-3 py-1 disabled:opacity-40">Next</button>
    </div>
  )
}

function RevenueTab({ params, k }) {
  const [period, setPeriod] = useState('daily')
  const { data, error } = useFetch(() => admin.getRevenueReport(params, period), `rev${k}${period}`)
  return (
    <div>
      <div className="mb-3 inline-flex overflow-hidden rounded-lg border border-slate-300 bg-white text-sm" role="group" aria-label="Report period">
        {PERIODS.map((p) => <button key={p.id} aria-pressed={period === p.id} onClick={() => setPeriod(p.id)} className={`px-3 py-1.5 font-medium ${period === p.id ? 'bg-orange-500 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{p.label}</button>)}
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{getErrorMessage(error)}</p>}
      {!data && !error && <Spinner />}
      {data && (
        <Table testId="report-revenue" head={[period === 'daily' ? 'Day' : period === 'weekly' ? 'Week' : 'Month', R('Orders'), R('Gross order value'), R('Food sales'), R('Commission'), R('Convenience fee'), R('Sponsored'), R('Platform revenue'), R('Restaurant payable'), R('Refunds')]}>
          {data.series.filter((r) => period !== 'daily' || data.series.length <= 62 || r.orders > 0 || r.platformRevenue > 0).map((r) => (
            <tr key={r.bucket}><td className="px-4 py-2 whitespace-nowrap">{bucketLabel(period, r.bucket)}</td><td className={num}>{r.orders}</td><td className={num}>{money(r.grossOrderValue)}</td><td className={num}>{money(r.grossFoodSales)}</td><td className={num}>{money(r.commission)}</td><td className={num}>{money(r.convenienceFee)}</td><td className={num}>{money(r.sponsored)}</td><td className={`${num} font-semibold`}>{money(r.platformRevenue)}</td><td className={num}>{money(r.restaurantPayable)}</td><td className={num}>{money(r.refunds)}</td></tr>
          ))}
          {data.series.length === 0 && <Empty cols={10} />}
          <tr className="bg-slate-50 font-semibold" data-testid="report-revenue-total"><td className="px-4 py-2">Total</td><td className={num}>{data.totals.orders}</td><td className={num}>{money(data.totals.grossOrderValue)}</td><td className={num}>{money(data.totals.grossFoodSales)}</td><td className={num}>{money(data.totals.commission)}</td><td className={num}>{money(data.totals.convenienceFee)}</td><td className={num}>{money(data.totals.sponsored)}</td><td className={num}>{money(data.totals.platformRevenue)}</td><td className={num}>{money(data.totals.restaurantPayable)}</td><td className={num}>{money(data.totals.refunds)}</td></tr>
        </Table>
      )}
    </div>
  )
}

function RestaurantsTab({ params, k }) {
  const { data, error } = useFetch(() => admin.getRestaurantSales(params), `rs${k}`)
  if (error) return <p role="alert" className="text-sm text-red-700">{getErrorMessage(error)}</p>
  if (!data) return <Spinner />
  return (
    <Table testId="report-restaurants" head={['Restaurant', R('Orders'), R('Accepted'), R('Rejected'), R('Food sales'), R('Commission'), R('Payable'), R('Refunded'), R('Avg order')]}>
      {data.rows.map((r) => (
        <tr key={r.restaurantId}><td className="px-4 py-2 font-medium">{r.name}{!r.isActive && <span className="ml-2 text-xs text-slate-400">inactive</span>}</td><td className={num}>{r.totalOrders}</td><td className={num}>{r.confirmedOrders}</td><td className={num}>{r.rejectedOrders}</td><td className={num}>{money(r.grossFoodSales)}</td><td className={num}>{money(r.commission)}</td><td className={num}>{money(r.restaurantPayable)}</td><td className={num}>{money(r.refunds)}</td><td className={num}>{money(r.averageOrderValue)}</td></tr>
      ))}
      <tr className="bg-slate-50 font-semibold"><td className="px-4 py-2">Total</td><td className={num}>{data.totals.totalOrders}</td><td className={num}>{data.totals.confirmedOrders}</td><td className={num}>{data.totals.rejectedOrders}</td><td className={num}>{money(data.totals.grossFoodSales)}</td><td className={num}>{money(data.totals.commission)}</td><td className={num}>{money(data.totals.restaurantPayable)}</td><td className={num}>{money(data.totals.refunds)}</td><td /></tr>
    </Table>
  )
}

function CommissionTab({ params, k }) {
  const [page, setPage] = useState(1)
  const { data, error } = useFetch(() => admin.getCommissionReport(params, { page, limit: 15 }), `cm${k}${page}`)
  if (error) return <p role="alert" className="text-sm text-red-700">{getErrorMessage(error)}</p>
  if (!data) return <Spinner />
  return (
    <div className="space-y-6">
      <Table testId="report-commission" head={['Restaurant', R('Current rate'), R('Accepted orders'), R('Food sales'), R('Commission'), R('Restaurant payable')]}>
        {data.byRestaurant.length === 0 && <Empty cols={6} />}
        {data.byRestaurant.map((r) => <tr key={r.restaurantId}><td className="px-4 py-2 font-medium">{r.name}</td><td className={num}>{r.currentCommissionPercentage}%</td><td className={num}>{r.confirmedOrders}</td><td className={num}>{money(r.grossFoodSales)}</td><td className={num}>{money(r.commission)}</td><td className={num}>{money(r.restaurantPayable)}</td></tr>)}
        <tr className="bg-slate-50 font-semibold"><td className="px-4 py-2">Total</td><td /><td className={num}>{data.totals.confirmedOrders}</td><td className={num}>{money(data.totals.grossFoodSales)}</td><td className={num}>{money(data.totals.commission)}</td><td className={num}>{money(data.totals.restaurantPayable)}</td></tr>
      </Table>
      <div>
        <h3 className="mb-2 font-semibold">Commission per order <span className="text-sm font-normal text-slate-500">(each order keeps the rate in force when it was placed)</span></h3>
        <Table testId="report-commission-lines" head={['Order', 'Restaurant', 'Date', R('Rate'), R('Commission base'), R('Commission')]}>
          {data.lines.length === 0 && <Empty cols={6} />}
          {data.lines.map((l) => <tr key={l._id}><td className="px-4 py-2 font-mono text-xs">{l.orderNumber}</td><td className="px-4 py-2">{l.restaurantName}</td><td className="px-4 py-2 whitespace-nowrap">{formatDateTime(l.createdAt)}</td><td className={num}>{l.commissionPercentage}%</td><td className={num}>{money(l.commissionBase)}</td><td className={num}>{money(l.commissionAmount)}</td></tr>)}
        </Table>
        <Pager pagination={data.pagination} onPage={setPage} />
      </div>
    </div>
  )
}

function RefundsTab({ params, k }) {
  const [page, setPage] = useState(1)
  const { data, error } = useFetch(() => admin.getRefundReport(params, { page, limit: 15 }), `rf${k}${page}`)
  if (error) return <p role="alert" className="text-sm text-red-700">{getErrorMessage(error)}</p>
  if (!data) return <Spinner />
  return (
    <div className="space-y-6">
      <p className="text-sm text-slate-600" data-testid="report-refund-total">{data.totals.count} refund{data.totals.count === 1 ? '' : 's'} totalling <strong>{money(data.totals.amount)}</strong> (simulated: no money was actually returned).</p>
      <Table testId="report-refunds-by-restaurant" head={['Restaurant', R('Refunds'), R('Amount')]}>
        {data.byRestaurant.length === 0 && <Empty cols={3} />}
        {data.byRestaurant.map((r) => <tr key={r.restaurantId}><td className="px-4 py-2 font-medium">{r.name}</td><td className={num}>{r.count}</td><td className={num}>{money(r.amount)}</td></tr>)}
      </Table>
      <Table testId="report-refund-lines" head={['Order', 'Restaurant', 'Date', 'Reason', R('Amount')]}>
        {data.lines.length === 0 && <Empty cols={5} />}
        {data.lines.map((l) => <tr key={l._id}><td className="px-4 py-2 font-mono text-xs">{l.orderNumber}</td><td className="px-4 py-2">{l.restaurantName}</td><td className="px-4 py-2 whitespace-nowrap">{formatDateTime(l.createdAt)}</td><td className="px-4 py-2">{l.reason}{l.includesConvenienceFee && <span className="ml-1 text-xs text-slate-500">(incl. convenience fee)</span>}</td><td className={num}>{money(l.amount)}</td></tr>)}
      </Table>
      <Pager pagination={data.pagination} onPage={setPage} />
    </div>
  )
}

export default function Reports() {
  const [range, setRange] = useState(defaultRange)
  const [tab, setTab] = useState('revenue')
  const params = rangeParams(range)
  const k = rangeKey(range)
  const Tab = { revenue: RevenueTab, restaurants: RestaurantsTab, commission: CommissionTab, refunds: RefundsTab }[tab]

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Reports</h1>
          <p className="text-slate-600">Figures are calculated on the server from the order records. Days follow Indian time.</p>
        </div>
        <DateRangeFilter value={range} onChange={setRange} />
      </div>
      <div role="tablist" className="mt-6 flex gap-1 border-b border-slate-200">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${tab === t.id ? 'border-orange-500 text-orange-600' : 'border-transparent text-slate-600 hover:text-slate-900'}`}>{t.label}</button>
        ))}
      </div>
      <div className="mt-4"><Tab key={tab} params={params} k={k} /></div>
    </div>
  )
}
