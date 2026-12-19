---
name: ui-tables
description: How to build any list of records in the Demand Planning app — DataTable inside TablePanel with sortable headers, Export, Columns, counts, empty message, right-aligned numbers with units in headers, the Actions column, sticky headers and scroll bar, Group by / Filter by column, selection for bulk actions (UI-STANDARDS §5). Use whenever rows of data are shown.
---

# Tables (UI-STANDARDS §5)

## Building blocks

- `DataTable` — `src/components/DataTable.tsx` (the one table of the app)
- `TablePanel` — `src/components/ui.tsx` (heading, `count`, `action`, `empty`)
- `WriteBlocked` — `src/components/ui.tsx` (one reason line above a table of row buttons)

`DataTable` props you will use most: `id` (stable, required — viewer choices are kept under it), `columns`, `rows`,
`rowKey`, `exportName` (no name → no Export), `toolbar`, `status`, `limit`, `defaultSort`, `empty`, `totals`,
`onRowOpen` + `rowLabel` (drawer, see `ui-drawers`), `selection` (bulk tick boxes), `groupFilter` (left out: Group by only, on by default,
UI-61; `true`: Group by and Filter by column; `false`: opt out), `filterByColumn` (with `true`, false: Group by only), `defaultGroupBy` (a built-in grouping the product owner named), `oneLine` (all the controls on one line, UI-40), `actions` (the table's own action buttons, e.g. ↻ read again — first among Columns / density / Export on the right), `columnsExtra` (the table's own settings of its columns, drawn in the Columns list — the "Formula columns…" button of a view's and a Release page's table, QFC-03), `groupTotals` (group subtotals), `expand`, `subRows`, `onShown` (the rows as shown and whether a sort or grouping orders them — for row ↑ ↓ that act on a saved order: disable them with the reason while `sorted` or `grouped`). Column (`DataColumn<T>`): `id`, `label`, `value`, `render`, `align`, `sortable`, `emptyLast` (a row without a value stays last in either direction), `mark` (a short mark such as ƒx before the heading and in the Columns list; never exported), `export`,
`defaultHidden`, `hint`, `firstSortDesc`, `fixed`, `shown`, `groupable`, `filterOptions`, `cellClassName` (a class for a body cell, the row-part highlight).

## Rules

- **Every list of records** = `DataTable` in a `TablePanel`. You get sorting, Export (Excel / CSV), Columns, resizing, wrap, density, the "Showing the first N of M" line, the empty message, the sticky header and the **sticky horizontal scroll bar** — never build any of them yourself.
- A hand-built `<table>` only for a **small fixed grid** (a matrix, a settings list of up to ~10 rows); it still follows the rules below.
- **Numbers**: `align: 'right'` (or class `num` on a hand-built grid). The **unit goes in the header** — `Planned (h)`, `Share (%)` — never in the cells.
- **Empty**: a sentence ending with a full stop — "No releases in November 2026."
- **Count**: "{shown} of {total} {items}" — "12 of 40 releases". A cut list always says so.
- **Row actions**: last column, headed **Actions**: **Edit** (`ghost`), **Open →** (`text-button`), **Remove** (`text-button danger-text`). Set `sortable: false, export: false` on it.
- **Missing permission on row buttons**: one `WriteBlocked` line above the table; each row button disabled with the same reason as `title`.
- **Sort default**: newest first for dated lists (`firstSortDesc` / `defaultSort: { id, desc: true }`), by number for work items, by name otherwise (see `ui-defaults`).
- **Filters of the table**: the page's filter bar goes in `toolbar` (a `button-row` group, see `ui-tabs-filters`).
- **Group by on every table** (UI-61): every `DataTable` has **Group by** by default — nothing to pass. It stands in the table's filter row and folds with it (after Reset filters; a table without `toolbar` gets a "Group the table" row of its own) and offers the columns whose values repeat — never a right-aligned figure; `groupable: true` offers a column anyway, `groupable: false` never. No column to offer: no control.
- **Group by ignores case** (UI-62): `DataTable` groups values that differ only in case or surrounding spaces together, labelled with the spelling most rows use, and offers each pick-list value once — give the rows as they are; never lower-case or trim them for grouping.
- **Opt out** with `groupFilter={false}` where grouping makes no sense: a matrix (rows by month or category with totals), a table that draws its own group, tree or total rows (`group`, `subRows`), a key-value or one-row table, and **every table inside a `Modal` or `Drawer`** (no filter rows in pop-ups). Name the opt-out in the pull request.
- **Filter by column**: switch on with `groupFilter` (true); never build your own. Give list columns `filterOptions`, and `groupable: false` on ID columns (and on numbers, dates and names — one group per row). No grouping by default.
- **Group by on the filters' line** (UI-37): with `filterByColumn={false}` and the filters as `toolbar`, `DataTable` draws Group by / then by / Expand all / Collapse all on the filters' line after Reset filters (wrapping) — nothing to do on the page; never place Group by yourself. A table with Filter by column keeps the Group by row; a table with Group by only and no filter bar gets a filter row of its own (UI-61).
- **Cells, headings and row actions** (UI-43): `DataTable` centres the cells, bottom-aligns the headings and keeps a heading's ⓘ beside its label (`data-table-head`); the buttons of a row's Actions column go in a `button-row` (or one `ghost` button) in the cell and get `--row-action-height` (28 px) from the shared rule — never a height, margin or `vertical-align` of your own.
- **Controls on one line** (UI-40): a table with Filter by column whose filters are its `toolbar` may pass `oneLine` (the records pages): `DataTable` lays the filters, Filter by column, Group by and Columns / Wrap text / density / Export on one wrapping line at `--control-height`; give its `MultiSelect`s `inlineLabel` ("Status: All"). A button that acts on the whole table (↻ read again) goes in `actions`, never on a line of its own above the table. Never lay the line out on the page.
- **Default grouping** (UI-37): none, unless the product owner named one — then `defaultGroupBy={['role', 'region']}` (column ids, outermost first); a saved grouping, No grouping included, wins.
- **Group subtotals** (UI-35): a table of figures passes `groupTotals={(rows) => values}` — values by column id (as `totals.values`); with a `totals` row use the same sum function for both, so the groups add up to it. A page with its own filter bar that its tiles and Total row follow sets `filterByColumn={false}` (Group by only). Group rows are never exported.
- **Row-part highlight** (UI-36): to tint some cells of a row, give each of those columns `cellClassName={(row) => …}` returning a band-tint class (`band-tint band-tint-warning | over | balanced`, see `ui-kpi-charts`) — never a style, never cells chosen by position. It applies to body rows only and is never exported.
- **Bulk selection**: `selection={{ selected, onChange, label, blocked }}`; `blocked(row)` returns why a row cannot be ticked.
- Inside a `TablePanel` the toolbar, first column and read-only line align with the panel title automatically — do not add padding.

## Pattern

```tsx
import { DataTable, type DataColumn } from '../components/DataTable'
import { TablePanel, WriteBlocked } from '../components/ui'

const { why } = useWriteBlock()
const blocked = why('release.edit')
const columns: DataColumn<Release>[] = [
  { id: 'name', label: 'Release name', value: (r) => r.name },
  { id: 'approved', label: 'Approved', value: (r) => r.approved, firstSortDesc: true },
  { id: 'documents', label: 'Documents', value: (r) => r.documents.length, align: 'right' },
  { id: 'planned', label: 'Planned (h)', value: (r) => r.planned, align: 'right' },
  { id: 'actions', label: 'Actions', sortable: false, export: false, render: (r) => <div className="button-row">
    <button type="button" className="ghost" disabled={Boolean(blocked)} title={blocked || undefined} onClick={() => edit(r)}>Edit</button>
    <button type="button" className="text-button" onClick={() => open(r)}>Open →</button>
  </div> },
]

<TablePanel title="Releases" info="One row per release approved in the month." count={`${shown.length} of ${rows.length} releases`}>
  <WriteBlocked reason={blocked} />
  <DataTable id="dp-releases" columns={columns} rows={shown} rowKey={(r) => r.id} exportName="DP releases"
    defaultSort={{ id: 'approved', desc: true }} empty="No releases in November 2026." />
</TablePanel>
```

## Do not

- A hand-built `<table>` for a list of records, or your own sort / export / scroll bar / group / filter code.
- Units in cells ("12 h"), left-aligned numbers, an empty message without a full stop.
- Other count wordings ("Total: 12", "12 items found") or a silent cut list.

## Checklist

- [ ] `DataTable` in `TablePanel` with a stable `id`.
- [ ] Numbers right-aligned, units in headers.
- [ ] Cell highlights via `cellClassName` with a band-tint class only.
- [ ] Count "{shown} of {total} {items}"; empty sentence with full stop.
- [ ] Actions column last (Edit / Open → / Remove), not sortable, not exported.
- [ ] Default sort follows `ui-defaults`; no `defaultGroupBy` unless the product owner named the grouping.
- [ ] Group by left on (default) or `groupFilter={false}` for a matrix, own group / tree / total rows, a key-value table or a table in a pop-up; ID, key and name columns not offered (`groupable: false` where their values can repeat).
