// Standard Indian veg / non-veg indicator.
export default function VegMark({ veg }) {
  const c = veg ? 'border-green-600' : 'border-red-600'
  const d = veg ? 'bg-green-600' : 'bg-red-600'
  return (
    <span title={veg ? 'Vegetarian' : 'Non-vegetarian'} aria-label={veg ? 'Vegetarian' : 'Non-vegetarian'} className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border-2 ${c}`}>
      <span className={`h-2 w-2 rounded-full ${d}`} />
    </span>
  )
}
