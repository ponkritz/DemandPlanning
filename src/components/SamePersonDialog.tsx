import { useState } from 'react'
import { Modal, RequiredLegend, RequiredMark, WriteBlocked } from './ui'
import { formatDate } from '../format'
import type { ResourceProfile } from '../capacity'

// CAP-70 (KB-236): "Same person as…" — the profile saved under a name no Azure DevOps name finds is linked to the person's
// Azure DevOps name, chosen from the people counted from the default (no Time tracking started of their own). Used on
// Team Capacity and in Admin → People & access → People (the drawer of a person "Not in Azure DevOps"). Nothing is
// pre-selected (UI-STANDARDS §12): the person chooses who it is.
export interface SamePersonTarget { name: string; profile?: ResourceProfile }

const fieldsOf = (profile: ResourceProfile | undefined) => [profile?.region && `region ${profile.region}`, profile?.role && `role ${profile.role}`,
  profile?.reportsTo && `reports to ${profile.reportsTo}`, profile?.peopleManager && 'people manager'].filter(Boolean) as string[]

export function SamePersonDialog({ from, profile, targets, blocked, eyebrow, onClose, onLink }: { from: string; profile: ResourceProfile; targets: SamePersonTarget[]; blocked: string; eyebrow: string; onClose: () => void; onLink: (to: string) => void }) {
  const [to, setTo] = useState('')
  const target = targets.find((entry) => entry.name === to)
  const kept = fieldsOf(target?.profile)
  const dates = [profile.joinedOn && `Time tracking started ${formatDate(profile.joinedOn)}`, profile.leftOn && `Left on ${formatDate(profile.leftOn)}`].filter(Boolean).join(', ')
  const why = blocked || (!targets.length ? 'No one shown is counted from the default, so there is no one to link to.' : !to ? 'Choose the Azure DevOps name first.' : '')
  return <Modal eyebrow={eyebrow} title={`Same person as… ${from}`} onClose={onClose}>
    <form onSubmit={(event) => { event.preventDefault(); if (!why) onLink(to) }}>
      <RequiredLegend />
      <p>The dates saved for <strong>{from}</strong> ({dates || 'no dates'}) match no name in the Azure DevOps data. If this is someone Azure DevOps lists under another name, choose that name: the profile moves to it with all its fields, and the capacity is counted from its dates.</p>
      <label><span className="field-label">Azure DevOps name<RequiredMark /></span><select aria-label="Azure DevOps name" required value={to} onChange={(event) => setTo(event.target.value)}>
        <option value="">Choose…</option>
        {targets.map((entry) => <option key={entry.name} value={entry.name}>{entry.name}</option>)}
      </select><small>The people counted from the default Time tracking started (no date of their own).</small></label>
      {target && kept.length > 0 && <p className="muted">{to} already has {kept.join(', ')}: these are kept, and the dates of {from} are taken.</p>}
      <div className="modal-actions">
        <WriteBlocked reason={why} />
        <button type="button" className="ghost" onClick={onClose}>Cancel</button>
        <button className="primary" disabled={Boolean(why)}>{to ? `Link to ${to}` : 'Link'}</button>
      </div>
    </form>
  </Modal>
}
