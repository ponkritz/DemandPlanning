import type { AzureWorkItem } from './domain.ts'
import { mergeAzureWorkItems, readAzureWorkItems, readChildItems, updateAzureWorkItem, type AzureConfig } from './azureDevOps.ts'
import { readAzureIterations, type AzureIteration } from './azureRead.ts'
import { isRunning, runInBackground } from './backgroundJobs.ts'
import { dpBoardCandidates, type BoardMatch } from './dpBoardMatch.ts'
import { dayText, dpMilestonePlan, isDue, type MilestoneEntry, type ReleasePlan } from './dpMilestoneSprints.ts'
import { dpMilestoneSprintsJobKey, milestoneJobKeyOf, type RunEvent } from './dpMilestoneLastRun.ts'
import { streamLabel } from './streams.ts'
import { closeStates } from './myWork.ts'

// DMS-06, DMS-07, DMS-10, DMS-11, DMS-17, DMS-19: the background job "DP milestone Sprints". It gets the DP rows as
// plain data (already loaded — from the DP connection's server, which may be on-premises, or its Git copy) and the
// Time Writing connection's config and PAT only: it never holds the DP connection's config or PAT, so nothing can be
// written to, or a PAT sent to, the DP server (DMS-12). Every write is the existing State / Iteration Path change
// (updateAzureWorkItem → `update-work-item`), with all its guards: dev.azure.com only, rights, View as, sample.
export { dpMilestoneSprintsJobKey }
export interface DueStep { plan: ReleasePlan; entry: MilestoneEntry }
// One key per User Story and target: what was tried is not tried again in the same page load (DMS-10).
export const stepKey = ({ entry }: DueStep) => `${entry.story!.key}|${(entry.moveTo ?? '').toLowerCase()}|${entry.close ? 'close' : ''}`
// A move and close tried: its close alone (what is left after the move landed and the close was refused) is not tried
// again either (DMS-10, DMS-19).
export const triedKeys = (step: DueStep) => [stepKey(step), ...(step.entry.close && step.entry.moveTo ? [`${step.entry.story!.key}||close`] : [])]
export const dueSteps = (plans: ReleasePlan[]): DueStep[] => plans.flatMap((plan) => plan.entries.filter(isDue).map((entry) => ({ plan, entry })))

export interface MilestoneAudit { item: AzureWorkItem; detail: string }
// changed: the stories written, as read back (merged into the loaded data); audits: one per story changed or possibly changed.
export interface MilestoneJobResult { changed: AzureWorkItem[]; audits: MilestoneAudit[]; allConfirmed: boolean }
export interface MilestoneJobInput {
  config: AzureConfig
  pat: string
  rows: AzureWorkItem[]
  board: AzureWorkItem[]
  iterations: AzureIteration[]
  epicIds: readonly number[]
  threshold: number
  from?: string
  // When the DP data was fetched, for the audit entry (DMS-17).
  dpFetchedAt: string
  // STR-28: 'DP' (the default) or a copy of Digital Platform: its own Background jobs entry (key and label).
  stream?: string
  today: string
  // PERF-…: the plan already worked out on the loaded copy (the app's view); without it the job works it out.
  plans?: ReleasePlan[]
  // DMS-21: the day's Feature matches (dpMilestoneMatches.ts), so planning again after the reads matches nothing anew.
  featureOf?: (key: string, rows: AzureWorkItem[]) => BoardMatch
  // DMS-21: called once the day's check is done — nothing due, or the job started.
  onChecked?: () => void
  // DMS-22: the run as this computer keeps it — nothing due, started, and its totals (or why it stopped) at the end.
  onRun?: (run: RunEvent) => void
  onDone: (result: MilestoneJobResult) => void
  filter?: (step: DueStep) => boolean
  onPlanned?: (steps: DueStep[]) => void
  // DMS-05: a read failed and nothing was written: the steps are due again at the next fetch.
  onStopped?: (steps: DueStep[]) => void
  // DMS-17: called as soon as a story was changed (or a write may have landed unconfirmed), so the audit entry is kept
  // also when the window is closed before the job ends.
  onStep?: (audit: MilestoneAudit) => void
  readIterations?: typeof readAzureIterations
  read?: (config: AzureConfig, pat: string, ids: number[]) => Promise<AzureWorkItem[]>
  readChildren?: (config: AzureConfig, pat: string, parentId: number) => Promise<AzureWorkItem[]>
  write?: typeof updateAzureWorkItem
  run?: typeof runInBackground
}
const sprintOf = (path: string) => path.split('\\').pop() ?? path
const errorText = (error: unknown) => error instanceof Error ? error.message : String(error)

export function startDpMilestoneSprintsJob(input: MilestoneJobInput) {
  const planOf = (rows: AzureWorkItem[], board: AzureWorkItem[], iterations: AzureIteration[]) => dueSteps(dpMilestonePlan({ rows, board, ...(input.featureOf ? { featureOf: input.featureOf } : { candidates: dpBoardCandidates(board, input.epicIds) }), iterations, settings: { from: input.from }, today: input.today, threshold: input.threshold }))
  const first = (input.plans ? dueSteps(input.plans) : planOf(input.rows, input.board, input.iterations)).filter(input.filter ?? (() => true))
  // DMS-10: no job when nothing is due.
  // While the job runs its own steps are left out here: that is not “Nothing due”.
  if (!first.length && isRunning(milestoneJobKeyOf(input.stream ?? 'DP'))) return false
  if (!first.length) { input.onChecked?.(); input.onRun?.({ state: 'checked', result: 'Nothing due' }); return false }
  const work = async (progress: (text: string) => void) => {
    // DMS-11: the Sprints and the planned stories are read again, and the children of every story to be closed are
    // queried afresh (DMS-09: a Task added since the data was loaded keeps the story open). Only what was due on the
    // loaded copy and is still due on the current State, Iteration Path and Tasks is written; a close planned on the
    // loaded copy that a Task now prevents is written as the move alone. A failed read writes nothing (DMS-05).
    progress('Reading the Sprints and the current States…')
    const iterations = await (input.readIterations ?? readAzureIterations)(input.config, input.pat)
    const storyIds = [...new Set(first.map((step) => step.entry.story!.id))]
    const closing = [...new Set(first.filter((step) => step.entry.close).map((step) => step.entry.story!.id))]
    const stories = await (input.read ?? readAzureWorkItems)(input.config, input.pat, storyIds)
    const children: AzureWorkItem[] = []
    for (const id of closing) children.push(...await (input.readChildren ?? readChildItems)(input.config, input.pat, id))
    const fresh = [...stories, ...children]
    // The children of a story to be closed are taken from this read only, so one moved away since is not counted.
    const board = mergeAzureWorkItems(input.board.filter((item) => item.parentId == null || !closing.includes(item.parentId)), fresh)
    const moveKey = (step: DueStep) => `${step.entry.story!.key}|${(step.entry.moveTo ?? '').toLowerCase()}`
    const planned = new Map(first.map((step) => [moveKey(step), step.entry.close]))
    // Only the releases of the planned steps are planned again (matching every release is slow on a large board).
    const dueRows = new Set(first.flatMap((step) => step.plan.rowIds))
    const steps = planOf(input.rows.filter((row) => dueRows.has(row.id)), board, iterations).filter((step) => planned.has(moveKey(step)) && (!step.entry.close || planned.get(moveKey(step))))
    if (!steps.length) { input.onDone({ changed: [], audits: [], allConfirmed: true }); return { text: 'The milestone User Stories are up to date: nothing to change.', totals: 'Nothing to change: up to date' } }
    const write = input.write ?? updateAzureWorkItem
    const changed: AzureWorkItem[] = [], audits: MilestoneAudit[] = [], lines: string[] = []
    const counts = { closed: 0, iqoq: 0, moved: 0, failed: 0 }
    for (const [index, { plan, entry }] of steps.entries()) {
      const story = entry.story!, label = `${plan.name} · ${entry.milestone}${entry.day ? ` ${dayText(entry.day)}` : ''} · #${story.id}`
      progress(`${index + 1} of ${steps.length}: ${label}`)
      let current = story, moved = false
      try {
        if (entry.moveTo) { current = await write(input.config, input.pat, story.id, { iterationPath: entry.moveTo }, undefined, story); moved = true }
        if (entry.close) for (const state of closeStates(current)) current = await write(input.config, input.pat, story.id, { state }, undefined, current)
        if (entry.milestone === 'IQOQ') counts.iqoq++; else if (entry.close) counts.closed++; else counts.moved++
        lines.push(`${label}: ${[moved ? `moved to ${sprintOf(current.iterationPath)}` : '', entry.close ? 'closed' : ''].filter(Boolean).join(' and ')}${entry.skipped ? `, ${entry.skipped}` : ''}`)
      } catch (error) {
        // DMS-19: this story failed; the others go on. A close that failed after the move is "moved, not closed". A
        // write Azure DevOps took but whose read-back failed or differs may have landed: it is "not confirmed" and
        // recorded in the audit trail all the same.
        counts.failed++
        const text = errorText(error), unconfirmed = /could not be read back|was saved but Azure DevOps reports/.test(text)
        lines.push(`${label}: ${moved ? `moved to ${sprintOf(current.iterationPath)}, not closed` : unconfirmed ? 'not confirmed' : 'not changed'} — ${text}`)
        if (unconfirmed) {
          const audit = { item: current, detail: `${plan.name}, ${entry.milestone}${entry.day ? ` done ${dayText(entry.day)}` : ''}: tried ${[entry.moveTo && !moved ? `Sprint → ${sprintOf(entry.moveTo)}` : '', entry.close ? 'close' : ''].filter(Boolean).join(' and ')}; not confirmed: ${text}`.slice(0, 300) }
          audits.push(audit); input.onStep?.(audit)
        }
      }
      if (current !== story) {
        changed.push(current)
        const audit = { item: current, detail: `${plan.name}, ${entry.milestone}${entry.day ? ` done ${dayText(entry.day)}` : ''}: Sprint ${sprintOf(story.iterationPath)} → ${sprintOf(current.iterationPath)}, State ${story.state} → ${current.state}; DP data fetched ${input.dpFetchedAt || 'time not known'}.`.slice(0, 300) }
        audits.push(audit); input.onStep?.(audit)
      }
    }
    input.onDone({ changed, audits, allConfirmed: counts.failed === 0 })
    const totals = [counts.closed ? `${counts.closed} moved and closed` : '', counts.iqoq ? `${counts.iqoq} IQOQ moved` : '', counts.moved ? `${counts.moved} moved, not closed` : '', counts.failed ? `${counts.failed} failed` : ''].filter(Boolean).join(', ')
    return { text: `${totals}. ${lines.join(' · ')}`, failed: counts.failed > 0, totals }
  }
  const stream = input.stream ?? 'DP'
  const started = (input.run ?? runInBackground)(milestoneJobKeyOf(stream), stream === 'DP' ? 'Digital Platform milestone Sprints' : `${streamLabel(stream)} milestone Sprints`, async (progress) => {
    try {
      const { totals, ...result } = await work(progress)
      // DMS-21: the day counts as done once the job read what it needed.
      input.onChecked?.()
      input.onRun?.({ state: result.failed ? 'failed' : 'done', result: totals })
      return result
    } catch (error) { input.onStopped?.(first); input.onRun?.({ state: 'failed', result: `Stopped: ${errorText(error)}` }); throw error }
  })
  if (started) { input.onPlanned?.(first); input.onRun?.({ state: 'running', result: '' }) }
  return started
}

// DMS-13: why the job does not run now ('' when it may) — fail closed: never with the synthetic sample, in View as,
// for a read-only role, without all three rights, without a PAT, on an on-premises Time Writing server, switched Off,
// or before the fetches, the roles and the shared settings from Git are loaded.
export interface MilestoneGuard { on: boolean; isSample: boolean; viewingAs: boolean; readOnly: boolean; canState: boolean; canMove: boolean; canRun: boolean; hasConfig: boolean; pat: string; cloud: boolean; timeWritingFetched: string; dpLoaded: boolean; busy: boolean; settingsLoaded: boolean }
export function dpMilestoneSprintsBlocked(env: MilestoneGuard) {
  if (env.isSample) return 'sample'
  if (env.viewingAs) return 'view-as'
  if (env.readOnly || !env.canState || !env.canMove || !env.canRun) return 'no-right'
  if (!env.hasConfig || !env.pat.trim()) return 'not-connected'
  if (!env.cloud) return 'on-premises'
  if (dpMilestoneSprintsWaiting(env)) return 'not-ready'
  if (!env.on) return 'off'
  return ''
}
// DMS-13, DMS-23: what the job still waits for on this computer ('' when nothing) — the 'not-ready' of the guard.
export function dpMilestoneSprintsWaiting(env: MilestoneGuard) {
  if (!env.settingsLoaded) return 'settings'
  if (!env.timeWritingFetched) return 'time-writing'
  if (!env.dpLoaded) return 'dp'
  if (env.busy) return 'busy'
  return ''
}
