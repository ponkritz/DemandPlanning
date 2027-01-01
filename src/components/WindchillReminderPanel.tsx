import { useState } from 'react'
import { runInBackground } from '../backgroundJobs'
import { utcToday } from '../businessTime'
import { formatDate, monthName } from '../format'
import { labelForView, streamNamedBy } from '../streams'
import { useWriteBlock } from '../useCan'
import { useNow } from '../useNow'
import type { WindchillWorkspace } from '../useWindchill'
import { emptyGuide, isLastDay, looksOld, maxCell, maxFilters, newestDocument, parseReminder, picturesOf, remindsFor, serializeReminder, uploadState, type ExportGuide, type GuideFilter, type ReminderFile, type UploadState } from '../windchillReminder'
import type { WindchillView } from '../windchillViews'
import { DataTable, type DataColumn } from './DataTable'
import { MultiSelect } from './MultiSelect'
import { GuideStepsEditor, useGuideSteps } from './GuideStepsEditor'
import { setReminder, useReminder, WindchillGuideDialog, type GuideGit } from './WindchillGuide'
import { EmptyState, Modal, Notice, Pill, RequiredLegend, RequiredMark, TablePanel, WriteBlocked, type Tone } from './ui'

// CON-272…CON-277: Admin → Pages & reports → Reminders — per export whether this month's file is here, the reminder and
// the guide (filters, steps, pictures), saved to Git for everyone.
const eyebrow = 'SETTINGS · REMINDERS'
const stateLabel: Record<UploadState, string> = { uploaded: 'Uploaded', due: 'Not uploaded', late: 'Overdue', off: 'No reminder' }
const stateTone: Record<UploadState, Tone> = { uploaded: 'open', due: 'info', late: 'warning', off: 'neutral' }
interface Row { view: WindchillView; name: string; guide: ExportGuide; on: boolean; uploaded: string; newest: string; old: boolean; state: UploadState }
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`

export function WindchillReminderPanel({ windchill, git, people }: { windchill: WindchillWorkspace; git: GuideGit; people: string[] }) {
  const setup = useReminder(git), today = utcToday(useNow(60000)), right = useWriteBlock().why('windchill.import')
  const blocked = right || (!git.connected ? 'Connect Git storage first.' : git.isSample ? 'Synthetic sample data is loaded: nothing is saved to Git.' : git.readOnly ? 'Your Git storage token can only read: ask for one that can write.' : !setup ? 'Reading the setup from Git…' : setup.error)
  const [editing, setEditing] = useState(''), [viewing, setViewing] = useState(''), [timing, setTiming] = useState(false)
  const file = setup?.file
  const rows: Row[] = windchill.views.filter((view) => view.exportFile && view.showInMenu).map((view) => {
    const source = windchill.sources.find((entry) => entry.viewId === view.id), guide = file?.exports[view.id] ?? emptyGuide(), on = remindsFor(guide, Boolean(streamNamedBy([view.name], 'windchill')))
    const newest = source ? newestDocument(source.rows, source.columns.length ? source.columns : view.columns, today) : ''
    return { view, name: labelForView(view.name, 'windchill'), guide, on, uploaded: source?.fetchedAt.slice(0, 10) ?? '', newest, old: looksOld(newest, today), state: uploadState(on, source?.fetchedAt, today, file?.lastDay ?? 7) }
  })
  const columns: DataColumn<Row>[] = [
    { id: 'name', label: 'Export', value: (row) => row.name },
    { id: 'state', label: monthName(today.slice(0, 7)), value: (row) => stateLabel[row.state], render: (row) => <Pill tone={stateTone[row.state]}>{stateLabel[row.state]}</Pill> },
    { id: 'uploaded', label: 'Last upload', value: (row) => row.uploaded, render: (row) => row.uploaded ? formatDate(row.uploaded) : '—' },
    { id: 'newest', label: 'Newest document', value: (row) => row.newest, render: (row) => row.newest ? <>{formatDate(row.newest)}{row.old && <small className="muted"> before last month: check the file</small>}</> : '—' },
    { id: 'remind', label: 'Reminder', value: (row) => row.on ? 'On' : 'Off' },
    { id: 'audience', label: 'Audience', value: () => file?.people.length ? file.people.join(', ') : 'Everyone who may import' },
    { id: 'guide', label: 'Guide', value: (row) => [plural(row.guide.filters.length, 'filter'), plural(row.guide.steps.length, 'step'), plural(row.guide.steps.filter((step) => step.picture).length, 'picture')].join(' · ') },
    { id: 'actions', label: 'Actions', sortable: false, export: false, render: (row) => <div className="button-row nowrap"><button type="button" className="ghost" aria-label={`Edit the guide of ${row.name}`} disabled={Boolean(blocked)} title={blocked || undefined} onClick={() => setEditing(row.view.id)}>Edit guide…</button><button type="button" className="ghost" aria-label={`Show the guide of ${row.name}`} onClick={() => setViewing(row.view.id)}>Show</button></div> },
  ]
  // The pictures are saved first, then the file that names them; a picture nothing names any more is removed last.
  function save(change: (held: ReminderFile) => ReminderFile, what: string, added: Uint8Array[] = []): Promise<string> {
    const held = file!
    return new Promise((resolve) => {
      const started = runInBackground('windchill-reminder', 'Windchill exports: reminder and guide', async (progress) => {
        try {
          const store = await git.windchillGuide()
          for (const [index, bytes] of added.entries()) { progress(`Saving picture ${index + 1} of ${added.length}…`); await store.savePicture(bytes) }
          progress('Saving to Git…')
          const result = await store.save(serializeReminder(change(held)), what), saved = parseReminder(result.text)
          setReminder(git.accessScope, saved)
          resolve('')
          const left = await store.removeUnused(picturesOf(held)).catch(() => 0)
          return { text: `Saved to Git: ${what}.${left ? ` ${plural(left, 'old picture')} could not be removed from Git.` : ''}` }
        } catch (failure) { const text = `Not saved: ${failure instanceof Error ? failure.message : String(failure)}`; resolve(text); return { text, failed: true } }
      })
      if (!started) resolve('Another save is running. Try again in a moment.')
    })
  }
  const edited = rows.find((row) => row.view.id === editing), shown = rows.find((row) => row.view.id === viewing)
  const who = !file?.people.length ? 'everyone who may import Windchill exports' : file.people.join(', ')
  return <TablePanel className="admin-section windchill-reminder" title="Automatic reminders" count={plural(rows.length, 'export')} detail={`Windchill exports, due by day ${file?.lastDay ?? 7}, and last month’s actuals`} action={<button type="button" className="ghost" disabled={Boolean(blocked)} title={blocked || undefined} onClick={() => setTiming(true)}>Edit audience and last day…</button>} info={<ul><li>Each month the app checks whether a new file was uploaded for each export with a reminder.</li><li>Until then a pop-up at the start and a notice on every page remind {who}. After the last day the notice says overdue.</li><li>Everyone who writes time is reminded of last month’s actuals until they mark them as done or the month is locked.</li><li>The pictures are saved in the Git data repository: everyone who can read it can see them.</li></ul>}>
    <WriteBlocked reason={blocked} />
    <DataTable id="admin:windchill-exports" columns={columns} rows={rows} rowKey={(row) => row.view.id} exportName="Windchill exports" empty={<EmptyState title="No Windchill export is imported yet" detail="Use Import Windchill export in the menu." />} />
    {timing && file && <TimingDialog file={file} people={people} onClose={() => setTiming(false)} onSave={(lastDay, chosen) => save((held) => ({ ...held, lastDay, people: chosen }), 'the reminder')} />}
    {edited && <GuideEditor row={edited} git={git} onClose={() => setEditing('')} onSave={(guide, added) => save((held) => ({ ...held, exports: { ...held.exports, [edited.view.id]: guide } }), `the guide of ${edited.name}`, added)} />}
    {shown && <WindchillGuideDialog view={shown.view} guide={shown.guide} windchill={windchill} git={git} onClose={() => setViewing('')} />}
  </TablePanel>
}

function TimingDialog({ file, people, onSave, onClose }: { file: ReminderFile; people: string[]; onSave: (lastDay: number, people: string[]) => Promise<string>; onClose: () => void }) {
  const [day, setDay] = useState(String(file.lastDay)), [chosen, setChosen] = useState(file.people)
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const valid = isLastDay(Number(day)), names = [...new Set([...people, ...file.people])].filter((name) => !name.includes('@')).sort((a, b) => a.localeCompare(b))
  return <Modal eyebrow={eyebrow} title="Edit audience and last day" onClose={() => { if (!busy) onClose() }}>
    <RequiredLegend />
    <label><span className="field-label">Last day of the month to upload<RequiredMark /></span><input type="number" required min={1} max={28} step={1} value={day} onChange={(event) => setDay(event.target.value)} /><small className="muted">1 to 28. After this day the reminder says overdue.</small></label>
    <MultiSelect label="Audience" people options={names.map((name) => [name, name])} value={chosen} onChange={setChosen} emptyLabel="Everyone who may import" search />
    <p className="muted">For all Windchill exports. Nobody chosen: everyone who may import is reminded. A person is reminded only with the right Import Windchill exports.</p>
    {error && <Notice tone="error">{error}</Notice>}
    <div className="modal-actions"><WriteBlocked reason={valid ? '' : 'Enter a whole number from 1 to 28.'} /><button type="button" className="ghost" disabled={busy} onClick={onClose}>Cancel</button><button type="button" className="primary" disabled={!valid || busy} onClick={() => { setBusy(true); void onSave(Number(day), chosen).then((failure) => { setBusy(false); if (failure) setError(failure); else onClose() }) }}>{busy ? 'Saving…' : 'Save'}</button></div>
  </Modal>
}

function GuideEditor({ row, git, onSave, onClose }: { row: Row; git: GuideGit; onSave: (guide: ExportGuide, added: Uint8Array[]) => Promise<string>; onClose: () => void }) {
  const [remind, setRemind] = useState(row.on), [filters, setFilters] = useState<GuideFilter[]>(row.guide.filters)
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [dirty, setDirty] = useState(false)
  const touch = () => { setDirty(true); setError('') }
  const editor = useGuideSteps(row.guide.steps, touch, setError)
  const setFilter = (index: number, change: Partial<GuideFilter>) => { touch(); setFilters((held) => held.map((entry, at) => at === index ? { ...entry, ...change } : entry)) }
  async function save() {
    setBusy(true); setError('')
    const { steps, added } = await editor.ready(), failure = await onSave({ remind, filters, steps }, added)
    setBusy(false)
    if (failure) setError(failure); else onClose()
  }
  return <Modal wide eyebrow={eyebrow} title={`Edit the guide of ${row.name}`} dirty={dirty} onClose={() => { if (!busy) onClose() }}>
    <label className="check"><input type="checkbox" checked={remind} onChange={(event) => { touch(); setRemind(event.target.checked) }} /> Remind each month until the file is uploaded</label>
    <h3>Filters in Windchill</h3>
    {filters.map((entry, index) => <div key={index} className="guide-filter">{(['field', 'condition', 'value'] as const).map((part) => <input key={part} maxLength={maxCell} aria-label={`Filter ${index + 1}: ${part}`} placeholder={part === 'field' ? 'Field, e.g. State' : part === 'condition' ? 'Condition, e.g. is' : 'Value, e.g. Released'} value={entry[part]} onChange={(event) => setFilter(index, { [part]: event.target.value })} />)}<button type="button" className="text-button" aria-label={`Remove filter ${index + 1}`} onClick={() => { touch(); setFilters((held) => held.filter((_, at) => at !== index)) }}>✕</button></div>)}
    <div className="button-row"><button type="button" className="ghost" disabled={filters.length >= maxFilters} onClick={() => { touch(); setFilters((held) => [...held, { field: '', condition: '', value: '' }]) }}>＋ Add filter</button></div>
    <h3>Steps</h3>
    <GuideStepsEditor editor={editor} git={git} />
    {error && <Notice tone="error">{error}</Notice>}
    <div className="modal-actions"><button type="button" className="ghost" disabled={busy} onClick={onClose}>Cancel</button><button type="button" className="primary" disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Save to Git'}</button></div>
  </Modal>
}
