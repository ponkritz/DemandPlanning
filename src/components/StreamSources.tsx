import { useState } from 'react'
import { normalizeStreamSourceList, streamSourceKinds, streamSourceLimits, streamSourceRules, streamSourcesOf, streamSourceText, withStreamSourceSettings, type StreamSourceRef } from '../releaseSettings'
import { labelOf, profileNamed, streamNamedBy, streamOfProfile, windchillExportNamed, type StreamDef } from '../streams'
import type { AzureConnectionProfileSummary } from '../azureCredentials'
import type { AppState } from '../domain'
import type { PageProps } from '../pages/types'
import { Modal, Notice, RequiredLegend, RequiredMark } from './ui'

// STR-42…STR-45: the further sources of a stream in Admin → Streams → Stream mapping — the stream's own mapping stays
// its first source; these are added to its counts (Azure DevOps connections, Windchill exports, manual uploads made
// through Release Details → Import Windchill export). Read only here; saved to Git with the release source settings.

type Windchill = AppState['windchillSources']
// Whether a further source is there to read, and the other stream that reads it too (its releases then count in both
// streams and twice in the All streams total, STR-46).
export function sourceStatus(ref: StreamSourceRef, stream: StreamDef, profiles: readonly AzureConnectionProfileSummary[], windchill: Windchill): { found: boolean; also?: string } {
  if (ref.kind === 'azure') {
    const profile = profileNamed(ref.name, profiles)
    const other = profile ? streamOfProfile(profile) : undefined
    return { found: Boolean(profile), ...(other && other.name !== stream.name ? { also: labelOf(other) } : {}) }
  }
  const read = windchillExportNamed(ref.name, windchill, undefined, ref.kind === 'upload')
  const other = streamNamedBy([ref.name], 'windchill')
  return { found: Boolean(read), ...(other && other.name !== stream.name ? { also: labelOf(other) } : {}) }
}
export const sourceStatusText = (status: { found: boolean; also?: string }, ref: StreamSourceRef) => `${status.found ? 'Found' : ref.kind === 'azure' ? 'Not found: no connection of this name — it counts nothing' : ref.kind === 'upload' ? 'Not found: no file of this name imported (Import Windchill export) — it counts nothing' : 'Not found: no export of this name imported — it counts nothing'}${status.also ? ` · also counted under ${status.also} (All streams counts it in both)` : ''}`

export function StreamSourcesDialog({ store, stream, profiles, windchill, onClose }: { store: PageProps['store']; stream: StreamDef; profiles: readonly AzureConnectionProfileSummary[]; windchill: Windchill; onClose: () => void }) {
  const [tried, setTried] = useState(false)
  const [list, setList] = useState<StreamSourceRef[]>(() => streamSourcesOf(store.state.releaseSourceSettings, stream.name).map((ref) => ({ ...ref })))
  const azureNames = [...new Set(profiles.filter((profile) => profile.role !== 'time-tracking' && !profile.mine).map((profile) => profile.viewName || profile.reason).filter(Boolean))].sort()
  const exportNames = (upload: boolean) => [...new Set((windchill ?? []).filter((source) => !upload || (source.query ?? '').startsWith('file:')).map((source) => source.name))].sort()
  const optionsOf = (ref: StreamSourceRef) => { const known = ref.kind === 'azure' ? azureNames : exportNames(ref.kind === 'upload'); return ref.name && !known.includes(ref.name) ? [ref.name, ...known] : known }
  const change = (index: number, next: Partial<StreamSourceRef>) => setList(list.map((ref, at) => at === index ? { ...ref, ...next } : ref))
  const empty = list.findIndex((ref) => !ref.name.trim())
  const error = empty >= 0 ? `Source ${empty + 1} has no name: choose one or remove the source.` : normalizeStreamSourceList(list).length < list.length ? 'A source is listed twice: remove one.' : ''
  const save = () => {
    setTried(true)
    if (error) return
    const clean = normalizeStreamSourceList(list)
    store.update((state) => withStreamSourceSettings(state, stream.name, clean, `${labelOf(stream)}: further sources — ${clean.length ? clean.map(streamSourceText).join('; ') : 'none (its own mapping only)'}`))
    onClose()
  }
  return <Modal eyebrow="STREAM MAPPING · SOURCES" title={`Edit the sources of ${labelOf(stream)}`} wide onClose={onClose}>
    <form onSubmit={(event) => { event.preventDefault(); save() }}>
      {list.length > 0 && <RequiredLegend />}
      <p className="muted">The stream's own mapping (the connection or export named like it) is its first source and stays as it is. Every source listed here is added: its releases of the month count for {labelOf(stream)} as Completed (and Supported where the stream counts Supported Releases), and a release already found in an earlier source of the stream (the same name and release number) counts once. The stream's menu entry opens its first source. Connections are those of the shared setup (not your own Other views), so everyone counts the same.</p>
      {list.map((ref, index) => { const status = sourceStatus(ref, stream, profiles, windchill); return <fieldset key={index} className="stream-source-edit">
        <legend>Source {index + 2}</legend>
        <label>Kind<select aria-label={`Source ${index + 2} kind`} value={ref.kind} onChange={(event) => change(index, { kind: event.target.value as StreamSourceRef['kind'], name: '', rule: undefined })}>
          {streamSourceKinds.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label><span className="field-label">{ref.kind === 'azure' ? 'Connection' : ref.kind === 'upload' ? 'Uploaded file (export name)' : 'Windchill export'}<RequiredMark /></span><select required aria-label={`Source ${index + 2} name`} value={ref.name} onChange={(event) => change(index, { name: event.target.value })}>
          <option value="">Choose…</option>
          {optionsOf(ref).map((name) => <option key={name} value={name}>{name}</option>)}
        </select></label>
        {ref.kind === 'upload' && <small>A CSV file uploaded on Release Details → Import Windchill export; only data imported from a file counts.</small>}
        {ref.kind === 'azure' && <><label>Release rule<select aria-label={`Source ${index + 2} release rule`} value={ref.rule ?? 'path'} onChange={(event) => change(index, { rule: event.target.value as StreamSourceRef['rule'] })}>
          {streamSourceRules.map(([value, label]) => <option key={value} value={value}>{label}{value === 'path' ? ' (default)' : ''}</option>)}
        </select></label><small>How this connection's documents name their releases; a release counts in the month its document is approved (else changed).</small></>}
        {ref.name && <small className={status.found && !status.also ? 'muted' : 'warning-text'}>{sourceStatusText(status, ref)}</small>}
        <div className="button-row"><button type="button" className="text-button danger-text" onClick={() => setList(list.filter((_, at) => at !== index))}>Remove source {index + 2}</button></div>
      </fieldset> })}
      <div className="button-row"><button type="button" className="ghost" disabled={list.length >= streamSourceLimits.perStream} onClick={() => setList([...list, { kind: 'azure', name: '' }])}>＋ Add source</button>{list.length >= streamSourceLimits.perStream && <small className="muted">At most {streamSourceLimits.perStream} further sources.</small>}</div>
      {tried && error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions">
        <button type="button" className="ghost" onClick={onClose}>Cancel</button>
        <button className="primary">Save</button>
      </div>
    </form>
  </Modal>
}
