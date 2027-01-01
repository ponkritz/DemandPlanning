import { activeOnly } from '../activePeople'
import { useContext, useState } from 'react'
import type { AzureWorkItem } from '../domain'
import { emptyEpicSetup, withProductOwner, type ProductOwner } from '../epicSetup'
import { ownerName } from '../epicOwners'
import { ownerEditBlock, ownerRows, type OwnerRow } from '../ownerMapping'
import { recordJob } from '../backgroundJobs'
import { useCan } from '../useCan'
import { OwnerPeopleContext } from '../usePageNames'
import type { EpicSetupStore } from '../useEpicSetup'
import type { GitStorage } from '../useGitStorage'
import { DataTable, type DataColumn } from './DataTable'
import { SearchSelect } from './SearchSelect'
import { Modal, Notice, TablePanel, WriteBlocked } from './ui'

// SET-38 (EPS-11): Admin → PO & Team mapping → Product Owners — every Epic with its Product Owner in one table, Edit per
// row opening a pop-up with the one field, Save to Git (one commit of the Epic setup). Data, file and right:
// epic-setup.json `productOwner`, "Edit the Epic setup" (`setup.epic`); everyone
// else sees the table read only with the reason.
export function ProductOwnersPanel({ epicSetup, git, items }: { epicSetup: EpicSetupStore; git: GitStorage; items: AzureWorkItem[] }) {
  const can = useCan()
  const [editing, setEditing] = useState<OwnerRow | null>(null)
  const rows = ownerRows(items, epicSetup.file)
  const blocked = ownerEditBlock({ connected: git.connected, readOnly: git.readOnly, isSample: git.isSample, canEdit: can('setup.epic'), draft: epicSetup.draft, file: epicSetup.file })
  const columns: DataColumn<OwnerRow>[] = [
    { id: 'epic-id', label: 'Epic ID', value: (row) => row.epicId, align: 'right', groupable: false },
    { id: 'epic', label: 'Epic', value: (row) => row.epic || `Epic #${row.epicId}` },
    { id: 'owner', label: 'Product Owner', value: (row) => ownerName(row.owner), render: (row) => row.owner ? <span title={row.owner.email}>{ownerName(row.owner)}</span> : <span className="muted">None</span> },
    { id: 'actions', label: 'Actions', sortable: false, export: false, render: (row) => <button type="button" className="ghost" aria-label={`Edit the Product Owner of ${row.epic || `Epic #${row.epicId}`}`} disabled={Boolean(blocked)} title={blocked || undefined} onClick={() => setEditing(row)}>Edit</button> },
  ]
  return <TablePanel className="admin-section po-mapping" title="Product Owners" info="One Product Owner per Epic, saved with the Epic setup in Git." count={`${rows.length} of ${rows.length} Epics`}>
    <WriteBlocked reason={blocked} />
    <DataTable id="admin-product-owners" columns={columns} rows={rows} rowKey={(row) => String(row.epicId)} exportName="Product Owners" defaultSort={{ id: 'epic-id', desc: false }} empty="No Epics yet. Fetch the Time Writing connection first." />
    {editing && <OwnerEditor row={editing} blocked={blocked} onClose={() => setEditing(null)} onSave={async (owner) => {
      const file = epicSetup.file ?? emptyEpicSetup()
      await epicSetup.save(withProductOwner(file, editing.epicId, editing.epic, owner), `Product Owner of Epic #${editing.epicId}: ${owner ? owner.name : 'none'}`)
      recordJob(`product-owner:${editing.epicId}`, `Product Owner · Epic #${editing.epicId}`, { text: `Saved to Git: ${owner ? owner.name : 'No Product Owner'} for ${editing.epic || `Epic #${editing.epicId}`}.` })
      setEditing(null)
    }} />}
  </TablePanel>
}

function OwnerEditor({ row, blocked, onSave, onClose }: { row: OwnerRow; blocked: string; onSave: (owner: ProductOwner | undefined) => Promise<void>; onClose: () => void }) {
  const people = activeOnly(useContext(OwnerPeopleContext), (person) => person.email === row.owner?.email).filter((person) => person.email)
  const [email, setEmail] = useState(row.owner?.email ?? '')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const options = [{ value: '', label: 'No Product Owner' }, ...people.map((person) => ({ value: person.email!, label: person.name, hint: person.email })), ...(row.owner && !people.some((person) => person.email === row.owner!.email) ? [{ value: row.owner.email, label: row.owner.name, hint: `${row.owner.email} — not in Azure DevOps` }] : [])]
  const why = blocked || (busy ? 'Saving to Git…' : email === (row.owner?.email ?? '') ? 'Nothing changed yet.' : '')
  async function save() {
    if (why) return
    setBusy(true); setFailure('')
    const person = options.find((option) => option.value === email)
    try { await onSave(email ? { email, name: person?.label ?? email } : undefined) } catch (error) { setFailure(error instanceof Error ? error.message : String(error)); setBusy(false) }
  }
  return <Modal eyebrow="SETTINGS · PRODUCT OWNERS" title={`Product Owner of ${row.epic || `Epic #${row.epicId}`}`} onClose={() => { if (!busy) onClose() }}>
    <label className="po-owner-field">Product Owner<SearchSelect label="Product Owner" value={email} options={options} placeholder="No Product Owner" empty="No one matches" onChange={(value) => { setEmail(value); setFailure('') }} /></label>
    <small>Epic #{row.epicId}. One person, from People (Azure DevOps team members and assignees).</small>
    {failure && <Notice tone="error">Not saved: {failure} Reload and try again.</Notice>}
    <div className="modal-actions"><WriteBlocked reason={why} /><button type="button" className="ghost" disabled={busy} onClick={onClose}>Cancel</button><button type="button" className="primary" disabled={Boolean(why)} onClick={() => void save()}>Save to Git</button></div>
  </Modal>
}
