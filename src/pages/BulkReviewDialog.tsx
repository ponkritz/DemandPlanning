import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Info, Modal, Notice, Pill, RequiredLegend, RequiredMark, WriteBlocked } from '../components/ui'
import { formatDateTime } from '../format'
import { noneChoiceOf, noneChoices, noneText, reviewBlocks, reviewHeadingFor, type NoneField, type ReviewMove } from '../piReviewPost'
import { piLabel } from '../piReview'
import { listHelp, type PiFormField } from '../piReviewSetup'
import { applyTextToAll, oldFormatStays, rowChoicesOf, rowResultOf, rowsWithText, withRowNone, withRowText, type BulkJob, type BulkOutcome, type BulkRow, type BulkWriting, type RowKind, type RowResult, type TextValue } from '../piReviewBulk'
import { editingNote, ReviewPreview } from './PiReviewForm'

// PIR-36, PIR-82…PIR-84, PIR-130…PIR-133: the review for several Features (My PI Review, "Update review for {n}…") — a
// full-size pop-up (UI-STANDARDS §4, a bulk action) with the table "Features to review": one row per Feature with every
// field of the form setup in its order — the paragraphs (Learnings, Struggles, Additional Remarks and those added in the
// setup) as text cells, "No Learnings" / "No Struggles" under their text (PIR-131), Move to next PI, Moves to, Reason
// (optional, as in the single form) and the choices (the Review meeting advice) — each row preloaded from that Feature's
// review (PIR-132). The row "All Features" gives a column one value: Apply to all (a paragraph: Apply to all…, which asks
// first when rows have text there already, PIR-133) or fills the active row's value down; Ctrl+D in a cell copies the
// value of the row above. The Result column previews each row (Post / Replace / Unchanged / Blocked); the Preview shows
// the comment of the active row. Post to {n} Features checks the rows to write as the single form does, opens the
// confirmation naming them and hands them to the job (PIR-37, PIR-84): unchanged and blocked rows are not written.
// A deliberate UI-STANDARDS exception (§5): an editable hand-built table — DataTable has no editable cells.
type Column = 'move' | 'movePi' | 'moveReason' | `choice:${string}` | `text:${string}`
type ColumnDef = { id: Column; label: string; title?: string; field?: PiFormField; required?: boolean }
const isText = (column: Column): column is `text:${string}` => column.startsWith('text:')
const fieldIdOf = (column: Column) => column.slice(column.indexOf(':') + 1)
const valueOf = (row: BulkRow, column: Column) => column === 'move' || column === 'movePi' || column === 'moveReason' ? row.values[column] : isText(column) ? row.values.texts[fieldIdOf(column)] ?? '' : row.values.choices[fieldIdOf(column)] ?? ''
function withValue(row: BulkRow, column: Column, value: string): BulkRow {
  if (column === 'move') return { ...row, values: { ...row.values, move: value === 'Yes' || value === 'No' ? value as ReviewMove : '' } }
  if (column === 'movePi' || column === 'moveReason') return { ...row, values: { ...row.values, [column]: value } }
  if (isText(column)) return { ...row, values: withRowText(row.values, fieldIdOf(column), value) }
  return { ...row, values: { ...row.values, choices: { ...row.values.choices, [fieldIdOf(column)]: value } } }
}
// Fill down and Ctrl+D copy a cell as it is — a paragraph with its "No …" tick.
function copyCell(from: BulkRow, to: BulkRow, column: Column): BulkRow {
  const next = withValue(to, column, valueOf(from, column))
  if (!isText(column)) return next
  const id = fieldIdOf(column) as NoneField
  return { ...next, values: withRowNone(next.values, id, from.values.none.includes(id)) }
}
const kindLabel: Record<RowKind, string> = { post: 'Post', replace: 'Replace', unchanged: 'Unchanged', blocked: 'Blocked' }
const kindTone: Record<RowKind, 'open' | 'warning' | 'neutral' | 'danger'> = { post: 'open', replace: 'warning', unchanged: 'neutral', blocked: 'danger' }
function resultDetail(row: BulkRow, result: RowResult) {
  if (result.kind === 'blocked') return result.reason
  if (result.kind === 'unchanged') return row.start.from === 'other' ? `Same as ${row.start.comment?.author ?? 'the other'}’s review: not written. Change a field to post your own.` : 'Same as your review: not written.'
  if (result.kind === 'replace') return `Replaces your review of ${formatDateTime(row.target.replace!.date)}.`
  if (row.start.from === 'old') return `${oldFormatStays}.`
  if (row.start.from === 'other' && row.start.comment) return `New comment (${row.start.comment.author}’s review stays).`
  return 'New comment.'
}
const features = (count: number) => `${count} Feature${count === 1 ? '' : 's'}`
const ids = (list: readonly BulkRow[]) => list.map((row) => `#${row.target.item.id}`).join(', ')
// PIR-84, PIR-130: what saving does — in the pop-up's ⓘ.
export const bulkNote = 'Each Feature gets its own review, every field in its own row, preloaded from its review of this PI (yours, else the latest one, else your old-format comment; a Feature without one starts with the form’s defaults): a new comment where you have no review of this PI yet, your review replaced where you have one, nothing written where the review would stay the same.'

export function BulkReviewDialog({ writing, blocked, blockOf, onPost, onClose }: { writing: BulkWriting; blocked: string; blockOf: (item: BulkRow['target']['item']) => string; onPost: (jobs: BulkJob[], skipped: BulkOutcome[]) => boolean; onClose: () => void }) {
  const { pi, setup, moveNote, moveShort, moveWarn, problem, initial } = writing
  const [rows, setRows] = useState(writing.rows)
  const [all, setAll] = useState<Record<string, string>>({})
  const [allNone, setAllNone] = useState<Record<string, boolean>>({})
  const [active, setActive] = useState(0)
  const [tried, setTried] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [applying, setApplying] = useState<ColumnDef | null>(null)
  const sent = useRef(false) // PIR-37: one post per pop-up, however often the button is pressed
  const choices = rowChoicesOf(setup), nones = noneChoices(setup)
  const results = rows.map((row) => rowResultOf(row, setup, blockOf(row.target.item), initial.reviewedPi))
  const pick = (kind: RowKind) => rows.filter((_, index) => results[index].kind === kind)
  const writes = rows.flatMap((row, index) => results[index].kind === 'post' || results[index].kind === 'replace' ? [{ row, result: results[index] }] : [])
  const copied = pick('post').filter((row) => row.start.from === 'other')
  const problems = writes.flatMap(({ row, result }) => result.problems.map((text) => `#${row.target.item.id}: ${text}`))
  const stop = blocked || problem || (!writes.length ? 'Nothing to write: every review is unchanged or blocked.' : '')
  const why = stop || (tried && problems.length ? 'Fix the rows marked first.' : '')
  const setRow = (index: number, column: Column, value: string) => setRows((list) => list.map((row, at) => at === index ? withValue(row, column, value) : row))
  const setNone = (index: number, id: NoneField, ticked: boolean) => setRows((list) => list.map((row, at) => at === index ? { ...row, values: withRowNone(row.values, id, ticked) } : row))
  // PIR-82: Apply to all — the value of the row "All Features" in every row; Fill down — the active row's value in every
  // row below it; Ctrl+D in a cell — the value of the row above (as a spreadsheet's fill down).
  // PIR-133: a paragraph's Apply to all… asks first when rows have text there already (they are named).
  const textValue = (column: Column): TextValue => ({ text: all[column] ?? '', none: Boolean(allNone[column]) })
  const applyText = (column: Column) => setRows((list) => applyTextToAll(list, fieldIdOf(column), textValue(column)))
  const applyAll = (column: ColumnDef) => {
    if (!isText(column.id)) { const value = all[column.id] ?? ''; setRows((list) => list.map((row) => withValue(row, column.id, value))); return }
    if (rowsWithText(rows, fieldIdOf(column.id)).length) { setApplying(column); return }
    applyText(column.id)
  }
  const fillDown = (column: Column) => setRows((list) => list.map((row, at) => at > active ? copyCell(list[active], row, column) : row))
  const fillKey = (index: number, column: Column) => (event: KeyboardEvent) => {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'd' || index === 0) return
    event.preventDefault()
    setRows((list) => list.map((row, at) => at === index ? copyCell(list[index - 1], row, column) : row))
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    setTried(true)
    if (stop || problems.length) return
    setConfirming(true)
  }
  function post() {
    if (sent.current) return
    sent.current = true
    setConfirming(false)
    // PIR-37: refused while another bulk post runs: this one can be sent again.
    sent.current = onPost(writes.map(({ row, result }) => ({ target: row.target, form: result.form, text: result.text })),
      rows.flatMap((row, index): BulkOutcome[] => results[index].kind === 'unchanged' ? [{ item: row.target.item, result: 'unchanged' }] : results[index].kind === 'blocked' ? [{ item: row.target.item, result: 'blocked', reason: results[index].reason }] : []))
  }

  // PIR-130: the columns in the order of the form setup — each paragraph (its label; the heading of a required one ends
  // with the red *, UIS §3), Move to next PI with Moves to and Reason, each choice.
  const columns: ColumnDef[] = setup.fields.flatMap((field): ColumnDef[] => {
    if (field.type === 'longtext') return [{ id: `text:${field.id}`, label: field.label, field, required: field.required }]
    if (field.id === 'move') return [{ id: 'move', label: field.label || 'Move to next PI', required: true }, { id: 'movePi', label: 'Moves to', required: true }, { id: 'moveReason', label: 'Reason' }]
    if (!choices.includes(field)) return []
    return [{ id: `choice:${field.id}`, label: field.id === 'review' && field.label === 'Advise to discuss the Feature during the Review meeting?' ? 'Review meeting' : field.label, title: field.label, field, required: field.required }]
  })
  const nameOf = (column: ColumnDef) => column.field?.type === 'longtext' ? column.field.label : column.id === 'moveReason' ? 'Reason' : column.label
  const optionsOf = (column: Column) => column === 'move' ? ['Yes', 'No'] : choices.find((field) => `choice:${field.id}` === column)?.options ?? []
  const allControl = (column: ColumnDef) => {
    const value = all[column.id] ?? '', set = (next: string) => setAll({ ...all, [column.id]: next }), name = nameOf(column)
    const none = isText(column.id) ? noneChoiceOf(setup, fieldIdOf(column.id)) : undefined, noneOn = Boolean(allNone[column.id])
    const control = column.id === 'movePi' ? <input aria-label={`${name} for all`} value={value} onChange={(event) => set(event.target.value)} />
      : column.id === 'moveReason' || isText(column.id) ? <textarea rows={isText(column.id) ? 2 : 1} aria-label={`${name} for all`} disabled={noneOn} value={noneOn ? noneText : value} onChange={(event) => set(event.target.value)} />
      : <select aria-label={`${name} for all`} value={value} onChange={(event) => set(event.target.value)}><option value="">Choose…</option>{optionsOf(column.id).map((option) => <option key={option}>{option}</option>)}</select>
    return <td key={column.id}><div className="pir-bulk-all-cell">{control}
      {none && <label className="checkbox-label"><input type="checkbox" aria-label={`${none.label} for all`} checked={noneOn} onChange={(event) => setAllNone({ ...allNone, [column.id]: event.target.checked })} />{none.label}</label>}
      <span className="button-row">
        <button type="button" className="ghost" aria-label={`Apply ${name} to all`} disabled={!value.trim() && !noneOn} onClick={() => applyAll(column)}>{isText(column.id) ? 'Apply to all…' : 'Apply to all'}</button>
        <button type="button" className="text-button" aria-label={`Fill down ${name} from #${rows[active]?.target.item.id}`} title={`Copy the ${name} of #${rows[active]?.target.item.id} (the active row) to the rows below it`} disabled={active >= rows.length - 1} onClick={() => fillDown(column.id)}>Fill down</button>
      </span></div></td>
  }
  const cell = (row: BulkRow, index: number, column: ColumnDef, result: RowResult) => {
    const id = row.target.item.id, value = valueOf(row, column.id), name = `${nameOf(column)} of #${id}`, onKeyDown = fillKey(index, column.id)
    if (isText(column.id) && column.field) {
      // PIR-130, PIR-131: the paragraph's text area and, for Learnings and Struggles, "No …" under it — ticked, the text
      // area shows "None", disabled (the tick box says why); unticking shows what was typed again.
      const field = column.field, none = noneChoiceOf(setup, field.id), ticked = row.values.none.includes(field.id as NoneField)
      const missing = tried && result.problems.some((text) => text.startsWith(`Enter the ${field.label} `))
      return <td key={column.id}><div className="pir-bulk-text-cell">
        <textarea rows={3} aria-label={name} required={field.required && !ticked} aria-invalid={missing || undefined} disabled={ticked} title={ticked && none ? `Posted as “${noneText}”: ${none.label} is ticked.` : undefined} value={ticked ? noneText : value} onKeyDown={onKeyDown} onChange={(event) => setRow(index, column.id, event.target.value)} />
        {none && <label className="checkbox-label"><input type="checkbox" aria-label={`${none.label} for #${id}`} checked={ticked} onChange={(event) => setNone(index, none.field, event.target.checked)} />{none.label}</label>}
      </div></td>
    }
    if ((column.id === 'movePi' || column.id === 'moveReason') && row.values.move !== 'Yes') return <td key={column.id}><span className="muted">{column.id === 'moveReason' && row.values.moveReason.trim() ? 'Kept, not posted with No' : '—'}</span></td>
    if (column.id === 'movePi') return <td key={column.id}><input aria-label={name} value={value} required onKeyDown={onKeyDown} onChange={(event) => setRow(index, column.id, event.target.value)} /></td>
    if (column.id === 'moveReason') return <td key={column.id}><textarea rows={2} aria-label={name} value={value} onKeyDown={onKeyDown} onChange={(event) => setRow(index, column.id, event.target.value)} /></td>
    const missingChoice = tried && column.required && !value
    return <td key={column.id}><select aria-label={name} required={column.required} aria-invalid={missingChoice || undefined} value={value} onKeyDown={onKeyDown} onChange={(event) => setRow(index, column.id, event.target.value)}>{!value && <option value="">Choose…</option>}{optionsOf(column.id).map((option) => <option key={option}>{option}</option>)}</select>{missingChoice && <small className="danger-text">Choose a value.</small>}</td>
  }
  const current = rows[active], currentResult = results[active]
  const counts = [[pick('post').length, 'new'], [pick('replace').length, 'replaced'], [pick('unchanged').length, 'unchanged (not written)'], [pick('blocked').length, 'blocked']] as const
  const replacing = applying ? rowsWithText(rows, fieldIdOf(applying.id)) : []

  return <Modal title={`Review of ${features(rows.length)}`} eyebrow="PI REVIEW · AZURE DEVOPS WRITE" full onClose={onClose}>
    <form className="pir-review-form pir-bulk-form" onSubmit={submit} noValidate>
      <RequiredLegend />
      <div className="modal-scroll pir-bulk-scroll">
        <p className="pir-review-note">Each Feature below gets its own review{pi ? ` (${piLabel(pi)})` : ''}, as you (your PAT): <strong>{counts.filter(([count]) => count > 0).map(([count, label]) => `${count} ${label}`).join(' · ')}</strong>. <Info iconOnly label="About the review for several Features"><p>{bulkNote}</p><p>{listHelp}</p>{nones.map((none) => <p key={none.field}><strong>{none.label}</strong>: {none.help}</p>)}<p>{editingNote}</p><p>{moveNote}</p></Info></p>
        <small className={moveWarn ? 'pir-next-pi pir-next-pi-warn' : 'pir-next-pi muted'}>Moves to (with Yes): {moveShort || 'the next PI.'}</small>
        <div className="azure-table pir-bulk-grid"><table aria-label="Features to review">
          <thead>
            <tr><th scope="col">ID</th><th scope="col">Title</th>{columns.map((column) => <th key={column.id} scope="col" title={column.title}>{column.label}{column.required && <RequiredMark />}</th>)}<th scope="col">Result</th></tr>
            <tr className="pir-bulk-all" aria-label="All Features"><th scope="row" colSpan={2}>All Features <small className="muted">Ctrl+D in a cell: the value of the row above</small></th>{columns.map(allControl)}<td /></tr>
          </thead>
          <tbody>{rows.map((row, index) => {
            const result = results[index], id = row.target.item.id
            return <tr key={row.target.item.key} data-row-key={row.target.item.key} className={index === active ? 'pir-bulk-active' : undefined} onFocus={() => setActive(index)} onClick={() => setActive(index)}>
              <td className="nowrap">#{id}</td><td>{row.target.item.title}</td>
              {columns.map((column) => cell(row, index, column, result))}
              <td className="pir-bulk-result"><Pill tone={kindTone[result.kind]}>{kindLabel[result.kind]}</Pill> <small>{resultDetail(row, result)}</small>{tried && result.problems.length > 0 && <small className="danger-text">{result.problems.join(' ')}</small>}</td>
            </tr>
          })}</tbody>
        </table></div>
        {current && currentResult && <section className="pir-review-preview pir-bulk-preview" aria-label="Preview">
          <h3>Preview of #{current.target.item.id} <Info iconOnly label="About the preview">The comment of the active row, as it will look in Azure DevOps.</Info></h3>
          <ReviewPreview heading={reviewHeadingFor(currentResult.form)} blocks={reviewBlocks(currentResult.form, setup)} />
        </section>}
        {writing.waiting && <Notice tone="warning">{writing.waiting}</Notice>}
        {tried && problems.length > 0 && <Notice tone="error">{problems.join(' ')}</Notice>}
      </div>
      <div className="modal-actions"><WriteBlocked reason={why} /><button type="button" className="ghost" onClick={onClose}>Cancel</button><button type="submit" className="primary" disabled={Boolean(stop)} title={stop || undefined}>Post to {features(writes.length)}</button></div>
    </form>
    {applying && <Modal title={`Replace the ${nameOf(applying)} of ${features(replacing.length)}?`} eyebrow="PI REVIEW · BULK UPDATE" onClose={() => setApplying(null)} form={false}>
      <p>{allNone[applying.id] ? `${noneChoiceOf(setup, fieldIdOf(applying.id))?.label ?? noneText} is ticked` : `The text typed in All Features is set as the ${nameOf(applying)}`} in all {features(rows.length)} of this pop-up. {features(replacing.length)} already {replacing.length === 1 ? 'has' : 'have'} {nameOf(applying)} — {ids(replacing)}: {replacing.length === 1 ? 'its' : 'their'} text is replaced in this pop-up. Nothing is written to Azure DevOps until Post.</p>
      <div className="modal-actions"><button type="button" className="ghost" onClick={() => setApplying(null)}>Cancel</button><button type="button" className="primary" onClick={() => { applyText(applying.id); setApplying(null) }}>Replace {nameOf(applying)} in {features(rows.length)}</button></div>
    </Modal>}
    {confirming && <Modal title={`Post the review to ${features(writes.length)}?`} eyebrow="PI REVIEW · AZURE DEVOPS WRITE" onClose={() => setConfirming(false)}>
      <p>In Azure DevOps, as you (your PAT), each Feature with its own review:</p>
      <ul>
        {pick('post').length > 0 && <li>A new comment in the Discussion of {features(pick('post').length)}: {ids(pick('post'))}.</li>}
        {copied.length > 0 && <li>Started from another person’s review, with your changes: {ids(copied)}.</li>}
        {pick('replace').length > 0 && <li>Your review comment replaced on {features(pick('replace').length)}: {ids(pick('replace'))}.</li>}
        {pick('unchanged').length > 0 && <li>Not written (unchanged): {ids(pick('unchanged'))}.</li>}
        {pick('blocked').length > 0 && <li>Not written (blocked): {ids(pick('blocked'))}.</li>}
      </ul>
      <p className="muted">It runs in the background, 3 Features at a time. A failed Feature can be retried (Retry failed). A posted comment cannot be deleted from this app.</p>
      <div className="modal-actions"><button type="button" className="ghost" onClick={() => setConfirming(false)}>Cancel</button><button type="button" className="primary" onClick={post}>Post review to {features(writes.length)}</button></div>
    </Modal>}
  </Modal>
}
