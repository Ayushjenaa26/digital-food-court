// Date-range filter state <-> backend query parameters.
export const defaultRange = { preset: '30', from: '', to: '' }

// Turns the filter state into query parameters for the backend.
export function rangeParams({ preset, from, to }) {
  if (preset === 'all') return { range: 'all' }
  // a custom range is only used once both dates are chosen; until then the last 30 days stay on screen
  if (preset === 'custom') return from && to ? { from, to } : { days: 30 }
  return { days: preset }
}

export const rangeKey = (r) => JSON.stringify(rangeParams(r))

