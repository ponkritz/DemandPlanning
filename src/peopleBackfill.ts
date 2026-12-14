import { parseAccess, type AccessPolicy } from './access.ts'
import { normalizeProfiles, type CapacitySettings, type ResourceProfile } from './capacity.ts'
import { api, failure, gitFetch, headers, parsePlanning, readTextAt, saverOf as saverOfMessage, type Fetch, type GitConfig } from './gitStorage.ts'
import { parsePart } from './planningSplit.ts'
import { peoplePaths, storedCapacity } from './peopleSave.ts'
import { diffAccess, diffCapacity, diffProfiles, historyEntries, logStamp, type BackfillProgress, type LogChange, type LogEntry, type LogKind, type Track } from './peopleLog.ts'

// PAL-10…PAL-12: Fill the log from Git history — the Tool Owner's one-off action. GitHub REST only: the commits of each
// file followed (`commits?path=…`, 100 per page, every page), then each version (contents at that commit), oldest to
// newest, one request at a time. Each version is compared with the one before it by value (as the app reads it), so a
// file only reformatted or migrated gives nothing; the changes become entries with the commit's time and the app user of
// its message (else its author name, else "unknown"), ids derived from the commit and the change (a second run adds
// nothing). At most 1,500 versions per run; the entries are written in commits of at most 500, each with the progress
// (people-access-log/backfill.json), so a stopped, capped or failed run keeps what was written and the next run goes on.

export const maxVersions = 1500
export const batchSize = 500
export interface HistoryCommit { sha: string; date: string; message: string; author: string }
export interface Version extends HistoryCommit { path: string }
export interface TrackPlan { track: Track; versions: Version[]; start?: { path: string; commit: string } }
export interface BackfillPlan { tracks: TrackPlan[]; files: { path: string; commits: number }[]; toRead: number; listCalls: number }

// The commits that changed a path (a file, or a folder), newest first, every page (100 per page).
export async function listCommits(config: GitConfig, token: string, path: string, fetchImpl: Fetch = gitFetch, maxPages = 100): Promise<{ commits: HistoryCommit[]; calls: number }> {
  const out: HistoryCommit[] = []
  let calls = 0
  for (let page = 1; page <= maxPages; page += 1) {
    const url = `${api}/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/commits?path=${encodeURIComponent(path)}&sha=${encodeURIComponent(config.branch)}&per_page=100&page=${page}`
    const response = await fetchImpl(url, { headers: headers(token), cache: 'no-store' })
    calls += 1
    if (!response.ok) throw await failure(response, { ...config, path }, `read the history of ${path}`)
    const body = await response.json() as { sha?: unknown; commit?: { message?: unknown; author?: { name?: unknown; date?: unknown }; committer?: { date?: unknown } } }[]
    const list = Array.isArray(body) ? body : []
    for (const entry of list) if (typeof entry?.sha === 'string' && /^[0-9a-f]{40}$/.test(entry.sha)) out.push({ sha: entry.sha, date: String(entry.commit?.committer?.date ?? entry.commit?.author?.date ?? ''), message: String(entry.commit?.message ?? '').slice(0, 2000), author: String(entry.commit?.author?.name ?? '').slice(0, 100) })
    if (list.length < 100) break
  }
  return { commits: out, calls }
}

const byTime = (a: Version, b: Version) => (Date.parse(a.date) || 0) - (Date.parse(b.date) || 0)
// PAL-10, PAL-11: what will be read — per file followed, its versions oldest first; the single planning data file only
// before the part file existed; commits that also wrote a log file, and those from the first entry written by the app
// on, are left out (their changes are in the log already); a run goes on after the last version read (backfill.json).
export async function planBackfill(config: GitConfig, token: string, options: { progress: BackfillProgress; firstLiveAt?: string }, fetchImpl: Fetch = gitFetch): Promise<BackfillPlan> {
  const paths = peoplePaths(config)
  let listCalls = 0
  const read = async (path: string) => { const found = await listCommits(config, token, path, fetchImpl); listCalls += found.calls; return found.commits.map((commit) => ({ ...commit, path })) }
  const [access, single, people, capacity, logs] = [await read(paths.access), await read(config.path), await read(paths.people), await read(paths.capacity), await read(paths.log)]
  const logShas = new Set(logs.map((commit) => commit.sha))
  const live = options.firstLiveAt ? Date.parse(options.firstLiveAt) : Infinity
  const keep = (list: Version[]) => list.filter((version) => !logShas.has(version.sha) && (Date.parse(version.date) || 0) < live).sort(byTime)
  const before = (list: Version[]) => { const first = Math.min(...list.map((version) => Date.parse(version.date) || Infinity)); return single.filter((version) => (Date.parse(version.date) || 0) < first) }
  const tracks: TrackPlan[] = ([['access', keep(access)], ['people', keep([...before(people), ...people])], ['capacity', keep([...before(capacity), ...capacity])]] as const).map(([track, versions]) => {
    const start = options.progress.tracks[track]
    const at = start ? versions.findIndex((version) => version.sha === start.commit && version.path === start.path) : -1
    return at >= 0 ? { track, versions: versions.slice(at + 1), start } : { track, versions }
  })
  const files = [paths.access, config.path, paths.people, paths.capacity].map((path) => ({ path, commits: new Set(tracks.flatMap((plan) => plan.versions.filter((version) => version.path === path).map((version) => version.sha))).size }))
  return { tracks, files, toRead: files.reduce((sum, file) => sum + file.commits, 0), listCalls }
}

type Snapshot = AccessPolicy | Record<string, ResourceProfile> | Pick<CapacitySettings, 'defaultJoinedOn' | 'capacityRoles'>
// A version as the app reads it (PAL-11); null when the file was deleted in that commit (or holds no such part).
function snapshotOf(track: Track, path: string, planningPath: string, text: string): Snapshot | null {
  if (track === 'access') return parseAccess(text)
  if (path === planningPath) {
    const data = parsePlanning(text)
    return track === 'people' ? data.resourceProfiles : data.capacitySettings ? { defaultJoinedOn: data.capacitySettings.defaultJoinedOn, capacityRoles: data.capacitySettings.capacityRoles } : null
  }
  if (track === 'people') return normalizeProfiles(parsePart(text, 'people'))
  const settings = storedCapacity(parsePart(text, 'capacity'))
  return { defaultJoinedOn: settings.defaultJoinedOn, capacityRoles: settings.capacityRoles }
}
function changesOf(track: Track, before: Snapshot | null, after: Snapshot): LogChange[] {
  if (track === 'access') return diffAccess(before as AccessPolicy | null, after as AccessPolicy)
  if (!before) return [] // the first version of the profiles and the capacity settings is a starting point (PAL-11)
  if (track === 'people') return diffProfiles(before as Record<string, ResourceProfile>, after as Record<string, ResourceProfile>)
  return diffCapacity(before as CapacitySettings, after as CapacitySettings)
}
const summaryKind: Record<Track, LogKind> = { access: 'roles-file', people: 'person', capacity: 'capacity-roles' }

export interface BackfillRun {
  // Writes one batch of entries with the progress so far, in one commit (PAL-04's merged save).
  write: (entries: LogEntry[], progress: BackfillProgress) => Promise<void>
  onProgress?: (text: string) => void
  signal?: AbortSignal
  limit?: number
  batch?: number
}
export interface BackfillResult { read: number; entries: number; batches: number; skipped: string[]; left: number; stopped: boolean }

export async function runBackfill(config: GitConfig, token: string, plan: BackfillPlan, progress: BackfillProgress, run: BackfillRun, fetchImpl: Fetch = gitFetch): Promise<BackfillResult> {
  const limit = run.limit ?? maxVersions, batch = run.batch ?? batchSize
  const cache = new Map<string, string | null>()
  let reads = 0
  const total = Math.min(plan.toRead, limit)
  const readAt = async (path: string, commit: string) => {
    const key = `${path}@${commit}`
    if (!cache.has(key)) { cache.set(key, await readTextAt({ ...config, path }, token, commit, fetchImpl)); reads += 1; run.onProgress?.(`Reading Git history: ${Math.min(reads, total)} of ${total} commits`) }
    return cache.get(key) ?? null
  }
  const done = { ...progress, tracks: { ...progress.tracks } }
  let pending: LogEntry[] = [], written = 0, batches = 0, stopped = false
  const flush = async (force = false) => {
    if (!pending.length && !force) return
    await run.write(pending, { ...done, tracks: { ...done.tracks }, updatedAt: logStamp() })
    written += pending.length; batches += 1; pending = []
  }
  const skipped: string[] = []
  let advanced = false
  try {
    for (const plan_ of plan.tracks) {
      let last: Snapshot | null = null
      // A run that goes on: the version read last is the starting point again (one read).
      if (plan_.start && plan_.versions.length) {
        if (reads >= limit) break
        try { const text = await readAt(plan_.start.path, plan_.start.commit); last = text == null ? null : snapshotOf(plan_.track, plan_.start.path, config.path, text) } catch { last = null }
      }
      for (const version of plan_.versions) {
        if (run.signal?.aborted) { stopped = true; break }
        if (reads >= limit) break
        let text: string | null
        let next: Snapshot | null
        try { text = await readAt(version.path, version.sha); next = text == null ? null : snapshotOf(plan_.track, version.path, config.path, text) } catch (problem) {
          if (run.signal?.aborted) { stopped = true; break }
          skipped.push(`${version.path} at ${version.sha.slice(0, 7)} (${problem instanceof Error ? problem.message : String(problem)})`)
          done.tracks[plan_.track] = { path: version.path, commit: version.sha }; advanced = true
          continue
        }
        if (next) {
          const saver = saverOfMessage(version.message)
          const entries = historyEntries({ sha: version.sha, date: version.date, saver, author: version.author }, changesOf(plan_.track, last, next), summaryKind[plan_.track])
          if (pending.length + entries.length > batch) await flush()
          pending.push(...entries)
          last = next
        }
        done.tracks[plan_.track] = { path: version.path, commit: version.sha }; advanced = true
        if (pending.length >= batch) await flush()
      }
      if (stopped || reads >= limit) break
    }
    if (pending.length || advanced) await flush(true)
  } catch (failure) {
    // A failure keeps the batches written; what was read since the last batch is written if the write still works.
    if (pending.length) { try { await flush() } catch { /* the next run reads it again */ } }
    throw failure
  }
  // What is not read yet, each version once (the single file serves two tracks).
  const rest = new Set(plan.tracks.flatMap((track) => { const at = done.tracks[track.track]; const index = at ? track.versions.findIndex((version) => version.sha === at.commit && version.path === at.path) : -1; return track.versions.slice(index + 1).map((version) => `${version.path}@${version.sha}`) }))
  const left = rest.size
  return { read: reads, entries: written, batches, skipped, left, stopped }
}
