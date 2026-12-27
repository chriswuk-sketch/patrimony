import { useEffect, useState } from 'react'
import { buildProposals, symbolsToPrice } from '@/lib/proposals'

async function fetchQuote(symbol) {
  try {
    const res = await fetch(`/api/prices?symbol=${encodeURIComponent(symbol)}`)
    return [symbol, await res.json()]
  } catch {
    return [symbol, { fallback: true }]
  }
}

function currentMonth() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

// Returns null while prices are being fetched, then the proposed value of each
// ISA and pension holding and of the mortgage.
export function useMonthlyProposals(wealth) {
  const [proposals, setProposals] = useState(null)

  useEffect(() => {
    if (!wealth) return
    let cancelled = false
    Promise.all(symbolsToPrice(wealth).map(fetchQuote)).then((quotes) => {
      if (!cancelled) setProposals(buildProposals(wealth, Object.fromEntries(quotes), currentMonth()))
    })
    return () => { cancelled = true }
  }, [wealth])

  return proposals
}
