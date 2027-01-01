import test from 'node:test'
import assert from 'node:assert/strict'
import { completedWork, inOrder, newWorkPeriod, parseWorkPeriod, workDays, workMonths } from '../src/completedWork.ts'

// MYD-65…MYD-69 (TC-MYD-38, TC-MYD-39). Synthetic data.
const me = { email: 'ana@example.com', name: 'Ana Costa' }
const item = (id, workItemType, title, more = {}) => ({ key: `org/p/${id}`, id, organization: 'org', project: 'p', workItemType, title, state: 'Closed', assignedTo: 'Ana Costa', assignedToEmail: 'ana@example.com', areaPath: 'p', iterationPath: 'p', tags: '', url: '', syncedAt: '', closedDate: '2026-03-10T10:00:00Z', ...more })
const other = { assignedTo: 'Ben Okafor', assignedToEmail: 'ben@example.com' }
const items = [
  item(1, 'Epic', 'Epic A', { state: 'Active', closedDate: undefined }),
  item(10, 'Feature', 'Mine, closed', { parentId: 1, description: '<p>First line</p><p>Second &amp; last</p>' }),
  item(11, 'User Story', 'Mine under it', { parentId: 10, description: 'Story text' }),
  item(12, 'User Story', 'Ben under it', { parentId: 10, ...other, description: 'Ben text' }),
  item(13, 'User Story', 'Open under it', { parentId: 10, state: 'Active', closedDate: undefined }),
  item(14, 'User Story', 'Removed under it', { parentId: 10, state: 'Removed' }),
  item(15, 'User Story', 'Mine, closed - Time Writing', { parentId: 10 }),
  item(20, 'Feature', 'Of Ben', { parentId: 1, ...other, description: 'Ben Feature text' }),
  item(21, 'User Story', 'Mine under Ben', { parentId: 20, closedDate: '2026-12-31T23:30:00Z' }),
  item(22, 'User Story', 'Ben under Ben', { parentId: 20, ...other }),
  item(30, 'Feature', 'Last year', { parentId: 1, closedDate: '2025-12-31T23:59:59Z' }),
  item(40, 'User Story', 'No Feature'),
  item(50, 'Feature', 'Reopened', { state: 'Active' }),
  { ...item(10, 'Feature', 'Same ID elsewhere', other), key: 'org2/p/10', organization: 'org2' },
]
const year = { from: '2026-01-01', to: '2026-12-31' }

test('MYD-67: my closed Features with their User Stories, my closed User Stories under another Feature or alone; nothing else (TC-MYD-38)', () => {
  const found = completedWork(items, me, [], year)
  assert.deepEqual(found.rows.map((row) => [row.item.id, row.counted, row.children.map((child) => [child.item.id, child.counted])]), [
    [10, true, [[11, true], [12, false], [13, false]]], [20, false, [[21, true]]], [40, true, []],
  ])
  assert.deepEqual([found.features, found.stories], [1, 3])
  assert.deepEqual(found.epics, [{ epic: '(no Epic)', features: 0, stories: 1 }, { epic: 'Epic A', features: 1, stories: 2 }])
  assert.equal(found.rows[0].description, 'First line · Second & last', 'the description as plain text')
  assert.deepEqual(inOrder(found.rows).map((row) => row.item.id), [10, 11, 12, 13, 20, 21, 40], 'the export: each Feature, then its User Stories')
  assert.deepEqual(completedWork(items, me, [], { from: '2025-01-01', to: '2025-12-31' }).rows.map((row) => row.item.id), [30], 'the last day counts')
  assert.deepEqual(completedWork(items, { name: '' }, [], year).rows, [], 'nobody known: nothing')
})

test('MYD-67: a role that sees only its own items gets no other person’s User Story or description (TC-MYD-38)', () => {
  const found = completedWork(items, me, [], year, true)
  assert.deepEqual(inOrder(found.rows).map((row) => row.item.id), [10, 11, 13, 20, 21, 40])
  assert.ok(!JSON.stringify(found.rows.map((row) => row.description)).includes('Ben'))
})

test('MYD-66: the period — a year, a PI or a date range; its days and the months the tab’s blocks count; read back strictly (TC-MYD-39)', () => {
  const pi = { start: '2026-01-14', end: '2026-04-07' }
  assert.deepEqual(workDays(newWorkPeriod(2026)), year)
  assert.equal(workMonths(newWorkPeriod(2026)).length, 12)
  const byPi = { ...newWorkPeriod(2026), kind: 'pi', pi: 'P\\PI 1' }
  assert.deepEqual([workDays(byPi), workMonths(byPi)], [null, []], 'a PI without known dates counts nothing')
  assert.deepEqual([workDays(byPi, pi), workMonths(byPi, pi)], [{ from: '2026-01-14', to: '2026-04-07' }, ['2026-01', '2026-02', '2026-03']])
  assert.deepEqual(workMonths({ ...newWorkPeriod(2026), kind: 'range', from: '2025-11-20', to: '2026-02-01' }), ['2025-11', '2025-12', '2026-01', '2026-02'])
  for (const wrong of [null, undefined, 'x', [], 4]) assert.equal(parseWorkPeriod(wrong, 2026), null)
  assert.deepEqual(parseWorkPeriod({ kind: 'zz', year: 'x', from: '2026-05-01', to: '2026-01-01' }, 2026), newWorkPeriod(2026))
  const range = { kind: 'range', year: 2025, pi: '', from: '2025-02-01', to: '2025-03-01' }
  assert.deepEqual(parseWorkPeriod(JSON.parse(JSON.stringify(range)), 2026), range)
})
