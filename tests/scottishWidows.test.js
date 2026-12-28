import test from 'node:test'
import assert from 'node:assert/strict'
import { toMajorUnits } from '../src/lib/prices.js'
import { fundSearchUrl, parseFundSearch } from '../src/lib/scottishWidows.js'

const fund = (name, amount) => ({
  Common: { Name: name },
  Price: { Price: { Amount: amount, Currency: 'GBX' }, PriceDate: '2026-12-24T00:00:00' },
})
const response = (...funds) => ({ TotalRows: funds.length, Units: JSON.stringify({ DataList: funds }) })

test('the search asks for the ISIN', () => {
  const query = JSON.parse(new URL(fundSearchUrl('GB00TEST0001')).searchParams.get('jsonString'))
  assert.equal(query.FilteringOptions.SearchText, 'GB00TEST0001')
})

test('a single match gives its price in pence and its date', () => {
  const found = parseFundSearch(response(fund('Example Fund CS8', 235.7)))
  assert.deepEqual(found, {
    name: 'Example Fund CS8',
    price: 235.7,
    currency: 'GBX',
    timestamp: '2026-12-24T00:00:00.000Z',
  })
  const pounds = toMajorUnits(found.price, found.currency)
  assert.equal(pounds.currency, 'GBP')
  assert.equal(pounds.price.toFixed(4), '2.3570')
})

test('no match, several matches or no price give nothing', () => {
  assert.equal(parseFundSearch(response()), null)
  assert.equal(parseFundSearch({ TotalRows: 0, Units: null }), null)
  assert.equal(parseFundSearch(response(fund('Example CS8', 235.7), fund('Example CS9', 240))), null)
  assert.equal(parseFundSearch(response(fund('Example CS8', null))), null)
})
