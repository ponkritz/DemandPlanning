import { auditActor } from '../auditActor'
import { useState, useSyncExternalStore } from 'react'
import { DataTable, type DataColumn } from './DataTable'
import { gitLabel, GitStorageDialog, GitStorageNotices, GitSyncBar, gitTone, loadLatest } from './GitStorage'
import { Info, Modal, Notice, Pill, RequiredLegend, RequiredMark, TablePanel } from './ui'
import { ViewActions, type ViewAction } from './ViewActions'
import { askConfirm } from '../confirm'
import { useWriteBlock } from '../useCan'
import { confirmReplace, defaultGitRepository } from '../gitStorage'
import { connectionPresets, presetsVersion, subscribePresets } from '../connectionPresets'
import { usedServers } from '../setupServers'
import { alwaysRequired, connectionLimits, isRequired, moveRow, setupConnectionKey, rowsToSave, setupConnectionProblem, setupRows, typeLabel, type SetupConnection, type SetupRow } from '../setupConnections'
import type { AzureConnectionProfileSummary } from '../azureCredentials'
import type { PageProps } from '../pages/types'
import type { GitStorage } from '../useGitStorage'

// CON-258, CON-260: My settings → Connections, the one table of every place that needs a token — the Git storage and the
// Azure DevOps servers. The name, instructions and order of a row are shared in Git (setup-links.json) and shown by Get
// started; the token of a row, and a server only a person's own views use, stay on that person's computer.
export interface ServerInfo { key: string; label: string; onPrem: boolean; cloud: boolean; serverUrl: string; organization: string; projects: string[]; uses: string[]; ids: string[]; hasPat: boolean; savedPat: boolean; known?: boolean }
export interface TokenNote { key: string; text: string; tone?: 'ok' | 'warning' | 'error' }
type Row = SetupRow & { server?: ServerInfo; own?: boolean }
type Editing = { index: number; row: SetupConnection; pat: string }
interface ConnectionsPanelProps {
  store: PageProps['store']; git: GitStorage; profiles: AzureConnectionProfileSummary[]; viewingAs: boolean
  servers: ServerInfo[]; note: TokenNote | null; fetching: boolean
  saveToken: (server: ServerInfo, token: string) => Promise<boolean>
  fetch: (server: ServerInfo) => void
  addressWhy: (server: ServerInfo) => string; changeAddress: (server: ServerInfo) => void
  // CON-261: the new address of a server in use, put on everything that uses it; throws why nothing was changed.
  moveAddress: (server: ServerInfo, to: { serverUrl: string; organization: string }, token: string) => void
  removeToken: (server: ServerInfo) => void; forget: (server: ServerInfo) => void; addOwn: () => void
}

function TokenForm({ label, placeholder, save, busy = false }: { label: string; placeholder: string; save: (token: string) => Promise<boolean>; busy?: boolean }) {
  const [draft, setDraft] = useState('')
  return <form className="inline-form server-pat" onSubmit={(event) => { event.preventDefault(); const value = draft.trim(); if (value) void save(value).then((saved) => { if (saved) setDraft('') }) }}>
    <input type="password" autoComplete="off" aria-label={label} placeholder={placeholder} value={draft} onChange={(event) => setDraft(event.target.value)} />
    {draft.trim() && <button className="primary" disabled={busy}>Save token</button>}
  </form>
}

export function ConnectionsPanel({ store, git, profiles, viewingAs, servers, note, fetching, saveToken, fetch, addressWhy, changeAddress, moveAddress, removeToken, forget, addOwn }: ConnectionsPanelProps) {
  useSyncExternalStore(subscribePresets, presetsVersion)
  const { noteFor } = useWriteBlock()
  const [editing, setEditing] = useState<Editing | null>(null)
  const [gitOpen, setGitOpen] = useState(false)
  const [error, setError] = useState('')
  const [reordered, setReordered] = useState(false)
  const links = store.state.setupLinks, config = git.config
  const serverOf = (key: string) => servers.find((server) => server.key.toLowerCase() === key.toLowerCase())
  const shared = setupRows(links?.connections, usedServers(profiles, connectionPresets), { where: config ? `${config.owner}/${config.repo} · ${config.branch}` : 'Not connected' }, links)
  const own = servers.filter((server) => !shared.some((row) => row.key.toLowerCase() === server.key.toLowerCase()))
  const rows: Row[] = [...shared.map((row) => ({ ...row, server: row.type === 'ado' ? serverOf(row.key) : undefined })),
    ...own.map((server): Row => ({ type: 'ado', name: server.label, serverUrl: server.serverUrl, organization: server.organization, key: server.key, where: server.label, uses: server.uses, timeWriting: false, own: true, server }))]
  const blocked = viewingAs ? 'Not while viewing as someone else: View as is read-only.'
    : noteFor('in the connections list', 'layout.defaults') || (!git.connected ? 'Connect the Git storage first: names and instructions are shared through it.'
      : git.readOnly ? 'Your Git token is read-only: the list cannot be saved.' : '')
  const write = (next: SetupRow[] | SetupConnection[], detail: string) => store.update((draft) => {
    draft.setupLinks = { ...draft.setupLinks, connections: rowsToSave(next as SetupRow[]) }
    draft.audits.unshift({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), actor: auditActor(), action: 'Update', entity: 'Connections', entityId: 'setup-links', detail })
    return draft
  })
  const setGuide = (on: boolean) => store.update((draft) => {
    const { guideOff: _off, ...rest } = draft.setupLinks ?? {}
    draft.setupLinks = on ? rest : { ...rest, guideOff: true }
    draft.audits.unshift({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), actor: auditActor(), action: 'Update', entity: 'Connections', entityId: 'setup-links', detail: `Get started ${on ? 'opens by itself' : 'no longer opens by itself'}` })
    return draft
  })
  const move = (index: number, by: -1 | 1) => write(moveRow(shared, index, by), `${shared[index].name} moved ${by < 0 ? 'up' : 'down'}`)
  async function remove(row: SetupRow) {
    if (!(await askConfirm({ eyebrow: 'MY SETTINGS · CONNECTIONS', title: 'Remove this connection?', body: `${row.name} leaves the list and Get started, for everyone after Save to Git. Tokens already saved on a computer stay there.`, action: 'Remove connection', danger: true }))) return
    write(shared.filter((entry) => entry.key !== row.key), `${row.name} removed`)
  }
  const edit = (index: number) => { const { type, name, serverUrl, organization, link, help, required } = shared[index]; setError(''); setEditing({ index, pat: '', row: { type, name, serverUrl, organization, link: link ?? '', help: help ?? '', required: required === true } }) }
  // The row being edited, and whether its address was changed while something uses it (then its token is asked again).
  const row = editing?.row, original = editing && editing.index >= 0 ? shared[editing.index] : undefined
  const server = original?.type === 'ado' ? serverOf(original.key) : undefined
  const inUse = Boolean(original && (original.uses.length || server?.ids.length || server?.savedPat))
  const moving = Boolean(inUse && original && row && setupConnectionKey(row).toLowerCase() !== original.key.toLowerCase())
  const addressLocked = original && server && inUse ? addressWhy(server) : ''
  function save(event: React.FormEvent) {
    event.preventDefault()
    if (!editing || blocked) return
    const problem = setupConnectionProblem(editing.row, shared.filter((_, index) => index !== editing.index).map((row) => row.key))
    if (problem) { setError(problem); return }
    // The token page of the old address is not the one of the new: offered again unless it was changed too.
    const sent = moving && editing.row.link === original?.link ? { ...editing.row, link: '' } : editing.row
    if (moving && server) { try { moveAddress(server, { serverUrl: editing.row.serverUrl?.trim() ?? '', organization: editing.row.organization?.trim() ?? '' }, editing.pat) } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); return } }
    const next: SetupConnection[] = editing.index < 0 ? [...shared, sent] : shared.map((row, index) => index === editing.index ? sent : row)
    write(next, `${editing.row.name.trim()} ${editing.index < 0 ? 'added' : 'changed'}`); setEditing(null)
  }
  const saveGit = async (token: string) => { if (!(await confirmReplace(git.dirty))) return false; return git.connect({ ...defaultGitRepository, ...config }, token, true) }
  const change = (part: Partial<SetupConnection>) => setEditing((now) => now && { ...now, row: { ...now.row, ...part } })
  const at = (row: SetupRow) => shared.findIndex((entry) => entry.key === row.key)
  const orderWhy = blocked || (reordered ? 'Clear the sort of the table to change the order.' : '')
  const busy = git.status === 'loading' || git.status === 'saving'
  function actionsOf(row: Row): ViewAction[] {
    const index = at(row), server = row.server, items: ViewAction[] = []
    const add = (key: string, label: string, onClick: () => void, why = '', danger = false) => items.push({ key, label, onClick, disabled: Boolean(why), ...(why ? { title: why } : {}), ...(danger ? { danger } : {}) })
    if (!row.own && (blocked || row.type === 'git')) add('edit', row.type === 'git' ? 'Edit name and instructions…' : 'Edit…', () => edit(index), blocked)
    if (row.type === 'git') {
      if (git.connected) { add('load', 'Load latest', () => loadLatest(git), busy ? 'A load or save is running.' : ''); add('disconnect', 'Disconnect', git.disconnect) }
    } else if (server) {
      if (row.own || blocked) add('address', 'Change address…', () => changeAddress(server), addressWhy(server))
      if (server.ids.length) add('fetch', `Fetch its data (${server.ids.length})`, () => fetch(server), !server.hasPat ? 'Save a token first.' : fetching ? 'A fetch is running.' : '')
    }
    if (!row.own) { add('up', 'Move up', () => move(index, -1), orderWhy || (index === 0 ? 'It is the first row.' : '')); add('down', 'Move down', () => move(index, 1), orderWhy || (index === shared.length - 1 ? 'It is the last shared row.' : '')) }
    if (server?.savedPat) add('token', 'Remove token…', () => removeToken(server), '', true)
    if (row.own && server && !server.ids.length) add('forget', 'Remove server…', () => forget(server), '', true)
    if (!row.own && row.type === 'ado') add('remove', 'Remove from the list…', () => void remove(row), blocked || (row.uses.length ? 'The shared setup uses this server.' : ''), true)
    return items
  }
  const tokenCell = (row: Row) => {
    const server = row.server, git_ = row.type === 'git', said = note?.key === row.key ? note : null
    const has = git_ ? git.connected : Boolean(server?.hasPat)
    return <div className="connection-token">
      <div className="button-row">{git_ ? <Pill tone={gitTone(git)}>{gitLabel(git)}</Pill> : <Pill tone={has ? 'open' : 'warning'}>{has ? 'Token saved' : 'No token'}</Pill>}
        {row.link && <a href={row.link} target="_blank" rel="noreferrer" aria-label={`Create a token for ${row.name}`}>Create a token</a>}
        {row.help && <Info label="How to get it"><span className="connection-help">{row.help}</span></Info>}</div>
      <TokenForm label={git_ ? 'GitHub token' : `Token for ${row.name}`} placeholder={has ? 'Replace the token' : git_ ? 'github_pat_…' : row.timeWriting ? 'Work Items (Read & write)' : 'Work Items (Read)'} busy={git_ && busy} save={git_ ? saveGit : (token) => server ? saveToken(server, token) : Promise.resolve(false)} />
      {said && <small className={said.tone === 'error' ? 'negative' : said.tone === 'warning' ? 'warning-text' : 'positive'} role={said.tone === 'error' ? 'alert' : 'status'}>{said.text}</small>}
    </div>
  }
  const columns: DataColumn<Row>[] = [
    { id: 'step', label: 'Step', value: (row) => row.own ? '' : at(row) + 1, align: 'right', defaultHidden: true },
    { id: 'name', label: 'Name', value: (row) => row.name, render: (row) => <><strong>{row.name}</strong>{row.where !== row.name && <small className="plain muted">{row.where}</small>}{row.own && <small className="muted">Only on this computer</small>}</>, groupable: false },
    { id: 'type', label: 'Type', value: (row) => typeLabel[row.type], render: (row) => <Pill tone="info">{typeLabel[row.type]}</Pill> },
    { id: 'needed', label: 'Get started', value: (row) => row.own ? '' : isRequired(row) ? 'Mandatory' : 'Optional' },
    { id: 'uses', label: 'Used by', value: (row) => row.type === 'git' ? 'Shared setup' : (row.server?.uses.length ? row.server.uses : row.uses).join(', '), render: (row) => <span className="connection-uses">{row.type === 'git' ? 'Shared setup' : (row.server?.uses.length ? row.server.uses : row.uses).join(', ') || '—'}</span>, groupable: false },
    { id: 'where', label: 'Address', value: (row) => row.where, defaultHidden: true, groupable: false },
    { id: 'help', label: 'Instructions', value: (row) => row.help ?? '', render: (row) => row.help ? <span className="connection-help">{row.help}</span> : <span className="muted">None yet</span>, defaultHidden: true, groupable: false },
    { id: 'token', label: 'Your token', sortable: false, export: false, render: tokenCell },
    { id: 'actions', label: 'Actions', sortable: false, export: false, render: (row) => <ViewActions label={row.name} primary={row.type === 'git' ? <button type="button" className="ghost" onClick={() => setGitOpen(true)}>{git.connected ? 'Change connection…' : 'Connect Git storage…'}</button> : !row.own && !blocked ? <button type="button" className="ghost" aria-label={`Edit ${row.name}`} onClick={() => edit(at(row))}>Edit…</button> : undefined} items={actionsOf(row)} /> },
  ]
  const addShared = () => { setError(''); setEditing({ index: -1, pat: '', row: { type: 'ado', name: '', serverUrl: '', organization: '', link: '', help: '', required: false } }) }
  return <><TablePanel className="connection-panel connections-table" title="Connections" count={`${rows.length} of ${rows.length} connections`}
    info={<ul><li>One row per place that needs a token: the Git storage (GIT) and each Azure DevOps server (ADO). Everything on one server uses its one token.</li><li>Tokens stay in this browser or desktop app; each person enters their own. They are never saved to Git or a backup.</li><li>Names, instructions and order are shared: <strong>Get started</strong> shows the same rows. They are changed with ⋯ by who may edit the shared defaults.</li><li>The Git storage keeps the shared setup, one commit per save, in a private GitHub repository. Its token: fine-grained, this repository only, Contents Read, or Read and write to save.</li></ul>}>
    {!blocked && git.dirty && <GitSyncBar git={git} />}
    <DataTable id="connections" columns={columns} rows={rows} rowKey={(entry) => entry.key} exportName="Connections" groupFilter={false} empty="No connections yet."
      onShown={(_, view) => setReordered(view.sorted)}
      status={!blocked && <label className="check"><input type="checkbox" checked={!links?.guideOff} onChange={(event) => setGuide(event.target.checked)} />Get started opens by itself for everyone while a mandatory step is open</label>}
      actions={<button type="button" className="primary" onClick={blocked ? addOwn : addShared}>＋ Add connection…</button>} />
    <GitStorageNotices git={git} />
  </TablePanel>
    {gitOpen && <GitStorageDialog git={git} onClose={() => setGitOpen(false)} />}
    {editing && row && <Modal eyebrow="MY SETTINGS · CONNECTIONS" title={editing.index < 0 ? 'Add connection' : `Edit ${shared[editing.index]?.name ?? 'connection'}`} onClose={() => setEditing(null)}><form className="connection-editor" onSubmit={save}>
      <RequiredLegend />
      <p className="info-line"><Info label="About these fields"><ul><li>Shared with everyone after Save to Git. Never write a token here: enter yours in the row.</li><li><strong>Name:</strong> the title of its step in Get started.</li><li><strong>Get started:</strong> Mandatory keeps Get started open until the token is saved; Optional can be skipped.</li><li><strong>Token page:</strong> where the token is created; shown as “Create a token”.</li><li><strong>Instructions:</strong> how to get access and the token, in a few lines.</li></ul></Info></p>
      <label><span className="field-label">Name<RequiredMark /></span><input required maxLength={connectionLimits.name} value={row.name} onChange={(event) => change({ name: event.target.value })} /></label>
      {row.type === 'ado' && <>
        <label>Server URL (on-prem only)<input type="url" value={row.serverUrl ?? ''} placeholder="Empty for dev.azure.com" disabled={Boolean(addressLocked)} onChange={(event) => change({ serverUrl: event.target.value })} /></label>
        <label><span className="field-label">Organization / collection<RequiredMark /></span><input required value={row.organization ?? ''} disabled={Boolean(addressLocked)} onChange={(event) => change({ organization: event.target.value })} /></label>
        {addressLocked && <p className="muted">{addressLocked}</p>}
        {moving && <>
          <label><span className="field-label">Token for the new address<RequiredMark /></span><input type="password" autoComplete="off" required value={editing.pat} onChange={(event) => setEditing({ ...editing, pat: event.target.value })} /></label>
          <Notice tone="warning">{server?.uses.length ? `${server.uses.join(', ')} will read from the new address. ` : ''}Everyone gets it at their next start and enters their own token for it. The old token is never sent there.</Notice>
        </>}
      </>}
      <label>Get started<select value={original && alwaysRequired(original) || row.required ? 'yes' : 'no'} disabled={Boolean(original && alwaysRequired(original))} onChange={(event) => change({ required: event.target.value === 'yes' })}><option value="yes">Mandatory</option><option value="no">Optional</option></select>{original && alwaysRequired(original) && <small>The app cannot work without it.</small>}</label>
      <label>Token page<input type="url" value={row.link ?? ''} placeholder="https://…" onChange={(event) => change({ link: event.target.value })} /></label>
      <label>Instructions<textarea rows={4} maxLength={connectionLimits.help} value={row.help ?? ''} onChange={(event) => change({ help: event.target.value })} /></label>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions"><button type="button" className="ghost" onClick={() => setEditing(null)}>Cancel</button><button className="primary">{editing.index < 0 ? 'Add connection' : 'Save connection'}</button></div>
    </form></Modal>}
  </>
}
