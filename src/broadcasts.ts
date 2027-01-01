// BRD-01…BRD-12 Broadcasts: short notices the Admin and the Tool Owner (broadcast.manage) show to the team for a set number
// of days — one shared file in the Git data repository, broadcasts.json next to the planning data, read by everyone with
// Git storage and saved queued and merged by broadcast (GIT-17). Each broadcast: a plain-text message (at most 300
// characters, never HTML), Info or Warning, a start day (UTC, NAV-51) and 1–30 days, an audience (no roles: everyone),
// who added it and when, and — after End now — the day it was ended and by whom. Display names only, never an e-mail.
// Shown (BRD-06): start ≤ today < the end (start + days, or the day it was ended). Dismissed per person in this browser.
// BRD-13…BRD-20: a broadcast can carry up to three links (a page of the app or an https:// web link) and be assigned to
// people by name (a task): it then pops up for them once per opening of the app, they cannot dismiss it, each marks it
// done (their own name and time in the file), and it is completed — no longer shown — once everyone assigned is done.
// BRD-38…BRD-42: a broadcast can repeat (weekly … yearly) from its start day until an optional last day; everything else
// works on one occurrence of it (occurrence), with a Dismiss and Done marks of its own.
// BRD-43: the app calls them Reminders; a reminder can carry a guide (steps with pictures, guideSteps.ts). The automatic
// reminders (Windchill exports CON-272, actuals ACT-57) are worked out by the app and not kept in this file.
// Pure apart from the cached copy and the dismissals in localStorage (both guarded): no DOM, Git or network.
import { cannotJoin, cannotMerge, mergeKeyed, type Merge } from './gitSaveQueue.ts'
import { roles, type Role } from './access.ts'
import { cleanSteps, stepPictures, type GuideStep } from './guideSteps.ts'

export const broadcastsFile = 'broadcasts.json'
export const broadcastsKind = 'broadcasts'
export const maxMessage = 300, maxDays = 30, defaultDays = 7, maxBroadcasts = 200, maxShown = 3, maxLinks = 3, maxLabel = 60, maxUrl = 500, maxPeople = 50
export type Severity = 'info' | 'warning'
// BRD-38: how often a broadcast can repeat: every so many days, or every so many months on the day of the start day.
export const repeats = { weekly: { label: 'Weekly', days: 7, months: 0 }, monthly: { label: 'Monthly', days: 0, months: 1 }, quarterly: { label: 'Quarterly', days: 0, months: 3 }, halfyearly: { label: 'Half-yearly', days: 0, months: 6 }, yearly: { label: 'Yearly', days: 0, months: 12 } } as const
export type Repeat = keyof typeof repeats
export const isRepeat = (value: unknown): value is Repeat => typeof value === 'string' && Object.hasOwn(repeats, value)
// BRD-38: an occurrence ends before the next one starts (the shortest month has 28 days).
export const maxDaysFor = (repeat?: Repeat) => repeat === 'weekly' ? 7 : repeat === 'monthly' ? 28 : maxDays
const maxDoneDays = 60
// BRD-13: a link — a page of the app by its id, or a web link (https:// only); label: the button's text.
export interface BroadcastLink { label: string; page?: string; url?: string }
// BRD-15, BRD-17: people — the display names it is assigned to (a task; empty or missing: by audience); done — per name
// assigned, when they marked it done. BRD-38, BRD-41: repeat — how often, until — no repeat starts after this day;
// doneOn — the done marks of a repeating task, per start day of the occurrence.
export interface Broadcast { message: string; severity: Severity; start: string; days: number; audience: Role[]; by: string; at: string; ended?: string; endedBy?: string; links?: BroadcastLink[]; guide?: GuideStep[]; people?: string[]; done?: Record<string, string>; repeat?: Repeat; until?: string; doneOn?: Record<string, Record<string, string>> }
export interface BroadcastsFile { schema: 1; kind: typeof broadcastsKind; broadcasts: Record<string, Broadcast> }
export const emptyBroadcasts = (): BroadcastsFile => ({ schema: 1, kind: broadcastsKind, broadcasts: {} })

const record = (value: unknown): Record<string, unknown> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
// BRD-03, BRD-10: the message as plain text — control characters and runs of white space become one space, cut to 300.
// eslint-disable-next-line no-control-regex
export const cleanMessage = (value: unknown) => typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f\s]+/g, ' ').trim().slice(0, maxMessage) : ''
const who = (value: unknown) => { const text = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, 120) : ''; return !text ? 'unknown' : text.includes('@') ? 'someone' : text }
const isDay = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value
const isoTime = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : new Date(0).toISOString()
const idPattern = /^[a-z0-9-]{1,40}$/
// BRD-21: a page of the menu by its key — a built-in page ("pireview"), an added page ("ondemand:<id>") or a Release
// Details / Other views entry ("release:<stream>", "view:<id>", "windchill:<id>", the keys of the menu's pins, MYD-36).
const pagePattern = /^[\w:.-]{1,80}$/
// BRD-21: a page a broadcast can link to — its key, its name and its menu group (Admin's list, the banner's labels).
export interface LinkPage { key: string; label: string; group: string }
// A display name as the app shows it: a trailing "<e-mail>" of an identity is not part of it.
const bare = (name: string) => name.replace(/\s*<[^>]*>\s*$/, '').replace(/\s+/g, ' ').trim()
const key = (name: string) => bare(name).toLowerCase()
// BRD-13: a web link is https:// only (no other scheme, no user name or password in it), at most 500 characters.
export function safeUrl(value: unknown): string {
  if (typeof value !== 'string') return ''
  const text = value.trim()
  if (!text || text.length > maxUrl) return ''
  try { const url = new URL(text); return url.protocol === 'https:' && !url.username && !url.password && url.hostname ? url.href : '' } catch { return '' }
}
const cleanLabel = (value: unknown) => typeof value === 'string' ? cleanMessage(value).slice(0, maxLabel) : ''
// The default label of a web link: its host.
export const hostOf = (url: string) => { try { return new URL(url).hostname } catch { return url } }
export function cleanLink(value: unknown): BroadcastLink | null {
  const entry = record(value)
  if (!entry) return null
  const label = cleanLabel(entry.label)
  if (typeof entry.page === 'string' && pagePattern.test(entry.page)) return { label: label || entry.page, page: entry.page }
  const url = safeUrl(entry.url)
  return url ? { label: label || hostOf(url), url } : null
}
// BRD-15: the people's display names — cleaned as "by" (an e-mail address is never kept), each once, at most 50.
export function cleanPeople(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>(), out: string[] = []
  for (const entry of value) { const name = typeof entry === 'string' ? bare(entry).slice(0, 120) : ''; if (!name || name.includes('@') || seen.has(key(name))) continue; seen.add(key(name)); out.push(name) }
  return out.slice(0, maxPeople)
}
export const addDays = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10)

// The strict reader: anything that is not the file is refused as a whole (the broadcasts in use stay); an entry that is
// not a valid broadcast is left out; texts are cleaned and cut.
export function parseBroadcasts(source: string): BroadcastsFile {
  let raw: unknown
  try { raw = JSON.parse(source) } catch { throw new Error(`${broadcastsFile} is not valid JSON.`) }
  const input = record(raw), list = record(input?.broadcasts)
  if (!input || input.schema !== 1 || input.kind !== broadcastsKind || !list) throw new Error(`${broadcastsFile} is not a reminders file (schema 1, kind “${broadcastsKind}”, broadcasts).`)
  if (Object.keys(list).length > maxBroadcasts) throw new Error(`${broadcastsFile} holds more than ${maxBroadcasts} reminders.`)
  const out: Record<string, Broadcast> = {}
  for (const [id, value] of Object.entries(list)) {
    const entry = record(value), message = cleanMessage(entry?.message), days = Number(entry?.days)
    if (!idPattern.test(id) || !entry || !message || !isDay(entry.start) || !Number.isInteger(days) || days < 1 || days > maxDays) continue
    const audience = Array.isArray(entry.audience) ? roles.filter((role) => (entry.audience as unknown[]).includes(role)) : []
    const links = Array.isArray(entry.links) ? entry.links.map(cleanLink).filter((link): link is BroadcastLink => link != null).slice(0, maxLinks) : []
    const people = cleanPeople(entry.people), guide = cleanSteps(entry.guide)
    // BRD-17: a done mark only for a person it is assigned to (by name, letter case ignored), with a valid time.
    const marks = (value: unknown) => { const done: Record<string, string> = {}; for (const [name, time] of Object.entries(record(value) ?? {})) { const person = people.find((entry) => key(entry) === key(name)); if (person && typeof time === 'string' && Number.isFinite(Date.parse(time))) done[person] = isoTime(time) } return done }
    // BRD-38: a repeat that is not known, too long for its interval or with a wrong last day is left out: shown once.
    const repeat = isRepeat(entry.repeat) && days <= maxDaysFor(entry.repeat) && (entry.until == null || (isDay(entry.until) && entry.until >= entry.start)) ? entry.repeat : undefined
    const done = repeat ? {} : marks(entry.done)
    const doneOn = repeat ? Object.fromEntries(Object.entries(record(entry.doneOn) ?? {}).filter(([day]) => isDay(day)).map(([day, value]) => [day, marks(value)] as const).filter(([, value]) => Object.keys(value).length).sort(([a], [b]) => a.localeCompare(b)).slice(-maxDoneDays)) : {}
    out[id] = { message, severity: entry.severity === 'warning' ? 'warning' : 'info', start: entry.start, days, audience, by: who(entry.by), at: isoTime(entry.at), ...(isDay(entry.ended) ? { ended: entry.ended, endedBy: who(entry.endedBy) } : {}), ...(links.length ? { links } : {}), ...(guide.length ? { guide } : {}), ...(people.length ? { people } : {}), ...(Object.keys(done).length ? { done } : {}), ...(repeat ? { repeat, ...(isDay(entry.until) ? { until: entry.until } : {}) } : {}), ...(Object.keys(doneOn).length ? { doneOn } : {}) }
  }
  return { schema: 1, kind: broadcastsKind, broadcasts: out }
}
export function serializeBroadcasts(file: BroadcastsFile): string {
  const broadcasts = Object.fromEntries(Object.keys(file.broadcasts).filter((id) => idPattern.test(id)).sort().map((id) => [id, file.broadcasts[id]]))
  const out = `${JSON.stringify({ schema: 1, kind: broadcastsKind, broadcasts }, null, 2)}\n`
  parseBroadcasts(out)
  return out
}
const safeParse = (text: string | null) => { if (!text) return null; try { return parseBroadcasts(text) } catch { return null } }
// GIT-17: two saves meanwhile — by broadcast: one only one save changed (added, ended, removed) takes that change; one both
// changed takes the later save's.
export const mergeBroadcastsText: Merge = (baseText, mineText, theirsText, mineLater) => {
  const base = safeParse(baseText), mine = safeParse(mineText), theirs = safeParse(theirsText)
  if (!mine || !theirs) return cannotMerge(mineText, theirsText)
  // A merge that is not a valid file (more than 200 broadcasts) is refused (GIT-73).
  // BRD-18: the done marks of a broadcast in both saves are kept together (two people marking it done at the same time).
  const merged = mergeKeyed(base?.broadcasts ?? null, mine.broadcasts, theirs.broadcasts, mineLater)
  for (const [id, entry] of Object.entries(merged)) {
    const done = { ...theirs.broadcasts[id]?.done, ...mine.broadcasts[id]?.done, ...entry.done }
    if (Object.keys(done).length) merged[id] = { ...entry, done }
    // BRD-41: the same for each occurrence of a repeating task.
    const ours = mine.broadcasts[id]?.doneOn, other = theirs.broadcasts[id]?.doneOn
    if (ours || other) merged[id] = { ...merged[id], doneOn: Object.fromEntries([...new Set([...Object.keys(other ?? {}), ...Object.keys(ours ?? {})])].map((day) => [day, { ...other?.[day], ...ours?.[day] }])) }
  }
  try { return serializeBroadcasts({ schema: 1, kind: broadcastsKind, broadcasts: merged }) } catch (failure) { return cannotJoin(failure) }
}

// BRD-38, BRD-39: the start day of the nth repeat (0: the start day itself). By month: the same day of the month, or the
// month's last day when it is shorter — always counted from the start day, so 31 Jan is 28 Feb, then 31 Mar.
export function repeatStart(start: string, repeat: Repeat, n: number): string {
  const { days, months } = repeats[repeat]
  if (days) return addDays(start, n * days)
  const [year, month, day] = start.split('-').map(Number), at = year * 12 + month - 1 + n * months
  const last = new Date(Date.UTC(Math.floor(at / 12), at % 12 + 1, 0)).getUTCDate()
  return new Date(Date.UTC(Math.floor(at / 12), at % 12, Math.min(day, last))).toISOString().slice(0, 10)
}
// Which repeat started last on or before the day (0 also before the first), and whether the nth one takes place.
function startedBy(start: string, repeat: Repeat, day: string): number {
  const { days, months } = repeats[repeat]
  const guess = days ? Math.floor((Date.parse(day) - Date.parse(start)) / 86400000 / days) : Math.floor(((Number(day.slice(0, 4)) - Number(start.slice(0, 4))) * 12 + Number(day.slice(5, 7)) - Number(start.slice(5, 7))) / months)
  return Math.max(0, repeatStart(start, repeat, Math.max(0, guess)) > day ? guess - 1 : guess)
}
type Series = Broadcast & { repeat: Repeat }
const takesPlace = (entry: Series, n: number) => { const start = repeatStart(entry.start, entry.repeat, n); return n === 0 || ((!entry.until || start <= entry.until) && (!entry.ended || start < entry.ended)) }
function lastStarted(entry: Series, day: string): number { let n = startedBy(entry.start, entry.repeat, day); while (n > 0 && !takesPlace(entry, n)) n = Math.min(n - 1, startedBy(entry.start, entry.repeat, [entry.until, entry.ended].filter((limit): limit is string => Boolean(limit)).sort()[0])); return n }
const occurrenceAt = (entry: Series, n: number): Broadcast => { const start = repeatStart(entry.start, entry.repeat, n), { done: _done, ...rest } = entry; return { ...rest, start, ...(entry.doneOn?.[start] ? { done: entry.doneOn[start] } : {}) } }
// BRD-39: the broadcast as it is on a day — for a repeating one the occurrence shown that day, else the next one, else
// the last one — as a broadcast of its own (its start day and its Done marks). One that does not repeat: itself.
export function occurrence(entry: Broadcast, today: string): Broadcast {
  if (!entry.repeat) return entry
  const series = entry as Series, n = lastStarted(series, today)
  return occurrenceAt(series, today >= endOf(occurrenceAt(series, n)) && takesPlace(series, n + 1) ? n + 1 : n)
}
// BRD-42: the start day of the occurrence after the one given by occurrence() ('' when there is none).
export function nextStart(entry: Broadcast, today: string): string {
  if (!entry.repeat) return ''
  const series = entry as Series, n = startedBy(entry.start, entry.repeat, occurrence(entry, today).start)
  return takesPlace(series, n + 1) ? repeatStart(entry.start, entry.repeat, n + 1) : ''
}
// BRD-40: what a dismissal is remembered by — one occurrence of a repeating broadcast, else the broadcast.
export const dismissId = (id: string, shown: Broadcast) => shown.repeat ? `${id}@${shown.start}` : id

// BRD-06: the first day it is no longer shown — start + days, or the day it was ended when that is earlier.
export const endOf = (entry: Broadcast) => { const end = addDays(entry.start, entry.days); return entry.ended && entry.ended < end ? entry.ended : end }
// BRD-15…BRD-19: a task is a broadcast assigned to people; it is completed once every one of them marked it done.
export const isTask = (entry: Broadcast) => Boolean(entry.people?.length)
export const doneBy = (entry: Broadcast, name: string) => Boolean(name.trim()) && Object.keys(entry.done ?? {}).some((person) => key(person) === key(name))
export const doneCount = (entry: Broadcast) => (entry.people ?? []).filter((person) => doneBy(entry, person)).length
export const isCompleted = (entry: Broadcast) => isTask(entry) && doneCount(entry) === entry.people!.length
export type BroadcastStatus = 'scheduled' | 'active' | 'completed' | 'ended'
export const statusOf = (entry: Broadcast, today: string): BroadcastStatus => today >= endOf(entry) ? 'ended' : isCompleted(entry) ? 'completed' : today < entry.start ? 'scheduled' : 'active'
// BRD-07, BRD-15: assigned to people — only those people (by display name, letter case ignored); else no roles is
// everyone, or one of the person's roles must be in it.
export const visibleTo = (entry: Broadcast, mine: readonly Role[], me = '') => isTask(entry) ? entry.people!.some((person) => Boolean(me.trim()) && key(person) === key(me)) : !entry.audience.length || entry.audience.some((role) => mine.includes(role))
// BRD-06…BRD-08, BRD-16: the broadcasts this person sees today, newest first (added last first) — a task until they
// marked it done (a task cannot be dismissed).
export function shownBroadcasts(file: BroadcastsFile, today: string, mine: readonly Role[], dismissed: readonly string[], me = ''): ({ id: string } & Broadcast)[] {
  return Object.entries(file.broadcasts).map(([id, entry]) => [id, occurrence(entry, today)] as const)
    .filter(([id, entry]) => statusOf(entry, today) === 'active' && visibleTo(entry, mine, me) && (isTask(entry) ? !doneBy(entry, me) : !dismissed.includes(dismissId(id, entry))))
    .map(([id, entry]) => ({ id, ...entry })).sort((a, b) => b.at.localeCompare(a.at) || b.start.localeCompare(a.start) || a.id.localeCompare(b.id))
}

// BRD-04: what is wrong with a new broadcast ('' when it can be added); start: a day from today on.
export function broadcastProblem(input: { message: string; days: number; start: string; repeat?: Repeat; until?: string; links?: readonly { page?: string; url?: string }[]; people?: readonly string[] }, today: string): string {
  const text = input.message.trim()
  if (!text) return 'Type the message.'
  // BRD-15: a person who cannot be kept (an e-mail address, no name) is refused — never a task turned into a broadcast for everyone.
  const people = input.people ?? [], kept = cleanPeople(people)
  const dropped = people.filter((name) => !kept.some((entry) => key(entry) === key(name)))
  if (dropped.length) return `Assign to people: ${dropped.join(', ')} has no display name (only an e-mail address); choose people by their name.`
  if (people.length > maxPeople) return `Assign to people: at most ${maxPeople}.`
  // BRD-13: each link a page, or a web link that starts with https://.
  for (const [index, link] of (input.links ?? []).entries()) if (!link.page && !safeUrl(link.url)) return `Link ${index + 1}: choose a page, or type a web link that starts with https:// (at most ${maxUrl} characters).`
  if ((input.links ?? []).length > maxLinks) return `At most ${maxLinks} links.`
  if (text.length > maxMessage) return `The message is ${text.length} characters: keep it to ${maxMessage}.`
  if (!Number.isInteger(input.days) || input.days < 1 || input.days > maxDays) return `Number of days: a whole number from 1 to ${maxDays}.`
  if (!isDay(input.start)) return 'Choose the start date.'
  if (input.start < today) return 'The start date is in the past: choose today or a later day.'
  // BRD-38: shorter than the time to the next repeat; the last day not before the first.
  if (input.repeat && input.days > maxDaysFor(input.repeat)) return `Number of days: at most ${maxDaysFor(input.repeat)} for a ${repeats[input.repeat].label.toLowerCase()} reminder, so it ends before it starts again.`
  if (input.repeat && input.until && !isDay(input.until)) return 'Choose a valid Repeat until date, or leave it empty.'
  if (input.repeat && input.until && input.until < input.start) return 'Repeat until is before the start date.'
  return ''
}
export const newBroadcastId = (now: Date, random = Math.random()) => `b-${now.getTime().toString(36)}-${Math.floor(random * 1e6).toString(36)}`
export interface BroadcastInput { message: string; severity: Severity; start: string; days: number; audience: readonly Role[]; links?: readonly BroadcastLink[]; guide?: readonly GuideStep[]; people?: readonly string[]; repeat?: Repeat; until?: string }
export function addBroadcast(file: BroadcastsFile, id: string, input: BroadcastInput, by: string, at: string): BroadcastsFile {
  const links = (input.links ?? []).map(cleanLink).filter((link): link is BroadcastLink => link != null).slice(0, maxLinks), people = cleanPeople(input.people ?? []), guide = cleanSteps(input.guide)
  return { ...file, broadcasts: { ...file.broadcasts, [id]: { message: cleanMessage(input.message), severity: input.severity, start: input.start, days: input.days, audience: people.length ? [] : roles.filter((role) => input.audience.includes(role)), by: who(by), at: isoTime(at), ...(links.length ? { links } : {}), ...(guide.length ? { guide } : {}), ...(people.length ? { people } : {}), ...(input.repeat ? { repeat: input.repeat, ...(input.until ? { until: input.until } : {}) } : {}) } } }
}
// BRD-05: End now — not shown from today on; the entry stays (listed as ended). Remove takes it out of the file (Git keeps it).
export const endBroadcast = (file: BroadcastsFile, id: string, today: string, by: string): BroadcastsFile => file.broadcasts[id] ? { ...file, broadcasts: { ...file.broadcasts, [id]: { ...file.broadcasts[id], ended: today, endedBy: who(by) } } } : file
// BRD-17: the person marks a task done — their own name (as it is assigned) and the time; nothing for anyone else.
// BRD-41: of a repeating task, the occurrence that started last — never one still to come.
export function markDone(file: BroadcastsFile, id: string, me: string, at: string): BroadcastsFile {
  const entry = file.broadcasts[id], person = entry?.people?.find((name) => key(name) === key(me))
  if (entry?.repeat && person) {
    const day = repeatStart(entry.start, entry.repeat, lastStarted(entry as Series, isoTime(at).slice(0, 10)))
    return { ...file, broadcasts: { ...file.broadcasts, [id]: { ...entry, doneOn: { ...entry.doneOn, [day]: { ...entry.doneOn?.[day], [person]: isoTime(at) } } } } }
  }
  return entry && person ? { ...file, broadcasts: { ...file.broadcasts, [id]: { ...entry, done: { ...entry.done, [person]: isoTime(at) } } } } : file
}
// BRD-43: the pictures the guides of the reminders name.
export const broadcastPictures = (file: BroadcastsFile) => stepPictures(Object.values(file.broadcasts).map((entry) => entry.guide))
export const removeBroadcast = (file: BroadcastsFile, id: string): BroadcastsFile => { const { [id]: _gone, ...rest } = file.broadcasts; return { ...file, broadcasts: rest } }

// BRD-08: the broadcasts a person dismissed, per person (their e-mail, lower case) in this browser; kept only while the
// broadcast is in the file, so the list does not grow.
const dismissedKey = 'demand-planning-broadcasts-dismissed-v1'
function readAll(): Record<string, string[]> { try { const value = record(JSON.parse(localStorage.getItem(dismissedKey) ?? '{}')); return (value ?? {}) as Record<string, string[]> } catch { return {} } }
export function dismissedFor(person: string): string[] { const list = readAll()[person.trim().toLowerCase()]; return Array.isArray(list) ? list.filter((id) => typeof id === 'string') : [] }
export function dismissFor(person: string, id: string, known: readonly string[]) {
  const all = readAll(), key = person.trim().toLowerCase()
  all[key] = [...new Set([...dismissedFor(person), id])].filter((entry) => known.includes(entry))
  try { localStorage.setItem(dismissedKey, JSON.stringify(all)) } catch { /* this visit only */ }
  return all[key]
}

// BRD-09: the last good file read, kept in this browser (the banner shows at the next start before Git answers), and the
// one copy every part of the app reads (the banner, Admin → Broadcasts).
const cacheKey = 'demand-planning-broadcasts-v1'
function cached(): BroadcastsFile { try { const text = localStorage.getItem(cacheKey); return text ? parseBroadcasts(text) : emptyBroadcasts() } catch { return emptyBroadcasts() } }
let current: BroadcastsFile | null = null
const listeners = new Set<() => void>()
export const broadcastsNow = () => current ??= cached()
export function setBroadcasts(file: BroadcastsFile) {
  current = file
  try { localStorage.setItem(cacheKey, serializeBroadcasts(file)) } catch { /* this visit only */ }
  for (const listener of listeners) listener()
}
export const subscribeBroadcasts = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
