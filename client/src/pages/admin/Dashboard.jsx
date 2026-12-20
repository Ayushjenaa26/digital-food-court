import { useState } from 'react'
import { Link } from 'react-router-dom'
import Spinner from '../../components/Spinner'
import useFetch from '../../hooks/useFetch'
import DateRangeFilter from '../../components/admin/DateRangeFilter'
import { defaultRange, rangeKey, rangeParams } from '../../utils/dateRange'
import StatCard, { ChartCard, Section } from '../../components/admin/StatCard'
import { OrdersOverTime, PopularCategories, RestaurantSales, RevenueOverTime } from '../../components/admin/charts'
import * as admin from '../../services/adminService'
import { getErrorMessage } from '../../services/api'
import { formatPrice } from '../../utils/format'

export default function Dashboard() {
  const [range, setRange] = useState(defaultRange)
  const params = rangeParams(range)
  const key = rangeKey(range)
  const summary = useFetch(() => admin.getSummary(params), `s${key}`)
  const charts = useFetch(() => admin.getCharts(params), `c${key}`)

  const err = summary.error || charts.error
  const s = summary.data
  const c = charts.data
  const money = (p) => formatPrice(p)

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Admin dashboard</h1>
          <p className="text-slate-600">Orders and money for the selected period{s ? ` (${s.range.all ? 'all time' : `${s.range.from} to ${s.range.to}`})` : ''}.</p>
        </div>
        <DateRangeFilter value={range} onChange={setRange} />
      </div>

      {err && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{getErrorMessage(err, 'Could not load the dashboard')}</p>}
      {!s && !err && <div className="mt-10 flex justify-center"><Spinner /></div>}

      {s && (
        <>
          <Section title="Platform" subtitle="Current totals, not limited to the period">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <StatCard testId="stat-customers" label="Customers" value={s.customers.total} />
              <StatCard testId="stat-restaurants" label="Restaurants" value={s.restaurants.total} hint={`${s.restaurants.active} active · ${s.restaurants.inactive} inactive`} />
              <StatCard testId="stat-outstanding" label="Owed to restaurants" value={money(s.settlements.outstanding)} hint="Handed over, not yet settled (simulated)" tone="warn" />
              <StatCard testId="stat-inprogress" label="Still being prepared" value={money(s.settlements.inProgress)} hint="Payable once the order is completed" />
            </div>
          </Section>

          <Section title="Orders">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <StatCard testId="stat-orders" label="Total orders" value={s.orders.total} />
              <StatCard testId="stat-completed" label="Completed" value={s.orders.completed} tone="good" hint="Including partly rejected orders" />
              <StatCard testId="stat-pending" label="Pending" value={s.orders.pending} tone="warn" hint="Placed or in progress" />
              <StatCard testId="stat-cancelled" label="Cancelled" value={s.orders.cancelled} tone="bad" hint="Every restaurant rejected" />
            </div>
          </Section>

          <Section title="Money" subtitle="All amounts in rupees, calculated by the server from the order records">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <StatCard testId="stat-gross" label="Gross order value" value={money(s.money.grossOrderValue)} hint="Total paid by customers" />
              <StatCard testId="stat-platform" label="Platform revenue" value={money(s.money.platformRevenue)} tone="good" hint="Commission + fees + sponsored" />
              <StatCard testId="stat-commission" label="Commission revenue" value={money(s.money.commissionRevenue)} />
              <StatCard testId="stat-refunds" label="Refunds" value={money(s.money.refunds)} tone="bad" hint={`${s.money.refundCount} refund${s.money.refundCount === 1 ? '' : 's'} (simulated)`} />
              <StatCard testId="stat-fee" label="Convenience fees" value={money(s.money.convenienceFeeRevenue)} />
              <StatCard testId="stat-sponsored" label="Sponsored listings" value={money(s.money.sponsoredRevenue)} />
              <StatCard testId="stat-food" label="Gross food sales" value={money(s.money.grossFoodSales)} hint="After discount, before tax" />
              <StatCard testId="stat-payable" label="Restaurant payable" value={money(s.money.restaurantPayable)} hint="Food sales minus commission" />
            </div>
            <p className="mt-2 text-xs text-slate-500">Tax collected ({money(s.money.taxCollected)}) is not platform revenue. <Link to="/admin/revenue" className="text-orange-600 hover:underline">See the revenue breakdown</Link></p>
          </Section>
        </>
      )}

      {c && (
        <Section title="Trends">
          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard testId="chart-orders" title="Orders over time" subtitle="Orders placed per day" empty={!c.ordersOverTime.some((d) => d.orders > 0)}><OrdersOverTime data={c.ordersOverTime} /></ChartCard>
            <ChartCard testId="chart-revenue" title="Revenue over time" subtitle="Platform revenue per day, by stream" empty={!c.revenueOverTime.some((d) => d.commission + d.convenienceFee + d.sponsored > 0)}><RevenueOverTime data={c.revenueOverTime} /></ChartCard>
            <ChartCard testId="chart-restaurants" title="Restaurant-wise sales" subtitle="Food sales and commission from accepted orders" empty={!c.restaurantSales.length}><RestaurantSales data={c.restaurantSales} /></ChartCard>
            <ChartCard testId="chart-categories" title="Popular food categories" subtitle="Items sold, by menu category" empty={!c.popularCategories.length}><PopularCategories data={c.popularCategories} /></ChartCard>
          </div>
        </Section>
      )}
    </div>
  )
}
