// Some exchanges quote in a hundredth of the main currency. Yahoo Finance marks
// pence as "GBp" (other sources use "GBX"), so the check is case-sensitive.
const MINOR_UNITS = { GBp: 'GBP', GBX: 'GBP', ZAc: 'ZAR', ILA: 'ILS' }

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
