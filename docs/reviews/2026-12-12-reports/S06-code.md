# S06 — Code review (role: review-code)

Slice: view definitions, tables, pivots, shared UI primitives. 33 files, all read in full.
Checks run for evidence: `npx tsc -b` (no errors), `pnpm lint` (no errors; warnings only — see CR-S06-10).

## 1. Coverage

| File | Coverage |
|---|---|
| src/viewDefinitions.ts | read in full (443 lines) |
| src/tableViews.ts | read in full (134) |
| src/tableGroups.ts | read in full (104) |
| src/tableDefaults.ts | read in full (101) |
| src/components/TableDefaultsPanel.tsx | read in full (44) |
| src/components/DataTable.tsx | read in full (384) |
| src/components/columnWidths.tsx | read in full (19) |
| src/components/ColumnListEditor.tsx | read in full (72) |
| src/components/tableDesign.ts | read in full (6) |
| src/nestedGroups.ts | read in full (16) |
| src/components/NestedPivot.tsx | read in full (105) |
| src/pivotTable.ts | read in full (199) |
| src/components/PivotFields.tsx | read in full (57) |
| src/stickyScrollbar.ts | read in full (29) |
| src/components/StickyScrollbar.tsx | read in full (75) |
| src/myViews.ts | read in full (53) |
| src/components/MyViewsPanel.tsx | read in full (54) |
| src/components/DeleteMyView.tsx | read in full (30) |
| src/otherViews.ts | read in full (193) |
| src/otherViewsGit.ts | read in full (83) |
| src/components/OtherViewActions.tsx | read in full (38) |
| src/components/OwnOtherViews.tsx | read in full (110) |
| src/viewRemoval.ts | read in full (50) |
| src/components/RemoveViewForEveryone.tsx | read in full (57) |
| src/components/ViewForEveryone.tsx | read in full (54) |
| src/useViewsForEveryone.ts | read in full (37) |
| src/viewSources.ts | read in full (15) |
| src/viewPageActions.ts | read in full (38) |
| src/components/ViewActions.tsx | read in full (63) |
| src/components/SearchSelect.tsx | read in full (34) |
| src/components/MultiSelect.tsx | read in full (40) |
| src/components/Util.tsx | read in full (11) |
| src/components/ui.tsx | read in full (261) |

Read for evidence outside the slice (not reviewed): `src/azureCredentials.ts` (validConnection, serverKey),
`src/useGitStorage.ts` (lines 405–482, 1135–1155), `src/gitStorage.ts` (writeTextFile), `src/xlsx.ts` (cell writer),
`src/pages/OnDemandPage.tsx` (lines 247, 327–340), `src/components/AzureConnections.tsx` (lines 355–374),
`src/components/QueryView.tsx` (lines 10, 27, 50), `src/onDemand.ts` (line 289).

### What the focus points turned out to be

- **XSS / HTML injection: nothing found.** `dangerouslySetInnerHTML` does not occur anywhere in `src/`
  (`grep -rn dangerouslySetInnerHTML src/` → no matches). Every cell in `DataTable.tsx:261` is rendered as a React
  child (`column.render ? column.render(row) : value instanceof Date ? value.toLocaleString() : value ?? ''`) or as a
  `title=` attribute — both escaped. No anchor in this slice takes its `href` from a cell value; the `href={item.url}`
  anchors live in page/column modules of other slices. A work-item title is therefore rendered as text here.
- **Stored views: no evaluation of anything.** `parseTableView` (`tableViews.ts:36-59`) keeps only known keys with
  type, length, range and enum checks; `pivotTable.ts` computes from `OnDemandColumn`/`OnDemandRow` structures and
  never evaluates a string; no `eval`, `new Function`, `setTimeout(string)` or template-expression evaluation exists in
  the slice. Prototype pollution: `parseTableView`, `readOwnView`, `readBaseline`, `readApplied` and
  `readOwnSynced` all build their result with object spread / `Object.fromEntries`, which create *own* data properties,
  so a `__proto__` key in a Git- or storage-supplied JSON file cannot reach `Object.prototype` (see CR-S06-08 for the
  residual, non-pollution effect).
- **CSV formula injection: handled.** `tableDefaults.ts:66` passes every heading and cell through `csvCell`, and the
  export-note line is wrapped too (`DataTable.tsx:303`, `NestedPivot.tsx:97`). The `.xlsx` path writes
  `t="inlineStr"` cells (`xlsx.ts:291`), so a leading `=` is not a formula.
- **PATs:** nothing in the slice writes a token into a view file. `clean()` (`viewDefinitions.ts:16-23`) keeps a fixed
  nine-key allow-list that excludes `token` and `creatorEmail`, and `restoreViews` only carries a PAT when
  `serverKey` matches (`viewDefinitions.ts:44-54`), so a view whose host was changed in Git gets no PAT.
- **Path building:** `otherViewsPath` (`otherViews.ts:24-27`) strips every character outside `[a-z0-9._@+-]` **before**
  collapsing `..`, so an email such as `a/../../x@y.z` (which `normalOwner`'s regex does accept) cannot escape
  `other-views/`. Verified by reading the order of the two `replace` calls.
- **Re-checked backlog / known issues.** `docs/CODE-REVIEW-BACKLOG.md` CR-P1-04 / CR-PB-03 ("a personal on-premises
  Azure view can reach shared Git snapshot upload") — **not reproducible now**: `myViews.ts:47` keeps My-view data out
  of backups and `useGitStorage.ts:1145` refuses `profile.mine` at the snapshot-push boundary. No other backlog entry
  touches this slice. `docs/KNOWN-ISSUES.md`: KB-45 (Table defaults never written to Git) — the panel now writes into
  `store.state.tableDefaults` with a `GitSyncBar` (`TableDefaultsPanel.tsx:11-20`), consistent with "Fixed";
  KB-61/KB-74/KB-93 (layout) are CSS-level and outside the code read here; no open KNOWN-ISSUES row contradicts the
  code of this slice.

## 2. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| CR-S06-01 | Weak Design | Medium | src/viewRemoval.ts:30-47; src/components/OwnOtherViews.tsx:21-33; src/otherViewsGit.ts:69-83 | The code that writes the shared Git files carries no permission check; the Tool-Owner / admin gate exists only in the components. `removeViewInGit` refuses only `view.mine`; `RemoveOwnOtherView.run()` passes whatever view it is given to `git.removeViewForEveryone`, which writes `azure-views-removed.json` (every browser then drops that id, `viewDefinitions.ts:415-428`), a backup file, and rewrites `azure-views.json`. So the removal-marker write is reachable **without** the Tool-Owner right by design (CON-124), which makes `removalBlocked`'s "Only the Tool Owner … can remove a shared view for everyone" (`viewDefinitions.ts:432`) a UI statement, not a boundary. | `viewRemoval.ts:31`: `if (view.mine) throw new Error('A personal view (My views) is not part of the shared setup.')` — no other check; `OwnOtherViews.tsx:21` `const toGit = Boolean(git?.connected && !git.readOnly && !azure.isSample && otherViewsPath(email))` and `:30` `await git.removeViewForEveryone(view, 'remove', email)` with no `isOtherView(view)` / ownership test; `useGitStorage.ts:466-474` checks only `config`, `token`, `isSample`. Today's single call site is gated (`AzureConnections.tsx:364`: `if (isOtherView(profile)) { setRemovingOwn(profile); return }`), so no exploitable path was found. | Check the right where the write happens: refuse in `removeViewInGit` unless the caller passes a proven right (and in `RemoveOwnOtherView.run()` unless `isOtherView(view)` and the view is this person's), and state in `removalBlocked`'s text that an owner can mark their own Other view removed. | High |
| CR-S06-02 | Improvement | Medium | src/components/DataTable.tsx:173, 193-198, 208 | The table re-sorts, re-filters, re-groups and re-walks the group tree on **every render**, because every memo dependency changes identity each render: `sortValue` is `sortColumn?.value` (a closure from the caller's inline column literal) and `ownColumns` is a new array. On a page whose columns are built in the render body this defeats all four memos, so each keystroke in the page's own search box (and every unrelated state change) redoes O(n log n) sorting plus the whole group tree. | `:173` `useMemo(() => sortValue ? [...rows].sort(...) : rows, [rows, sortValue, sortDesc])`; `:193` `useMemo(..., [sorted, filterKey, ownColumns])`; `:195` `useMemo(() => levels.length ? groupTree(filtered, levels, shownOf) : null, [filtered, levels.join('\n'), ownColumns])`. `src/pages/OnDemandPage.tsx:247` builds `const columns: DataColumn<OnDemandRow>[] = [ … ]` as a fresh literal with fresh `value`/`shown` closures on every render, and passes it at `:327`. Confirmed by lint, which reports the same shape at `DataTable.tsx:195` ("Expected the dependency list to be an array of simple expressions") and `:204`. | Depend on a stable column signature (e.g. the ids plus a caller-supplied version) instead of the array identity, and look the sort function up inside the memo by id; or require callers to memoize `columns`. | High |
| CR-S06-03 | Weak Design | Medium | src/components/DataTable.tsx:232, 369 | No virtualisation, and the row cap is optional: with no `limit` prop every remaining row is rendered as a `<tr>` with one `<td>` per shown column. An On-Demand page allows 5,000 rows × 60 columns (`onDemand.ts:289`) and passes no `limit`, i.e. up to ~300,000 cells in one DOM table; each `<td>` also runs `column.title?.(row)` and `column.cellClassName?.(row)`. With CR-S06-02 this work repeats on every render. | `:232` `const drawn = limit ? shownRows.slice(0, limit) : shownRows`; `:369` `drawn.flatMap((row, index) => rowLines(row, index))`; `src/pages/OnDemandPage.tsx:327` `<DataTable id={…} columns={columns} rows={rows} rowKey={…} exportName={page.name} groupFilter shownRef={shownRef}` — no `limit`. | Give `DataTable` a default row cap (as the pivot has `maxPivotCells`) or windowing, and state the cap in the status line as the `limit` path already does at `:371`. | High |
| CR-S06-04 | Improvement | Medium | src/components/NestedPivot.tsx:64, 66, 72 | Quadratic column lookup per pivot cell and an unmemoized drill-down. `data.columns.indexOf(column)` runs inside the per-column map of every line: with the documented caps (2,000 cells, 200 columns) that is up to ~400,000 array scans per render. While a cell is drilled, `pivotRows(...)` — which calls `prepare(page, insight, …)` over all rows (`pivotTable.ts:183`) — is evaluated inline in JSX, so it re-runs on every render of the open dialog. | `:64` `{columns.map((column) => cell(node, column, node.values[data.columns.indexOf(column)]))}`; `:66` the same in the Total row; `:72` `rows={pivotRows(page, insight, data, drilled.node?.path ?? [], drilled.column.path)}`. | Build one `Map<PivotColumn, number>` (or carry the index on `PivotColumn`) once per `data`; wrap the drill-down rows in `useMemo` keyed by `drilled`. | High |
| CR-S06-05 | Improvement | Low | src/nestedGroups.ts:11; src/viewDefinitions.ts:254 | Grouping copies the whole bucket for every item — O(n²) in the size of the largest group — where the sibling code in the same slice does it in O(n). Inconsistent within one layer. | `nestedGroups.ts:11` `for (const item of items) { const value = level.value(item).trim(); byValue.set(value, [...(byValue.get(value) ?? []), item]) }`; `viewDefinitions.ts:254` `groups.set(key, [...(groups.get(key) ?? []), profile])`; compare the correct form at `tableGroups.ts:43` `const list = groups.get(value); if (list) list.push(row); else groups.set(value, [row])`. | Push into the existing array, as `tableGroups.groupTree` does. | High |
| CR-S06-06 | Bug | Low | src/components/columnWidths.tsx:10-18 | A column resize that ends in a cancelled pointer (pointer capture lost, touch cancelled, drag out of the window on some browsers) never gets `pointerup`: the `pointermove`/`pointerup` listeners stay on `window` after the heading unmounts, and `onDone` is never called, so the live width is kept in `dragWidths` but never saved into the view (`DataTable.tsx:150` clears `dragWidths` only in `onDone`). Trigger: press the handle, drag, then let the browser fire `pointercancel` (e.g. a touch interrupted by a system gesture). | `:16-17` `const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); onDone(latest) }` / `window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)` — no `pointercancel` or `lostpointercapture` handler, and no cleanup tied to the component's lifetime. Also `:12` `event.currentTarget.parentElement!` is a non-null assertion on a DOM parent. | Listen for `pointercancel`/`lostpointercapture` with the same `up`, and guard the `parentElement` lookup instead of asserting. | High |
| CR-S06-07 | Improvement | Low | src/viewDefinitions.ts:22, 31-33 | A view read from Git is accepted with an unchecked URL: `parseViews` requires only `typeof view.url === 'string'`, where the sibling parser for the same kind of data requires https. The three casts around it (`raw as Partial<ViewsFile>`, `out as unknown as AzureConnectionProfileSummary`) hide that `role`, `baseUrl`, `apiVersion` and `query` are never validated either. The resulting object is used for display, duplicate detection and `connectionKey` before `validConnection` rejects it at save time. | `:33` `view.filter((view): view is AzureConnectionProfileSummary => Boolean(view && typeof view.id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(view.id) && typeof view.url === 'string' && …))`; compare `otherViews.ts:45` `typeof value.url === 'string' && /^https:\/\//.test(value.url)`. Mitigation traced: `azureCredentials.ts:20-34` `validConnection` enforces `url.protocol === 'https:'`, no credentials in the URL and `hostname === 'dev.azure.com'` unless `baseUrl` prefixes it, so `restoreViews` records such a view as `skipped`. | Validate the URL (and `role`) in `parseViews` as `otherViews.validView` does, and drop the `as unknown as` in `clean`. | High |
| CR-S06-08 | Improvement | Low | src/viewDefinitions.ts:105-106, 398-400; src/otherViews.ts:130-132 | Parsed JSON is cast straight to `Record<string, string>` / `Record<string, string[]>` with only an `typeof === 'object'` check, so the values are never verified. A view id of `__proto__` passes `idPattern` (`/^[a-zA-Z0-9_-]{1,80}$/`), and then `baseline[view.id]` returns `Object.prototype` instead of a fingerprint, `delete next[id]` is a no-op, and the "changed here" comparison silently takes the wrong branch. No prototype pollution (every write goes through spread / `Object.fromEntries`, which create own properties). | `:106` `return raw && typeof raw === 'object' ? raw as Record<string, string> : {}`; `:200` `if (local && baseline[view.id] !== fingerprint(local))`; `:373` `const idPattern = /^[a-zA-Z0-9_-]{1,80}$/`. | Keep only entries whose value is a string and whose key is an own property (`Object.hasOwn`), and exclude `__proto__`/`constructor` from `idPattern`. | Medium |
| CR-S06-09 | Bug | Low | src/components/DataTable.tsx:174-175, 262, 266 | `keyOf` resolves a row's index through a `Map` keyed by row object. A sub-row (`subRows`) is not in that map, and two identical row references collapse to one entry, so `rowKey(row, -1)` is called; a `rowKey` that falls back to its index then returns the same key for several rows — colliding React keys and, with `selection`, colliding selection keys (a tick on one row ticking another). Trigger: a table with `selection` or `subRows` whose `rowKey` uses the index argument. | `:174` `const indexes = useMemo(() => new Map(sorted.map((row, index) => [row, index])), [sorted])`; `:175` `const keyOf = (row: T) => rowKey(row, indexes.get(row) ?? -1)`; `:262` child rows are keyed with their own `childIndex` while `:221` `const key = keyOf(row)` uses the map. | Pass the real index down `rowLines` into the selection renderer, or require `rowKey` to be index-independent and drop the `?? -1` fallback. | Medium |
| CR-S06-10 | Improvement | Low | src/components/DataTable.tsx:192, 194, 210; lint output for DataTable.tsx:195, 204 | The only inline lint suppressions of the slice sit on the two memos of CR-S06-02, and the React-compiler rules still flag the same code, so the component is excluded from compiler memoization: `react(use-memo)` at `:195` and `react(preserve-manual-memoization)` at `:204`. `:210` also mutates a prop's ref in a dependency-less effect on every render. | `:192`/`:194` `// eslint-disable-next-line react-hooks/exhaustive-deps -- …`; `:210` `useEffect(() => { if (shownRef) shownRef.current = visible })`; `pnpm lint` reports `src/components/DataTable.tsx:204:148 warning react(preserve-manual-memoization)` and `src/components/DataTable.tsx:195:104 warning react(use-memo)`. No other file of the slice has a suppression; `npx tsc -b` is clean. | Fix the dependencies as in CR-S06-02 so the suppressions can go, and give the `shownRef` effect a `[visible]` dependency. | High |
| CR-S06-11 | Weak Design | Low | src/tableDefaults.ts:77-85 vs src/tableViews.ts:110-134 | Two writers share one localStorage key with different shapes. `tableDefaults.saveLayout` writes `demand-planning-table-layout-v1:<id>` from a `TableLayout` that has only `order`, `hidden`, `density`, while `tableViews.writeOwnView` writes the full `TableView` (widths, wrap, sort, groupBy, filters, base) to the same key. A `saveLayout` call therefore overwrites and drops the rest of the viewer's own view. The one live caller is a one-time migration, which keeps the damage narrow but does not remove the trap. | `tableDefaults.ts:77` `const layoutKey = (id: string) => \`demand-planning-table-layout-v1:${id}\``, `:85` `storage?.setItem(layoutKey(id), JSON.stringify(layout))`; the identical key at `tableViews.ts:111`; the live caller `src/components/QueryView.tsx:27` `saveLayout(id, { ...current, …})` where `current = readLayout(id)` has already lost widths/wrap/sort/filters. | Have the migration read and write through `readOwnView`/`writeOwnView` and delete `readLayout`/`saveLayout`, or give them a key of their own. | Medium |

### Checked and found sound (no finding)

- `StickyScrollbar.tsx:65-72` — the cleanup cancels the pending frame, disconnects the `ResizeObserver` and removes all
  four listeners (including the capturing `window` scroll listener with the matching `{ capture: true }`); no leak.
- `ui.tsx:154-203, 217-245` — `openDialogs` is spliced in the cleanup of both `Modal` and `Drawer`, so the stack does
  not grow; the `Info` tooltip clears its timer on unmount (`:49`).
- `ViewActions.tsx`, `MultiSelect.tsx`, `SearchSelect.tsx`, `NestedPivot.tsx:84-90`, `DataTable.tsx:162-168` — every
  document-level listener is removed in its effect's cleanup.
- `tableViews.parseTableView` clamps widths to 48…2000, ids to 200 characters, lists to 300 entries, filters to 200
  characters and `groupBy` to `maxGroupLevels`, so a hostile view file in Git cannot blow up the table.
- `DataTable.tsx:302` and `NestedPivot.tsx:96` sanitise the download file name (`replace(/[^\w.-]+/g, '-')`).

## 3. Counts

By severity: Critical 0 · High 0 · Medium 4 (CR-S06-01…04) · Low 7 (CR-S06-05…11). Total 11.

By category: Bug 2 (CR-S06-06, CR-S06-09) · Weak Design 3 (CR-S06-01, CR-S06-03, CR-S06-11) ·
Improvement 6 (CR-S06-02, CR-S06-04, CR-S06-05, CR-S06-07, CR-S06-08, CR-S06-10) · Open Item 0 · Future Item 0.

## 4. Not covered

- **Rendered output of other slices' column renderers.** Whether a particular page's `render` or `href` builds an
  anchor from an attacker-controlled value is a property of that page's module (e.g. `QueryView.tsx`,
  `BacklogTable.tsx`), not of `DataTable`. Only the generic layer was judged here.
- **Measured performance.** CR-S06-02…04 are read from the code and the documented caps; no profile was taken, so the
  wall-clock cost on a real data set is not verified.
- **Dependencies, build and CI.** No file of this slice imports a third-party package other than `react` /
  `react-dom`; `package.json`, the lockfile and the workflows were not part of the slice and were not reviewed.
- **`pnpm test` / `pnpm test:e2e`** were not run: no finding here needed them, and `tsc -b` plus `lint` supplied the
  evidence cited.
