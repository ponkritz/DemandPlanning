import { currentValue, pageLookups, valuesOf, type OnDemandPage } from './onDemand.ts'
import type { LookupPages } from './onDemandFormula.ts'

// QFC-19: the shared On-Demand pages as the formula engine looks in them (XLOOKUP, VLOOKUP, COUNTIFS, SUMIFS, AVERAGEIFS): each page as last read from
// Git, without its hidden rows; a cell is read only when a lookup asks for it (a built-in list value by its current name).
export const lookupPagesOf = (pages: OnDemandPage[], ready: boolean): LookupPages => ({
  ready,
  pages: pages.map((page) => {
    const columns = new Map(page.columns.map((column) => [column.id, column]))
    return {
      name: page.name, columns: page.columns.map(({ id, name, type }) => ({ id, name, type })),
      rows: page.rows.filter((row) => !row.hidden).map((row) => (id: string) => { const column = columns.get(id); return column ? valuesOf(currentValue(column, row)) : [] }),
    }
  }),
})
// Whether a formula looks in another page: only then a table follows the pages.
export const usesLookup = (formula: string) => /\b(?:[xv]lookup|(?:count|sum|average)ifs)\s*\(/i.test(formula)
// OND-201: a page with the pages its formulas look in. The same page and pages give the same copy, so a table built from
// it is not computed again without a change.
const given = new WeakMap<OnDemandPage, OnDemandPage>()
export function withLookups(page: OnDemandPage, lookups: LookupPages): OnDemandPage {
  const known = given.get(page)
  if (known?.[pageLookups] === lookups) return known
  const made = { ...page, [pageLookups]: lookups }
  given.set(page, made)
  return made
}
