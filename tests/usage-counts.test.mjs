import test from 'node:test'
import assert from 'node:assert/strict'
import { loadUsage, recordVisit, usageKey } from '../src/usageCounts.ts'
import { setUsageEnabled, usageRows } from '../src/usageView.ts'

const memory = (initial = {}) => { const data = new Map(Object.entries(initial)); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), data } }
const empty = { enabled: true, days: {}, counts: {} }

test('NAV-45: page usage is on by default; off deletes the counts, stays off and counts nothing (TC-NAV-45)', () => {
  const storage = memory()
  assert.deepEqual(loadUsage(storage), empty)
  recordVisit('board', storage)
  assert.deepEqual(loadUsage(storage).counts, { board: 1 })
  setUsageEnabled(false, storage)
  recordVisit('board', storage)
  assert.deepEqual(JSON.parse(storage.getItem(usageKey)), { enabled: false, days: {}, counts: {} }, 'only the choice is kept')
  assert.equal(loadUsage(storage).enabled, false)
})

test('NAV-45: each opening of a page counts; most used first; start again from zero (TC-NAV-45)', () => {
  const storage = memory()
  for (const page of ['board', 'mywork', 'board', 'admin', 'board', 'no-such-page']) recordVisit(page, storage)
  const usage = loadUsage(storage)
  assert.deepEqual(usage.counts, { board: 3, mywork: 1, admin: 1 }, 'unknown pages are not counted')
  assert.deepEqual(usageRows(usage).map((row) => [row.id, row.count]), [['board', 3], ['mywork', 1], ['admin', 1]])
  assert.equal(usageRows(usage)[0].label, 'Backlogs', 'shown with the menu label')
  setUsageEnabled(true, storage)
  assert.deepEqual(loadUsage(storage), empty)
})

test('NAV-45: the last 45 days are kept; older days are deleted; counts of an earlier version are kept 45 days (TC-NAV-45)', () => {
  const storage = memory()
  recordVisit('board', storage, '2026-12-01')
  recordVisit('board', storage, '2026-12-02')
  assert.deepEqual(loadUsage(storage, '2027-01-14').counts, { board: 2 }, 'day 45 still counts')
  recordVisit('mywork', storage, '2027-01-15')
  assert.deepEqual(JSON.parse(storage.getItem(usageKey)).days, { '2026-12-02': { board: 1 }, '2027-01-15': { mywork: 1 } }, 'the older day is deleted from the browser')
  const old = memory({ [usageKey]: JSON.stringify({ enabled: true, since: '2026-01-01', counts: { board: 7 } }) })
  recordVisit('board', old, '2027-01-01')
  assert.deepEqual(loadUsage(old, '2027-02-14').counts, { board: 8 })
  assert.deepEqual(loadUsage(old, '2027-02-15').counts, {})
})

test('NAV-45: a tampered or broken entry is read safely (TC-NAV-45)', () => {
  for (const entry of ['{not json', 'null', '5', '{"enabled":true,"days":{"2026-01-01":null,"x":{"board":1}}}']) assert.deepEqual(loadUsage(memory({ [usageKey]: entry }), '2026-01-02'), empty, entry)
  assert.deepEqual(loadUsage(memory({ [usageKey]: JSON.stringify({ enabled: true, days: { '2026-01-01': { board: 2, admin: -1, mywork: 'many', x: 4 } } }) }), '2026-01-02').counts, { board: 2 })
  const broken = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
  assert.deepEqual(loadUsage(broken), empty); assert.doesNotThrow(() => setUsageEnabled(true, broken)); assert.doesNotThrow(() => recordVisit('board', broken))
})
