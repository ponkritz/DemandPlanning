import test from 'node:test'
import assert from 'node:assert/strict'
import { hoursDataset, hoursLines } from '../src/dashboardHours.ts'
import { blockData, hoursSource, kpiValue, narrowRows, pageDataset } from '../src/dashboardPages.ts'
import { periodMonths } from '../src/dashboard.ts'
import { capacityContext } from '../src/capacity.ts'
import { sampleDataset, sampleProfiles } from '../src/sampleData.ts'
import { buildStandaloneHtml } from '../src/standaloneHtml.ts'
import { cutDashboard, cutLine, hoursChoicesText, hoursHidden, hoursNamesNote, hoursSampleNote, hoursSmallShownNote, safeHoursChoices, readCut, readHoursChoices, hoursChoicesOf, rememberHoursChoices, rememberedHoursChoices, hoursSampleRefusal, hoursSmallGroupsNote, hoursTotalsNote, sourcePage, withheldTitle } from '../src/publishData.ts'
import { formatShown, formatValue } from '../src/onDemandInsights.ts'
import { pivotData, pivotExport } from '../src/pivotTable.ts'
import { asInsight, summaryCsv, summaryRows } from '../src/dashboardPages.ts'

// OND-143 (product owner, 3 Dec 2026: option 2) The Time Writing hours in a published On-Demand Dashboard: only as
// totals by stream, Feature and month, without names — on the synthetic sample (six synthetic people).
const settings = capacityContext({ resourceProfiles: sampleProfiles })
const { items } = sampleDataset({ organization: 'Org', project: 'Quality', team: 'T' }, '2026-10')
const now = new Date('2026-10-20T10:00:00Z')
const period = { years: [2026], quarters: [], months: [] }
const months = periodMonths(period, 2026)
const lines = hoursLines(items, months, '2026-10-20', settings)
const people = Object.keys(sampleProfiles)
const block = (id, type, extra = {}) => ({ id, title: id, type, source: hoursSource, category: '', second: '', measure: 'sum', value: 'tw-booked', filters: [], sort: type === 'line' ? 'label' : 'value', period: 'tw-month', tab: '', ...extra })
const board = {
  schema: 1, kind: 'dashboard', id: 'hours-board', tabs: [],
  filters: [{ id: 'f1', source: hoursSource, column: 'tw-stream' }, { id: 'f2', source: hoursSource, column: 'tw-person' }],
  blocks: [
    block('Booked by stream and month', 'line', { category: 'tw-month', second: 'tw-stream' }),
    block('Planned hours', 'kpi', { value: 'tw-planned' }),
    block('Booked by team member', 'table', { category: 'tw-person' }),
    block('Booked by region', 'pie', { category: 'tw-region' }),
    block('India booked by stream', 'bar', { category: 'tw-stream', filters: [{ column: 'tw-role', values: ['QE'] }] }),
    block('Average booked', 'kpi', { measure: 'average' }),
  ],
}
const cut = (dashboard, choices = {}, data = lines) => cutDashboard({ name: 'Hours', description: '', dashboard, pageOf: () => null, period, choices, publishedBy: 'Publisher', now, at: 'now', hours: () => hoursDataset(data) })
const published = (file) => pageDataset(sourcePage(file.sources[0]))
const rounded = (data) => ({ categories: data.categories.map((entry) => entry.label), series: data.series.map((entry) => entry.label), values: data.values.map((row) => row.map((value) => value == null ? null : Math.round(value * 100) / 100)) })
const safeText = 'Time Writing hours: totals only, without names; figures from fewer than 3 people hidden; sample hours refused.'
const round2 = (value) => value == null || Number.isNaN(value) ? value : Math.round(value * 100) / 100
// The distinct people with hours (planned or booked) in the lines that pass `keep`.
const peopleIn = (keep, measure = 'booked') => new Set(lines.filter((line) => keep(line) && line[measure]).map((line) => line.person)).size

test('OND-143: a Stream × Month block over the Time Writing hours is published as totals equal to the app’s where 3 or more people booked them; no team member’s name is anywhere in the file (TC-OND-144)', async () => {
  assert.ok(lines.length > 40 && new Set(lines.map((line) => line.person)).size >= 3, 'the sample has hours of several synthetic people (Leads and Managers are not counted, CAP-50)')
  const file = cut(board, { f1: ['Content', 'DP'] })
  // Only the blocks that cannot show one person's hours, over a source of totals (no per-person row).
  assert.deepEqual(file.dashboard.blocks.map((entry) => entry.id), ['Booked by stream and month', 'Planned hours'])
  assert.deepEqual(file.dashboard.blocks.map((entry) => entry.source), ['page:time-writing-hours', 'page:time-writing-hours'])
  const [source] = file.sources
  assert.deepEqual(source.columns.map((column) => column.name), ['Stream', 'Month', 'Planned hours', 'Booked hours'], 'only the fields the blocks and the filter row use — never Team member, Region or Role')
  assert.deepEqual(file.dashboard.filters.map((filter) => [filter.id, filter.source, filter.column]), [['f1', 'page:time-writing-hours', 'tw-stream']], 'the Team member filter is not published')
  // One row per stream and month: the totals the blocks show.
  const keys = source.rows.map((row) => `${row.cells['tw-stream']}|${row.cells['tw-month']}`)
  assert.equal(new Set(keys).size, keys.length)
  assert.ok(source.rows.every((row) => ['Content', 'DP'].includes(row.cells['tw-stream'])), 'cut with the publisher’s Stream filter')
  assert.ok(source.rows.every((row) => Object.keys(row).join(',') === 'id,cells'), 'no who-added, no key')
  // The figures equal the app's where 3 or more people booked them (Content in Jun, Jul, Sep, Oct of the sample); a
  // stream and month of 1 or 2 people (every DP month, Content in May and Aug) is withheld — never 0 — and so is the
  // total over all of them (the Planned hours tile).
  const dataset = hoursDataset(lines)
  const original = board.blocks[0], shown = file.dashboard.blocks[0]
  const app = blockData(narrowRows(dataset, original, months, board.filters, { f1: ['Content', 'DP'] }).page, original)
  const viewer = blockData(narrowRows(published(file), shown, null, file.dashboard.filters, {}).page, shown)
  assert.deepEqual(rounded({ ...viewer, values: [] }), rounded({ ...app, values: [] }))
  let kept = 0, withheld = 0
  viewer.values.forEach((row, at) => row.forEach((value, col) => {
    const month = viewer.categories[at].key, stream = viewer.series[col].key
    const people = peopleIn((line) => line.stream === stream && line.month === month)
    if (Number.isNaN(value)) { withheld++; assert.ok(people > 0 && people < 3, `${stream} ${month}: withheld only when 1 or 2 people booked it`) }
    else { kept++; assert.equal(round2(value), round2(app.values[at][col]), `${stream} ${month}`); assert.ok(people >= 3 || value === 0, `${stream} ${month}: shown only with 3 or more people`) }
  }))
  assert.ok(kept >= 4 && withheld >= 4, `${kept} shown, ${withheld} withheld`)
  assert.ok(Number.isNaN(kpiValue(published(file).page, file.dashboard.blocks[1]).value), 'the tile over every stream and month includes a withheld figure')
  assert.equal(formatValue(kpiValue(published(file).page, file.dashboard.blocks[1]).value), hoursHidden)
  // The header and the pop-up say what was left out and why, that the hours are totals without names, and the rule.
  assert.deepEqual(file.meta.notes, [safeText, '4 blocks over the Time Writing hours per team member are not published: they show, filter or average hours by team member, region or role.', hoursTotalsNote, hoursSmallGroupsNote])
  assert.equal(cutLine(file), `Data published: Period: 2026 (whole year) · Oct 2026 is not finished · Stream: Content, DP · ${source.rows.length} of ${source.all} rows`)
  // No synthetic person's name anywhere in the file (its data and the whole HTML).
  const html = await buildStandaloneHtml(file, { js: 'void 0', css: 'body{}' })
  for (const name of people) assert.ok(!html.includes(name) && !JSON.stringify(file).includes(name), name)
  for (const region of ['India', 'Netherlands', 'US']) assert.ok(!source.rows.some((row) => Object.values(row.cells).includes(region)), region)
})

test('OND-143: a Team member, Region or Role ticked by the publisher in the filter row leaves every block over the hours out (TC-OND-144)', () => {
  for (const [column, value] of [['tw-person', 'Chen Wei'], ['tw-region', 'India'], ['tw-role', 'QE']]) {
    const file = cut({ ...board, filters: [{ id: 'f9', source: hoursSource, column }] }, { f9: [value] })
    assert.deepEqual(file.dashboard.blocks, [], column)
    assert.deepEqual(file.sources, [])
    assert.deepEqual(file.dashboard.filters, [])
    assert.deepEqual(file.meta.notes, [safeText, '6 blocks over the Time Writing hours per team member are not published: the filter row narrows them to a team member, region or role.'], column)
    assert.ok(!JSON.stringify(file).includes(value), `${value} is not in the file`)
  }
  // Not ticked: the filter is simply not offered in the file; the hours of everyone are published as totals.
  const open = cut(board)
  assert.deepEqual(open.dashboard.filters.map((filter) => filter.column), ['tw-stream'])
  assert.equal(open.dashboard.blocks.length, 2)
})

test('OND-143: a title or colour pin that names a team member is not published — the block left out, a Stream or Feature withheld; without the right nothing is published (TC-OND-144)', () => {
  const synthetic = [
    { person: 'Zoe Lind', region: 'US', role: 'QE', stream: 'DP', feature: 'DP | Help Zoe Lind | v1', month: '2026-09', planned: 10, booked: 8 },
    { person: 'zoe.lind@example.com', region: 'US', role: 'QE', stream: 'DP', feature: 'DP | Release | v2', month: '2026-09', planned: 5, booked: 5.5 },
    { person: 'Max Berg', region: 'India', role: 'QMS', stream: 'DP', feature: 'DP | Release | v2', month: '2026-09', planned: 20, booked: 19.25 },
  ]
  const dashboard = { schema: 1, kind: 'dashboard', id: 'hours-board', tabs: [], filters: [], colors: { 'Max Berg': 1, DP: 2 },
    blocks: [block('By Feature', 'table', { category: 'tw-feature' }), block('Max Berg booked', 'kpi')] }
  // A table page with the id the hours source would take: the hours take the next free one.
  const page = { schema: 1, kind: 'on-demand-page', id: 'time-writing-hours', name: 'Notes', description: '', keyPrefix: 'N', insights: [], columns: [{ id: 'n1', name: 'Topic', type: 'dropdown', options: ['A'], required: false }], rows: [{ id: 'r1', cells: { n1: 'A' } }] }
  const file = cutDashboard({ name: 'Hours', description: '', dashboard: { ...dashboard, blocks: [...dashboard.blocks, { ...block('Topics', 'kpi'), source: 'page:time-writing-hours', measure: 'count', value: '', period: '' }] }, pageOf: (id) => id === page.id ? page : null, period, choices: {}, publishedBy: 'Publisher', now, at: 'now', hours: () => hoursDataset(synthetic) })
  assert.deepEqual(file.dashboard.blocks.map((entry) => [entry.id, entry.source]), [['By Feature', 'page:time-writing-hours-2'], ['Topics', 'page:time-writing-hours']])
  const hours = file.sources.find((entry) => entry.id === 'time-writing-hours-2')
  // Both Features have the hours of 1 or 2 people (zoe.lind@example.com is Zoe Lind): withheld.
  assert.deepEqual(hours.rows.map((row) => [row.cells['tw-feature'], row.cells['tw-booked']]), [[withheldTitle, hoursHidden], ['DP | Release | v2', hoursHidden]])
  assert.deepEqual(file.dashboard.colors, { DP: 2 }, 'the pin named after a team member is dropped')
  for (const name of ['Zoe Lind', 'zoe.lind@example.com', 'Max Berg']) assert.ok(!JSON.stringify(file).includes(name), name)
  assert.deepEqual(file.meta.notes, [safeText, '1 block over the Time Writing hours per team member is not published: it shows, filters or averages hours by team member, region or role.', hoursTotalsNote, hoursSmallGroupsNote])
  // A publisher who may not see Team Capacity publishes no hours (DSH-16), and says why.
  const denied = cutDashboard({ name: 'Hours', description: '', dashboard, pageOf: () => null, period, choices: {}, publishedBy: 'Publisher', now, at: 'now', hours: () => ({ ...hoursDataset([]), problem: 'Not available for your role.' }) })
  assert.deepEqual([denied.dashboard.blocks, denied.sources], [[], []])
  assert.deepEqual(denied.meta.notes, ['2 blocks over the Time Writing hours are not published: Not available for your role.'])
})

// OND-143 (product owner, 3 Dec 2026: "Hide under 3 people", "Refuse sample hours") — synthetic lines with hours that
// appear nowhere else: stream Alpha in September has the hours of 2 people (Zoe Lind under her name and her e-mail, and
// Max Berg; and Ola Dahl under her profile's e-mail is Ola Dahl); every other stream and month has 3 or more people.
const small = [
  { person: 'Zoe Lind', stream: 'Alpha', month: '2026-09', planned: 11.13, booked: 13.37 },
  { person: 'zoe.lind@example.com', stream: 'Alpha', month: '2026-09', planned: 0, booked: 2.71 },
  { person: 'Max Berg', stream: 'Alpha', month: '2026-09', planned: 19.07, booked: 21.19 },
  { person: 'Ola Dahl', stream: 'Alpha', month: '2026-10', planned: 1, booked: 3.03 },
  { person: 'o.dahl@corp.example', stream: 'Alpha', month: '2026-10', planned: 1, booked: 4.04 },
  { person: 'Max Berg', stream: 'Alpha', month: '2026-10', planned: 1, booked: 5.05 },
  { person: 'Zoe Lind', stream: 'Alpha', month: '2026-10', planned: 1, booked: 6.06 },
  { person: 'Ana Moss', stream: 'Beta', month: '2026-09', planned: 1, booked: 10.11 },
  { person: 'Max Berg', stream: 'Beta', month: '2026-09', planned: 1, booked: 20.22 },
  { person: 'Ola Dahl', stream: 'Beta', month: '2026-09', planned: 1, booked: 30.33 },
  { person: 'Ana Moss', stream: 'Beta', month: '2026-10', planned: 1, booked: 7.07 },
  { person: 'Max Berg', stream: 'Beta', month: '2026-10', planned: 1, booked: 8.08 },
  { person: 'Zoe Lind', stream: 'Beta', month: '2026-10', planned: 1, booked: 9.09 },
].map((line) => ({ region: 'US', role: 'QE', feature: `${line.stream} | Work | v1`, ...line }))
const profiles = { 'Ola Dahl': { region: 'US', role: 'QE', email: 'o.dahl@corp.example' } }
const smallData = () => hoursDataset(small, { profiles })
const alphaSep = 13.37 + 2.71 + 21.19 // 37.27: Alpha, September — 2 people
const smallBoard = { schema: 1, kind: 'dashboard', id: 'hours-board', tabs: [], filters: [{ id: 'f1', source: hoursSource, column: 'tw-stream' }], blocks: [
  block('Booked by stream', 'bar', { category: 'tw-stream' }),
  block('Booked by month and stream', 'table', { category: 'tw-month', second: 'tw-stream' }),
  block('Booked hours', 'kpi'),
  block('Beta booked', 'kpi', { filters: [{ column: 'tw-stream', values: ['Beta'] }] }),
  block('Share by stream', 'bar', { category: 'tw-stream', options: { percent: true } }),
  block('Booked by stream and month (pivot)', 'table', { category: 'tw-stream', rows2: 'tw-month' }),
] }
const smallCut = (data = smallData(), dashboard = smallBoard) => cutDashboard({ name: 'Hours', description: '', dashboard, pageOf: () => null, period, choices: {}, publishedBy: 'Publisher', now, at: 'now', hours: () => data })
const viewOf = (file, id) => { const shown = file.dashboard.blocks.find((entry) => entry.id === id); return { shown, page: narrowRows(published(file), shown, null, file.dashboard.filters, {}).page } }
const numbersIn = (text) => new Set((text.match(/\d+(?:\.\d+)?/g) ?? []).map(Number))

test('OND-143: a cell from 1 or 2 people is published as “fewer than 3 people” and its hours appear nowhere in the file — two spellings of one person count once (TC-OND-144)', async () => {
  const file = smallCut()
  const [source] = file.sources
  const alpha = source.rows.find((row) => row.cells['tw-stream'] === 'Alpha' && row.cells['tw-month'] === '2026-09-01')
  assert.equal(alpha.cells['tw-booked'], hoursHidden, 'Zoe Lind and zoe.lind@example.com are one person: 2 people')
  assert.ok(!('tw-planned' in alpha.cells), 'no block uses the Planned hours')
  // Neither the cell's hours nor any person's hours of it are in the file's data or its HTML.
  const html = await buildStandaloneHtml(file, { js: 'void 0', css: 'body{}' })
  const json = JSON.stringify(file)
  for (const value of [alphaSep, 11.13 + 19.07, 13.37, 2.71, 21.19, 11.13, 19.07].map(round2)) {
    assert.ok(!numbersIn(json).has(value), `${value} is not in the file data`)
    assert.ok(!html.includes(String(value)), `${value} is not in the HTML`)
  }
  // The viewer draws it as missing (NaN, never 0) and says "fewer than 3 people" — in the bar, its tooltip and the table.
  const { shown, page } = viewOf(file, 'Booked by stream')
  const data = blockData(page, shown)
  const at = data.categories.findIndex((cat) => cat.key === 'Alpha')
  assert.ok(Number.isNaN(data.values[at][0]), 'Alpha is withheld: it includes September')
  assert.equal(formatShown(data.values[at][0]), 'fewer than 3 people')
  assert.equal(hoursHidden, 'fewer than 3 people')
  // The Rows tab and its Export: the row's hour cells read "fewer than 3 people".
  assert.ok(source.rows.filter((row) => row.cells['tw-booked'] === hoursHidden).length === 1)
  // An e-mail matched to a profile is that person: Alpha in October has 3 people (Ola Dahl twice, Max Berg, Zoe Lind).
  const october = source.rows.find((row) => row.cells['tw-stream'] === 'Alpha' && row.cells['tw-month'] === '2026-10-01')
  assert.equal(october.cells['tw-booked'], String(round2(3.03 + 4.04 + 5.05 + 6.06)))
  // Without the profile, o.dahl@corp.example would read as "o dahl", another person — 4 then; with it, Ola Dahl: still 3.
  assert.equal(hoursDataset(small).samePerson('o.dahl@corp.example'), 'o dahl')
  assert.equal(smallData().samePerson('o.dahl@corp.example'), 'ola dahl')
  assert.equal(smallData().samePerson('zoe.lind@example.com'), 'zoe lind')
  // Each measure is counted on its own: 3 people planned hours, 2 booked — the planned total is shown, the booked one is not.
  const mixed = [{ person: 'Ana Moss', booked: 4.41 }, { person: 'Max Berg', booked: 5.51 }, { person: 'Ola Dahl', booked: 0 }].map((line) => ({ region: 'US', role: 'QE', stream: 'Gamma', feature: 'Gamma | Work | v1', month: '2026-09', planned: 2, ...line }))
  const both = smallCut(hoursDataset(mixed), { ...smallBoard, blocks: [block('Planned', 'kpi', { value: 'tw-planned' }), block('Booked', 'kpi')] })
  assert.deepEqual([both.sources[0].rows[0].cells['tw-planned'], both.sources[0].rows[0].cells['tw-booked']], ['6', hoursHidden])
  assert.ok(!JSON.stringify(both).includes('9.92'))
})

test('OND-143: Unassigned is not a person — 2 people and unassigned hours are still “fewer than 3 people” (TC-OND-144)', () => {
  const lines = ['Ana Moss', 'Max Berg', 'Unassigned'].map((person) => ({ person, region: 'US', role: 'QE', stream: 'Gamma', feature: 'Gamma | Work | v1', month: '2026-09', planned: 2, booked: 1 }))
  const dashboard = { ...smallBoard, blocks: [block('Planned', 'kpi', { value: 'tw-planned' })] }
  assert.equal(smallCut(hoursDataset(lines), dashboard).sources[0].rows[0].cells['tw-planned'], hoursHidden)
  assert.equal(smallCut(hoursDataset([...lines, { ...lines[0], person: 'Ola Dahl' }]), dashboard).sources[0].rows[0].cells['tw-planned'], '8', 'with a third person the total is shown, unassigned hours included')
})

test('OND-143: a cell from 3 or more people keeps its total, equal to the app’s (TC-OND-144)', () => {
  const file = smallCut()
  const app = hoursDataset(small)
  for (const id of ['Booked by month and stream', 'Beta booked']) {
    const original = smallBoard.blocks.find((entry) => entry.id === id)
    const { shown, page } = viewOf(file, id)
    const expected = narrowRows(app, original, months, smallBoard.filters, {}).page
    if (original.type === 'kpi') { assert.equal(round2(kpiValue(page, shown).value), round2(10.11 + 20.22 + 30.33 + 7.07 + 8.08 + 9.09)); assert.equal(round2(kpiValue(page, shown).value), round2(kpiValue(expected, original).value)); continue }
    const viewer = blockData(page, shown), wanted = blockData(expected, original)
    viewer.values.forEach((row, r) => row.forEach((value, c) => {
      const month = viewer.categories[r].key, stream = viewer.series[c].key
      if (stream === 'Alpha' && month === '2026-09') assert.ok(Number.isNaN(value))
      else assert.equal(round2(value), round2(wanted.values[r][c]), `${stream} ${month}`)
    }))
  }
  const beta = file.sources[0].rows.filter((row) => row.cells['tw-stream'] === 'Beta').map((row) => row.cells['tw-booked'])
  assert.deepEqual(beta, [String(round2(10.11 + 20.22 + 30.33)), String(round2(7.07 + 8.08 + 9.09))])
})

test('OND-143: a total that would reveal a withheld cell by subtraction is withheld too — a row, column or grand total, a sub-total, a tile or a share that includes it (TC-OND-144)', () => {
  const file = smallCut()
  const shownNumbers = []
  const collect = (list) => { for (const value of list) if (typeof value === 'number' && !Number.isNaN(value)) shownNumbers.push(value) }
  // The matrix: Alpha's column total and September's row total and the grand total include Alpha in September.
  const matrix = viewOf(file, 'Booked by month and stream')
  const data = blockData(matrix.page, matrix.shown)
  const alpha = data.series.findIndex((ser) => ser.key === 'Alpha'), september = data.categories.findIndex((cat) => cat.key === '2026-09')
  assert.ok(Number.isNaN(data.values[september][alpha]))
  assert.ok(Number.isNaN(data.seriesTotals[alpha]), 'Alpha’s total')
  assert.ok(Number.isNaN(data.categoryTotals[september]), 'September’s total')
  assert.ok(Number.isNaN(data.total), 'the grand total')
  const october = data.categories.findIndex((cat) => cat.key === '2026-10'), beta = data.series.findIndex((ser) => ser.key === 'Beta')
  assert.equal(round2(data.categoryTotals[october]), round2(3.03 + 4.04 + 5.05 + 6.06 + 7.07 + 8.08 + 9.09), 'a total of whole rows of 3+ people is shown')
  assert.equal(round2(data.seriesTotals[beta]), round2(10.11 + 20.22 + 30.33 + 7.07 + 8.08 + 9.09))
  collect([...data.values.flat(), ...data.seriesTotals, ...data.categoryTotals, data.total])
  // Its export: the Total row and the withheld cells read "fewer than 3 people", never a number or NaN.
  const csv = summaryCsv(['Month', ...data.series.map((ser) => ser.label), 'Total'], summaryRows(data), { values: data.seriesTotals, total: data.total })
  assert.ok(csv.includes(hoursHidden) && !csv.includes('NaN'))
  // The pivot table (row and column sub-totals, the Total line) and its export.
  const pivot = viewOf(file, 'Booked by stream and month (pivot)')
  const pd = pivotData(pivot.page, asInsight(pivot.shown))
  const exported = pivotExport(pivot.page, asInsight(pivot.shown), pd)
  assert.ok(exported.rows.some((line) => line.includes(hoursHidden)) && !JSON.stringify(exported.rows).includes('NaN'))
  assert.ok(exported.rows.at(-1).at(-1) === hoursHidden, 'the pivot’s grand total')
  // The tiles: over everything withheld; over Beta only (no withheld cell in it) shown.
  const tile = viewOf(file, 'Booked hours')
  assert.ok(Number.isNaN(kpiValue(tile.page, tile.shown).value))
  const betaTile = viewOf(file, 'Beta booked')
  collect([kpiValue(betaTile.page, betaTile.shown).value])
  // Percent of total: the total is withheld, so every share is.
  const share = viewOf(file, 'Share by stream')
  const shares = blockData(share.page, share.shown)
  assert.ok(shares.values.every((row) => Number.isNaN(row[0])) && shares.unit === '%')
  assert.equal(formatShown(shares.values[0][0], '%'), hoursHidden)
  // The viewer's filter row: any choice of streams sums whole rows — the withheld one never in a number shown.
  for (const choice of [['Alpha'], ['Beta'], ['Alpha', 'Beta']]) {
    const narrowed = narrowRows(published(file), tile.shown, null, file.dashboard.filters, { f1: choice }).page
    const value = kpiValue(narrowed, tile.shown).value
    if (choice.includes('Alpha')) assert.ok(Number.isNaN(value), choice.join(','))
    collect([value])
  }
  // No shown figure, and no difference of two shown figures, is the withheld cell's hours.
  const target = round2(alphaSep)
  for (const a of shownNumbers) { assert.notEqual(round2(a), target); for (const b of shownNumbers) assert.notEqual(round2(Math.abs(a - b)), target, `${a} − ${b}`) }
  assert.ok(shownNumbers.length > 5)
})

test('OND-143: with the synthetic Azure DevOps sample loaded, the blocks over the Time Writing hours are not published; the pop-up and the file say why (TC-OND-144)', () => {
  const page = { schema: 1, kind: 'on-demand-page', id: 'notes', name: 'Notes', description: '', keyPrefix: 'N', insights: [], columns: [{ id: 'n1', name: 'Topic', type: 'dropdown', options: ['A'], required: false }], rows: [{ id: 'r1', cells: { n1: 'A' } }] }
  const dashboard = { ...smallBoard, blocks: [...smallBoard.blocks, { ...block('Topics', 'kpi'), source: 'page:notes', measure: 'count', value: '', period: '' }] }
  const file = cutDashboard({ name: 'Hours', description: '', dashboard, pageOf: (id) => id === page.id ? page : null, period, choices: {}, publishedBy: 'Publisher', now, at: 'now', hours: () => ({ ...hoursDataset(lines), sample: true }) })
  assert.deepEqual(file.dashboard.blocks.map((entry) => entry.id), ['Topics'], 'only the block over the table page')
  assert.deepEqual(file.sources.map((source) => source.id), ['notes'])
  assert.deepEqual(file.dashboard.filters, [])
  assert.deepEqual(file.meta.notes, [safeText, `6 blocks over the Time Writing hours are not published: ${hoursSampleRefusal}`])
  assert.equal(hoursSampleRefusal, 'Sample data is shown for the Time Writing hours: load your Azure DevOps data to publish them.')
  for (const name of people) assert.ok(!JSON.stringify(file).includes(name), name)
})

// OND-144 (product owner, 3 Dec 2026: "For interactive publish, let the user decide") — the publisher's choices for the
// hours, the safe ones (OND-143) the default.
const choose = (hoursChoices, data = smallData(), dashboard = smallBoard) => cutDashboard({ name: 'Hours', description: '', dashboard, pageOf: () => null, period, choices: {}, publishedBy: 'Publisher', now, at: 'now', hours: () => data, ...(hoursChoices ? { hoursChoices } : {}) })

test('OND-144: without a choice the safe ones are used — totals only, small groups hidden, sample refused — and the file’s header states them (TC-OND-145)', async () => {
  assert.deepEqual(safeHoursChoices, { names: false, hideSmall: true, sample: false })
  assert.deepEqual(readHoursChoices(undefined), safeHoursChoices)
  assert.deepEqual(readHoursChoices({ names: 'yes', hideSmall: 0, sample: 1 }), safeHoursChoices, 'anything but true / false read back as the safe choice')
  const file = choose()
  assert.deepEqual(file, choose(safeHoursChoices))
  assert.deepEqual(file.meta.hours, safeHoursChoices)
  assert.equal(file.meta.notes[0], hoursChoicesText(safeHoursChoices))
  assert.equal(file.meta.notes[0], 'Time Writing hours: totals only, without names; figures from fewer than 3 people hidden; sample hours refused.')
  // A schedule saved without choices (before OND-144) reads back without them: its runs use the safe ones.
  assert.equal(readCut({ kind: 'dashboard', period: period, choices: {} }).hours, undefined)
  assert.deepEqual(readCut({ kind: 'dashboard', period, choices: {}, hours: { names: true, hideSmall: false, sample: true } }).hours, { names: true, hideSmall: false, sample: true })
  assert.deepEqual(hoursChoicesOf(readCut({ kind: 'dashboard', period, choices: {} })), safeHoursChoices)
  const scheduled = choose(hoursChoicesOf(readCut({ kind: 'dashboard', period, choices: {} })))
  assert.deepEqual(scheduled.meta.hours, safeHoursChoices)
  assert.ok(!JSON.stringify(scheduled).includes('Zoe Lind'))
  // Remembered per dashboard on this computer (local storage), read strictly.
  const store = new Map()
  globalThis.localStorage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, String(value)), removeItem: (key) => store.delete(key) }
  try {
    assert.deepEqual(rememberedHoursChoices('hours-board'), safeHoursChoices)
    rememberHoursChoices('hours-board', { names: true, hideSmall: true, sample: false })
    assert.deepEqual(rememberedHoursChoices('hours-board'), { names: true, hideSmall: true, sample: false })
    assert.deepEqual(rememberedHoursChoices('other-board'), safeHoursChoices, 'per dashboard, not for every dashboard')
  } finally { delete globalThis.localStorage }
})

test('OND-144: By team member publishes every block over the hours with each person’s hours and name, equal to the app’s; the header warns (TC-OND-145)', () => {
  const named = { names: true, hideSmall: true, sample: false }
  const board = { ...smallBoard, filters: [...smallBoard.filters, { id: 'f2', source: hoursSource, column: 'tw-person' }], blocks: [...smallBoard.blocks, block('By team member', 'table', { category: 'tw-person' }), block('Average booked', 'kpi', { measure: 'average' })] }
  const file = choose(named, smallData(), board)
  assert.deepEqual(file.dashboard.blocks.map((entry) => entry.id), board.blocks.map((entry) => entry.id), 'no block left out')
  assert.deepEqual(file.dashboard.filters.map((filter) => filter.column), ['tw-stream', 'tw-person'])
  assert.deepEqual(file.meta.hours, named)
  assert.deepEqual(file.meta.notes, [hoursChoicesText(named), hoursNamesNote])
  assert.equal(file.meta.notes[0], 'Time Writing hours: by team member, with names; sample hours refused.')
  const [source] = file.sources
  assert.equal(source.rows.length, small.length, 'one row per person, stream, Feature and month')
  assert.ok(JSON.stringify(file).includes('Zoe Lind') && JSON.stringify(file).includes('13.37'))
  assert.ok(!source.rows.some((row) => Object.values(row.cells).includes(hoursHidden)), 'nothing hidden with names')
  const app = hoursDataset(small, { profiles })
  for (const id of ['By team member', 'Average booked', 'Booked by month and stream']) {
    const original = board.blocks.find((entry) => entry.id === id)
    const { shown, page } = viewOf(file, id)
    const expected = narrowRows(app, original, months, board.filters, {}).page
    if (original.type === 'kpi') assert.equal(round2(kpiValue(page, shown).value), round2(kpiValue(expected, original).value), id)
    else assert.deepEqual(rounded(blockData(page, shown)), rounded(blockData(expected, original)), id)
  }
})

test('OND-144: with Hide figures from fewer than 3 people switched off, small groups keep their hours and the header says so (TC-OND-145)', () => {
  const open = { names: false, hideSmall: false, sample: false }
  const file = choose(open)
  const alpha = file.sources[0].rows.find((row) => row.cells['tw-stream'] === 'Alpha' && row.cells['tw-month'] === '2026-09-01')
  assert.equal(alpha.cells['tw-booked'], String(round2(alphaSep)))
  assert.ok(!JSON.stringify(file.sources).includes(hoursHidden))
  assert.deepEqual(file.meta.notes, [hoursChoicesText(open), hoursTotalsNote, hoursSmallShownNote])
  assert.equal(file.meta.notes[0], 'Time Writing hours: totals only, without names; figures from fewer than 3 people shown; sample hours refused.')
  assert.ok(!JSON.stringify(file).includes('Zoe Lind'), 'still without names')
})

test('OND-144: Publish the sample hours puts them in the file marked as sample data (TC-OND-145)', () => {
  const sample = { names: false, hideSmall: true, sample: true }
  const file = choose(sample, { ...hoursDataset(lines), sample: true }, board)
  assert.deepEqual(file.dashboard.blocks.map((entry) => entry.id), ['Booked by stream and month', 'Planned hours'])
  assert.equal(file.meta.sample, true)
  assert.deepEqual(file.meta.notes.slice(0, 2), [hoursChoicesText(sample), hoursSampleNote])
  assert.equal(file.meta.notes[0], 'Time Writing hours: totals only, without names; figures from fewer than 3 people hidden; sample hours published, marked as sample data.')
  // Refused (the default): not in the file, no Sample data banner.
  const refused = choose(undefined, { ...hoursDataset(lines), sample: true }, board)
  assert.deepEqual([refused.dashboard.blocks, refused.meta.sample], [[], undefined])
  // Live data is never marked as sample, whatever the choice.
  assert.equal(choose(sample).meta.sample, undefined)
})
