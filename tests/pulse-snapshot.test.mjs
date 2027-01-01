import test from 'node:test'
import assert from 'node:assert/strict'
import { dueDay, dueMonth, monthEnd, parseSnapshot, parseSnapshotSetup, savesBy, serializeSnapshot, serializeSnapshotSetup, snapshotMonthOf, snapshotName, snapshotParts, snapshotTabName, snapshotPath, waitingFor } from '../src/pulseSnapshot.ts'
import { buildSnapshot, snapshotSheets, snapshotWaits } from '../src/pulseSnapshotTables.ts'
import { assertCanSavePulseSnapshot, setPulseSnapshotsGuard } from '../src/accessSave.ts'
import { defaultPolicy, parseAccess, serializeAccess } from '../src/access.ts'
import { sampleDataset } from '../src/sampleData.ts'
import { seedState } from '../src/seed.ts'

// PSN-01…PSN-09: the monthly snapshot of Pulse Check. Synthetic sample only (SMP-01).
const can = (policy, role, action) => policy.roles[role].actions.includes(action)
const preset = { organization: 'o', project: 'p', team: 't' }
const sample = sampleDataset(preset, '2026-12')
const state = { ...seedState, azureWorkItems: sample.items, azureBacklogScope: { ...sample.scope, sample: false, fetchedAt: '2026-12-15T08:00:00Z' }, releaseSource: { ...sample.releaseSource, fetchedAt: '2026-12-15T08:00:00Z' }, releasePlans: sample.releasePlans }
const windchill = { sources: [], views: [], records: [] }
const input = (extra = {}) => ({ state, items: sample.items, profiles: [], windchill, excluded: [], pages: snapshotParts, extras: [], ...extra })
const by = { name: 'Test Person', at: '2026-12-15T09:00:00.000Z' }

test('PSN-01: from the 15th the previous month is due, before it the month before that, also over a year (TC-PSN-01)', () => {
  assert.equal(dueMonth('2026-12-15'), '2026-11')
  assert.equal(dueMonth('2026-12-14'), '2026-10')
  assert.equal(dueMonth('2027-01-15'), '2026-12')
  assert.equal(dueMonth('2027-01-02'), '2026-11')
  assert.equal(dueDay('2026-12'), '2027-01-15')
  assert.equal(monthEnd('2026-12'), '2027-01-01')
  assert.equal(snapshotPath('2026-11'), 'pulse-snapshots/2026-11.json')
  assert.equal(snapshotMonthOf('2026-11.json'), '2026-11')
  for (const name of ['2026-13.json', 'setup.json', '2026-11.json.bak', 'x2026-11.json']) assert.equal(snapshotMonthOf(name), undefined, name)
})

test('PSN-03: it waits for hours read from the 15th and release data read after the month; from the 20th only release data may be older (TC-PSN-01)', () => {
  const hours = (fetchedAt) => ({ name: 'Time Writing', fetchedAt }), stream = (fetchedAt) => [{ name: 'DP', fetchedAt }]
  assert.deepEqual(waitingFor('2026-11', hours('2026-12-15T00:00:00Z'), stream('2026-12-01T00:00:00Z')), [])
  const oldHours = waitingFor('2026-11', hours('2026-12-14T23:59:00Z'), []), oldStream = waitingFor('2026-11', hours('2026-12-16T00:00:00Z'), stream('2026-11-30T10:00:00Z'))
  assert.deepEqual(oldHours.map((wait) => wait.name), ['Time Writing'])
  assert.deepEqual(oldStream.map((wait) => wait.name), ['DP'])
  assert.equal(savesBy('2026-11', '2026-12-15', []), true)
  assert.equal(savesBy('2026-11', '2026-12-19', oldStream), false)
  assert.equal(savesBy('2026-11', '2026-12-20', oldStream), true)
  assert.equal(savesBy('2026-11', '2026-12-28', oldHours), false, 'hours that are too old always wait')
  assert.equal(savesBy('2026-11', '2026-12-28', waitingFor('2026-11', hours('2026-12-16T00:00:00Z'), stream(''))), false, 'no data at all always waits')
})

test('PSN-02, PSN-04: a snapshot holds the releases, work, hours by name and by name and stream, members and gaps as finished tables, and reads back the same (TC-PSN-02)', () => {
  const snapshot = buildSnapshot(input(), '2026-11', by), table = (id) => snapshot.tables.find((entry) => entry.id === id)
  assert.deepEqual([...new Set(snapshot.tables.map((entry) => entry.tab))], snapshotParts.map((part) => part.name), 'PSN-10: each table under the name of its page')
  assert.deepEqual(table('people-streams').columns.map((column) => column.label), ['Person', 'Stream (Epic)', 'Planned (h)', 'Actual (h)'])
  assert.ok(table('people').rows.length > 0 && table('people-streams').rows.length >= table('people').rows.length)
  assert.ok(table('members').rows.length > 0 && table('streams').rows.length > 0)
  const sum = (rows, at) => rows.reduce((total, row) => total + (row[at] ?? 0), 0)
  assert.ok(Math.abs(sum(table('people-streams').rows, 3) - sum(table('stream-hours').rows, 2)) < 0.1, 'by name and stream = by stream')
  assert.deepEqual([snapshot.savedBy, snapshot.savedAt, snapshot.month], [by.name, by.at, '2026-11'])
  assert.deepEqual(parseSnapshot(serializeSnapshot(snapshot), '2026-11'), JSON.parse(serializeSnapshot(snapshot)))
  assert.deepEqual(buildSnapshot(input({ pages: [{ key: 'gaps', name: 'Gaps' }] }), '2026-11', by).tables.map((entry) => entry.id), ['gaps'], 'PSN-09: only the pages chosen')
})

test('PSN-03, PSN-09: a page chosen that cannot be read is waited for and named, never left out silently (TC-PSN-02)', () => {
  const env = input({ pages: [...snapshotParts, { key: 'page:gone', name: 'Gone page' }], extras: [{ key: 'page:gone', name: 'Gone page', page: null }] })
  assert.deepEqual(snapshotWaits(env, '2026-11').filter((wait) => wait.name === 'Gone page'), [{ name: 'Gone page', fetchedAt: '' }])
  assert.ok(buildSnapshot(env, '2026-11', by).notes.includes('Gone page: no data was found.'))
  assert.equal(snapshotWaits(input({ pages: [{ key: 'releases', name: 'Releases' }], state: { ...state, azureBacklogScope: undefined } }), '2026-11').some((wait) => wait.hours), false, 'no hours needed, none waited for')
})

test('PSN-07: the workbook has a cover sheet and one sheet per table, with unique names of at most 31 characters (TC-PSN-02)', () => {
  const snapshot = buildSnapshot(input(), '2026-11', by), sheets = snapshotSheets(snapshot), names = sheets.map((sheet) => sheet.name.toLowerCase())
  assert.equal(sheets.length, snapshot.tables.length + 1)
  assert.equal(new Set(names).size, names.length)
  assert.ok(names.every((name) => name.length <= 31 && !/[[\]:*?/\\]/.test(name)))
  assert.deepEqual(sheets[0].rows[2], ['Saved by', by.name])
})

test('PSN-06: a file that is not the snapshot of its month is refused as a whole with the reason (TC-PSN-02)', () => {
  const good = { schema: 1, kind: 'pulse-snapshot', month: '2026-11', savedAt: by.at, savedBy: 'A', notes: [], tables: [{ id: 'a', tab: 'A', title: 'A', columns: [{ label: 'X' }], rows: [['1'], [2], [null]] }] }
  assert.equal(parseSnapshot(JSON.stringify(good), '2026-11').tables[0].rows.length, 3)
  const refused = (change, why) => assert.throws(() => parseSnapshot(typeof change === 'string' ? change : JSON.stringify({ ...good, ...change }), '2026-11'), why)
  refused('{', /not valid JSON/); refused({ kind: 'other' }, /not a Pulse Check snapshot/); refused({ month: '2026-10' }, /another month/); refused({ savedAt: 'x' }, /who saved it/); refused({ tables: [] }, /its tables/)
  refused({ tables: [{ ...good.tables[0], rows: [['1', '2']] }] }, /a row of A/); refused({ tables: [{ ...good.tables[0], rows: [[{}]] }] }, /a row of A/); refused({ tables: [{ ...good.tables[0], columns: [{ label: 'X', type: 'html' }] }] }, /a column of A/)
})

test('PSN-09: the pages of the snapshot — every part without a file, the saved list with one, a damaged list refused (TC-PSN-03)', () => {
  assert.deepEqual(parseSnapshotSetup(null), snapshotParts)
  const chosen = [{ key: 'releases', name: 'Releases' }, { key: 'risks', name: 'Risks' }, { key: 'page:team-list', name: 'Team list' }]
  assert.deepEqual(parseSnapshotSetup(serializeSnapshotSetup(chosen)), chosen)
  assert.deepEqual(parseSnapshotSetup(serializeSnapshotSetup([...chosen, chosen[0]])), chosen, 'a page twice counts once')
  for (const pages of [[], [{ key: 'unknown', name: 'X' }], [{ key: 'page:../x', name: 'X' }], [{ key: 'risks' }]]) assert.throws(() => parseSnapshotSetup(JSON.stringify({ schema: 1, kind: 'pulse-snapshot-setup', pages })), /setup\.json cannot be used/)
})

test('PSN-05: Tool Owner, Admin and People Manager may save a snapshot and choose its pages, other roles not; an older file gives it to them, a newer one keeps what it says (TC-PSN-03)', () => {
  const policy = defaultPolicy()
  for (const role of ['Tool Owner', 'Admin', 'People Manager']) assert.equal(can(policy, role, 'pulse.snapshot'), true, role)
  for (const role of ['Team Member', 'Product Owner', 'Scrum Master']) if (policy.roles[role]) assert.equal(can(policy, role, 'pulse.snapshot'), false, role)
  const without = JSON.parse(serializeAccess(policy))
  without.roles['People Manager'].actions = without.roles['People Manager'].actions.filter((action) => action !== 'pulse.snapshot')
  assert.equal(can(parseAccess(JSON.stringify(without)), 'People Manager', 'pulse.snapshot'), false)
  assert.equal(can(parseAccess(JSON.stringify({ ...without, permissions: 17 })), 'People Manager', 'pulse.snapshot'), true)
  assert.throws(() => assertCanSavePulseSnapshot(), /Nothing was changed in Git/)
  setPulseSnapshotsGuard(true); assert.doesNotThrow(() => assertCanSavePulseSnapshot()); setPulseSnapshotsGuard(false)
})

test('PSN-10: a page is named group → page → tab, also in a month saved with the short names; a page not found keeps its saved name (TC-PSN-07)', () => {
  const place = (page) => ({ pulse: { group: 'Data Insights', page: 'Pulse Check' }, teamcapacity: { group: 'Data Insights', page: 'Team Capacity' }, risks: { group: 'Data Insights', page: 'Risks' }, 'page:conq': { group: 'Quality', page: 'CoNQ' } })[page]
  assert.equal(snapshotName('members', 'Team members', place), 'Data Insights → Team Capacity → Team members')
  assert.equal(snapshotName('risks', 'Risks', place), 'Data Insights → Risks')
  assert.equal(snapshotName('page:conq', 'Old name', place), 'Quality → CoNQ')
  assert.equal(snapshotName('page:gone', 'Gone page', place), 'Gone page')
  const names = snapshotParts.map((part) => snapshotName(part.key, part.name, place))
  assert.equal(new Set(names).size, names.length, 'every part has a name of its own')
  // The first files: the tab names of v23.12.0.
  assert.equal(snapshotTabName({ id: 'gaps', tab: 'Gaps' }, place), 'Data Insights → Pulse Check → Last month (Time Writing gaps)')
  assert.equal(snapshotTabName({ id: 'page-conq', tab: 'CoNQ' }, place), 'Quality → CoNQ')
  assert.equal(snapshotTabName({ id: 'page-gone', tab: 'Gone page' }, place), 'Gone page')
  assert.equal(snapshotTabName({ id: 'members', tab: 'A → B' }, place), 'A → B', 'a saved full name stays')
})
