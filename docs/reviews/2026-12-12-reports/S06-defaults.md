# S06 — View definitions, tables, pivots, shared UI primitives — Design Defaults review

Role: Design Defaults (`docs/reviews/README.md`). Read-only; no repository file was changed.

## 1. Files read

| File | Coverage |
|---|---|
| /home/user/Test/src/viewDefinitions.ts | read in full (443 lines) |
| /home/user/Test/src/tableViews.ts | read in full (134) |
| /home/user/Test/src/tableGroups.ts | read in full (104) |
| /home/user/Test/src/tableDefaults.ts | read in full (101) |
| /home/user/Test/src/components/TableDefaultsPanel.tsx | read in full (44) |
| /home/user/Test/src/components/DataTable.tsx | read in full (384) |
| /home/user/Test/src/components/columnWidths.tsx | read in full (19) |
| /home/user/Test/src/components/ColumnListEditor.tsx | read in full (72) |
| /home/user/Test/src/components/tableDesign.ts | read in full (6) |
| /home/user/Test/src/nestedGroups.ts | read in full (16) |
| /home/user/Test/src/components/NestedPivot.tsx | read in full (105) |
| /home/user/Test/src/pivotTable.ts | read in full (199) |
| /home/user/Test/src/components/PivotFields.tsx | read in full (57) |
| /home/user/Test/src/stickyScrollbar.ts | read in full (29) |
| /home/user/Test/src/components/StickyScrollbar.tsx | read in full (75) |
| /home/user/Test/src/myViews.ts | read in full (53) |
| /home/user/Test/src/components/MyViewsPanel.tsx | read in full (54) |
| /home/user/Test/src/components/DeleteMyView.tsx | read in full (30) |
| /home/user/Test/src/otherViews.ts | read in full (193) |
| /home/user/Test/src/otherViewsGit.ts | read in full (83) |
| /home/user/Test/src/components/OtherViewActions.tsx | read in full (38) |
| /home/user/Test/src/components/OwnOtherViews.tsx | read in full (110) |
| /home/user/Test/src/viewRemoval.ts | read in full (50) |
| /home/user/Test/src/components/RemoveViewForEveryone.tsx | read in full (57) |
| /home/user/Test/src/components/ViewForEveryone.tsx | read in full (54) |
| /home/user/Test/src/useViewsForEveryone.ts | read in full (37) |
| /home/user/Test/src/viewSources.ts | read in full (15) |
| /home/user/Test/src/viewPageActions.ts | read in full (38) |
| /home/user/Test/src/components/ViewActions.tsx | read in full (63) |
| /home/user/Test/src/components/SearchSelect.tsx | read in full (34) |
| /home/user/Test/src/components/MultiSelect.tsx | read in full (40) |
| /home/user/Test/src/components/Util.tsx | read in full (11) |
| /home/user/Test/src/components/ui.tsx | read in full (261) |

Files outside the slice read only as evidence for a finding (not reviewed): `src/components/QueryView.tsx:1-45,64`,
`src/dashboardPages.ts:391`, `src/useGitStorage.ts:1138-1152`, `src/components/DashboardBlocks.tsx:112-117`,
`docs/UI-STANDARDS.md` §5/§7/§12, `docs/REQUIREMENTS-SPECIFICATION.md` UI-07…UI-37, `docs/KNOWN-ISSUES.md`,
`docs/CODE-REVIEW-BACKLOG.md`.

## 2. Defaults register of the slice

| Location | What it sets | Default value | Documented as | Verdict |
|---|---|---|---|---|
| tableDefaults.ts:25 | `resize`, `reorder`, `chooseColumns`, `wrapToggle`, `densityToggle` | all `true` | UI-08, UI-09, UI-12 ("which features every table offers") | OK |
| tableDefaults.ts:25 | `exportFormats` | `['xlsx','csv']` | UI-10, UI-12 (Excel, CSV, both or none) | OK |
| tableDefaults.ts:25 | `defaultDensity` | `'comfortable'` | UI-09/UI-12 (Comfortable or Compact); panel offers Comfortable first | OK |
| tableDefaults.ts:25 | `defaultWrap` | `false` (one-line cells) | UI-09/UI-12 ("wrapped or not") — no value named | OK (undocumented value) |
| tableDefaults.ts:25 | `excelDateFormat` | `'yyyy-mm-dd hh:mm'` | UI-11 ("e.g. yyyy-mm-dd hh:mm") | OK |
| tableDefaults.ts:25 | `chartDataLabels` | `false` | UI-17 comment at :23 says charts "start with their values written on them" | **Comment contradicts code** → DEF-S06-10 |
| tableDefaults.ts:28-38 | Unknown/invalid shared values | silently fall back to the built-in default, no message | UI-12 "unknown values dropped when read" | OK |
| tableDefaults.ts:31 | Order of `exportFormats` after normalisation | the file's order (`[...new Set(...)]`), not fixed xlsx→csv | not documented | Low → DEF-S06-11 |
| tableDefaults.ts:77 / tableViews.ts:111 | Per-person layout storage key | `demand-planning-table-layout-v1:<id>` — **two different shapes on one key** | UI-08 (one entry per table) | **Bug** → DEF-S06-01 |
| tableDefaults.ts:88-91 | Column order when a view does not know a column | saved order first, unknown columns appended and shown | UI-22 | OK |
| tableDefaults.ts:94-101 | Cell sort order of blanks | blanks last ascending, **first** descending | tableGroups.ts:32 keeps "(blank)" last always; UI-25 "(blank)" last | Low → DEF-S06-09 |
| tableDefaults.ts:70 | Export Total row label | `'Total'` | DSH-14 | OK |
| DataTable.tsx:132 | `groupFilter` | `false` (no Group by / Filter by column) | UI-25, LIM-103 | OK |
| DataTable.tsx:132 | `filterByColumn` | `true` when groupFilter is on | UI-35 | OK |
| DataTable.tsx:132 | `defaultGroupBy` | `undefined` → no grouping | UI-37, §12 "Grouping: none unless named" | OK |
| DataTable.tsx:132/153-156 | Default sort when no view and no `defaultSort` | **none** — rows in the order given, no sort shown in a header | UI-STANDARDS §12 "Sort: newest first… the default sort shows in the header" | **Mismatch** → DEF-S06-06 |
| DataTable.tsx:155 | A view's sort on a column that is gone / not sortable | ignored, falls back to the table's `defaultSort` | UI-22 | OK |
| DataTable.tsx:228 | Hidden columns when the view has no `hidden` | the columns marked `defaultHidden` | UI-08 ("a column may start hidden") | OK for a new viewer; **drifts** → DEF-S06-02 |
| DataTable.tsx:230 | Density when the view has none | `defaults.defaultDensity` | UI-09 | OK |
| DataTable.tsx:147 | Wrap when the view has none | `defaults.defaultWrap` (`false`) | UI-09 | OK |
| DataTable.tsx:146/columnWidths.tsx:2,4 | Column width | no width (automatic); minimum 48 px when dragged; widths are per person in their browser and shared only by Save view for everyone | UI-08, UI-20, UI-22 (48–2000 px) | OK |
| tableViews.ts:29-32 | View guards | ≤300 columns, id ≤200 chars, width 48–2000, filter text ≤200 | UI-22, UI-28 | OK |
| DataTable.tsx:132/232/371 | Row limit | `limit` undefined → every row drawn; with a limit the line "Showing the first N of M rows; search or filter to narrow, or Export for all" | §5 "a cut list always says so" | OK (no silent truncation) |
| dashboardPages.ts:391 (read by NestedPivot.tsx:22) | Pivot / dashboard-block row limit | `tableLimit = 10` outer rows, with "Show all (+N more)" and "{shown} of {total}" | CHT-77/CHT-81 | OK |
| pivotTable.ts:32 | Pivot draw caps | 2 000 value cells, 200 value columns; `capped` message names what was left out | CHT-81, LIM-104 | OK |
| pivotTable.ts:38-43 | Measure of an empty group | `count`/`distinct` → 0, `sum` → 0, `average`/`min`/`max` → `null` (shown as blank, not 0) | CHT-76 | OK — blanks are not averaged as zero |
| pivotTable.ts:46-48,109-116 | Default bucket order | option order / date / natural name; `(none)` then `Other` last; outer rows largest-first only with `sort === 'value'` | CHT-77 | OK |
| pivotTable.ts:104-107 | Subtotals / Total | a Subtotal column per outer value and a Total column, always present | CHT-74…CHT-76 | OK |
| nestedGroups.ts:13 | Nested group order | natural order, `''` (blank) last | QV-37 | OK |
| tableGroups.ts:7 | Group levels | at most 4 | UI-25 | OK |
| tableGroups.ts:60 | `groupLines` limit | `Infinity` (draw everything) unless a limit is given | UI-25 | OK |
| tableGroups.ts:80-81 / DataTable.tsx:201-204 | Groups open or closed at the start | **open**, unless the view for everyone says `startCollapsed`; per visit, never saved | UI-27, UI-28 | OK |
| DataTable.tsx:189,213 | Column filters at the start | none (`{}`); invalid/unknown column filters dropped | UI-26, UI-28 | OK |
| DataTable.tsx:211 | Filter row shown at the start | hidden until "Filter by column" (or a filter is set) | §5 | OK |
| DataTable.tsx:265-275,369 | Group-row blank label | `'(blank)'`; Total label `'Total'` | UI-25, §5 | OK |
| DataTable.tsx:278-279,306 | What Export writes by default | the shown columns (a grouped-by column even while hidden) and the rows **visible** (closed groups left out, with a note), all rows beyond the drawn limit | UI-10, UI-25, UI-29 | OK |
| DataTable.tsx:302-304 | Export file name | `exportName` (sample prefix if any) with every non-`\w.-` run replaced by `-`; `.xlsx`/`.csv`; sheet name cut to 31 chars | UI-10, OND-67 | OK |
| DataTable.tsx:309 | Export offered | only with `exportName` **and** the right `data.export`; otherwise no Export button | CON-94 | OK (fail closed) |
| DataTable.tsx:314/346 | "Start collapsed" tick in Save view for everyone | pre-ticked when the current view for everyone has it, else off | UI-28 "off by default" | Low mismatch → DEF-S06-07 |
| DataTable.tsx:313-314 | Scope of a table view the viewer changes | the viewer's **own** view in their browser; nothing shared unless a Tool Owner presses Save view for everyone | UI-20, UI-21 | OK — nothing shared by default |
| useViewsForEveryone.ts:14 | Who may save a view for everyone | `canSetDefault && !viewOnly && saveDefaults` — fail closed, nothing offered otherwise | UI-20 | OK |
| ViewForEveryone.tsx:30-35 | Clear the view for everyone | confirmed in a pop-up; Save is one press, no pop-up (except grouped tables) | UI-20, UI-28 | OK |
| TableDefaultsPanel.tsx:13 | Audit actor of a shared defaults change | hard-coded `'u-owner'` | UI-12 "audited" | **Wrong actor** → DEF-S06-04 |
| TableDefaultsPanel.tsx:17,41 | Confirmation before a change that hits every table for everyone | none (a tick or "Reset to the built-in defaults" applies at once) | UI-12 (no confirmation named) | Improvement → DEF-S06-05 |
| tableDesign.ts:5 | Fallback when no provider is mounted | the built-in `tableDefaults` | UI-12 | OK |
| MultiSelect.tsx:8 | Meaning of an empty selection | everything (`emptyLabel = 'All'`); nothing pre-ticked; `selectAll = true`, `search = false`, `disabled = false` | §7, §12 ("other people's items start unticked") | OK |
| MultiSelect.tsx:24-26 | Values whose option is absent | silently dropped from the summary and from the next `onChange` | not documented | **Bug** → DEF-S06-03 |
| SearchSelect.tsx:6 | Pre-selected option / empty text | nothing pre-selected (`value` comes from the caller); `empty = 'Nothing matches'` | §12 ("with several, nothing is chosen") | OK — it is a one-of picker, so "empty = nothing" is right here and does not contradict MultiSelect's "empty = all" (different component types, §7) |
| DataTable.tsx:216-223 | "Select every row shown" | every **visible** row that is not blocked; nothing ticked at the start | UI-29, UI-31 | OK today; wrong with `limit` → DEF-S06-08 |
| DataTable.tsx:335 | Reset layout | back to the view for everyone, else the table's built-in view (and groups re-open) | UI-08, UI-28, UI-37 | OK |
| stickyScrollbar.ts:23 | `minShown` before the sticky bar appears | 48 px | UI-24 (no value named) | OK |
| NestedPivot.tsx:22-25 | Pivot start | `drill = true`, `currency = ''`, nothing collapsed (all groups open), `all = false` | CHT-77, CHT-80 | OK |
| NestedPivot.tsx:49-50 | Order of the two buttons | **Collapse all, then Expand all** | §5 and DataTable.tsx:322 put Expand all first | Low mismatch → DEF-S06-12 |
| PivotFields.tsx:14,27 | Pivot fields at the start | rows default to `insight.category`; columns "— None —" | CHT-78 | OK |
| PivotFields.tsx:40-43 | Field count caps | `maxPivotRows` (3) / `maxPivotColumns` (2), named in the disabled reason | CHT-78 | OK |
| ColumnListEditor.tsx:14,21-25,26 | New column editor defaults | words "column"; types `onDemandTypes`; description optional, max `maxDescription`, 2 rows; `max` undefined → no cap | OND-05, OND-06 | OK |
| myViews.ts:40 | A new My view | `role: 'reference'`, `showInMenu: true`, `mine: true`, `token: ''`, read-only, never shared | SET-17 | OK — personal by default |
| myViews.ts:47-53 | Backups / cloud snapshots | My views' data stripped (`withoutMyViews`), and `useGitStorage.ts:1145` skips `profile.mine` snapshots | SET-17, CR-PB-03 | OK (re-checked, see §4) |
| viewDefinitions.ts:16,25 | What a shared views file carries | a fixed key list; `creatorEmail` never written, an email in the file ignored; personal views (`mine`) never written | CON-80, CON-141 | OK — personal data opt-out by default |
| viewDefinitions.ts:51 | PAT used on restore | the view's own PAT only on the same server; a typed PAT only for its own server; else none (view restored without a PAT) | AR-005, CON-141 | OK (narrowest) |
| viewDefinitions.ts:103,201 | Which connections Git enforces over a local change | streams and data sets; `time-tracking` stays personal | CON-143 | OK |
| viewDefinitions.ts:152-156,160 | First sync from another repository | changes nothing here, only adds what is new | GIT-26 | OK (safe default) |
| viewDefinitions.ts:215 | Removal of connections gone from Git | never when the file lists no connections | CON-86 | OK |
| viewDefinitions.ts:430-436, otherViews.ts:117-124, viewPageActions.ts:23-28 | Rights for a shared removal / assign / export delete | fail closed: '' only when allowed, Git connected, token writable, not sample, not View as | CON-109, CON-123, CON-118 | OK |
| viewPageActions.ts:17 | Delete item on a view page | only for the person's **own** view; a shared view gets none | SET-19, CON-116 | OK |
| otherViews.ts:30-32 | What stays in the shared setup | Time Writing, streams and data sets only; every other view is personal | CON-119 | OK |
| otherViews.ts:115 | Who sees the unassigned list | admins only, never in View as | CON-123 | OK |
| ui.tsx:163 | Modal defaults | `wide/full/blocking = false`, `form = true` (a click beside it does not close a form) | UI-19, UI-30 | OK |
| ui.tsx:75,112,133 | `Metrics compact = true`, `Segmented` first usable option as Tab stop, `Notice tone = 'info'` | as coded | §7, §8, §9 | OK |
| Util.tsx:7 | `unit = true` (% shown) | as coded | §5 | OK |
| ViewActions.tsx:16 | `⋯` menu | hidden when there is no item; first enabled item focused | §10, OND-61 | OK |

## 3. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| DEF-S06-01 | Bug | Medium | src/tableDefaults.ts:76-85 (with src/tableViews.ts:111 and src/components/QueryView.tsx:27,64) | Two different default-layout shapes are stored under **one** localStorage key, so a one-time migration can wipe a person's saved widths, Wrap text, sort, grouping and column filters for that table. `tableDefaults.readLayout/saveLayout` use `demand-planning-table-layout-v1:${id}` with `{order,hidden,density}`; `tableViews.writeOwnView` uses the same key for the whole `TableView`. | `tableDefaults.ts:77` `const layoutKey = (id: string) => \`demand-planning-table-layout-v1:${id}\`` and `tableViews.ts:111` the identical expression; `QueryView.tsx:27` `const id = \`query:${name}\`, current = readLayout(id); if (current.order \|\| current.hidden) return; … saveLayout(id, { ...current, …hidden, …order })` while the table is `<DataTable id={\`query:${name}\`} …>` (`QueryView.tsx:64`). Sequence: a viewer of a query view drags a column edge (widths saved in the TableView) or sorts it, has legacy `hiddenColumnsKey`/`columnOrderKey` entries and no order/hidden in the new key; at the next mount `saveLayout` writes `{order,hidden,density}` only → `widths`, `wrap`, `sort`, `groupBy`, `filters` are gone. | Delete `readLayout`/`saveLayout`/`TableLayout` from `tableDefaults.ts` and do the one-time carry-over through `readOwnView`/`writeOwnView` (merging into the existing `TableView`), or give the legacy helper a key of its own. | High |
| DEF-S06-02 | Weak Design | Medium | src/components/DataTable.tsx:228 | The `defaultHidden` default only applies while the applicable view has no `hidden` list at all. Everyone who has an own view (or a view for everyone) saved **before** a column was added sees that new column even when the table marks it `defaultHidden` — the opposite of the intended default, and for columns hidden because they are noisy or personal (e.g. document names, person columns) the change shows them without anyone asking. | `const hidden = defaults.chooseColumns ? (layout.hidden ?? ordered.filter((column) => column.defaultHidden).map((column) => column.id)).filter(…)` — a saved `hidden: [...]` replaces the built-in default wholesale; `fitTableView` (tableViews.ts:83-93) only drops unknown ids, it never adds a new `defaultHidden` id. | Add ids that are `defaultHidden` and that the view predates (not in `order` and not in `hidden`) to the hidden set, or record in the view which columns it knew. | High |
| DEF-S06-03 | Bug | Medium | src/components/MultiSelect.tsx:24-26 | A selected value whose option is not in the current `options` is silently dropped from the control's own state and written away on the next tick — a filter narrows without the person doing it. | `const chosen = value.filter((entry) => options.some(([key]) => key === entry))`, then `const toggle = (key) => onChange(chosen.includes(key) ? chosen.filter(…) : [...chosen, key])`. Sequence: a caller whose option list depends on other data (options still loading, or a list narrowed by another filter) → the previously chosen values vanish from the summary ("All" is shown) and the next tick saves `[newKey]` without them. | Keep unknown values in the state (filter them only for the summary and for matching), or report them as "not in the list" as `ColumnListEditor.tsx:58` does for a missing list. | Medium — needs a caller whose `options` change while a value is selected; a console check of one such filter would confirm. |
| DEF-S06-04 | Bug | Medium | src/components/TableDefaultsPanel.tsx:13 | Every change of the shared table defaults is audited with a hard-coded actor, so the audit trail of a setting that changes every table for everyone never names who changed it. | `draft.audits.unshift({ …, actor: 'u-owner', action: 'Update', entity: 'TableDefaults', entityId: 'tables', detail })`. The same literal is used in 10 further files (e.g. `src/releaseSource.ts:462`), so it is a repository-wide pattern, not a one-off. | Record the signed-in person (as the view-for-everyone meta does with `views.who`, `useViewsForEveryone.ts:20`) and treat the fix as repository-wide. | High |
| DEF-S06-05 | Improvement | Medium | src/components/TableDefaultsPanel.tsx:17,41 | A shared write that changes every table for everyone takes one click with no confirmation: each tick box, each pick list and "Reset to the built-in defaults" (which replaces the whole shared object) apply at once. Comparable shared actions in this slice are confirmed in a pop-up (`ViewForEveryone.tsx:33`, `RemoveViewForEveryone.tsx:42`). | `onChange={(event) => change({ [key]: event.target.checked }, …)}` and `onClick={() => change(tableDefaults, 'Reset to the built-in defaults')}`; `change` writes `draft.tableDefaults` straight away. | Confirm at least "Reset to the built-in defaults" in a pop-up naming that it changes every table for everyone. | High |
| DEF-S06-06 | Improvement | Medium | src/components/DataTable.tsx:132,153-156 | There is no built-in default sort: with no `defaultSort` and no saved view, rows keep the order the page passes and no heading shows a sort, against UI-STANDARDS §12 ("Sort: newest first for dated lists, by number for work items, by name otherwise; the default sort shows in the header"). 16 of the 39 `DataTable` uses pass `defaultSort`; the rest start unsorted. | `defaultSort` has no default value in the signature; `const builtInSort = defaultSort ? {…} : null`; `const sorted = useMemo(() => sortValue ? [...rows].sort(…) : rows, …)` — no sort value, no sorting, and `aria-sort` stays `none` for every column (`:358`). Counted with `grep -c "defaultSort=" src/` (16) against 39 files containing `<DataTable`. | Either require `defaultSort` (sort by the first sortable column when it is absent) or record the exception per table; the sort shown in the heading then matches §12. | High |
| DEF-S06-07 | Improvement | Low | src/components/DataTable.tsx:346 | "Start collapsed" is pre-ticked when the current view for everyone has it, while UI-28 states it is "off by default"; a Tool Owner saving a new view keeps a collapse setting they did not choose this time. | `onSave={() => { if (groupFilter) setSavingView({ collapsed: Boolean(everyone?.startCollapsed) }); else saveForEveryone() }}`; the requirement row UI-28 reads "with the option **Start collapsed** (off by default: the groups open expanded…)". | Either start the box off (as documented) or document the carry-over in UI-28. | High |
| DEF-S06-08 | Weak Design | Low | src/components/DataTable.tsx:216,232 | With a row limit, "Select every row shown" would tick rows that are **not** shown: the heading box works on `visible` (every row left after filters) while only `drawn = shownRows.slice(0, limit)` is on screen. No table combines `selection` with `limit` today, so nothing is wrong now, but the next one that does gets a bulk action over hidden rows. | `const shownKeys = selection ? visible.filter((row) => !selection.blocked?.(row)).map(keyOf) : []` against `const drawn = limit ? shownRows.slice(0, limit) : shownRows`; UI-31: the heading box "ticks and unticks only the rows shown". Checked: the two tables with `selection` (`PeoplePanel.tsx:148`, `FixTimeWritingTitles.tsx:71`) pass no `limit`. | Build `shownKeys` from the rows actually drawn, or refuse `selection` together with `limit`. | High (on the code), Low (on today's impact) |
| DEF-S06-09 | Improvement | Low | src/tableDefaults.ts:94-101 | Blank cells sort last ascending but **first** descending, while every grouping in the slice keeps blanks last whatever the order — two different defaults for "where blanks go". | `compareCells`: `if (empty(a) \|\| empty(b)) return empty(a) === empty(b) ? 0 : empty(a) ? 1 : -1`, and `DataTable.tsx:173` applies `sortDesc ? -order : order` to that result; `tableGroups.ts:32` `compareGroupValues` and `nestedGroups.ts:13` keep `''` last unconditionally, as `pivotTable.ts:46` does for `(none)`. | Keep blanks last in both directions (compare emptiness outside the direction flip) so the table and its group rows agree. | High |
| DEF-S06-10 | Bug | Low | src/tableDefaults.ts:23,25 | The comment states the opposite of the default it documents: `chartDataLabels` is `false` while its comment says charts "start with their values written on them". A comment that disagrees with the code is itself a finding. | `chartDataLabels: boolean // UI-17: charts start with their values written on them (each chart can switch its own)` at `:23`, and `chartDataLabels: false` at `:25`; the panel's hint at `TableDefaultsPanel.tsx:39` reads the same way ("every chart shows its values on the bars, lines and slices"). | Reword the comment and the hint to describe the switch, not an on state, or change the default if on was intended (requires a requirement change). | High |
| DEF-S06-11 | Improvement | Low | src/tableDefaults.ts:31 | The order in which Export offers its formats follows the order the shared file happens to hold, not a fixed one, so two repositories can show "Excel, CSV" and "CSV, Excel" for the same setting; `TableDefaultsPanel.tsx:30` always draws Excel first, so the panel and the menu can disagree. | `const formats = Array.isArray(value.exportFormats) ? [...new Set(value.exportFormats.filter(…))] : tableDefaults.exportFormats`, used unchanged by `DataTable.tsx:309,339`. | Normalise to a fixed order (`['xlsx','csv'].filter(…)`). | High |
| DEF-S06-12 | Improvement | Low | src/components/NestedPivot.tsx:49-50 | The pivot's two group buttons are in the opposite order to every other table: Collapse all then Expand all, against `DataTable.tsx:322` and UI-STANDARDS §5 ("Expand all / Collapse all"). | `<button … onClick={() => setCollapsed(new Set(groups))}>Collapse all</button><button … onClick={() => setCollapsed(new Set())}>Expand all</button>`. | Swap them to Expand all, Collapse all. | High |

Severity counts: Critical 0 · High 0 · **Medium 6** (DEF-S06-01…06) · **Low 6** (DEF-S06-07…12).
Category counts: Bug 4 (01, 03, 04, 10) · Weak Design 2 (02, 08) · Improvement 6 (05, 06, 07, 09, 11, 12) · Open Item 0 · Future Item 0.

### Checks that found nothing wrong (stated so the gap is not hidden)

- **No silent truncation.** `DataTable.tsx:371` prints "Showing the first {limit} of {shownRows.length} rows…" whenever
  a limit cuts the list, `NestedPivot.tsx:47,69,70` prints "{shown} of {total}" and names a cap, and
  `DashboardBlocks.tsx:117` passes "{shown} of {total} rows". §5's "a cut list always says so" holds in this slice.
- **Nothing is shared by default.** A viewer's table change goes to their own browser (`DataTable.tsx:141`); every write
  to the shared views defaults needs the right and a press (`useViewsForEveryone.ts:14-26`); "for everyone" is never
  pre-ticked. A new My view is personal and read-only (`myViews.ts:40`), and personal views are filtered out of every
  shared file (`viewDefinitions.ts:25,297,333`, `otherViews.ts:65`).
- **No blank-as-zero average.** `pivotTable.ts:38-43` returns `null` for `average`/`min`/`max` over no measured row and
  counts only `prepare`'s measured rows, so blanks neither raise nor lower an average (the row counts appear as
  `noNumber` at `:131`).
- **MultiSelect vs SearchSelect.** They differ deliberately and correctly: `MultiSelect` is a many-value filter where
  empty means everything (§7, button label "All"), `SearchSelect` a one-of picker where nothing is pre-selected (§12).
  Not reported as a finding.
- **Re-checked KNOWN-ISSUES entries touching the slice.** `KB-91` (multi-select inside a pop-up) — **still fixed**:
  `MultiSelect.tsx:21` listens in the capture phase and Escape returns the focus to the button, and
  `ui.tsx:183,228` let an open list swallow Escape first. `LIM-62` (own view stays in the browser) — **matches the code**
  (`tableViews.ts:111-133`). `LIM-103` (groupFilter switched on per table) — **matches** (`DataTable.tsx:132`
  `groupFilter = false`). `LIM-104` (2 000 numbers drawn, open/closed never saved) — **matches** (`pivotTable.ts:32`,
  `NestedPivot.tsx:24`). `LIM-102` (sticky bar not in a pop-up) — **matches** (`StickyScrollbar.tsx:16`
  `box.closest('[role="dialog"]')`). `OI-22` (Epic pickers) — none of the listed files is in this slice; still open as
  written. `docs/CODE-REVIEW-BACKLOG.md`: no entry names a file of this slice; the one that touches it indirectly,
  `CR-PB-03` / `CR-P1-04` (a personal on-prem view reaching a shared snapshot upload), **does not reproduce here** —
  `useGitStorage.ts:1145` returns early on `profile.mine`, and `myViews.ts:47` strips My views' data from backups
  (`download.ts:30`) and cloud snapshots (`cloudSnapshots.ts:25`).

## 4. Not covered

- Whether each of the 39 `DataTable` call sites passes the sort, limit, status and `defaultGroupBy` that its page's
  requirement names: only the shared component and the call sites quoted as evidence were read (the slice is the
  component, not its users). DEF-S06-06 counts the call sites without judging which sort each should have.
- `prepare` / `bucketsOf` / `grainOf` in `src/onDemandInsights.ts` (outside the slice): the pivot's blank handling and the
  default date grain come from there. The register's "no blank-as-zero" verdict rests on `pivotTable.ts` using
  `prep.prepared` and reporting `prep.noNumber`; the exclusion itself is **not verified** in that file.
- The default of "Show: Selected month / All months" (§7) and the start page: no file of this slice sets either
  (`DataTable` takes rows already narrowed by the page), so there is nothing to judge here.
- Lock days, working days, hours per day and time zones: not set anywhere in this slice. The only time-zone-dependent
  default read here is `asDate` (`tableDefaults.ts:44-54`), which shows an Azure UTC time in the viewer's local time and a
  zoneless time as written — as UI-11 states; whether every page relies on that is outside the slice.
- Runtime proof of DEF-S06-01 and DEF-S06-03 (both traced in code, no browser run). No check was executed
  (`pnpm test`, `tsc -b`, `pnpm lint` were not run) — no finding here rests on a test result.
