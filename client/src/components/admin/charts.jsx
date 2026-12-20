import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatPrice } from '../../utils/format'

// One consistent palette; colour is never the only cue (legends, labels and tooltips carry the names).
const COLORS = ['#f97316', '#0ea5e9', '#10b981', '#8b5cf6', '#e11d48', '#eab308', '#64748b', '#14b8a6']

const compactRupees = (paise) => {
  const r = paise / 100
  if (r >= 100000) return `₹${+(r / 100000).toFixed(1)}L`
  if (r >= 1000) return `₹${+(r / 1000).toFixed(1)}k`
  return `₹${Math.round(r)}`
}
const shortDay = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const axis = { fontSize: 11, fill: '#64748b' }
const tipStyle = { borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12 }

export function OrdersOverTime({ data }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
        <XAxis dataKey="date" tickFormatter={shortDay} tick={axis} minTickGap={24} />
        <YAxis allowDecimals={false} tick={axis} />
        <Tooltip labelFormatter={shortDay} formatter={(v) => [v, 'Orders']} contentStyle={tipStyle} />
        <Bar isAnimationActive={false} dataKey="orders" name="Orders" fill={COLORS[1]} radius={[3, 3, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  )
}

export function RevenueOverTime({ data }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
        <XAxis dataKey="date" tickFormatter={shortDay} tick={axis} minTickGap={24} />
        <YAxis tickFormatter={compactRupees} tick={axis} width={52} />
        <Tooltip labelFormatter={shortDay} formatter={(v, n) => [formatPrice(v), n]} contentStyle={tipStyle} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Area isAnimationActive={false} type="monotone" dataKey="commission" name="Commission" stackId="r" stroke={COLORS[0]} fill={COLORS[0]} fillOpacity={0.35} />
        <Area isAnimationActive={false} type="monotone" dataKey="convenienceFee" name="Convenience fee" stackId="r" stroke={COLORS[2]} fill={COLORS[2]} fillOpacity={0.35} />
        <Area isAnimationActive={false} type="monotone" dataKey="sponsored" name="Sponsored" stackId="r" stroke={COLORS[3]} fill={COLORS[3]} fillOpacity={0.35} />
      </AreaChart>
    </ResponsiveContainer>
  )
}

export function RestaurantSales({ data }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 12, left: 8, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
        <XAxis type="number" tickFormatter={compactRupees} tick={axis} />
        <YAxis type="category" dataKey="name" tick={axis} width={96} />
        <Tooltip formatter={(v, n) => [formatPrice(v), n]} contentStyle={tipStyle} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar isAnimationActive={false} dataKey="grossFoodSales" name="Food sales" fill={COLORS[0]} radius={[0, 3, 3, 0]} />
        <Bar isAnimationActive={false} dataKey="commission" name="Commission" fill={COLORS[3]} radius={[0, 3, 3, 0]} />
      </BarChart>
    </ResponsiveContainer>
  )
}

export function PopularCategories({ data }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie isAnimationActive={false} data={data} dataKey="quantity" nameKey="name" innerRadius="45%" outerRadius="75%" paddingAngle={2}>
          {data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
        </Pie>
        <Tooltip formatter={(v, n) => [`${v} sold`, n]} contentStyle={tipStyle} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
      </PieChart>
    </ResponsiveContainer>
  )
}

export function SalesTrend({ data }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
        <XAxis dataKey="bucket" tickFormatter={shortDay} tick={axis} minTickGap={24} />
        <YAxis tickFormatter={compactRupees} tick={axis} width={52} />
        <Tooltip labelFormatter={shortDay} formatter={(v, n) => [formatPrice(v), n]} contentStyle={tipStyle} />
        <Area isAnimationActive={false} type="monotone" dataKey="grossFoodSales" name="Food sales" stroke={COLORS[0]} fill={COLORS[0]} fillOpacity={0.3} />
      </AreaChart>
    </ResponsiveContainer>
  )
}
