import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { isRunning, recordJob } from '../backgroundJobs'
import { formatDateTime, monthName } from '../format'
import { runningText } from '../insightFilters'
import { exportStamp } from '../printExport'
import { collectPage, findPublishParts, outsideTabs, type CollectedPart, type PublishParts } from '../publishCollect'
import { cutReportPage, mergeParts, readPageFilters, hasPeople, minPeople, rememberPeopleChoices, rememberedPeopleChoices, reportCounts, reportTargetId, safePeopleChoices, type CollectedPage, type PageFilter, type PeopleChoices } from '../publishReport'
import { otherRepoReason, readSchedules, runningReason, runPublish, useSchedules, writeSchedule } from '../publishRun'
import { dayNames, isDue, offSchedule, scheduleText, type PublishSchedule, type ScheduleMode } from '../publishSchedule'
import { chooseTarget, currentTarget, targetKind } from '../publishTarget'
import { publishFileName } from '../standaloneHtml'
import { Modal, Notice, RequiredLegend, RequiredMark, WriteBlocked } from './ui'

// PUB-01, PUB-02, PUB-12…PUB-14 Publish interactive HTML… of a report page: a ghost button in the page actions (Page draws
// it first), disabled with the reason when the person may not publish the page (UI-STANDARDS §6: a disabled button says
// why). It reads what the page shows (src/publishCollect.ts) when it is pressed and opens the pop-up (UI-STANDARDS §4):
// what the file contains, the filters, what is left out, People's figures where the page has them (PUB-08), the file
// it overwrites, the Schedule (PUB-18) and Cancel / Publish now, as a Background job (UI-STANDARDS §8). A due schedule
// publishes while the page is drawn (PUB-19, useReportSchedule), with the filters on screen then (PUB-20).

// viewingAs: View as is on (a due scheduled run waits, uncounted, PUB-19). loading: the page's data is still being read or
// fetched (it waits too). data: when the data was fetched, for the file's header (PUB-11).
export interface PublishPage { key: string; name: string; group: string; month?: string; publishedBy: string; reason: string; sample: boolean; viewingAs?: boolean; loading?: boolean; data?: string; repo?: string }
export function PublishPageButton({ page }: { page: PublishPage }) {
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState<{ collected: CollectedPage; filters: PageFilter[]; parts: PublishParts | null } | null>(null)
  const start = () => {
    const root = button.current?.closest('section.content') ?? null
    // PUB-16: a page with tabs published together: its own tiles here, the tabs read by the pop-up.
    const parts = findPublishParts(root)
    setOpen({ collected: collectPage(root, parts ? outsideTabs : undefined), filters: filtersOf(root), parts })
  }
  useReportSchedule(page, button, Boolean(open))
  return <>
    <button ref={button} type="button" className="ghost publish-page-button" disabled={Boolean(page.reason)} title={page.reason || 'Publish what this page shows as one offline interactive HTML file'} onClick={start}>Publish interactive HTML…</button>
    <WriteBlocked reason={page.reason} />
    {open && <PublishReportDialog page={page} own={open.collected} parts={open.parts} filters={open.filters} onClose={() => setOpen(null)} />}
  </>
}

// The page's month (YYYY-MM) as the file names it; the month still running is said to be not finished.
const monthText = (month: string | undefined) => month && `${monthName(month)}${runningText([month])}`
const filtersOf = (root: Element | null): PageFilter[] => { try { return readPageFilters(JSON.parse(root?.getAttribute('data-publish-filters') ?? '[]')) } catch { return [] } }
// PUB-11, PUB-16: the filters of the tabs (once where tabs share them) and the tabs themselves.
const partFilters = (parts: CollectedPart[]): PageFilter[] => {
  const seen = new Set<string>()
  const own = parts.flatMap((part) => part.filters).filter((entry) => { const key = JSON.stringify(entry); return seen.has(key) ? false : Boolean(seen.add(key)) })
  return [...own, ...(parts.length ? [{ label: 'Tabs', values: parts.map((part) => part.label) }] : [])]
}
const sampleReason = (name: string) => `Sample data is shown: load your Azure DevOps data to publish ${name}.`

// PUB-19, PUB-20: the page's schedule on this computer, run while the page is drawn — when it is drawn, when what it
// shows changes and every minute; never while its pop-up is open (paused). A due run publishes once, with the filters on
// screen and the Tabs and People's figures saved with the schedule; while the page shows nothing yet it waits.
function useReportSchedule(page: PublishPage, button: RefObject<HTMLButtonElement | null>, paused: boolean) {
  const id = reportTargetId(page.key)
  const active = (useSchedules()[id]?.mode ?? 'off') !== 'off'
  const latest = useRef({ page, paused })
  useEffect(() => { latest.current = { page, paused } })
  const busy = useRef(false)
  useEffect(() => {
    if (!active || paused || page.viewingAs || page.loading) return
    const root = button.current?.closest('section.content') ?? null
    let live = true, timerOnly = false
    const check = (fromTimer: boolean) => {
      const { page: current } = latest.current
      const schedule = readSchedules()[id], now = new Date()
      if (!live || busy.current || !schedule || !isDue(schedule, now) || isRunning(`publish:${id}`) || (timerOnly && !fromTimer)) return
      const fail = (text: string) => { writeSchedule(id, (entry) => entry && { ...entry, lastRun: now.toISOString(), lastOk: false, lastText: text }); recordJob(`publish:${id}`, `Scheduled publish · ${current.name}`, { text, failed: true }) }
      if (schedule.repo && current.repo && schedule.repo !== current.repo) { fail(otherRepoReason); return }
      if (current.reason) { fail(current.reason); return }
      if (current.sample) { fail(sampleReason(current.name)); return }
      const parts = findPublishParts(root), own = collectPage(root, parts ? outsideTabs : undefined)
      const go = (collected: CollectedPage, filters: PageFilter[]) => {
        if (!collected.tiles.length && !collected.tables.length) return false
        // Another tab may have run it while the tabs were drawn: due is checked again right before it is counted.
        const still = readSchedules()[id]
        if (!still || !isDue(still, new Date())) return true
        writeSchedule(id, (entry) => entry && { ...entry, lastRun: now.toISOString() })
        const choices = schedule.people ?? safePeopleChoices
        runPublish({ pageId: id, name: current.name, interactive: false, scheduled: true, prepare: (at) => cutReportPage(collected, { name: current.name, group: current.group, month: monthText(current.month), filters, publishedBy: current.publishedBy, now: at, at: exportStamp(at), choices, scheduled: true, data: current.data }) })
        return true
      }
      if (!parts) { go(own, filtersOf(root)); return }
      const keys = parts.parts.map((part) => part.key).filter((key) => !schedule.tabs || schedule.tabs.includes(key))
      if (!keys.length) { fail(`None of the tabs saved with the schedule is on ${current.name} any more: open Publish interactive HTML… and save the schedule again.`); return }
      busy.current = true
      void parts.collect(keys).then((found) => {
        busy.current = false
        if (!live) return
        // Drawing the tabs changes the page: an empty result waits for the next minute, not for its own changes.
        timerOnly = !go(mergeParts(own, found), [...filtersOf(root), ...partFilters(found)])
      }, () => { busy.current = false; timerOnly = true })
    }
    const observer = root ? new MutationObserver(() => check(false)) : null
    observer?.observe(root!, { childList: true, subtree: true })
    check(true)
    const timer = window.setInterval(() => { timerOnly = false; check(true) }, 60_000)
    return () => { live = false; observer?.disconnect(); window.clearInterval(timer) }
  }, [id, active, paused, button, page.reason, page.sample, page.viewingAs, page.loading])
}

// PUB-19: the warning of a failed scheduled publish on the page (App passes it to Page, UI-STANDARDS §8).
export function ReportScheduleNotice({ pageKey, name }: { pageKey: string; name: string }) {
  const id = reportTargetId(pageKey), schedule = useSchedules()[id]
  if (!schedule || schedule.mode === 'off' || schedule.lastOk !== false) return null
  // Remove schedule: also for a person who may no longer publish the page (a local delete only).
  return <Notice tone="warning" className="publish-schedule-failed">The scheduled publish of {name}{schedule.lastRun ? ` at ${formatDateTime(schedule.lastRun)}` : ''} failed: {schedule.lastText ?? 'unknown reason'}. <button type="button" className="text-button" onClick={() => writeSchedule(id, () => undefined)}>Remove schedule</button></Notice>
}

// OV-17: a schedule kept for Team overview does not run any more: the page is retired and its tabs are on Team Capacity.
export function RetiredScheduleNotice() {
  const id = reportTargetId('overview'), schedule = useSchedules()[id]
  if (!schedule || schedule.mode === 'off') return null
  return <Notice tone="warning" className="publish-schedule-failed">The scheduled publish of Team overview has stopped: its tabs are on Team Capacity now. Save a schedule in Publish interactive HTML… here. <button type="button" className="text-button" onClick={() => writeSchedule(id, () => undefined)}>Remove the old schedule</button></Notice>
}

function PublishReportDialog({ page, own, parts, filters: pageFilters, onClose }: { page: PublishPage; own: CollectedPage; parts: PublishParts | null; filters: PageFilter[]; onClose: () => void }) {
  // PUB-16: every tab read once when the pop-up opens; all ticked (the product owner's choice, UI-STANDARDS §12 exception).
  const [read, setRead] = useState<CollectedPart[] | null>(parts ? null : [])
  const [ticked, setTicked] = useState<string[]>(() => parts?.parts.map((part) => part.key) ?? [])
  useEffect(() => { if (!parts) return; let live = true; void parts.collect(parts.parts.map((part) => part.key)).then((found) => { if (live) setRead(found) }, () => { if (live) setRead([]) }); return () => { live = false } }, [parts])
  const chosen = useMemo(() => (read ?? []).filter((part) => ticked.includes(part.key)), [read, ticked])
  const collected = useMemo(() => parts ? mergeParts(own, chosen) : own, [parts, own, chosen])
  const filters = useMemo(() => parts ? [...pageFilters, ...partFilters(chosen)] : pageFilters, [parts, pageFilters, chosen])
  const id = reportTargetId(page.key)
  const how = targetKind()
  const [target, setTarget] = useState<string | null | undefined>(undefined)
  const [again, setAgain] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const people = hasPeople(collected)
  const [choice, setChoice] = useState<PeopleChoices>(() => rememberedPeopleChoices(page.key))
  const choose = (change: Partial<PeopleChoices>) => setChoice((current) => ({ ...current, ...change }))
  useEffect(() => { let live = true; void currentTarget(id).then((value) => { if (live) setTarget(value) }, () => { if (live) setTarget(null) }); return () => { live = false } }, [id])
  const prepare = (now: Date) => cutReportPage(collected, { name: page.name, group: page.group, month: monthText(page.month), filters, publishedBy: page.publishedBy, now, at: exportStamp(now), choices: choice, data: page.data })
  const [opened] = useState(() => new Date())
  // eslint-disable-next-line react-hooks/exhaustive-deps -- worked out again only when the choices or the tabs change
  const preview = useMemo(() => prepare(opened), [opened, choice.names, choice.hideSmall, collected, filters])
  const { tables, rows, tiles } = reportCounts(preview)
  // PUB-17: the pop-up keeps to the essentials; the file's header keeps the full notes.
  const shownFilters = preview.meta.cut.filter((entry) => !entry.startsWith('Tabs: '))
  const leftOut = ['charts', ...collected.tables.map((table) => table.name).filter((name) => !preview.page?.tables.some((entry) => entry.name === name))]
  // PUB-14: nothing to publish, or the synthetic sample.
  const problem = parts && read === null ? 'Reading the tabs…' : parts && !ticked.length ? `Tick at least one tab of ${page.name} to publish.` : page.sample ? sampleReason(page.name) : !collected.tiles.length && !collected.tables.length ? `Nothing to publish on ${page.name}: it shows no table or tile.` : ''
  // PUB-18: the schedule on this computer, with the ticked tabs and the People's figures choices (never the filters).
  const saved = useSchedules()[id]
  const [draft, setDraft] = useState<PublishSchedule>(() => saved ?? offSchedule(new Date()))
  const [savedNow, setSavedNow] = useState(false)
  const set = (change: Partial<PublishSchedule>) => { setDraft((current) => ({ ...current, ...change })); setSavedNow(false) }
  const scheduleReason = how === 'download' ? 'This browser cannot write to a chosen file: use the desktop app, or Chrome or Edge, to schedule.' : !target ? 'Choose the file first: Publish now asks where to save it.' : problem && problem !== 'Reading the tabs…' ? problem : ''
  const saveSchedule = () => {
    if (people) rememberPeopleChoices(page.key, choice)
    writeSchedule(id, () => draft.mode === 'off' ? undefined : { mode: draft.mode, day: draft.day, time: draft.time, setAt: new Date().toISOString(), ...(page.repo ? { repo: page.repo } : {}), ...(parts ? { tabs: ticked } : {}), ...(people ? { people: choice } : {}) })
    setSavedNow(true)
  }
  const publish = async () => {
    setBusy(true); setError('')
    try {
      if (how !== 'download' && (!target || again)) { const chosen = await chooseTarget(id, page.name); if (!chosen) { setBusy(false); return } setTarget(chosen) }
      if (people) rememberPeopleChoices(page.key, choice)
      if (runPublish({ pageId: id, name: page.name, prepare, interactive: true })) onClose()
      else { setError(runningReason(page.name)); setBusy(false) }
    } catch (failure) { setError(`The file could not be chosen: ${failure instanceof Error ? failure.message : String(failure)}`); setBusy(false) }
  }
  return <Modal eyebrow={`PUBLISH · ${page.name.toUpperCase()}`} title="Publish interactive HTML" guard={false} onClose={() => { if (!busy) onClose() }}>
    <form className="pgb-form publish-form" noValidate onSubmit={(event) => { event.preventDefault(); void publish() }}>
      {parts && <fieldset className="publish-schedule publish-tabs"><legend>Tabs</legend>
        <div className="publish-modes">{parts.parts.map((part) => <label key={part.key} className="check"><input type="checkbox" checked={ticked.includes(part.key)} disabled={read === null} onChange={(event) => setTicked((current) => event.target.checked ? parts.parts.map((entry) => entry.key).filter((key) => key === part.key || current.includes(key)) : current.filter((key) => key !== part.key))} />{part.label}</label>)}</div>
      </fieldset>}
      {problem === 'Reading the tabs…' ? <p className="muted" role="status">{problem}</p> : problem ? <Notice tone="error">{problem}</Notice>
        : <Notice tone="warning" className="publish-warning"><strong>{tables} table{tables === 1 ? '' : 's'} ({rows} row{rows === 1 ? '' : 's'}) and {tiles} tile{tiles === 1 ? '' : 's'}.</strong> Anyone who receives the file can read them.</Notice>}
      {!problem && shownFilters.length > 0 && <small className="muted">Filters: {shownFilters.join(' · ')}</small>}
      {!problem && <small className="muted">Not in the file: {leftOut.join(', ')}.</small>}
      {!problem && people && <fieldset className="publish-schedule publish-hours publish-people"><legend>People’s figures</legend>
        <div className="publish-modes">
          <label className="check"><input type="radio" name="publish-people" checked={!choice.names} onChange={() => choose({ names: false })} />Totals only</label>
          <label className="check"><input type="radio" name="publish-people" checked={choice.names} onChange={() => choose({ names: true })} />By team member, with names</label>
        </div>
        {choice.names && <Notice tone="warning" className="publish-names-warning"><strong>Each team member’s figures, with names, will be in the file.</strong></Notice>}
        <label className="check"><input type="checkbox" checked={choice.hideSmall && !choice.names} disabled={choice.names} onChange={(event) => choose({ hideSmall: event.target.checked })} />Hide figures from fewer than {minPeople} people</label>
      </fieldset>}
      <div className="publish-target">
        <strong>File</strong>
        {how === 'download' ? <p>Downloads <code>{publishFileName(page.name)}</code>.</p>
          : target === undefined ? <p className="muted" role="status">Looking for the file…</p>
          : target && !again ? <p><code>{target}</code>{' '}<button type="button" className="text-button" onClick={() => setAgain(true)}>Choose another file…</button></p>
          : <p><code>{publishFileName(page.name)}</code> — chosen on Publish now.</p>}
      </div>
      <fieldset className="publish-schedule publish-report-schedule" disabled={Boolean(scheduleReason) || target === undefined}><legend>Schedule</legend>
        {draft.mode !== 'off' && <RequiredLegend />}
        <div className="publish-modes">{(['off', 'daily', 'weekly'] as ScheduleMode[]).map((mode) => <label key={mode} className="check"><input type="radio" name="publish-report-mode" checked={draft.mode === mode} onChange={() => set({ mode })} />{mode === 'off' ? 'Off' : mode === 'daily' ? 'Daily' : 'Weekly'}</label>)}</div>
        {draft.mode !== 'off' && <div className="form-row">
          {draft.mode === 'weekly' && <label>Day<select aria-label="Day" value={draft.day} onChange={(event) => set({ day: Number(event.target.value) })}>{dayNames.map((day, index) => <option key={day} value={index}>{day}</option>)}</select></label>}
          <label><span className="field-label">At<RequiredMark /></span><input type="time" aria-label="Time" required value={draft.time} onChange={(event) => { if (/^\d{2}:\d{2}$/.test(event.target.value)) set({ time: event.target.value }) }} /></label>
        </div>}
        <small className="muted">Runs when you open {page.name} here after that time, with the filters on screen then.</small>
        {savedNow && <small role="status">{draft.mode === 'off' ? 'No schedule.' : `Saved: ${scheduleText(draft)}${saved?.people?.names ? ', by team member, with names' : ''}.`}</small>}
        {saved?.lastRun && <small role="status">Last run {formatDateTime(saved.lastRun)}: {(saved.lastOk === false ? `failed — ${saved.lastText ?? ''}` : saved.lastText ?? 'done').replace(/\.+$/, '')}.</small>}
        <div><button type="button" className="ghost" onClick={saveSchedule}>Save schedule</button></div>
      </fieldset>
      {scheduleReason && scheduleReason !== problem && <small className="publish-schedule-reason">{scheduleReason}</small>}
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions"><button type="button" className="ghost" disabled={busy} onClick={onClose}>Cancel</button><button className="primary" disabled={busy || Boolean(problem)} title={problem || undefined}>{busy ? 'Publishing…' : 'Publish now'}</button></div>
    </form>
  </Modal>
}
