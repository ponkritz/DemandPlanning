import { useState } from 'react'
import type { ServerPlace } from '../serverEdit'
import { Modal, Notice, RequiredLegend, RequiredMark } from './ui'

// CON-257: Edit server (My settings → Connections) — the address of one server, changed once for every connection
// on it. The PAT is asked for again: the one of the old address is never sent to a new one.
export function EditServerDialog({ label, place, uses, shared, onSave, onClose }: { label: string; place: ServerPlace; uses: string[]; shared: boolean; onSave: (to: ServerPlace, pat: string) => void; onClose: () => void }) {
  const [serverUrl, setServerUrl] = useState(place.serverUrl)
  const [organization, setOrganization] = useState(place.organization)
  const [pat, setPat] = useState('')
  const [error, setError] = useState('')
  const changed = serverUrl.trim() !== place.serverUrl || organization.trim() !== place.organization
  return <Modal eyebrow="AZURE DEVOPS · CONNECTIONS" title={`Edit ${label}`} onClose={onClose}><form className="connection-editor" onSubmit={(event) => {
    event.preventDefault()
    try { onSave({ serverUrl: serverUrl.trim(), organization: organization.trim() }, pat) } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)) }
  }}>
    <RequiredLegend />
    <label>Server URL (on-prem only)<input type="url" value={serverUrl} onChange={(event) => setServerUrl(event.target.value)} /><small>Leave empty for Azure DevOps Services (cloud).</small></label>
    <label><span className="field-label">Organization / collection<RequiredMark /></span><input required value={organization} onChange={(event) => setOrganization(event.target.value)} /></label>
    <label><span className="field-label">PAT for the new address<RequiredMark /></span><input type="password" autoComplete="off" required value={pat} onChange={(event) => setPat(event.target.value)} /><small>Stays in this browser or desktop app. The PAT of the old address is not used for the new one.</small></label>
    <p><strong>What will happen</strong></p>
    <ul>
      <li>{uses.length ? `Changed here: ${uses.join(', ')}. Each keeps its project, query and data and is fetched again.` : 'No connection uses this server yet.'}</li>
      {shared && <li>The stream mapping is saved to Git: everyone gets the new address at their next start and enters their own PAT for it.</li>}
      <li>The old address and its PAT are removed from this computer.</li>
      <li>Table (Query) pages keep their own server address: change it on each page.</li>
    </ul>
    {error && <Notice tone="error">{error}</Notice>}
    {!changed && <p className="muted">Change the Server URL or the Organization / collection to save.</p>}
    <div className="modal-actions"><button type="button" className="ghost" onClick={onClose}>Cancel</button><button className="primary" disabled={!changed}>Save server</button></div>
  </form></Modal>
}
