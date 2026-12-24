import { useState } from 'react'
import { contributeOf, placementOf, placePage, type MenuLayout } from '../menuLayout'
import { ContributorsField, PageOwnersFields, contributeFrom, ownerProblem, ownersChoiceOf, ownersFromChoice, type ContributeChoice, type OwnersChoice } from './PageDialogs'
import { Modal, Notice, WriteBlocked } from './ui'

// PGR-05 (product owner, 18 Dec 2026: "this setting to be part of the page setting … not into people and access … employee
// B as a co-owner with me … can set up all these access and rights without going into the admin"): the page's ⋯ → Page
// rights… — its owner, co-owners and who contributes, changed by its owners (and the Tool Owner) on the page itself; saved
// to the page's place in menu-layout.json for everyone (the same field Admin → Pages & reports edits).
export function PageRightsDialog({ layout, page, reason, onCancel, onSave }: { layout: MenuLayout; page: { id: string; name: string }; reason: string; onCancel: () => void; onSave: (next: MenuLayout, what: string) => Promise<void> }) {
  const placement = placementOf(layout, page.id)
  return <RightsDialog name={page.name} owners={placement.owners} reason={reason} where="menu-layout.json"
    contribute={{ mode: contributeOf(placement), people: placement.contributors ?? [], shared: placement.sharedRows === true }}
    help="They change every row, set up the columns, the insights and the tabs, and set these rights." onCancel={onCancel}
    onSave={async ({ owners, contribute }) => {
      const choice = contributeFrom(contribute!)
      await onSave(placePage(layout, page.id, { owners, contribute: choice.contribute, contributors: choice.contributors, sharedRows: contribute!.shared && choice.contribute !== 'owners' ? true : undefined }), `Page rights · ${page.name}`)
    }} />
}

// PGR-11: the one pop-up "Who changes {page}" of an added page (above) and of a page of the shared records (Risks,
// Improvements, AI Initiatives; REC-31): the Owner and the Co-owners (PageOwnersFields, PGR-10), then who contributes. A
// records page has the Tool Owner as its owner (fixedOwner) and everyone who sees it contributes (contribute absent).
export interface RightsValue { owners: string[]; contribute?: ContributeChoice & { shared: boolean } }
export function RightsDialog({ name, owners: saved, fixedOwner, contribute: savedContribute, reason, help, where, onCancel, onSave }: { name: string; owners: string[]; fixedOwner?: string; contribute?: ContributeChoice & { shared: boolean }; reason: string; help: string; where: string; onCancel: () => void; onSave: (value: RightsValue) => Promise<void> }) {
  const [owners, setOwners] = useState<OwnersChoice>(() => fixedOwner != null ? { owner: '', coOwners: saved } : ownersChoiceOf(saved))
  const [contribute, setContribute] = useState<ContributeChoice | null>(savedContribute ? { mode: savedContribute.mode, people: savedContribute.people } : null)
  const [shared, setShared] = useState(savedContribute?.shared === true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const next = ownersFromChoice(owners)
  const contributeChanged = Boolean(savedContribute && contribute) && (shared !== savedContribute!.shared || contribute!.mode !== savedContribute!.mode || (contribute!.mode === 'named' && contribute!.people.join() !== savedContribute!.people.join()))
  const changed = next.join() !== saved.join() || contributeChanged
  const why = reason || (changed ? '' : 'Nothing is changed yet.') || (contribute?.mode === 'named' && !contribute.people.length ? 'Name at least one contributor, or choose another option.' : '')
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (why || busy) return
    const problem = ownerProblem(owners)
    if (problem) { setError(problem); return }
    if (fixedOwner == null && !next.length) { setError('Keep an owner: without one, only the Tool Owner could change this page.'); return }
    setBusy(true); setError('')
    try { await onSave({ owners: next, ...(contribute ? { contribute: { ...contribute, shared } } : {}) }) }
    catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); setBusy(false) }
  }
  return <Modal eyebrow={`PAGE RIGHTS · ${name.toUpperCase()}`} title={`Who changes ${name}`} onClose={() => { if (!busy) onCancel() }}>
    <form className="pgb-form" onSubmit={(event) => void submit(event)}>
      <PageOwnersFields value={owners} onChange={setOwners} fixedOwner={fixedOwner} help={help} />
      {contribute
        ? <>
          <ContributorsField value={contribute} onChange={setContribute} />
          {/* PGR-07: off by default — a contributor changes only the rows they added. */}
          {contribute.mode !== 'owners' && <label className="check"><input type="checkbox" checked={shared} onChange={(event) => setShared(event.target.checked)} />Contributors can change every row<small className="muted">Off: each contributor changes only the rows they added.</small></label>}
        </>
        : <p className="pgb-contribute"><span className="field-label">Who contributes</span> Everyone who sees {name}: they record entries and change the ones they recorded.</p>}
      <p className="muted">Everyone who sees the page views all its {contribute ? 'rows' : 'entries'}. Saved for everyone at once ({where}).</p>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions"><WriteBlocked reason={why} /><button type="button" className="ghost" disabled={busy} onClick={onCancel}>Cancel</button><button className="primary" disabled={Boolean(why) || busy}>{busy ? 'Saving to Git…' : 'Save to Git'}</button></div>
    </form>
  </Modal>
}
