import test from 'node:test'
import assert from 'node:assert/strict'
import { initiativeRecords } from '../src/aiInitiatives.ts'
import { improvementRecords } from '../src/improvements.ts'
import { mergeOnDemandText, parseOnDemandPage, serializeOnDemandPage } from '../src/onDemand.ts'
import { meetingRisks } from '../src/piMeeting.ts'
import { builtInFieldSetup } from '../src/recordFields.ts'
import { maxRecordCharts, movedIds } from '../src/records.ts'
import { recordsInsightPage, recordsPageId } from '../src/recordsInsights.ts'
import { riskRecords } from '../src/risks.ts'
import { appShellSource } from './app-shell-source.mjs'

// REC-10…REC-17 The On-Demand features on the records pages: the order set by the managers and the charts of the
// Insights tab, both kept in the kind's own data file (schema 3). Synthetic names and data only.
const risks = riskRecords
const tia = 'Tia Member', tom = 'Tom Owner', ken = 'Ken Ito'
const at = (day, time = '09:00:00') => `2026-12-${String(day).padStart(2, '0')}T${time}Z`
const rid = (n) => `r-${String(n).padStart(12, '0')}`
const draft = (title, extra = {}) => ({ title, description: '', features: [], ...extra })
const severity = { key: 'f-000000000001', label: 'Severity', type: 'fixed', mode: 'optional', values: [{ key: 'v-000000000001', label: 'Low' }, { key: 'v-000000000002', label: 'High' }] }
const chart = (id, title, extra = {}) => ({ id, title, type: 'bar', category: 'status', second: '', measure: 'count', value: '', filters: [], sort: 'value', ...extra })
// Three risks of Tia, recorded on 1, 2 and 3 December.
function three(file = risks.empty()) {
  return risks.add(file, [draft('Supplier delay'), draft('Calibration gap'), draft('Label printer down')], tia, at(1), [rid(1), rid(2), rid(3)])
}
const titles = (entries) => entries.map((entry) => entry.title)
const json = (file) => JSON.parse(risks.serialize(file))

test('REC-11, REC-12: the order — set by a manager, schema 3 only while it is set, read back byte for byte; entries recorded later follow, oldest first; a removal leaves it (TC-REC-12)', () => {
  let file = three()
  const before = risks.serialize(file)
  assert.equal(JSON.parse(before).schema, 1, 'no order: the file as released')
  assert.deepEqual(titles(risks.inOrder(file)), titles(risks.listed(file)), 'no order: as listed')
  file = risks.setOrder(file, [rid(3), rid(1), rid(2)], tom, at(4))
  const text = risks.serialize(file)
  const written = JSON.parse(text)
  assert.equal(written.schema, 3)
  assert.deepEqual(Object.keys(written), ['schema', 'kind', 'order', 'risks'])
  assert.deepEqual(written.order, { ids: [rid(3), rid(1), rid(2)], changedAt: at(4), changedBy: tom })
  assert.equal(risks.serialize(risks.parse(text)), text, 'byte for byte')
  assert.deepEqual(titles(risks.inOrder(risks.parse(text))), ['Label printer down', 'Supplier delay', 'Calibration gap'])
  // A new entry goes to the end (it is not written into the order).
  file = risks.add(risks.parse(text), [draft('New one'), draft('Newer one')], ken, at(5), [rid(5), rid(4)])
  assert.deepEqual(titles(risks.inOrder(file)), ['Label printer down', 'Supplier delay', 'Calibration gap', 'Newer one', 'New one'])
  assert.deepEqual(json(file).order.ids, [rid(3), rid(1), rid(2)])
  // A removed entry leaves the order; with every ordered entry removed the order goes and the file is schema 1 again.
  file = risks.remove(file, rid(1), tom, at(6))
  assert.deepEqual(json(file).order.ids, [rid(3), rid(2)])
  file = risks.remove(risks.remove(risks.parse(risks.serialize(file)), rid(3), tom, at(6)), rid(2), tom, at(6))
  assert.equal(json(file).schema, 1)
  assert.equal(json(file).order, undefined)
  // Close keeps the place.
  let closed = risks.close(risks.setOrder(three(), [rid(2), rid(1), rid(3)], tom, at(4)), rid(2), tom, at(5))
  assert.deepEqual(titles(risks.inOrder(closed)), ['Calibration gap', 'Supplier delay', 'Label printer down'])
  // With a field setup: schema 3 with the setup, kept by a save of the fields.
  closed = risks.setFields(closed, { fields: [...builtInFieldSetup(risks.spec).fields, severity] }, 'Ada Admin', at(6)).file
  assert.deepEqual(Object.keys(json(closed)), ['schema', 'kind', 'setup', 'order', 'risks'])
  assert.deepEqual(json(closed).order.ids, [rid(2), rid(1), rid(3)])
})

test('REC-11: an entry moved before or after another (movedIds)', () => {
  assert.deepEqual(movedIds(['a', 'b', 'c', 'd'], 'c', 'b'), ['a', 'c', 'b', 'd'])
  assert.deepEqual(movedIds(['a', 'b', 'c', 'd'], 'a', 'c', true), ['b', 'c', 'a', 'd'])
  assert.deepEqual(movedIds(['a', 'b'], 'x', 'a'), ['a', 'b'])
  assert.deepEqual(movedIds(['a', 'b'], 'a', 'a'), ['a', 'b'])
})

test('REC-12, REC-14: schema 3 is read strictly — the order and the charts; any other schema refused (TC-REC-14)', () => {
  const good = json(risks.setCharts(risks.setOrder(three(), [rid(1), rid(2)], tom, at(4)), { charts: [chart('i1', 'By status')] }, tom, at(4)))
  assert.doesNotThrow(() => risks.parse(JSON.stringify(good)))
  const bad = (change, pattern) => { const file = structuredClone(good); change(file); assert.throws(() => risks.parse(JSON.stringify(file)), pattern) }
  bad((file) => { delete file.order; delete file.insights }, /another schema \(schema 3 without its order or charts\)/)
  bad((file) => { file.schema = 4 }, /another schema \(this app reads schema 1, 2 and 3\)/)
  bad((file) => { file.extra = 1 }, /no list of risks/)
  bad((file) => { file.order.ids.push(rid(9)) }, /an id that is not a risk of the file/)
  bad((file) => { file.order.ids.push(rid(1)) }, /names r-000000000001 twice/)
  bad((file) => { file.order.ids = [] }, /not \{ ids, changedAt, changedBy \}/)
  bad((file) => { file.order.note = 'x' }, /not \{ ids, changedAt, changedBy \}/)
  bad((file) => { file.order.changedBy = 'tom@example.com' }, /does not say who set it/)
  bad((file) => { file.risks[0] = { id: rid(1), removedAt: at(5), removedBy: tom } }, /an id that is not a risk of the file/)
  bad((file) => { file.insights.charts[0].type = 'radar' }, /a chart or table of its Insights is not usable/)
  bad((file) => { file.insights.charts[0].unknown = true }, /a chart or table of its Insights is not usable/)
  bad((file) => { file.insights.charts.push({ ...file.insights.charts[0] }) }, /not usable/)
  bad((file) => { file.insights.charts[0].title = 'Ask tom@example.com' }, /its Insights hold an e-mail address/)
  bad((file) => { file.insights.charts[0].title = `ghp_${'a1'.repeat(20)}` }, /its Insights hold what looks like a GitHub token/)
  bad((file) => { file.insights.charts = Array.from({ length: maxRecordCharts + 1 }, (_, n) => chart(`i${n}`, `C${n}`)) }, /more than 40 charts/)
  bad((file) => { file.insights.colors = { High: 'red' } }, /colours of its Insights are not usable/)
  bad((file) => { file.insights.filters = { fields: [] } }, /filter row of its Insights is not usable/)
  bad((file) => { file.insights.charts = [] }, /its Insights are empty/)
  bad((file) => { delete file.insights.changedAt }, /do not say who changed them/)
  bad((file) => { file.insights.owner = tom }, /not \{ charts, colors, filters, changedAt, changedBy \}/)
  // The other kinds read schema 3 the same way.
  const improvement = improvementRecords.setOrder(improvementRecords.add(improvementRecords.empty(), [draft('Faster rig')], tia, at(1), ['i-000000000001']), ['i-000000000001'], tom, at(2))
  assert.equal(JSON.parse(improvementRecords.serialize(improvement)).schema, 3)
  assert.equal(improvementRecords.serialize(improvementRecords.parse(improvementRecords.serialize(improvement))), improvementRecords.serialize(improvement))
})

test('REC-13, REC-14: the charts — normalised as the On-Demand reader keeps them, refused with an e-mail address, a secret or more than 40; colours and filter row kept; dropped when empty (TC-REC-14)', () => {
  let file = risks.setCharts(three(), { charts: [chart('i1', '  By   status ', { sort: 'label', options: {} })], colors: { Open: 2 }, filters: { period: 'recorded-on', fields: ['status'] } }, tom, at(4))
  const written = json(file)
  assert.deepEqual(written.insights, { charts: [{ id: 'i1', title: 'By status', type: 'bar', category: 'status', measure: 'count', sort: 'label' }], colors: { Open: 2 }, filters: { period: 'recorded-on', fields: ['status'] }, changedAt: at(4), changedBy: tom })
  assert.equal(risks.serialize(risks.parse(risks.serialize(file))), risks.serialize(file))
  assert.deepEqual(risks.chartsOf(risks.parse(risks.serialize(file))).charts.map((entry) => entry.title), ['By status'])
  assert.throws(() => risks.setCharts(file, { charts: [chart('i2', 'Mail tom@example.com')] }, tom, at(5)), /Not saved: the Insights hold an e-mail address/)
  assert.throws(() => risks.setCharts(file, { charts: [chart('i2', `Bearer ${'abc123'.repeat(5)}`)] }, tom, at(5)), /Not saved: the Insights hold what looks like a Bearer token/)
  assert.throws(() => risks.setCharts(file, { charts: Array.from({ length: 41 }, (_, n) => chart(`i${n}`, `C${n}`)) }, tom, at(5)), /up to 40 charts/)
  assert.throws(() => risks.setCharts(file, { charts: [] }, 'tom@example.com', at(5)), /your name is not known/)
  // Every chart removed and no colours or filter row: the charts leave the file (schema 1 again).
  file = risks.setCharts(file, { charts: [] }, tom, at(6))
  assert.equal(json(file).schema, 1)
  assert.equal(risks.chartsOf(file), null)
})

test('REC-15: two saves meanwhile — the order is one entry (the side that changed it, the later save where both did), removals leave it, new entries follow; the charts merge as an On-Demand page (TC-REC-15)', () => {
  const base = risks.serialize(three())
  const ordered = (ids, when) => risks.serialize(risks.setOrder(risks.parse(base), ids, tom, when))
  // Only one side set an order: it is kept, whatever the other side did with the entries.
  const theirsAdded = risks.serialize(risks.add(risks.parse(base), [draft('Added meanwhile')], ken, at(5), [rid(7)]))
  let merged = risks.parse(risks.mergeText(base, ordered([rid(2), rid(3), rid(1)], at(4)), theirsAdded, true))
  assert.deepEqual(titles(risks.inOrder(merged)), ['Calibration gap', 'Label printer down', 'Supplier delay', 'Added meanwhile'])
  // Both set an order: the later save's, never mixed.
  merged = risks.parse(risks.mergeText(base, ordered([rid(2), rid(3), rid(1)], at(4)), ordered([rid(1), rid(3), rid(2)], at(5)), true))
  assert.deepEqual(risks.orderOf(merged).ids, [rid(2), rid(3), rid(1)])
  merged = risks.parse(risks.mergeText(base, ordered([rid(2), rid(3), rid(1)], at(4)), ordered([rid(1), rid(3), rid(2)], at(5)), false))
  assert.deepEqual(risks.orderOf(merged).ids, [rid(1), rid(3), rid(2)])
  // A removal meanwhile takes its entry out of my order (a removal always wins, GIT-17).
  const theirsRemoved = risks.serialize(risks.remove(risks.parse(base), rid(3), ken, at(5)))
  merged = risks.parse(risks.mergeText(base, ordered([rid(3), rid(2), rid(1)], at(4)), theirsRemoved, true))
  assert.deepEqual(risks.orderOf(merged).ids, [rid(2), rid(1)])
  // The charts: one side's change kept with the other side's order; both changed different charts — both kept.
  const withCharts = (charts, when, file = base) => risks.serialize(risks.setCharts(risks.parse(file), { charts }, tom, when))
  const start = withCharts([chart('i1', 'One')], at(3))
  const theirsOrder = risks.serialize(risks.setOrder(risks.parse(start), [rid(1), rid(2), rid(3)], ken, at(5)))
  merged = risks.parse(risks.mergeText(start, withCharts([chart('i1', 'One'), chart('i2', 'Mine')], at(4), start), theirsOrder, true))
  assert.deepEqual(risks.chartsOf(merged).charts.map((entry) => entry.title), ['One', 'Mine'])
  assert.deepEqual(risks.orderOf(merged).ids, [rid(1), rid(2), rid(3)])
  const theirsCharts = withCharts([chart('i1', 'One'), chart('i3', 'Theirs')], at(5), start)
  merged = risks.parse(risks.mergeText(start, withCharts([chart('i1', 'One'), chart('i2', 'Mine')], at(4), start), theirsCharts, false))
  assert.deepEqual(risks.chartsOf(merged).charts.map((entry) => entry.title).sort(), ['Mine', 'One', 'Theirs'])
  assert.equal(risks.chartsOf(merged).changedAt, at(5))
  // The same chart changed on both sides: the later save's.
  merged = risks.parse(risks.mergeText(start, withCharts([chart('i1', 'Mine')], at(4), start), withCharts([chart('i1', 'Theirs')], at(5), start), true))
  assert.deepEqual(risks.chartsOf(merged).charts.map((entry) => entry.title), ['Mine'])
})

test('REC-15: the On-Demand page merge still merges its insights by id (mergeInsightParts shared)', () => {
  const page = (insights) => serializeOnDemandPage({ ...parseOnDemandPage(JSON.stringify({ schema: 1, kind: 'on-demand-page', id: 'p', name: 'P', columns: [{ id: 'c1', name: 'A', type: 'text' }], rows: [], insights })), sample: undefined }, { fill: false })
  const base = page([chart('i1', 'One', { category: 'c1' })])
  const merged = parseOnDemandPage(mergeOnDemandText(base, page([chart('i1', 'One', { category: 'c1' }), chart('i2', 'Two', { category: 'c1' })]), page([chart('i1', 'Changed', { category: 'c1' })]), true))
  assert.deepEqual(merged.insights.map((entry) => entry.title), ['Changed', 'Two'])
})

test('REC-13: the Insights page of a kind — a column per field shown (dropdowns as Dropdown, Features as Multi-select), Recorded by / Recorded / Last changed / Closed, a row per entry in the order (TC-REC-13)', () => {
  let file = risks.setFields(risks.empty(), { fields: [...builtInFieldSetup(risks.spec).fields, severity, { key: 'f-000000000002', label: 'Cost', type: 'number', mode: 'optional' }, { key: 'f-000000000003', label: 'Secret note', type: 'text', mode: 'hidden' }] }, 'Ada Admin', at(1)).file
  file = risks.add(file, [draft('Supplier delay', { features: [{ id: 205, title: 'Lab rig upgrade' }], values: { [severity.key]: 'v-000000000002', 'f-000000000002': '1200' } }), draft('Calibration gap')], tia, at(2), [rid(1), rid(2)])
  file = risks.close(file, rid(2), tom, at(3))
  const setup = risks.setupOf(file)
  const page = recordsInsightPage(risks, file, setup, { charts: [chart('i1', 'By severity', { category: severity.key })], changedAt: at(4), changedBy: tom })
  assert.equal(page.id, recordsPageId('risks'))
  assert.deepEqual(page.columns.map((column) => [column.id, column.name, column.type]), [
    ['title', 'Risk category', 'text'], ['description', 'Description', 'longtext'], ['features', 'Features', 'multi'], ['status', 'Status', 'dropdown'], [severity.key, 'Severity', 'dropdown'], ['f-000000000002', 'Cost', 'number'],
    ['recorded-by', 'Recorded by', 'dropdown'], ['recorded-on', 'Recorded', 'date'], ['changed-on', 'Last changed', 'date'], ['closed-on', 'Closed', 'date'],
  ])
  assert.deepEqual(page.columns.find((column) => column.id === 'status').options, ['Open', 'Closed'])
  assert.deepEqual(page.columns.find((column) => column.id === severity.key).options, ['Low', 'High'])
  const [first, second] = page.rows
  assert.deepEqual(first.cells, { title: 'Supplier delay', features: ['#205 Lab rig upgrade'], status: 'Open', [severity.key]: 'High', 'f-000000000002': '1200', 'recorded-by': tia, 'recorded-on': '2026-12-02' })
  assert.deepEqual([second.cells.status, second.cells['closed-on']], ['Closed', '2026-12-03'])
  assert.deepEqual(page.insights.map((entry) => entry.title), ['By severity'])
  // An AI initiative has no Closed column (its statuses are its own).
  assert.equal(recordsInsightPage(initiativeRecords, initiativeRecords.empty(), initiativeRecords.setupOf(null), null).columns.some((column) => column.id === 'closed-on'), false)
})

test('REC-16: the Risks slide keeps the order the managers set; without one by the recorder, then the day (TC-REC-16)', () => {
  const risk = (id, title, by, day) => ({ id, title, description: '', features: [], by, at: at(day) })
  const meeting = (extra) => ({ pi: 'PI 2026.4', builtAt: at(9), builtBy: tom, start: '2026-10-01', features: [], risks: [risk(rid(3), 'Third', tia, 3), risk(rid(1), 'First', ken, 1), risk(rid(2), 'Second', tia, 2)], ...extra })
  assert.deepEqual(meetingRisks(meeting({ risksOrdered: true })).map((entry) => entry.title), ['Third', 'First', 'Second'])
  assert.deepEqual(meetingRisks(meeting({})).map((entry) => entry.title), ['First', 'Second', 'Third'])
})

test('REC-17: the Insights tab is loaded on demand — the page imports it only with import(), and the main script does not import the records page or its Insights (TC-REC-17)', async () => {
  const { readFileSync } = await import('node:fs')
  const page = readFileSync(new URL('../src/pages/RecordsPage.tsx', import.meta.url), 'utf8')
  assert.match(page, /lazy\(\(\) => import\('\.\/RecordsInsights'\)\)/)
  assert.doesNotMatch(page, /^import [^\n]*(RecordsInsights|OnDemandInsights|recordsInsights)/m)
  const app = appShellSource()
  assert.doesNotMatch(app, /^import [^\n]*(RecordsPage|RecordsInsights|recordsInsights)'/m)
  assert.match(app, /lazy\(\(\) => import\('\.\/pages\/RecordsPage'\)/)
})
