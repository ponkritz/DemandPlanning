// PIS-05…PIS-07 The figures of the Insights ticked as slides, worked out when the meeting is built — the same rules as the
// panel (narrowRows, blockData, kpiValue, narrativeLines) over the datasets the builder's rights give (builtinInsights.ts
// piReviewDatasets). A source the builder may not see gives the fixed sentence and no row is worked out or kept; a source
// not read gives the other fixed sentence (PIS-07). The snapshot keeps figures, never rows. Loaded on demand at the build.
import { asInsight, blockData, blockProblems, blockSubject, kpiText, kpiValue, monthFields, narrowRows, summaryRows, type DashboardBlock, type Dataset } from './dashboardPages.ts'
import { formatShown, isNestedPivot, valueText } from './onDemandInsights.ts'
import { narrativeLines } from './narratives.ts'
import { notAvailable } from './dashboardHours.ts'
import { cleanPage, cleanTopic, defaultInsightTopic, insightNoData, insightNotAvailable, insightNotRead, type InsightChart, type InsightTable, type MeetingInsight, type MeetingInsights } from './piMeetingInsights.ts'
import { formatShortDate } from './format.ts'

export const maxSnapshotInsights = 40
const maxFigureRows = 50
export interface InsightPeriod { start: string; end: string }
export interface InsightBuildInput { blocks: readonly DashboardBlock[]; datasets: readonly Dataset[]; period?: InsightPeriod; pi: string }
const dayOf = (value: unknown) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : ''

// PIS-06: the rows of a block with a period (Date) column limited to the PI's first and last day (both included, UTC days).
function limited(dataset: Dataset, block: DashboardBlock, period: InsightPeriod) {
  const base = narrowRows(dataset, block, null)
  const column = block.period ? dataset.page.columns.find((entry) => entry.id === block.period && entry.type === 'date') : undefined
  if (!column) return { narrowed: base, applies: false }
  let outside = 0, noDate = 0
  const rows = base.page.rows.filter((row) => {
    const day = dayOf(row.cells[column.id])
    if (!day) { noDate += 1; return false }
    // PIS-13: a release source's Month (the first day standing for its month, its rows already counted on the PI's days)
    // is inside when its month is one of the PI's months.
    if (monthFields.has(column.id) ? day.slice(0, 7) < period.start.slice(0, 7) || day.slice(0, 7) > period.end.slice(0, 7) : day < period.start || day > period.end) { outside += 1; return false }
    return true
  })
  return { narrowed: { ...base, page: { ...base.page, rows }, outside, noDate, byPeriod: true }, applies: true }
}
const countedText = (matched: number, all: number, outside: number, noDate: number) => `${matched.toLocaleString('en')} of ${all.toLocaleString('en')} row${all === 1 ? '' : 's'} counted${outside || noDate ? ` (${[outside ? `${outside.toLocaleString('en')} outside the PI` : '', noDate ? `${noDate.toLocaleString('en')} without a date` : ''].filter(Boolean).join(', ')})` : ''}`

export function insightOf(block: DashboardBlock, dataset: Dataset | undefined, period: InsightPeriod | undefined, pi: string): MeetingInsight {
  const base: MeetingInsight = { id: block.id, title: block.title, type: block.type, topic: cleanTopic(block.slideTopic) || defaultInsightTopic, page: cleanPage(block.slidePage) }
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
  const chart: InsightChart = { kind: block.type, categories: shown.map((row) => row.label), series, values: shown.map((row) => split ? row.values.map((value) => value ?? null) : [row.values[0] ?? row.total ?? null]), unit: data.unit, valueName }
  return { ...out, chart, table }
}

// PIS-03, PIS-05: every ticked Insight in the panel's order, over its own source's dataset.
export function buildInsights(input: InsightBuildInput): MeetingInsights {
  const bySource = new Map(input.datasets.map((dataset) => [dataset.key, dataset]))
  return { items: input.blocks.filter((block) => block.slide).slice(0, maxSnapshotInsights).map((block) => insightOf(block, bySource.get(block.source), input.period, input.pi)) }
}
