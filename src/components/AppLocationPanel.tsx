import { useState } from 'react'
import { appLocationProblem, builtInRepo, desktopDownloadsFor, safeWebUrl, serializeAppLocation, type AppLocation } from '../appLocation'
import type { GitStorage } from '../useGitStorage'
import { recordJob } from '../backgroundJobs'
import { useAppLocationContext } from '../useAppLocation'
import { Modal, Notice, Panel, SettingsSummary, WriteBlocked } from './ui'

import { appBuild } from '../buildInfo'
import { formatShortDate } from '../format'

// MOV-02 (product owner, 18 Dec 2026: "give a provision in the UI to point to the new link … preload the current address
// so that it becomes easier for me to change it … a repo setting to enable or disable this"): Admin → Pages & reports →
// App address — where the app lives: its web address and the GitHub repository it is released from. A summary with
// Edit… (UI-STANDARDS §3); the form starts with today's values (this copy's web address, the built-in repository).
// The Tool Owner only; saved to app-location.json for every copy (MOV-01). MOV-06: whether this build lets the
// repository change the desktop app's update source is the repository variable ALLOW_UPDATE_SOURCE_CHANGE, shown here.
const currentWebUrl = () => { try { const here = new URL(window.location.href); return here.protocol === 'https:' ? `${here.origin}${here.pathname.replace(/index\.html$/, '')}` : '' } catch { return '' } }
const updaterAllowed = () => (appBuild as { allowUpdateSourceChange?: boolean }).allowUpdateSourceChange === true
export function AppLocationPanel({ git, canEdit, by }: { git: Pick<GitStorage, 'writeAppLocation'>; canEdit: string; by: string }) {
  const { location, setLocation: onSaved } = useAppLocationContext()
  const [editing, setEditing] = useState(false)
  const repo = location.repo || builtInRepo
  const links = desktopDownloadsFor(repo)
  return <Panel className="admin-section" eyebrow="SHARED · TOOL OWNER" title="App address" info="Where the app lives. When the app moves (a new web address, or the repository is transferred), set the new place here: every copy shows “This app has moved to …” with the link, and the desktop download links follow the repository. The desktop app takes its updates from the new repository only when this build allows it (the repository variable ALLOW_UPDATE_SOURCE_CHANGE) and the person confirms it on their computer." action={<button type="button" className="ghost" disabled={Boolean(canEdit)} title={canEdit || undefined} onClick={() => setEditing(true)}>Edit…</button>}>
    <SettingsSummary rows={[
      ['Web address', location.webUrl ? <a href={location.webUrl} target="_blank" rel="noopener noreferrer">{location.webUrl}</a> : `Not moved (this copy: ${currentWebUrl() || 'the desktop app'})`],
      ['GitHub repository', location.repo ? location.repo : `${builtInRepo} (built in)`],
      ['Desktop installers', <a href={links.checksums} target="_blank" rel="noopener noreferrer">{repo} · desktop-latest</a>],
      ['Desktop updates follow it', updaterAllowed() ? 'Yes (each computer confirms once)' : 'No — off in this build (ALLOW_UPDATE_SOURCE_CHANGE)'],
      ...(location.by ? [['Last set', `${location.by}${location.at ? `, ${formatShortDate(location.at)}` : ''}`] as [string, string]] : []),
    ]} />
    <WriteBlocked reason={canEdit} />
    {editing && <EditAppLocation location={location} onClose={() => setEditing(false)} onSave={async (next) => {
      const saved = await git.writeAppLocation(serializeAppLocation(next), next.webUrl || next.repo ? `App address: moved to ${[next.webUrl, next.repo].filter(Boolean).join(' · ')}` : 'App address: cleared (not moved)')
      recordJob('app-location', 'Save to Git · App address', { text: `Saved app-location.json${saved && typeof saved === 'object' && 'commitUrl' in saved && saved.commitUrl ? ` — ${String(saved.commitUrl)}` : ''}.` })
      onSaved(next); setEditing(false)
    }} by={by} />}
  </Panel>
}

function EditAppLocation({ location, by, onClose, onSave }: { location: AppLocation; by: string; onClose: () => void; onSave: (next: AppLocation) => Promise<void> }) {
  // MOV-02: start from today's values, so the Tool Owner only changes them.
  const [webUrl, setWebUrl] = useState(location.webUrl || currentWebUrl())
  const [repo, setRepo] = useState(location.repo || builtInRepo)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // Values equal to today's (this copy's address, the built-in repository) mean "not moved": kept as nothing.
  const next = (): AppLocation => ({ webUrl: safeWebUrl(webUrl) && safeWebUrl(webUrl) !== safeWebUrl(currentWebUrl()) ? safeWebUrl(webUrl) : '', repo: repo.trim() && repo.trim() !== builtInRepo ? repo.trim() : '', by, at: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z') })
  const problem = appLocationProblem({ webUrl, repo })
  const unchanged = !problem && next().webUrl === location.webUrl && next().repo === location.repo
  const why = problem || (unchanged ? 'Nothing is changed yet.' : '')
  return <Modal eyebrow="SETTINGS · APP ADDRESS" title="Where the app lives" onClose={onClose}>
    <form onSubmit={(event) => { event.preventDefault(); if (why || busy) return; setBusy(true); setError(''); onSave(next()).catch((failure: unknown) => { setError(failure instanceof Error ? failure.message : String(failure)); setBusy(false) }) }}>
      <label>Web address<input type="url" value={webUrl} onChange={(event) => setWebUrl(event.target.value)} placeholder="https://new-owner.github.io/DemandPlanning/" /><small>Starts with this copy's address. Change it to the new address when the app has moved; every other copy then says “This app has moved to …”.</small></label>
      <label>GitHub repository<input value={repo} onChange={(event) => setRepo(event.target.value)} placeholder="owner/name" /><small>owner/name of the repository the app is released from (its desktop-latest release). The desktop download links follow it at once.</small></label>
      <Notice tone="warning">The desktop app takes its updates from a new repository only if this build allows it (repository variable ALLOW_UPDATE_SOURCE_CHANGE = true) and each person confirms it in the desktop app. Set a repository only once it publishes the desktop-latest release.</Notice>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions"><WriteBlocked reason={why} /><button type="button" className="ghost" disabled={busy} onClick={onClose}>Cancel</button><button className="primary" disabled={Boolean(why) || busy}>{busy ? 'Saving to Git…' : 'Save to Git'}</button></div>
    </form>
  </Modal>
}
