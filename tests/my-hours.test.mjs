import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { defaultCapacitySettings } from '../src/capacity.ts'
import { teamCapacity } from '../src/teamCapacity.ts'
import { teamCapacityColumnSpecs } from '../src/teamCapacityColumnSpecs.ts'
import { myHoursRows } from '../src/myHours.ts'

// MYD-33, MYD-34 (product owner, 15 Dec 2026): My hours has exactly the columns of Team Capacity except Team member, and
// each row is the row Team Capacity builds for the person and month. Synthetic data only.
const item = (id, workItemType, title, fields = {}) => ({
  id, key: `org/project/${id}`, workItemType, title, state: 'Active', tags: '', assignedTo: '',
  areaPath: '', iterationPath: '', organization: 'org', project: 'project', syncedAt: '', url: '', ...fields,
})
const task = (id, parentId, assignedTo, month, originalEstimate, completedWork, fields) => item(id, 'Task', `${month} | Time Writing`, { parentId, assignedTo, originalEstimate, completedWork, ...fields })
const items = [
  item(1, 'Epic', 'Stream A'), item(2, 'Epic', 'Stream B'), item(90, 'Epic', 'Holidays and Training'),
  item(11, 'Feature', 'Release A', { parentId: 1 }), item(12, 'Feature', 'Release B', { parentId: 2 }),
  item(21, 'User Story', 'Release A - Time Writing', { parentId: 11 }), item(22, 'User Story', 'Release B - Time Writing', { parentId: 12 }),
  item(91, 'Feature', 'Ana - PTO', { parentId: 90 }),
  task(31, 21, 'Ana', 'October 2026', 20, 10), task(32, 22, 'Ana', 'October 2026', 10, 6, { tags: 'ad-hoc' }), task(33, 21, 'Ben', 'October 2026', 15, 4),
  task(34, 21, 'Ana', 'August 2026', 40, 38), task(95, 91, 'Ana', 'October 2026', 8, 8),
  // Imported Historical hours of September (HIS-05, CAP-79): no ad-hoc mark.
  item(-7, 'Feature', 'Imported activity', { organization: 'history', parentId: 1 }),
  item(-8, 'Task', 'September 2026 | Imported activity', { organization: 'history', parentId: -7, assignedTo: 'Ana', originalEstimate: 50, completedWork: 44 }),
]
const settings = { ...defaultCapacitySettings, absenceEpicId: 90, defaultJoinedOn: '2026-01-01', profiles: { Ana: { region: 'India', role: 'QE' }, Ben: { region: 'Netherlands', role: 'QE' }, Gus: { region: 'India', role: 'QE', removed: true } } }
const now = new Date('2026-10-20T10:00:00Z')
const context = { settings, planBelow: 50, actualsBelow: 50, actualsWindow: { from: '2026-10-25', until: '2026-11-10' } }
const specs = teamCapacityColumnSpecs(context)

test('MYD-33: the shared column list is every column of Team Capacity except Team member, in Team Capacity\'s order, with the units in the headers (TC-MYD-19)', () => {
  assert.deepEqual(specs.map((spec) => spec.label), ['Role', 'Region', 'Counted from', 'Full capacity (h)', 'PTO (h)', 'Other leave (h)', 'Holiday (h)', 'Standard deductions (h)', 'Available (h)', 'Planned work (h)', 'Plan utilization (%)', 'Free / gap (h)', 'Plan status', 'Ad-hoc plan (h)', 'Ad-hoc plan (%)', 'Actual work (h)', 'Actual utilization (%)', 'Actual free (h)', 'Actual status', 'Ad-hoc actual (h)', 'Ad-hoc actual (%)'])
  assert.equal(new Set(specs.map((spec) => spec.id)).size, specs.length, 'ids are unique')
  assert.ok(specs.filter((spec) => spec.label.endsWith('(h)') || spec.label.endsWith('(%)')).every((spec) => spec.align === 'right'), 'numbers right-aligned')
  assert.match(specs.find((spec) => spec.id === 'status').hint, /Planning not completed: planned work below 50%/)
  assert.match(specs.find((spec) => spec.id === 'actualStatus').hint, /Actuals not completed: actual work below 50%/)
})

test('MYD-33, MYD-34: both pages draw the one builder — Team Capacity adds only Team member; My hours adds only Month (TC-MYD-19, TC-MYD-21)', () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
  const team = read('../src/pages/TeamCapacityPage.tsx'), mine = read('../src/pages/MyHoursTable.tsx'), builder = read('../src/teamCapacityColumns.tsx')
  assert.match(team, /\{ id: 'person', label: 'Team member'[^\n]*\n\s*\.\.\.teamCapacityColumns\(/, 'Team member first, then the shared columns')
  assert.match(mine, /\.\.\.teamCapacityColumns\(context/)
  for (const own of ['planUtil', 'actualFree', 'adhocActualShare', 'countedFrom']) { assert.doesNotMatch(team, new RegExp(`id: '${own}'`)); assert.doesNotMatch(mine, new RegExp(`id: '${own}'`)) }
  assert.match(builder, /teamCapacityColumnSpecs\(context\)/)
  const dashboard = read('../src/pages/MyDashboardPage.tsx')
  assert.match(dashboard, /<MyHoursTable items=\{azure\.items\}/, 'the report items with the Historical hours merged in (CAP-79), as Team Capacity gets them')
  assert.doesNotMatch(dashboard, /<Metric label="(Planned|Recorded|Utilization)"/, 'the three tiles are replaced by the table (MYD-35)')
  assert.match(dashboard, /<Metric label="Overrun"/)
  assert.match(dashboard, /<Metric label="Ad-hoc planned · recorded"/)
})

test('MYD-34: the My hours row of a person and month equals their Team Capacity row cell by cell — also for a month of Historical hours (TC-MYD-20)', () => {
  const { rows } = myHoursRows({ items, month: '2026-10', settings, names: ['Ana'], now })
  assert.deepEqual(rows.map((entry) => entry.month), ['2026-10', '2026-09', '2026-08', '2026-07', '2026-06', '2026-05', '2026-04'], 'the header month, then the six before it, newest first')
  for (const entry of rows) {
    // The page's call: everyone of the team, the month of the top bar.
    const page = teamCapacity({ items, month: entry.month, settings, people: ['Ana', 'Ben'], now }).rows.find((row) => row.name === 'Ana')
    assert.ok(entry.row && page, entry.month)
    for (const spec of specs) assert.deepEqual([spec.id, spec.text(entry.row), spec.value(entry.row)], [spec.id, spec.text(page), spec.value(page)], `${entry.month} ${spec.label}`)
  }
  const october = rows[0].row
  assert.deepEqual([october.plannedHours, october.actualHours, october.adhocPlannedHours], [30, 16, 10])
  const september = rows[1].row
  assert.deepEqual([september.plannedHours, september.actualHours, september.history], [50, 44, true])
  assert.equal(specs.find((spec) => spec.id === 'adhocPlanned').text(september), '—', 'Historical hours carry no ad-hoc mark')
  assert.equal(specs.find((spec) => spec.id === 'adhocPlanned').text(october), '10')
})

test('MYD-34: a month without a row gives the reason of CAP-56 instead of 0 h; a person with no Tasks still gets Team Capacity\'s row (CAP-71) (TC-MYD-20)', () => {
  const removed = myHoursRows({ items, month: '2026-10', settings, names: ['Gus'], now }).rows
  assert.ok(removed.every((entry) => !entry.row && /No month Time Writing Task of yours/.test(entry.reason)), 'marked removed in People: no row, the reason of CAP-56')
  const nobody = myHoursRows({ items, month: '2026-10', settings, names: ['Zed'], now }).rows
  assert.ok(nobody.every((entry) => entry.row && entry.row.plannedHours === 0 && entry.row.planStatus === 'Planning not completed'), 'no Tasks: the row with 0 h and Planning not completed')
})

test('MYD-34: a person under two Assigned To spellings that Team Capacity keeps apart gets a row for each, named — no spelling\'s hours dropped (TC-MYD-20)', () => {
  const two = [...items, task(35, 21, 'Ana C.', 'October 2026', 12, 9)]
  const rows = myHoursRows({ items: two, month: '2026-10', settings, names: ['Ana', 'Ana C.'], now }).rows
  const october = rows.filter((entry) => entry.month === '2026-10')
  assert.deepEqual(october.map((entry) => [entry.name, entry.row.plannedHours, entry.row.actualHours]), [['Ana', 30, 16], ['Ana C.', 12, 9]], 'both spellings, their hours not added into one capacity and not dropped')
  const august = rows.filter((entry) => entry.month === '2026-08')
  assert.deepEqual(august.map((entry) => [entry.name, entry.row.plannedHours]), [['Ana', 40], ['Ana C.', 0]], 'a month of one spelling still shows both rows of the model')
  // One name stays one row, with no name shown.
  assert.ok(myHoursRows({ items: two, month: '2026-10', settings, names: ['Ana'], now }).rows.every((entry) => entry.name === undefined && entry.row))
})

test('MYD-34: another person\'s hours are never in My hours — a colleague sharing no name gets no row (TC-MYD-20)', () => {
  const rows = myHoursRows({ items, month: '2026-10', settings, names: ['Ben'], now }).rows
  assert.equal(rows.filter((entry) => entry.month === '2026-10').length, 1)
  assert.deepEqual([rows[0].row.name, rows[0].row.plannedHours], ['Ben', 15])
})

test('MYD-34: My dashboard hands MyHoursTable the same report items as Team Capacity — the Historical hours merged in before the cut-off (CAP-79) (TC-MYD-20)', () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
  const pages = read('../src/AppPages.tsx')
  assert.match(pages, /<MyDashboardPage month=\{month\} azure=\{reportAzure\}/)
  assert.match(pages, /<TeamCapacityPage key=\{`teamcapacity:\$\{pageVisit\}`\} azure=\{reportAzure\}/)
  assert.match(read('../src/pages/MyDashboardPage.tsx'), /<MyHoursTable items=\{azure\.items\}/)
})
