import { useState } from 'react'
import { PageNameField } from '../components/PageDialogs'
import { usePageNameClash } from '../usePageNames'
import { Modal, Notice, RequiredLegend } from '../components/ui'
import { onDemandPath, type OnDemandPage as PageFile } from '../onDemand'
import { eyebrowOf } from './OnDemandShared'

// The pop-ups for an On-Demand page itself: convert its type, name it, remove it.

// OND-32: converting a page to row files asks first in a pop-up naming its rows and what changes.
export function ConvertDialog({ page, file = onDemandPath(page.id), onCancel, onConvert }: { page: PageFile; file?: string; onCancel: () => void; onConvert: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const convert = async () => { setBusy(true); setError(''); try { await onConvert() } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); setBusy(false) } }
  const count = `${page.rows.length} row${page.rows.length === 1 ? '' : 's'}`
  return <Modal eyebrow={eyebrowOf(page)} title="Convert to row files" onClose={() => { if (!busy) onCancel() }}>
    <form onSubmit={(event) => { event.preventDefault(); void convert() }}>
      <p>Convert <strong>{page.name}</strong> with its <strong>{count}</strong> from the single file {file} to one file per row in {file.replace(/\.json$/, '')}/, as one commit? Keys, IDs, values, History, columns and charts stay as they are; rows without a key or ID get one now, as their next save would.</p>
      <p>Afterwards two people can add and edit rows at the same time, and Edit takes the row’s lock. <strong>App versions before 10.0 cannot open the page any more</strong> (they say the file is not an On-Demand page): update every app first. This cannot be undone in the app.</p>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions"><button type="button" className="ghost" disabled={busy} onClick={onCancel}>Cancel</button><button className="primary" disabled={busy}>{busy ? 'Converting…' : `Convert ${count}`}</button></div>
    </form>
  </Modal>
}
// OND-10: add a page (name and description; created in Git at once) or rename one (saved to Git at once, OND-28).
// PGB-16: the name must not be another page's in the menu (except: this page's key, 'ondemand:<id>').
export function PageNameDialog({ title, action, name = '', description = '', note, except = '', onCancel, onSave }: { title: string; action: string; name?: string; description?: string; note?: string; except?: string; onCancel: () => void; onSave: (name: string, description: string) => void | Promise<void> }) {
  const [value, setValue] = useState(name)
  const [text, setText] = useState(description)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const clash = usePageNameClash(value, except)
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!value.trim()) { setError('Give the page a name.'); return }
    if (clash) return
    setBusy(true); setError('')
    try { await onSave(value, text) } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); setBusy(false) }
  }
  return <Modal eyebrow="ON-DEMAND · PAGES" title={title} onClose={() => { if (!busy) onCancel() }}>
    <form onSubmit={(event) => void submit(event)}>
      <RequiredLegend />
      <PageNameField value={value} clash={clash} onChange={(next) => { setValue(next); setError('') }} />
      <label>Description<input maxLength={300} value={text} onChange={(event) => setText(event.target.value)} /><small>Shown under the page name, e.g. “Cost of Non-Quality”.</small></label>
      {note && <p className="muted">{note}</p>}
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions"><button type="button" className="ghost" disabled={busy} onClick={onCancel}>Cancel</button><button className="primary" disabled={busy || Boolean(clash)}>{busy ? 'Saving to Git…' : action}</button></div>
    </form>
  </Modal>
}
// OND-10, PGB-20: deleting a page (the Tool Owner) asks first, naming how many rows and columns go with it.
export function RemovePageDialog({ page, inGit, path = onDemandPath(page.id), onCancel, onRemove }: { page: PageFile; inGit: boolean; path?: string; onCancel: () => void; onRemove: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const remove = async () => { setBusy(true); setError(''); try { await onRemove() } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); setBusy(false) } }
  return <Modal eyebrow={eyebrowOf(page)} title="Delete the page" onClose={() => { if (!busy) onCancel() }}>
    <form onSubmit={(event) => { event.preventDefault(); void remove() }}>
      <p>Delete <strong>{page.name}</strong> with its {page.rows.length} row{page.rows.length === 1 ? '' : 's'} and {page.columns.length} column{page.columns.length === 1 ? '' : 's'}, for everyone?{inGit ? page.storage === 'rows' ? <> Its folder {path} (every row file) is deleted from Git in one commit; its history stays in GitHub.</> : <> Its file {path} is deleted from Git; its history stays in GitHub.</> : ' It is not in Git yet.'} To take it out of the menu and keep its data, hide it instead.</p>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions"><button type="button" className="ghost" disabled={busy} onClick={onCancel}>Cancel</button><button className="danger-button" disabled={busy}>{busy ? 'Deleting…' : `Delete page and ${page.rows.length} row${page.rows.length === 1 ? '' : 's'}`}</button></div>
    </form>
  </Modal>
}
