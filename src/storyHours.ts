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
export interface StoryHoursFile { schema: 1; kind: typeof storyHoursKind; features: Record<string, StoryHoursEntry> }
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
  const out: Record<string, StoryHoursEntry> = {}
  for (const [id, value] of Object.entries(features)) {
    const entry = record(value)
    if (!featureKey.test(id) || !entry || typeof entry.on !== 'boolean') continue
    out[id] = { on: entry.on, by: who(entry.by), at: isoTime(entry.at) }
  }
  if (Object.keys(out).length > maxStoryHoursFeatures) throw new Error(`${storyHoursFile} holds more than ${maxStoryHoursFeatures} Features.`)
  return { schema: 1, kind: storyHoursKind, features: out }
}
export function serializeStoryHours(file: StoryHoursFile): string {
  const ids = Object.keys(file.features).filter((id) => featureKey.test(id)).sort((a, b) => Number(a) - Number(b))
  const features = Object.fromEntries(ids.map((id) => { const { on, by, at } = file.features[id]; return [id, { at, by: who(by), on }] }))
  const out = `${JSON.stringify({ schema: 1, kind: storyHoursKind, features }, null, 2)}\n`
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
  try { return serializeStoryHours({ schema: 1, kind: storyHoursKind, features: merged }) } catch { return mineLater ? mineText : theirsText }
}

// BKL-55: whether a Feature tracks hours per User Story (a Feature not in the file does not).
export const tracksStoryHours = (file: StoryHoursFile | null | undefined, featureId: number | undefined) => featureId != null && file?.features[String(featureId)]?.on === true
// BKL-57: switch Features on or off; who (a display name) and when are written with each change. A Feature switched off
// stays in the file (on: false) so the history of the choice is kept.
export function setStoryHours(file: StoryHoursFile, ids: readonly number[], on: boolean, by: string, at: string): StoryHoursFile {
  const features = { ...file.features }
  for (const id of ids) if (Number.isSafeInteger(id) && id > 0) features[String(id)] = { on, by: who(by), at: isoTime(at) }
  return { ...file, features }
}
export const storyHoursFeatureIds = (file: StoryHoursFile | null | undefined) => Object.entries(file?.features ?? {}).filter(([, entry]) => entry.on).map(([id]) => Number(id)).sort((a, b) => a - b)

// BKL-57: Admin → Feature setup → Hours per User Story — one row per Feature of the fetched work (not removed) and
// per Feature in the file that is not fetched; switched-on first, then by ID.
export interface StoryHoursRow { id: number; title: string; state: string; on: boolean; by: string; at: string; fetched: boolean }
export function storyHoursRows(items: readonly { id: number; workItemType: string; title: string; state: string }[], file: StoryHoursFile | null | undefined): StoryHoursRow[] {
  const rows = new Map<number, StoryHoursRow>()
  for (const item of items) if (item.workItemType === 'Feature' && item.state.toLowerCase() !== 'removed') { const entry = file?.features[String(item.id)]; rows.set(item.id, { id: item.id, title: item.title, state: item.state, on: entry?.on === true, by: entry?.by ?? '', at: entry?.at ?? '', fetched: true }) }
  for (const [key, entry] of Object.entries(file?.features ?? {})) { const id = Number(key); if (!rows.has(id) && entry.on) rows.set(id, { id, title: '', state: '', on: true, by: entry.by, at: entry.at, fetched: false }) }
  return [...rows.values()].sort((a, b) => Number(b.on) - Number(a.on) || a.id - b.id)
}
// Why the setting cannot be changed here (empty: it can).
export function storyHoursBlock(input: { connected: boolean; readOnly: boolean; isSample: boolean; canEdit: boolean }): string {
  if (input.isSample) return 'Synthetic sample data is loaded: the setting is not saved to Git.'
  if (!input.connected) return 'Connect Git storage (Admin → Data & history → Git storage) to change it.'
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
