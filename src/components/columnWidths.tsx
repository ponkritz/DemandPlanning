import { type CSSProperties, type PointerEvent } from 'react'
const minWidth = 48

export const widthStyle = (widths: Record<string, number>, column: string): CSSProperties | undefined => widths[column] ? { width: widths[column], minWidth: widths[column], maxWidth: widths[column] } : undefined
// A heading's resize handle: drag to size the column (onLive while dragging, onDone at the end); double-click returns it
// to its automatic width.
export function resizeHandle({ column, label = column, widths, onLive, onDone }: { column: string; label?: string; widths: Record<string, number>; onLive: (widths: Record<string, number>) => void; onDone: (widths: Record<string, number>) => void }) {
  return <span role="separator" aria-orientation="vertical" aria-label={`Resize ${label} column`} title="Drag to resize; double-click to reset" className="col-resize"
    onDoubleClick={() => { if (!(column in widths)) return; const next = { ...widths }; delete next[column]; onDone(next) }}
    onPointerDown={(event: PointerEvent<HTMLSpanElement>) => {
      event.preventDefault(); event.stopPropagation()
      const heading = event.currentTarget.parentElement
      if (!heading) return
      const startX = event.clientX, startWidth = heading.getBoundingClientRect().width
      let latest = widths
      const move = (moved: globalThis.PointerEvent) => { latest = { ...widths, [column]: Math.max(minWidth, Math.round(startWidth + moved.clientX - startX)) }; onLive(latest) }
      // A click without a drag changes no width, so the table keeps the view for everyone.
      const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); if (latest !== widths) onDone(latest) }
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up)
    }} />
}
