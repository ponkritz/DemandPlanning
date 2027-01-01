import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Modal, Notice, Panel, Segmented, TablePanel, WriteBlocked } from './ui'
import { DataTable, type DataColumn } from './DataTable'
import { absenceStoryType } from '../myWork'
import { createFeatureLeaveTask, saveLeaveTask } from '../leaveCalendarSave'
import { rulesOf } from '../bucketRules'
import { runInBackground } from '../backgroundJobs'
import { utcToday } from '../businessTime'
import { capacityContext, profileOf } from '../capacity'
import { formatDate, formatHours, monthName } from '../format'
import { calendarDaysFor, isWeekend } from '../holidayCalendar'
import { monthCells, weekday } from '../holidayCalendarFile'
import { dayCount, daysText, everyonesLeave, leaveEffort, leaveKinds, myLeave, sameDays, shortDays, toggleDay, type LeaveDraft, type LeaveKind, type PersonLeave } from '../leaveCalendar'
import { setLeaveGuard } from '../leaveGuard'
import { teamPeople } from '../people'
import type { Access } from '../useAccess'
import type { AzureWorkspace } from '../useAzureWorkspace'
import { useWriteBlock } from '../useCan'
import type { MyWork } from '../useMyWork'
import type { PageProps } from '../pages/types'

const heads = monthCells('2027-02').slice(0, 7).map((date) => weekday(date!, 'short').slice(0, 2))
const views = [{ key: 'mine', label: 'My leave' }, { key: 'everyone', label: 'Everyone' }] as const
type View = typeof views[number]['key']
const letter: Record<LeaveKind, string> = { PTO: 'PTO', 'Sick Leave': 'SICK', 'Unplanned Leave': 'U' }
const tone: Record<LeaveKind, string> = { PTO: '', 'Sick Leave': ' is-other', 'Unplanned Leave': ' is-unplanned' }

// CAP-144…CAP-152: the Leave Calendar — a person picks their own leave days; Save writes them, with the hours, to their
// leave Tasks. It always shows the person themselves (no person picker); everyone's dates need the right leave.all.
// Shown in a pop-up on Time Writing (onDirty: the pop-up asks about unsaved days) and in Admin → Capacity & time (without
// onDirty: the guard of the app asks).
export interface LeaveCalendarProps { store: PageProps['store']; month: string; azure: AzureWorkspace; my: MyWork; access: Access; settingsWait?: string; onDirty?: (dirty: boolean) => void; onSaved?: () => void }
export function LeaveCalendarPanel({ store, month, azure, my, access, settingsWait, onDirty, onSaved }: LeaveCalendarProps) {
  const [shown, setShown] = useState(month), [view, setView] = useState<View>('mine')
  const step = (by: number) => { const date = new Date(`${shown}-01T00:00:00Z`); date.setUTCMonth(date.getUTCMonth() + by); setShown(date.toISOString().slice(0, 7)) }
  const all = access.can('leave.all'), everyone = all && view === 'everyone'
  // My leave stays mounted behind Everyone, so the days picked there are not lost.
  const nav = <div className="button-row leave-month"><button type="button" className="ghost" aria-label="Previous month" onClick={() => step(-1)}>‹</button><strong aria-live="polite">{monthName(shown)}</strong><button type="button" className="ghost" aria-label="Next month" onClick={() => step(1)}>›</button>
    {all && <Segmented label="Show" options={[...views]} value={view} onChange={setView} />}</div>
  return <>{everyone && <Everyone store={store} azure={azure} month={shown} nav={nav} />}
    <div hidden={everyone}><Mine store={store} azure={azure} my={my} month={shown} nav={nav} viewingAs={Boolean(access.viewingAs)} settingsWait={settingsWait} onDirty={onDirty} onSaved={onSaved} /></div>
  </>
}

function Everyone({ store, azure, month, nav }: { nav: ReactNode; store: PageProps['store']; azure: AzureWorkspace; month: string }) {
  const settings = capacityContext(store.state), found = everyonesLeave(azure.items, month, settings)
  const team = new Set(teamPeople(found.map((person) => person.name), settings)), rows = found.filter((person) => team.has(person.name))
  const columns: DataColumn<PersonLeave>[] = [
    { id: 'name', label: 'Person', value: (row) => row.name },
    { id: 'region', label: 'Region', value: (row) => profileOf(row.name, settings)?.region },
    ...leaveKinds.map((kind) => ({ id: kind, label: kind, value: (row: PersonLeave) => shortDays(row.days[kind]) })),
    { id: 'days', label: 'Days', align: 'right', value: (row) => leaveKinds.reduce((sum, kind) => sum + dayCount(row.days[kind]), 0) },
    { id: 'hours', label: 'Hours (h)', align: 'right', value: (row) => row.hours, render: (row) => formatHours(row.hours) },
    { id: 'undated', label: 'Without dates (h)', align: 'right', value: (row) => row.undated, render: (row) => row.undated ? formatHours(row.undated) : '—' },
  ]
  return <TablePanel title={`Leave of everyone, ${monthName(month)}`} detail="The days of the month on which each person is on leave." action={nav}>
    <DataTable id="leave:everyone" columns={columns} rows={rows} rowKey={(row) => row.name} defaultSort={{ id: 'name' }} exportName="Leave" empty={`No leave in ${monthName(month)}.`} />
  </TablePanel>
}

function Mine({ store, azure, my, month, nav, viewingAs, settingsWait, onDirty, onSaved }: { store: PageProps['store']; azure: AzureWorkspace; my: MyWork; month: string; nav: ReactNode; viewingAs: boolean; settingsWait?: string; onDirty?: (dirty: boolean) => void; onSaved?: () => void }) {
  const write = useWriteBlock(), settings = capacityContext(store.state), today = utcToday()
  const { me, known } = my.self, name = me.name ?? me.email ?? ''
  const [kind, setKind] = useState<LeaveKind>('PTO'), [half, setHalf] = useState(false), [asking, setAsking] = useState(false)
  // The changed months only; every other month shows what its Tasks hold.
  const [drafts, setDrafts] = useState<Record<string, LeaveDraft>>({})
  const savedOf = (entry: string) => { const rows = myLeave(azure.items, me, entry, settings); return { rows, days: Object.fromEntries(rows.map((row) => [row.kind, row.days])) as LeaveDraft } }
  const { rows, days: saved } = savedOf(month), days = drafts[month] ?? saved
  const changed = Object.entries(drafts).flatMap(([entry, draft]) => savedOf(entry).rows.filter((row) => !sameDays(row.days, draft[row.kind])).map((row) => ({ row, days: draft[row.kind] })))
  // CAP-156: after a save without a failure the pop-up closes, unless days were picked while it ran or it was closed already.
  const [saving, setSaving] = useState(false), latest = useRef(drafts), shownHere = useRef(true)
  latest.current = drafts
  useEffect(() => () => { shownHere.current = false }, [])
  const discard = useCallback(() => setDrafts({}), [])
  const dirty = changed.length > 0
  useEffect(() => { if (onDirty) onDirty(dirty); else setLeaveGuard({ count: changed.length, saving: false, monthLabel: monthName(month), where: 'Leave Calendar', discard }) }, [dirty, changed.length, month, discard, onDirty])
  // The pop-up leaves the guard of Time Writing alone.
  useEffect(() => onDirty ? undefined : () => setLeaveGuard(null), [onDirty])
  const profile = profileOf(name, settings), holidays = calendarDaysFor(settings, month, profile?.region, {})
  const current = rows.find((row) => row.kind === kind)!
  const blocked = viewingAs ? 'Read only in View as: nothing is saved.' : azure.isSample ? 'Synthetic sample data is loaded: nothing is saved to Azure DevOps.' : settingsWait || (!azure.config || !azure.pat.trim() ? 'Connect the Time Writing connection (with its PAT) to save to Azure DevOps.' : !me.email ? 'Read your work email from your token first (My settings).' : write.why('work.hours') || write.why('work.edit'))

  // CAP-148: the rows whose actual hours are written only when the person says so; without one, Save does not ask.
  const optional = changed.flatMap(({ row, days: picked }) => { const hours = dayCount(picked) * settings.hoursPerDay; return hours > 0 && leaveEffort(row, hours, false, settings).actual === undefined && leaveEffort(row, hours, true, settings).actual !== undefined ? [{ key: `${row.kind}|${row.month}`, text: `${row.kind}, ${monthName(row.month)}: ${formatHours(hours)} h` }] : [] })

  function save(taken: boolean) {
    setAsking(false)
    const config = azure.config!, pat = azure.pat, jobs = changed, rules = rulesOf(settings), before = drafts
    runInBackground('leave:save', `Save leave of ${jobs.length} ${jobs.length === 1 ? 'Task' : 'Tasks'}`, async (progress) => {
      const done: string[] = [], failed: string[] = [], notes: string[] = []
      let fetch = false
      setSaving(true)
      for (const [index, { row, days: picked }] of jobs.entries()) {
        const label = `${row.kind}, ${monthName(row.month)}`, hours = dayCount(picked) * settings.hoursPerDay, effort = leaveEffort(row, hours, taken, settings)
        progress(`Saving ${label} (${index + 1} of ${jobs.length})…`)
        try {
          if (!row.task) { fetch = true; await createFeatureLeaveTask(config, pat, row, picked, effort, me.email!, (story) => absenceStoryType(story, rules)) }
          else { const result = await saveLeaveTask(config, pat, azure.items, row, picked, effort); notes.push(...result.notes); azure.applyWorkItems(result.items, 'Update Azure effort', `Leave days: ${label}.`) }
          done.push(`${label}: ${daysText(dayCount(picked))} = ${formatHours(hours)} h`)
        } catch (failure) { failed.push(`${label}: ${failure instanceof Error ? failure.message : 'not saved'}`) }
      }
      // A day picked while the save ran stays.
      const left = Object.fromEntries(Object.entries(latest.current).filter(([key, draft]) => draft !== before[key]))
      setSaving(false)
      if (!failed.length) { setDrafts(left); if (shownHere.current && !Object.keys(left).length) onSaved?.() }
      if (fetch) { progress('Refreshing your work…'); await azure.refresh() }
      return { text: [done.length ? `Saved: ${done.join('; ')}.` : '', failed.length ? `Not saved — ${failed.join(' ')}` : '', ...notes].filter(Boolean).join(' '), failed: failed.length > 0 }
    })
  }
  const why = blocked || (saving ? 'Wait until the running save is done.' : '') || (changed.length ? '' : 'Pick or remove a day first.')
  return <Panel className="leave-panel" title="My leave" detail={known ? name : undefined} action={nav}>
    <div className="leave-view">
      <div className="button-row"><Segmented label="Type of leave" options={leaveKinds.map((key) => ({ key, label: key }))} value={kind} onChange={setKind} />
        <Segmented label="Length" options={[{ key: 'full', label: 'Full day' }, { key: 'half', label: 'Half day' }]} value={half ? 'half' : 'full'} onChange={(key) => setHalf(key === 'half')} /></div>
      <div className="holiday-legend">{leaveKinds.map((entry) => <span key={entry}><i className={`holiday-mark${tone[entry]}`} />{entry === 'PTO' ? 'PTO (Planned Time Off)' : entry}</span>)}<span><i className="holiday-mark is-off" />Public holiday</span></div>
      {current.blocked && <Notice tone="warning">{current.blocked}.</Notice>}
      {current.undated && sameDays(days[kind], current.days) && <Notice tone="warning">Your {kind} Task has {formatHours(current.hours)} h without dates. Pick the days; Save then replaces these hours.</Notice>}
      <div className="leave-grid holiday-grid" role="group" aria-label={`Leave days of ${monthName(month)}`}>{heads.map((head) => <span key={head} className="holiday-head" aria-hidden="true">{head}</span>)}
        {monthCells(month).map((date, at) => {
          if (!date) return <span key={`empty-${at}`} />
          const number = Number(date.slice(8)), holiday = holidays.find((day) => day.date === date), now = date === today ? ' is-today' : ''
          const marks = leaveKinds.flatMap((entry) => { const day = days[entry].find((row) => row.date === date); return day ? [{ kind: entry, half: day.half }] : [] })
          const away = (profile?.joinedOn && date < profile.joinedOn) || (profile?.leftOn && date > profile.leftOn)
          const text = `${formatDate(date)}${marks.map((mark) => `: ${mark.kind}${mark.half ? ', half day' : ''}`).join('')}${holiday ? `: ${holiday.name}` : ''}`
          const off = !marks.length && (isWeekend(date) || holiday || away)
          if (off) return <span key={date} className={`holiday-date${holiday ? ' holiday-mark is-off' : ' is-weekend'}${now}`} title={text}>{number}</span>
          return <button key={date} type="button" className={`holiday-date leave-day${marks.length ? ` holiday-mark${tone[marks[0].kind]}` : ''}${now}`} aria-pressed={marks.length > 0} aria-label={text} title={text} disabled={Boolean(blocked || current.blocked)}
            onClick={() => setDrafts((all) => ({ ...all, [month]: toggleDay(all[month] ?? saved, kind, date, half) }))}>{number}{marks.length > 0 && <small>{marks.map((mark) => `${letter[mark.kind]}${mark.half ? ' ½' : ''}`).join(' ')}</small>}</button>
        })}</div>
      <ul className="holiday-names" aria-label="Totals">{rows.filter((row) => row.task || days[row.kind].length || !sameDays(row.days, days[row.kind])).map((row) => { const count = dayCount(days[row.kind]); return <li key={row.kind}><strong>{row.kind}</strong> {daysText(count)} = {formatHours(count * settings.hoursPerDay)} h{row.task && <> · <a href={row.task.url} target="_blank" rel="noreferrer">#{row.task.id}</a></>}{!sameDays(row.days, days[row.kind]) && <span className="muted"> (not saved)</span>}</li> })}</ul>
      <p className="muted">The dates go into the description of your leave Task, also sick days. Everyone who can open the Task in Azure DevOps can read them.</p>
      <WriteBlocked reason={blocked} />
      <div className="button-row leave-actions"><button type="button" className="ghost" disabled={!changed.length || saving} title={saving ? 'Wait until the running save is done.' : changed.length ? undefined : 'Nothing has changed.'} onClick={discard}>Discard changes</button>
        <button type="button" className="primary" disabled={Boolean(why)} title={why || undefined} onClick={() => { if (optional.length) setAsking(true); else save(false) }}>{saving ? 'Saving…' : `Save leave${changed.length ? ` (${changed.length})` : ''}`}</button></div>
      {asking && <Modal eyebrow="LEAVE CALENDAR" title="Add the hours to Actual?" form={false} onClose={() => setAsking(false)}>
        <p>Choose <strong>Save and add to Actual</strong> when you have taken this leave. Otherwise only the planned hours and the dates are saved.</p>
        <ul>{optional.map((entry) => <li key={entry.key}>{entry.text}</li>)}</ul>
        <div className="modal-actions"><button type="button" className="ghost" onClick={() => setAsking(false)}>Cancel</button><button type="button" className="ghost" onClick={() => save(false)}>Save planned only</button><button type="button" className="primary" onClick={() => save(true)}>Save and add to Actual</button></div>
      </Modal>}
    </div>
  </Panel>
}
