import { useState } from 'react'
import { confirmReplace, defaultGitPath, defaultGitRepository, loadGitToken } from '../gitStorage'
import type { GitStorage } from '../useGitStorage'
import { Modal, Notice, Pill, RequiredLegend, RequiredMark, type Tone } from './ui'

const tone: Record<GitStorage['status'], Tone> = { off: 'neutral', loading: 'info', synced: 'open', empty: 'warning', saving: 'info', error: 'danger', conflict: 'danger' }
const label: Record<GitStorage['status'], string> = { off: 'Not connected', loading: 'Loading', synced: 'Synced', empty: 'File not created', saving: 'Saving', error: 'Error', conflict: 'Conflict' }

// CON-260, GIT-13: the pop-up and the messages of the Git storage row of My settings → Connections. The form starts with
// the team's data repository (defaultGitRepository) and is filled again each time it opens, from the connection in use
// then (it changes after the page was shown, e.g. by Switch, GIT-24), so it never offers an earlier repository.
export const gitTone = (git: GitStorage) => tone[git.status], gitLabel = (git: GitStorage) => git.connected && git.readOnly && git.status === 'synced' ? 'Read only' : label[git.status]
export function GitStorageDialog({ git, onClose }: { git: GitStorage; onClose: () => void }) {
  return <Modal title={git.connected ? 'Change Git storage' : 'Connect Git storage'} eyebrow="MY SETTINGS · CONNECTIONS" wide form onClose={onClose}>
    <GitConnectionForm git={git} onDone={onClose} onCancel={onClose} />
  </Modal>
}
export const loadLatest = (git: GitStorage) => { void confirmReplace(git.dirty, git.status === 'conflict').then((yes) => { if (yes) void git.load() }) }
export function GitStorageNotices({ git }: { git: GitStorage }) {
  return <>
    {/* GIT-25, GIT-26: the connection setup not synced (repository unreadable), or first synced from another repository. */}
    {git.viewsAlert && <Notice tone="warning" className="git-views-alert">{git.viewsAlert}</Notice>}
    {git.message && <Notice tone={git.status === 'error' || git.status === 'conflict' ? 'error' : git.status === 'empty' ? 'warning' : 'info'}>{git.message}{git.history && git.connected && <> · <a href={git.history} target="_blank" rel="noreferrer">History in GitHub</a></>}</Notice>}
  </>
}

// The Git storage connection form (repository, branch, data file — whose folder holds every shared file — and token):
// in the Git storage panel's pop-up and, after a failed forced load (GIT-31), inside that pop-up. GIT-75: when the connection does not work, the form stays with its token and says why. The token is saved in
// this browser or desktop app only (saveGitToken), never in Git. onDone: after the connection was saved and loaded.
export function GitConnectionForm({ git, onDone, onCancel }: { git: GitStorage; onDone: () => void; onCancel?: () => void }) {
  const [form, setForm] = useState({ ...defaultGitRepository, ...git.config })
  const [token, setToken] = useState('')
  const [remember, setRemember] = useState(() => !git.connected || Boolean(loadGitToken()))
  const field = (key: keyof typeof form) => ({ value: form[key], onChange: (event: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: event.target.value }) })
  return <form className="connection-form" onSubmit={(event) => { event.preventDefault(); void confirmReplace(git.dirty).then((yes) => { if (yes) void git.connect(form, token, remember).then((ok) => { if (ok) { setToken(''); onDone() } }) }) }}>
    <RequiredLegend />
    <label><span className="field-label">Owner (user or organisation)<RequiredMark /></span><input required {...field('owner')} placeholder={defaultGitRepository.owner} /></label>
    <label><span className="field-label">Repository<RequiredMark /></span><input required {...field('repo')} placeholder={defaultGitRepository.repo} /></label>
    <label>Branch<input {...field('branch')} placeholder="main" /></label>
    <label>Data file<input {...field('path')} placeholder={defaultGitPath} /></label>
    <label className="wide-field"><span className="field-label">GitHub token{!git.connected && <RequiredMark />}</span><input type="password" autoComplete="off" required={!git.connected} value={token} onChange={(event) => setToken(event.target.value)} placeholder={git.connected ? 'Saved in this browser — enter a new one to replace it' : 'github_pat_…'} /><small>Fine-grained token limited to this repository: Contents Read (to use the app) or Read and write (to save).</small></label>
    <label className="check"><input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />Remember token in this browser</label>
    {git.status === 'error' && git.message && <Notice tone="error">{git.message}</Notice>}
    <div className="connection-actions"><button className="primary" disabled={git.status === 'loading' || git.status === 'saving'}>{git.connected ? 'Update & load' : 'Connect & load'}</button>{onCancel && <button type="button" className="ghost" onClick={onCancel}>Cancel</button>}</div>
  </form>
}

// Shown where planning data is edited: whether changes are only in this browser, unsaved, or committed.
export function GitSyncBar({ git, onOpenSettings }: { git: GitStorage; onOpenSettings?: () => void }) {
  const [commit, setCommit] = useState('')
  if (!git.connected) return <Notice tone="warning" className="git-bar">The region / role mapping and the capacity settings (holidays and common activities included) are saved only in this browser until Git storage is connected.{onOpenSettings && <> <button type="button" className="text-button" onClick={onOpenSettings}>Set up Git storage →</button></>}</Notice>
  // GIT-76: after a failed Save to Git the changes and their description are still here: Save to Git tries again.
  const failed = git.status === 'error' && git.dirty && !git.readOnly && !git.isSample && git.saveParts().canSave
  if ((git.status === 'error' && !failed) || git.status === 'conflict') return <Notice tone="error" className="git-bar">{git.message} <button type="button" className="text-button" onClick={() => void confirmReplace(git.dirty, git.status === 'conflict').then((yes) => { if (yes) void git.load() })}>Load latest from Git</button></Notice>
  if (git.readOnly) return <Notice tone="info" className="git-bar">View only: your Git token can read but not save, so the mapping and the capacity settings are shown as in Git. Ask a People Manager (or anyone with write access) to change them.</Notice>
  if (git.isSample) return <Notice tone="warning" className="git-bar">Synthetic sample data is loaded: changes stay in this browser and are not saved to Git.</Notice>
  // GIT-69: changes to parts the person has no right to are left out of the save, and named.
  const { canSave, leftOut } = git.saveParts()
  const left = leftOut.length > 0 && <>Left out of Save to Git, because you do not have the right to change them: {leftOut.join(', ')}. </>
  if (git.dirty && !canSave) return <Notice tone="warning" className="git-bar">{left}<button type="button" className="text-button" onClick={() => void confirmReplace(true).then((yes) => { if (yes) void git.load() })}>Load latest from Git</button></Notice>
  if (git.dirty || git.status === 'empty') return <>{failed && <Notice tone="error" className="git-bar">{git.message} <button type="button" className="text-button" onClick={() => loadLatest(git)}>Load latest from Git</button></Notice>}<form className="git-bar git-bar-dirty" onSubmit={(event) => { event.preventDefault(); void git.save(commit).then((ok) => { if (ok) setCommit('') }) }}>
    <span><strong>Unsaved changes</strong> — not yet in Git</span>
    <input aria-label="Change description" value={commit} onChange={(event) => setCommit(event.target.value)} placeholder="Describe the change (e.g. Clinical Platform v3.1: 2 assets scoped in)" />
    <button className="primary" disabled={git.status === 'saving' || git.status === 'loading'} title={git.status === 'loading' ? 'Wait until the data is loaded from Git' : undefined}>{git.status === 'saving' ? 'Saving…' : git.status === 'loading' ? 'Loading from Git…' : 'Save to Git'}</button>
    {left && <small>{left}</small>}
  </form></>
  return <p className="git-bar git-bar-synced"><Pill tone={tone[git.status]}>{label[git.status]}</Pill> {git.status === 'loading' ? git.message : <>Saved in Git · <a href={git.history} target="_blank" rel="noreferrer">history</a></>}</p>
}
