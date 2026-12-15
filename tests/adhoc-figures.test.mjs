import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { defaultCapacitySettings } from '../src/capacity.ts'
import { adhocSums, teamCapacity } from '../src/teamCapacity.ts'
import { applyFilter, noFilter, personMonths, totals } from '../src/dashboard.ts'
import { azureInsights } from '../src/azureInsights.ts'
import { adhocFigures, adhocHoursOf, adhocHoursText, adhocShareHint, adhocShareText, isAdhocTagged, isImportedRow } from '../src/adhocFigures.ts'
import { tableCsv } from '../src/tableDefaults.ts'

// CAP-86, MYD-32, ACT-53 (product owner, 12 Dec 2026): the ad-hoc plan and actual — the Original Estimate and Completed
// Work of month Tasks tagged ad-hoc among the hours each page counts — and their share of all planned / actual hours.
// Synthetic data only.
const item = (id, workItemType, title, fields = {}) => ({
  id, key: `org/project/${id}`, workItemType, title, state: 'Active', tags: '', assignedTo: '',
  areaPath: '', iterationPath: '', organization: 'org', project: 'project', syncedAt: '', url: '', ...fields,
})
const task = (id, parentId, assignedTo, originalEstimate, completedWork, fields) => item(id, 'Task', 'October 2026 | Time Writing', { parentId, assignedTo, originalEstimate, completedWork, ...fields })
const items = [
  item(1, 'Epic', 'Stream A'), item(2, 'Epic', 'Stream B'), item(90, 'Epic', 'Holidays and Training'),
  item(11, 'Feature', 'Release A', { parentId: 1 }), item(12, 'Feature', 'Release B', { parentId: 2 }),
  item(21, 'User Story', 'Release A - Time Writing', { parentId: 11 }), item(22, 'User Story', 'Release B - Time Writing', { parentId: 12 }),
  item(91, 'Feature', 'Ana - PTO', { parentId: 90 }),
  task(31, 21, 'Ana', 20, 10),
  task(32, 22, 'Ana', 10, 6, { tags: 'ad-hoc' }),
  task(33, 21, 'Ben', 15, 4),
  // An ad-hoc Task with Completed Work only (MON-15), the tag in another letter case.
  task(34, 22, 'Ben', undefined, 5, { tags: 'Support; Ad-Hoc' }),
  // Leave tagged ad-hoc (a leave row added after the lock): leave stays out of planned and actual work (CAP-64).
  task(95, 91, 'Ana', 8, 8, { tags: 'ad-hoc' }),
]
const settings = { ...defaultCapacitySettings, absenceEpicId: 90, defaultJoinedOn: '2026-01-01', profiles: { Ana: { region: 'India', role: 'QE' }, Ben: { region: 'Netherlands', role: 'QE' }, Cora: { region: 'India', role: 'QE' } } }
const input = { items, month: '2026-10', settings, people: ['Cora'] }
// A month before the history cut-off: its hours are the imported rows (HIS-05), which carry no ad-hoc mark (CAP-79).
const history = [...items, item(-7, 'Feature', 'Imported activity', { organization: 'history', parentId: 1 }), item(-8, 'Task', 'September 2026 | Imported activity', { organization: 'history', parentId: -7, assignedTo: 'Ana', originalEstimate: 50, completedWork: 40, tags: 'History import' })]

test('CAP-86: Team Capacity — each member\'s ad-hoc plan and actual with their share of the member\'s planned and actual work; leave left out; "—" when a total is 0 h (TC-CAP-57)', () => {
  const model = teamCapacity(input)
  const by = Object.fromEntries(model.rows.map((row) => [row.name, row]))
  assert.deepEqual([by.Ana.plannedHours, by.Ana.adhocPlannedHours, by.Ana.actualHours, by.Ana.adhocActualHours], [30, 10, 16, 6], 'Ana: the ad-hoc Task inside planned and actual work, the ad-hoc leave not counted')
  assert.deepEqual([by.Ben.plannedHours, by.Ben.adhocPlannedHours, by.Ben.actualHours, by.Ben.adhocActualHours], [15, 0, 9, 5])
  const figures = (row) => adhocFigures({ planned: row.plannedHours, actual: row.actualHours, adhocPlanned: row.adhocPlannedHours, adhocActual: row.adhocActualHours, history: model.history })
  assert.deepEqual(figures(by.Ana), { plannedHours: 10, actualHours: 6, planShare: 33.3, actualShare: 37.5 })
  assert.deepEqual(figures(by.Ben), { plannedHours: 0, actualHours: 5, planShare: 0, actualShare: 55.6 })
  // Cora has no work in the month: her shares cannot be told — "—", never 0 % or an infinite percentage.
  assert.deepEqual(figures(by.Cora), { plannedHours: 0, actualHours: 0, planShare: null, actualShare: null })
  assert.equal(adhocShareText(figures(by.Cora).planShare), '—')
  assert.equal(model.history, false)
})

test('CAP-86: the Total / team row, the tiles and the group subtotals use the same sums; the Stream filter narrows the ad-hoc hours with the work hours (TC-CAP-57)', () => {
  const model = teamCapacity(input)
  assert.deepEqual(model.adhocTotals, { plannedHours: 45, actualHours: 25, adhocPlannedHours: 10, adhocActualHours: 11 })
  assert.deepEqual(adhocFigures({ planned: 45, actual: 25, adhocPlanned: 10, adhocActual: 11 }), { plannedHours: 10, actualHours: 11, planShare: 22.2, actualShare: 44 }, 'the team share from the summed hours, not the mean of the members\' shares')
  const india = adhocSums(model.rows.filter((row) => row.region === 'India')), netherlands = adhocSums(model.rows.filter((row) => row.region === 'Netherlands'))
  assert.deepEqual(india, { plannedHours: 30, actualHours: 16, adhocPlannedHours: 10, adhocActualHours: 6 })
  for (const key of Object.keys(india)) assert.equal(india[key] + netherlands[key], model.adhocTotals[key], `the groups' ${key} add up to the Total / team row`)
  // Stream B only: Ana's planned work is her ad-hoc Task (100 %); Ben has no estimate there (planned 0 h: "—").
  const streamB = teamCapacity(input, { streams: ['org/project/2'] })
  const ana = streamB.rows.find((row) => row.name === 'Ana'), ben = streamB.rows.find((row) => row.name === 'Ben')
  assert.deepEqual([ana.plannedHours, ana.adhocPlannedHours], [10, 10])
  assert.equal(adhocFigures({ planned: ben.plannedHours, actual: ben.actualHours, adhocPlanned: ben.adhocPlannedHours, adhocActual: ben.adhocActualHours }).planShare, null)
  assert.equal(adhocFigures({ planned: ben.plannedHours, actual: ben.actualHours, adhocPlanned: ben.adhocPlannedHours, adhocActual: ben.adhocActualHours }).actualShare, 100)
  // Stream A only: no ad-hoc Task there.
  assert.deepEqual(teamCapacity(input, { streams: ['org/project/1'] }).adhocTotals, { plannedHours: 35, actualHours: 14, adhocPlannedHours: 0, adhocActualHours: 0 })
})

test('CAP-86: a month whose hours come from imported Historical hours shows every ad-hoc figure as "—"; those hours still count in the totals (TC-CAP-57)', () => {
  const model = teamCapacity({ ...input, items: history, month: '2026-09' })
  assert.equal(model.history, true)
  assert.equal(model.totals.plannedHours, 50, 'the imported hours count in Planned work (CAP-79)')
  const team = adhocFigures({ planned: model.adhocTotals.plannedHours, actual: model.adhocTotals.actualHours, adhocPlanned: model.adhocTotals.adhocPlannedHours, adhocActual: model.adhocTotals.adhocActualHours, history: model.history })
  assert.deepEqual(team, { plannedHours: null, actualHours: null, planShare: null, actualShare: null })
  assert.deepEqual([adhocHoursText(team.plannedHours), adhocShareText(team.planShare), adhocShareHint(team.actualShare, 'actual work')], ['—', '—', '— of actual work'])
  assert.equal(isImportedRow({ id: -8, organization: 'history' }), true)
  assert.equal(isImportedRow({ id: 8, organization: 'org' }), false)
})

test('CAP-86: Team Capacity page — two tiles next to Planned work / Actual work, four Team workload columns (per member, Total, group subtotal) and the CSV export with the other columns\' neutralising (TC-CAP-57)', () => {
  const page = readFileSync(new URL('../src/pages/TeamCapacityPage.tsx', import.meta.url), 'utf8')
  const tiles = page.slice(page.indexOf('<Metrics people='), page.indexOf('</Metrics>'))
  assert.ok(tiles.indexOf('label="Planned work (h)"') < tiles.indexOf('label="Ad-hoc plan (h)"') && tiles.indexOf('label="Ad-hoc plan (h)"') < tiles.indexOf('label="Actual work (h)"'), 'Ad-hoc plan after Planned work')
  assert.ok(tiles.indexOf('label="Actual work (h)"') < tiles.indexOf('label="Ad-hoc actual (h)"'), 'Ad-hoc actual after Actual work')
  // MYD-34: the four columns are in the shared definition (right-aligned, the unit in the header) and exported as numbers.
  const specs = readFileSync(new URL('../src/teamCapacityColumnSpecs.ts', import.meta.url), 'utf8'), builder = readFileSync(new URL('../src/teamCapacityColumns.tsx', import.meta.url), 'utf8')
  for (const [id, label] of [['adhocPlanned', 'Ad-hoc plan (h)'], ['adhocPlanShare', 'Ad-hoc plan (%)'], ['adhocActual', 'Ad-hoc actual (h)'], ['adhocActualShare', 'Ad-hoc actual (%)']]) {
    assert.match(specs, new RegExp(`\\{ id: '${id}', label: '${label.replace(/[()%]/g, '\\$&')}'[^\\n]*kind: 'adhoc', align: 'right'`), `${label}: a right-aligned column with its unit in the header`)
  }
  assert.match(builder, /spec\.kind === 'adhoc'\) return \{ \.\.\.column, render: row => adhocCell\(String\(spec\.text\(row\)\)\), exportValue: row => spec\.value\(row\) \?\? '—' \}/, 'an export value')
  assert.match(page, /groupTotals=\{rows => \(\{ \.\.\.figures\(capacitySums\(rows\)\), \.\.\.adhocValues\(adhocOf\(adhocSums\(rows\)\)\) \}\)\}/, 'the group subtotals')
  assert.match(page, /values: \{ \.\.\.figures\(totals\), \.\.\.adhocValues\(teamAdhoc\) \}, exportValues: \{ \.\.\.adhocExport\(teamAdhoc\),/, 'the Total / team row, also exported')
  // The CSV goes through the table's one export (tableCsv → csvCell): a formula-like text is neutralised in every column.
  assert.equal(tableCsv(['Ad-hoc plan (h)', 'Ad-hoc plan (%)'], [[10, 33.3], ['—', '—'], ['=HYPERLINK("x")', '@SUM(A1)']]), 'Ad-hoc plan (h),Ad-hoc plan (%)\r\n10,33.3\r\n—,—\r\n"\'=HYPERLINK(""x"")",\'@SUM(A1)')
})

test('MYD-32: My dashboard — the person\'s ad-hoc planned and recorded hours of the header month and each month of the table, with their share; Stream narrowing; "—" for 0 h and for a month of Historical hours (TC-MYD-17)', () => {
  const rows = personMonths(items, ['2026-10'], '2026-10-20', settings)
  const ana = totals(rows.filter((row) => row.person === 'Ana'))
  assert.deepEqual([ana.plan, ana.adhocPlan, ana.actual, ana.adhocActual, ana.imported], [30, 10, 16, 6, false], 'leave left out of planned, recorded and ad-hoc (CAP-64)')
  assert.deepEqual(adhocFigures({ planned: ana.plan, actual: ana.actual, adhocPlanned: ana.adhocPlan, adhocActual: ana.adhocActual, history: ana.imported }), { plannedHours: 10, actualHours: 6, planShare: 33.3, actualShare: 37.5 })
  const ben = totals(rows.filter((row) => row.person === 'Ben'))
  assert.deepEqual([ben.adhocPlan, ben.adhocActual], [0, 5])
  // A month with no hours of the person: "—" for both shares.
  const empty = totals([])
  assert.deepEqual(adhocFigures({ planned: empty.plan, actual: empty.actual, adhocPlanned: empty.adhocPlan, adhocActual: empty.adhocActual, history: empty.imported }), { plannedHours: 0, actualHours: 0, planShare: null, actualShare: null })
  // The Stream filter keeps a stream's project work and its ad-hoc part.
  const streamB = totals(applyFilter(rows, { ...noFilter, people: ['Ana'], streams: ['org/project/2'] }))
  assert.deepEqual([streamB.plan, streamB.adhocPlan, streamB.actual, streamB.adhocActual], [10, 10, 6, 6])
  // A month of imported Historical hours: the hours count, the ad-hoc figures are "—".
  const september = totals(personMonths(history, ['2026-09'], '2026-10-20', settings).filter((row) => row.person === 'Ana'))
  assert.deepEqual([september.plan, september.imported], [50, true])
  assert.equal(adhocFigures({ planned: september.plan, actual: september.actual, adhocPlanned: september.adhocPlan, adhocActual: september.adhocActual, history: september.imported }).plannedHours, null)
})

test('MYD-32: My hours keeps the ad-hoc planned and recorded figures and their share as a tile; the six-month table has the ad-hoc columns of Team Capacity (TC-MYD-17, TC-MYD-21)', () => {
  const page = readFileSync(new URL('../src/pages/MyDashboardPage.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(page, /label="Overrun · ad-hoc"/)
  assert.match(page, /<Metric label="Overrun" value=\{`\$\{formatHours\(problems\.overrun\.total\)\}h`\}/, 'Overrun stays its own figure')
  assert.match(page, /<Metric label="Ad-hoc planned · recorded" value=\{<span className="adhoc-figure">/)
  assert.match(page, /of planned · \$\{adhocShareText\(adhocNow\.actualShare\)\} of recorded/)
  // MYD-33: the table's ad-hoc columns are Team Capacity's own (one definition, units in the headers).
  const specs = readFileSync(new URL('../src/teamCapacityColumnSpecs.ts', import.meta.url), 'utf8')
  for (const header of ['Ad-hoc plan (h)', 'Ad-hoc plan (%)', 'Ad-hoc actual (h)', 'Ad-hoc actual (%)']) assert.ok(specs.includes(`label: '${header}'`), header)
  assert.match(readFileSync(new URL('../src/pages/MyHoursTable.tsx', import.meta.url), 'utf8'), /\.\.\.teamCapacityColumns\(context/)
})

test('ACT-53: Time Writing — the footer\'s ad-hoc planned and actual hours are the saved hours of the KPI cards (without leave and holidays) and their share; the Ad-hoc mark on ad-hoc rows, also before Save (TC-ACT-47)', () => {
  const mine = items.filter((entry) => entry.workItemType !== 'Task' || entry.assignedTo === 'Ana')
  const kpi = azureInsights(mine, '2026-10', '2026-10-20', settings)
  const adhoc = adhocHoursOf(kpi.monthlyTasks.filter((entry) => !kpi.absenceTasks.includes(entry)))
  assert.deepEqual([kpi.plan.value, kpi.actual.value, adhoc.planned, adhoc.actual], [30, 16, 10, 6], 'the ad-hoc leave is not counted')
  assert.deepEqual(adhocFigures({ planned: kpi.plan.value, actual: kpi.actual.value, adhocPlanned: adhoc.planned, adhocActual: adhoc.actual }), { plannedHours: 10, actualHours: 6, planShare: 33.3, actualShare: 37.5 })
  assert.deepEqual(adhocHoursOf([{ tags: 'Ad-Hoc', completedWork: 3 }, { tags: 'ad-hocx', originalEstimate: 4 }, { tags: '', originalEstimate: 9 }]), { planned: 0, actual: 3 })
  assert.equal(isAdhocTagged('Support; AD-HOC '), true)
  assert.equal(isAdhocTagged(undefined), false)
  const page = readFileSync(new URL('../src/pages/MyActivitiesPage.tsx', import.meta.url), 'utf8')
  assert.match(page, /const adhocMark = \(row: Row\) => row\.task \? adhocTask\(row\.task\) : planLocked/, 'a month Task tagged ad-hoc; a row to add once planning has locked (before Save)')
  assert.match(page, /className="act-kind act-adhoc"[^>]*>Ad-hoc<\/span>/)
  assert.match(page, /const adhocSaved = adhocHoursOf\(kpi\.monthlyTasks\.filter\(\(task\) => !kpi\.absenceTasks\.includes\(task\)\)\)/, 'saved hours only, leave and holidays left out')
  assert.match(page, /<Metric label="Ad-hoc planned \(h\)"[^\n]*adhocShareHint\(adhoc\.planShare, 'planned hours'\)/)
  assert.match(page, /<Metric label="Ad-hoc actual \(h\)"[^\n]*adhocShareHint\(adhoc\.actualShare, 'actual hours'\)/)
})

test('CAP-86, MYD-32, ACT-53: one ad-hoc colour token in the light and both dark theme blocks; the figures and the mark take it (TC-CAP-57)', () => {
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8')
  assert.equal((css.match(/--adhoc:#[0-9a-f]{6}; --adhoc-soft:#[0-9a-f]{6};/g) ?? []).length, 3, 'light, [data-theme="dark"] and prefers-color-scheme dark')
  const fresh = readFileSync(new URL('../src/fresh.css', import.meta.url), 'utf8')
  assert.match(fresh, /\.adhoc-figure,\.metric-grid strong \.adhoc-figure\{color:var\(--adhoc\)\}\.act-kind\.act-adhoc\{background:var\(--adhoc-soft\);color:var\(--adhoc\)\}/)
})
