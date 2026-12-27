// Restates past amounts in the prices of a base month, using a monthly price index.
// A series is [{ month: 'YYYY-MM', index }], sorted by month, as published by the ONS.
import { MONTHS } from './months.js'

export const PRICE_INDEX = {
  name: 'CPIH',
  id: 'L522',
  page: 'https://www.ons.gov.uk/economy/inflationandpriceindices/timeseries/l522/mm23',
}

const monthKey = (month) => {
  const [y, m] = month.split('-').map(Number)
  return y * 12 + m - 1
}

// Reads the monthly values from the JSON that the ONS serves for a time series, where a
// month looks like { date: '2026 NOV', value: '144.9' }. Throws if there are none, so
// that a changed format is never mistaken for an empty series.
export function parseOnsSeries(json) {
  const series = (json?.months ?? [])
    .map(({ date, value }) => {
      const [year, name] = String(date).trim().split(/\s+/)
      const month = MONTHS.findIndex((m) => m.toUpperCase() === name?.slice(0, 3).toUpperCase())
      const index = Number(value)
      return /^\d{4}$/.test(year) && month >= 0 && index > 0
        ? { month: `${year}-${String(month + 1).padStart(2, '0')}`, index }
        : null
    })
    .filter(Boolean)
    .sort((a, b) => a.month.localeCompare(b.month))
  if (series.length < 13) throw new Error('No monthly index values in the ONS response')
  return series
}

// Growth over the latest 12 published months, as a fraction. Comparing the same month a
// year apart avoids the seasonal pattern in the index, which is not seasonally adjusted.
export function latestAnnualRate(series) {
  const last = series[series.length - 1]
  const yearBefore = series.find((d) => monthKey(d.month) === monthKey(last.month) - 12)
  return yearBefore ? last.index / yearBefore.index - 1 : 0
}

// The index in a month. Months after the last published one are estimated by carrying the
// latest 12-month rate forward. Null for a month before the series or missing from it.
export function indexIn(month, series) {
  const last = series[series.length - 1]
  const ahead = monthKey(month) - monthKey(last.month)
  if (ahead > 0) {
    return { index: last.index * (1 + latestAnnualRate(series)) ** (ahead / 12), estimated: true }
  }
  const published = series.find((d) => d.month === month)
  return published ? { index: published.index, estimated: false } : null
}

// What to multiply an amount from `month` by to express it in baseMonth prices.
export function priceFactor(month, baseMonth, series) {
  const from = indexIn(month, series)
  const to = indexIn(baseMonth, series)
  return from && to ? to.index / from.index : null
}

export function toBasePrices(amount, month, baseMonth, series) {
  const factor = priceFactor(month, baseMonth, series)
  return factor === null ? null : amount * factor
}

const AMOUNTS = ['netWorth', 'cash', 'pensions', 'investments', 'property']

// A history entry with its amounts in baseMonth prices, or null if that can't be done.
// `detail` is left out: it holds units and prices as they were.
export function entryInBasePrices(entry, month, baseMonth, series) {
  const factor = priceFactor(month, baseMonth, series)
  if (factor === null) return null
  const { detail, ...rest } = entry
  for (const key of AMOUNTS) if (rest[key] != null) rest[key] *= factor
  return rest
}
