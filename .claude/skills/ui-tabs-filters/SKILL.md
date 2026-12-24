---
name: ui-tabs-filters
description: How to build tabs, filter bars and period controls in the Demand Planning app — SectionTabs for sections, ResultTabs for views of one result, MultiSelect, segmented controls, search, Reset filters and the "Show: Selected month / All months" toggle (UI-STANDARDS §7). Use for any tab row, filter or period choice.
---

# Tabs and filters (UI-STANDARDS §7)

## Building blocks

- `SectionTabs` — `src/components/SectionTabs.tsx` (sections of a page; `page` is the page's `SettingsTab` key from `src/settingsTabs.ts`; `sections: { key, label, node }[]`; remembered per page)
- `ResultTabs` — `src/components/ResultTabs.tsx` (views of one result, e.g. Releases | Source data (n); remembered per page)
- `MultiSelect` — `src/components/MultiSelect.tsx` (a filter with several values; nothing ticked = All; `inlineLabel` puts the label inside the button — "Status: All" — on a `oneLine` table's line, UI-40)
- `.segmented` — `src/fresh.css` (two to four exclusive options, `role="radiogroup"`, buttons with `role="radio"` and `aria-checked`)
- `Segmented` — `src/components/ui.tsx` (the segmented control with the keyboard of a radio group: one Tab stop, ← → ↑ ↓ Home End choose, disabled options skipped and greyed; `label`, `options: { key, label, disabled?, title? }[]`, `value`, `onChange`). New segmented controls use it; the hand-built ones are brought onto it area by area
- `.inline-select` — `src/fresh.css` (a labelled `<select>` inside a toolbar, e.g. Group by)
- `FilterBar` — `src/components/FilterBar.tsx` (the one filter row, UI-49: one line, ▾ More filters, Reset filters kept in view, ▾ (Fold the filters) folds it, remembered by `id`; `DataTable` wraps its `toolbar` in it — never wrap it again)

## Rules

- **Sections of a page** → `SectionTabs`. **Views of one result** → `ResultTabs`. **Above 7 sections** → `SectionIndex` (the index on the left, UI-63). Never another tab implementation. A new tab of a built-in page is added to `src/pageTabList.ts`, so Search finds it (NAV-105). **At most three navigation layers** — menu group → page → tab (UI-STANDARDS §7, UI-63); a page's setup is its last tab, **Setup**. A page with one view has no tabs; 7 tabs at most as a tab row; above 7, a section index on the left (items grouped in sections, a filter box on top; 8–20 items: sections open, collapsible and remembered per person; over 20: collapsed except the current item's section); every tab's name is registered for the menu search, Ask the app and Home's jump links. Never a tab row under a tab: views of one thing (Data · Insights, Table · Source, Table · Chart) are a `Segmented` switch in the panel's action slot. (Tool Validations' two nested Table · Source rows are the only ones left, until the menu redesign; `tests/ui-three-layers.test.mjs` fails on a new one.)
- The chosen tab is clearly highlighted and remembered per page (both blocks do it). **Tabs look like tabs** (UI-44): the one look is the shared `.overview-tabs` / `.backlog-tab` rule in `src/fresh.css` (rule under the row, boxed tabs, tinted inactive tabs, the chosen tab on the surface with an accent bar via `aria-selected`, hover tint, focus ring; tokens only) — a tab row you build uses `SectionTabs` / `ResultTabs`, or a `div.overview-tabs` with `role="tablist"` and `role="tab"` + `aria-selected` buttons of class `backlog-tab`; never colours, borders or underlines of your own.
- **One filter bar** under the panel heading, in this order: `MultiSelect` filters → segmented controls → search box **last** → **Reset filters** (`ghost`) at the end. Every control is **36 px high** (`--control-height`) with its label above (or beside it), bottoms aligned on one row — set by **one shared rule** in `src/fresh.css` (UI-43) that lists the row classes (`pir-filters`, `people-filters`, `dash-filters`, `compact-filters`, `data-table-toolbar` …, and every `button-row` with `role="group"`); you never set a height on a field or button of a row, and a button label never wraps. A new kind of row is added to that list (and to the sweep `e2e/ui-filter-rows.e2e.mjs`), not given a height of its own. Not in pop-ups, drawers and table cells. The wording is "Reset filters", never "Clear filters".
- **A table's filters** go in the `DataTable` `toolbar` (UI-STANDARDS §7): one `button-row` with `role="group"` and `aria-label="{Table} filters"`, on the table's toolbar line before Columns / Export, wrapping — never a separate bar between the panel heading and the table. Filter the rows you give the table, so its count, the tiles and a Total row follow. With Group by only (every table by default, UI-61, or `filterByColumn={false}`), `DataTable` puts Group by on this line after Reset filters (UI-37; Team Capacity); a table without filters gets a filter row of Group by alone — never place Group by yourself. With `oneLine` (UI-40; the records pages) Filter by column, Group by and the table's actions join this line too, every control `--control-height` tall, the filters with `inlineLabel`. Pages still to convert: Version history; People, PI Review, My PI Review (own wrappers).
- **Epic filter**: the Epic picker of UI-STANDARDS §3 — `MultiSelect` with `search`, options "#id title" (see `ui-forms`).
- **Period**: the top-bar month is the default everywhere. A page needing another period offers **one** control: the segmented toggle **Show: Selected month / All months** (not a drop-down repeating the month), or one period picker — the same on every page.

## Pattern — filter bar

A table's filters (the wrapper is the table's `toolbar`):

```tsx
<DataTable id="dp-releases" columns={columns} rows={shown} rowKey={(r) => r.id} exportName="DP releases"
  toolbar={<div className="button-row" role="group" aria-label="Release filters">
    <MultiSelect label="Stream" options={streams.map((s) => [s.key, s.name])} value={chosen} onChange={setChosen} />
    <input type="search" placeholder="Search…" aria-label="Search releases" value={text} onChange={(e) => setText(e.target.value)} />
    <button type="button" className="ghost" onClick={resetFilters}>Reset filters</button>
  </div>} />
```

A page's filters (not of one table, e.g. a period bar):

```tsx
<div className="button-row" role="group" aria-label="Release filters">
  <MultiSelect label="Stream" options={streams.map((s) => [s.key, s.name])} value={chosen} onChange={setChosen} />
  <Segmented label="Show" value={show} onChange={setShow} options={[{ key: 'month', label: 'Selected month' }, { key: 'all', label: 'All months' }]} />
  <input type="search" placeholder="Search…" aria-label="Search releases" value={text} onChange={(e) => setText(e.target.value)} />
  <button type="button" className="ghost" onClick={resetFilters}>Reset filters</button>
</div>
```

A page's filter row (not a table's) is a `FilterBar` (UI-49) around those controls: `<FilterBar id="page:<page key>" label="Release filters">…</FilterBar>` — it gives the row its group, one line, More filters and the fold. Do not invent a new wrapper class.

## Pattern — tabs

```tsx
<SectionTabs page="mappings" sections={[{ key: 'owners', label: 'Product Owners', node: <ProductOwnersPanel /> }, { key: 'members', label: 'Team members', node: <TeamTree /> }]} />
<ResultTabs id="dp-releases" main={<ReleasesTable />} raw={<SourceTable />} rawCount={source.length} />
```

## Do not

- Hand-built tab rows, chip styles or a new Region-filter form.
- "Clear filters"; a search box anywhere but last; several period controls on one page.

## Checklist

- [ ] A remembered tab, period or filter is read and saved with `pageMemory` (UI-87), never with localStorage directly.
- [ ] Three layers at most (group → page → tab); views of one thing are a `Segmented` switch, never a nested tab row (UI-63).
- [ ] No tabs on a one-view page; 7 tabs at most as a row, above 7 a left section index with a filter box (open up to 20 items, collapsed above 20); a new tab is findable in Ctrl K, Ask the app and Home (UI-63).

- [ ] `SectionTabs` / `ResultTabs` only; no tab styling of your own (UI-44) — the chosen tab is marked with `aria-selected`.
- [ ] A new segmented control is `Segmented` (arrow keys, one Tab stop); a disabled option has its reason in visible text next to it.
- [ ] Filter bar order: MultiSelect → segmented → search → Reset filters.
- [ ] Every control of the row is 36 px (`--control-height`) from the shared rule — no `height`, `min-height`, `line-height` or padding tricks on a field or button of a row; the row is a `button-row` group (or a listed row class) so the rule reaches it.
- [ ] A table's filter bar is its `DataTable` `toolbar` (a `button-row` group), not a bar above the table; a page's filter row is a `FilterBar` (UI-49); the label of Reset filters is exactly "Reset filters" (the row keeps it in view).
- [ ] Period defaults to the top-bar month; one period control at most.
- [ ] An Epic filter is `MultiSelect` with `search` and "#id title" options.
