import { Info } from 'lucide-react'

export default function SimulationBanner({ children }) {
  return (
    <div role="note" className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
      <Info size={16} className="mt-0.5 shrink-0" />
      <p>{children || 'Settlements are simulated records. Marking one as settled is a bookkeeping entry only: no money is transferred and no bank transfer has taken place.'}</p>
    </div>
  )
}
