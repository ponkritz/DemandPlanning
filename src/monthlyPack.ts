import { isFinishedState } from './workStates.ts'
import type { PulseFill } from './pptxTemplate.ts'
import type { AzureWorkItem } from './domain'
import { closedMonthOf } from './closedOn.ts'
import { isMonthTask, timeWritingMonth } from './azureInsights.ts'

// Monthly pack (PCK): the two Pulse Check slides — the 2x2 (Actions/Deliverables, Observations, Focus Areas,
// Support Requested) and the Performance Pulse (Summary, Key takeaways, Decision required, Risks, Leadership support,
// KPI Pulse) — for the month before the header month. Generated from the data the app has (releases per stream,
// utilisation, Epic counts); everything else is text typed per month and kept in Git. The setup (which streams and
// Epics feed each slide line, which Epic each KPI reads) is shared in Git as monthly-pack-setup.json; the month's
// text as monthly-pack/<month>.json.
import { defaultPackSetup, emptyNotes, monthlyPackNotesPath, monthlyPackSetupFile } from './monthlyPackBasics.ts'
import { monthText } from './format.ts'
import { currentStreamName, sameStream } from './streams.ts'
export { defaultPackSetup, emptyNotes, monthlyPackNotesPath, monthlyPackSetupFile }
export type KpiMetric = 'open' | 'closed-month' | 'closed-ytd' | 'percent-closed' | 'utilization-month' | 'utilization-ytd' | 'manual'
export const kpiMetrics: Record<KpiMetric, string> = {
  open: 'Open items under the Epic', 'closed-month': 'Items closed in the month under the Epic', 'closed-ytd': 'Items closed this year under the Epic',
  'percent-closed': 'Closed share of the items under the Epic', 'utilization-month': 'Actual utilisation of the month', 'utilization-ytd': 'Actual utilisation this year', manual: 'Typed per month',
}
// The longest text of a slide box and of a KPI value: the page and the reader use the same limits.
export const maxBoxText = 20_000
export const maxKpiText = 200
export interface PackLine { id: string; label: string; streams: string[]; epicIds: number[] }
export interface KpiRow { id: string; label: string; epicId?: number; metric: KpiMetric }
// department: the name before "| Performance Pulse update" in the title of the exported template (PCK-08).
// capabilities (PCK-11): the Epics whose Features count as "Capabilities (Projects & Services)" in the month when hours
// were recorded on them (a month Time Writing Task under the Feature with Completed Work); the bullet's label.
export interface CapabilitiesSetup { label: string; epicIds: number[] }
export const defaultCapabilitiesLabel = 'Capabilities (Projects & Services)'
export interface MonthlyPackSetup { schema: 1; lines: PackLine[]; kpis: KpiRow[]; department?: string; capabilities?: CapabilitiesSetup }
// The slide text typed per month; blank until typed (suggestions are a later step).
export const noteKeys = ['deliverables', 'summary', 'overallStatus', 'keyTakeaways', 'nextSteps', 'decisionRequired', 'risks', 'mitigation', 'leadershipSupport', 'observations', 'focusAreas', 'supportRequested'] as const
export type NoteKey = typeof noteKeys[number]
export const noteLabels: Record<NoteKey, string> = {
  deliverables: 'Actions / deliverables realized (added)',
  summary: 'Summary', overallStatus: 'Overall status', keyTakeaways: 'Key takeaways (added)', nextSteps: 'Key next steps', decisionRequired: 'Decision required', risks: 'Risks (added)',
  mitigation: 'Proposed mitigation', leadershipSupport: 'Leadership support requested', observations: 'Observations, challenges & risks (added)', focusAreas: 'Focus areas for next months', supportRequested: 'Support requested / topics to highlight (added)',
}
// anchors (PCK-10): for each typed line of a box, the generated bullet it follows (its index), or -1 for the end of the
// box. Files without anchors (before v6.3.0) keep every typed line at the end.
export interface MonthlyPackNotes { schema: 1; month: string; text: Partial<Record<NoteKey, string>>; kpiValues: Record<string, string>; anchors?: Partial<Record<NoteKey, number[]>> }
// One typed bullet of a box: its text and the generated bullet it follows (-1: at the end of the box).
export interface TypedBullet { text: string; after: number }
const anchorOf = (value: unknown) => Number.isInteger(value) && (value as number) >= -1 && (value as number) < 1000 ? value as number : -1
// The typed bullets of a box, in order (empty ones kept while editing).
export function typedBullets(notes: MonthlyPackNotes, key: NoteKey): TypedBullet[] {
  // No entry: no bullets. An empty string is one empty bullet being typed (never saved: see serializePackNotes).
  const raw = notes.text[key]
  if (raw == null) return []
  const anchors = notes.anchors?.[key] ?? []
  return raw.split('\n').map((line, index) => ({ text: line, after: anchorOf(anchors[index]) }))
}
// The notes with the typed bullets of one box replaced.
export function withBullets(notes: MonthlyPackNotes, key: NoteKey, bullets: TypedBullet[]): MonthlyPackNotes {
  const text = { ...notes.text }, anchors = { ...(notes.anchors ?? {}) }
  if (bullets.length) text[key] = bullets.map((bullet) => bullet.text.replace(/\n/g, ' ')).join('\n'); else delete text[key]
  // Anchors only where a bullet is not at the end, so notes without placed bullets keep their earlier shape.
  if (bullets.some((bullet) => bullet.after !== -1)) anchors[key] = bullets.map((bullet) => bullet.after); else delete anchors[key]
  const { anchors: _old, ...rest } = notes // eslint-disable-line @typescript-eslint/no-unused-vars
  return { ...rest, text, ...(Object.keys(anchors).length ? { anchors } : {}) }
}
// The lines of a box: each generated bullet followed by the typed bullets placed after it, then those at the end.
export function mergeBullets(generated: string[], bullets: TypedBullet[]): string[] {
  const filled = bullets.map((bullet) => ({ ...bullet, text: bullet.text.trim() })).filter((bullet) => bullet.text)
  const at = (index: number) => filled.filter((bullet) => bullet.after === index).map((bullet) => bullet.text)
  return [...generated.flatMap((line, index) => [line, ...at(index)]), ...filled.filter((bullet) => bullet.after < 0 || bullet.after >= generated.length).map((bullet) => bullet.text)]
}


const text = (value: unknown, max: number) => (typeof value === 'string' ? value : '').replace(/\r\n/g, '\n').slice(0, max)
const idOf = (value: unknown, fallback: string) => (typeof value === 'string' && /^[a-z0-9-]{1,40}$/i.test(value) ? value : fallback)
const ids = (value: unknown) => Array.isArray(value) ? [...new Set(value.filter((entry): entry is number => Number.isInteger(entry) && entry > 0))] : []
const names = (value: unknown) => Array.isArray(value) ? [...new Set(value.filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0).map((entry) => entry.trim()))] : []

// Whether a line counts a stream, also when the line still holds an earlier name of it (STR-06).
export const linesStream = (line: Pick<PackLine, 'streams'>, stream: string) => line.streams.some((name) => sameStream(currentStreamName(name), stream))

export function parsePackSetup(input: string): MonthlyPackSetup {
  const value = JSON.parse(input) as Partial<MonthlyPackSetup>
  if (!value || typeof value !== 'object' || value.schema !== 1) throw new Error('monthly-pack-setup.json is not a schema 1 file.')
  const lines = (Array.isArray(value.lines) ? value.lines : []).map((line, index) => ({ id: idOf(line?.id, `line-${index + 1}`), label: text(line?.label, 80).trim() || `Line ${index + 1}`, streams: names(line?.streams), epicIds: ids(line?.epicIds) }))
  const kpis = (Array.isArray(value.kpis) ? value.kpis : []).map((row, index) => ({ id: idOf(row?.id, `kpi-${index + 1}`), label: text(row?.label, 80).trim() || `KPI ${index + 1}`, ...(Number.isInteger(row?.epicId) && row!.epicId! > 0 ? { epicId: row!.epicId } : {}), metric: (row?.metric && row.metric in kpiMetrics ? row.metric : 'manual') as KpiMetric }))
  const department = text((value as { department?: unknown }).department, 80).trim()
  const rawCapabilities = (value as { capabilities?: { label?: unknown; epicIds?: unknown } }).capabilities
  const capabilityEpics = ids(rawCapabilities?.epicIds)
  const capabilities = capabilityEpics.length ? { label: text(rawCapabilities?.label, 80).trim() || defaultCapabilitiesLabel, epicIds: capabilityEpics } : undefined
  return { schema: 1, lines: unique(lines), kpis: unique(kpis), ...(department ? { department } : {}), ...(capabilities ? { capabilities } : {}) }
}
const unique = <T extends { id: string }>(list: T[]) => { const seen = new Set<string>(); return list.filter((entry) => !seen.has(entry.id) && seen.add(entry.id)) }
export const serializePackSetup = (setup: MonthlyPackSetup) => `${JSON.stringify(setup, null, 2)}\n`

export function parsePackNotes(input: string, month: string): MonthlyPackNotes {
  const value = JSON.parse(input) as Partial<MonthlyPackNotes>
  if (!value || typeof value !== 'object' || value.schema !== 1) throw new Error(`${monthlyPackNotesPath(month)} is not a schema 1 file.`)
  const notes = emptyNotes(month)
  const anchors = (value as { anchors?: Record<string, unknown> }).anchors ?? {}
  for (const key of noteKeys) {
    const entry = text((value.text as Record<string, unknown> | undefined)?.[key], maxBoxText)
    if (!entry.trim()) continue
    const list = Array.isArray(anchors[key]) ? anchors[key] as unknown[] : []
    const kept = entry.split('\n').map((line, index) => ({ text: line, after: anchorOf(list[index]) })).filter((bullet) => bullet.text.trim())
    Object.assign(notes, withBullets(notes, key, kept))
  }
  for (const [key, entry] of Object.entries(value.kpiValues ?? {})) if (/^[a-z0-9-]{1,40}$/i.test(key) && typeof entry === 'string' && entry.trim()) notes.kpiValues[key] = entry.slice(0, maxKpiText)
  return notes
}
// Empty typed lines are dropped with their anchors; anchors are written only for boxes with a bullet not at the end.
export function serializePackNotes(notes: MonthlyPackNotes) {
  const kept = noteKeys.map((key) => [key, typedBullets(notes, key).filter((bullet) => bullet.text.trim())] as const).filter(([, bullets]) => bullets.length)
  const anchors = Object.fromEntries(kept.filter(([, bullets]) => bullets.some((bullet) => bullet.after !== -1)).map(([key, bullets]) => [key, bullets.map((bullet) => bullet.after)]))
  return `${JSON.stringify({ schema: 1, month: notes.month, text: Object.fromEntries(kept.map(([key, bullets]) => [key, bullets.map((bullet) => bullet.text).join('\n')])), ...(Object.keys(anchors).length ? { anchors } : {}), kpiValues: notes.kpiValues }, null, 2)}\n`
}

// ---- Epic counts ----
const removed = (item: AzureWorkItem) => item.state.trim().toLowerCase() === 'removed'
export const isFinished = (item: Pick<AzureWorkItem, 'state'>) => isFinishedState(item.state) // owner decision 10
// Every item below the Epics (Features, User Stories, Bugs, …; Tasks and the Epics themselves left out).
export function epicDescendants(items: AzureWorkItem[], epicIds: number[]): AzureWorkItem[] {
  const byParent = new Map<number, AzureWorkItem[]>()
  for (const item of items) if (item.parentId != null) byParent.set(item.parentId, [...(byParent.get(item.parentId) ?? []), item])
  const found: AzureWorkItem[] = [], seen = new Set<number>()
  const walk = (id: number) => { for (const child of byParent.get(id) ?? []) { if (seen.has(child.id)) continue; seen.add(child.id); if (child.workItemType !== 'Task' && child.workItemType !== 'Epic' && !removed(child)) found.push(child); walk(child.id) } }
  for (const id of epicIds) walk(id)
  return found
}
export const yearMonths = (month: string) => Array.from({ length: Number(month.slice(5)) }, (_, index) => `${month.slice(0, 4)}-${String(index + 1).padStart(2, '0')}`)
export const sameMonthLastYear = (month: string) => `${Number(month.slice(0, 4)) - 1}-${month.slice(5)}`
const pct = (value: number | null) => value == null ? '—' : `${value.toFixed(1)}%`

// problem: why no utilisation could be worked out.
export interface Utilization { month: number | null; ytd: number | null; qeMonth: number | null; problem?: string }
export function kpiValue(row: KpiRow, items: AzureWorkItem[], month: string, utilization: Utilization, typed: string | undefined, timeZone?: string): string {
  if (row.metric === 'manual') return typed ?? ''
  if (row.metric === 'utilization-month') return pct(utilization.month)
  if (row.metric === 'utilization-ytd') return pct(utilization.ytd)
  if (!row.epicId) return typed ?? ''
  // An Epic that was not read (nothing fetched yet, or another connection) has no figure: "—", never 0.
  if (!items.some((item) => item.id === row.epicId)) return '—'
  const below = epicDescendants(items, [row.epicId])
  if (row.metric === 'open') return String(below.filter((item) => !isFinished(item)).length)
  if (row.metric === 'closed-month') return String(below.filter((item) => closedMonthOf(item, timeZone) === month).length)
  if (row.metric === 'closed-ytd') { const months = new Set(yearMonths(month)); return String(below.filter((item) => { const closed = closedMonthOf(item, timeZone); return closed != null && months.has(closed) }).length) }
  return below.length ? `${Math.round(below.filter(isFinished).length / below.length * 100)}%` : '—'
}

// PCK-11: the unique Features under the Epics with hours recorded in the month — a month Time Writing Task for the
// month (title "<Month YYYY> | …") under the Feature, with Completed Work above 0, from anyone. Titles, in order.
export function capabilityFeatures(items: AzureWorkItem[], epicIds: number[], month: string): string[] {
  if (!epicIds.length) return []
  const byId = new Map(items.map((item) => [item.id, item])), epics = new Set(epicIds), found = new Map<number, string>()
  for (const task of items) {
    if (task.workItemType !== 'Task' || removed(task) || !((task.completedWork ?? 0) > 0) || !isMonthTask(task) || timeWritingMonth(task.title) !== month) continue
    let feature: AzureWorkItem | undefined, current = task.parentId != null ? byId.get(task.parentId) : undefined
    for (let depth = 0; current && depth < 10; depth += 1) {
      if (current.workItemType === 'Feature' && !feature) feature = current
      if (current.workItemType === 'Epic') { if (feature && epics.has(current.id) && !removed(feature)) found.set(feature.id, feature.title); break }
      current = current.parentId != null ? byId.get(current.parentId) : undefined
    }
  }
  return [...found.values()].sort((a, b) => a.localeCompare(b))
}

// ---- The pack ----
export interface StreamMonth { name: string; releases: string[]; supported: number }
export interface PackInputs { month: string; setup: MonthlyPackSetup; notes: MonthlyPackNotes; items: AzureWorkItem[]; streamsOf: (month: string) => StreamMonth[]; utilization: Utilization; timeZone?: string; running?: boolean }
export interface PackLineResult { id: string; label: string; releases: string[]; supported: number; ytd: number; lastYtd: number; change: number | null }
// running: the month is not over, so its figures are those up to today. lastYear: the months of last year with a figure,
// of those compared (PCK-04).
export interface MonthlyPack { running?: boolean; lastYear?: { withData: number; of: number }; capabilities?: { label: string; features: string[] }; month: string; lines: PackLineResult[]; overall: { supported: number; ytd: number; lastYtd: number; change: number | null }; utilization: Utilization; kpis: { id: string; label: string; value: string; manual: boolean; computed: string; overridden: boolean }[]; notes: MonthlyPackNotes }

const change = (now: number, before: number) => before > 0 ? Math.round((now - before) / before * 1000) / 10 : null
// The part of the pack that comes from the data (releases per line per month, YoY, the calculated KPIs) is the same
// while only the typed text changes, so it is kept for the last inputs: typing in a box does not recount 24 months of
// releases and the Epic trees on every keystroke.
interface PackBase { lines: PackLineResult[]; overall: MonthlyPack['overall']; lastYear: { withData: number; of: number }; computed: Map<string, string>; capabilities: string[] }
const recentBase: { input: Omit<PackInputs, 'notes'>; base: PackBase }[] = []
function packBase(input: Omit<PackInputs, 'notes'>): PackBase {
  const hit = recentBase.find(({ input: seen }) => seen.month === input.month && seen.setup === input.setup && seen.items === input.items && seen.streamsOf === input.streamsOf && seen.timeZone === input.timeZone
    && seen.utilization.month === input.utilization.month && seen.utilization.ytd === input.utilization.ytd && seen.utilization.qeMonth === input.utilization.qeMonth)
  if (hit) return hit.base
  const { month, setup, items, streamsOf, timeZone } = input
  const cache = new Map<string, StreamMonth[]>()
  const monthStreams = (at: string) => { if (!cache.has(at)) cache.set(at, streamsOf(at)); return cache.get(at)! }
  // Epic-mapped lines count the Features closed in the month under those Epics, like a release each; the Features
  // under a line's Epics are found once, then counted per month.
  const closedFeatures = new Map(setup.lines.map((line) => [line.id, line.epicIds.length ? epicDescendants(items, line.epicIds).filter((item) => item.workItemType === 'Feature').map((item) => ({ item, closed: closedMonthOf(item, timeZone) })) : []]))
  const epicLine = (line: PackLine, at: string) => (closedFeatures.get(line.id) ?? []).filter((entry) => entry.closed === at).map((entry) => entry.item)
  const supportedOf = (line: PackLine, at: string) => monthStreams(at).filter((stream) => linesStream(line, stream.name)).reduce((sum, stream) => sum + stream.supported, 0) + epicLine(line, at).length
  const thisYear = yearMonths(month), lastYear = yearMonths(sameMonthLastYear(month))
  const lines = setup.lines.map((line) => {
    const releases = [...monthStreams(month).filter((stream) => linesStream(line, stream.name)).flatMap((stream) => stream.releases), ...epicLine(line, month).map((item) => item.title)]
    const ytd = thisYear.reduce((sum, at) => sum + supportedOf(line, at), 0), lastYtd = lastYear.reduce((sum, at) => sum + supportedOf(line, at), 0)
    return { id: line.id, label: line.label, releases, supported: supportedOf(line, month), ytd, lastYtd, change: change(ytd, lastYtd) }
  })
  const overall = { supported: lines.reduce((sum, line) => sum + line.supported, 0), ytd: lines.reduce((sum, line) => sum + line.ytd, 0), lastYtd: lines.reduce((sum, line) => sum + line.lastYtd, 0), change: null as number | null }
  overall.change = change(overall.ytd, overall.lastYtd)
  const computed = new Map(setup.kpis.filter((row) => !isManualKpi(row)).map((row) => [row.id, kpiValue(row, items, month, input.utilization, undefined, timeZone)]))
  const capabilities = capabilityFeatures(items, setup.capabilities?.epicIds ?? [], month)
  const base = { lines, overall, lastYear: { withData: lastYear.filter((at) => setup.lines.some((line) => supportedOf(line, at) > 0)).length, of: lastYear.length }, computed, capabilities }
  recentBase.unshift({ input, base }); recentBase.splice(4)
  return base
}
const isManualKpi = (row: KpiRow) => row.metric === 'manual' || (row.metric !== 'utilization-month' && row.metric !== 'utilization-ytd' && !row.epicId)
export function buildMonthlyPack(input: PackInputs): MonthlyPack {
  const { month, setup, notes } = input
  const { lines, overall, lastYear, computed, capabilities } = packBase(input)
  // Every KPI can be overridden for the month: a value typed for a calculated KPI wins over the calculation. A typed
  // utilisation ("87%", "87.5") also replaces the calculated one in the generated lines (Summary, Capacity, Risks).
  const typedOf = (row: KpiRow) => notes.kpiValues[row.id]?.trim() || undefined
  const percent = (text: string | undefined) => { const match = text ? /^\s*(-?\d+(?:\.\d+)?)\s*%?\s*$/.exec(text) : null; return match ? Number(match[1]) : undefined }
  const typedUtil = (metric: KpiMetric) => percent(setup.kpis.map((row) => row.metric === metric ? typedOf(row) : undefined).find(Boolean))
  const utilization: Utilization = { ...input.utilization, ...(typedUtil('utilization-month') != null ? { month: typedUtil('utilization-month')! } : {}), ...(typedUtil('utilization-ytd') != null ? { ytd: typedUtil('utilization-ytd')! } : {}) }
  const kpis = setup.kpis.map((row) => {
    const manual = isManualKpi(row), computedValue = computed.get(row.id) ?? '', typed = typedOf(row)
    return { id: row.id, label: row.label, value: typed ?? computedValue, manual, computed: computedValue, overridden: !manual && typed != null }
  })
  return { month, lines, overall, lastYear, utilization, kpis, notes, ...(input.running ? { running: true } : {}), ...(setup.capabilities?.epicIds.length ? { capabilities: { label: setup.capabilities.label || defaultCapabilitiesLabel, features: capabilities } } : {}) }
}

// ---- Slide text ----
const signed = (value: number | null) => value == null ? 'n/a' : `${value > 0 ? '+' : ''}${value}%`
export function monthLabel(month: string) { return monthText(month, { month: 'long', year: 'numeric' }, 'en-GB') }
const short = (month: string) => monthText(month, { month: 'short' }, 'en-GB')
export interface SlideBox { key: string; title: string; lines: string[]; generated: string[]; note?: NoteKey }
export interface Slide { title: string; subtitle: string; boxes: SlideBox[] }

export function capacityLine(pack: MonthlyPack) {
  const { month, utilization: u } = pack
  if (u.month == null) return ''
  return `Capacity: ${pct(u.month)} utilization (${short(month)})${u.qeMonth != null ? ` – QE – ${pct(u.qeMonth)} (${short(month)})` : ''}`
}
export function yoyLine(pack: MonthlyPack) {
  const withData = pack.lines.filter((line) => line.lastYtd > 0 || line.ytd > 0)
  if (!withData.length || pack.overall.lastYtd === 0) return ''
  const parts = withData.filter((line) => line.change != null).map((line) => `${signed(line.change)} in ${line.label}`)
  return `YoY support change of ${signed(pack.overall.change)} overall${parts.length ? ` – with ${parts.join(', ')}` : ''} (${short(pack.month)} YTD vs. last year${pack.lastYear && pack.lastYear.withData < pack.lastYear.of ? `; last year has figures for ${pack.lastYear.withData} of ${pack.lastYear.of} months` : ''})`
}
// PCK-12: the Capabilities count joins the Supported line of Key takeaways when a Feature had hours in the month.
export const supportedLine = (pack: MonthlyPack) => [...pack.lines.filter((line) => line.supported > 0).map((line) => `${line.label} = ${line.supported}`), ...(pack.capabilities?.features.length ? [`${pack.capabilities.label} = ${pack.capabilities.features.length}`] : [])].join('; ')

export function packSlides(pack: MonthlyPack): Slide[] {
  const { notes } = pack
  // PCK-11: the Capabilities bullet after the release lines, when Epics are set and a Feature had hours in the month.
  const capabilities = pack.capabilities && pack.capabilities.features.length ? [`${pack.capabilities.label} [${pack.capabilities.features.length}]: ${pack.capabilities.features.join(', ')}`] : []
  const deliverables = [...pack.lines.filter((line) => line.releases.length).map((line) => `${line.label} - ${line.releases.join(', ')}`), ...capabilities]
  const soFar = pack.running ? ' (month in progress)' : ''
  const capacity = capacityLine(pack), yoy = yoyLine(pack), supported = supportedLine(pack)
  const box = (key: string, title: string, generated: string[], note?: NoteKey): SlideBox => ({ key, title, generated, lines: note ? mergeBullets(generated, typedBullets(notes, note)) : generated, note })
  return [
    { title: '2x2', subtitle: `${monthLabel(pack.month)}${soFar}`, boxes: [
      box('deliverables', 'Actions/Deliverables Realized', deliverables, 'deliverables'),
      box('observations', 'Observations, Challenges & Risks', capacity ? [capacity] : [], 'observations'),
      box('focus', 'Focus Areas for Next Months', [], 'focusAreas'),
      box('support', 'Support Requested / Topics to Highlight', capacity ? [`${capacity} – Stretched Resources.`] : [], 'supportRequested'),
    ] },
    { title: 'Performance Pulse update', subtitle: `${monthLabel(pack.month)} Update${soFar}`, boxes: [
      box('summary', 'Summary', pack.utilization.month != null ? [`Actual utilization ${pack.running ? 'is' : 'was'} ${pct(pack.utilization.month)} in ${monthLabel(pack.month)}${pack.running ? ' so far' : ''}.`] : [], 'summary'),
      box('status', 'Overall status', [], 'overallStatus'),
      box('takeaways', 'Key takeaways', [...(yoy ? [yoy] : []), ...(supported ? [`Supported: ${supported}`] : [])], 'keyTakeaways'),
      box('next', 'Key next steps', [], 'nextSteps'),
      box('decision', 'Decision required', [], 'decisionRequired'),
      box('risks', 'Risks', pack.utilization.month != null && pack.utilization.month >= 100 ? [`Overload: ${pct(pack.utilization.month)} actual utilization${pack.utilization.qeMonth != null ? ` (QE ${pct(pack.utilization.qeMonth)})` : ''}`] : [], 'risks'),
      box('mitigation', 'Proposed mitigation', [], 'mitigation'),
      box('leadership', 'Leadership support requested', [], 'leadershipSupport'),
      box('kpi', 'KPI Pulse', pack.kpis.map((row) => `${row.label}: ${row.value || '—'}`)),
    ] },
  ]
}
// What the exported template is filled with (pptxTemplate.ts): the Performance Pulse boxes and the 2x2 boxes, as the
// pack shows them. The overall status is the one chosen (PCK-08: "Not set" when none is chosen).
export function packFill(pack: MonthlyPack, department = ''): PulseFill {
  const [grid, pulse] = packSlides(pack)
  const lines = (slide: Slide, key: string) => slide.boxes.find((box) => box.key === key)?.lines ?? []
  return {
    department, monthLine: pulse.subtitle, summary: lines(pulse, 'summary'), status: lines(pulse, 'status')[0] ?? '',
    takeaways: lines(pulse, 'takeaways'), nextSteps: lines(pulse, 'next'), decision: lines(pulse, 'decision'), risks: lines(pulse, 'risks'), mitigation: lines(pulse, 'mitigation'), leadership: lines(pulse, 'leadership'),
    kpis: pack.kpis.map((row) => ({ label: row.label, value: row.value || '—' })),
    twoByTwo: { deliverables: lines(grid, 'deliverables'), observations: lines(grid, 'observations'), focus: lines(grid, 'focus'), support: lines(grid, 'support') },
  }
}
export const slideText = (slide: Slide) => [`${slide.title} — ${slide.subtitle}`, ...slide.boxes.flatMap((box) => ['', box.title, ...box.lines.map((line) => `• ${line}`)])].join('\n')
