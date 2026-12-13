import { useState } from 'react'
import { recordJob } from '../backgroundJobs'
import type { CapacitySettings } from '../capacity'
import { defaultSpeedThresholds, speedThresholdFields, speedThresholdsOf, storedSpeedThresholds, validSpeedThreshold, type SpeedThresholds } from '../connectionSpeed'
import { formatInteger } from '../format'
import { useWriteBlock } from '../useCan'
import { Modal, Notice, Panel, RequiredLegend, RequiredMark, SettingsSummary, WriteBlocked } from './ui'

// SPD-07: said by the Connection speed section (My settings) and by this panel, in the same words.
export const speedInformationOnly = 'For information only: in this version the class and the override do not change how a connection is fetched.'

type Field = typeof speedThresholdFields[number]
const shown = (field: Field, value: number) => field.unit === 'items' ? `${formatInteger(value)} items` : `${value} s`
// "1 to 120 s", "100 to 100,000, a whole number", "0.1 to 10 s" (SPD-05).
const range = (field: Field) => field.unit === 'items' ? `${formatInteger(field.min)} to ${formatInteger(field.max)}${field.whole ? ', a whole number' : ''}` : `${field.min} to ${field.max} s`
const labelOf = (field: Field) => field.unit === 's' ? `${field.label} (s)` : field.label
const detailOf = (thresholds: SpeedThresholds) => `Connection speed thresholds: ${speedThresholdFields.map((field) => `${field.label} ${shown(field, thresholds[field.key])}`).join(', ')}`
const jobKey = 'settings:connection-speed', jobLabel = 'Connection speed thresholds'

// SPD-05: Admin → Capacity & time → Thresholds → Connection speed. The three shared thresholds behind Normal / Heavy
// (SPD-04), shown as a summary with Edit… (UI-STANDARDS §3), changed with the right "Bucket rules and insight
// thresholds" (capacity.rules), kept with the capacity settings and shared with Save to Git; undefined = the built-in
// values (nothing is stored then). viewingAs (CON-92): read only, with the reason.
export function ConnectionSpeedThresholdsPanel({ settings, onSave, viewingAs = false }: { settings: CapacitySettings; onSave: (thresholds: SpeedThresholds | undefined, detail: string) => void; viewingAs?: boolean }) {
  const { why } = useWriteBlock()
  const saved = speedThresholdsOf(settings)
  const blocked = viewingAs ? 'Not while viewing as someone else: View as is read-only.' : why('capacity.rules')
  const [editing, setEditing] = useState(false)
  const save = (next: SpeedThresholds, text: string) => { onSave(storedSpeedThresholds(next), detailOf(next)); setEditing(false); recordJob(jobKey, jobLabel, { text }) }
  // Already the built-in values: nothing is saved (no audit entry, nothing marked to save).
  const reset = () => {
    if (!storedSpeedThresholds(saved)) { recordJob(jobKey, jobLabel, { text: 'The connection speed thresholds are the built-in values already: 5 s, 2,000 items and 0.5 s.' }); return }
    save(defaultSpeedThresholds, 'Connection speed thresholds reset to 5 s, 2,000 items and 0.5 s here. Save to Git so everyone gets them.')
  }
  return <Panel eyebrow="CAPACITY" title="Connection speed" info={<ul>
    <li>A connection is Heavy on a computer when the median duration of its last 3 fetches, the items of its latest fetch or the longest time the page stopped responding in its latest fetch is over the threshold. A value equal to the threshold is not over it.</li>
    <li>The thresholds are shared with the planning data in Git; the measurements, the class and the override stay on each person’s computer (My settings → Connection speed).</li>
    <li>A changed threshold applies to each connection from its next fetch. Every change is in the audit log.</li>
  </ul>}
    action={<div className="button-row">
      <button type="button" className="ghost" disabled={Boolean(blocked)} title={blocked || undefined} onClick={reset}>Reset to defaults</button>
      <button type="button" className="ghost" disabled={Boolean(blocked)} title={blocked || undefined} onClick={() => setEditing(true)}>Edit…</button>
    </div>}>
    <WriteBlocked reason={blocked} />
    <Notice tone="info">{speedInformationOnly}</Notice>
    <SettingsSummary rows={speedThresholdFields.map((field) => [field.label, shown(field, saved[field.key])])} />
    {editing && <ConnectionSpeedThresholdsEditor saved={saved} onClose={() => setEditing(false)} onSave={(next) => save(next, 'Connection speed thresholds saved here. Save to Git so everyone gets them.')} />}
  </Panel>
}

function ConnectionSpeedThresholdsEditor({ saved, onSave, onClose }: { saved: SpeedThresholds; onSave: (next: SpeedThresholds) => void; onClose: () => void }) {
  const [draft, setDraft] = useState<Record<string, string>>(() => Object.fromEntries(speedThresholdFields.map((field) => [field.key, String(saved[field.key])])))
  const [error, setError] = useState('')
  const submit = () => {
    const next = Object.fromEntries(speedThresholdFields.map((field) => [field.key, (draft[field.key] ?? '').trim() === '' ? NaN : Number(draft[field.key])])) as unknown as SpeedThresholds
    // SPD-05: a value outside its range is refused with the range named, and nothing is saved.
    const wrong = speedThresholdFields.filter((field) => !validSpeedThreshold(field.key, next[field.key]))
    if (wrong.length) { setError(`Not saved: ${wrong.map((field) => `${field.label} must be ${range(field)}`).join('; ')}. Enter a value in the range and save again.`); return }
    onSave(next)
  }
  // noValidate: the range is checked here, so the message names it (the browser's own bubble would not).
  return <Modal eyebrow="SETTINGS · CAPACITY" title="Edit connection speed thresholds" onClose={onClose}>
    <form noValidate onSubmit={(event) => { event.preventDefault(); submit() }}>
      <RequiredLegend />
      {speedThresholdFields.map((field) => <label key={field.key}><span className="field-label">{labelOf(field)}<RequiredMark /></span><input aria-label={labelOf(field)} type="number" required min={field.min} max={field.max} step={field.whole ? 1 : 'any'} value={draft[field.key] ?? ''} onChange={(event) => { setError(''); setDraft({ ...draft, [field.key]: event.target.value }) }} /><small>{range(field)}; built-in {shown(field, defaultSpeedThresholds[field.key])}.</small></label>)}
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions"><button type="button" className="ghost" onClick={onClose}>Cancel</button><button type="submit" className="primary">Save</button></div>
    </form>
  </Modal>
}
