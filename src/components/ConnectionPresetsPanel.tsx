import { useContext, useState, useSyncExternalStore } from 'react'
import { DataTable, type DataColumn } from './DataTable'
import { Modal, Notice, SettingsSummary, TablePanel, WriteBlocked } from './ui'
import { connectionPresets, connectionPresetsFile, presetsFromConnections, presetsSource, presetsVersion, serializeConnectionPresets, setConnectionPresets, subscribePresets, type Preset, type PresetConnection } from '../connectionPresets'
import { collectionUrlFrom } from '../azureCredentials'
import { writeBlockedReason } from '../access'
import { ReadOnlyContext } from '../useCan'
import { GitConflictError } from '../gitStorage'
import { recordJob } from '../backgroundJobs'
import { downloadJson } from '../download'
import type { GitStorage } from '../useGitStorage'

// CON-162 Admin → Streams → Stream mapping → Connection presets: the presets every user is offered (Set up on a
// stream's row), read at start from connection-presets.json in Git storage (CON-160). The Tool Owner saves them from
// the app: Save connections as presets… builds them from the team's connections in this browser — the ones the Stream
// mapping shows — and writes the file field by field (never a PAT, token or password) with the version read at start,
// so a file changed in Git meanwhile is refused. Download presets gives the file as the app holds it.
const roleLabel: Record<Preset['role'], string> = { 'time-tracking': 'Time Writing', 'release-source': 'Releases', documents: 'Documents', reference: 'Reference', 'backlog-view': 'Backlog view' }
const whereOf = (preset: Preset) => { let base = ''; try { base = collectionUrlFrom(preset.serverUrl, preset.organization) } catch { base = preset.organization } return `${base.replace(/^https:\/\//, '')} · ${preset.project}${preset.team ? ` · team ${preset.team}` : ''}` }
const columns: DataColumn<Preset>[] = [
  { id: 'name', label: 'Name', value: (preset) => preset.name, groupable: false },
  { id: 'viewName', label: 'View name', value: (preset) => preset.viewName, groupable: false },
  { id: 'role', label: 'Role', value: (preset) => roleLabel[preset.role] },
  { id: 'where', label: 'Server · project', value: (preset) => whereOf(preset) },
]
// The pop-up's preview: name, role, server · project (it fits the pop-up without a scroll bar).
const previewColumns = columns.filter((column) => column.id !== 'viewName')
const count = (n: number) => `${n} ${n === 1 ? 'preset' : 'presets'}`

export function ConnectionPresetsPanel({ git, canManageStreams, viewingAs, isSample, connections }: { git?: GitStorage; canManageStreams: boolean; viewingAs: boolean; isSample: boolean; connections: PresetConnection[] }) {
  useSyncExternalStore(subscribePresets, presetsVersion)
  const readOnly = useContext(ReadOnlyContext)
  const source = presetsSource()
  const [preview, setPreview] = useState<Preset[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // Fail closed (CON-93, CON-102): the reason the viewer cannot save the presets, '' when they can.
  const blocked = viewingAs ? 'Not while viewing as someone else: View as is read-only.'
    : !canManageStreams ? writeBlockedReason(readOnly, ['streams.manage'], 'in the shared stream mapping')
      : !git?.connected ? 'Connect Git storage (My settings → Servers and PATs): the presets are kept in Git storage.'
        : git.readOnly ? `Your Git token is read-only: the presets are saved to ${connectionPresetsFile} in Git storage.`
          : isSample ? 'Synthetic sample data is loaded: the presets are not saved to Git.'
            : source.status === 'unread' ? `Reading ${connectionPresetsFile} from Git…`
              : source.status === 'failed' ? `${connectionPresetsFile} could not be read from Git: ${source.error} Reload the app and try again.` : ''
  const why = blocked || (connections.length ? '' : 'No connection is mapped yet: set up Time Writing and the streams in the Stream mapping above first.')
  const dropped = preview ? connectionPresets.filter((preset) => !preview.some((kept) => kept.key === preset.key || (preset.id && kept.id === preset.id))) : []
  const from = source.fromGit ? `${connectionPresetsFile} in Git storage` : 'none'

  async function save(list: Preset[]) {
    const message = `Connection presets: ${count(list.length)} (from this browser's connections)`
    setBusy(true); setError('')
    try {
      const result = await git!.writeConnectionPresets(serializeConnectionPresets(list), source.sha, message)
      setConnectionPresets(list, { status: 'loaded', fromGit: true, sha: result.sha })
      setPreview(null)
      recordJob('connection-presets', `Save to Git · ${connectionPresetsFile}`, { text: `Saved ${count(list.length)} to ${connectionPresetsFile} in Git storage. Everyone gets them at their next start; no PAT is in the file.` })
    } catch (failure) {
      const text = failure instanceof GitConflictError ? `${connectionPresetsFile} was changed in Git since it was read. Reload the app and save again.` : failure instanceof Error ? failure.message : String(failure)
      setError(text)
      recordJob('connection-presets', `Save to Git · ${connectionPresetsFile}`, { failed: true, text: `Not saved: ${text}` })
    } finally { setBusy(false) }
  }

  return <TablePanel className="connection-panel connection-presets" title="Connection presets" count={`${connectionPresets.length} of ${count(connectionPresets.length)}`}
    info={<ul><li>The pre-filled connections every user is offered (Set up on a stream's row): server, organization, project and query of Time Writing and the streams. Each user only enters their PAT per server.</li><li>They are company-internal, so they are not in the app: they are read at start from {connectionPresetsFile} in your Git storage.</li><li><strong>Save connections as presets…</strong> (Tool Owner, “Change the stream mapping”) writes the connections the Stream mapping shows here to that file. A PAT, token or password is never written. Everyone gets the presets at their next start.</li></ul>}
    action={<div className="button-row">
      <button type="button" className="ghost" disabled={!connectionPresets.length} title={connectionPresets.length ? 'Download the presets as the app holds them' : 'There are no presets to download.'} onClick={() => downloadJson(serializeConnectionPresets(connectionPresets), connectionPresetsFile)}>Download presets</button>
      <button type="button" className="primary" disabled={Boolean(why)} title={why || undefined} onClick={() => { setError(''); setPreview(presetsFromConnections(connections)) }}>Save connections as presets…</button>
    </div>}>
    <WriteBlocked reason={why ? `Save connections as presets…: ${why}` : ''} />
    <SettingsSummary rows={[['Presets', String(connectionPresets.length)], ['From', from]]} />
    <DataTable id="connection-presets" columns={columns} rows={connectionPresets} rowKey={(preset) => preset.key} defaultSort={{ id: 'name', desc: false }} empty={`No presets: there is no ${connectionPresetsFile} in Git storage.`} />
    {preview && <Modal eyebrow="SETTINGS · STREAMS" title="Save connections as presets" wide form={false} onClose={() => { if (!busy) setPreview(null) }}>
      <p>This replaces {connectionPresetsFile} in Git storage for everyone with these {count(preview.length)}, taken from the connections in this browser. Everyone is offered them at their next start. A PAT, token or password is never written.</p>
      <DataTable id="connection-presets-save" columns={previewColumns} rows={preview} rowKey={(preset) => preset.key} groupFilter={false} empty="No connection to save." />
      {/* The save replaces the file: a preset not built from this browser's connections is no longer offered to anyone. */}
      {dropped.length > 0 && <Notice tone="warning">No longer offered to anyone after this save: {dropped.map((preset) => preset.viewName || preset.name).join(', ')}. Set them up in the Stream mapping first to keep them.</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions">
        <WriteBlocked reason={why} />
        <button type="button" className="ghost" disabled={busy} onClick={() => setPreview(null)}>Cancel</button>
        <button type="button" className="primary" disabled={busy || Boolean(why) || !preview.length} onClick={() => void save(preview)}>{busy ? 'Saving to Git…' : 'Save to Git'}</button>
      </div>
    </Modal>}
  </TablePanel>
}
