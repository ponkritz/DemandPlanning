// PIR-51…PIR-57 The executive figures of the PI Review Meeting, worked out at build time
// from the data the app already holds: the PI's dates (the iterations), the Features and their reviews (PIR-49: only a
// comment headed "Feature Review for <PI>" counts), the Time Writing month Tasks (hours and utilization through the
// Dashboard's own functions, dashboard.ts personMonths / totals — so the meeting always agrees with the Dashboard), the
// releases of the streams ticked in the Meeting presentation settings and the Features of those streams' Epics. A
// figure that cannot be worked out carries the reason (`why`) and the slide shows "—" with it; nothing is invented.
// Pure: the inputs are passed in; nothing here touches the DOM, Git or the network.
import { personMonths, totals } from './dashboard.ts'
import { normalizeVersion } from './releaseSource.ts'
import { withHistory, type HistoryFile } from './history.ts'
import { defaultCapacitySettings, type CapacitySettings, type ResourceProfile } from './capacity.ts'
import { commentsFrom, isNew, latestReviewFor, reviewSplit, type Discussion } from './piReview.ts'
import { piName } from './myWork.ts'
import { allStreams, sameStream } from './streams.ts'
import { isSamePi } from './piMeetingMoved.ts'
import { isLongRunning, leaveOutGeneral, longRunningOf, repeatCarryPisOf, type EpicOrder, type MeetingSettings } from './piMeetingSettings.ts'
import { assignedName, displayName, hasTag } from './piMeetingText.ts'
import { personStatus } from './people.ts'
import type { KnownPerson } from './ownerPeople.ts'
import type { PiFormSetup } from './piReviewSetup.ts'
import type { AzureIteration } from './azureRead.ts'
import type { AzureWorkItem } from './domain'

// The Feature as the executive slides need it (a subset of MeetingFeature, piMeeting.ts). PIR-91, PIR-92: movedTo — the
// later PI the Feature was moved to in Azure DevOps ("PI 27.1"), wasIn — the PIs its Iteration Path was in (its history).
// PIR-207: assignedTo — the Feature's Assigned To (System.AssignedTo), for the risk slides (display name only there).
export interface ExecFeature { id: number; title: string; epic: string; epicId?: number; assignedTo?: string; state: string; closedDate?: string; createdDate?: string; adhoc?: boolean; status: string; review?: { moveValue?: string; movePi: string }; movedTo?: string; wasIn?: string[] }

// PIR-198: the presenters of the title slide — the people with the Scrum Master role in Admin → People & access (the
// access roles, by work e-mail), by display name from the known people (Azure DevOps and the team) or their profile;
// only active people (not removed, not left, already joined); never an e-mail address or an identity id; sorted, each once.
export function scrumMastersForMeeting(roles: CapacitySettings['accessRoles'], people: readonly KnownPerson[], profiles: Record<string, ResourceProfile> | undefined, today: string): string[] {
  const profileEntries = Object.entries(profiles ?? {})
  const profileByEmail = new Map(profileEntries.flatMap((entry) => entry[1].email ? [[entry[1].email.toLowerCase(), entry] as const] : []))
  const profileByName = new Map(profileEntries)
  const nameByEmail = new Map<string, string>()
  for (const { name, email } of people) {
    const key = email?.trim().toLowerCase(), shown = displayName(name)
    if (key && shown !== 'Unknown' && !shown.includes('@') && !nameByEmail.has(key)) nameByEmail.set(key, name)
  }
  const names = new Map<string, string>()
  for (const [email, assigned] of Object.entries(roles ?? {})) {
    if (!assigned.includes('Scrum Master')) continue
    const key = email.trim().toLowerCase(), saved = profileByEmail.get(key)
    const rawName = nameByEmail.get(key) ?? saved?.[0]
    if (!rawName) continue
    const profile = profileByName.get(rawName) ?? saved?.[1]
    if (personStatus(profile, true, today) !== 'active' || (profile?.joinedOn && profile.joinedOn > today)) continue
    const name = displayName(rawName)
    if (name !== 'Unknown' && !name.includes('@') && !names.has(name.toLowerCase())) names.set(name.toLowerCase(), name)
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
}

// ---- the PI's dates ----
// start / end: YYYY-MM-DD (UTC days, both included); sprints: the PI's dated child iterations, in date order.
export interface PiSpan { start: string; end: string; sprints: { name: string; start: string; end: string }[] }
const day = (value: string | undefined) => { const found = value?.slice(0, 10); return found && /^\d{4}-\d{2}-\d{2}$/.test(found) ? found : undefined }
const lower = (value: string) => value.trim().toLowerCase()
// The PI's dates from the iteration tree: its own start and finish, else the first Sprint's start and the last Sprint's
// finish. why: the reason when they cannot be read.
export function piSpanOf(iterations: readonly AzureIteration[] | null | undefined, pi: string): { span?: PiSpan; why: string } {
  if (!iterations?.length) return { why: 'The PI’s dates are not known: the iterations were not read from Azure DevOps.' }
  const name = lower(piName(pi))
  const nodes = iterations.filter((iteration) => lower(iteration.name || piName(iteration.path)) === name)
  if (!nodes.length) return { why: `The PI’s dates are not known: ${piName(pi)} is not in the iterations read.` }
  const under = (child: string) => nodes.some((node) => lower(child).startsWith(`${lower(node.path)}\\`))
  const sprints = iterations.filter((iteration) => under(iteration.path) && day(iteration.attributes?.startDate) && day(iteration.attributes?.finishDate))
    .map((iteration) => ({ name: iteration.name || piName(iteration.path), start: day(iteration.attributes!.startDate)!, end: day(iteration.attributes!.finishDate)! }))
    .sort((a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name))
  const own = nodes.find((node) => day(node.attributes?.startDate) && day(node.attributes?.finishDate))
  const start = own ? day(own.attributes!.startDate)! : sprints[0]?.start
  const end = own ? day(own.attributes!.finishDate)! : sprints.reduce<string | undefined>((last, sprint) => !last || sprint.end > last ? sprint.end : last, undefined)
  if (!start || !end || end < start) return { why: `The PI’s dates are not known: ${piName(pi)} and its Sprints have no start and finish dates in Azure DevOps.` }
  return { span: { start, end, sprints }, why: '' }
}
export const inSpan = (span: Pick<PiSpan, 'start' | 'end'>, date: string | undefined) => { const at = day(date); return Boolean(at && span.start <= at && at <= span.end) }
const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000
export const spanDays = (span: Pick<PiSpan, 'start' | 'end'>) => dayNumber(span.end) - dayNumber(span.start) + 1
// PIR-55: the PI's months — each month belongs to the PI that holds its 15th day, so a month is counted for one PI only.
export function piMonths(span: Pick<PiSpan, 'start' | 'end'>): string[] {
  const months: string[] = []
  const at = new Date(`${span.start.slice(0, 7)}-01T00:00:00Z`)
  while (at.toISOString().slice(0, 7) <= span.end.slice(0, 7)) {
    const month = at.toISOString().slice(0, 7)
    if (inSpan(span, `${month}-15`)) months.push(month)
    at.setUTCMonth(at.getUTCMonth() + 1)
  }
  return months
}
const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const monthLabel = (month: string) => `${monthNames[Number(month.slice(5, 7)) - 1] ?? month.slice(5, 7)} ${month.slice(0, 4)}`

// ---- the Features: closed, carried forward, ad-hoc ----
export const isClosedState = (state: string) => ['closed', 'done'].includes(lower(state))
const closedOrRemoved = (state: string) => isClosedState(state) || lower(state) === 'removed'
// PIR-51: Closed in the PI — state Closed or Done AND the Closed Date inside the PI's dates.
export const closedInPi = (feature: Pick<ExecFeature, 'state' | 'closedDate'>, span: Pick<PiSpan, 'start' | 'end'> | undefined) => Boolean(span && isClosedState(feature.state) && inSpan(span, feature.closedDate))
// PIR-51: Carried forward — the latest review headed for the PI says Move to next PI = Yes. PIR-94: or the Feature was
// moved to a later PI in Azure DevOps (the move itself is the evidence); a Feature with both counts once.
export const carriedForward = (feature: Pick<ExecFeature, 'status' | 'review' | 'movedTo'>) => Boolean(feature.movedTo) || (feature.status === 'reviewed' && feature.review?.moveValue === 'Yes')
// PIR-94: where a carried-forward Feature goes — the PI it was moved to, else the next PI its review names.
export const carriedTo = (feature: Pick<ExecFeature, 'review' | 'movedTo'>) => feature.movedTo || feature.review?.movePi || 'the next PI (not named)'

// ---- the Epics, in the chosen order (PIR-62) ----
export const noEpic = 'No Epic'
export interface EpicGroup<T> { key: string; name: string; epicId?: number; features: T[] }
// order id: by Epic ID ascending; features: most Features first (then by Epic ID). No Epic is always last.
export function epicGroups<T extends Pick<ExecFeature, 'epic' | 'epicId' | 'id'>>(features: readonly T[], order: EpicOrder): EpicGroup<T>[] {
  const groups = new Map<string, EpicGroup<T>>()
  for (const feature of [...features].sort((a, b) => a.id - b.id)) {
    const key = feature.epicId != null ? `#${feature.epicId}` : feature.epic ? `name:${feature.epic}` : ''
    const group = groups.get(key) ?? { key, name: feature.epic || noEpic, ...(feature.epicId != null ? { epicId: feature.epicId } : {}), features: [] }
    group.features.push(feature); groups.set(key, group)
  }
  const byId = (a: EpicGroup<T>, b: EpicGroup<T>) => (a.key ? 0 : 1) - (b.key ? 0 : 1) || (a.epicId ?? Infinity) - (b.epicId ?? Infinity) || a.name.localeCompare(b.name)
  return [...groups.values()].sort((a, b) => order === 'features' ? (a.key ? 0 : 1) - (b.key ? 0 : 1) || b.features.length - a.features.length || byId(a, b) : byId(a, b))
}
// An Epic's place in the chosen order, for lists ordered by Epic (No Epic last).
export function epicRank<T extends Pick<ExecFeature, 'epic' | 'epicId' | 'id'>>(features: readonly T[], order: EpicOrder) {
  const rank = new Map(epicGroups(features, order).map((group, at) => [group.key, at]))
  return (feature: Pick<ExecFeature, 'epic' | 'epicId'>) => rank.get(feature.epicId != null ? `#${feature.epicId}` : feature.epic ? `name:${feature.epic}` : '') ?? Infinity
}

// PIR-68: the Product Owner shown for an Epic ('' when none; display names only, set when the meeting is built from the
// Epic setup) and whether the meeting shows the Product Owner column at all (some Epic has one).
export const ownerOfEpic = (meeting: { owners?: Record<string, string> }, epicId: number | undefined) => epicId == null ? '' : meeting.owners?.[String(epicId)] ?? ''
export const showsOwners = (meeting: { owners?: Record<string, string> }) => Object.keys(meeting.owners ?? {}).length > 0

// ---- PIR-53: repeat carry-overs ----
// The PIs a Feature was carried forward in, one after another, back from the meeting's PI: the latest review headed for
// each PI says Move to next PI = Yes. pis: the meeting's PI first, then the earlier ones, newest first. PIR-94: wasIn —
// for a Feature moved to a later PI, the PIs its Iteration Path was in: it was moved out of each of them, so each counts.
export function carryStreak(discussion: Discussion | undefined, setup: PiFormSetup, start: string, pis: readonly string[], wasIn: readonly string[] = []): string[] {
  const comments = discussion?.state === 'done' ? commentsFrom(discussion.comments, start).comments : []
  const streak: string[] = []
  for (const pi of pis) {
    if (!wasIn.some((seen) => isSamePi(seen, pi))) {
      const review = latestReviewFor(comments, pi)
      if (!review || reviewSplit(review.text, setup).moveValue !== 'Yes') break
    }
    streak.push(pi)
  }
  return streak
}
// PIR-206, PIR-207: one Feature carried forward in two or more PIs in a row (pis: the meeting's PI first, newest first);
// assignedTo — its Assigned To's display name ('' or missing: none, or only an e-mail; a meeting built before PIR-207
// has none: "—").
export interface RepeatStreak { id: number; title: string; epic: string; epicId?: number; movedTo?: string; pis: string[]; assignedTo?: string }
// PIR-206: a Feature of the PI that is long-running by the rule of PIR-85 (not Closed / Done / Removed; Created Date + the
// months of its Epic, else the default, before the build day) — every Feature of the PI, whatever stream its Epic is in.
export interface LongInPi { id: number; title: string; epic: string; epicId?: number; movedTo?: string; assignedTo?: string; state: string; created: string; days: number; months: number; threshold: number }
// PIR-206: a row of the Repeat carry-overs slide — the streak (its PIs; [] when it is below N), the long-running facts
// (when long-running) — each Feature once.
export interface RepeatRow { id: number; title: string; epic: string; epicId?: number; movedTo?: string; assignedTo: string; pis: string[]; carried: boolean; long?: Pick<LongInPi, 'created' | 'days' | 'months' | 'threshold'> }
const roundTenth = (value: number) => Math.round(value * 10) / 10
// PIR-206: the long-running Features among the PI's Features (PIR-85's rule and its months per Epic, longRunningOf), oldest
// first.
export function longRunningInPi(features: readonly ExecFeature[], settings: Pick<MeetingSettings, 'longRunningMonths' | 'longRunningMonthsDefault'>, today: string): LongInPi[] {
  const out: LongInPi[] = []
  for (const feature of features) {
    const created = day(feature.createdDate)
    if (!created || closedOrRemoved(feature.state)) continue
    const threshold = longRunningOf(settings, feature.epicId)
    if (!isLongRunning(created, threshold, today)) continue
    const days = Math.max(0, dayNumber(today) - dayNumber(created)), name = assignedName(feature.assignedTo)
    out.push({ id: feature.id, title: feature.title, epic: feature.epic || noEpic, ...(feature.epicId != null ? { epicId: feature.epicId } : {}), ...(feature.movedTo ? { movedTo: feature.movedTo } : {}), ...(name ? { assignedTo: name } : {}), state: feature.state, created, days, months: roundTenth(days / 30.44), threshold })
  }
  return out.sort((a, b) => b.days - a.days || a.id - b.id)
}
// PIR-206: the rows of Repeat carry-overs — a Feature carried forward in at least N PIs in a row (N: the meeting's setting,
// 2…8, default 2) OR long-running (longInPi), each once; most PIs in a row first, then the oldest, then by ID. A meeting
// built before PIR-206 has no longInPi: only the carry-overs.
export function repeatRows(exec: Pick<MeetingExec, 'streaks' | 'longInPi'>, settings: Partial<Pick<MeetingSettings, 'repeatCarryPis'>> | undefined): RepeatRow[] {
  const min = repeatCarryPisOf(settings), rows = new Map<number, RepeatRow>()
  for (const entry of exec.streaks) {
    const carried = entry.pis.length >= min
    rows.set(entry.id, { id: entry.id, title: entry.title, epic: entry.epic, ...(entry.epicId != null ? { epicId: entry.epicId } : {}), ...(entry.movedTo ? { movedTo: entry.movedTo } : {}), assignedTo: assignedName(entry.assignedTo), pis: [...entry.pis], carried })
  }
  for (const entry of exec.longInPi ?? []) {
    const known = rows.get(entry.id), long = { created: entry.created, days: entry.days, months: entry.months, threshold: entry.threshold }
    if (known) known.long = long
    else rows.set(entry.id, { id: entry.id, title: entry.title, epic: entry.epic, ...(entry.epicId != null ? { epicId: entry.epicId } : {}), ...(entry.movedTo ? { movedTo: entry.movedTo } : {}), assignedTo: assignedName(entry.assignedTo), pis: [], carried: false, long })
  }
  return [...rows.values()].filter((row) => row.carried || row.long).sort((a, b) => Number(b.carried) - Number(a.carried) || (b.carried ? b.pis.length - a.pis.length : 0) || (b.long?.days ?? -1) - (a.long?.days ?? -1) || a.id - b.id)
}

// ---- PIR-55: hours per Epic and utilization, through the Dashboard's functions ----
// PIR-150…PIR-155: historical — the figure holds hours from Historical hours; missing — the month is before the cut-off
// and has no Historical hours: its figures are "—" with this reason (never 0).
export interface EpicHours { key: string; title: string; epicId?: number; hours: number; share: number; historical?: boolean }
export interface MonthHours { month: string; total: number; byEpic: { title: string; hours: number }[]; historical?: boolean; missing?: string }
export interface HoursFigures { months: string[]; total: number; byEpic: EpicHours[]; byMonth: MonthHours[]; why: string; history?: HoursHistory; missingWhy?: string }
export interface MonthUtilization { month: string; actual: number; capacity: number; percent: number | null; historical?: boolean; missing?: string }
export interface UtilizationFigures { months: string[]; actual: number; capacity: number; percent: number | null; byMonth: MonthUtilization[]; people: number; why: string; history?: HoursHistory; missingWhy?: string }
const round = (value: number) => Math.round(value * 100) / 100
// Allocation %: an Epic's share of all Epic hours, to one decimal; the shares are adjusted (largest remainder) so they
// add up to exactly 100.
export function allocation(hours: readonly number[]): number[] {
  const total = hours.reduce((sum, value) => sum + value, 0)
  if (total <= 0) return hours.map(() => 0)
  const raw = hours.map((value) => value / total * 1000), floors = raw.map(Math.floor)
  let left = 1000 - floors.reduce((sum, value) => sum + value, 0)
  for (const at of raw.map((value, index) => ({ index, rest: value - floors[index] })).sort((a, b) => b.rest - a.rest || a.index - b.index).map((entry) => entry.index)) { if (left <= 0) break; floors[at] += 1; left -= 1 }
  return floors.map((value) => value / 10)
}

// ---- PIR-150…PIR-155: the months before the cut-off from Historical hours ----
// Time Writing in Azure DevOps started after the PI did: the PI's months before the cut-off month of the imported
// Historical hours (history-hours.json, HIS-04) take their hours from it, the months from the cut-off on from Azure
// DevOps — through withHistory (history.ts, HIS-05), the very merge the Dashboard and Team overview read, so a month
// never counts both. months: the PI's months before the cut-off with Historical hours; missing: those without.
export interface HoursHistory { cutoff: string; months: string[]; missing: string[] }
export function hoursHistoryOf(file: HistoryFile | null | undefined, months: readonly string[]): HoursHistory | undefined {
  if (!file) return undefined
  const before = months.filter((month) => month < file.cutoff)
  if (!before.length) return undefined
  const filled = new Set(file.rows.filter((row) => row.month < file.cutoff && (row.actual ?? 0) > 0).map((row) => row.month))
  return { cutoff: file.cutoff, months: before.filter((month) => filled.has(month)), missing: before.filter((month) => !filled.has(month)) }
}
// PIR-151: the one note of a slide whose figures include Historical hours.
export const historyNote = (cutoff: string) => `Hours before ${monthLabel(cutoff)} from Historical hours`
export const historicalTag = 'incl. historical'
// PIR-153: the reason for the months before the cut-off without Historical hours.
export const missingHistoryWhy = (months: readonly string[], cutoff: string) => `No Historical hours for ${months.map(monthLabel).join(', ')}: before ${monthLabel(cutoff)} only Historical hours count (Admin → Data & history → Historical hours), Azure DevOps from ${monthLabel(cutoff)} on.`
// PIR-152, PIR-157: the Team hours of a Feature — the items of withHistory (HIS-05, HIS-10): before the cut-off only the
// historical rows with a Feature ID of that Feature count (placed under it, per person), from the cut-off on Azure DevOps;
// the Azure DevOps Tasks before the cut-off never count, so no month counts twice. Rows without a Feature count only in
// the Epic figures. from — the cut-off when the PI starts before it (the Team line then says so).
export function teamInputs(items: AzureWorkItem[], months: readonly string[], file: HistoryFile | null | undefined): { items: AzureWorkItem[]; months: string[]; from?: string } {
  if (!file) return { items, months: [...months] }
  return { items: withHistory(items, file).items, months: [...months], ...(months.some((month) => month < file.cutoff) ? { from: file.cutoff } : {}) }
}

// PIR-150: history — the imported Historical hours (none: Azure DevOps only); the months before its cut-off
// count its rows, the months from the cut-off on Azure DevOps (withHistory, HIS-05). PIR-153: a month before the cut-off
// without Historical hours shows "—" with the reason and is left out of the team utilization (its capacity is not set
// against hours that were never recorded).
export function hoursAndUtilization(items: AzureWorkItem[], months: string[], today: string, settings: CapacitySettings = defaultCapacitySettings, history?: HistoryFile | null, leftOut?: ReadonlySet<number>): { hours: HoursFigures; utilization: UtilizationFigures } {
  const past = hoursHistoryOf(history, months)
  const missingWhy = past?.missing.length ? missingHistoryWhy(past.missing, past.cutoff) : ''
  const allMissing = Boolean(past && past.missing.length === months.length)
  const extra = { ...(past ? { history: past } : {}), ...(missingWhy ? { missingWhy } : {}) }
  const empty = (why: string) => ({ hours: { months, total: 0, byEpic: [], byMonth: [], why, ...extra }, utilization: { months, actual: 0, capacity: 0, percent: null, byMonth: [], people: 0, why, ...extra } })
  if (!months.length) return empty('The PI’s months are not known (no PI dates).')
  if (allMissing) return empty(missingWhy)
  const source = history ? withHistory(items, history).items : items
  const rows = personMonths(source, months, today, settings)
  if (!rows.length) return empty(`No Time Writing data for ${months.map(monthLabel).join(', ')}.${missingWhy ? ` ${missingWhy}` : ''}`)
  const mark = (month: string): { historical?: boolean; missing?: string } => past?.missing.includes(month) ? { missing: missingHistoryWhy([month], past.cutoff) } : past?.months.includes(month) ? { historical: true } : {}
  const byKey = new Map(source.map((item) => [item.key, item]))
  const epics = new Map<string, { key: string; title: string; epicId?: number; hours: number; historical?: boolean }>()
  const byMonth = months.map((month): MonthHours => {
    const streams = new Map<string, number>(), historical = Boolean(past?.months.includes(month))
    for (const row of rows.filter((entry) => entry.month === month)) for (const stream of row.streams) {
      const item = byKey.get(stream.key)
      // PIR-276: an Epic left out of the deck (General / Misc not included) has no row, no share and no month detail.
      if (leftOut?.size && item?.workItemType === 'Epic' && leftOut.has(item.id)) continue
      // A stand-in Epic of the history (an Epic No not in the fetched data) has no Epic ID of its own (negative ID).
      const entry = epics.get(stream.key) ?? { key: stream.key, title: stream.key === 'unmapped' ? noEpic : stream.title || item?.title || stream.key, ...(item?.workItemType === 'Epic' && item.id > 0 ? { epicId: item.id } : {}), hours: 0 }
      entry.hours += stream.actual; epics.set(stream.key, entry)
      if (historical && stream.actual > 0) entry.historical = true
      streams.set(entry.title, (streams.get(entry.title) ?? 0) + stream.actual)
    }
    const list = [...streams].map(([title, hours]) => ({ title, hours: round(hours) })).filter((entry) => entry.hours > 0).sort((a, b) => b.hours - a.hours || a.title.localeCompare(b.title))
    return { month, total: round(list.reduce((sum, entry) => sum + entry.hours, 0)), byEpic: list, ...mark(month) }
  })
  const list = [...epics.values()].filter((entry) => entry.hours > 0)
  const shares = allocation(list.map((entry) => entry.hours))
  const byEpic = list.map((entry, at) => ({ ...entry, hours: round(entry.hours), share: shares[at] }))
  const total = round(byEpic.reduce((sum, entry) => sum + entry.hours, 0))
  const counted = past?.missing.length ? rows.filter((row) => !past.missing.includes(row.month)) : rows
  const team = totals(counted)
  const utilization: UtilizationFigures = {
    months, actual: team.actual, capacity: team.capacity, percent: team.actualUtil, people: team.people,
    byMonth: months.map((month) => { const figures = totals(rows.filter((row) => row.month === month)), marks = mark(month); return { month, actual: figures.actual, capacity: figures.capacity, percent: marks.missing ? null : figures.actualUtil, ...marks } }),
    why: team.capacity > 0 ? '' : 'No available capacity for the PI’s months (no working days or everyone absent).',
    ...extra,
  }
  return { hours: { months, total, byEpic, byMonth, why: total > 0 ? '' : `No hours booked on an Epic in ${months.map(monthLabel).join(', ')}.`, ...extra }, utilization }
}

// ---- PIR-56: trends, peaks and spikes ----
// A spike: a point above spikeFactor × the average of its measure over the PI (one constant, stated on the slide).
export const spikeFactor = 1.5
export interface TrendPoint { label: string; value: number; detail: string }
// PIR-154: missing — the months left out of the line (before the cut-off without Historical hours) with the reason;
// source — the Historical hours note when the line holds them.
export interface Trend { measure: string; unit: string; points: TrendPoint[]; average: number; peak?: number; spikes: number[]; why: string; missing?: string; source?: string }
export function trendOf(measure: string, unit: string, points: TrendPoint[], why = ''): Trend {
  if (why || !points.length) return { measure, unit, points, average: 0, spikes: [], why: why || 'No points.' }
  const average = round(points.reduce((sum, point) => sum + point.value, 0) / points.length)
  const max = Math.max(...points.map((point) => point.value))
  const peak = max > 0 ? points.findIndex((point) => point.value === max) : undefined
  const spikes = average > 0 ? points.flatMap((point, at) => point.value > spikeFactor * average ? [at] : []) : []
  return { measure, unit, points, average, ...(peak != null ? { peak } : {}), spikes, why: '' }
}
export interface Bucket { label: string; start: string; end: string }
// The buckets of the PI: its Sprints, else its months.
export function piBuckets(span: PiSpan): { by: 'sprint' | 'month'; buckets: Bucket[] } {
  if (span.sprints.length) return { by: 'sprint', buckets: span.sprints.map((sprint) => ({ label: sprint.name, start: sprint.start, end: sprint.end })) }
  const months: Bucket[] = []
  const at = new Date(`${span.start.slice(0, 7)}-01T00:00:00Z`)
  while (at.toISOString().slice(0, 7) <= span.end.slice(0, 7)) {
    const month = at.toISOString().slice(0, 7)
    at.setUTCMonth(at.getUTCMonth() + 1)
    const last = new Date(at.getTime() - 86_400_000).toISOString().slice(0, 10)
    months.push({ label: monthLabel(month), start: `${month}-01` < span.start ? span.start : `${month}-01`, end: last > span.end ? span.end : last })
  }
  return { by: 'month', buckets: months }
}
const top = (counts: Map<string, number>, unit = '') => [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3).map(([name, value]) => `${name} ${round(value).toLocaleString('en')}${unit}`).join(', ')
export function meetingTrends(features: readonly ExecFeature[], span: PiSpan | undefined, spanWhy: string, hours: HoursFigures): { by: string; trends: Trend[] } {
  const hourPoints = hours.byMonth.filter((entry) => !entry.missing).map((entry) => ({ label: monthLabel(entry.month), value: entry.total, detail: top(new Map(entry.byEpic.map((epic) => [epic.title, epic.hours])), ' h') }))
  const hourTrend: Trend = { ...trendOf('Actual hours (team, by month)', 'h', hourPoints, hours.why), ...(hours.missingWhy && !hours.why ? { missing: hours.missingWhy } : {}), ...(hours.history?.months.length && !hours.why ? { source: historyNote(hours.history.cutoff) } : {}) }
  if (!span) return { by: '', trends: [hourTrend, trendOf('Features closed', '', [], spanWhy), trendOf('Ad-hoc Features added', '', [], spanWhy)] }
  const { by, buckets } = piBuckets(span)
  const count = (pick: (feature: ExecFeature) => string | undefined, keep: (feature: ExecFeature) => boolean) => buckets.map((bucket) => {
    const inside = features.filter((feature) => keep(feature) && inSpan(bucket, pick(feature)))
    const epics = new Map<string, number>()
    for (const feature of inside) epics.set(feature.epic || noEpic, (epics.get(feature.epic || noEpic) ?? 0) + 1)
    return { label: bucket.label, value: inside.length, detail: top(epics) }
  })
  return { by, trends: [
    hourTrend,
    trendOf(`Features closed (by ${by})`, '', count((feature) => feature.closedDate, (feature) => closedInPi(feature, span))),
    trendOf(`Ad-hoc Features added (by ${by})`, '', count((feature) => feature.createdDate, (feature) => Boolean(feature.adhoc))),
  ] }
}

// ---- PIR-54, PIR-242…PIR-245, PIR-248: releases of the ticked streams ----
// releases — the Completed releases over the PI (null: "—" with why); supported — the Supported releases (null: "—" with
// supportedWhy); months — per month of the PI its Completed / Supported (entered: the counts an Admin entered, QV-58);
// breakdown — the Completed releases by the stream's own category (label '' : "—", with why when there is one).
// A meeting built before 13 Dec 2026 has no months (and classes / unclassified / classWhy instead of breakdown).
export interface StreamMonth { month: string; completed: number; supported: number | null; entered?: boolean }
export interface StreamBreakdown { label: string; counts: [string, number][]; unclassified: number; why: string }
export interface StreamReleases { stream: string; releases: number | null; why: string; supported?: number | null; supportedWhy?: string; months?: StreamMonth[]; breakdown?: StreamBreakdown; classes?: [string, number][]; unclassified?: number; classWhy?: string }
// PIR-161: name and documents of each release, and supported — the stream's Supported releases (name and number), for
// Releases per Epic (piMeetingEpicReleases.ts) and the Supported count (PIR-244).
// classify: the Release Classification of a release number (classWhy: why there is none); byType (PIR-248 a): the
// breakdown by the release's type (IOCC's Area Path group); noClasses (PIR-210): a Windchill export — "—" with no note.
// entered (PIR-244): per month without data, the counts an Admin entered; noSupported: why the stream has no Supported;
// sameSupported (a Windchill stream): Supported = its Completed releases.
export interface ReleaseInput { stream: string; why?: string; releases: { key: string; release: string; name?: string; documents?: number; type?: string; month: string }[]; supported?: { key: string; name: string; release: string; month: string }[]; classify?: (release: string) => string; classWhy?: string; noClasses?: boolean; byType?: boolean; entered?: Record<string, { completed: number; supported: number }>; noSupported?: string; sameSupported?: boolean }
export const typeLabel = 'Type of Release', classLabel = 'Release Classification'
// PIR-242, PIR-243: each release once, in the first month of the PI it is counted in (a month of the PI: its 15th day
// inside the PI's dates, piMonths) — the keys by month.
function firstMonths<T extends { key: string; month: string }>(entries: readonly T[], months: readonly string[]): Map<string, T> {
  const found = new Map<string, T>()
  for (const entry of entries) { const at = months.indexOf(entry.month), known = found.get(entry.key); if (at >= 0 && (!known || months.indexOf(known.month) > at)) found.set(entry.key, entry) }
  return found
}
export function piReleases(inputs: readonly ReleaseInput[], span: PiSpan | undefined, months: readonly string[], spanWhy: string): StreamReleases[] {
  return inputs.map((input) => {
    if (input.why || !span) return { stream: input.stream, releases: null, why: input.why || spanWhy, months: [] }
    const completed = [...firstMonths(input.releases, months).values()], supported = [...firstMonths(input.supported ?? [], months).values()]
    const perMonth: StreamMonth[] = months.map((month) => {
      const entered = input.entered?.[month], done = completed.filter((entry) => entry.month === month).length + (entered?.completed ?? 0)
      return { month, completed: done, supported: input.noSupported ? null : input.sameSupported ? done : supported.filter((entry) => entry.month === month).length + (entered?.supported ?? 0), ...(entered ? { entered: true } : {}) }
    })
    // PIR-248: the Completed releases by the stream's category; entered counts carry no number: not classified.
    const enteredCount = perMonth.reduce((sum, entry) => sum + (input.entered?.[entry.month]?.completed ?? 0), 0)
    const counts = new Map<string, number>()
    let unclassified = enteredCount
    const valueOf = input.byType ? (entry: typeof completed[number]) => entry.type?.trim() ?? '' : input.classify ? (entry: typeof completed[number]) => input.classify!(entry.release) : undefined
    if (valueOf) for (const entry of completed) { const value = valueOf(entry); if (value) counts.set(value, (counts.get(value) ?? 0) + 1); else unclassified += 1 }
    const breakdown: StreamBreakdown = valueOf ? { label: input.byType ? typeLabel : classLabel, counts: [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])), unclassified, why: '' } : { label: '', counts: [], unclassified: 0, why: input.noClasses ? '' : input.classWhy || 'No Release Classification is set up for this stream’s Epic.' }
    const total = perMonth.reduce((sum, entry) => sum + entry.completed, 0)
    return { stream: input.stream, releases: total, why: '', supported: input.noSupported ? null : perMonth.reduce((sum, entry) => sum + (entry.supported ?? 0), 0), ...(input.noSupported ? { supportedWhy: input.noSupported } : {}), months: perMonth, breakdown }
  })
}

// ---- PIR-161: the releases of the PI by name, for Releases per Epic (MeetingExec.releaseList) ----
// key: the release once per stream; documents: the release's documents in the month(s) (null: the stream counts none);
// status: Completed (a Completed Release of the stream) or Supported (only Supported in the PI).
export type ReleaseStatus = 'Completed' | 'Supported'
export interface PiRelease { key: string; stream: string; name: string; release: string; documents: number | null; month: string; status: ReleaseStatus }
const sameRelease = (a: { name: string; release: string }, b: { name: string; release: string }) => a.name.trim().toLowerCase() === b.name.trim().toLowerCase() && normalizeVersion(a.release) === normalizeVersion(b.release)
// PIR-161: the releases of each ticked stream in the PI — the same rule as Releases in the PI (PIR-243: the month it is
// counted in is a month of the PI), each once; then its Supported releases that are not also Completed. A stream that
// cannot be read gives none (its reason is on Releases in the PI); entered counts have no names (LIM-567).
export function piReleaseList(inputs: readonly ReleaseInput[], span: Pick<PiSpan, 'start' | 'end'> | undefined, months: readonly string[]): PiRelease[] {
  if (!span) return []
  const inPi = (entry: { month: string }) => months.includes(entry.month)
  return inputs.flatMap((input) => {
    if (input.why) return []
    const found = new Map<string, PiRelease>()
    for (const entry of input.releases) if (inPi(entry) && !found.has(entry.key)) found.set(entry.key, { key: entry.key, stream: input.stream, name: entry.name ?? entry.release, release: entry.name == null ? '' : entry.release, documents: entry.documents ?? null, month: entry.month, status: 'Completed' })
    const completed = [...found.values()]
    for (const entry of input.supported ?? []) {
      const key = `supported:${entry.key}`
      if (!inPi(entry) || found.has(key) || completed.some((done) => sameRelease(done, entry))) continue
      found.set(key, { key, stream: input.stream, name: entry.name, release: entry.release, documents: null, month: entry.month, status: 'Supported' })
    }
    return [...found.values()]
  })
}

// ---- PIR-57, PIR-85: long-running Features of the ticked streams ----
// PIR-207: assignedTo — the Feature's Assigned To, display name only ('' or missing: "—").
export interface LongRunning { id: number; title: string; epic: string; epicId?: number; assignedTo?: string; state: string; created: string; streams: string[]; days: number; months: number; years: number; pis: number | null; threshold: number; move: string }
export interface LongRunningFigures { rows: LongRunning[]; byStream: { stream: string; count: number; why: string }[]; piDays: number | null; why: string }
// Features under the Epics of the ticked streams, not Closed / Done (nor Removed), not New (PIR-254: nothing New in the
// deck), whose Created Date plus N calendar months is before the build day (PIR-85; N months per Epic, else the default
// 6; exactly N months is not yet). Age from the Created Date to the build day, in months (30.44 days), years (365.25
// days) and PIs (the meeting PI's length in days; "—" when the PI's dates are not known — which Features run long does not depend on them). Oldest first.
export function longRunning(input: { items: readonly AzureWorkItem[]; streamEpics: Record<string, number[]>; streams: readonly string[]; settings: Pick<MeetingSettings, 'longRunningMonths' | 'longRunningMonthsDefault'>; span?: PiSpan; spanWhy: string; today: string; moveOf: (item: AzureWorkItem) => string; leftOut?: ReadonlySet<number> }): LongRunningFigures {
  if (!input.streams.length) return { rows: [], byStream: [], piDays: null, why: 'No release-based streams chosen (Admin → PI Review setup → Meeting presentation).' }
  const piDays = input.span ? spanDays(input.span) : null
  const byId = new Map(input.items.map((item) => [item.id, item]))
  const epicOfItem = (item: AzureWorkItem) => { const seen = new Set<number>(); for (let at = item.parentId == null ? undefined : byId.get(item.parentId); at && !seen.has(at.id); at = at.parentId == null ? undefined : byId.get(at.parentId)) { if (at.workItemType === 'Epic') return at; seen.add(at.id) } return undefined }
  const found = new Map<number, LongRunning>()
  const byStream = input.streams.map((stream) => {
    const epics = input.streamEpics[stream] ?? []
    if (!epics.length) return { stream, count: 0, why: `No Epics are mapped to ${stream} (Admin → Streams → Stream mapping).` }
    let count = 0
    for (const item of input.items) {
      if (item.workItemType !== 'Feature' || closedOrRemoved(item.state) || isNew(item)) continue
      const epic = epicOfItem(item)
      if (!epic || !epics.includes(epic.id) || input.leftOut?.has(epic.id)) continue
      const created = day(item.createdDate)
      if (!created) continue
      const days = Math.max(0, dayNumber(input.today) - dayNumber(created))
      const pis = piDays ? Math.round(days / piDays * 10) / 10 : null, threshold = longRunningOf(input.settings, epic.id)
      if (!isLongRunning(created, threshold, input.today)) continue
      count += 1
      const known = found.get(item.id)
      if (known) { known.streams.push(stream); continue }
      const name = assignedName(item.assignedTo)
      found.set(item.id, { id: item.id, title: item.title, epic: epic.title || `#${epic.id}`, epicId: epic.id, ...(name ? { assignedTo: name } : {}), state: item.state, created, streams: [stream], days, months: Math.round(days / 30.44 * 10) / 10, years: Math.round(days / 365.25 * 10) / 10, pis, threshold, move: input.moveOf(item) })
    }
    return { stream, count, why: '' }
  })
  return { rows: [...found.values()].sort((a, b) => b.days - a.days || a.id - b.id), byStream, piDays, why: '' }
}

// ---- the whole set ----
// PIR-155: historical — the previous PI's hours hold Historical hours (its months before the cut-off).
export interface PreviousPi { pi: string; closed: number | null; carried: number | null; adhoc: number; hours: number | null; why: { closed: string; carried: string; hours: string }; historical?: boolean }
export interface MeetingExec {
  span?: PiSpan; spanWhy: string
  previous?: PreviousPi; previousWhy: string
  streaks: RepeatStreak[]; streakWhy: string
  // PIR-206: the long-running Features of the PI, for Repeat carry-overs (none in a meeting built before PIR-206).
  longInPi?: LongInPi[]
  // PIR-241: the carry-overs and long-running Features left out of Repeat carry-overs — epic: of an Epic not chosen (or
  // without an Epic; a Feature caught by both rules is here), tag: carrying the tag (none in a meeting built before).
  repeatLeftOut?: Record<'epic' | 'tag', Pick<MeetingExec, 'streaks' | 'longInPi'>>
  hours: HoursFigures; utilization: UtilizationFigures
  trendsBy: string; trends: Trend[]
  releases: StreamReleases[]; releasesWhy: string
  // PIR-285: the same rows (piReleases) for the streams ticked for a team (PIR-284), in the stream order of the app —
  // for the Releases slide of each team. None in a meeting built before, or while no team has a stream.
  teamReleases?: StreamReleases[]
  // PIR-161: the releases of the ticked streams in the PI by name (Completed, then Supported), for Releases per Epic.
  releaseList?: PiRelease[]
  long: LongRunningFigures
  // PIR-150: the cut-off month of the Historical hours given to the build (none: no history).
  historyCutoff?: string
}
export interface ExecInput {
  pi: string; features: readonly ExecFeature[]
  iterations: readonly AzureIteration[] | null | undefined
  items: AzureWorkItem[]; capacity?: CapacitySettings; today: string; start: string
  setup: PiFormSetup; settings: MeetingSettings
  // The PIs newest first (the meeting's PI among them), for the previous PI and the repeat carry-overs.
  pis: readonly string[]
  previousFeatures?: readonly ExecFeature[]
  discussionOf: (feature: ExecFeature) => Discussion | undefined
  releases: readonly ReleaseInput[]
  streamEpics: Record<string, number[]>
  moveOf: (item: AzureWorkItem) => string
  // PIR-150: the imported Historical hours (history-hours.json), for the hours of the months before its cut-off.
  history?: HistoryFile | null
}
const samePiName = (a: string, b: string) => lower(piName(a)) === lower(piName(b))
// PIR-284, PIR-285: the streams ticked for any team, each once, in the stream order of the app (a name that is no stream
// of the app any more: last, as written).
export function teamStreamsOf(settings: Pick<MeetingSettings, 'groupStreams'>): string[] {
  const names: string[] = []
  for (const entry of settings.groupStreams ?? []) for (const name of entry.streams) if (!names.some((known) => sameStream(known, name))) names.push(name)
  const order = allStreams().map((stream) => stream.name), rank = (name: string) => { const at = order.findIndex((known) => sameStream(known, name)); return at < 0 ? order.length : at }
  return names.map((name, at) => ({ name, at })).sort((a, b) => rank(a.name) - rank(b.name) || a.at - b.at).map((entry) => entry.name)
}
// PIR-285: the streams the build reads the releases of — "Release-based streams", then the teams' streams not among them.
export const releaseStreamsOf = (settings: Pick<MeetingSettings, 'streams' | 'groupStreams'>): string[] => [...settings.streams, ...teamStreamsOf(settings).filter((name) => !settings.streams.some((known) => sameStream(known, name)))]
export function meetingExec(input: ExecInput): MeetingExec {
  const { span, why: spanWhy } = piSpanOf(input.iterations, input.pi)
  const months = span ? piMonths(span) : []
  // PIR-276: the Epics of General / Misc when it is not included (the same leaveOutGeneral as the Features): their hours
  // and their long-running Features are not in the deck. The team-wide utilization and the Epics without an ID stay.
  const leftOut = new Set(leaveOutGeneral(input.settings, input.items.filter((item) => item.workItemType === 'Epic').map((item) => item.id), (id) => id).left)
  const figures = hoursAndUtilization(input.items, months, input.today, input.capacity, input.history, leftOut)
  const { by, trends } = meetingTrends(input.features, span, spanWhy, figures.hours)
  // PIR-52: the previous PI, worked out the same way from the same data.
  const at = input.pis.findIndex((pi) => samePiName(pi, input.pi))
  const older = at >= 0 ? input.pis.slice(at + 1) : []
  let previous: PreviousPi | undefined, previousWhy = ''
  if (at < 0 || !older.length) previousWhy = 'No earlier PI is known in the iterations or the fetched data.'
  else {
    // PIR-276: the previous PI's Features of General / Misc are left out like this PI's, so the comparison is like for like.
    const pi = piName(older[0]), features = leaveOutGeneral(input.settings, input.previousFeatures ?? [], (feature) => feature.epicId).kept
    const before = piSpanOf(input.iterations, pi)
    const beforeMonths = before.span ? piMonths(before.span) : []
    const beforeHours = hoursAndUtilization(input.items, beforeMonths, input.today, input.capacity, input.history, leftOut).hours
    const tooEarly = Boolean(before.span && before.span.end < input.start)
    const unread = features.filter((feature) => feature.status === 'unread' || feature.status === 'error').length
    // PIR-94: before PI Review started only the moves count (there are no headed reviews); without a moved Feature "—".
    const moved = features.filter((feature) => feature.movedTo).length
    previous = {
      pi, adhoc: features.filter((feature) => feature.adhoc).length,
      closed: before.span ? features.filter((feature) => closedInPi(feature, before.span)).length : null,
      carried: !features.length || (tooEarly && !moved) ? null : tooEarly ? moved : features.filter(carriedForward).length,
      // PIR-155: a previous PI with a month before the cut-off without Historical hours has no total to compare ("—").
      hours: beforeHours.why || beforeHours.missingWhy ? null : beforeHours.total, ...(beforeHours.history?.months.length ? { historical: true } : {}),
      why: { closed: before.why, carried: tooEarly ? moved ? `${pi} ended before PI Review starts: only the Features moved to a later PI count.` : `${pi} ended before PI Review starts: it has no headed reviews.` : !features.length ? `No Features in ${pi}.` : unread ? `${unread} Discussion${unread === 1 ? ' was' : 's were'} not read: counted as not carried forward.` : '', hours: beforeHours.why || beforeHours.missingWhy || '' },
    }
  }
  // PIR-53: Features carried forward in two or more PIs in a row (back from the meeting's PI); PIR-206: all of them (the
  // slide keeps those of at least N, the setting), with the Assigned To (PIR-207).
  const chain = at >= 0 ? input.pis.slice(at).map((pi) => piName(pi)) : [input.pi]
  const allStreaks = input.features.filter(carriedForward).map((feature) => ({ id: feature.id, title: feature.title, epic: feature.epic || noEpic, ...(feature.epicId != null ? { epicId: feature.epicId } : {}), ...(feature.movedTo ? { movedTo: feature.movedTo } : {}), ...(assignedName(feature.assignedTo) ? { assignedTo: assignedName(feature.assignedTo) } : {}), pis: carryStreak(input.discussionOf(feature), input.setup, input.start, chain, feature.wasIn) })).filter((entry) => entry.pis.length >= 2)
  // PIR-239, PIR-240: with Epics ticked, a Feature of another Epic (or without one) is left out, then one carrying the tag.
  const counting = input.settings.repeatEpics ?? [], tagsOf = new Map(input.items.map((item) => [item.id, item.tags]))
  const reasonOf = new Map(input.features.map((feature) => [feature.id, counting.length && (feature.epicId == null || !counting.includes(feature.epicId)) ? 'epic' : hasTag(tagsOf.get(feature.id), input.settings.repeatSkipTag ?? '') ? 'tag' : '']))
  const allLong = longRunningInPi(input.features, input.settings, input.today)
  const part = (reason: string) => ({ streaks: allStreaks.filter((entry) => (reasonOf.get(entry.id) ?? '') === reason), longInPi: allLong.filter((entry) => (reasonOf.get(entry.id) ?? '') === reason) })
  const kept = part('')
  // PIR-285: the release inputs hold the streams ticked under "Release-based streams" and those ticked for a team (the
  // same read). Releases in the PI, the release list and the long-running Features keep the first only, as before; the
  // teams' streams get the same rows from the same function.
  const inputOf = (name: string) => input.releases.find((entry) => entry.stream === name) ?? input.releases.find((entry) => sameStream(entry.stream, name))
  const teamStreams = teamStreamsOf(input.settings)
  const ownInputs = teamStreams.length ? input.settings.streams.flatMap((name) => inputOf(name) ?? []) : input.releases
  const releases = input.settings.streams.length ? piReleases(ownInputs, span, months, spanWhy) : []
  const teamReleases = piReleases(teamStreams.map((name) => inputOf(name) ?? { stream: name, why: span ? 'The release data was not given to this meeting.' : spanWhy, releases: [] }), span, months, spanWhy)
  return {
    ...(span ? { span } : {}), spanWhy, ...(previous ? { previous } : {}), previousWhy, ...(input.history ? { historyCutoff: input.history.cutoff } : {}),
    streaks: kept.streaks, longInPi: kept.longInPi, repeatLeftOut: { epic: part('epic'), tag: part('tag') }, streakWhy: chain.length < 2 ? 'No earlier PI is known, so a carry-over cannot repeat yet.' : '',
    hours: figures.hours, utilization: figures.utilization, trendsBy: by, trends,
    releases, releasesWhy: input.settings.streams.length ? '' : 'No release-based streams chosen',
    releaseList: input.settings.streams.length ? piReleaseList(ownInputs, span, months) : [],
    ...(teamStreams.length ? { teamReleases } : {}),
    long: longRunning({ items: input.items, streamEpics: input.streamEpics, streams: input.settings.streams, settings: input.settings, span, spanWhy, today: input.today, moveOf: input.moveOf, leftOut }),
  }
}
