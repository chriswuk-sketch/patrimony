import fs from 'fs'
import path from 'path'
import { PRICE_INDEX, parseOnsSeries } from './inflation.js'

const cachePath = path.join(process.cwd(), 'data', 'inflation.json')
const MAX_AGE_MS = 24 * 60 * 60 * 1000
const TIMEOUT_MS = 15000

// A missing or damaged copy is no loss: the series is downloaded again.
function readCache() {
  try {
    const cached = JSON.parse(fs.readFileSync(cachePath, 'utf8'))
    return Array.isArray(cached.series) && cached.series.length > 0 ? cached : null
  } catch {
    return null
  }
}

// The published index, downloaded at most once a day. If the ONS can't be reached, the
// last copy is returned however old it is: past months are rarely revised.
export async function readPriceIndex(now) {
  const cached = readCache()
  const age = cached ? now - new Date(cached.fetchedAt) : Infinity
  if (age >= 0 && age < MAX_AGE_MS) return { ...cached, stale: false }

  let fresh
  try {
    const res = await fetch(`${PRICE_INDEX.page}/data`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!res.ok) throw new Error(`ONS HTTP ${res.status}`)
    fresh = { fetchedAt: now.toISOString(), series: parseOnsSeries(await res.json()) }
  } catch (error) {
    if (!cached) throw error
    console.error('[Inflation] Using the saved copy:', error.message)
    return { ...cached, stale: true }
  }
  try {
    fs.writeFileSync(cachePath, JSON.stringify(fresh))
  } catch (error) {
    console.error('[Inflation] Could not save a copy:', error.message)
  }
  return { ...fresh, stale: false }
}
