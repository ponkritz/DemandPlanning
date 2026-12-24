import { useEffect, useRef, useState } from 'react'
import { useUnsavedEdit } from '../pageEdits'
import type { DataColumn } from '../components/DataTable'
import { Drawer, EmptyState, Modal, Notice, Pill, RequiredLegend, RequiredMark, WriteBlocked } from '../components/ui'
import { formatDateTime, formatInteger } from '../format'
import { cellProblem, cellText, currencyCodes, defaultCurrency, displayText, maxLog, maxLongValue, moneyOf, pageLookups, rowError, rowId, valuesOf, type OnDemandColumn, type OnDemandPage as PageFile, type OnDemandRow, type OnDemandValue } from '../onDemand'
import { countdown, draftRestore, editPhase, shouldRenew, type RowDraft, type RowLock } from '../rowLocks'
import { bulkColumns, bulkError } from '../bulkEdit'
import { ChangeHistory, type ChangeHistoryItem } from '../components/ChangeHistory'
import { formulaCell, formulaContext, formulaFromStored, formulaResultType, formulaSortValue, formulaText, localToday, resultTypeLabel, type Evaluated, type FormulaContext } from '../onDemandFormula'
import { eyebrowOf, rowLabel, sameCells } from './OnDemandShared'

// The drawer of one row of an On-Demand page (OND-03…OND-07): its fields, lock, history, and the pop-ups to edit several
// rows, remove a row or release a lock.

// OND-35: who is editing a row — the badge in the table's ID cell (the full text as its tooltip and accessible name).
export function LockBadge({ lock }: { lock: RowLock }) {
  const text = `Being edited by ${lock.name} since ${formatDateTime(lock.at)}`
  return <span className="od-lock" title={text} aria-label={text}><Pill tone="warning">✎ {lock.name.split('@')[0]}</Pill></span>
}
export const lockedText = (lock: RowLock, title: string, minutes: number) => `${lock.name} is editing ${title} since ${formatDateTime(lock.at)}. You can view it; Edit is free again when they save or cancel, or ${minutes} minute${minutes === 1 ? '' : 's'} after their last activity.`
// OND-35…OND-38: the lock of the row open in the drawer (row-file pages only): someone else's (holder), taking,
// renewing and releasing this window's, an owner's release of a stuck lock, and the row's draft in this browser.
interface DrawerLocking {
  holder: RowLock | null; canRelease: boolean; timeoutMs: number
  take: () => Promise<{ ok: true; row?: OnDemandRow } | { ok: false; holder: RowLock | null }>
  renew: () => Promise<boolean>; release: () => Promise<void>; releaseOther: () => Promise<void>
  findDraft: () => RowDraft | null; keepDraft: (cells: RowDraft['cells'], base: RowDraft['base']) => void; dropDraft: () => void
}
// OND-27: one row in a drawer from the right (UI-STANDARDS: Drawer, a deliberate addition). View: the row's ID, key,
// who added it and when and its last change, every column's value with the column's description, and its History,
// newest first; ‹ › move to the previous / next row in the table's order. Edit (with the right to edit rows, PGB-09/10;
// disabled with the reason otherwise, CON-102) turns the values into the fields of OND-04 in place; Save to Git saves the
// row at once (OND-28) and shows it saved, with its ID; a failed save keeps the edit with the error and Retry. Closing
// or moving to another row with unsaved edits asks first. ＋ Add row opens it empty, for editing.
// OND-35…OND-38 (a row-file page): Edit first takes the row's lock — when someone else holds it, the drawer says who and
// since when and Edit stays disabled (a Tool Owner or page co-owner may Release lock); while editing, input keeps the
// lock (renewed every 2 minutes when there was input), a warning comes 2 minutes before the timeout (Keep editing),
// and at the timeout the edit closes, its unsaved values kept as a draft in this browser for one day and the lock
// released; the next Edit of the row offers the draft back, saying what changed in Git meanwhile.
export function RowDrawer({ page, row, isNew, startEditing, canEdit, editReason, queueFailed, position, onStep, onSave, onRetryQueue, onHide, onRemove, onClose, locking }: { page: PageFile; row: OnDemandRow; isNew: boolean; startEditing: boolean; canEdit: boolean; editReason: string; queueFailed: boolean; position: { at: number; of: number } | null; onStep: (by: number) => void; onSave: (row: OnDemandRow, isNew: boolean) => Promise<unknown>; onRetryQueue: () => Promise<void>; onHide: (hide: boolean) => Promise<unknown>; onRemove?: () => void; onClose: () => void; locking?: DrawerLocking }) {
  // The form follows the row shown: moving to another row starts again from its values.
  const [form, setForm] = useState({ id: row.id, editing: !locking && canEdit && (isNew || startEditing), cells: row.cells })
  if (form.id !== row.id) setForm({ id: row.id, editing: !locking && canEdit && startEditing, cells: row.cells })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [asking, setAsking] = useState<(() => void) | null>(null)
  const [note, setNote] = useState<{ row: string; kind: 'timeout' | 'lost'; kept: boolean } | null>(null)
  const [offer, setOffer] = useState<RowDraft | null>(null)
  const [warning, setWarning] = useState<number | null>(null)
  const [releasing, setReleasing] = useState(false)
  // A restored draft puts new values into the fields: they start afresh (a Currency field keeps its own state).
  const [restored, setRestored] = useState(0)
  const bodyStart = useRef<HTMLDivElement>(null)
  // OND-149: a Formula column is computed from the row's values — while editing, from the values in the fields.
  const computed = (column: OnDemandColumn, cells: OnDemandRow['cells']) => formulaCell(column, { cells }, formulaContext(page.columns, localToday(), page[pageLookups]))
  const editing = form.editing && canEdit
  const dirty = editing && !sameCells(page.columns, form.cells, isNew ? {} : row.cells)
  // GIT-18: a row being edited is dropped by Load the newer data, which asks first.
  useUnsavedEdit(dirty ? `the ${isNew ? 'new row' : `row ${rowId(page, row) || row.key || ''}`} you are editing in ${page.name}` : false)
  const title = isNew ? 'New row' : rowId(page, row) || row.key || 'Row'
  const holder = editing ? null : locking?.holder ?? null
  const minutes = Math.round((locking?.timeoutMs ?? 0) / 60_000)
  const reason = editReason || (holder ? lockedText(holder, title, minutes) : '')
  const guard = (action: () => void) => { if (busy) return; if (dirty) setAsking(() => action); else action() }
  const set = (id: string, value: OnDemandValue) => { setForm({ ...form, cells: { ...form.cells, [id]: value } }); setError('') }
  // OND-35: the time of the last input in the drawer and of the lock's last renewal (this window's edit only).
  const activity = useRef(0), renewed = useRef(0)
  async function startEdit() {
    setError(''); setNote(null)
    if (!locking) { setForm({ ...form, editing: true, cells: row.cells }); return }
    setBusy(true)
    try {
      const result = await locking.take()
      if (!result.ok) { setError(result.holder ? lockedText(result.holder, title, minutes) : `Someone else is editing ${title}. You can view it.`); return }
      activity.current = renewed.current = Date.now()
      setForm({ id: row.id, editing: true, cells: result.row?.cells ?? row.cells })
      setOffer(locking.findDraft())
    } catch (failure) { setError(`Edit could not take the row’s lock: ${failure instanceof Error ? failure.message : String(failure)}`) }
    finally { setBusy(false) }
  }
  // Edit in the table opens the drawer for editing: on a row-file page that takes the lock first.
  const opened = useRef('')
  useEffect(() => {
    if (opened.current === row.id) return
    opened.current = row.id
    if (locking && startEditing && canEdit && !locking.holder) void Promise.resolve().then(startEdit)
  })
  const cancel = () => { if (isNew) onClose(); else { setForm({ ...form, editing: false, cells: row.cells }); setError(''); setOffer(null); setWarning(null) } }
  // OND-36, OND-37: the edit holding the lock — input keeps it; a warning before the timeout; at the timeout (or when the
  // lock was released by an owner or taken over) the edit closes and the unsaved values are kept as a draft.
  const latest = useRef({ dirty, cells: form.cells, base: row.cells, locking })
  useEffect(() => { latest.current = { dirty, cells: form.cells, base: row.cells, locking } })
  const lockedEdit = Boolean(locking) && editing
  const timeoutMs = locking?.timeoutMs ?? 0
  useEffect(() => {
    if (!lockedEdit) return
    const release = latest.current.locking?.release
    const panel = bodyStart.current?.closest<HTMLElement>('.drawer')
    const mark = () => { activity.current = Date.now(); setWarning(null) }
    const stop = (kind: 'timeout' | 'lost') => {
      const { dirty: changed, cells, base, locking: current } = latest.current
      if (changed) current?.keepDraft(cells, base)
      setForm((value) => ({ ...value, editing: false, cells: base }))
      setWarning(null); setOffer(null); setAsking(null)
      setNote({ row: row.id, kind, kept: changed })
    }
    const timer = window.setInterval(() => {
      const now = Date.now(), state = editPhase(activity.current, now, timeoutMs)
      if (state.phase === 'expired') { stop('timeout'); return }
      setWarning(state.phase === 'warning' ? state.left : null)
      if (shouldRenew(renewed.current, activity.current, now)) { renewed.current = now; void latest.current.locking?.renew().then((ok) => { if (!ok) stop('lost') }, () => undefined) }
    }, 1000)
    for (const type of ['input', 'keydown', 'pointerdown']) panel?.addEventListener(type, mark)
    return () => {
      window.clearInterval(timer)
      for (const type of ['input', 'keydown', 'pointerdown']) panel?.removeEventListener(type, mark)
      // Save, Cancel, the timeout, another row or closing the drawer: the lock is released.
      void release?.()
    }
  }, [lockedEdit, row.id, timeoutMs])
  async function save(retryQueue = false) {
    const problem = rowError(page.columns, form.cells)
    if (problem) { setError(problem); return }
    if (!isNew && sameCells(page.columns, form.cells, row.cells) && !retryQueue) { setForm({ ...form, editing: false }); return }
    setBusy(true); setError('')
    try {
      if (retryQueue) await onRetryQueue()
      else await onSave({ id: row.id, ...(row.key ? { key: row.key } : {}), cells: form.cells }, isNew)
      locking?.dropDraft()
      setForm((current) => ({ ...current, editing: false })); setOffer(null); setWarning(null)
      bodyStart.current?.closest<HTMLElement>('.drawer')?.focus()
    } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)) }
    finally { setBusy(false) }
  }
  const keepEditing = () => { activity.current = Date.now(); setWarning(null) }
  const footer = editing ? <>
    {warning != null && <Notice tone="warning" className="od-timeout"><span>No activity: your changes to {title} will be discarded in <strong aria-hidden="true">{countdown(warning)}</strong><span className="sr-only">{Math.max(1, Math.ceil(warning / 60_000))} minute{Math.ceil(warning / 60_000) > 1 ? 's' : ''}</span> and kept as a draft in this browser for one day.</span>{' '}<button type="button" className="ghost" onClick={keepEditing}>Keep editing</button></Notice>}
    {error && <Notice tone="error" className="drawer-error">{error}{' '}<button type="button" className="ghost" disabled={busy} onClick={() => void save(queueFailed)}>Retry</button></Notice>}
    <div className="drawer-actions" key="editing"><button type="button" className="ghost" disabled={busy} onClick={cancel}>Cancel</button><button type="submit" form="od-row-form" className="primary" disabled={busy}>{busy ? 'Saving to Git…' : 'Save to Git'}</button></div>
  </> : <>
    {error && <Notice tone="error" className="drawer-error">{error}</Notice>}
    <WriteBlocked reason={reason} />
    {/* Keyed apart from the editing buttons: Edit must not turn into the Save to Git (submit) button under the click. */}
    <div className="drawer-actions" key="viewing">
      {!isNew && <button type="button" className="text-button drawer-remove" disabled={!canEdit || Boolean(holder) || busy} title={reason || undefined} onClick={() => { setBusy(true); setError(''); void onHide(!row.hidden).catch((failure: unknown) => setError(failure instanceof Error ? failure.message : String(failure))).finally(() => setBusy(false)) }}>{row.hidden ? 'Show row' : 'Hide row'}</button>}
      {!isNew && row.hidden && onRemove && <button type="button" className="text-button danger-text" disabled={busy} onClick={onRemove}>Delete row…</button>}
      <button type="button" className="primary" disabled={!canEdit || Boolean(holder) || busy} title={reason || undefined} onClick={() => void startEdit()}>{busy ? 'Taking the row…' : 'Edit'}</button>
    </div>
  </>
  const restore = offer && editing ? draftRestore(offer, row.cells, page.columns) : null
  const shownNote = note?.row === row.id && !editing ? note : null
  return <Drawer eyebrow={eyebrowOf(page)} title={title} className="od-drawer" guard={false} onClose={() => guard(onClose)}
    restoreFocus={() => document.querySelector<HTMLElement>(`tr[data-row-key="${CSS.escape(row.id)}"]`)}
    headerActions={position && position.of > 1 && <span className="button-row drawer-steps">
      <button type="button" className="ghost" aria-label="Previous row" disabled={busy || position.at <= 0} onClick={() => guard(() => onStep(-1))}>‹</button>
      <small className="muted">{position.at + 1} of {position.of}</small>
      <button type="button" className="ghost" aria-label="Next row" disabled={busy || position.at < 0 || position.at >= position.of - 1} onClick={() => guard(() => onStep(1))}>›</button>
    </span>}
    footer={footer}>
    <div ref={bodyStart} />
    {row.hidden && <Notice tone="info" className="od-hidden-row">Hidden by {row.hidden.by} on {formatDateTime(row.hidden.at)}: left out of the table, the charts, the exports and the dashboards for everyone. Show row brings it back.</Notice>}
    {holder && <Notice tone="info" className="od-lock-note"><strong>Being edited by {holder.name}</strong> since {formatDateTime(holder.at)}.{locking?.canRelease && <>{' '}<button type="button" className="text-button" onClick={() => setReleasing(true)}>Release lock</button></>}</Notice>}
    {shownNote && <Notice tone="warning" className="od-timeout-note">{shownNote.kind === 'timeout' ? `Your edit of ${title} was closed after ${minutes} minute${minutes === 1 ? '' : 's'} without activity, and the row is free for others again.` : `Your edit of ${title} was closed: its lock was released by a page owner or taken over by someone else.`}{shownNote.kept ? ' Your changes are kept in this browser as a draft for one day: choose Edit to restore them.' : ' Nothing had been changed.'}</Notice>}
    {restore && offer && <Notice tone="info" className="od-draft">
      <p><strong>Restore your draft from {formatDateTime(offer.at)}?</strong> It holds your unsaved change{restore.mine.length === 1 ? '' : 's'} to {restore.mine.map((column) => `“${column.name}”`).join(', ') || 'no field'}.</p>
      {restore.changed.length > 0 && <><p>Changed in Git since that edit started:</p><ul>{restore.changed.map((column) => <li key={column.id}>{column.name}: {displayText(column, offer.base[column.id]) || '(empty)'} → {displayText(column, row.cells[column.id]) || '(empty)'}{restore.both.includes(column) ? ` — your draft has “${displayText(column, offer.cells[column.id]) || '(empty)'}”, which replaces it when restored` : ''}</li>)}</ul></>}
      <div className="button-row"><button type="button" className="ghost" onClick={() => { locking?.dropDraft(); setOffer(null) }}>Discard draft</button><button type="button" className="primary" onClick={() => { setForm({ ...form, cells: restore.cells }); setRestored((count) => count + 1); locking?.dropDraft(); setOffer(null) }}>Restore draft</button></div>
    </Notice>}
    <dl className="od-row-facts">
      <div><dt>ID</dt><dd>{row.seq ? <code className="od-key">{rowId(page, row)}</code> : <span className="muted">{isNew ? 'given when the row is saved to Git (the next number, it never changes)' : 'given on its next save'}</span>}</dd></div>
      <div><dt>Key</dt><dd>{row.key ? <code className="od-key">{row.key}</code> : <span className="muted">{isNew ? 'given when the row is saved (unique, it never changes)' : 'given on its next save'}</span>}</dd></div>
      {!isNew && <div><dt>Added</dt><dd>{row.addedAt ? `${formatDateTime(row.addedAt)} by ${row.addedBy || 'unknown'}` : <span className="muted">— (before this was recorded)</span>}</dd></div>}
    </dl>
    {editing ? <form id="od-row-form" className="od-row-form" noValidate onSubmit={(event) => { event.preventDefault(); void save() }}>
      {page.columns.some((column) => column.required) && <RequiredLegend />}
      {page.columns.map((column, index) => column.type === 'formula' ? <FormulaReadOnly key={column.id} column={column} done={computed(column, form.cells)} /> : <Field key={`${column.id}:${restored}`} column={column} value={form.cells[column.id]} first={index === 0} onChange={(value) => set(column.id, value)} />)}
      {!page.columns.length && <EmptyState title="No columns yet." detail="Set up the page’s columns first." />}
    </form> : <dl className="od-row-values">{page.columns.map((column) => { if (column.type === 'formula') return <div key={column.id}><dt>{column.name}{column.description && <small className="od-help">{column.description}</small>}</dt><dd><FormulaShown done={computed(column, row.cells)} /></dd></div>
      const value = row.cells[column.id], problem = cellProblem(column, value); return <div key={column.id}>
      <dt>{column.name}{column.description && <small className="od-help">{column.description}</small>}</dt>
      <dd className={column.type === 'longtext' ? 'od-long-full' : undefined}>{cellText(value) ? displayText(column, value) : <span className="muted">—</span>}{problem && <>{' '}<small className="od-flag">{problem}</small></>}</dd>
    </div> })}</dl>}
    {!isNew && <History page={page} row={row} />}
    {asking && <Modal eyebrow={eyebrowOf(page)} title="Discard your changes?" onClose={() => setAsking(null)}>
      <form onSubmit={(event) => { event.preventDefault(); const action = asking; setAsking(null); setForm({ ...form, editing: false, cells: row.cells }); action() }}>
        <p>Your changes to {title} are not saved to Git. Discard them?</p>
        <div className="modal-actions"><button type="button" className="ghost" onClick={() => setAsking(null)}>Keep editing</button><button className="danger-button">Discard changes</button></div>
      </form>
    </Modal>}
    {releasing && holder && locking && <ReleaseLockDialog page={page} title={title} lock={holder} onCancel={() => setReleasing(false)} onRelease={async () => { await locking.releaseOther(); setReleasing(false) }} />}
  </Drawer>
}
// OND-38: releasing someone else's lock asks first in a pop-up (UI-STANDARDS §4) naming who holds it and since when.
function ReleaseLockDialog({ page, title, lock, onCancel, onRelease }: { page: PageFile; title: string; lock: RowLock; onCancel: () => void; onRelease: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const release = async () => { setBusy(true); setError(''); try { await onRelease() } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); setBusy(false) } }
  return <Modal eyebrow={eyebrowOf(page)} title="Release the lock" onClose={() => { if (!busy) onCancel() }}>
    <form onSubmit={(event) => { event.preventDefault(); void release() }}>
      <p>Release the lock of <strong>{title}</strong> held by <strong>{lock.name}</strong> since {formatDateTime(lock.at)}? Use it when the lock is stuck (they left without saving). Anyone allowed to edit rows can then edit the row; if {lock.name} is still editing, their edit is closed at its next check and their unsaved values are kept as a draft in their browser.</p>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions"><button type="button" className="ghost" disabled={busy} onClick={onCancel}>Cancel</button><button className="danger-button" disabled={busy}>{busy ? 'Releasing…' : 'Release lock'}</button></div>
    </form>
  </Modal>
}
// OND-40: deleting a hidden row (the Tool Owner) asks first in a pop-up naming it (UI-STANDARDS §4), then deletes it from Git at once.
export function RemoveRowDialog({ page, row, path, onCancel, onRemove }: { page: PageFile; row: OnDemandRow; path: string; onCancel: () => void; onRemove: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const name = rowId(page, row) || row.key || rowLabel(page, row)
  const remove = async () => { setBusy(true); setError(''); try { await onRemove() } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); setBusy(false) } }
  return <Modal eyebrow={eyebrowOf(page)} title="Delete the row" onClose={() => { if (!busy) onCancel() }}>
    <form onSubmit={(event) => { event.preventDefault(); void remove() }}>
      <p>Delete <strong>{name}</strong>{rowLabel(page, row) !== name ? ` (${rowLabel(page, row)})` : ''} for good, for everyone? It is deleted from {page.storage === 'rows' ? `${path}rows/` : path} in Git at once; its number {name} is never given again and its history stays in GitHub. To keep it, leave it hidden.</p>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions"><button type="button" className="ghost" disabled={busy} onClick={onCancel}>Cancel</button><button className="danger-button" disabled={busy}>{busy ? 'Deleting…' : `Delete ${name}`}</button></div>
    </form>
  </Modal>
}
// OND-21: the row's update log, newest first — when (the viewer's time zone), who and what changed (old → new). A
// comment written into an entry by hand (or by an earlier build) is shown as well. The shared ChangeHistory block.
// OND-160, OND-161: the Edit selected rows pop-up — tick the fields to change, give each one value (empty clears it), Save to
// Git changes every ticked row at once.
export function BulkEditDialog({ eyebrow, page, rows, rowFiles, onCancel, onSave }: { eyebrow: string; page: PageFile; rows: number; rowFiles: boolean; onCancel: () => void; onSave: (values: Record<string, OnDemandValue>) => Promise<void> }) {
  const columns = bulkColumns(page)
  const [values, setValues] = useState<Record<string, OnDemandValue>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const problem = bulkError(page, values, rows)
  const pick = (id: string, on: boolean) => { setError(''); setValues((current) => { const next = { ...current }; if (on) next[id] = ''; else delete next[id]; return next }) }
  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (problem || busy) return
    setBusy(true); setError('')
    try { await onSave(values) } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); setBusy(false) }
  }
  return <Modal title={`Change ${rows} row${rows === 1 ? '' : 's'}`} eyebrow={eyebrow} dirty={Object.keys(values).length > 0} onClose={() => { if (!busy) onCancel() }}>
    <form onSubmit={(event) => void submit(event)} className="od-bulk-form" aria-label="Edit selected rows">
      <p className="muted">Tick the fields to change. Each gets the same value in all {rows} row{rows === 1 ? '' : 's'}. An empty value clears the field.</p>
      <fieldset className="od-bulk-fields"><legend>Fields to change</legend>
        {columns.map((column) => <label key={column.id} className="check"><input type="checkbox" aria-label={`Change ${column.name}`} checked={column.id in values} onChange={(event) => pick(column.id, event.target.checked)} />{column.name}</label>)}
      </fieldset>
      {columns.filter((column) => column.id in values).map((column, index) => <Field key={column.id} column={column} value={values[column.id]} first={index === 0} onChange={(value) => { setError(''); setValues((current) => ({ ...current, [column.id]: value })) }} />)}
      <p className="muted">Rows that someone else is editing are skipped. Background jobs lists them. Each changed row gets a History entry{rowFiles ? '; all rows are saved in one commit' : ''}.</p>
      {(error || (Object.keys(values).length > 0 && problem)) && <Notice tone="error">{error || problem}</Notice>}
      <div className="modal-actions">
        <button type="button" className="ghost" disabled={busy} onClick={onCancel}>Cancel</button>
        <button className="primary" disabled={busy || Boolean(problem)}>{busy ? 'Saving…' : 'Save to Git'}</button>
      </div>
    </form>
  </Modal>
}
function History({ page, row }: { page: PageFile; row: OnDemandRow }) {
  const log = [...(row.log ?? [])].reverse()
  const nameOf = (id: string) => page.columns.find((column) => column.id === id)?.name ?? '(removed column)'
  const shown = (id: string, text: string) => { const column = page.columns.find((entry) => entry.id === id); return text === '' ? '(empty)' : column ? displayText(column, text) : text }
  const items: ChangeHistoryItem[] = log.map((entry) => ({
    id: entry.id, head: entry.added ? 'Added' : entry.action === 'hidden' ? 'Hidden' : entry.action === 'shown' ? 'Shown again' : 'Changed', at: entry.at, by: entry.by,
    lines: entry.changes.map((change) => entry.added ? { key: change.column, field: nameOf(change.column), text: shown(change.column, change.to) } : { key: change.column, field: nameOf(change.column), old: shown(change.column, change.from), new: shown(change.column, change.to) }),
    ...(entry.comment ? { comment: entry.comment } : {}),
  }))
  return <ChangeHistory items={items} empty="No changes recorded yet: the row was added before its History was kept. Its next saved change is the first entry." footer={`Every saved change is logged on its own. The last ${maxLog} changes of a row are kept, each value up to 500 characters; saved with the page in Git.`} />
}
// OND-150: a Formula column in the table — its value computed per row (right-aligned when it gives a number), sorted as
// a number, a date or a text by its result, filtered and grouped as shown, exported as the value; a row that gives no
// value shows "—" with why on hover. Its ⓘ shows the column's description and the formula.
export function formulaColumn(column: OnDemandColumn, context: FormulaContext): DataColumn<OnDemandRow> {
  const type = formulaResultType(column, context)
  const done = (row: OnDemandRow) => formulaCell(column, row, context)
  const formula = `Formula${type ? ` (${resultTypeLabel[type]})` : ''}: ${formulaFromStored(column.formula ?? '', context.columns)}`
  return {
    id: column.id, label: column.name, hint: column.description ? `${column.description} ${formula}` : formula, align: type === 'number' ? 'right' : undefined,
    value: (row) => formulaSortValue(done(row)), shown: (row) => formulaText(done(row)), exportValue: (row) => formulaSortValue(done(row)),
    title: (row) => { const result = done(row); return result.error ? `No value: ${result.error}` : formulaText(result).length > 40 ? formulaText(result) : undefined },
    render: (row) => <FormulaShown done={done(row)} />,
  }
}
function FormulaShown({ done }: { done: Evaluated }) {
  return done.value ? <>{formulaText(done)}</> : <span className="muted od-formula-none" title={`No value: ${done.error}`} aria-label={`No value: ${done.error}`}>—</span>
}
// OND-149: a Formula column in the row drawer's edit: read only, computed from the values in the fields.
function FormulaReadOnly({ column, done }: { column: OnDemandColumn; done: Evaluated }) {
  return <div className="od-formula-field"><span className="od-formula-label">{column.name}</span>
    <output aria-label={column.name}><FormulaShown done={done} /></output>
    {column.description && <small className="od-help">{column.description}</small>}
    <small className="muted">Computed by its formula from the other fields; it cannot be typed.{done.error ? ` No value now: ${done.error}.` : ''}</small>
  </div>
}
function Field({ column, value, first, onChange }: { column: OnDemandColumn; value: OnDemandValue | undefined; first: boolean; onChange: (value: OnDemandValue) => void }) {
  const label = <span className="field-label">{column.name}{column.required && <RequiredMark />}</span>
  const problem = cellProblem(column, value)
  const extra = valuesOf(value).filter((entry) => !column.options.includes(entry))
  // OND-25: the column's description under the field, as help (UI-STANDARDS §3).
  const help = column.description ? <small className="od-help">{column.description}</small> : null
  const flag = problem ? <small className="od-flag">Kept as it was: {problem}</small> : null
  // LST-11: a built-in list that is not found (removed, or not read yet): the choices last saved, marked.
  const missing = column.listMissing ? <small className="od-flag">The built-in list of this column is not found: the choices are those last saved.</small> : null
  if (column.type === 'multi') return <fieldset className="od-multi"><legend>{label}</legend>
    {missing}
    {[...column.options, ...extra].map((option) => <label key={option} className="check"><input type="checkbox" checked={valuesOf(value).includes(option)} onChange={(event) => onChange(event.target.checked ? [...valuesOf(value), option] : valuesOf(value).filter((entry) => entry !== option))} />{option}{!column.options.includes(option) && <small className="od-flag">not in the list</small>}</label>)}
    {help}
  </fieldset>
  if (column.type === 'currency') return <CurrencyField column={column} label={label} value={value} first={first} onChange={onChange} help={help} flag={flag} />
  if (column.type === 'longtext') return <label>{label}
    <textarea autoFocus={first} aria-label={column.name} required={column.required} rows={5} maxLength={maxLongValue} value={cellText(value)} onChange={(event) => onChange(event.target.value)} />
    {help}<small className="muted">{formatInteger(cellText(value).length)} of {formatInteger(maxLongValue)} characters.</small>
  </label>
  return <label>{label}
    {column.type === 'dropdown'
      ? <select autoFocus={first} aria-label={column.name} required={column.required} value={cellText(value)} onChange={(event) => onChange(event.target.value)}><option value="">— Choose —</option>{column.options.map((option) => <option key={option} value={option}>{option}</option>)}{extra.map((option) => <option key={option} value={option}>{option} (not in the list)</option>)}</select>
      : <input autoFocus={first} aria-label={column.name} required={column.required} type={column.type === 'number' ? 'number' : column.type === 'date' ? 'date' : 'text'} step={column.type === 'number' ? 'any' : undefined} maxLength={column.type === 'text' ? 2000 : undefined} value={cellText(value)} onChange={(event) => onChange(event.target.value)} />}
    {help}{missing}
    {column.type !== 'dropdown' && flag}
  </label>
}
// OND-23: an amount and its currency, the column's default currency to start with.
function CurrencyField({ column, label, value, first, onChange, help, flag }: { column: OnDemandColumn; label: React.ReactNode; value: OnDemandValue | undefined; first: boolean; onChange: (value: OnDemandValue) => void; help: React.ReactNode; flag: React.ReactNode }) {
  const money = moneyOf(value, column.currency)
  const [amount, setAmount] = useState(money ? String(money.amount) : '')
  const [code, setCode] = useState(money?.currency ?? column.currency ?? defaultCurrency)
  const codes = [...new Set([column.currency ?? defaultCurrency, code, ...currencyCodes])]
  const put = (nextAmount: string, nextCode: string) => { setAmount(nextAmount); setCode(nextCode); onChange(nextAmount.trim() ? `${nextAmount.trim()} ${nextCode}` : '') }
  return <fieldset className="od-money"><legend>{label}</legend>
    <div className="od-money-inputs">
      <input autoFocus={first} aria-label={column.name} required={column.required} type="number" step="any" inputMode="decimal" value={amount} onChange={(event) => put(event.target.value, code)} />
      <select aria-label={`${column.name} currency`} value={code} onChange={(event) => put(amount, event.target.value)}>{codes.map((entry) => <option key={entry} value={entry}>{entry}</option>)}</select>
    </div>
    {help}
    {flag}
  </fieldset>
}
