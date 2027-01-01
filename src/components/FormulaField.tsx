import { useRef, useState } from 'react'
import { RequiredMark } from './ui'
import { formatInteger } from '../format'
import { formulaFunctions, type FunctionInfo } from '../formulaFunctions'
import { columnRef, compileFormula, formulaCell, formulaContext, formulaText, localToday, maxFormulaLength, resultTypeLabel, type FormulaColumn, type FormulaRow, type LookupPages } from '../onDemandFormula'

// OND-147, OND-148, QFC-02, QFC-03: the one Formula field — the formula typed like Excel, the table's other columns listed
// to click into it (inserted as [Name] at the cursor), and a live preview of the result on the first rows (a value, or "—"
// with the reason); a formula that is not valid says why at once. The On-Demand pages' Set up columns and the Formula
// columns pop-up of a view's or Release page's table both show it, so a change here changes both. It only reads
// src/onDemandFormula.ts (one engine).
// columns: every column the formula can see (the one being edited included, for the preview's type); self: its id; text
// is what is typed (names in [brackets]); insertable: the columns offered as buttons; rows: the preview rows with the
// label shown for each; the words that differ by use come in as props so the markup stays as it was.
// OND-206: every function by group, found by name or by what it does; a click puts it at the cursor. pages: whether the
// formula may look in On-Demand pages.
function FunctionList({ pages, onPick }: { pages: boolean; onPick: (name: string) => void }) {
  const [find, setFind] = useState('')
  const all = (Object.entries(formulaFunctions) as [string, FunctionInfo][]).filter(([, info]) => pages || info.group !== 'From another page')
  const wanted = find.trim().toLowerCase()
  const shown = all.filter(([name, info]) => !wanted || `${name} ${info.about} ${info.group}`.toLowerCase().includes(wanted))
  return <details className="od-functions"><summary>Functions ({all.length})</summary>
    <input type="search" aria-label="Find a function" placeholder="Find a function…" value={find} onChange={(event) => setFind(event.target.value)} />
    <div className="od-functions-list" tabIndex={0} role="group" aria-label="Functions">
      {[...new Set(shown.map(([, info]) => info.group))].map((group) => <div key={group} role="group" aria-label={group}><strong className="od-functions-group">{group}</strong>
        <ul>{shown.filter(([, info]) => info.group === group).map(([name, info]) => <li key={name}><button type="button" className="text-button" aria-label={`Insert ${name}`} title={info.syntax} onClick={() => onPick(name)}>{name}</button><span>{info.about}</span><code>{info.example}</code></li>)}</ul></div>)}
      {!shown.length && <p className="muted">No function fits “{find.trim()}”.</p>}
    </div>
  </details>
}
export interface PreviewRow { key: string; label: string; row: FormulaRow }
export function FormulaField({ ariaLabel, groupLabel, columns, self, text, onChange, insertable, rows, noRows, lookups, today = localToday() }: {
  ariaLabel: string; groupLabel: string; columns: FormulaColumn[]; self: string; text: string; onChange: (formula: string) => void
  insertable: { id: string; name: string }[]; rows: PreviewRow[]; noRows: string; lookups?: LookupPages; today?: string
}) {
  const field = useRef<HTMLTextAreaElement>(null)
  const compiled = compileFormula(text, columns, self, lookups)
  const context = formulaContext(columns, today, lookups)
  const own = columns.find((column) => column.id === self)
  // Puts a piece at the cursor; back: how far before its end the cursor then stands.
  const put = (piece: string, back = 0) => {
    const input = field.current
    const from = input ? input.selectionStart : text.length, to = input ? input.selectionEnd : text.length
    onChange(text.slice(0, from) + piece + text.slice(to))
    requestAnimationFrame(() => { if (!input) return; input.focus(); const at = from + piece.length - back; input.setSelectionRange(at, at) })
  }
  const insert = (name: string) => put(columnRef(name.trim().replace(/\s+/g, ' ')))
  return <div className="od-formula">
    <label><span className="field-label">Formula<RequiredMark /></span><textarea ref={field} aria-label={ariaLabel} rows={2} required maxLength={maxFormulaLength} spellCheck={false} value={text} placeholder="e.g. [Cost] * [Quantity]" onChange={(event) => onChange(event.target.value)} />
      <small>Like Excel: + − * / and ( ), [Date] - [Date] for the days between, &amp; to join texts, "text" in double quotes, and the functions below. Up to {formatInteger(maxFormulaLength)} characters.</small></label>
    {insertable.length > 0 && <div className="od-formula-columns" role="group" aria-label={groupLabel}><small>Insert a column:</small>{' '}
      {insertable.map((entry) => <button key={entry.id} type="button" className="text-button" aria-label={`Insert ${columnRef(entry.name.trim())}`} onClick={() => insert(entry.name)}>{columnRef(entry.name.trim())}</button>)}</div>}
    <FunctionList pages={Boolean(lookups)} onPick={(name) => put(`${name}()`, name === 'TODAY' ? 0 : 1)} />
    {!text.trim() ? null : !compiled.ok ? <small className="od-flag od-formula-error" role="status">Not valid: {compiled.error}</small>
      : <div className="od-formula-preview" role="status"><small>Preview — gives {compiled.type === 'text' ? 'text' : `a ${resultTypeLabel[compiled.type].toLowerCase()}`}{rows.length ? `, on the first ${rows.length === 1 ? 'row' : `${rows.length} rows`}:` : `: ${noRows}`}</small>
        {rows.length > 0 && own && <ul>{rows.map((entry) => { const done = formulaCell({ ...own, formula: text }, entry.row, context); return <li key={entry.key}><span className="muted">{entry.label}</span>: {done.value ? <strong>{formulaText(done)}</strong> : <>— <span className="muted">({done.error})</span></>}</li> })}</ul>}
      </div>}
  </div>
}
