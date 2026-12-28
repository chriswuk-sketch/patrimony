import { NextResponse } from 'next/server'
import { hasPrice, tickersToTry, toMajorUnits } from '@/lib/prices'
import { fundSearchUrl, parseFundSearch } from '@/lib/scottishWidows'

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
}

const TIMEOUT_MS = 10000

// ISINs are always 12 chars: 2-letter country code + 9 alphanumeric + 1 numeric check digit
const ISIN_RE = /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/i

async function resolveIsinToTicker(isin) {
  const searchUrl = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(isin)}&quotesCount=5&newsCount=0`
  const res = await fetch(searchUrl, { headers: HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS) })
  if (!res.ok) return null
  const data = await res.json()
  const quotes = data?.quotes ?? []
  // One ISIN can be listed on several exchanges: prefer London, which usually trades in pounds or pence
  const match = quotes.find((q) => q.symbol?.endsWith('.L')) ?? quotes.find((q) => q.symbol)
  return match?.symbol ?? null
}

// Returns null when Yahoo Finance has no price for the ticker, and throws when it can't be reached.
async function fetchChartPrice(ticker) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=1d`
  const res = await fetch(url, {
    headers: HEADERS,
    signal: AbortSignal.timeout(TIMEOUT_MS),
    // Next's revalidate serves the old response first, so a monthly visit would get last month's price
    cache: 'no-store',
  })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`Yahoo Finance returned ${res.status}`)
  const data = await res.json()
  const meta = data?.chart?.result?.[0]?.meta
  return hasPrice(meta) ? meta : null
}

async function findPrice(tickers) {
  for (const ticker of tickers) {
    const meta = await fetchChartPrice(ticker)
    if (meta) return { ticker, meta }
  }
  throw new Error('No price returned')
}

async function fetchScottishWidowsFund(isin) {
  const res = await fetch(fundSearchUrl(isin), {
    headers: HEADERS,
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: 'no-store',
  })
  if (!res.ok) throw new Error(`Scottish Widows returned ${res.status}`)
  return parseFundSearch(await res.json())
}

export async function GET(request) {
  const { searchParams } = new URL(request.url)
  const symbol = searchParams.get('symbol')?.trim() || 'VWRP.L'

  try {
    let tickers = tickersToTry(symbol)

    // If input looks like an ISIN, resolve it to a Yahoo Finance ticker first
    if (ISIN_RE.test(symbol)) {
      const resolved = await resolveIsinToTicker(symbol)
      if (!resolved) {
        const fund = await fetchScottishWidowsFund(symbol)
        if (!fund) throw new Error('No price returned')
        return NextResponse.json({
          symbol,
          resolvedSymbol: null,
          fundName: fund.name,           // shown by Test price, as similar funds have similar names
          ...toMajorUnits(fund.price, fund.currency),
          timestamp: fund.timestamp,
          shortName: fund.name,
        })
      }
      tickers = [resolved]
    }

    const { ticker, meta } = await findPrice(tickers)
    const { price, currency } = toMajorUnits(meta.regularMarketPrice, meta.currency)

    const timestamp = meta.regularMarketTime
      ? new Date(meta.regularMarketTime * 1000).toISOString()
      : new Date().toISOString()

    return NextResponse.json({
      symbol,                          // original input (ISIN or ticker)
      resolvedSymbol: ticker === symbol ? null : ticker, // Yahoo ticker used, when it differs from the input
      price,                           // in whole currency units: pence are already converted to pounds
      currency,
      timestamp,
      shortName: meta.shortName || ticker,
    })
  } catch {
    return NextResponse.json(
      { error: 'Failed to fetch price', symbol, fallback: true },
      { status: 200 }
    )
  }
}
