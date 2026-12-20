import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import Spinner from '../../components/Spinner'
import useFetch from '../../hooks/useFetch'
import DateRangeFilter from '../../components/admin/DateRangeFilter'
import { defaultRange, rangeKey, rangeParams } from '../../utils/dateRange'
import StatCard, { ChartCard, Section } from '../../components/admin/StatCard'
import { SalesTrend } from '../../components/admin/charts'
import * as admin from '../../services/adminService'
import { getErrorMessage } from '../../services/api'
import { formatPrice } from '../../utils/format'

export default function RestaurantPerformance() {
  const { id } = useParams()
  const [range, setRange] = useState(defaultRange)
  const { data, error } = useFetch(() => admin.getRestaurantDetail(id, rangeParams(range)), `${id}${rangeKey(range)}`)
  const r = data?.restaurant

  return (
    <div>
      <Link to="/admin/restaurants" className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-orange-600"><ArrowLeft size={14} /> All restaurants</Link>
      {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{getErrorMessage(error, 'Could not load this restaurant')}</p>}
      {!data && !error && <div className="mt-10 flex justify-center"><Spinner /></div>}
      {data && (
        <>
          <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold">{r.name}</h1>
              <p className="text-slate-600">{r.isActive ? 'Active' : 'Inactive'} · commission {r.commissionPercentage}% · performance for {data.range.all ? 'all time' : `${data.range.from} to ${data.range.to}`}</p>
            </div>
            <DateRangeFilter value={range} onChange={setRange} />
          </div>
          <Section title="Sales">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <StatCard testId="rd-sales" label="Gross food sales" value={formatPrice(r.grossFoodSales)} />
              <StatCard testId="rd-commission" label="Commission" value={formatPrice(r.commission)} />
              <StatCard testId="rd-payable" label="Restaurant payable" value={formatPrice(r.restaurantPayable)} />
              <StatCard testId="rd-refunds" label="Refunded to customers" value={formatPrice(r.refunds)} tone="bad" />
              <StatCard label="Orders received" value={r.totalOrders} />
              <StatCard label="Accepted" value={r.confirmedOrders} hint={r.acceptanceRate === null ? '' : `${r.acceptanceRate}% acceptance`} />
              <StatCard label="Rejected" value={r.rejectedOrders} tone="bad" />
              <StatCard label="Average order" value={formatPrice(r.averageOrderValue)} />
            </div>
          </Section>
          <Section title="Sales over time">
            <ChartCard testId="chart-restaurant-trend" title="Food sales per day" empty={!data.series.some((d) => d.grossFoodSales > 0)}><SalesTrend data={data.series} /></ChartCard>
          </Section>
          <div className="grid gap-6 md:grid-cols-2">
            <Section title="Best sellers">
              {data.topItems.length === 0 ? <p className="text-sm text-slate-500">No accepted orders in this period.</p> : (
                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                  {data.topItems.map((i) => <li key={i.menuItemId} className="flex justify-between px-4 py-2 text-sm"><span>{i.name}</span><span className="text-slate-600">{i.quantity} sold · {formatPrice(i.revenue)}</span></li>)}
                </ul>
              )}
            </Section>
            <Section title="Settlement balance" subtitle="Simulated, all time">
              <dl className="space-y-1 rounded-xl border border-slate-200 bg-white p-4 text-sm">
                <div className="flex justify-between"><dt>Earned (handed over)</dt><dd>{formatPrice(data.settlement.earned)}</dd></div>
                <div className="flex justify-between"><dt>Marked settled (simulated)</dt><dd>{formatPrice(data.settlement.settled)}</dd></div>
                <div className="flex justify-between font-semibold"><dt>Outstanding</dt><dd>{formatPrice(data.settlement.outstanding)}</dd></div>
                <div className="flex justify-between text-slate-500"><dt>Still in progress</dt><dd>{formatPrice(data.settlement.inProgress)}</dd></div>
              </dl>
            </Section>
          </div>
        </>
      )}
    </div>
  )
}
