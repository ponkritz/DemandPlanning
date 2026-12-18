import { useEffect, useState, useSyncExternalStore } from 'react'
import { roles, type Role } from '../access'
import { recordJob } from '../backgroundJobs'
import { addBroadcast, addDays, broadcastProblem, broadcastsFile, broadcastsNow, defaultDays, emptyBroadcasts, endBroadcast, endOf, maxDays, maxMessage, newBroadcastId, parseBroadcasts, removeBroadcast, serializeBroadcasts, setBroadcasts, statusOf, subscribeBroadcasts, type Broadcast, type BroadcastsFile, type BroadcastStatus, type Severity } from '../broadcasts'
import { utcToday } from '../businessTime'
import { formatDate, formatDateTime } from '../format'
import { useWriteBlock } from '../useCan'
import type { GitStorage } from '../useGitStorage'
import { useNow } from '../useNow'
import { DataTable, type DataColumn } from './DataTable'
import { MultiSelect } from './MultiSelect'
import { Modal, Notice, Pill, RequiredLegend, RequiredMark, TablePanel, WriteBlocked, type Tone } from './ui'

type Row = { id: string; status: BroadcastStatus } & Broadcast
const statusLabel: Record<BroadcastStatus, string> = { scheduled: 'Scheduled', active: 'Active', ended: 'Ended' }
const statusTone: Record<BroadcastStatus, Tone> = { scheduled: 'info', active: 'open', ended: 'neutral' }
const audienceText = (audience: readonly Role[]) => audience.length ? audience.join(', ') : 'Everyone'
const short = (message: string) => message.length > 60 ? `${message.slice(0, 59)}…` : message

// BRD-02…BRD-05: Admin → Pages & reports → Broadcasts — every broadcast in broadcasts.json (current, scheduled and ended,
// newest start first) with End now and Remove, and Add broadcast… (message, Info / Warning, start date, number of days,
// audience). Changed by the holders of “Broadcasts: add, end and remove notices shown to the team” (by default Tool Owner
// and Admin); saved to Git at once (queued and merged, GIT-17) with who and when. Everyone else does not see the section.
export function BroadcastsPanel({ git, by }: { git: GitStorage; by: string }) {
  const file = useSyncExternalStore(subscribeBroadcasts, broadcastsNow)
  const today = utcToday(useNow(60000))
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)
  const [asking, setAsking] = useState<{ row: Row; kind: 'end' | 'remove' } | null>(null)
  const { noteFor } = useWriteBlock()
  const blocked = git.isSample ? 'Synthetic sample data is loaded: broadcasts are not saved to Git.' : !git.connected ? 'Connect Git storage (My settings → Servers and PATs) to add broadcasts.' : git.readOnly ? 'Your Git storage token can only read: ask for one that can write to add broadcasts.' : noteFor('in Git', 'broadcast.manage')
  const { readBroadcasts } = git
  useEffect(() => {
    if (!git.connected) return
    let live = true
    readBroadcasts().then((read) => { if (live) { setBroadcasts(read.text == null ? emptyBroadcasts() : parseBroadcasts(read.text)); setError('') } }, (failure: unknown) => { if (live) setError(failure instanceof Error ? failure.message : String(failure)) })
    return () => { live = false }
  }, [git.connected, readBroadcasts])
  async function save(next: BroadcastsFile, message: string, job: string) {
    const result = await git.writeBroadcasts(serializeBroadcasts(next), message)
    setBroadcasts(parseBroadcasts(result.text))
    recordJob(`broadcasts:${Date.now()}`, 'Broadcasts', { text: job })
  }
  const rows: Row[] = Object.entries(file.broadcasts).map(([id, entry]) => ({ id, status: statusOf(entry, today), ...entry }))
  const columns: DataColumn<Row>[] = [
    { id: 'message', label: 'Message', value: (row) => row.message },
    { id: 'severity', label: 'Severity', value: (row) => row.severity === 'warning' ? 'Warning' : 'Info', render: (row) => <Pill tone={row.severity === 'warning' ? 'warning' : 'info'}>{row.severity === 'warning' ? 'Warning' : 'Info'}</Pill> },
    { id: 'status', label: 'Status', value: (row) => statusLabel[row.status], render: (row) => <Pill tone={statusTone[row.status]}>{statusLabel[row.status]}</Pill> },
    { id: 'start', label: 'Start', value: (row) => row.start, render: (row) => formatDate(row.start), firstSortDesc: true },
    { id: 'days', label: 'Days', value: (row) => row.days, align: 'right' },
    { id: 'until', label: 'Last day shown', value: (row) => addDays(endOf(row), -1), render: (row) => endOf(row) <= row.start ? '—' : formatDate(addDays(endOf(row), -1)) },
    { id: 'audience', label: 'Audience', value: (row) => audienceText(row.audience) },
    { id: 'added', label: 'Added', value: (row) => `${formatDateTime(row.at)} · ${row.by}`, render: (row) => <>{formatDateTime(row.at)} <small className="muted">· {row.by}</small></> },
    { id: 'ended', label: 'Ended by', value: (row) => row.endedBy ?? '', defaultHidden: true },
    { id: 'actions', label: 'Actions', sortable: false, export: false, render: (row) => <div className="button-row">
      {row.status !== 'ended' && <button type="button" className="ghost" disabled={Boolean(blocked)} title={blocked || undefined} aria-label={`End the broadcast “${short(row.message)}” now`} onClick={() => setAsking({ row, kind: 'end' })}>End now</button>}
      <button type="button" className="text-button danger-text" disabled={Boolean(blocked)} title={blocked || undefined} aria-label={`Remove the broadcast “${short(row.message)}”`} onClick={() => setAsking({ row, kind: 'remove' })}>Remove</button>
    </div> },
  ]
  return <>
    {error && <Notice tone="error">{broadcastsFile} was not read: {error}</Notice>}
    <TablePanel className="admin-section broadcasts-setup" title="Broadcasts" info={`A short notice at the top of every page for the people of its audience, from its start date for the number of days set (UTC days). Each person can dismiss it. Shown as plain text: a link is shown as text, not opened. Saved to Git as ${broadcastsFile}; people see a new broadcast when they next open the app or load from Git.`}
      count={`${rows.filter((row) => row.status !== 'ended').length} of ${rows.length} broadcasts current or scheduled`}
      action={<button type="button" className="primary" disabled={Boolean(blocked)} title={blocked || undefined} onClick={() => setAdding(true)}>＋ Add broadcast…</button>}>
      <WriteBlocked reason={blocked} />
      <DataTable id="admin-broadcasts" columns={columns} rows={rows} rowKey={(row) => row.id} exportName="Broadcasts" defaultSort={{ id: 'start', desc: true }} empty="No broadcasts yet." />
    </TablePanel>
    {adding && <AddDialog today={today} blocked={blocked} onClose={() => setAdding(false)} onSave={async (input) => {
      await save(addBroadcast(broadcastsNow(), newBroadcastId(new Date()), input, by, new Date().toISOString()), `Add broadcast: ${short(input.message)}`, `Saved to Git: the broadcast “${short(input.message)}”, shown from ${formatDate(input.start)} for ${input.days} day${input.days === 1 ? '' : 's'}.`)
      setAdding(false)
    }} />}
    {asking && <ConfirmDialog row={asking.row} kind={asking.kind} blocked={blocked} onClose={() => setAsking(null)} onConfirm={async () => {
      const { row, kind } = asking
      if (kind === 'end') await save(endBroadcast(broadcastsNow(), row.id, today, by), `End broadcast: ${short(row.message)}`, `Saved to Git: the broadcast “${short(row.message)}” ended; nobody sees it from now on.`)
      else await save(removeBroadcast(broadcastsNow(), row.id), `Remove broadcast: ${short(row.message)}`, `Saved to Git: the broadcast “${short(row.message)}” removed (kept in the Git history).`)
      setAsking(null)
    }} />}
  </>
}

function AddDialog({ today, blocked, onSave, onClose }: { today: string; blocked: string; onSave: (input: { message: string; severity: Severity; start: string; days: number; audience: Role[] }) => Promise<void>; onClose: () => void }) {
  const [message, setMessage] = useState('')
  const [severity, setSeverity] = useState<Severity>('info')
  const [start, setStart] = useState(today)
  const [days, setDays] = useState(String(defaultDays))
  const [audience, setAudience] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const why = blocked || (busy ? 'Saving to Git…' : '')
  async function submit() {
    const problem = broadcastProblem({ message, days: Number(days), start }, today)
    if (problem || why) { setFailure(problem); return }
    setBusy(true); setFailure('')
    try { await onSave({ message, severity, start, days: Number(days), audience: roles.filter((role) => audience.includes(role)) }) } catch (error) { setFailure(`Not saved: ${error instanceof Error ? error.message : String(error)}`); setBusy(false) }
  }
  return <Modal eyebrow="SETTINGS · BROADCASTS" title="Add a broadcast" onClose={() => { if (!busy) onClose() }}>
    <form onSubmit={(event) => { event.preventDefault(); void submit() }}>
      <RequiredLegend />
      <label><span className="field-label">Message<RequiredMark /></span><textarea required rows={3} maxLength={maxMessage} aria-describedby="broadcast-count" value={message} onChange={(event) => setMessage(event.target.value)} /><small id="broadcast-count" className={`field-count${message.length >= maxMessage ? ' at-limit' : ''}`}>{message.length} / {maxMessage}</small></label>
      <small>Plain text: a link is shown as text.</small>
      <label>Severity<select value={severity} onChange={(event) => setSeverity(event.target.value === 'warning' ? 'warning' : 'info')}><option value="info">Info</option><option value="warning">Warning</option></select></label>
      <label><span className="field-label">Start date<RequiredMark /></span><input type="date" required min={today} value={start} onChange={(event) => setStart(event.target.value)} /></label>
      <small>The UTC day it is first shown; today or later.</small>
      <label><span className="field-label">Number of days<RequiredMark /></span><input type="number" required min={1} max={maxDays} step={1} value={days} onChange={(event) => setDays(event.target.value)} /></label>
      <small>Shown for this many days from the start date (1 to {maxDays}), then gone by itself.</small>
      <MultiSelect label="Audience" options={roles.map((role) => [role, role])} value={audience} onChange={setAudience} emptyLabel="Everyone" />
      <small>No role chosen: everyone sees it.</small>
      {failure && <Notice tone="error">{failure}</Notice>}
      <div className="modal-actions"><WriteBlocked reason={why} /><button type="button" className="ghost" disabled={busy} onClick={onClose}>Cancel</button><button className="primary" disabled={Boolean(why)}>Add broadcast</button></div>
    </form>
  </Modal>
}

function ConfirmDialog({ row, kind, blocked, onConfirm, onClose }: { row: Row; kind: 'end' | 'remove'; blocked: string; onConfirm: () => Promise<void>; onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const why = blocked || (busy ? 'Saving to Git…' : '')
  async function confirm() {
    if (why) return
    setBusy(true); setFailure('')
    try { await onConfirm() } catch (error) { setFailure(`Not saved: ${error instanceof Error ? error.message : String(error)}`); setBusy(false) }
  }
  return <Modal eyebrow="SETTINGS · BROADCASTS" title={kind === 'end' ? 'End this broadcast now?' : 'Remove this broadcast?'} form={false} onClose={() => { if (!busy) onClose() }}>
    <p><strong>{row.message}</strong></p>
    <p>{kind === 'end' ? 'Nobody sees it from now on. It stays in the list as ended.' : 'It is taken out of the list for everyone and nobody sees it any more. The Git history keeps it.'}</p>
    {failure && <Notice tone="error">{failure}</Notice>}
    <div className="modal-actions"><WriteBlocked reason={why} /><button type="button" className="ghost" disabled={busy} onClick={onClose}>Cancel</button><button type="button" className="danger-button" disabled={Boolean(why)} onClick={() => void confirm()}>{kind === 'end' ? 'End broadcast' : 'Remove broadcast'}</button></div>
  </Modal>
}
