import { Minus, Plus } from 'lucide-react'

// − qty + control. `onChange(newQty)`; going below 1 is the caller's job (usually "remove").
export default function QuantityStepper({ quantity, onChange, onRemove, disabled, max = 20, size = 'md' }) {
  const pad = size === 'sm' ? 'p-1' : 'p-1.5'
  const btn = `${pad} rounded-md text-slate-700 hover:bg-orange-100 disabled:cursor-not-allowed disabled:opacity-40`
  return (
    <div className="inline-flex items-center gap-1 rounded-lg border border-orange-300 bg-white" role="group" aria-label="Quantity">
      <button type="button" className={btn} disabled={disabled} onClick={() => (quantity <= 1 ? onRemove?.() : onChange(quantity - 1))} aria-label="Decrease quantity"><Minus size={14} /></button>
      <span className="min-w-6 text-center text-sm font-semibold tabular-nums" aria-live="polite">{quantity}</span>
      <button type="button" className={btn} disabled={disabled || quantity >= max} onClick={() => onChange(quantity + 1)} aria-label="Increase quantity"><Plus size={14} /></button>
    </div>
  )
}
