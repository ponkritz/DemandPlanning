import { useState } from 'react'
import { recordJob } from '../backgroundJobs'
import type { CapacitySettings } from '../capacity'
import { formatDate, formatDateTime, monthName } from '../format'
import { lockDaysProblem, reasonMissing, withMonthLock, type LockPatch } from '../monthLockChange'
import { actualsLockDate, actualsLocked, defaultActualsLockDay, defaultPlanLockDay, planLockDate, planningLocked } from '../planningLock'
import type { GitStorage } from '../useGitStorage'
import { GitSyncBar } from './GitStorage'
import { Modal, Notice, Panel, Pill, RequiredLegend, RequiredMark, SettingsSummary } from './ui'

type Kind = { label: 'Planning' | 'Actuals'; dateKey: 'planOn' | 'actualsOn'; flagKey: 'planLocked' | 'actualsLocked' }
const kinds: Kind[] = [{ label: 'Planning', dateKey: 'planOn', flagKey: 'planLocked' }, { label: 'Actuals', dateKey: 'actualsOn', flagKey: 'actualsLocked' }]
type Editing = { what: 'days' } | { what: 'date' | 'lock' | 'undo'; kind: Kind }

// MON-21…MON-24: the lock dates and early locks of the header month, and the default lock days, kept with the capacity
// settings (planning data in Git); every lock is worked out from the current time. Nothing is saved while typing: each
// change is made in a pop-up, and one of a single month asks for its reason.
export function MonthLocksPanel({ capacity, month, now, git, by, onSave }: { capacity: CapacitySettings; month: string; now: Date; git: GitStorage; by: string; onSave: (change: (settings: CapacitySettings) => CapacitySettings, detail: string) => void }) {
  const [editing, setEditing] = useState<Editing | null>(null)
  const own = capacity.monthLocks?.[month], name = monthName(month)
  const saved = (text: string) => { setEditing(null); recordJob('settings:month-locks', 'Month locks', { text: `${text} Save to Git so everyone gets it.` }) }
  const saveMonth = (patch: LockPatch, reason: string, detail: string) => { onSave((settings) => withMonthLock(settings, month, patch, reason, by, new Date().toISOString()), `${detail} — ${reason.trim()}`); saved(`${detail}.`) }
  const saveDays = (plan: number, actuals: number) => {
    onSave((settings) => ({ ...settings, planLockDay: plan, actualsLockDay: actuals }), `Default planning lock day = ${plan}, default actuals lock day = ${actuals}`)
    saved(`Default lock days: plan ${plan}, actuals ${actuals}.`)
  }
  return <Panel eyebrow="MONTH LOCKS" title={`Locks of ${name}`} info={<ul><li>Each month has a last day for its plan and one for its actuals. It locks after midnight UTC.</li><li>Without a date of its own, a month uses the default days below.</li><li>Lock now locks a month early. Set a later last day to reopen it.</li></ul>}
    action={<button type="button" className="ghost" onClick={() => setEditing({ what: 'days' })}>Edit default days…</button>}>
    <GitSyncBar git={git} />
    <SettingsSummary rows={[
      ['Last day to update the plan', `Day ${capacity.planLockDay ?? defaultPlanLockDay} of the month (every month without its own date)`],
      ['Last day to update actuals', `Day ${capacity.actualsLockDay ?? defaultActualsLockDay} of the next month`],
    ]} />
    {kinds.map((kind) => {
      const locked = kind.label === 'Planning' ? planningLocked(capacity, month, now) : actualsLocked(capacity, month, now)
      return <div className="control-card" key={kind.label}><div><strong>{kind.label} of {name}</strong><p>Last day to update: {formatDate(dateOf(kind, capacity, month))}{own?.[kind.dateKey] ? ' (date of this month)' : ' (default)'}{own?.[kind.flagKey] ? ' · locked early' : ''}</p>{own?.updatedAt && <p className="muted">Last change of this month: {own.updatedBy || 'unknown'}, {formatDateTime(own.updatedAt)}{own.reason ? ` — ${own.reason}` : ''}</p>}</div>
        <Pill tone={locked ? 'locked' : 'open'}>{locked ? 'Locked' : 'Open'}</Pill>
        <button type="button" className="ghost" aria-label={`Edit last day of ${kind.label}`} onClick={() => setEditing({ what: 'date', kind })}>Edit last day…</button>
        <button type="button" className="ghost" onClick={() => setEditing({ what: own?.[kind.flagKey] ? 'undo' : 'lock', kind })}>{own?.[kind.flagKey] ? 'Undo early lock…' : 'Lock now…'}</button>
      </div>
    })}
    {editing?.what === 'days' && <LockDaysEditor plan={capacity.planLockDay ?? defaultPlanLockDay} actuals={capacity.actualsLockDay ?? defaultActualsLockDay} onSave={saveDays} onClose={() => setEditing(null)} />}
    {editing && editing.what !== 'days' && <MonthLockEditor what={editing.what} kind={editing.kind} month={month} date={dateOf(editing.kind, capacity, month)} ownDate={Boolean(own?.[editing.kind.dateKey])} onSave={saveMonth} onClose={() => setEditing(null)} />}
  </Panel>
}
const dateOf = (kind: Kind, capacity: CapacitySettings, month: string) => kind.label === 'Planning' ? planLockDate(capacity, month) : actualsLockDate(capacity, month)

function LockDaysEditor({ plan, actuals, onSave, onClose }: { plan: number; actuals: number; onSave: (plan: number, actuals: number) => void; onClose: () => void }) {
  const [draft, setDraft] = useState({ plan: String(plan), actuals: String(actuals) })
  const [error, setError] = useState('')
  const number = (text: string) => text.trim() === '' ? NaN : Number(text)
  const submit = () => {
    const problem = lockDaysProblem(number(draft.plan), number(draft.actuals))
    if (problem) setError(problem); else onSave(number(draft.plan), number(draft.actuals))
  }
  return <Modal eyebrow="SETTINGS · MONTH LOCKS" title="Edit default days" onClose={onClose}>
    <form noValidate onSubmit={(event) => { event.preventDefault(); submit() }}>
      <RequiredLegend />
      <label><span className="field-label">Last day to update the plan<RequiredMark /></span><input aria-label="Last day to update the plan" type="number" required min={1} max={28} value={draft.plan} onChange={(event) => { setError(''); setDraft({ ...draft, plan: event.target.value }) }} /><small className="muted">Day of the month. The plan locks from the next day.</small></label>
      <label><span className="field-label">Last day to update actuals<RequiredMark /></span><input aria-label="Last day to update actuals" type="number" required min={1} max={28} value={draft.actuals} onChange={(event) => { setError(''); setDraft({ ...draft, actuals: event.target.value }) }} /><small className="muted">Day of the next month. The actuals lock from the next day.</small></label>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions"><button type="button" className="ghost" onClick={onClose}>Cancel</button><button type="submit" className="primary">Save</button></div>
    </form>
  </Modal>
}

// One change of the month: its own last day (or back to the default one), Lock now, or Undo early lock. The reason starts
// empty and is required (UI-STANDARDS §12: nothing is filled in for the person).
function MonthLockEditor({ what, kind, month, date, ownDate, onSave, onClose }: { what: 'date' | 'lock' | 'undo'; kind: Kind; month: string; date: string; ownDate: boolean; onSave: (patch: LockPatch, reason: string, detail: string) => void; onClose: () => void }) {
  const [day, setDay] = useState(date)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const name = monthName(month), noun = kind.label === 'Planning' ? 'planning' : 'actuals'
  const save = (patch: LockPatch, detail: string) => { if (!reason.trim()) { setError(reasonMissing); return } onSave(patch, reason, detail) }
  const submit = () => {
    if (what === 'lock') save({ [kind.flagKey]: true }, `${kind.label} of ${month} locked now`)
    else if (what === 'undo') save({ [kind.flagKey]: undefined }, `${kind.label} of ${month} no longer locked early`)
    else if (!day) setError('Not saved: choose the last day.')
    else save({ [kind.dateKey]: day }, `${kind.label} of ${month} locks after ${day}`)
  }
  const title = what === 'lock' ? `Lock ${noun} of ${name}` : what === 'undo' ? `Undo early lock of ${name}` : `Last day of ${noun}, ${name}`
  return <Modal eyebrow="SETTINGS · MONTH LOCKS" title={title} onClose={onClose}>
    <form noValidate onSubmit={(event) => { event.preventDefault(); submit() }}>
      <RequiredLegend />
      {what === 'lock' && <p>Nobody can change the {noun} of {name} after this. To reopen it, choose Undo early lock… here.</p>}
      {what === 'undo' && <p>The {noun} of {name} follow the last day again: {formatDate(date)}.</p>}
      {what === 'date' && <label><span className="field-label">Last day to update<RequiredMark /></span><input aria-label={`${kind.label} last day to update of ${name}`} type="date" required value={day} onChange={(event) => { setError(''); setDay(event.target.value) }} /></label>}
      <label><span className="field-label">Reason for change<RequiredMark /></span><textarea aria-label="Reason for change" required value={reason} onChange={(event) => { setError(''); setReason(event.target.value) }} /></label>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions"><button type="button" className="ghost" onClick={onClose}>Cancel</button>
        {what === 'date' && ownDate && <button type="button" className="ghost" onClick={() => save({ [kind.dateKey]: undefined }, `${kind.label} of ${month}: default lock date`)}>Use default day</button>}
        <button type="submit" className="primary">{what === 'lock' ? `Lock ${noun}` : what === 'undo' ? 'Undo early lock' : 'Save'}</button></div>
    </form>
  </Modal>
}
