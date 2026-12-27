import test from 'node:test'
import assert from 'node:assert/strict'
import { addMonths } from '../src/lib/months.js'
import { buildChartData, estimatePropertyValue, withPropertyValue } from '../src/lib/propertyEstimate.js'

const residence = { purchasePrice: 300000, purchaseDate: '2025-06', estimatedValue: 350000 }

// Index rises by one point a month: 100 in Jan 2025 to 119 in Aug 2026
const hpi = Array.from({ length: 20 }, (_, i) => ({ month: addMonths('2025-01', i), index: 100 + i }))

test('the estimate scales the purchase price by the index change since purchase', () => {
  assert.deepEqual(estimatePropertyValue(residence, hpi), {
    value: Math.round(300000 * 119 / 105),
    month: '2026-08',
  })
})

test('the estimate can fall below the purchase price', () => {
  const falling = hpi.map((d, i) => ({ ...d, index: 200 - i }))
  assert.equal(estimatePropertyValue(residence, falling).value, Math.round(300000 * 181 / 195))
})

test('there is no estimate until the index passes the purchase month', () => {
  assert.equal(estimatePropertyValue({ ...residence, purchaseDate: '2026-08' }, hpi), null)
  assert.equal(estimatePropertyValue({ ...residence, purchaseDate: '2026-12' }, hpi), null)
  assert.equal(estimatePropertyValue(residence, null), null)
  assert.equal(estimatePropertyValue({ ...residence, purchasePrice: null }, hpi), null)
})

test('the chart ends on the same figure as the estimate, and projects from it', () => {
  const { chartData, stats } = buildChartData(hpi, 300000, '2025-06', null, false)
  const estimate = estimatePropertyValue(residence, hpi)
  assert.equal(stats.currentValue, estimate.value)
  assert.equal(stats.latestMonth, estimate.month)
  assert.equal(chartData[0].value, 300000)
  assert.equal(chartData.length, 15 + 12)
})

test('a custom growth rate changes the projection but not the current value', () => {
  const { chartData, stats } = buildChartData(hpi, 300000, '2025-06', 10, false)
  assert.equal(stats.currentValue, estimatePropertyValue(residence, hpi).value)
  assert.ok(Math.abs(chartData.at(-1).projection - stats.currentValue * 1.1) <= 1)
})

test('accepting an estimate records its source and month', () => {
  const updated = withPropertyValue(residence, 340000, '2026-08')
  assert.equal(updated.estimatedValue, 340000)
  assert.equal(updated.valueSource, 'land-registry')
  assert.equal(updated.valueMonth, '2026-08')
  assert.equal(updated.purchasePrice, 300000)
})

test('typing a different figure overrides an accepted estimate', () => {
  const accepted = withPropertyValue(residence, 340000, '2026-08')
  const own = withPropertyValue(accepted, 355000)
  assert.equal(own.estimatedValue, 355000)
  assert.equal(own.valueSource, 'own')
  assert.equal(own.valueMonth, null)
})

test('saving an unchanged value keeps its source', () => {
  const accepted = withPropertyValue(residence, 340000, '2026-08')
  assert.equal(withPropertyValue(accepted, 340000), accepted)
})
