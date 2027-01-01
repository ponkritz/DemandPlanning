import { useEffect, useState, useSyncExternalStore } from 'react'
import { roles } from '../access'
import { recordJob } from '../backgroundJobs'
import { pages } from '../pages/registry'
import { settingsPages } from '../settingsTabs'
import { addBroadcast, cleanPeople, doneBy, doneCount, isTask, maxLinks, maxUrl, safeUrl, type BroadcastInput, type BroadcastLink, type LinkPage, addDays, broadcastProblem, broadcastsFile, broadcastsNow, defaultDays, emptyBroadcasts, endBroadcast, endOf, maxDaysFor, maxMessage, newBroadcastId, nextStart, occurrence, repeats, repeatStart, parseBroadcasts, removeBroadcast, serializeBroadcasts, setBroadcasts, statusOf, subscribeBroadcasts, type Broadcast, type BroadcastsFile, type BroadcastStatus, type Repeat, type Severity } from '../broadcasts'
import { utcToday } from '../businessTime'
import { formatDate, formatDateTime } from '../format'
import { useWriteBlock } from '../useCan'
import type { GitStorage } from '../useGitStorage'
import { useNow } from '../useNow'
import { DataTable, type DataColumn } from './DataTable'
import { GuideStepsEditor, useGuideSteps } from './GuideStepsEditor'
import { stepPictures } from '../guideSteps'
import { MultiSelect } from './MultiSelect'
import { SearchSelect } from './SearchSelect'
import { EmptyState, Modal, Notice, Pill, RequiredLegend, RequiredMark, TablePanel, WriteBlocked, type Tone } from './ui'

// BRD-42: a repeating broadcast is listed as its current or next occurrence; next — the start day of the one after it.
type Row = { id: string; status: BroadcastStatus; next: string } & Broadcast
const statusLabel: Record<BroadcastStatus, string> = { scheduled: 'Scheduled', active: 'Active', completed: 'Completed', ended: 'Ended' }
const statusTone: Record<BroadcastStatus, Tone> = { scheduled: 'info', active: 'open', completed: 'neutral', ended: 'neutral' }
const audienceText = (entry: Pick<Broadcast, 'audience' | 'people'>) => entry.people?.length ? entry.people.join(', ') : entry.audience.length ? entry.audience.join(', ') : 'Everyone'
// BRD-19: who of the people assigned marked it done, and who not yet.
const doneText = (entry: Broadcast) => isTask(entry) ? `${doneCount(entry)} of ${entry.people!.length} done` : ''
const earlierDone = (entry: Broadcast) => Object.entries(entry.doneOn ?? {}).filter(([day]) => day < entry.start).reverse().slice(0, 6).map(([day, done]) => `${formatDate(day)}: ${Object.keys(done).join(', ')}`).join('; ')
const doneTitle = (entry: Broadcast) => isTask(entry) ? `Done: ${entry.people!.filter((name) => doneBy(entry, name)).join(', ') || 'nobody yet'}. Not yet: ${entry.people!.filter((name) => !doneBy(entry, name)).join(', ') || 'nobody'}.${earlierDone(entry) ? ` Earlier — ${earlierDone(entry)}.` : ''}` : ''
const repeatText = (row: Row) => !row.repeat ? '' : `${repeats[row.repeat].label}${row.until ? ` until ${formatDate(row.until)}` : ''}${row.next ? ` · next ${formatDate(row.next)}` : ''}`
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
  const blocked = viewingAs ? 'View as is read-only. Exit View as to save.' : git.isSample ? 'Synthetic sample data is loaded: reminders are not saved to Git.' : !git.connected ? 'Connect Git storage (My settings → Connections) to add reminders.' : git.readOnly ? 'Your Git storage token can only read: ask for one that can write to add reminders.' : noteFor('in Git', 'broadcast.manage')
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
    recordJob(`broadcasts:${Date.now()}`, 'Reminders', { text: job })
  }
  const rows: Row[] = Object.entries(file.broadcasts).map(([id, entry]) => { const shown = occurrence(entry, today); return { id, status: statusOf(shown, today), next: nextStart(entry, today), ...shown } })
  const columns: DataColumn<Row>[] = [
    { id: 'message', label: 'Message', value: (row) => row.message },
    { id: 'severity', label: 'Severity', value: (row) => row.severity === 'warning' ? 'Warning' : 'Info', render: (row) => <Pill tone={row.severity === 'warning' ? 'warning' : 'info'}>{row.severity === 'warning' ? 'Warning' : 'Info'}</Pill> },
    { id: 'status', label: 'Status', value: (row) => statusLabel[row.status], render: (row) => <Pill tone={statusTone[row.status]}>{statusLabel[row.status]}</Pill> },
    { id: 'start', label: 'Start', value: (row) => row.start, render: (row) => formatDate(row.start), firstSortDesc: true },
    { id: 'days', label: 'Days', value: (row) => row.days, align: 'right' },
    { id: 'until', label: 'Last day shown', value: (row) => addDays(endOf(row), -1), render: (row) => endOf(row) <= row.start ? '—' : formatDate(addDays(endOf(row), -1)) },
    { id: 'repeat', label: 'Repeats', value: (row) => repeatText(row), render: (row) => repeatText(row) || <span className="muted">—</span> },
    { id: 'audience', label: 'Audience', value: (row) => audienceText(row) },
    { id: 'done', label: 'Done', value: (row) => doneText(row), render: (row) => isTask(row) ? <span title={doneTitle(row)}>{doneText(row)}</span> : <span className="muted">—</span> },
    { id: 'guide', label: 'Guide', value: (row) => row.guide ? `${row.guide.length} step${row.guide.length === 1 ? '' : 's'}` : '', render: (row) => row.guide ? `${row.guide.length} step${row.guide.length === 1 ? '' : 's'}` : <span className="muted">—</span> },
    { id: 'links', label: 'Links', value: (row) => (row.links ?? []).map(linkText).join('; '), defaultHidden: true },
    { id: 'added', label: 'Added', value: (row) => `${formatDateTime(row.at)} · ${row.by}`, render: (row) => <>{formatDateTime(row.at)} <small className="muted">· {row.by}</small></> },
    { id: 'ended', label: 'Ended by', value: (row) => row.endedBy ?? '', defaultHidden: true },
    { id: 'actions', label: 'Actions', sortable: false, export: false, render: (row) => <div className="button-row">
      {row.status !== 'ended' && (row.status !== 'completed' || row.next) && <button type="button" className="ghost" disabled={Boolean(blocked)} title={blocked || undefined} aria-label={`End the reminder “${short(row.message)}” now`} onClick={() => setAsking({ row, kind: 'end' })}>End now</button>}
      <button type="button" className="text-button danger-text" disabled={Boolean(blocked)} title={blocked || undefined} aria-label={`Remove the reminder “${short(row.message)}”`} onClick={() => setAsking({ row, kind: 'remove' })}>Remove</button>
    </div> },
  ]
  return <>
    {error && <Notice tone="error">{broadcastsFile} was not read: {error}</Notice>}
    <TablePanel className="admin-section broadcasts-setup" title="Reminders" info="A short notice at the top of every page, from its start date for the days you set (UTC), once or repeated. Up to three links. Assigned to people, it is a task: it pops up until each marks it as done."
      count={`${rows.filter((row) => row.status !== 'ended').length} of ${rows.length} reminders current or scheduled`}
      action={<button type="button" className="primary" disabled={Boolean(blocked)} title={blocked || undefined} onClick={() => setAdding(true)}>＋ Add reminder…</button>}>
      <WriteBlocked reason={blocked} />
      <DataTable id="admin-broadcasts" columns={columns} rows={rows} rowKey={(row) => row.id} exportName="Reminders" defaultSort={{ id: 'start', desc: true }} empty={<EmptyState title="No reminders yet" />} />
    </TablePanel>
    {adding && <AddDialog git={git} linkPages={linkPages} today={today} blocked={blocked || error || (!loaded ? 'Loading reminders…' : '')} people={people} onClose={() => setAdding(false)} onSave={async (input, added) => {
      // BRD-43: the pictures first, then the file that names them.
      if (added.length) { const store = await git.windchillGuide(); for (const bytes of added) await store.savePicture(bytes) }
      await save(addBroadcast(broadcastsNow(), newBroadcastId(new Date()), input, by, new Date().toISOString()), `Add reminder: ${short(input.message)}`, `Saved to Git: the reminder “${short(input.message)}”, shown from ${formatDate(input.start)} for ${input.days} day${input.days === 1 ? '' : 's'}${input.repeat ? `, repeated ${repeats[input.repeat].label.toLowerCase()}` : ''}.`)
      setAdding(false)
    }} />}
    {asking && <ConfirmDialog row={asking.row} kind={asking.kind} blocked={blocked} onClose={() => setAsking(null)} onConfirm={async () => {
      const { row, kind } = asking
      if (kind === 'end') await save(endBroadcast(broadcastsNow(), row.id, today, by), `End reminder: ${short(row.message)}`, `Saved to Git: the reminder “${short(row.message)}” ended; nobody sees it from now on.`)
      else { await save(removeBroadcast(broadcastsNow(), row.id), `Remove reminder: ${short(row.message)}`, `Saved to Git: the reminder “${short(row.message)}” removed (kept in the Git history).`); if (row.guide) await git.windchillGuide().then((store) => store.removeUnused(stepPictures([row.guide]))).catch(() => 0) }
      setAsking(null)
    }} />}
  </>
}

function AddDialog({ git, linkPages, today, blocked, people, onSave, onClose }: { git: GitStorage; linkPages: LinkPage[]; today: string; blocked: string; people: string[]; onSave: (input: BroadcastInput, added: Uint8Array[]) => Promise<void>; onClose: () => void }) {
  const pageLabel = (key: string) => linkPages.find((page) => page.key === key)?.label ?? key
  // BRD-37: the Page field is the shared searchable select — every page of the menu in menu order, its menu group as the
  // option's second text (typing a group's name finds its pages).
  const pageOptions = linkPages.map((page) => ({ value: page.key, label: page.label, hint: page.group }))
  const [message, setMessage] = useState('')
  const [severity, setSeverity] = useState<Severity>('info')
  const [start, setStart] = useState(today)
  const [days, setDays] = useState(String(defaultDays))
  const [repeat, setRepeat] = useState<Repeat | ''>('')
  const [until, setUntil] = useState('')
  const most = maxDaysFor(repeat || undefined)
  // BRD-38: the next three repeats, so a month end or the last day is seen before it is saved.
  const coming = repeat && /^\d{4}-\d{2}-\d{2}$/.test(start) ? [1, 2, 3].map((n) => repeatStart(start, repeat, n)).filter((day) => !until || day <= until) : []
  const [audience, setAudience] = useState<string[]>([])
  const [assigned, setAssigned] = useState<string[]>([])
  const [links, setLinks] = useState<{ kind: 'page' | 'url'; page: string; url: string; label: string }[]>([])
  const setLink = (index: number, change: Partial<(typeof links)[number]>) => setLinks((list) => list.map((link, at) => at === index ? { ...link, ...change } : link))
  const chosenLinks = links.map((link): BroadcastLink => link.kind === 'page' ? { label: link.label.trim() || pageLabel(link.page), page: link.page } : { label: link.label.trim(), url: link.url.trim() })
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const editor = useGuideSteps([], () => setFailure(''), setFailure)
  const why = blocked || (busy ? 'Saving to Git…' : '')
  async function submit() {
    const series = repeat ? { repeat, ...(until ? { until } : {}) } : {}
    const problem = broadcastProblem({ message, days: Number(days), start, ...series, people: assigned, links: chosenLinks.map((link) => link.page ? link : { url: safeUrl(link.url) ? link.url : '' }) }, today)
    if (problem || why) { setFailure(problem); return }
    setBusy(true); setFailure('')
    try { const guide = await editor.ready(); await onSave({ guide: guide.steps, message, severity, start, days: Number(days), audience: assigned.length ? [] : roles.filter((role) => audience.includes(role)), links: chosenLinks, people: assigned, ...series }, guide.added) } catch (error) { setFailure(`Not saved: ${error instanceof Error ? error.message : String(error)}`); setBusy(false) }
  }
  return <Modal eyebrow="SETTINGS · REMINDERS" title="Add a reminder" onClose={() => { if (!busy) onClose() }}>
    <form onSubmit={(event) => { event.preventDefault(); void submit() }}>
      <RequiredLegend />
      <label><span className="field-label">Message<RequiredMark /></span><textarea required rows={3} maxLength={maxMessage} aria-describedby="broadcast-count" value={message} onChange={(event) => setMessage(event.target.value)} /><small id="broadcast-count" className={`field-count${message.length >= maxMessage ? ' at-limit' : ''}`}>{message.length} / {maxMessage}</small></label>
      <small>Plain text: a web address typed here is shown as text; add it under Links to make it a button.</small>
      <label>Severity<select value={severity} onChange={(event) => setSeverity(event.target.value === 'warning' ? 'warning' : 'info')}><option value="info">Info</option><option value="warning">Warning</option></select></label>
      <label><span className="field-label">Start date<RequiredMark /></span><input type="date" required min={today} value={start} onChange={(event) => setStart(event.target.value)} /></label>
      <small>The UTC day it is first shown; today or later.</small>
      <label><span className="field-label">Number of days<RequiredMark /></span><input type="number" required min={1} max={most} step={1} value={days} onChange={(event) => setDays(event.target.value)} /></label>
      <small>Shown for this many days from the start date (1 to {most}), then gone by itself.</small>
      <label>Repeat<select value={repeat} onChange={(event) => setRepeat(event.target.value as Repeat | '')}><option value="">Does not repeat</option>{Object.entries(repeats).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}</select></label>
      {repeat && <>
        <label>Repeat until<input type="date" min={start} value={until} onChange={(event) => setUntil(event.target.value)} /></label>
        <small>{until ? 'No repeat starts after this day.' : 'Empty: it repeats until you end it.'} {coming.length ? `Shown again from ${coming.map((day) => formatDate(day)).join(', ')}${coming.length === 3 ? ' and so on' : ''}.` : 'It is not shown again.'}</small>
      </>}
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
      <fieldset className="plain-fieldset"><legend className="field-label">Guide</legend>
        <GuideStepsEditor editor={editor} git={git} />
      </fieldset>
      <MultiSelect label="Assign to people" people search options={people.filter((name) => cleanPeople([name]).length > 0).map((name) => [name, name])} value={assigned} onChange={setAssigned} emptyLabel="Nobody (by audience)" />
      <small>A task: it pops up for these people at each start until they mark it as done.</small>
      <MultiSelect label="Audience" options={roles.map((role) => [role, role])} value={assigned.length ? [] : audience} onChange={setAudience} emptyLabel={assigned.length ? 'The people assigned' : 'Everyone'} disabled={assigned.length > 0} />
      <small>{assigned.length ? 'Assigned to people: the roles are not used.' : 'No role chosen: everyone sees it.'}</small>
      {failure && <Notice tone="error">{failure}</Notice>}
      <div className="modal-actions"><WriteBlocked reason={why} /><button type="button" className="ghost" disabled={busy} onClick={onClose}>Cancel</button><button className="primary" disabled={Boolean(why)}>Add reminder</button></div>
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
  return <Modal eyebrow="SETTINGS · REMINDERS" title={kind === 'end' ? 'End this reminder now?' : 'Remove this reminder?'} form={false} onClose={() => { if (!busy) onClose() }}>
    <p><strong>{row.message}</strong></p>
    <p>{kind === 'end' ? `Nobody sees it from now on${row.repeat ? ' and it does not repeat again' : ''}. It stays in the list as ended.` : 'It is taken out of the list for everyone and nobody sees it any more. The Git history keeps it.'}</p>
    {failure && <Notice tone="error">{failure}</Notice>}
    <div className="modal-actions"><WriteBlocked reason={why} /><button type="button" className="ghost" disabled={busy} onClick={onClose}>Cancel</button><button type="button" className="danger-button" disabled={Boolean(why)} onClick={() => void confirm()}>{kind === 'end' ? 'End reminder' : 'Remove reminder'}</button></div>
  </Modal>
}
