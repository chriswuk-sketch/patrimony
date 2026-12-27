import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { projectPension } from '../src/lib/pension.js'
import { balanceAfter } from '../src/lib/mortgage.js'
import { summariseWealth } from '../src/lib/netWorth.js'
import { explainProjection, mortgagePlan, projectWealth, projectionSettings } from '../src/lib/projection.js'

const now = new Date(2025, 0, 15)
const example = () => JSON.parse(fs.readFileSync(new URL('../data/wealth.example.json', import.meta.url)))
const near = (a, b, tolerance = 0.01) => assert.ok(Math.abs(a - b) <= tolerance, `${a} vs ${b}`)

// Made-up figures: 67 of 300 payments made, and the balance is exactly on schedule
function onSchedule(change = {}) {
  const wealth = example()
  const balance = balanceAfter(240000, 4, 25, 67)
  wealth.property.primaryResidence.mortgageBalance = balance
  wealth.liabilities.mortgage.balance = balance
  return { ...wealth, ...change }
}

test('the first point is today\'s net worth in every scenario', () => {
  const wealth = example()
  const settings = projectionSettings(wealth, now)
  for (const scenario of ['low', 'central', 'high']) {
    const [first] = projectWealth(wealth, settings, scenario)
    near(first.netWorth, summariseWealth(wealth).netWorth)
    assert.equal(first.month, '2025-01')
    assert.equal(first.deflator, 1)
  }
})

test('the pension matches the Pension tab', () => {
  const projection = { currentAge: 40, ageSetOn: '2025-01-01', retireAge: 62, growthRate: 5, monthlyContrib: 700, contribGrowthRate: 2 }
  const wealth = example()
  wealth.pension.projection = projection
  const settings = projectionSettings(wealth, now)
  assert.equal(settings.years, 22)
  const tab = projectPension({ ...projection, currentPot: 50000 })
  projectWealth(wealth, settings, 'central').forEach((point, i) => {
    assert.equal(Math.round(point.pension), tab[i].value)
    assert.equal(Math.round(point.pension * point.deflator), tab[i].realValue)
  })
})

test('the mortgage follows its schedule and stays at zero once it is repaid', () => {
  const wealth = onSchedule({ projection: { years: 25 } })
  const points = projectWealth(wealth, projectionSettings(wealth, now), 'central')
  near(points[10].mortgage, balanceAfter(240000, 4, 25, 67 + 120))
  assert.equal(mortgagePlan(wealth).paidOffAfter, 300 - 67)
  assert.equal(points[20].mortgage, 0)
  assert.equal(points[25].mortgage, 0)
  near(points[25].share, (20000 + 240000) / 300000)
})

test('an overpaid mortgage ends early, and one behind schedule is still repaid by the end of the term', () => {
  const ahead = onSchedule()
  ahead.liabilities.mortgage.balance -= 50000
  assert.ok(mortgagePlan(ahead).paidOffAfter < 233)
  const behind = onSchedule()
  behind.liabilities.mortgage.balance += 10000
  assert.equal(mortgagePlan(behind).paidOffAfter, 233)
})

test('without mortgage details the balance stays as it is', () => {
  const wealth = example()
  wealth.property.primaryResidence.interestRate = null
  const points = projectWealth(wealth, projectionSettings(wealth, now), 'central')
  assert.equal(mortgagePlan(wealth).known, false)
  assert.equal(points.at(-1).mortgage, 200000)
})

test('low and high keep their distance from central until they are edited', () => {
  const wealth = example()
  wealth.pension.projection = { growthRate: 7 }
  wealth.projection = { scenarios: { central: { property: 3, isa: 0 }, low: { cash: 0.5 } } }
  const { low, central, high } = projectionSettings(wealth, now).scenarios
  assert.deepEqual(central, { inflation: 2, cash: 3, isa: 0, pension: 7, property: 3 })
  assert.deepEqual(low, { inflation: 2, cash: 0.5, isa: -3, pension: 4, property: 1 })
  assert.deepEqual(high, { inflation: 2, cash: 4, isa: 3, pension: 10, property: 5 })
})

test('the projection never runs past retirement', () => {
  const wealth = example()
  wealth.projection = { years: 35 }
  assert.equal(projectionSettings(wealth, now).years, 35)
  wealth.pension.projection = { currentAge: 50, retireAge: 60, ageSetOn: '2023-01-01' }
  assert.equal(projectionSettings(wealth, now).years, 8)
})

test('today, paid in and growth add up to the final figure, and no growth means no growth', () => {
  const wealth = onSchedule({
    projection: {
      years: 10, monthlyCash: 100, monthlyIsa: 200,
      scenarios: { central: { inflation: 0, cash: 0, isa: 0, property: 0 } },
    },
  })
  wealth.pension.projection = { growthRate: 0, monthlyContrib: 300, contribGrowthRate: 0 }
  // The home is worth what was paid for it, so equity is exactly the money paid in
  wealth.property.primaryResidence.estimatedValue = 300000
  const points = projectWealth(wealth, projectionSettings(wealth, now), 'central')
  const { rows, total } = explainProjection(points, true)
  for (const row of rows) near(row.growth, 0)
  near(total.end, points.at(-1).netWorth)
  near(total.paidIn, 600 * 120 + points[0].mortgage - points[10].mortgage)
})

test('with every rate at inflation, constant real contributions show no real growth', () => {
  const wealth = example()
  wealth.projection = {
    years: 20, monthlyCash: 100, monthlyIsa: 200,
    scenarios: { central: { inflation: 3, cash: 3, isa: 3 } },
  }
  wealth.pension.projection = { growthRate: 3, monthlyContrib: 300, contribGrowthRate: 3 }
  const { rows } = explainProjection(projectWealth(wealth, projectionSettings(wealth, now), 'central'), true)
  for (const row of rows.filter((r) => r.kind !== 'property')) near(row.growth, 0)
})
