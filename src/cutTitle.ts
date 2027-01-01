// UI-98: a cell whose text is cut with … says its whole text on hover. One handler on the table, so it also holds for a
// column narrowed by hand; a title the cell already has stays.
export function cutTitle(event: { target: EventTarget | null }) {
  const cell = event.target instanceof Element ? event.target.closest<HTMLElement>('td') : null
  if (!cell || (cell.title && !cell.dataset.cut)) return
  if (cell.scrollWidth > cell.clientWidth) { cell.title = (cell.textContent ?? '').trim(); cell.dataset.cut = '1' }
  else if (cell.dataset.cut) { cell.removeAttribute('title'); delete cell.dataset.cut }
}
