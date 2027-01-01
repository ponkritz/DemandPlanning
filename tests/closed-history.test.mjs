import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { finishedStates, isFinishedState } from '../src/workStates.ts'
import { boundedHistory, closedDateFromUpdates, fillClosedDates, isDate, maxHistoryEntries } from '../src/closedHistory.ts'
import { mapAzureWorkItem } from '../src/azureRead.ts'
import { readAllUpdates } from '../src/azureClient.ts'

const require = createRequire(import.meta.url)
const { azureReadRequest } = require('../electron/azure-devops.cjs')
const config = { organization: 'org', project: 'Quality', team: 'Team', apiVersion: '7.1' }

test('Owner decision 10: finished is Closed, Resolved, Completed or Done — not Removed, Cut, Active (TC-FET-11)', () => {
  assert.deepEqual([...finishedStates], ['closed', 'resolved', 'completed', 'done'])
  assert.deepEqual(['Closed', ' resolved ', 'Completed', 'DONE', 'Removed', 'Cut', 'Active', '', undefined].map(isFinishedState), [true, true, true, true, false, false, false, false, false])
})

test('Owner decision 10: a finished item without a Closed Date takes its State Change Date, else Resolved Date (TC-FET-11)', () => {
  const map = (fields) => mapAzureWorkItem({ id: 1, fields: { 'System.Title': 'x', ...fields } }, config)
  assert.equal(map({ 'System.State': 'Closed', 'Microsoft.VSTS.Common.ClosedDate': '2026-10-03T08:00:00Z', 'Microsoft.VSTS.Common.StateChangeDate': '2026-11-01T08:00:00Z' }).closedDate, '2026-10-03T08:00:00Z', 'the Closed Date wins')
  const resolved = map({ 'System.State': 'Resolved', 'Microsoft.VSTS.Common.StateChangeDate': '2026-10-20T08:00:00Z', 'System.ChangedDate': '2026-11-15T08:00:00Z' })
  assert.deepEqual([resolved.closedDate, resolved.closedDateFrom], ['2026-10-20T08:00:00Z', 'state-change'], 'the day it was finished, not its last change')
  assert.deepEqual([map({ 'System.State': 'Resolved', 'Microsoft.VSTS.Common.ResolvedDate': '2026-10-21T08:00:00Z' }).closedDateFrom], ['resolved'])
  assert.equal(map({ 'System.State': 'Active', 'Microsoft.VSTS.Common.StateChangeDate': '2026-10-20T08:00:00Z' }).closedDate, undefined, 'an open item has no close date')
})

test('Owner decision 10: the history gives the change that moved the item into a finished state, the last such one (TC-FET-11)', () => {
  const change = (from, to, when) => ({ fields: { 'System.State': { oldValue: from, newValue: to }, 'System.ChangedDate': { newValue: when } } })
  assert.equal(closedDateFromUpdates([change(undefined, 'New', '2026-09-01T00:00:00Z'), change('New', 'Active', '2026-09-05T00:00:00Z'), change('Active', 'Resolved', '2026-10-10T00:00:00Z'), change('Resolved', 'Closed', '2026-10-12T00:00:00Z')]), '2026-10-10T00:00:00Z', 'Resolved → Closed is not a new finish')
  assert.equal(closedDateFromUpdates([change('Active', 'Done', '2026-08-01T00:00:00Z'), change('Done', 'Active', '2026-08-03T00:00:00Z'), change('Active', 'Done', '2026-09-30T00:00:00Z')]), '2026-09-30T00:00:00Z', 'reopened and finished again: the last finish')
  assert.equal(closedDateFromUpdates([{ fields: { 'System.Title': { newValue: 'x' } } }]), undefined)
})

test('Owner decision 10: history is read only for finished items without a date, at most the limit, and kept per revision (TC-FET-11)', async () => {
  const item = (id, state, extra = {}) => ({ key: `org/quality/${id}`, id, state, changedDate: '2026-11-01T00:00:00Z', ...extra })
  const items = [item(1, 'Closed', { closedDate: '2026-10-01T00:00:00Z' }), item(2, 'Active'), item(3, 'Completed'), item(4, 'Done'), item(5, 'Resolved')]
  const data = new Map()
  const storage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }
  const reads = []
  const read = async (operation, extra) => { reads.push([operation, extra.workItemId]); if (extra.workItemId === 4) throw new Error('403'); return { value: [{ fields: { 'System.State': { oldValue: 'Active', newValue: 'Completed' }, 'System.ChangedDate': { newValue: `2026-10-0${extra.workItemId}T00:00:00Z` } } }] } }
  const out = await fillClosedDates(items, read, { limit: 2, storage })
  assert.deepEqual(reads, [['updates', 3], ['updates', 4]], 'only finished items without a date; the limit stops the rest')
  assert.deepEqual(out.map((entry) => [entry.id, entry.closedDate ?? null, entry.closedDateFrom ?? null]), [[1, '2026-10-01T00:00:00Z', null], [2, null, null], [3, '2026-10-03T00:00:00Z', 'history'], [4, null, null], [5, null, null]], 'a failed read leaves the item as it was')
  reads.length = 0
  const again = await fillClosedDates(items, read, { limit: 2, storage })
  assert.deepEqual(reads.map(([, id]) => id), [4, 5], 'item 3 comes from the cache; the others are read now')
  assert.equal(again.find((entry) => entry.id === 3).closedDate, '2026-10-03T00:00:00Z')
})

test('Owner decision 10: the desktop proxy reads a work item\'s history with one GET, nothing else (TC-FET-11)', async () => {
  const request = azureReadRequest({ ...config, pat: 'pat', operation: 'updates', workItemId: 42 })
  assert.match(request.url, /\/_apis\/wit\/workItems\/42\/updates\?api-version=7\.1&\$top=200$/)
  assert.equal(request.options.method, 'GET')
  assert.throws(() => azureReadRequest({ ...config, pat: 'pat', operation: 'updates', workItemId: 0 }), /Invalid work item/)
  // The next page of a long history.
  assert.match(azureReadRequest({ ...config, pat: 'pat', operation: 'updates', workItemId: 42, skip: 200 }).url, /&\$top=200&\$skip=200$/)
  assert.throws(() => azureReadRequest({ ...config, pat: 'pat', operation: 'updates', workItemId: 42, skip: -1 }), /Invalid page/)
  const skips = []
  const all = await readAllUpdates(async (skip) => { skips.push(skip); return { value: Array.from({ length: skip < 400 ? 200 : 5 }, (_, at) => skip + at) } })
  assert.deepEqual([skips, all.length], [[0, 200, 400], 405])
  assert.equal(await readAllUpdates(async () => ({})), undefined, 'an unreadable answer is not an empty history')
})

// FET-24 (TC-FET-13, TC-FET-14): the two history records of this computer — the dates found and the versions read
// without a date.
const dateKey = 'demand-planning-closed-history-v1', noneKey = 'demand-planning-closed-history-none-v1'
const store = (initial = {}) => { const data = new Map(Object.entries(initial).map(([key, value]) => [key, typeof value === 'string' ? value : JSON.stringify(value)])); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => { data.set(key, String(value)) }, json: (key) => JSON.parse(data.get(key) ?? '{}'), has: (key) => data.has(key) } }
const done = (id, changedDate = '2026-11-01T00:00:00Z') => ({ key: `org/quality/${id}`, id, state: 'Done', changedDate })
const finish = (when) => ({ value: [{ fields: { 'System.State': { oldValue: 'Active', newValue: 'Done' }, 'System.ChangedDate': { newValue: when } } }] })
const noFinish = { value: [{ fields: { 'System.Title': { newValue: 'x' } } }] }
const reader = (answer) => { const reads = []; return { reads, read: async (operation, extra) => { reads.push(extra.workItemId); const result = answer(extra.workItemId); if (result instanceof Error) throw result; return result } } }

test('FET-24: a history read that succeeded but found no close date is remembered per item version and not read again at the next fetch (TC-FET-13)', async () => {
  const storage = store(), { reads, read } = reader(() => noFinish)
  const out = await fillClosedDates([done(1), done(2)], read, { storage })
  assert.deepEqual(reads, [1, 2])
  assert.deepEqual(out.map((entry) => entry.closedDate ?? null), [null, null])
  assert.deepEqual(storage.json(noneKey), { 'org/quality/1': '2026-11-01T00:00:00Z', 'org/quality/2': '2026-11-01T00:00:00Z' })
  assert.equal(storage.has(dateKey), false, 'the date record holds dates only')
  reads.length = 0
  await fillClosedDates([done(1), done(2)], read, { storage })
  assert.deepEqual(reads, [], 'the same versions are not read again')
  // The next version of an item is read once more; an item without a version is never remembered.
  await fillClosedDates([done(1, '2026-11-09T00:00:00Z'), done(2), { ...done(3), changedDate: undefined }], read, { storage })
  assert.deepEqual(reads, [1, 3])
  assert.deepEqual(storage.json(noneKey), { 'org/quality/2': '2026-11-01T00:00:00Z', 'org/quality/1': '2026-11-09T00:00:00Z' })
  reads.length = 0
  await fillClosedDates([done(1, '2026-11-09T00:00:00Z'), { ...done(3), changedDate: undefined }], read, { storage })
  assert.deepEqual(reads, [3])
})

test('FET-24: a history read that failed is not remembered and is tried again at the next fetch (TC-FET-13)', async () => {
  const storage = store(), { reads, read } = reader((id) => id === 1 ? new Error('503') : id === 2 ? { message: 'no value' } : null)
  await fillClosedDates([done(1), done(2), done(3)], read, { storage })
  assert.deepEqual(reads, [1, 2, 3])
  assert.equal(storage.has(noneKey), false, 'a failed read, an answer without a list and an empty answer are not remembered')
  reads.length = 0
  await fillClosedDates([done(1), done(2), done(3)], read, { storage })
  assert.deepEqual(reads, [1, 2, 3])
})

test('FET-24: a stored history record is taken over only when well-formed — of the date record only whole ISO dates, anything else is ignored and the item is read again (TC-FET-14)', async () => {
  for (const good of ['2026-10-03T08:00:00Z', '2026-10-03T08:00:00.123Z', '2026-10-03T08:00Z', '2026-10-03T08:00:00+02:00', '2026-10-03T08:00:00']) assert.equal(isDate(good), true, good)
  for (const bad of ['2026-10-03', '2026-10-03T08:00:00Z<script>', ' 2026-10-03T08:00:00Z', 'x2026-10-03T08:00:00Z', '', 5, null, undefined, {}, ['2026-10-03T08:00:00Z']]) assert.equal(isDate(bad), false, String(bad))
  const v = '2026-11-01T00:00:00Z', key = (id) => `org/quality/${id}@${v}`
  const storage = store({
    [dateKey]: { [key(1)]: '2026-10-01T00:00:00Z', [key(2)]: '2026-10-02T00:00:00Z<b>', [key(3)]: 7, [key(4)]: { date: '2026-10-04T00:00:00Z' }, [key(5)]: '' },
    [noneKey]: { 'org/quality/6': v, 'org/quality/7': 9, 'org/quality/8': 'x'.repeat(41), 'org/quality/9': '' },
  })
  const { reads, read } = reader((id) => finish(`2026-10-1${id}T00:00:00Z`))
  const out = await fillClosedDates([1, 2, 3, 4, 5, 6, 7, 8, 9].map((id) => done(id)), read, { storage })
  assert.deepEqual(reads, [2, 3, 4, 5, 7, 8, 9], 'only the well-formed entries (items 1 and 6) save a read')
  assert.equal(out[0].closedDate, '2026-10-01T00:00:00Z'); assert.equal(out[1].closedDate, '2026-10-12T00:00:00Z'); assert.equal(out[5].closedDate, undefined)
  // A record that is not an object of texts is ignored as a whole.
  for (const text of ['[1,2]', '"text"', '{broken', 'null', '7']) {
    const other = store({ [dateKey]: text, [noneKey]: text }), next = reader(() => noFinish)
    await fillClosedDates([done(1)], next.read, { storage: other })
    assert.deepEqual(next.reads, [1], text)
    assert.deepEqual(other.json(noneKey), { 'org/quality/1': v }, text)
  }
})

test('FET-24: each history record holds at most 5,000 entries, the ones added longest ago dropped first (TC-FET-14)', async () => {
  assert.equal(maxHistoryEntries, 5000)
  const small = { a: '1', b: '2' }
  assert.equal(boundedHistory(small), small, 'a record that fits is returned as it is')
  assert.deepEqual(boundedHistory({ a: '1', b: '2', c: '3', d: '4' }, 2), { c: '3', d: '4' })
  assert.deepEqual(boundedHistory({ a: '1' }, 0), {})
  // Both records full: one more date and one more no-date entry each drop the oldest of their record.
  const v = '2026-11-01T00:00:00Z'
  const dates = Object.fromEntries(Array.from({ length: 5000 }, (_, n) => [`org/quality/${n + 1}@${v}`, '2026-10-01T00:00:00Z']))
  const none = Object.fromEntries(Array.from({ length: 5000 }, (_, n) => [`org/quality/${n + 10001}`, v]))
  const storage = store({ [dateKey]: dates, [noneKey]: none }), { read } = reader((id) => id === 20001 ? finish('2026-10-20T00:00:00Z') : noFinish)
  await fillClosedDates([done(20001), done(20002)], read, { storage })
  const nextDates = Object.keys(storage.json(dateKey)), nextNone = Object.keys(storage.json(noneKey))
  assert.equal(nextDates.length, 5000); assert.equal(nextNone.length, 5000)
  assert.equal(nextDates[0], `org/quality/2@${v}`); assert.equal(nextDates.at(-1), `org/quality/20001@${v}`)
  assert.equal(nextNone[0], 'org/quality/10002'); assert.equal(nextNone.at(-1), 'org/quality/20002')
})

test('FET-24: a record stored with more than 5,000 entries is cut to the newest 5,000 when read and when written (TC-FET-14)', async () => {
  const v = '2026-11-01T00:00:00Z'
  const dates = Object.fromEntries(Array.from({ length: 5200 }, (_, n) => [`org/quality/${n + 1}@${v}`, '2026-10-01T00:00:00Z']))
  const none = Object.fromEntries(Array.from({ length: 5200 }, (_, n) => [`org/quality/${n + 10001}`, v]))
  const storage = store({ [dateKey]: dates, [noneKey]: none }), { reads, read } = reader((id) => id === 1 ? finish('2026-10-20T00:00:00Z') : noFinish)
  // Items 1 and 10001 are among the 200 oldest of their record: cut when read, so read again; 201 and 10201 are kept.
  const out = await fillClosedDates([done(1), done(201), done(10001), done(10201)], read, { storage })
  assert.deepEqual(reads, [1, 10001])
  assert.equal(out[1].closedDate, '2026-10-01T00:00:00Z')
  const nextDates = Object.keys(storage.json(dateKey)), nextNone = Object.keys(storage.json(noneKey))
  assert.equal(nextDates.length, 5000); assert.equal(nextNone.length, 5000)
  assert.equal(nextDates[0], `org/quality/202@${v}`); assert.equal(nextDates.at(-1), `org/quality/1@${v}`)
  assert.equal(nextNone[0], 'org/quality/10202'); assert.equal(nextNone.at(-1), 'org/quality/10001')
})

test('FET-24: a found date that is not a whole ISO date is not used (TC-FET-14)', async () => {
  const storage = store(), { reads, read } = reader(() => finish('2026-10-03T08:00:00Z and more'))
  const out = await fillClosedDates([done(1)], read, { storage })
  assert.deepEqual([out[0].closedDate, out[0].closedDateFrom], [undefined, undefined])
  assert.equal(storage.has(dateKey), false, 'no date is kept')
  await fillClosedDates([done(1)], read, { storage })
  assert.deepEqual(reads, [1], 'read once per version of the item')
})

test('FET-24: a no-date entry replaced by the item\'s next version moves to the end of its record (TC-FET-14)', async () => {
  const storage = store({ [noneKey]: { 'org/quality/1': '2026-11-01T00:00:00Z', 'org/quality/2': '2026-11-01T00:00:00Z', 'org/quality/3': '2026-11-01T00:00:00Z' } }), { reads, read } = reader(() => noFinish)
  await fillClosedDates([done(1, '2026-11-20T00:00:00Z'), done(2), done(3)], read, { storage })
  assert.deepEqual(reads, [1])
  assert.deepEqual(Object.entries(storage.json(noneKey)), [['org/quality/2', '2026-11-01T00:00:00Z'], ['org/quality/3', '2026-11-01T00:00:00Z'], ['org/quality/1', '2026-11-20T00:00:00Z']])
})
