// BKL-55…BKL-57 Hours per User Story (product owner, 1–2 Dec 2026): on a Feature switched to it, a person's month Time
// Writing Task is made under the User Story they work on ("<Month YYYY> | <Story title>") instead of under the Feature's
// Time Writing story, so the hours are tracked per story. Which Features are switched on is one shared file in the Git
// data repository, story-hours.json next to the planning data: chosen when the Feature is created (the New Feature form)
// and changed later in Admin → Feature setup → Hours per User Story by the holders of "Edit the shared Feature
// setup" (by default Tool Owner, Admin and Scrum Master). Read strictly, written sorted, saved queued and merged by Feature
// (GIT-17). Only Feature IDs, on/off, a display name and a time are kept: never an e-mail address, a token or a PAT.
// Pure: no DOM, Git or network.
import { mergeKeyed, type Merge } from './gitSaveQueue.ts'

export const storyHoursFile = 'story-hours.json'
export const storyHoursKind = 'story-hours'
export const maxStoryHoursFeatures = 5000
// One Feature's entry: on (switched on), who changed it last (a display name; an e-mail is written as "someone") and when.
export interface StoryHoursEntry { on: boolean; by: string; at: string }
// BKL-62: `epics` (optional, schema 1 kept) switches every open Feature of an open Epic on; a Feature's own entry wins.
export interface StoryHoursFile { schema: 1; kind: typeof storyHoursKind; features: Record<string, StoryHoursEntry>; epics?: Record<string, StoryHoursEntry> }
export const emptyStoryHours = (): StoryHoursFile => ({ schema: 1, kind: storyHoursKind, features: {} })

const record = (value: unknown): Record<string, unknown> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
const clean = (value: unknown, max: number) => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : ''
const who = (value: unknown) => { const text = clean(value, 120); return !text ? 'unknown' : text.includes('@') ? 'someone' : text }
const isoTime = (value: unknown) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : new Date(0).toISOString()
const featureKey = /^[1-9]\d{0,9}$/

// The strict reader: anything that is not the file is refused as a whole with the reason (the setting in use stays as it
// was); a key that is not a Feature ID is left out; the texts are cleaned.
export function parseStoryHours(source: string): StoryHoursFile {
  let raw: unknown
  try { raw = JSON.parse(source) } catch { throw new Error(`${storyHoursFile} is not valid JSON.`) }
  const input = record(raw), features = record(input?.features)
  if (!input || input.schema !== 1 || input.kind !== storyHoursKind || !features) throw new Error(`${storyHoursFile} is not an hours-per-story file (schema 1, kind “${storyHoursKind}”, features).`)
  const out = entries(features)
  if (Object.keys(out).length > maxStoryHoursFeatures) throw new Error(`${storyHoursFile} holds more than ${maxStoryHoursFeatures} Features.`)
  const epics = entries(record(input.epics) ?? {})
  if (Object.keys(epics).length > maxStoryHoursFeatures) throw new Error(`${storyHoursFile} holds more than ${maxStoryHoursFeatures} Epics.`)
  return Object.keys(epics).length ? { schema: 1, kind: storyHoursKind, features: out, epics } : { schema: 1, kind: storyHoursKind, features: out }
}
function entries(input: Record<string, unknown>): Record<string, StoryHoursEntry> {
  const out: Record<string, StoryHoursEntry> = {}
  for (const [id, value] of Object.entries(input)) {
    const entry = record(value)
    if (!featureKey.test(id) || !entry || typeof entry.on !== 'boolean') continue
    out[id] = { on: entry.on, by: who(entry.by), at: isoTime(entry.at) }
  }
  return out
}
const sorted = (input: Record<string, StoryHoursEntry>) => Object.fromEntries(Object.keys(input).filter((id) => featureKey.test(id)).sort((a, b) => Number(a) - Number(b)).map((id) => { const { on, by, at } = input[id]; return [id, { at, by: who(by), on }] }))
export function serializeStoryHours(file: StoryHoursFile): string {
  const epics = sorted(file.epics ?? {})
  // A file without Epics is written as before (BKL-55), so an older version reads and keeps it.
  const out = `${JSON.stringify({ schema: 1, kind: storyHoursKind, features: sorted(file.features), ...(Object.keys(epics).length ? { epics } : {}) }, null, 2)}\n`
  parseStoryHours(out)
  return out
}
const safeParse = (text: string | null) => { if (!text) return null; try { return parseStoryHours(text) } catch { return null } }
// GIT-17: two saves meanwhile — by Feature: a Feature only one save changed takes that change; one both changed takes the
// later save's. A merge that is not a valid file keeps the later save.
export const mergeStoryHoursText: Merge = (baseText, mineText, theirsText, mineLater) => {
  const base = safeParse(baseText), mine = safeParse(mineText), theirs = safeParse(theirsText)
  if (!mine || !theirs) return mineText
  const merged = mergeKeyed(base?.features ?? null, mine.features, theirs.features, mineLater)
  const epics = mergeKeyed(base?.epics ?? (base ? {} : null), mine.epics ?? {}, theirs.epics ?? {}, mineLater)
  try { return serializeStoryHours({ schema: 1, kind: storyHoursKind, features: merged, epics }) } catch { return mineLater ? mineText : theirsText }
}

// BKL-55: whether a Feature tracks hours per User Story (a Feature not in the file does not).
export const tracksStoryHours = (file: StoryHoursFile | null | undefined, featureId: number | undefined) => featureId != null && file?.features[String(featureId)]?.on === true
// BKL-62: closed, done or removed Features and Epics never track hours per User Story (product owner, 5 Dec 2026).
export const isClosedForStoryHours = (state: string | undefined) => ['closed', 'done', 'removed'].includes((state ?? '').trim().toLowerCase())
// BKL-62: whether a Feature tracks hours per User Story — not when it or its Epic is closed; its own entry (on or off)
// when it has one; else its Epic's.
export function storyHoursOn(file: StoryHoursFile | null | undefined, feature: { id: number; state: string } | undefined, epic?: { id: number; state: string }): boolean {
  if (!feature || !file || isClosedForStoryHours(feature.state) || (epic && isClosedForStoryHours(epic.state))) return false
  const own = file.features[String(feature.id)]
  if (own) return own.on
  return Boolean(epic && file.epics?.[String(epic.id)]?.on)
}
// BKL-57: switch Features on or off; who (a display name) and when are written with each change. A Feature switched off
// stays in the file (on: false) so the history of the choice is kept.
export function setStoryHours(file: StoryHoursFile, ids: readonly number[], on: boolean, by: string, at: string, kind: 'features' | 'epics' = 'features'): StoryHoursFile {
  const changed = { ...(kind === 'epics' ? file.epics ?? {} : file.features) }
  for (const id of ids) if (Number.isSafeInteger(id) && id > 0) changed[String(id)] = { on, by: who(by), at: isoTime(at) }
  return { ...file, [kind]: changed }
}
export const storyHoursFeatureIds = (file: StoryHoursFile | null | undefined) => Object.entries(file?.features ?? {}).filter(([, entry]) => entry.on).map(([id]) => Number(id)).sort((a, b) => a - b)

// BKL-57, BKL-62: Admin → Feature setup → Hours per User Story — one row per open Feature (or open Epic) of the fetched
// work and per one switched on in the file that is not fetched; closed, done and removed ones left out; switched-on
// first, then by ID. A Feature on through its Epic reads `from: 'epic'` (its own entry: 'own').
type Work = { id: number; workItemType: string; title: string; state: string; parentId?: number }
export interface StoryHoursRow { id: number; title: string; state: string; on: boolean; by: string; at: string; fetched: boolean; from: 'own' | 'epic' | ''; epic?: string }
export function epicAbove(items: readonly Work[], item: Work): Work | undefined {
  const byId = new Map(items.map((entry) => [entry.id, entry])); const seen = new Set<number>()
  for (let up = item.parentId == null ? undefined : byId.get(item.parentId); up && !seen.has(up.id); up = up.parentId == null ? undefined : byId.get(up.parentId)) { if (up.workItemType === 'Epic') return up; seen.add(up.id) }
  return undefined
}
export function storyHoursRows(items: readonly Work[], file: StoryHoursFile | null | undefined, kind: 'features' | 'epics' = 'features'): StoryHoursRow[] {
  const type = kind === 'epics' ? 'Epic' : 'Feature', saved = (kind === 'epics' ? file?.epics : file?.features) ?? {}
  const rows = new Map<number, StoryHoursRow>()
  for (const item of items) {
    if (item.workItemType !== type || isClosedForStoryHours(item.state)) continue
    const entry = saved[String(item.id)], epic = kind === 'features' ? epicAbove(items, item) : undefined
    const on = kind === 'epics' ? entry?.on === true : storyHoursOn(file, item, epic)
    rows.set(item.id, { id: item.id, title: item.title, state: item.state, on, by: entry?.by ?? '', at: entry?.at ?? '', fetched: true, from: !on ? '' : entry ? 'own' : 'epic', epic: epic ? `#${epic.id} ${epic.title}` : undefined })
  }
  const known = new Set(items.map((item) => item.id))
  for (const [key, entry] of Object.entries(saved)) { const id = Number(key); if (!known.has(id) && entry.on) rows.set(id, { id, title: '', state: '', on: true, by: entry.by, at: entry.at, fetched: false, from: 'own' }) }
  return [...rows.values()].sort((a, b) => Number(b.on) - Number(a.on) || a.id - b.id)
}
// Why the setting cannot be changed here (empty: it can).
export function storyHoursBlock(input: { connected: boolean; readOnly: boolean; isSample: boolean; canEdit: boolean }): string {
  if (input.isSample) return 'Synthetic sample data is loaded: the setting is not saved to Git.'
  if (!input.connected) return 'Connect Git storage (My settings → Servers and PATs) to change it.'
  if (input.readOnly) return 'Your Git storage token can only read: ask for one that can write to change it.'
  if (!input.canEdit) return 'Changed by the roles allowed “Edit the shared Feature setup” (by default Tool Owner, Admin and Scrum Master).'
  return ''
}

// The display name of the person changing it (from the fetched work; never their e-mail address).
export function nameOf(items: readonly { assignedTo?: string; assignedToEmail?: string }[], email: string) {
  const who = email.trim().toLowerCase()
  const found = who ? items.find((item) => item.assignedToEmail === who && item.assignedTo) : undefined
  return found ? found.assignedTo!.replace(/\s*<[^>]*>\s*$/, '').trim() : 'someone'
}
