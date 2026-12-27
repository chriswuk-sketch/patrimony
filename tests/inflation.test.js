import test from 'node:test'
import assert from 'node:assert/strict'
import { entryInBasePrices, indexIn, latestAnnualRate, parseOnsSeries, toBasePrices } from '../src/lib/inflation.js'
import { withInflation } from '../src/lib/changes.js'
import { addMonths, monthLabelToSortKey, sortKeyToMonth } from '../src/lib/months.js'

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`)

// Made-up index: 100 in Nov 2024, up by exactly 1 a month, so 112 in Nov 2025
const series = Array.from({ length: 13 }, (_, i) => ({ month: addMonths('2024-11', i), index: 100 + i }))

test('the ONS format is read, whatever its order, and blank values are skipped', () => {
  const months = series.map(({ month, index }) => {
    const name = new Date(`${month}-01`).toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' }).slice(0, 3)
    return { date: `${month.slice(0, 4)} ${name.toUpperCase()}`, value: String(index) }
  })
  assert.deepEqual(parseOnsSeries({ months: [...months].reverse() }), series)
  assert.deepEqual(parseOnsSeries({ months: [...months, { date: '2025 DEC', value: '' }] }), series)
  assert.throws(() => parseOnsSeries({}))
})

test('an amount is restated with the ratio of the two index values', () => {
  near(toBasePrices(1000, '2024-11', '2025-11', series), 1120)
  near(toBasePrices(1000, '2025-11', '2025-11', series), 1000)
  near(toBasePrices(1120, '2025-11', '2024-11', series), 1000)
})

test('unpublished months carry the latest 12-month rate forward', () => {
  near(latestAnnualRate(series), 0.12)
  assert.equal(indexIn('2025-11', series).estimated, false)
  const later = indexIn('2026-11', series)
  assert.equal(later.estimated, true)
  near(later.index, 112 * 1.12)
  near(indexIn('2025-12', series).index, 112 * 1.12 ** (1 / 12))
})

test('the latest month is unchanged even when its index is an estimate', () => {
  near(toBasePrices(500, '2026-01', '2026-01', series), 500)
})

test('a month before the series cannot be restated', () => {
  assert.equal(toBasePrices(1000, '2024-10', '2025-11', series), null)
  assert.equal(entryInBasePrices({ netWorth: 1 }, '2024-10', '2025-11', series), null)
})

test('all amounts of a history entry are scaled, the share is not, and the original is untouched', () => {
  const entry = { month: 'Nov 2024', netWorth: 300, cash: 100, property: 200, share: 0.5, detail: {} }
  const real = entryInBasePrices(entry, '2024-11', '2025-11', series)
  near(real.netWorth, 336)
  near(real.cash + real.property, real.netWorth)
  assert.equal(real.share, 0.5)
  assert.equal('pensions' in real, false)
  assert.equal(entry.netWorth, 300)
})

test('the inflation row makes the causes add up to the real change', () => {
  const rows = withInflation([{ key: 'cash', label: '', amount: 50 }], 1000, 1010)
  assert.equal(rows.reduce((s, r) => s + r.amount, 0), 1050 - 1010)
  assert.equal(withInflation(null, 1000, 1010), null)
})

test('sort keys convert back to months', () => {
  assert.equal(sortKeyToMonth(monthLabelToSortKey('Jan 2025')), '2025-01')
  assert.equal(sortKeyToMonth(monthLabelToSortKey('Dec 2024')), '2024-12')
})
