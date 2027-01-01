import { useState } from 'react'
import type { LinkPage } from '../broadcasts'
import type { Role } from '../access'
import { rolePages } from '../homeCards'
import { maxCards, maxRolePins, roleHomeKey, roleOrder, withRoleHome, type RoleHomeEntry } from '../roleHome'
import { viewMetaKey } from '../personalViews'
import { recordJob } from '../backgroundJobs'
import type { PersonalViewsStore } from '../usePersonalViews'
import { PageOrder, sameOrder as same, sizeOf } from './PageOrder'
import { Modal, Notice, Panel, SaveQueueStatus, SettingsSummary, WriteBlocked } from './ui'

// NAV-109, NAV-110: Admin → Pages & reports → Home & pins per role — per access role the pages of the Home cards (in order:
// large, medium, small) and the pages pinned in the menu of everyone who has not changed their own. A summary with Edit…
// per role (UI-STANDARDS §3). opens: whether the role's rights allow a page.
export interface RoleHomeEnv { pages: LinkPage[]; opens: (role: Role, key: string) => boolean }

export function RoleHomePanel({ env, views, blocked, by }: { env: RoleHomeEnv; views: PersonalViewsStore; blocked: string; by: string }) {
  const [editing, setEditing] = useState<Role | null>(null)
  const nameOf = (key: string) => env.pages.find((entry) => entry.key === key)?.label ?? `${key} (no longer in the app)`
  const list = (keys: readonly string[]) => keys.map(nameOf).join(', ')
  return <Panel className="admin-section" eyebrow="SHARED" title="Home & pins per role" info="What each role sees first. A person’s own pins come before these: the large card stays with the role, their pins fill the others. A page the role may not open gets no card.">
    <SettingsSummary rows={[...roleOrder].map((role) => {
      const set = views.roleHome[role]
      return [role, <span key={role} className="role-home-row"><span><strong>Home:</strong> {set?.cards.length ? list(set.cards) : `${list(rolePages[role])} (built in)`}</span><span><strong>Pinned:</strong> {set?.pinned.length ? list(set.pinned) : 'none'}</span></span>,
        <button key="edit" type="button" className="ghost" aria-label={`Edit ${role}`} disabled={Boolean(blocked)} onClick={() => setEditing(role)}>Edit…</button>]
    })} />
    <WriteBlocked reason={blocked} />
    <SaveQueueStatus state={views.defaultsQueue} onRetry={() => void views.retryDefaults()} />
    {editing && <EditRoleHome key={editing} role={editing} env={env} entry={views.roleHome[editing]} nameOf={nameOf} onClose={() => setEditing(null)} onSave={async (entry) => {
      const meta = { by, at: new Date().toISOString() }
      const saved = await views.saveDefaults((current) => ({ [roleHomeKey]: withRoleHome(current, editing, entry), [viewMetaKey(roleHomeKey)]: meta }), `Home and pins of ${editing}`)
      recordJob('role-home', `Save to Git · Home and pins of ${editing}`, { text: saved.merged ? 'Saved, merged with a change by someone else.' : 'Saved for everyone with this role.' })
      setEditing(null)
    }} />}
  </Panel>
}

function EditRoleHome({ role, env, entry, nameOf, onClose, onSave }: { role: Role; env: RoleHomeEnv; entry?: RoleHomeEntry; nameOf: (key: string) => string; onClose: () => void; onSave: (entry: RoleHomeEntry) => Promise<void> }) {
  const builtIn: string[] = rolePages[role], start = entry?.cards.length ? entry.cards : builtIn
  const [cards, setCards] = useState<string[]>(start)
  const [pinned, setPinned] = useState<string[]>(entry?.pinned ?? [])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const why = same(cards, start) && same(pinned, entry?.pinned ?? []) ? 'Nothing is changed yet.' : ''
  const opens = (key: string) => env.opens(role, key)
  // The built-in order is kept as nothing, so a later version of it applies.
  const save = () => { setBusy(true); setError(''); onSave({ cards: same(cards, builtIn) ? [] : cards, pinned }).catch((failure: unknown) => { setError(`Not saved: ${failure instanceof Error ? failure.message : String(failure)}`); setBusy(false) }) }
  return <Modal eyebrow="HOME & PINS PER ROLE" title={role} onClose={onClose}>
    <form onSubmit={(event) => { event.preventDefault(); if (!why && !busy) save() }}>
      <PageOrder title="Home cards" one="card" tag={sizeOf} max={maxCards} value={cards} onChange={setCards} pages={env.pages} nameOf={nameOf} opens={opens} help="PI Review and My PI Review show only while a PI review is near." action={!same(cards, builtIn) && <button type="button" className="text-button" onClick={() => setCards(builtIn)}>Use the built-in cards</button>} />
      <PageOrder title="Pinned in the menu" one="pin" max={maxRolePins} value={pinned} onChange={setPinned} pages={env.pages.filter((page) => page.key !== 'admin')} nameOf={nameOf} opens={opens} help="For everyone with this role who has not changed their own menu." />
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions"><WriteBlocked reason={why} /><button type="button" className="ghost" disabled={busy} onClick={onClose}>Cancel</button><button className="primary" disabled={Boolean(why) || busy}>{busy ? 'Saving to Git…' : 'Save to Git'}</button></div>
    </form>
  </Modal>
}
