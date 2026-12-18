// BRD-01…BRD-12 Broadcasts: short notices the Admin and the Tool Owner (broadcast.manage) show to the team for a set number
// of days — one shared file in the Git data repository, broadcasts.json next to the planning data, read by everyone with
// Git storage and saved queued and merged by broadcast (GIT-17). Each broadcast: a plain-text message (at most 300
// characters, never HTML), Info or Warning, a start day (UTC, NAV-51) and 1–30 days, an audience (no roles: everyone),
// who added it and when, and — after End now — the day it was ended and by whom. Display names only, never an e-mail.
// Shown (BRD-06): start ≤ today < the end (start + days, or the day it was ended). Dismissed per person in this browser.
// Pure apart from the cached copy and the dismissals in localStorage (both guarded): no DOM, Git or network.
import { mergeKeyed, type Merge } from './gitSaveQueue.ts'
import { roles, type Role } from './access.ts'

export const broadcastsFile = 'broadcasts.json'
export const broadcastsKind = 'broadcasts'
export const maxMessage = 300, maxDays = 30, defaultDays = 7, maxBroadcasts = 200, maxShown = 3
export type Severity = 'info' | 'warning'
export interface Broadcast { message: string; severity: Severity; start: string; days: number; audience: Role[]; by: string; at: string; ended?: string; endedBy?: string }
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
export const addDays = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10)

// The strict reader: anything that is not the file is refused as a whole (the broadcasts in use stay); an entry that is
// not a valid broadcast is left out; texts are cleaned and cut.
export function parseBroadcasts(source: string): BroadcastsFile {
  let raw: unknown
  try { raw = JSON.parse(source) } catch { throw new Error(`${broadcastsFile} is not valid JSON.`) }
  const input = record(raw), list = record(input?.broadcasts)
  if (!input || input.schema !== 1 || input.kind !== broadcastsKind || !list) throw new Error(`${broadcastsFile} is not a broadcasts file (schema 1, kind “${broadcastsKind}”, broadcasts).`)
  if (Object.keys(list).length > maxBroadcasts) throw new Error(`${broadcastsFile} holds more than ${maxBroadcasts} broadcasts.`)
  const out: Record<string, Broadcast> = {}
  for (const [id, value] of Object.entries(list)) {
    const entry = record(value), message = cleanMessage(entry?.message), days = Number(entry?.days)
    if (!idPattern.test(id) || !entry || !message || !isDay(entry.start) || !Number.isInteger(days) || days < 1 || days > maxDays) continue
    const audience = Array.isArray(entry.audience) ? roles.filter((role) => (entry.audience as unknown[]).includes(role)) : []
    out[id] = { message, severity: entry.severity === 'warning' ? 'warning' : 'info', start: entry.start, days, audience, by: who(entry.by), at: isoTime(entry.at), ...(isDay(entry.ended) ? { ended: entry.ended, endedBy: who(entry.endedBy) } : {}) }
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
  if (!mine || !theirs) return mineText
  // A merge that is not a valid file (more than 200 broadcasts) keeps the later save.
  try { return serializeBroadcasts({ schema: 1, kind: broadcastsKind, broadcasts: mergeKeyed(base?.broadcasts ?? null, mine.broadcasts, theirs.broadcasts, mineLater) }) } catch { return mineLater ? mineText : theirsText }
}

// BRD-06: the first day it is no longer shown — start + days, or the day it was ended when that is earlier.
export const endOf = (entry: Broadcast) => { const end = addDays(entry.start, entry.days); return entry.ended && entry.ended < end ? entry.ended : end }
export type BroadcastStatus = 'scheduled' | 'active' | 'ended'
export const statusOf = (entry: Broadcast, today: string): BroadcastStatus => today >= endOf(entry) ? 'ended' : today < entry.start ? 'scheduled' : 'active'
// BRD-07: no roles is everyone; else one of the person's roles must be in it.
export const visibleTo = (entry: Broadcast, mine: readonly Role[]) => !entry.audience.length || entry.audience.some((role) => mine.includes(role))
// BRD-06…BRD-08: the broadcasts this person sees today, newest first (added last first).
export function shownBroadcasts(file: BroadcastsFile, today: string, mine: readonly Role[], dismissed: readonly string[]): ({ id: string } & Broadcast)[] {
  return Object.entries(file.broadcasts).filter(([id, entry]) => statusOf(entry, today) === 'active' && visibleTo(entry, mine) && !dismissed.includes(id))
    .map(([id, entry]) => ({ id, ...entry })).sort((a, b) => b.at.localeCompare(a.at) || b.start.localeCompare(a.start) || a.id.localeCompare(b.id))
}

// BRD-04: what is wrong with a new broadcast ('' when it can be added); start: a day from today on.
export function broadcastProblem(input: { message: string; days: number; start: string }, today: string): string {
  const text = input.message.trim()
  if (!text) return 'Type the message.'
  if (text.length > maxMessage) return `The message is ${text.length} characters: keep it to ${maxMessage}.`
  if (!Number.isInteger(input.days) || input.days < 1 || input.days > maxDays) return `Number of days: a whole number from 1 to ${maxDays}.`
  if (!isDay(input.start)) return 'Choose the start date.'
  if (input.start < today) return 'The start date is in the past: choose today or a later day.'
  return ''
}
export const newBroadcastId = (now: Date, random = Math.random()) => `b-${now.getTime().toString(36)}-${Math.floor(random * 1e6).toString(36)}`
export function addBroadcast(file: BroadcastsFile, id: string, input: { message: string; severity: Severity; start: string; days: number; audience: readonly Role[] }, by: string, at: string): BroadcastsFile {
  return { ...file, broadcasts: { ...file.broadcasts, [id]: { message: cleanMessage(input.message), severity: input.severity, start: input.start, days: input.days, audience: roles.filter((role) => input.audience.includes(role)), by: who(by), at: isoTime(at) } } }
}
// BRD-05: End now — not shown from today on; the entry stays (listed as ended). Remove takes it out of the file (Git keeps it).
export const endBroadcast = (file: BroadcastsFile, id: string, today: string, by: string): BroadcastsFile => file.broadcasts[id] ? { ...file, broadcasts: { ...file.broadcasts, [id]: { ...file.broadcasts[id], ended: today, endedBy: who(by) } } } : file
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
