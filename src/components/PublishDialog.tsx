import { useEffect, useMemo, useState } from 'react'
import { formatDateTime } from '../format'
import { cutSummary, hoursChoicesText, hoursMinPeople, type HoursChoices, type PublishCut } from '../publishData'
import { dayNames, nextOccurrence, offSchedule, scheduleText, type PublishSchedule, type ScheduleMode } from '../publishSchedule'
import { chooseTarget, currentTarget, targetKind } from '../publishTarget'
import { rememberHoursChoices, rememberedHoursChoices, runPublish, useSchedules, writeSchedule, type Prepare } from '../publishRun'
import { publishFileName } from '../standaloneHtml'
import { Modal, Notice, RequiredLegend, RequiredMark } from './ui'

// OND-80, OND-94, OND-96 Publish interactive HTML… (UI-STANDARDS §4: a confirmation pop-up naming what is shared). It
// says how many rows of the page pass the publisher's filters (only those go into the file) and with which filters,
// shows the file it overwrites (Choose another file…) and the page's schedule on this computer — a scheduled run
// publishes with the filters saved with the schedule (Save schedule saves the current ones); Publish now asks for the
// file the first time (or after Choose another file…), then publishes as a Background job (§8) with the current
// filters; Save schedule keeps the schedule on this computer only. pageId / name: the table page or dashboard;
// cut / prepare: the publisher's current filters and the data cut with them.
// hours (OND-144): a dashboard with blocks over the Time Writing hours — the pop-up offers the publisher's choices for
// them (Totals only / By team member, Hide figures from fewer than 3 people, and with the sample loaded, Publish the
// sample hours), the safe ones first (UI-STANDARDS §12) or those last used for this dashboard on this computer; prepare
// cuts the data with the cut and its choices.
export interface PublishHours { sample: boolean; prepare: (cut: PublishCut) => Prepare }
export function PublishDialog({ pageId, name, cut: baseCut, prepare: basePrepare, hours, onClose }: { pageId: string; name: string; cut: PublishCut; prepare: Prepare; hours?: PublishHours; onClose: () => void }) {
  const how = targetKind()
  const [target, setTarget] = useState<string | null | undefined>(undefined)
  const [again, setAgain] = useState(false)
  const saved = useSchedules()[pageId]
  const [draft, setDraft] = useState<PublishSchedule>(() => saved ?? offSchedule(new Date()))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [choice, setChoice] = useState<HoursChoices>(() => rememberedHoursChoices(pageId))
  const offered = Boolean(hours) && baseCut.kind === 'dashboard'
  const cut: PublishCut = offered && baseCut.kind === 'dashboard' ? { ...baseCut, hours: choice } : baseCut
  const prepare = offered && hours ? hours.prepare(cut) : basePrepare
  const choose = (change: Partial<HoursChoices>) => { setChoice((current) => ({ ...current, ...change })); setNote('') }
  // The data as it would be published now (the counts and the filters it is cut with), or why it cannot be.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- worked out again only when the hours choices change
  const preview = useMemo(() => { try { return { data: prepare(new Date(), false), problem: '' } } catch (failure) { return { data: null, problem: failure instanceof Error ? failure.message : String(failure) } } }, [choice.names, choice.hideSmall, choice.sample])
  useEffect(() => { let live = true; void currentTarget(pageId).then((value) => { if (live) setTarget(value) }, () => { if (live) setTarget(null) }); return () => { live = false } }, [pageId])
  const data = preview.data
  const rows = data?.meta.rows ?? 0, all = data?.meta.all ?? 0
  const filters = data ? cutSummary(data) : ''
  const scheduleReason = how === 'download' ? 'This browser cannot write to a chosen file (no File System Access), so it cannot publish on a schedule: use the desktop app, or Chrome or Edge.' : !target ? 'Choose the file first: Publish now asks where to save it.' : ''
  const set = (change: Partial<PublishSchedule>) => { setDraft((current) => ({ ...current, ...change })); setNote('') }
  const publish = async () => {
    setBusy(true); setError('')
    try {
      if (how !== 'download' && (!target || again)) { const chosen = await chooseTarget(pageId, name); if (!chosen) { setBusy(false); return } setTarget(chosen) }
      if (offered) rememberHoursChoices(pageId, choice)
      runPublish({ pageId, name, prepare, interactive: true })
      onClose()
    } catch (failure) { setError(`The file could not be chosen: ${failure instanceof Error ? failure.message : String(failure)}`); setBusy(false) }
  }
  const saveSchedule = () => {
    const now = new Date()
    if (offered) rememberHoursChoices(pageId, choice)
    writeSchedule(pageId, () => draft.mode === 'off' ? undefined : { mode: draft.mode, day: draft.day, time: draft.time, setAt: now.toISOString(), cut, cutText: offered ? `${filters}; ${hoursChoicesText(choice)}` : filters })
    const next = nextOccurrence(draft, now)
    setNote(draft.mode === 'off' ? 'No scheduled publish on this computer.' : `Saved on this computer with your current filters: ${scheduleText(draft)}${next ? `, next on ${formatDateTime(next.toISOString())}` : ''}.`)
  }
  return <Modal eyebrow={`ON-DEMAND · ${name.toUpperCase()}`} title="Publish interactive HTML" guard={false} onClose={() => { if (!busy) onClose() }}>
    <form className="pgb-form publish-form" noValidate onSubmit={(event) => { event.preventDefault(); void publish() }}>
      {data ? <Notice tone="warning" className="publish-warning"><strong>This file contains the {rows} row{rows === 1 ? '' : 's'} of {name} that pass your filters.</strong> Anyone who receives it can read them. (Your filters: {filters}; {rows} of {all} row{all === 1 ? '' : 's'}; hidden rows are never published. An interactive dashboard that works offline — the charts, your filters to narrow further within these rows, the rows table — with who published it and when; no token or password.)</Notice>
        : <Notice tone="error">{preview.problem}</Notice>}
      {data?.meta.notes.map((entry) => <p key={entry} className="muted">{entry}</p>)}
      {offered && hours && <fieldset className="publish-schedule publish-hours"><legend>Time Writing hours</legend>
        <div className="publish-modes">
          <label className="check"><input type="radio" name="publish-hours" checked={!choice.names} onChange={() => choose({ names: false })} />Totals only, without names</label>
          <label className="check"><input type="radio" name="publish-hours" checked={choice.names} onChange={() => choose({ names: true })} />By team member, with names</label>
        </div>
        {choice.names && <Notice tone="warning" className="publish-names-warning"><strong>This file will contain the Time Writing hours of named team members.</strong> Anyone who receives the file can open it and read each person’s hours — also people who may not see Team overview in the app. Its header says so.</Notice>}
        <label className="check"><input type="checkbox" checked={choice.hideSmall && !choice.names} disabled={choice.names} onChange={(event) => choose({ hideSmall: event.target.checked })} />Hide figures from fewer than {hoursMinPeople} people</label>
        <small>{choice.names ? 'Not with names: the file holds each person’s hours.' : `A figure from fewer than ${hoursMinPeople} people, and every total that includes one, reads “fewer than ${hoursMinPeople} people”; its hours are not in the file.`}</small>
        {hours.sample && <>
          <label className="check"><input type="checkbox" checked={choice.sample} onChange={(event) => choose({ sample: event.target.checked })} />Publish the sample hours, marked as sample data</label>
          <small>The synthetic sample is loaded: its hours are made up. Unticked, the blocks over the hours are left out; ticked, the file shows a Sample data banner.</small>
        </>}
        <small>Remembered for this dashboard on this computer. A scheduled publish uses the choices saved with its schedule, else these safe ones: totals only, small groups hidden, no sample hours.</small>
      </fieldset>}
      <div className="publish-target">
        <strong>File</strong>
        {how === 'download' ? <p>This browser cannot write to a chosen file (or its policy blocks it): Publish now downloads <code>{publishFileName(name)}</code> to your Downloads folder instead.</p>
          : target === undefined ? <p className="muted" role="status">Looking for the file…</p>
          : target && !again ? <p><code>{target}</code> — overwritten by each publish.{' '}<button type="button" className="text-button" onClick={() => setAgain(true)}>Choose another file…</button></p>
          : <p>{again ? 'Publish now asks for the file again.' : 'Not chosen yet: Publish now asks where to save it'} (suggested <code>{publishFileName(name)}</code>); {how === 'desktop' ? 'the app remembers the folder and name for this page on this computer.' : 'this browser remembers it for this page.'}</p>}
      </div>
      <fieldset className="publish-schedule" disabled={Boolean(scheduleReason)} title={scheduleReason || undefined}><legend>Schedule (on this computer)</legend>
        {draft.mode !== 'off' && <RequiredLegend />}
        <div className="publish-modes">{(['off', 'daily', 'weekly'] as ScheduleMode[]).map((mode) => <label key={mode} className="check"><input type="radio" name="publish-mode" checked={draft.mode === mode} onChange={() => set({ mode })} />{mode === 'off' ? 'Off' : mode === 'daily' ? 'Daily' : 'Weekly'}</label>)}</div>
        {draft.mode !== 'off' && <div className="form-row">
          {draft.mode === 'weekly' && <label>Day<select aria-label="Day" value={draft.day} onChange={(event) => set({ day: Number(event.target.value) })}>{dayNames.map((day, index) => <option key={day} value={index}>{day}</option>)}</select></label>}
          <label><span className="field-label">At<RequiredMark /></span><input type="time" aria-label="Time" required value={draft.time} onChange={(event) => { if (/^\d{2}:\d{2}$/.test(event.target.value)) set({ time: event.target.value }) }} /></label>
        </div>}
        <small className="publish-schedule-filters">A scheduled run publishes the rows that pass the filters saved with the schedule, not those on screen then. Save schedule saves your current filters with it{data ? ` (${filters})` : ''}; Publish now always uses your current filters.</small>
        {saved?.cutText && <small role="status">Saved with the schedule: {saved.cutText}.</small>}
        <small>Runs only while the app is open here (the desktop app, or this browser tab while it may still write the file); a run missed while it was closed runs at the next start. Kept on this computer only, never in Git. Results and failures go to Background jobs; a failure also shows on the page.</small>
        {saved?.lastRun && <small role="status">Last scheduled run {formatDateTime(saved.lastRun)}: {saved.lastOk === false ? `failed — ${saved.lastText ?? ''}` : saved.lastText ?? 'done'}.</small>}
        <div><button type="button" className="ghost" onClick={saveSchedule}>Save schedule</button>{note && <small role="status"> {note}</small>}</div>
      </fieldset>
      {scheduleReason && <small>{scheduleReason}</small>}
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions"><button type="button" className="ghost" disabled={busy} onClick={onClose}>Cancel</button><button className="primary" disabled={busy || !data}>{busy ? 'Publishing…' : 'Publish now'}</button></div>
    </form>
  </Modal>
}
