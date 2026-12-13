# S07 — Page framework — Tester review

Reviewer role: **Tester** (independent review team, `docs/reviews/README.md`).
Slice: 32 source files, 18 test files. Unit tests of the slice were run read-only
(`node --experimental-strip-types --test tests/page-*.test.mjs tests/row-*.test.mjs` → **80 pass, 0 fail**).
One probe test was written **in the scratchpad only**
(`/tmp/claude-0/s/308997833259/scratchpad/probe/lock-not-enforced.test.mjs`) to prove TST-S07-01. Nothing under
`/home/user/Test` was changed.

## 1. Files read

### Source (all read in full)
| File | |
|---|---|
| `/home/user/Test/src/pageFiles.ts` | read in full |
| `/home/user/Test/src/pageFilesGit.ts` | read in full |
| `/home/user/Test/src/pageNames.ts` | read in full |
| `/home/user/Test/src/usePageNames.ts` | read in full |
| `/home/user/Test/src/pageSettings.ts` | read in full |
| `/home/user/Test/src/components/PageSettings.tsx` | read in full |
| `/home/user/Test/src/usePageSettingsGear.ts` | read in full |
| `/home/user/Test/src/pageTabs.ts` | read in full |
| `/home/user/Test/src/usePageTabs.tsx` | read in full |
| `/home/user/Test/src/components/PageTabs.tsx` | read in full |
| `/home/user/Test/src/pageType.ts` | read in full |
| `/home/user/Test/src/usePageTypeChoice.tsx` | read in full |
| `/home/user/Test/src/components/PageTypeField.tsx` | read in full |
| `/home/user/Test/src/pageLayout.ts` | read in full |
| `/home/user/Test/src/pageEdits.ts` | read in full |
| `/home/user/Test/src/components/PageDialogs.tsx` | read in full |
| `/home/user/Test/src/components/PageGitNotice.tsx` | read in full |
| `/home/user/Test/src/pages/PagesMenuPage.tsx` | read in full |
| `/home/user/Test/src/pageSpeed.ts` | read in full |
| `/home/user/Test/src/usePageSpeed.ts` | read in full |
| `/home/user/Test/src/rowFiles.ts` | read in full |
| `/home/user/Test/src/rowPageGit.ts` | read in full |
| `/home/user/Test/src/rowLocks.ts` | read in full |
| `/home/user/Test/src/useRowLocks.ts` | read in full |
| `/home/user/Test/src/components/SectionTabs.tsx` | read in full |
| `/home/user/Test/src/components/EditorTabs.tsx` | read in full |
| `/home/user/Test/src/components/ResultTabs.tsx` | read in full |
| `/home/user/Test/src/qePage.ts` | read in full |
| `/home/user/Test/src/useQeSource.ts` | read in full |
| `/home/user/Test/src/components/QePageFields.tsx` | read in full |
| `/home/user/Test/src/components/QePick.tsx` | read in full |
| `/home/user/Test/src/components/GapsPanel.tsx` | read in full |

### Tests (all read in full)
`/home/user/Test/tests/page-files.test.mjs`, `page-hide.test.mjs`, `page-layout.test.mjs`, `page-settings.test.mjs`,
`page-speed.test.mjs`, `page-tabs.test.mjs`, `page-type.test.mjs`, `page-builder.test.mjs`, `row-files.test.mjs`,
`row-locks.test.mjs` — each read in full.
`/home/user/Test/e2e/page-builder.e2e.mjs`, `page-file-names.e2e.mjs`, `page-notices.e2e.mjs`, `page-settings.e2e.mjs`,
`page-tabs-insights.e2e.mjs`, `row-locks.e2e.mjs`, `qe-page.e2e.mjs`, `remove-qe-mapping.e2e.mjs` — each read in full.

Also read for context (not part of the slice): `e2e/fakeGitHub.mjs` (sha computation), `src/pages/OnDemandPage.tsx`
(lines 110–520, the lock-using drawer), `docs/TEST-PLAN.md` (TC-OND-26…33, TC-PGB-25…30), `docs/KNOWN-ISSUES.md`
(KB-49, LIM-24, LIM-27, LIM-28, LIM-116), `docs/CODE-REVIEW-BACKLOG.md`.

## 2. Function-to-test map

Legend: **T** = a test reaches it and asserts its behaviour; **i** = reached indirectly only (no assertion of its own
contract); **none** = no test reaches it.

### `pageFiles.ts`
| Export / branch | Proven by |
|---|---|
| `pageFileName` (all replacements, byte/char cut, Windows names, empty→Page, NFC) | **T** `page-files.test.mjs:23-52` |
| `pageStem`, invalid-id throw | **T** `page-files.test.mjs:49,51` |
| `parseStem` (both forms, 11 refusals, round trip) | **T** `:65-73` |
| `isStem` | **i** (only through `checked`) |
| `stemFilePath` / `stemFolderPath` + throw | **T** `:82-84` |
| `pageIdOfPath` (page file, page folder, `rows`, dashboards, refusals) | **T** `:78-81`, `:293-295`; `counter.json` suffix branch **none** |
| `pageEntryOf` (file, dir, non-json, marker stem, dashboards dir) | **T** `:74-77`, `:296` |
| `resolvePages` — old/new form, dir wins, marker shas, date tie-break, named tie-break | **T** `:92-110` |
| `resolvePages` — last tie-break `a.stem.localeCompare` | **none** |
| `dashboardFilePath` + throw | **T** `:290-292` |
| `copySets` (page, dashboard, none) | **T** `:259-262` |
| `contested` | **T** `:106` |
| `updateMarker`, `markerVersion` (good, wrong kind) | **T** `:246-248`; malformed `minVersion` (`"1.2"`, number) **none** |
| `olderThan` (4 cases) | **T** `:249-252`; short version strings (`"11"`) **none** |
| `gitBlobSha` | **T** cross-checked against `fakeGitHub`'s independent sha1 at `:112-117` |

### `pageFilesGit.ts`
| Export / branch | Proven by |
|---|---|
| `listPages`, `resolveFolder`, marker detection, commit reads only for contested | **T** `page-files.test.mjs:111-118` |
| `listDashboards`, `locate` | **T** `:267`, `:316` |
| `ensureUpdateMarker` (written once, never replaced) | **T** `:244-245`; `GitConflictError` → `false` branch **none** |
| `writePageFile` — create, save in place, rename in one commit, merge after someone else's rename, old form kept, dashboard moved | **T** `:120-166`, `:205-232`, `:289-320` |
| `writePageFile` — `Relocate` branch (file gone at the commit, `pageFilesGit.ts:107`) | **none** |
| `writePageFile` — tries exhausted → `GitQueueError` (`:113`) | **none** |
| `writePageFile` — `unchanged: true` early return (`:78`) | **none** |
| `folderFiles` (nested walk) | **i** (only flat `rows/`; a sub-folder below `rows/` **none**) |
| `saveRowHead` — rename moves the folder, old form keeps it, merge | **T** `:168-188`, `:219-224` |
| `saveRowHead` — "no longer in Git as row files" (`:133`), "page.json is not in Git" (`:136`) | **none** |
| `bringStrays` — strays moved, counter max, copy-of-its-own, nothing left | **T** `:190-203`; the in-commit `page.json` re-check throw (`:163`) **none** |
| `removePage` — single file, both copies in one commit, nothing, dashboards folder | **T** `:234-243`, `:318-319` |
| `dashboardTarget` (listed, named, by id) | **T** `:302-303` |
| `removeOlderCopies` — file, folder, refusal when gone, never the newer | **T** `:255-287` |

### `pageNames.ts` / `usePageNames.ts`
| Export | Proven by |
|---|---|
| `normalPageName` (NFKC, zero-width, ideographic space, case, spaces) | **T** `page-builder.test.mjs:217-220` |
| `pageNameClash`, `pageNameError`, `clashText`, `except` | **T** `:228-235`; E2E `page-builder.e2e.mjs:242-285` (Add, Edit, Rename) |
| `duplicatePageNames`, `menuLabel` | **T** `:238-251`; E2E `:287-313` |
| `PageNamesContext`, `OwnerPeopleContext`, `usePageNameClash` | **i** via E2E only |

### `pageSettings.ts` (+ `PageSettings.tsx`, `usePageSettingsGear.ts`)
| Export | Proven by |
|---|---|
| `pageSettingRows`, `pageSettingLists`, `changeRights`, `settingsFor`, `showsPageSettings`, `settingsPageOf`, `pageSettingsLabel` | **T** `page-settings.test.mjs` |
| `canChangeSetting`, `itemSettingFor`, `settingTitle`, `changeSettingLabel`, `settingsEyebrow`, `alsoUsedBy`, `fixedCountsStream`, `countedStreams` | **T** in `tests/targeted-settings.test.mjs` (outside this slice's test list) |
| `bulkStreams` | **i** only (through `canChangeSetting`) |
| `SettingGear`, `PageSettingsButton` | **i** E2E `page-settings.e2e.mjs`, `targeted-settings.e2e.mjs` |
| `SettingsDialog` list / editor / back / Open in Admin | **i** E2E `page-settings.e2e.mjs:43-103` |
| `SettingsDialog` focus effect (`PageSettings.tsx:39-43`: focus to ←, then back to the chosen row) | **none** |
| `usePageSettingsGear`, `useSettingGear` default context (`() => null`) | **none** |

### `pageTabs.ts` (+ `usePageTabs.tsx`, `PageTabs.tsx`)
| Export / branch | Proven by |
|---|---|
| `parsePageTabs` (bad id, repeat id/name, self, cap 8, non-array) | **T** `page-tabs.test.mjs:39-46` |
| `parseTabOf` | **i** `:43-44` (self → undefined) |
| `pageTabsPart`, `tabOfPart` | **i** round trip `:18-37` |
| `tabNameProblem` (empty, duplicate, page's own name, >40, own name on rename) | **T** `:64-70` |
| `addTabReason` | **T** `:77` |
| `addPageTab` | **T** `:71`; the `.slice(0, maxPageTabs)` cap **none** |
| `renamePageTab`, `removePageTab` | **T** `:72,75` |
| `movePageTab` up, first stays first | **T** `:73-74`; **down past the last** (`to >= tabs.length`) and unknown id **none** |
| `tabPageName` | **T** `:78`; the 80-char cut **none** |
| `tabsListProblem` | **T** `:76` |
| `tabsReason` (all 8 branches) | **T** `:81-94` |
| `insightTargets`, `insightTarget`, `insightsTabName` | **T** `:96-108`; `Insights 3`+ loop **none** |
| `orphanTabs`, `restoreTabs` | **T** `:57-61`; `restoreTabs` cap 8 and empty orphan name **none** |
| `usePageTabs` items / wrap / dialogs | **i** E2E `page-tabs-insights.e2e.mjs:100-194` |
| `usePageTabs` orphan **notice + "Put the tabs back"** (`usePageTabs.tsx:52-61`) | **none** (manual browser check only, TEST-PLAN TC-PGB-29) |
| `TabView` (page missing / not loaded empty states, `ownedMenu`) | **none** |
| `AddTabDialog`, `TabsDialog` (add, rename, remove, tabOf cleared) | **i** E2E `:104-145` |
| `TabsDialog` reorder (↑ ↓) and its merge-into-Git block (`PageTabs.tsx:111-117`) | **none** |
| `AddInsightsDialog` (own page, another dashboard) | **i** E2E `:148-194`; "no data source yet" branch (`:176`) **none** |
| `createTabPage` | **i** E2E |

### `pageType.ts` (+ `usePageTypeChoice.tsx`, `PageTypeField.tsx`)
| Export | Proven by |
|---|---|
| `typeTicks`, `noTicks`, `defaultTicks` | **T** `page-type.test.mjs:13-17` |
| `pageTypeOf` — all 16 combinations | **T** `:19-44` |
| `ticksOf`, `tickReason` (free and locked), `typeText` | **T** `:46-84` |
| `parsePageSource` (absent, own, saved ref, wiql, both, unknown kind, unreadable, every malformed wiql) | **T** `:95-209` |
| `pageSourceOut`, `tableSourceOf`, `sourceProblem`, `queryOfPage`, `isWiql` | **T** `:95-230` |
| `querySourceOf`, `newPageType`, `changeQueryReason`, `changedQuery`, `editedKind` | **T** `:67-93`, `:211-238` |
| `usePageTypeChoice` | **i** E2E `page-builder.e2e.mjs`, `page-tabs-insights.e2e.mjs` |
| `PageTypeField` (disabled box + reason text, `aria-live` result) | **i** E2E (checkbox check/uncheck only; no assertion on a disabled box or its reason) |

### `pageLayout.ts`
All five exports (`clampMargin`, `normalizePageLayout`, `loadPageLayout`, `savePageLayout`, `applyPageLayout`) — **T**
`page-layout.test.mjs` (boundaries 0/64/-5/500, broken JSON, border on/off). Fully covered.

### `pageEdits.ts`
`setUnsavedEdit`, `unsavedEdits`, `useUnsavedEdit`, `useUnsavedEdits` — **none** (no unit test, no E2E; see TST-S07-06).

### `PageDialogs.tsx`
| Part | Proven by |
|---|---|
| `PageNameField` clash + `aria-invalid` | **i** E2E `page-builder.e2e.mjs:249-258` |
| `OwnersField` | **i** E2E `:301-313`, `:315-374` |
| `StartFileField` (refused file, reading, counts) | **i** E2E `page-tabs-insights.e2e.mjs:77-85` (refusal only; a readable file's column/row line **none**) |
| `AddPageDialog` (busy/Close, new group, group preset) | **i** E2E `page-builder.e2e.mjs:93-113`, `page-tabs-insights.e2e.mjs:70-98` |
| `EditPageDialog` — `pending` refusal (`PageDialogs.tsx:158`) | **none** |
| `EditPageDialog` — Insights-hidden hint (`:166`), hidden tick disabled reason | **none** |
| `GroupDialog` (add, edit, built-in) | **i** E2E `page-builder.e2e.mjs:116-126` |

### `PageGitNotice.tsx`
| Part | Proven by |
|---|---|
| Notice text, who saved, Load the newer data | **i** E2E `page-notices.e2e.mjs:110-121` |
| `otherWindow` wording, `fullReload` wording | **none** |
| **The unsaved-edits confirm pop-up** (`:24-32`) and the error line (`:19`) | **none** |

### `PagesMenuPage.tsx`
| Part | Proven by |
|---|---|
| Group and page tables, every disabled button + reason | **i** E2E `page-builder.e2e.mjs:164-240` |
| Hide / Show, Delete page, Convert…, Edit, Move ↑ ↓ | **i** E2E `row-locks.e2e.mjs:209-235`, `page-file-names.e2e.mjs` |
| Duplicates notice | **i** E2E `page-builder.e2e.mjs:296-300` |
| `OlderCopies` row | **i** E2E `page-file-names.e2e.mjs:205-241` |
| `TimeoutDialog` valid save | **i** E2E `row-locks.e2e.mjs:89-94`; **invalid value refused** (`timeoutError` in the pop-up) **none** |
| `RemoveGroupDialog` | **none** |
| `saveLayout` failure path (`setError` + failed job) | **none** |

### `pageSpeed.ts` / `usePageSpeed.ts`
| Export | Proven by |
|---|---|
| `validPageKey`, `validPageDraw`, `validGitRead`, `parsePageSpeed`, `capped`, `drawsOf`, `recordPageDraw`, `recordGitRead`, `readPageSpeed`, `writePageSpeed`, `savePageDraw`, `saveGitRead`, `medianMs`, `longestFreezeOf`, `subscribePageSpeed` | **T** `page-speed.test.mjs` (thorough, incl. prototype keys, storage that throws, 200-key cap) |
| `pageDrawTracker` (begin/painted/pending, tour, hidden, left early, no key) | **T** `:136-163` |
| `pageDrawTracker` without `requestAnimationFrame`/`setTimeout` (`pageSpeed.ts:158`), `cancelAnimationFrame` throw path (`:161`) | **none** |
| `pageDraws()` singleton, `notifyPageSpeed` direct | **none** / **i** |
| `usePageSpeed` (storage event, `event.key === null`) | **none** |

### `rowFiles.ts`
| Export | Proven by |
|---|---|
| `pageFolder`, `pageJsonPath`, `counterPath`, `rowsFolder`, `rowFilePath` + throws, `keyOfRowFile` | **T** `row-files.test.mjs:57-66` |
| `rowPageQueue` | **none** |
| `serializeRow`, `serializeHead`, `serializeCounter`, `parseCounter` (bad values) | **T** `:27-55`, `:84` |
| `movedMarker`, `isMovedMarker` | **T** `:165-170` |
| `assembleRowPage` (name wins over key, unknown file, order) | **T** `:57-66` |
| `convertedFiles` (plain and named stem, keys/seq added) | **T** `:27-55`; `page-files.test.mjs:173` |
| `headOf`, `diffPages` | **T** `page-tabs.test.mjs:36`, `row-files.test.mjs:116-126` |
| `rowMessage` | **none** (its `rowSave` wrapper is tested in `row-files.test.mjs:193`) |
| `mergeRowText` (both changed, cleared, no base, hidden, refs) | **T** `:101-114`, `:172-199`; `refs` branch **none** |

### `rowPageGit.ts`
| Export / branch | Proven by |
|---|---|
| `refOf`, `loadRowPage` (cache, GraphQL and REST, no folder, no page.json) | **T** `row-files.test.mjs:128-170` |
| `takeRowNumber` (two clients, counter behind the rows) | **T** `:68-88`; tries exhausted → throw **none** |
| `createRowFile` (key clash) | **T** `:90-99`; 5 tries exhausted **none** |
| `convertPage` (one commit, already converted, nothing to convert) | **T** `:27-47`, `page-files.test.mjs:174` |
| `commitPageChange` (head + changed rows, added rows take counter) | **T** `:116-126`; `removed` rows and `diff.added` with a key clash at the commit **none** |
| `readLocks` (listing + cache) | **T** `row-locks.test.mjs:43-46` |
| `takeLock` — create, refused/held, own takeover, expired takeover, two takeovers race | **T** `:16-57` |
| `takeLock` — both retry attempts conflicting → final read (`rowPageGit.ts:150-158`) | **none** |
| `keepLock` — ok, conflict → not mine | **T** `:32-41` |
| `keepLock` — "not found" branch (`:167`, the lock file deleted) | **none** |
| `dropLock` (released, already released) | **T** `:45-47`; `keepalive` **none** |
| **Any lock check before a row write** | **does not exist** (TST-S07-01) |

### `rowLocks.ts`
| Export | Proven by |
|---|---|
| `lockPath` + throws, `parseLock` (5 bad inputs), `serializeLock`, `isExpired`, `newLock`, `renewLock`, `lockDecision`, `heldBy` | **T** `row-locks.test.mjs:59-72` |
| `lockFolderOf` throw | **none** |
| `warningLeadMs`, `editPhase`, `shouldRenew`, `countdown`, `timeoutError`, `parseLockSettings`, `serializeLockSettings` | **T** `:74-97` |
| `mergeLockSettingsText` | **none** |
| `keepDraft`, `findDraft`, `dropDraft`, `readDrafts` pruning, `draftRestore`, storage that throws | **T** `:99-122`; `pruneDrafts` **i**; a draft list that is not an array / entries missing `cells` **none** |

### `useRowLocks.ts`
`useRowLocks` and every member (`refresh`, `take`, `renew`, `release`, `releaseOther`, `draft.*`, the `active` guard, the
`pagehide` best-effort release, the `state.page === pageId` guard) — **no unit test**; `take`, `releaseOther` and
`release` are reached indirectly by `row-locks.e2e.mjs`. `active === false` (View as, read-only, sample), `renew`
without a held lock, `refresh` error → `error` notice, and the `pagehide` release are **none**.

### `SectionTabs.tsx` / `EditorTabs.tsx` / `ResultTabs.tsx`
| Component | Proven by |
|---|---|
| `SectionTabs` (its pure helpers `pickSection`, `rememberedSection`) | **T** `tests/admin-pages.test.mjs`; the component's `remember={false}` path **i** E2E |
| `EditorTabs` (helpers `tabId`, `panelId`) | **T** `tests/chart-editor.test.mjs`; **the arrow/Home/End key handling (`EditorTabs.tsx:12-19`)** **none** |
| `ResultTabs` (`remembered`/`remember` in sessionStorage, `open` override, `firstKnown`) | **none** |

### `qePage.ts` / `useQeSource.ts` / `QePageFields.tsx` / `QePick.tsx` / `GapsPanel.tsx`
| Export | Proven by |
|---|---|
| `qeSourceOf` (rows, `not-set`, `missing`) | **T** `tests/dp-bulk.test.mjs`, `tests/bulk-epics.test.mjs` |
| `resolveQePage`, `needsQePage`, `oldQeColumnsHint`, `qeColumnChoices` | **T** `tests/dp-bulk.test.mjs` |
| `matchColumnChoices`, `resourceMappingPage`, `defaultQePageName` | **i** only (E2E `qe-page.e2e.mjs:79-80` picks the options; no assertion of which column types are offered) |
| `useQeSource`, `QePagesContext` | **i** E2E `qe-page.e2e.mjs` |
| `QePageFields` ("no longer there" option, "No On-Demand Table page yet", the old-columns hint) | **i** default + hint only; the two fallbacks **none** |
| `QePick` (unknown email kept as an option, `mapped` line) | **i** E2E `qe-page.e2e.mjs:106-110`; `ClassPick` **none** |
| `GapsPanel` | **none** (no test anywhere) |

## 3. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| TST-S07-01 | Weak Design | High | `src/rowPageGit.ts:101-125`, `:63-74`, `:144-159` | **The row lock is advisory: no write path checks it, and no test asserts that a write without the lock is refused.** The tests prove only that a second *lock* request is refused and that the UI disables Edit — the guarantee "others … cannot edit that row" (OND-35) is unproven because it is not implemented below the UI. | `commitPageChange` and `createRowFile` never read `lockPath`; `git grep acquireLock src` shows the lock is used only in `useRowLocks.ts`/`OnDemandPage.tsx`. Probe (scratchpad): Anna takes the lock of `CONQ-…K7Q2`, Ben then runs `commitPageChange` on that row → the write succeeds and the cell becomes `Rework`. Existing coverage: `row-locks.e2e.mjs:131-134` asserts `Edit`/`Hide row` are *disabled*; `row-locks.test.mjs:50-57` asserts two *takeovers* cannot both win. | Add an L1 test "a save of a row whose lock is held by someone else is refused" (or, if the design stays advisory, add a test asserting the documented merge outcome **and** a `LIM-` row saying the lock is a UI convention only — `LIM-27` lists other lock limits but not this one, and `KB-49` records the same app-only enforcement for streams). | High |
| TST-S07-02 | Open Item | Medium | `src/pages/OnDemandPage.tsx:493`, `:504`; `src/rowPageGit.ts:162-170` | **The "your lock was taken" path is never tested.** `keepLock` returning `ok:false` is unit-tested, but `stop('lost')` — the edit closing, the draft being kept, the note shown — is reached by no test; only `stop('timeout')` is (`row-locks.e2e.mjs:166-171`). Nor does `save()` re-check the lock, so between two heartbeats (2 minutes, and only after input) a window whose lock was taken over still writes. | `row-locks.test.mjs:39-41` asserts `lost.ok === false` at the API level; `git grep -n "lost" tests e2e` finds no other use. `OnDemandPage.tsx:514 save()` has no lock check. | Add an L1 or E2E test: with a 1-minute timeout, delete the lock file in Git (or let another browser take it over) while a drawer is open, then assert the drawer shows the `'lost'` note, the draft is kept and `Save to Git` is no longer offered. | High |
| TST-S07-03 | Open Item | Medium | `src/useRowLocks.ts:27-89` | **No unit test for `useRowLocks`**, and its refusal and cleanup paths are untested anywhere: `active === false` (View as, read-only token, sample data — a path TEST-PLAN TC-OND-30 leaves to a manual browser check), `renew` with no held lock, `refresh` failing → the "locks could not be read" notice, the `state.page === pageId` guard when the page changes, and the `pagehide` best-effort release. | `useRowLocks.ts:28` `const active = …`; `:45-50` the `pagehide` listener; `:55` the page guard; `:39` the error state (shown by `OnDemandPage.tsx:322`). No test file imports `useRowLocks` (`git grep -l useRowLocks tests e2e` → nothing). | Add `tests/row-locks-hook.test.mjs` driving the hook with a fake `GitStorage`: asserts nothing is called when `active` is false, that `take` failing stores the holder, that `renew` without a lock returns false without a request, that a failing `refresh` sets `error`, and that `pagehide` releases each held lock with `keepalive`. | High |
| TST-S07-04 | Open Item | Medium | `src/rowPageGit.ts:150-158`, `:167`; `src/rowFiles.ts:95-117` | **Untested error paths of the lock protocol**: `takeLock` after both retry attempts conflict (the final read-back, `:158`), and `keepLock`'s "not found" branch (`:167`) — the case where an owner *deleted* the lock file rather than replaced it, which is exactly what "Release lock" does. A `keepLock` against a deleted file currently depends on GitHub's message matching `/not found/i`; nothing asserts that. | `row-locks.test.mjs:32-41` only drives the conflict branch (a stale sha, not a missing file). | Add to `row-locks.test.mjs`: release the lock with `dropLock`, then `keepLock` with the old sha → `{ ok: false, lock: null }` (and not a thrown error). Add a three-conflict case for `takeLock` (a fetch wrapper that always answers 409) asserting `ok:false` with the holder read back. | High |
| TST-S07-05 | Open Item | Medium | `src/pageFilesGit.ts:106-113`, `:133`, `:136`, `:163` | **The give-up and relocate paths of the page-file save are untested.** `Relocate` (the file is gone at the commit the rename is made on → the page is located again and the attempt restarted) and the exhaustion message ("kept changing in Git while saving … choose Retry") are reached by no test, although they are the only protection against an endless rename race. `saveRowHead`'s two refusals and `bringStrays`' in-commit "copy of its own" throw are likewise untested. | `page-files.test.mjs:145-166` covers the merge-after-rename path (the file is found by `locate` on the *first* read, so `Relocate` is never thrown). No test makes `tries + 1` attempts conflict. | Add an L1 test with a fetch wrapper that deletes/renames the file between the read and the commit (`Relocate`), and one that keeps answering 409 for `tries + 1` attempts, asserting the `GitQueueError` wording and that nothing was written. Add the two `saveRowHead` refusals. | High |
| TST-S07-06 | Open Item | Medium | `src/pageEdits.ts:1-25`; `src/components/PageGitNotice.tsx:24-32` | **GIT-18's "don't lose unsaved work" guard has no test at all.** `pageEdits.ts` (the register of unsaved edits) is imported by no test, and `page-notices.e2e.mjs` always presses "Load the newer data" with nothing unsaved, so the confirm pop-up ("Loading … drops what is not saved to Git here", with the list) and the `unsaved.length` wording in the banner are never exercised. A regression that silently drops a row being edited would pass every test. | `git grep -l "setUnsavedEdit\|useUnsavedEdit\|unsavedEdits" tests e2e` → nothing. `page-notices.e2e.mjs:117-119` clicks Load with no open drawer. The notice's own `.page-git-notice` text assertion at `:92` and `:114` has no `unsaved` variant. | L1: `setUnsavedEdit` dedupe (same label twice → one notification), removal, `unsavedEdits` de-duplicating labels. E2E: open a row drawer in edit mode, let another person change the page file, move the clock on, press "Load the newer data" → the pop-up lists "the row you are editing in CoNQ", Cancel keeps the edit, confirming loads. | High |
| TST-S07-07 | Open Item | Medium | `src/usePageTabs.tsx:52-61`; `src/components/PageTabs.tsx:111-117` | **PGB-38's recovery is tested only as pure functions.** `orphanTabs`/`restoreTabs` are unit-tested, but the notice, the "Put the tabs back" button, the save it makes and its error line are reached by no automated test (TEST-PLAN TC-PGB-29 cites only the pure-function test plus a *manual* browser check). The same for `TabsDialog`'s reorder and its merge-into-Git block (a tab someone else added must stay, last) — `page-tabs-insights.e2e.mjs:127-134` renames one tab and never reorders. | `git grep -l "Put the tabs back\|pgb-tabs-dropped" tests e2e` → nothing. `docs/TEST-PLAN.md:2910`. | E2E in `page-tabs-insights.e2e.mjs`: write a host file without `tabs` while its tab page still has `tabOf`, reload, assert the warning names the tab, press "Put the tabs back", assert the host file holds the tab again; and a `TabsDialog` test that reorders two tabs and asserts the saved order plus a tab added by another browser kept last. | High |
| TST-S07-08 | Open Item | Medium | `src/components/EditorTabs.tsx:12-19`; `src/components/ResultTabs.tsx:11-19`; `src/components/GapsPanel.tsx`; `src/components/QePick.tsx:18-26` | **User-facing behaviour with no scenario at all.** `EditorTabs`' keyboard contract (←/→ wrap, Home, End, focus moved to the tab reached — the whole reason the component exists, CHT-70) is untested; `ResultTabs`' remembered tab (`sessionStorage`), its `open` override (TVL-14) and its `firstKnown` fallback are untested; `GapsPanel` and `ClassPick` are referenced by no test. | `git grep -l "editor-tabs\|result-tabs\|gaps-panel\|ClassPick" tests e2e`: only `e2e/documents-and-data.e2e.mjs` touches `.result-tabs` (as a selector, no tab-choice assertion). | An L1 test per pure helper is not enough here: add a browser scenario that focuses an editor tab and presses →, End and Home, asserting `aria-selected` and `document.activeElement`; a `ResultTabs` scenario that chooses "Source data", navigates away and back, and asserts the tab is remembered. | High |
| TST-S07-09 | Improvement | Low | `tests/page-files.test.mjs:139` | **An assertion that cannot fail**: `assert.equal(renamed.sha, await gitBlobSha(renamed.text))` compares the value `writePageFile` produced with `gitBlobSha` (`pageFilesGit.ts:105`) against the *same function* — it holds for any implementation, including a wrong one. Its stated purpose ("the version is known without reading it back") is not checked. (The underlying `gitBlobSha` is proven correct elsewhere, at `:112-117`, against `fakeGitHub`'s independent sha1 — hence Low.) | `page-files.test.mjs:139`: `assert.equal(renamed.sha, await gitBlobSha(renamed.text), 'the version is known without reading it back')`. | Compare against the fake repository instead: after the rename, write the file again passing `renamed.sha` as the base version and assert no `GitConflictError` (a wrong sha would give 409). | High |
| TST-S07-10 | Improvement | Low | `tests/page-settings.test.mjs:53-58` | **A test that largely asserts its own source**: `assert.deepEqual(labels(settingsFor(page, toolOwner)), names(page))` derives both sides from `pageSettingLists` and `settingsCatalogue`, so it can fail only if the *filter* drops an entry — a wrong or reordered list passes. The strong literal lists are at `:18-25`; the Tool Owner case adds little. | `names = (page) => pageSettingLists[page].map((id) => settingsCatalogue[id].label)` (`:12`) vs `settingsFor` which maps the same list. | Keep the self-check for "the filter drops nothing", but assert the Tool Owner's list against the literal expectation for at least one page (e.g. `overview`) so a changed catalogue is caught here too. | High |
| TST-S07-11 | Open Item | Low | `src/pageTabs.ts:49`, `:52-57`, `:59`, `:110-118`; `src/pageFiles.ts:103`, `:132-139` | **Missing boundary cases.** Untested: `addPageTab` at the 8-tab cap (does a 9th replace or drop?); `movePageTab` downwards past the last entry and with an unknown id; `tabPageName`'s 80-character cut; `restoreTabs` capping at 8 and an orphan whose name cleans to empty (`'Tab'`); `insightsTabName` beyond `Insights 2`; `resolvePages`' last tie-break (`a.stem.localeCompare`); `markerVersion` with a malformed `minVersion` (`"1.2"`, a number); `olderThan` with short version strings. | `page-tabs.test.mjs:71-78` covers add/rename/move-up/remove only; `:74` is the only boundary (`the first stays first`). `page-files.test.mjs:246-252` covers four `olderThan` cases, all three-part. | One extra block per function: 0/1/8/9 tabs, move at both ends, an unknown id, a 90-character tab name, `markerVersion('{"kind":"on-demand-update-required","minVersion":"1.2"}') === null`, `olderThan('11', '11.0.1') === true`. | High |
| TST-S07-12 | Open Item | Low | `src/pages/PagesMenuPage.tsx:226-243`, `:48-58`, `:212-223`; `src/components/PageDialogs.tsx:158` | **Refusal paths of the Pages & menu page are untested.** The row-lock `TimeoutDialog` is only ever given a valid value (`row-locks.e2e.mjs:91`), so `timeoutError`'s refusal in the pop-up (0, 2.5, 241) is a manual browser check only (TEST-PLAN TC-OND-31); `saveLayout`'s failure branch (the error notice plus the failed Background job) is never reached; `RemoveGroupDialog` has no test; and `EditPageDialog`'s "Save or discard the unsaved changes to … first" refusal (`PageDialogs.tsx:158`) is reached by nothing. | `git grep -n "Save or discard the unsaved changes" tests e2e` → only `tests/epic-owners.test.mjs` (a different message). `row-locks.e2e.mjs:89-94`. | Add to `row-locks.e2e.mjs`: fill `241`, assert the pop-up's error and that nothing was written. Add an L1 or E2E case for `EditPageDialog` with a pending change, and an E2E for removing an empty custom group. | High |
| TST-S07-13 | Improvement | Low | `tests/page-files.test.mjs:117`; `tests/row-files.test.mjs:146-163` | **Two tests assert performance-shaped properties that can pass for the wrong reason.** `assert.equal(…commits… .length, 2, 'only the two copies of conq')` counts requests, so a future change that reads commits for *no* path would fail loudly but one that reads them twice for the same path passes; and the 500/2,000-row timing test compares wall-clock against a formula with a 1,500 ms slack on a machine whose load is unknown — on a 4× throttled CI runner it measures the runner, not the code. | `page-files.test.mjs:117`; `row-files.test.mjs:161` `assert.ok(rowMs < singleMs + 40 * (3 + Math.ceil(n / 400)) + 1500, …)`. | Assert the *set* of commit paths read, not the count; and in the timing test assert `read.calls` (the number of round trips, which is deterministic) and keep the wall-clock figure as `t.diagnostic` only. | Medium |

### Re-checked `docs/KNOWN-ISSUES.md` / `docs/CODE-REVIEW-BACKLOG.md` entries touching this slice
- **KB-49** (app-only enforcement of the Tool Owner lock, accepted) — still true of the code and *analogous* to
  TST-S07-01, but it is about `CON-93` streams, not row locks; the row-lock equivalent is recorded nowhere.
- **LIM-24** (the later save wins for a field two people changed; "narrowed by the row locks") — the narrowing is a UI
  convention only (TST-S07-01); the merge behaviour itself is well tested (`row-files.test.mjs:101-114`).
- **LIM-27** (lock list not live, crash holds the lock until expiry, locks on a fallback branch) — matches the code
  (`useRowLocks.ts:41` refreshes on `watchTick` only; `rowLocks.ts:11-18`); the branch fallback is tested
  (`row-locks.test.mjs:124-134`), the "not live" consequence is not tested and does not need to be.
- **LIM-28** (drafts in one browser for one day) — matches the code and is tested (`row-locks.test.mjs:99-122`).
- **LIM-116** (page history does not follow a rename; locks keep the page id only) — matches the code; the "the lock is
  the page id's: untouched by the rename" claim *is* asserted (`page-file-names.e2e.mjs:186`).
- **CODE-REVIEW-BACKLOG** `CR-P1-02` / `CR-PB-01` / `CR-PB-03` / `CR-PB-07` — month locks and personal views, not this
  slice; nothing in the backlog names the page framework, so no entry of it could be confirmed or closed here.

## 4. Counts

By severity: **High 1**, **Medium 7**, **Low 5** (Critical 0).
By category: **Weak Design 1**, **Open Item 9**, **Improvement 3** (Bug 0, Future Item 0).

No **Bug** is reported: every behaviour I could trace matched the code's own contract. TST-S07-01 is a design/coverage
finding, not a wrong computation.

## 5. Not covered / not verified

- **The 10 unit test files were executed** (80 pass). **The E2E suite was not run** (the task forbids it), so every
  statement about an E2E file comes from reading it, not from a run. I could not verify that the E2E scenarios still
  pass at `E2E_CPU_SLOWDOWN=4`.
- **Flaky waits**: I found **no wait on elapsed time** in the eight E2E files of the slice. Every wait is on an element,
  a recorded write (`waitWrite`, `until`) or a *virtual* clock (`page.clock.fastForward`, `checkUntil`), which is not
  wall-clock waiting. `until()` in `row-locks.e2e.mjs:58` and `page-file-names.e2e.mjs:60` polls with a 50 ms sleep up
  to 300/400 times (15/20 s) — a budget, not a fixed wait, and it fails with a message; acceptable under CI-12.
- `src/components/PageSettings.tsx`'s focus effect, `TabView`'s embedded-page branches and `AddInsightsDialog`'s
  "no data source" branch are listed as untested from reading alone; I did not try to construct the states to confirm
  they are unreachable by an existing E2E through a path I missed.
- Whether a lock-less write is reachable **through the app's own UI** (rather than through the Git layer, which my probe
  proves) depends on clock skew between two browsers; I did not build that scenario, so TST-S07-02's "still writes"
  sequence is marked by its own evidence (no re-check in `save()`) rather than by an end-to-end reproduction.
- `tests/targeted-settings.test.mjs` and `e2e/targeted-settings.e2e.mjs` cover much of `pageSettings.ts` but are **not
  in this slice's test list**; I read only the parts `git grep` showed to resolve the coverage map, not those files in
  full.
