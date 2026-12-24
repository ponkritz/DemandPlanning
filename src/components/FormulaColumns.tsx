import { useMemo, useState, type ReactNode } from 'react'
import { Info, Modal, Notice, RequiredLegend, RequiredMark, WriteBlocked } from './ui'
import { FormulaField } from './FormulaField'
import type { DataColumn } from './DataTable'
import { formulaFromStored, formulaSortValue, formulaText, formulaToStored, localToday, resultTypeLabel, type Evaluated, type FormulaColumn } from '../onDemandFormula'
import { engineColumns, engineId, formulaTable, maxColumns, maxDescription, maxName, newFormulaId, removalProblem, setupError, tableKey, type FormulaSetup, type FormulaTable, type FormulaTableModel, type RawColumn } from '../tableFormulas'
import { useTableFormulasEnv } from '../useTableFormulas'
import { usesLookup } from '../formulaLookups'

// QFC-01…QFC-15 Formula columns in the tables of a view (Source data) and of a Release page (Releases): a computed column
// per row from the other columns of the table, in the language and with the Formula field of the On-Demand pages (QFC-02).
// useFormulaColumns gives a table its columns (after its own), the "Formula columns…" button for its Column options and the
// warnings about columns that cannot be computed; with no view id nothing is offered (a table that is not one of QFC-01).
export interface FormulaColumnsUse<T> { columns: DataColumn<T>[]; columnsExtra: ReactNode; notices: ReactNode; active: boolean }

export function useFormulaColumns<T extends object>({ viewId, table, tableName, raw, rows }: { viewId?: string; table: FormulaTable; tableName: string; raw: RawColumn<T>[]; rows: T[] }): FormulaColumnsUse<T> {
  const env = useTableFormulasEnv()
  const key = viewId ? tableKey(viewId, table) : ''
  const setups = key ? env.setupsOf(key) : noSetups
  const today = localToday()
  const [open, setOpen] = useState(false)
  // QFC-14: compiled once per change of the rows or the setup; nothing at all for a table without Formula columns beyond the types.
  // QFC-19: the On-Demand pages are followed only by a table that looks in them.
  const lookups = setups.some((setup) => usesLookup(setup.formula)) ? env.lookups : undefined
  const model = useMemo(() => formulaTable(raw, rows, setups, today, lookups), [raw, rows, setups, today, lookups])
  const columns = useMemo(() => setups.map((setup) => formulaDataColumn(setup, model)), [setups, model])
  if (!key) return { columns: noColumns as DataColumn<T>[], columnsExtra: null, notices: null, active: false }
  const broken = setups.filter((setup) => model.problems.has(setup.id))
  const notices = <>
    {env.problem && <Notice tone="warning">The Formula columns of the tables are not used: {env.problem}</Notice>}
    {broken.map((setup) => <Notice key={setup.id} tone="warning">The Formula column “{setup.name}” cannot be computed: {model.problems.get(setup.id)} Its cells show “—”{env.canChange ? '; correct it in Column options → Formula columns…' : '; someone who may change the Formula columns must correct it.'}</Notice>)}
  </>
  const columnsExtra = <>
    <button type="button" className="text-button" aria-haspopup="dialog" onClick={() => setOpen(true)}>Formula columns…</button>
    {open && <FormulaColumnsDialog tableLabel={table === 'source' ? 'SOURCE DATA' : 'RELEASES'} tableName={tableName} model={model} setups={setups} previews={rows.slice(0, 3)} canChange={env.canChange} why={env.why}
      label={(row) => previewLabel(raw, row)} onSave={(next) => env.save(key, next, `${tableName} · ${table === 'source' ? 'Source data' : 'Releases'}`)} onClose={() => setOpen(false)} />}
  </>
  return { columns, columnsExtra, notices, active: true }
}
const noColumns: never[] = []
const noSetups: FormulaSetup[] = []
// The first column's text names a preview row (an ID, a release name).
const previewLabel = <T,>(raw: RawColumn<T>[], row: T) => { const first = raw[0]; if (!first) return ''; const value = first.value(row); return value == null ? '' : first.text ? first.text(value) : String(value) }

// QFC-10, QFC-11: a Formula column as a table column — right-aligned when it gives a number, sorted by its result's kind
// ("—" last), shown as the value, exported as a number, a date or text; a row without a value shows "—" with the reason.
function formulaDataColumn<T extends object>(setup: FormulaSetup, model: FormulaTableModel<T>): DataColumn<T> {
  const type = model.resultType(setup.id)
  const done = (row: T) => model.valueOf(row, setup.id)
  const formula = `Formula column${type ? ` (${resultTypeLabel[type]})` : ''}: ${formulaFromStored(setup.formula, model.columns)}`
  return {
    id: engineId(setup.id), label: setup.name, mark: 'ƒx', hint: setup.description ? `${setup.description} ${formula}` : formula, align: type === 'number' ? 'right' : undefined, emptyLast: true,
    firstSortDesc: type === 'number' || type === 'date',
    value: (row) => formulaSortValue(done(row)), shown: (row) => formulaText(done(row)), exportValue: (row) => formulaSortValue(done(row)),
    title: (row) => { const result = done(row); return result.error ? `No value: ${result.error}` : formulaText(result).length > 40 ? formulaText(result) : undefined },
    render: (row) => <FormulaShown done={done(row)} />,
  }
}
function FormulaShown({ done }: { done: Evaluated }) {
  return done.value ? <>{formulaText(done)}</> : <span className="muted od-formula-none" title={`No value: ${done.error}`} aria-label={`No value: ${done.error}`}>—</span>
}

// ---- the pop-up (QFC-03) ----
interface Draft { id: string; name: string; description: string; formula: string; isNew?: boolean }
const clean = (name: string) => name.trim().replace(/\s+/g, ' ')
// The editor's texts as the file keeps them: columns by id, the name and description cleaned.
const storedOf = (drafts: Draft[], base: FormulaColumn[]): FormulaSetup[] => {
  const columns = engineColumns(base, drafts.map((draft) => ({ id: draft.id, name: draft.name, formula: draft.formula })))
  return drafts.map((draft) => ({ id: draft.id, name: clean(draft.name), formula: formulaToStored(draft.formula, columns), ...(draft.description.trim() ? { description: draft.description.trim() } : {}) }))
}
// A column renamed here is renamed in every formula that uses it (its [Name] follows the column, by id).
function followNames(before: Draft[], next: Draft[], base: FormulaColumn[]): Draft[] {
  const columnsOf = (list: Draft[]) => engineColumns(base, list.map((draft) => ({ id: draft.id, name: draft.name, formula: draft.formula })))
  const renamed = next.some((draft) => { const old = before.find((entry) => entry.id === draft.id); return old && old.name !== draft.name })
  if (!renamed) return next
  const was = columnsOf(before), now = columnsOf(next)
  return next.map((draft) => ({ ...draft, formula: draft.formula ? formulaFromStored(formulaToStored(draft.formula, was), now) : draft.formula }))
}
function FormulaColumnsDialog<T extends object>({ tableLabel, tableName, model, setups, previews, canChange, why, label, onSave, onClose }: {
  tableLabel: string; tableName: string; model: FormulaTableModel<T>; setups: FormulaSetup[]; previews: T[]; canChange: boolean; why: string
  label: (row: T) => string; onSave: (columns: FormulaSetup[]) => Promise<unknown>; onClose: () => void
}) {
  const base = model.base, { lookups } = useTableFormulasEnv()
  const [drafts, setDrafts] = useState<Draft[]>(() => setups.map((setup) => ({ id: setup.id, name: setup.name, description: setup.description ?? '', formula: formulaFromStored(setup.formula, model.columns) })))
  const [error, setError] = useState('')
  const [removing, setRemoving] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const change = (next: Draft[]) => { setDrafts(followNames(drafts, next, base)); setError('') }
  const edit = (id: string, part: Partial<Draft>) => change(drafts.map((draft) => draft.id === id ? { ...draft, ...part } : draft))
  const live = engineColumns(base, drafts.map((draft) => ({ id: draft.id, name: draft.name, formula: draft.formula })))
  const move = (index: number, by: number) => { const to = index + by; if (to < 0 || to >= drafts.length) return; const next = [...drafts];[next[index], next[to]] = [next[to], next[index]]; change(next) }
  const removeDraft = drafts.find((draft) => draft.id === removing)
  const removeProblem = removeDraft ? removalProblem(base, storedOf(drafts, base), removeDraft.id) : ''
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const next = storedOf(drafts, base)
    const problem = setupError(base, next, lookups)
    if (problem) { setError(problem); return }
    setBusy(true); setError('')
    try { await onSave(next); onClose() }
    catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); setBusy(false) }
  }
  const eyebrow = `FORMULA COLUMNS · ${tableLabel}`
  // Someone without the right sees the names and formulas, read only (QFC-03, QFC-04).
  if (!canChange) return <Modal eyebrow={eyebrow} title="Formula columns" wide onClose={onClose} form={false}>
    <p className="muted">{tableName}. Computed columns of this table; the formulas are shared with the team.</p>
    {setups.length ? <ul className="od-columns">{setups.map((setup) => { const type = model.resultType(setup.id), problem = model.problems.get(setup.id); return <li key={setup.id} className="od-column">
      <strong>{setup.name}</strong>{type && <small className="muted"> · gives {type === 'text' ? 'text' : `a ${resultTypeLabel[type].toLowerCase()}`}</small>}
      {setup.description && <p className="muted">{setup.description}</p>}
      <code>{formulaFromStored(setup.formula, model.columns)}</code>
      {problem && <small className="od-flag od-formula-error">Cannot be computed: {problem}</small>}
    </li> })}</ul> : <p className="muted">This table has no Formula column yet.</p>}
    <div className="modal-actions"><WriteBlocked reason={why} /><button type="button" className="ghost" disabled title={why}>＋ Add formula column</button><button type="button" className="primary" onClick={onClose}>Close</button></div>
  </Modal>
  return <Modal eyebrow={eyebrow} title="Formula columns" wide onClose={() => { if (!busy) onClose() }}>
    <form onSubmit={(event) => void submit(event)} className="od-columns-form">
      <RequiredLegend />
      <p className="muted">{tableName}. A Formula column is computed for each row from the other columns of this table, like in Excel; only the formula is saved, in Git, for everyone. <Info label="Formula columns">The same formulas as an On-Demand table. The columns of the table — also the ones hidden — can be used as [Column name], and the other Formula columns of this table. A column that is Text in the table cannot be used where a number or a date is wanted. A row that cannot be computed shows “—” with the reason.</Info></p>
      {!drafts.length && <p className="muted">No Formula column yet. Add the first one with ＋ Add formula column.</p>}
      <ol className="od-columns">{drafts.map((draft, index) => <li key={draft.id} className="od-column">
        <div className="od-column-head">
          <label><span className="field-label">Name<RequiredMark /></span><input aria-label={`Formula column ${index + 1} name`} autoFocus={draft.isNew} required maxLength={maxName} value={draft.name} onChange={(event) => edit(draft.id, { name: event.target.value })} /></label>
          <span className="button-row od-column-moves">
            <button type="button" className="ghost" aria-label={`Move ${draft.name || `column ${index + 1}`} up`} disabled={index === 0} onClick={() => move(index, -1)}>↑</button>
            <button type="button" className="ghost" aria-label={`Move ${draft.name || `column ${index + 1}`} down`} disabled={index === drafts.length - 1} onClick={() => move(index, 1)}>↓</button>
            <button type="button" className="text-button danger-text" aria-label={`Remove formula column ${draft.name || index + 1}`} onClick={() => setRemoving(draft.id)}>✕</button>
          </span>
        </div>
        <label className="od-description">Description<textarea aria-label={`Formula column ${index + 1} description`} rows={2} maxLength={maxDescription} value={draft.description} placeholder="What it shows, e.g. “Hours left in the plan.”" onChange={(event) => edit(draft.id, { description: event.target.value })} /><small>Shown behind ⓘ on the column heading, with the formula; up to {maxDescription} characters.</small></label>
        <FormulaField lookups={lookups} ariaLabel={`Formula column ${index + 1} formula`} groupLabel={`Columns to insert into the formula of ${clean(draft.name) || `column ${index + 1}`}`} columns={live} self={engineId(draft.id)} text={draft.formula} onChange={(formula) => edit(draft.id, { formula })}
          noRows="the table has no rows yet to preview." insertable={live.filter((column) => column.id !== engineId(draft.id) && column.name.trim())} rows={previews.map((row, at) => ({ key: String(at), label: label(row), row: model.rowOf(row) }))} />
      </li>)}</ol>
      <div><button type="button" className="ghost" disabled={drafts.length >= maxColumns} onClick={() => change([...drafts, { id: newFormulaId(), name: '', description: '', formula: '', isNew: true }])}>＋ Add formula column</button>{drafts.length >= maxColumns && <> <span className="muted" role="status">At most {maxColumns} Formula columns per table.</span></>}</div>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions">
        <button type="button" className="ghost" disabled={busy} onClick={onClose}>Cancel</button>
        <button className="primary" disabled={busy}>{busy ? 'Saving to Git…' : 'Save to Git'}</button>
      </div>
    </form>
    {removeDraft && <Modal eyebrow={eyebrow} title={`Remove ${removeDraft.name || 'this column'}?`} onClose={() => setRemoving(null)} form={false}>
      <p>{removeProblem || `This removes the Formula column “${removeDraft.name || 'new column'}” from this table for everyone once you choose Save to Git. Nothing in Azure DevOps changes.`}</p>
      <div className="modal-actions">
        <button type="button" className="ghost" onClick={() => setRemoving(null)}>Cancel</button>
        <button type="button" className="danger-button" disabled={Boolean(removeProblem)} onClick={() => { change(drafts.filter((draft) => draft.id !== removeDraft.id)); setRemoving(null) }}>Remove {removeDraft.name || 'column'}</button>
      </div>
    </Modal>}
  </Modal>
}
