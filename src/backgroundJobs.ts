// Azure DevOps writes that take a while (New Feature, Bulk actions, Monthly Time Writing) run as background jobs: the
// form or page hands the work over and stays usable, and the top bar lists each job with its progress and result.
// UI-STANDARDS §8 (QV-63): the results of other actions (an import, Load from Git, Save to Git, Refresh) are entries
// of the same list — long work as a job, an instant result as a finished entry (recordJob) — not notices on the page.
// Jobs live for this page load only (nothing is stored); while one runs, leaving the page asks first.
export type JobState = 'running' | 'done' | 'error'
// PIR-84: action — a follow-up the finished job offers in the list (Retry failed), used once.
export interface JobAction { label: string; run: () => void }
// stop (PAL-10): a running job that can be stopped offers Stop; the work sees it through its signal and ends with what
// it has done so far.
export interface Job { id: number; key: string; label: string; state: JobState; detail: string; started: number; finished?: number; action?: JobAction; stop?: () => void }
// What the work reports: the result line, and whether it is a failure (partly done counts as a failure); action: a
// follow-up offered with the result (PIR-84: Retry failed).
export interface JobResult { text: string; failed?: boolean; action?: JobAction }

let jobs: Job[] = []
let nextId = 1
const listeners = new Set<() => void>()
const emit = () => { for (const listener of listeners) listener() }
const update = (id: number, change: Partial<Job>) => { jobs = jobs.map((job) => job.id === id ? { ...job, ...change } : job); emit() }

// The list keeps every running job and the newest 20 finished ones.
export const maxFinishedJobs = 20
const capped = (list: Job[]) => { let finished = 0; return list.filter((job) => job.state === 'running' || ++finished <= maxFinishedJobs) }

export const listJobs = () => jobs
export function subscribeJobs(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } }
export const isRunning = (key: string) => jobs.some((job) => job.key === key && job.state === 'running')
export const runningCount = () => jobs.filter((job) => job.state === 'running').length

// Start a job unless one with the same key is still running (the same write twice); returns whether it started.
// The work gets a progress callback; its result (or the error it throws) becomes the job's last line.
export function runInBackground(key: string, label: string, work: (progress: (text: string) => void, signal: AbortSignal) => Promise<JobResult>, now = Date.now, stoppable = false): boolean {
  if (isRunning(key)) return false
  const id = nextId++
  const controller = new AbortController()
  const job: Job = { id, key, label, state: 'running', detail: 'Starting…', started: now(), ...(stoppable ? { stop: () => { controller.abort(); update(id, { stop: undefined, detail: 'Stopping after the current step…' }) } } : {}) }
  jobs = capped([job, ...jobs])
  emit()
  void (async () => {
    try {
      const result = await work((text) => { if (!controller.signal.aborted) update(id, { detail: text }) }, controller.signal)
      update(id, { state: result.failed ? 'error' : 'done', detail: result.text, finished: now(), stop: undefined, ...(result.action ? { action: result.action } : {}) })
    } catch (failure) {
      update(id, { state: 'error', detail: failure instanceof Error ? failure.message : 'The job failed.', finished: now(), stop: undefined })
    }
  })()
  return true
}
// An instant result (an import, a check that failed before any work started) as a finished entry; returns its id.
export function recordJob(key: string, label: string, result: JobResult, now = Date.now): number {
  const id = nextId++, at = now()
  const job: Job = { id, key, label, state: result.failed ? 'error' : 'done', detail: result.text, started: at, finished: at }
  jobs = capped([job, ...jobs])
  emit()
  return id
}
// PIR-84: run a finished job's follow-up once — it is taken off the entry first, so a second press does nothing.
export function runJobAction(id: number) {
  const action = jobs.find((job) => job.id === id)?.action
  if (!action) return
  update(id, { action: undefined })
  action.run()
}
// DMS-22: a page asks the top bar to open the list at one of its entries (the entry is marked).
let shown: { id: number } | null = null
export const shownJob = () => shown
export function showJob(id: number) { shown = { id }; emit() }
export function clearFinishedJobs() { jobs = jobs.filter((job) => job.state === 'running'); emit() }
// For tests: start from an empty list.
export function resetJobs() { jobs = []; nextId = 1; emit() }
