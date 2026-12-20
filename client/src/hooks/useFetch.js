import { useCallback, useEffect, useRef, useState } from 'react'

// Loads data for `key`; reloads when the key changes or reload() is called.
// `loading` is true only until the first result for the current key arrives, so a background reload()
// keeps showing the previous data instead of flashing a spinner. Data from another key is never shown.
export default function useFetch(fetcher, key) {
  const [state, setState] = useState({ key: null, data: null, error: null })
  const [n, setN] = useState(0)
  const fnRef = useRef(fetcher)
  useEffect(() => {
    fnRef.current = fetcher
  })

  useEffect(() => {
    let active = true
    fnRef.current().then(
      (data) => active && setState({ key, data, error: null }),
      (error) => active && setState((s) => ({ key, data: s.key === key ? s.data : null, error })),
    )
    return () => {
      active = false
    }
  }, [key, n])

  const current = state.key === key
  const reload = useCallback(() => setN((x) => x + 1), [])
  return { data: current ? state.data : null, error: current ? state.error : null, loading: !current, reload }
}
