import test from 'node:test'
import assert from 'node:assert/strict'
import { balanceAfter, monthlyRepayment, monthsBetween, mortgageSchedule } from '../src/lib/mortgage.js'

const near = (actual, expected, tolerance = 0.01) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not within ${tolerance} of ${expected}`)

const residence = {
  purchasePrice: 300000, deposit: 60000, purchaseDate: '2019-06', interestRate: 4, mortgageTerm: 25,
}

// Pays the loan down one month at a time, independently of the closed-form formula.
function simulate(loan, ratePct, years, payments) {
  const payment = monthlyRepayment(loan, ratePct, years)
  let balance = loan
  for (let i = 0; i < payments; i++) balance = balance + balance * ratePct / 1200 - payment
  return balance
}

test('monthly repayment matches the standard figure for 100,000 at 6% over 30 years', () => {
  near(monthlyRepayment(100000, 6, 30), 599.55)
})

test('balance matches a month-by-month simulation', () => {
  for (const m of [0, 1, 9, 90, 299]) near(balanceAfter(240000, 4, 25, m), simulate(240000, 4, 25, m))
})

test('balance is zero at the end of the term and stays there', () => {
  near(balanceAfter(240000, 4, 25, 300), 0)
  near(balanceAfter(240000, 4, 25, 400), 0)
})

test('a zero rate repays in equal parts', () => {
  near(balanceAfter(120000, 0, 10, 60), 60000)
})

test('months between spans year ends and never goes negative', () => {
  assert.equal(monthsBetween('2025-11', '2026-02'), 3)
  assert.equal(monthsBetween('2026-05', '2026-02'), 0)
})

test('schedule makes no payment in the purchase month and one the month after', () => {
  assert.equal(mortgageSchedule(residence, '2019-06').outstandingBalance, 240000)
  const next = mortgageSchedule(residence, '2019-07')
  assert.equal(next.paymentsMade, 1)
  near(next.outstandingBalance, simulate(240000, 4, 25, 1))
})

test('schedule is null when details are missing', () => {
  for (const key of ['purchasePrice', 'deposit', 'purchaseDate', 'interestRate', 'mortgageTerm']) {
    assert.equal(mortgageSchedule({ ...residence, [key]: null }, '2026-12'), null)
  }
  assert.equal(mortgageSchedule({ ...residence, deposit: 300000 }, '2026-12'), null)
})
