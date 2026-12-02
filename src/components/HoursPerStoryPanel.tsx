import { useState } from 'react'
import type { AzureWorkItem } from '../domain'
import { recordJob } from '../backgroundJobs'
import { formatDateTime } from '../format'
import { nameOf, storyHoursRows, type StoryHoursRow } from '../storyHours'
import { useCan } from '../useCan'
import type { StoryHoursStore } from '../useStoryHours'
import { DataTable, type DataColumn } from './DataTable'
import { Modal, Notice, Pill, TablePanel, WriteBlocked } from './ui'

// BKL-57: Admin → Feature setup → Hours per User Story — every Feature with whether its month Time Writing Tasks go
// under the User Stories (BKL-56); Switch on / Switch off per row in a pop-up, Save to Git (story-hours.json, one commit).
// Changed by the holders of "Edit the shared Feature setup" (by default Tool Owner, Admin and Scrum Master); everyone else
// sees the table read only with the reason.
export function HoursPerStoryPanel({ store, items, me }: { store: StoryHoursStore; items: AzureWorkItem[]; me: string }) {
  const can = useCan()
  const [editing, setEditing] = useState<StoryHoursRow | null>(null)
  const rows = storyHoursRows(items, store.file)
  const on = rows.filter((row) => row.on).length
  const blocked = store.blockFor(can('setup.feature'))
  const columns: DataColumn<StoryHoursRow>[] = [
    { id: 'id', label: 'Feature ID', value: (row) => row.id, align: 'right', groupable: false },
    { id: 'title', label: 'Feature', value: (row) => row.title || `Feature #${row.id} (not fetched)` },
    { id: 'state', label: 'State', value: (row) => row.state || '—' },
    { id: 'on', label: 'Hours per User Story', value: (row) => row.on ? 'On' : 'Off', render: (row) => row.on ? <Pill tone="open">On</Pill> : <span className="muted">Off</span> },
    { id: 'changed', label: 'Last changed', value: (row) => row.at ? `${formatDateTime(row.at)} · ${row.by}` : '', render: (row) => row.at ? <>{formatDateTime(row.at)} <small className="muted">· {row.by}</small></> : <span className="muted">—</span> },
    { id: 'actions', label: 'Actions', sortable: false, export: false, render: (row) => <button type="button" className="ghost" aria-label={`${row.on ? 'Switch off' : 'Switch on'} hours per User Story for Feature #${row.id}`} disabled={Boolean(blocked)} title={blocked || undefined} onClick={() => setEditing(row)}>{row.on ? 'Switch off' : 'Switch on'}</button> },
  ]
  return <TablePanel className="admin-section hours-per-story" title="Hours per User Story" info="On a Feature switched on, “＋ Time Writing Task” on a User Story row puts the person's month Task under that story (“{Month} | {Story}”), so hours are tracked per story. Feature totals stay the same." count={`${on} of ${rows.length} Features on`}>
    {store.error && <Notice tone="error">{store.path} was not read: {store.error}</Notice>}
    <WriteBlocked reason={blocked} />
    <DataTable id="admin-hours-per-story" columns={columns} rows={rows} rowKey={(row) => String(row.id)} exportName="Hours per User Story" defaultSort={{ id: 'on', desc: true }} empty="No Features yet. Fetch the Time Writing connection first." />
    {editing && <SwitchDialog row={editing} blocked={blocked} onClose={() => setEditing(null)} onSave={async () => {
      const next = !editing.on
      await store.change([editing.id], next, nameOf(items, me), `Hours per User Story ${next ? 'on' : 'off'}: Feature #${editing.id}`)
      recordJob(`story-hours:${editing.id}`, `Hours per User Story · #${editing.id}`, { text: `Saved to Git: hours per User Story ${next ? 'on' : 'off'} for ${editing.title || `Feature #${editing.id}`}.` })
      setEditing(null)
    }} />}
  </TablePanel>
}

function SwitchDialog({ row, blocked, onSave, onClose }: { row: StoryHoursRow; blocked: string; onSave: () => Promise<void>; onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const why = blocked || (busy ? 'Saving to Git…' : '')
  async function save() {
    if (why) return
    setBusy(true); setFailure('')
    try { await onSave() } catch (error) { setFailure(error instanceof Error ? error.message : String(error)); setBusy(false) }
  }
  const name = row.title || `Feature #${row.id}`
  return <Modal eyebrow="SETTINGS · HOURS PER USER STORY" title={`${row.on ? 'Switch off' : 'Switch on'} hours per User Story`} onClose={() => { if (!busy) onClose() }}>
    <p><strong>#{row.id} {name}</strong></p>
    <p>{row.on
      ? 'New month Time Writing Tasks go back under the Feature’s Time Writing story. Tasks already under User Stories stay and still count for the Feature.'
      : '“＋ Time Writing Task” on a User Story row of this Feature will put the person’s month Task under that story. Tasks already made stay where they are; the Feature’s totals do not change.'}</p>
    {failure && <Notice tone="error">Not saved: {failure} Reload and try again.</Notice>}
    <div className="modal-actions"><WriteBlocked reason={why} /><button type="button" className="ghost" disabled={busy} onClick={onClose}>Cancel</button><button type="button" className="primary" disabled={Boolean(why)} onClick={() => void save()}>Save to Git</button></div>
  </Modal>
}
