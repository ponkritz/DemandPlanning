import { useState } from 'react'
import { recordJob, runInBackground } from '../backgroundJobs'
import { editWorkItem, hoursChangedSince, readWorkItemForEdit } from '../azureDevOps'
import { appLockRules } from '../planningLock'
import { sharedTimeScopes, type CapacitySettings, type SharedTimeScope } from '../capacity'
import { askConfirm } from '../confirm'
import { downloadXlsx } from '../download'
import { formatDate, formatHours, monthName } from '../format'
import { calendarKey, countedDays, isCalendarDate, isWeekend, maxTypeLength, normalizeHolidayCalendar, type CalendarDay } from '../holidayCalendar'
import { calendarRows, holidayTaskRows, mergeCalendar, readCalendarFile, scopeLabel, type CalendarUpload, type HolidayTaskRow, weekday, withHolidayList } from '../holidayCalendarFile'
import { readSheets, uploadAccept, uploadName } from '../bulkUpload'
import type { AzureWorkspace } from '../useAzureWorkspace'
import { useWriteBlock } from '../useCan'
import { writeXlsx } from '../xlsx'
import { DataTable, type DataColumn } from './DataTable'
import { HolidayCalendarView } from './HolidayCalendarView'
import { FileButton, Modal, Notice, RequiredLegend, RequiredMark, Segmented, TablePanel, WriteBlocked } from './ui'

// CAP-132…CAP-143: the Holiday Calendar — the public holidays and wellness days per region, by date: uploaded from
// Excel or CSV or typed here, saved to Git at once, and the month hours and the list of holidays they give the holiday
// Tasks, written to Azure DevOps only for the rows the person ticks.
const eyebrow = 'HOLIDAY CALENDAR'
// Saves the days and keeps the pop-up open with the reason when that fails. blocked: why this person cannot save now.
type SaveDays = (days: CalendarDay[], detail: string) => Promise<void>
function useSave(onSave: SaveDays, onClose: () => void) {
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState('')
  async function save(days: CalendarDay[], detail: string) {
    setSaving(true); setFailed('')
    try { await onSave(days, detail); onClose() } catch (failure) { setFailed(`Not saved: ${failure instanceof Error ? failure.message : String(failure)}`); setSaving(false) }
  }
  return { saving, failed, save }
}

export function HolidayCalendarPanel({ settings, month, azure, blocked, onSave }: { settings: CapacitySettings; month: string; azure: AzureWorkspace; blocked: string; onSave: SaveDays }) {
  const days = settings.holidayCalendar ?? []
  const [editing, setEditing] = useState<CalendarDay | 'new' | null>(null)
  const [view, setView] = useState<'month' | 'year' | 'list'>('month')
  const [uploading, setUploading] = useState(false)
  const [writing, setWriting] = useState(false)
  async function remove(day: CalendarDay) {
    if (!(await askConfirm({ eyebrow, title: `Remove ${day.name}?`, body: `${formatDate(day.date)} is taken out of the calendar for ${scopeLabel(day.scope)}.`, action: 'Remove day', danger: true }))) return
    await onSave(days.filter((entry) => calendarKey(entry) !== calendarKey(day)), `Removed ${day.name} (${day.date}, ${scopeLabel(day.scope)}) from the holiday calendar`).catch((failure) => recordJob('holiday-calendar', 'Holiday Calendar', { text: `Not saved: ${failure instanceof Error ? failure.message : String(failure)}`, failed: true }))
  }
  const columns: DataColumn<CalendarDay>[] = [
    { id: 'date', label: 'Date', value: (day) => day.date, render: (day) => formatDate(day.date) },
    { id: 'weekday', label: 'Day', value: (day) => weekday(day.date) },
    { id: 'name', label: 'Holiday', value: (day) => day.name },
    { id: 'type', label: 'Type', value: (day) => day.type },
    { id: 'scope', label: 'Region', value: (day) => scopeLabel(day.scope) },
    { id: 'hours', label: 'Taken off (h)', align: 'right', value: (day) => countedDays([day], settings.hoursPerDay)[0]?.hours ?? 0 },
    ...(blocked ? [] : [{ id: 'actions', label: 'Actions', sortable: false, export: false, render: (day) => <div className="button-row nowrap"><button type="button" className="ghost" aria-label={`Edit ${day.name}`} onClick={() => setEditing(day)}>Edit</button><button type="button" className="text-button danger-text" aria-label={`Remove ${day.name}`} onClick={() => void remove(day)}>Remove</button></div> } as DataColumn<CalendarDay>]),
  ]
  return <TablePanel className="holiday-calendar" eyebrow="PUBLIC HOLIDAYS AND WELLNESS DAYS" title="Holidays per region" count={`${days.length} ${days.length === 1 ? 'day' : 'days'}`} action={<Segmented label="Calendar view" options={[{ key: 'month', label: 'Month' }, { key: 'year', label: 'Year' }, { key: 'list', label: 'List' }]} value={view} onChange={setView} />}
    info={<ul><li>The public holidays and wellness days of each region. Each person loses only the days between their first and last day.</li><li>A month with days here uses them instead of the hours of its holiday Tasks. Other months still use the Tasks.</li><li><strong>Month</strong> and <strong>Year</strong> show one calendar per region, with the days for everyone in each. Choose a marked day to change it.</li><li>The type is for information only. <strong>Update holiday Tasks…</strong> writes every day to the region's Public Holidays Task.</li><li>Each day takes off one full working day (Funded hours per day). A day on a Saturday or Sunday takes nothing off.</li></ul>}>
    <div className="button-row"><button type="button" className="primary" disabled={Boolean(blocked)} title={blocked || undefined} onClick={() => setEditing('new')}>＋ Add day…</button>
        <button type="button" className="ghost" disabled={Boolean(blocked)} title={blocked || undefined} onClick={() => setUploading(true)}>Upload calendar…</button>
        <button type="button" className="ghost" onClick={() => downloadXlsx(writeXlsx([{ name: 'Holiday calendar', rows: calendarRows(days) }]), 'holiday-calendar.xlsx')}>{days.length ? 'Download Excel' : 'Download Excel template'}</button>
        {days.length > 0 && !blocked && <button type="button" className="ghost" onClick={() => setWriting(true)}>Update holiday Tasks…</button>}</div>
    <WriteBlocked reason={blocked} />
    {view !== 'list' ? <HolidayCalendarView key={view} days={days} year={view === 'year'} month={month} onOpen={setEditing} /> : <DataTable id="admin:holiday-calendar" columns={columns} rows={days} rowKey={calendarKey} exportName="Holiday calendar" defaultSort={{ id: 'date' }}
      empty="No days yet. Upload a calendar, or add a day." />}
    {editing && <DayDialog day={editing === 'new' ? undefined : editing} days={days} blocked={blocked} onClose={() => setEditing(null)} onSave={onSave} />}
    {uploading && <UploadDialog days={days} onClose={() => setUploading(false)} onSave={onSave} />}
    {writing && <TasksDialog settings={settings} azure={azure} onClose={() => setWriting(false)} />}
  </TablePanel>
}

function DayDialog({ day, days, blocked, onClose, onSave }: { day?: CalendarDay; days: CalendarDay[]; blocked: string; onClose: () => void; onSave: SaveDays }) {
  const saver = useSave(onSave, onClose)
  const [date, setDate] = useState(day?.date ?? '')
  const [name, setName] = useState(day?.name ?? '')
  const [type, setType] = useState(day?.type ?? '')
  const types = [...new Set(days.map((entry) => entry.type).filter(Boolean))].sort()
  const [scope, setScope] = useState<SharedTimeScope | ''>(day?.scope ?? '')
  const [error, setError] = useState('')
  function save(event: React.FormEvent) {
    event.preventDefault()
    if (!date || !name.trim() || !scope) { setError('Enter the date, the name and the region.'); return }
    const next: CalendarDay = { date, name: name.trim(), type: type.trim(), scope }
    const others = day ? days.filter((entry) => calendarKey(entry) !== calendarKey(day)) : days
    const taken = others.find((entry) => calendarKey(entry) === calendarKey(next))
    if (taken) { setError(`${formatDate(date)} is already “${taken.name}” for ${scopeLabel(scope)}. Change that day instead.`); return }
    void saver.save(normalizeHolidayCalendar([...others, next]), `${day ? 'Changed' : 'Added'} ${next.name} (${date}, ${scopeLabel(scope)}) in the holiday calendar`)
  }
  return <Modal eyebrow={eyebrow} title={day ? `Change ${day.name}` : 'Add a day'} form onClose={onClose}>
    <form onSubmit={save}>
      <RequiredLegend />
      <label><span className="field-label">Date<RequiredMark /></span><input type="date" aria-label="Date" aria-required="true" value={date} onChange={(event) => { setDate(event.target.value); setError('') }} />{isCalendarDate(date) && <small className={isWeekend(date) ? 'warning-text' : 'muted'}>{weekday(date, 'long')}{isWeekend(date) && ': a Saturday or Sunday takes nothing off'}.</small>}</label>
      <label><span className="field-label">Holiday<RequiredMark /></span><input aria-label="Holiday" aria-required="true" maxLength={120} value={name} onChange={(event) => { setName(event.target.value); setError('') }} /></label>
      <label>Type<input list="holiday-types" maxLength={maxTypeLength} value={type} onChange={(event) => setType(event.target.value)} /><datalist id="holiday-types">{types.map((entry) => <option key={entry} value={entry} />)}</datalist><small className="muted">Optional, in your own words. For information only.</small></label>
      <label><span className="field-label">Region<RequiredMark /></span><select aria-label="Region" aria-required="true" value={scope} onChange={(event) => { setScope(event.target.value as SharedTimeScope); setError('') }}><option value="">Choose…</option>{sharedTimeScopes.map((key) => <option key={key} value={key}>{scopeLabel(key)}</option>)}</select></label>
      {(error || saver.failed) && <Notice tone="error">{error || saver.failed}</Notice>}
      <WriteBlocked reason={blocked} />
      <div className="modal-actions"><button type="button" className="ghost" onClick={onClose}>Cancel</button><button className="primary" disabled={saver.saving || Boolean(blocked)}>{saver.saving ? 'Saving…' : day ? 'Save day' : 'Add day'}</button></div>
    </form>
  </Modal>
}

function UploadDialog({ days, onClose, onSave }: { days: CalendarDay[]; onClose: () => void; onSave: SaveDays }) {
  const saver = useSave(onSave, onClose)
  const [file, setFile] = useState('')
  const [read, setRead] = useState<CalendarUpload | null>(null)
  async function choose(chosen: File | undefined) {
    if (!chosen) return
    setFile(uploadName(chosen.name)); setRead(null)
    try { setRead(readCalendarFile(await readSheets(chosen))) } catch (failure) { setRead({ days: [], problems: [failure instanceof Error ? failure.message : String(failure)] }) }
  }
  const merged = read && !read.problems.length ? mergeCalendar(days, read.days) : null
  return <Modal eyebrow={eyebrow} title="Upload a calendar" wide onClose={onClose}>
    <p>Excel (.xlsx) or CSV with the columns Date, Holiday and Region. Type is optional: any text, for information only. Day and Hours columns are not used: the day comes from the date, and each day takes off a full working day. The days replace all days of the same year and region, so put every holiday of the year in the file.</p>
    <span className="file-choice"><FileButton label={file ? 'Choose another file…' : 'Choose file…'} inputLabel="Holiday calendar file" accept={uploadAccept} onFile={(chosen) => void choose(chosen)} />{file && <span className="muted"> {file}</span>}</span>
    {read && read.problems.length > 0 && <Notice tone="error"><strong>Nothing can be saved yet.</strong><ul>{read.problems.slice(0, 20).map((problem) => <li key={problem}>{problem}</li>)}</ul>{read.problems.length > 20 && <p>And {read.problems.length - 20} more.</p>}</Notice>}
    {merged && <Notice><strong>{read!.days.length} {read!.days.length === 1 ? 'day' : 'days'} read.</strong><ul>{merged.summary.map((line) => <li key={line}>{line}</li>)}</ul></Notice>}
    {saver.failed && <Notice tone="error">{saver.failed}</Notice>}
    <div className="modal-actions"><button type="button" className="ghost" onClick={onClose}>Cancel</button><button type="button" className="primary" disabled={!merged || saver.saving} title={merged ? undefined : 'Choose a file first.'} onClick={() => merged && void saver.save(merged.days, `Uploaded the holiday calendar from ${file}: ${merged.summary.join('; ')}`)}>{saver.saving ? 'Saving…' : 'Save calendar'}</button></div>
  </Modal>
}

const effortText = (plan: number | undefined, actual: number | undefined) => `${plan == null ? '—' : formatHours(plan)} / ${actual == null ? '—' : formatHours(actual)}`
// CAP-134, CAP-143: the hours that differ and the list of holidays, in one write over the version just read.
async function saveHolidayTask(azure: AzureWorkspace, row: HolidayTaskRow) {
  const config = azure.config!, task = row.task!, now = await readWorkItemForEdit(config, azure.pat, task.id)
  const newer = hoursChangedSince(task, now.item, row.effort!)
  if (newer) throw new Error(`the hours changed in Azure DevOps since they were read (${newer}). Refresh, then try again.`)
  const { plan, actual } = row.effort!, text = now.formatted ? null : withHolidayList(now.description, row.month, row.scope, row.days)
  const change = { ...(plan != null && plan !== now.item.originalEstimate ? { originalEstimate: plan } : {}), ...(actual != null && actual !== now.item.completedWork ? { completedWork: actual } : {}), ...(text != null ? { description: text } : {}) }
  return Object.keys(change).length ? editWorkItem(config, azure.pat, task.id, now.rev, change, appLockRules) : now.item
}
function TasksDialog({ settings, azure, onClose }: { settings: CapacitySettings; azure: AzureWorkspace; onClose: () => void }) {
  const write = useWriteBlock()
  const [selected, setSelected] = useState<string[]>([])
  const rows = holidayTaskRows(azure.items, settings)
  const why = (row: HolidayTaskRow) => row.blocked || (row.same && !row.list ? row.formatted ? 'Hours up to date; the description has formatting, so the list is not added' : 'Up to date' : '')
  const picked = rows.filter((row) => selected.includes(row.key) && !why(row))
  const blocked = azure.isSample ? 'Synthetic sample data is loaded: nothing is saved to Azure DevOps.' : !azure.config || !azure.pat.trim() ? 'Connect the Time Writing connection (with its PAT) to save to Azure DevOps.' : write.why('work.hours') || write.why('work.edit')
  const columns: DataColumn<HolidayTaskRow>[] = [
    { id: 'month', label: 'Month', value: (row) => row.month, render: (row) => monthName(row.month) },
    { id: 'scope', label: 'Region', value: (row) => scopeLabel(row.scope) },
    { id: 'task', label: 'Task', value: (row) => row.task?.title, render: (row) => row.task ? <a href={row.task.url} target="_blank" rel="noreferrer" title={row.task.title}>#{row.task.id}</a> : '—' },
    { id: 'days', label: 'Holidays', value: (row) => row.days.map((day) => `${Number(day.date.slice(8))} ${day.name}`).join(', ') },
    { id: 'now', label: 'Now (h)', align: 'right', value: (row) => row.task?.originalEstimate, render: (row) => row.task ? effortText(row.task.originalEstimate, row.task.completedWork) : '—' },
    { id: 'next', label: 'New (h)', align: 'right', value: (row) => row.hours, render: (row) => row.effort && !row.blocked ? effortText(row.effort.plan ?? row.task?.originalEstimate, row.effort.actual ?? row.task?.completedWork) : formatHours(row.hours) },
    { id: 'status', label: 'Status', value: (row) => why(row) || (row.same ? 'Add the list' : row.list ? 'Update hours and list' : 'Update hours') },
  ]
  function save() {
    const started = runInBackground('holidays:tasks', `Holidays of ${picked.length} ${picked.length === 1 ? 'Task' : 'Tasks'}`, async (progress) => {
      const saved: Awaited<ReturnType<typeof saveHolidayTask>>[] = [], failed: string[] = []
      for (const row of picked) {
        progress(`Saving #${row.task!.id} (${saved.length + failed.length + 1} of ${picked.length})…`)
        try { saved.push(await saveHolidayTask(azure, row)) }
        catch (failure) { failed.push(`#${row.task!.id}: ${failure instanceof Error ? failure.message : 'update failed'}`) }
      }
      if (saved.length) azure.applyWorkItems(saved, 'Update Azure effort', `Hours and holidays from the holiday calendar: ${saved.map((item) => `#${item.id}`).join(', ')}.`)
      return { text: `${saved.length} of ${picked.length} holiday Tasks updated.${failed.length ? ` Not saved: ${failed.join(' ')}` : ''}`, failed: failed.length > 0 }
    })
    if (started) onClose()
  }
  return <Modal eyebrow="AZURE DEVOPS WRITE" title="Update holiday Tasks" full onClose={onClose}>
    <div><div className="modal-scroll"><p>Writes the hours and the list of holidays of each month to its holiday Task in Azure DevOps. The list goes into the description; other text there stays. Now and New are planned / actual.</p>
    <DataTable id="admin:holiday-tasks" columns={columns} rows={rows} rowKey={(row) => row.key} groupFilter={false} defaultSort={{ id: 'month' }}
      selection={{ selected, onChange: setSelected, label: (row) => `${monthName(row.month)}, ${scopeLabel(row.scope)}`, blocked: why }} empty="The calendar has no days." /></div>
    <WriteBlocked reason={blocked} />
    <div className="modal-actions"><button type="button" className="ghost" onClick={onClose}>Cancel</button><button type="button" className="primary" disabled={Boolean(blocked) || !picked.length} title={blocked || (picked.length ? undefined : 'Tick the Tasks to update.')} onClick={save}>Update Tasks ({picked.length})</button></div></div>
  </Modal>
}
