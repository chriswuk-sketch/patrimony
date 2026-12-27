import { useCallback, useEffect, useState } from 'react'

const STORAGE_KEY = 'patrimony-price-basis'

// The app-wide choice between 'nominal' and 'real' (inflation-adjusted), remembered in the
// browser, and the price index, which is loaded the first time it is needed.
export function usePriceBasis() {
  const [priceBasis, setBasis] = useState('nominal')
  const [inflation, setInflation] = useState({ status: 'idle', series: null })

  const load = useCallback(async () => {
    setInflation({ status: 'loading', series: null })
    try {
      const res = await fetch('/api/inflation')
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setInflation({ status: 'ready', series: data.series, stale: data.stale, fetchedAt: data.fetchedAt })
    } catch {
      setInflation({ status: 'failed', series: null })
    }
  }, [])

  const setPriceBasis = useCallback((basis) => {
    setBasis(basis)
    try {
      localStorage.setItem(STORAGE_KEY, basis)
    } catch {
      // Not remembered, but it works until the page is closed
    }
    if (basis === 'real') load()
  }, [load])

  useEffect(() => {
    let saved = null
    try {
      saved = localStorage.getItem(STORAGE_KEY)
    } catch {
      // Storage is off: start with nominal
    }
    if (saved === 'real') {
      setBasis('real')
      load()
    }
  }, [load])

  return { priceBasis, setPriceBasis, inflation }
}
