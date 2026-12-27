import test from 'node:test'
import assert from 'node:assert/strict'
import { projectPension } from '../src/lib/pension.js'

const inputs = {
  currentPot: 50000, currentAge: 35, retireAge: 60, growthRate: 6, monthlyContrib: 500, contribGrowthRate: 3,
}

// Pays in at the middle of every month and compounds monthly, independently of the yearly formula.
function simulate({ currentPot, currentAge, retireAge, growthRate, monthlyContrib, contribGrowthRate }) {
  const monthly = Math.pow(1 + growthRate / 100, 1 / 12)
  let pot = currentPot
  for (let m = 0; m < (retireAge - currentAge) * 12; m++) {
    const paid = monthlyContrib * Math.pow(1 + contribGrowthRate / 100, Math.floor(m / 12))
    pot = pot * monthly + paid * Math.sqrt(monthly)
  }
  return pot
}

test('the projection is within 0.1% of a month-by-month simulation', () => {
  const data = projectPension(inputs)
  assert.equal(data.length, 26)
  assert.equal(data[0].value, 50000)
  const expected = simulate(inputs)
  assert.ok(Math.abs(data.at(-1).value - expected) / expected < 0.001, `${data.at(-1).value} vs ${expected}`)
})

test('without contributions the pot only compounds, and today\'s money removes 2% a year', () => {
  const last = projectPension({ ...inputs, monthlyContrib: 0 }).at(-1)
  assert.equal(last.value, Math.round(50000 * 1.06 ** 25))
  assert.equal(last.realValue, Math.round((50000 * 1.06 ** 25) / 1.02 ** 25))
})
