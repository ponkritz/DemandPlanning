import { actions, areas, cellOf, isEmail, normalEmail, rightsFor, roles, type AccessPolicy, type Permission } from './access.ts'
import { defaultCapacityRoles, type CapacityRoles, type CapacitySettings, type ResourceProfile } from './capacity.ts'

// PAL-01…PAL-12: the People and access change log. Every change saved in Admin → People & access (and Same person as…
// on Team Capacity) is recorded as entries — who, when, what, old → new — in one file per year in the Git data
// repository, next to the planning data: `people-access-log/<YYYY>.json`, continued in `<YYYY>-2.json`, `-3` … when a
// file would pass 900 KB (OI-26, closed by the product owner's rule: a full file never blocks a save). The entries are
// written in the same commit as the change (peopleSave.ts); nothing is ever removed or changed once written. This module
// is pure: the file format, reading and validating, the union by id, where new entries go, the diffs that make entries
// (shared by live saves and the fill from Git history, PAL-11) and what the History and the Change log show.

export const logFolderName = 'people-access-log'
export const backfillFileName = 'backfill.json'
export const logKinds = ['right', 'default-role', 'member', 'tool-owner', 'access-manager', 'roles-file', 'person', 'default-joined', 'capacity-roles'] as const
export type LogKind = typeof logKinds[number]
// PAL-02: the required fields, then the optional ones. Nothing else is written: never a token or anything of the
// GitHub account but the author name of a commit read from the history (PAL-11).
export interface LogEntry { id: string; at: string; by: string; kind: LogKind; target: string; field: string; old: string; new: string; email?: string; byName?: string; save?: string; source?: 'git-history'; commit?: string }
// A change before it is an entry (no id, time or saver yet).
export type LogChange = Pick<LogEntry, 'kind' | 'target' | 'field' | 'old' | 'new'> & { email?: string }

export const maxText = 500
// PAL-05, OI-26: a log file is never written above this size; the entries go on in the next part of the year.
export const maxLogBytes = 900_000
const idPattern = /^[A-Za-z0-9._:-]{1,100}$/
const atPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/
const shaPattern = /^[0-9a-f]{40}$/
export const cut = (value: unknown) => String(value ?? '').slice(0, maxText)
export const logStamp = (date: Date = new Date()) => `${date.toISOString().slice(0, 19)}Z`

// The folder of the log: next to the planning data file (and access.json), like every sibling file.
export function logFolderOf(planningPath: string) {
  const folder = planningPath.includes('/') ? planningPath.slice(0, planningPath.lastIndexOf('/')) : ''
  return folder ? `${folder}/${logFolderName}` : logFolderName
}
export const logFileName = (year: number, part = 1) => part <= 1 ? `${year}.json` : `${year}-${part}.json`
// PAL-05: only `<YYYY>.json` and `<YYYY>-<n>.json` are log files (n ≥ 2); backfill.json and anything else are not.
export function logFileOf(name: string): { year: number; part: number } | null {
  const found = /^(\d{4})(?:-([2-9]|[1-9]\d{1,3}))?\.json$/.exec(name)
  return found ? { year: Number(found[1]), part: found[2] ? Number(found[2]) : 1 } : null
}
export const yearOf = (at: string) => Number(at.slice(0, 4))

// PAL-05: one entry as read — null without a valid id, time or kind; every text cut to 500 characters.
export function cleanEntry(raw: unknown): LogEntry | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const input = raw as Record<string, unknown>
  if (typeof input.id !== 'string' || !idPattern.test(input.id) || typeof input.at !== 'string' || !atPattern.test(input.at) || Number.isNaN(Date.parse(input.at)) || !logKinds.includes(input.kind as LogKind)) return null
  const entry: LogEntry = { id: input.id, at: input.at, by: cut(input.by) || 'unknown', kind: input.kind as LogKind, target: cut(input.target), field: cut(input.field), old: cut(input.old), new: cut(input.new) }
  if (typeof input.email === 'string' && isEmail(input.email)) entry.email = normalEmail(input.email).slice(0, 200)
  if (typeof input.byName === 'string' && input.byName.trim()) entry.byName = cut(input.byName)
  if (typeof input.save === 'string' && idPattern.test(input.save)) entry.save = input.save
  if (input.source === 'git-history') entry.source = 'git-history'
  if (typeof input.commit === 'string' && shaPattern.test(input.commit)) entry.commit = input.commit
  return entry
}

// A log file: throws when the text is not a log (schema 1, kind people-access-log, entries); the entries that are not
// valid are dropped (and counted).
export function parseLog(text: string): { year: number; entries: LogEntry[]; dropped: number } {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { throw new Error('is not valid JSON') }
  const input = raw as { schema?: unknown; kind?: unknown; year?: unknown; entries?: unknown } | null
  if (!input || typeof input !== 'object' || input.schema !== 1 || input.kind !== 'people-access-log' || !Array.isArray(input.entries)) throw new Error('is not a People and access log (schema 1)')
  const entries = input.entries.map(cleanEntry).filter((entry): entry is LogEntry => Boolean(entry))
  return { year: Number(input.year) || 0, entries, dropped: input.entries.length - entries.length }
}

// The entries of a file in their order (time, then id), one per line, so a Git diff shows each new entry as one line.
const order = (a: LogEntry, b: LogEntry) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id)
const entryLine = (entry: LogEntry) => JSON.stringify(entry)
export function serializeLog(year: number, entries: LogEntry[]): string {
  const sorted = [...entries].sort(order)
  return `{\n  "schema": 1,\n  "kind": "people-access-log",\n  "year": ${year},\n  "entries": [${sorted.length ? `\n${sorted.map((entry) => `    ${entryLine(entry)}`).join(',\n')}\n  ` : ''}]\n}\n`
}
const bytes = (text: string) => new TextEncoder().encode(text).length

// PAL-05: two saves at the same time keep the entries of both — the union by id (an id kept once, the first copy:
// an entry is never changed), sorted by time and id.
export function mergeEntries(...lists: LogEntry[][]): LogEntry[] {
  const byId = new Map<string, LogEntry>()
  for (const list of lists) for (const entry of list) if (!byId.has(entry.id)) byId.set(entry.id, entry)
  return [...byId.values()].sort(order)
}

// A log file as found in the folder: its name, and its entries when it is a log (else why not — it is then never
// written over, PAL-05).
export interface LogFileRead { name: string; entries?: LogEntry[]; problem?: string }

// PAL-02, PAL-05, OI-26: where new entries go — each in the last part of its year while that part stays within
// 900 KB, else in the next part (`<YYYY>-2.json` …), split over as many parts as needed: a save is never refused for a
// full file. An entry whose id is in any file already is not written again; a file that is not a log is never written
// over (the next part number is used). Returns the files to write (name → text) and the entries placed.
export function placeEntries(files: LogFileRead[], fresh: LogEntry[], limit = maxLogBytes): { files: Record<string, string>; placed: LogEntry[] } {
  const known = new Set(files.flatMap((file) => (file.entries ?? []).map((entry) => entry.id)))
  const todo = mergeEntries(fresh.filter((entry) => !known.has(entry.id)))
  const out: Record<string, string> = {}
  for (const year of [...new Set(todo.map((entry) => yearOf(entry.at)))].sort()) {
    const ofYear = files.flatMap((file) => { const place = logFileOf(file.name); return place && place.year === year ? [{ ...file, part: place.part }] : [] }).sort((a, b) => a.part - b.part)
    let rest = todo.filter((entry) => yearOf(entry.at) === year)
    const last = ofYear[ofYear.length - 1]
    let part = last ? last.part : 1
    let current: LogEntry[] = last?.entries ?? []
    if (last && !last.entries) { part = last.part + 1; current = [] }
    while (rest.length) {
      // As many as fit in this part (at least one in an empty part, so a single large entry still goes somewhere).
      let base = bytes(serializeLog(year, current))
      const taken: LogEntry[] = []
      for (const entry of rest) {
        const size = bytes(entryLine(entry)) + 6
        if (base + size > limit && (taken.length || current.length)) break
        taken.push(entry); base += size
      }
      if (taken.length) out[logFileName(year, part)] = serializeLog(year, mergeEntries(current, taken))
      rest = rest.slice(taken.length)
      if (rest.length) { part += 1; current = [] }
    }
  }
  return { files: out, placed: todo }
}

// ---- Diffs: the changes of one save (PAL-01), also used for the versions read from Git history (PAL-11) -------------
// The profile fields that are logged. `listed` (where the person came from) and `email` (an address saved before
// v7.0.0) are bookkeeping, not changes a manager makes, and are left out on purpose (tests/people-log.test.mjs keeps
// this list complete: a new profile field must be added here or to unloggedProfileFields).
export const loggedProfileFields = ['region', 'role', 'peopleManager', 'reportsTo', 'joinedOn', 'leftOn', 'removed'] as const
export const unloggedProfileFields = ['sample', 'listed', 'email'] as const
type LoggedField = typeof loggedProfileFields[number]
const profileValue = (profile: ResourceProfile | undefined, field: LoggedField) => { const value = profile?.[field]; return typeof value === 'boolean' ? (value ? 'yes' : '') : cut(value ?? '') }

// Each person and field that differs, people in name order. emailOf: the person's work email when known.
export function diffProfiles(before: Record<string, ResourceProfile>, after: Record<string, ResourceProfile>, emailOf: (name: string) => string | undefined = () => undefined): LogChange[] {
  const names = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort((a, b) => a.localeCompare(b))
  return names.flatMap((name) => loggedProfileFields.flatMap((field): LogChange[] => {
    const old = profileValue(before[name], field), next = profileValue(after[name], field)
    if (old === next) return []
    const email = emailOf(name) ?? after[name]?.email ?? before[name]?.email
    return [{ kind: 'person', target: cut(name), field, old, new: next, ...(email ? { email: normalEmail(email) } : {}) }]
  }))
}

// PAL-01: the roles file — set up, the default role, each role's rights, each member's roles and, from each person's
// effective rights before and after (rightsFor, CON-130), who became or stopped being a Tool Owner (streams.manage) or an
// access manager (access.manage). nameOf: a person's Azure DevOps name for their email (else the email is the target).
const permissionKeys = [...areas.map((entry) => entry.key), ...actions.map((entry) => entry.key)] as Permission[]
export function diffAccess(before: AccessPolicy | null, after: AccessPolicy, nameOf: (email: string) => string | undefined = () => undefined): LogChange[] {
  if (!before) return [{ kind: 'roles-file', target: '', field: 'access.json', old: '', new: 'set up' }]
  const out: LogChange[] = []
  const who = (email: string) => cut(nameOf(email) || email)
  if ((before.defaultRole ?? '') !== (after.defaultRole ?? '')) out.push({ kind: 'default-role', target: '', field: 'defaultRole', old: before.defaultRole ?? '', new: after.defaultRole ?? '' })
  for (const role of roles) for (const key of permissionKeys) {
    const old = cellOf(before.roles[role], key), next = cellOf(after.roles[role], key)
    if (old !== next) out.push({ kind: 'right', target: role, field: key, old, new: next })
  }
  const emails = [...new Set([...Object.keys(before.members), ...Object.keys(after.members)])].sort()
  for (const email of emails) for (const role of roles) {
    const had = (before.members[email] ?? []).includes(role), has = (after.members[email] ?? []).includes(role)
    if (had !== has) out.push({ kind: 'member', target: who(email), field: role, old: had ? 'member' : '', new: has ? 'member' : '', email })
  }
  for (const [kind, action] of [['tool-owner', 'streams.manage'], ['access-manager', 'access.manage']] as const) for (const email of emails) {
    const had = rightsFor(before, email).actions.has(action), has = rightsFor(after, email).actions.has(action)
    if (had !== has) out.push({ kind, target: who(email), field: action, old: had ? 'yes' : 'no', new: has ? 'yes' : 'no', email })
  }
  return out
}

// PAL-01: the team-wide settings of People and access kept with the capacity settings.
export const rolesText = (value: CapacityRoles | undefined, key: keyof CapacityRoles) => [...((value ?? defaultCapacityRoles)[key] ?? [])].join(', ')
export function diffCapacity(before: Pick<CapacitySettings, 'defaultJoinedOn' | 'capacityRoles'> | undefined, after: Pick<CapacitySettings, 'defaultJoinedOn' | 'capacityRoles'>): LogChange[] {
  const out: LogChange[] = []
  if ((before?.defaultJoinedOn ?? '') !== (after.defaultJoinedOn ?? '')) out.push({ kind: 'default-joined', target: '', field: 'defaultJoinedOn', old: before?.defaultJoinedOn ?? '', new: after.defaultJoinedOn ?? '' })
  for (const key of ['excludedResourceRoles', 'excludedAccessRoles'] as const) {
    const old = rolesText(before?.capacityRoles, key), next = rolesText(after.capacityRoles, key)
    if (old !== next) out.push({ kind: 'capacity-roles', target: '', field: key, old, new: next })
  }
  return out
}

// The entries of one save written by the app (PAL-02, PAL-03): random ids, one save id, the time to the second.
export const randomId = (prefix: string) => `${prefix}-${(globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`).replace(/-/g, '').slice(0, 20)}`
export function toEntries(changes: LogChange[], meta: { at: string; by: string; byName?: string; save?: string }): LogEntry[] {
  const save = meta.save ?? randomId('s')
  return changes.map((change) => ({ id: randomId('pal'), at: meta.at, by: cut(meta.by) || 'unknown', ...(meta.byName && meta.byName !== meta.by ? { byName: cut(meta.byName) } : {}), save, kind: change.kind, target: cut(change.target), field: cut(change.field), old: cut(change.old), new: cut(change.new), ...(change.email ? { email: change.email } : {}) }))
}
// PAL-03: who saved — the work email, else the display name, else "unknown"; byName: the display name with an email.
export function saverOf(saver: { name?: string; email?: string }): { by: string; byName?: string } {
  const email = (saver.email ?? '').trim().toLowerCase(), name = (saver.name ?? '').trim()
  if (email) return { by: email, ...(name && name.toLowerCase() !== email ? { byName: cut(name) } : {}) }
  return { by: cut(name) || 'unknown' }
}

// ---- Entries from Git history (PAL-11, PAL-12) --------------------------------------------------------------------
// A small stable hash (FNV-1a, 32 bit) for the ids of entries read from a commit.
function hash(text: string) { let value = 0x811c9dc5; for (let at = 0; at < text.length; at += 1) value = Math.imul(value ^ text.charCodeAt(at), 0x01000193) >>> 0; return value.toString(36) }
export const historyId = (commit: string, change: Pick<LogChange, 'kind' | 'target' | 'field'>) => `gh-${commit.slice(0, 12)}-${hash(`${change.kind}\u0001${change.target}\u0001${change.field}`)}`
export const summaryLimit = 200
// The entries of one commit's changes: at = the commit time, by = the app user of its message, else its author name,
// else "unknown"; one summary entry for more than 200 changes.
export function historyEntries(commit: { sha: string; date: string; saver?: { name?: string; email?: string } | null; author?: string }, changes: LogChange[], summaryKind: LogKind = 'roles-file'): LogEntry[] {
  if (!changes.length) return []
  const at = logStamp(new Date(Date.parse(commit.date) || 0))
  const who = commit.saver && (commit.saver.email || commit.saver.name) ? saverOf(commit.saver) : { by: cut(commit.author?.trim()) || 'unknown' }
  const meta = { at, by: who.by, ...(who.byName ? { byName: who.byName } : {}), save: `gh-${commit.sha.slice(0, 12)}`, source: 'git-history' as const, commit: commit.sha }
  const list: LogChange[] = changes.length > summaryLimit ? [{ kind: summaryKind, target: '', field: 'summary', old: '', new: `${changes.length} changes in one commit (not itemised)` }] : changes
  const seen = new Set<string>()
  return list.flatMap((change) => {
    const id = historyId(commit.sha, change)
    if (seen.has(id)) return []
    seen.add(id)
    return [{ id, ...meta, kind: change.kind, target: cut(change.target), field: cut(change.field), old: cut(change.old), new: cut(change.new), ...(change.email ? { email: change.email } : {}) }]
  })
}

// PAL-12: the progress of the fill, kept in people-access-log/backfill.json: per file followed (track), the last
// version read (path and commit).
export type Track = 'access' | 'people' | 'capacity'
export interface BackfillProgress { schema: 1; kind: 'people-access-log-backfill'; tracks: Partial<Record<Track, { path: string; commit: string }>>; updatedAt?: string }
export function parseProgress(text: string | null): BackfillProgress {
  const empty: BackfillProgress = { schema: 1, kind: 'people-access-log-backfill', tracks: {} }
  if (!text) return empty
  try {
    const raw = JSON.parse(text) as { kind?: unknown; tracks?: Record<string, { path?: unknown; commit?: unknown }> }
    if (raw?.kind !== 'people-access-log-backfill' || !raw.tracks || typeof raw.tracks !== 'object') return empty
    const tracks: BackfillProgress['tracks'] = {}
    for (const track of ['access', 'people', 'capacity'] as const) { const entry = raw.tracks[track]; if (entry && typeof entry.path === 'string' && typeof entry.commit === 'string' && shaPattern.test(entry.commit)) tracks[track] = { path: entry.path.slice(0, 300), commit: entry.commit } }
    return { ...empty, tracks }
  } catch { return empty }
}
export const serializeProgress = (progress: BackfillProgress) => `${JSON.stringify({ schema: 1, kind: 'people-access-log-backfill', tracks: progress.tracks, ...(progress.updatedAt ? { updatedAt: progress.updatedAt } : {}) }, null, 2)}\n`

// ---- What the History and the Change log show (PAL-07, PAL-08) ----------------------------------------------------
export const fieldLabels: Record<string, string> = { region: 'Region', role: 'Role', peopleManager: 'People manager', reportsTo: 'Reports to', joinedOn: 'Time tracking started', leftOn: 'Left on', removed: 'Not part of the team', profile: 'Same person as', defaultRole: 'Default role', defaultJoinedOn: 'Default Time tracking started', excludedResourceRoles: 'Team roles not counted', excludedAccessRoles: 'App access roles not counted', summary: 'Changes', 'access.json': 'Roles file' }
const permissionLabel = (key: string) => [...areas, ...actions].find((entry) => entry.key === key)?.label ?? key
// The name of a right without its explanation in brackets ("Edit people"), for the Change log's What.
const permissionName = (key: string) => permissionLabel(key).replace(/\s*\(.*$/, '')
const cellLabel: Record<string, string> = { allow: 'Allow', deny: 'Deny', unset: 'Not set' }
const dateFields = new Set(['joinedOn', 'leftOn', 'defaultJoinedOn'])
// One line of a change: "Field: old → new", or a sentence (a role added or removed, Tool Owner, a summary).
export interface ChangeLine { key: string; field?: string; old?: string; new?: string; text?: string }
export function lineOf(entry: LogEntry, formatDay: (day: string) => string = (day) => day): ChangeLine {
  const value = (text: string) => text === '' ? '(empty)' : dateFields.has(entry.field) ? formatDay(text) : entry.kind === 'right' ? cellLabel[text] ?? text : entry.field === 'peopleManager' || entry.field === 'removed' ? (text === 'yes' ? 'Yes' : text) : text
  if (entry.field === 'summary') return { key: entry.id, text: entry.new }
  if (entry.kind === 'member') return { key: entry.id, text: entry.new ? `Added to ${entry.field}` : `Removed from ${entry.field}` }
  if (entry.kind === 'tool-owner') return { key: entry.id, text: entry.new === 'yes' ? 'Became Tool Owner' : 'No longer Tool Owner' }
  if (entry.kind === 'access-manager') return { key: entry.id, text: entry.new === 'yes' ? 'Became an access manager (Edit roles and members)' : 'No longer an access manager (Edit roles and members)' }
  if (entry.kind === 'roles-file') return { key: entry.id, text: 'Roles file set up' }
  return { key: entry.id, field: entry.kind === 'right' ? permissionLabel(entry.field) : fieldLabels[entry.field] ?? entry.field, old: value(entry.old), new: value(entry.new) }
}
export const lineText = (line: ChangeLine) => line.text ?? `${line.field}: ${line.old} → ${line.new}`
// PAL-07: who, as shown — the name with the email when both are known; never "You".
export const whoOf = (entry: Pick<LogEntry, 'by' | 'byName'>) => entry.byName && isEmail(entry.by) ? `${entry.byName} (${entry.by})` : entry.by
// The lines of one save in a fixed order (the ids are random): the profile fields in their order, then the roles, then
// Tool Owner and access manager.
const kindRank: Record<string, number> = { person: 0, 'default-joined': 1, 'capacity-roles': 2, 'roles-file': 3, 'default-role': 4, right: 5, member: 6, 'tool-owner': 7, 'access-manager': 8 }
const fieldRank = (field: string) => { const at = (loggedProfileFields as readonly string[]).indexOf(field); return at < 0 ? loggedProfileFields.length : at }
const lineOrder = (a: LogEntry, b: LogEntry) => (kindRank[a.kind] ?? 9) - (kindRank[b.kind] ?? 9) || fieldRank(a.field) - fieldRank(b.field) || a.field.localeCompare(b.field)
// One save as one item of the History: its time, who, and one line per field (newest first).
export interface HistoryItem { id: string; head: string; at: string; by: string; lines: ChangeLine[]; note?: string }
export function historyItems(entries: LogEntry[], formatDay?: (day: string) => string): HistoryItem[] {
  const groups = new Map<string, LogEntry[]>()
  for (const entry of entries) { const key = entry.save ?? entry.id; groups.set(key, [...(groups.get(key) ?? []), entry]) }
  return [...groups.entries()].map(([key, list]) => ({ id: key, head: 'Changed', at: list[0].at, by: whoOf(list[0]), lines: [...list].sort(lineOrder).map((entry) => lineOf(entry, formatDay)), ...(list.some((entry) => entry.source === 'git-history') ? { note: 'from Git history' } : {}) }))
    .sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id))
}

// PAL-07: a person's entries — by their Azure DevOps name, a profile name CAP-68 matches for them, or their work email.
const personKinds = new Set<LogKind>(['person', 'member', 'tool-owner', 'access-manager'])
export function personLog(entries: LogEntry[], names: readonly string[], email?: string): LogEntry[] {
  const wanted = new Set(names.filter(Boolean).map((name) => name.trim().toLowerCase()))
  const mail = email ? normalEmail(email) : ''
  return entries.filter((entry) => personKinds.has(entry.kind) && entry.field !== 'summary' && (wanted.has(entry.target.trim().toLowerCase()) || (mail && (entry.email === mail || entry.target.toLowerCase() === mail))))
}

// PAL-08: the rows of the Change log — the entries that are not about one person's profile (and, by the product
// owner's answer of 13 Dec 2026, the role memberships too, so access managers without "Edit people" see them).
export interface ChangeLogRow { id: string; at: string; who: string; what: string; role: string; change: string; note?: string; entry: LogEntry }
export function whatOf(entry: LogEntry): string {
  switch (entry.kind) {
    case 'right': return `Role rights · ${entry.target} · ${permissionName(entry.field)}`
    case 'default-role': return 'Default role'
    case 'roles-file': return entry.field === 'summary' ? 'Roles file · several changes' : 'Roles file'
    case 'tool-owner': return `Tool Owner · ${entry.target}`
    case 'access-manager': return `Access manager · ${entry.target}`
    case 'member': return `App access · ${entry.target}`
    case 'default-joined': return 'Default Time tracking started'
    case 'capacity-roles': return 'Capacity roles'
    default: return entry.field === 'summary' ? 'People · several changes' : `Person · ${entry.target}`
  }
}
export const whatGroup = (entry: LogEntry) => whatOf(entry).split(' · ')[0]
export function changeLogRows(entries: LogEntry[], formatDay?: (day: string) => string): ChangeLogRow[] {
  return entries.filter((entry) => entry.kind !== 'person' || entry.field === 'summary').map((entry) => ({
    id: entry.id, at: entry.at, who: whoOf(entry), what: whatOf(entry), role: entry.kind === 'right' ? entry.target : entry.kind === 'member' ? entry.field : '',
    // A right: What names it, so the Change is its cells ("Not set → Allow").
    change: entry.kind === 'right' ? (({ old, new: next }) => `${old} → ${next}`)(lineOf(entry, formatDay)) : lineText(lineOf(entry, formatDay)), ...(entry.source === 'git-history' ? { note: 'from Git history' } : {}), entry,
  })).sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id))
}

// PAL-06: who sees the History and the Change log (and for whom the log is read at all): a loaded roles file and the
// effective rights (in View as, the viewed person's or role's) holding Edit people or Edit roles and members.
export const seesChangeLog = (policy: AccessPolicy | null, rights: { actions: Set<string> }) => Boolean(policy) && (rights.actions.has('people.edit') || rights.actions.has('access.manage'))

// PAL-04: why People and access cannot save here ('' when it can). planning: the save writes the planning data's part
// files (profiles, Default Time tracking started, Capacity roles) — those wait until the planning data is one file per
// part (GIT-43); a save of access.json alone does not.
export interface SaveState { connected: boolean; isSample: boolean; readOnly: boolean; viewingAs: boolean; rolesLoaded: boolean; planningMode: 'split' | 'single' | 'none' }
export const splitFirstText = 'The planning data in Git is still one file: choose Move to one file per part (above the list) to save it as one file per part (GIT-43). After that every change here is saved to Git at once.'
export function saveBlocked(state: SaveState, planning: boolean): string {
  if (state.isSample) return 'Synthetic sample data is loaded: nothing is saved to Git.'
  if (!state.connected) return 'Saving needs Git storage with a token that can write: connect it in My settings → Connections.'
  if (state.viewingAs) return 'View as is on: nothing is saved while you see the app as someone else.'
  if (state.readOnly) return 'Your Git token can read but not save, so nothing can be saved here.'
  if (!state.rolesLoaded) return 'The access roles are not loaded yet, so nothing can be saved here.'
  if (planning && state.planningMode !== 'split') return state.planningMode === 'none' ? 'There is no planning data in Git yet: choose Move to one file per part (above the list) to create it as one file per part (GIT-43). After that every change here is saved to Git at once.' : splitFirstText
  return ''
}
