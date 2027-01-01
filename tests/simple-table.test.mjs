import test from 'node:test'
import assert from 'node:assert/strict'
import { conqPage, parseInsights, parseOnDemandPage, serializeOnDemandPage, insightOut } from '../src/onDemand.ts'
import { blankInsight, insightError, insightProblems, insightRules, insightSubject, insightTypeLabel, listData, measuresFor, withType } from '../src/onDemandInsights.ts'
import { listChoices, listColumns, listProblems, listSlideTable, maxListSlideRows, movedListField, sortedListRows, withListField, withListLimit, withListSort } from '../src/simpleTable.ts'
import { asInsight, blankBlock, blockError, blockSubject, blockTypeLabel, hoursSource, mergeDashboardText, narrowRows, pageDataset, parseDashboard, serializeDashboard, withBlockType, withStatusShown } from '../src/dashboardPages.ts'
import { editorTabsFor } from '../src/chartEditor.ts'
import { insightOf } from '../src/piMeetingInsightsBuild.ts'

// CHT-84…CHT-90 The Simple table: synthetic rows only.
const columns = [
  { id: 'nm', name: 'Name', type: 'text', options: [], required: false },
  { id: 'st', name: 'State', type: 'dropdown', options: ['New', 'Active', 'Closed'], required: false },
  { id: 'dt', name: 'Due', type: 'date', options: [], required: false },
  { id: 'ef', name: 'Effort', type: 'number', options: [], required: false },
  { id: 'co', name: 'Cost', type: 'currency', options: [], required: false, currency: 'EUR' },
  { id: 'fx', name: 'Double', type: 'formula', options: [], required: false, formula: '[Effort] * 2' },
]
const rows = [
  { id: 'r1', cells: { nm: 'Alpha', st: 'New', dt: '2026-01-10', ef: '10', co: '100' } },
  { id: 'r2', cells: { nm: 'Beta', st: 'Active', dt: '2026-03-03', ef: '2', co: '50' } },
  { id: 'r3', cells: { nm: 'Gamma', st: 'Active', dt: '2026-02-25', ef: '30' } },
  { id: 'r4', cells: { nm: 'Delta', st: 'Closed', dt: '2026-04-14' } },
]
const page = () => ({ ...conqPage(), id: 'tasks', name: 'Tasks', columns: structuredClone(columns), rows: structuredClone(rows) })
const simple = (list, extra = {}) => ({ ...withType(page(), blankInsight(page(), 'l1', 'bar'), 'list'), title: 'Open work', list, ...extra })

test('CHT-84: Simple table is a chart type of its own — no category, measure or sort; nothing ticked at first; Data, Filters and Format tabs (TC-CHT-73)', () => {
  const fresh = withType(page(), blankInsight(page(), 'l1', 'bar'), 'list')
  assert.equal(insightTypeLabel('list'), 'Simple table')
  assert.equal(blockTypeLabel('list'), 'Simple table')
  assert.deepEqual([fresh.category, fresh.second, fresh.measure, fresh.value], ['', '', 'count', ''])
  assert.deepEqual(fresh.list, { fields: [] })
  assert.deepEqual(measuresFor('list').map((entry) => entry.key), ['count'])
  assert.deepEqual(editorTabsFor('list'), ['data', 'filters', 'format'])
  assert.deepEqual(editorTabsFor('list', 'dashboard'), ['data', 'filters', 'format'])
  // Nothing ticked: the editor says so, on Save too.
  assert.deepEqual(listProblems(page(), fresh.list), ['Choose at least one column.'])
  assert.equal(insightError(page(), { ...fresh, title: 'Open work' }), 'Choose at least one column.')
  // Back to a bar chart: the columns go, the bar's category comes back.
  const bar = withType(page(), simple({ fields: ['nm'] }), 'bar')
  assert.equal(bar.list, undefined)
  assert.equal(bar.category, 'nm')
})

test('CHT-84: the columns are ticked in the order they are to appear, moved up and down; a Formula column too (TC-CHT-73)', () => {
  assert.deepEqual(listChoices(page()).map((column) => column.id), ['nm', 'st', 'dt', 'ef', 'co', 'fx'])
  let spec = withListField(undefined, 'st', true)
  spec = withListField(spec, 'nm', true)
  spec = withListField(spec, 'ef', true)
  assert.deepEqual(spec.fields, ['st', 'nm', 'ef'])
  spec = movedListField(spec, 'ef', -1)
  assert.deepEqual(spec.fields, ['st', 'ef', 'nm'])
  assert.deepEqual(movedListField(spec, 'st', -1).fields, ['st', 'ef', 'nm'], 'the first cannot move up')
  spec = withListField(spec, 'st', false)
  assert.deepEqual(spec.fields, ['ef', 'nm'])
  assert.deepEqual(listColumns(page(), { fields: ['nm', 'fx', 'st'] }).map((column) => column.id), ['nm', 'fx', 'st'], 'a Formula column is listed (OND-207)')
})

test('CHT-85: the rows after the Simple table’s own filters, sorted by its column (empty last) and cut to its row limit (TC-CHT-74)', () => {
  const filtered = simple({ fields: ['nm', 'ef'] }, { filters: [{ column: 'st', values: ['Active', 'New'] }] })
  assert.deepEqual(listData(page(), filtered).rows.map((row) => row.id), ['r1', 'r2', 'r3'], 'the source order without a sort')
  const byEffort = simple(withListSort({ fields: ['nm', 'ef'] }, 'ef', true))
  const sorted = listData(page(), byEffort)
  assert.deepEqual(sorted.rows.map((row) => row.id), ['r3', 'r1', 'r2', 'r4'], 'numbers by value, descending, the row without one last')
  assert.deepEqual(listData(page(), simple(withListSort({ fields: ['nm'] }, 'ef', false))).rows.map((row) => row.id), ['r2', 'r1', 'r3', 'r4'], 'ascending, the empty one still last')
  assert.deepEqual(listData(page(), simple(withListSort({ fields: ['nm'] }, 'dt', false))).rows.map((row) => row.id), ['r1', 'r3', 'r2', 'r4'], 'dates by date')
  const limited = listData(page(), simple(withListLimit(withListSort({ fields: ['nm'] }, 'ef', true), '2')))
  assert.deepEqual(limited.rows.map((row) => row.id), ['r3', 'r1'])
  assert.equal(limited.matched, 4)
  assert.equal(limited.all, 4)
  // A date range filter, as every chart's.
  assert.deepEqual(listData(page(), simple({ fields: ['nm'] }, { filters: [{ column: 'dt', from: '2026-02', to: '2026-03' }] })).rows.map((row) => row.id), ['r2', 'r3'])
  // The limit as typed: empty or not a whole number 1…10,000 is none; above is capped.
  assert.equal(withListLimit({ fields: ['nm'], limit: 5 }, '').limit, undefined)
  assert.equal(withListLimit({ fields: ['nm'] }, '0').limit, undefined)
  assert.equal(withListLimit({ fields: ['nm'] }, '2.5').limit, undefined)
  assert.equal(withListLimit({ fields: ['nm'] }, '99999').limit, 10000)
  // No sort column: no Descending.
  assert.deepEqual(withListSort({ fields: ['nm'], sortBy: 'ef', desc: true }, '', true), { fields: ['nm'] })
  assert.deepEqual(sortedListRows(page(), undefined, page().rows).rows.map((row) => row.id), ['r1', 'r2', 'r3', 'r4'])
})

test('CHT-86: the ⓘ words of a Simple table name its columns, sort and limit — never a measure (TC-CHT-75)', () => {
  const insight = simple({ fields: ['nm', 'ef'], sortBy: 'ef', desc: true, limit: 2 })
  assert.equal(insightSubject(page(), insight), 'The rows with Name, Effort, sorted by Effort (descending), the first 2')
  const rules = insightRules(page(), insight)
  assert.ok(rules.some((line) => /nothing is added up/.test(line)))
  assert.ok(rules.some((line) => /At most 2 rows/.test(line)))
})

test('CHT-87, CHT-88: stored in the page file as list — read back as written; unknown or removed columns ignored, kept in the file; an all-gone table says why (TC-CHT-76)', () => {
  const insight = simple({ fields: ['nm', 'gone', 'ef'], sortBy: 'ef', desc: true, limit: 25 })
  const out = insightOut(insight)
  assert.deepEqual(out.list, { fields: ['nm', 'gone', 'ef'], sortBy: 'ef', desc: true, limit: 25 })
  assert.equal('category' in out && out.category, '')
  const [back] = parseInsights([out])
  assert.deepEqual(back.list, insight.list)
  // A hand-edited file: bad ids, repeats, a bad limit and a stray measure dropped.
  const [cleaned] = parseInsights([{ id: 'x', title: 'X', type: 'list', category: 'st', measure: 'sum', value: 'ef', sort: 'value', list: { fields: ['nm', 'nm', '<b>', 7, 'st'], sortBy: 'bad id!', desc: true, limit: -3 } }])
  assert.deepEqual(cleaned.list, { fields: ['nm', 'st'] })
  assert.deepEqual([cleaned.category, cleaned.measure, cleaned.value], ['', 'count', ''])
  // Unknown ids are left out of the table but kept in the file; with none left the table says why.
  assert.deepEqual(listColumns(page(), insight.list).map((column) => column.id), ['nm', 'ef'])
  assert.deepEqual(insightProblems(page(), insight), [])
  assert.match(insightProblems(page(), simple({ fields: ['gone'] }))[0], /no longer in the data source/)
  // The page file round trip.
  const file = serializeOnDemandPage({ ...page(), insights: [insight] })
  assert.deepEqual(parseOnDemandPage(file).insights[0].list, insight.list)
  // Another type never writes `list`.
  assert.equal(insightOut(withType(page(), insight, 'bar')).list, undefined)
})

test('CHT-87: a Simple table block in a dashboard file — written, read, merged; the hours never listed; Show expiry status off drops its columns (TC-CHT-76)', () => {
  const dataset = pageDataset(page())
  const block = { ...blankBlock(dataset, 'b1', 'list'), title: 'Open work', list: { fields: ['nm', 'st'], sortBy: 'nm', limit: 10 } }
  assert.deepEqual([block.category, block.measure], ['', 'count'])
  assert.equal(blockError(dataset, { ...block, list: { fields: [] } }), 'Choose at least one column.')
  assert.equal(blockError(dataset, block), '')
  assert.equal(blockSubject(dataset, block), 'The rows with Name, State, sorted by Name, the first 10')
  const file = (blocks) => serializeDashboard({ schema: 1, kind: 'dashboard', id: 'd', tabs: [], filters: [], blocks })
  const parsed = parseDashboard(file([block]), 'd')
  assert.deepEqual(parsed.dropped, [])
  assert.deepEqual(parsed.dashboard.blocks[0].list, block.list)
  assert.deepEqual(asInsight(parsed.dashboard.blocks[0]).list, block.list)
  // Two saves: one changed the columns, the other the title — both kept.
  const base = file([block])
  const mine = file([{ ...block, list: { fields: ['st', 'nm', 'ef'] } }])
  const theirs = file([{ ...block, title: 'Work' }])
  const merged = parseDashboard(mergeDashboardText(base, mine, theirs, true), 'd').dashboard.blocks[0]
  assert.deepEqual([merged.title, merged.list.fields], ['Work', ['st', 'nm', 'ef']])
  // To a bar chart and back: the columns go with the type.
  assert.equal(withBlockType(dataset, block, 'bar').list, undefined)
  // The Time Writing hours are totals only.
  assert.match(blockError({ ...dataset, key: hoursSource }, { ...block, source: hoursSource }), /Time Writing hours are shown as totals only/)
  // Tool Validations without the expiry status: Status and Days left leave the columns and the sort.
  const tools = { ...dataset, key: 'tools:master', page: { ...page(), columns: [...page().columns, { id: 'tv-status', name: 'Status', type: 'dropdown', options: ['OK'], required: false }] } }
  const toolBlock = { ...block, source: 'tools:master', list: { fields: ['nm', 'tv-status'], sortBy: 'tv-status' } }
  assert.deepEqual(withStatusShown(tools, toolBlock, false).list, { fields: ['nm'] })
  // The block's rows: the period first, then its own filters (as every block's).
  const narrowed = narrowRows(dataset, { ...block, period: 'dt' }, ['2026-01', '2026-02'])
  assert.deepEqual(listData(narrowed.page, asInsight({ ...block, filters: [{ column: 'st', values: ['Active'] }] })).rows.map((row) => row.id), ['r3'])
})

test('CHT-89: a Simple table as a PI Review slide — its columns and the first 50 rows as shown, a note when cut (TC-CHT-77)', () => {
  const many = { ...page(), rows: Array.from({ length: 60 }, (_, at) => ({ id: `r${at}`, cells: { nm: `Item ${at}`, co: String(at) } })) }
  const dataset = pageDataset(many)
  const block = { ...blankBlock(dataset, 'b1', 'list'), title: 'Items', slide: true, slidePage: 1, list: { fields: ['nm', 'co'] } }
  const item = insightOf(block, dataset, undefined, 'PI 26.1')
  assert.equal(item.type, 'table')
  assert.deepEqual(item.table.head, ['Name', 'Cost'])
  assert.equal(item.table.rows.length, maxListSlideRows)
  assert.deepEqual(item.table.rows[1], ['Item 1', '1.00 EUR'])
  assert.match(item.detail, /The first 50 of 60 rows/)
  assert.deepEqual(listSlideTable(page(), { list: { fields: ['st'] } }, page().rows.slice(0, 2)), { head: ['State'], rows: [['New'], ['Active']] })
})

test('CHT-87: an older app’s rules — an unknown type is left out of a page file and named in a dashboard file (LIM-692, TC-CHT-76)', () => {
  const unknown = { id: 'x', title: 'Future', type: 'sankey', category: 'st', measure: 'count', sort: 'value' }
  assert.deepEqual(parseInsights([unknown]), [])
  const parsed = parseDashboard(JSON.stringify({ schema: 1, kind: 'dashboard', id: 'd', tabs: [], filters: [], blocks: [{ ...unknown, source: 'page:tasks' }] }), 'd')
  assert.deepEqual(parsed.dashboard.blocks, [])
  assert.match(parsed.dropped[0], /“Future” has an unknown type \(sankey\): left out\./)
})

test('CHT-89: a long cell is cut to 120 characters on a slide (TC-CHT-77)', () => {
  const long = 'x'.repeat(300)
  const table = listSlideTable(page(), { list: { fields: ['nm'] } }, [{ id: 'r1', cells: { nm: long } }, { id: 'r2', cells: { nm: 'short' } }])
  assert.equal([...table.rows[0][0]].length, 120)
  assert.ok(table.rows[0][0].endsWith('…'))
  assert.equal(table.rows[1][0], 'short')
})
