import test from 'node:test'
import assert from 'node:assert/strict'
import { parseCsv, parseMonthLabel } from '../src/lib/historyCsv.js'

test('month formats, including the one Excel writes', () => {
  for (const s of ['Mar 2025', 'march 2025', 'Mar-25', '2025-03', '2025-03-31', '31/03/2025', '03/2025', '31 Mar 2025']) {
    assert.equal(parseMonthLabel(s), 'Mar 2025', s)
  }
  assert.equal(parseMonthLabel('Sept 2025'), 'Sep 2025')
})

test('anything else is rejected instead of guessed', () => {
  for (const s of ['', '12', '2025', 'Foo 2025', '2025-13', '25/12/25']) assert.equal(parseMonthLabel(s), null, s)
})

test('categories add up to net worth, and property equity can be negative', () => {
  const { rows } = parseCsv('date,cash,pensions,investments,property\nJan 2025,28000,"£88,000",40000,-2000')
  assert.equal(rows[0].error, null)
  assert.equal(rows[0].netWorth, 154000)
})

test('unquoted thousands commas are reported, not misread', () => {
  const { rows } = parseCsv('date,cash,pensions\nJan 2025,£30,400,£91,936')
  assert.match(rows[0].error, /More values than columns/)
})

test('columns that are not imported are listed', () => {
  const { rows, ignored } = parseCsv('Month,Cash,ISA 1,ISA 2\nJan 2025,10,20,30')
  assert.deepEqual(ignored, ['ISA 2'])
  assert.equal(rows[0].netWorth, 30)
})
