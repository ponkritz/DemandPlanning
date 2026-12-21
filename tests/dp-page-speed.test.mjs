// NFR-12 (TC-PERF-04): a Digital Platform page — and each stream read like it (Service Platform [Pedestal], a copy of
// DP) — stays responsive with a large Release query and QMS-0025 board: the saved board is one array while nothing is
// saved (KB-361: a new array at every render re-ran the QMS-0025 match without end on a copy of DP), the board's
// candidates and each row's match are worked out once, the Possible QEs read an index per product, and the month texts
// use one formatter. Every value is the same as before. Synthetic data only.
import assert from 'node:assert/strict'
import test from 'node:test'
import { savedBacklogItems, savedBoard } from '../src/azureRead.ts'
import { dpBoardCandidates, dpBoardMatch, dpBoardMatchNow } from '../src/dpBoardMatch.ts'
import { possibleQes, possibleQesScan } from '../src/dpBulk.ts'
import { dpMilestoneText, dpMonthText } from '../src/dpMilestones.ts'
import { applyUpdate } from '../src/storeUpdate.ts'

const programs = Array.from({ length: 12 }, (_, i) => `Program${i}`)
const day = (offset) => new Date(Date.UTC(2026, 6, 1 + offset)).toISOString()
function dpRows(count) {
  return Array.from({ length: count }, (_, i) => ({ key: `dp/${i}`, id: 10000 + i, title: `Product${i % 150} ${1 + (i % 5)}.${Math.floor(i / 150)}`, workItemType: 'Release', state: 'Active', assignedTo: `Person ${i % 37}`, organization: 'o', project: 'p', fields: {
    'Custom.PsName': `Product${i % 150}`, 'Custom.Release': `${1 + (i % 5)}.${Math.floor(i / 150)}`, 'Custom.SourceProgram': programs[i % 12],
    'Custom.DDTDate': day(i % 300), 'Custom.DDTStatus': i % 3 ? 'Planned' : 'Done', 'Custom.DRfHDate': day((i % 300) - 30), 'Custom.DRfHStatus': 'Done', 'Custom.DRPCDate': day((i % 300) - 60), 'Custom.DRPCStatus': 'Done', 'Custom.DRPEDate': day((i % 300) - 90), 'Custom.DRPEStatus': 'Planned' } }))
}
function boardOf(rows, features) {
  const items = [{ key: 'b/1', id: 1, title: 'DP releases', workItemType: 'Epic', state: 'Active', organization: 'o', project: 'q' }, { key: 'b/2', id: 2, title: 'Pedestal releases', workItemType: 'Epic', state: 'Active', organization: 'o', project: 'q' }]
  for (let i = 0; i < features; i++) {
    const row = rows[i % rows.length], id = 100000 + i
    items.push({ key: `b/${id}`, id, title: i % 3 === 0 ? `${row.fields['Custom.SourceProgram']} | ${row.fields['Custom.PsName']} | ${row.fields['Custom.Release']}` : `${row.fields['Custom.PsName']}x ${row.fields['Custom.Release']}`, workItemType: 'Feature', state: 'Active', parentId: i % 2 ? 2 : 1, organization: 'o', project: 'q' })
    items.push({ key: `b/${200000 + i}`, id: 200000 + i, title: `PRD ${row.title}`, workItemType: 'User Story', state: 'Active', parentId: id, organization: 'o', project: 'q' })
  }
  return items
}

test('NFR-12: the saved board is the same array while the saved items, scope and connection are unchanged; its items as before (TC-PERF-04)', () => {
  const items = boardOf(dpRows(50), 200)
  const scope = { organization: 'o', project: 'q', team: 'T', itemKeys: items.map((item) => item.key), areaPaths: [], fetchedAt: '2026-12-01T00:00:00Z' }
  const config = () => ({ organization: 'o', project: 'q', team: 'T' })
  const first = savedBoard(items, scope, config())
  assert.equal(savedBoard(items, scope, config()), first, 'a new config object with the same place: the same array (KB-361)')
  assert.deepEqual(first, savedBacklogItems(items, scope, config()), 'the same items as before')
  assert.notEqual(savedBoard([...items], scope, config()), first, 'saved again (new items array): read again')
  assert.equal(savedBoard(items, { ...scope }, config()), first, 'the scope copied by a change (same list of keys): the same array')
  assert.notEqual(savedBoard(items, { ...scope, itemKeys: [...scope.itemKeys] }, config()), first, 'the board saved again (a new list of keys): read again')
  assert.deepEqual(savedBoard(items, { ...scope, project: 'other' }, config()), [], 'a scope of another project: nothing')
  assert.deepEqual(savedBoard(items, scope, { organization: 'o', project: 'other', team: 'T' }), [], 'another project: nothing')
  assert.equal(savedBoard(undefined, scope, config()), savedBoard(undefined, scope, config()), 'nothing saved: one empty array')
})

test('NFR-12: the QMS-0025 match of 3,000 DP rows on a board of 8,000 items is the same as before and worked out once (TC-PERF-04)', () => {
  const rows = dpRows(3000), board = boardOf(rows, 4000)
  const candidates = dpBoardCandidates(board, [2])
  assert.equal(dpBoardCandidates(board, [2, 2]), candidates, 'the same board and Epics: the same candidates')
  assert.notEqual(dpBoardCandidates(board, []), candidates, 'other Epics: their own candidates')
  assert.deepEqual(dpBoardCandidates([...board], [2]), candidates, 'the same candidates as worked out anew')
  const started = performance.now()
  const matches = rows.map((row) => dpBoardMatch(row, candidates, 80))
  const first = performance.now() - started
  const again = performance.now()
  rows.forEach((row, index) => assert.equal(dpBoardMatch(row, candidates, 80), matches[index]))
  const second = performance.now() - again
  assert.ok(second < 200, `the second read of every match took ${Math.round(second)} ms (first ${Math.round(first)} ms)`)
  // The same results as the search without the cache (every 7th row, to keep the test short).
  for (let index = 0; index < rows.length; index += 7) assert.deepEqual(matches[index], dpBoardMatchNow(rows[index], candidates, 80))
  const reread = structuredClone(rows.slice(0, 50))
  reread.forEach((row, index) => assert.equal(dpBoardMatch(row, candidates, 80), matches[index], 'the same rows read again (a refresh, from Git): the match is kept'))
  const renamed = { ...rows[0], title: `${rows[0].title} renamed` }
  assert.deepEqual(dpBoardMatch(renamed, candidates, 80), dpBoardMatchNow(renamed, candidates, 80), 'a changed title: matched anew')
  assert.notEqual(dpBoardMatch(rows[0], candidates, 90), matches[0], 'another threshold: matched anew')
  assert.deepEqual(dpBoardMatch(rows[0], candidates, 90), dpBoardMatchNow(rows[0], candidates, 90))
})

test('NFR-12: the Possible QEs and the milestone texts of 3,000 DP rows take under 2 seconds and are the same as before (TC-PERF-04)', () => {
  const rows = dpRows(3000)
  const started = performance.now()
  const qes = rows.map((row) => possibleQes(row, rows, 'Person 3'))
  const texts = rows.map((row) => [dpMonthText(row), dpMilestoneText(row)])
  const took = performance.now() - started
  assert.ok(took < 2000, `took ${Math.round(took)} ms`)
  for (let index = 0; index < rows.length; index += 11) assert.deepEqual(qes[index], possibleQesScan(rows[index], rows, 'Person 3'))
  assert.ok(qes.some((names) => names.length === 5), 'the earlier releases of a product name up to five people')
  assert.equal(texts[0][0], 'Jul 2026')
  assert.match(texts[0][1], /^DT: Jul 2026 Done ✓ · SFV: Jun 2026 Done ✓ · PRD: May 2026 Done ✓ · RPE: Apr 2026 Planned$/)
})

test('NFR-12: a change to the app data keeps the large parts it does not touch; what it changes is a copy, as before (TC-PERF-04)', () => {
  const board = boardOf(dpRows(20), 30), rows = dpRows(40)
  const current = { audits: [{ id: 'a' }], azureWorkItems: board, azureSources: [{ connectionId: 'dp', items: rows }], windchillSources: [{ viewId: 'ss', rows: [{ Name: 'Doc 1' }] }], releaseSourceSettings: { matchThreshold: 80 } }
  const audit = applyUpdate(current, (draft) => { draft.audits.unshift({ id: 'b' }); return draft })
  assert.deepEqual(audit.audits.map((entry) => entry.id), ['b', 'a'])
  assert.deepEqual(current.audits.map((entry) => entry.id), ['a'], 'the current data is never changed')
  for (const key of ['azureWorkItems', 'azureSources', 'windchillSources']) assert.equal(audit[key], current[key], `${key}: the same array (KB-361)`)
  const scoped = applyUpdate({ ...current, azureBacklogScope: { organization: 'o', project: 'q', team: 'T', itemKeys: ['b/1'] } }, (draft) => { draft.audits.unshift({ id: 'c' }); return draft })
  assert.equal(scoped.azureBacklogScope.itemKeys.length, 1)
  assert.equal(Object.getOwnPropertyDescriptor(audit, 'azureSources').get, undefined, 'a plain property afterwards')
  const two = { ...current, azureSources: [{ connectionId: 'dp', items: rows }, { connectionId: 'ped', items: rows.slice(10) }] }
  const read = applyUpdate(two, (draft) => { draft.azureSources[0].items = draft.azureSources[0].items.slice(0, 5); draft.azureSources[1].parentTitles = { 1: { title: 'x' } }; return draft })
  assert.equal(read.azureSources[0].items.length, 5)
  assert.deepEqual([two.azureSources[0].items.length, 'parentTitles' in two.azureSources[1]], [40, false], 'the list and each source entry the change reads are copies')
  assert.notEqual(read.azureSources, two.azureSources)
  assert.equal(read.azureSources[1].items, two.azureSources[1].items, 'the work items of the other view stay the same array: its match is kept')
  assert.equal(read.azureWorkItems, two.azureWorkItems)
  const merged = applyUpdate(current, (draft) => { draft.azureWorkItems = [...draft.azureWorkItems.slice(1)]; return draft })
  assert.equal(merged.azureWorkItems[0], current.azureWorkItems[1], 'work items are kept as objects, never copied one by one')
  assert.equal(current.azureWorkItems.length, board.length)
  const replaced = applyUpdate(current, (draft) => { draft.windchillSources = []; delete draft.azureWorkItems; return draft })
  assert.deepEqual([replaced.windchillSources, 'azureWorkItems' in replaced, current.windchillSources.length], [[], false, 1], 'replaced and deleted as written')
  const spread = applyUpdate(current, (draft) => ({ ...draft, releaseSourceSettings: { matchThreshold: 90 } }))
  assert.deepEqual([spread.releaseSourceSettings.matchThreshold, spread.azureSources[0].items.length, current.releaseSourceSettings.matchThreshold], [90, 40, 80], 'a new object from the draft: every part copied, as before')
})
