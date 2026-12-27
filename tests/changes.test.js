import test from 'node:test'
import assert from 'node:assert/strict'
import { changeByCategory, changeByCause } from '../src/lib/changes.js'
import { buildSnapshot } from '../src/lib/snapshot.js'
import { keyToLabel, monthTicks } from '../src/lib/timeAxis.js'
import { ageNow } from '../src/lib/pension.js'

const wealth = ({ cash = 1000, units = 100, price = 10, home = 200000, mortgage = 120000, ownership = { myDeposit: 20000 }, extra = [] } = {}) => ({
  cash: { accounts: [{ id: 'c', value: cash }] },
  isa: { holdings: [{ id: 'i', units, value: units * price }, ...extra] },
  pension: { holdings: [] },
  property: { primaryResidence: { purchasePrice: 200000, deposit: 80000, estimatedValue: home, ownership } },
  liabilities: { mortgage: { balance: mortgage } },
})
const causes = (a, b) => {
  const previous = buildSnapshot(wealth(a), '2026-11')
  const current = buildSnapshot(wealth(b), '2026-12')
  const rows = changeByCause(previous, current)
  const sum = (list) => list.reduce((s, r) => s + r.amount, 0)
  const total = current.netWorth - previous.netWorth
  assert.ok(Math.abs(sum(rows) - total) < 1, 'causes add up to the total')
  assert.ok(Math.abs(sum(changeByCategory(previous, current)) - total) < 1e-6, 'categories add up to the total')
  return Object.fromEntries(rows.map((r) => [r.key, Math.round(r.amount)]))
}

test('contributions and market movement are separated', () => {
  assert.deepEqual(causes({}, { units: 110 }), { paidIn: 100 })
  assert.deepEqual(causes({}, { price: 12 }), { market: 200 })
  assert.deepEqual(causes({}, { units: 110, price: 12 }), { paidIn: 110, market: 210 })
})

test('mortgage capital repaid counts in full when prices are flat', () => {
  assert.deepEqual(causes({}, { mortgage: 119000 }), { mortgage: 1000 })
})

test('a price change counts at your share, and repaying earns a larger share of earlier gains', () => {
  assert.deepEqual(causes({}, { home: 210000 }), { homePrice: 2500 })
  const r = causes({ home: 300000 }, { home: 300000, mortgage: 80000 })
  assert.deepEqual(r, { mortgage: 40000, share: 25000 })
})

test('without ownership details the whole home counts', () => {
  const whole = { ownership: null }
  assert.deepEqual(causes(whole, { ...whole, home: 210000, mortgage: 119000 }), { homePrice: 10000, mortgage: 1000 })
})

test('a new holding is money paid in, and one without units is not split', () => {
  const other = [{ id: 'x', units: null, value: 500 }]
  assert.deepEqual(causes({}, { extra: other }), { paidIn: 500 })
  assert.deepEqual(causes({ extra: other }, { extra: [{ id: 'x', units: null, value: 700 }] }), { unsplit: 200 })
})

test('months without details, or with only a total, are not explained', () => {
  const current = buildSnapshot(wealth(), '2026-12')
  assert.equal(changeByCause({ cash: 1, netWorth: 1 }, current), null)
  assert.equal(changeByCategory({ netWorth: 1 }, current), null)
})

test('the axis has evenly spaced months, however many there are', () => {
  const jan2024 = 2024 * 12
  assert.equal(keyToLabel(jan2024), 'Jan 2024')
  assert.deepEqual(monthTicks(jan2024, jan2024 + 35).map(keyToLabel), ['Jan 2024', 'Jul 2024', 'Jan 2025', 'Jul 2025', 'Jan 2026', 'Jul 2026'])
  assert.deepEqual(monthTicks(jan2024, jan2024), [jan2024])
  assert.ok(monthTicks(jan2024, jan2024 + 400).length <= 8)
})

test('the saved pension age goes up a year after it was set', () => {
  const saved = { currentAge: 40, ageSetOn: '2026-06-15' }
  assert.equal(ageNow(saved, new Date(2026, 11, 1)), 40)
  assert.equal(ageNow(saved, new Date(2027, 5, 14)), 40)
  assert.equal(ageNow(saved, new Date(2027, 5, 15)), 41)
  assert.equal(ageNow({}, new Date()), null)
})
