import { recordJob, runInBackground } from './backgroundJobs'
import { utcToday } from './businessTime'
import { monthName } from './format'
import { GitConflictError } from './gitStorage'
import type { OnDemandPage } from './onDemand'
import { parseViews } from './personalViews'
import { dueMonth, parseSnapshotSetup, savesBy, serializeSnapshot, snapshotName, snapshotParts, type SnapshotPlace } from './pulseSnapshot'
import { buildSnapshot, snapshotWaits, type SnapshotInput } from './pulseSnapshotTables'
import { pulseStreamsKey, readPulseStreams } from './pulseStreams'
import type { RecordsSetup } from './recordsSetup'
import type { GitStorage } from './useGitStorage'

// PSN-01, PSN-03, PSN-05: saving a month's snapshot — by itself at the first app start from the 15th by someone who may, or
// with Save snapshot on the tab. The file is only ever created: when it exists, nothing is written.
export type SnapshotGit = Pick<GitStorage, 'listPulseSnapshots' | 'createPulseSnapshot' | 'readSnapshotSetup' | 'readRecords' | 'readViewsDefaults'>
// What the app has loaded; the pages chosen, their content and the team's Streams not counted are read from Git by prepare.
export type SnapshotBase = Pick<SnapshotInput, 'state' | 'items' | 'profiles' | 'windchill' | 'people'> & { onDemand: OnDemandPage[]; records: RecordsSetup; by: string; place: SnapshotPlace }
export type SnapshotEnv = SnapshotInput & { by: string }
const recordKinds = {
  risks: async () => (await import('./risks')).riskRecords.any,
  improvements: async () => (await import('./improvements')).improvementRecords.any,
  initiatives: async () => (await import('./aiInitiatives')).initiativeRecords.any,
}
export async function prepareSnapshot(git: SnapshotGit, base: SnapshotBase): Promise<SnapshotEnv> {
  const [setup, defaults] = await Promise.all([git.readSnapshotSetup(), git.readViewsDefaults()])
  const pages = parseSnapshotSetup(setup.text).map((page) => ({ key: page.key, name: snapshotName(page.key, page.name, base.place) }))
  const extras = await Promise.all(pages.filter((page) => !snapshotParts.some((part) => part.key === page.key)).map(async ({ key, name }) => {
    if (key.startsWith('page:')) { const page = base.onDemand.find((entry) => entry.id === key.slice(5)) ?? null; return { key, name, page } }
    const kindKey = key as keyof typeof recordKinds
    const [kind, file, { recordsInsightPage }] = await Promise.all([recordKinds[kindKey](), git.readRecords(kindKey), import('./recordsInsights')])
    const readPage = (stored: ReturnType<typeof kind.parse>) => recordsInsightPage(kind, stored, kind.setupOf(stored, base.records[kindKey].fields), null)
    return { key, name, page: file.text == null ? null : readPage(kind.parse(file.text)) }
  }))
  const { onDemand: _pages, records: _records, place: _place, ...input } = base
  return { ...input, pages, extras, excluded: readPulseStreams(parseViews(defaults.text).filters[pulseStreamsKey])?.excluded ?? [] }
}

let version = 0
const listeners = new Set<() => void>()
export const snapshotsVersion = () => version
export function subscribeSnapshots(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } }
function changed() { version += 1; for (const listener of listeners) listener() }

export function saveSnapshot(git: SnapshotGit, env: SnapshotEnv, month: string) {
  const label = monthName(month)
  return runInBackground('pulse-snapshot', `Pulse Check snapshot of ${label}`, async () => {
    const snapshot = buildSnapshot(env, month, { name: env.by, at: new Date().toISOString() })
    try { await git.createPulseSnapshot(month, serializeSnapshot(snapshot), `Pulse Check snapshot ${month}`) } catch (failure) {
      changed()
      if (failure instanceof GitConflictError) return { text: `The snapshot of ${label} was already saved by someone else. Nothing was changed.` }
      throw failure
    }
    changed()
    return { text: `Saved: ${snapshot.tables.length} tables. Pulse Check → Monthly snapshots.` }
  })
}

// Once per app start: nothing while the month is saved, a line in Background jobs while it waits, else the save.
export async function startMonthlySnapshot(git: SnapshotGit, base: SnapshotBase) {
  const today = utcToday(), month = dueMonth(today)
  if ((await git.listPulseSnapshots()).includes(month)) return
  const env = await prepareSnapshot(git, base), waits = snapshotWaits(env, month)
  if (savesBy(month, today, waits)) { saveSnapshot(git, env, month); return }
  recordJob('pulse-snapshot', `Pulse Check snapshot of ${monthName(month)}`, { text: `Not saved yet: it waits for data of ${waits.map((wait) => wait.name).join(', ')}. Pulse Check → Monthly snapshots shows the details.` })
}
