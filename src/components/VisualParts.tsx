import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import type { VisualId } from '../capacityVisuals'
import { useOwnVisual, type VisualPart, type VisualStore } from '../useVisuals'

// CAP-129: the tables and tile rows of a Team Capacity visual, without the columns and tiles the Tool Owner left out.
type Node = ReactElement<{ children?: ReactNode; colSpan?: number; label?: string; 'data-col'?: string }>
const elements = (children: ReactNode) => Children.toArray(children).filter((entry): entry is Node => isValidElement(entry))
const textOf = (node: ReactNode): string => typeof node === 'string' || typeof node === 'number' ? String(node) : Array.isArray(node) ? node.map(textOf).join('') : isValidElement(node) ? textOf((node as Node).props.children) : ''
function register(store: VisualStore | null, id: VisualId | null, part: VisualPart) {
  if (!store?.editable || !id) return
  if (!store.parts.has(id)) store.parts.set(id, new Map())
  store.parts.get(id)!.set(part.name, part)
}

// A plain table whose columns the Tool Owner can leave out. part: the name its choices are kept under, when the table's own name has a month in it.
// data-col on a th: the key of a column whose heading changes with the period.
export function VisualTable({ name, part = name ?? '', className, people, all, children }: { name?: string; part?: string; className?: string; people?: number; all?: number; children: ReactNode }) {
  const { store, id, change } = useOwnVisual()
  const [head, ...rest] = elements(children)
  const cells = elements(elements(head.props.children)[0]?.props.children)
    const items = cells.map((cell) => ({ key: cell.props['data-col'] ?? textOf(cell.props.children), text: textOf(cell.props.children) }))
  register(store, id, { name: part, kind: 'Columns', items })
  const list = change?.hidden?.[part] ?? []
  const gone = new Set(items.flatMap((item, index) => index > 0 && list.includes(item.key) ? [index] : []))
  const cut = (section: Node) => cloneElement(section, {}, elements(section.props.children).map((row) => { let at = 0
    return cloneElement(row, {}, elements(row.props.children).flatMap((cell) => { const span = cell.props.colSpan ?? 1, from = at; at += span
      const kept = Array.from({ length: span }, (_, step) => from + step).filter((index) => !gone.has(index)).length
      return !kept ? [] : kept === span ? [cell] : [cloneElement(cell, { colSpan: kept })] })) }))
  return <table className={className} data-publish-name={name} data-people={people} data-publish-all={all}>{gone.size ? [head, ...rest].map(cut) : children}</table>
}
// A row of tiles or cards whose tiles the Tool Owner can leave out, by their label.
export function VisualTiles({ name = '', children }: { name?: string; children: ReactNode }) {
  const { store, id, change } = useOwnVisual()
  const tiles = elements(children)
  const items = tiles.map((tile) => ({ key: tile.props['data-col'] ?? tile.props.label ?? '', text: tile.props.label ?? '' }))
  register(store, id, { name, kind: 'Tiles', items })
  const list = change?.hidden?.[name] ?? []
  return <>{tiles.filter((_, index) => !list.includes(items[index].key))}</>
}
