const CACHE_VERSION = 'v2'
const CACHE_TTL = 24 * 60 * 60 * 1000

function cacheKey(la, type) { return `hpi_${CACHE_VERSION}_${la}_${type}` }

function readCache(la, type) {
  try {
    const raw = localStorage.getItem(cacheKey(la, type))
    if (!raw) return null
    const { series, ts } = JSON.parse(raw)
    if (Date.now() - ts > CACHE_TTL) return null
    return series
  } catch { return null }
}

function writeCache(la, type, series) {
  try {
    localStorage.setItem(cacheKey(la, type), JSON.stringify({ series, ts: Date.now() }))
  } catch {}
}

// Returns { data: [{ month, index }], usedFallback } from the browser cache or /api/hpi.
export async function loadHpi(localAuthority, propertyType) {
  const cached = readCache(localAuthority, propertyType)
  if (cached) return cached

  const params = new URLSearchParams({ la: localAuthority, type: propertyType ?? '' })
  const res = await fetch(`/api/hpi?${params}`)
  const json = await res.json()
  if (!res.ok) throw new Error(json.error ?? 'Unknown error')

  const series = { data: json.data, usedFallback: json.usedFallback }
  writeCache(localAuthority, propertyType, series)
  return series
}
