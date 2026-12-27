import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { changeSincePrevious, summariseWealth } from '../src/lib/netWorth.js'

const example = () =>
  JSON.parse(readFileSync(new URL('../data/wealth.example.json', import.meta.url), 'utf8'))

test('net worth is all assets minus the mortgage', () => {
  assert.deepEqual(summariseWealth(example()), {
    cash: 28000,
    isa: 45000,
    pension: 50000,
    propertyEquity: 150000,
    totalAssets: 473000,
    totalLiabilities: 200000,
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

test('the change is measured from the last month before this one, whether or not this month is saved', () => {
  const now = new Date(2026, 11, 27)
  const history = [{ month: 'Oct 2026', netWorth: 90 }, { month: 'Nov 2026', netWorth: 100 }]
  const expected = { change: 10, pct: 10, since: 'Nov 2026' }
  assert.deepEqual(changeSincePrevious(110, history, now), expected)
  assert.deepEqual(changeSincePrevious(110, [...history, { month: 'Dec 2026', netWorth: 105 }], now), expected)
  assert.equal(changeSincePrevious(110, [{ month: 'Dec 2026', netWorth: 105 }], now), null)
  assert.equal(changeSincePrevious(110, [], now), null)
})
