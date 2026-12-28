import test from 'node:test'
import assert from 'node:assert/strict'
import { formatPrice, hasPrice, tickersToTry, toMajorUnits } from '../src/lib/prices.js'
import { buildProposals, proposeHolding, proposeMortgage, symbolsToPrice } from '../src/lib/proposals.js'

const holding = { id: 'a', symbol: 'TEST.L', units: 100.5, value: 10000 }
const quote = { price: 101.23, currency: 'GBP', timestamp: '2026-12-24T16:35:00.000Z' }
const residence = {
  purchasePrice: 300000, deposit: 60000, purchaseDate: '2019-06', interestRate: 4, mortgageTerm: 25,
  mortgageBalance: 200000,
}

test('pence become pounds, and pounds and dollars are left alone', () => {
  assert.deepEqual(toMajorUnits(10123, 'GBp'), { price: 101.23, currency: 'GBP' })
  assert.deepEqual(toMajorUnits(10123, 'GBX'), { price: 101.23, currency: 'GBP' })
  assert.deepEqual(toMajorUnits(101.23, 'GBP'), { price: 101.23, currency: 'GBP' })
  assert.deepEqual(toMajorUnits(101.23, 'USD'), { price: 101.23, currency: 'USD' })
})

test('a ticker without an exchange is also tried in London', () => {
  assert.deepEqual(tickersToTry('VWRP'), ['VWRP', 'VWRP.L'])
  assert.deepEqual(tickersToTry('VWRP.L'), ['VWRP.L'])
  assert.deepEqual(tickersToTry('VUSA.AS'), ['VUSA.AS'])
})

test('a missing or zero price is not a price', () => {
  assert.equal(hasPrice({ regularMarketPrice: 101.23 }), true)
  assert.equal(hasPrice({ regularMarketPrice: 0 }), false)
  assert.equal(hasPrice({}), false)
  assert.equal(hasPrice(undefined), false)
})

test('only pounds are shown with a pound sign', () => {
  assert.equal(formatPrice(101.2, 'GBP'), '£101.20')
  assert.equal(formatPrice(101.2, 'USD'), 'USD 101.20')
})

test('a holding is units times price, to the penny', () => {
  const p = proposeHolding(holding, quote)
  assert.equal(p.status, 'calculated')
  assert.equal(p.value, 10173.62)
  assert.equal(p.largeChange, false)
})

test('a change of more than a quarter is flagged', () => {
  assert.equal(proposeHolding({ ...holding, value: 45000 }, quote).largeChange, true)
  assert.equal(proposeHolding({ ...holding, value: 0 }, quote).largeChange, false)
})

test('the last value is kept, with a reason, when it cannot be calculated', () => {
  const reason = (h, q) => {
    const p = proposeHolding(h, q)
    assert.equal(p.status, 'kept')
    assert.equal(p.value, 10000)
    return p.reason
  }
  assert.equal(reason(holding, undefined), 'no-price')
  assert.equal(reason(holding, { fallback: true }), 'no-price')
  assert.equal(reason(holding, { ...quote, price: 0 }), 'no-price')
  assert.equal(reason(holding, { ...quote, currency: 'USD' }), 'not-gbp')
  assert.equal(reason({ ...holding, units: null }, quote), 'no-units')
  assert.equal(reason({ ...holding, units: 0 }, quote), 'no-units')
  assert.equal(reason({ ...holding, symbol: null }, quote), 'no-symbol')
})

test('the mortgage follows the schedule', () => {
  const p = proposeMortgage(residence, '2026-12')
  assert.equal(p.status, 'calculated')
  assert.equal(p.paymentsMade, 90)
  assert.ok(p.value < 200000 && p.value > 180000)
})

test('the mortgage is never proposed upwards, so overpayments survive', () => {
  const p = proposeMortgage({ ...residence, mortgageBalance: 150000 }, '2026-12')
  assert.equal(p.status, 'kept')
  assert.equal(p.value, 150000)
  assert.equal(p.reason, 'below-schedule')
})

test('the mortgage is kept when the schedule details are missing', () => {
  assert.equal(proposeMortgage({ ...residence, interestRate: null }, '2026-12').reason, 'no-schedule')
})

test('each symbol is priced once, also for a fund that has no units yet', () => {
  const wealth = {
    isa: { holdings: [holding, { id: 'b', symbol: 'NOUNITS.L', units: null, value: 5 }] },
    pension: { holdings: [{ ...holding, id: 'c', units: 10 }] },
    property: { primaryResidence: residence },
  }
  assert.deepEqual(symbolsToPrice(wealth), ['TEST.L', 'NOUNITS.L'])
  const p = buildProposals(wealth, { 'TEST.L': quote }, '2026-12')
  assert.equal(p.isa.b.reason, 'no-units')
  assert.equal(p.pension.c.value, 1012.3)
})

test('units typed in the update change the value, with or without a price', () => {
  const wealth = {
    isa: { holdings: [{ ...holding, units: 100 }] }, pension: { holdings: [] }, property: { primaryResidence: residence },
  }
  assert.equal(buildProposals(wealth, { 'TEST.L': quote }, '2026-12', { a: 110 }).isa.a.value, 11135.3)
  const offline = buildProposals(wealth, {}, '2026-12', { a: 110 }).isa.a
  assert.equal(offline.reason, 'no-price')
  assert.equal(offline.value, 11000)
})
