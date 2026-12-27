import test, { afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { addMonths } from '../src/lib/months.js'
import { fetchHpiSeries } from '../src/lib/landRegistry.js'

// Mocked Land Registry responses: these tests never contact the real service.
const realFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = realFetch })

const bindings = (count) => Array.from({ length: count }, (_, i) => ({
  refMonth: { value: addMonths('2024-01', i) },
  index: { value: String(100 + i) },
}))

function mockFetch(...replies) {
  const queries = []
  globalThis.fetch = async (url, options) => {
    queries.push(new URLSearchParams(options.body).get('query'))
    const reply = replies[queries.length - 1]
    return { ok: reply.ok ?? true, status: reply.status ?? 200, json: async () => ({ results: { bindings: reply.bindings } }) }
  }
  return queries
}

test('uses the flat and maisonette index for the chosen authority', async () => {
  const queries = mockFetch({ bindings: bindings(30) })
  const { data, usedFallback } = await fetchHpiSeries('Kensington and Chelsea', 'flat')
  assert.equal(queries.length, 1)
  assert.match(queries[0], /region\/kensington-and-chelsea>/)
  assert.match(queries[0], /housePriceIndexFlatMaisonette>/)
  assert.equal(usedFallback, false)
  assert.deepEqual(data[0], { month: '2024-01', index: 100 })
})

test('falls back to the all-property index when the type has under two years of data', async () => {
  const queries = mockFetch({ bindings: bindings(5) }, { bindings: bindings(30) })
  const { data, usedFallback } = await fetchHpiSeries('Wandsworth', 'flat')
  assert.match(queries[1], /housePriceIndex>/)
  assert.equal(usedFallback, true)
  assert.equal(data.length, 30)
})

test('sorts months, and drops repeats and unreadable rows', async () => {
  const rows = bindings(30)
  mockFetch({ bindings: [...rows].reverse().concat(rows[0], { refMonth: { value: '2030-01' }, index: { value: 'n/a' } }) })
  const { data } = await fetchHpiSeries('Wandsworth', 'flat')
  assert.equal(data.length, 30)
  assert.equal(data[0].month, '2024-01')
  assert.equal(data.at(-1).month, '2026-06')
})

test('a Land Registry error is raised, not treated as no data', async () => {
  mockFetch({ ok: false, status: 503 })
  await assert.rejects(fetchHpiSeries('Wandsworth', 'flat'), /503/)
})
