import { useState } from 'react'
import { viewNameOf, type AzureConnectionProfileSummary } from '../azureCredentials'
import { cleanupReasonText, type CleanupCandidate } from '../connectionCleanup'
import type { GitStorage } from '../useGitStorage'
import type { AzureWorkspace } from '../useAzureWorkspace'
import { streamLabel } from '../streams'
import { downloadJson } from '../download'
import { Modal, Notice, WriteBlocked } from './ui'

// CON-157, CON-158: Clean up duplicates… — the connections of the shared setup that are not needed (a copy of another
// one, or a further connection a stream does not read), each with why; none ticked (removing is for everyone, UI §12),
// Select all; Remove … for everyone removes each as ⋯ → Remove for everyone does (backed up in Git, restorable under
// Removed connections), one after another, and says which were removed and which not.
// CON-158 (product owner, 18 Dec 2026: "I only need sufficient details so I can check or take a backup and delete unused
// ones"): each with its server and project, its query, its last fetch and why it is not used; Download backup (JSON) of
// the ticked ones — their definitions, never a PAT — before removing.
export function CleanupConnections({ candidates, git, azure, blocked, whereOf, lastFetch, onClose, onDone }: { candidates: CleanupCandidate<AzureConnectionProfileSummary>[]; git: GitStorage; azure: AzureWorkspace; blocked: string; whereOf: (profile: AzureConnectionProfileSummary) => string; lastFetch: (profile: AzureConnectionProfileSummary) => string; onClose: () => void; onDone: (result: { tone: 'success' | 'warning'; text: string }) => void }) {
  const [chosen, setChosen] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const repository = git.config ? `${git.config.owner}/${git.config.repo}` : 'the data repository'
  const toggle = (id: string, on: boolean) => setChosen((list) => on ? [...list, id] : list.filter((entry) => entry !== id))
  const definition = ({ id, viewName, reason, url, baseUrl, role, query, apiVersion, showInMenu }: AzureConnectionProfileSummary) => ({ id, viewName, reason, url, baseUrl, role, query, apiVersion, showInMenu })
  const backup = () => downloadJson(`${JSON.stringify({ kind: 'connections-backup', savedAt: new Date().toISOString(), connections: candidates.filter((entry) => chosen.includes(entry.profile.id)).map((entry) => definition(entry.profile)) }, null, 2)}\n`, `connections-backup-${new Date().toISOString().slice(0, 10)}.json`)
  const why = blocked || (busy ? 'Removing — see Background jobs.' : !chosen.length ? 'Tick the connections to remove.' : '')
  async function run() {
    if (why) return
    setBusy(true); setError('')
    const removed: string[] = [], failed: string[] = []
    for (const candidate of candidates.filter((entry) => chosen.includes(entry.profile.id))) {
      const name = viewNameOf(candidate.profile)
      try { await git.removeViewForEveryone(candidate.profile, 'remove', azure.creatorEmail); azure.removeConnection(candidate.profile.id); removed.push(name) }
      catch (failure) { failed.push(`${name} (${failure instanceof Error ? failure.message : String(failure)})`) }
    }
    setBusy(false)
    if (failed.length && !removed.length) { setError(`Nothing was removed: ${failed.join('; ')}`); return }
    onDone({ tone: failed.length ? 'warning' : 'success', text: `${removed.length} connection${removed.length === 1 ? '' : 's'} removed for everyone: ${removed.join(', ')}. Each is backed up in Git; Removed connections can restore it.${failed.length ? ` Not removed: ${failed.join('; ')}.` : ''}` })
  }
  return <Modal eyebrow="SETTINGS · SHARED SETUP" title="Clean up duplicate and unused connections" onClose={() => { if (!busy) onClose() }}>
    <form className="cleanup-connections" onSubmit={(event) => { event.preventDefault(); void run() }}>
      <p>These connections are in the shared setup in Git ({repository}) but <strong>no stream reads them</strong>. Removing one removes it for everyone at their next start; a backup of its definition (never a PAT) is kept in Git and <strong>Removed connections</strong> can restore it.</p>
      <div className="button-row"><button type="button" className="text-button" disabled={busy} onClick={() => setChosen(candidates.map((entry) => entry.profile.id))}>Select all</button><button type="button" className="text-button" disabled={busy || !chosen.length} onClick={() => setChosen([])}>Clear</button></div>
      <ul className="cleanup-list" data-guard="off">{candidates.map((candidate) => <li key={candidate.profile.id}><label className="check">
        <input type="checkbox" disabled={busy} checked={chosen.includes(candidate.profile.id)} onChange={(event) => toggle(candidate.profile.id, event.target.checked)} />
        <span><strong>{viewNameOf(candidate.profile)}</strong>{candidate.stream && <> · {streamLabel(candidate.stream)}</>}<small className="muted"> {cleanupReasonText(candidate)}</small></span>
      </label>
        <dl className="od-row-facts cleanup-details">
          <div><dt>Server · project</dt><dd>{whereOf(candidate.profile) || '—'}</dd></div>
          <div><dt>Last fetch</dt><dd>{lastFetch(candidate.profile) || 'Not fetched here'}</dd></div>
          <div><dt>Query</dt><dd>{candidate.profile.query ? <details><summary>Show the query</summary><pre className="query-text">{candidate.profile.query}</pre></details> : '—'}</dd></div>
        </dl></li>)}</ul>
      <p className="muted">Before removing, you can keep a copy on this computer: <button type="button" className="text-button" disabled={!chosen.length} onClick={backup}>Download backup (JSON)</button> — the ticked connections' definitions (server, project, query, names; never a PAT). Removing also keeps a backup in Git.</p>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions"><WriteBlocked reason={why} /><button type="button" className="ghost" disabled={busy} onClick={onClose}>Cancel</button><button className="danger-button" disabled={Boolean(why)}>{busy ? 'Removing…' : `Remove ${chosen.length || ''} for everyone`.replace('  ', ' ')}</button></div>
    </form>
  </Modal>
}
