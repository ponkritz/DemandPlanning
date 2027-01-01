import { Fragment, useEffect, useId, useMemo, useState } from 'react'
import { runInBackground } from '../backgroundJobs'
import type { AzureWorkItem } from '../domain'
import { isBuiltIn, isDropdown, maxFieldLongText, maxFieldText, maxValueLabel, valueExamples, valueLabel, type FieldDef, type FieldSetup, type FieldValue } from '../recordFields'
import { featureChoices, featureLabel, maxRecordBenefit, maxRecordDescription, maxRecordFeatures, maxRecordTitle, maxRecordTool, recordReason as reasonOf, recordStamp, type AnyRecords, type RecordDraft, type RecordFeature, type RecordFields as FieldsSetup, type RecordSuggestion } from '../records'
import type { RecordsStore } from '../useRecords'
import { MultiSelect } from './MultiSelect'
import { PersonPicker } from './PersonPicker'
import { SearchSelect } from './SearchSelect'
import { Drawer, Info, Modal, Notice, RequiredLegend, RequiredMark, WriteBlocked } from './ui'
import { formatInteger } from '../format'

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

// RCF-21 (product owner, 8 Dec 2026: "just the field and the char count"): under a field only its character count — a
// text with a limit: the title, a one-line text, a long text — and, once a value with Examples is picked, those
// Examples (RCF-19); errors stay where they are (the reason beside Save, the error notice). What the help lines said
// is in one ⓘ of the pop-up (FieldsInfo).
function Count({ id, value, max }: { id: string; value: string; max: number }) {
  return <small id={id} className={`field-count${value.length >= max ? ' at-limit' : ''}`}>{formatInteger(value.length)} / {formatInteger(max)}</small>
}
function Foot({ id, examples, count }: { id: string; examples: string; count?: { value: string; max: number } }) {
  if (!examples && !count) return null
  return <div className="field-foot">
    {examples && <small id={`${id}-examples`} className="field-examples">Examples: {examples}</small>}
    {count && <Count id={`${id}-count`} value={count.value} max={count.max} />}
  </div>
}
const describedBy = (id: string, examples: string, counted: boolean) => [examples ? `${id}-examples` : '', counted ? `${id}-count` : ''].filter(Boolean).join(' ') || undefined

// RCF-21: the one ⓘ of the Record pop-up and Change…: what the help lines under the fields said before.
export function FieldsInfo({ kind, setup }: { kind: AnyRecords; setup: FieldSetup }) {
  const { spec } = kind
  const shown = (key: string) => setup.fields.some((field) => field.key === key && field.mode !== 'hidden')
  const status = setup.fields.find((field) => field.key === 'status')
  const adaptive = setup.fields.some((field) => field.mode !== 'hidden' && field.type === 'adaptive')
  return <p className="info-line"><Info label="About these fields">
    Texts: never a PAT, a token or an e-mail address; the count under a text is its characters and their limit.
    {adaptive ? ' A list you may type into offers the values recorded before; what you type is offered to everyone once saved.' : ''}
    {' '}A value with examples shows them in the list and under the field once picked.
    {shown('features') ? ` Features: yours come first${spec.meeting ? `; ${spec.a} without a Feature applies to every PI` : ''}.` : ''}
    {shown('tool') ? ' Tool: the AI tool’s name only (for an in-house tool its own name); nothing is sent to it.' : ''}
    {status ? spec.statuses ? ` Status: a new ${spec.one} starts at ${valueLabel(status, kind.startStatus(null, setup))}.` : ` Status: closing is Close on the page ${spec.Many}.` : ''}
  </Info></p>
}

// One record's fields in the order set up for the kind (RCF-02; as released: the title, for a kind with a tool the Tool,
// the Status and the Benefit (AII-02), then Description and Features (RSK-02…RSK-04)), each shown, required or hidden as
// set up (REC-07, RCF-04; a hidden field is not in the form, a required one ends with the red *, UIS §3). A risk's and an
// improvement's Status is in the form only when it has values besides Open and Closed (RCF-05). RCF-19: a dropdown value's
// Examples under it in the open list and under the field once picked; a Fixed dropdown (the Status included) with
// examples is the shared searchable select, since a native list cannot show them.
export function RecordFields({ kind, draft, onChange, lists, label, setup }: { kind: AnyRecords; draft: RecordDraft; onChange: (next: RecordDraft) => void; lists: Lists; label: string; setup: FieldSetup }) {
  const { spec } = kind
  const base = useId()
  const options = useMemo(() => lists.choices.map((feature): [string, string] => [String(feature.id), featureLabel(feature)]), [lists.choices])
  const chosen = draft.features.map((feature) => String(feature.id))
  const setFeatures = (keys: string[]) => onChange({ ...draft, features: keys.flatMap((key) => lists.choices.find((feature) => String(feature.id) === key) ?? []) })
  const named = (field: FieldDef) => <span className="field-label">{field.label}{field.mode === 'required' && <RequiredMark />}</span>
  const valueOf = (key: string) => draft.values?.[key] ?? ''
  const setValue = (key: string, value: string) => onChange({ ...draft, values: { ...draft.values, [key]: value } })
  const idOf = (field: FieldDef) => `${base}-${field.key}`
  const suggestions = (field: FieldDef, entries: readonly RecordSuggestion[]) => entries.map((entry) => ({ value: entry.title, label: entry.title, hint: entry.count ? kind.suggestionHint(entry.count) : undefined, detail: valueExamples(field, entry.title) || undefined }))
  const adaptive = (field: FieldDef, value: string, set: (value: string) => void, max: number, examples: string) => <SearchSelect own={own} label={`${label}: ${field.label}`} listLabel={field.key === 'tool' && field.label === 'Tool' ? 'AI tools' : `${field.label} values`} placeholder="Choose a value or type your own" maxLength={max} required={field.mode === 'required'} value={value} onChange={set}
    describedBy={describedBy(idOf(field), examples, false)} options={suggestions(field, lists.adaptive[field.key] ?? [])} />
  // A Fixed dropdown: a native list, or — when a value has Examples — the shared searchable select (RCF-19).
  const fixed = (field: FieldDef, aria: string, value: string, set: (value: string) => void, values: readonly FieldValue[], none: string | null, examples: string) => {
    const required = field.mode === 'required' || none === null
    if (values.some((entry) => entry.examples)) return <SearchSelect label={aria} listLabel={`${field.label} values`} placeholder={none ?? 'Choose…'} empty="No value matches" required={required} value={value} onChange={set} describedBy={describedBy(idOf(field), examples, false)}
      options={[...(none !== null && !required ? [{ value: '', label: none }] : []), ...values.map((entry) => ({ value: entry.key, label: entry.label, detail: entry.examples }))]} />
    return <select aria-label={aria} required={required} value={value} onChange={(event) => set(event.target.value)}>
      {none !== null && <option value="">{none}</option>}
      {values.map((entry) => <option key={entry.key} value={entry.key}>{entry.label}</option>)}
    </select>
  }
  const one = (field: FieldDef) => {
    const required = field.mode === 'required'
    const aria = `${label}: ${field.key === 'title' ? 'title' : isBuiltIn(field.key) ? field.key : field.label}`
    const id = idOf(field)
    switch (field.key) {
      case 'title': {
        // RCF-15: a title set up as an Adaptive dropdown offers its starting values after the titles recorded before.
        const listed = field.type === 'adaptive'
        const titles = listed ? lists.adaptive.title ?? [] : lists.titles
        const examples = listed ? valueExamples(field, draft.title) : ''
        return <>
          <label><span className="field-label">{field.label}<RequiredMark /></span>
            {titles.length
              ? <SearchSelect own={own} label={`${label}: title`} listLabel={listed ? `${field.label} values` : `Recorded ${spec.one} titles`} placeholder={listed ? 'Choose a value or type your own' : 'Choose a recorded title or type your own'} maxLength={maxRecordTitle} required value={draft.title} onChange={(title) => onChange({ ...draft, title })}
                describedBy={describedBy(id, examples, true)} options={suggestions(field, titles)} />
              : <input type="text" aria-label={`${label}: title`} aria-describedby={describedBy(id, '', true)} required maxLength={maxRecordTitle} value={draft.title} onChange={(event) => onChange({ ...draft, title: event.target.value })} />}
          </label>
          <Foot id={id} examples={examples} count={{ value: draft.title, max: maxRecordTitle }} />
        </>
      }
      case 'tool': {
        const examples = valueExamples(field, draft.tool ?? '')
        return <>
          <label>{named(field)}{adaptive(field, draft.tool ?? '', (tool) => onChange({ ...draft, tool }), maxRecordTool, examples)}</label>
          <Foot id={id} examples={examples} />
        </>
      }
      case 'status': {
        const values = (field.values ?? []).filter((value) => spec.statuses || value.key !== 'closed')
        if (!spec.statuses && (values.length < 2 || draft.status === 'closed')) return null
        const value = draft.status ?? kind.startStatus(null, setup)
        const examples = valueExamples(field, value)
        return <>
          <label><span className="field-label">{field.label}<RequiredMark /></span>{fixed(field, `${label}: status`, value, (status) => onChange({ ...draft, status }), values, null, examples)}</label>
          <Foot id={id} examples={examples} />
        </>
      }
      case 'benefit': return <>
        <label>{named(field)}
          <input type="text" aria-label={`${label}: benefit`} aria-describedby={describedBy(id, '', true)} required={required} maxLength={maxRecordBenefit} value={draft.benefit ?? ''} onChange={(event) => onChange({ ...draft, benefit: event.target.value })} />
        </label>
        <Foot id={id} examples="" count={{ value: draft.benefit ?? '', max: maxRecordBenefit }} />
      </>
      case 'description': return <>
        <label>{named(field)}
          <textarea aria-label={`${label}: description`} aria-describedby={describedBy(id, '', true)} required={required} rows={4} maxLength={maxRecordDescription} value={draft.description} onChange={(event) => onChange({ ...draft, description: event.target.value })} />
        </label>
        <Foot id={id} examples="" count={{ value: draft.description, max: maxRecordDescription }} />
      </>
      case 'features': return options.length
        ? <MultiSelect label={`${label}: ${field.label}`} required={required} search selectAll={false} emptyLabel="None" options={options} value={chosen} onChange={setFeatures}
          disabledReason={(key) => chosen.length >= maxRecordFeatures && !chosen.includes(key) ? `At most ${maxRecordFeatures} Features per ${spec.one}.` : ''} />
        : <p className="muted">{kind.featuresMissing(setup, 0) || `No Features are loaded: the ${spec.one} is saved without Features.`}</p>
    }
    // RCF-04: a custom field, by its type.
    const value = String(valueOf(field.key)), set = (next: string) => setValue(field.key, next)
    const examples = isDropdown(field.type) ? valueExamples(field, value) : ''
    const limit = field.type === 'longtext' ? maxFieldLongText : field.type === 'text' ? maxFieldText : 0
    const input = field.type === 'longtext' ? <textarea aria-label={aria} aria-describedby={describedBy(id, '', true)} required={required} rows={4} maxLength={maxFieldLongText} value={value} onChange={(event) => set(event.target.value)} />
      : field.type === 'fixed' ? fixed(field, aria, value, set, field.values ?? [], required ? 'Choose…' : 'None', examples)
      : field.type === 'adaptive' ? adaptive(field, value, set, maxValueLabel, examples)
      : field.type === 'person' ? <PersonPicker label={aria} required={required} value={value} people={[...new Set([...lists.people, ...(value ? [value] : [])])].sort((x, y) => x.localeCompare(y))} onChange={set} meLabel="Choose a person…" />
      : <input type={field.type === 'date' ? 'date' : field.type === 'number' ? 'number' : 'text'} step={field.type === 'number' ? 'any' : undefined} aria-label={aria} aria-describedby={limit ? describedBy(id, '', true) : undefined} required={required} maxLength={field.type === 'text' ? maxFieldText : undefined} value={value} onChange={(event) => set(event.target.value)} />
    return <>
      <label>{named(field)}{input}</label>
      <Foot id={id} examples={examples} count={limit ? { value, max: limit } : undefined} />
    </>
  }
  return <>{setup.fields.filter((field) => field.mode !== 'hidden').map((field) => <Fragment key={field.key}>{one(field)}</Fragment>)}</>
}

// onSaved: after a save of new records (the risks: the month is answered, RSK-11). onSeeAll (REC-03): opens the kind's
// page — only for the people whose roles allow its menu area; absent, no link.
// people (RCF-04): the team's display names for an Assigned To field.
export function RecordDialog({ kind, store, name, email, items, fields, people = [], onClose, onSaved, onSeeAll, onMySettings }: { kind: AnyRecords; store: RecordsStore; name: string; email: string; items: readonly AzureWorkItem[]; fields?: FieldsSetup; people?: readonly string[]; onClose: () => void; onSaved?: () => void; onSeeAll?: () => void; onMySettings?: () => void }) {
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
  const formId = useId()
  const link = seeAll ? <button type="button" className="text-button" onClick={seeAll}>See all {many} →</button> : null
  // REC-36: without the person's name nothing can be saved, so the form is not opened: this says what is needed first.
  if (store.nameMissing) return <Modal eyebrow={`${area} · RECORD`} title="Your name is needed first" form={false} onClose={onClose}>
    <p>{spec.a.charAt(0).toUpperCase() + spec.a.slice(1)} is stored with the name of who recorded it, and the app does not know yours yet.</p>
    <ol><li>Read your work email from your token in <strong>My settings</strong>.</li><li>Fetch the Time Writing data.</li></ol>
    <div className="modal-actions">{link}<button type="button" className="ghost" onClick={onClose}>Cancel</button>{onMySettings && <button type="button" className="primary" onClick={() => { onClose(); onMySettings() }}>Open My settings</button>}</div>
  </Modal>
  return <>
    {/* REC-11: the Record form is a drawer from the right, as a page's ＋ button on Home (NAV-62, UI-STANDARDS §4a): the
        fields in its body, Save to Git and Cancel in its footer. ×, Escape and a click beside it ask first when something
        was typed (its own question below names what would be lost). */}
    <Drawer eyebrow={`${area} · RECORD`} title={spec.record} className="record-drawer" guard={false} onClose={close}
      footer={<>
        {error && <Notice tone="error" className="drawer-error">{error} Correct it and save again.</Notice>}
        <div className="drawer-actions risk-actions">{!unusable && link}<WriteBlocked reason={why} /><button type="button" className="ghost" onClick={close}>Cancel</button><button type="submit" form={formId} className="primary" disabled={Boolean(why)}>{saving ? 'Saving…' : 'Save to Git'}</button></div>
      </>}>
      <form id={formId} className="risk-form" onSubmit={(event) => { event.preventDefault(); save() }}>
        {unusable && <Notice tone="warning">{store.blocked}{link && <> {link}</>}</Notice>}
        <RequiredLegend />
        <FieldsInfo kind={kind} setup={setup} />
        <div className="risk-blocks">
          {drafts.map((draft, index) => <fieldset key={index} className="risk-block" disabled={saving || unusable}>
            <legend>{spec.One} {index + 1}</legend>
            <RecordFields kind={kind} draft={draft} onChange={(next) => setDraft(index, next)} lists={lists} label={`${spec.One} ${index + 1}`} setup={setup} />
            {drafts.length > 1 && <div className="button-row"><button type="button" className="text-button danger-text" aria-label={`Remove ${one} ${index + 1}`} onClick={() => setDrafts((list) => list.filter((_, at) => at !== index))}>Remove</button></div>}
          </fieldset>)}
          <div className="button-row"><button type="button" className="ghost" disabled={saving || unusable} onClick={() => setDrafts((list) => [...list, kind.emptyDraft(setup)])}>＋ Add another {one}</button></div>
        </div>
      </form>
    </Drawer>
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
