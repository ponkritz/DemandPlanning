import test from 'node:test'
import assert from 'node:assert/strict'
import { loadWithRetry } from '../src/useModule.ts'
import { listJobs, resetJobs } from '../src/backgroundJobs.ts'

test('NFR-08: a module that does not load is tried again; after the last try Background jobs says so (TC-PERF-01)', async () => {
  resetJobs()
  const waits = [], wait = async (ms) => { waits.push(ms) }
  let turns = 0
  const flaky = async () => { turns += 1; if (turns < 3) throw new Error('offline'); return { ok: true } }
  assert.deepEqual(await loadWithRetry(flaky, () => true, wait), { ok: true })
  assert.deepEqual([turns, waits, listJobs().length], [3, [2_000, 10_000], 0])
  waits.length = 0
  assert.equal(await loadWithRetry(async () => { throw new Error('offline') }, () => true, wait), undefined)
  assert.deepEqual(waits, [2_000, 10_000, 30_000])
  assert.match(listJobs()[0].detail, /reload the page/)
  resetJobs()
  assert.equal(await loadWithRetry(async () => { throw new Error('offline') }, () => false, wait), undefined)
  assert.equal(listJobs().length, 0, 'the page was left: nothing to say')
})
