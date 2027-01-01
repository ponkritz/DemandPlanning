import { useState } from 'react'
import { Info, Modal, Notice, Pill } from './ui'
import { cloudKey, typeLabel } from '../setupConnections'
import type { FetchProblem, SetupStep } from '../setupGuide'
import type { SettingsTab } from '../settingsTabs'

// The "Get started" pop-up: one step per connection of the team, in the order of My settings → Connections (CON-258),
// then Fetch data and the region. A step shows its name, type, status, the instructions its admin wrote and the token
// field; the general why and how are in its ⓘ (NAV-40). Dismissing keeps it closed here; the top-bar button reopens it.
// NAV-38: a token is entered right here and saved as its Settings page saves it (in this browser only, never in Git).
// CON-259: the work email is never typed: saving the Time Writing token reads and saves it in the same step.
export interface SaveNote { tone: 'ok' | 'warning' | 'error'; text: string }
export interface SetupInputs { connectGit: (token: string) => Promise<boolean>; saveToken: (key: string, token: string) => Promise<SaveNote>; detectEmail: () => Promise<SaveNote>; gitMessage?: string }
const noteClass = { ok: 'muted', warning: 'warning-text', error: 'negative' } as const
function StepInput({ step, disabled, inputs }: { step: SetupStep; disabled: boolean; inputs: SetupInputs }) {
  const [value, setValue] = useState('')
  const [organization, setOrganization] = useState(step.askOrganization?.saved[0] ?? '')
  const [note, setNote] = useState<SaveNote | null>(null)
  const [busy, setBusy] = useState(false)
  const git = step.input === 'git-token'
  async function run(action: () => Promise<SaveNote>) {
    setBusy(true); setNote(null)
    try { const result = await action(); setNote(result); return result.tone !== 'error' }
    catch (failure) { setNote({ tone: 'error', text: failure instanceof Error ? failure.message : 'Not saved.' }); return false }
    finally { setBusy(false) }
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const clean = value.trim()
    if (!clean) return
    if (await run(async () => { if (step.askOrganization) { const key = cloudKey(organization); if (!key) throw new Error('Enter the organization: the name after dev.azure.com/.'); return inputs.saveToken(key, clean) } if (!git) return inputs.saveToken(step.connection!.key, clean); if (!(await inputs.connectGit(clean))) return { tone: 'error', text: 'Not connected. The token is still in the field.' }; return { tone: 'ok', text: 'Connecting… the step turns Done when the shared setup is loaded.' } })) setValue('')
  }
  return <form className="setup-input" onSubmit={(event) => void submit(event)}>
    {step.askOrganization && <label className="setup-organization"><span className="sr-only">Organization</span><input type="text" autoComplete="off" value={organization} placeholder="Organization: the name after dev.azure.com/" disabled={disabled || busy} onChange={(event) => setOrganization(event.target.value)} /></label>}
    <label><span className="sr-only">{git ? 'GitHub token' : `PAT for ${step.title}`}</span><input type="password" autoComplete="off" value={value} placeholder={git ? `github_pat_… for ${step.connection!.where}` : 'Paste your token'} disabled={disabled || busy} onChange={(event) => setValue(event.target.value)} /></label>
    <button type="submit" className="primary" disabled={disabled || busy || !value.trim() || Boolean(step.askOrganization && !organization.trim())}>{busy ? 'Saving…' : git ? 'Connect' : 'Save PAT'}</button>
    {step.askOrganization && step.askOrganization.saved.length > 0 && note?.tone !== 'error' && <small className="muted" role="status">Token saved for {step.askOrganization.saved.join(', ')}. Connect Git storage to finish this step.</small>}
    {step.awaitsGit && note?.tone !== 'error' && <small className="muted" role="status">Token saved. Connect Git storage to finish this step.</small>}
    {step.needsEmail && !note && <small className="warning-text">Token saved, but your email is not known yet.</small>}
    {note && !((step.askOrganization || step.awaitsGit) && note.tone === 'ok') && <small className={noteClass[note.tone]} role={note.tone === 'error' ? 'alert' : 'status'}>{note.text}</small>}
    {step.needsEmail && <button type="button" className="ghost setup-detect" disabled={busy} onClick={() => void run(inputs.detectEmail)}>{busy ? 'Reading…' : 'Try again'}</button>}
    {git && inputs.gitMessage && <small className="muted">{inputs.gitMessage}</small>}
  </form>
}
const stateLabel = { done: 'Done', todo: 'To do', blocked: 'After the step above' } as const
const stateTone = { done: 'open', todo: 'warning', blocked: 'neutral' } as const
export function SetupGuide({ steps, busy, problem, inputs, email, onEditList, onOpenTab, onFetch, onClose, onDismiss }: { steps: SetupStep[]; busy: boolean; problem?: FetchProblem | null; inputs?: SetupInputs; email?: string; onEditList?: () => void; onOpenTab: (tab: SettingsTab, section?: string) => void; onFetch: () => void; onClose: () => void; onDismiss: () => void }) {
  const required = steps.filter((step) => step.required)
  const doneCount = required.filter((step) => step.state === 'done').length
  const next = steps.find((step) => step.state === 'todo' && step.required) ?? steps.find((step) => step.state === 'todo')
  const card = (step: SetupStep, index: number) => <li key={step.id} className={`setup-step setup-step-${step.state}${step === next ? ' setup-step-next' : ''}`}>
    <div className="setup-step-head"><span className="setup-step-number" aria-hidden="true">{step.state === 'done' ? '✓' : index + 1}</span><strong>{step.title}{step.connection && <small className="muted setup-step-where">{typeLabel[step.connection.type]} · {step.connection.where}</small>}</strong>{!step.required && <Pill tone="neutral">Optional</Pill>}<Info label="Info"><p>{step.why}</p><ol className="setup-how">{step.how.map((line) => <li key={line}>{line}</li>)}</ol></Info><Pill tone={stateTone[step.state]}>{stateLabel[step.state]}</Pill></div>
    {step.id === 'pat' && email && <p className="muted">You are {email}.</p>}
    {step.connection?.help && step.state !== 'done' && <p className="setup-help">{step.connection.help}</p>}
    {step.state !== 'done' && <>
      {step.input && inputs && <StepInput step={step} disabled={step.state === 'blocked'} inputs={inputs} />}
      <div className="button-row">
        {step.connection?.link && <a className="text-button setup-link" href={step.connection.link} target="_blank" rel="noreferrer" aria-label={`Create a token for ${step.title}`}>Create a token ↗</a>}
        {step.tab && <button type="button" className={step.input && inputs ? 'text-button' : step === next ? 'primary' : 'ghost'} disabled={step.state === 'blocked'} onClick={() => onOpenTab(step.tab!, step.section)}>Settings</button>}
        {step.action === 'fetch' && <button type="button" className={step === next ? 'primary' : 'ghost'} disabled={step.state === 'blocked' || busy} onClick={onFetch}>{busy ? 'Fetching…' : 'Fetch now'}</button>}
      </div>
    </>}
  </li>
  return <Modal title="Get started" form={false} eyebrow={`SETUP · ${doneCount} OF ${required.length} REQUIRED STEPS DONE`} onClose={onClose}>
    <div className="setup-guide">
      {problem && <Notice tone="error" className="setup-problem"><strong>Could not fetch from Azure DevOps.</strong> {problem.kind === 'auth' ? 'Your token is missing, wrong or expired: create a new one and Save PAT below, then Fetch now.' : problem.kind === 'network' ? 'Azure DevOps could not be reached: check your network or VPN, then Fetch now.' : 'Check the steps below, then Fetch now.'} <Info label="Details">{problem.message}</Info></Notice>}
      {!problem && <p className="muted">{doneCount === required.length ? 'You are set up.' : 'Enter the token of each connection, then Fetch now. ⓘ explains each step.'}</p>}
      <ol className="setup-steps">{steps.map((step, index) => card(step, index))}</ol>
      {onEditList && <div className="button-row"><button type="button" className="text-button" onClick={onEditList}>Edit the connections and their instructions →</button></div>}
      <div className="modal-actions"><button type="button" className="ghost" onClick={onDismiss}>Don’t show again automatically</button><button type="button" className="primary" onClick={onClose}>Close</button></div>
    </div>
  </Modal>
}
