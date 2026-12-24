import { useRef } from 'react'
import { RequiredMark } from './ui'
import { columnRef, compileFormula, formulaCell, formulaContext, formulaText, localToday, maxFormulaLength, resultTypeLabel, type FormulaColumn, type FormulaRow, type LookupPages } from '../onDemandFormula'

// OND-147, OND-148, QFC-02, QFC-03: the one Formula field — the formula typed like Excel, the table's other columns listed
// to click into it (inserted as [Name] at the cursor), and a live preview of the result on the first rows (a value, or "—"
// with the reason); a formula that is not valid says why at once. The On-Demand pages' Set up columns and the Formula
// columns pop-up of a view's or Release page's table both show it, so a change here changes both. It only reads
// src/onDemandFormula.ts (one engine).
// columns: every column the formula can see (the one being edited included, for the preview's type); self: its id; text
// is what is typed (names in [brackets]); insertable: the columns offered as buttons; rows: the preview rows with the
// label shown for each; the words that differ by use come in as props so the markup stays as it was.
export interface PreviewRow { key: string; label: string; row: FormulaRow }
export function FormulaField({ ariaLabel, groupLabel, columns, self, text, onChange, insertable, rows, noRows, lookups, today = localToday() }: {
  ariaLabel: string; groupLabel: string; columns: FormulaColumn[]; self: string; text: string; onChange: (formula: string) => void
  insertable: { id: string; name: string }[]; rows: PreviewRow[]; noRows: string; lookups?: LookupPages; today?: string
}) {
  const field = useRef<HTMLTextAreaElement>(null)
  const compiled = compileFormula(text, columns, self, lookups)
  const context = formulaContext(columns, today, lookups)
  const own = columns.find((column) => column.id === self)
  const insert = (name: string) => {
    const piece = columnRef(name.trim().replace(/\s+/g, ' ')), input = field.current
    const from = input ? input.selectionStart : text.length, to = input ? input.selectionEnd : text.length
    onChange(text.slice(0, from) + piece + text.slice(to))
    requestAnimationFrame(() => { if (!input) return; input.focus(); input.setSelectionRange(from + piece.length, from + piece.length) })
  }
  return <div className="od-formula">
    <label><span className="field-label">Formula<RequiredMark /></span><textarea ref={field} aria-label={ariaLabel} rows={2} required maxLength={maxFormulaLength} spellCheck={false} value={text} placeholder="e.g. [Cost] * [Quantity]" onChange={(event) => onChange(event.target.value)} />
      <small>Like Excel: + − * / and ( ) on Number and Currency columns; [Date] - [Date] gives the days between, [Date] + 7 a date 7 days later, TODAY() today; EDATE([Date], months) and EOMONTH([Date], months) a date that many months later (earlier when negative), YEAR / MONTH / DAY([Date]), DATE(year, month, day), DATEDIF(start, end, "M" or "Y" or "D"); IF(condition, value if true, value if false) with = &lt;&gt; &lt; &lt;= &gt; &gt;=, AND(…), OR(…), NOT(…); &amp; joins texts, "text" in double quotes.{lookups && <> From an On-Demand page: XLOOKUP([Name], "Resource Mapping", "Platform", "QE", "") searches Platform and gives QE ("" when not found); VLOOKUP([Name], "Resource Mapping", 2, FALSE) searches the page’s first column and gives its column 2.</>} Up to {maxFormulaLength} characters.</small></label>
    {insertable.length > 0 && <div className="od-formula-columns" role="group" aria-label={groupLabel}><small>Insert a column:</small>{' '}
      {insertable.map((entry) => <button key={entry.id} type="button" className="text-button" aria-label={`Insert ${columnRef(entry.name.trim())}`} onClick={() => insert(entry.name)}>{columnRef(entry.name.trim())}</button>)}</div>}
    {!text.trim() ? null : !compiled.ok ? <small className="od-flag od-formula-error" role="status">Not valid: {compiled.error}</small>
      : <div className="od-formula-preview" role="status"><small>Preview — gives {compiled.type === 'text' ? 'text' : `a ${resultTypeLabel[compiled.type].toLowerCase()}`}{rows.length ? `, on the first ${rows.length === 1 ? 'row' : `${rows.length} rows`}:` : `: ${noRows}`}</small>
        {rows.length > 0 && own && <ul>{rows.map((entry) => { const done = formulaCell({ ...own, formula: text }, entry.row, context); return <li key={entry.key}><span className="muted">{entry.label}</span>: {done.value ? <strong>{formulaText(done)}</strong> : <>— <span className="muted">({done.error})</span></>}</li> })}</ul>}
      </div>}
  </div>
}
