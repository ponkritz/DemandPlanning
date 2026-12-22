import { useState } from 'react'
import { OwnersField } from './PageDialogs'
import { Modal, Notice, WriteBlocked } from './ui'
import { recordJob } from '../backgroundJobs'
import { outcomeText } from '../gitSaveQueue'

// PGB-43: ⋯ → Co-owners… of a built-in page that takes tabs (Team Capacity) — the Tool Owner names the people who add and
// change its tabs (the co-owners field of Pages & menu, PGB-08). Saved to Git at once in builtin-page-tabs.json, the
// result in Background jobs. A new tab's page gets these co-owners (PGB-34). REC-29: also the co-owners of a records page
// (help: what they may do there).
export function BuiltinOwnersDialog({ name, owners, reason, where, onSave, onClose, help }: { name: string; owners: string[]; reason: string; where: string; help?: string; onSave: (owners: string[]) => Promise<{ merged: boolean; unchanged: boolean; keptNewer: boolean }>; onClose: () => void }) {
  const [value, setValue] = useState(owners)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (reason || busy) return
    setBusy(true); setError('')
    try {
      const saved = await onSave(value)
      recordJob(`pages:${name}`, `Co-owners · ${name}`, { text: `${outcomeText(saved)} ${where}` })
      onClose()
    } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); setBusy(false) }
  }
  return <Modal eyebrow={`PAGES & MENU · ${name.toUpperCase()}`} title={`Co-owners of ${name}`} onClose={() => { if (!busy) onClose() }}>
    <form onSubmit={(event) => void submit(event)} className="pgb-form">
      <OwnersField label="Co-owners" value={value} onChange={setValue} disabled={reason} help={help ?? `They add, rename, reorder and remove the tabs of ${name} and set up the tabs' pages, as the Tool Owner does. ${name} itself does not change.`} />
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions">{reason && <WriteBlocked reason={reason} />}<button type="button" className="ghost" disabled={busy} onClick={onClose}>Cancel</button><button className="primary" disabled={busy || Boolean(reason)}>{busy ? 'Saving to Git…' : 'Save to Git'}</button></div>
    </form>
  </Modal>
}
