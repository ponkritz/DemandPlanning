import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useTableDefaults } from './tableDesign'

// UI-49 (UI-STANDARDS §7): the one filter row of a page or table. The filters stand on one line; those that do not fit
// are hidden behind "▾ More filters (n)" (shown only when something does not fit; "Fewer filters" puts them away again);
// "▾" (Fold the filters) folds the whole row to one button "▸ Filters · n in use", which opens it again. The fold and More filters are
// remembered per filter row (id) on this computer. Nothing is clipped: a filter that does not fit is hidden whole (data-filter-hidden),
// so a list opened from a filter is never cut off; Reset filters always stays in view. In use: a MultiSelect with a choice, a search box with text, or a
// control marked data-filter-active="true"; active (when the page knows better) replaces that count.
// data-guard="off": a filter changed inside a pop-up is no unsaved change (UI-48).
const storeKey = 'demand-planning-filter-bars-v1'
type Shown = 'folded' | 'all'
// '*' is the choice for every row without its own (the E2E scenarios start with every filter in view).
function readShown(id: string): Shown | undefined { try { const map = JSON.parse(localStorage.getItem(storeKey) ?? '{}') as Record<string, unknown>; const value = map[id] ?? map['*']; return value === 'folded' || value === true ? 'folded' : value === 'all' ? 'all' : undefined } catch { return undefined } }
function saveShown(id: string, shown: Shown | undefined) {
  try {
    const all = JSON.parse(localStorage.getItem(storeKey) ?? '{}') as Record<string, unknown>
    if (shown) all[id] = shown; else delete all[id]
    localStorage.setItem(storeKey, JSON.stringify(all))
  } catch { /* this visit only */ }
}
export function filtersInUse(box: ParentNode) {
  return [...box.querySelectorAll<HTMLElement>('[data-filter-active="true"], input[type="search"]:not(.multi-search)')].filter((element) => !(element instanceof HTMLInputElement) || element.value.trim() !== '').length
}
// The filters themselves: the controls inside the row, wherever a page wrapped them (a button-row, a role=group, the
// table's Group by bar). A wrapper is shown as display:contents (data-filter-wrapper), so every filter stands on the
// one wrapping line of the row and can be hidden on its own.
const leaf = '.multi-select, .segmented, label, select, button, input, a, small, .muted, .inline-select, .record-count, [data-filter-item]'
export function filterItems(box: Element): HTMLElement[] {
  const found: HTMLElement[] = []
  for (const child of box.children) {
    if (!(child instanceof HTMLElement)) continue
    if (!child.matches(leaf) && child.children.length) { child.setAttribute('data-filter-wrapper', ''); found.push(...filterItems(child)) }
    else found.push(child)
  }
  return found
}
export function FilterBar({ id, children, active, label = 'Filters', className = '' }: { id: string; children: ReactNode; active?: number; label?: string; className?: string }) {
  // UI-56: a row the person has not folded or opened starts as Admin → Design defaults → Tabs & filters says.
  const { filterBarFolded } = useTableDefaults()
  const [folded, setFolded] = useState(() => { const own = readShown(id); return own ? own === 'folded' : filterBarFolded })
  const [more, setMore] = useState(() => readShown(id) === 'all')
  const [hiddenCount, setHiddenCount] = useState(0)
  const [count, setCount] = useState(0)
  const items = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const box = items.current
    if (!box) return
    setCount(filtersInUse(box))
    const measure = () => {
      const all = filterItems(box).filter((item) => !item.matches('.filter-bar-fold, .filter-bar-more'))
      for (const item of all) item.removeAttribute('data-filter-hidden')
      if (more || folded) { setHiddenCount(0); return }
      const moreButton = box.querySelector<HTMLElement>('.filter-bar-more')
      if (moreButton) moreButton.hidden = false
      const fold = box.querySelector<HTMLElement>('.filter-bar-fold')
      // The first line ends where the fold button ends; whatever starts below it is on a later line. With anything
      // hidden, "▾ More filters" must stand on the first line too: hide one more until it does.
      const end = () => (fold ?? all[0])?.getBoundingClientRect().bottom ?? 0
      const below = (item: HTMLElement) => item.getClientRects().length > 0 && item.getBoundingClientRect().top >= end() - 1
      // Reset filters (data-filter-pin, or the button of that name) is never hidden: it follows the filters shown.
      const pinned = all.filter((item) => item.matches('[data-filter-pin]') || (item instanceof HTMLButtonElement && item.textContent?.trim() === 'Reset filters'))
      let off = all.filter((item) => !pinned.includes(item) && below(item))
      for (const item of off) item.setAttribute('data-filter-hidden', 'true')
      const shown = all.filter((item) => !pinned.includes(item) && !item.hasAttribute('data-filter-hidden') && item.getClientRects().length > 0)
      // On a one-line table (UI-40) the row flows on the table's own line: its controls (Column options, Export) must stay on it too.
      const line = getComputedStyle(box).display === 'contents' ? [...(box.parentElement?.querySelectorAll<HTMLElement>(':scope > .data-table-controls > *') ?? [])] : []
      const stray = () => [...pinned, ...line, ...(off.length && moreButton ? [moreButton] : [])].some(below)
      while (stray() && shown.length) { const last = shown.pop()!; last.setAttribute('data-filter-hidden', 'true'); off = [...off, last] }
      if (moreButton && !off.length) moreButton.hidden = true
      setHiddenCount(off.length)
    }
    measure()
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => measure()) : null
    observer?.observe(box.parentElement ?? box)
    return () => observer?.disconnect()
  })
  const inUse = active ?? count
  const fold = (next: boolean) => { setFolded(next); saveShown(id, next ? 'folded' : more ? 'all' : undefined) }
  const showAll = (next: boolean) => { setMore(next); saveShown(id, next ? 'all' : undefined) }
  return <div className={`filter-bar${folded ? ' filter-bar-folded' : ''} ${className}`.trim()} role="group" aria-label={label} data-guard="off" ref={items}>
    <button type="button" className="ghost filter-bar-fold" aria-expanded={!folded} aria-label={folded ? undefined : 'Fold the filters'} title={folded ? 'Show the filters' : 'Fold the filters'} onClick={() => fold(!folded)}>{folded ? `▸ Filters${inUse ? ` · ${inUse} in use` : ''}` : '▾'}</button>
    {children}
    {!folded && <button type="button" className="ghost filter-bar-more" aria-expanded={more} hidden={!more && hiddenCount === 0} onClick={() => showAll(!more)}>{more ? 'Fewer filters' : `▾ More filters (${hiddenCount})`}</button>}
  </div>
}
