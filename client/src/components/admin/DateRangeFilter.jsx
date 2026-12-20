const PRESETS = [
  { id: '7', label: '7 days' },
  { id: '30', label: '30 days' },
  { id: '90', label: '90 days' },
  { id: 'all', label: 'All time' },
  { id: 'custom', label: 'Custom' },
]

export default function DateRangeFilter({ value, onChange }) {
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="date-filter">
      <div role="group" aria-label="Date range" className="inline-flex overflow-hidden rounded-lg border border-slate-300 bg-white text-sm">
        {PRESETS.map((p) => (
          <button key={p.id} type="button" onClick={() => onChange({ ...value, preset: p.id })} aria-pressed={value.preset === p.id}
            className={`px-3 py-1.5 font-medium ${value.preset === p.id ? 'bg-orange-500 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
            {p.label}
          </button>
        ))}
      </div>
      {value.preset === 'custom' && (
        <>
          <input type="date" aria-label="From date" value={value.from} max={value.to || undefined} onChange={(e) => onChange({ ...value, from: e.target.value })} className="rounded-lg border border-slate-300 px-2 py-1 text-sm" />
          <span className="text-slate-400">to</span>
          <input type="date" aria-label="To date" value={value.to} min={value.from || undefined} onChange={(e) => onChange({ ...value, to: e.target.value })} className="rounded-lg border border-slate-300 px-2 py-1 text-sm" />
        </>
      )}
    </div>
  )
}
