import { useState, type DragEvent, type ReactNode } from 'react'
import { moveIdTo } from '../tableDefaults'
import { columnOptionsLabel, fitColumnChoice, sameColumnChoice, type ColumnChoice, type ColumnOption } from '../columnOptions'
import { Modal } from './ui'

// UI-76 (UI-STANDARDS §5): the one column settings of the app — the "Column options" button and its pop-up, on every
// table (every DataTable and the QMS-0025 board, BacklogTable). The pop-up keeps a draft: tick a column on or off, move it
// with ↑ ↓ or by dragging its row, Show all, the table's own settings of its columns (e.g. Formula columns…), the view
// for everyone line, then Reset defaults (or Reset to the team default), Cancel or Apply. Apply alone changes the table.
// A column that must stay shown is listed ticked and greyed "(always shown)"; at least one column stays shown.
// Each table keeps its choice where it kept it before (the DataTable view, the board's column list): only the pop-up
// is shared, so no saved choice changes shape.


// The button that opens the pop-up: "Column options", with "(shown of all)" while columns are hidden.
export function ColumnOptionsButton({ shown, total, open, onOpen, className = 'ghost data-table-button' }: { shown: number; total: number; open: boolean; onOpen: () => void; className?: string }) {
  return <button type="button" className={className} aria-haspopup="dialog" aria-expanded={open} onClick={onOpen}>{columnOptionsLabel}{shown < total ? ` (${shown} of ${total})` : ''}</button>
}

export function ColumnOptions({ what, columns, value, baseline, resetLabel = 'Reset defaults', intro, canHide = true, canMove = true, movesHidden = true, view, extra, onApply, onClose }: {
  // The table, for the eyebrow and the move buttons' names (e.g. "Releases table").
  what: string
  columns: ColumnOption[]
  value: ColumnChoice
  // What Reset brings back (the view for everyone, else the table's built-in columns).
  baseline: ColumnChoice
  resetLabel?: string
  intro?: ReactNode
  canHide?: boolean
  canMove?: boolean
  // false: a hidden column keeps its place after the shown ones (the board keeps only the shown columns' order).
  movesHidden?: boolean
  // The view for everyone line, given the draft (Save view for everyone saves what the pop-up shows).
  view?: (draft: ColumnChoice) => ReactNode
  // The table's own settings of its columns (Formula columns…), beside Show all: its button opens its own pop-up on top
  // of this one; the draft follows the columns it adds or removes.
  extra?: ReactNode
  onApply: (choice: ColumnChoice) => void
  onClose: () => void
}) {
  const ids = columns.map((column) => column.id)
  const always = columns.filter((column) => column.always).map((column) => column.id)
  const [own, setDraft] = useState<ColumnChoice>(() => fitColumnChoice(ids, value, always))
  // Formula columns… can add or remove a column while the pop-up is open: the draft follows the columns.
  const draft = fitColumnChoice(ids, own, always)
  const start = fitColumnChoice(ids, value, always)
  const dirty = !sameColumnChoice(draft, start)
  const byId = new Map(columns.map((column) => [column.id, column]))
  const shownCount = draft.order.filter((id) => !draft.hidden.includes(id)).length
  const [dragging, setDragging] = useState('')
  const dragType = 'application/x-column-option'
  const set = (change: Partial<ColumnChoice>) => setDraft({ ...draft, ...change })
  const movable = (id: string) => canMove && (movesHidden || !draft.hidden.includes(id))
  // ↑ ↓ step over the hidden columns where these keep no place.
  const neighbours = movesHidden ? draft.order : draft.order.filter((id) => !draft.hidden.includes(id))
  const move = (id: string, by: number) => { const target = neighbours[neighbours.indexOf(id) + by]; if (target) set({ order: moveIdTo(draft.order, id, target) }) }
  const drag = (id: string) => movable(id) ? {
    draggable: true,
    onDragStart: (event: DragEvent) => { event.dataTransfer.setData(dragType, id); event.dataTransfer.effectAllowed = 'move'; setDragging(id) },
    onDragEnd: () => setDragging(''),
    onDragOver: (event: DragEvent) => { if (event.dataTransfer.types.includes(dragType)) { event.preventDefault(); event.dataTransfer.dropEffect = 'move' } },
    onDrop: (event: DragEvent) => { const moved = event.dataTransfer.getData(dragType); if (!moved) return; event.preventDefault(); setDragging(''); if (moved !== id && movable(moved)) set({ order: moveIdTo(draft.order, moved, id) }) },
  } : {}
  const how = [canHide ? 'tick the columns to show' : '', canMove ? 'drag a row or use ↑ ↓ to move it' : ''].filter(Boolean).join('; ')
  return <Modal title={columnOptionsLabel} eyebrow={what.toUpperCase()} dirty={dirty} onClose={onClose}>
    <p className="muted">{intro ?? <>Choose and order the columns of this table{how ? ` — ${how}` : ''}. <strong>Apply</strong> changes the table for you; nothing else changes.</>}</p>
    {view?.(draft)}
    {(canHide || extra) && <div className="button-row column-options-tools">{canHide && <button type="button" className="text-button" onClick={() => set({ hidden: [] })}>Show all</button>}{extra}</div>}
    <ol className="column-options" aria-label={`Columns of the ${what}`}>{draft.order.map((id) => {
      const column = byId.get(id)!, hidden = draft.hidden.includes(id), place = neighbours.indexOf(id)
      return <li key={id} className={`column-option${dragging === id ? ' dragging' : ''}${movable(id) ? ' column-option-movable' : ''}`} {...drag(id)}>
        {canMove && <span className="drag-grip" aria-hidden="true">{movable(id) ? '⋮⋮' : ''}</span>}
        {canHide ? <label className="check"><input type="checkbox" checked={!hidden} disabled={column.always || (!hidden && shownCount < 2)} onChange={(event) => set({ hidden: event.target.checked ? draft.hidden.filter((key) => key !== id) : [...draft.hidden, id] })} />{column.mark && <span className="column-mark" aria-hidden="true">{column.mark}</span>}{column.label}{column.mark && <span className="sr-only"> ({column.markLabel ?? 'Formula column'})</span>}{column.always ? ' (always shown)' : ''}</label>
          : <span>{column.mark && <span className="column-mark" aria-hidden="true">{column.mark}</span>}{column.label}</span>}
        {canMove && <span className="column-move"><button type="button" className="text-button" aria-label={`Move ${column.label} up`} disabled={!movable(id) || place <= 0} onClick={() => move(id, -1)}>↑</button><button type="button" className="text-button" aria-label={`Move ${column.label} down`} disabled={!movable(id) || place < 0 || place >= neighbours.length - 1} onClick={() => move(id, 1)}>↓</button></span>}
      </li>
    })}</ol>
    <div className="modal-actions"><button type="button" className="ghost" onClick={() => setDraft(fitColumnChoice(ids, baseline, always))}>{resetLabel}</button><button type="button" className="ghost" onClick={onClose}>Cancel</button><button type="button" className="primary" onClick={() => onApply(draft)}>Apply</button></div>
  </Modal>
}
