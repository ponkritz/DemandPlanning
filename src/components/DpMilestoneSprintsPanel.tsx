import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { listJobs, showJob, subscribeJobs } from '../backgroundJobs'
import { bulkSharedBlocked } from '../bulkEpics'
import { formatDateTime } from '../format'
import { lastRunText, milestoneJobKeyOf, lastRunVersion, nextRunText, readLastRun, subscribeLastRun } from '../dpMilestoneLastRun'
import { jobRanToday } from '../dpMilestoneMatches'
import { dayText, planTotals, totalsText, type ReleasePlan } from '../dpMilestoneSprints'
import { dpMilestoneSprintsOf, type DpMilestoneSprintSettings } from '../dpMilestoneSprintSettings'
import { dpMilestoneSprintsSaved, normalizeReleaseSourceSettings } from '../releaseSettings'
import { streamLabel } from '../streams'
import type { PageProps } from '../pages/types'
import type { GitStorage } from '../useGitStorage'
import { useDpMilestoneView } from '../useDpMilestoneSprints'
import { DataTable, type DataColumn } from './DataTable'
import { Modal, Notice, Panel, SettingsSummary, WriteBlocked } from './ui'

// DMS-14…DMS-16: Admin → Streams → DP milestone Sprints. The shared switch of the automatic move-and-close of the
// milestone User Stories of DP releases (releaseSourceSettings.dpMilestoneSprints in the planning data), changed by
// the right "Stream options" and committed to Git straight away; Off — also a file without the setting — writes
// nothing and shows the plan as a preview. Switching On is confirmed with the totals of what would be written now.
interface PlanRow { key: string; release: string; milestone: string; story: string; text: string }
const rowsOf = (plans: ReleasePlan[]): PlanRow[] => plans.flatMap((plan) => plan.skipped
  ? [{ key: plan.key, release: plan.name, milestone: '', story: '', text: plan.skipped }]
  : plan.entries.map((entry, index) => ({ key: `${plan.key}:${index}`, release: plan.name, milestone: entry.milestone, story: entry.story ? `#${entry.story.id}` : '', text: entry.text })))
const planColumns: DataColumn<PlanRow>[] = [
  { id: 'release', label: 'Release', value: (row) => row.release },
  { id: 'milestone', label: 'Milestone', value: (row) => row.milestone },
  { id: 'story', label: 'User Story', value: (row) => row.story },
  { id: 'text', label: 'What is due', value: (row) => row.text },
]
const sameSettings = (a: DpMilestoneSprintSettings, b: DpMilestoneSprintSettings) => a.on === b.on && (a.from ?? '') === (b.from ?? '')

// STR-28: stream — Digital Platform ('DP') or a copy of it, each with its own switch (dpMilestoneSprintsByStream), job
// and last run; Digital Platform's wording, setting, audit entry and commit message are unchanged.
export function DpMilestoneSprintsPanel({ store, canManage, git, stream = 'DP' }: { store: PageProps['store']; canManage: boolean; git?: GitStorage; stream?: string }) {
  const isDp = stream === 'DP'
  const name = isDp ? 'Digital Platform' : streamLabel(stream)
  const short = isDp ? 'DP' : name
  const eyebrow = isDp ? 'STREAM OPTIONS · DIGITAL PLATFORM' : `STREAM OPTIONS · ${name.toUpperCase()}`
  const used = dpMilestoneSprintsOf(dpMilestoneSprintsSaved(normalizeReleaseSourceSettings(store.state.releaseSourceSettings), stream))
  const blocked = canManage ? bulkSharedBlocked(git) : 'Set by the roles allowed “Stream options” (shared); read only for you.'
  const view = useDpMilestoneView(true, stream)
  const totals = planTotals(view.plans)
  const [editing, setEditing] = useState(false)
  const [listing, setListing] = useState(false)
  // Committed once the change is in the store (git.save reads the current state), as the DP bulk creation dates are.
  const [pending, setPending] = useState<DpMilestoneSprintSettings | null>(null)
  const committed = useRef<DpMilestoneSprintSettings | null>(null)
  const landed = pending && sameSettings(used, pending)
  useEffect(() => {
    if (!pending || !git || !landed || committed.current === pending) return
    committed.current = pending
    void git.save(`${short} milestone Sprints: automatic updates ${pending.on ? 'On' : 'Off'}${pending.from ? `, only milestones done on or after ${pending.from}` : ''}`)
  }, [pending, landed, git, short])
  const save = (next: DpMilestoneSprintSettings) => {
    store.update((state) => {
      const settings = normalizeReleaseSourceSettings(state.releaseSourceSettings)
      const value = next.on || next.from ? next : undefined
      if (isDp) state.releaseSourceSettings = { ...settings, dpMilestoneSprints: value }
      else { const map = { ...(settings.dpMilestoneSprintsByStream ?? {}) }; if (value) map[stream] = value; else delete map[stream]; state.releaseSourceSettings = { ...settings, dpMilestoneSprintsByStream: Object.keys(map).length ? map : undefined } }
      state.audits.unshift({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), actor: 'u-owner', action: 'Update', entity: 'ReleaseSourceSettings', entityId: milestoneJobKeyOf(stream), detail: `${short} milestone Sprints (shared): automatic updates ${next.on ? 'On' : 'Off'}${next.from ? `, only milestones done on or after ${next.from}` : ''}` })
      return state
    })
    setPending(next)
    setEditing(false)
  }
  // DMS-22, DMS-23: the last run and the next run of the job on this computer (local storage; nothing shared).
  useSyncExternalStore(subscribeLastRun, lastRunVersion)
  const jobs = useSyncExternalStore(subscribeJobs, listJobs)
  const running = jobs.some((job) => job.key === milestoneJobKeyOf(stream) && job.state === 'running')
  const last = readLastRun(undefined, stream)
  const lastJob = last?.job && jobs.some((job) => job.id === last.job) ? last.job : 0
  const nextLine = nextRunText({ on: used.on, blocked: view.blocked, waiting: view.waiting, ranToday: Boolean(view.today) && jobRanToday(view.today, undefined, stream), running, name })
  const planLine = view.ready ? totalsText(totals) : view.sprintsError ? `The Sprints of the Time Writing connection could not be read: ${view.sprintsError}` : `Shown once the ${name} data and the Time Writing data are loaded on this computer.`
  return <Panel className="connection-panel dp-milestone-sprints" eyebrow={eyebrow} title={`${name} milestone Sprints`} info={<ul>
    <li>For each {name} release, the User Stories named <strong>PRD</strong>, <strong>SFV</strong> and <strong>DT</strong> under its Feature are moved to the Sprint that holds the day the milestone was <strong>Done</strong>, and closed. Every <strong>IQOQ</strong> story is only moved, to the latest of those Sprints: a person verifies and closes it.</li>
    <li>The milestone dates are read from the {name} data (its server is only read). The User Stories are changed on the Time Writing connection on dev.azure.com, with the PAT of the person whose app does it.</li>
    <li>It runs by itself when a person allowed “Digital Platform milestone Sprints”, “Change the state” and “Move to another Sprint or PI” opens the app. Only New or Active stories are changed; a story with open Tasks is moved, not closed.</li>
    <li>Off writes nothing and shows what would be done. Every change is listed in Background jobs and the audit trail.</li>
    <li><strong>Last run</strong> and <strong>Next run</strong> are of this computer only: kept in this browser or desktop app, never in Git or a backup, and not shared with others.</li>
  </ul>}>
    <SettingsSummary rows={[
      ['Automatic updates', used.on ? 'On' : 'Off — preview only, nothing is written'],
      ['Only milestones done on or after', used.from ? dayText(used.from) : 'Every done milestone'],
      [used.on ? 'Due now' : 'Would be done now', planLine],
      ['Last run on this computer', last ? `${formatDateTime(last.at)} · ${lastRunText(last, running)}` : 'Not recorded on this computer', lastJob ? <button type="button" className="text-button" onClick={() => showJob(lastJob)}>Show in Background jobs →</button> : null],
      ['Next run on this computer', nextLine],
    ]} />
    <div className="button-row"><button type="button" className="ghost" disabled={Boolean(blocked)} title={blocked || undefined} onClick={() => setEditing(true)}>Edit automatic updates…</button><button type="button" className="ghost" disabled={!view.ready} onClick={() => setListing(true)}>Show the list</button><WriteBlocked reason={blocked} /></div>
    {!view.ready && !view.sprintsError && <p className="muted">Show the list needs the {name} data and the Time Writing data loaded on this computer.</p>}
    {pending && !blocked && git && ['saving', 'synced', 'error', 'conflict'].includes(git.status) && git.message && <Notice tone={git.status === 'error' || git.status === 'conflict' ? 'error' : git.status === 'synced' ? 'success' : 'info'}>{git.message}</Notice>}
    {editing && <DpMilestoneSprintsEditor name={name} used={used} totals={view.ready ? totalsText(totals) : ''} onSave={save} onClose={() => setEditing(false)} />}
    {listing && <Modal eyebrow={eyebrow} title={`Milestone User Stories of the ${name} releases`} wide form={false} onClose={() => setListing(false)}>
      <DataTable id={isDp ? 'dp-milestone-sprints-plan' : `dp-milestone-sprints-plan:${stream}`} groupFilter={false} columns={planColumns} rows={rowsOf(view.plans)} rowKey={(row) => row.key} exportName={`${name} milestone Sprints`} empty={`No ${name} release is loaded.`} />
      <div className="modal-actions"><button type="button" className="ghost" onClick={() => setListing(false)}>Close</button></div>
    </Modal>}
  </Panel>
}

function DpMilestoneSprintsEditor({ name, used, totals, onSave, onClose }: { name: string; used: DpMilestoneSprintSettings; totals: string; onSave: (next: DpMilestoneSprintSettings) => void; onClose: () => void }) {
  const [on, setOn] = useState(used.on)
  const [from, setFrom] = useState(used.from ?? '')
  const switchingOn = on && !used.on
  return <Modal eyebrow="SETTINGS · STREAM OPTIONS" title={`${name} milestone Sprints`} onClose={onClose}>
    <form onSubmit={(event) => { event.preventDefault(); onSave({ on, ...(from ? { from } : {}) }) }}>
      <label>Automatic updates<select aria-label="Automatic updates" value={on ? 'on' : 'off'} onChange={(event) => setOn(event.target.value === 'on')}><option value="off">Off — preview only, nothing is written</option><option value="on">On — move and close by itself</option></select></label>
      <label>Only milestones done on or after<input type="date" aria-label="Only milestones done on or after" value={from} onChange={(event) => setFrom(event.target.value)} /><small>Empty: every done milestone. A milestone done before this day is left alone.</small></label>
      {switchingOn && <Notice tone="warning">From now on the app moves and closes these User Stories by itself, for every release, when an allowed person opens it.{totals ? ` Now: ${totals}.` : ` What is due now is not known on this computer: the ${name} data and the Time Writing data are not both loaded.`}</Notice>}
      <div className="modal-actions"><button type="button" className="ghost" onClick={onClose}>Cancel</button><button type="submit" className="primary">{switchingOn ? 'Switch on and save to Git' : 'Save to Git'}</button></div>
    </form>
  </Modal>
}
