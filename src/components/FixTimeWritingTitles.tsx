import { useEffect, useRef, useState } from 'react'
import { runInBackground } from '../backgroundJobs'
import { DataTable, type DataColumn } from './DataTable'
import { EmptyState, Modal, Notice, Pill, WriteBlocked } from './ui'
import { useWriteBlock } from '../useCan'
import { renameTimeWritingTitles, scanHistoryLimit, scanTimeWritingTitles, type TitleScan, type TitleScanRow } from '../timeWritingTitleScan'
import type { AzureWorkspace } from '../useAzureWorkspace'

// CON-144: Backlog health → Fix Time Writing titles… — the Time Writing stories and month Tasks of the loaded Time
// Writing backlog whose titles no longer follow their Feature's title (BKL-36 rules), in a preview pop-up: Feature,
// item, type, from → to. The renames the rules prove start ticked (a deliberate exception to UI-STANDARDS §12 decided by
// the product owner, 30 Nov 2026); a story whose old name is not proven starts unticked. The ticked ones are renamed as
// a background job, each at the revision just read. Needs "Edit the fields of a work item" (work.edit), like Edit.
export function FixTimeWritingTitlesButton({ azure, absenceEpicId }: { azure: AzureWorkspace; absenceEpicId?: number }) {
  const { why } = useWriteBlock()
  const [open, setOpen] = useState(false)
  const blocked = why('work.edit') || (azure.isSample ? 'Synthetic sample data is loaded: nothing is renamed in Azure DevOps.' : !azure.config || !azure.pat.trim() ? 'Connect the Time Writing connection with its PAT to rename in Azure DevOps.' : '')
  return <>
    <button type="button" className="ghost" disabled={Boolean(blocked)} title={blocked || undefined} onClick={() => setOpen(true)}>Fix Time Writing titles…</button>
    <WriteBlocked reason={blocked} />
    {open && !blocked && <FixTimeWritingTitlesDialog azure={azure} absenceEpicId={absenceEpicId} onClose={() => setOpen(false)} />}
  </>
}

const rowKey = (row: TitleScanRow) => String(row.id)
function FixTimeWritingTitlesDialog({ azure, absenceEpicId, onClose }: { azure: AzureWorkspace; absenceEpicId?: number; onClose: () => void }) {
  const [scan, setScan] = useState<TitleScan | null>(null)
  const [progress, setProgress] = useState('Checking the Time Writing titles…')
  const [selected, setSelected] = useState<string[]>([])
  const [error, setError] = useState('')
  // Scanned once, on the backlog as it was when the pop-up opened.
  const opened = useRef({ config: azure.config!, pat: azure.pat, items: azure.items, absenceEpicId })
  useEffect(() => {
    let active = true
    scanTimeWritingTitles({ ...opened.current, progress: (text) => { if (active) setProgress(text) } })
      .then((result) => { if (!active) return; setScan(result); setSelected(result.rows.filter((row) => row.proven).map(rowKey)) }, (failure) => { if (active) setError(failure instanceof Error ? failure.message : 'The Time Writing titles could not be checked.') })
    return () => { active = false }
  }, [])
  const rows = scan?.rows ?? []
  const chosen = rows.filter((row) => selected.includes(rowKey(row)))
  const link = (id: number, text?: string) => <a href={azure.items.find((item) => item.id === id)?.url} target="_blank" rel="noreferrer">#{id}{text ? ` ${text}` : ''}</a>
  const columns: DataColumn<TitleScanRow>[] = [
    { id: 'feature', label: 'Feature', value: (row) => `#${row.featureId} ${row.featureTitle}`, render: (row) => link(row.featureId, row.featureTitle) },
    { id: 'id', label: 'ID', value: (row) => row.id, render: (row) => link(row.id), align: 'right', groupable: false },
    { id: 'type', label: 'Type', value: (row) => row.type },
    { id: 'from', label: 'From', value: (row) => row.from },
    { id: 'to', label: 'To', value: (row) => row.title, render: (row) => <>→ {row.title}</> },
    { id: 'proof', label: 'Why', value: (row) => row.why, render: (row) => <><Pill tone={row.proven ? 'info' : 'neutral'}>{row.proven ? 'Proven' : 'Not proven'}</Pill> {row.why}</> },
  ]
  function rename() {
    if (!chosen.length) return
    const config = azure.config!, pat = azure.pat, list = chosen
    const started = runInBackground('time-writing-titles', `Fix Time Writing titles · ${list.length} item${list.length === 1 ? '' : 's'}`, async (report) => {
      const { renamed, failed } = await renameTimeWritingTitles(config, pat, list, undefined, report)
      if (renamed.length) azure.applyWorkItems(renamed, 'Time Writing titles', `${renamed.length} Time Writing title${renamed.length === 1 ? '' : 's'} renamed to the Feature name from Backlog health (CON-144): ${renamed.map((item) => `#${item.id}`).join(', ')}.`)
      const text = `${renamed.length} of ${list.length} Time Writing title${list.length === 1 ? '' : 's'} renamed${renamed.length ? ` (${renamed.map((item) => `#${item.id}`).join(', ')})` : ''}.${failed.length ? ` ${failed.length} not renamed — ${failed.join(' · ')}` : ''}`
      return { text, failed: failed.length > 0 }
    })
    if (!started) { setError('Time Writing titles are already being renamed (see the top bar).'); return }
    onClose()
  }
  const stop = !scan ? 'Waiting for the check.' : !chosen.length ? 'Tick at least one item to rename.' : ''
  return <Modal eyebrow="AZURE DEVOPS WRITE · TIME WRITING" title="Fix Time Writing titles" full onClose={onClose}>
    <div>
    <div className="modal-scroll">
      <p className="muted">Time Writing stories and month Tasks whose titles no longer follow their Feature’s title. The separator and the spelling of “Time Writing” are kept; removed items and titles over 255 characters are left out. Renames the rules prove are ticked; a story whose old name is not an earlier title of its Feature is not.</p>
      {error && <Notice tone="error">{error}</Notice>}
      {!scan && !error && <p className="muted" role="status">{progress}</p>}
      {scan && scan.notChecked > 0 && <Notice tone="warning">{scan.notChecked} Feature{scan.notChecked === 1 ? '' : 's'} not checked against the title history: at most {scanHistoryLimit} title histories are read per run. Rename these, then run Fix Time Writing titles again.</Notice>}
      {scan && !rows.length && <EmptyState title="All Time Writing titles follow their Feature’s title." detail={`Checked ${scan.checked} Feature${scan.checked === 1 ? '' : 's'} whose titles looked out of line in the loaded backlog; fetch the backlog again (↻) after a rename in Azure DevOps.`} />}
      {rows.length > 0 && <DataTable id="health:time-writing-titles" rows={rows} rowKey={rowKey} columns={columns} status={`${chosen.length} of ${rows.length} item${rows.length === 1 ? '' : 's'} ticked`} empty="No Time Writing titles to fix." selection={{ selected, onChange: setSelected, label: (row) => `#${row.id} ${row.from}` }} />}
    </div>
    <div className="modal-actions">
      <WriteBlocked reason={scan ? stop : ''} />
      <button type="button" className="ghost" onClick={onClose}>Cancel</button>
      <button type="button" className="primary" disabled={Boolean(stop)} title={stop || undefined} onClick={rename}>Rename {chosen.length} item{chosen.length === 1 ? '' : 's'}</button>
    </div>
    </div>
  </Modal>
}
