import { useContext, useMemo, useState } from 'react'
import { ListCatalogContext } from '../useSharedLists'
import { Info, Modal, Notice, RequiredLegend, RequiredMark } from '../components/ui'
import { applyColumns, draftColumns, hasRowKeys, setKeyPrefix, columnDrafts, columnEffects, columnsError, currencyCodes, defaultCurrency, newId, pageLookups, rowId, type ColumnDraft, type OnDemandPage as PageFile, type OnDemandRow } from '../onDemand'
import { ColumnListEditor } from '../components/ColumnListEditor'
import { formulaFromStored, formulaToStored } from '../onDemandFormula'
import { FormulaField } from '../components/FormulaField'
import { eyebrowOf, rowLabel } from './OnDemandShared'

// The Columns pop-up of an On-Demand page: its columns, their types, formulas and currency.

// OND-05, OND-06: the columns of the page in a pop-up — add, rename, reorder (↑ ↓), remove (✕); per column its type,
// required, and for a Dropdown or Multi-select its options (add, rename, reorder, remove). Save first says what it does
// to the values already in the rows, and asks; Save columns then saves the columns to Git at once (OND-28), applied to
// the page as last read from Git; a failed save keeps the pop-up open with the reason.
export function ColumnsDialog({ page, onCancel, onSave }: { page: PageFile; onCancel: () => void; onSave: (change: (page: PageFile) => PageFile) => Promise<void> }) {
  const [drafts, setDrafts] = useState<ColumnDraft[]>(() => columnDrafts(page.columns))
  const [prefix, setPrefix] = useState(page.keyPrefix)
  const prefixFixed = hasRowKeys(page)
  const [error, setError] = useState('')
  const [effects, setEffects] = useState<string[] | null>(null)
  const [busy, setBusy] = useState(false)
  // LST-08: the built-in lists a column can take its choices from (team lists and Value lists).
  const catalog = useContext(ListCatalogContext)
  const lists = useMemo(() => catalog.map((entry) => ({ ref: entry.ref, name: entry.name, detail: entry.detail, values: [...new Set(entry.items.map((item) => item.name))] })), [catalog])
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const problem = columnsError(drafts, 'column', page[pageLookups])
    if (problem) { setError(problem); return }
    try { setKeyPrefix(page, prefix) } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); return }
    const lines = columnEffects(page, drafts)
    if (lines.length && !effects) { setEffects(lines); return }
    setBusy(true); setError('')
    try { await onSave((base) => applyColumns(setKeyPrefix(base, prefix), drafts)) }
    catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); setBusy(false) }
  }
  return <Modal eyebrow={eyebrowOf(page)} title="Set up columns" wide onClose={() => { if (!busy) onCancel() }}>
    <form onSubmit={(event) => void submit(event)} className="od-columns-form">
      {!effects && <RequiredLegend />}
      {effects ? <div className="od-effects" role="alert">
        <p><strong>Saving the columns changes values already in the rows:</strong></p>
        <ul>{effects.map((line) => <li key={line}>{line}</li>)}</ul>
        <p className="muted">Nothing is lost by a type change or a removed option: those values are kept and marked. Saved to Git for everyone at once.</p>
      </div> : <>
        <label className="od-prefix"><span className="field-label">Row key prefix<RequiredMark /></span><input aria-label="Row key prefix" required maxLength={8} pattern="[A-Za-z0-9]{1,8}" value={prefix} disabled={prefixFixed} onChange={(event) => { setPrefix(event.target.value.toUpperCase()); setError('') }} />
          <small>{prefixFixed ? `Fixed: rows already have keys such as ${page.rows.find((row) => row.key)?.key}.` : `Every row gets a key such as ${prefix || page.keyPrefix}-261123-K7Q2 (prefix, date, 4 random characters) the moment it is added. 1 to 8 letters or digits; it cannot change once rows have keys.`}</small></label>
        {/* OND-05, OND-06: the shared column-list editor (also the PI Review form setup's, PIR-22). */}
        <ColumnListEditor drafts={drafts} lists={lists} onChange={(next, change) => { setDrafts(followNames(drafts, next)); if (change === 'edit' || change === 'remove') setError(''); setEffects(null) }}
          newDraft={() => ({ id: newId('c'), name: '', type: 'text', required: false, options: [], isNew: true })}
          lock={(draft) => draft.type === 'formula' ? { required: true, why: 'A Formula column is computed: it is never typed, so it is never required.' } : undefined}
          extra={(draft, index, edit) => draft.type === 'currency' ? <CurrencyDefault index={index} value={draft.currency ?? defaultCurrency} onChange={(currency) => edit({ currency })} />
            : draft.type === 'formula' ? <FormulaEditor lookups={page[pageLookups]} index={index} draft={draft} drafts={drafts} rows={page.rows.filter((row) => !row.hidden).slice(0, 3)} label={(row) => rowId(page, row) || row.key || rowLabel(page, row)} onChange={(formula) => edit({ formula })} /> : null}
          addNote={<Info label="Types">Text: any text on one line (up to 2,000 characters). Long text: a paragraph (up to 10,000 characters), shown in 3 lines in the table, in full in the row drawer and in the export. Number: a number (right-aligned, sorted as a number). Currency: an amount and its currency, the column’s default currency to start with (shown “1,200.00 EUR”; Insights never add up different currencies). Date: a date. Dropdown (one value): one option of its list. Multi-select: any number of options of its list. Dropdown (built-in list) and Multi-select (built-in list): one or more values of a shared list — the members of an Azure DevOps team or a Value list (Admin → Feature setup → Lists) — as the list is now; a person keeps their rows when renamed, and a value the list no longer has is kept and marked. Formula: a value computed for each row from other columns of the row, typed like in Excel — e.g. [Cost] * [Quantity], [Closed on] - [Opened on] (days), IF([Cost] &gt; 1000, "High", "Low"); it cannot be typed into, and only the formula is saved (the values are computed when the page is shown). Changing a type keeps the values: one that does not fit is marked until changed.</Info>} />
      </>}
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions">
        {effects ? <button type="button" className="ghost" disabled={busy} onClick={() => setEffects(null)}>Back</button> : <button type="button" className="ghost" disabled={busy} onClick={onCancel}>Cancel</button>}
        <button className="primary" disabled={busy}>{busy ? 'Saving to Git…' : effects ? 'Save columns' : 'Save'}</button>
      </div>
    </form>
  </Modal>
}
// OND-147: the drafts after a change — a Formula column is never required and starts with an empty formula; a column
// renamed here is renamed in every formula that uses it (its [Name] follows the column, by id).
function followNames(before: ColumnDraft[], next: ColumnDraft[]): ColumnDraft[] {
  const was = draftColumns(before), now = draftColumns(next)
  const renamed = next.some((draft) => { const old = before.find((entry) => entry.id === draft.id); return old && old.name !== draft.name })
  return next.map((draft) => draft.type !== 'formula' ? draft : { ...draft, required: false, formula: renamed && draft.formula ? formulaFromStored(formulaToStored(draft.formula, was), now) : draft.formula ?? '' })
}
// OND-147, OND-148: the formula of a Formula column — typed like Excel, the table's columns listed to click into it (at
// the cursor) and a live preview of the result on the first 3 rows; a formula that is not valid says why at once (and is
// refused on Save, columnsError).
function FormulaEditor({ index, draft, drafts, rows, label, lookups, onChange }: { lookups: PageFile[typeof pageLookups]; index: number; draft: ColumnDraft; drafts: ColumnDraft[]; rows: OnDemandRow[]; label: (row: OnDemandRow) => string; onChange: (formula: string) => void }) {
  // QFC-02: the field itself is the shared FormulaField (also the Formula columns pop-up of a view's table).
  return <FormulaField ariaLabel={`Column ${index + 1} formula`} groupLabel={`Columns to insert into the formula of ${draft.name.trim() || `column ${index + 1}`}`}
    columns={draftColumns(drafts)} self={draft.id} text={draft.formula ?? ''} lookups={lookups} onChange={onChange} noRows="the page has no rows yet to preview."
    insertable={drafts.filter((entry) => entry.id !== draft.id && entry.name.trim())} rows={rows.map((row) => ({ key: row.id, label: label(row), row }))} />
}
// OND-23: the default currency of a Currency column — a common ISO code from the list, or another 3-letter code typed in.
function CurrencyDefault({ index, value, onChange }: { index: number; value: string; onChange: (value: string) => void }) {
  const [other, setOther] = useState(!currencyCodes.includes(value))
  return <div className="form-row od-currency-default">
    <label>Default currency<select aria-label={`Column ${index + 1} default currency`} value={other ? 'other' : value} onChange={(event) => { if (event.target.value === 'other') { setOther(true); onChange('') } else { setOther(false); onChange(event.target.value) } }}>{currencyCodes.map((code) => <option key={code} value={code}>{code}</option>)}<option value="other">Other code…</option></select><small>Each row may choose another; Insights show one currency at a time.</small></label>
    {other && <label><span className="field-label">Currency code<RequiredMark /></span><input aria-label={`Column ${index + 1} currency code`} required maxLength={3} pattern="[A-Za-z]{3}" placeholder="e.g. THB" value={value} onChange={(event) => onChange(event.target.value.toUpperCase())} /><small>3 letters (ISO 4217).</small></label>}
  </div>
}
