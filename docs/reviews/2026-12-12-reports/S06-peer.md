# Peer review — S06: view definitions, tables, pivots, shared UI primitives

Role: Peer (could a new team member safely change it?). Read-only; no file under /home/user/Test was changed.

## 1. Files read (33 of 33)

| File | Coverage |
|---|---|
| src/viewDefinitions.ts (443) | read in full |
| src/tableViews.ts (134) | read in full |
| src/tableGroups.ts (104) | read in full |
| src/tableDefaults.ts (101) | read in full |
| src/components/TableDefaultsPanel.tsx (44) | read in full |
| src/components/DataTable.tsx (384) | read in full |
| src/components/columnWidths.tsx (19) | read in full |
| src/components/ColumnListEditor.tsx (72) | read in full |
| src/components/tableDesign.ts (6) | read in full |
| src/nestedGroups.ts (16) | read in full |
| src/components/NestedPivot.tsx (105) | read in full |
| src/pivotTable.ts (199) | read in full |
| src/components/PivotFields.tsx (57) | read in full |
| src/stickyScrollbar.ts (29) | read in full |
| src/components/StickyScrollbar.tsx (75) | read in full |
| src/myViews.ts (53) | read in full |
| src/components/MyViewsPanel.tsx (54) | read in full |
| src/components/DeleteMyView.tsx (30) | read in full |
| src/otherViews.ts (193) | read in full |
| src/otherViewsGit.ts (83) | read in full |
| src/components/OtherViewActions.tsx (38) | read in full |
| src/components/OwnOtherViews.tsx (110) | read in full |
| src/viewRemoval.ts (50) | read in full |
| src/components/RemoveViewForEveryone.tsx (57) | read in full |
| src/components/ViewForEveryone.tsx (54) | read in full |
| src/useViewsForEveryone.ts (37) | read in full |
| src/viewSources.ts (15) | read in full |
| src/viewPageActions.ts (38) | read in full |
| src/components/ViewActions.tsx (63) | read in full |
| src/components/SearchSelect.tsx (34) | read in full |
| src/components/MultiSelect.tsx (40) | read in full |
| src/components/Util.tsx (11) | read in full |
| src/components/ui.tsx (261) | read in full |

Files outside the slice read as evidence (not reviewed): src/personalViews.ts, src/components/QueryView.tsx (lines 1–35), src/gitSnapshots.ts (1–40), src/useGitStorage.ts (1135–1160), docs/UI-STANDARDS.md (greps), docs/CODE-REVIEW-BACKLOG.md.

## 2. Direct answer: the view-concept sprawl

**No, a newcomer cannot tell which module owns which concept, and there is no obvious place to add a new kind of view.**
The word "view" carries three unrelated meanings inside this one slice:

1. **An Azure DevOps connection** (a server, project, role, WIQL query): `viewDefinitions.ts` (the shared setup
   `azure-views.json`, its sync, duplicates, reset, removal markers), `myViews.ts` ("My views" = a personal
   connection), `otherViews.ts` + `otherViewsGit.ts` ("Other views" = a per-person connection file in Git),
   `viewRemoval.ts` (the Git side of Remove/Delete for everyone), `viewSources.ts` (the *fetched data* of a
   connection), `viewPageActions.ts` (the ⋯ delete item of such a page).
2. **A saved table or page layout** (columns, widths, sort, grouping, filters): `tableViews.ts`,
   `useViewsForEveryone.ts`, `components/ViewForEveryone.tsx`, and the view logic inside `DataTable.tsx`.
3. **Neither** — `components/ViewActions.tsx` is a generic "⋯ more actions" menu with no view in it
   (`ViewActions.tsx:16`), used by charts and pages.

The collisions this produces, all verifiable:

- `components/ViewForEveryone.tsx` (a **table layout** bar) and `components/RemoveViewForEveryone.tsx` (removing an
  **Azure connection** for everyone) are adjacent files with near-identical names and opposite domains.
- `parseViews()` exists twice with different meanings: `viewDefinitions.ts:28` (azure-views.json) and
  `personalViews.ts:22` (personal-views/<email>.json). `serializeViews` likewise (`viewDefinitions.ts:26`,
  `personalViews.ts:61`).
- `viewDefinitions.ts:4` re-exports `serverKey` from `azureCredentials.ts` and `:6` re-exports `clean` as
  `cleanView`, so the same two functions have two import paths.
- A **table's** view for everyone is stored in the `filters` map of the **personal views** file
  (`useViewsForEveryone.ts:15-16` → `personalViews.withDefaultEntries` → `filters`), keyed
  `viewEntryKey('table', id)`. Nothing in the names says a table layout lives in a field called `filters`.
- `groupKeys` is exported twice with different types (`tableGroups.ts:47`, `pivotTable.ts:145`); `DataTable` imports
  one, `NestedPivot` the other.
- `fingerprint` (`viewDefinitions.ts:104`, `otherViews.ts:129`), `idPattern`
  (`viewDefinitions.ts:373`, `otherViews.ts:18`, inline at `viewDefinitions.ts:33`) and the ISO-stamp regex
  (`tableViews.ts:57`, `otherViews.ts:20`, `personalViews.ts:58`) are copied.
- `otherViewsPath` (`otherViews.ts:24`) and `personalViewsPath` (`personalViews.ts:13`) are the same
  email→filename sanitizer written twice.

Where to add a new kind of view is undecided: "My views" live only in `localStorage`, "Other views" in one Git file
per person, the "Stream mapping" in the shared file, and "view for everyone" in a third file — each with its own
sync function (`syncViewsFromGit`, `compareViewsWithGit`, `syncOwnOtherViews`, `applyViewRemovals`) and its own
`localStorage` bookkeeping key. See PEER-S06-01.

## 3. Direct answer: `ui.tsx` and `Util.tsx`

`Util.tsx` is **not** a grab bag today: 11 lines, one component (`Util`, a Utilization badge, named in
UI-STANDARDS §9/§11). But the file name says "utilities", so it is the file a newcomer will reach for when adding a
helper, and it already imports a business rule (`bandOf`, `../dashboard`) into the components folder (PEER-S06-12).

`ui.tsx` **does not make the right component the obvious choice**, and that is a plain reason pages drift from the
standard: there is no rule for what lives in `ui.tsx` and what gets its own file. `ui.tsx` mixes page scaffolding
(`Page`), panels (`Panel`, `TablePanel`), KPI tiles (`Metrics`, `Metric`, `MetricPair`), dialogs (`Modal`, `Drawer`),
form controls (`FileButton`, `Segmented`), messages (`Notice`, `EmptyState`, `WriteBlocked`), a
settings list (`SettingsSummary`) **and one Git-specific widget** (`SaveQueueStatus`, which knows the shape of the
Git save queue, `ui.tsx:139`) — while equally shared primitives `MultiSelect`, `SearchSelect`, `ViewActions`,
`ColumnListEditor`, `StickyScrollbar` and `Util` sit in files of their own. Three unrelated "tone" vocabularies
(`Tone` at `:6`, `Notice`'s own union at `:133`, `BandTint` at `:83`) must each be learned. See PEER-S06-07 and
PEER-S06-08.

## 4. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| PEER-S06-01 | Weak Design | High | src/viewDefinitions.ts:1-443; src/tableViews.ts:1-134; src/myViews.ts; src/otherViews.ts; src/otherViewsGit.ts; src/viewRemoval.ts; src/viewSources.ts; src/viewPageActions.ts; src/useViewsForEveryone.ts:11-36; src/components/ViewForEveryone.tsx:14; src/components/RemoveViewForEveryone.tsx:14 | "View" names three unrelated concepts across nine modules and six components; no module owns a concept, and the duplicated names make the wrong import easy. | `parseViews` means azure-views.json at `viewDefinitions.ts:28` and personal-views at `personalViews.ts:22`; `serializeViews` likewise; `groupKeys` exported twice (`tableGroups.ts:47`, `pivotTable.ts:145`); `ViewForEveryone.tsx` = table layout vs `RemoveViewForEveryone.tsx` = Azure connection; `viewDefinitions.ts:4,6` re-export `serverKey`/`cleanView` giving two import paths; a table layout is stored in the personal-views **`filters`** map (`useViewsForEveryone.ts:15-16`). | Rename by concept and group by folder: `connections/` (setup, sync, removals, per-person files, page actions) and `tableLayout/` (table/page views, "for everyone"). Reserve "view" for one meaning in code, keep the user-facing words in the UI strings only; drop the re-exports at `viewDefinitions.ts:4,6`; give the layout-in-`filters` field its own name. | High |
| PEER-S06-02 | Bug | Medium | src/tableDefaults.ts:76-85 (with src/tableViews.ts:111,117-134 and src/components/QueryView.tsx:27) | Two different APIs read and write the **same** localStorage key `demand-planning-table-layout-v1:<id>` with different shapes, so one of them silently drops the other's fields. | `tableDefaults.ts:77` `const layoutKey = (id) => \`demand-planning-table-layout-v1:${id}\`` and `tableViews.ts:111` the identical key; `saveLayout` writes only `{order,hidden,density}` with `JSON.stringify(layout)` (no merge). Trigger: a viewer of a query view resizes a column / ticks Wrap text / sorts (DataTable writes `{widths,wrap,sort,base}` via `writeOwnView`) **and** still has the pre-v10.6 keys `hiddenColumnsKey(name)`/`columnOrderKey(name)`; on the next mount `QueryView.tsx:27` sees no `order`/`hidden`, calls `saveLayout(id, {...current, hidden, order})` and overwrites the entry — `widths`, `wrap`, `sort`, `groupBy`, `filters` and `base` are gone. | Delete `TableLayout`/`readLayout`/`saveLayout` from `tableDefaults.ts` and make the QueryView migration use `readOwnView`/`writeOwnView` (one owner per storage key). | High (mechanism traced); Medium that both preconditions co-occur for a given user |
| PEER-S06-03 | Weak Design | Medium | src/components/DataTable.tsx:132-384 | One component does layout resolution, own/shared view persistence, sorting, column filtering, grouping, selection, column choosing/reordering/resizing, export to CSV/XLSX, publish collection, permission checks and a save-for-everyone dialog — and it reaches through three layers from a presentational component. | 30 destructured props on one line (`:132`, ~600 chars); `:369` is a single 702-character line holding group body, no-match row, totals row and footer; `:1-18` imports `useCan` (permissions), `writeOwnView` (localStorage), `useViewsForEveryone` (queued **Git** writes), `registerPublishTable` (publish) and `downloadCsv`/`writeXlsx`; two `eslint-disable react-hooks/exhaustive-deps` at `:192,194`. | Split into `DataTable` (markup) + `useTableView` (own/everyone/built-in resolution and persistence) + `useTableGrouping` + `TableExport` + `TableColumnChooser` + `SaveViewForEveryoneDialog`; keep Git and permission knowledge in the hooks, not in the table markup. | High |
| PEER-S06-04 | Weak Design | Medium | src/viewDefinitions.ts:1-443 | 443 lines, 56 `export` statements, five `localStorage` keys and seven responsibilities in one file — the file a newcomer must change for almost any connection work, with no seam. | Keys at `:74,123,149,284,397`; responsibilities: file format (`:12-34`), restore (`:36-66`), stream-mapping share (`:81-100`), start sync + email fix (`:101-224`), duplicates (`:243-273`), backup/clean-up/reset (`:275-325`), removal markers + UI texts (`:327-443`). `export { serverKey }` at `:4` is only used by tests. | Split along the existing comment banners: `viewsFile.ts` (format/parse/serialize), `viewsSync.ts` (baseline, sync, repository change), `viewsDuplicates.ts`, `viewsReset.ts`, `viewsRemovals.ts`; move the user-facing strings (`repositoryChangeNote`, `removalNotice`, `removalBlocked`) out of the data module. | High |
| PEER-S06-05 | Weak Design | Medium | src/tableGroups.ts:31-55; src/nestedGroups.ts:7-16; src/pivotTable.ts:110-117 | Three independent nested-grouping engines with the same rule (natural order, blank last, path as key) written three times; they have already started to differ. | `tableGroups.ts:32` `compareGroupValues` vs the inline copy at `nestedGroups.ts:13` (same `numeric/sensitivity: 'base'` comparison) vs `pivotTable.ts:46-48` `rank`/`natural`; keys built three times as `JSON.stringify([...path, value])` (`tableGroups.ts:45`, `nestedGroups.ts:14`) and `path.join(sep)` (`pivotTable.ts:116`); `groupKeys` exported from two of them with incompatible types (`tableGroups.ts:47`, `pivotTable.ts:145`); `tableGroups.groupedOrder`/`visibleRows` (`:50,89`) are the same walk twice with one condition different. | Extract one grouping core (values → ordered tree with path keys) and let the pivot and the table supply their own value extractor; delete the second comparator and merge `groupedOrder`/`visibleRows`. | High |
| PEER-S06-06 | Improvement | Medium | src/components/DataTable.tsx:162-168,298-305,336-340 vs src/components/NestedPivot.tsx:78-104 | The Export control (outside-click/Escape effect, one-format vs ▾ menu, file-name sanitising, CSV vs XLSX call, sample-data note) is copy-pasted and the copies have diverged. | Identical effect bodies at `DataTable.tsx:164-167` and `NestedPivot.tsx:86-89`; identical `const file = \`${note?.prefix ?? ''}${name}\`.replace(/[^\w.-]+/g, '-')` at `DataTable.tsx:302` and `NestedPivot.tsx:96`; `DataTable` shows an `exportNote` ("rows in closed groups left out", `:306,339`) which the pivot copy lacks. | One `<TableExportButton name formats onBuild note>` used by both; let it own the menu, the permission check (`can('data.export')`) and the file naming. | High |
| PEER-S06-07 | Improvement | Medium | src/components/ui.tsx:163-204 and 211-256 | `Modal` and `Drawer` duplicate ~25 lines of focus-trap and Escape handling verbatim, with small undocumented differences — a change to one will not reach the other. | `:178-192` and `:223-236` are the same `key` handler (same `openDialogs` top check, same `.multi-select, .person-picker` exception, same Tab wrap); the restore blocks differ (`:197-200` filters with `usable()` for a disconnected/disabled opener, `:242-243` does not), and `Drawer`'s backdrop always closes while `Modal`'s depends on `form`/`blocking`. | Extract one `useDialogLayer({ onClose, blocking, restoreFocus })` hook used by both; if the restore difference is deliberate, say so in a comment. | High |
| PEER-S06-08 | Weak Design | Medium | src/components/ui.tsx:1-261 (with Util.tsx, MultiSelect.tsx, SearchSelect.tsx, ViewActions.tsx, ColumnListEditor.tsx) | There is no rule for where a shared primitive lives, and `ui.tsx` mixes unrelated layers, so the right component is not the obvious choice — the likeliest cause of pages drifting from UI-STANDARDS. | `ui.tsx` holds page scaffolding (`:19`), panels (`:59,67`), KPI tiles (`:75,84,91`), form controls (`:103,112`), messages (`:129,133,144`), dialogs (`:163,211`), a settings list (`:259`) **and** a Git-queue widget (`SaveQueueStatus`, `:139`) that knows `{waiting, failed}`; equally shared `MultiSelect`, `SearchSelect`, `ViewActions`, `Util`, `ColumnListEditor` are separate files; three tone vocabularies (`Tone` `:6`, `Notice`'s own union `:133`, `BandTint` `:83`). | Split `ui.tsx` into `ui/layout.tsx`, `ui/metrics.tsx`, `ui/messages.tsx`, `ui/dialogs.tsx`, `ui/controls.tsx` with one barrel `ui.tsx`; move `SaveQueueStatus` next to the Git storage code; unify the tone type; state the rule ("every shared primitive is exported from `components/ui`") in UI-STANDARDS. | High |
| PEER-S06-09 | Improvement | Low | src/viewDefinitions.ts:430-437; src/otherViews.ts:117-124; src/viewPageActions.ts:23-29 | The same "why you may not do this now" ladder is written three times with the same four conditions and slightly different wording, so a new rule has to be added in three places. | All three check, in order, View as → the right → `!git.connected` → `git.readOnly` → sample; `removalBlocked` and `assignBlocked` repeat the View-as sentence verbatim while `viewPageActions.ts:14` has it as the constant `viewAsBlocked`; the sample check is `isSample \|\| git.isSample` in two of them and ordered differently in the third. | One `blockedReason({ viewingAs, right, rightMessage, git, isSample })` in a shared module; the three callers pass only their own right and message. | High |
| PEER-S06-10 | Improvement | Low | src/tableDefaults.ts:92-93; src/components/ColumnListEditor.tsx:38; src/components/PivotFields.tsx:10; src/personalViews.ts:82 | "Move an item in a list by one" is implemented four times with two different semantics (splice-reinsert vs swap), so ↑/↓ does not behave identically everywhere. | `tableDefaults.ts:92` `moveId` splices out and reinserts; `ColumnListEditor.tsx:38` and `PivotFields.tsx:10` **swap** neighbours; `personalViews.ts:82` `moveSection` splices again. | One generic `moveInList(list, index, by)` (and `moveTo`) in one module, used by all four. | High |
| PEER-S06-11 | Improvement | Low | src/viewDefinitions.ts:4,150; src/otherViews.ts:14,30; src/tableDefaults.ts:58,76-85; src/myViews.ts:51 | Dead or unnecessary exports: nothing outside the file imports them (checked across `src electron scripts tests e2e`). | `export { serverKey }` (`viewDefinitions.ts:4`, only `tests/view-definitions.test.mjs` and `tests/views-remove.test.mjs` import it from here); `viewsRepository` (`:150`, used only by `repositoryChanged` at `:153`); `otherViewsFolder` (`otherViews.ts:14`) and `isStreamMapping` (`:30`) used only inside their file; `exportText` (`tableDefaults.ts:58`) used only by `tableCsv` at `:66`; `myViewIds` (`myViews.ts:51`) used only as the default argument at `:47`; `TableLayout`/`readLayout`/`saveLayout` reachable only from the one-time QueryView migration (see PEER-S06-02). | Drop the `export` keyword where the use is internal, remove the `serverKey` re-export (tests import from `azureCredentials.ts`), and retire the `readLayout`/`saveLayout` pair with the migration. | High |
| PEER-S06-12 | Weak Design | Low | src/components/Util.tsx:1-11 | A file named `Util.tsx` in the shared-components folder holds one domain component and imports a business rule, inviting both a grab bag and more domain logic in `components/`. | `Util.tsx:1` `import { bandOf, type Bands } from '../dashboard'`; the whole file is the `Util` utilization badge (`:7-11`). UI-STANDARDS §9/§11 name `Util` as the one way to draw a utilization, so the component itself is right — only its file name reads as "utilities". | Rename the file to `Utilization.tsx` (keep the exported name `Util` so the standard still matches) and take the band decision from a prop or a hook rather than importing `../dashboard` into a primitive. | High |
| PEER-S06-13 | Open Item | Low | src/tableGroups.ts:1-5 | The module contract comment carries the history of removed behaviour and is itself a 200+ character line, so the rule it states is hard to find. | `:2` "first for the On-Demand Table pages, OND-132; first written for the QE Mapping, removed with NAV-54" — a note about code that no longer exists, inside the sentence that defines the module. | Keep the rule in the comment and move the history to the change notes / KNOWN-ISSUES; wrap the line. | High |
| PEER-S06-14 | Improvement | Low | src/otherViews.ts:23 | A comment names the wrong file, so a reader looking for this module's file layout is sent to another feature's folder. | `:23` "The person's file, as personal-views/<email>.json is named (MYD-06)" above `otherViewsPath`, which returns `other-views/<email>.json` (`:26`). | Reword to "named like `personalViewsPath` (MYD-06), under `other-views/`", or share the one sanitizer (PEER-S06-01). | High |
| PEER-S06-15 | Weak Design | Low | src/components/TableDefaultsPanel.tsx:11-15 | The audit entry for a change to the shared table defaults is built inline and records a fixed actor, so the trail never says who changed it. | `:13` `actor: 'u-owner'` with `crypto.randomUUID()`/`new Date().toISOString()` repeated inline; the same literal appears in ~20 other panels (e.g. `BulkEpicsPanel.tsx:38`, `AdminPage.tsx:168`), i.e. an app-wide convention rather than a local slip. | One `addAudit({ entity, entityId, detail })` helper that fills id, timestamp and the **current** viewer; decide once whether `u-owner` is intended for a shared setting changed by a Tool Owner. | Medium (the app-wide intent of `u-owner` is not verified in this slice) |
| PEER-S06-16 | Improvement | Low | src/tableDefaults.ts:6; src/components/DataTable.tsx:21; src/components/TableDefaultsPanel.tsx:7,19 | The same setting is called three different things in three comments and the panel title, so searching for it fails. | `tableDefaults.ts:6` "My settings → Admin → Pages & reports → Table & chart defaults"; `DataTable.tsx:21` "(Settings → Table defaults)"; `TableDefaultsPanel.tsx:19` `title="Table defaults"` with `:7` the long path again. | Use the panel's own title in every comment, or name the component (`TableDefaultsPanel`) instead of a navigation path that moves. | High |

## 5. Counts

By severity: High 1, Medium 7, Low 8 (Critical 0). Total 16.
By category: Weak Design 6, Improvement 8, Bug 1, Open Item 1, Future Item 0.

## 6. Re-checked backlog / known-issue entries touching this slice

- **CR-PB-03 / CR-P1-04** ("a personal on-premises Azure view can reach shared Git snapshot upload", imported,
  never confirmed here): **not reproducible in this code.** `useGitStorage.ts:1145` returns before any write when
  `profile.mine`, and the JSON backup path filters them (`myViews.ts:47` `withoutMyViews`, used by
  `download.ts:30` and `cloudSnapshots.ts:25`). I did not audit every other write path, so this is the upload
  boundary only.
- `docs/KNOWN-ISSUES.md`: no entry naming a file of this slice was found by grep over the module and component
  names (`DataTable`, `tableViews`, `viewDefinitions`, `otherViews`, `myViews`, `pivot`, `ui.tsx`, `Util.tsx`,
  `StickyScroll`, `tableGroups`, `tableDefaults`, `MultiSelect`, `SearchSelect`, `ViewActions`); the matches were
  about other areas. Not verified line by line (the document is large).

## 7. Not covered

- Behaviour under a real browser (focus trap, sticky scroll bar placement, drag-and-drop) — read statically only.
- Whether `actor: 'u-owner'` is the intended audit actor (PEER-S06-15) — a product decision, not visible in code.
- Accessibility, visual uniformity against UI-STANDARDS and default values: the UI/UX and Defaults roles.
- I did not run `pnpm test` / `npx tsc -b`; no finding here needed them (PEER-S06-02 is traced through source).
