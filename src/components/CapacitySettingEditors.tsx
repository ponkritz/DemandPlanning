import { useState } from 'react'
import { Notice, RequiredLegend, RequiredMark, WriteBlocked } from './ui'
import { capacityPartFields, capacityPartProblem, capacityPartValues } from '../settingSaves'
import { settingsCatalogue, type CapacityPart } from '../pageSettings'
import type { CapacitySettings } from '../capacity'

// SET-47: the editor of ONE capacity setting — Standard deductions, Funded hours per day, Team Holidays and Training
// Epic, Utilization bands or NPRA maximum. The same editor
// is shown by Admin → Capacity & time → Capacity (its Edit… of that row, in a pop-up) and by the item ⚙ / page ⚙ of a
// page (SET-46, SET-52). onSave gets the field values by name; the caller writes only this setting (applyCapacityPart).
// stay: the editor stays open after a save and says so (a ⚙ pop-up, where the Save to Git bar is above it); otherwise
// the caller closes it. blocked: why nothing can be saved here (View as) — the fields and the button are disabled and
// the reason is next to the button; Cancel stays.
export function CapacitySettingEditor({ part, settings, onSave, onCancel, blocked = '', stay = false }: { part: CapacityPart; settings: CapacitySettings; onSave: (input: Record<string, string>) => void; onCancel: () => void; blocked?: string; stay?: boolean }) {
  const { intro, fields } = capacityPartFields[part]
  const label = settingsCatalogue[part].label
  const [draft, setDraft] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(capacityPartValues(part, settings)).map(([name, value]) => [name, String(value)])))
  const [saved, setSaved] = useState(false)
  const problem = capacityPartProblem(part, draft)
  return <form className="setting-editor" onSubmit={(event) => { event.preventDefault(); if (problem || blocked) return; onSave(draft); setSaved(true) }}>
    <RequiredLegend />
    {intro && <p className="muted">{intro}</p>}
    {fields.map((field) => <label key={field.name}><span className="field-label">{field.label}<RequiredMark /></span><input name={field.name} type="number" min={field.min} max={field.max} step={field.step} required disabled={Boolean(blocked)} value={draft[field.name] ?? ''} onChange={(event) => { setSaved(false); setDraft({ ...draft, [field.name]: event.target.value }) }} />{field.hint && <small>{field.hint}</small>}</label>)}
    {problem && <Notice tone="error">{problem}</Notice>}
    {stay && saved && <Notice tone="success">{label} saved here. Save to Git (bar above) so everyone gets it.</Notice>}
    <div className="modal-actions">
      <WriteBlocked reason={blocked} />
      <button type="button" className="ghost" onClick={onCancel}>Cancel</button>
      <button className="primary" disabled={Boolean(problem || blocked)}>Save {label}</button>
    </div>
  </form>
}
