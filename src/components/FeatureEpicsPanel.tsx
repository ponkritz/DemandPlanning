import { auditActor } from '../auditActor'
import { streamLabel } from '../streams'
import { useState } from 'react'
import type { AzureWorkItem } from '../domain'
import { epicMatchStreams, normalizeReleaseSourceSettings } from '../releaseSettings'
import type { PageProps } from '../pages/types'
import { boardEpics } from '../epicChoices'
import { EpicsSelect } from './EpicPicker'
import { Panel } from './ui'

// QV-57: Admin → Streams → Stream mapping → Epics to match Features in. Per stream (DP, CP, IOCC, Content), the QMS-0025 Epics whose
// Features (and User Stories) its releases are matched to — the Board column, Create Feature's existing-match check
// and the 100% rule; none chosen: the whole board. Applied to the shared settings and saved to Git with the planning data.
// SET-29: opened from the stream's row of the Stream mapping (fixed: that stream, in a pop-up, without the panel frame).
export function FeatureEpicsPanel({ store, items, canManage, fixed, onClose }: { store: PageProps['store']; items: AzureWorkItem[]; canManage: boolean; fixed?: string; onClose?: () => void }) {
  const saved = normalizeReleaseSourceSettings(store.state.releaseSourceSettings).featureEpics ?? {}
  const streams: string[] = [...epicMatchStreams]
  const [chosenStream, setStream] = useState(streams[0] ?? '')
  const stream = fixed ?? chosenStream
  // The pop-up of one stream keeps the choice until Save; Cancel changes nothing.
  const [draft, setDraft] = useState<number[]>(() => saved[stream] ?? [])
  const chosen = fixed ? draft : saved[stream] ?? []
  const epics = boardEpics(items)
  const apply = (next: number[]) => store.update((state) => {
    const settings = normalizeReleaseSourceSettings(state.releaseSourceSettings)
    const map = { ...(settings.featureEpics ?? {}) }
    if (next.length) map[stream] = next; else delete map[stream]
    state.releaseSourceSettings = { ...settings, featureEpics: Object.keys(map).length ? map : undefined }
    state.audits.unshift({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), actor: auditActor(), action: 'Update', entity: 'ReleaseSourceSettings', entityId: `epics:${stream}`, detail: next.length ? `${stream} Features matched in Epics ${next.map((id) => `#${id}`).join(', ')}` : `${stream} Features matched across the whole board` })
    return state
  })
  const body = <>
    <div className="form-row">
      {!fixed && <label>Stream<select aria-label="Stream for Feature matching" value={stream} onChange={(event) => setStream(event.target.value)}>{streams.map((name) => <option key={name} value={name}>{streamLabel(name)}{saved[name]?.length ? ` (${saved[name].length})` : ''}</option>)}</select></label>}
      <span className="muted">{chosen.length ? `${chosen.length} Epic${chosen.length === 1 ? '' : 's'} chosen` : 'Whole board (no Epic chosen)'}</span>
    </div>
    {!items.some((item) => item.workItemType === 'Epic') ? <p className="muted">Fetch the Time Writing connection (QMS-0025) to choose its Epics.</p> : <EpicsSelect label="Epics to match Features in" epics={epics} value={chosen} emptyLabel="Whole board" disabled={!canManage} onChange={fixed ? setDraft : apply} />}
  </>
  return fixed ? <form className="feature-epics" onSubmit={(event) => { event.preventDefault(); if (draft.join() !== (saved[stream] ?? []).join()) apply(draft); onClose?.() }}>{body}<div className="modal-actions"><button type="button" className="ghost" onClick={onClose}>Cancel</button><button className="primary" disabled={!canManage}>Save</button></div></form> : <Panel className="connection-panel feature-epics" eyebrow="FEATURE MATCHING" title="Epics to match Features in" info={featureEpicsInfo}>{body}</Panel>
}
const featureEpicsInfo = <ul><li>The QMS-0025 Epics each stream's releases are matched to.</li><li>For Digital Platform, Clinical Platform, Interoperability and Content; Tool Validations and the Windchill streams always search the whole board. No Epic chosen: the whole board is searched, as before.</li><li>Shared with everyone in the planning data: Save to Git after a change.</li></ul>
