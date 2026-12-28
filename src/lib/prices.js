// Some exchanges quote in a hundredth of the main currency. Yahoo Finance marks
// pence as "GBp" (other sources use "GBX"), so the check is case-sensitive.
const MINOR_UNITS = { GBp: 'GBP', GBX: 'GBP', ZAc: 'ZAR', ILA: 'ILS' }

// Yahoo Finance marks London listings with ".L", but brokers and fund pages show the
// ticker without it. A ticker with no exchange is tried as typed, then in London.
export function tickersToTry(ticker) {
  return /^[A-Z0-9]+$/i.test(ticker) ? [ticker, `${ticker}.L`] : [ticker]
}

// Yahoo Finance lists some tickers without a price and gives 0 for them.
export function hasPrice(meta) {
  return Number.isFinite(meta?.regularMarketPrice) && meta.regularMarketPrice > 0
}

export function toMajorUnits(price, currency) {
  const major = MINOR_UNITS[currency]
  return major ? { price: price / 100, currency: major } : { price, currency }
}

export function formatPrice(price, currency) {
  if (price == null) return '—'
  const amount = price.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
  if (currency === 'GBP') return `£${amount}`
  return currency ? `${currency} ${amount}` : `${amount} (currency unknown)`
}
