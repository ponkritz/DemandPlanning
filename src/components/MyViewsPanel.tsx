import { useState } from 'react'
import type { AzureWorkspace } from '../useAzureWorkspace'
import type { AzureConnectionProfileSummary } from '../azureCredentials'
import { Notice, Panel, Pill } from './ui'
import { DeleteMyView } from './DeleteMyView'

// PGB-95 (SET-17 retired): My views moved to My Playground (PGB-94). New views are added there as Table (Query) pages;
// this section is shown only while views of your own are still in this browser, waiting to move (Git storage not
// connected or not writable, no work email, or the move failed and is tried again at the next start). Until they move
// they stay under Other views in the menu and can be fetched or deleted here, as before.
// SET-24: startersBlocked — why the admin's starter views for the person's role are not copied here now ('' when they are).
export function MyViewsPanel({ azure, startersBlocked = '', waitReason = '' }: { azure: AzureWorkspace; startersBlocked?: string; waitReason?: string }) {
  const mine = azure.connectionProfiles.filter((profile) => profile.mine)
  const [done, setDone] = useState('')
  // SET-19: the same pop-up and deletion as ⋯ → Delete this view… on the view's own page.
  const [deleting, setDeleting] = useState<AzureConnectionProfileSummary | null>(null)
  return <Panel className="connection-panel my-views" eyebrow="MY VIEWS" title="My views — moving to My Playground" info="My views moved to My Playground: each of your views becomes a private Table (Query) page there, with the same name and query, saved to your own file in Git. Only you see them. The views listed here are still in this browser only and move at the next start once Git storage is connected and can be written; nothing is lost meanwhile. Add new views as pages in My Playground (＋ Add page → Table (Query)).">
    {startersBlocked && <Notice tone="info" className="starters-blocked">No starter views for your role here yet: {startersBlocked}</Notice>}
    <Notice tone="info" className="my-views-waiting">{mine.length} view{mine.length === 1 ? '' : 's'} of your own {mine.length === 1 ? 'waits' : 'wait'} to move to My Playground{waitReason ? `: ${waitReason}` : '.'}</Notice>
    {mine.length > 0 && <div className="azure-table"><table className="connection-table"><thead><tr><th>View</th><th>Server / project</th><th>Status</th><th /></tr></thead><tbody>{mine.map((profile) => {
      const status = azure.connectionStatus[profile.id]
      return <tr key={profile.id}>
        <td><strong>{profile.viewName || profile.reason}</strong><span className="query-chip" title={profile.query}>Query</span>{profile.id.startsWith('my-starter-') && <Pill tone="info">Starter view for your role</Pill>}</td>
        <td>{profile.url.replace('https://', '')}{profile.baseUrl && <Pill tone="info">On-prem</Pill>}</td>
        <td><small>{status?.message ?? 'Not fetched yet'}</small></td>
        <td><div className="button-row nowrap"><button type="button" className="ghost" disabled={status?.state === 'busy'} onClick={() => void azure.fetchConnection(profile.id)}>Fetch</button><button type="button" className="text-button danger-text" onClick={() => setDeleting(profile)}>Delete…</button></div></td>
      </tr>
    })}</tbody></table></div>}
    {done && <Notice tone="success">{done}</Notice>}
    {deleting && <DeleteMyView view={deleting} azure={azure} onClose={() => setDeleting(null)} onDone={(text) => { setDeleting(null); setDone(text) }} />}
  </Panel>
}
