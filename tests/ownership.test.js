import test from 'node:test'
import assert from 'node:assert/strict'
import { hasOwnership, ownershipShare, scheduledShare } from '../src/lib/ownership.js'
import { entriesWithoutShare, settleShares } from '../src/lib/historyShare.js'

// Made-up figures: 200,000 home, deposits of 20,000 and 60,000, loan of 120,000
const home = {
  purchasePrice: 200000, deposit: 80000, purchaseDate: '2020-01', interestRate: 4, mortgageTerm: 20,
  ownership: { myDeposit: 20000 },
}

test('the share follows the money paid in, with all capital repaid counted as yours', () => {
  assert.equal(ownershipShare(home, 120000), 0.25)
  assert.equal(ownershipShare(home, 80000), 0.5)
  assert.equal(ownershipShare(home, 0), 0.7)
})

test('without price changes, your part is exactly what you paid in', () => {
  for (const balance of [120000, 90000, 30000, 0]) {
    assert.ok(Math.abs(ownershipShare(home, balance) * (200000 - balance) - (20000 + 120000 - balance)) < 1e-6)
  }
})

test('a balance outside the loan does not push the share past its limits', () => {
  assert.equal(ownershipShare(home, 130000), 0.25)
  assert.equal(ownershipShare(home, -5), 0.7)
})

test('the whole home is yours without complete ownership details', () => {
  for (const change of [{ ownership: null }, { ownership: { myDeposit: 90000 } }, { deposit: null }, { purchasePrice: 0 }]) {
    assert.equal(hasOwnership({ ...home, ...change }), false)
    assert.equal(ownershipShare({ ...home, ...change }, 50000), 1)
  }
  assert.equal(hasOwnership(undefined), false)
})

test('past months use the repayment schedule', () => {
  assert.equal(scheduledShare(home, '2020-01'), 0.25)
  assert.ok(Math.abs(scheduledShare(home, '2040-01') - 0.7) < 1e-9)
})

test('earlier months are scaled once, and only when asked', () => {
  const history = [
    { month: 'Jan 2020', netWorth: 100000, cash: 20000, property: 80000 },
    { month: 'Feb 2020', netWorth: 101000 },
    { month: 'Mar 2020', netWorth: 50000, cash: 20000, property: 30000, share: 0.3 },
  ]
  assert.equal(entriesWithoutShare(history, home).length, 2)
  assert.equal(entriesWithoutShare(history, { ...home, ownership: null }).length, 0)
  const applied = settleShares(history, home, 'apply')
  assert.deepEqual(applied[0], { month: 'Jan 2020', netWorth: 40000, cash: 20000, property: 20000, share: 0.25 })
  assert.equal(applied[1].netWorth, 101000)
  assert.deepEqual(applied[2], history[2])
  assert.equal(entriesWithoutShare(applied, home).length, 0)
  assert.equal(settleShares(history, home, 'keep')[0].property, 80000)
})
