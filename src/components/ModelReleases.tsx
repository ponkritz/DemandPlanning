import { useMemo, useState } from 'react'
import { defaultModelFolderLevel, levelLabel, modelFolderLevels, modelFolderLimits, normalizeModelReleaseSettings, normalizeReleaseSourceSettings, withModelReleaseSettings } from '../releaseSource'
import { windchillCell } from '../windchillViews'
import { windchillDateValue, type ModelDocument } from '../windchillReleases'
import { labelOf, modelStream, sitStream } from '../streams'
import type { PageProps } from '../pages/types'
import { DataTable, type DataColumn } from './DataTable'
import { Modal, Notice, TablePanel } from './ui'

// CMR-03…CMR-06: the Windchill part of Content / Model Releases — the Tool Owner's folder filter (Admin → Streams →
// Stream mapping → "Model releases from Windchill") and the Windchill documents tab of the stream's Release page. The
// export is only read; nothing here writes to Windchill or Azure DevOps.

// CMR-03: the editor of the folder level and the group folder names — one column, Cancel then Save, read strictly
// on save as on reading from Git (the names one per line).
export function ModelReleaseSettingsDialog({ store, onClose }: { store: PageProps['store']; onClose: () => void }) {
  const saved = normalizeReleaseSourceSettings(store.state.releaseSourceSettings).modelReleases
  const [level, setLevel] = useState(saved?.level ?? defaultModelFolderLevel)
  const [names, setNames] = useState((saved?.folders ?? []).join('\n'))
  const lines = names.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  const tooLong = lines.find((line) => line.length > modelFolderLimits.length)
  const error = tooLong ? `“${tooLong.slice(0, 40)}…” is longer than ${modelFolderLimits.length} characters: shorten the folder name.` : lines.length > modelFolderLimits.names ? `${lines.length} folder names: at most ${modelFolderLimits.names}. Remove ${lines.length - modelFolderLimits.names}.` : ''
  const save = () => {
    if (error) return
    const next = normalizeModelReleaseSettings({ level, folders: lines }) ?? {}
    const folders = next.folders ?? []
    store.update((state) => withModelReleaseSettings(state, { ...(level !== defaultModelFolderLevel ? { level } : {}), ...(folders.length ? { folders } : {}) }, `${labelOf(modelStream())}: model releases from Windchill — ${levelLabel(level)}, ${folders.length ? folders.join(', ') : 'no folder names (Azure DevOps only)'}`))
    onClose()
  }
  return <Modal eyebrow="STREAM MAPPING · MODEL RELEASES" title="Edit model releases from Windchill" onClose={onClose}>
    <form onSubmit={(event) => { event.preventDefault(); save() }}>
      <p className="muted">Documents of the {sitStream().name} Windchill export whose Location has one of these group folders at this level count for {labelOf(modelStream())}: each model folder inside a group folder is a release, its sub folder (e.g. “1.0”, “v2.0”) the release number. They no longer count for {sitStream().name}.</p>
      <label>Folder level<select aria-label="Folder level" value={level} onChange={(event) => setLevel(Number(event.target.value))}>
        {modelFolderLevels.map((value) => <option key={value} value={value}>{levelLabel(value)}{value === defaultModelFolderLevel ? ' (default)' : ''}</option>)}
      </select></label>
      <small>The folder of the Location path, counted from the left; a leading “/” does not count.</small>
      <label>Folder names (optional)<textarea aria-label="Folder names" rows={6} value={names} onChange={(event) => setNames(event.target.value)} placeholder={'GRP-A\nGRP-B'} /></label>
      <small>The group folders that hold the model folders, one per line (at most {modelFolderLimits.names}, each up to {modelFolderLimits.length} characters). Whole names only, letter case ignored: “Models” matches “MODELS”, not “Models 2”. Without a name the stream reads Azure DevOps only.</small>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions">
        <button type="button" className="ghost" onClick={onClose}>Cancel</button>
        <button className="primary" disabled={Boolean(error)}>Save</button>
      </div>
    </form>
  </Modal>
}

// CMR-06: the counted rows of the S&S IT export with the export's columns, and where each counted: its group, model
// folder and release number, or "not a release" (a document directly in a group folder). Cells are text (escaped by
// React); the CSV export guards formulas (csvCell).
export function WindchillDocumentsTable({ documents, columns, exportName }: { documents: ModelDocument[]; columns: string[]; exportName: string }) {
  const own: DataColumn<ModelDocument>[] = useMemo(() => [
    { id: '@group', label: 'Group', value: (document) => document.group },
    { id: '@model', label: 'Model folder', value: (document) => document.model, render: (document) => document.model || <span className="muted">—</span> },
    { id: '@release', label: 'Release', value: (document) => document.model ? document.number : 'not a release', render: (document) => document.model ? document.number || <span className="muted">—</span> : <span className="muted">not a release</span>, title: () => 'The sub folder of the model folder, without a leading v / Rel / Release; — = the model folder’s release without a number' },
    ...columns.map((column): DataColumn<ModelDocument> => ({ id: column, label: column, value: (document) => windchillDateValue(windchillCell(document.row, column)), render: (document) => windchillCell(document.row, column) })),
  ], [columns])
  const notRelease = documents.filter((document) => !document.model).length
  return <TablePanel title="Windchill documents" count={`${documents.length} document${documents.length === 1 ? '' : 's'}`} detail={`Rows of the ${sitStream().name} export${exportName && exportName !== sitStream().name ? ` “${exportName}”` : ''} counted for ${labelOf(modelStream())}${notRelease ? `; ${notRelease} directly in a group folder: not a release, not counted` : ''}.`}>
    <DataTable id="releases:Content:windchill-documents" columns={own} rows={documents} rowKey={(_, index) => String(index)} exportName={`${labelOf(modelStream())} Windchill documents`} limit={1000} empty="No document of the export is in a group folder." />
  </TablePanel>
}
