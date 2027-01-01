import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanOptions, insightOut, parseInsights } from '../src/onDemand.ts'
import { autoStep, blankInsight, chartData, drillRows, insightProblems, insightRules, insightSubject, measuresFor, planShare, valueText, waterfallBars, withType } from '../src/onDemandInsights.ts'
import { cleanElements, resolveElements } from '../src/chartElements.ts'
import { blankBlock, blockError, parseDashboard, serializeDashboard } from '../src/dashboardPages.ts'
import { insightOf } from '../src/piMeetingInsightsBuild.ts'

// CHT-90…CHT-95 100 % stacked bars, the area chart, the heatmap, Planned against actual, the waterfall and the histogram.
const column = (id, name, type, options = [], rest = {}) => ({ id, name, type, options, required: false, ...rest })
const columns = [
  column('stream', 'Stream', 'dropdown', ['Platform', 'Mobile', 'Data']), column('state', 'State', 'dropdown', ['New', 'Active', 'Closed']),
  column('month', 'Month', 'date'), column('plan', 'Planned hours', 'number'), column('actual', 'Actual hours', 'number'), column('days', 'Days', 'number'), column('teams', 'Teams', 'multi', ['A', 'B']),
]
const cells = [
  ['Platform', 'New', '2026-01-05', '100', '80', '3'], ['Platform', 'Active', '2026-01-20', '50', '70', '7'], ['Platform', 'Closed', '2026-03-02', '', '30', '12'],
  ['Mobile', 'New', '2026-01-09', '60', '90', '14'], ['Mobile', 'Closed', '2026-03-30', '', '', '21'], ['Data', 'Active', '2026-03-11', '40', '', ''],
]
const page = (change = {}) => ({ schema: 1, kind: 'on-demand-page', id: 'p', name: 'P', description: '', keyPrefix: 'P', columns, insights: [], rows: cells.map(([stream, state, month, plan, actual, days], index) => ({ id: `r${index + 1}`, cells: { stream, state, month, plan, actual, days } })), ...change })
const insight = (change) => ({ id: 'i1', title: 'T', type: 'bar', category: 'stream', second: '', measure: 'count', value: '', filters: [], sort: 'label', ...change })

test('CHT-90: 100% stacked bars show each part as a share of its own bar and need a measure that adds up (TC-CHT-80)', () => {
  const chart = insight({ second: 'state', options: { grouping: 'share' } })
  const data = chartData(page(), chart)
  assert.deepEqual(data.values.map((row) => row.map((value) => Math.round(value))), [[33, 33, 33], [50, 0, 50], [0, 100, 0]])
  assert.deepEqual([data.unit, data.categoryTotals], ['%', [100, 100, 100]])
  assert.match(valueText(page(), chart), /% of the bar/)
  // Without a second column there is nothing to share: the plain bars.
  assert.deepEqual(chartData(page(), { ...chart, second: '' }).values, [[3], [2], [1]])
  assert.deepEqual(cleanOptions('bar', 'count', { grouping: 'share', percent: true, cumulative: true }), { grouping: 'share' })
  assert.equal(cleanOptions('bar', 'average', { grouping: 'share' }), undefined)
  // A withheld figure withholds the whole bar.
  const hidden = page({ rows: [{ id: 'a', cells: { stream: 'Data', state: 'New', plan: 'fewer than 3 people' } }, { id: 'b', cells: { stream: 'Data', state: 'Active', plan: '5' } }] })
  assert.ok(chartData(hidden, { ...chart, measure: 'sum', value: 'plan' }).values[0].every(Number.isNaN))
})

test('CHT-91: an area chart shows every month from the first to the last and only a measure that adds up (TC-CHT-81)', () => {
  const chart = insight({ type: 'area', category: 'month', second: 'state' })
  const data = chartData(page(), chart)
  assert.deepEqual(data.categories.map((entry) => entry.label), ['Jan 2026', 'Feb 2026', 'Mar 2026'])
  assert.deepEqual(data.values, [[2, 1, 0], [0, 0, 0], [0, 1, 2]])
  assert.deepEqual(measuresFor('area').map((entry) => entry.key), ['count', 'sum'])
  assert.match(insightProblems(page(), { ...chart, measure: 'average', value: 'plan' }).join(' '), /adds its parts up/)
  assert.equal(withType(page(), insight({ measure: 'average', value: 'plan' }), 'area').measure, 'sum')
})

test('CHT-92: a heatmap needs two columns and counts each cell; a second column is chosen when it is added (TC-CHT-82)', () => {
  const chart = blankInsight(page(), 'h', 'heatmap')
  assert.deepEqual([chart.category, chart.second], ['stream', 'state'])
  assert.deepEqual(chartData(page(), { ...chart, sort: 'label' }).values, [[1, 1, 1], [1, 0, 1], [0, 1, 0]])
  assert.match(insightProblems(page(), { ...chart, second: '' }).join(' '), /needs two columns/)
  // Every month across, however many there are.
  const long = page({ rows: Array.from({ length: 30 }, (_, index) => ({ id: `r${index}`, cells: { stream: 'Data', month: `${2024 + Math.floor(index / 12)}-${String(index % 12 + 1).padStart(2, '0')}-01` } })) })
  assert.equal(chartData(long, { ...chart, second: 'month' }).series.length, 30)
  assert.equal(drillRows(page(), chart, chartData(page(), { ...chart, sort: 'label' }), 1, 2)[0].id, 'r5')
})

test('CHT-93: planned against actual measures both columns per category, also where only a plan is given (TC-CHT-83)', () => {
  const chart = withType(page(), insight(), 'bullet')
  // The plan is the column named like one, the actual the next number.
  assert.deepEqual([chart.measure, chart.value, chart.options.plan], ['sum', 'actual', 'plan'])
  const data = chartData(page(), chart)
  assert.deepEqual(data.categories.map((entry) => entry.label), ['Platform', 'Mobile', 'Data'])
  assert.deepEqual(data.values, [[180, 150], [90, 60], [0, 40]])
  assert.deepEqual(data.seriesTotals, [270, 250])
  assert.deepEqual([data.rows.all, data.rows.matched, data.rows.used, data.rows.noNumber], [6, 6, 5, 1])
  assert.deepEqual(data.values.map(planShare).map((value) => Math.round(value)), [120, 150, 0])
  assert.equal(planShare([5, 0]), null)
  assert.deepEqual(drillRows(page(), chart, data, 0).map((row) => row.id), ['r1', 'r2', 'r3'])
  assert.ok(drillRows(page(), chart, data, 0).every((row) => !('cht-side' in row.cells)))
  // Largest first goes by the actual.
  assert.deepEqual(chartData(page({ rows: [{ id: 'a', cells: { stream: 'Platform', plan: '500', actual: '1' } }, { id: 'b', cells: { stream: 'Mobile', plan: '1', actual: '9' } }] }), { ...chart, sort: 'value' }).categories.map((entry) => entry.key), ['Mobile', 'Platform'])
  assert.match(insightProblems(page(), { ...chart, options: { plan: 'gone' } }).join(' '), /for the plan is no longer on the page/)
  assert.match(insightProblems(page(), { ...chart, options: { plan: 'actual' } }).join(' '), /same column/)
  assert.match(insightProblems(page(), { ...chart, options: undefined }).join(' '), /choose Planned/)
  assert.equal(insightSubject(page(), chart), 'Sum of Actual hours against Planned hours by Stream')
})

test('CHT-93: two Currency columns are compared in one currency; a Number and a Currency column are refused (TC-CHT-83)', () => {
  const money = page({ columns: [...columns, column('budget', 'Budget', 'currency', [], { currency: 'EUR' }), column('cost', 'Cost', 'currency', [], { currency: 'EUR' })], rows: [
    { id: 'a', cells: { stream: 'Data', budget: '100 EUR', cost: '80 EUR' } }, { id: 'b', cells: { stream: 'Data', budget: '20 USD', cost: '10 USD' } }, { id: 'c', cells: { stream: 'Data', budget: '50 EUR', cost: '' } }] })
  const chart = insight({ type: 'bullet', measure: 'sum', value: 'cost', options: { plan: 'budget' } })
  const data = chartData(money, chart)
  assert.deepEqual([data.currency, data.values], ['EUR', [[80, 150]]])
  assert.match(insightProblems(money, { ...chart, options: { plan: 'plan' } }).join(' '), /both be Number columns or both be Currency/)
})

test('CHT-94: a waterfall runs from zero, or from its first category, to the last total (TC-CHT-84)', () => {
  const steps = page({ columns: [column('step', 'Step', 'dropdown', ['Open', 'New', 'Closed']), column('n', 'Change', 'number')], rows: [{ id: 'a', cells: { step: 'Open', n: '42' } }, { id: 'b', cells: { step: 'New', n: '18' } }, { id: 'c', cells: { step: 'Closed', n: '-27' } }] })
  const chart = withType(steps, insight({ category: 'step', measure: 'sum', value: 'n', sort: 'value' }), 'waterfall')
  assert.equal(chart.sort, 'label')
  const bars = waterfallBars(chartData(steps, chart), true)
  assert.deepEqual(bars.map((bar) => [bar.label, bar.from, bar.to, bar.kind]), [['Open', 0, 42, 'total'], ['New', 42, 60, 'up'], ['Closed', 60, 33, 'down'], ['Total', 0, 33, 'total']])
  assert.equal(waterfallBars(chartData(steps, chart))[0].kind, 'up')
  assert.deepEqual(waterfallBars(chartData(page({ rows: [] }), insight({ type: 'waterfall' }))), [])
  // A Multi-select would count a row twice: not offered.
  assert.match(insightProblems(page(), insight({ type: 'waterfall', category: 'teams' })).join(' '), /needs Dropdown, Text or Date/)
})

test('CHT-95: a histogram counts the numbers in equal steps, shows empty steps and the median (TC-CHT-85)', () => {
  const chart = withType(page(), insight(), 'histogram')
  assert.deepEqual([chart.category, chart.measure, chart.value], ['plan', 'count', ''])
  const days = { ...chart, category: 'days', options: { step: 5 } }
  const data = chartData(page(), days)
  assert.deepEqual(data.categories.map((entry) => entry.label), ['0 to 4', '5 to 9', '10 to 14', '15 to 19', '20 to 24'])
  assert.deepEqual(data.values.flat(), [1, 1, 2, 0, 1])
  assert.deepEqual(data.histogram, { step: 5, from: 0, median: 12 })
  assert.deepEqual([data.rows.used, data.rows.noNumber], [5, 1])
  assert.deepEqual(drillRows(page(), days, data, 2).map((row) => row.id), ['r3', 'r4'])
  assert.ok(insightRules(page(), days).some((line) => /median/.test(line)))
  // Decimals and negative numbers: a step includes its start, not its end.
  const numbers = (list) => page({ rows: list.map((value, index) => ({ id: `n${index}`, cells: { days: String(value) } })) })
  const decimals = chartData(numbers([-0.5, 0, 0.3, 0.5, 0.9]), { ...days, options: { step: 0.5 } })
  assert.deepEqual([decimals.categories.map((entry) => entry.label), decimals.values.flat()], [['-0.5 to <0', '0 to <0.5', '0.5 to <1'], [1, 2, 2]])
  // A step far too small is widened to at most 60 steps; every row is still counted.
  const wide = chartData(numbers([0, 100000]), { ...days, options: { step: 1 } })
  assert.ok(wide.categories.length <= 60)
  assert.equal(wide.values.flat().reduce((all, value) => all + value, 0), 2)
  assert.deepEqual(chartData(numbers([]), days).categories, [])
  assert.deepEqual([autoStep([1, 2, 3]), autoStep([4, 4]), autoStep([0, 0.1, 0.2, 0.35])], [1, 1, 0.1])
})

test('CHT-90…CHT-95: the new types and their settings are read and written; settings of other types are dropped (TC-CHT-86)', () => {
  const file = [
    { id: 'a', title: 'A', type: 'bullet', category: 'stream', second: 'state', measure: 'sum', value: 'actual', sort: 'value', options: { plan: 'plan', step: 5, startTotal: true } },
    { id: 'b', title: 'B', type: 'histogram', category: 'days', measure: 'sum', value: 'plan', sort: 'value', options: { plan: 'plan', step: 5 } },
    { id: 'c', title: 'C', type: 'waterfall', category: 'state', measure: 'count', sort: 'label', options: { startTotal: true, step: -1 } },
    { id: 'd', title: 'D', type: 'heatmap', category: 'stream', second: 'state', measure: 'count', sort: 'value', options: { top: 5, plan: '../x' } },
    { id: 'e', title: 'E', type: 'area', category: 'month', second: 'state', measure: 'count', sort: 'value', options: { cumulative: true } },
  ]
  const read = parseInsights(file)
  assert.deepEqual(read.map((entry) => [entry.type, entry.second, entry.measure, entry.value, entry.sort, entry.options]), [
    ['bullet', '', 'sum', 'actual', 'value', { plan: 'plan' }], ['histogram', '', 'count', '', 'label', { step: 5 }], ['waterfall', '', 'count', '', 'label', { startTotal: true }],
    ['heatmap', 'state', 'count', '', 'value', { top: 5 }], ['area', 'state', 'count', '', 'label', { cumulative: true }]])
  assert.deepEqual(parseInsights(JSON.parse(JSON.stringify(read.map(insightOut)))), read)
  assert.deepEqual(cleanElements('heatmap', undefined, { labels: false, dataTable: true, trendline: 'linear', position: 'insideEnd', decimals: 1 }), { labels: false, decimals: 1 })
  assert.equal(resolveElements('area', { trendline: 'linear' }).trendline, false)
})

test('CHT-90…CHT-95: on a dashboard and on a PI Review Meeting slide (TC-CHT-87)', () => {
  const dataset = { key: 'page:p', name: 'P', page: page() }
  for (const type of ['area', 'heatmap', 'bullet', 'waterfall', 'histogram']) {
    const block = { ...blankBlock(dataset, 'b1', type), title: 'T', slide: true, slideTopic: '', slidePage: 1 }
    assert.equal(blockError(dataset, block), '', type)
    const { dashboard, dropped } = parseDashboard(serializeDashboard({ schema: 1, kind: 'dashboard', id: 'd', tabs: [], filters: [], blocks: [block] }), 'd')
    assert.deepEqual([dropped, dashboard.blocks[0].type, dashboard.blocks[0].options, dashboard.blocks[0].second], [[], type, block.options, block.second])
    const slide = insightOf(block, dataset, undefined, 'PI 1')
    assert.ok(slide.table.rows.length, type)
    assert.equal(slide.type, { area: 'line', histogram: 'bar' }[type] ?? 'table')
  }
  const bullet = insightOf({ ...blankBlock(dataset, 'b1', 'bullet'), title: 'T' }, dataset, undefined, 'PI 1')
  assert.deepEqual([bullet.table.head, bullet.table.rows[0]], [['Stream', 'Actual hours', 'Planned hours', 'Actual ÷ planned'], ['Platform', '180', '150', '120%']])
})
