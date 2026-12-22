import { compareCells, type CellValue } from './tableDefaults.ts'

// PGB-48: the sort of the two tables of Pages & menu (Menu groups, Pages), held by the page for this visit only — never
// remembered, so both always open in menu order. The rows are sorted here (DataTable's controlled sort).
export interface TableSort { id: string; desc: boolean }
// Sorted by Order ascending is the menu order itself: ↑ ↓ work. Any other sort shows another order.
export function inOtherOrder(sort: TableSort | null, orderId: string) {
  return Boolean(sort) && !(sort!.id === orderId && !sort!.desc)
}
export function sortRows<T>(rows: T[], columns: { id: string; value?: (row: T) => CellValue }[], sort: TableSort | null): T[] {
  const value = sort ? columns.find((column) => column.id === sort.id)?.value : undefined
  if (!sort || !value) return rows
  return [...rows].sort((a, b) => (sort.desc ? -1 : 1) * compareCells(value(a), value(b)))
}
