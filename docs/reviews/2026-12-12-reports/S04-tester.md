# S04 — Git storage: hook, queue, trees, watch, snapshots — Tester review

## 1. Files read

Source (16):

| File | Coverage |
|---|---|
| `/home/user/Test/src/useGitStorage.ts` | read in full (1298 lines, in three parts) |
| `/home/user/Test/src/gitStorage.ts` | read in full |
| `/home/user/Test/src/gitTrees.ts` | read in full |
| `/home/user/Test/src/gitSaveQueue.ts` | read in full |
| `/home/user/Test/src/gitWatch.ts` | read in full |
| `/home/user/Test/src/gitSnapshots.ts` | read in full |
| `/home/user/Test/src/cloudSnapshots.ts` | read in full |
| `/home/user/Test/src/components/GitStorage.tsx` | read in full |
| `/home/user/Test/src/components/OlderCopies.tsx` | read in full |
| `/home/user/Test/src/components/RetiredFiles.tsx` | read in full |
| `/home/user/Test/src/retiredData.ts` | read in full |
| `/home/user/Test/src/pages/SnapshotsPage.tsx` | read in full |
| `/home/user/Test/src/settingSaves.ts` | read in full |
| `/home/user/Test/src/accessSave.ts` | read in full |
| `/home/user/Test/src/versionHistory.ts` | read in full |
| `/home/user/Test/src/components/VersionHistory.tsx` | read in full |

Tests (9):

| File | Coverage |
|---|---|
| `/home/user/Test/tests/git-storage.test.mjs` | read in full |
| `/home/user/Test/tests/git-save-queue.test.mjs` | read in full |
| `/home/user/Test/tests/git-snapshots.test.mjs` | read in full |
| `/home/user/Test/tests/git-watch.test.mjs` | read in full |
| `/home/user/Test/tests/cloud-snapshots.test.mjs` | read in full |
| `/home/user/Test/tests/merge-after-write.test.mjs` | read in full |
| `/home/user/Test/tests/retired-data.test.mjs` | read in full |
| `/home/user/Test/tests/version-history.test.mjs` | read in full |
| `/home/user/Test/e2e/fakeGitHub.mjs` | read in full |

Also read for evidence (not part of the slice): `tests/row-files.test.mjs` (excerpts), `tests/page-files.test.mjs`
(excerpts), `tests/row-locks.test.mjs` (excerpts), `tests/targeted-settings.test.mjs` (excerpts),
`e2e/page-notices.e2e.mjs`, `e2e/planning-split.e2e.mjs` (excerpts), `e2e/custom-streams.e2e.mjs` (excerpts),
`e2e/documents-and-data.e2e.mjs` (excerpts), `e2e/pi-meeting-pptx.e2e.mjs:326-404`, `src/components/ui.tsx:139-142`,
`src/useOnDemand.ts:150-215`, `src/useSharedLists.ts:30-55`, `docs/TEST-PLAN.md`, `docs/KNOWN-ISSUES.md`,
`docs/CODE-REVIEW-BACKLOG.md`.

All 56 tests of the 7 unit test files of the slice pass
(`node --experimental-strip-types --test tests/git-storage.test.mjs … tests/version-history.test.mjs`).

---

## 2. Function-to-test map

"source regex" = the only L1 assertion is a regular expression over the **source text** of a file, not an execution of
it. "indirect" = reached through another module's test.

### `src/gitStorage.ts`

| Export / branch | Proven by |
|---|---|
| `normalizeSetupLinks` | `tests/setup-guide.test.mjs` |
| `movedRepositoryTarget` (hit / miss / case / null) | `git-storage.test.mjs:116-123` |
| `validateGitConfig` (ok, bad owner, `..`, non-json) | `git-storage.test.mjs:9-13` |
| `loadGitConfig` / `saveGitConfig` | `git-storage.test.mjs:14-15` |
| `loadGitConfig` catch (bad JSON / storage throws) | **none** |
| `loadGitToken`, `saveGitToken`, `forgetGitStorage` | **none** (TST-S04-11) |
| `planningData` / `applyPlanningData` / `serializePlanning` / `parsePlanning` | `git-storage.test.mjs:19-28, 88-141, 231-243` |
| `encodeBase64` / `decodeBase64` | `git-storage.test.mjs:25` |
| `historyUrl` | `git-storage.test.mjs:16` |
| `isNetworkFailure`, `isGitTimeout`, `withTimeLimit` | `git-save-queue.test.mjs:152`, `tests/page-tabs.test.mjs` |
| `gitRequestCount` | `tests/connection-speed-measure.test.mjs` |
| `failure` 401 / 409 / 422 / 404 / 5xx | `git-storage.test.mjs:41-42`, `git-save-queue.test.mjs:155-161`, `retired-data.test.mjs:56` |
| `failure` **403** (rights / rate limit) | `git-storage.test.mjs:85` (delete only); never from `fakeGitHub` (TST-S04-07) |
| `canWrite` (push false, 403, 422, 500, 401) | `git-storage.test.mjs:51-70` |
| `assertReadable` / `RepositoryUnreadableError` / probe reuse | `git-storage.test.mjs:162-195` |
| `isRepositoryUnreadable` | **none** |
| `readPlanningFile` (ok, missing, unreadable, >1 MB) | `git-storage.test.mjs:30-43, 222-228` |
| `siblingConfig` | indirect everywhere |
| `fileCommits` | `tests/removed-connections.test.mjs` |
| `lastCommit` (app tag / GitHub author) | `git-watch.test.mjs:104-105`; failure→null **none** |
| `saverTag` / `saverOf` / `signMessage` / `setCommitSaver` | `git-watch.test.mjs:82-100` |
| `readTextAt` (ok, bad ref, missing) | `git-storage.test.mjs:173, 213`; bad-ref throw **none** |
| `readTextFile` / `writeTextFile` | `git-storage.test.mjs`, `retired-data.test.mjs`, `git-watch.test.mjs:98` |
| `writeTextFile` "returned no version id" | **none** |
| `bytesToBase64` ≤ 0x8000 | indirect (`writeQueuedBinary` test, 2 bytes) |
| `bytesToBase64` > 0x8000 chunk loop | **none** (TST-S04-13) |
| `writeBinaryFile` | indirect only (`git-save-queue.test.mjs:145`) |
| `readBinaryFile` | `git-storage.test.mjs:169` (404 path only) |
| `deleteFile` (ok, missing, 403) | `git-storage.test.mjs:73-86` |
| `listFolder` / `listEntries` (file, dir, missing) | `git-snapshots.test.mjs:34-49`, `git-storage.test.mjs:170-171` |
| `deleteFileAt` (ok, stale sha → false) | `retired-data.test.mjs:45-66` |
| `readRawFile` / `fileSha` | `git-snapshots.test.mjs:34-49` |
| `replaceUnsavedText` / `confirmReplace` | `git-storage.test.mjs:143-156` |
| `contentText` encoding `none` → blob read | `git-storage.test.mjs:197-228` |
| `contentText` blob read fails (`!response.ok`) | **none** |

### `src/gitTrees.ts`

| Export / branch | Proven by |
|---|---|
| `readTree` (normal) | indirect (`row-files.test.mjs`, `page-files.test.mjs` via `loadRowPage`) |
| `readTree` bad sha / `truncated: true` (line 27) | **none** — `fakeGitHub.mjs:141` hard-codes `truncated: false` |
| `readBlobs` GraphQL batch | indirect `row-files.test.mjs:130-136` |
| `readBlobs` GraphQL refused → REST (8 at a time) | indirect `row-files.test.mjs:130-136` (`graphql: false`) |
| `readBlobs` single blob `isTruncated: true` → REST (line 53) | **none** — `fakeGitHub.mjs:69` always `isTruncated: false` |
| `headOf` (ok) | indirect `commitFiles` tests |
| `headOf` "no commit"/"no tree" errors | **none** |
| `commitFiles` (text, delete, `{ sha }` move) | indirect `page-files.test.mjs`, `row-files.test.mjs`, `bulk-upload.test.mjs` |
| `commitFiles` non-fast-forward retry, then `GitQueueError` after 3 tries | **none** (the fake answers 422 only if the ref moved; no test moves it) |
| `branchExists` (true / 404 / other) | **none** at all (used at `useGitStorage.ts:856`) |
| `ensureBranch` exists / created / refused | `tests/row-locks.test.mjs:126-133` |
| `ensureBranch` race ("made by someone else", line 118) | **none** |

### `src/gitSaveQueue.ts`

| Export / branch | Proven by |
|---|---|
| `saveStamp`, `stampMessage`, `stampOf` (stamp / date / null) | `git-save-queue.test.mjs:46-52` |
| `latestStamp` | indirect only |
| `merge3` | indirect through `mergeKeyed`; "changed here, removed there" **none** |
| `mergeKeyed` (both sides, later wins, removal, no base, prototype) | `git-save-queue.test.mjs:54-63` |
| `mergeHistoryText` (rows, head, cut-off) | `git-save-queue.test.mjs:65-75` |
| `mergeHistoryText` 20 000-row cap | **none** |
| `mergeViewsDefaultsText`, `mergeKpiTrackerText`, `mergeViewsBackupText` | `git-save-queue.test.mjs:77-85` |
| `mergeKpiTrackerText` 20-sheet cap | **none** |
| `isTransient`, `saveFailureText` (5xx, network, timeout, page hint), `plainSaveError` | `git-save-queue.test.mjs:151-164` |
| `transientPause` | **none** (always stubbed) |
| `retryTransient` | `tests/page-files.test.mjs`, `tests/page-tabs.test.mjs` |
| `writeQueuedText` merge, conflict-retry, unchanged, 3-try `GitQueueError` | `git-save-queue.test.mjs:87-135` |
| `writeQueuedText` transient retry (500, 502-after-write, offline read, twice 500) | `git-save-queue.test.mjs:166-191` |
| `writeQueuedText` `mineLater` when `change.at === theirs` (boundary) | **none** |
| `writeQueuedText` file deleted in Git since `base` was read | **none** |
| `writeQueuedBinary` keptNewer, older removal, newer write | `git-save-queue.test.mjs:137-148` |
| `writeQueuedBinary` conflict retry, 3-try `GitQueueError`, transient failure | **none** (TST-S04-12) |
| `SaveQueue.enqueue/insert/pump` ordering by time | `git-save-queue.test.mjs:87-107` |
| `SaveQueue` same-second ordering by `seq` (the comment at line 197) | **none** |
| `SaveQueue.retry` after `GitQueueError` | `git-save-queue.test.mjs:131-134` |
| `SaveQueue` after a **non**-`GitQueueError` failure (nothing kept) | **none** → TST-S04-01 |
| `SaveQueue.subscribe` | indirect (`useGitStorage.ts:113`), no test |
| `outcomeText` | **none** |

### `src/gitWatch.ts`

| Export / branch | Proven by |
|---|---|
| `folderOf`, `watchedFolders`, `changedFiles` (changed/created/removed/not listed) | `git-watch.test.mjs:8-19` |
| `fileLabel` planning / part / page / page.json / dashboard / feature-setup / monthly-pack / azure-views / pi-review-form / shared-lists / tool-validations / menu-layout / fallback | `git-watch.test.mjs:21-27`, `page-files.test.mjs:86-87`, `planning-split.test.mjs:162`, `dashboard-pages.test.mjs:34`, `on-demand.test.mjs:39`, `page-builder.test.mjs:53`, `pi-review-setup.test.mjs:161`, `shared-lists.test.mjs:236`, `tool-validations.test.mjs:201` |
| `fileLabel` Access / Epic setup / Your Feature setup / Custom streams / Unassigned Other views / Your Other views / Monthly pack setup / Default views / Your views / Historical hours / KPI tracker / Row lock timeout | **none** (TST-S04-16) |
| `emptyWatch`, `rememberOwn(path, sha, replaced)`, `beginSave`/`endSave`, `newerFiles` | `git-watch.test.mjs:29-55` |
| `rememberOwn` with `replaced === undefined` (used at `useGitStorage.ts:427, 698`) | **none** |
| `pagesOfFile` planning / locks / row-locks / on-demand (both forms, rows, page.json) / dashboards / menu-layout / personal views / access / qe-mapping / custom-streams / epic-setup / monthly-pack / kpi-tracker / tool-validations / pi-review-form / shared-lists / fallback | `git-watch.test.mjs:57-80`, `admin-pages.test.mjs:52-53`, `row-locks.test.mjs:93-96`, `planning-split.test.mjs:163-165`, `page-files.test.mjs:88-89, 298`, `shared-lists.test.mjs:235`, `tool-validations.test.mjs:200`, `pi-review-setup.test.mjs:160` |
| `pagesOfFile` `feature-setup.json` / `feature-setup/<email>.json` / `other-views/*` / `azure-views.json` / `history-hours.json` / `monthly-pack-setup.json` | **none** |
| `pageMatches`, `changesForPage` | `git-watch.test.mjs:72-79` |

### `src/gitSnapshots.ts`

| Export / branch | Proven by |
|---|---|
| `sharedThroughGit` (on-prem / time-tracking / cloud) | `git-snapshots.test.mjs:11-19` |
| `snapshotFile` / `serializeSnapshot` (no PAT, no `fromGit`) | `git-snapshots.test.mjs:15-17` |
| `parseSnapshot` (ok, wrong kind, bad items, bad fetchedAt) | `git-snapshots.test.mjs:18, 51-59` |
| `parseSnapshot` invalid JSON branch | **none** |
| `snapshotDigest` (fetch time, item syncedAt, item count) | `git-snapshots.test.mjs:21-25` |
| `applySnapshots` newer/older/undefined/unreadable/otherQuery/one-by-one | `git-snapshots.test.mjs:21-32, 51-68, 96-106` |
| `snapshotFolder`, `snapshotFileName` | indirect |

### `src/cloudSnapshots.ts`

| Export / branch | Proven by |
|---|---|
| `freezeSnapshot` (keys, clone, bad month) | `cloud-snapshots.test.mjs:9-19, 81-91` |
| `snapshotFileName` | indirect `cloud-snapshots.test.mjs:37` |
| `uploadSnapshot` (no sha, read-back compare, mismatch, 401/403/422/500, offline) | `cloud-snapshots.test.mjs:28-53` |
| `uploadSnapshot` 50 MB limit (line 43) | **none** |
| `listSnapshots` (filter, sort, missing folder, 403) | `cloud-snapshots.test.mjs:55-66` |
| `listSnapshots` `Monthly-Pack` name | **none** |
| `snapshotDataKeys` | `cloud-snapshots.test.mjs:90` |

### `src/retiredData.ts` / `src/accessSave.ts` / `src/versionHistory.ts` / `src/settingSaves.ts`

| Export / branch | Proven by |
|---|---|
| `retiredFiles`, `isRetiredFile` (5 negatives), `retiredNotice`, `retiredCopyName`, `retiredDeleteMessage`, `retiredDeleteBlock` (all 6 reasons + order), `staleQeLine` (0/1/many) | `retired-data.test.mjs:21-43` — complete |
| `saveAccessChecked`, `accessConflictText`, `setStreamsGuard`, `assertCanManageStreams`, `streamsBlockedText` | `tests/admin-access-fixes.test.mjs` |
| `plainMarkdown`, `splitChange` (4 forms), `versionHistory`, `versionReleases`, `changeText` | `version-history.test.mjs:39-87` |
| `versionHistory` `kindNames` `New`→`Added`, `Updated`→`Changed`; `# ` line skip | **none** (only `Fixes`→`Fixed`) |
| `capacityParts/Fields/Values`, `capacityPartProblem`, `applyCapacityPart`, `thresholdFieldsOf`, `mergeThresholdGroups`, `thresholdProblems`, `thresholdSave` | `tests/targeted-settings.test.mjs` |
| `settingValueText` `profiles` / `bucketRules` / `sharedTime` / `capacityRoles` / `npra` = 0 | only `typeof … === 'string'` (`targeted-settings.test.mjs:188`) — TST-S04-21 |

### `src/useGitStorage.ts` (1298 lines) and the four components

**No test file imports `src/useGitStorage.ts`.** Its only L1 "coverage" is 11 source-text regular expressions in
`cloud-snapshots.test.mjs:72-76`, `git-snapshots.test.mjs:86-94`, `admin-access-fixes.test.mjs:107-111`,
`connection-speed-measure.test.mjs:407`, `custom-streams.test.mjs`, `view-definitions.test.mjs`,
`views-remove.test.mjs`. Everything else is reached, if at all, only through E2E scenarios.

Functions with **no unit test and no E2E** that I could find: `disconnect`, `backupViews`, `resetViews`,
`removeSnapshots` (source regex only), `removedViews`, `removeHistory`, `listWorkbooks`, `readWorkbook`,
`readMonthlyPack`/`writeMonthlyPack` (`packPath` guard), `clearViewRemoval`, `copySetsOf`/`removeCopies`,
`pushWindchillAnalysis`, `pushWindchill`, `pullWindchill`, `pullWindchillOne`, `windchillExportFiles`,
`startReadEnded` (source regex only), `pullSnapshots`/`pullSnapshot` (source regex only), `moveOtherViews`,
`ownOtherViews`, `retiredFileSha`'s non-retired refusal, `lockConfig` (`branchExists` path), `markNamed`.
The 39 `if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')` lines and the
78 lines holding `Connect Git storage first` are **not executed by any test** (the sample / not-connected refusals
that *are* tested — `retiredDeleteBlock`, `meetingSaveBlock`, `bulkSharedBlocked` — are separate UI-level
functions). See TST-S04-02.

| Component | Proven by |
|---|---|
| `GitStoragePanel` summary, Change connection…, Load latest | `e2e/shell.e2e.mjs` (TC-GIT-16/17/20), `e2e/planning-split.e2e.mjs:55-89` |
| `GitStoragePanel` `conflict` / `empty` pill and tone | **none** |
| `GitConnectionForm` | `e2e/shell.e2e.mjs` |
| `GitSyncBar` dirty / synced | `e2e/planning-split.e2e.mjs:28-29` |
| `GitSyncBar` not-connected / error+conflict / readOnly / isSample branches | **none** |
| `OlderCopies` + `DeleteCopiesDialog` | `e2e/page-file-names.e2e.mjs` |
| `olderCopyReason` reasons | no unit test (not exported) |
| `RetiredFilesPanel` / `RetiredFileNotice` | `e2e/remove-qe-mapping.e2e.mjs` |
| `SnapshotsPage` (save, history, refresh, restore backup, 200 MB limit, beforeunload) | **none** — no E2E (TST-S04-05) |
| `VersionHistory` table, Kind filter, search, Reset | `e2e/documents-and-data.e2e.mjs:41-67` |

---

## 3. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| TST-S04-01 | Bug | High | `src/gitSaveQueue.ts:176` with `src/gitSaveQueue.ts:235` and `src/components/ui.tsx:140` | After the GIT-27 double failure a queued save of a shared file is **silently dropped**, while its own message says "Your change is kept here — press Retry". No test asserts the queue state after a non-conflict failure, so the gap is invisible. | `writeQueuedText` throws `plainSaveError(...)` — a plain `Error` (`gitSaveQueue.ts:176`); `SaveQueue.pump` records a failure only `if (failure instanceof GitQueueError)` (`:235`); `SaveQueueStatus` offers Retry only when `state.failed` (`ui.tsx:140`). Run against a fetch that answers 500 to every PUT: `error class: Error`, `message: GitHub had a problem saving kpi-tracker.json (HTTP 500). Your change is kept here — press Retry in a minute.…`, **`queue state: { waiting: 0, failed: 0, error: '' }`**, `retry returns: []`. The test at `tests/git-save-queue.test.mjs:186-190` asserts only the rejection message and then calls `writeQueuedText` again **directly**, never through `queue.retry`. (On-Demand pages are safe — `useOnDemand.ts:158` keeps the change itself — but `useSharedLists.ts:42-45`, `HistoryPanel.tsx:125`, `useMenuLayout.ts:50-51`, `useToolValidations.ts:106`, `MonthlyPackSetupPanel.tsx:78` rely on the queue.) | Add `tests/git-save-queue.test.mjs` "GIT-27: a save that fails twice with HTTP 500 stays in its file's queue and Retry writes it": enqueue through `SaveQueue`, answer 500 to both PUTs, then assert `queue.state(path)` is `{ waiting: 0, failed: 1, error: /HTTP 500/ }` and that `await queue.retry(path)` writes the text to the fake. Fix by keeping the entry for every failure that leaves the file unwritten (or by wrapping in `GitQueueError`). | High |
| TST-S04-02 | Open Item | High | `src/useGitStorage.ts:1-1298` | The 1298-line hook — the one place that applies the sample, not-connected, read-only and rights refusals before any write to the shared repository — is reached by **no executed test**. No test file imports it; its L1 "coverage" is 11 regular expressions over its source text. 117 refusal lines (39 `if (isSample) throw …`, 78 lines holding `Connect Git storage first`) are never executed. | `git grep -l useGitStorage -- tests e2e` returns 7 files; each uses `readFileSync`/`code()` and `assert.match` over the text, e.g. `cloud-snapshots.test.mjs:72-76` (`assert.match(method, /isSample/)`), `git-snapshots.test.mjs:86-94`, `admin-access-fixes.test.mjs:107-111`. `grep -o "if (isSample) throw" src/useGitStorage.ts \| wc -l` → 39; `grep -c "Connect Git storage first"` → 78. No test reaches any of them (the tested sample blocks are the separate `retiredDeleteBlock`, `meetingSaveBlock`, `bulkSharedBlocked`). | Extract the writer bodies into a plain, testable module (as `src/meetingWrites.ts` already does after KB-190) or test the hook with a React test renderer, then add a table-driven test "every write of Git storage refuses the synthetic sample, a missing connection and a read-only token before any request": for each of the ~40 writers, call it with `isSample: true` / no config / `readOnly: true` against a fake fetch and assert it rejects **and that the fake received no request**. | High |
| TST-S04-03 | Open Item | High | `src/useGitStorage.ts:503-515` | `resetViews` (CON-88 "Back up and clean up") is a destructive multi-step write to shared storage — it writes the reset marker, empties `azure-views.json`, then deletes **every** `azure-data/*.json` and clears the local digests — and has no test of any kind: no unit test, no E2E, nothing for a partial failure (marker written, views emptied, half the data files deleted). `backupViews` (`:497-502`) has none either. | `git grep -l "resetViews\|backupViews" -- tests e2e` → empty. The loop `for (const entry of (await listFolder(…)).filter(…)) { if (await deleteFile(…)) removed += 1 }` has no roll-back and no record of what it deleted; the caller is told only `{ dataFiles: removed }`. | Add `tests/view-definitions.test.mjs` (or a new `views-reset.test.mjs`) "CON-88: the clean-up writes the marker, empties the shared setup and deletes every view's data in order; a failure half way leaves the marker and names what was not deleted" — drive the real sequence against `e2e/fakeGitHub.mjs` with three `azure-data/*.json` files and a fetch that fails on the second delete, asserting the writes that happened and the error the caller gets. Add an E2E for the Admin "Back up and clean up" action. | High |
| TST-S04-04 | Weak Design | High | `e2e/fakeGitHub.mjs:75` and `e2e/fakeGitHub.mjs:101` | The shared fake can **never** present a read-only token: it answers `{ permissions: { push: true } }` for the repository and `422` for the write-check probe, which `canWrite` reads as "may write". Every read-only refusal of this slice is therefore unproven against it, and most are unproven anywhere. | `if (rest === '' && method === 'GET') return json(200, { permissions: { push: true } })` (`:75`); `if (file === '.demand-planning-write-check') return json(422, …)` (`:101`) — and `gitStorage.ts:150` maps 422 to `true`. The only E2E that gets `readOnly` overrides the route by hand (`e2e/pi-meeting-pptx.e2e.mjs:340`). Uncovered read-only paths: `useGitStorage.ts:561` (`deleteRetiredFile`), `:963` (`saveSnapshot`), `:1148` (`pushSnapshotNow` note), `:317`/`:345` (`moveOtherViews`, `ownOtherViews` write-check gates), `GitStorage.tsx:52` (`GitSyncBar` read-only notice), `SnapshotsPage.tsx:22` (`writable`). | Give `fakeGitHub` a `canWrite: false` option (repository `permissions.push: false`, and 403 on every PUT/DELETE), then add: an E2E "a read-only Git token: Save to Git, Save snapshot to Git and Delete it from Git… are disabled with the reason, and nothing is written" asserting `gh.writes` stayed empty; and a unit test of `saveSnapshot`/`deleteRetiredFile` refusing before any request. | High |
| TST-S04-05 | Open Item | Medium | `src/pages/SnapshotsPage.tsx:1-87`, `tests/cloud-snapshots.test.mjs:68-79` | SNP-04…08 is user-facing and has **no browser scenario at all**; the L1 test whose name claims behaviour ("the page saves only with Git connected and a token that can write") asserts only that the string `disabled={!writable \|\| busy}` appears in the `.tsx` and that `isSample`/`writeCheck` appear in the hook's source. TC-SNP-02's own expectations (buttons disabled without Git / read-only / sample; one commit; success only after read-back) are not executed. | `grep -rln "Save snapshot to Git\|lte-snapshots\|Snapshot history" e2e/` → no match. `cloud-snapshots.test.mjs:70-76`: `assert.match(ui, /disabled=\{!writable \|\| busy\}/)`, `assert.match(method, /writeCheck/)`. The restore path (`inspectBackup`, the 200 MB limit at `SnapshotsPage.tsx:46`, the confirm checkbox, `store.restoreBackup`) and the `beforeunload` warning (`:30-35`) have neither. | Add `e2e/snapshots.e2e.mjs` "TC-SNP-02/TC-SNP-03: Save snapshot to Git writes one file in lte-snapshots/ and the history lists it; the buttons are disabled with the sample and with a read-only token" against `fakeGitHub` (with TST-S04-04's `canWrite: false`), asserting the single write, the file name, the success text and an empty `gh.writes` in the refused cases. Add a unit test of the 200 MB / invalid-backup refusal. | Medium |
| TST-S04-06 | Weak Design | Medium | `tests/git-snapshots.test.mjs:73-94` | The two tests that carry GIT-47 / TC-GIT-46 are **source-text regex assertions** over `src/App.tsx` and `src/useGitStorage.ts`: they prove the shape of the code, not its behaviour, and would pass on wrong output. `pullSnapshots` (`useGitStorage.ts:1166-1206`) is never executed, so its failure list, the duplicate-connection skip, the `isOtherView` skip, the removed-view filter and the `saveMeasurement` condition are all unproven. | `assert.ok(loop.indexOf('window.setTimeout(resolve, 0)') < loop.indexOf('readRawFile('), 'a turn before each file but the first')` and `assert.match(loop, /store\.setState\(\(state\) => \(\{ \.\.\.state, azureSources: applySnapshots\(…\)\.sources \}\)\)/)` (`:90-93`). The third test (`:96-106`) does execute `applySnapshots` — that one is sound. | Add `tests/git-snapshots.test.mjs` "GIT-47: pullSnapshots reads azure-data file by file — an unreadable file is reported and the rest still load; a file of a removed view, of an Other view and of a duplicate connection is skipped; a measurement is saved only for a file of this computer's query": extract the loop into a pure function taking the readers and the stores, and drive it against `fakeGitHub` with five files (one invalid JSON, one removed, one Other view, one duplicate, one good), asserting `{ files, applied, added, failed, otherQuery }`. | Medium |
| TST-S04-07 | Open Item | Medium | `e2e/fakeGitHub.mjs:69`, `e2e/fakeGitHub.mjs:141`, `src/gitTrees.ts:27`, `src/gitTrees.ts:53`, `src/gitStorage.ts:131` | The fake never returns a **rate limit (403)**, never a **server error (5xx)** and never a **truncated tree or blob**, so three error paths the code was written for cannot be reached by any test that uses it. | `fakeGitHub.mjs:141`: `json(200, { sha: …, tree: found.entries, truncated: false })` — so `gitTrees.ts:27` (`if (body.truncated) throw new Error('GitHub cut the list of rows short…')`) is unreachable. `fakeGitHub.mjs:69`: `{ text: blobs.get(…), isTruncated: false }` — so the per-blob REST fallback guarded by `blob.isTruncated !== true` (`gitTrees.ts:53`) is never taken. No path in `handle()` returns 403 or 500/502/503/504, and `grep -rn "429\|rate limit" tests/*.mjs` shows nothing for Git storage: the "or the rate limit was reached" message (`gitStorage.ts:131`) is produced only by hand-built responses in `git-storage.test.mjs:85` (delete) and never for a read, a listing or a tree. | Add options to the fake: `truncateTrees`, `truncateBlobs`, `failWith: { status, times }`. Then add: "OND-31: a rows folder GitHub cuts short is reported, not read half" (assert the message and that no page is shown); "OND-31: a blob GraphQL returns truncated is read through the REST API" (assert the extra `/git/blobs/` call and the full row text); "GIT-27: a listing or a read refused with 403 (rate limit) is reported and nothing in this browser is cleared". | Medium |
| TST-S04-08 | Open Item | Medium | `e2e/fakeGitHub.mjs:61-160`, `tests/git-save-queue.test.mjs:13-41` | The conflict and concurrency guarantees of GIT-17 are proven **only** against the hand-rolled fake inside `git-save-queue.test.mjs` with its explicit `meddle` hook. `e2e/fakeGitHub.mjs` does enforce stale-sha conflicts (409 at `:108`, 422 at `:107`, non-fast-forward 422 at `:126`), but `handle()` is a synchronous function with no interleaving, so **no test produces a real race**: every "someone else saved" is a scripted `gh.put()` or a `meddle` callback between awaits. Paths proven only this way: `writeQueuedText`'s read-merge-write race and its 3-try exhaustion, `commitFiles`'s branch-moved retry (not proven at all), `ensureBranch`'s "made by someone else at the same moment" (`gitTrees.ts:118`, not proven), and two windows of the same browser (`useGitStorage.ts:97-108`, `BroadcastChannel`, not proven). | `fakeGitHub.mjs:61` `function handle(method, url, bodyText, accept = '')` — synchronous; the only asynchrony is the `delay` **before** `handle` (`:163`), so two in-flight writes are still serialised in resolution order. `grep -rn "gh.put(" tests/` shows the scripted form. The 3-try exhaustion test (`git-save-queue.test.mjs:121-135`) uses `github.meddle` on the local fake. | Add to `e2e/fakeGitHub.mjs` a `before(method, path)` hook (the `meddle` of the local fake) and one test that uses it: "GIT-17: two browsers saving the same file in the same second both end up in Git, in commit-time order, each as its own commit" — two `SaveQueue`s over one `fakeGitHub`, the hook committing the other side's text just before each PUT; assert both changes are in the file and `gh.writes` holds two commits. Add "OND-33: a commit of many files started again when the branch moved meanwhile" for `commitFiles`, and a `BroadcastChannel` test for "saved by you in another window". | Medium |
| TST-S04-09 | Bug | Medium | `src/useGitStorage.ts:401` | The notice sends people to the wrong place for their work email, and **no test asserts any of the `viewsSync` / `viewsAlert` texts**, so the wrong text is invisible to the suite. This re-confirms `docs/KNOWN-ISSUES.md` KB-53, which is marked **Reopened** and names `useGitStorage.ts:160` (the line has since moved to 401). | `'Your Time Writing connection had another person\'s email from the shared setup; it was removed — enter your own work email in My settings → Servers and PATs. '` — but the work email is its own setting: `AdminPage.tsx:476` `{ key: 'email', label: 'Your work email', scope: 'you' }`, and `AzureConnections.tsx:394` tells people "Your work email is set on its own under Admin → Streams → **Your work email**". `git grep -l "emailCleared" -- tests e2e` → only `view-definitions.test.mjs` for the flag, never the text. | Add `tests/view-definitions.test.mjs` (or a new `views-sync-text.test.mjs`) "GIT-26/CON-82: the sync notice names the page where each setting lives" — extract the notice into a pure function and assert it names "Your work email" (and that no notice names a page that is not in `src/pages/registry.ts` / the Admin tab list). Fix the text in the same change, and close or re-word KB-53. | High |
| TST-S04-10 | Open Item | Medium | `src/useGitStorage.ts:991`, `src/useGitStorage.ts:1004`, `src/useGitStorage.ts:547-551` | Three input guards that keep reads and writes inside the data repository have **no test**: `readWorkbook`'s traversal / extension / prefix check, `packPath`'s Monthly-pack name check, and `retiredTarget`'s "only the listed names" check. `isRetiredFile` itself is well tested (`retired-data.test.mjs:24`), but the hook's use of it is not. | `if (!/\.xlsx$/i.test(path) \|\| path.includes('..') \|\| (base && !path.startsWith(`${base}/`))) throw new Error('Not a workbook of the data repository.')` (`:991`); `if (!/^(?:monthly-pack-setup\.json\|monthly-pack\/\d{4}-(?:0[1-9]\|1[0-2])\.json)$/.test(name)) throw …` (`:1004`); `if (!isRetiredFile(name)) throw new Error(\`${name} is not a file the app has retired.\`)` (`:549`). `git grep -l "readWorkbook\|packPath\|listWorkbooks" -- tests e2e` → empty. | Extract the three guards as pure functions and add "HIS-11/PCK/GIT-28: only a workbook of the data repository, only a Monthly pack file and only a retired file can be read or written": assert refusal for `../secrets.json`, `history/../../x.xlsx`, `other-repo/plan.xlsx`, `notes.txt`, `monthly-pack/2026-13.json`, `monthly-pack/2026-1.json`, `qe-mapping.JSON`, `data/qe-mapping.json`, and acceptance for the valid forms. | High |
| TST-S04-11 | Open Item | Medium | `src/gitStorage.ts:59-61`, `src/useGitStorage.ts:1291-1294`, `src/components/GitStorage.tsx:18` | The token's storage and Disconnect have no test: `loadGitToken`, `saveGitToken`, `forgetGitStorage` are not imported by any test, and `disconnect()` — which must remove the token **and** the config and reset the state — is reached by no unit test and no E2E (the Disconnect button is never clicked anywhere). This is the path that keeps a PAT out of a shared browser profile. | `git grep -l "loadGitToken\|saveGitToken\|forgetGitStorage" -- tests e2e` → empty. `grep -rln "Disconnect" e2e/*.e2e.mjs` → empty. `loadGitConfig`'s catch and `loadGitToken`'s catch (storage unavailable) are untested too. | Add `tests/git-storage.test.mjs` "GIT-02: the Git token is read and written only in this browser's storage, and Disconnect removes both the token and the connection": a fake `Storage` asserting the two keys written and both removed by `forgetGitStorage`, plus the `catch` path with a `getItem` that throws. Add an E2E step clicking Disconnect and asserting the panel shows "Not connected" and that `localStorage` holds neither key. | High |
| TST-S04-12 | Open Item | Medium | `src/gitSaveQueue.ts:183-194` | `writeQueuedBinary` — the only writer of the two PowerPoint templates — has **no transient (GIT-27) retry at all** and no test for a transient failure: a 500 from GitHub throws the raw `GitServerError` straight to the caller, so the template save does not get the "tried once more by itself, then said in plain words" behaviour the module's own comment (`:110-116`) promises. Its conflict retry and its 3-try `GitQueueError` are untested too. | `catch (failure) { if (!(failure instanceof GitConflictError)) throw failure }` (`:191`) — no `isTransient` branch, unlike `writeQueuedText:175`. `git-save-queue.test.mjs:137-148` covers only keptNewer, an older removal and a newer write; no 500, no conflict, no exhaustion. | Add "GIT-27/PCK-08: a template save that GitHub answers with 500 is tried once more and then said in plain words, with the template kept": assert one retry, the `saveFailureText` wording, and the file unchanged. Add "a conflict on the template write reads the latest stamp again and gives up after three tries with a `GitQueueError`". Then either add the transient retry to `writeQueuedBinary` or state in the comment that the template is excluded. | High |
| TST-S04-13 | Open Item | Medium | `src/gitSaveQueue.ts:72`, `src/gitSaveQueue.ts:96`, `src/gitSaveQueue.ts:167`, `src/gitSaveQueue.ts:218`, `src/cloudSnapshots.ts:43`, `src/gitStorage.ts:298` | Boundaries and limits of the queue and the snapshot upload are never tested: the 20 000-row cap of the history merge, the 20-sheet cap of the KPI merge, `mineLater` at an **equal** timestamp, the same-second ordering the code comments promise, the 50 MB snapshot refusal, and the 32 KB chunking of `bytesToBase64`. | `.filter(…).slice(0, 20000)` (`:72`); `.slice(0, 20)` (`:96`); `!theirs \|\| change.at >= theirs` (`:167` — equal time means mine wins, untested); `.sort((a, b) => a.at.localeCompare(b.at) \|\| a.seq - b.seq)` with the comment "the same second in the order they were made" (`:197`, `:218`) — the test at `git-save-queue.test.mjs:95-102` uses three **different** times; `if (new Blob([body]).size > maxSnapshotBytes) throw …` (`cloudSnapshots.ts:43`) — no test ever exceeds it; `for (let at = 0; at < bytes.length; at += 0x8000)` (`gitStorage.ts:298`) — the only test passes 2 bytes. | Add: "GIT-17: two saves made in the same second run in the order they were made" (same `at`, different `seq`, assert the order); "GIT-17: two changes at the same second — the one saving here wins"; "HIS-04: a merge that would exceed 20 000 rows keeps the first 20 000" and the same for 20 sheets; "SNP-06: a snapshot above 50 MB is refused and nothing is written"; "a binary above 32 KB round-trips through base64" (e.g. 100 000 bytes). | High |
| TST-S04-14 | Open Item | Medium | `src/useGitStorage.ts:1145` | Re-check of `docs/CODE-REVIEW-BACKLOG.md` CR-P1-04 / CR-PB-03 ("a personal on-premises Azure view can reach shared Git snapshot upload"): the guard **now exists in the code**, but the test the backlog asks for — "Refresh a personal profile with writable Git configured and assert there is no shared write" — does not exist, so the finding cannot be closed on evidence. | `if (!config \|\| !token \|\| isSample \|\| profile.mine) return` (`:1145`). The `mine` guards that *are* tested are elsewhere: `mergeViews` (`removed-connections.test.mjs:16`), `withoutMyViews` (`my-views.test.mjs:43`), `isOtherView` (`other-views.test.mjs:27`). `git grep -n "profile.mine" -- tests e2e` → no match. | Add "SET-17: a My view's data is never saved to Git — a fetch of a personal on-prem view with a writable token writes nothing", driving `pushSnapshot` against `fakeGitHub` with `profile.mine = true` and asserting `gh.writes` is unchanged; then mark CR-P1-04 / CR-PB-03 confirmed-with-test or closed. | High |
| TST-S04-15 | Improvement | Low | `tests/git-storage.test.mjs:46-48` | A test that asserts only the **absence** of a name: it passes if `gitStorage.ts` is emptied, renamed or broken, so it proves nothing about GIT-43 beyond "no export of that name". Its title claims a requirement ("the single planning file has no writer any more"). | `assert.equal('writePlanningFile' in await import('../src/gitStorage.ts'), false)`. | Keep it as a guard but pair it with a positive assertion in the same test: that `writePlanning` of `planningSplit` is the only writer reached by a save, and that a save against `fakeGitHub` leaves `planning-data.json` byte-identical (the E2E `planning-split.e2e.mjs` does assert this — cite it in TC-GIT-42 instead of relying on the `in` check). | High |
| TST-S04-16 | Open Item | Low | `src/gitWatch.ts:30-50`, `src/gitWatch.ts:107-147` | The **order** of the `fileNames` and `pagesOfFile` patterns carries behaviour and is untested: `other-views/unassigned.json` must come before `other-views/[^/]+\.json`, and `feature-setup.json` before `feature-setup/[^/]+\.json`. Reordering them would silently relabel "Unassigned Other views" as "Your Other views" with no test failing. Twelve labels and six `pagesOfFile` branches have no test at all. | `[/(^\|\/)other-views\/unassigned\.json$/, 'Unassigned Other views'], [/(^\|\/)other-views\/[^/]+\.json$/, 'Your Other views']` (`:37-38`). Untested labels: Access, Epic setup, Your Feature setup, Custom streams, Unassigned Other views, Your Other views, Monthly pack setup, Default views, Your views, Historical hours, KPI tracker, Row lock timeout. Untested `pagesOfFile` branches: `feature-setup.json`, `feature-setup/<email>.json`, `other-views/*`, `azure-views.json`, `history-hours.json`, `monthly-pack-setup.json` (the test at `git-watch.test.mjs:68` uses `custom-streams.json`, which returns the same array, so it does not distinguish them). Also `tests/shared-lists.test.mjs:236` calls `fileLabel(path)` with one argument (`planningPath` undefined). | Add one table-driven test "GIT-15/GIT-18: every shared file has its own name and its own pages" iterating a list of `[path, label, pages, quiet, loader]` covering all 20 `fileNames` rows and all `pagesOfFile` branches, with `other-views/unassigned.json` and `feature-setup/ana@x.com.json` as the order cases. Fix the one-argument call. | High |
| TST-S04-17 | Improvement | Low | `e2e/documents-and-data.e2e.mjs:58-61` | The Version history scenario hard-codes one real release-notes entry — PR #49, version 15.5.0 and its exact change titles — so it fails whenever that entry is re-worded, and it tests the data rather than the feature. | `await page.getByRole('searchbox', …).fill('#49')` then `assert.match(…, /v15\.5\.0\s+Added, Changed\s+Calculation v3 with standard deductions; Calculation versions\s+#49\$/)`. | Derive the search term and the expected row from `versionHistory(readFileSync('docs/RELEASE-NOTES.md'))` in the test (pick the newest release that has a `pr` and two kinds), so the scenario checks the filter and the search rather than one historical entry. | High |
| TST-S04-18 | Open Item | Low | `src/components/GitStorage.tsx:48-59`, `src/components/GitStorage.tsx:6-7` | Four of the six `GitSyncBar` branches and the `conflict` / `empty` states of the panel have no test and no E2E: not connected, error/conflict with "Load latest from Git", read-only, and sample. The `conflict` status itself is never produced anywhere in the suite. | `e2e/planning-split.e2e.mjs:28-29` covers `.git-bar-dirty` and `.git-bar-synced` only; `grep -rn "git-bar" e2e/` finds nothing else. `status` is set to `'conflict'` only at `useGitStorage.ts:280` (`error instanceof GitConflictError`), which no test reaches. | Add an E2E "TC-GIT-10/GIT-16: someone else saves the planning data first — Save to Git shows the conflict bar, Load latest from Git asks before replacing unsaved changes" (commit `setup/people.json` in the fake between the load and the save), and E2E or component assertions for the not-connected, read-only and sample bars. | High |
| TST-S04-19 | Open Item | Low | `src/versionHistory.ts:22`, `src/versionHistory.ts:60` | Two branches of the release-notes reader are untested: the old kind names `New` → `Added` and `Updated` → `Changed` (only `Fixes` → `Fixed` is covered), and the `line.startsWith('# ')` skip inside an entry. | `const kindNames = { New: 'Added', Updated: 'Changed', Fixes: 'Fixed' }` (`:22`); `version-history.test.mjs:26` uses `**Fixes**` only. | Extend the synthetic notes in `tests/version-history.test.mjs` with a `**New**` and an `**Updated**` section and an `# ` line inside an entry, and assert the mapped kinds and that the `# ` line is not a change. | High |
| TST-S04-20 | Open Item | Low | `tests/merge-after-write.test.mjs:1-358` | This file is named as a test of this slice but imports **nothing** from it (`connectionSpeed`, `azureDevOps`, `closeChain`, `monthTaskAction`) and gives it no coverage; it is itself largely source-text assertions over page files (`count`, `includes`, `assert.match` over `.tsx` text), e.g. `:227` counts regular-expression matches in four page files. | `import { fetchAfterSave } from '../src/connectionSpeed.ts'` … and `:115`, `:181-227`, `:333-357`. | Correct the slice / plan mapping so this file is not counted as Git-storage coverage, and replace the heaviest source-text assertions (`:181-227`, `:333-357`) with behaviour tests of the extracted save sequences. | High |
| TST-S04-21 | Improvement | Low | `tests/targeted-settings.test.mjs:188` | A loop that cannot fail for a wrong value: it asserts only that `settingValueText` returns a string for every catalogue id, which would pass for `''` or for the wrong setting's text. Four cases of the switch (`profiles`, `bucketRules`, `sharedTime`, `capacityRoles`) and `npra` with 0 ("No maximum") have no stronger assertion. | `for (const id of Object.keys(settingsCatalogue)) assert.equal(typeof settingValueText(id, context), 'string', id)`; `src/settingSaves.ts:100-103`, `:99`. | Replace the loop with a table of `[id, expected text]` for every catalogue id (the loop then also proves completeness), and add the `npraHoursPerMonth: 0` case. | High |

### Counts

By severity: **High 4** (TST-S04-01…04), **Medium 10** (TST-S04-05…14), **Low 7** (TST-S04-15…21). Total 21.

By category: **Bug 2** (01, 09), **Open Item 14** (02, 03, 05, 07, 10, 11, 12, 13, 14, 16, 18, 19, 20 — 13 plus 06 is
Weak Design, see below), **Weak Design 2** (04, 06, 08 — 3), **Improvement 3** (15, 17, 21).
Exactly: Bug 2 · Weak Design 3 (04, 06, 08) · Open Item 13 (02, 03, 05, 07, 10, 11, 12, 13, 14, 16, 18, 19, 20) ·
Improvement 3 (15, 17, 21) · Future Item 0.

---

## 4. Which conflict and concurrency paths are proven only against a fake

- **Proven against `e2e/fakeGitHub.mjs`** (which does enforce stale-sha conflicts — 409 at `:108`, 422 at `:107`,
  non-fast-forward 422 at `:126` — so these are real checks, not forgiving ones): the retired-file delete at a stale
  version (`retired-data.test.mjs:45-66`), the >1 MB read and queued save (`git-storage.test.mjs:197-220`), the row
  files' tree/blob/commit reads.
- **Proven only against the hand-rolled fake in `tests/git-save-queue.test.mjs:13-41`**, with the other side's save
  injected by a `meddle` callback between awaits: `writeQueuedText`'s read-merge-write, its conflict retry, its
  3-try `GitQueueError`, the merge functions in a real write, the transient (500 / 502 / offline) retries.
- **Not proven at all**: `commitFiles`'s "the branch moved, start again" loop and its `GitQueueError` after 3 tries
  (`gitTrees.ts:85-96`); `ensureBranch`'s "made by someone else at the same moment" (`:118`);
  `writeQueuedBinary`'s conflict retry and exhaustion; the two-windows-of-one-browser case
  (`useGitStorage.ts:97-108`); any genuinely interleaved pair of writers (the fake's `handle()` is synchronous);
  GitHub rate limiting (403) for any read, listing or tree; a truncated tree or blob.

## 5. Flaky waits in E2E

I found **no wait on elapsed time** that would break at `E2E_CPU_SLOWDOWN=4` in the scenarios of this slice: the
`until`/`checkUntil` helpers poll a condition, and `e2e/page-notices.e2e.mjs` moves the app's own clock
(`page.clock.fastForward('05:01')`, `:148-155`) rather than waiting five minutes. Two patterns are worth tidying but
are not flaky failures: `e2e/custom-streams.e2e.mjs:95` and `:120` fall out of their polling loop without asserting
the condition, so a timeout surfaces as a `TypeError` on the next line rather than a clear message; and
`e2e/shell.e2e.mjs:1264` delays a route by a real 20 s on purpose (the GIT-46 hang), which is wall-clock, not CPU,
and so survives the slowdown.

## 6. Not covered / not verified

- **Runtime line coverage of `src/useGitStorage.ts`.** I established that no test *imports* it and that its L1
  claims are source-text regexes, and I listed the functions I could find no E2E for by searching the E2E files for
  their user-facing labels. I did **not** instrument the E2E run to measure which of its 1298 lines a browser
  scenario actually executes, so the share of the file reached by E2E is **not verified**; the firm statements are:
  zero unit-test execution, and the 117 refusal lines named in TST-S04-02 reached by nothing.
- **`e2e/*.e2e.mjs` were not read in full** (only the git-relevant parts named above and the grep results across all
  97 files); they are not part of the slice.
- I did not run `pnpm test:e2e` (it needs `pnpm build:web` and a browser), so every E2E statement rests on reading
  the scenarios, not on observing them.
- `docs/KNOWN-ISSUES.md` re-checked for this slice: KB-45, KB-63, KB-73, KB-80, KB-82, KB-90, KB-92, KB-100,
  KB-133, KB-163, KB-244 all have code in place and a test I could name (see the map); **KB-53 is still open** for
  `useGitStorage.ts:401` (TST-S04-09); KB-190's fix is in `meetingWrites.ts`, outside this slice, and the
  read-only part of it is only reachable in E2E through the hand-written route of `pi-meeting-pptx.e2e.mjs:340`
  (TST-S04-04); OI-23 (remove `planning-data.json`) and LIM-380 remain open by design, matching the code.
- `docs/CODE-REVIEW-BACKLOG.md` re-checked: CR-P1-04 / CR-PB-03 — guard present, test missing (TST-S04-14);
  CR-PB-04 no longer applies (no SharePoint code in `src/store.ts`, asserted at `cloud-snapshots.test.mjs:77-78`);
  CR-PB-09 (cached rows bound to the connection scope) touches `applySnapshots`' `queryOf` check, which **is**
  tested (`git-snapshots.test.mjs:61-68`); the rest of the backlog does not touch this slice.
