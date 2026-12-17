// PIR-293, PIR-294: Tools per source as a pie beside its table; the expiry status pie, the expiring tools per source as
// bars and the Source column of the expiring tools (charts in the HTML deck only; the .pptx keeps tiles and tables).
// PIR-227…PIR-229 The Tools slides of the PI Review Meeting (product owner, 11 Dec 2026: "Add 1 slide for Tools, its
// status and a small list of what is expiring. If there is more, simply list a set based on overdue, larger to
// smaller."; more content the same day). One slide when it fits, else two of the one kind 'tools': the overview — Total
// tools, Completed in the PI (validation date in the PI's dates, both days included) and the tools per Tool List source
// (a tool in two sources counts in each; no "Added by hand" row: tools come only from sources) — then the expiry of the
// Tool Validations master list (tool-validations.json, TVL-02) as its Expiry list counts it with the TEAM default window
// (TVL-08, TVL-09: never a viewer's own window) — Overdue, Due in the next N days, No due date — and at most
// `maxToolRows` expiring tools: the overdue ones first, most days overdue first, then those due soon, soonest first; the
// rest named as "+ n more". The tools without a due date are only counted.
// The master list is read when the meeting is built (read only, nothing written) into the meeting's snapshot (PIR-42);
// not read (sample data, no Git storage, a failed read, a file that cannot be used) says so on the slide.
// The slide maker is pure (no DOM, Git or network); the reader loads the master list's own rules on demand.
import { sourceLabel } from './toolValidationsBasics.ts'
import { text, plural } from './piMeetingText.ts'
import { formatShortDate } from './format.ts'
import { bodyRoom, cellOf, fixed, flow, flowSlides, paragraph, table, tiles, titleLines, type Block, type Cell } from './piMeetingLayout.ts'
import { barChart, chartColours, halfWidth, pieChart, pieColourOf, pieceOfBlock, wholeShares } from './piMeetingExec.ts'
import type { Meeting, Slide } from './piMeeting.ts'

// PIR-227: one expiring tool as the slide shows it — days: days left on the build day (negative: overdue).
// PIR-294: sources — the names of the Tool List sources the tool is in (none: in no source; undefined: a meeting built
// before this version, which kept none).
export interface MeetingTool { name: string; version: string; due: string; days: number; sources?: string[] }
// PIR-229: a tool whose validation date falls in the PI (date: YYYY-MM-DD).
export interface MeetingCompleted { name: string; version: string; date: string }
// PIR-228: the master list as read when the meeting was built: today — the UTC day the counts are for; days — the team
// default window (defaultDays); the counts of the Expiry list; expiring — every overdue or due-soon tool (the slide
// shows at most maxToolRows of them). PIR-229: sources — each Tool List source of the file, in its order, with the
// number of tools in it now (a tool in two sources counts in each; an entry with no source link — no longer made, the
// product owner, 11 Dec 2026 — is in no row, only in the total); period — the
// PI's dates the completed validations are counted in (none: not known); completed — the tools validated in it.
// PIR-294: later — the tools with a due date beyond the window (each tool is in exactly one of overdue, due, later, none).
export interface MeetingTools { today: string; days: number; total: number; overdue: number; due: number; none: number; later?: number; expiring: MeetingTool[]; sources?: { name: string; count: number }[]; period?: { start: string; end: string }; completed?: MeetingCompleted[] }
export const maxToolRows = 8
export const maxCompletedRows = 8
export const maxSourceRows = 10
export const toolsNotRead = {
  sample: 'The Tool Validations master list is not read with sample data.',
  noGit: 'The Tool Validations master list is read from Git storage, which is not connected.',
  failed: (reason: string) => `The Tool Validations master list could not be read from Git storage (${reason}).`,
  // A meeting built without the read (by a caller that passes no reader, or before this version).
  missing: 'The Tool Validations master list was not read for this meeting.',
} as const
export const noToolsText = 'No tools are on the Tool Validations master list.'
export const nothingExpiringText = (days: number) => `Nothing is overdue or due in the next ${plural(days, 'day')} — every tool with a due date is valid beyond that.`
export const moreToolsText = (count: number) => `+ ${count.toLocaleString('en')} more — see Tool Validations → Expiry list.`
export const moreCompletedText = (count: number) => `+ ${count.toLocaleString('en')} more — see Tool Validations → Master list.`
export const moreSourcesText = (count: number) => `+ ${count.toLocaleString('en')} more source${count === 1 ? '' : 's'} — see Tool Validations → Setup → Sources.`
export const twoSourcesNote = 'A tool in two sources counts in each.'
export const piDatesUnknown = 'PI dates unknown'
export const noSource = 'No source'
export const maxSourceBars = 6
export const moreBarsText = (count: number) => `+ ${count.toLocaleString('en')} more source${count === 1 ? '' : 's'} with expiring tools — see Tool Validations → Expiry list.`

// PIR-227: overdue first, the most days overdue first (larger to smaller), then due soon, the soonest first — one rule:
// days left ascending; then the name and the version.
export const byExpiry = (a: MeetingTool, b: MeetingTool) => a.days - b.days || a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) || a.version.localeCompare(b.version)
// PIR-229: the completed validations, the latest first; then the name and the version.
export const byCompleted = (a: MeetingCompleted, b: MeetingCompleted) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) || a.version.localeCompare(b.version)
const daysText = (days: number) => days < 0 ? `${plural(-days, 'day')} overdue` : days === 0 ? 'Due today' : `${plural(days, 'day')} left`
const addDays = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
const statusCell = (days: number): Cell => days < 0 ? { html: '<span class="pill overdue">Overdue</span>', plain: 'Overdue' } : { html: '<span class="pill due">Due soon</span>', plain: 'Due soon' }
const number = (value: number) => value.toLocaleString('en')

// PIR-293: Tools per source as a pie (the deck's shared pieChart: one slice per source with tools, the legend with each
// source's count and its share in whole per cent — wholeShares over the sum of the source counts, so they add up to 100)
// beside the Source / Tools table, which the .pptx keeps (it draws no chart, LIM-593). No source with a tool: the table alone.
const sideHtml = (left: string, right: string) => `<div class="side-by-side"><div class="side-chart">${left}</div><div class="side-table">${right}</div></div>`
type SourceCount = { name: string; count: number }
function sourcesBlock(sources: readonly SourceCount[], shown: readonly SourceCount[]): Block {
  const spec = { label: 'Tools per source', className: 'tools-sources', columns: [{ label: 'Source', width: 80, lines: 1 }, { label: 'Tools', width: 20, lines: 1, num: true }], rows: shown.map((entry) => [cellOf(entry.name), cellOf(number(entry.count), entry.count)]) }
  const withTools = sources.filter((entry) => entry.count > 0)
  if (!withTools.length) return table(spec)
  const shares = wholeShares(withTools.map((entry) => entry.count))
  const pie = pieChart('Tools per source — pie chart', withTools.map((entry, at) => ({ category: entry.name, value: entry.count, legend: `${entry.name} — ${number(entry.count)} (${shares[at]} %)`, suffix: ` — ${number(entry.count)} (${shares[at]} %)`, title: `${entry.name}: ${number(entry.count)} (${shares[at]} %)` })), { colour: pieColourOf, all: true })
  const sheet = pieceOfBlock(table({ ...spec, width: halfWidth }))
  return fixed(sideHtml(pie.html, sheet.html), Math.max(pie.height, sheet.height))
}
// PIR-294: the expiry as charts — (a) the expiry status pie: Overdue, Due in the next N days, Valid beyond N days, No due
// date, each tool once, the legend with count and share; (b) Expiring tools per source: a bar per Tool List source with
// its overdue and its due-soon tools (a tool in two sources in each, one in no source under "No source"; at most
// maxSourceBars bars, the sources with the most expiring tools first). No bar without the tools' sources (a meeting built
// before this version). The .pptx draws neither (the tiles and the table hold the figures).
const statusColours = [chartColours.spike, chartColours.carried, chartColours.created, chartColours.total]
export function expirySourceRows(tools: Pick<MeetingTools, 'expiring' | 'sources'>): { name: string; overdue: number; due: number }[] {
  if (!tools.expiring.some((tool) => tool.sources)) return []
  const rows = new Map<string, { name: string; overdue: number; due: number }>((tools.sources ?? []).map((source) => [source.name, { name: source.name, overdue: 0, due: 0 }]))
  for (const tool of tools.expiring) for (const name of tool.sources?.length ? tool.sources : [noSource]) {
    const row = rows.get(name) ?? { name, overdue: 0, due: 0 }
    if (tool.days < 0) row.overdue += 1; else row.due += 1
    rows.set(name, row)
  }
  const order = [...rows.keys()]
  return [...rows.values()].filter((row) => row.overdue + row.due > 0).sort((a, b) => Number(a.name === noSource) - Number(b.name === noSource) || order.indexOf(a.name) - order.indexOf(b.name))
}
function expiryCharts(tools: MeetingTools): Block[] {
  const later = tools.later ?? Math.max(0, tools.total - tools.overdue - tools.due - tools.none)
  const status = [{ name: 'Overdue', count: tools.overdue }, { name: `Due in the next ${plural(tools.days, 'day')}`, count: tools.due }, { name: `Valid beyond ${plural(tools.days, 'day')}`, count: later }, { name: 'No due date', count: tools.none }]
    .map((entry, at) => ({ ...entry, colour: statusColours[at] })).filter((entry) => entry.count > 0)
  if (!status.length) return []
  const shares = wholeShares(status.map((entry) => entry.count))
  const pie = pieChart('Expiry status — pie chart', status.map((entry, at) => ({ category: entry.name, value: entry.count, legend: `${entry.name} — ${number(entry.count)} (${shares[at]} %)`, suffix: ` — ${number(entry.count)} (${shares[at]} %)`, title: `${entry.name}: ${number(entry.count)} (${shares[at]} %)` })), { colour: (at) => status[at]?.colour ?? chartColours.other, all: true })
  const all = expirySourceRows(tools), top = all.length > maxSourceBars ? [...all].sort((a, b) => (b.overdue + b.due) - (a.overdue + a.due)).slice(0, maxSourceBars) : all
  const bars = all.filter((row) => top.includes(row))
  if (!bars.length) return [fixed(sideHtml(pie.html, ''), pie.height)]
  const chart = pieceOfBlock(barChart('Expiring tools per source', bars.map((row) => ({ label: row.name, parts: [row.overdue, row.due], total: number(row.overdue + row.due) })), [{ name: 'Overdue', colour: chartColours.spike }, { name: 'Due soon', colour: chartColours.carried }], { width: halfWidth, axis: 'Expiring tools' }))
  return [fixed(sideHtml(pie.html, chart.html), Math.max(pie.height, chart.height)), ...(all.length > bars.length ? [paragraph('muted', moreBarsText(all.length - bars.length), { font: 13, lineHeight: 18, max: 1 })] : [])]
}
// PIR-229: the overview — Total tools and Completed in the PI, the tools per source with the note, the
// completed validations (at most `completedRows`) and "+ n more".
function overviewBlocks(tools: MeetingTools, sourceRows: number, completedRows: number): Block[] {
  const sources = (tools.sources ?? []).map((entry) => ({ name: entry.name, count: entry.count }))
  const shownSources = sources.length > sourceRows ? sources.slice(0, Math.max(1, sourceRows - 1)) : sources, moreSources = sources.length - shownSources.length
  const completed = [...(tools.completed ?? [])].sort(byCompleted), shown = completed.slice(0, completedRows), more = completed.length - shown.length
  const period = tools.period
  return [
    tiles([
      { label: 'Total tools', value: number(tools.total), detail: 'On the master list' },
      period ? { label: 'Completed in the PI', value: number(completed.length), detail: `Validation date ${formatShortDate(period.start)} – ${formatShortDate(period.end)}` } : { label: 'Completed in the PI', value: piDatesUnknown, detail: 'The PI has no start and finish dates' },
    ]),
    sourcesBlock(sources, shownSources),
    paragraph('note', `${twoSourcesNote}${moreSources > 0 ? ` ${moreSourcesText(moreSources)}` : ''}`, { font: 13, lineHeight: 18, max: 1 }),
    ...(period && shown.length ? [
      table({ label: 'Completed in the PI', className: 'tools-completed', columns: [{ label: 'Completed in the PI', width: 56, lines: 1 }, { label: 'Version', width: 20, lines: 1 }, { label: 'Validation date', width: 24, lines: 1 }],
        rows: shown.map((tool) => [cellOf(tool.name), cellOf(tool.version || '—'), cellOf(formatShortDate(tool.date), tool.date)]) }),
      ...(more > 0 ? [paragraph('muted', moreCompletedText(more), { font: 14, lineHeight: 20, max: 1 })] : [])] : []),
  ]
}
// PIR-227: the expiry — the three tiles of the Expiry list, then at most `rows` (maxToolRows) expiring tools and "+ n more"; nothing
// expiring: a short positive sentence. PIR-294: the charts under the tiles, and the column Source (the tool's Tool List
// sources joined with ", ", "—" for none).
function expiryBlocks(tools: MeetingTools, rows = maxToolRows): Block[] {
  const head = tiles([
    { label: 'Overdue', value: number(tools.overdue), detail: 'Due date passed' },
    { label: `Due in the next ${plural(tools.days, 'day')}`, value: number(tools.due), detail: `Due by ${formatShortDate(addDays(tools.today, tools.days))} (team default window)` },
    { label: 'No due date', value: number(tools.none), detail: 'Counted, not listed' },
  ])
  const expiring = [...tools.expiring].sort(byExpiry), shown = expiring.slice(0, Math.max(1, rows)), more = expiring.length - shown.length
  const charts = expiryCharts(tools)
  if (!expiring.length) return [head, ...charts, paragraph('big', nothingExpiringText(tools.days), { font: 20, lineHeight: 28, max: 2 })]
  return [head, ...charts,
    table({ label: 'Expiring tools', className: 'tools', columns: [
      { label: 'Tool', width: 20, lines: 1 }, { label: 'Version', width: 22, lines: 1 }, { label: 'Source', width: 20, lines: 1 }, { label: 'Due date', width: 12, lines: 1 },
      { label: 'Days left', width: 14, lines: 1, num: true }, { label: 'Status', width: 12, lines: 1 },
    ], rows: shown.map((tool) => [cellOf(tool.name), cellOf(tool.version || '—'), cellOf(tool.sources?.join(', ') || '—'), cellOf(formatShortDate(tool.due), tool.due), cellOf(daysText(tool.days), tool.days), statusCell(tool.days)]) }),
    ...(more > 0 ? [paragraph('muted', moreToolsText(more), { font: 14, lineHeight: 20, max: 1 })] : [])]
}
const fits = (blocks: readonly Block[], title: string) => flow(blocks, bodyRoom(titleLines(title))).length === 1

// PIR-227, PIR-229: the Tools slides — at most two of one kind: the overview (total, per source, completed in the PI) and
// the expiry on ONE slide when it all fits, else the overview on the first slide and the expiry on the second ("TOOL
// VALIDATIONS · EXPIRY"); the lists shortened to what fits on their slide. One muted sentence when the list was not read or
// holds no tool.
export const toolsEyebrow = 'TOOL VALIDATIONS', expiryEyebrow = 'TOOL VALIDATIONS · EXPIRY', toolsTitle = 'Tools', expiryTitle = 'Tool expiry'
export function toolSlides(meeting: Pick<Meeting, 'tools' | 'toolsNote'>): Slide[] {
  const one = (sentence: string): Slide[] => [{ kind: 'tools', eyebrow: toolsEyebrow, title: toolsTitle, body: `<p class="muted">${text(sentence)}</p>` }]
  const tools = meeting.tools
  if (!tools) return one(toolsNotRead.missing)
  if (tools === 'not-read') return one(meeting.toolsNote?.trim() || toolsNotRead.noGit)
  if (!tools.total) return one(noToolsText)
  const completedAll = Math.min(maxCompletedRows, tools.completed?.length ?? 0)
  const single = [...overviewBlocks(tools, maxSourceRows, completedAll), ...expiryBlocks(tools)]
  if (fits(single, toolsTitle)) return flowSlides('tools', toolsEyebrow, toolsTitle, single)
  // Two slides: as many source rows and completed validations as fit on the first.
  let sourceRows = maxSourceRows, completedRows = completedAll
  while (completedRows > 0 && !fits(overviewBlocks(tools, sourceRows, completedRows), toolsTitle)) completedRows -= 1
  while (sourceRows > 2 && !fits(overviewBlocks(tools, sourceRows, completedRows), toolsTitle)) sourceRows -= 1
  // PIR-294: the expiring tools shortened to what fits under the charts (at least one row; the rest is "+ n more").
  let toolRows = maxToolRows
  while (toolRows > 1 && !fits(expiryBlocks(tools, toolRows), expiryTitle)) toolRows -= 1
  return [...flowSlides('tools', toolsEyebrow, toolsTitle, overviewBlocks(tools, sourceRows, completedRows)), ...flowSlides('tools', expiryEyebrow, expiryTitle, expiryBlocks(tools, toolRows)).slice(0, 1)]
}

// ---- PIR-228: the read when the meeting is built ----
// The rows of the Expiry list (expiryRows of toolValidations.ts) as the snapshot keeps them: names, versions, due dates
// and days only — no notes or people.
// PIR-294: later — the tools valid beyond the window (the Expiry list holds every other tool once, so it is the rest of
// the total); sources — the Tool List sources of the file: each expiring tool keeps the names of those it is in.
export interface ExpiryLike { entry: { name: string; version: string; sources?: Record<string, { inSource: boolean }> }; due?: string; days?: number; status: 'overdue' | 'due' | 'none' | 'later' }
export function toolsSnapshot(rows: readonly ExpiryLike[], total: number, days: number, today: string, sources?: MasterLike['sources']): MeetingTools {
  const count = (status: ExpiryLike['status']) => rows.filter((row) => row.status === status).length
  const lists = sources?.filter((source) => (source.category ?? 'tools') === 'tools')
  const [overdue, due, none] = [count('overdue'), count('due'), count('none')]
  return {
    today, days, total, overdue, due, none, later: Math.max(0, total - overdue - due - none),
    expiring: rows.filter((row) => (row.status === 'overdue' || row.status === 'due') && row.due && row.days != null)
      .map((row) => ({ name: row.entry.name, version: row.entry.version, due: row.due!, days: row.days!, ...(lists ? { sources: lists.filter((source) => row.entry.sources?.[source.id]?.inSource === true).map((source) => source.name) } : {}) })).sort(byExpiry),
  }
}
// PIR-229: the tools per source and completed in the PI, from the master list as parsed (its own rules):
// every source of the Tool List category (a Validation Documents source feeds no tool, TVL-32) in the file's order with the
// number of entries it holds now (`sources[id].inSource`; a tool in two sources counts in each; an entry with no source
// link is in no row); completed — the entries whose validation date is in the PI (start and end included, UTC days).
export interface MasterLike { sources: readonly { id: string; name: string; category?: string }[]; tools: readonly { name: string; version: string; validationDate?: string; sources: Record<string, { inSource: boolean }> }[] }
export interface PiPeriod { start: string; end: string }
export function toolsBySource(file: MasterLike, period: PiPeriod | undefined): Required<Pick<MeetingTools, 'sources' | 'completed'>> & Pick<MeetingTools, 'period'> {
  const sources = file.sources.filter((source) => (source.category ?? 'tools') === 'tools').map((source) => ({ name: sourceLabel(source), count: file.tools.filter((tool) => tool.sources[source.id]?.inSource === true).length }))
  const completed = !period ? [] : file.tools.flatMap((tool) => { const date = (tool.validationDate ?? '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= period.start && date <= period.end ? [{ name: tool.name, version: tool.version, date }] : [] }).sort(byCompleted)
  return { sources, completed, ...(period ? { period: { start: period.start, end: period.end } } : {}) }
}
// What the read needs of the page's Git storage (useGitStorage's readToolValidations).
export interface ToolsGit { connected: boolean; isSample?: boolean; readToolValidations?: () => Promise<{ text: string | null }> }
// period: the PI's dates as the meeting knows them (piSpanOf of piMeetingData.ts: the PI iteration's own start and finish,
// else its first Sprint's start and last Sprint's finish); undefined when the PI has no dates.
export type ToolsRead = (today: string, period?: PiPeriod) => Promise<{ tools: MeetingTools | 'not-read'; note?: string }>
// PIR-228: the master list read at the click — not with sample data or without Git storage; a failed read or a file the
// master list's own parser refuses is named on the slide with a fixed text (a Git error can name the repository, which
// the deck never holds, PIR-43). A missing file is an empty master list (as the Tool Validations page reads it).
export function toolsReader(git: ToolsGit | undefined, isSample: boolean): ToolsRead {
  return async (today, period) => {
    if (isSample || git?.isSample) return { tools: 'not-read', note: toolsNotRead.sample }
    if (!git?.readToolValidations || !git.connected) return { tools: 'not-read', note: toolsNotRead.noGit }
    let read: string | null
    try { read = (await git.readToolValidations()).text } catch { return { tools: 'not-read', note: toolsNotRead.failed('the read failed') } }
    try {
      const { parseToolValidations, expiryRows } = await import('./toolValidations.ts')
      const { file } = parseToolValidations(read)
      return { tools: { ...toolsSnapshot(expiryRows(file.tools, today, file.defaultDays), file.tools.length, file.defaultDays, today, file.sources), ...toolsBySource(file, period) } }
    } catch { return { tools: 'not-read', note: toolsNotRead.failed('the file cannot be used') } }
  }
}
