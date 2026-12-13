import { useEffect, useMemo, useState } from 'react'
import { initiativeRecords } from '../aiInitiatives'
import { runInBackground } from '../backgroundJobs'
import { formatDateTime } from '../format'
import { improvementRecords } from '../improvements'
import { addableTypes, builtInField, builtInKeys, deletesData, examplesText, fieldModeLabel, fieldModes, foldKey, isCore, isDropdown, lockedValues, maxFieldLabel, maxFieldValues, maxFields, maxValueExamples, maxValueLabel, mergePasted, pastedValues, reportLines, textProblem, typeChangeable, typeLabel, type BuiltInKey, type FieldDef, type FieldMode, type FieldValue, type FieldSetup, type FieldType, type SetupReport } from '../recordFields'
import { newRecordId, recordReason, recordStamp, type AnyRecords } from '../records'
import { kindMany, kindSection, type RecordKindKey } from '../recordsSetup'
import { riskRecords } from '../risks'
import { useRecords } from '../useRecords'
import type { RecordsSetupEnv } from '../useRecordsSetup'
import { Modal, Notice, Panel, RequiredLegend, RequiredMark, SaveQueueStatus, SettingsSummary, WriteBlocked } from './ui'

// RCF-06…RCF-08 The fields of one kind of shared record — Admin → Pages & reports → Risks, improvements, AI initiatives →
// the kind, and the page ⚙ of its page (SET-47, the setting "Fields of risks" …): the fields in their order as a summary
// with Edit fields… (UI-STANDARDS §3); the editor lists every field with ↑ / ↓, Edit… and Remove…, adds a field, and
// saves the whole setup to the kind's own data file in Git in one commit — after a confirmation that names every field
// and value whose removal deletes values, with how many entries lose one (RCF-07). Changed by the holders of the kind's
// manage permission (risks.manage …), not by "Shared setup in Git …". Loaded on demand (NFR-08).
const kinds: Record<RecordKindKey, AnyRecords> = { risks: riskRecords.any, improvements: improvementRecords.any, initiatives: initiativeRecords.any }
const describe = (field: FieldDef) => `${typeLabel[field.type]} · ${fieldModeLabel[field.mode]}${field.values ? ` · ${field.values.length} value${field.values.length === 1 ? '' : 's'}` : ''}${isCore(field.key) ? ' · core' : ''}`

export function RecordFieldsPanel({ kind: key, env, blocked: viewBlocked = '' }: { kind: RecordKindKey; env: RecordsSetupEnv; blocked?: string }) {
  const kind = kinds[key]
  const store = useRecords(env.git, { name: env.by, viewingAs: env.viewingAs, isSample: env.isSample }, kind)
  const legacy = env.store.setup[key].fields
  const setup = useMemo(() => kind.setupOf(store.ready ? store.file : null, legacy), [kind, store.ready, store.file, legacy])
  const own = store.ready ? kind.fileSetup(store.file) : null
  const [editing, setEditing] = useState(false)
  // View as (SET-53), then what stops a save of the kind's file (RSK-07), then the manage permission (RCF-06).
  const why = viewBlocked || store.blocked || env.manageBlocked(key)
  const gaps = store.ready ? kind.gapsOf(store.file, legacy) : []
  const rows: [string, string][] = [
    ...setup.fields.map((field): [string, string] => [field.label, describe(field)]),
    ['Changed', own?.changedAt ? `${formatDateTime(own.changedAt)} by ${own.changedBy ?? ''}` : 'Never — the fields as released (the modes of the Risks, improvements, AI initiatives setup taken over)'],
  ]
  return <Panel eyebrow={`SETTINGS · ${kindSection[key].toUpperCase()} · FIELDS`} title={`Fields of ${kindMany[key]}`}
    info={`The fields of the Record pop-up, Change…, the page ${kindSection[key]} (its columns, filters and export)${key === 'risks' ? ' and the Risks slide' : ''}, in this order — for everyone. Saved in ${kind.spec.file} in Git storage with the ${kindMany[key]}, by the holders of the right to manage anyone’s ${kindMany[key]}. Removing a field or a value that ${kindMany[key]} use deletes those values (Git history keeps them).`}
    action={<button type="button" className="ghost" aria-label={`Edit the fields of ${kindMany[key]}…`} disabled={Boolean(why)} title={why || undefined} onClick={() => setEditing(true)}>Edit fields…</button>}>
    <WriteBlocked reason={why} />
    {store.listNote && !store.reading && <Notice tone="warning">{store.listNote}</Notice>}
    {gaps.length > 0 && <Notice tone="warning">{gaps.map((gap) => `${gap.count} ${gap.count === 1 ? kind.spec.one : kind.spec.many} without ${gap.field}`).join('; ')} — required now; filled at their next Change….</Notice>}
    <SettingsSummary rows={rows} />
    <SaveQueueStatus state={env.git.queueState(kind.spec.file)} onRetry={() => void env.git.retryQueued(kind.spec.file)} />
    {editing && <FieldsEditor kind={kind} kindKey={key} env={env} saved={setup} legacy={legacy} store={store} onClose={() => setEditing(false)} />}
  </Panel>
}

type Store = ReturnType<typeof useRecords>
function FieldsEditor({ kind, kindKey, env, saved, legacy, store, onClose }: { kind: AnyRecords; kindKey: RecordKindKey; env: RecordsSetupEnv; saved: FieldSetup; legacy: Record<string, FieldMode>; store: Store; onClose: () => void }) {
  const { spec } = kind
  const [fields, setFields] = useState<FieldDef[]>(saved.fields)
  const [open, setOpen] = useState<null | { at: number; field: FieldDef }>(null)
  const [confirm, setConfirm] = useState<SetupReport | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [focus, setFocus] = useState('')
  useEffect(() => { if (focus) document.getElementById(focus)?.focus() }, [focus, fields])
  const next: FieldSetup = { fields }
  const changed = JSON.stringify(fields) !== JSON.stringify(saved.fields)
  // The preview of the save on the file as read: what it removes and how many entries lose a value (RCF-07).
  const preview = useMemo(() => {
    if (!changed) return { report: null, problem: '' }
    try { return { report: kind.setFields(store.file, { fields }, env.by || 'Preview', recordStamp(), legacy).report, problem: '' } } catch (failure) { return { report: null, problem: recordReason(failure).replace(/^Not saved: /, '') } }
  }, [changed, fields, kind, store.file, legacy, env.by])
  const why = store.blocked || env.manageBlocked(kindKey) || (saving ? 'Saving to Git — see Background jobs.' : !changed ? 'Nothing is changed yet.' : preview.problem)
  const move = (at: number, by: -1 | 1) => { const list = [...fields]; [list[at], list[at + by]] = [list[at + by], list[at]]; setFields(list); setFocus(`rcf-${list[at + by].key}-${by < 0 ? 'up' : 'down'}`) }
  const missing = builtInKeys(spec).filter((builtIn) => !fields.some((field) => field.key === builtIn))
  function save() {
    if (why || !preview.report) return
    setConfirm(null); setSaving(true); setError('')
    const at = recordStamp()
    let report: SetupReport | null = null
    const started = runInBackground(`${spec.key}:fields`, `Save the fields · ${kindSection[kindKey]}`, async (progress) => {
      progress('Saving to Git…')
      try {
        // RCF-06: the right is checked again before the write.
        const reason = env.manageBlocked(kindKey)
        if (reason) throw new Error(reason)
        await store.save('changed', 1, (file) => { const made = kind.setFields(file, next, env.by, at, legacy); report = made.report; return made.file }, () => kind.fieldsMessage(report!, env.by))
        const lines = reportLines(report!, spec.many)
        env.addFieldsAudit(kindKey, `${kindSection[kindKey]}: ${lines.join('; ') || 'fields saved'}`)
        onClose()
        return { text: `Saved to Git storage (${spec.file}): ${lines.join('; ') || 'the fields'}. Everyone gets them when they next open a Record pop-up or the page ${kindSection[kindKey]}.` }
      } catch (failure) { setSaving(false); setError(recordReason(failure)); return { text: recordReason(failure), failed: true } }
    })
    if (!started) setSaving(false)
  }
  const area = `SETTINGS · ${kindSection[kindKey].toUpperCase()} · FIELDS`
  return <>
    <Modal eyebrow={area} title={`Edit the fields of ${kindMany[kindKey]}`} wide onClose={onClose}>
      <form onSubmit={(event) => { event.preventDefault(); if (preview.report && deletesData(preview.report)) setConfirm(preview.report); else save() }}>
        <p className="muted">The order here is the order of the Record pop-up, Change…, the columns of the page{kindKey === 'risks' ? ' and the Risks slide' : ''}. Up to {maxFields} fields. The title{spec.statuses ? ' and the Status (Stopped stays)' : ' and the Status (Open and Closed stay)'} are core fields: renamed, moved, given more values — never removed.</p>
        <div className="azure-table"><table className="epic-fields record-fields">
          <thead><tr><th>Field</th><th>Type</th><th>Shown</th><th>Values</th><th>Actions</th></tr></thead>
          <tbody>{fields.map((field, at) => <tr key={field.key}>
            <td>{field.label}</td>
            <td>{typeLabel[field.type]}</td>
            <td>{fieldModeLabel[field.mode]}</td>
            <td>{field.values ? `${field.values.slice(0, 3).map((value) => value.label).join(', ')}${field.values.length > 3 ? ` +${field.values.length - 3}` : ''}` : '—'}</td>
            <td className="nowrap">
              <button type="button" id={`rcf-${field.key}-up`} className="text-button" aria-label={`Move ${field.label} up`} disabled={at === 0} onClick={() => move(at, -1)}>↑</button>
              <button type="button" id={`rcf-${field.key}-down`} className="text-button" aria-label={`Move ${field.label} down`} disabled={at === fields.length - 1} onClick={() => move(at, 1)}>↓</button>
              <button type="button" className="text-button" aria-label={`Edit ${field.label}…`} onClick={() => setOpen({ at, field })}>Edit…</button>
              {!isCore(field.key) && <button type="button" className="text-button danger-text" aria-label={`Remove ${field.label}`} onClick={() => setFields(fields.filter((_, index) => index !== at))}>Remove</button>}
            </td>
          </tr>)}</tbody>
        </table></div>
        <div className="button-row"><button type="button" className="ghost" disabled={fields.length >= maxFields} title={fields.length >= maxFields ? `At most ${maxFields} fields.` : undefined} onClick={() => setOpen({ at: -1, field: { key: newRecordId('f'), label: '', type: 'text', mode: 'optional' } })}>＋ Add field…</button></div>
        {fields.length >= maxFields && <small className="muted">At most {maxFields} fields: remove one to add another.</small>}
        {preview.report && <small className="muted">{reportLines(preview.report, spec.many).join(' · ') || 'Nothing is changed yet.'}</small>}
        {error && <Notice tone="error">{error} Correct it and save again.</Notice>}
        <div className="modal-actions">
          <WriteBlocked reason={why} />
          <button type="button" className="ghost" onClick={onClose}>Cancel</button>
          <button className="primary" disabled={Boolean(why)}>{saving ? 'Saving…' : 'Save to Git'}</button>
        </div>
      </form>
    </Modal>
    {open && <FieldEditor kind={kind} field={open.field} isNew={open.at < 0} others={fields.filter((_, index) => index !== open.at)} missing={missing} area={area}
      onClose={() => setOpen(null)} onDone={(field) => { setFields(open.at < 0 ? [...fields, field] : fields.map((entry, index) => index === open.at ? field : entry)); setOpen(null) }} />}
    {confirm && <Modal eyebrow={area} title={`Delete values of ${kindMany[kindKey]}?`} form={false} onClose={() => setConfirm(null)}>
      <p>Saving these fields deletes values recorded for everyone, in one commit to {spec.file}:</p>
      <ul>{[...confirm.removedFields.filter((field) => field.count > 0), ...confirm.removedValues.filter((value) => value.count > 0)].map((entry) => <li key={'key' in entry ? entry.key : `${entry.field}:${entry.value}`}>{'key' in entry
        ? `The field “${entry.label}” — its value is deleted from ${entry.count} ${entry.count === 1 ? spec.one : spec.many}.`
        : entry.to ? `The value “${entry.value}” of “${entry.field}” — ${entry.count} ${entry.count === 1 ? spec.one : spec.many} move to “${entry.to}”.` : `The value “${entry.value}” of “${entry.field}” — it is deleted from ${entry.count} ${entry.count === 1 ? spec.one : spec.many}.`}</li>)}</ul>
      {confirm.requiredEmpty.length > 0 && <p>Left without a value in a required field: {confirm.requiredEmpty.map((gap) => `${gap.count} in “${gap.field}”`).join(', ')} — the page says so, and each must be filled at its next Change….</p>}
      <p className="muted">The app cannot bring the values back. The Git history of {spec.file} keeps them: a Tool Owner can restore an older version there.</p>
      <div className="modal-actions">
        <button type="button" className="ghost" autoFocus onClick={() => setConfirm(null)}>Cancel</button>
        <button type="button" className="danger-button" onClick={save}>Delete the values and save to Git</button>
      </div>
    </Modal>}
  </>
}

// One field: its name, for a new field its type, how it is shown and, for a dropdown, its values (↑ ↓, Remove, ＋ Add
// value). A core field is always required; a locked value cannot be removed (RCF-05). onDone puts it in the list; the
// list is saved with Save to Git. RCF-18: each value has an optional Examples text under it; RCF-22: Paste values… fills
// values and examples from a pasted table or list.
function FieldEditor({ kind, field, isNew, others, missing, area, onClose, onDone }: { kind: AnyRecords; field: FieldDef; isNew: boolean; others: FieldDef[]; missing: BuiltInKey[]; area: string; onClose: () => void; onDone: (field: FieldDef) => void }) {
  const { spec } = kind
  const [draft, setDraft] = useState<FieldDef>(field)
  const [focus, setFocus] = useState('')
  const [pasting, setPasting] = useState(false)
  useEffect(() => { if (focus) document.getElementById(focus)?.focus() }, [focus, draft])
  const locked = draft.key === 'status' ? lockedValues(spec) : []
  const values = draft.values ?? []
  const label = draft.label.replace(/\s+/g, ' ').trim()
  const valueKeys = values.map((value) => foldKey(value.label))
  const why = !label ? 'The field has no name.' : label.length > maxFieldLabel ? `The name may be up to ${maxFieldLabel} characters.` : others.some((other) => foldKey(other.label) === foldKey(label)) ? `Another field is named “${label}”.`
    : draft.type === 'fixed' && !values.length ? 'A Fixed dropdown needs at least one value.'
    : values.some((value) => !value.label.trim()) ? 'A value has no text.' : values.some((value) => value.label.trim().length > maxValueLabel) ? `A value may be up to ${maxValueLabel} characters.`
    : valueKeys.some((key, at) => valueKeys.indexOf(key) !== at) ? 'Two values are the same.'
    : examplesProblem(values)
  const setType = (choice: string) => {
    if (choice.startsWith('builtin:')) { setDraft(builtInField(spec, choice.slice(8) as BuiltInKey)); return }
    const type = choice as FieldType
    setDraft({ key: draft.key.startsWith('f-') ? draft.key : newRecordId('f'), label: draft.label, type, mode: draft.mode, ...(isDropdown(type) ? { values: draft.values ?? [] } : {}) })
  }
  const setValues = (list: FieldDef['values']) => setDraft({ ...draft, values: list })
  const moveValue = (at: number, by: -1 | 1) => { const list = [...values]; [list[at], list[at + by]] = [list[at + by], list[at]]; setValues(list); setFocus(`rcv-${list[at + by].key}-${by < 0 ? 'up' : 'down'}`) }
  return <>
  <Modal eyebrow={area} title={isNew ? 'Add a field' : `Edit ${field.label}`} onClose={onClose}>
    <form className="records-setup-fields" onSubmit={(event) => { event.preventDefault(); if (!why) onDone({ ...draft, label, ...(draft.values ? { values: draft.values.map((value) => ({ key: value.key, label: value.label.replace(/\s+/g, ' ').trim(), ...(examplesText(value.examples) ? { examples: examplesText(value.examples) } : {}) })) } : {}) }) }}>
      <RequiredLegend />
      <label><span className="field-label">Name<RequiredMark /></span>
        <input type="text" required maxLength={maxFieldLabel} value={draft.label} onChange={(event) => setDraft({ ...draft, label: event.target.value })} />
      </label>
      <small>Shown in the form, as the column heading and in the export, up to {maxFieldLabel} characters. Renaming keeps every value recorded.</small>
      {isNew
        ? <><label>Type
          <select value={draft.type} onChange={(event) => setType(event.target.value)}>
            {addableTypes.map((type) => <option key={type} value={type}>{typeLabel[type]}</option>)}
            {missing.map((key) => <option key={key} value={`builtin:${key}`}>Built-in: {builtInField(spec, key).label}</option>)}
          </select>
        </label>
        <small>Text: one line. Long text: paragraphs. Fixed dropdown: only its values. Adaptive dropdown: its values, or a person types a new one, which everyone is offered afterwards. Assigned To: a person of the team. The type cannot be changed later.</small></>
        : typeChangeable(draft.key) ? <><label>Type
          <select value={draft.type} onChange={(event) => { const { values: _list, ...rest } = draft; const type = event.target.value as FieldType; setDraft({ ...rest, type, ...(type === 'adaptive' ? { values: draft.values ?? [] } : {}) }) }}>
            {(['text', 'adaptive'] as const).map((type) => <option key={type} value={type}>{typeLabel[type]}</option>)}
          </select>
        </label>
        <small>Text: one line typed. Adaptive dropdown: pick from the list or type a new one; changing back to Text keeps every title recorded.</small></>
        : <p className="muted">Type: {typeLabel[draft.type]} — it cannot be changed.</p>}
      <label>Shown
        <select value={draft.mode} disabled={isCore(draft.key)} onChange={(event) => setDraft({ ...draft, mode: event.target.value as FieldMode })}>
          {fieldModes.map((mode) => <option key={mode} value={mode}>{fieldModeLabel[mode]}</option>)}
        </select>
      </label>
      <small>{isCore(draft.key) ? 'A core field is always shown and required.' : 'Optional: shown, may stay empty. Required: must be filled to save (entries recorded before are listed until filled). Hidden: not in the form, the page, its export or the Risks slide; values recorded before are kept.'}</small>
      {isDropdown(draft.type) && <fieldset className="plain-fieldset records-setup-fields">
        <legend>Values{draft.type === 'adaptive' ? ' (starting values)' : <RequiredMark />}</legend>
        {values.map((value, at) => <div key={value.key} className="record-value">
          <div className="button-row">
            <input type="text" aria-label={`Value ${at + 1} of ${label || 'the field'}`} required maxLength={maxValueLabel} value={value.label} onChange={(event) => setValues(values.map((entry, index) => index === at ? { ...entry, label: event.target.value } : entry))} />
            <button type="button" id={`rcv-${value.key}-up`} className="text-button" aria-label={`Move ${value.label || `value ${at + 1}`} up`} disabled={at === 0} onClick={() => moveValue(at, -1)}>↑</button>
            <button type="button" id={`rcv-${value.key}-down`} className="text-button" aria-label={`Move ${value.label || `value ${at + 1}`} down`} disabled={at === values.length - 1} onClick={() => moveValue(at, 1)}>↓</button>
            <button type="button" className="text-button danger-text" aria-label={`Remove ${value.label || `value ${at + 1}`}`} disabled={locked.includes(value.key)} title={locked.includes(value.key) ? 'The app depends on this value: rename it, it cannot be removed.' : undefined} onClick={() => setValues(values.filter((_, index) => index !== at))}>Remove</button>
            {locked.includes(value.key) && <small className="muted">Kept: the app depends on it.</small>}
          </div>
          <textarea aria-label={`Examples for ${value.label.trim() || `value ${at + 1}`}`} placeholder="Examples" rows={2} maxLength={maxValueExamples} value={value.examples ?? ''} onChange={(event) => setValues(values.map((entry, index) => index === at ? { ...entry, examples: event.target.value } : entry))} />
        </div>)}
        <div className="button-row"><button type="button" className="ghost" disabled={values.length >= maxFieldValues} onClick={() => setValues([...values, { key: newRecordId('v'), label: '' }])}>＋ Add value</button><button type="button" className="ghost" onClick={() => setPasting(true)}>Paste values…</button></div>
        <small>Up to {maxFieldValues} values of up to {maxValueLabel} characters, each with optional examples of up to {maxValueExamples} characters, shown under it in the list and under the field once picked. Paste values… takes a table copied from Excel, Word or Markdown. {typeChangeable(draft.key) ? `They are offered with the titles recorded before. Renaming or removing a value never changes the title of ${spec.a}: it is only no longer offered.` : <>A renamed value keeps its meaning on every entry{draft.type === 'adaptive' ? ' (entries that use it get the new text)' : ''}; removing a value that entries use deletes it from them, after a question at Save to Git.</>}</small>
      </fieldset>}
      <div className="modal-actions">
        <WriteBlocked reason={why} />
        <button type="button" className="ghost" onClick={onClose}>Cancel</button>
        <button className="primary" disabled={Boolean(why)}>{isNew ? 'Add field' : 'Change field'}</button>
      </div>
    </form>
  </Modal>
  {pasting && <PasteValues area={area} field={label || 'the field'} values={values} onClose={() => setPasting(false)} onDone={(list) => { setValues(list); setPasting(false) }} />}
  </>
}

// RCF-18: why the Examples of the values cannot be kept ('' = they can).
function examplesProblem(values: readonly FieldValue[]): string {
  for (const value of values) {
    const text = examplesText(value.examples)
    const name = value.label.trim() || 'a value'
    if (text.length > maxValueExamples) return `The examples of “${name}” may be up to ${maxValueExamples} characters.`
    const problem = textProblem(text)
    if (problem) return `The examples of “${name}” ${problem}.`
  }
  return ''
}

// RCF-22: Paste values… — a Markdown table, tab-separated lines (from Excel or Word) or "Value — Examples" lines; a value
// of the same name gets the pasted Examples, a new one is appended, nothing is removed. The preview counts both before
// Add values puts them in the field's list (saved with Change field and Save to Git).
function PasteValues({ area, field, values, onClose, onDone }: { area: string; field: string; values: readonly FieldValue[]; onClose: () => void; onDone: (values: FieldValue[]) => void }) {
  const [text, setText] = useState('')
  const pasted = useMemo(() => pastedValues(text), [text])
  const merged = useMemo(() => mergePasted(values, pasted, () => newRecordId('v')), [values, pasted])
  const tooLong = pasted.find((entry) => entry.label.length > maxValueLabel || entry.examples.length > maxValueExamples)
  const why = !pasted.length ? 'Paste at least one value.' : merged.values.length > maxFieldValues ? `At most ${maxFieldValues} values.`
    : tooLong ? `“${tooLong.label.slice(0, 40)}” is longer than ${maxValueLabel} characters or its examples longer than ${maxValueExamples}.`
    : !merged.added && !merged.updated ? 'Every value pasted is in the list with these examples.' : ''
  return <Modal eyebrow={area} title={`Paste values of ${field}`} onClose={onClose}>
    <form onSubmit={(event) => { event.preventDefault(); event.stopPropagation(); if (!why) onDone(merged.values) }}>
      <RequiredLegend />
      <label><span className="field-label">Values and examples<RequiredMark /></span>
        <textarea rows={10} required value={text} onChange={(event) => setText(event.target.value)} />
      </label>
      <small>One value per line: a table copied from Excel or Word, a Markdown table (its header and number column are skipped), or “Value — Examples”. A value already in the list gets the examples pasted; nothing is removed.</small>
      {pasted.length > 0 && <p role="status" className="muted">{pasted.length} value{pasted.length === 1 ? '' : 's'}: {merged.added} new, {merged.updated} examples updated</p>}
      <div className="modal-actions">
        <WriteBlocked reason={why} />
        <button type="button" className="ghost" onClick={onClose}>Cancel</button>
        <button className="primary" disabled={Boolean(why)}>Add values</button>
      </div>
    </form>
  </Modal>
}
