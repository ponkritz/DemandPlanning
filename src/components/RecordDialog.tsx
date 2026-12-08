import { Fragment, useEffect, useMemo, useState } from 'react'
import { runInBackground } from '../backgroundJobs'
import type { AzureWorkItem } from '../domain'
import { isBuiltIn, maxFieldLongText, maxFieldText, maxValueLabel, valueLabel, type FieldDef, type FieldSetup, type FieldType } from '../recordFields'
import { featureChoices, featureLabel, maxRecordBenefit, maxRecordDescription, maxRecordFeatures, maxRecordTitle, maxRecordTool, recordReason as reasonOf, recordStamp, type AnyRecords, type RecordDraft, type RecordFeature, type RecordFields as FieldsSetup, type RecordSuggestion } from '../records'
import type { RecordsStore } from '../useRecords'
import { MultiSelect } from './MultiSelect'
import { PersonPicker } from './PersonPicker'
import { SearchSelect } from './SearchSelect'
import { Modal, Notice, WriteBlocked } from './ui'

// RSK-02…RSK-07, IMP-02…IMP-04, AII-02…AII-05, REC-03, REC-07: the Record pop-up of the shared records for one kind
// (risks, scopes for improvement, AI initiatives) — the Record form only, no tabs: one form, one pop-up and one save for
// every kind; the kind (src/records.ts) gives the words, the fields and the rules, the setup (REC-07) which optional
// fields are shown and required. The list of all entries is the kind's page under Data Insights (REC-01), linked as
// "See all …" for the people who may open it. The pop-up is for one kind and has no control that changes it. Loaded on
// demand (NFR-08).
const own = 'Other — type your own'
// adaptive (RCF-03): the suggestions of each Adaptive dropdown field (the AI initiative's Tool included), by its key;
// people (RCF-04): the team's display names an Assigned To field offers.
export interface Lists { titles: RecordSuggestion[]; adaptive: Record<string, RecordSuggestion[]>; choices: RecordFeature[]; people: readonly string[] }
const help: Partial<Record<FieldType, string>> = {
  text: `One line, up to ${maxFieldText.toLocaleString('en-US')} characters. Never a PAT or a token.`,
  longtext: `Up to ${maxFieldLongText.toLocaleString('en-US')} characters. Never a PAT or a token.`,
  fixed: 'Choose one of the values.',
  adaptive: 'Choose a value or type your own; once saved, what you type is suggested to everyone.',
  date: 'A day.',
  number: 'A number.',
  person: 'A person of the team, by name (never an e-mail address).',
}

// One record's fields in the order set up for the kind (RCF-02; as released: the title, for a kind with a tool the Tool,
// the Status and the Benefit (AII-02), then Description and Features (RSK-02…RSK-04)), each shown, required or hidden as
// set up (REC-07, RCF-04; a hidden field is not in the form, a required one has no "(optional)"). A risk's and an
// improvement's Status is in the form only when it has values besides Open and Closed (RCF-05).
export function RecordFields({ kind, draft, onChange, lists, label, setup }: { kind: AnyRecords; draft: RecordDraft; onChange: (next: RecordDraft) => void; lists: Lists; label: string; setup: FieldSetup }) {
  const { spec } = kind
  const options = useMemo(() => lists.choices.map((feature): [string, string] => [String(feature.id), featureLabel(feature)]), [lists.choices])
  const chosen = draft.features.map((feature) => String(feature.id))
  const setFeatures = (keys: string[]) => onChange({ ...draft, features: keys.flatMap((key) => lists.choices.find((feature) => String(feature.id) === key) ?? []) })
  const optional = (field: FieldDef) => field.mode === 'optional' ? ' (optional)' : ''
  const valueOf = (key: string) => draft.values?.[key] ?? ''
  const setValue = (key: string, value: string) => onChange({ ...draft, values: { ...draft.values, [key]: value } })
  const adaptive = (field: FieldDef, value: string, set: (value: string) => void, max: number) => <SearchSelect own={own} label={`${label}: ${field.label}`} listLabel={field.key === 'tool' && field.label === 'Tool' ? 'AI tools' : `${field.label} values`} placeholder="Choose a value or type your own" maxLength={max} required={field.mode === 'required'} value={value} onChange={set}
    options={(lists.adaptive[field.key] ?? []).map((entry) => ({ value: entry.title, label: entry.title, hint: entry.count ? kind.suggestionHint(entry.count) : undefined }))} />
  const one = (field: FieldDef) => {
    const required = field.mode === 'required'
    const aria = `${label}: ${field.key === 'title' ? 'title' : isBuiltIn(field.key) ? field.key : field.label}`
    switch (field.key) {
      case 'title': return <>
        <label>{field.label}
          {lists.titles.length
            ? <SearchSelect own={own} label={`${label}: title`} listLabel={`Recorded ${spec.one} titles`} placeholder="Choose a recorded title or type your own" maxLength={maxRecordTitle} required value={draft.title} onChange={(title) => onChange({ ...draft, title })}
              options={lists.titles.map((entry) => ({ value: entry.title, label: entry.title, hint: kind.suggestionHint(entry.count) }))} />
            : <input type="text" aria-label={`${label}: title`} required maxLength={maxRecordTitle} value={draft.title} onChange={(event) => onChange({ ...draft, title: event.target.value })} />}
        </label>
        <small>One line, up to {maxRecordTitle} characters.{lists.titles.length ? ' The list holds the titles recorded before; what you type is the title.' : ''}</small>
      </>
      case 'tool': return <>
        <label>{field.label}{optional(field)}{adaptive(field, draft.tool ?? '', (tool) => onChange({ ...draft, tool }), maxRecordTool)}</label>
        <small>The AI tool used, up to {maxRecordTool} characters — for an in-house built tool its own name. What you type is the tool; only its name is stored, and nothing is sent to it.</small>
      </>
      case 'status': {
        const values = (field.values ?? []).filter((value) => spec.statuses || value.key !== 'closed')
        if (!spec.statuses && (values.length < 2 || draft.status === 'closed')) return null
        return <>
          <label>{field.label}
            <select aria-label={`${label}: status`} required value={draft.status ?? kind.startStatus(null, setup)} onChange={(event) => onChange({ ...draft, status: event.target.value })}>
              {values.map((value) => <option key={value.key} value={value.key}>{value.label}</option>)}
            </select>
          </label>
          <small>{spec.statuses ? `How far it is. A new ${spec.one} starts at ${valueLabel(field, kind.startStatus(null, setup))}.` : `How far it is. Closing is Close on the page ${spec.Many}.`}</small>
        </>
      }
      case 'benefit': return <>
        <label>{field.label}{optional(field)}
          <input type="text" aria-label={`${label}: benefit`} required={required} maxLength={maxRecordBenefit} value={draft.benefit ?? ''} onChange={(event) => onChange({ ...draft, benefit: event.target.value })} />
        </label>
        <small>What it brings, in one line, up to {maxRecordBenefit} characters.</small>
      </>
      case 'description': return <>
        <label>{field.label}{optional(field)}
          <textarea aria-label={`${label}: description`} required={required} rows={4} maxLength={maxRecordDescription} value={draft.description} onChange={(event) => onChange({ ...draft, description: event.target.value })} />
        </label>
        <small>A paragraph, up to {maxRecordDescription.toLocaleString('en-US')} characters. Never a PAT or a token.</small>
      </>
      case 'features': return options.length
        ? <><MultiSelect label={`${label}: ${field.label}${optional(field)}`} search selectAll={false} emptyLabel="None" options={options} value={chosen} onChange={setFeatures}
          disabledReason={(key) => chosen.length >= maxRecordFeatures && !chosen.includes(key) ? `At most ${maxRecordFeatures} Features per ${spec.one}.` : ''} />
        <small>The Features the {spec.one} applies to, up to {maxRecordFeatures}; yours come first.{spec.meeting ? ` A ${spec.one} without a Feature applies to every PI.` : ''}</small></>
        : <p className="muted">{kind.featuresMissing(setup, 0) || `No Features are loaded: the ${spec.one} is saved without Features.`}</p>
    }
    // RCF-04: a custom field, by its type.
    const value = valueOf(field.key), set = (next: string) => setValue(field.key, next)
    const input = field.type === 'longtext' ? <textarea aria-label={aria} required={required} rows={4} maxLength={maxFieldLongText} value={value} onChange={(event) => set(event.target.value)} />
      : field.type === 'fixed' ? <select aria-label={aria} required={required} value={value} onChange={(event) => set(event.target.value)}>
        <option value="">{required ? 'Choose…' : 'None'}</option>
        {(field.values ?? []).map((entry) => <option key={entry.key} value={entry.key}>{entry.label}</option>)}
      </select>
      : field.type === 'adaptive' ? adaptive(field, value, set, maxValueLabel)
      : field.type === 'person' ? <PersonPicker label={aria} value={value} people={[...new Set([...lists.people, ...(value ? [value] : [])])].sort((x, y) => x.localeCompare(y))} onChange={set} meLabel="Choose a person…" />
      : <input type={field.type === 'date' ? 'date' : field.type === 'number' ? 'number' : 'text'} step={field.type === 'number' ? 'any' : undefined} aria-label={aria} required={required} maxLength={field.type === 'text' ? maxFieldText : undefined} value={value} onChange={(event) => set(event.target.value)} />
    return <>
      <label>{field.label}{optional(field)}{input}</label>
      <small>{help[field.type]}</small>
    </>
  }
  return <>{setup.fields.filter((field) => field.mode !== 'hidden').map((field) => <Fragment key={field.key}>{one(field)}</Fragment>)}</>
}

// onSaved: after a save of new records (the risks: the month is answered, RSK-11). onSeeAll (REC-03): opens the kind's
// page — only for the people whose roles allow its menu area; absent, no link.
// people (RCF-04): the team's display names for an Assigned To field.
export function RecordDialog({ kind, store, name, email, items, fields, people = [], onClose, onSaved, onSeeAll }: { kind: AnyRecords; store: RecordsStore; name: string; email: string; items: readonly AzureWorkItem[]; fields?: FieldsSetup; people?: readonly string[]; onClose: () => void; onSaved?: () => void; onSeeAll?: () => void }) {
  const { spec } = kind, { one, many } = spec
  const area = spec.Many.toUpperCase()
  const { reload } = store
  // RSK-03: the file is read when the pop-up opens.
  useEffect(() => { void reload() }, [reload])
  // RCF-02: the fields as the kind's file sets them up (as released until it is read).
  const setup = useMemo(() => kind.setupOf(store.ready ? store.file : null, fields), [kind, store.ready, store.file, fields])
  const [drafts, setDrafts] = useState<RecordDraft[]>(() => [kind.emptyDraft(setup)])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  // What waits for the answer to "Discard …?": closing the pop-up, or opening the page (REC-03).
  const [asking, setAsking] = useState<null | (() => void)>(null)
  const titles = useMemo(() => store.ready ? kind.titleSuggestions(store.file) : [], [kind, store.ready, store.file])
  // AII-03, RCF-03: while the file could not be read the lists hold the defined values (the Tool: the starters).
  const adaptive = useMemo(() => Object.fromEntries(setup.fields.filter((field) => field.type === 'adaptive').map((field) => [field.key, kind.adaptiveOf(store.ready ? store.file : null, field.key, setup)])), [kind, store.ready, store.file, setup])
  const choices = useMemo(() => featureChoices(items, { email, name }), [items, email, name])
  const lists = useMemo(() => ({ titles, adaptive, choices, people }), [titles, adaptive, choices, people])
  // REC-07: the required fields of the setup, and a required Features field without loaded Features.
  const problem = kind.featuresMissing(setup, choices.length) || kind.draftsProblem(drafts, setup)
  const why = store.blocked || (saving ? 'Saving to Git — see Background jobs.' : problem)
  const typed = drafts.filter(kind.draftHasText)
  const leave = (go: () => void) => { if (typed.length && !saving) setAsking(() => go); else go() }
  const close = () => leave(onClose)
  const seeAll = onSeeAll ? () => leave(() => { onClose(); onSeeAll() }) : undefined
  const setDraft = (index: number, next: RecordDraft) => setDrafts((list) => list.map((draft, at) => at === index ? next : draft))
  function save() {
    if (why) return
    const list = drafts, count = list.length
    setSaving(true); setError('')
    const started = runInBackground(`${spec.key}:record`, count === 1 ? `Record ${one} · ${list[0].title.trim().slice(0, 60)}` : `Record ${count} ${many}`, async (progress) => {
      progress('Saving to Git…')
      try {
        await store.save('recorded', count, (file) => kind.add(file, list, name, recordStamp(), [], fields))
        onSaved?.(); onClose()
        return { text: `${count} ${count === 1 ? one : many} saved to Git storage. Everyone who may open it sees ${count === 1 ? 'it' : 'them'} on the page ${pageOf(spec.key)} under Data Insights.` }
      } catch (failure) { setSaving(false); setError(reasonOf(failure)); return { text: reasonOf(failure), failed: true } }
    })
    if (!started) setSaving(false)
  }
  // RSK-07: a reason that does not pass by itself (the file is not just being read).
  const unusable = Boolean(store.blocked) && !store.reading
  const link = seeAll ? <button type="button" className="text-button" onClick={seeAll}>See all {many} →</button> : null
  return <>
    <Modal eyebrow={`${area} · RECORD`} title={spec.record} full onClose={close}>
      <div className="risk-popup"><form className="risk-form" onSubmit={(event) => { event.preventDefault(); save() }}>
        {unusable && <Notice tone="warning">{store.blocked}{link && <> {link}</>}</Notice>}
        <div className="risk-blocks modal-scroll">
          {drafts.map((draft, index) => <fieldset key={index} className="risk-block" disabled={saving || unusable}>
            <legend>{spec.One} {index + 1}</legend>
            <RecordFields kind={kind} draft={draft} onChange={(next) => setDraft(index, next)} lists={lists} label={`${spec.One} ${index + 1}`} setup={setup} />
            {drafts.length > 1 && <div className="button-row"><button type="button" className="text-button danger-text" aria-label={`Remove ${one} ${index + 1}`} onClick={() => setDrafts((list) => list.filter((_, at) => at !== index))}>Remove</button></div>}
          </fieldset>)}
          <div className="button-row"><button type="button" className="ghost" disabled={saving || unusable} onClick={() => setDrafts((list) => [...list, kind.emptyDraft(setup)])}>＋ Add another {one}</button></div>
        </div>
        {error && <Notice tone="error">{error} Correct it and save again.</Notice>}
        <div className="modal-actions risk-actions">
          {!unusable && link}
          <WriteBlocked reason={why} />
          <button type="button" className="ghost" onClick={close}>Cancel</button>
          <button className="primary" disabled={Boolean(why)}>{saving ? 'Saving…' : 'Save to Git'}</button>
        </div>
      </form></div>
    </Modal>
    {asking && <Modal eyebrow={`${area} · RECORD`} title={typed.length === 1 ? `Discard the ${one} you typed?` : `Discard the ${typed.length} ${many} you typed?`} form={false} onClose={() => setAsking(null)}>
      <p>{typed.length === 1 ? `This ${one} is` : `These ${many} are`} not saved yet and would be lost: {typed.map((draft) => `“${draft.title.trim().slice(0, 60) || `${spec.a} without a title`}”`).join(', ')}.</p>
      <div className="modal-actions">
        <button type="button" className="ghost" autoFocus onClick={() => setAsking(null)}>Keep editing</button>
        <button type="button" className="danger-button" onClick={() => { const go = asking; setAsking(null); go() }}>Discard changes</button>
      </div>
    </Modal>}
  </>
}
const pageOf = (key: string) => key === 'risks' ? 'Risks' : key === 'improvements' ? 'Improvements' : 'AI Initiatives'
