import { useState } from 'react'
import type { AzureWorkItem } from '../domain'
import { recordJob } from '../backgroundJobs'
import { formatDateTime } from '../format'
import { nameOf, storyHoursRows, type StoryHoursRow } from '../storyHours'
import { useCan } from '../useCan'
import type { StoryHoursStore } from '../useStoryHours'
import { DataTable, type DataColumn } from './DataTable'
import { Modal, Notice, Pill, TablePanel, WriteBlocked } from './ui'

type Kind = 'features' | 'epics'
const noun = (kind: Kind) => kind === 'epics' ? 'Epic' : 'Feature'

// BKL-57, BKL-62: Admin → Feature setup → Hours per User Story — the open Epics, then the open Features, each with whether
// month Time Writing Tasks go under the User Stories (BKL-56); an Epic switched on covers its open Features, now and later,
// except one switched off on its own. Closed, done and removed Epics and Features are not listed. Switch on / Switch off
// per row in a pop-up, Save to Git (story-hours.json, one commit). Changed by the holders of "Edit the shared Feature
// setup" (by default Tool Owner, Admin and Scrum Master); everyone else sees the tables read only with the reason.
export function HoursPerStoryPanel({ store, items, me }: { store: StoryHoursStore; items: AzureWorkItem[]; me: string }) {
  const can = useCan()
  const [editing, setEditing] = useState<{ row: StoryHoursRow; kind: Kind } | null>(null)
  const blocked = store.blockFor(can('setup.feature'))
  const epics = storyHoursRows(items, store.file, 'epics'), features = storyHoursRows(items, store.file)
  const columns = (kind: Kind): DataColumn<StoryHoursRow>[] => [
    { id: 'id', label: `${noun(kind)} ID`, value: (row) => row.id, align: 'right', groupable: false },
    { id: 'title', label: noun(kind), value: (row) => row.title || `${noun(kind)} #${row.id} (not fetched)` },
    ...(kind === 'features' ? [{ id: 'epic', label: 'Epic', value: (row: StoryHoursRow) => row.epic ?? '—' }] : []),
    { id: 'state', label: 'State', value: (row) => row.state || '—' },
    { id: 'on', label: 'Hours per User Story', value: (row) => row.from === 'epic' ? 'On (Epic)' : row.on ? 'On' : 'Off', render: (row) => row.on ? <Pill tone="open">{row.from === 'epic' ? 'On (Epic)' : 'On'}</Pill> : <span className="muted">Off</span> },
    { id: 'changed', label: 'Last changed', value: (row) => row.at ? `${formatDateTime(row.at)} · ${row.by}` : '', render: (row) => row.at ? <>{formatDateTime(row.at)} <small className="muted">· {row.by}</small></> : <span className="muted">—</span> },
    { id: 'actions', label: 'Actions', sortable: false, export: false, render: (row) => <button type="button" className="ghost" aria-label={`${row.on ? 'Switch off' : 'Switch on'} hours per User Story for ${noun(kind)} #${row.id}`} disabled={Boolean(blocked)} title={blocked || undefined} onClick={() => setEditing({ row, kind })}>{row.on ? 'Switch off' : 'Switch on'}</button> },
  ]
  const table = (kind: Kind, rows: StoryHoursRow[]) => <DataTable id={kind === 'epics' ? 'admin-hours-per-story-epics' : 'admin-hours-per-story'} columns={columns(kind)} rows={rows} rowKey={(row) => String(row.id)} exportName={kind === 'epics' ? 'Hours per User Story - Epics' : 'Hours per User Story'} defaultSort={{ id: 'on', desc: true }} empty={`No open ${noun(kind)}s yet. Fetch the Time Writing connection first.`} />
  return <>
    {store.error && <Notice tone="error">{store.path} was not read: {store.error}</Notice>}
    <WriteBlocked reason={blocked} />
    <TablePanel className="admin-section hours-per-story-epics" title="Hours per User Story · Epics" info="An Epic switched on covers all its open Features, also new ones; a Feature switched off below stays off." count={`${epics.filter((row) => row.on).length} of ${epics.length} Epics on`}>
      {table('epics', epics)}
    </TablePanel>
    <TablePanel className="admin-section hours-per-story" title="Hours per User Story" info="On a Feature switched on, “＋ Time Writing Task” on a User Story row puts the person's month Task under that story (“{Month} | {Story}”), so hours are tracked per story. Feature totals stay the same." count={`${features.filter((row) => row.on).length} of ${features.length} Features on`}>
      {table('features', features)}
    </TablePanel>
    {editing && <SwitchDialog row={editing.row} kind={editing.kind} blocked={blocked} onClose={() => setEditing(null)} onSave={async () => {
      const { row, kind } = editing, next = !row.on
      await store.change([row.id], next, nameOf(items, me), `Hours per User Story ${next ? 'on' : 'off'}: ${noun(kind)} #${row.id}`, kind)
      recordJob(`story-hours:${kind}:${row.id}`, `Hours per User Story · #${row.id}`, { text: `Saved to Git: hours per User Story ${next ? 'on' : 'off'} for ${row.title || `${noun(kind)} #${row.id}`}.` })
      setEditing(null)
    }} />}
  </>
}

function SwitchDialog({ row, kind, blocked, onSave, onClose }: { row: StoryHoursRow; kind: Kind; blocked: string; onSave: () => Promise<void>; onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const why = blocked || (busy ? 'Saving to Git…' : '')
  async function save() {
    if (why) return
    setBusy(true); setFailure('')
    try { await onSave() } catch (error) { setFailure(error instanceof Error ? error.message : String(error)); setBusy(false) }
  }
  const name = row.title || `${noun(kind)} #${row.id}`
  const text = kind === 'epics'
    ? row.on ? 'Its Features go back to their own setting (off unless switched on). Tasks already under User Stories stay.' : 'All open Features of this Epic, also new ones, put month Tasks under the User Story. A Feature switched off on its own stays off.'
    : row.on ? 'New month Tasks go under the Feature’s Time Writing story. Tasks already under User Stories stay.' : '“＋ Time Writing Task” on a User Story row puts the month Task under that story. Feature totals stay the same.'
  return <Modal eyebrow="SETTINGS · HOURS PER USER STORY" title={`${row.on ? 'Switch off' : 'Switch on'} hours per User Story`} onClose={() => { if (!busy) onClose() }}>
    <p><strong>#{row.id} {name}</strong></p>
    <p>{text}</p>
    {failure && <Notice tone="error">Not saved: {failure} Reload and try again.</Notice>}
    <div className="modal-actions"><WriteBlocked reason={why} /><button type="button" className="ghost" disabled={busy} onClick={onClose}>Cancel</button><button type="button" className="primary" disabled={Boolean(why)} onClick={() => void save()}>Save to Git</button></div>
  </Modal>
}
