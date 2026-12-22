// PIS-01…PIS-12 The Insight slides of the PI Review Meeting (product owner, 15 Dec 2026: "Instead of creating a fresh set
// of Slides for Tool Validation — can I create an Insight and that be pulled into PI Review?"). An Insight of the PI
// Review Summary panel (PIR-225) ticked "Show as a slide in the PI Review Meeting" carries a Slide topic and a page; the
// Insights with the same topic (letter case and spaces ignored) and the same page are ONE slide titled "{Topic} – Pg {n}".
// The figures of each Insight are worked out when the meeting is built (piMeetingInsightsBuild.ts, with the rights of
// the person who builds it) and kept in the meeting's snapshot as figures — never the rows (CHT-89: a Simple table keeps the
// shown values of its first 50 rows). This file is the pure slide
// maker: no DOM, Git or network, and light (the heavy aggregation is loaded only at the build).
import { text } from './piMeetingText.ts'
import { barChart, chartColours, pieChart } from './piMeetingExec.ts'
import { cellOf, contentWidth, fixed, flowSlides, paragraph, table, tiles, type Block, type Cell, type Column } from './piMeetingLayout.ts'
import type { Meeting, Slide } from './piMeeting.ts'
import { formatInteger } from './format.ts'

export const maxInsightSlides = 10
export const maxInsightTopic = 40
export const maxInsightPage = 20
export const defaultInsightTopic = 'Insights'
export const insightsEyebrow = 'INSIGHTS'
export const insightTopicSuggestions = ['Tool Validation', 'Releases', 'Summary'] as const
// PIS-07: the two fixed sentences — never a Git or Azure DevOps error, a PAT or a path (PIR-43).
export const insightNotAvailable = 'Not available: the person who built this meeting may not see this data.'
export const insightNotRead = 'The data of this Insight could not be read when the meeting was built.'
export const insightNoData = 'No data for this selection.'

// A chart as the snapshot keeps it: the categories, the series and the values — figures only.
export interface InsightChart { kind: 'bar' | 'line' | 'pie' | 'pareto'; categories: string[]; series: string[]; values: (number | null)[][]; unit: '' | '%'; valueName: string }
export interface InsightTable { head: string[]; rows: string[][]; foot?: string[] }
// PIS-05: one Insight as the snapshot keeps it. subject — what it measures; counted — "n of N rows counted"; period — the
// PI's period line (PIS-06); kpi — a tile's value; note — why there is nothing to draw (the fixed sentences, no data, a
// chart that cannot be drawn); lines — a narrative's sentences.
export interface MeetingInsight {
  id: string; title: string; type: 'kpi' | 'bar' | 'line' | 'pie' | 'pareto' | 'table' | 'narrative'; topic: string; page: number
  subject?: string; counted?: string; period?: string; kpi?: string; chart?: InsightChart; table?: InsightTable; lines?: string[]; note?: string; detail?: string
}
export interface MeetingInsights { items: MeetingInsight[] }

// PIS-02: the topic as typed → trimmed, spaces collapsed, at most 40 characters; empty: "Insights". The page: a whole number 1…20, else 1.
export const cleanTopic = (value: unknown): string => [...(typeof value === 'string' ? value : '').replace(/\s+/g, ' ').trim()].slice(0, maxInsightTopic).join('').trim() // by characters: no half of an emoji
export const topicKey = (value: string) => (cleanTopic(value) || defaultInsightTopic).toLowerCase()
export const cleanPage = (value: unknown): number => typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= maxInsightPage ? value : 1
export const slideTitleOf = (topic: string, page: number) => `${cleanTopic(topic) || defaultInsightTopic} – Pg ${cleanPage(page)}`
export const slideItemOf = (topic: string, page: number) => `insight:${topicKey(topic)}:${cleanPage(page)}`

// PIS-03: the slides — one per topic and page; topics in the order they first appear, pages ascending (gaps kept).
export interface InsightGroup { topic: string; key: string; page: number; items: MeetingInsight[]; first: boolean }
export function insightGroups(items: readonly MeetingInsight[]): InsightGroup[] {
  const topics = new Map<string, { topic: string; pages: Map<number, MeetingInsight[]> }>()
  for (const item of items) {
    const key = topicKey(item.topic), page = cleanPage(item.page)
    const entry = topics.get(key) ?? { topic: cleanTopic(item.topic) || defaultInsightTopic, pages: new Map() }
    topics.set(key, entry)
    entry.pages.set(page, [...(entry.pages.get(page) ?? []), item])
  }
  return [...topics.entries()].flatMap(([key, entry]) => [...entry.pages.entries()].sort((a, b) => a[0] - b[0]).map(([page, list], at) => ({ topic: entry.topic, key, page, items: list, first: at === 0 })))
}
export const moreInsightSlidesText = (count: number) => `+ ${formatInteger(count)} more Insight slide${count === 1 ? '' : 's'} — see the Insights panel in PI Review → Summary.`
// PIS-04: how many Insight slides the panel's ticked Insights give, for the confirmation (before the cap).
export const insightSlideCount = (items: readonly { topic?: string; page?: number }[]) => insightGroups(items.map((item, at) => ({ id: String(at), title: '', type: 'kpi' as const, topic: item.topic ?? '', page: item.page ?? 1 }))).length

const palette = [chartColours.bar, chartColours.carried, chartColours.created, chartColours.total, chartColours.other]
const number = (value: number | null, unit: '' | '%') => value == null ? '—' : unit === '%' ? `${formatInteger(Number(value.toFixed(1)))}%` : formatInteger(Number(value.toFixed(2)))
const clip = (value: string, max: number) => [...value].length > max ? `${[...value].slice(0, Math.max(1, max - 1)).join('')}…` : value
const maxChartRows = 20, maxFigureColumns = 6

// A line chart (PIS-05): one line a series along the categories, the first and last values labelled.
function lineFigure(label: string, chart: InsightChart): Block {
  const width = contentWidth, height = 220, left = 56, right = 24, top = 24, bottom = 40, plotW = width - left - right, plotH = height - top - bottom
  const all = chart.values.flat().filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
  const max = Math.max(1, ...all) * 1.1, count = chart.categories.length
  const x = (at: number) => left + (count <= 1 ? plotW / 2 : at / (count - 1) * plotW), y = (value: number) => top + plotH - Math.max(0, value) / max * plotH
  const lines = chart.series.map((name, s) => {
    const points = chart.categories.map((_, at) => ({ at, value: chart.values[at]?.[s] })).filter((point): point is { at: number; value: number } => typeof point.value === 'number' && Number.isFinite(point.value))
    const colour = palette[s % palette.length]
    return `<polyline fill="none" stroke="${colour}" stroke-width="2" points="${points.map((point) => `${x(point.at).toFixed(1)},${y(point.value).toFixed(1)}`).join(' ')}"><title>${text(name)}</title></polyline>${points.map((point) => `<circle cx="${x(point.at).toFixed(1)}" cy="${y(point.value).toFixed(1)}" r="4" fill="${colour}"><title>${text(`${chart.categories[point.at]}: ${number(point.value, chart.unit)}`)}</title></circle>`).join('')}`
  }).join('')
  const step = Math.max(1, Math.ceil(count / 12))
  const labels = chart.categories.map((category, at) => at % step === 0 ? `<text x="${x(at).toFixed(1)}" y="${height - 18}" text-anchor="middle" class="label">${text(clip(category, 12))}</text>` : '').join('')
  const legend = chart.series.length > 1 ? chart.series.map((name, s) => `<text x="${left + s * 160}" y="12" class="label" fill="${palette[s % palette.length]}">${text(clip(name, 22))}</text>`).join('') : ''
  return fixed(`<figure class="chart"><svg class="chart" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${text(label)}"><line x1="${left}" y1="${top + plotH}" x2="${width - right}" y2="${top + plotH}" stroke="${chartColours.axis}" stroke-width="1"></line><text x="${left - 6}" y="${top + 4}" text-anchor="end" class="label">${text(number(max / 1.1, chart.unit))}</text>${lines}${labels}${legend}</svg></figure>`, height)
}
// A pie chart: each category's share of the first series, the legend beside it (PIR-279: drawn by the one pie drawer of piMeetingExec.ts).
function pieFigure(label: string, chart: InsightChart): Block {
  const parts = chart.categories.map((category, at) => ({ category, value: Math.max(0, chart.values[at]?.[0] ?? 0) })).filter((part) => part.value > 0)
  const sum = parts.reduce((total, part) => total + part.value, 0)
  const piece = pieChart(label, parts.map((part) => ({ ...part, title: `${part.category}: ${number(part.value / sum * 100, '%')}`, legend: `${clip(part.category, 40)} — ${number(part.value / sum * 100, '%')}` })), { colour: (at) => palette[at % palette.length] })
  return fixed(piece.html, piece.height)
}
// A bar or Pareto chart: horizontal bars (the exec slides' drawer), stacked by series.
function barFigure(label: string, chart: InsightChart): Block {
  const rows = chart.categories.slice(0, maxChartRows).map((category, at) => ({ label: category, parts: chart.series.map((_, s) => Math.max(0, chart.values[at]?.[s] ?? 0)), total: number(chart.values[at]?.reduce<number>((sum, value) => sum + (value ?? 0), 0) ?? null, chart.unit) }))
  return barChart(label, rows, chart.series.map((name, at) => ({ name, colour: palette[at % palette.length] })), { axis: chart.valueName })
}
function figureOf(item: MeetingInsight): Block | null {
  const chart = item.chart
  if (!chart) return null
  return chart.kind === 'line' ? lineFigure(item.title, chart) : chart.kind === 'pie' ? pieFigure(item.title, chart) : barFigure(item.title, chart)
}
// PIS-05, PIS-08: the figures table — a chart's table is what the .pptx keeps (no picture of the chart).
function figuresTable(item: MeetingInsight, data: InsightTable): Block {
  const shown = Math.min(data.head.length, 1 + maxFigureColumns), rest = shown > 1 ? Math.floor(60 / (shown - 1)) : 0
  const columns: Column[] = data.head.slice(0, shown).map((label, at) => ({ label, width: at === 0 ? 100 - rest * (shown - 1) : rest, lines: 1, ...(at > 0 ? { num: true } : {}) }))
  const rows: Cell[][] = data.rows.map((row) => row.slice(0, shown).map((cell, at) => at === 0 ? cellOf(cell) : { ...cellOf(cell), num: true }))
  return table({ label: `${item.title}: figures`, className: 'insight-figures', columns, rows: data.foot ? [...rows, data.foot.slice(0, shown).map((cell, at) => at === 0 ? { ...cellOf(cell), head: true } : { ...cellOf(cell), num: true })] : rows })
}
// One Insight's blocks: its title, the line saying what it measures, its figures (PIS-05).
function insightBlocks(item: MeetingInsight): Block[] {
  const head = paragraph('insight-title', item.title, { font: 17, lineHeight: 24, max: 1, html: `<strong>${text(item.title)}</strong>` })
  const meta = [item.subject, item.counted, item.period].filter(Boolean).join(' · ')
  const lead = [head, ...(meta ? [paragraph('muted', meta, { font: 13, lineHeight: 18, max: 2 })] : [])]
  if (item.note) return [...lead, paragraph('muted', item.note, { font: 14, lineHeight: 20, max: 2 })]
  if (item.type === 'narrative') return [...lead, ...(item.lines?.length ? item.lines.map((line) => paragraph('', line, { font: 15, lineHeight: 21, max: 3 })) : [paragraph('muted', insightNoData, { font: 14, lineHeight: 20, max: 1 })])]
  if (item.type === 'kpi') return lead
  const figure = figureOf(item)
  const data = item.table
  if (!figure && !data) return [...lead, paragraph('muted', insightNoData, { font: 14, lineHeight: 20, max: 1 })]
  return [...lead, ...(figure ? [figure] : []), ...(data ? [figuresTable(item, data)] : []), ...(item.detail ? [paragraph('muted', item.detail, { font: 12, lineHeight: 17, max: 2 })] : [])]
}
// PIS-03: the blocks of one slide — the KPI tiles side by side (the panel's tile row), then the other Insights one under the other.
function groupBlocks(group: InsightGroup, more: string): Block[] {
  const kpis = group.items.filter((item) => item.type === 'kpi'), others = group.items.filter((item) => item.type !== 'kpi')
  const tileBlock = kpis.length ? [tiles(kpis.map((item) => ({ label: item.title, value: item.note ? '—' : item.kpi ?? '—', detail: item.note ?? ([item.subject, item.counted, item.period].filter(Boolean).join(' · ') || undefined) })))] : []
  return [...tileBlock, ...others.flatMap(insightBlocks), ...(more ? [paragraph('muted', more, { font: 14, lineHeight: 20, max: 1 })] : [])]
}
// PIS-03…PIS-05, PIS-12: the slides of the kind 'insights' — at most 10, the rest as "+ n more Insight slides"; none without
// a ticked Insight. (PIS-12's "Conducted by" line is on the deck's title slide, piMeeting.ts.) Each slide names its section (the kind) and its item (topic and page) for the arrangement (PIS-10).
export function insightSlides(meeting: Pick<Meeting, 'insights'>): Slide[] {
  const items = meeting.insights?.items ?? []
  if (!items.length) return []
  const groups = insightGroups(items), shown = groups.slice(0, maxInsightSlides), left = groups.length - shown.length
  return shown.flatMap((group, at) => flowSlides('insights', insightsEyebrow, slideTitleOf(group.topic, group.page), groupBlocks(group, at === shown.length - 1 && left > 0 ? moreInsightSlidesText(left) : '')).map((slide) => ({ ...slide, section: 'kind:insights', item: slideItemOf(group.topic, group.page) })))
}
