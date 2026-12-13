# S12 — On-demand module, bulk upload, closing items — Code review (CR)

Role: Code review (standards, safety, performance). Read-only; nothing in `/home/user/Test` was changed.
Probe scripts used for the verified findings are in
`/tmp/claude-0/s/308997833259/scratchpad/` (`s12probe.mjs`, `s12merge.mjs`, `s12close.mjs`, `s12close2.mjs`, `s12perf.mjs`).

## 1. Coverage

| File | Coverage |
|---|---|
| /home/user/Test/src/onDemand.ts | read in full (882 lines) |
| /home/user/Test/src/useOnDemand.ts | read in full (215 lines) |
| /home/user/Test/src/pages/OnDemandPage.tsx | read in full (789 lines) |
| /home/user/Test/src/bulkUpload.ts | read in full (330 lines) |
| /home/user/Test/src/components/BulkUploadDialogs.tsx | read in full (145 lines) |
| /home/user/Test/src/contentBulk.ts | read in full (39 lines) |
| /home/user/Test/src/components/ContentBulkCreate.tsx | read in full (89 lines) |
| /home/user/Test/src/components/CloseItemsDialog.tsx | read in full (131 lines) |
| /home/user/Test/src/closeChain.ts | read in full (141 lines) |
| /home/user/Test/src/closeList.ts | read in full (110 lines) |
| /home/user/Test/src/closedHistory.ts | read in full (81 lines) |

Supporting files read in part, for evidence only (not part of the slice): `src/xlsx.ts` (readCsv, limits),
`src/csv.ts`, `src/exportNote.ts`, `src/components/DataTable.tsx` (memo dependencies), `src/azureClient.ts`
(write guard), `src/azureDevOps.ts` (`updateAzureTimeWritingEffort`), `src/useGitStorage.ts` (sample / read-only
guards), `src/sharedLists.ts` (`resolveLists`), `src/pages/MyWorkPage.tsx`, `src/pages/MyActivitiesPage.tsx`,
`src/pages/SprintCheckPage.tsx`, `src/components/ReleaseView.tsx` (the callers of the write paths).

Checks run: `npx tsc -b` → clean (exit 0). `pnpm lint` (oxlint) → **no finding in any file of this slice**
(all warnings are in `src/App.tsx` and `src/useGitStorage.ts`). No `any`, no `@ts-ignore` / `@ts-expect-error`,
no inline lint suppression in the slice.

## 2. Authorisation at the write (asked for explicitly)

| Write / close | Guard **inside** the writing function | Guard only in the component |
|---|---|---|
| `useOnDemand.save / update / saveRows / retry / remove / convert / deleteCopies` (all Git writes of a page: rows, columns, name, insights, bulk upload, new columns) | **Sample: yes** — `refuse(id)` (useOnDemand.ts:125,133,145,170,182,196,198) and `serializeOnDemandPage` throws on `page.sample` (onDemand.ts:771); synthetic sample is refused again in `useGitStorage` (`isSample` in every writer). **Role right: no.** | `rowsReason` / `setupReason` / `menuReason` / `removeReason` / `uploadReason` / `startReason` (OnDemandPage.tsx:94-103, 216-231) |
| `useOnDemand.saveLockSettings` (useOnDemand.ts:200) | no `refuse()` (the `useGitStorage` `isSample` guard still applies) | Admin page |
| `closeChosen` (closeList.ts:86) — closes items, writes States, writes Original Estimate / Completed Work, sets later-month Tasks to Removed | **none** — no capability, no `isSample`, no month-lock check | `blocked` (sample, config, PAT) in MyWorkPage.tsx:63 / SprintCheckPage.tsx:63; `work.state` only on the button that opens the pop-up; `work.hours` only as `disabled` on the hours inputs (CloseItemsDialog.tsx:32,125-126). MyActivitiesPage.tsx:676 passes **no** `blocked` to the pop-up and `runClose` (line 434-440) re-checks nothing (`azure.config!`). |
| `closeFeatureItems`, `closeRelated`, `activateFeatureOf`, `runStatePlan`, `activateAfterHours`, `startMonthTaskStatesJob` (closeChain.ts:10,21,75,94,102,121) | **none** | the calling pages |
| `ContentBulkCreate.create()` → `createFeatureFromSetup` (ContentBulkCreate.tsx:45-67) | `azure.isSample`, config, PAT, Epic — **no capability check** (`assign.canChoose`, `azure.write`) | `bulkWhy` / `assign?.canChoose` on the "Create Features" button only (ReleaseView.tsx:113) |

What **is** enforced at the writer: on-premises servers are read-only (`azureClient.ts:237`, every changing
operation), and `updateAzureTimeWritingEffort` refuses an empty PAT and out-of-range hours (azureDevOps.ts:81-82).
Nothing in this slice puts a PAT or token into state, a log, a URL, a file name or an error message.

## 3. The sample-data write guard

The Git side of this slice **does** consult the guard inside the writer (table above), twice, so a bulk upload or a
row/column save of a Sample page cannot reach Git even if the component's reason string lapses. The Azure side
(`closeChosen`, `closeFeatureItems`, `ContentBulkCreate`) has **no** sample guard in the writer: it depends entirely
on `azure.isSample` being read by the page at render time; sample work items carry real-looking numeric IDs, so a
lapse of that flag closes or rewrites real work items by ID (see CR-S12-04).

## 4. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| CR-S12-01 | Bug | Critical | src/bulkUpload.ts:263-271 (with 265, 270 `!`) | When a page has **two columns with the same name**, a bulk upload maps the planned change back to the **wrong column**: it clears the value of the first same-named column and never writes the value the preview showed. Data loss on shared Git storage, silently. | `const column = page.columns.find((entry) => entry.name === change.column)!` — `change.column` is a *name*; `matchHeader` (line 133) keyed the file's header to the **last** column with that name, `find` returns the **first**. Verified (`s12probe.mjs`): page `c1:Topic='one'`, `c2:Topic='two'`; file `Row ID=P-0001, Topic=changed` → preview "Topic: two → changed", plan `cells: {c1: undefined}`, after `applyUpload` the row is `{ c2: 'two' }` — `c1`'s value "one" is gone and nothing was updated. Reachable **without hand-editing**: `mergeOnDemandText` keeps both columns when two people add a column of the same name concurrently — verified (`s12merge.mjs`) → `['c1:Topic','c2:Topic']`; `parseOnDemandPage` de-duplicates ids only (onDemand.ts:653), never names. | Carry the column **id** in `PlannedRow.changes` (or key `changes` by id and keep the name for display) instead of resolving by name; and make `parseOnDemandPage` / the merge give a duplicate name a distinct one or refuse the upload of an ambiguous header. | High |
| CR-S12-02 | Bug | High | src/closeList.ts:27 (used by 26-31, 37-47) | `closeTree` recurses only into **open** children, so open work under a **closed intermediate** is never listed and never counted: the pop-up closes the Feature while a Task below it is still Active. The pop-up's own text ("Everything still open under the Feature is listed") is false. Confirms backlog items CR-P1-07 / CR-PB-05 in this repository. | `const below = items.filter((item) => item.parentId === root.id && same(item, root) && open(item))`. Verified (`s12close.mjs`): Feature #1 Active → User Story #2 **Closed** → Task #3 **Active**. `closeTree` returns only `['1/Active']`, `defaultTicks` ticks it and `closeSelection.items = [1]` → `closeChosen` sets the Feature to Closed with #3 still Active. | Walk every non-Removed descendant (as `featureClosePlan` does) and treat an open descendant below a closed item as a blocker that keeps the parent open and is named in the pop-up. | High |
| CR-S12-03 | Bug | High | src/closeChain.ts:52-66 (line 57) | `featureClosePlan` reports a closed intermediate as "finished" **without looking at its children's results**, so the Feature is closed over somebody else's open Task. The comment at closeChain.ts:38-41 ("one is left open while open work of someone else is below it") disagrees with the code — itself a finding. | `if (!isPending(item)) return true` runs after `below.map(visit)` but ignores `results`. Verified (`s12close2.mjs`): Feature #1 Active → User Story #2 Closed → Task #3 Active assigned to `other@x.com` → `plan.close = [1]`, `plan.kept = []` (nothing reported), and `featureCloseQuestion` tells the user only that #1 closes. | Return `results.every(Boolean)` for a finished item too, and add the unfinished descendants to `plan.kept` with their reason. | High |
| CR-S12-04 | Weak Design | High | src/closeList.ts:86-108; src/closeChain.ts:10,21,75,94,102; src/components/ContentBulkCreate.tsx:43-67 | Every Azure DevOps write of this slice (closing items, removing later-month Tasks, writing hours, state plans, bulk Feature creation) **fails open**: the writer checks no capability (`work.state`, `work.hours`, `azure.write`, `assign.canChoose`) and no sample flag. One missed reason string in one of four callers writes to real Azure DevOps. The brief's six analogous cases show the pattern is systematic. | `closeChosen(config, pat, selection, …)` starts writing at line 90 with no guard; `ContentBulkCreate.create()` guards only `azure.isSample`, config, PAT and the Epic (line 43,46) while the right (`assign?.canChoose`, `bulkWhy`) is checked only on ReleaseView.tsx:113's button; MyActivitiesPage.tsx:676 renders the Close pop-up with no `blocked` prop and `runClose` (line 434) re-checks nothing. | Pass an explicit `allowed`/`blocked` value (or a write-capability object) into each writing function and throw there, as `useOnDemand.refuse()` and `useGitStorage` already do for sample data. | High |
| CR-S12-05 | Bug | High | src/components/CloseItemsDialog.tsx:36-43,120-127; src/closeList.ts:92,99 | The month **Plan / Actual locks and the `work.hours` right are UI-only** on this path: `HoursFields` merely sets `disabled`, while `closeChosen` writes `setHours` (Original Estimate / Completed Work) and `zero()` (Original Estimate 0 before Removed) with **no lock and no capability check**; `updateAzureTimeWritingEffort` checks only the PAT and the range (azureDevOps.ts:81-86). The BKL-43 removal path zeroes **other people's** Tasks for a viewer who has no `work.hours` right at all. Confirms backlog CR-PB-01 / CR-P1-02 for this path. | `hoursWhy = useWriteBlock().why('work.hours')` is used only as `disabled`/`title` (lines 32,125-126); `changes` (line 36-43) keeps whatever is in `typed`, and `selection.removals` is built and ticked for everyone (closeList.ts:52,78) with no hours right required; `closeChosen` lines 92 and 99 write unconditionally. | Re-check the month lock and `work.hours` where the hours are written (in `closeChosen`, or by passing a per-Task permission map into it); keep the `disabled` attribute as the hint only. | High |
| CR-S12-06 | Weak Design | Medium | src/useOnDemand.ts:125-186; src/pages/OnDemandPage.tsx:94-96,216-231 | On the Git side the page's **role rights** (`ondemand.edit`, `ondemand.setup`) exist only in the component: `store.update` enforces sample and the Git token, not the right — so the new-columns part of a bulk upload (`withNewColumns`, OnDemandPage.tsx:224) is authorised solely by `UploadDialog` zeroing `chosen` when `setupReason` is set (BulkUploadDialogs.tsx:82). | `update()` (useOnDemand.ts:144-159) calls only `refuse(id)`; `uploadNow` applies `withNewColumns(base, added)` with whatever `added` the dialog gave. | Give `useOnDemand` the two reasons (or a `can(…)` callback) and refuse in `update`/`save` as it refuses sample data. | High |
| CR-S12-07 | Bug | Medium | src/pages/OnDemandPage.tsx:63-64 | The page silently **falls back to another page** (`store.pages[0]`) when its own id is gone. Where the component is keyed by a fixed id (`PageTabs.tsx:46`, `ToolValidations.tsx:949`) it is not remounted, so an open Upload Excel… / Replace… / drawer keeps running against the substituted page and its Save to Git writes there (rows of the deleted page become **added rows on the other page**). | `const listed = store.pages.find((entry) => entry.id === pageId) ?? store.pages[0]`; `loadNew` drops a page deleted by someone else (useOnDemand.ts:101-107); all writes use `page.id`. In `App.tsx:970` the `key` changes so it remounts — the embedded tabs do not. | Render an empty/"page removed" state when `pageId` is not found instead of substituting a page, and close open dialogs when the page id changes. | Medium |
| CR-S12-08 | Improvement | Medium | src/pages/OnDemandPage.tsx:247-273, 110; src/components/DataTable.tsx:170-198 | The table **re-sorts, re-filters and re-groups every render**: `columns` is rebuilt on each render, so `sortValue` (`sortColumn?.value`) and `ownColumns` are new identities and all three `useMemo`s miss. With `useNow()` (line 129) re-rendering every 30 s and every search keystroke/lock tick, this is an O(n log n) sort plus a full group tree over up to 5,000 rows each time. `rows` (line 110) is additionally defeated whenever the page object is rebuilt per render (a built-in list column → `resolveLists`, Sample, or a kept pending change: useOnDemand.ts:119-124). `pageFileBytes` (line 127) then re-serialises the whole page (up to 900 KB) too. | DataTable.tsx:173 `useMemo(..., [rows, sortValue, sortDesc])`, :193 `[sorted, filterKey, ownColumns]`, :195 `[filtered, levels.join('\n'), ownColumns]`; the witness the S06 reviewer named (OnDemandPage.tsx:247) is confirmed. | Memoise `columns` on `[page.columns, editRowsReason, locking.locks, now]`, or memoise the sort inside DataTable on the column **id** rather than the function identity. | High |
| CR-S12-09 | Improvement | Medium | src/bulkUpload.ts:301-321 | `applyUpload` is O(changes × rows): each of up to 2,000 updates calls `upsertRow` (maps all rows) and then `tag` (maps all rows again), allocating ~2 × 10⁷ row references for a maximum upload. Measured here: **863 ms** blocking for 2,000 updates on 5,000 rows (`s12perf.mjs`); on the 4× slower CI/E2E CPU that is ~3.5 s with no yield. `planUpload` is fine (114 ms). | `upsertRow` returns `{...page, rows: page.rows.map(...)}` (onDemand.ts:487) and `tag` (line 305) maps again, both inside the loop. | Build one `Map` of rows, apply all updates and the log comments in a single pass, then rebuild the row array once. | High |
| CR-S12-10 | Improvement | Medium | src/bulkUpload.ts:112 (`readCsv`, src/xlsx.ts:194-214) | The KB-04 reader limits are applied to **.xlsx only**: `maxInflatedBytes` and `maxSheetCells` live in the zip/sheet reader, while a **CSV** of up to 10 MB is parsed character by character on the main thread with **no cell or row cap** before `planUpload` can refuse it (`maxUploadRows` is checked after the whole file became arrays of strings). A 10 MB one-column CSV becomes ~10⁷ array entries and freezes the tab. | `readCsv` has no counter; `planUpload` refuses only at bulkUpload.ts:236, after parsing. The 10 MB check (`fileError`, line 104) is the only bound. | Apply `maxSheetCells` (and a row cap) inside `readCsv` and refuse early with the same message as the xlsx path. | High |
| CR-S12-11 | Bug | Medium | src/onDemand.ts:547-568 (551-552), 807-813 | After the merge of CR-S12-01 the page carries two columns of one name, and **Set up columns… can then never be saved**: `columnsError` refuses the drafts it built from the page itself ("There are two columns named …"), so the owner cannot change any column (type, option, required) until they first rename one. | `columnDrafts(page.columns)` (OnDemandPage.tsx:697) → `columnsError` line 551-552 returns on the duplicate; `mergeById` (line 812) keeps both entries when there is no base. | Let `columnsError` ignore a clash that already exists in the saved page (or auto-suffix the second name when reading), so the setup stays usable. | High |
| CR-S12-12 | Improvement | Low | src/components/BulkUploadDialogs.tsx:18, 57 | Neither download consults `ExportNoteContext`: `downloadXlsx(..., templateFileName(page))` and the error report get **no `Sample-` prefix and no "Sample data" line**, although both dialogs are rendered inside the sample provider (OnDemandPage.tsx:293). The S08 peer finding is **refuted as exploitable** — on a Sample page the two menu items are disabled (`templateReason`, `uploadReason`, OnDemandPage.tsx:216-217, 304-305) — but confirmed as a missing second line of defence: the marking promised by `exportNote.ts:3` rests on those two reason strings alone. | `exportNote.ts` claims "every table export inside a page shown with sample rows … is marked"; `templateWorkbook` / `errorReportCsv` take no note. | Read the context in both dialogs and prefix the file name / first line, so the claim holds wherever the dialogs are reached. | High |
| CR-S12-13 | Improvement | Low | src/useOnDemand.ts:200 | `saveLockSettings` is the only writer of the store without `refuse(id)`; it writes `row-locks.json` while a page is shown in Sample (the synthetic-sample guard in `useGitStorage` still applies, so this is defence in depth, not an open hole). | every other writer starts with `refuse(...)` (lines 133,145,170,182,196,198). | Add the same guard, or state why the lock timeout is exempt. | High |
| CR-S12-14 | Improvement | Low | src/bulkUpload.ts:265,270; src/contentBulk.ts:18; src/closeList.ts:14; src/pages/OnDemandPage.tsx:138 | Non-null assertions that hide a real possibility (265/270 are the cause of CR-S12-01) or repeat a lookup that the type system already proved (`hit!`, `findGroup(...)!`, `timeWritingMonth(utcMonthLabel(now))!`). | see the locations. | Remove by restructuring (narrow once into a local, carry ids not names). | High |
| CR-S12-15 | Improvement | Low | src/useOnDemand.ts:119-124 | Every render replays all kept pending changes over the page (`apply`) and rebuilds the page list (`sortPages`, `samplePage`, `resolveLists`, `withoutHidden`) outside any `useMemo`; a kept insights change therefore re-runs on each render of the app shell. | `const apply = (page) => (kept[page.id] ?? []).reduce(...)`, `const allPages = sortPages(saved.map(apply)).map(shown).map(...)`. | Wrap in `useMemo` keyed on `saved`, `kept` and `catalog`. | High |
| CR-S12-16 | Improvement | Low | src/components/CloseItemsDialog.tsx:36-43 | Hours typed before a month lock (or the right) is lost stay in `typed` and are still put into `changes`: the fields become `disabled` but the value already typed is written on Close. Minor face of CR-S12-05. | `for (const row of rows) { … if (!typed[row.item.id]) continue; … changes.set(...) }` — no re-check of `planningLockedNow` / `actualsLockedNow` / `hoursWhy`. | Filter `changes` through the same lock and right checks that `HoursFields` uses. | High |

## 5. Checks made that found nothing

- **Prototype pollution** on the upload path: reproduced the S08 input shape (`__proto__`, `constructor` as header
  names and as a Row ID cell) against `planUpload` + `applyUpload` (`s12probe.mjs`): no throw, no pollution — cell
  keys are always validated column ids (`idPattern`, onDemand.ts:294,653) and `Object.fromEntries` /
  `values[column.id]` create own properties. `closedHistory.ts:45,72` guards `__proto__` explicitly;
  `parseOnDemandPage`, `parseLog`, `parseInsights`, `parseRefs`, `parseNarrative` all reject non-matching ids.
- **XSS**: no `dangerouslySetInnerHTML` anywhere in `src`; the only `href`s in the slice (`row.item.url`,
  CloseItemsDialog.tsx:86) are app-built from the validated collection URL (azureRead.ts:235, https-only
  normalisation at azureRead.ts:94-98), not taken from the Azure response; the only inline `style` is
  `paddingLeft: ${row.depth * 20}px` (a number). Uploaded cell values and Azure titles are rendered as text only.
- **CSV / formula injection**: `csvCell`/`csvSafe` (csv.ts:4-6) neutralise the error report, and `parseCell`
  neutralises text values on the way in (bulkUpload.ts:163,189); file names are stripped of control characters and
  path separators (`printable`, `uploadName`, `templateFileName`).
- **Secrets**: no PAT or token is written to state, logs, commit messages, file names, error text or Git in this
  slice; `ContentBulkCreate` keeps the PAT in a local const only.
- **Timers / listeners**: the drawer's interval and `input/keydown/pointerdown` listeners are removed and the lock
  released on cleanup (OnDemandPage.tsx:507-512); the export menu's document listeners are removed
  (DataTable.tsx:162-168); `closedHistory` caches are bounded at 5,000 entries, the convert-hint list at 200.
- **On-premises read-only**: enforced at the transport for every changing operation (azureClient.ts:237), so the
  close and bulk-create paths of this slice cannot write to an on-prem server.
- **Dependencies / build**: this slice adds no dependency; `npx tsc -b` clean, `pnpm lint` clean for these files.

## 6. KNOWN-ISSUES / CODE-REVIEW-BACKLOG re-checked

| Entry | Result |
|---|---|
| CR-P1-07 / CR-PB-05 (Feature closure skips open descendants below closed intermediates) | **Still open, confirmed twice** — CR-S12-02 (`closeTree`) and CR-S12-03 (`featureClosePlan`), both reproduced. |
| CR-P1-02 / CR-PB-01 (month Plan/Actual locks bypassed by bulk writes) | **Still open on this path** — CR-S12-05: no lock check in `closeChosen` or `updateAzureTimeWritingEffort`. |
| CR-PB-11 (a bulk operation creates items, then omits created IDs when a later write fails) | **Not reproduced here**: `ContentBulkCreate` reports `HierarchyCreationError.createdItems` back to the board and lists each failure (ContentBulkCreate.tsx:59-60). |
| LIM-92 (bulk upload limits: Row ID not protected, Multi-select checked on upload only) | Matches the code (`matchHeader`, `parseCell`, the preview). It does **not** cover CR-S12-01 (duplicate column names). |
| LIM-88 (Replace… whole-cell match, locks taken after the pop-up not seen) | Matches the code (`lockedKeys` is a snapshot, OnDemandPage.tsx:201). |
| KB-46 (closed month Task read-only on Time Writing only) | Matches the code. |

## 7. Counts

By severity: **Critical 1**, High 4, Medium 6, Low 5 (16 findings).
By category: Bug 6, Weak Design 2, Improvement 8, Open Item 0, Future Item 0.
