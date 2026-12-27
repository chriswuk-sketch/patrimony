import test from 'node:test'
import assert from 'node:assert/strict'
import { hasOwnership, ownershipShare } from '../src/lib/ownership.js'
import { entriesWithoutShare, settleShares, withShares } from '../src/lib/historyShare.js'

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

// Bought in Jan 2020, now Jan 2022 and unchanged in value
const wealthWith = (residence) => ({
  lastUpdated: '2022-01-15',
  cash: { accounts: [] }, isa: { holdings: [] }, pension: { holdings: [] },
  property: { primaryResidence: { estimatedValue: 200000, mortgageBalance: 111000, ...home, ...residence } },
  liabilities: { mortgage: { balance: 111000 } },
})
const wealth = wealthWith()
const entry = (month, property, more) => ({ month, netWorth: 10000 + property, cash: 10000, property, ...more })
const one = (e, w = wealth) => withShares([e], w)[0]

test('an earlier month that counts the whole home is brought to your share', () => {
  const e = one(entry('Jan 2020', 80000))
  assert.equal(e.share, 0.25)
  assert.equal(e.property, 20000)
  assert.equal(e.netWorth, 30000)
  assert.equal(one(entry('Jan 2020', 84000)).property, 21000)
})

test('an earlier month that already counts your share keeps its figures', () => {
  const e = one(entry('Jan 2020', 20500))
  assert.equal(e.property, 20500)
  assert.equal(e.netWorth, 30500)
  assert.equal(e.share, 0.25)
})

test('a month the app saved without a mortgage balance is corrected', () => {
  assert.equal(one(entry('Jan 2020', 200000, { recordedOn: '2020-01-31' })).property, 20000)
  const detail = { homeValue: 200000, mortgage: 0, holdings: {} }
  const e = one(entry('Jan 2020', 200000, { recordedOn: '2020-01-31', detail }))
  assert.equal(e.property, 20000)
  assert.equal(e.detail.mortgage, 120000)
  assert.equal(detail.mortgage, 0, 'the saved entry is not changed')
})

test('months before the purchase, without a home figure or already settled are left alone', () => {
  const same = [
    entry('Jan 2018', 80000), entry('Dec 2019', 50000), entry('Feb 2020', 0),
    { month: 'Mar 2020', netWorth: 90000 }, entry('Apr 2020', 80000, { share: 0.3 }),
  ]
  assert.deepEqual(withShares(same, wealth), same)
  assert.equal(entriesWithoutShare(same, home).length, 0)
  const noOwnership = wealthWith({ ownership: null })
  assert.deepEqual(withShares([entry('Jan 2020', 80000)], noOwnership), [entry('Jan 2020', 80000)])
})

test('a purchase date entered slightly late still catches the first month', () => {
  assert.equal(one(entry('Dec 2019', 80000)).property, 20000)
})

test('only a month that matches neither is asked about, and the answer sticks', () => {
  const history = [entry('Jan 2020', 80000), entry('Feb 2020', 45000)]
  const open = entriesWithoutShare(withShares(history, wealth), home)
  assert.deepEqual(open.map((d) => d.month), ['Feb 2020'])
  for (const [choice, check] of [['keep', (p) => p === 45000], ['apply', (p) => p > 11000 && p < 12000]]) {
    const settled = settleShares(history, wealth, choice)
    assert.deepEqual(settled[0], history[0], 'other months are saved as they were')
    assert.ok(check(settled[1].property))
    assert.equal(entriesWithoutShare(withShares(settled, wealth), home).length, 0)
  }
})

test('with a large share the two are too close to tell apart, so it asks', () => {
  const mostlyMine = wealthWith({ ownership: { myDeposit: 75000 } })
  const h = withShares([entry('Jan 2020', 78000)], mostlyMine)
  assert.equal(entriesWithoutShare(h, mostlyMine.property.primaryResidence).length, 1)
})
