import test from 'node:test'
import assert from 'node:assert/strict'
import {
  carryForward, daysLeft, editableYears, isaUse, limitsFor, mergeAllowances, pensionUse, shiftTaxYear, taxYearOf,
} from '../src/lib/allowances.js'

test('the tax year changes on 6 April', () => {
  assert.equal(taxYearOf('2027-04-05'), '2026-27')
  assert.equal(taxYearOf('2027-04-06'), '2027-28')
  assert.equal(taxYearOf('2026-12-27'), '2026-27')
  assert.equal(taxYearOf('2100-01-01'), '2099-00')
  assert.equal(shiftTaxYear('2026-27', -3), '2023-24')
})

test('days left run to 5 April, across the clock change', () => {
  assert.equal(daysLeft('2026-12-27'), 99)
  assert.equal(daysLeft('2027-04-05'), 0)
  assert.equal(daysLeft('2027-04-06'), 365)
})

test('a year not in the table uses the latest limits and says so', () => {
  assert.deepEqual(limitsFor('2026-27'), { isa: 20000, pension: 60000, confirmed: true })
  assert.equal(limitsFor('2040-41').confirmed, false)
  assert.deepEqual(editableYears('2026-27'), ['2026-27', '2025-26', '2024-25', '2023-24'])
})

test('nothing entered is not the same as nothing paid in', () => {
  assert.equal(isaUse(undefined, '2026-27'), null)
  assert.equal(pensionUse({ isa: 100 }, '2026-27'), null)
  assert.deepEqual(isaUse({ isa: 0 }, '2026-27'), { limit: 20000, used: 0, left: 20000, over: 0 })
  assert.deepEqual(isaUse({ isa: 21000 }, '2026-27'), { limit: 20000, used: 21000, left: 0, over: 1000 })
})

test('tax relief is added to payments from your bank account only', () => {
  const use = pensionUse({ pensionNet: 800, pensionGross: 5000 }, '2026-27')
  assert.equal(use.relief, 200)
  assert.equal(use.used, 6000)
  assert.equal(use.left, 54000)
})

test('a lower personal pension allowance replaces the standard one', () => {
  const use = pensionUse({ pensionGross: 12000, pensionAllowance: 10000 }, '2026-27')
  assert.equal(use.limit, 10000)
  assert.equal(use.over, 2000)
})

test('unused allowance comes from the last three years, and missing years count as nothing', () => {
  const records = {
    '2022-23': { pensionGross: 0 },
    '2024-25': { pensionGross: 10000 },
    '2025-26': { pensionGross: 20000 },
    '2026-27': { pensionGross: 1000 },
  }
  assert.deepEqual(carryForward(records, '2026-27'), { total: 90000, missing: ['2023-24'] })
  assert.deepEqual(carryForward(undefined, '2026-27').total, 0)
})

test('an earlier year over its allowance has used up the oldest unused allowance first', () => {
  const records = {
    '2023-24': { pensionGross: 50000 },
    '2024-25': { pensionGross: 40000 },
    '2025-26': { pensionGross: 75000 },
  }
  // 15,000 over in 2025-26: 10,000 from 2023-24, then 5,000 from 2024-25
  assert.equal(carryForward(records, '2026-27').total, 15000)
  assert.equal(carryForward(records, '2027-28').total, 15000)
})

test('merging keeps other fields and years, clears nulls and ignores what is not an amount', () => {
  const existing = { '2025-26': { isa: 1 }, '2026-27': { isa: 100, pensionNet: 50, updatedOn: '2026-11-01' } }
  const merged = mergeAllowances(existing, { '2026-27': { isa: 200, pensionNet: null, pensionGross: '' } }, '2026-12-27')
  assert.deepEqual(merged, { '2025-26': { isa: 1 }, '2026-27': { isa: 200, updatedOn: '2026-12-27' } })
  assert.deepEqual(mergeAllowances(existing, { '2026-27': { isa: -5 }, bad: { isa: 1 } }, '2026-12-27'), existing)
  assert.deepEqual(mergeAllowances(undefined, undefined, '2026-12-27'), {})
})
