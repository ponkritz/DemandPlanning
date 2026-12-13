# S06 — View definitions, tables, pivots, shared UI primitives — Developer review

Role: Developer (independent review team, `docs/reviews/README.md`). Read-only; no file under `/home/user/Test` was
touched. 33 files, 3,009 lines.

## 1. Coverage list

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

Read for context (not part of the slice, cited where a finding depends on them): `src/onDemandInsights.ts`
(lines 100–310: `prepare`, `bucketsOf`, `insightProblems`), `src/useGitStorage.ts:455–483`,
`src/components/AzureConnections.tsx:63–372` (the gate of Remove/Delete for everyone),
`src/components/FixTimeWritingTitles.tsx`, `src/components/PeoplePanel.tsx:146`,
`src/pages/MyPiReviewPage.tsx:210` (the three `selection` callers and their `rowKey`).

## 2. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| DEV-S06-01 | Bug | High | src/viewRemoval.ts:35-43, src/components/RemoveViewForEveryone.tsx:36-39 | "Remove/Delete for everyone" is a four-step write to shared Git storage; only the marker save has conflict retry. If the write of `azure-views.json` (step 3) fails or loses a race, the backup and the **removal marker are already committed**, so every browser drops the view at its next start — but the user is told nothing happened and invited to retry, which writes a second backup file and a second marker. | `await writeTextFile(backup, …)`; `await saveRemovals(…, withRemoval(removals, entry), …)`; then `const current = await readTextFile(setup…); … await writeTextFile(setup, token, …, current.sha, …)` with no retry and no rollback; the caller reports `` `Not ${…} for everyone: ${failure.message} Nothing was removed here; try again.` ``. Sequence: Tool Owner presses Remove while another computer commits `azure-views.json` (GitConflictError) or the token loses write rights after the marker commit. | Wrap the whole sequence in the conflict retry used by `otherViewsGit.withConflictRetry`, and on a later-step failure report what *was* written ("the view is already marked removed for everyone; the shared setup still lists it") instead of "nothing was removed". | High |
| DEV-S06-02 | Bug | High | src/otherViewsGit.ts:74-82, src/components/OwnOtherViews.tsx:77-83 | Assign writes the owner's file first and the unassigned list second, and `withConflictRetry` re-runs the **whole** body after a conflict. When two admins assign the same view at once, the loser's owner-file write has already happened; the retry then throws "This view is no longer unassigned" and the UI says "Nothing was changed for this view", although the view now sits in **two** people's `other-views/<email>.json`. | `await writeTextFile(ownerTarget, …)` then `await writeTextFile(listTarget, …)` inside `withConflictRetry(…)`; `assignOtherView` throws `'This view is no longer unassigned: someone else assigned it meanwhile. Reload the list.'` (otherViews.ts:109) only *after* the owner write; the caller prints `Not assigned: … Nothing was changed for this view; try again.` | Record the assignment in the list first (or write both files in one commit / one tree), and on the "already assigned" path report that the view may already be in this person's file so the admin can check it. | Medium (needs the two-admin race; the write order and the retry are certain) |
| DEV-S06-03 | Bug | Medium | src/viewDefinitions.ts:63,173-176,207-212 | `restoreViews` reports its results as **names** (`viewName \|\| reason`), and both sync paths match those names back to views. Two shared views with the same name make the mapping wrong: a view whose save was skipped can be recorded in the baseline as synced (via the twin's name), and a later `syncViewsFromGit` then treats it as "came from Git and unchanged" — the branch that calls `forgetAzureConnectionProfile` (line 219). | `(existed ? result.updated : result.added).push(name)`; `if (restored.added.includes(name)) { result.added.push(name); same.push(view) }`; `if (!restored.skipped.includes(name)) synced.push(view)`. Input: a Git views file with two connections whose `viewName` is equal, one of which `saveAzureConnectionProfile` refuses (quota, duplicate guard). | Key `RestoreResult` by connection **id** (`added: string[]` of ids, names only for the message) and match on ids. | Medium |
| DEV-S06-04 | Bug | Medium | src/components/columnWidths.tsx:14-16, src/components/DataTable.tsx:148-151,310-314 | A plain click (pointerdown + pointerup, no movement) on a column's resize separator, or a double-click on a column that has no saved width, calls `onDone(latest)` with the **unchanged** widths. `DataTable.onDone` runs `setLayout({ widths: next })`, which starts the viewer's own view: the table switches from "The view for everyone" to "Your own view", shows "Reset layout", and from then on a newer view for everyone is only offered, not applied — although the viewer changed nothing. | `let latest = widths; … const up = () => { …; onDone(latest) }`; `onDone: (next) => { setDragWidths(null); setLayout({ widths: next }) }`; `setLayout = (change) => setOwn(own ? … : startOwnView(everyone, everyoneMeta?.at, change))`. | Call `onDone` only when a pointermove actually changed a width (and in the double-click handler only when the column had one). | High |
| DEV-S06-05 | Bug | Medium | src/components/MultiSelect.tsx:24-26 | Selected values that are not (yet) among the options are dropped from the summary and from every later write: while the options are still loading or empty the button reads "All" (`emptyLabel`) although the caller's `value` still restricts the data, and the first tick/untick writes `chosen` — permanently discarding the values the options did not contain. | `const chosen = value.filter((entry) => options.some(([key]) => key === entry))`; `const summary = !chosen.length ? emptyLabel : …`; `const toggle = (key) => onChange(chosen.includes(key) ? chosen.filter(…) : [...chosen, key])`. Sequence: a filter restored from a saved view while its option list is fetched, or an option renamed in Admin. | Keep unknown values in `value` (toggle on `value`, not on `chosen`) and show them as "(not in the list)", as `PivotFields` does with "(not available)". | High |
| DEV-S06-06 | Bug | Medium | src/components/SearchSelect.tsx:13,20,15 | Two edge cases: (a) a `value` that is no longer among `options` shows an **empty** box with the placeholder, so the viewer sees "nothing chosen" while a value is set and silently loses it on the next pick; (b) `active` is clamped only inside `show()`, so when the option list shrinks while the list is open (an async refresh) `shown[active]` can be `undefined` and Enter throws `TypeError: Cannot read properties of undefined (reading 'value')`. | `const chosen = options.find((option) => option.value === value)` → `value={open ? query : chosen?.label ?? ''}`; `else if (event.key === 'Enter' && open && shown.length) { … choose(shown[active].value) }` with `shown.length` the only guard. | Show an unknown value as its raw text with "(not available)"; clamp with `shown[Math.min(active, shown.length - 1)]`. | Medium |
| DEV-S06-07 | Weak Design | Medium | src/components/OwnOtherViews.tsx:30, src/viewRemoval.ts:30-37, src/viewDefinitions.ts:349-352 | Removing **one person's own** Other view writes an entry into the *shared* `azure-views-removed.json`: it carries that person's work email in `by` and a full copy of the view definition (name, server, project, WIQL), and `removedFromGit` lists it to every Tool Owner as "Removed for everyone by `<email>`" with a Restore action. The marker file is never pruned, so every personal deletion leaves a permanent shared entry. The guard in `removeViewInGit` only refuses `view.mine` (My views), not a personal Other view. | `await git.removeViewForEveryone(view, 'remove', email)` for a view the dialog itself calls "one of **your** Other views: nobody else sees it"; `if (view.mine) throw new Error('A personal view (My views) is not part of the shared setup.')`; `message: \`${removal.mode === 'delete' ? 'Deleted' : 'Removed'} for everyone${removal.by ? \` by ${removal.by}\` : ''}\``. | Keep personal Other-view removals in a per-person marker (next to `other-views/<email>.json`), or at least mark the entry personal so it is not offered for Restore and not listed as "for everyone"; prune applied markers. | High (the write and the listing); Medium (what Restore then does) |
| DEV-S06-08 | Weak Design | Medium | src/components/DataTable.tsx:175,252,266 | Row identity for selection is `rowKey(row, index)` with **two different indexes**: the selection path uses the position in the *sorted* array (`indexes.get(row)`), the render path the position in `drawn` (or the group's line). A caller whose `rowKey` uses the index would therefore tick one row and act on another after a sort, filter or grouping — a bulk action on the wrong rows. Today's three `selection` callers all use ids (`String(row.id)`, `entry.name`, `item.key`), so no live defect, but nothing in the type or the code prevents it. | `const keyOf = (row: T) => rowKey(row, indexes.get(row) ?? -1)` vs `drawn.flatMap((row, index) => rowLines(row, index))` and `rowLines(line.row, indexes.get(line.row) ?? -1, …)`; `rowKey: (row: T, index: number) => string`. | Require an index-free `rowKey` when `selection` is given (or drop the index argument), and derive both paths from one `keyOf`. | High |
| DEV-S06-09 | Bug | Medium | src/onDemandInsights.ts:189-192 (decides every number in src/pivotTable.ts:51-59,92) | A Dropdown/Multi-select cell that holds the **same valid value twice** is also put in "(none)": `known` is de-duplicated, `values` is not, so `known.length < values.length` adds the `none` bucket. In a pivot that row is then counted both under its value and under "(none)", in the cell, the group subtotal and the "(none)" row. | `const known = [...new Set(values.filter((entry) => column.options.includes(entry)))]`; `return !values.length \|\| known.length < values.length ? [...out, none] : out`. Input: a Multi-select cell `"Open, Open"` (import, API data, or a hand-edited row file). | Compare against de-duplicated values: `known.length < new Set(values).size`. | Medium (code path certain; depends on duplicate values reaching a cell) |
| DEV-S06-10 | Weak Design | Medium | src/useGitStorage.ts:466-468, src/components/RemoveViewForEveryone.tsx:28-35, src/components/AzureConnections.tsx:365-366 | The only permission check before this shared-storage write is a **disabled menu item computed at render** (`removalBlocked`). `removeViewForEveryone` itself checks only `config/token/viewsConfig` and `isSample` — not `readOnly` and not `viewingAs`. A dialog opened before the viewer switched to "View as" (or before rights were reloaded) still writes the backup, the marker and the setup. | `if (!config \|\| !token \|\| !viewsConfig) throw …; if (isSample) throw …` — no `readOnly`/`viewingAs`; `run()` in the dialog calls it with no re-check; the gate is `disabled: Boolean(removeBlocked)` on the menu items. | Re-evaluate `removalBlocked` inside `run()` and inside `removeViewForEveryone` (fail closed), as `exportDeleteBlocked` is used for exports. | Medium |
| DEV-S06-11 | Improvement | Low | src/components/DataTable.tsx:173, src/tableDefaults.ts:94-101 | Sorting edge cases: blanks are always last in ascending and therefore always **first** in descending (no "blanks last" option); a column mixing a `Date` with non-date text falls through to `String(a).localeCompare(String(b))`, i.e. the order of `"Mon Oct 03 2026 …"` strings. Equal keys keep input order (`Array.prototype.sort` is stable), and the sort is applied to the whole set before the column filters, so filtering does not disturb it — both correct. | `if (empty(a) \|\| empty(b)) return empty(a) === empty(b) ? 0 : empty(a) ? 1 : -1`; `if (da && db) …; if (typeof a === 'number' && typeof b === 'number') …; return String(a).localeCompare(…)`. | Keep blanks last in both directions, and compare a `Date` against a non-date as "date before text" instead of by its locale string. | High |
| DEV-S06-12 | Bug | Low | src/components/DataTable.tsx:369,371, src/tableGroups.ts:60-75 | With `limit` and grouping, "Showing the first N of M rows" counts `shownRows` (every row that matched, including rows inside closed groups) while `groupLines` spends the limit on **open** data rows only, so the line can claim rows are hidden by the limit when they are hidden by a closed group, and vice versa. | `{limit && shownRows.length > limit && <p …>Showing the first {limit} of {shownRows.length} rows…` vs `for (const row of group.rows) { if (left <= 0) return; …; left-- }`. | Compare the lines actually drawn (`groupLines(...).filter(kind === 'row').length`) with `shownRows.length`. | High |
| DEV-S06-13 | Bug | Low | src/components/DataTable.tsx:369,218 | When a table has both `selection` and `totals`, the Total label is placed in the **tick-box column**: `@select` is the first shown column and never a key of `totals.values`. | `index === shownColumns.findIndex((entry) => !(entry.id in totals.values)) ? totals.label ?? 'Total' : ''` with `columns = selection ? [{ id: '@select', … }, …ownColumns]`. | Skip `fixed` columns when looking for the label's column (as `totalsRow` does over `exported`, which excludes `@select` through `export: false`). | High |
| DEV-S06-14 | Bug | Low | src/components/DataTable.tsx:369 | In the `group` render path the row's index is `drawn.indexOf(row)`: O(n²) for a long list, `-1` for a row the owner draws that is not in `drawn`, and the **first** position for a repeated row object, so two identical rows get the same React key. | `group(drawn, (row) => rowLines(row, drawn.indexOf(row)), shownColumns.length)`. | Pass the index through the callback (`(row, index) => …`) or look it up in the `indexes` map already built. | High |
| DEV-S06-15 | Improvement | Low | src/components/DataTable.tsx:170-174 | `sorted` and `indexes` are memoised on `sortValue`, the `column.value` **function identity**. Callers define columns inline (e.g. `MyPiReviewPage.tsx:210`), so the identity changes every render and every render re-sorts all rows and rebuilds the `Map`. | `useMemo(() => sortValue ? [...rows].sort(…) : rows, [rows, sortValue, sortDesc])`. | Memoise on `sort.id` plus `rows` and read the column inside the memo. | High |
| DEV-S06-16 | Bug | Low | src/components/MyViewsPanel.tsx:21-29 | "Add my view" is never disabled while the save runs, and the duplicate-name check uses the `profiles` snapshot of the current render, so a double submit (double click, Enter twice) can create two views with the same name and two connection ids. | `function add(event) { … const view = newMyView({…}, profiles, \`my-${crypto.randomUUID().slice(0, 12)}\`) … saveAzureConnectionProfile(view) … }`; the duplicate check is `profiles.some((profile) => (profile.viewName \|\| profile.reason).trim().toLowerCase() === name.toLowerCase())` (myViews.ts:33). | Disable the button while adding, or re-read the profiles from storage inside `add`. | Medium |
| DEV-S06-17 | Improvement | Low | src/components/TableDefaultsPanel.tsx:13 | Every change to the shared table defaults is audited as `actor: 'u-owner'`, not the person who made it, so the audit trail of a shared setting cannot name who changed it. (App-wide: 39 occurrences of `actor: 'u-owner'`; reported here for the file of this slice.) | `draft.audits.unshift({ …, actor: 'u-owner', action: 'Update', entity: 'TableDefaults', … })`. | Record the signed-in work email / role as the actor. | High |
| DEV-S06-18 | Improvement | Low | src/components/DataTable.tsx:189,213 | `setFilter` rebuilds the filter map from `filters`, which has already been fitted to the columns that exist and are filterable now. Changing one filter therefore **drops** the saved filters of columns that are momentarily absent (a page whose columns load later), where UI-22 only asks for them to be ignored. | `const filters = columnFilters ? Object.fromEntries(activeFilters(layout.filters).filter(([id]) => filterable(byId.get(id)))) : {}`; `const setFilter = (id, text) => { const next = { ...filters }; … setLayout({ filters: next }) }`. | Write back onto `layout.filters`, not onto the fitted copy. | High |

### Checked and found correct (no finding)

- **Pivot aggregation** (`pivotTable.ts:61-141`): every number — cell, group subtotal, column Subtotal, grand total — is
  `measured(...)` over an accumulator built from the measured rows, never from the cells below it; a row reached twice by a
  Multi-select is de-duplicated per row through `const keys = new Set<string>()` before `add`, so no double counting.
  Sum skips blanks and text (they never reach `prepare`'s output: `if (x == null) { noNumber++; return [] }`), average
  divides by the rows that had a number (`acc.sum / acc.n`), `min`/`max` return `null` for an empty group and `sum`
  returns 0 — as documented. Percent of total divides by the grand total and yields 0 when it is 0, and withheld figures
  stay `NaN`. Export rounds only in the file (`Number(value.toFixed(2))`), never in the shown total.
- Group keys: `keyOf` prefixes each axis with its length, so `(none)` (key `''`) cannot collide with the level above it;
  `otherKey`/`noneKey` are `'\u0000other'`/`''`, never the literal `"undefined"`; `shownOf` maps `null`/`undefined` to `''`
  (DataTable.tsx:186) and `nestGroups` trims the value (nestedGroups.ts:11).
- Header/body column counts of `NestedPivot` match in all four cases (0, 1, 2 column fields; capped columns), because
  `shownHead` recounts the spans from the drawn columns.
- `tableViews.parseTableView` keeps `groupBy: []` ("No grouping") distinct from "no choice", `fitTableView` drops columns
  that no longer exist from order, hidden, widths, sort, groupBy and filters, and `DataTable` additionally ignores a sort
  on a column without `value` (line 155) — the "view references a column that no longer exists" path is sound.
- `viewRemoval.saveRemovals` merges on a re-read, so two Tool Owners removing *different* views at once do not lose a
  marker; `migrateOtherViews` is idempotent, so a part-way failure of `migrateOtherViewsInGit` cannot duplicate a view.
- `useViewsForEveryone.save/clear` fail closed (`canSave`) and are serialised per entry key by `runInBackground`.
- `Modal`/`Drawer` focus trap, `ViewActions` menu keyboard, `StickyScrollbar` listener clean-up and
  `stickyBarPlacement` boundaries (`clientWidth > 0`, `scrollWidth - clientWidth < 1`, `minShown`) are consistent.

### Re-checked entries of KNOWN-ISSUES / CODE-REVIEW-BACKLOG that touch this slice

- **KB-91** (a multi-select list inside a pop-up could not be closed) — **confirmed fixed**: `MultiSelect.tsx:17-22`
  listens for `mousedown` in the capture phase and for `Escape`, returning the focus to its button.
- **LIM-102** (the sticky horizontal bar comes with `DataTable` only) — **matches the code**: `StickyScrollbar` is
  rendered only at `DataTable.tsx:370`, `NestedPivot` has none, and the effect returns early inside
  `[role="dialog"]` (`StickyScrollbar.tsx:16`).
- **LIM-395** (a table's filters belong in `DataTable`'s `toolbar`) — the UI-37 path exists and works as described
  (`DataTable.tsx:318-329`); which pages still use their own wrappers is outside this slice.
- **CR-PB-03** (a personal view reaching a shared write) — **partly re-checked**: `myViews.withoutMyViews` and
  `myViewIds` do keep My views out of a backup, `viewsFile`/`mergeViews` filter `view.mine`, and
  `removeViewInGit` refuses `view.mine`. The automatic snapshot-upload path named in the backlog item is in
  `gitSnapshots` / `useGitStorage`, outside this slice — **not verified** here. DEV-S06-07 is a related, confirmed
  scope leak for *Other* views.

## 3. Counts

By severity: **High 2**, **Medium 8**, **Low 8** (18 findings; no Critical).
By category: **Bug 11**, **Weak Design 3**, **Improvement 4**, Open Item 0, Future Item 0.

## 4. Not covered

- Whether duplicate values ever reach one Multi-select cell (DEV-S06-09) was not traced through the row editor and the
  import paths — they are outside this slice; the aggregation path itself is certain.
- The Restore action's exact effect on a personal removal marker (DEV-S06-07) lives in Admin → Streams → Removed
  connections (`AzureConnections.tsx`, outside the slice): the marker write and the listing are verified, the restore
  behaviour is not.
- Runtime behaviour was judged from the code only: no test run, no browser, no Git or Azure DevOps call (read-only role).
