// DMS-22, DMS-23: the last run of the job "DP milestone Sprints" on this computer, and when it runs next. The product
// owner, 8 Dec 2026: "I am not sure when it will run or its last run details" — shown for this computer only (nothing
// shared). Kept in the local storage of this browser or desktop app (`demand-planning-dp-milestone-last-run-v1`): when
// it ran or checked, the display name of the person signed in, what the job reported (its totals, or "Nothing due") and
// the number of its Background jobs entry — never an e-mail address or PAT, never in Git, a backup or an export. It is
// read strictly: anything but that shape is no record.
import { listJobs } from './backgroundJobs.ts'

export const dpMilestoneSprintsJobKey = 'dp:milestone-sprints'
export const dpMilestoneLastRunKey = 'demand-planning-dp-milestone-last-run-v1'
// STR-28: a copy of Digital Platform has its own job and its own last run (key and job key suffixed with its name);
// Digital Platform ('DP') keeps the two constants above.
export const milestoneJobKeyOf = (stream = 'DP') => stream === 'DP' ? dpMilestoneSprintsJobKey : `${dpMilestoneSprintsJobKey}:${stream}`
const lastRunKeyOf = (stream: string) => stream === 'DP' ? dpMilestoneLastRunKey : `${dpMilestoneLastRunKey}:${stream}`
// checked: nothing was due; running: the job started (its result not seen yet); done / failed: the job's result.
export type LastRunState = 'checked' | 'running' | 'done' | 'failed'
export interface LastRun { at: string; by: string; state: LastRunState; result: string; job?: number }
export interface RunEvent { state: LastRunState; result: string }
type Store = Pick<Storage, 'getItem' | 'setItem'>
const localStore = (): Store | null => { try { return typeof localStorage === 'undefined' ? null : localStorage } catch { return null } }
const states: readonly string[] = ['checked', 'running', 'done', 'failed']
const keys = ['at', 'by', 'state', 'result', 'job']
const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/
// A display name only: no e-mail address, no control characters, at most 80 characters.
const control = (char: string) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127
const clean = (text: string, by: string) => [...text].map((char) => control(char) ? by : char).join('')
const nameOk = (value: unknown): value is string => typeof value === 'string' && value.length <= 80 && !value.includes('@') && ![...value].some(control)
const textOk = (value: unknown): value is string => typeof value === 'string' && value.length <= 300 && ![...value].some(control)

export function readLastRun(storage: Store | null = localStore(), stream = 'DP'): LastRun | null {
  try {
    const text = storage?.getItem(lastRunKeyOf(stream))
    if (typeof text !== 'string' || text.length > 1000) return null
    const raw = JSON.parse(text) as Record<string, unknown> | null
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || Object.keys(raw).some((key) => !keys.includes(key))) return null
    const { at, by, state, result, job } = raw
    if (typeof at !== 'string' || !iso.test(at) || !Number.isFinite(Date.parse(at)) || !nameOk(by) || typeof state !== 'string' || !states.includes(state) || !textOk(result)) return null
    if (job !== undefined && !(Number.isSafeInteger(job) && (job as number) > 0)) return null
    return { at, by, state: state as LastRunState, result, ...(job !== undefined ? { job: job as number } : {}) }
  } catch { return null }
}

// The panel follows the record while it is open (a run of this page load).
let version = 0
const listeners = new Set<() => void>()
export const lastRunVersion = () => version
export function subscribeLastRun(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } }

// Called by the job (via useDpMilestoneSprints) at its check and at its end. The Background jobs entry is the newest
// entry of the job; the result of a run keeps the entry of its start. Not kept (no storage): nothing is said.
export function saveLastRun(run: RunEvent, by: string, { storage = localStore(), now = new Date(), stream = 'DP' }: { storage?: Store | null; now?: Date; stream?: string } = {}) {
  const name = clean(by.trim(), '').slice(0, 80)
  const previous = run.state === 'done' || run.state === 'failed' ? readLastRun(storage, stream) : null
  const job = run.state === 'running' ? listJobs().find((entry) => entry.key === milestoneJobKeyOf(stream))?.id : previous?.state === 'running' ? previous.job : undefined
  const record: LastRun = { at: now.toISOString(), by: name.includes('@') ? '' : name, state: run.state, result: clean(run.result, ' ').slice(0, 300), ...(job ? { job } : {}) }
  try { storage?.setItem(lastRunKeyOf(stream), JSON.stringify(record)) } catch { /* not kept on this computer */ }
  version++
  for (const listener of listeners) listener()
}

// DMS-23: when the job runs next on this computer, in one sentence — from the job's own guard (DMS-13,
// dpMilestoneSprintsBlocked and dpMilestoneSprintsWaiting) and its once-a-day rule (DMS-21, jobRanToday).
// name: the stream's name in the sentences (STR-28: a copy of Digital Platform says its own).
export interface NextRunInput { on: boolean; blocked: string; waiting: string; ranToday: boolean; running: boolean; name?: string }
const notHere: Record<string, string> = {
  sample: 'the sample data is shown',
  'view-as': 'you are viewing the app as someone else',
  'no-right': 'your roles do not allow all three of “Digital Platform milestone Sprints”, “Change the state” and “Move to another Sprint or PI”',
  'not-connected': 'no PAT for the Time Writing connection on this computer',
  'on-premises': 'the Time Writing connection is not on dev.azure.com',
}
const waits: Record<string, string> = {
  settings: 'the shared settings are not loaded from Git, or this browser has changes not saved to Git',
  'time-writing': 'the Time Writing data is not fetched yet',
  dp: 'the Digital Platform data is not loaded yet',
  busy: 'a fetch is running',
}
export function nextRunText({ on, blocked, waiting, ranToday, running, name = 'Digital Platform' }: NextRunInput) {
  if (running) return 'Running now — see Background jobs.'
  if (!on) return 'Not on this computer: Automatic updates are Off.'
  if (notHere[blocked]) return `Not on this computer: ${notHere[blocked]}.`
  if (ranToday) return 'Already checked today on this computer — next at the first fetch tomorrow.'
  const wait = waiting === 'dp' ? `the ${name} data is not loaded yet` : waits[waiting]
  if (blocked) return `At the next fetch of the ${name} and Time Writing data (today not checked yet) — not now: ${wait ?? 'the data is not loaded yet'}.`
  return `At the next fetch of the ${name} and Time Writing data (today not checked yet).`
}

// DMS-22: what the panel says of the record (the time is written by the panel).
export function lastRunText(run: LastRun, runningNow = false) {
  const what = run.state !== 'running' ? run.result : runningNow ? 'Started — running now' : 'Started — no result recorded (the app was closed before the job ended)'
  return `${run.by ? `${run.by} · ` : ''}${what}`
}
