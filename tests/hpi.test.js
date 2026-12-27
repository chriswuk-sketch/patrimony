import test from 'node:test'
import assert from 'node:assert/strict'
import { loadHpi } from '../src/lib/hpi.js'

test('simultaneous loads share one request, and a failure can be retried', async (t) => {
  let calls = 0
  let ok = false
  t.mock.method(globalThis, 'fetch', async () => {
    calls++
    return { ok, json: async () => (ok ? { data: [], usedFallback: false } : { error: 'busy' }) }
  })
  const both = await Promise.allSettled([loadHpi('Wandsworth', 'flat'), loadHpi('Wandsworth', 'flat')])
  assert.deepEqual(both.map((r) => r.status), ['rejected', 'rejected'])
  assert.equal(calls, 1)
  ok = true
  assert.deepEqual(await loadHpi('Wandsworth', 'flat'), { data: [], usedFallback: false })
  assert.equal(calls, 2)
})
