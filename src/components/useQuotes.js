import { useEffect, useState } from 'react'
import { symbolsToPrice } from '@/lib/proposals'

async function fetchQuote(symbol) {
  try {
    const res = await fetch(`/api/prices?symbol=${encodeURIComponent(symbol)}`)
    return [symbol, await res.json()]
  } catch {
    return [symbol, { fallback: true }]
  }
}

// Returns null while prices are being fetched, then a quote for each symbol.
export function useQuotes(wealth) {
  const [quotes, setQuotes] = useState(null)

  useEffect(() => {
    let cancelled = false
    Promise.all(symbolsToPrice(wealth).map(fetchQuote)).then((results) => {
      if (!cancelled) setQuotes(Object.fromEntries(results))
    })
    return () => { cancelled = true }
  }, [wealth])

  return quotes
}
