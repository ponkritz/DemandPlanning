import { readPageFilters, type CollectedPage, type CollectedTable, type CollectedTile, type PageFilter, type ReportCell } from './publishReport.ts'

// PUB-04, PUB-05, PUB-15 What a report page shows when Publish now is pressed, read from the page as it is drawn — never
// from a pop-up or a drawer (they are drawn outside the page): the KPI tiles (Metric, MetricPair in a Metrics grid) and
// the tables, in page order. A DataTable registers here what its Export writes (every row left after the filters, closed
// groups left out — also those it does not draw past its limit), under its element; a hand-built table of Team Capacity
// marks itself with data-publish-name and its rows with data-person / data-people / data-publish-total.

const tables = new WeakMap<Element, () => CollectedTable>()
// DataTable: register the reader of its export under its element (null: leave it out, e.g. no export name).
export function registerPublishTable(element: Element | null, read: (() => CollectedTable) | null) {
  if (!element) return
  if (read) tables.set(element, read); else tables.delete(element)
}

const inPopUp = (element: Element) => Boolean(element.closest('[role="dialog"], .modal, .drawer, [hidden]'))
const clean = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim()
// The text of an element without its buttons (a tile's ⚙, a table cell's ⓘ).
function textOf(element: Element | null): string {
  if (!element) return ''
  const copy = element.cloneNode(true) as Element
  for (const extra of copy.querySelectorAll('button, .sr-only, [aria-hidden="true"]')) extra.remove()
  // A mark or a second line keeps a space before it (“December 2026 Partial”).
  for (const part of copy.querySelectorAll('.pill, small')) part.before(' ')
  return clean(copy.textContent)
}
const peopleOf = (element: Element | null) => { const raw = element?.getAttribute('data-people'); const count = raw === null || raw === undefined ? NaN : Number(raw); return Number.isFinite(count) ? count : undefined }
// A hand-built table's cell: a plain number of a column of figures (right-aligned) as a number, so the viewer sorts it;
// else its text — an ID, a year or “007” stays as shown.
const cellOf = (text: string, figures: boolean): ReportCell => figures && /^-?\d{1,3}(,\d{3})*(\.\d+)?$|^-?\d+(\.\d+)?$/.test(text) ? Number(text.replace(/,/g, '')) : text

// PUB-05: a tile, with the people its figures come from when its grid is per person (Metrics people).
function tileOf(article: Element): CollectedTile | null {
  const people = peopleOf(article.closest('.metric-grid'))
  if (article.classList.contains('metric-pair')) {
    const parts = [...article.querySelectorAll('.metric-pair-part')].map((part) => ({ label: textOf(part.querySelector('small')), value: textOf(part.querySelector('strong')) }))
    return { label: textOf(article.querySelector(':scope > span')), value: parts.map((part) => `${part.label} ${part.value}`).join(' · '), parts, ...(people !== undefined ? { people } : {}) }
  }
  const label = textOf(article.querySelector(':scope > span')), value = textOf(article.querySelector(':scope > strong'))
  return label || value ? { label, value, ...(people !== undefined ? { people } : {}) } : null
}

// PUB-15: a hand-built table as shown — its headings and each row's text; a row marked data-person is one team member,
// data-people the people of a group row (on the table: of every row); data-publish-total (or the table's foot) the Total
// row; data-publish-skip a row left out (a detail line). Only the rows shown are read; a list cut at a limit names its full count in data-publish-all.
function handBuilt(table: Element): CollectedTable {
  const head = [...table.querySelectorAll(':scope > thead > tr:first-child > th')]
  const columns = head.map((cell) => ({ label: textOf(cell), ...(cell.classList.contains('align-right') ? { align: 'right' as const } : {}) }))
  const lines = [...table.querySelectorAll(':scope > tbody > tr')].filter((row) => !row.hasAttribute('data-publish-skip'))
  const cells = (row: Element) => { const values = [...row.children].flatMap((cell) => { const span = Number(cell.getAttribute('colspan') ?? 1); return [textOf(cell), ...Array.from({ length: Math.max(0, Math.min(span, 20) - 1) }, () => '')] }); return columns.map((column, index) => cellOf(values[index] ?? '', column.align === 'right')) }
  // The Total row: marked in the body, else the first row of the table's foot. A count of people on the table is the
  // default of every row and of the Total (figures of all the people the table adds up, e.g. a row per month).
  const totalRow = lines.find((row) => row.hasAttribute('data-publish-total')) ?? table.querySelector(':scope > tfoot > tr')
  const shared = peopleOf(table)
  const people = (row: Element) => row.hasAttribute('data-person') ? undefined : peopleOf(row) ?? shared
  const rows = lines.filter((row) => row !== totalRow).map((row) => { const count = people(row); return { cells: cells(row), ...(row.hasAttribute('data-person') ? { person: true } : {}), ...(count !== undefined ? { people: count } : {}) } })
  const totalPeople = totalRow ? people(totalRow) : undefined
  return { name: table.getAttribute('data-publish-name') ?? 'Table', columns, rows, ...(totalRow ? { total: cells(totalRow), ...(totalPeople !== undefined ? { totalPeople } : {}) } : {}), all: Math.max(rows.length, Number(table.getAttribute('data-publish-all')) || 0), filters: [] }
}

// PUB-16: a page whose tabs are published together (Team Capacity) registers them on the element that holds its open
// tab (data-publish-tab-body); collect draws the chosen tabs out of view and reads each (in the order of the tabs).
export interface PublishPart { key: string; label: string }
// filters: those of the tab itself, where it has its own (PUB-11).
export interface CollectedPart extends PublishPart { page: CollectedPage; filters: PageFilter[] }
export interface PublishParts { parts: PublishPart[]; collect: (keys: string[]) => Promise<CollectedPart[]> }
const partsOf = new WeakMap<Element, PublishParts>()
export function registerPublishParts(element: Element | null, parts: PublishParts | null) {
  if (!element) return
  if (parts) partsOf.set(element, parts); else partsOf.delete(element)
}
export function findPublishParts(root: Element | null): PublishParts | null {
  for (const element of root?.querySelectorAll('[data-publish-tab-body]') ?? []) { const parts = partsOf.get(element); if (parts) return parts }
  return null
}
// What a page with tabs shows outside them (its tiles above the tabs): the open tab and the tabs drawn out of view are
// read as parts instead.
export const outsideTabs = '[data-publish-tab-body], .publish-offscreen'

// Everything the page under root shows, in page order (the tiles; then the tables); exclude: the parts read apart.
export function collectPage(root: Element | null, exclude?: string): CollectedPage {
  if (!root) return { tiles: [], tables: [] }
  const kept = (element: Element) => !inPopUp(element) && !(exclude && element.closest(exclude))
  const tiles = [...root.querySelectorAll('.metric-grid > article')].filter(kept).map(tileOf).filter((tile): tile is CollectedTile => Boolean(tile))
  const found = [...root.querySelectorAll('[data-publish-table], table[data-publish-name]')].filter(kept)
  const read = found.map((element) => { const reader = tables.get(element); return reader ? reader() : element.tagName === 'TABLE' ? handBuilt(element) : null }).filter((table): table is CollectedTable => Boolean(table))
  return { tiles, tables: read }
}

// PUB-16: one tab as read, with its own filters (the first element inside it that names them).
export function collectPart(part: PublishPart, root: Element | null): CollectedPart {
  const named = root?.querySelector('[data-publish-filters]')
  let filters: PageFilter[] = []
  try { filters = readPageFilters(JSON.parse(named?.getAttribute('data-publish-filters') ?? '[]')) } catch { /* none named */ }
  return { ...part, page: collectPage(root), filters }
}
