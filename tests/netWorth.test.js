import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { previousEntry, summariseWealth, wealthBreakdown, wealthMonth } from '../src/lib/netWorth.js'

const example = () => {
  const wealth = JSON.parse(readFileSync(new URL('../data/wealth.example.json', import.meta.url), 'utf8'))
  delete wealth.property.primaryResidence.ownership
  return wealth
}

test('net worth is all assets minus the mortgage', () => {
  assert.deepEqual(summariseWealth(example()), {
    cash: 28000,
    isa: 45000,
    pension: 50000,
    share: 1,
    homeValue: 350000,
    mortgage: 200000,
    mortgageEstimated: false,
    propertyEquity: 150000,
    accessible: 73000,
    lockedUp: 200000,
    netWorth: 273000,
  })
})

test('a change in the property value moves net worth by the same amount', () => {
  const wealth = example()
  wealth.property.primaryResidence.estimatedValue += 12345
  assert.equal(summariseWealth(wealth).netWorth, 273000 + 12345)
})

test('blank values count as zero instead of joining as text', () => {
  const wealth = example()
  wealth.cash.accounts[0].value = ''
  wealth.property.primaryResidence.estimatedValue = ''
  assert.equal(summariseWealth(wealth).netWorth, 273000 - 25000 - 350000)
})

test('a home worth less than its mortgage reduces net worth', () => {
  const wealth = example()
  wealth.property.primaryResidence.estimatedValue = 180000
  assert.equal(summariseWealth(wealth).propertyEquity, -20000)
  assert.equal(summariseWealth(wealth).netWorth, 103000)
})

test('only your share of the home equity counts', () => {
  const wealth = example()
  wealth.property.primaryResidence.ownership = { myDeposit: 20000 }
  // 40,000 of the 240,000 loan is repaid: (20 + 40) / (60 + 40)
  const s = summariseWealth(wealth)
  assert.equal(s.share, 0.6)
  assert.equal(s.propertyEquity, 90000)
  assert.equal(s.netWorth, 28000 + 45000 + 50000 + 90000)
  assert.equal(s.accessible + s.lockedUp, s.netWorth)
})

test('changes are measured from the last month before the saved figures', () => {
  const history = [{ month: 'Oct 2026', netWorth: 90 }, { month: 'Nov 2026', netWorth: 100 }, { month: 'Dec 2026', netWorth: 105 }]
  assert.equal(previousEntry(history, '2026-12').month, 'Nov 2026')
  // Opened in January before the January update: still December against November
  assert.equal(wealthMonth({ lastUpdated: '2026-12-27' }), '2026-12')
  assert.equal(previousEntry(history, '2026-10'), null)
  assert.equal(previousEntry([], '2026-12'), null)
})

test('a mortgage balance that was never entered is not read as paid off', () => {
  const wealth = example()
  const residence = wealth.property.primaryResidence
  residence.ownership = { myDeposit: 20000 }
  wealth.lastUpdated = '2019-06-30' // the month of purchase: nothing repaid yet
  for (const missing of [0, '', null, undefined]) {
    residence.mortgageBalance = missing
    wealth.liabilities.mortgage.balance = missing
    const s = summariseWealth(wealth)
    assert.ok(Math.abs(s.mortgage - 240000) < 1e-6)
    assert.equal(s.mortgageEstimated, true)
    assert.ok(Math.abs(s.share - 1 / 3) < 1e-9)
  }
  residence.interestRate = null // no schedule: the whole loan still counts
  assert.equal(summariseWealth(wealth).mortgage, 240000)
  residence.mortgageBalance = 210000 // saved in one of the two places only
  assert.equal(summariseWealth(wealth).mortgage, 210000)
})

test('a home without a mortgage, or past the end of its term, owes nothing', () => {
  const wealth = example()
  const residence = wealth.property.primaryResidence
  residence.mortgageBalance = wealth.liabilities.mortgage.balance = 0
  wealth.lastUpdated = '2050-01-01'
  assert.equal(summariseWealth(wealth).mortgage, 0)
  residence.deposit = null
  assert.equal(summariseWealth(wealth).mortgage, 0)
})

test('the breakdown puts investments and pensions together and adds up to net worth', () => {
  const summary = summariseWealth(example())
  const parts = wealthBreakdown(summary)
  assert.deepEqual(parts.map((p) => [p.name, p.value]), [
    ['Cash', 28000], ['Housing', 150000], ['Equities', 95000],
  ])
  assert.equal(parts.reduce((s, p) => s + p.value, 0), summary.netWorth)
  assert.ok(Math.abs(parts.reduce((s, p) => s + p.part, 0) - 1) < 1e-9)
})

test('the breakdown leaves out empty and negative parts', () => {
  const parts = wealthBreakdown({ cash: 0, isa: 100, pension: 0, propertyEquity: -50 })
  assert.deepEqual(parts, [{ key: 'equities', name: 'Equities', value: 100, part: 1 }])
})
