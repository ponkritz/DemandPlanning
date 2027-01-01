import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { azureInsights } from '../src/azureInsights.ts'
import { compactNumber, epicSlots, niceTicks, shadeOf } from '../src/chartUtils.ts'
import { runningText } from '../src/insightFilters.ts'
import { kpiRows, kpiValue as tileValue } from '../src/dashboardPages.ts'
import { kpiValue } from '../src/monthlyPack.ts'
import { aggregate } from '../src/onDemandInsights.ts'
import { fillPulseSlide } from '../src/pptxTemplate.ts'
import { ongoingWork, workFlow } from '../src/pulseCheck.ts'
import { cellValue, columnName, pickFields, queryLayout } from '../src/queryView.ts'
import { timeWritingMonth } from '../src/azureInsights.ts'

// Figures that were wrong or could be misread (High findings of the independent review). Synthetic data only.
const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const item = (id, type, title, extra = {}) => ({ key: `o/p/${id}`, id, title, workItemType: type, state: 'Active', assignedTo: 'Ana', areaPath: '', iterationPath: '', tags: '', url: '', organization: 'o', project: 'p', syncedAt: '', createdDate: '2026-10-05T00:00:00Z', ...extra })
const board = [item(1, 'Epic', 'E'), item(2, 'Feature', 'F', { parentId: 1 }), item(3, 'User Story', 'Design', { parentId: 2 }), item(4, 'User Story', 'F - Time Writing', { parentId: 2 }),
  item(5, 'Task', 'October 2026 | F', { parentId: 4, completedWork: 6 })]

test('NAV-20: Work closed and opened and Ongoing activities leave out the Time Writing User Stories (TC-NAV-78)', () => {
  const flow = workFlow(board, '2026-10')
  assert.deepEqual([flow.totals['User Story'].created, flow.items.map((entry) => entry.item.id)], [1, [2, 3]])
  const ongoing = ongoingWork(board, '2026-10', '2026-10-20', timeWritingMonth)
  assert.equal(ongoing.stories, 1)
  assert.equal(ongoing.items.find((entry) => entry.item.id === 2).booked, 6, 'their hours still count on the Feature')
})

test('NAV-20, FET-24: a Feature without a Closed Date is closed in the same month on Pulse Check, in the Monthly pack and in the capacity figures (TC-NAV-78)', () => {
  const items = [item(1, 'Epic', 'E'), item(2, 'Feature', 'F', { parentId: 1, state: 'Closed', changedDate: '2026-10-12T00:00:00Z', createdDate: '2026-01-05T00:00:00Z' })]
  assert.equal(workFlow(items, '2026-10').totals.Feature.closed, 1)
  assert.equal(kpiValue({ id: 'k', label: 'K', epicId: 1, metric: 'closed-month' }, items, '2026-10', {}, undefined), '1')
  assert.equal(azureInsights(items, '2026-10', '2026-10-20').closures.length, 1)
})

test('PCK-04: an Epic metric shows "—" when its Epic was not read, never 0 (TC-PCK-11)', () => {
  for (const metric of ['open', 'closed-month', 'closed-ytd', 'percent-closed']) {
    assert.equal(kpiValue({ id: 'k', label: 'K', epicId: 1, metric }, [], '2026-10', {}, undefined), '—', metric)
    assert.notEqual(kpiValue({ id: 'k', label: 'K', epicId: 1, metric }, board, '2026-10', {}, undefined), '—', metric)
  }
})

test('PCK-08: a template line that PowerPoint keeps as several runs is replaced whole (TC-PCK-11)', () => {
  const para = (runs) => `<a:p>${runs.map((run) => `<a:r><a:rPr lang="en-US" sz="1000"/><a:t>${run}</a:t></a:r>`).join('')}</a:p>`
  const shape = (x, y, cx, ...lines) => `<p:sp><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="200000"/></a:xfrm></p:spPr><p:txBody><a:bodyPr/>${lines.map(para).join('')}</p:txBody></p:sp>`
  const slide = [shape(0, 0, 5000000, ['Quality', '| Performance ', 'Pulse update'], ['June ', '2026 ', 'Update']), shape(6000000, 0, 900000, ['On ', 'Track']),
    shape(0, 1000000, 3000000, ['KPI ', 'PULSE']), shape(0, 1300000, 1500000, ['TED', 's (YTD)']), shape(2000000, 1300000, 800000, ['4', '2%'])].join('')
  const fill = { department: 'Safety', monthLine: 'October 2026 Update', summary: [], takeaways: [], nextSteps: [], leadership: [], risks: [], mitigation: [], decision: [], status: 'Off Track', kpis: [{ label: 'Compliance', value: '97%' }], twoByTwo: {} }
  const { xml } = fillPulseSlide(slide, fill)
  const lines = [...xml.matchAll(/<a:p>[\s\S]*?<\/a:p>/g)].map((part) => [...part[0].matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((entry) => entry[1]).join(''))
  assert.deepEqual(lines, ['Safety| Performance Pulse update', 'October 2026 Update', 'Off Track', 'KPI PULSE', 'Compliance', '97%'])
})

const page = (rows) => ({ schema: 1, kind: 'on-demand-page', id: 'p', name: 'P', description: '', keyPrefix: 'P', insights: [], rows, columns: [
  { id: 'd', name: 'Found on', type: 'date', options: [], required: false }, { id: 'c', name: 'Category', type: 'dropdown', options: ['Scrap', 'Label'], required: false }] })

test('CHT-03: one mistyped year does not push the real periods off a line chart (TC-CHT-90)', () => {
  const row = (id, d) => ({ id, seq: 1, cells: { d } })
  const insight = { id: 'i', title: 'T', type: 'line', category: 'd', second: '', measure: 'count', value: '', filters: [], sort: 'value' }
  const data = aggregate(page([row('a', '1900-01-05'), row('b', '2026-01-05'), row('c', '2026-03-05')]), insight)
  assert.deepEqual(data.categories.map((entry) => entry.key), ['1900-01', '2026-01', '2026-03'])
  assert.equal(data.rows.gaps, true)
  const usual = aggregate(page([row('b', '2026-01-05'), row('c', '2026-03-05')]), insight)
  assert.deepEqual([usual.categories.length, usual.rows.gaps], [3, undefined], 'a usual span still shows its empty month')
  assert.match(source('src/components/InsightCharts.tsx'), /data\.rows\.gaps \? 'The dates span too long/)
})

test('CHT-01, CHT-09: the axis of a count has no label twice, and more than five values never share a colour (TC-CHT-90)', () => {
  for (const max of [1, 2, 3, 7, 40, 1200]) { const ticks = niceTicks(max, 4, true).map(compactNumber); assert.equal(new Set(ticks).size, ticks.length, `${max}: ${ticks}`) }
  const colours = Array.from({ length: 20 }, (_, at) => shadeOf(epicSlots[at % 5], Math.floor(at / 5)))
  assert.equal(new Set(colours).size, 20)
  assert.deepEqual(colours.slice(0, 5), [...epicSlots], 'the first five as before')
})

test('DSH-05: the rows named on a KPI tile are the rows of its number, after its own filters (TC-DSH-24)', () => {
  const rows = ['Scrap', 'Scrap', 'Label'].map((c, at) => ({ id: `r${at}`, seq: at, cells: { c } }))
  const block = { id: 'b', type: 'kpi', title: 'Scrap', source: 'page:p', category: '', second: '', measure: 'count', value: '', filters: [{ column: 'c', values: ['Scrap'] }], sort: 'value' }
  assert.equal(kpiRows(page(rows), block).length, tileValue(page(rows), block).value)
  assert.equal(kpiRows(page(rows), block).length, 2)
  assert.match(source('src/components/DashboardBlocks.tsx'), /counted\(narrowed, own\)/)
})

test('DSH-02: a period with the running month says that the month is not finished (TC-DSH-24)', () => {
  assert.equal(runningText(['2026-10', '2026-11'], '2026-11'), ' · Nov 2026 is not finished')
  assert.equal(runningText(['2026-10'], '2026-11'), '')
  assert.equal(source('src/pages/CustomDashboardPage.tsx').split('runningText(').length - 1, 2, 'the page and the PDF')
})

test('QV-03: a query column named like a part of every object is only a name (TC-QV-121)', () => {
  for (const name of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
    const { columns, unresolved } = queryLayout(`SELECT [System.Id], [${name}] FROM WorkItems`)
    assert.ok(columns.every((ref) => typeof ref === 'string') && Array.isArray(unresolved), name)
    assert.equal(typeof columnName(name), 'string', name)
    assert.equal(cellValue({ id: 1, fields: {} }, name), undefined, name)
    assert.deepEqual(Object.keys(pickFields({ 'System.Id': 1 }, [name])), [], name)
  }
})

test('MYD-02, MYD-03, MYD-09: My dashboard gives a reason instead of zeros for a person without items, and asks before a default for everyone (TC-MYD-41)', () => {
  const my = source('src/pages/MyDashboardPage.tsx'), layout = source('src/components/PersonalLayout.tsx')
  assert.equal(my.split('empty={unmatched}').length - 1, 2)
  assert.match(my, /<DefaultForEveryone what=/)
  assert.match(layout, /title="Use your layout as the default for everyone\?"/)
  assert.doesNotMatch(my + layout.slice(layout.indexOf('export function CustomizableSections')), />Use as default for everyone<\/button>/, 'no button that saves at once')
})
