# S06 — Tester report (view definitions, tables, pivots, shared UI primitives)

Role: **Tester** (what is not proven). Read-only; nothing under `/home/user/Test` was changed.
Checks run: `node --test` on all 14 unit test files of the slice — **78/78 pass** (1.8 s). E2E not run (needs a build);
judged by reading.

## 1. Files read

### Source (33) — each read in full
| File | |
|---|---|
| `src/viewDefinitions.ts` (443) | read in full |
| `src/tableViews.ts` (134) | read in full |
| `src/tableGroups.ts` (104) | read in full |
| `src/tableDefaults.ts` (101) | read in full |
| `src/components/TableDefaultsPanel.tsx` (44) | read in full |
| `src/components/DataTable.tsx` (384) | read in full |
| `src/components/columnWidths.tsx` (19) | read in full |
| `src/components/ColumnListEditor.tsx` (72) | read in full |
| `src/components/tableDesign.ts` (6) | read in full |
| `src/nestedGroups.ts` (16) | read in full |
| `src/components/NestedPivot.tsx` (105) | read in full |
| `src/pivotTable.ts` (199) | read in full |
| `src/components/PivotFields.tsx` (57) | read in full |
| `src/stickyScrollbar.ts` (29) | read in full |
| `src/components/StickyScrollbar.tsx` (75) | read in full |
| `src/myViews.ts` (53) | read in full |
| `src/components/MyViewsPanel.tsx` (54) | read in full |
| `src/components/DeleteMyView.tsx` (30) | read in full |
| `src/otherViews.ts` (193) | read in full |
| `src/otherViewsGit.ts` (83) | read in full |
| `src/components/OtherViewActions.tsx` (38) | read in full |
| `src/components/OwnOtherViews.tsx` (110) | read in full |
| `src/viewRemoval.ts` (50) | read in full |
| `src/components/RemoveViewForEveryone.tsx` (57) | read in full |
| `src/components/ViewForEveryone.tsx` (54) | read in full |
| `src/useViewsForEveryone.ts` (37) | read in full |
| `src/viewSources.ts` (15) | read in full |
| `src/viewPageActions.ts` (38) | read in full |
| `src/components/ViewActions.tsx` (63) | read in full |
| `src/components/SearchSelect.tsx` (34) | read in full |
| `src/components/MultiSelect.tsx` (40) | read in full |
| `src/components/Util.tsx` (11) | read in full |
| `src/components/ui.tsx` (261) | read in full |

### Tests (22) — each read in full
`tests/view-definitions.test.mjs`, `tests/table-views.test.mjs`, `tests/table-groups.test.mjs`,
`tests/table-defaults.test.mjs`, `tests/nested-groups.test.mjs`, `tests/pivot-table.test.mjs`,
`tests/sticky-scrollbar.test.mjs`, `tests/my-views.test.mjs`, `tests/other-views.test.mjs`,
`tests/views-remove.test.mjs`, `tests/view-sources.test.mjs`, `tests/view-page-actions.test.mjs`,
`tests/ui-field-contrast.test.mjs`, `tests/ui-skills.test.mjs`, `e2e/pivot-table.e2e.mjs`,
`e2e/table-group-filter.e2e.mjs`, `e2e/table-sticky-scroll.e2e.mjs`, `e2e/own-other-views.e2e.mjs`,
`e2e/views-for-everyone.e2e.mjs`, `e2e/remove-views-for-everyone.e2e.mjs`, `e2e/delete-view-on-page.e2e.mjs`,
`e2e/row-drawer.e2e.mjs` — all read in full.

## 2. Function-to-test map

`pnpm test` + E2E. "none" = no test reaches it (checked with `git grep` over `tests` and `e2e`, not only the slice's own
test files).

### `src/pivotTable.ts` (arithmetic)
| Export / branch | Proved by |
|---|---|
| `pivotData` count / sum / average / min / max / distinct | pivot-table.test.mjs:33-81 |
| `measured` sum-with-no-rows → `0`, average-with-no-rows → `null` | :77-80 (average only; sum-0 only implicitly via `heads`) |
| `measured` min / max with no measured row → `null` | **none** |
| `measured` `count`/`distinct` with no acc (`?? 0`) | :66-67 (0 cells present) |
| text / non-numeric value in a summed column (`noNumber`) | :62 (count of skipped rows only; no assertion that a text cell is skipped per group) |
| Multi-select counted once per group | :83-93 |
| Date grain at every level | :95-101 |
| Show (Top N) → "Other", tie-break `a.localeCompare(b)`, `real.length > top` boundary | :108-111 (N=2 of 4; **boundary `real.length === top` and the localeCompare tie-break: none**) |
| Sort `value` / `label`, `rank` ("(none)"/"Other" last) | :103-107 |
| Percent of total (`percent`) with Count | :112-114 |
| Percent ignored for a non-additive measure (`additive(insight.measure)`) | **none** |
| Percent of a **withheld** grand total (`Number.isNaN(grand) → NaN`, OND-143), lines 125 & 130 | **none** |
| `grand === 0 → 0` share | **none** |
| `pivotLines`, `groupKeys`, collapse | :136-143 |
| `pivotCap`, `drawnColumns` | :145-158 (`count <= 1`, `columns = 0`: none) |
| `pivotExport` | :160-171; **`isHiddenFigure(value) → hiddenFigure` (line 194): none** |
| `fieldHeading`, `columnLabel`, `cellWhere` | :117-134, :160-171 |
| `pivotRows` (drill-down incl. "Other" and Multi-select) | :111, :117-134 |
| `maxPivotCells` / `maxPivotDrawnColumns` as drawn by the component (warning text, NestedPivot.tsx:69) | **none** |

### `src/nestedGroups.ts`
| `nestGroups` 2 and 3 levels, blank last, numeric order, unique keys, `levels = []` | nested-groups.test.mjs:5-22 |
| `items = []`; a level `value()` returning a non-string (`.trim()` on `undefined` throws); the same value at two levels | **none** |
| `nestedKeys` | :19-20 (uniqueness only) |

### `src/tableDefaults.ts`
| `normalizeTableDefaults` | table-defaults.test.mjs:7-12, chart-labels.test.mjs:10-11 |
| `asDate` (date only, `Z` time, non-date) | :25-27; **zone offset `+02:00`, the 1900/9999 year guards, invalid `Date` object: none** |
| `csvDate`, `exportCell`, `tableCsv` | :28-33 |
| `exportText`, `tableSheet` | **none** (reached only through `tableCsv`/`writeXlsx`) |
| `totalsRow` | dashboard-pages.test.mjs:198-199 |
| `readLayout` | :20-21; `saveLayout`: **none** |
| `orderedIds`, `moveId`, `moveIdTo` | :14-19 |
| `compareCells` | :37 — **one `assert.ok` of three string comparisons** (see TST-S06-02) |

### `src/tableViews.ts`
`parseTableView` (incl. bad shapes, clamps, 4 levels, filter length) — table-views.test.mjs:39-51, table-groups.test.mjs:135-137 ·
`chooseTableView` / `tableGrouping` / `startOwnView` / `newerForEveryone` / `shareableView` / `fitTableView` — table-views.test.mjs:12-37,82-94, table-groups.test.mjs:97-143 ·
`readOwnView` / `writeOwnView` incl. legacy width+wrap folding — table-views.test.mjs:43-50 · **malformed JSON in the layout entry, and a `storage` that throws: none**.

### `src/tableGroups.ts`
All exports proved: `shownValues`, `matchesColumnFilter`, `activeFilters`, `filterTableRows`, `compareGroupValues`,
`groupTree`, `groupKeys`, `groupedOrder`, `groupLines`, `isGroupOpen`, `toggleGroup`, `canExpandAll`, `canCollapseAll`,
`visibleRows`, `groupRowLayout` — table-groups.test.mjs (+ e2e/table-group-filter). Missing boundary: `groupLines(…, 0)`.

### `src/components/DataTable.tsx` — **no unit test imports it** (`git grep -l DataTable tests` → nothing)
| Behaviour | Proved by |
|---|---|
| Group by / Filter by column / Expand-Collapse all / Reset layout / status counts | e2e/table-group-filter |
| Columns panel (hide, ↑ ↓), resize handle drag, sort by heading, view for everyone, own view after reload | e2e/views-for-everyone |
| Sticky scroll bar, column hidden → bar follows | e2e/table-sticky-scroll |
| Row open (click / Enter), Previous–Next over visible rows | e2e/row-drawer, e2e/table-group-filter |
| Selection: heading "Select every row shown", `blocked` rows | e2e/people:152, e2e/pi-review-form:757 |
| Sorting with **mixed types, numeric strings, blanks**; selection across a re-sort or a data refresh | **none** |
| Export of a **grouped-but-hidden** column (line 278 `levels.includes`) and `export: 'always'` | **none** |
| `totals.exportValues` written after the rows (DSH-14, line 279) | **none** |
| `exportOrder` (line 279/285) | **none** |
| `limit` + "Showing the first N of M rows" (line 371) | **none** |
| "No row matches the column filters" row (line 369) | **none** |
| A view sort on a column that no longer exists / is `sortable: false` (line 155) | **none** (`fitTableView` is tested, this guard is not) |
| Column move by **drag and drop** (`dragProps`/`dropProps`, 241-249) | **none** (only ↑ ↓) |
| `publishRead` / `publishCell` / `publishPeople` (281-296) | **none** in this slice's tests |
| Export menu closing on outside click / Escape (162-168) | **none** |

### Views in Git
| Export | Proved by |
|---|---|
| `viewsFile`, `serializeViews`, `parseViews`, `serverKey` | view-definitions.test.mjs:12-24 |
| `restoreViews` (PAT rules, moved host, entered PAT) | :26-45, :172-183, :323-339; **`skipped` (a save that throws): none** |
| `syncViewsFromGit`, `markViewsSynced`, `markPendingShare`, `shareStreamMapping` | :60-120, :356-373 |
| `clearSharedEmail`, `sharedEmails` | :185-219 |
| `promoteToTimeWriting`, `duplicateConnections`, `duplicateOf`, `connectionKey`, `removeDuplicateConnections`, `gitSyncedIds` | :122-170 |
| `repositoryChanged`, `markViewsRepository`, `viewsRepository`, `compareViewsWithGit`, `repositoryChangeNote` | :266-314 |
| `parseViewsReset`, `serializeViewsReset`, `viewsBackupName`, `removeAllConnections`, `markResetApplied`, `resetPending`, `applyViewsReset` | :222-260 |
| `parseViewRemovals`, `serializeViewRemovals`, `withRemoval`, `withoutRemoval`, `notRemoved`, `removalsPending`, `markRemovalsApplied`, `applyViewRemovals`, `removalBlocked`, `removalNotice`, `removedFromGit`, `mergeViews` | views-remove.test.mjs (all branches of `removalBlocked` covered) |
| `removalBackupName`, `viewsResetPath`, `viewsBackupFolder` | **none** directly (used inside `removeViewInGit`) |
| `viewRemoval.ts`: `readRemovals`, `viewDataFiles`, `removeViewInGit` (remove + delete), `clearRemovalInGit` | views-remove.test.mjs:84-121 |
| `viewRemoval.ts`: `saveRemovals` **conflict retry** (line 23), setup file absent (`current.text == null`), view not listed in Git, failure between marker and setup write | **none** |
| `otherViews.ts`: all exports except `ownSyncNote` and `normalOwner`'s 200-char cap | other-views.test.mjs |
| `otherViews.ts`: `ownSyncNote` | **none** |
| `otherViewsGit.ts`: `migrateOtherViewsInGit` (incl. two at once), `readUnassigned`, `readOwnOtherViews`, `saveOwnOtherViewsInGit`, `assignOtherViewInGit` | other-views.test.mjs:93-132; **`withConflictRetry` for assign/save, `retryTransient` (network failure), >2 conflicts: none** |
| `myViews.ts`: `myViewServers`, `newMyView` (5 of 9 refusals), `withoutMyViews`, `myViewIds` | my-views.test.mjs:11-45; **empty/over-80 name, empty project, 32 000-char query, `composeAzureUrl` throw, default `hasPat`: none** |
| `viewSources.ts`: `viewSource` (all four branches) | view-sources.test.mjs |
| `viewPageActions.ts`: all exports and every block reason | view-page-actions.test.mjs, e2e/delete-view-on-page |
| `useViewsForEveryone.ts`: `canSave`, `everyone`, `meta`, `save` | e2e/views-for-everyone (save only, via DataTable) |
| `useViewsForEveryone.ts`: `clear` (lines 27-34), the `merged` wording (line 24), `save`/`clear` returning `false` without the right | **none** |
| `stickyScrollbar.ts`: `stickyBarPlacement` | sticky-scrollbar.test.mjs (9 cases); `minShown` other than 48: none |
| `StickyScrollbar.tsx` DOM side | e2e/table-sticky-scroll (PI Review only); **the `[role=dialog]` skip (line 16) and the clipping-ancestor path: none** |

### Shared UI primitives — no test imports them
`components/ui.tsx` (`Page`, `Info`, `Panel`, `TablePanel`, `Metrics`, `Metric`, `MetricPair`, `FileButton`,
`Segmented`, `WriteBlocked`, `Notice`, `SaveQueueStatus`, `EmptyState`, `Modal`, `Drawer`, `SettingsSummary`),
`SearchSelect`, `MultiSelect`, `ColumnListEditor`, `TableDefaultsPanel`, `columnWidths`, `tableDesign`, `Util`,
`PivotFields`, `NestedPivot`, `MyViewsPanel`, `DeleteMyView`, `OtherViewActions`, `OwnOtherViews`,
`RemoveViewForEveryone`, `ViewForEveryone`, `ViewActions`: **no unit test**. Indirect E2E coverage exists for
`Modal`/`Drawer` keyboard (e2e/row-drawer:93-95,128-130), `MultiSelect` (e2e/insights-filters), `PivotFields` and
`NestedPivot` (e2e/pivot-table), `MyViewsPanel`/`DeleteMyView`/`OtherViewActions` (e2e/delete-view-on-page),
`OwnOtherViews` (e2e/own-other-views), `RemoveViewForEveryone` (e2e/remove-views-for-everyone), `ViewForEveryone`
(e2e/views-for-everyone). `SearchSelect`, `ColumnListEditor`, `TableDefaultsPanel`, `columnWidths` double-click reset,
`Util`, `Segmented`, `FileButton`, `SaveQueueStatus`, `MetricPair`: **no test of any kind in this slice**.

## 3. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| TST-S06-01 | Open Item | High | `src/pivotTable.ts:121-130`, `:194` | The withheld-figure (OND-143) arithmetic of the Pivot table is **completely untested**: percent-of-total of a withheld grand total, the `grand === 0 → 0` share, and `pivotExport`'s `hiddenFigure` cell. No test anywhere puts a withheld value into a pivot (`git grep hiddenFigure tests` → no pivot test). | `const share = (entry) => entry == null ? null : Number.isNaN(grand) ? NaN : grand ? entry / grand * 100 : 0` (:125) and the same expression repeated at :130 for the Total row; `pivotExport`: `isHiddenFigure(value) ? hiddenFigure : Number(value.toFixed(2))` (:194). pivot-table.test.mjs tests `percent` once, with `measure: 'count'` and no withheld value (:112-114). | Add to pivot-table.test.mjs: a page whose value column holds `hiddenFigure` for some rows, measure `sum`, `options.percent` — assert every cell, every subtotal, the Total and the Export cell are `NaN`/`'fewer than 3 people'`, and that a `grand` of 0 gives `0 %` not `NaN`. | High |
| TST-S06-02 | Open Item | High | `src/tableDefaults.ts:94-101`; test `tests/table-defaults.test.mjs:37` | `compareCells` — the comparator **every** table sorts with — has exactly one assertion: three string comparisons, all asserted only as `> 0`. Numbers, `Date` objects, mixed types (number vs text, date vs text), two blanks (`0`), and the descending direction are never exercised, so the `typeof a === 'number'` and `da && db` branches are dead to the suite. | `assert.ok(compareCells('2026-10-03','2026-09-30') > 0 && compareCells('v10','v9') > 0 && compareCells('','a') > 0, …)` — the only call in `tests` or `e2e` (`git grep compareCells tests e2e`). Removing `if (typeof a === 'number' && typeof b === 'number') return a - b` leaves the suite green. | A table test: `compareCells` over `[10, 9, '9', '10', '', null, 0, new Date(…), '2026-01-01', 'abc']` asserting the full sorted order both ways (`-order` symmetry), `compareCells('', null) === 0`, `compareCells(0, '') < 0` (0 is a value, not blank), and a `DataTable`-level case sorting a numeric column that holds blanks and text. | High |
| TST-S06-03 | Open Item | High | `src/components/DataTable.tsx:1-384` (esp. `:278-285`, `:369-371`) | The one table component of the app (384 lines, UI-07…UI-37) has **no unit test** and several export-correctness branches no E2E reaches: a grouped-but-hidden column written to the file, `export: 'always'`, the Total row's `exportValues` (DSH-14), `exportOrder`, the `limit` note and the "No row matches the column filters" row. Export is what users hand on, so a silent change here is invisible to CI. | `const exported = [...fixed, ...ordered].filter((column) => column.value && (column.export === 'always' || (column.export !== false && (shownColumns.includes(column) || levels.includes(column.id)))))` (:278) — `git grep "exportValues\|export: 'always'\|exportOrder\|Showing the first\|No row matches" tests e2e` → nothing. The e2e CSV checks (`table-group-filter:205`, `:232`) only ever group by a column that is also shown. | Extract the export row/column build into a pure helper and unit-test it (hidden+grouped column present, `export:false` absent, `'always'` present, totals row last, `exportOrder` applied); add one E2E step: hide the grouped column in the Columns panel, export, assert the column is still in the CSV; and an E2E assertion of the "Showing the first N of M" line on a `limit`ed table. | High |
| TST-S06-04 | Open Item | High | `src/viewRemoval.ts:20-24`, `:38-46` | "Remove / Delete for everyone" writes to **shared** Git storage and is tested on the happy path only. The lost-race retry (`saveRemovals`'s single re-read after a `GitConflictError`), the "setup file missing" branch, the "view not listed in Git" branch and a failure **between** the marker write and the setup write (the state the ordering comment promises is safe) are all untested. | `try { return await once() } catch (error) { if (!(error instanceof GitConflictError)) throw error; return once() }` (:23) — views-remove.test.mjs:84-121 drives one `fakeGitHub` with no conflict and a setup that always lists the view; `if (current.text) { … if (inGit.some(…)) … }` (:40-42) never runs with `text == null` or a view that is absent. | Add to views-remove.test.mjs: (a) a fetch stub that answers the first marker PUT with 409 and then succeeds, asserting one marker, not two, and no duplicate backup; (b) two concurrent `removeViewInGit` calls for different views, asserting both markers survive; (c) a stub that fails the `azure-views.json` PUT after the marker was written, asserting the marker and backup are there and the error propagates; (d) `removeViewInGit` with no `azure-views.json` in Git. | High |
| TST-S06-05 | Open Item | High | `src/useViewsForEveryone.ts:11-35` | The hook that **writes the shared views defaults in Git** has no unit test and its `clear` path (`{ [key]: undefined, [viewMetaKey(key)]: undefined }`) is never executed by any test: the E2E only asserts that the "Clear the view for everyone" button exists (`views-for-everyone:118`, `:167`). The refusal path (`if (!canSave || !views) return false`) and the "(merged with a change by someone else)" wording are also unproven. | `const clear = (key, what, after) => { if (!canSave || !views) return false; return runInBackground(…, async () => { await views.saveDefaults({ [key]: undefined, [viewMetaKey(key)]: undefined }, …) …` (:27-34); `git grep -l useViewsForEveryone tests e2e` → nothing. | Unit-test the hook's two closures against a fake `views` (`saveDefaults` recording its argument): `save` writes the value **and** `by:`/`at:`; `clear` writes both keys as `undefined`; both return `false` and write nothing when `canSetDefault` is false, when `viewOnly` (View as) is true and when `saveDefaults` is absent; `merged: true` adds the sentence. Extend the E2E to press Clear and assert the entry and its `by:` twin leave `personal-views-defaults.json` and the member sees the built-in view again. | High |
| TST-S06-06 | Open Item | Medium | `src/pivotTable.ts:38-43`, `:70-75` | Aggregation boundaries left open: `min`/`max` of a group with no measured row (`null`), `sum` of such a group (`0` — asserted only indirectly), a text value in a summed column per group, and Show (Top N) at its boundary (`real.length === top` keeps everything, no "Other") plus the `localeCompare` tie-break between two equal totals. | `if (!acc || !acc.n) return measure === 'sum' ? 0 : null` (:41); `if (real.length > top) kept = new Set([…].sort(… || a.localeCompare(b)).slice(0, top))` (:74). pivot-table.test.mjs asserts `null` only for `average` (:80) and `top: 2` of 4 values (:108). | Add cases: `min`/`max` with a group whose rows have no number → `null` (and `sum` → `0`); a page where the value column holds `'n/a'` for one row of a group, asserting that group's `sum` and `average` ignore it and `counted.noNumber` counts it; `top` equal to the number of values (no "Other" column/row) and `top: 0`; two values with the same total asserting the alphabetical tie-break. | High |
| TST-S06-07 | Weak Design | Medium | `tests/view-page-actions.test.mjs:26-27,77-85`; `tests/views-remove.test.mjs:76-82`; `tests/other-views.test.mjs:164-176,238-241`; `tests/view-definitions.test.mjs:316-321,350-353,370-372` | Eleven assertions in this slice test **source text with `readFileSync` + regex** instead of behaviour. They prove nothing about what the app does, break on reformatting or renaming, and would keep passing if the behaviour were removed as long as the string stayed (e.g. a `<DeleteMyView />` that is rendered but never wired). | `assert.match(page, /<DeleteMyView /)`; `assert.doesNotMatch(source, /RemoveViewForEveryone|removeViewForEveryone/, 'no Remove / Delete for everyone on the page')`; `assert.ok(sync.indexOf('repositoryChanged(repository)') < sync.indexOf('applyViewsReset('))`; `assert.match(source, /const token = input\.pat\.trim\(\) \|\| \(serverPat \? '' : tokenOnServer\(existing, key\)\)/)`. | Replace each with a behavioural check: lift the ordering of the start sync into a pure function returning the steps it took and assert on that; assert the **menu items** a shared view's page offers through the exported `viewPageActions`/`useOtherViewActions` (already pure) or in the E2E (which `delete-view-on-page:106,120` already does properly); keep source greps only as lint rules, not as test cases. | High |
| TST-S06-08 | Improvement | Medium | `tests/ui-skills.test.mjs:24-28,41-51` | The skill checker **does** genuinely prove each named block exists where the skill says (it reads the file and matches an export, class or token), so CLAUDE.md's claim holds — but with three holes: a CSS class is matched **anywhere** in the file (a comment, a JSX string, a `className` use), the export pattern misses real forms (`export { X }`, `export default function`, `export async function*`), and only names inside the `## Building blocks` section are checked, so a block named in the prose or in the checklist can rot unnoticed. | `if (name.startsWith('.')) return new RegExp(\`\\\\${name}(?![\\w-])\`).test(source)` — matches `.pivot-table` inside `className="… pivot-table"`; `return new RegExp(\`export (?:default )?(?:async )?(?:function\|const\|let\|class\|interface\|type) ${name}\\b\`)` — `export { Page }` fails. | For a class, require a selector position (`^|[},\s]` before the dot) and search only `.css` files; accept `export {` re-exports; also scan the back-ticked names in the whole skill, not just one section; add a self-test for `export { X }` next to the existing ones at :62-71. | High |
| TST-S06-09 | Improvement | Medium | `tests/ui-field-contrast.test.mjs:12-40` | It **does** compute real WCAG contrast ratios from the CSS tokens (good), but checks one token against three surfaces only, and the second test is three whitespace-exact regexes over `fresh.css`/`App.css` (`/(^\|\})input,select,textarea\{border:1px solid var\(--field-border\)/m`) that break on any reformatting while proving nothing about focus rings, disabled fields, placeholders or the checkbox/radio borders the same standard covers. `assert.equal(blocks.length, 3)` also depends on the position of two selectors in the file. | `assert.match(fresh, /(^\|\})input,select,textarea\{border:1px solid var\(--field-border\)/m)`; `assert.ok(contrast('#e3e6eb', '#ffffff') < 3, 'the old --line border was below 3:1 on white')` — two literals, independent of the code (see TST-S06-13). | Parse the declarations (a tiny CSS-rule scan) instead of matching formatting; extend the ratio check to `--focus`/`--field-border-strong`/placeholder text against all three surfaces and to the `.multi-button` and `.segmented` borders; derive the theme blocks by name rather than by `split` position. | High |
| TST-S06-10 | Open Item | Medium | `src/components/DataTable.tsx:216-223`, `:173-175` | Selection is never tested across a **re-sort or a data refresh**, the sequence that could apply a bulk action to the wrong rows: `keyOf` passes the row's index in the *sorted* list to `rowKey`, and `selection.selected` is the owner's state that survives both. Today's three selecting tables pass index-independent keys (`String(row.id)`, `entry.name`, `item.key`), so the risk is latent, not live — but nothing stops the next table from passing `(_, index) => String(index)` (as `WindchillViews.tsx:113` already does for a non-selecting table). | `const keyOf = (row: T) => rowKey(row, indexes.get(row) ?? -1)` (:175) with `indexes` built from `sorted` (:174); the heading box ticks `shownKeys` of the current `visible` list (:216-219). E2E selection tests (`people:152`, `pi-review-form:757`) tick and act without re-sorting or reloading in between. | Add an E2E step to `people.e2e.mjs` or `pi-review-form.e2e.mjs`: tick two rows, re-sort by another column (and apply a column filter), assert exactly those two rows are still ticked and the bulk pop-up lists exactly them; plus a unit test of the selection helper once it is extracted, with a `rowKey` that uses the index, documenting the contract (or make `rowKey` index-free for selecting tables and assert it). | High |
| TST-S06-11 | Open Item | Medium | `src/components/NestedPivot.tsx:30-32,69`; test name `tests/pivot-table.test.mjs:145` | **Traceability truth:** the test named "CHT-81: at most 2,000 value cells and 200 value columns are drawn — the Total column always — and a cap is said" proves only the pure `pivotCap`/`drawnColumns` arithmetic. Nothing checks that the component applies them or that "a cap is said": the warning paragraph is unreached by any test. | `{cap.capped && <p className="od-insight-warning" role="status">Only the first {cap.lines} line{…} are shown (at most 2,000 numbers at once). …</p>}` (:69); the test body only calls `pivotCap(...)`, `maxPivotCells` and `drawnColumns` (:146-157). | Either rename the test to what it checks, or add an E2E case on a page with enough columns/rows that the cap bites, asserting the `role="status"` sentence, that the Total column is still the last column drawn, and that Export still writes every line. | High |
| TST-S06-12 | Open Item | Medium | `src/otherViewsGit.ts:13-19`, `:53-83`; `src/viewDefinitions.ts:63` | Other partial-failure and retry paths of multi-step shared-storage writes with no test: `withConflictRetry` for `saveOwnOtherViewsInGit` and `assignOtherViewInGit` (only `migrateOtherViewsInGit` is raced, other-views.test.mjs:95), the `attempt >= 2` give-up, `retryTransient` (network/5xx) for any of them, the failure between the owner-file write and the unassigned-list write in `assignOtherViewInGit`, and `restoreViews`'s `skipped` list (a `saveAzureConnectionProfile` that throws, e.g. a full local storage). | `for (let attempt = 0; ; attempt += 1) { try { return await run() } catch (error) { if (!(error instanceof GitConflictError) \|\| attempt >= 2) throw error } }` (:16); `try { saveAzureConnectionProfile(…); (existed ? result.updated : result.added).push(name) } catch { result.skipped.push(name) }` (viewDefinitions.ts:63) — `skipped` is asserted as `[]` in every test. | Add: two concurrent `saveOwnOtherViewsInGit` for one person asserting both views survive; an `assignOtherViewInGit` whose list PUT fails, asserting the view is in the person's file and still in the list (assignable again, as the comment promises); a storage stub whose `setItem` throws, asserting `restoreViews().skipped` names the view and nothing else is lost. | High |
| TST-S06-13 | Weak Design | Low | `tests/ui-field-contrast.test.mjs:39` | An assertion that **cannot fail**: it compares two hard-coded literals, so it is a comment written as a test and will stay green through any change to the code or the CSS. | `assert.ok(contrast('#e3e6eb', '#ffffff') < 3, 'the old --line border was below 3:1 on white')` | Delete it, or turn it into a real guard: read `--line` from the CSS and assert that no field border uses it (`assert.doesNotMatch(css-of-field-rules, /var\(--line\)/)`). | High |
| TST-S06-14 | Open Item | Low | `src/nestedGroups.ts:11` | `nestGroups` is one of the two arithmetic/pure files of the slice and has a single test. Untested: `items = []`, a `value()` that returns a non-string (`level.value(item).trim()` throws `TypeError` on `undefined`/`null` — reachable from JS callers or JSON data; `ReleaseView.tsx:29-31` passes `release.release` and `release.name` unguarded, typed as required but filled from Azure/Windchill data), and the same value appearing at two levels. | `for (const item of items) { const value = level.value(item).trim(); … }` (:11); nested-groups.test.mjs is 22 lines with one `test(...)`. | Add: `nestGroups([], levels)` → `[]`; a level whose value is `undefined` → either a defensive `String(value ?? '').trim()` in the source with a test, or an explicit test that documents the throw; a 4-level nesting where the same string is a value at two levels, asserting the keys stay distinct and `nestedKeys` lists each once. | High |
| TST-S06-15 | Open Item | Low | `src/myViews.ts:29-39`; `src/otherViews.ts:43-45,189-193`; `src/tableViews.ts:117-126`; `src/stickyScrollbar.ts:23` | Small refusal/fallback paths with no test: four of nine `newMyView` refusals (empty name, name > 80, empty project, query > 32 000, and the `composeAzureUrl` failure message), `validView`'s "https only" rule, `ownSyncNote` (no test at all), `readOwnView`'s malformed-JSON catch, and `stickyBarPlacement` with a `minShown` other than the default. | `if (name.length > 80) return 'Use a name of at most 80 characters.'`; `if (query.length > 32000) return 'The query is too long.'`; `/^https:\/\//.test(value.url)` (otherViews.ts:45); `ownSyncNote` — `git grep ownSyncNote tests e2e` → nothing. | One table-driven test per file: every refusal string of `newMyView` from one list of inputs; `parseOwnOtherViews` with an `http://` and a `javascript:` URL asserting the view is dropped; `ownSyncNote` for none/one/all three parts; `readOwnView` with `'{oops'` → `undefined`. | High |
| TST-S06-16 | Future Item | Low | `src/components/SearchSelect.tsx`, `MultiSelect.tsx`, `ColumnListEditor.tsx`, `TableDefaultsPanel.tsx`, `columnWidths.tsx`, `ui.tsx` (`Segmented`, `FileButton`, `SaveQueueStatus`, `MetricPair`), `Util.tsx` | Shared UI primitives with keyboard and state logic that no test of any kind reaches: `SearchSelect`'s arrow/Enter/Escape handling and its filter, `Segmented`'s radio-group keyboard (Home/End/wrap), `columnWidths`' double-click "reset to automatic width", `ColumnListEditor`'s move/remove/options editing, `TableDefaultsPanel`'s audit entry on every change, `SaveQueueStatus`' two states. A regression in any of them is caught only if some page's E2E happens to use it. | `git grep -l "SearchSelect\|ColumnListEditor\|TableDefaultsPanel\|columnWidths\|Segmented" tests e2e` → nothing for the first four; `resizeHandle`'s `onDoubleClick={() => { const next = { ...widths }; delete next[column]; onDone(next) }}` (columnWidths.tsx:9) is unreached (`views-for-everyone` only drags). | Extract the pure parts (`SearchSelect`'s filter+active-index reducer, `Segmented`'s next-key function, the width map changes of `resizeHandle`) into testable functions with unit tests, and add one E2E step each for double-click width reset and for a `Segmented` arrow-key change; give `TableDefaultsPanel` a test that a change writes one audit row with the stated detail. | High |
| TST-S06-17 | Improvement | Low | `e2e/pivot-table.e2e.mjs:108,137` | `checkPivot` takes `writes` and ends with `void writes`: the parameter is dead, so the Git write is asserted only in the caller. Dead test plumbing invites the next author to think the check is already there. | `async function checkPivot(page, table, writes, path) { … void writes }` | Drop the parameter (the callers already assert the written file at :153-156 and :176-177) or use it inside the helper. | High |
| TST-S06-18 | Improvement | Low | `e2e/table-sticky-scroll.e2e.mjs:50-53` | Every wait in the slice's E2E is on a condition (no `waitForTimeout` anywhere — good, CI runs at `E2E_CPU_SLOWDOWN=4`), but this step sends one `mouse.wheel(400, 0)` and then polls for `box.scrollLeft >= 100`: if the wheel lands before the bar is positioned, the condition never becomes true and the test fails after 60 s instead of retrying the gesture. Not verified against a slow run. | `await page.mouse.wheel(400, 0); await until(page, inSync, 100)` | Wait for the bar's own box to be stable (its `width`/`bottom` already asserted at :38-40) before the wheel, or loop the wheel inside the condition (`for … { wheel; if (await check()) break }`), so a lost gesture retries rather than times out. | Medium |

### Counts
| Severity | Findings |
|---|---|
| Critical | 0 |
| High | 5 (TST-S06-01…05) |
| Medium | 7 (TST-S06-06…12) |
| Low | 6 (TST-S06-13…18) |

| Category | Findings |
|---|---|
| Open Item | 11 |
| Improvement | 4 |
| Weak Design | 2 |
| Future Item | 1 |
| Bug | 0 |

## 4. Re-checked documents

- `docs/KNOWN-ISSUES.md` **KB-95** (a removed shared view came back) — the fix it claims is really tested:
  `tests/views-remove.test.mjs` + `e2e/remove-views-for-everyone.e2e.mjs` cover the marker, the once-per-browser
  removal, the merge and Restore. Still open as a **test** gap: the concurrency and partial-failure paths (TST-S06-04).
- **LIM-62** (Save view for everyone) matches the code, except that the document's "Clear the view for everyone" is
  untested (TST-S06-05).
- **LIM-102 / LIM-103** (sticky bar and Group by only in the shared table / On-Demand pages) match the code
  (`groupFilter`, `filterByColumn`, `StickyScrollbar`) and the tests.
- **LIM-104** (nested pivots in an older app) is tested by `tests/pivot-table.test.mjs:173-220`.
- `docs/CODE-REVIEW-BACKLOG.md` **CR-P1-01** ("selected rows carry across month or person changes") touches this slice
  through `DataTable`'s `selection`: the component keeps the owner's keys across row changes by design and no test
  covers a scope switch — see TST-S06-10. Not confirmed as a live bug in this slice (the three selecting tables use
  stable keys).

## 5. Not covered

- **E2E not executed.** `pnpm test:e2e` needs `pnpm build:web` and a browser; the eight E2E files were judged by
  reading only. Anything about actual timing on `E2E_CPU_SLOWDOWN=4` (TST-S06-18) is "not verified".
- **Coverage numbers.** No coverage tool is wired in this repo, so "untested" above means "no test file reaches the
  line" as established by reading plus `git grep` over `tests` and `e2e`, not by an instrumented run.
- **`ui.tsx` focus behaviour** (`Modal`/`Drawer` focus trap, restore, nested dialogs): partly exercised by
  `e2e/row-drawer.e2e.mjs` and dialogs in other slices' E2E; I did not trace every dialog E2E outside this slice, so the
  `Modal` branches (`blocking`, `full`, `restoreFocus`) are listed as untested *in this slice* only.
