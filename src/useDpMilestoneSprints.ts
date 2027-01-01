import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { AzureWorkItem } from './domain'
import type { AzureConfig } from './azureDevOps'
import { readAzureIterations, type AzureIteration } from './azureRead'
import { utcToday } from './businessTime'
import type { ReleasePlan } from './dpMilestoneSprints'
import type { MilestoneAudit, MilestoneGuard, MilestoneJobResult } from './dpMilestoneSprintsJob'
import { useModule } from './useModule'
import type { DpMilestoneSprintSettings } from './dpMilestoneSprintSettings'

// DMS-10, DMS-13, DMS-15, DMS-18: DP milestone Sprints in the app. The plan is worked out for everyone who has the DP
// data and the Time Writing data loaded (the DP table's column and the Admin preview show it); the Sprints are read —
// read only — from the Time Writing connection once it is fetched and after every later fetch. The job itself starts
// only when dpMilestoneSprintsBlocked gives no reason, each User Story and target once per page load.
// want: a page that shows the plan asks for it while it is open (returns the release).
// waiting, today: what the job still waits for and the day it counts as today (DMS-23, the panel's Next run).
export interface DpMilestoneView { plans: ReleasePlan[]; byRow: Map<number, ReleasePlan>; on: boolean; blocked: string; waiting: string; today: string; ready: boolean; sprintsError: string; want: () => () => void }
const none: DpMilestoneView = { plans: [], byRow: new Map(), on: false, blocked: 'not-ready', waiting: '', today: '', ready: false, sprintsError: '', want: () => () => undefined }
// STR-28: one view per stream — 'DP' and each copy of Digital Platform, each with its own job.
export const DpMilestoneContext = createContext<Record<string, DpMilestoneView>>({})
// PERF: matching every DP release to the board is slow on a large board (seconds), so the plan is worked out only
// while the switch is On or a page that shows it is open (shown: the DP table, the Admin panel) — never for the others.
export function useDpMilestoneView(shown = true, stream = 'DP'): DpMilestoneView {
  const view = useContext(DpMilestoneContext)[stream] ?? none, { want } = view
  useEffect(() => shown ? want() : undefined, [shown, want])
  return view
}

export interface DpMilestoneEnv extends Omit<MilestoneGuard, 'on' | 'hasConfig' | 'dpLoaded'> {
  // STR-28: 'DP' or a copy of Digital Platform — its own daily match, day, last run and job.
  stream?: string
  config: AzureConfig | null
  rows: AzureWorkItem[] | undefined
  dpFetchedAt: string
  board: AzureWorkItem[]
  epicIds: readonly number[]
  threshold: number
  settings: DpMilestoneSprintSettings
  // DMS-22: the display name of the person signed in, kept with the last run on this computer (never an e-mail).
  by: string
  onDone: (result: MilestoneJobResult) => void
  onStep: (audit: MilestoneAudit) => void
}
const noRows: AzureWorkItem[] = [], noPlans: ReleasePlan[] = []
// NFR-08: the plan, the daily match and the job load at the first use (no plans until then).
const core = () => import('./dpMilestoneCore')
export function useDpMilestoneSprints(env: DpMilestoneEnv): DpMilestoneView {
  const m = useModule(core)
  const { config, pat, rows = noRows, board, epicIds, threshold, settings, timeWritingFetched, isSample, cloud, stream = 'DP' } = env
  const [sprints, setSprints] = useState<{ at: string; iterations: AzureIteration[]; error: string } | null>(null)
  const canRead = Boolean(config && pat.trim() && cloud && !isSample && timeWritingFetched && rows.length)
  const latest = useRef(env)
  useEffect(() => { latest.current = env })
  useEffect(() => {
    if (!canRead) return
    let live = true
    const { config: current, pat: token } = latest.current
    readAzureIterations(current!, token).then((iterations) => { if (live) setSprints({ at: timeWritingFetched, iterations, error: '' }) }, (error: unknown) => { if (live) setSprints({ at: timeWritingFetched, iterations: [], error: error instanceof Error ? error.message : String(error) }) })
    return () => { live = false }
  }, [canRead, timeWritingFetched])
  const loaded = m && canRead && sprints?.at === timeWritingFetched && !sprints.error ? sprints.iterations : null
  // The day (UTC) moves on in a tab left open: looked at every minute.
  const [today, setToday] = useState(utcToday)
  useEffect(() => { const timer = window.setInterval(() => setToday(utcToday()), 60_000); return () => window.clearInterval(timer) }, [])
  const [wanted, setWanted] = useState(0)
  const want = useCallback(() => { setWanted((count) => count + 1); return () => setWanted((count) => count - 1) }, [])
  const needed = settings.on || wanted > 0
  // DMS-21: each release's Feature is matched once a day on this computer and kept; later plans of the day use it.
  const scope = `${config?.organization ?? ''}/${config?.project ?? ''}`.toLowerCase()
  const matcher = useMemo(() => m?.dailyFeatureMatcher({ board, epicIds, threshold, today, stream, scope }), [m, board, epicIds, threshold, today, stream, scope])
  const plans = useMemo(() => m && matcher && loaded && needed ? m.dpMilestonePlan({ rows, board, featureOf: matcher.featureOf, iterations: loaded, settings, today, threshold }) : noPlans, [m, loaded, needed, rows, board, matcher, settings, today, threshold])
  useEffect(() => { if (plans !== noPlans) matcher?.save() }, [plans, matcher])
  const guard: MilestoneGuard = { ...env, on: settings.on, hasConfig: Boolean(config), dpLoaded: rows.length > 0 }
  const blocked = m ? m.dpMilestoneSprintsBlocked(guard) : ''
  const waiting = m ? m.dpMilestoneSprintsWaiting(guard) : ''
  const tried = useRef(new Set<string>())
  useEffect(() => {
    // DMS-21: the job runs once a day per person (this computer): after its first check of the day, not again.
    if (!m || !matcher || blocked || !loaded || !settings.on || m.jobRanToday(today, undefined, stream)) return
    const now = latest.current
    if (!now.config) return
    m.startDpMilestoneSprintsJob({ config: now.config, pat: now.pat, rows, board, iterations: loaded, epicIds, threshold, from: settings.from, dpFetchedAt: now.dpFetchedAt, stream, today, plans, featureOf: matcher.featureOf, onChecked: () => m.markJobDay(today, undefined, stream), onRun: (run) => m.saveLastRun(run, latest.current.by, { stream }), onDone: (result) => latest.current.onDone(result), onStep: (audit) => latest.current.onStep(audit), filter: (step) => !tried.current.has(m.stepKey(step)), onPlanned: (steps) => { for (const step of steps) for (const key of m.triedKeys(step)) tried.current.add(key) }, onStopped: (steps) => { for (const step of steps) for (const key of m.triedKeys(step)) tried.current.delete(key) } })
  }, [m, blocked, loaded, rows, board, epicIds, threshold, settings.from, settings.on, today, plans, matcher, stream])
  return useMemo(() => ({ plans, byRow: new Map(plans.flatMap((plan) => plan.rowIds.map((id) => [id, plan] as const))), on: settings.on, blocked, waiting, today, ready: Boolean(loaded) && needed, sprintsError: canRead && sprints?.at === timeWritingFetched ? sprints.error : '', want }), [plans, settings.on, blocked, waiting, today, loaded, needed, canRead, sprints, timeWritingFetched, want])
}
