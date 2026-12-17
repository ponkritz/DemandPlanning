import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Modal, Notice, RequiredLegend, RequiredMark, WriteBlocked } from './ui'
import { PersonPicker } from './PersonPicker'
import { useRecordFeatures, type RecordsAzure } from './RecordFeatures'
import { projectApiBase } from '../azureClient'
import { formatDate } from '../format'
import { addActionBlock, emptyNotes, itemLink, kindList, maxActionText, maxEntries, maxFocus, maxFocusText, maxItemText, maxItems, newItemId, notesProblem, slideTitles, withItem, type ActionItem, type ActionKey, type PiNotes, type SlideKey } from '../piMeetingActions'
import type { AnyRecords, RecordFields, RecordItem } from '../records'
import { improvementRecords } from '../improvements'
import { initiativeRecords } from '../aiInitiatives'
import { useRecords } from '../useRecords'
import type { AzureWorkspace } from '../useAzureWorkspace'
import type { GitStorage } from '../useGitStorage'
import type { MeetingLists } from '../usePiMeeting'
import '../piMeetingActions.css'

// PIR-258, PIR-262 The editors of the team's actions in the PI Review Meeting's Conduct (moved from the retired PI Review
// Testing page): under a question → action slide its Action, under Focus areas the three focus areas, under the Action
// list the list with its Add / Change / Remove pop-ups; under Risks Record risk…, under the slides Improvements and AI
// initiatives (PIR-287) their open entries with Create Feature… and Record improvement… — each the app's own, unchanged, for the
// people with its existing right. On screen only: the slides show what is typed, never these controls.
type Kinds = 'risks' | 'improvements' | 'initiatives'
// What the PI Review page passes for the actions (AppPages): Git storage, the Time Writing connection (Create Feature…,
// the item links), who saves, the known people, the records setup (on, fields), the manage rights and the record pop-ups.
export interface MeetingActionsEnv {
  git: GitStorage; azure: AzureWorkspace; name: string; viewingAs: boolean; isSample: boolean; people: string[]; version: number
  records: Record<Kinds, { on: boolean; fields: RecordFields }>; manage: Record<Kinds, boolean>
  onRecordRisk: () => void; onRecordImprovement: () => void
}
type RecordStore = ReturnType<typeof useRecords>
export interface MeetingEditors { env: MeetingActionsEnv; improvementStore: RecordStore; initiativeStore: RecordStore }
type Change = (next: (value: PiNotes) => PiNotes) => void

// PIR-262: the open improvements and AI initiatives of the deck on screen — read from Git while the deck is open, the
// slide rebuilt only when a list really changes (KB-283). A file that cannot be read or used is named with a fixed
// reason on the slide (never a Git error, PIR-43).
export function WithMeetingLists({ env, children }: { env: MeetingActionsEnv; children: (lists: MeetingLists, editors: MeetingEditors) => ReactNode }) {
  const who = { name: env.name, viewingAs: env.viewingAs, isSample: env.isSample }
  const improvementStore = useRecords(env.git, who, improvementRecords.any)
  const initiativeStore = useRecords(env.git, who, initiativeRecords.any)
  const { reload: reloadImprovements } = improvementStore, { reload: reloadInitiatives } = initiativeStore
  // After Record improvement… (or a record elsewhere) the lists and the slide show it.
  useEffect(() => { if (env.version) { void reloadImprovements(); void reloadInitiatives() } }, [env.version, reloadImprovements, reloadInitiatives])
  const unread = !env.isSample && env.git.connected
  const noteOf = (kind: AnyRecords, store: RecordStore) => store.ready || store.reading || !store.listNote || !unread ? store.listNote : kind.listNote({ isSample: false, connected: true, loaded: true, fileError: 'it could not be read or used' })
  const { on: improvementsOn, fields: improvementFields } = env.records.improvements, { on: initiativesOn, fields: initiativeFields } = env.records.initiatives
  // The file counts only once read: before that useRecords hands a new empty file on every render.
  const improvementFile = improvementStore.ready ? improvementStore.file : undefined, initiativeFile = initiativeStore.ready ? initiativeStore.file : undefined
  const improvementNote = noteOf(improvementRecords.any, improvementStore), initiativeNote = noteOf(initiativeRecords.any, initiativeStore)
  const lists = useMemo<MeetingLists>(() => ({
    ...(improvementsOn ? { improvements: kindList(improvementRecords.any, { file: improvementFile ?? improvementRecords.any.empty(), ready: Boolean(improvementFile), note: improvementNote }, improvementFields) } : {}),
    ...(initiativesOn ? { initiatives: kindList(initiativeRecords.any, { file: initiativeFile ?? initiativeRecords.any.empty(), ready: Boolean(initiativeFile), note: initiativeNote }, initiativeFields) } : {}),
  }), [improvementsOn, improvementFields, improvementFile, improvementNote, initiativesOn, initiativeFields, initiativeFile, initiativeNote])
  return <>{children(lists, { env, improvementStore, initiativeStore })}</>
}

// PIR-258: under a question → action slide in Conduct, what is written into it (the slide shows the text).
export function ActionEditor({ slide, notes, change, editors }: { slide: SlideKey; notes: PiNotes; change: Change; editors: MeetingEditors }) {
  const { records, onRecordRisk } = editors.env
  return <section className="pma-editor" aria-label={`Write into ${slideTitles[slide].question}`}>
    <h3>{slideTitles[slide].question}</h3>
    {slide === 'focus' ? <FocusEditor notes={notes} change={change} />
      : slide === 'actions' ? <ActionsEditor notes={notes} change={change} editors={editors} />
        : <>
          <label className="pma-action"><span>Action</span>
            <textarea aria-label={`Action of ${slideTitles[slide].eyebrow.toLowerCase()}`} maxLength={maxActionText} value={notes.actions[slide as ActionKey] ?? ''} placeholder="What do we do about it — who, by when?" onChange={(event) => { const text = event.target.value; change((value) => ({ ...value, actions: { ...value.actions, [slide]: text } })) }} />
          </label>
          {/* PIR-262: the app's own record pop-ups (RSK-01, IMP-01), each with its own refusals. */}
          {slide === 'risks' && records.risks.on && <div className="button-row"><button type="button" className="ghost" onClick={onRecordRisk}>Record risk…</button></div>}
        </>}
  </section>
}
// PIR-287: under the slide Improvements or AI initiatives in Conduct, the controls of PIR-262 of that kind — the open
// entries with Create Feature…, and Record improvement… under Improvements (the same pop-ups and rights).
export function ListEditor({ which, editors }: { which: 'improvements' | 'initiatives'; editors: MeetingEditors }) {
  const { records, onRecordImprovement } = editors.env
  if (!records[which].on) return null
  return <section className="pma-editor" aria-label={which === 'improvements' ? 'The open improvements' : 'The open AI initiatives'}>
    {which === 'improvements' ? <KindTable editors={editors} store={editors.improvementStore} kindKey="improvements" kind={improvementRecords.any} />
      : <KindTable editors={editors} store={editors.initiativeStore} kindKey="initiatives" kind={initiativeRecords.any} />}
    {which === 'improvements' && <div className="button-row"><button type="button" className="ghost" onClick={onRecordImprovement}>Record improvement…</button></div>}
  </section>
}

// PIR-262: the open improvements or AI initiatives with the pages' own Create Feature… (RFE-01…RFE-08) and its column
// Feature — on screen only. A small fixed list (at most six rows), so a plain grid (UI-STANDARDS §5).
function KindTable({ editors, store, kindKey, kind }: { editors: MeetingEditors; store: RecordStore; kindKey: 'improvements' | 'initiatives'; kind: AnyRecords }) {
  const { name, records, manage, azure } = editors.env
  const setup = useMemo(() => kind.setupOf(store.ready ? store.file : null, records[kindKey].fields), [kind, store.ready, store.file, records, kindKey])
  const features = useRecordFeatures({ kindKey, kind, store, name, manage: manage[kindKey], setup, azure: azure as RecordsAzure })
  const open: RecordItem[] = kind.inOrder(store.file).filter((entry) => !kind.isEnded(entry))
  const { spec } = kind
  return <div>
    <h3 className="pma-subhead">{spec.Many}</h3>
    {features?.note}
    {store.listNote ? <Notice tone="info">{store.listNote}</Notice> : store.reading ? <p className="muted" role="status">Reading the {spec.many}…</p>
      : !open.length ? <p className="muted">No open {spec.many}.</p>
      : <div className="pma-table-wrap"><table className="pma-table">
        <thead><tr><th scope="col">{spec.One}</th><th scope="col">Status</th><th scope="col">Feature</th><th scope="col">Recorded by</th><th scope="col">Actions</th></tr></thead>
        <tbody>{open.slice(0, maxEntries).map((entry) => <tr key={entry.id}>
          <td>{entry.title}</td><td>{kind.statusLabel(entry.status, store.file, setup)}</td>
          <td>{features?.column?.render?.(entry) ?? (entry.feature ? `#${entry.feature.id}` : '—')}</td>
          <td>{entry.by}</td>
          <td className="pma-row-actions">{features?.action(entry)}</td>
        </tr>)}</tbody>
      </table></div>}
    {open.length > maxEntries && <p className="muted">The first {maxEntries} of {open.length} open {spec.many}, in the order on the {spec.Many} page.</p>}
    {features?.dialogs}
  </div>
}

// PIR-258: up to three focus areas for the next PI.
function FocusEditor({ notes, change }: { notes: PiNotes; change: Change }) {
  const set = (at: number, text: string) => change((value) => { const focus = [...value.focus]; while (focus.length <= at) focus.push(''); focus[at] = text; while (focus.length && !focus[focus.length - 1]) focus.pop(); return { ...value, focus } })
  return <div className="pma-focus">{Array.from({ length: maxFocus }, (_, at) => <label key={at}>Focus area {at + 1}
    <input type="text" maxLength={maxFocusText} value={notes.focus[at] ?? ''} onChange={(event) => set(at, event.target.value)} />
  </label>)}</div>
}

// PIR-258: the action list — action, owner (a display name), due date and the QMS-0025 item (a link).
function ActionsEditor({ notes, change, editors }: { notes: PiNotes; change: Change; editors: MeetingEditors }) {
  const { people, name, azure } = editors.env
  const base = azure.config ? projectApiBase(azure.config) : ''
  const [editing, setEditing] = useState<ActionItem | 'new' | null>(null)
  const [removing, setRemoving] = useState<ActionItem | null>(null)
  const full = notes.items.length >= maxItems
  return <>
    {!notes.items.length ? <p className="muted">No actions yet.</p> : <div className="pma-table-wrap"><table className="pma-table">
      <thead><tr><th scope="col">Action</th><th scope="col">Owner</th><th scope="col">Due</th><th scope="col">QMS-0025 item</th><th scope="col">Actions</th></tr></thead>
      <tbody>{notes.items.map((item) => { const link = item.feature ? itemLink(item.feature, azure.items, base) : ''; return <tr key={item.id}>
        <td>{item.action}</td><td>{item.owner}</td><td>{item.due ? formatDate(item.due) : '—'}</td>
        <td>{item.feature ? link ? <a href={link} target="_blank" rel="noreferrer" aria-label={`Open #${item.feature} in Azure DevOps`}>#{item.feature}</a> : `#${item.feature}` : '—'}</td>
        <td className="pma-row-actions"><div className="button-row"><button type="button" className="text-button" aria-label={`Change ${item.action}…`} onClick={() => setEditing(item)}>Change…</button><button type="button" className="text-button" aria-label={`Remove ${item.action}…`} onClick={() => setRemoving(item)}>Remove…</button></div></td>
      </tr> })}</tbody>
    </table></div>}
    <div className="button-row"><button type="button" className="ghost" disabled={full} title={full ? `At most ${maxItems} actions.` : undefined} onClick={() => setEditing('new')}>＋ Add action…</button>{full && <WriteBlocked reason={`At most ${maxItems} actions.`} />}</div>
    {editing && <ItemDialog item={editing === 'new' ? null : editing} people={people} name={name} onClose={() => setEditing(null)}
      onDone={(item) => { change((value) => withItem(value, item)); setEditing(null) }} />}
    {removing && <Modal eyebrow="PI REVIEW MEETING · ACTION LIST" title="Remove this action?" form={false} onClose={() => setRemoving(null)}>
      <p>“{removing.action}” is taken out of the action list when you save the actions to Git.</p>
      <div className="modal-actions"><button type="button" className="ghost" onClick={() => setRemoving(null)}>Cancel</button><button type="button" className="danger-button" onClick={() => { const id = removing.id; change((value) => ({ ...value, items: value.items.filter((entry) => entry.id !== id) })); setRemoving(null) }}>Remove</button></div>
    </Modal>}
  </>
}

// PIR-289: ＋ Add action… under every slide of the deck in Conduct — the pop-up of the Action list, adding one item to
// the same draft (written only by Save actions to Git). Disabled with the reason where the actions cannot be saved
// (saveWhy: the reasons of PIR-259) and at 50 actions. Not on the Action list slide, whose editor has the button.
export function AddAction({ notes, change, editors, saveWhy }: { notes: PiNotes; change: Change; editors: MeetingEditors; saveWhy: string }) {
  const [adding, setAdding] = useState(false)
  const why = addActionBlock(notes.items.length, saveWhy)
  return <div className="button-row pma-add-action">
    <button type="button" className="ghost" disabled={Boolean(why)} title={why || undefined} onClick={() => setAdding(true)}>＋ Add action…</button>
    <WriteBlocked reason={why} />
    {!why && <small className="muted">{notes.items.length ? `${notes.items.length} on the Action list.` : 'Adds to the Action list.'}</small>}
    {adding && <ItemDialog item={null} people={editors.env.people} name={editors.env.name} onClose={() => setAdding(false)} onDone={(item) => { change((value) => withItem(value, item)); setAdding(false) }} />}
  </div>
}

function ItemDialog({ item, people, name, onClose, onDone }: { item: ActionItem | null; people: string[]; name: string; onClose: () => void; onDone: (item: ActionItem) => void }) {
  const [action, setAction] = useState(item?.action ?? '')
  const [owner, setOwner] = useState(item?.owner ?? '')
  const [due, setDue] = useState(item?.due ?? '')
  const [feature, setFeature] = useState(item?.feature ? String(item.feature) : '')
  const who = owner || name
  const next: ActionItem = { id: item?.id ?? '', action: action.trim(), owner: who.trim(), ...(due ? { due } : {}), ...(feature.trim() ? { feature: Number(feature.trim()) } : {}) }
  const why = !action.trim() ? 'Write the action.' : !who.trim() ? 'Choose the owner.' : feature.trim() && !/^\d{1,9}$/.test(feature.trim()) ? 'The QMS-0025 item is its ID (a number).' : notesProblem({ ...emptyNotes('PI'), items: [{ ...next, id: 't-000000000000' }] }).replace(/^Action 1:? ?/, '')
  return <Modal eyebrow="PI REVIEW MEETING · ACTION LIST" title={item ? 'Change action' : 'Add action'} onClose={onClose}>
    <RequiredLegend />
    <label><span className="field-label">Action<RequiredMark /></span><textarea required maxLength={maxItemText} value={action} onChange={(event) => setAction(event.target.value)} /></label>
    <label><span className="field-label">Owner<RequiredMark /></span><PersonPicker label="Owner" required value={owner} people={people} onChange={setOwner} meLabel={name || 'Choose a person…'} /></label>
    <label>Due date<input type="date" value={due} onChange={(event) => setDue(event.target.value)} /></label>
    <label>QMS-0025 item ID<input type="text" inputMode="numeric" value={feature} placeholder="e.g. a Feature created with Create Feature…" onChange={(event) => setFeature(event.target.value)} /></label>
    <div className="modal-actions">
      {why && <WriteBlocked reason={why} />}
      <button type="button" className="ghost" onClick={onClose}>Cancel</button>
      <button type="button" className="primary" disabled={Boolean(why)} onClick={() => onDone({ ...next, id: item?.id ?? newItemId() })}>{item ? 'Change' : 'Add'}</button>
    </div>
  </Modal>
}
