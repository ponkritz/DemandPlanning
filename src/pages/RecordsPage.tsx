import { useEffect, useMemo, useState } from 'react'
import { initiativeRecords } from '../aiInitiatives'
import { runInBackground } from '../backgroundJobs'
import { DataTable, type DataColumn } from '../components/DataTable'
import { MultiSelect } from '../components/MultiSelect'
import { RecordFields, type Lists } from '../components/RecordDialog'
import { Modal, Notice, Page, TablePanel, WriteBlocked } from '../components/ui'
import type { AzureWorkItem } from '../domain'
import { formatDate, formatShortDate } from '../format'
import { improvementRecords } from '../improvements'
import { entryValue, filterOptions, isBuiltIn, passesFilter, typedValue, valueText, type FieldDef, type FieldSetup } from '../recordFields'
import { featureChoices, featureTitles, recordReason as reasonOf, recordStamp, type AnyRecords, type RecordDraft, type RecordFields as FieldsSetup, type RecordItem } from '../records'
import { riskRecords } from '../risks'
import { usePageSettingsGear } from '../usePageSettingsGear'
import type { GitStorage } from '../useGitStorage'
import { useRecords, type RecordsStore } from '../useRecords'

// REC-01, REC-02: a page of the shared records under Data Insights — Risks, Improvements, AI Initiatives: every entry of
// the kind that is not removed, with who recorded it, the search, sort and export of the former All tab (RSK-08, IMP-05,
// AII-06) less the fields set up as hidden (REC-07); the page action Record …; per row Change…, Close / Reopen (not for
// AI initiatives) and Remove… for the recorder and the holders of the kind's manage permission (REC-05). The page reads
// its file when it is opened. Loaded on demand (REC-09).
export type RecordsPageKind = 'risks' | 'improvements' | 'initiatives'
const kinds: Record<RecordsPageKind, AnyRecords> = { risks: riskRecords.any, improvements: improvementRecords.any, initiatives: initiativeRecords.any }
const intro: Record<RecordsPageKind, string> = {
  risks: 'Every risk recorded by anyone in the team, with who recorded it — open risks first, newest first.',
  improvements: 'Every scope for improvement recorded by anyone in the team, with who recorded it — open ones first, newest first.',
  initiatives: 'Every AI initiative recorded by anyone in the team — its tool, how far it is and what it brings — those not stopped first, newest first.',
}
const recordLabel: Record<RecordsPageKind, string> = { risks: 'Record risk…', improvements: 'Record improvement…', initiatives: 'Record AI initiative…' }

export interface RecordsPageProps {
  kind: RecordsPageKind
  git: GitStorage
  // The person (display name; '' = not known) and the e-mail that finds their Features first (never saved).
  name: string; email: string
  viewingAs: boolean; isSample: boolean
  // REC-05: the kind's manage permission (the viewed rights in View as).
  manage: boolean
  fields: FieldsSetup
  // RCF-04: the team's display names for an Assigned To field.
  people?: readonly string[]
  items: readonly AzureWorkItem[]
  // Opens the Record pop-up of the kind (by the rules of its Home button).
  onRecord: () => void
  // Bumped after a save from the Record pop-up: the page reads its file again.
  version: number
}

// Each kind is a page of its own: another kind opens afresh (its own file, search and pop-ups).
export const RecordsPage = (props: RecordsPageProps) => <KindPage key={props.kind} {...props} />
const noPeople: readonly string[] = []
function KindPage({ kind: key, git, name, email, viewingAs, isSample, manage, fields, people = noPeople, items, onRecord, version }: RecordsPageProps) {
  const kind = kinds[key]
  const store = useRecords(git, { name, viewingAs, isSample }, kind)
  const { reload } = store
  // REC-01: read when the page opens, and again after a save from the Record pop-up.
  useEffect(() => { if (version) void reload() }, [version, reload])
  const settingsGear = usePageSettingsGear()
  const choices = useMemo(() => featureChoices(items, { email, name }), [items, email, name])
  // RCF-02: the fields as the kind's file sets them up (as released while it has none).
  const setup = useMemo(() => kind.setupOf(store.ready ? store.file : null, fields), [kind, store.ready, store.file, fields])
  const lists = useMemo(() => ({ titles: store.ready ? kind.titleSuggestions(store.file) : [], adaptive: Object.fromEntries(setup.fields.filter((field) => field.type === 'adaptive').map((field) => [field.key, kind.adaptiveOf(store.ready ? store.file : null, field.key, setup)])), choices, people }), [kind, store.ready, store.file, choices, setup, people])
  return <Page intro={intro[key]} actions={<><button type="button" className="ghost" onClick={onRecord}>{recordLabel[key]}</button>{settingsGear}</>}>
    <AllRecords kind={kind} store={store} name={name} manage={manage} fields={fields} setup={setup} lists={lists} />
  </Page>
}

// RSK-08, RSK-09, IMP-05, AII-06, REC-02: every record that is not removed, with who recorded it; Change…, Close / Reopen
// and Remove… by the rights (a kind with statuses of its own has no Close / Reopen: Change… sets the status). RCF-11: one
// column per field shown, in the order set up (hideable with Columns; the export follows), then Recorded by and Recorded.
// RCF-12: a filter per dropdown field shown (Fixed, Adaptive, Assigned To; the Status too) before the search.
function AllRecords({ kind, store, name, manage, fields, setup, lists }: { kind: AnyRecords; store: RecordsStore; name: string; manage: boolean; fields: FieldsSetup; setup: FieldSetup; lists: Lists }) {
  const { spec } = kind, { one, many } = spec
  const area = spec.Many.toUpperCase()
  const [search, setSearch] = useState('')
  const [chosen, setChosen] = useState<Record<string, string[]>>({})
  const [changing, setChanging] = useState<RecordItem | null>(null)
  const [removing, setRemoving] = useState<RecordItem | null>(null)
  const all = useMemo(() => kind.listed(store.file), [kind, store.file])
  const shownFields = setup.fields.filter((field) => field.mode !== 'hidden')
  const filterFields = shownFields.filter((field) => field.type === 'fixed' || field.type === 'adaptive' || field.type === 'person')
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const closedText = (entry: RecordItem) => `${kind.statusLabel('closed', store.file, setup)} ${formatShortDate(entry.closedAt)} by ${entry.closedBy ?? ''}`
  // The text of a field on an entry, as the table shows it.
  const textOf = (field: FieldDef, entry: RecordItem): string => field.key === 'features' ? featureTitles(entry)
    : field.key === 'status' ? (!spec.statuses && entry.status === 'closed' ? closedText(entry) : kind.statusLabel(entry.status, store.file, setup))
    : valueText(field, entryValue(entry, field.key))
  const searchText = (entry: RecordItem) => [...shownFields.map((field) => textOf(field, entry)), entry.by].join(' ').toLowerCase()
  const rows = all.filter((entry) => filterFields.every((field) => passesFilter(field, entry, chosen[field.key] ?? [])) && (!words.length || words.every((word) => searchText(entry).includes(word))))
  const blocked = store.blocked
  const short = (entry: RecordItem) => entry.title.slice(0, 60)
  const act = (entry: RecordItem, what: 'closed' | 'reopened' | 'removed', label: string, done: string) => runInBackground(`${spec.key}:${entry.id}`, `${label} · ${short(entry)}`, async (progress) => {
    progress('Saving to Git…')
    try {
      // REC-05: the right is checked again before the write.
      if (!kind.rights(entry, { name, manage }).remove) throw new Error(`you may not change this ${one}.`)
      const at = recordStamp()
      await store.save(what, 1, (file) => what === 'closed' ? kind.close(file, entry.id, name, at) : what === 'reopened' ? kind.reopen(file, entry.id, name, at) : kind.remove(file, entry.id, name, at))
      return { text: done }
    } catch (failure) { return { text: reasonOf(failure), failed: true } }
  })
  const cell = (text: string, className = 'risk-cell') => text ? <span className={className}>{text}</span> : '—'
  const fieldColumn = (field: FieldDef): DataColumn<RecordItem> => {
    const id = isBuiltIn(field.key) ? field.key : `field:${field.key}`
    if (field.key === 'title') return { id, label: field.label, value: (entry) => entry.title, render: (entry) => <span className="risk-cell">{entry.title}</span> }
    if (field.type === 'number') return { id, label: field.label, align: 'right', value: (entry) => { const value = entryValue(entry, field.key); return typeof value === 'number' ? value : '' }, render: (entry) => textOf(field, entry) || '—' }
    if (field.type === 'date') return { id, label: field.label, value: (entry) => String(entryValue(entry, field.key) ?? ''), render: (entry) => formatShortDate(String(entryValue(entry, field.key) ?? '') || undefined), firstSortDesc: true }
    const className = field.type === 'longtext' ? 'risk-description' : field.key === 'status' || field.key === 'tool' || field.type === 'fixed' || field.type === 'person' ? 'risk-cell risk-cell-short' : 'risk-cell'
    return { id, label: field.label, value: (entry) => textOf(field, entry), render: (entry) => cell(textOf(field, entry), className) }
  }
  const columns: DataColumn<RecordItem>[] = [
    ...shownFields.map(fieldColumn),
    { id: 'by', label: 'Recorded by', value: (entry) => entry.by },
    { id: 'at', label: 'Recorded', value: (entry) => entry.at, render: (entry) => formatShortDate(entry.at), firstSortDesc: true },
    { id: 'actions', label: 'Actions', sortable: false, export: false, render: (entry) => {
      const rights = kind.rights(entry, { name, manage })
      if (!rights.change && !rights.close && !rights.remove) return null
      return <div className="button-row">
        {rights.change && <button type="button" className="ghost" disabled={Boolean(blocked)} title={blocked || undefined} aria-label={`Change ${entry.title}…`} onClick={() => setChanging(entry)}>Change…</button>}
        {rights.close && (entry.status !== 'closed'
          ? <button type="button" className="text-button" disabled={Boolean(blocked)} title={blocked || undefined} aria-label={`Close ${entry.title}`} onClick={() => act(entry, 'closed', `Close ${one}`, `Closed and saved to Git storage. It stays in the list${spec.meeting ? ' and leaves the Risks slide' : ''}.`)}>Close</button>
          : <button type="button" className="text-button" disabled={Boolean(blocked)} title={blocked || undefined} aria-label={`Reopen ${entry.title}`} onClick={() => act(entry, 'reopened', `Reopen ${one}`, 'Reopened and saved to Git storage.')}>Reopen</button>)}
        {rights.remove && <button type="button" className="text-button danger-text" disabled={Boolean(blocked)} title={blocked || undefined} aria-label={`Remove ${entry.title}…`} onClick={() => setRemoving(entry)}>Remove…</button>}
      </div>
    } },
  ]
  const title = `All ${many}`
  const info = `Every ${one} recorded by anyone, with who recorded it. ${spec.statuses ? 'Change… sets how far it is; removed' : `Closed ${many} stay in the list; removed`} ones leave it. The recorder changes their own; the holders of the right in Role rights change anyone’s. The columns are the fields set up for ${many}, in their order.`
  // RSK-08: with sample data, without Git storage or while the file cannot be used the panel says so instead of a list.
  if (store.listNote) return <TablePanel title={title} info={info}>{store.reading ? <p className="muted" role="status">{store.listNote}</p> : <Notice tone="warning">{store.listNote}</Notice>}</TablePanel>
  const anyActions = all.some((entry) => { const rights = kind.rights(entry, { name, manage }); return rights.change || rights.remove })
  // RCF-08: entries without a value in a field that is required now are reported, never silently invalid.
  const gaps = kind.gapsOf(store.file, setup)
  return <div className={`risk-list${kind.withTool || shownFields.length > 5 ? ' risk-list-wide' : ''}`}>
    <TablePanel title={title} info={info} count={kind.countText(rows.length, store.file)}>
      <WriteBlocked reason={anyActions ? blocked : ''} />
      {gaps.length > 0 && <Notice tone="warning">{gaps.map((gap) => `${gap.count} ${gap.count === 1 ? one : many} without ${gap.field}`).join('; ')}: {gaps.length === 1 ? 'the field is' : 'these fields are'} required now. Fill {gaps.length === 1 ? 'it' : 'them'} with Change… — a change is saved only with every required field filled.</Notice>}
      <DataTable id={`${spec.key}-page`} columns={columns} rows={rows} rowKey={(entry) => entry.id} exportName={spec.Many} empty={all.length ? `No ${one} matches the filters.` : `No ${many} are recorded yet.`}
        toolbar={<div className="button-row" role="group" aria-label={`${spec.One} filters`}>
          {filterFields.map((field) => <MultiSelect key={field.key} label={field.label} search options={filterOptions(field, all)} value={chosen[field.key] ?? []} onChange={(value) => setChosen((current) => ({ ...current, [field.key]: value }))} />)}
          <input type="search" placeholder="Search…" aria-label={`Search ${many}`} value={search} onChange={(event) => setSearch(event.target.value)} />
          <button type="button" className="ghost" onClick={() => { setSearch(''); setChosen({}) }}>Reset filters</button>
        </div>} />
    </TablePanel>
    {changing && <ChangeRecord kind={kind} entry={changing} store={store} name={name} manage={manage} fields={fields} setup={setup} lists={lists} onClose={() => setChanging(null)} />}
    {removing && <Modal eyebrow={`${area} · REMOVE`} title={`Remove “${short(removing)}”?`} form={false} onClose={() => setRemoving(null)}>
      <p>This removes the {one} “{removing.title}”, recorded by {removing.by} on {formatDate(removing.at)}, for everyone: it leaves the list{kind.withTool ? ' and the suggested titles and tools' : spec.meeting ? ', the suggested titles and the Risks slide of the PI Review Meeting' : ' and the suggested titles'}. It cannot be brought back.</p>
      <div className="modal-actions">
        <button type="button" className="ghost" onClick={() => setRemoving(null)}>Cancel</button>
        <button type="button" className="danger-button" onClick={() => { act(removing, 'removed', `Remove ${one}`, 'Removed for everyone and saved to Git storage.'); setRemoving(null) }}>Remove {one}</button>
      </div>
    </Modal>}
  </div>
}

// RSK-09, IMP-05, AII-06, REC-02, REC-07, RCF-04: Change… — the recorder's own record, or anyone's with the manage
// permission: every field shown by the setup, in its order, with its limits; a hidden field keeps the value the record
// has, a required one must be filled. Recorded by stays; who changed it and when is stored.
function ChangeRecord({ kind, entry, store, name, manage, fields, setup, lists, onClose }: { kind: AnyRecords; entry: RecordItem; store: RecordsStore; name: string; manage: boolean; fields: FieldsSetup; setup: FieldSetup; lists: Lists; onClose: () => void }) {
  const { spec } = kind
  const [draft, setDraft] = useState<RecordDraft>(() => ({ title: entry.title, description: entry.description, features: entry.features, status: entry.status, ...(kind.withTool ? { tool: entry.tool, benefit: entry.benefit } : {}), values: Object.fromEntries(Object.entries(entry.values ?? {}).map(([key, value]) => [key, typedValue(value)])) }))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  // The record's own Features stay choosable when they are not in the loaded data (with the title stored at the save).
  const all = useMemo(() => ({ ...lists, choices: [...lists.choices, ...entry.features.filter((feature) => !lists.choices.some((choice) => choice.id === feature.id))] }), [lists, entry.features])
  const why = store.blocked || (saving ? 'Saving to Git — see Background jobs.' : kind.featuresMissing(setup, all.choices.length) || kind.draftsProblem([draft], setup))
  function save() {
    if (why) return
    setSaving(true); setError('')
    const started = runInBackground(`${spec.key}:${entry.id}`, `Change ${spec.one} · ${draft.title.trim().slice(0, 60)}`, async (progress) => {
      progress('Saving to Git…')
      try {
        // REC-05: the right is checked again before the write.
        if (!kind.rights(entry, { name, manage }).change) throw new Error(`you may not change this ${spec.one}.`)
        await store.save('changed', 1, (file) => kind.change(file, entry.id, draft, name, recordStamp(), fields)); onClose(); return { text: 'Changed and saved to Git storage.' }
      } catch (failure) { setSaving(false); setError(reasonOf(failure)); return { text: reasonOf(failure), failed: true } }
    })
    if (!started) setSaving(false)
  }
  return <Modal eyebrow={`${spec.Many.toUpperCase()} · CHANGE`} title={`Change ${spec.one}`} onClose={onClose}>
    <form className="risk-form" onSubmit={(event) => { event.preventDefault(); save() }}>
      {entry.by.trim().toLowerCase() !== name.trim().toLowerCase() && <p className="muted">Recorded by {entry.by} on {formatDate(entry.at)}; it stays recorded by them, and the change is stored with your name.</p>}
      <fieldset className="risk-block plain-fieldset" disabled={saving}><RecordFields kind={kind} draft={draft} onChange={setDraft} lists={all} label={spec.One} setup={setup} /></fieldset>
      {error && <Notice tone="error">{error} Correct it and save again.</Notice>}
      <div className="modal-actions risk-actions">
        <WriteBlocked reason={why} />
        <button type="button" className="ghost" onClick={onClose}>Cancel</button>
        <button className="primary" disabled={Boolean(why)}>{saving ? 'Saving…' : 'Save to Git'}</button>
      </div>
    </form>
  </Modal>
}
