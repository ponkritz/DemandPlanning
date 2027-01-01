import { serializeAccess, type AccessPolicy } from './access.ts'
import { accessConflictText, checkAccessSave, type AccessBase } from './accessSave.ts'
import { normalizeCapacitySettings, normalizeProfiles, type CapacitySettings, type ResourceProfile } from './capacity.ts'
import { listEntries, planningData, readTextFile, siblingConfig, gitFetch, type Fetch, type GitConfig, type PlanningData } from './gitStorage.ts'
import { merge3, retryTransient, stampMessage } from './gitSaveQueue.ts'
import { commitFiles } from './gitTrees.ts'
import { parsePart, partPath, serializePart } from './planningSplit.ts'
import { diffAccess, diffCapacity, diffProfiles, logFileOf, logFolderOf, parseLog, placeEntries, toEntries, yearOf, type LogChange, type LogEntry, type LogFileRead } from './peopleLog.ts'

// PAL-04 (GIT-17): every save of People and access is ONE commit (Git Data API, gitTrees.commitFiles) of the changed part
// files of the planning data (setup/people.json, setup/capacity.json — only the keys changed here), access.json when the
// roles change, and the year's file of the People and access log with the save's entries. Before it is written the files
// are read again at the branch's head: people.json is merged by person and field (where both changed the same field of
// the same person, this save — the later one — wins), capacity.json by key, the log by entry id; access.json keeps
// refusing a change made over a version someone else saved since (CON-132) and then nothing at all is written. A race
// with another commit starts again from the new head (3 tries); a network or server failure is tried once more (GIT-27).

export type CapacityKeys = Partial<Pick<CapacitySettings, 'defaultJoinedOn' | 'capacityRoles' | 'holidayCalendar'>>
export interface PeopleChange {
  message: string
  at: string // UTC, to the second
  by: string
  byName?: string
  // The profiles as loaded here (base) and with this change (mine); link: a Same person as… move (CAP-70).
  profiles?: { base: Record<string, ResourceProfile>; mine: Record<string, ResourceProfile>; link?: { from: string; to: string } }
  emailOf?: (name: string) => string | undefined
  capacity?: CapacityKeys | ((theirs: CapacitySettings) => CapacityKeys) // a function: merged with the version in Git (CAP-142)
  access?: { base: AccessBase; after: AccessPolicy; email: string }
  nameOf?: (email: string) => string | undefined
  entries?: LogEntry[] // entries made elsewhere (the fill from Git history, PAL-12)
  files?: Record<string, string> // other files of the same commit (people-access-log/backfill.json)
}
export interface PeopleResult {
  unchanged: boolean
  commit: string
  commitUrl: string
  entries: LogEntry[]
  // path → text of every file written (for the app's copy and the versions it remembers).
  written: Record<string, string>
  people?: { path: string; text: string; profiles: Record<string, ResourceProfile> }
  capacity?: { path: string; text: string; settings: CapacitySettings }
  access?: { path: string; text: string; policy: AccessPolicy }
}
// The save changed nothing: nothing is written (PAL-01: no entry, no commit).
class NothingToSave extends Error {}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
// GIT-17 for people.json: per person, then per field — unchanged here → theirs; unchanged there → mine; both changed →
// mine (this save is the later one); a change wins over a removal.
export function mergeProfiles(base: Record<string, ResourceProfile>, mine: Record<string, ResourceProfile>, theirs: Record<string, ResourceProfile>): Record<string, ResourceProfile> {
  const out: Record<string, unknown> = {}
  for (const name of [...new Set([...Object.keys(theirs), ...Object.keys(mine), ...Object.keys(base)])]) {
    const b = base[name], m = mine[name], t = theirs[name]
    let value: ResourceProfile | undefined
    if (same(m, b)) value = t
    else if (same(t, b)) value = m
    else if (!m) value = t
    else if (!t) value = m
    else {
      const merged: Record<string, unknown> = {}
      for (const key of [...new Set([...Object.keys(t), ...Object.keys(m), ...Object.keys(b ?? {})])] as (keyof ResourceProfile)[]) {
        const field = merge3(b?.[key], m[key], t[key], true)
        if (field !== undefined) merged[key] = field
      }
      value = merged as ResourceProfile
    }
    if (value && Object.keys(value).length) out[name] = value
  }
  return normalizeProfiles(out)
}

// The texts of the part files exactly as Save to Git writes them (serializePart of planningData), so the next Save to
// Git of the other parts finds them unchanged (GIT-44).
const blank: Pick<PlanningData, 'baselineRules' | 'releaseScopes' | 'resourceProfiles'> = { baselineRules: [], releaseScopes: [], resourceProfiles: {} }
export const peopleText = (profiles: Record<string, ResourceProfile>) => serializePart(planningData({ ...blank, resourceProfiles: profiles, capacitySettings: undefined }), 'people')
export const capacityText = (settings: CapacitySettings) => serializePart(planningData({ ...blank, capacitySettings: settings }), 'capacity')
export const storedCapacity = (settings: unknown): CapacitySettings => planningData({ ...blank, capacitySettings: normalizeCapacitySettings(settings) }).capacitySettings as CapacitySettings

export const peoplePaths = (config: GitConfig) => ({ people: partPath(config.path, 'people'), capacity: partPath(config.path, 'capacity'), access: siblingConfig(config, 'access.json').path, log: logFolderOf(config.path) })

// The log files of the years of the new entries, read at a commit (a file that does not parse is named, and never written over).
async function readLogFiles(at: GitConfig, token: string, folder: string, years: number[], fetchImpl: Fetch): Promise<LogFileRead[]> {
  if (!years.length) return []
  const listing = (await listEntries({ ...at, path: folder }, token, fetchImpl)).filter((entry) => entry.type === 'file' && logFileOf(entry.name) && years.includes(logFileOf(entry.name)!.year))
  return Promise.all(listing.map(async (entry): Promise<LogFileRead> => {
    const file = await readTextFile({ ...at, path: entry.path }, token, fetchImpl)
    try { return { name: entry.name, entries: parseLog(file.text ?? '').entries } } catch (failure) { return { name: entry.name, problem: failure instanceof Error ? failure.message : String(failure) } }
  }))
}

export async function commitPeopleChange(config: GitConfig, token: string, change: PeopleChange, fetchImpl: Fetch = gitFetch): Promise<PeopleResult> {
  const paths = peoplePaths(config)
  // CON-131: the one rule of every save of access.json, before anything is read or written.
  if (change.access) checkAccessSave(change.access.base, change.access.after, change.access.email)
  const holder: { result?: Omit<PeopleResult, 'commit' | 'commitUrl' | 'unchanged'> } = {}
  try {
    const made = await retryTransient(() => commitFiles({ ...config, path: '' }, token, async (commit) => {
      const at = { ...config, branch: commit }
      const files: Record<string, string> = {}
      const changes: LogChange[] = []
      const out: Omit<PeopleResult, 'commit' | 'commitUrl' | 'unchanged'> = { entries: [], written: files }
      if (change.access) {
        const head = await readTextFile({ ...at, path: paths.access }, token, fetchImpl)
        // CON-132: refused over a newer version — and then nothing of the save is written (the whole commit is refused).
        if ((head.sha ?? null) !== (change.access.base.sha ?? null)) throw new Error(accessConflictText)
        const text = serializeAccess(change.access.after)
        changes.push(...diffAccess(change.access.base.policy, change.access.after, change.nameOf))
        if (text !== head.text) { files[paths.access] = text; out.access = { path: paths.access, text, policy: change.access.after } }
      }
      if (change.profiles) {
        const head = await readTextFile({ ...at, path: paths.people }, token, fetchImpl)
        const theirs = normalizeProfiles(head.text == null ? {} : parsePart(head.text, 'people'))
        const merged = mergeProfiles(normalizeProfiles(change.profiles.base), normalizeProfiles(change.profiles.mine), theirs)
        const link = change.profiles.link
        // Same person as…: the move itself, and the fields it gave the target (not the old name's fields cleared).
        if (link && merged[link.to]) changes.push({ kind: 'person', target: link.to, field: 'profile', old: link.from, new: link.to, ...(change.emailOf?.(link.to) ? { email: change.emailOf(link.to)! } : {}) })
        changes.push(...diffProfiles(theirs, merged, change.emailOf).filter((entry) => !link || entry.target !== link.from))
        const text = peopleText(merged)
        if (text !== head.text) files[paths.people] = text
        out.people = { path: paths.people, text, profiles: merged }
      }
      if (change.capacity) {
        const head = await readTextFile({ ...at, path: paths.capacity }, token, fetchImpl)
        const theirs = storedCapacity(head.text == null ? undefined : parsePart(head.text, 'capacity'))
        const next = storedCapacity({ ...theirs, ...(typeof change.capacity === 'function' ? change.capacity(theirs) : change.capacity) })
        changes.push(...diffCapacity(theirs, next))
        const text = capacityText(next)
        if (text !== head.text) files[paths.capacity] = text
        out.capacity = { path: paths.capacity, text, settings: next }
      }
      const entries = [...toEntries(changes, { at: change.at, by: change.by, byName: change.byName }), ...(change.entries ?? [])]
      if (!entries.length && !Object.keys(files).length && !Object.keys(change.files ?? {}).length) throw new NothingToSave()
      // PAL-05: the log merged by id at the head; OI-26: a full year file goes on in its next part.
      const logs = await readLogFiles(at, token, paths.log, [...new Set(entries.map((entry) => yearOf(entry.at)))], fetchImpl)
      const placed = placeEntries(logs, entries)
      for (const [name, text] of Object.entries(placed.files)) files[`${paths.log}/${name}`] = text
      Object.assign(files, change.files ?? {})
      out.entries = placed.placed
      if (!Object.keys(files).length) throw new NothingToSave()
      holder.result = out
      return { files, message: stampMessage(change.message, change.at) }
    }, fetchImpl), paths.log)
    return { unchanged: false, commit: made.commit, commitUrl: made.commitUrl, ...holder.result! }
  } catch (failure) {
    if (failure instanceof NothingToSave) return { unchanged: true, commit: '', commitUrl: '', entries: [], written: {}, ...(holder.result ?? {}) }
    throw failure
  }
}

// PAL-04, GIT-44: the app's copy after a direct save — the store's profiles become those of the commit; each capacity
// key changed here takes the commit's value, and every other key takes Git's value where this browser had no unsaved
// change of its own; the synced copy (what Save to Git compares with) takes the commit's people.json and capacity.json,
// so these changes are not shown as unsaved and the next Save to Git does not write them again. Pure, for tests.
export function adoptCommitted(synced: string | null, state: { resourceProfiles?: unknown; capacitySettings?: unknown }, result: Pick<PeopleResult, 'people' | 'capacity'>, changedKeys: string[] = []): { synced: string | null; resourceProfiles?: Record<string, ResourceProfile>; capacitySettings?: CapacitySettings } {
  const before = synced ? JSON.parse(synced) as PlanningData : null
  const out: { synced: string | null; resourceProfiles?: Record<string, ResourceProfile>; capacitySettings?: CapacitySettings } = { synced }
  if (result.people) out.resourceProfiles = result.people.profiles
  if (result.capacity) {
    const git = result.capacity.settings as unknown as Record<string, unknown>
    const local = storedCapacity(state.capacitySettings) as unknown as Record<string, unknown>
    const was = (before?.capacitySettings ?? {}) as Record<string, unknown>
    const next: Record<string, unknown> = { ...local }
    for (const key of new Set([...Object.keys(git), ...Object.keys(local)])) {
      if (changedKeys.includes(key) || same(local[key], was[key])) { if (git[key] === undefined) delete next[key]; else next[key] = git[key] }
    }
    out.capacitySettings = normalizeCapacitySettings(next)
  }
  if (before) {
    const data = planningData({ ...before, ...(result.people ? { resourceProfiles: result.people.profiles } : {}), ...(result.capacity ? { capacitySettings: result.capacity.settings } : {}) })
    out.synced = `${JSON.stringify(data, null, 2)}\n`
  }
  return out
}
