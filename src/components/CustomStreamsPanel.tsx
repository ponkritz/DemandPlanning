import { useContext, useState, type ReactNode } from 'react'
import { addCustomStream, changeCustomStream, customStreamsFile, duplicateEntry, duplicateProblem, epicChoices, shownNameOwner, type TakenName, maxAliases, removeCustomStream, ruleOptions, typedEpicIds, type CustomRule, type CustomStreamEntry } from '../customStreams'
import { writeBlockedReason } from '../access'
import { ReadOnlyContext } from '../useCan'
import { useCustomStreamsStore } from '../useCustomStreams'
import { EpicSetupContext } from '../useEpicSetup'
import { recordJob } from '../backgroundJobs'
import type { GitStorage } from '../useGitStorage'
import type { AzureWorkItem } from '../domain'
import { labelOf, readsLikeDp, streamLabel, type StreamDef } from '../streams'
import { MultiSelect } from './MultiSelect'
import { Modal, Notice, RequiredLegend, RequiredMark } from './ui'

// STR-01…06, STR-16…18: the streams the Tool Owner adds (streams.manage, CON-93) — name, source, one of the app's
// release rules, fuzzy Feature matching, earlier names, Epics — kept in the shared setup in Git (custom-streams.json,
// the file and code names stay "custom" so stored data is not broken). They are listed in Admin → Streams → Stream
// mapping like the built-in ones (STR-16), where ＋ Add stream… is always shown (STR-17); this hook gives the mapping
// the reason the viewer cannot change them, the notices, the Add / Edit pop-up and the Remove confirmation.
// Everyone else sees ＋ Add stream…, Edit and Remove disabled with the reason (CON-101, CON-102).
type Draft = { name: string; source: 'azure' | 'windchill'; rule: CustomRule; fuzzy: boolean; aliases: string; epics: number[]; otherEpics: string }
const blank: Draft = { name: '', source: 'azure', rule: 'title', fuzzy: false, aliases: '', epics: [], otherEpics: '' }
const draftOf = (entry: CustomStreamEntry): Draft => { const option = ruleOptions.find((rule) => rule.key === entry.rule)!; return { name: entry.name, source: option.source, rule: entry.rule, fuzzy: entry.fuzzy, aliases: (entry.aliases ?? []).join(', '), epics: entry.epics ?? [], otherEpics: '' } }
const list = (text: string) => text.split(/[,;\n]/).map((part) => part.trim()).filter(Boolean)

export interface StreamEditor { why: string; entries: CustomStreamEntry[]; add: () => void; edit: (entry: CustomStreamEntry) => void; remove: (entry: CustomStreamEntry) => void; duplicate: (stream: StreamDef) => void; duplicateWhy: (stream: StreamDef) => string; notices: ReactNode; dialogs: ReactNode }
// STR-21…STR-23: what Duplicate stream… needs from the Stream mapping — the Epics a built-in stream matches in (shared
// settings), the sentence that names the source the copy gets, and the copy of that source (a connection with the same
// server, project and query, shared like every stream connection); copySource returns what was done.
export interface DuplicateHooks { epicsOf: (stream: StreamDef) => number[]; sourceText: (stream: StreamDef, name: string) => string; copySource: (stream: StreamDef, name: string) => Promise<string> }

export function useStreamEditor({ git, canManageStreams, isSample, taken = [], items = [], hooks }: { git?: GitStorage; canManageStreams: boolean; isSample: boolean; taken?: TakenName[]; items?: AzureWorkItem[]; hooks?: DuplicateHooks }): StreamEditor {
  const store = useCustomStreamsStore()
  const readOnly = useContext(ReadOnlyContext)
  const epicSetup = useContext(EpicSetupContext)
  const entries = store?.entries ?? []
  const [editing, setEditing] = useState<{ name?: string; draft: Draft } | null>(null)
  const [removing, setRemoving] = useState<CustomStreamEntry | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [duplicating, setDuplicating] = useState<{ stream: StreamDef; name: string } | null>(null)
  // Fail closed (CON-101, CON-102): the reason the viewer cannot add, change or remove a stream, '' when they can.
  const why = !canManageStreams ? writeBlockedReason(readOnly, ['streams.manage'], 'in the shared stream mapping')
    : !store ? 'Adding streams is not available here.'
      : isSample ? 'Synthetic sample data is loaded: added streams are not saved to Git.'
        : !git?.connected ? 'Connect Git storage (My settings → Servers and PATs): added streams are kept in the shared setup in Git.'
          : git.readOnly ? 'Your Git token is read-only: added streams are saved to the shared setup in Git.'
            : !store.loaded ? (store.error ? `${customStreamsFile} could not be read: ${store.error}` : `Reading ${customStreamsFile} from Git…`) : ''
  const open = (entry?: CustomStreamEntry) => { setError(''); setEditing(entry ? { name: entry.name, draft: draftOf(entry) } : { draft: blank }) }
  const option = editing ? ruleOptions.find((rule) => rule.key === editing.draft.rule) : undefined
  const setDraft = (patch: Partial<Draft>) => setEditing((current) => current ? { ...current, draft: { ...current.draft, ...patch } } : current)
  // STR-18: the known Epics (fetched Time Writing data and the Epic setup), with the chosen ones not known kept.
  const choices = editing ? epicChoices(items, epicSetup?.epics ?? [], editing.draft.epics) : []

  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (!editing || !store || why) return
    const { draft } = editing, chosen = ruleOptions.find((rule) => rule.key === draft.rule)
    const typed = typedEpicIds(draft.otherEpics)
    if (chosen?.epics && typed.bad) { setError(`Other Epic IDs: “${typed.bad}” is not an Epic ID. Enter IDs separated by commas, e.g. 12345, 67890.`); return }
    const epics = chosen?.epics ? [...new Set([...draft.epics, ...typed.ids])] : []
    const entry: CustomStreamEntry = { name: draft.name.replace(/\s+/g, ' ').trim(), rule: draft.rule, fuzzy: chosen?.source === 'azure' && draft.fuzzy, aliases: list(draft.aliases).slice(0, maxAliases), epics }
    let next: CustomStreamEntry[]
    try { next = editing.name ? changeCustomStream(entries, editing.name, entry, taken) : addCustomStream(entries, entry, taken) } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); return }
    const renamed = editing.name && editing.name !== entry.name ? `Rename stream: ${editing.name} → ${entry.name}` : ''
    const message = renamed || `${editing.name ? 'Change' : 'Add'} stream: ${entry.name} (${chosen?.label.split(' — ')[0] ?? entry.rule})`
    setBusy(true); setError('')
    try {
      await store.save(next, message)
      recordJob('custom-streams', message, { text: `${message} — saved to ${customStreamsFile} in Git; everyone gets it at their next start.${editing.name ? '' : ` Map a ${chosen?.source === 'windchill' ? 'Windchill export' : 'connection'} named “${entry.name}” to fill its Release page.`}` })
      setEditing(null)
    } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)) }
    finally { setBusy(false) }
  }
  async function remove() {
    if (!removing || !store || why) return
    setBusy(true); setError('')
    try {
      const message = `Remove stream: ${removing.name}`
      await store.save(removeCustomStream(entries, removing.name), message)
      recordJob('custom-streams', message, { text: `${message} — its connection or export and their data are kept (listed under Other views).` })
      setRemoving(null)
    } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)) }
    finally { setBusy(false) }
  }

  async function saveDuplicate(event: React.FormEvent) {
    event.preventDefault()
    if (!duplicating || !store || why) return
    const { stream } = duplicating
    let entry: CustomStreamEntry, next: CustomStreamEntry[]
    try { entry = duplicateEntry(stream, duplicating.name, entries, hooks?.epicsOf(stream) ?? []); next = addCustomStream(entries, entry, taken) } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); return }
    const message = `Duplicate stream: ${labelOf(stream)} → ${entry.name}`
    setBusy(true); setError('')
    try { await store.save(next, message) } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); setBusy(false); return }
    // The stream is saved; its source is copied apart, so a failed copy never leaves the pop-up asking to save again.
    setDuplicating(null)
    try {
      const copied = hooks ? await hooks.copySource(stream, entry.name) : ''
      recordJob('custom-streams', message, { text: `${message} — saved to ${customStreamsFile} in Git. ${copied} Both streams read the same data until you change the sources of “${entry.name}”.` })
    } catch (failure) {
      recordJob('custom-streams', message, { failed: true, text: `${message} — the stream is saved to ${customStreamsFile} in Git, but its source was not copied: ${failure instanceof Error ? failure.message : String(failure)} Use Add query on its row.` })
    } finally { setBusy(false) }
  }
  const duplicateWhy = (stream: StreamDef) => why || duplicateProblem(stream, entries)
  const copyRule = duplicating ? (() => { try { return duplicateEntry(duplicating.stream, duplicating.name || 'x', entries, hooks?.epicsOf(duplicating.stream) ?? []) } catch { return undefined } })() : undefined
  const copyOption = copyRule ? ruleOptions.find((rule) => rule.key === copyRule.rule) : undefined

  const notices = <>
    {store?.error && <Notice tone="warning">{customStreamsFile} could not be read from Git: {store.error} The added streams last read here are used.</Notice>}
    {(store?.refused.length ?? 0) > 0 && <Notice tone="warning">Not used — {customStreamsFile} in Git: {store!.refused.map((entry) => `${entry.name}: ${entry.reason}`).join(' · ')}</Notice>}
    {/* STR-13: an added stream saved under what is now the shown name of a built-in stream keeps working; two streams then read alike. */}
    {entries.filter((entry) => shownNameOwner(entry.name)).map((entry) => <Notice key={entry.name} tone="warning">The added stream “{entry.name}” has the name the built-in stream {shownNameOwner(entry.name)} is now shown under ({streamLabel(shownNameOwner(entry.name)!)}). Both keep working; rename the added stream (Edit) so the two can be told apart — its connection and data stay with it.</Notice>)}
  </>

  const dialogs = <>
    {editing && <Modal title={editing.name ? `Edit stream “${editing.name}”` : 'Add stream'} eyebrow="SETTINGS · STREAMS" onClose={() => { if (!busy) setEditing(null) }}>
      <form onSubmit={(event) => void save(event)}>
        <RequiredLegend />
        <label><span className="field-label">Name<RequiredMark /></span><input aria-label="Name" required maxLength={40} value={editing.draft.name} onChange={(event) => setDraft({ name: event.target.value })} placeholder="e.g. Labeling" /><small>2 to 40 characters, not the name of another stream. Its connection (or Windchill export) is the one named like it, e.g. “{editing.draft.name.trim() || 'Labeling'}” or “{editing.draft.name.trim() || 'Labeling'} [Approved]”.{editing.name ? ' Renaming keeps the old name as an earlier name, so its connection and data stay with it.' : ''}</small></label>
        <label>Source<select aria-label="Source" value={editing.draft.source} onChange={(event) => { const source = event.target.value === 'windchill' ? 'windchill' : 'azure'; const first = ruleOptions.find((rule) => rule.source === source)!; setDraft({ source, rule: first.key, fuzzy: first.fuzzy }) }}><option value="azure">Azure DevOps query connection</option><option value="windchill">Windchill export</option></select><small>{editing.draft.source === 'azure' ? 'A read-only query connection named like the stream, set up in the Stream mapping (Add query on its row).' : 'A Windchill export named like the stream, imported under Release Details → Windchill exports.'}</small></label>
        <label>Release rule<select aria-label="Release rule" value={editing.draft.rule} onChange={(event) => { const rule = ruleOptions.find((entry) => entry.key === event.target.value)!; setDraft({ rule: rule.key, fuzzy: rule.fuzzy }) }}>{ruleOptions.filter((rule) => rule.source === editing.draft.source).map((rule) => <option key={rule.key} value={rule.key}>{rule.label}</option>)}</select>{option && <small>{option.gives} Example: {option.example}. Counts: {option.counts}.{option.bulk ? ' Create Features for several releases at once.' : ''}</small>}</label>
        {option?.source === 'azure' && <div className="field-check"><label className="checkbox-label"><input type="checkbox" checked={editing.draft.fuzzy} onChange={(event) => setDraft({ fuzzy: event.target.checked })} />Fuzzy Feature matching</label><small className="muted">On: the QMS-0025 Feature with the best match (a percentage, at the threshold of the Stream mapping) is the release's Time Writing Feature. Off: only a Feature whose title names the release exactly.</small></div>}
        <label>Earlier names<input aria-label="Earlier names" value={editing.draft.aliases} onChange={(event) => setDraft({ aliases: event.target.value })} placeholder="e.g. Labelling, LBL" /><small>Up to {maxAliases}, separated by commas: a connection or export named after one still belongs to this stream.</small></label>
        {option?.epics ? <div className="stream-epics">
          <MultiSelect label="Epics to match Features in" search selectAll={false} emptyLabel="Whole board" options={choices.map((choice) => [String(choice.id), choice.label])} value={editing.draft.epics.map(String)} onChange={(value) => setDraft({ epics: value.map(Number) })} />
          <small className="muted">{choices.some((choice) => choice.known) ? 'Pick the QMS-0025 Epics, from the fetched Time Writing data and the Epic setup. None picked: the whole board is searched.' : 'No Epic is known yet: fetch the Time Writing connection (QMS-0025), or type the Epic IDs below. None: the whole board is searched.'}</small>
          <label>Other Epic IDs<input aria-label="Other Epic IDs" value={editing.draft.otherEpics} onChange={(event) => setDraft({ otherEpics: event.target.value })} placeholder="e.g. 12345, 67890" /><small>An Epic not in the list yet: its ID, separated by commas.</small></label>
        </div> : <p className="muted">Epics to match Features in: this rule always searches the whole board.</p>}
        {error && <Notice tone="error">{error}</Notice>}
        <div className="modal-actions"><button type="button" className="ghost" disabled={busy} onClick={() => setEditing(null)}>Cancel</button><button className="primary" disabled={busy || Boolean(why)}>{busy ? 'Saving to Git…' : editing.name ? 'Save to Git' : 'Add stream'}</button></div>
      </form>
    </Modal>}
    {duplicating && <Modal title={`Duplicate stream ${labelOf(duplicating.stream)}`} eyebrow="SETTINGS · STREAMS" onClose={() => { if (!busy) setDuplicating(null) }}>
      <form onSubmit={(event) => void saveDuplicate(event)}>
        <RequiredLegend />
        <label><span className="field-label">Name of the new stream<RequiredMark /></span><input aria-label="Name of the new stream" required maxLength={40} value={duplicating.name} onChange={(event) => setDuplicating({ ...duplicating, name: event.target.value })} /><small>2 to 40 characters, not the name of another stream.</small></label>
        <p>What is copied:</p>
        <ul className="duplicate-list">
          <li>Release rule: {readsLikeDp(duplicating.stream) ? 'as Digital Platform — the Release query counted by its milestone dates (DDT Date: Completed; a milestone Done: Supported), with its milestone names and Release page layout' : `${copyOption?.label ?? '—'}${duplicating.stream.custom ? '' : ', as an added stream with this rule'}`}.</li>
          {copyOption?.source === 'azure' && <li>Feature matching: {copyRule?.fuzzy ? 'Fuzzy (percentage)' : 'Exact'}.</li>}
          <li>Epics to match Features in: {copyRule?.epics?.length ? copyRule.epics.map((id) => `#${id}`).join(', ') : 'Whole board'}.</li>
          <li>Source: {hooks?.sourceText(duplicating.stream, duplicating.name.trim() || '…') ?? '—'}</li>
          <li>Its Release page under Release Details (for a copy of Digital Platform with its milestone columns and the Formula columns of its tables) and its line in Pulse Check, as every stream. It is offered in the Monthly pack and PI Review Meeting setup: tick it there to count it.</li>
        </ul>
        <p className="muted">Not copied: the earlier names (they stay with {labelOf(duplicating.stream)}), further sources, and the columns each person chose to show (kept in their browser). From now on the two streams are set up apart: a change to the copy never changes {labelOf(duplicating.stream)}.</p>
        <Notice tone="warning">Both streams read the same data, so Pulse Check, the Monthly pack and the PI deck count these releases twice until you change the new stream's sources.</Notice>
        {error && <Notice tone="error">{error}</Notice>}
        <div className="modal-actions"><button type="button" className="ghost" disabled={busy} onClick={() => setDuplicating(null)}>Cancel</button><button className="primary" disabled={busy || Boolean(why)}>{busy ? 'Saving to Git…' : 'Duplicate stream'}</button></div>
      </form>
    </Modal>}
    {removing && <Modal title="Remove the stream" eyebrow="SETTINGS · STREAMS" onClose={() => { if (!busy) setRemoving(null) }}>
      <form onSubmit={(event) => { event.preventDefault(); void remove() }}>
        <p>Remove the stream <strong>{removing.name}</strong> for everyone? Its Release page leaves Release Details and its line leaves Pulse Check, the Dashboard and the Monthly pack setup.</p>
        <p>Its {ruleOptions.find((rule) => rule.key === removing.rule)?.source === 'windchill' ? 'Windchill export' : 'connection'} and the data fetched for it are <strong>kept</strong> (listed under Other views); adding the stream again with the same name brings its page back. {customStreamsFile} keeps its history in Git.</p>
        {error && <Notice tone="error">{error}</Notice>}
        <div className="modal-actions"><button type="button" className="ghost" disabled={busy} onClick={() => setRemoving(null)}>Cancel</button><button className="danger-button" disabled={busy || Boolean(why)}>{busy ? 'Removing…' : `Remove stream ${removing.name}`}</button></div>
      </form>
    </Modal>}
  </>

  return { why, entries, add: () => open(), edit: (entry) => open(entry), remove: (entry) => { setError(''); setRemoving(entry) }, duplicate: (stream) => { setError(''); setDuplicating({ stream, name: `${labelOf(stream)} (copy)`.slice(0, 40) }) }, duplicateWhy, notices, dialogs }
}
