import { useState, type FormEvent } from 'react'
import { azureColumnLocked, editableColumn, validationStatuses, addableCalcs, calcLabel, columnRemoveReason, columnTypes, columnsOf, draftOf, draftProblem, draftRewrite, maxAliases, maxColumnName, maxColumns, maxListValue, maxListValues, moveColumn, removeColumn, saveColumn, typeLabel, valuesCount, withColumns, toolValidationsFile, type Calc, type ToolEntry, type ToolValidationsFile, type ColumnDef, type ColumnDraft, type ColumnType } from '../toolValidations'
import type { ToolValidationsEnv } from '../useToolValidations'
import { Actions, useSaving } from './toolSaving'
import { EmptyState, Modal, Notice, Panel, Pill, RequiredLegend, RequiredMark, WriteBlocked } from './ui'

// TVL-44…TVL-46: Setup → Columns — the master list's columns in their order (type, shown / hidden, values), ＋ Add column…,
// ← → to move, Edit… (name, type, shown, a list's values and aliases) and Remove (asks first). Saved to Git with the list.
export type ColumnDialogState = { kind: 'column'; column?: ColumnDef } | { kind: 'remove-column'; column: ColumnDef }
const kindText = (column: ColumnDef) => column.type === 'calculated' && column.calculated ? `Calculated: ${calcLabel[column.calculated]}` : typeLabel(column.type)

export function ColumnsPanel({ env, why, open }: { env: ToolValidationsEnv; why: string; open: (dialog: ColumnDialogState) => void }) {
  const file = env.store.shown, columns = columnsOf(file)
  const [moving, setMoving] = useState(false)
  const full = columns.length >= maxColumns ? `At most ${maxColumns} columns: remove one first.` : ''
  const move = (column: ColumnDef, by: -1 | 1) => {
    setMoving(true)
    void env.store.save(moveColumn(withColumns(env.store.file), column.id, by), `Tool Validations: move the column ${column.name} ${by < 0 ? 'left' : 'right'}`, `Tool Validations · move the column ${column.name}`).catch(() => undefined).finally(() => setMoving(false))
  }
  return <Panel title="Columns" info={<ul><li>The columns of the <strong>Master list</strong>, in their order, the same for everyone, kept in {toolValidationsFile} in Git. The Tool Owner and the list's co-owners add, rename, move, hide and remove them; everyone else reads them.</li><li>A column is a <strong>text</strong>, a <strong>list of values</strong>, a <strong>date</strong>, a <strong>number</strong> or a <strong>calculated</strong> value (Upcoming PRR, Validation Status, Source — chosen from the app, no formulas). Up to {maxColumns} columns, a name of up to {maxColumnName} characters, a list of up to {maxListValues} values of up to {maxListValue} characters.</li><li>Tool Name, Version, Last Validation Date, Frequency of Validation and Upcoming PRR cannot be removed (the counts and due dates depend on them); they can be renamed, hidden and moved.</li><li><strong>Remove</strong> asks first and deletes the column's values from the tools. Hidden columns stay in the list's data and can be shown again.</li></ul>}
    action={<button type="button" className="ghost" disabled={Boolean(why || full)} title={why || full || 'Add a column to the master list'} onClick={() => open({ kind: 'column' })}>＋ Add column…</button>}>
    <WriteBlocked reason={why} />
    {columns.length ? <div className="azure-table tool-columns"><table><thead><tr><th>Column</th><th>Type</th><th>Master list</th><th>Values</th><th>Actions</th></tr></thead><tbody>
      {columns.map((column, index) => <tr key={column.id}>
        <td><strong>{column.name}</strong></td>
        <td><small className="plain">{kindText(column)}</small></td>
        <td><Pill tone={column.hidden ? 'neutral' : 'open'}>{column.hidden ? 'Hidden' : 'Shown'}</Pill></td>
        <td><small className="plain">{column.type === 'list' ? `${column.values?.length ?? 0} value${column.values?.length === 1 ? '' : 's'}${column.aliases ? ` · ${Object.keys(column.aliases).length} alias${Object.keys(column.aliases).length === 1 ? '' : 'es'}` : ''}` : '—'}</small></td>
        <td><div className="button-row nowrap">
          <button type="button" className="ghost" aria-label={`Move ${column.name} left`} disabled={Boolean(why) || moving || index === 0} title={why || (index === 0 ? 'Already the first column' : `Move ${column.name} one column to the left`)} onClick={() => move(column, -1)}>←</button>
          <button type="button" className="ghost" aria-label={`Move ${column.name} right`} disabled={Boolean(why) || moving || index === columns.length - 1} title={why || (index === columns.length - 1 ? 'Already the last column' : `Move ${column.name} one column to the right`)} onClick={() => move(column, 1)}>→</button>
          <button type="button" className="ghost" disabled={Boolean(why)} title={why || `Change the column ${column.name}`} onClick={() => open({ kind: 'column', column })}>Edit…</button>
          <button type="button" className="text-button danger-text" disabled={Boolean(why || columnRemoveReason(column))} title={why || columnRemoveReason(column) || `Remove the column ${column.name}`} onClick={() => open({ kind: 'remove-column', column })}>Remove…</button>
        </div></td>
      </tr>)}
    </tbody></table></div> : <EmptyState title="No columns." />}
  </Panel>
}

interface Row { uid: number; was?: string; text: string }
interface AliasRow { uid: number; from: string; to: string }
let nextUid = 1

// TVL-45, TVL-49: add or change a column — its name, type (fixed once it exists), shown / hidden and, for a list, its values
// and aliases; a value renamed or removed rewrites the tools that have it in the same save, and the pop-up says how many.
export function ColumnDialog({ env, column, onClose }: { env: ToolValidationsEnv; column?: ColumnDef; onClose: () => void }) {
  const file = env.store.file, columns = columnsOf(file)
  const start = draftOf(column)
  const [name, setName] = useState(start.name)
  const [type, setType] = useState<ColumnType>(start.type)
  const [calculated, setCalculated] = useState<Calc>(start.calculated ?? addableCalcs[0])
  const [hidden, setHidden] = useState(start.hidden)
  const [rows, setRows] = useState<Row[]>(() => start.values.map((value) => ({ uid: nextUid++, ...value })))
  const [aliases, setAliases] = useState<AliasRow[]>(() => start.aliases.map((alias) => ({ uid: nextUid++, ...alias })))
  const { busy, error, setError, run } = useSaving(env, onClose)
  const draft: ColumnDraft = { ...(column ? { id: column.id } : {}), name, type, hidden, ...(type === 'calculated' ? { calculated: column?.calculated ?? calculated } : {}), values: rows.map(({ was, text }) => ({ ...(was !== undefined ? { was } : {}), text })), aliases: aliases.map(({ from, to }) => ({ from, to })) }
  const problem = draftProblem(columns, draft)
  const rewrite = draftRewrite(withColumns(file), draft)
  const targets = rows.map((row) => row.text.replace(/\s+/g, ' ').trim()).filter(Boolean)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (problem) { setError(problem); return }
    const label = name.replace(/\s+/g, ' ').trim()
    void run(saveColumn(withColumns(file), draft), `Tool Validations: ${column ? 'change' : 'add'} the column ${label}${rewrite.tools ? ` — ${rewrite.tools} tool${rewrite.tools === 1 ? '' : 's'} rewritten` : ''}`, `Tool Validations · column ${label}`)
  }
  return <Modal title={column ? `Edit ${column.name}` : 'Add column'} eyebrow="TOOL VALIDATIONS · COLUMNS" wide onClose={() => { if (!busy) onClose() }}>
    <form onSubmit={submit}>
      <RequiredLegend />
      <label><span className="field-label">Name<RequiredMark /></span><input required maxLength={maxColumnName} value={name} onChange={(event) => { setName(event.target.value); setError('') }} /><small>Up to {maxColumnName} characters; another column cannot have the same name.</small></label>
      {column ? <Notice>Type: <strong>{kindText(column)}</strong> — the type of a column cannot be changed; add a new column instead.</Notice>
        : <label>Type<select value={type} onChange={(event) => { setType(event.target.value as ColumnType); setError('') }}>{columnTypes.map((entry) => <option key={entry.key} value={entry.key}>{entry.label}</option>)}</select><small>A list offers its own values; a calculated column shows a value the app works out.</small></label>}
      {!column && type === 'calculated' && <label>Calculated value<select value={calculated} onChange={(event) => setCalculated(event.target.value as Calc)}>{addableCalcs.map((entry) => <option key={entry} value={entry}>{calcLabel[entry]}</option>)}</select><small>Upcoming PRR = Last Validation Date + Frequency of Validation; Validation Status = Overdue, Due soon, Later or New validation; Source = where the tool comes from.</small></label>}
      <div className="pgb-kind"><label className="check"><input type="checkbox" checked={!hidden} onChange={(event) => setHidden(!event.target.checked)} aria-describedby="column-shown-hint" />Shown in the master list</label><small id="column-shown-hint">Hidden columns stay in the list's data and can be shown again.</small></div>
      {type === 'list' && <>
        <span className="field-label">Values</span>
        {rows.length ? <div>{rows.map((row, index) => <div key={row.uid} className="button-row">
          <label><input aria-label={`Value ${index + 1}`} maxLength={maxListValue} value={row.text} onChange={(event) => { setError(''); const next = event.target.value; setAliases((current) => current.map((alias) => alias.to === row.text ? { ...alias, to: next } : alias)); setRows((current) => current.map((entry) => entry.uid === row.uid ? { ...entry, text: next } : entry)) }} /></label>
          <button type="button" className="ghost" aria-label={`Remove value ${index + 1}`} onClick={() => { setError(''); setRows((current) => current.filter((entry) => entry.uid !== row.uid)) }}>✕</button>
        </div>)}</div> : <EmptyState title="No values yet." detail="＋ Add value adds one." />}
        <div className="button-row"><button type="button" className="ghost" disabled={rows.length >= maxListValues} title={rows.length >= maxListValues ? `At most ${maxListValues} values` : 'Add a value to the list'} onClick={() => setRows((current) => [...current, { uid: nextUid++, text: '' }])}>＋ Add value</button></div>
        {(rewrite.renamed.length > 0 || rewrite.removed.length > 0) && <Notice tone="warning">{rewrite.renamed.length > 0 && <>Renamed: {rewrite.renamed.map(([was, now]) => `“${was}” → “${now}”`).join(', ')}. </>}{rewrite.removed.length > 0 && <>Removed: {rewrite.removed.map((value) => `“${value}”`).join(', ')}. </>}Saving {rewrite.tools ? `rewrites ${rewrite.tools} tool${rewrite.tools === 1 ? '' : 's'} that ha${rewrite.tools === 1 ? 's' : 've'} ${rewrite.tools === 1 ? 'it' : 'them'} (a renamed value is renamed, a removed one cleared; a value read from Azure DevOps comes back with the next fetch)` : 'changes no tool'}.</Notice>}
        <span className="field-label">Aliases</span>
        <Notice>A value a source brings that is not in the list can stand for a value of the list (for example the Azure DevOps State “Closed” for Validated). The file keeps what the source gave; the list shows the value of the list. Up to {maxAliases}.</Notice>
        {aliases.length > 0 && <div>{aliases.map((alias, index) => <div key={alias.uid} className="button-row">
          <label><input aria-label={`Source value ${index + 1}`} maxLength={200} placeholder="Source value" value={alias.from} onChange={(event) => { setError(''); setAliases((current) => current.map((entry) => entry.uid === alias.uid ? { ...entry, from: event.target.value } : entry)) }} /></label>
          <span aria-hidden="true">→</span>
          <label><select aria-label={`Value of the list for alias ${index + 1}`} value={alias.to} onChange={(event) => { setError(''); setAliases((current) => current.map((entry) => entry.uid === alias.uid ? { ...entry, to: event.target.value } : entry)) }}><option value="">Choose…</option>{[...new Set(targets)].map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
          <button type="button" className="ghost" aria-label={`Remove alias ${index + 1}`} onClick={() => { setError(''); setAliases((current) => current.filter((entry) => entry.uid !== alias.uid)) }}>✕</button>
        </div>)}</div>}
        <div className="button-row"><button type="button" className="ghost" disabled={aliases.length >= maxAliases} title={aliases.length >= maxAliases ? `At most ${maxAliases} aliases` : 'Add an alias'} onClick={() => setAliases((current) => [...current, { uid: nextUid++, from: '', to: '' }])}>＋ Add alias</button></div>
      </>}
      {error && <Notice tone="error">{error}</Notice>}
      <Actions busy={busy} onCancel={onClose} label={column ? 'Save to Git' : 'Add column'} why={env.store.reason} />
    </form>
  </Modal>
}

// TVL-45: Remove asks first, naming the column and the number of tools with a value; the values go in the same save.
export function RemoveColumnDialog({ env, column, onClose }: { env: ToolValidationsEnv; column: ColumnDef; onClose: () => void }) {
  const { busy, error, run } = useSaving(env, onClose)
  const file = env.store.file
  const count = valuesCount(withColumns(file), column.id)
  return <Modal title={`Remove ${column.name}`} eyebrow="TOOL VALIDATIONS · COLUMNS" onClose={() => { if (!busy) onClose() }}>
    <form onSubmit={(event) => { event.preventDefault(); void run(removeColumn(withColumns(file), column.id), `Tool Validations: remove the column ${column.name}`, `Tool Validations · remove the column ${column.name}`) }}>
      <p>Remove the column <strong>{column.name}</strong> from the master list for everyone? {count ? `${count} tool${count === 1 ? ' has' : 's have'} a value in it: ${count === 1 ? 'it is' : 'they are'} deleted with the column.` : 'No tool has a value in it.'} {toolValidationsFile} keeps its history in Git.</p>
      {error && <Notice tone="error">{error}</Notice>}
      <Actions busy={busy} onCancel={onClose} label={`Remove ${column.name}`} why={env.store.reason} danger />
    </form>
  </Modal>
}

// TVL-50: the columns an owner can type in Edit — a list as a choice of its list, a date as a date, a number as a number; a
// value Azure DevOps fills is disabled with the reason (TVL-30). `onlyUnlocked`: the pop-up for a tool from Azure DevOps.
export function ColumnFields({ file, entry, values, onChange, onlyUnlocked = false }: { file: ToolValidationsFile; entry: ToolEntry; values: Record<string, string>; onChange: (id: string, value: string) => void; onlyUnlocked?: boolean }) {
  return <>{columnsOf(file).filter(editableColumn).map((column) => {
    const lock = azureColumnLocked(file, entry, column)
    if (lock && onlyUnlocked) return null
    const value = values[column.id] ?? ''
    const status = column.type === 'calculated'
    const listed = column.type === 'list' ? column.values ?? [] : status ? validationStatuses : []
    const help = lock || (status ? 'Leave empty to calculate it from the Upcoming PRR; a value you choose replaces the calculated one.' : column.type === 'list' ? 'Choose a value of the list; empty: none.' : '')
    return <label key={column.id}>{column.name}
      {listed.length || column.type === 'list' || status
        ? <select value={value} disabled={Boolean(lock)} onChange={(event) => onChange(column.id, event.target.value)}><option value="">{status ? '(calculated)' : 'None'}</option>{value && !listed.includes(value) && <option value={value}>{value} (not in list)</option>}{listed.map((entry) => <option key={entry} value={entry}>{entry}</option>)}</select>
        : <input type={column.type === 'date' ? 'date' : column.type === 'number' ? 'number' : 'text'} step={column.type === 'number' ? 'any' : undefined} maxLength={200} disabled={Boolean(lock)} value={value} onChange={(event) => onChange(column.id, event.target.value)} />}
      {help && <small>{help}</small>}</label>
  })}</>
}
