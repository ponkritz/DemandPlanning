import { useState } from 'react'
import type { AzureWorkItem } from '../domain'
import { ienPulseSetting, ienEpicLimit, withIenPulseSettings, type IenSource } from '../releaseSettings'
import { epicsText, ienSourceHelp, ienSourceLabel, ienSourceNote, ienSources, ienStreamDef } from '../ienEpics'
import { epicChoices } from '../customStreams'
import { labelOf } from '../streams'
import type { PageProps } from '../pages/types'
import { MultiSelect } from './MultiSelect'
import { Modal, Notice, RequiredLegend, RequiredMark } from './ui'

// STR-32: where Pulse Check counts IEN (Capabilities) from — the summary of the Stream mapping row and the Tool Owner's
// editor (Admin → Streams → Stream mapping → IEN (Capabilities) · Pulse Check source → Edit…). The Epics are chosen with
// the Epic picker (several: MultiSelect with search, "#id title"). Saved with the other release source settings to Git.
export function IenPulseSourceDialog({ store, items, onClose }: { store: PageProps['store']; items: AzureWorkItem[]; onClose: () => void }) {
  const saved = ienPulseSetting(store.state.releaseSourceSettings)
  const [source, setSource] = useState<IenSource>(saved.source)
  const [epics, setEpics] = useState<number[]>(saved.epics)
  const choices = epicChoices(items, [], epics)
  const needsEpics = source !== 'windchill'
  const error = needsEpics && !epics.length ? 'Choose at least one Epic: its Features are the releases.' : needsEpics && epics.length > ienEpicLimit ? `${epics.length} Epics: at most ${ienEpicLimit}.` : ''
  const label = labelOf(ienStreamDef())
  const save = () => {
    if (error) return
    const next = { source, epics: needsEpics ? epics : [] }
    store.update((state) => withIenPulseSettings(state, next, `${label}: Pulse Check counts from ${ienSourceLabel[source]}${needsEpics ? ` — ${epicsText(epics, items)}` : ''}`))
    onClose()
  }
  return <Modal eyebrow="STREAM MAPPING · PULSE CHECK SOURCE" title={`Edit where Pulse Check counts ${label} from`} onClose={onClose}>
    <form onSubmit={(event) => { event.preventDefault(); save() }}>
      <RequiredLegend />
      <p className="muted">Pulse Check, My dashboard, the Monthly pack and PI Review count {label} this way; the {label} Release page keeps its Windchill exports. Saved for everyone with the shared setup in Git.</p>
      <label><span className="field-label">Count from<RequiredMark /></span><select aria-label="Count from" required value={source} onChange={(event) => setSource(event.target.value as IenSource)}>
        {ienSources.map((value) => <option key={value} value={value}>{ienSourceLabel[value]}{value === 'windchill' ? ' (default)' : ''}</option>)}
      </select></label>
      <small>{ienSourceHelp[source]}</small>
      {needsEpics && <>
        <MultiSelect label="Epics" required search selectAll={false} emptyLabel="None" options={choices.map((choice) => [String(choice.id), choice.label])} value={epics.map(String)} onChange={(value) => setEpics(value.map(Number).filter((id) => Number.isSafeInteger(id) && id > 0))} />
        <small>{choices.some((choice) => choice.known) ? `The QMS-0025 Epics whose Features are ${label}'s releases: every Feature under them counts, also under their child Epics.` : 'No Epic is known yet: fetch the Time Writing connection (QMS-0025).'}</small>
      </>}
      <small className="plain">{ienSourceNote({ source, epics, items })}</small>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions">
        <button type="button" className="ghost" onClick={onClose}>Cancel</button>
        <button className="primary" disabled={Boolean(error)} title={error || undefined}>Save</button>
      </div>
    </form>
  </Modal>
}
