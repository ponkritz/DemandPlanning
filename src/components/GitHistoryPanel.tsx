import { useCallback, useEffect, useRef, useState } from 'react'
import { DataTable, type DataColumn } from './DataTable'
import { EmptyState, Notice, Panel, TablePanel } from './ui'
import { formatDateTime } from '../format'
import { commitUrl, historyFiles, isMine, ownerLabel, type GitChange } from '../gitHistory'
import { commitSaver } from '../gitStorage'
import type { GitStorage } from '../useGitStorage'

// GIT-67, GIT-68: Admin → Data & history → Git history — who changed what in Git storage, and when; your own changes
// first (Owner: My changes), with the ones not yet saved on top. Read only.
export function GitHistoryPanel({ git }: { git: GitStorage }) {
  const { config, readGitHistory } = git
  const connected = git.connected && !git.isSample
  const [file, setFile] = useState('')
  const [search, setSearch] = useState('')
  const [owner, setOwner] = useState('me')
  const [rows, setRows] = useState<GitChange[]>([])
  const [pages, setPages] = useState(0)
  const [more, setMore] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // Only the newest read counts: changing the file while one runs drops the older answer.
  const run = useRef(0)
  const read = useCallback(async (path: string, page: number) => {
    const mine = ++run.current
    setBusy(true); setError('')
    if (page === 1) { setRows([]); setPages(0); setMore(false) }
    try {
      const found = await readGitHistory(path, page)
      if (mine !== run.current) return
      setRows((current) => page === 1 ? found.changes : [...current, ...found.changes.filter((entry) => !current.some((known) => known.sha === entry.sha))])
      setPages(page); setMore(found.more)
    } catch (failure) { if (mine === run.current) setError(failure instanceof Error ? failure.message : String(failure)) }
    finally { if (mine === run.current) setBusy(false) }
  }, [readGitHistory])
  useEffect(() => { if (connected) void read(file, 1) }, [connected, file, read])
  if (!connected || !config) return <Panel title="Git history"><EmptyState title="No Git history to show." detail={git.isSample ? 'The synthetic sample is loaded: Git storage is not read.' : 'Connect Git storage in My settings → Connections.'} /></Panel>
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean)
  // Without a name or email there is no "me" to compare with: everyone's changes are shown.
  const me = commitSaver(), known = Boolean(me.name || me.email), chosen = owner === 'me' && !known ? '' : owner
  const unsaved = file === '' || file === 'setup' ? git.unsavedChanges() : []
  const all: GitChange[] = unsaved.length ? [{ sha: '', date: '', text: 'Not yet saved to Git', owner: me.name ?? '', email: me.email ?? '', inApp: true, details: unsaved }, ...rows] : rows
  const owners = [...new Set(rows.map(ownerLabel).filter(Boolean))].sort((a, b) => a.localeCompare(b))
  const shown = all.filter((row) => (!chosen || (chosen === 'me' ? !row.sha || isMine(row, me) : ownerLabel(row) === chosen.slice(3))) && words.every((word) => `${row.text} ${row.details.join(' ')} ${row.owner} ${row.email} ${row.sha}`.toLowerCase().includes(word)))
  const columns: DataColumn<GitChange>[] = [
    { id: 'date', label: 'Date', value: (row) => row.date || '9999', render: (row) => row.date ? formatDateTime(row.date) : 'Not saved', firstSortDesc: true },
    { id: 'change', label: 'Change', value: (row) => row.text, groupable: false },
    { id: 'details', label: 'Details', value: (row) => row.details.join(' · '), render: (row) => row.details.length ? <ul className="audit-mini">{row.details.map((line) => <li key={line}>{line}</li>)}</ul> : '—', hint: 'Each setting the save changed. Written by the app from the version that added this column; older saves and saves of other files show —.', groupable: false },
    { id: 'owner', label: 'Owner', value: (row) => row.owner, render: (row) => row.owner || '—' },
    { id: 'email', label: 'Email', value: (row) => row.email, render: (row) => row.email || '—' },
    { id: 'saved', label: 'Saved', value: (row) => !row.sha ? 'Not yet' : row.inApp ? 'In the app' : 'By the Git account', hint: 'In the app: the app wrote who saved it (the name and work email of My settings; not verified). By the Git account: made outside the app, or before the app wrote it, so the commit’s own author is shown.' },
    { id: 'commit', label: 'Commit', value: (row) => row.sha.slice(0, 7), render: (row) => row.sha ? <a href={commitUrl(config, row.sha)} target="_blank" rel="noreferrer">{row.sha.slice(0, 7)}</a> : '—', groupable: false },
  ]
  const toolbar = <div className="button-row" role="group" aria-label="Git history filters">
    <label>Owner <select aria-label="Owner" value={chosen} onChange={(event) => setOwner(event.target.value)}>{known && <option value="me">My changes</option>}<option value="">Everyone</option>{owners.map((name) => <option key={name} value={`by:${name}`}>{name}</option>)}</select></label>
    <label>File <select aria-label="File" value={file} onChange={(event) => setFile(event.target.value)}>{historyFiles.map(([path, label]) => <option key={path} value={path}>{label}</option>)}</select></label>
    <input type="search" placeholder="Search…" aria-label="Search the Git history" value={search} onChange={(event) => setSearch(event.target.value)} />
    <button type="button" className="ghost" onClick={() => { setFile(''); setSearch(''); setOwner('me') }}>Reset filters</button>
  </div>
  return <TablePanel title="Git history" info="Every save to the Git data repository, newest first: when, what, who and the email. It opens on your own changes; choose Owner → Everyone for all. Changes you made here and did not save yet are on top. Read from GitHub when this section opens; nothing is changed or kept here." count={`${shown.length} of ${all.length} changes read`}
    action={<button type="button" className="ghost" disabled={busy} onClick={() => void read(file, 1)}>↻ Refresh</button>}>
    {error && <Notice tone="error">{error}</Notice>}
    <DataTable id="git-history" columns={columns} rows={shown} toolbar={toolbar} rowKey={(row) => row.sha || 'unsaved'} exportName="Git history" defaultSort={{ id: 'date', desc: true }} empty={busy ? 'Reading the Git history…' : rows.length ? chosen === 'me' && !words.length ? `None of the ${rows.length} newest changes is yours. Choose Owner → Everyone${more ? ', or read older changes' : ''}.` : 'No change matches the filters.' : 'No changes found.'} />
    {(more || (busy && pages > 0)) && <div className="button-row"><button type="button" className="ghost" disabled={busy} onClick={() => void read(file, pages + 1)}>{busy ? 'Reading…' : 'Read 100 older changes'}</button></div>}
  </TablePanel>
}
