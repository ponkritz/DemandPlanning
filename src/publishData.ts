import { periodMonths, periodOf, type Period } from './dashboard.ts'
import { hoursSource, hoursSourceName, isToolSource, narrowRows, pageDataset, pageSource, type Dashboard, type DashboardBlock, type Dataset, type ViewerFilter } from './dashboardPages.ts'
import { fieldText, narrowInsightRows, periodText, readChoice, resolveFilterSetup, type ViewerChoice } from './insightFilters.ts'
import { hiddenFigure, lastUpdate, pageLookups, withFormulaValues, chartPage, type ColorPins, type Insight, type InsightFilterSetup, type OnDemandColumn, type OnDemandPage, type OnDemandRow } from './onDemand.ts'
import { bucketsOf, noneLabel } from './onDemandInsights.ts'
import { periodBefore } from './narratives.ts'
import { localToday } from './onDemandFormula.ts'
import { readReport, type PublishedReport } from './publishReport.ts'

// OND-90…OND-99 Publish an interactive HTML dashboard: the data a published file holds — only the rows that pass the
// publisher's filters at publish time (a table page: the Insights filter row, OND-50…OND-60; an On-Demand Dashboard:
// its period and filter row, DSH-07, for each data source only the rows a block counts), never a hidden row (OND-39),
// with the page's or dashboard's definition (columns, charts / blocks, tabs, filters, sizes, colours) and who published
// it, when and with which filters. No token, no Git path, no address. Kept free of React and of the DOM so that every
// rule is tested on its own (tests/standalone-html.test.mjs); the viewer (src/standalone/) reads the same shapes.

export const publishedSchema = 1
// The id of the file's JSON data block (src/standaloneHtml.ts writes it, the viewer reads it).
export const dataElementId = 'dp-published'
// A row as published: its id, key and number, when it was added and last changed, by whom (a name, never an address), and its cells — no
// update log (old values), no hidden flag.
export interface PublishedRow { id: string; key?: string; seq?: number; addedBy?: string; addedAt?: string; updatedBy?: string; updatedAt?: string; cells: OnDemandRow['cells'] }
// compare (OND-91): the rows of the period before the cut that a Narrative compares with — only the cells it reads, never
// listed or counted.
// A table page as published: all — its rows that are not hidden; rows — those that pass the cut.
export interface PublishedSource { id: string; name: string; description: string; keyPrefix: string; columns: OnDemandColumn[]; insights: Insight[]; insightFilters?: InsightFilterSetup; colors?: ColorPins; rows: PublishedRow[]; all: number; compare?: PublishedRow[] }
export interface PublishedDashboard { tabs: Dashboard['tabs']; filters: ViewerFilter[]; blocks: DashboardBlock[]; colors?: ColorPins }
// by / at: "Published by {by} on {at}" (at in the publisher's time zone, OND-71); cut: the filters the data was cut
// with, one entry each ("Found on: Q3 2026", "Department: QRE"), empty = every row; rows / all: rows in the file and
// rows the page(s) have (not hidden); notes: what was left out and why.
// hours (OND-144): the publisher's choices for the Time Writing hours the file was cut with (a dashboard with blocks
// over them); sample: the file holds the synthetic sample's hours (the viewer shows a Sample data banner).
export interface PublishedMeta { by: string; at: string; atIso: string; cut: string[]; rows: number; all: number; notes: string[]; scheduled?: boolean; hours?: HoursChoices; sample?: boolean }
// PUB-11: kind 'page' — a report page (Team Capacity, a Release page, …): its tiles and tables in page (no sources).
export interface PublishedFile { schema: 1; kind: 'table' | 'dashboard' | 'page'; name: string; description: string; meta: PublishedMeta; sources: PublishedSource[]; dashboard?: PublishedDashboard; page?: PublishedReport; charts: boolean }

// OND-144 The publisher's choices for the
// Time Writing hours of a dashboard: names — By team member (each person's hours with their name) instead of Totals only;
// hideSmall — Hide figures from fewer than 3 people; sample — publish the synthetic sample's hours, marked as sample data.
// The safe choices (OND-143's) are the default and what a scheduled publish uses unless its setup says otherwise.
export interface HoursChoices { names: boolean; hideSmall: boolean; sample: boolean }
export const safeHoursChoices: HoursChoices = { names: false, hideSmall: true, sample: false }
// Read back strictly (local storage, a schedule's cut): anything else is the safe default.
export function readHoursChoices(raw: unknown): HoursChoices {
  const value = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {}
  return { names: value.names === true, hideSmall: value.hideSmall !== false, sample: value.sample === true }
}
// The choices in words, as the pop-up's schedule line and the file's header state them.
export const hoursChoicesText = (choices: HoursChoices) => `Time Writing hours: ${choices.names ? 'by team member, with names' : `totals only, without names; figures from fewer than ${hoursMinPeople} people ${choices.hideSmall ? 'hidden' : 'shown'}`}; sample hours ${choices.sample ? 'published, marked as sample data' : 'refused'}.`

// OND-144: the hours choices last used for a dashboard on this computer (Publish now or Save schedule), read strictly;
// none: the safe default. Kept in local storage per dashboard, never in Git.
export const hoursChoicesKey = 'demand-planning-publish-hours-choices-v1'
export function rememberedHoursChoices(pageId: string): HoursChoices {
  try { const all = JSON.parse(localStorage.getItem(hoursChoicesKey) ?? '{}') as Record<string, unknown>; return readHoursChoices(all && typeof all === 'object' ? all[pageId] : undefined) } catch { return { ...safeHoursChoices } }
}
export function rememberHoursChoices(pageId: string, choices: HoursChoices) {
  try { const all = JSON.parse(localStorage.getItem(hoursChoicesKey) ?? '{}') as Record<string, unknown>; localStorage.setItem(hoursChoicesKey, JSON.stringify({ ...(all && typeof all === 'object' && !Array.isArray(all) ? all : {}), [pageId]: readHoursChoices(choices) })) } catch { /* not kept: the safe default next time */ }
}

// A cut's hours choices: those saved with it (Publish now: the pop-up's; a schedule: its setup), else the safe ones.
export const hoursChoicesOf = (cut: { kind: string; hours?: HoursChoices }): HoursChoices => cut.kind === 'dashboard' && cut.hours ? readHoursChoices(cut.hours) : { ...safeHoursChoices }

// What a publish is cut with: a table page's Insights filter row choice, or a dashboard's period and filter values
// (hours: the Time Writing hours choices, OND-144; none: the safe default).
export type PublishCut = { kind: 'table'; choice: ViewerChoice } | { kind: 'dashboard'; period: Period; choices: Record<string, string[]>; hours?: HoursChoices }
const noPeriod = (): Period => ({ years: [], quarters: [], months: [] })
// A cut read back strictly (it is kept with a schedule in local storage, OND-96): anything not of the shape is dropped.
export function readCut(raw: unknown): PublishCut | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const value = raw as { kind?: unknown; choice?: unknown; period?: unknown; choices?: unknown; hours?: unknown }
  if (value.kind === 'table') return { kind: 'table', choice: readChoice(value.choice) }
  if (value.kind !== 'dashboard') return undefined
  const choices: Record<string, string[]> = {}
  if (value.choices && typeof value.choices === 'object' && !Array.isArray(value.choices)) {
    for (const [id, list] of Object.entries(value.choices as Record<string, unknown>).slice(0, 20)) {
      if (!/^[\w-]{1,40}$/.test(id) || !Array.isArray(list)) continue
      const kept = [...new Set(list.filter((entry): entry is string => typeof entry === 'string').map((entry) => entry.slice(0, 120)))].slice(0, 200)
      if (kept.length) choices[id] = kept
    }
  }
  return { kind: 'dashboard', period: periodOf(value.period, noPeriod()), choices, ...(value.hours !== undefined ? { hours: readHoursChoices(value.hours) } : {}) }
}

// OND-213: who added or changed a row is published only when it is a name: a work email address leaves the app's rights
// with the file, so it is left out.
const publishedAuthor = (by: string | undefined) => by && !by.includes('@') ? by : undefined
export function publishedRow(row: OnDemandRow): PublishedRow {
  const last = lastUpdate(row)
  const out: PublishedRow = { id: row.id, cells: row.cells }
  if (row.key) out.key = row.key
  if (row.seq) out.seq = row.seq
  const added = publishedAuthor(row.addedBy)
  if (added) out.addedBy = added
  if (row.addedAt) out.addedAt = row.addedAt
  if (last && (last.at !== row.addedAt || last.by !== (row.addedBy ?? ''))) { const by = publishedAuthor(last.by); if (by) out.updatedBy = by; out.updatedAt = last.at }
  return out
}
function source(page: OnDemandPage, rows: OnDemandRow[], all: number, charts: boolean, today?: string): PublishedSource {
  // OND-150: a Formula column is published with its values as computed now, as a column of its result type.
  const computed = withFormulaValues({ columns: page.columns, rows, [pageLookups]: page[pageLookups] }, today)
  const out: PublishedSource = { id: page.id, name: page.name, description: page.description, keyPrefix: page.keyPrefix, columns: computed.columns, insights: charts ? page.insights : [], rows: computed.rows.map(publishedRow), all }
  if (charts && page.insightFilters) out.insightFilters = page.insightFilters
  if (page.colors) out.colors = page.colors
  return out
}
// The page the viewer's charts read: the published source as an On-Demand page (rows without log or hidden flag).
export function sourcePage(published: PublishedSource): OnDemandPage {
  return { schema: 1, kind: 'on-demand-page', id: published.id, name: published.name, description: published.description, keyPrefix: published.keyPrefix, columns: published.columns, insights: published.insights, ...(published.insightFilters ? { insightFilters: published.insightFilters } : {}), ...(published.colors ? { colors: published.colors } : {}),
    rows: published.rows.map((row) => ({ id: row.id, key: row.key, seq: row.seq, addedBy: row.addedBy, addedAt: row.addedAt, cells: row.cells })) }
}
// CHT-62: the published page with the rows a Narrative compares with; null when the file has none.
export function compareSourcePage(published: PublishedSource): OnDemandPage | null {
  return published.compare?.length ? sourcePage({ ...published, rows: [...published.rows, ...published.compare] }) : null
}
// The rows of the periods just before those kept, for the Narratives given (their own period column and grain): base —
// the rows that pass the filters without the period; fields — the filter columns kept beside the Narrative's own.
function compareRows(page: OnDemandPage, kept: OnDemandRow[], narratives: { insight: Pick<Insight, 'narrative'>; base?: OnDemandPage }[], fields: string[]): PublishedRow[] {
  const inFile = new Set(kept.map((row) => row.id)), found = new Map<string, OnDemandRow>(), used = new Set(fields)
  for (const { insight, base } of narratives) {
    const column = page.columns.find((entry) => entry.id === insight.narrative?.period && entry.type === 'date')
    if (!base || !column) continue
    const grain = insight.narrative?.grain ?? 'month'
    const keyOf = (row: OnDemandRow) => bucketsOf(column, row.cells[column.id], grain)[0]?.key ?? ''
    const before = new Set([...new Set(kept.map(keyOf))].filter((key) => /^\d{4}/.test(key)).map((key) => periodBefore(key, grain).key))
    const text = JSON.stringify(insight)
    for (const entry of page.columns) if (text.includes(JSON.stringify(entry.id))) used.add(entry.id)
    for (const row of base.rows) if (!inFile.has(row.id) && before.has(keyOf(row))) found.set(row.id, row)
  }
  return [...found.values()].map((row) => ({ id: row.id, cells: Object.fromEntries(Object.entries(row.cells).filter(([id]) => used.has(id))) }))
}
const compareNote = (count: number) => `${rowsText(count)} of the period before ${count === 1 ? 'is' : 'are'} in the file only for the comparisons in its narratives.`
export const sampleRefusal = (name: string) => `Sample data is shown for ${name}: switch to Live to publish.`
const rowsText = (count: number) => `${count} row${count === 1 ? '' : 's'}`

// OND-91 A table page: its rows that are not hidden and pass the publisher's Insights filter row (period and filters,
// as the charts count them, OND-54); a Table page (no Insights) or one without a filter row: every row not hidden.
export function cutTablePage(page: OnDemandPage, { kind, choice, publishedBy, now, at, scheduled = false }: { kind: string; choice: ViewerChoice; publishedBy: string; now: Date; at: string; scheduled?: boolean }): PublishedFile {
  if (page.sample) throw new Error(sampleRefusal(page.name))
  const visible = chartPage(page, localToday(now)) // OND-207: the filter row may use a Formula column's values
  const charts = kind === 'table-insights'
  const currentYear = Number(now.toISOString().slice(0, 4))
  const setup = charts ? resolveFilterSetup(visible) : { fields: [], dropped: [] }
  const narrowed = narrowInsightRows(visible, setup, choice, currentYear)
  const cut = !narrowed.active ? [] : [
    setup.period && narrowed.months ? `${setup.period.name}: ${periodText(narrowed.months, currentYear, choice.period, now.toISOString().slice(0, 7))}` : '',
    ...setup.fields.map((column) => fieldText(column, choice.fields[column.id], narrowed.currencies[column.id])),
  ].filter(Boolean)
  const notes = narrowed.noDate && setup.period ? [`${rowsText(narrowed.noDate)} without a date in ${setup.period.name} left out by the period.`] : []
  const rows = narrowed.page.rows
  const compare = charts ? compareRows(visible, rows, visible.insights.filter((insight) => insight.type === 'narrative').map((insight) => ({ insight, base: narrowed.base })), setup.fields.map((column) => column.id)) : []
  if (compare.length) notes.push(compareNote(compare.length))
  return { schema: 1, kind: 'table', name: page.name, description: page.description, charts: charts && visible.insights.length > 0,
    meta: { by: publishedBy, at, atIso: now.toISOString(), cut, rows: rows.length, all: visible.rows.length, notes, ...(scheduled ? { scheduled } : {}) },
    sources: [{ ...source(visible, rows, visible.rows.length, charts, localToday(now)), ...(compare.length ? { compare } : {}) }] }
}

// OND-92 The rows of one data source a dashboard counts: those that pass at least one block over it (its period
// column in the months, the filter row's values of that source). Used for the cut at publish time and in the viewer.
export function dashboardRows(blocks: DashboardBlock[], dataset: Dataset, months: string[] | null, filters: ViewerFilter[], choices: Record<string, string[]>): OnDemandRow[] {
  const kept = new Set<string>()
  for (const block of blocks) if (block.source === dataset.key) for (const row of narrowRows(dataset, block, months, filters, choices).page.rows) kept.add(row.id)
  return dataset.page.rows.filter((row) => kept.has(row.id))
}
// The dashboard's filter row as words: "Department: QRE, Scrap"; a column found in two sources says which.
export function dashboardFilterLabel(filter: ViewerFilter, filters: ViewerFilter[], sourceOf: (key: string) => { name: string; columns: OnDemandColumn[] } | undefined) {
  const found = sourceOf(filter.source)
  const name = found?.columns.find((column) => column.id === filter.column)?.name ?? '(removed column)'
  return filters.some((other) => other.column === filter.column && other.source !== filter.source) ? `${name} (${found?.name ?? '?'})` : name
}

// OND-143 The Time Writing hours
// (DSH-16) are published only as totals by Stream, Feature and Month. Each DSH-16 row is one person's hours, so the
// columns that name a person or narrow to a small group of people — Team member, Region and Role — are never published,
// and neither is a block that groups, splits or filters by them, averages the hours (an Average is worked out over each
// person's rows, so it cannot be published without them), or whose settings name a team member (a title, an axis title,
// a narrative). A value the publisher ticked in the filter row on Team member, Region or Role narrows every block over
// the hours to those people: then none is published. The file holds, instead of the per-person rows, one row per
// combination of the fields the published blocks use (e.g. Stream × Month) with the summed hours — the totals those
// blocks show, equal to the app's. A Stream or Feature whose title holds a team member's name is replaced by `withheld`.
// Small groups: a row of the file — one combination of the published
// fields — whose hours come from fewer than 3 distinct team members (those with planned or booked hours in it, counted
// with Dataset.samePerson, DSH-16's identity) holds hiddenFigure in its hour cells, not the hours. The viewer measures
// such a cell as NaN, so every figure that includes it — a block's cell, a row, column or grand total, a sub-total, a
// KPI tile, a share — shows hiddenFigure too: every number in the file is a sum of whole rows of 3 or more people, and
// no subtraction of figures in the file gives a withheld one (complementary suppression).
// Sample: with the synthetic Azure DevOps sample loaded, no block over
// the hours is published (as OND-75 for a table page in Sample); the pop-up and the file say so.
export const hoursPersonColumns = ['tw-person', 'tw-region', 'tw-role']
export const hoursMinPeople = 3
export const hoursHidden = hiddenFigure
export const hoursTotalsNote = 'Time Writing hours are published as totals by stream, Feature and month, without names: no team member, region or role is in this file.'
export const hoursSmallGroupsNote = `A figure of the Time Writing hours from fewer than ${hoursMinPeople} people shows “${hiddenFigure}” instead of the hours, and so does every total that includes one: those hours are not in this file.`
export const hoursSampleRefusal = 'Sample data is shown for the Time Writing hours: load your Azure DevOps data to publish them.'
export const withheldTitle = '(title withheld: names a team member)'
export const hoursNamesNote = 'This file contains the Time Writing hours of named team members: anyone who receives it can read each person’s hours, also people who may not see Team Capacity in the app.'
export const hoursSmallShownNote = `Figures of the Time Writing hours from fewer than ${hoursMinPeople} people are not hidden in this file: a reader who knows who works on a stream or Feature can tell one person’s hours.`
export const hoursSampleNote = 'Sample data: the Time Writing hours in this file are the synthetic sample’s made-up hours of made-up people, not real figures.'
const hoursFields = (block: DashboardBlock) => [block.category, block.second, block.rows2, block.rows3, block.second2, block.value, block.options?.plan, block.period, block.narrative?.period, ...(block.list?.fields ?? []), block.list?.sortBy, ...block.filters.map((filter) => filter.column)].filter((id): id is string => Boolean(id))
// The team members of the hours (Unassigned is not a person; a name under 3 characters would match too much).
export const hoursNames = (dataset: Dataset) => [...new Set(dataset.page.rows.map((row) => String(row.cells['tw-person'] ?? '').trim()))].filter((name) => name.length >= 3 && name !== 'Unassigned')
const namesIn = (text: string, names: string[]) => { const lower = text.toLowerCase(); return names.some((name) => lower.includes(name.toLowerCase())) }
// Whether a block over the hours could show one person's hours (then it is not published).
export function hoursBlockPersonal(block: DashboardBlock, names: string[]): boolean {
  return block.measure !== 'sum' || hoursFields(block).some((id) => hoursPersonColumns.includes(id)) || namesIn(JSON.stringify(block), names)
}
interface HoursCut { source?: PublishedSource; blocks: DashboardBlock[]; filters: ViewerFilter[]; notes: string[]; scrub: (text: string) => string; sample?: boolean }
const blocksText = (count: number, what: string) => `${count} block${count === 1 ? '' : 's'} over the Time Writing hours${what} ${count === 1 ? 'is' : 'are'} not published`
function cutHours(dashboard: Dashboard, dataset: Dataset | undefined, months: string[] | null, choices: Record<string, string[]>, taken: Set<string>, chosen: HoursChoices): HoursCut {
  const over = dashboard.blocks.filter((block) => block.source === hoursSource)
  const none: HoursCut = { blocks: [], filters: [], notes: [], scrub: (text) => text }
  if (!over.length) return none
  if (!dataset || dataset.problem) return { ...none, notes: [`${blocksText(over.length, '')}${dataset?.problem ? `: ${dataset.problem}` : '.'}`] }
  if (dataset.sample && !chosen.sample) return { ...none, notes: [`${blocksText(over.length, '')}: ${hoursSampleRefusal}`] }
  const sampleNotes = dataset.sample ? [hoursSampleNote] : []
  let id = 'time-writing-hours'
  for (let n = 2; taken.has(id); n++) id = `time-writing-hours-${n}`
  const key = pageSource(id)
  const own = dashboard.filters.filter((filter) => filter.source === hoursSource)
  if (chosen.names) {
    // OND-144 By team member: every block over the hours, with the per-person rows they count (only the fields the blocks
    // and the filter row use), so averages and the blocks by team member, region or role equal the app's.
    const used = new Set([...over.flatMap(hoursFields), ...own.map((filter) => filter.column)])
    const fields = dataset.page.columns.filter((column) => used.has(column.id))
    const rows = dashboardRows(over, dataset, months, own, choices).map((row, index) => ({ id: `h${index + 1}`, cells: Object.fromEntries(fields.map((column) => [column.id, row.cells[column.id] ?? ''])) }))
    const source: PublishedSource = { id, name: hoursSourceName, description: hoursNamesNote, keyPrefix: 'TWH', insights: [], rows, all: dataset.page.rows.length,
      columns: fields.map((column) => column.id === 'tw-person' ? { ...column, options: [...new Set(rows.map((row) => String(row.cells['tw-person'] ?? '')))].filter(Boolean).sort((a, b) => a.localeCompare(b)) } : column) }
    return { source, blocks: over.map((block) => ({ ...block, source: key })), filters: own.map((filter) => ({ ...filter, source: key })), notes: [...sampleNotes, hoursNamesNote], scrub: (text) => text, sample: dataset.sample }
  }
  const names = hoursNames(dataset)
  const scrub = (text: string) => namesIn(text, names) ? withheldTitle : text
  const narrowedToPeople = own.some((filter) => hoursPersonColumns.includes(filter.column) && choices[filter.id]?.length)
  const blocks = narrowedToPeople ? [] : over.filter((block) => !hoursBlockPersonal(block, names))
  const left = over.length - blocks.length
  const notes = !left ? [] : [`${blocksText(left, ' per team member')}: ${narrowedToPeople ? `the filter row narrows ${left === 1 ? 'it' : 'them'} to a team member, region or role.` : `${left === 1 ? 'it shows, filters or averages' : 'they show, filter or average'} hours by team member, region or role.`}`]
  if (!blocks.length) return { ...none, notes: [...sampleNotes, ...notes] }
  // The fields the published blocks and the filter row use, in the source's column order; never a person's column.
  const columns = dataset.page.columns.filter((column) => !hoursPersonColumns.includes(column.id))
  const kept = own.filter((filter) => columns.some((column) => column.id === filter.column))
  const used = new Set([...blocks.flatMap(hoursFields), ...kept.map((filter) => filter.column)])
  const fields = columns.filter((column) => used.has(column.id))
  const sums = fields.filter((column) => column.type === 'number'), keys = fields.filter((column) => column.type !== 'number')
  // The per-person rows the blocks count with the publisher's period and filters, and all of them, summed per combination;
  // a combination whose Planned (or Booked) hours come from fewer than 3 distinct team members — each measure counted on its
  // own: a person with planned but no booked hours does not count for the booked total — holds hiddenFigure instead.
  const samePerson = dataset.samePerson ?? ((name: string) => name.trim().toLowerCase())
  const totals = (rows: Dataset['page']['rows']) => {
    const groups = new Map<string, { cells: Record<string, string>; sums: number[]; people: Set<string>[] }>()
    for (const row of rows) {
      const cells = Object.fromEntries(keys.map((column) => [column.id, scrub(String(row.cells[column.id] ?? ''))]))
      const key = JSON.stringify(keys.map((column) => cells[column.id]))
      const entry = groups.get(key) ?? { cells, sums: sums.map(() => 0), people: sums.map(() => new Set<string>()) }
      // Unassigned is not a person (as in hoursNames): it never helps a total over the limit.
      const who = String(row.cells['tw-person'] ?? '').trim(), person = who.toLowerCase() === 'unassigned' ? '' : samePerson(who)
      sums.forEach((column, at) => { const value = Number(row.cells[column.id]); if (Number.isFinite(value)) { entry.sums[at] += value; if (person && value !== 0) entry.people[at].add(person) } })
      groups.set(key, entry)
    }
    return [...groups.values()].map((entry, index) => ({ id: `h${index + 1}`, cells: { ...entry.cells, ...Object.fromEntries(sums.map((column, at) => [column.id, chosen.hideSmall && entry.people[at].size < hoursMinPeople ? hiddenFigure : String(Math.round(entry.sums[at] * 100) / 100)])) } }))
  }
  const counted = dashboardRows(blocks, dataset, months, own, choices)
  const source: PublishedSource = { id, name: hoursSourceName, description: hoursTotalsNote, keyPrefix: 'TWH', insights: [], rows: totals(counted), all: totals(dataset.page.rows).length,
    columns: fields.map((column) => column.options.length ? { ...column, options: [...new Set(column.options.map(scrub))] } : column) }
  return { source, blocks: blocks.map((block) => ({ ...block, source: key })), filters: kept.map((filter) => ({ ...filter, source: key })), notes: [...sampleNotes, ...notes, hoursTotalsNote, chosen.hideSmall ? hoursSmallGroupsNote : hoursSmallShownNote], scrub, sample: dataset.sample }
}

// OND-92 An On-Demand Dashboard: for each table page a block reads, its rows that are not hidden and that a block
// counts with the publisher's period (nothing ticked: the current year, DSH-07) and filter values; blocks over the
// Time Writing hours only as totals without names (OND-143; hours: the DSH-16 data source over the period's months, as
// the publisher may see it); blocks over a page that is gone, over a Tool Validations list or over an Azure DevOps query
// are left out (named in the notes); a page in Sample refuses it.
// hoursChoices (OND-144): the publisher's choices for the hours; none — the safe default (totals only, small groups
// hidden, sample refused).
export function cutDashboard({ name, description, dashboard, pageOf, period, choices, publishedBy, now, at, scheduled = false, hours, hoursChoices = safeHoursChoices }: { name: string; description: string; dashboard: Dashboard; pageOf: (id: string) => OnDemandPage | null; period: Period; choices: Record<string, string[]>; publishedBy: string; now: Date; at: string; scheduled?: boolean; hours?: (months: string[]) => Dataset; hoursChoices?: HoursChoices }): PublishedFile {
  const notes: string[] = []
  const pages = new Map<string, OnDemandPage>()
  for (const block of dashboard.blocks) {
    const id = block.source.startsWith('page:') ? block.source.slice(5) : ''
    if (!id || pages.has(id)) continue
    const found = pageOf(id)
    if (found?.sample) throw new Error(sampleRefusal(found.name))
    if (found) pages.set(id, chartPage(found, localToday(now)))
  }
  const currentYear = Number(now.toISOString().slice(0, 4))
  const months = periodMonths(period, currentYear)
  const pageBlocks = dashboard.blocks.filter((block) => pages.has(block.source.slice(5)) && block.source.startsWith('page:'))
  const hoursData = hours && (dashboard.blocks.some((block) => block.source === hoursSource) || dashboard.filters.some((filter) => filter.source === hoursSource)) ? hours(months) : undefined
  const overHours = dashboard.blocks.filter((block) => block.source === hoursSource).length
  const hoursCut = cutHours(dashboard, hoursData, months, choices, new Set(pages.keys()), hoursChoices)
  // The blocks in the dashboard's order: those over a table page and those over the hours that are published.
  const published = new Map([...pageBlocks, ...hoursCut.blocks].map((block) => [block.id, block]))
  const blocks = dashboard.blocks.flatMap((block) => published.get(block.id) ?? [])
  // DSH-19: a block over an Azure DevOps query is never published — its rows are read with each viewer's own PAT.
  const azure = dashboard.blocks.filter((block) => /^az[qvm]:/.test(block.source)).length
  const tools = dashboard.blocks.filter((block) => isToolSource(block.source)).length
  // OND-144: the header states the choices the hours were published with.
  const hoursRead = Boolean(overHours && hoursData && !hoursData.problem)
  if (hoursRead) notes.push(hoursChoicesText(hoursChoices))
  notes.push(...hoursCut.notes)
  if (tools) notes.push(`${tools} block${tools === 1 ? '' : 's'} over a Tool Validations list ${tools === 1 ? 'is' : 'are'} not published.`)
  if (azure) notes.push(`${azure} block${azure === 1 ? '' : 's'} over an Azure DevOps query ${azure === 1 ? 'is' : 'are'} not published: its rows are read with each viewer’s own PAT.`)
  const missing = dashboard.blocks.length - pageBlocks.length - overHours - tools - azure
  if (missing) notes.push(`${missing} block${missing === 1 ? '' : 's'} over a table page that is no longer there ${missing === 1 ? 'is' : 'are'} left out.`)
  const hoursFilters = new Map(hoursCut.filters.map((filter) => [filter.id, filter]))
  const filters = dashboard.filters.flatMap((filter) => hoursFilters.get(filter.id) ?? (pages.has(filter.source.slice(5)) && filter.source.startsWith('page:') ? [filter] : []))
  const kept = Object.fromEntries(Object.entries(choices).filter(([id, list]) => list.length && filters.some((filter) => filter.id === id)))
  const sources: PublishedSource[] = []
  for (const page of pages.values()) {
    const dataset = pageDataset(page)
    const rows = dashboardRows(pageBlocks, dataset, months, filters, kept)
    const compare = compareRows(page, rows, pageBlocks.filter((block) => block.type === 'narrative' && block.source === dataset.key).map((block) => ({ insight: block as Pick<Insight, 'narrative'>, base: narrowRows(dataset, block, months, filters, kept).base })), filters.filter((filter) => filter.source === dataset.key).map((filter) => filter.column))
    if (compare.length) notes.push(compareNote(compare.length))
    sources.push({ ...source(page, rows, page.rows.length, false), ...(compare.length ? { compare } : {}) })
  }
  if (hoursCut.source) sources.push(hoursCut.source)
  const sourceOf = (key: string) => sources.find((entry) => pageSource(entry.id) === key)
  const cut = [
    blocks.some((block) => block.period) ? `Period: ${periodText(months, currentYear, period, now.toISOString().slice(0, 7))}` : '',
    ...filters.filter((filter) => kept[filter.id]?.length).map((filter) => `${dashboardFilterLabel(filter, filters, sourceOf)}: ${kept[filter.id].map((value) => (hoursFilters.has(filter.id) ? hoursCut.scrub(value) : value) || noneLabel).join(', ')}`),
  ].filter(Boolean)
  const out: PublishedDashboard = { tabs: dashboard.tabs, filters, blocks }
  if (dashboard.colors) {
    // OND-143: a colour pin named after a team member is not published.
    const names = hoursData && !hoursData.problem && !hoursChoices.names ? hoursNames(hoursData) : []
    const colors = Object.fromEntries(Object.entries(dashboard.colors).filter(([value]) => !namesIn(value, names)))
    if (Object.keys(colors).length) out.colors = colors
  }
  return { schema: 1, kind: 'dashboard', name, description, charts: blocks.length > 0, dashboard: out, sources,
    meta: { by: publishedBy, at, atIso: now.toISOString(), cut, rows: sources.reduce((sum, entry) => sum + entry.rows.length, 0), all: sources.reduce((sum, entry) => sum + entry.all, 0), notes, ...(scheduled ? { scheduled } : {}), ...(hoursRead ? { hours: hoursChoices } : {}), ...(hoursCut.sample && hoursCut.blocks.length ? { sample: true } : {}) } }
}

// OND-93 The header's line: "Data published: Found on: Q3 2026 · Department: QRE · 34 of 120 rows".
export function cutLine(file: Pick<PublishedFile, 'meta'>) {
  const { cut, rows, all } = file.meta
  return `Data published: ${cut.length ? cut.join(' · ') : 'every row (no filter)'} · ${rows} of ${rowsText(all)}`
}
// The words of a cut for the publish pop-up (a schedule's saved filters, OND-96).
export const cutSummary = (file: Pick<PublishedFile, 'meta'>) => file.meta.cut.length ? file.meta.cut.join(' · ') : 'no filter (every row)'

// The viewer reads the data block back: a published file of this schema, else null (the viewer says it cannot show it).
export function readPublished(text: string | null | undefined): PublishedFile | null {
  try {
    const value = JSON.parse(text ?? 'null') as Partial<PublishedFile> | null
    if (!value || value.schema !== publishedSchema || (value.kind !== 'table' && value.kind !== 'dashboard' && value.kind !== 'page') || !Array.isArray(value.sources) || !value.meta || typeof value.name !== 'string') return null
    // PUB-11: a report page's tiles and tables, read strictly.
    if (value.kind === 'page') { const page = readReport(value.page); return page ? { ...value, page } as PublishedFile : null }
    // Each source with its rows, cells and columns: the viewer reads them without asking again.
    if (!Array.isArray(value.meta.cut) || !Array.isArray(value.meta.notes) || (value.kind === 'table' && !value.sources.length)) return null
    if (!value.sources.every((entry) => entry && typeof entry.id === 'string' && Array.isArray(entry.columns) && Array.isArray(entry.insights) && Array.isArray(entry.rows) && entry.rows.every((row) => row && typeof row.cells === 'object' && row.cells))) return null
    if (value.kind === 'dashboard' && (!value.dashboard || !Array.isArray(value.dashboard.blocks))) return null
    return value as PublishedFile
  } catch { return null }
}
