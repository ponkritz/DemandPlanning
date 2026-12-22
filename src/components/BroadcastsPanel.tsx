import { useEffect, useState, useSyncExternalStore } from 'react'
import { roles } from '../access'
import { recordJob } from '../backgroundJobs'
import { pages } from '../pages/registry'
import { settingsPages } from '../settingsTabs'
import { addBroadcast, cleanPeople, doneBy, doneCount, isTask, maxLinks, maxUrl, safeUrl, type BroadcastInput, type BroadcastLink, type LinkPage, addDays, broadcastProblem, broadcastsFile, broadcastsNow, defaultDays, emptyBroadcasts, endBroadcast, endOf, maxDays, maxMessage, newBroadcastId, parseBroadcasts, removeBroadcast, serializeBroadcasts, setBroadcasts, statusOf, subscribeBroadcasts, type Broadcast, type BroadcastsFile, type BroadcastStatus, type Severity } from '../broadcasts'
import { utcToday } from '../businessTime'
import { formatDate, formatDateTime } from '../format'
import { useWriteBlock } from '../useCan'
import type { GitStorage } from '../useGitStorage'
import { useNow } from '../useNow'
import { DataTable, type DataColumn } from './DataTable'
import { MultiSelect } from './MultiSelect'
import { SearchSelect } from './SearchSelect'
import { Modal, Notice, Pill, RequiredLegend, RequiredMark, TablePanel, WriteBlocked, type Tone } from './ui'

type Row = { id: string; status: BroadcastStatus } & Broadcast
const statusLabel: Record<BroadcastStatus, string> = { scheduled: 'Scheduled', active: 'Active', completed: 'Completed', ended: 'Ended' }
const statusTone: Record<BroadcastStatus, Tone> = { scheduled: 'info', active: 'open', completed: 'neutral', ended: 'neutral' }
const audienceText = (entry: Pick<Broadcast, 'audience' | 'people'>) => entry.people?.length ? entry.people.join(', ') : entry.audience.length ? entry.audience.join(', ') : 'Everyone'
// BRD-19: who of the people assigned marked it done, and who not yet.
const doneText = (entry: Broadcast) => isTask(entry) ? `${doneCount(entry)} of ${entry.people!.length} done` : ''
const doneTitle = (entry: Broadcast) => isTask(entry) ? `Done: ${entry.people!.filter((name) => doneBy(entry, name)).join(', ') || 'nobody yet'}. Not yet: ${entry.people!.filter((name) => !doneBy(entry, name)).join(', ') || 'nobody'}.` : ''
// BRD-21: the pages a link can open — every page of the menu (given by the app: built-in, added and Release Details pages),
// else the built-in ones and the Admin pages (BRD-37); a page no longer in the menu keeps its key as its name.
const builtIn: LinkPage[] = [...pages.filter((page) => !page.hidden && page.id !== 'admin').map((page) => ({ key: page.id as string, label: page.label, group: page.group as string })), ...settingsPages.map((page) => ({ key: `admin:${page.key}`, label: page.label, group: 'Admin' }))]
const short = (message: string) => message.length > 60 ? `${message.slice(0, 59)}…` : message

// BRD-02…BRD-05: Admin → Pages & reports → Broadcasts — every broadcast in broadcasts.json (current, scheduled and ended,
// newest start first) with End now and Remove, and Add broadcast… (message, Info / Warning, start date, number of days,
// audience). Changed by the holders of “Broadcasts: add, end and remove notices shown to the team” (by default Tool Owner
// and Admin); saved to Git at once (queued and merged, GIT-17) with who and when. Everyone else does not see the section.
export function BroadcastsPanel({ draft, clearDraft, viewingAs, git, by, people, linkPages = builtIn }: { viewingAs?: boolean; draft?: boolean; clearDraft?: () => void; git: GitStorage; by: string; people: string[]; linkPages?: LinkPage[] }) {
  const pageLabel = (key: string) => linkPages.find((page) => page.key === key)?.label ?? builtIn.find((page) => page.key === key)?.label ?? key
  const linkText = (link: BroadcastLink) => link.url ? `${link.label} (${link.url})` : `${link.label} (page ${pageLabel(link.page!)})`
  const file = useSyncExternalStore(subscribeBroadcasts, broadcastsNow)
  const today = utcToday(useNow(60000))
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)
  const [asking, setAsking] = useState<{ row: Row; kind: 'end' | 'remove' } | null>(null)
  const { noteFor } = useWriteBlock()
  const blocked = viewingAs ? 'View as is read-only. Exit View as to save.' : git.isSample ? 'Synthetic sample data is loaded: broadcasts are not saved to Git.' : !git.connected ? 'Connect Git storage (My settings → Servers and PATs) to add broadcasts.' : git.readOnly ? 'Your Git storage token can only read: ask for one that can write to add broadcasts.' : noteFor('in Git', 'broadcast.manage')
  // A capability opens the draft. Storage availability only affects submission.
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    if (!draft) return
    clearDraft?.()
    setAdding(true)
  }, [draft, clearDraft])
  const { readBroadcasts } = git
  useEffect(() => {
    setLoaded(false)
    if (!git.connected) return
    let live = true
    readBroadcasts().then((read) => { if (live) { setBroadcasts(read.text == null ? emptyBroadcasts() : parseBroadcasts(read.text)); setError(''); setLoaded(true) } }, (failure: unknown) => { if (live) setError(failure instanceof Error ? failure.message : String(failure)) })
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
    { id: 'audience', label: 'Audience', value: (row) => audienceText(row) },
    { id: 'done', label: 'Done', value: (row) => doneText(row), render: (row) => isTask(row) ? <span title={doneTitle(row)}>{doneText(row)}</span> : <span className="muted">—</span> },
    { id: 'links', label: 'Links', value: (row) => (row.links ?? []).map(linkText).join('; '), defaultHidden: true },
    { id: 'added', label: 'Added', value: (row) => `${formatDateTime(row.at)} · ${row.by}`, render: (row) => <>{formatDateTime(row.at)} <small className="muted">· {row.by}</small></> },
    { id: 'ended', label: 'Ended by', value: (row) => row.endedBy ?? '', defaultHidden: true },
    { id: 'actions', label: 'Actions', sortable: false, export: false, render: (row) => <div className="button-row">
      {row.status !== 'ended' && row.status !== 'completed' && <button type="button" className="ghost" disabled={Boolean(blocked)} title={blocked || undefined} aria-label={`End the broadcast “${short(row.message)}” now`} onClick={() => setAsking({ row, kind: 'end' })}>End now</button>}
      <button type="button" className="text-button danger-text" disabled={Boolean(blocked)} title={blocked || undefined} aria-label={`Remove the broadcast “${short(row.message)}”`} onClick={() => setAsking({ row, kind: 'remove' })}>Remove</button>
    </div> },
  ]
  return <>
    {error && <Notice tone="error">{broadcastsFile} was not read: {error}</Notice>}
    <TablePanel className="admin-section broadcasts-setup" title="Broadcasts" info={`A short notice at the top of every page for the people of its audience, from its start date for the number of days set (UTC days). Each person can dismiss it. Shown as plain text, with up to three links as buttons (a page of the app or an https:// web link). Assigned to people, it is a task: it pops up for them once each time they open the app, they cannot dismiss it, each marks it as done, and once everyone is done it is completed (the Done column says who is done). Saved to Git as ${broadcastsFile}; people see a new broadcast when they next open the app or load from Git.`}
      count={`${rows.filter((row) => row.status !== 'ended').length} of ${rows.length} broadcasts current or scheduled`}
      action={<button type="button" className="primary" disabled={Boolean(blocked)} title={blocked || undefined} onClick={() => setAdding(true)}>＋ Add broadcast…</button>}>
      <WriteBlocked reason={blocked} />
      <DataTable id="admin-broadcasts" columns={columns} rows={rows} rowKey={(row) => row.id} exportName="Broadcasts" defaultSort={{ id: 'start', desc: true }} empty="No broadcasts yet." />
    </TablePanel>
    {adding && <AddDialog linkPages={linkPages} today={today} blocked={blocked || error || (!loaded ? 'Loading broadcasts…' : '')} people={people} onClose={() => setAdding(false)} onSave={async (input) => {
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

function AddDialog({ linkPages, today, blocked, people, onSave, onClose }: { linkPages: LinkPage[]; today: string; blocked: string; people: string[]; onSave: (input: BroadcastInput) => Promise<void>; onClose: () => void }) {
  const pageLabel = (key: string) => linkPages.find((page) => page.key === key)?.label ?? key
  // BRD-37: the Page field is the shared searchable select — every page of the menu in menu order, its menu group as the
  // option's second text (typing a group's name finds its pages).
  const pageOptions = linkPages.map((page) => ({ value: page.key, label: page.label, hint: page.group }))
  const [message, setMessage] = useState('')
  const [severity, setSeverity] = useState<Severity>('info')
  const [start, setStart] = useState(today)
  const [days, setDays] = useState(String(defaultDays))
  const [audience, setAudience] = useState<string[]>([])
  const [assigned, setAssigned] = useState<string[]>([])
  const [links, setLinks] = useState<{ kind: 'page' | 'url'; page: string; url: string; label: string }[]>([])
  const setLink = (index: number, change: Partial<(typeof links)[number]>) => setLinks((list) => list.map((link, at) => at === index ? { ...link, ...change } : link))
  const chosenLinks = links.map((link): BroadcastLink => link.kind === 'page' ? { label: link.label.trim() || pageLabel(link.page), page: link.page } : { label: link.label.trim(), url: link.url.trim() })
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const why = blocked || (busy ? 'Saving to Git…' : '')
  async function submit() {
    const problem = broadcastProblem({ message, days: Number(days), start, people: assigned, links: chosenLinks.map((link) => link.page ? link : { url: safeUrl(link.url) ? link.url : '' }) }, today)
    if (problem || why) { setFailure(problem); return }
    setBusy(true); setFailure('')
    try { await onSave({ message, severity, start, days: Number(days), audience: assigned.length ? [] : roles.filter((role) => audience.includes(role)), links: chosenLinks, people: assigned }) } catch (error) { setFailure(`Not saved: ${error instanceof Error ? error.message : String(error)}`); setBusy(false) }
  }
  return <Modal eyebrow="SETTINGS · BROADCASTS" title="Add a broadcast" onClose={() => { if (!busy) onClose() }}>
    <form onSubmit={(event) => { event.preventDefault(); void submit() }}>
      <RequiredLegend />
      <label><span className="field-label">Message<RequiredMark /></span><textarea required rows={3} maxLength={maxMessage} aria-describedby="broadcast-count" value={message} onChange={(event) => setMessage(event.target.value)} /><small id="broadcast-count" className={`field-count${message.length >= maxMessage ? ' at-limit' : ''}`}>{message.length} / {maxMessage}</small></label>
      <small>Plain text: a web address typed here is shown as text; add it under Links to make it a button.</small>
      <label>Severity<select value={severity} onChange={(event) => setSeverity(event.target.value === 'warning' ? 'warning' : 'info')}><option value="info">Info</option><option value="warning">Warning</option></select></label>
      <label><span className="field-label">Start date<RequiredMark /></span><input type="date" required min={today} value={start} onChange={(event) => setStart(event.target.value)} /></label>
      <small>The UTC day it is first shown; today or later.</small>
      <label><span className="field-label">Number of days<RequiredMark /></span><input type="number" required min={1} max={maxDays} step={1} value={days} onChange={(event) => setDays(event.target.value)} /></label>
      <small>Shown for this many days from the start date (1 to {maxDays}), then gone by itself.</small>
      <fieldset className="plain-fieldset broadcast-links-edit"><legend className="field-label">Links</legend>
        {links.map((link, index) => <div key={index} className="form-row">
          <label>Link {index + 1}<select value={link.kind} onChange={(event) => setLink(index, { kind: event.target.value === 'url' ? 'url' : 'page' })}><option value="page">A page of the app</option><option value="url">A web link</option></select></label>
          {link.kind === 'page'
            ? <label>Page<SearchSelect label="Page" listLabel="Pages of the menu" value={link.page} options={pageOptions} placeholder="Search the pages of the menu…" empty="No page matches" onChange={(page) => setLink(index, { page })} /></label>
            : <label>Web link<input type="url" inputMode="url" placeholder="https://…" maxLength={maxUrl} value={link.url} onChange={(event) => setLink(index, { url: event.target.value })} /></label>}
          <label>Button text<input type="text" maxLength={60} placeholder={link.kind === 'page' ? pageLabel(link.page) : 'The web site’s name'} value={link.label} onChange={(event) => setLink(index, { label: event.target.value })} /></label>
          <button type="button" className="text-button danger-text" aria-label={`Remove link ${index + 1}`} onClick={() => setLinks((list) => list.filter((_, at) => at !== index))}>Remove</button>
        </div>)}
        {links.length < maxLinks && <button type="button" className="text-button" onClick={() => setLinks((list) => [...list, { kind: 'page', page: linkPages[0]?.key ?? 'home', url: '', label: '' }])}>＋ Add link</button>}
        <small>Up to {maxLinks}: a page of the app (opened here, for those whose role can open it) or a web link that starts with https:// (opened in a new tab).</small>
      </fieldset>
      <MultiSelect label="Assign to people" search options={people.filter((name) => cleanPeople([name]).length > 0).map((name) => [name, name])} value={assigned} onChange={setAssigned} emptyLabel="Nobody (by audience)" />
      <small>A task: only these people see it; it pops up for them once each time they open the app, until each marks it as done. When everyone is done it is completed and gone.</small>
      <MultiSelect label="Audience" options={roles.map((role) => [role, role])} value={assigned.length ? [] : audience} onChange={setAudience} emptyLabel={assigned.length ? 'The people assigned' : 'Everyone'} disabled={assigned.length > 0} />
      <small>{assigned.length ? 'Assigned to people: the roles are not used.' : 'No role chosen: everyone sees it.'}</small>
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
