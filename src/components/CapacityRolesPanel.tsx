import { defaultCapacityRoles, resourceRoles, type CapacityRoles, type CapacitySettings } from '../capacity'
import { useState } from 'react'
import { Panel, WriteBlocked } from './ui'

// CAP-57: Admin → Capacity & time → Capacity. Which team roles count for capacity; a person whose team Role is
// left out is not counted (their hours are listed apart). App access roles and the People manager tick never decide
// it. Built-in: Lead and Manager are left out. Changed by roles that manage shared settings; audited. PAL-04: each change
// is saved to Git at once (capacity.json, that key) with its change log entry; blocked: why it cannot be saved now.
export function CapacityRolesPanel({ settings, canEdit, blocked = '', onSave }: { settings: CapacitySettings; canEdit: boolean; blocked?: string; onSave: (roles: CapacityRoles, detail: string) => void | Promise<void> }) {
  const current = settings.capacityRoles ?? defaultCapacityRoles
  const [busy, setBusy] = useState(false)
  const save = (next: CapacityRoles) => { setBusy(true); void Promise.resolve(onSave(next, `Counted for capacity: team roles ${resourceRoles.filter((role) => !next.excludedResourceRoles.includes(role)).join(', ') || 'none'}`)).finally(() => setBusy(false)) }
  const toggle = <T extends string>(list: T[], value: T, on: boolean) => on ? list.filter((entry) => entry !== value) : [...list, value]
  return <Panel eyebrow="PEOPLE" title="Capacity roles" info="Ticked team roles count for capacity. A person whose team Role (People & access) is unticked here is not counted: no capacity and none of their hours in any utilization figure; Pulse Check and People & access list them apart. App access roles (Admin, People Manager, …) and the People manager tick never decide capacity. Everyone else who is employed in the month (Time tracking started / Left on) and not removed counts. Locked months keep their figures.">
    <div className="capacity-roles">
      <fieldset disabled={!canEdit || Boolean(blocked) || busy}><legend>Team role (People & access)</legend>
        {resourceRoles.map((role) => <label key={role} className="inline-check"><input type="checkbox" checked={!current.excludedResourceRoles.includes(role)} onChange={(event) => save({ ...current, excludedResourceRoles: toggle(current.excludedResourceRoles, role, event.target.checked) })} /> {role}</label>)}
      </fieldset>
    </div>
    {canEdit && <WriteBlocked reason={blocked} />}
    {canEdit ? <div className="button-row"><button type="button" className="ghost" disabled={Boolean(blocked) || busy} onClick={() => save(defaultCapacityRoles)}>Use built-in roles (Lead and Manager not counted)</button></div> : <p className="muted">Changed by roles that manage shared settings.</p>}
  </Panel>
}
