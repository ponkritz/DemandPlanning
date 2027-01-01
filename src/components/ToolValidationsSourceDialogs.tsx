import { useMemo, useState, type FormEvent } from 'react'
import { defaultIcon, onDemandGroup } from '../menuLayout'
import { createPage } from '../useMenuLayout'
import { usePageNameClash } from '../usePageNames'
import { readSource } from '../toolSources'
import { sourceLabel, columnsOf, mappableColumns, addSource, emptyMapping, toolListColumns, categoryLabel, categoryOf, categoryProblem, setCategory, sourceCategories, type SourceCategory, isAzureKind, guessMapping, kindLabel, mappingFor, markMerged, mergeSource, mergeSummary, removeSource, toolsOnlyIn, setMapping, sourceKinds, sourceProblem, mapped, noField, isAzureField, addTab, addTabReason, maxTabName, tabNameProblem, type ToolMapping, type ToolSource, type ToolSourceKind } from '../toolValidations'
import type { ToolValidationsEnv } from '../useToolValidations'
import { PageNameField } from './PageDialogs'
import { Actions, stampNow, useSaving } from './toolSaving'
import { Modal, Notice, RequiredLegend, RequiredMark } from './ui'
import { choicesFor, fieldsOf } from './ToolValidationsShared'
import { tabsReason } from './ToolValidationsTabs'

// TVL-01, TVL-05, TVL-07: the pop-ups of a Tool Validations source — add, map its columns, merge into the master list, remove.

// TVL-32: the Category question — Tool List or Validation Documents, required; nothing chosen until the person picks.
function CategoryField({ value, onChange }: { value: SourceCategory | ''; onChange: (category: SourceCategory) => void }) {
  return <fieldset className="pgb-kinds"><legend>Category<RequiredMark /></legend>
    {sourceCategories.map((entry) => <div key={entry.key} className="pgb-kind"><label className="check"><input type="radio" name="source-category" required aria-describedby={`source-category-${entry.key}`} checked={value === entry.key} onChange={() => onChange(entry.key)} />{entry.label}</label><small id={`source-category-${entry.key}`}>{entry.detail}</small></div>)}
  </fieldset>
}
// TVL-38: a manual list either reads an existing table page or creates its page here — a Table page, created in Git at
// once, hidden from the menu and made a tab of this page, so the source's one tab (TVL-37) shows it to enter rows; as a
// Tool List it starts with Tool, Version, Validation date and Validity (months), mapped from the start.
type PageChoice = 'new' | 'existing'
export function AddSourceDialog({ env, onClose }: { env: ToolValidationsEnv; onClose: () => void }) {
  const [category, setCategoryChoice] = useState<SourceCategory | ''>('')
  const [kind, setKind] = useState<Exclude<ToolSourceKind, 'stream'>>('windchill')
  const choices = choicesFor(kind, env.sources)
  const [ref, setRef] = useState('')
  const [name, setName] = useState('')
  const [pageChoice, setPageChoice] = useState<PageChoice>('new')
  const { busy, error, setError, run } = useSaving(env, onClose)
  const [creating, setCreating] = useState(false)
  const creatingPage = kind === 'ondemand' && pageChoice === 'new'
  const newWhy = creatingPage ? tabsReason(env) || addTabReason(env.store.file) : ''
  const clash = usePageNameClash(creatingPage ? name : '')
  const chosen = choices.find(([key]) => key === ref)
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const label = name.trim() || chosen?.[1] || ''
    if (creatingPage) {
      const pages = env.pages
      const problem = newWhy || categoryProblem(category) || tabNameProblem(env.store.file, label) || sourceProblem(env.store.file, kind, 'new-page', label)
      if (problem || !category || !pages) { setError(problem || 'The pages are not available here.'); return }
      if (clash) return
      const clean = label.replace(/\s+/g, ' ').trim()
      setCreating(true); setError('')
      try {
        const columns = category === 'tools' ? toolListColumns() : []
        const listOwners = env.store.file.owners
        const id = await createPage(pages.onDemand, pages.menu, { kind: 'table', name: clean, description: '', icon: defaultIcon, group: onDemandGroup, newGroup: null, owners: listOwners, ownersFromList: listOwners, hidden: true, columns })
        const mapping = category === 'tools' ? guessMapping('ondemand', columns.map((column): [string, string] => [column.id, column.name])) : emptyMapping()
        const next = addSource(addTab(env.store.file, { pageId: id, name: clean, kind: 'table' }), { kind, name: clean, ref: id, mapping, category })
        await env.store.save(next, `Tool Validations: add source ${clean} (${kindLabel(kind)}, ${categoryLabel(category)}) on a new table page ${id}`, `Tool Validations · add source ${clean}`)
        onClose()
      } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); setCreating(false) }
      return
    }
    const problem = categoryProblem(category) || sourceProblem(env.store.file, kind, ref, label)
    if (problem || !category) { setError(problem); return }
    const read = readSource({ kind, ref }, env.sources)
    const mapping = category === 'tools' ? guessMapping(kind, read.options) : emptyMapping()
    void run(addSource(env.store.file, { kind, name: label, ref, mapping, category }), `Tool Validations: add source ${label} (${kindLabel(kind)}, ${categoryLabel(category)})`, `Tool Validations · add source ${label}`)
  }
  const pageField = <fieldset className="pgb-kinds"><legend>Table page</legend>
    {([['new', 'New table page', 'Created now in Git, hidden from the menu, with its rows entered on this source\u2019s tab.'], ['existing', 'An existing table page', 'A table page already in the app.']] as [PageChoice, string, string][]).map(([key, label, detail]) =>
      <div key={key} className="pgb-kind"><label className="check"><input type="radio" name="source-page" checked={pageChoice === key} onChange={() => { setPageChoice(key); setRef(''); setError('') }} /> {label}</label><small>{detail}</small></div>)}
  </fieldset>
  return <Modal title="Add a source" eyebrow="TOOL VALIDATIONS · SOURCES" onClose={() => { if (!busy && !creating) onClose() }}>
    <form onSubmit={(event) => void submit(event)}>
      <RequiredLegend />
      <label>Kind<select value={kind} onChange={(event) => { setKind(event.target.value as Exclude<ToolSourceKind, 'stream'>); setRef(''); setName('') }}>{sourceKinds.filter((entry) => entry.key !== 'stream').map((entry) => <option key={entry.key} value={entry.key}>{entry.label}</option>)}</select></label>
      {kind === 'ondemand' && pageField}
      {!creatingPage && <label><span className="field-label">{kind === 'azure' ? 'Connection' : kind === 'windchill' ? 'Windchill export' : 'Table page'}<RequiredMark /></span><select required value={ref} onChange={(event) => { setRef(event.target.value); setName(choices.find(([key]) => key === event.target.value)?.[1] ?? '') }}><option value="">Choose…</option>{choices.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>}
      {creatingPage
        ? <><PageNameField value={name} clash={clash} onChange={(value) => { setName(value); setError('') }} /><small className="muted">The name of the source, of its tab and of its new page, up to {maxTabName} characters.</small></>
        : <label><span className="field-label">Name<RequiredMark /></span><input required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} /><small>How the source is listed in the master list.</small></label>}
      <CategoryField value={category} onChange={(next) => { setCategoryChoice(next); setError('') }} />
      {creatingPage && category === 'tools' && <Notice tone="info">The page starts with the columns Tool, Version, Validation date and Validity (months), mapped to the master list; Set up columns… on its tab changes them.</Notice>}
      {category === 'documents' && <Notice tone="info">No field mapping is needed: its tab lists every column of its rows. It never adds to or changes the master list.</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      <Actions busy={busy || creating} onCancel={onClose} label="Add source" why={env.store.reason || newWhy} />
    </form>
  </Modal>
}
export function MappingDialog({ env, source, onClose }: { env: ToolValidationsEnv; source: ToolSource; onClose: () => void }) {
  const read = useMemo(() => readSource(source, env.sources), [source, env.sources])
  const [mapping, setMappingDraft] = useState<ToolMapping>(() => mappingFor(source, read.options, columnsOf(env.store.file)))
  // TVL-32: the category, changed here (the Tool Validations query stays a Tool List).
  const [category, setCategoryChoice] = useState<SourceCategory>(categoryOf(source))
  const { busy, error, setError, run } = useSaving(env, onClose)
  const inputs = read.missing || category === 'documents' ? [] : read.read(mapping)
  const tools = new Set(inputs.map((input) => `${input.name}@${input.version}`)).size
  const fed = env.store.file.tools.filter((entry) => entry.sources[source.id]?.inSource).length
  const options = (current?: string): [string, string][] => current && !read.options.some(([key]) => key === current) ? [...read.options, [current, `${current} (not in the data here)`]] : read.options
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (category === 'documents') {
      if (categoryOf(source) === 'documents') { onClose(); return }
      const result = setCategory(env.store.file, source.id, 'documents', stampNow(), env.who || undefined)
      void run(result.file, `Tool Validations: ${sourceLabel(source)} is Validation Documents${result.gone.length ? ` — ${result.gone.length} no longer in the source` : ''}${result.removed.length ? `, ${result.removed.length} removed from the master list` : ''}`, `Tool Validations · category of ${sourceLabel(source)}`)
      return
    }
    if (!mapping.name) { setError('Choose the field that gives the tool name.'); return }
    const changed = category !== categoryOf(source)
    void run(setMapping(setCategory(env.store.file, source.id, 'tools', stampNow(), env.who || undefined).file, source.id, mapping), `Tool Validations: field mapping of ${sourceLabel(source)}${changed ? ' (Tool List)' : ''}`, `Tool Validations · field mapping of ${sourceLabel(source)}`)
  }
  return <Modal title={`Field mapping of ${sourceLabel(source)}`} eyebrow="TOOL VALIDATIONS · SOURCES" wide onClose={() => { if (!busy) onClose() }}>
    <form onSubmit={submit}>
      <RequiredLegend />
      {source.kind === 'stream' ? <p className="muted">Category: <strong>{categoryLabel('tools')}</strong> — the Tool Validations query is always the Tool List; its Validation Documents query is set in Admin → Streams → Stream mapping → Tool Validations queries.</p>
        : <CategoryField value={category} onChange={(next) => { setCategoryChoice(next); setError('') }} />}
      {category === 'documents' ? <>
        <Notice tone="info">A Validation Documents source needs no field mapping: its tab lists every column of its rows. It never adds to or changes the master list.</Notice>
        {categoryOf(source) === 'tools' && fed > 0 && <Notice tone="warning">{fed} tool{fed === 1 ? '' : 's'} of the master list came from {sourceLabel(source)}: {fed === 1 ? 'it is' : 'they are'} removed from the list, with dates and notes, unless another source holds {fed === 1 ? 'it' : 'them'} (TVL-39).</Notice>}
      </> : <>
      {!source.mapping.confirmed && <Notice tone="warning">These are the app's guesses — check each field against the data, then save the mapping.</Notice>}
      {read.missing && <Notice tone="info">{read.missing} The fields offered are the saved ones only.</Notice>}
      {fieldsOf(source).map((field) => <label key={field.key}><span className="field-label">{field.label}{field.required && <RequiredMark />}</span><select required={field.required} value={mapped(mapping, field.key) ?? ''} onChange={(event) => setMappingDraft((current) => ({ ...current, [field.key]: event.target.value || (isAzureField(field.key) ? noField : undefined) }))}><option value="">{field.required ? 'Choose…' : field.key === 'validationDate' && isAzureKind(source.kind) ? 'None — the completion date' : 'None'}</option>{options(mapping[field.key]).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select><small>{field.help}{field.key === 'validationDate' && isAzureKind(source.kind) ? ' From Azure DevOps: the completion date (Stream mapping → Tool Validations queries) unless another field is chosen.' : ''}</small></label>)}
      {mappableColumns(columnsOf(env.store.file), source.kind).map((column) => <label key={column.id}><span className="field-label">{column.name}</span><select value={mapping.columns?.[column.id] && mapping.columns[column.id] !== noField ? mapping.columns[column.id] : ''} onChange={(event) => setMappingDraft((current) => ({ ...current, columns: { ...current.columns, [column.id]: event.target.value || noField } }))}><option value="">None</option>{options(mapping.columns?.[column.id]).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select><small>{column.type === 'list' ? 'A value that is not in the column’s list is shown as it is, marked Not in list (or through an alias).' : `Fills the column ${column.name}; a value an owner typed is kept.`}</small></label>)}
      <label>Validity period numbers are in<select value={mapping.periodUnit} onChange={(event) => setMappingDraft((current) => ({ ...current, periodUnit: event.target.value === 'years' ? 'years' : 'months' }))}><option value="months">Months</option><option value="years">Years</option></select><small>For a plain number; a text with its unit (“2 years”, “24 months”) is read as written.</small></label>
      <p className="muted" role="status">{read.missing ? '' : `${read.rows} row${read.rows === 1 ? '' : 's'} read here give ${tools} tool${tools === 1 ? '' : 's'} with this mapping.`}</p>
      </>}
      {error && <Notice tone="error">{error}</Notice>}
      <Actions busy={busy} onCancel={onClose} label="Save to Git" why={env.store.reason} />
    </form>
  </Modal>
}
export function MergeDialog({ env, source, onClose }: { env: ToolValidationsEnv; source: ToolSource; onClose: () => void }) {
  const read = useMemo(() => readSource(source, env.sources), [source, env.sources])
  const { busy, error, run } = useSaving(env, onClose)
  // One time stamp for the preview and the save, so what is saved is what was shown.
  const [openedAt] = useState(stampNow)
  const result = useMemo(() => mergeSource(env.store.file, source.id, read.read(mappingFor(source, read.options, columnsOf(env.store.file))), openedAt, env.who || undefined), [env.store.file, source, read, openedAt, env.who])
  const list = (names: string[]) => names.length > 8 ? `${names.slice(0, 8).join(', ')} and ${names.length - 8} more` : names.join(', ')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    void run(markMerged(result.file, source.id, openedAt, env.who || undefined), `Tool Validations: merge ${sourceLabel(source)} — ${mergeSummary(result)}`, `Tool Validations · merge ${sourceLabel(source)}`)
  }
  return <Modal title={`Merge ${sourceLabel(source)} into the master list`} eyebrow="TOOL VALIDATIONS · SOURCES" onClose={() => { if (!busy) onClose() }}>
    <form onSubmit={submit}>
      {!source.mapping.confirmed && <Notice tone="warning">The field mapping of this source is still the app's guess. Check it (Edit mapping…) before merging.</Notice>}
      <p>{read.rows} row{read.rows === 1 ? '' : 's'} of <strong>{read.target}</strong> read with its field mapping: <strong>{mergeSummary(result)}</strong>.</p>
      <ul>
        {result.added.length > 0 && <li>New: {list(result.added)}</li>}
        {result.updated.length > 0 && <li>Linked or updated (a date changed by hand stays): {list(result.updated)}</li>}
        {/* TVL-39: a tool in no source any more is removed; one another source still holds stays. */}
        {result.removed.length > 0 && <li>Removed from the master list — in no source any more, with their dates and notes: {list(result.removed)}</li>}
        {result.gone.length > result.removed.length && <li>No longer in this source, kept — another source still holds them: {list(result.gone.filter((name) => !result.removed.includes(name)))}</li>}
      </ul>
      {error && <Notice tone="error">{error}</Notice>}
      <Actions busy={busy} onCancel={onClose} label="Merge into master list" why={env.store.reason} />
    </form>
  </Modal>
}
// TVL-40: the tools only this source holds are removed with it, in the same save; those another source holds stay.
export function RemoveSourceDialog({ env, source, onClose }: { env: ToolValidationsEnv; source: ToolSource; onClose: () => void }) {
  const { busy, error, run } = useSaving(env, onClose)
  const linked = env.store.file.tools.filter((entry) => entry.sources[source.id]).length
  const only = toolsOnlyIn(env.store.file, source.id), kept = linked - only.length
  const list = only.length > 8 ? `${only.slice(0, 8).join(', ')} and ${only.length - 8} more` : only.join(', ')
  return <Modal title={`Remove the source ${sourceLabel(source)}`} eyebrow="TOOL VALIDATIONS · SOURCES" onClose={() => { if (!busy) onClose() }}>
    <form onSubmit={(event) => { event.preventDefault(); void run(removeSource(env.store.file, source.id), `Tool Validations: remove source ${sourceLabel(source)}${only.length ? ` — ${only.length} removed from the master list: in no source any more` : ''}`, `Tool Validations · remove source ${sourceLabel(source)}`) }}>
      <p>Remove <strong>{sourceLabel(source)}</strong> and its field mapping from the master list's sources? Its own page and data are not changed.</p>
      {only.length > 0 && <Notice tone="warning">{only.length} tool{only.length === 1 ? '' : 's'} of the master list {only.length === 1 ? 'is' : 'are'} in no other source: {only.length === 1 ? 'it is' : 'they are'} <strong>removed</strong> from the list with this source, with dates and notes — {list}.</Notice>}
      {kept > 0 && <p className="muted">{kept} tool{kept === 1 ? '' : 's'} another source holds stay{kept === 1 ? 's' : ''}.</p>}
      {error && <Notice tone="error">{error}</Notice>}
      <Actions busy={busy} onCancel={onClose} label={`Remove ${sourceLabel(source)}`} why={env.store.reason} danger />
    </form>
  </Modal>
}
