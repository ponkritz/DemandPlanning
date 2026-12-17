// PIS-05…PIS-07 The figures of the Insights ticked as slides, worked out when the meeting is built — the same rules as the
// panel (narrowRows, blockData, kpiValue, narrativeLines) over the datasets the builder's rights give (builtinInsights.ts
// piReviewDatasets). A source the builder may not see gives the fixed sentence and no row is worked out or kept; a source
// not read gives the other fixed sentence (PIS-07). The snapshot keeps figures, never rows — but a Simple table, which keeps the shown values of its first 50 rows (CHT-89).
// Loaded on demand at the build.
import { asInsight, blockData, blockProblems, blockSubject, kpiText, kpiValue, narrowRows, narrowToDays, summaryRows, type DashboardBlock, type Dataset } from './dashboardPages.ts'
import { formatShown, isNestedPivot, listData, valueText } from './onDemandInsights.ts'
import { listSlideTable, maxListSlideRows } from './simpleTable.ts'
import { narrativeLines } from './narratives.ts'
import { notAvailable } from './dashboardHours.ts'
import { cleanPage, cleanTopic, defaultInsightTopic, insightNoData, insightNotAvailable, insightNotRead, type InsightChart, type InsightTable, type MeetingInsight, type MeetingInsights } from './piMeetingInsights.ts'
import { formatShortDate } from './format.ts'

export const maxSnapshotInsights = 40
const maxFigureRows = 50
export interface InsightPeriod { start: string; end: string }
export interface InsightBuildInput { blocks: readonly DashboardBlock[]; datasets: readonly Dataset[]; period?: InsightPeriod; pi: string }
// PIS-06: the rows of a block with a period (Date) column limited to the PI's first and last day (both included, UTC days).
const limited = (dataset: Dataset, block: DashboardBlock, period: InsightPeriod) => narrowToDays(dataset, block, period)
const countedText = (matched: number, all: number, outside: number, noDate: number) => `${matched.toLocaleString('en')} of ${all.toLocaleString('en')} row${all === 1 ? '' : 's'} counted${outside || noDate ? ` (${[outside ? `${outside.toLocaleString('en')} outside the PI` : '', noDate ? `${noDate.toLocaleString('en')} without a date` : ''].filter(Boolean).join(', ')})` : ''}`

export function insightOf(block: DashboardBlock, dataset: Dataset | undefined, period: InsightPeriod | undefined, pi: string): MeetingInsight {
  const base: MeetingInsight = { id: block.id, title: block.title, type: block.type === 'list' ? 'table' : block.type, topic: cleanTopic(block.slideTopic) || defaultInsightTopic, page: cleanPage(block.slidePage) }
  // PIS-07: no rows worked out for a source the builder may not see; the fixed sentences, never the Git or Azure DevOps error.
  if (!dataset || dataset.problem) return { ...base, note: dataset?.problem === notAvailable ? insightNotAvailable : insightNotRead }
  const problems = blockProblems(dataset, block)
  if (problems.length) return { ...base, note: `This Insight cannot be drawn: ${problems.join(' ')}` }
  const { narrowed, applies } = period ? limited(dataset, block, period) : { narrowed: narrowRows(dataset, block, null), applies: false }
  const page = narrowed.page
  const out: MeetingInsight = { ...base, subject: blockSubject(dataset, block), counted: countedText(page.rows.length, narrowed.all, applies ? narrowed.outside : 0, applies ? narrowed.noDate : 0), ...(applies && period ? { period: `${pi}, ${formatShortDate(period.start)} – ${formatShortDate(period.end)}` } : {}) }
  if (!page.rows.length) return { ...out, note: insightNoData }
  const insight = asInsight(block)
  if (block.type === 'kpi') return { ...out, kpi: kpiText(kpiValue(page, block)) }
  if (block.type === 'narrative') {
    const lines = narrativeLines(page, insight).lines.map((line) => line.text).filter(Boolean)
    return lines.length ? { ...out, lines } : { ...out, note: 'Nothing to report for this selection.' }
  }
  // CHT-89: a Simple table — its columns and the first 50 of its rows as shown (the only Insight whose slide holds row values).
  if (block.type === 'list') {
    const { rows } = listData(page, insight)
    if (!rows.length) return { ...out, note: insightNoData }
    return { ...out, table: listSlideTable(page, insight, rows), ...(rows.length > maxListSlideRows ? { detail: `The first ${maxListSlideRows} of ${rows.length.toLocaleString('en')} rows; the Insights panel in PI Review → Summary lists them all.` } : {}) }
  }
  const data = blockData(page, block)
  if (!data.categories.length) return { ...out, note: insightNoData }
  const valueName = valueText(page, insight, data.currency)
  const split = data.series.length > 1
  const series = split ? data.series.map((entry) => entry.label) : [valueName]
  const categoryName = page.columns.find((column) => column.id === block.category)?.name ?? 'Category'
  const ordered = block.type === 'table' ? summaryRows(data) : data.categories.map((category, at) => ({ key: category.key, label: category.label, values: data.values[at], total: data.categoryTotals[at], rank: 0 }))
  const shown = ordered.slice(0, maxFigureRows)
  const table: InsightTable = {
    head: [categoryName, ...series, ...(split ? ['Total'] : [])],
    rows: shown.map((row) => [row.label, ...(split ? row.values.map((value) => formatShown(value, data.unit)) : [formatShown(row.values[0] ?? row.total, data.unit)]), ...(split ? [formatShown(row.total, data.unit)] : [])]),
    ...(block.type !== 'pareto' && block.type !== 'line' ? { foot: ['Total', ...(split ? data.seriesTotals.map((value) => formatShown(value, data.unit)) : [formatShown(data.total, data.unit)]), ...(split ? [formatShown(data.total, data.unit)] : [])] } : {}),
  }
  const detail = block.type === 'table' && isNestedPivot(insight) ? 'The nested rows and columns of the Insight are shown by its first field here.' : undefined
  if (block.type === 'table') return { ...out, table, ...(detail ? { detail } : {}) }
  const chart: InsightChart = { kind: block.type as InsightChart['kind'], categories: shown.map((row) => row.label), series, values: shown.map((row) => split ? row.values.map((value) => value ?? null) : [row.values[0] ?? row.total ?? null]), unit: data.unit, valueName }
  return { ...out, chart, table }
}

// PIS-03, PIS-05: every ticked Insight in the panel's order, over its own source's dataset.
export function buildInsights(input: InsightBuildInput): MeetingInsights {
  const bySource = new Map(input.datasets.map((dataset) => [dataset.key, dataset]))
  return { items: input.blocks.filter((block) => block.slide).slice(0, maxSnapshotInsights).map((block) => insightOf(block, bySource.get(block.source), input.period, input.pi)) }
}
