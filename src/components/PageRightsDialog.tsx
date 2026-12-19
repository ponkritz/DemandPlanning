import { useState } from 'react'
import { contributeOf, placementOf, placePage, type MenuLayout } from '../menuLayout'
import { ContributorsField, OwnersField, contributeFrom, type ContributeChoice } from './PageDialogs'
import { Modal, Notice, WriteBlocked } from './ui'

// PGR-05 (product owner, 18 Dec 2026: "this setting to be part of the page setting … not into people and access … employee
// B as a co-owner with me … can set up all these access and rights without going into the admin"): the page's ⋯ → Page
// rights… — its co-owners and who contributes, changed by its owners (and the Tool Owner) on the page itself; saved to the
// page's place in menu-layout.json for everyone (the same field Admin → Pages & reports edits).
export function PageRightsDialog({ layout, page, reason, onCancel, onSave }: { layout: MenuLayout; page: { id: string; name: string }; reason: string; onCancel: () => void; onSave: (next: MenuLayout, what: string) => Promise<void> }) {
  const placement = placementOf(layout, page.id)
  const [owners, setOwners] = useState<string[]>(placement.owners)
  const [contribute, setContribute] = useState<ContributeChoice>({ mode: contributeOf(placement), people: placement.contributors ?? [] })
  const [shared, setShared] = useState(placement.sharedRows === true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const changed = shared !== (placement.sharedRows === true) || owners.join() !== placement.owners.join() || contribute.mode !== contributeOf(placement) || (contribute.mode === 'named' && contribute.people.join() !== (placement.contributors ?? []).join())
  const why = reason || (changed ? '' : 'Nothing is changed yet.') || (contribute.mode === 'named' && !contribute.people.length ? 'Name at least one contributor, or choose another option.' : '')
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (why || busy) return
    if (!owners.length) { setError('Keep at least one owner: without one, only the Tool Owner could change this page.'); return }
    setBusy(true); setError('')
    const choice = contributeFrom(contribute)
    try { await onSave(placePage(layout, page.id, { owners, contribute: choice.contribute, contributors: choice.contributors, sharedRows: shared && choice.contribute !== 'owners' ? true : undefined }), `Page rights · ${page.name}`) }
    catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); setBusy(false) }
  }
  return <Modal eyebrow={`PAGE RIGHTS · ${page.name.toUpperCase()}`} title={`Who changes ${page.name}`} onClose={() => { if (!busy) onCancel() }}>
    <form className="pgb-form" onSubmit={(event) => void submit(event)}>
      <OwnersField label="Owners" value={owners} onChange={setOwners} help="They change every row, set up the columns, the insights and the tabs, and set these rights." />
      <ContributorsField value={contribute} onChange={setContribute} />
      {/* PGR-07: off by default — a contributor changes only the rows they added. */}
      {contribute.mode !== 'owners' && <label className="check"><input type="checkbox" checked={shared} onChange={(event) => setShared(event.target.checked)} />Contributors can change every row<small className="muted">Off: each contributor changes only the rows they added.</small></label>}
      <p className="muted">Everyone who sees the page views all its rows. Saved for everyone at once (menu-layout.json).</p>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions"><WriteBlocked reason={why} /><button type="button" className="ghost" disabled={busy} onClick={onCancel}>Cancel</button><button className="primary" disabled={Boolean(why) || busy}>{busy ? 'Saving to Git…' : 'Save to Git'}</button></div>
    </form>
  </Modal>
}
