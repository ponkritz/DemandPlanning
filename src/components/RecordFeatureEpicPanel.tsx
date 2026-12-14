import { useMemo, useState } from 'react'
import { initiativeRecords } from '../aiInitiatives'
import { runInBackground } from '../backgroundJobs'
import type { AzureWorkItem } from '../domain'
import { formatDateTime } from '../format'
import { improvementRecords } from '../improvements'
import { announceFeatureEpic } from '../recordFeature'
import { recordReason, recordStamp } from '../records'
import { kindMany, kindSection } from '../recordsSetup'
import { useRecords } from '../useRecords'
import type { RecordsSetupEnv } from '../useRecordsSetup'
import { SearchSelect } from './SearchSelect'
import { Modal, Notice, Panel, RequiredLegend, RequiredMark, SaveQueueStatus, SettingsSummary, WriteBlocked } from './ui'

// RFE-02 The Epic for created Features of one kind (improvements, AI initiatives) — Admin → Pages & reports → Risks,
// improvements, AI initiatives → the kind, after Fields of …, and the page ⚙ / item ⚙ of its page (SET-47): a summary with
// Edit Epic…, whose pop-up chooses one Epic of the loaded data with the Epic picker (UI-STANDARDS §3: a searchable select,
// "#id title"). Saved in the kind's own data file in Git (schema 4) by the holders of the kind's manage permission, as a
// background job with an audit entry. Loaded on demand (NFR-08).
type FeatureKindKey = 'improvements' | 'initiatives'
const kinds = { improvements: improvementRecords.any, initiatives: initiativeRecords.any }
const epicLabel = (epic: Pick<AzureWorkItem, 'id' | 'title'>) => `#${epic.id} ${epic.title}`

export function RecordFeatureEpicPanel({ kind: key, env, items, blocked: viewBlocked = '' }: { kind: FeatureKindKey; env: RecordsSetupEnv; items: readonly AzureWorkItem[]; blocked?: string }) {
  const kind = kinds[key]
  const store = useRecords(env.git, { name: env.by, viewingAs: env.viewingAs, isSample: env.isSample }, kind)
  const saved = store.ready ? kind.featureEpicOf(store.file) : null
  const epics = useMemo(() => items.filter((item) => item.workItemType === 'Epic' && item.state.trim().toLowerCase() !== 'removed').sort((a, b) => a.id - b.id), [items])
  const [editing, setEditing] = useState(false)
  // View as (SET-53), then what stops a save of the kind's file (RSK-07), then the manage permission.
  const why = viewBlocked || store.blocked || env.manageBlocked(key)
  const known = saved ? epics.find((epic) => epic.id === saved.id) : undefined
  const rows: [string, string][] = [
    ['Epic', saved ? (known ? epicLabel(known) : `#${saved.id} (not in the loaded data)`) : 'Not set — Create Feature is disabled'],
    ['Changed', saved ? `${formatDateTime(saved.changedAt)} by ${saved.changedBy}` : 'Never'],
  ]
  return <Panel eyebrow={`SETTINGS · ${kindSection[key].toUpperCase()} · FEATURES`} title="Epic for created Features"
    info={`Create Feature on the page ${kindSection[key]} creates each Feature under this Epic, in its Area Path, with one User Story per action item typed. Saved in ${kind.spec.file} in Git storage with the ${kindMany[key]}, by the holders of the right to manage anyone’s ${kindMany[key]}.`}
    action={<button type="button" className="ghost" aria-label={`Edit the Epic for created Features of ${kindMany[key]}…`} disabled={Boolean(why)} title={why || undefined} onClick={() => setEditing(true)}>Edit Epic…</button>}>
    <WriteBlocked reason={why} />
    {store.listNote && !store.reading && <Notice tone="warning">{store.listNote}</Notice>}
    <SettingsSummary rows={rows} />
    <SaveQueueStatus state={env.git.queueState(kind.spec.file)} onRetry={() => void env.git.retryQueued(kind.spec.file)} />
    {editing && <EpicEditor kindKey={key} env={env} store={store} epics={epics} current={saved?.id ?? null} onClose={() => setEditing(false)} />}
  </Panel>
}

function EpicEditor({ kindKey, env, store, epics, current, onClose }: { kindKey: FeatureKindKey; env: RecordsSetupEnv; store: ReturnType<typeof useRecords>; epics: AzureWorkItem[]; current: number | null; onClose: () => void }) {
  const kind = kinds[kindKey]
  const [choice, setChoice] = useState(current ? String(current) : '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const options = epics.map((epic) => ({ value: String(epic.id), label: epicLabel(epic) }))
  const picked = epics.find((epic) => String(epic.id) === choice)
  // RFE-02: the Epic must be an Epic of the loaded data (not Removed); createAzureFeature checks it again at each create.
  const why = store.blocked || env.manageBlocked(kindKey) || (saving ? 'Saving to Git — see Background jobs.' : !epics.length ? 'No Epic is in the loaded data: fetch the Time Writing data (its board holds the Epics), then choose one.' : !picked ? 'Choose an Epic.' : picked.id === current ? 'Nothing is changed yet.' : '')
  function save(epicId: number) {
    setSaving(true); setError('')
    const what = `#${epicId}`
    const started = runInBackground(`${kindKey}:feature-epic`, `Epic for created Features · ${kindSection[kindKey]}`, async (progress) => {
      progress('Saving to Git…')
      try {
        // RFE-02: the right is checked again before the write.
        const reason = env.manageBlocked(kindKey)
        if (reason) throw new Error(reason)
        await store.save('changed', 1, (file) => kind.setFeatureEpic(file, epicId, env.by, recordStamp()), () => `${kind.spec.Many}: Epic for created Features ${what} by ${env.by.replace(/[[\]<>]/g, ' ').trim()}`)
        env.addFieldsAudit(kindKey, `${kindSection[kindKey]}: Epic for created Features ${picked ? epicLabel(picked) : what}`)
        announceFeatureEpic(kindKey)
        onClose()
        return { text: `Saved to Git storage (${kind.spec.file}): Create Feature on the page ${kindSection[kindKey]} creates its Features under ${picked ? epicLabel(picked) : what}.` }
      } catch (failure) { setSaving(false); setError(recordReason(failure)); return { text: recordReason(failure), failed: true } }
    })
    if (!started) setSaving(false)
  }
  return <Modal eyebrow={`SETTINGS · ${kindSection[kindKey].toUpperCase()} · FEATURES`} title={`Edit the Epic for created Features of ${kindMany[kindKey]}`} onClose={onClose}>
    <form onSubmit={(event) => { event.preventDefault(); if (!why && picked) save(picked.id) }}>
      <RequiredLegend />
      <label><span className="field-label">Epic<RequiredMark /></span><SearchSelect label="Epic" value={choice} options={options} placeholder="Search the Epics…" empty="No Epic matches" required onChange={setChoice} /></label>
      <small className="muted">The Epics of the loaded Time Writing data. Each Feature created from {kindSection[kindKey] === 'Improvements' ? 'an improvement' : 'an AI initiative'} goes under it, in its Area Path.</small>
      {error && <Notice tone="error">{error} Correct it and save again.</Notice>}
      <div className="modal-actions">
        <WriteBlocked reason={why} />
        <button type="button" className="ghost" onClick={onClose}>Cancel</button>
        <button className="primary" disabled={Boolean(why)}>{saving ? 'Saving…' : 'Save to Git'}</button>
      </div>
    </form>
  </Modal>
}
