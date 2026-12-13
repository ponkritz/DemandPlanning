# S12 — On-demand pages, bulk upload, closing items — Tester review (read-only)

Reviewer: review-tester. Slice S12. Everything below rests on reading the source and the tests, plus the probes and
mutation runs described in §4 (all run on a **copy** of `src` in the scratchpad; nothing under `/home/user/Test` was
changed).

## 1. Files read

Source:

| File | Coverage |
| --- | --- |
| `/home/user/Test/src/onDemand.ts` (882 lines) | read in full (two parts) |
| `/home/user/Test/src/useOnDemand.ts` (214) | read in full |
| `/home/user/Test/src/pages/OnDemandPage.tsx` (789) | read in full (two parts) |
| `/home/user/Test/src/bulkUpload.ts` (329) | read in full |
| `/home/user/Test/src/contentBulk.ts` (39) | read in full |
| `/home/user/Test/src/components/ContentBulkCreate.tsx` (88) | read in full |
| `/home/user/Test/src/closeChain.ts` (140) | read in full |
| `/home/user/Test/src/closeList.ts` (109) | read in full |
| `/home/user/Test/src/closedHistory.ts` (80) | read in full |

Tests:

| File | Coverage |
| --- | --- |
| `/home/user/Test/tests/on-demand.test.mjs` | read in full |
| `/home/user/Test/tests/on-demand-rows.test.mjs` | read in full |
| `/home/user/Test/tests/on-demand-row-save.test.mjs` | read in full |
| `/home/user/Test/tests/bulk-upload.test.mjs` | read in full |
| `/home/user/Test/tests/content-bulk.test.mjs` | read in full |
| `/home/user/Test/tests/close-feature.test.mjs` | read in full |
| `/home/user/Test/tests/close-list.test.mjs` | read in full |
| `/home/user/Test/tests/closed-history.test.mjs` | read in full |
| `/home/user/Test/e2e/on-demand.e2e.mjs` | read in full |
| `/home/user/Test/e2e/bulk-upload.e2e.mjs` | read in full |

Also consulted (to find every test that reaches the slice, `git grep -l` on each module and on 55 exported names):
`tests/row-files.test.mjs` (hidden rows, row files, `suggestRowFiles`), `tests/sample-rows.test.mjs`,
`tests/start-from-file.test.mjs`, `tests/shared-lists.test.mjs`, `tests/replace-values.test.mjs`,
`tests/my-work.test.mjs`, `tests/merge-after-write.test.mjs`, `tests/hours-active.test.mjs`,
`tests/month-task-states.test.mjs`, `e2e/row-locks.e2e.mjs`, `e2e/sample-data.e2e.mjs`, `e2e/shell.e2e.mjs`
(ACT-18 Close Features), `docs/TEST-PLAN.md` (TC-ACT-14, TC-CNB-01/02, TC-OND-99…102),
`docs/SOFTWARE-COMPONENTS.md`, `docs/KNOWN-ISSUES.md`, `docs/CODE-REVIEW-BACKLOG.md`.

## 2. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TST-S12-01 | Bug | Critical | `src/bulkUpload.ts:263-271` (and `:265`) | An update is turned back into cells by **column name**, so on a page with two columns of the same name the upload writes nothing into the matched column and **deletes the other column's value**. No test has a page with two same-named columns. | `const column = page.columns.find((entry) => entry.name === change.column)!`. Probe (`p1.mjs`, page `Topic/Cost(c2)/Cost(c9)`, row `c2:'old2' c9:'old9'`, file `Row ID,Topic,Cost` = `CONQ-0001,A,NEW`): `matched column -> c9`, preview says `Cost: old9 → NEW`, `plan.updated[0].cells = {}` (really `{c2: undefined}`), `applyUpload` result `{ c1:'A', c9:'old9' }` — `c2`'s value is gone, `c9` never changed. `parseOnDemandPage` de-duplicates column **ids** only (`onDemand.ts:653`), so a merge of two saves that each added a column of the same name produces this page (`mergeOnDemandText` merges columns by id, `onDemand.ts:840`). | Key the planned cells by `column.id` (keep the id in `changes` or carry the `HeaderMatch` entry). Test to add: `tests/bulk-upload.test.mjs` — a page with columns `c2` and `c9` both named "Cost"; upload one row with a new Cost; assert `plan.updated[0].cells` holds the **matched** id and `applyUpload(...).page.rows[0].cells` keeps the other column's old value. | High |
| TST-S12-02 | Bug | Critical | `src/bulkUpload.ts:284`, `src/onDemand.ts:690`, `:769-777` | The 5,000-row page cap is checked **only in the preview**, against the page as it was previewed. `applyUpload` and `serializeOnDemandPage` write the uncapped page; `parseOnDemandPage` silently truncates to 5,000 on the next read, so rows written to Git disappear. Nothing tests the truncation at all (mutation M9 survived the whole suite). | `else if (page.rows.length + plan.added.length > maxRows) plan.refused = …` is on the preview page; `applyUpload` (`:301-321`) has no cap. Probe (`p2.mjs`): preview on a 4,900-row page with 90 adds → `refused ''`; the save (GIT-17 applies the change to the page **as it is in Git**, by then 4,990 rows) → `rows after save: 5080`, `serialized rows: 5080`, `rows after read back: 5000` — 80 rows lost on the next read. | Cap in `applyUpload` (stop adding at `maxRows`, report the rest as skipped) or refuse the save; make `serializeOnDemandPage` throw rather than write more than `maxRows`. Tests to add: unit — `applyUpload` on a 4,990-row page with 90 adds reports the overflow and writes at most 5,000; unit — `parseOnDemandPage` of a 5,001-row file keeps 5,000 (today nothing asserts this). | High |
| TST-S12-03 | Bug | High | `src/bulkUpload.ts:132-147` (`:141-143`) | A page that has a column of its own named **"ID"** (or "Row ID") steals the Row-ID header: the column match wins over `idKeys`, `idIndex` stays `-1`, and every row of the file is **added as a new row** with the Row ID text written into that column. Re-uploading the page's own CSV export (its first column is `ID`, `onDemand.ts:634`) duplicates every row. No test. | `if (column) match.columns.push(…) else if (idKeys.has(key) && match.idIndex < 0) …` — the page column is tried first. Probe (`p4.mjs`, page columns `ID`,`Note`): `idIndex: -1`, file `ID,Note` = `P-0001,changed` → `added: 1, updated: 0, cells {c1:'P-0001', c2:'changed'}`. | Match `Row ID` / `ID` first (or refuse the upload when a page column's key collides with an id key, naming it). Tests to add: unit — a page with a column named "ID": the header match finds `idIndex 0` **or** `planUpload` refuses with a reason; unit — round trip of `tableCsv` through `planUpload` gives `0 added`. | High |
| TST-S12-04 | Bug | High | `src/closeList.ts:26-31` (`:27`) | `closeTree` only walks **open** children, so open work under a Closed/Resolved parent is neither listed nor counted: the Feature is ticked and closed while real open work stays below it. No test pins this either way — the "fix" mutation (recurse through closed children) survived the **whole** unit suite (M5). | `const below = items.filter((item) => item.parentId === root.id && same(item, root) && open(item))`. Probe (`p3.mjs`): Feature #10 → Closed story #16 → open Task #19 (mine), plus open story #11. `listed: [10, 11]`, `closeSelection` → `would close: [11, 10]`; #19 is invisible to the pop-up and the Feature closes over it. Contradicts BKL-39 / ACT-18 "a parent closes only with everything open below it". | Recurse through every child, list only the open ones, and block a parent whose subtree still holds open work. Tests to add: `tests/close-list.test.mjs` — a Closed User Story with an open Task below it: the Task is listed (or the Feature is not tickable) and `closeSelection` does not include the Feature; and the same with the open Task belonging to someone else. | High |
| TST-S12-05 | Open Item | High | `src/closeChain.ts:43-86`, `tests/close-feature.test.mjs:1-63`, `docs/TEST-PLAN.md:2222`, `docs/SOFTWARE-COMPONENTS.md:295` | `featureClosePlan`, `featureCloseQuestion` and `closeFeatureItems` have **no production caller**; the three ACT-18 tests of `close-feature.test.mjs` therefore prove only that dead module. ACT-18's shipped path is `closeTree` → `CloseItemsDialog` → `closeChosen` (`closeList.ts`), whose tests are traced to BKL-39/TC-BKL-28 — so the ACT-18-specific rules ("only your items", "a Feature of someone else is never closed", "an item stays open while open work of someone else is below it") are not verified on the live path at all, while the documents state they are. | `git grep -n 'featureClosePlan\|closeFeatureItems' -- src tests e2e` returns only `src/closeChain.ts` and `tests/close-feature.test.mjs`; `src/pages/MyActivitiesPage.tsx:7,676`, `MyWorkPage.tsx:5,190`, `SprintCheckPage.tsx:9,216` use `closeList`. TEST-PLAN TC-ACT-14 lists the three `close-feature.test.mjs` names as the L1 evidence for ACT-18; SOFTWARE-COMPONENTS credits `closeChain` with "Close Features on Time Writing (only the person's own items, children first)". The ACT-18 E2E (`e2e/shell.e2e.mjs:1164-1171`) only checks the sample-data refusal. | Either delete the dead functions and re-trace TC-ACT-14 to the `closeList` tests, or wire them back. Tests to add on the live path: `closeTree`+`defaultTicks` on a Feature assigned to someone else (the Feature is not ticked and the reason is shown), and on a subtree where only another person's Task is open (nothing above it is ticked) — asserted through `closeSelection`, which is what the dialog passes to `closeChosen`. | High |
| TST-S12-06 | Open Item | High | `src/components/ContentBulkCreate.tsx:45-67` (`:58-61`) | The whole component is **untested** — no unit test, no E2E (TC-CNB-01/02 list L1 tests of `contentBulk.ts` only, the rest is a manual "browser check"). Its partial-failure path is the risky one: on `HierarchyCreationError` the created items are registered on the board but the failure text names none of them, and the retry's `ready` list is recomputed from the caller's `featureMatch`, so a second Create can duplicate or silently skip a half-built hierarchy (Feature created, story/Task not). | `catch (failure) { if (failure instanceof HierarchyCreationError && failure.createdItems.length) azure.featureCreated([epic, ...failure.createdItems]); failed.push(`${line.title}: …`) }` — `failed` carries no ids; `done`/`failed` are only text. No test imports `ContentBulkCreate`; `git grep -l ContentBulkCreate -- tests e2e` is empty. | Test the pure part of the decision in a unit test by extracting it (what a failed line reports and whether it is offered again), and add an E2E with mocked `dev.azure.com` that fails on the second Feature's story: the result names the Feature created, and re-opening the pop-up does not offer that release for creation again. | Medium |
| TST-S12-07 | Weak Design | Medium | `src/bulkUpload.ts:195-200`, `:253` | The "unchanged" outcome of an upload rests on two independent mechanisms, and **neither is proven**: disabling the "value already in the row, exactly as the template wrote it" branch (`:253`) leaves the suite green (M2), and replacing `sameValue`'s number and currency comparisons with plain text compare leaves it green too (M20, M21). The one unchanged row in the tests is byte-identical text, so either mechanism alone covers for the other. | Mutations M2/M20/M21 in §4 (M2 run against the full unit suite). `tests/bulk-upload.test.mjs:188` is the only unchanged row and holds the same text as the page. | Add cases that separate them: a re-uploaded template whose Number cell reads `10.0` and whose Currency cell reads `100.00 EUR` (page holds `10` / `100 EUR`) → `unchanged`, no update; a cell holding a value "not in the list" re-uploaded unchanged → `unchanged`, **not** an error; the same cell changed → one update with that column only. | High |
| TST-S12-08 | Bug | Medium | `src/bulkUpload.ts:149-157` | `pickSheet`'s comment claims "the hidden Lists sheet never does", but `WorkbookSheet` carries no hidden flag (`src/xlsx.ts:8`) and the sort is by score only: on a tie the **Lists** sheet wins and the upload reads the option list instead of the data. No test covers the tie. | Probe (`p4.mjs`): page with one Multi-select column `Tags`, sheets `[{Lists, [["Tags","x"]]}, {Upload, [["Tags"]]}]` → `picked: Lists`. `tests/bulk-upload.test.mjs:144-146` only tests a case where the data sheet scores higher. | Carry `hidden` through `readXlsx` into `WorkbookSheet` and skip hidden sheets (or skip a sheet named like the template's Lists sheet), and fix the comment. Test to add: `pickSheet` with a hidden/`Lists` sheet that scores **equal** to the data sheet picks the data sheet. | High |
| TST-S12-09 | Open Item | Medium | `src/useOnDemand.ts:1-214` (`:144-180`), `src/pages/OnDemandPage.tsx:279-281` | `useOnDemand.ts` has **no test of its own** (no test or E2E file imports it), and its OND-28 recovery path — a save that fails before it is queued is kept, shown with Retry / Discard, re-applied on top of the page read again — is reached by **nothing**: no test constructs a `GitQueueError` with the hook, and no E2E clicks the "Not saved to Git … Retry / Discard" notice. The browser cache (`cached`/`remember`, `:21-25`) is only exercised indirectly by the two E2E reloads that *remove* it. | `git grep -ln useOnDemand -- tests e2e` → nothing; `git grep -ln GitQueueError -- tests e2e` → `tests/git-save-queue.test.mjs` only; no `od-pending` locator in `e2e/`. | Add a unit test of the hook's pure parts (extract `apply`/`kept` handling, or test it with a fake `GitStorage` in a React test), and an E2E on an On-Demand page where the first PUT fails with a network error: the notice names the change, Retry saves it, Discard drops it and the table goes back. | High |
| TST-S12-10 | Open Item | Medium | `src/pages/OnDemandPage.tsx:216` | The Sample guard of **Download Excel template…** ("made-up rows with real-looking IDs must never come back as updates") is tested nowhere: `e2e/sample-data.e2e.mjs` checks Edit row and Add chart, `e2e/standalone-html.e2e.mjs` checks Publish, nothing checks the template item. | `templateReason = sample ? 'Switch … to Live to download its template: sample rows are made up.' : …`; `grep -rn "to Live to download" e2e tests` → no match. | Extend `e2e/sample-data.e2e.mjs`: in Sample, ⋯ → Download Excel template… and Upload Excel… are disabled with their reasons; in Live the template item is enabled. | High |
| TST-S12-11 | Improvement | Low | `src/bulkUpload.ts:305` | The `capLog` applied when the upload's comment is written onto the last log entry is unproven (M10 survived): no test uploads into a row whose log already holds 100 entries, so neither the cap nor the re-sort is checked. | Mutation M10 in §4. | Unit test: a row with `maxLog` log entries updated by an upload keeps 100 entries, the newest carrying the "Bulk upload from …" comment. | High |
| TST-S12-12 | Improvement | Low | `src/contentBulk.ts:18` | The two "skip" reasons that are not the 100 % match are untested: raising the 255-character Feature-title limit to 2,550 leaves the suite green (M8); `tests/content-bulk.test.mjs:12` covers only `''` (no title) and the 100 % hit. | Mutation M8 in §4. | Extend the CNB-01 test with a release whose title is 256 characters: `skip` says "the Feature title is longer than 255 characters". | High |
| TST-S12-13 | Improvement | Low | `src/closedHistory.ts:45`, `:72` | The two `__proto__` guards of the history caches survive mutation (M7): removing `key !== '__proto__'` leaves the suite green, although `tests/closed-history.test.mjs:94-113` exists precisely to test malformed stored records. | Mutation M7 in §4. | Add `'__proto__'` to the malformed-record case (a stored record with a `__proto__` key and an item whose `key` is `__proto__`): the entry is ignored, the item is read again, nothing on `Object.prototype` changes. | High |
| TST-S12-14 | Improvement | Low | `src/bulkUpload.ts:113`, `:234`; `src/closedHistory.ts:11-19`; `src/onDemand.ts:518` | Small error / formatting branches no test reaches: `readSheets` "No sheets were found in this file."; the `' …'` tail of the "No column of … was found" message for a page with more than 5 columns; `closedDateFromUpdates` falling back to `StateChangeDate.newValue` when `ChangedDate` is absent (the tests always send `System.ChangedDate`); the `rowSave` label when a row has a key but no ID (`'add'` with `id === ''`). | Read of the code plus `git grep` of the message texts in `tests`/`e2e` (no match). | One unit case each, in the existing test files. | High |
| TST-S12-15 | Improvement | Low | `e2e/bulk-upload.e2e.mjs:63` | The file's own `until` helper has the **shortest** budget in `e2e/` (400 × 50 ms = 20 s) and does not scale with `E2E_CPU_SLOWDOWN`, while the same helper is 30–60 s elsewhere (`e2e/chart-elements.e2e.mjs:71`, `e2e/admin-seven-pages.e2e.mjs:169`). It waits on a condition (the mocked repository's content), not on a time, so it is not a sleep — but it is the likeliest flake of this slice under CI-12's 4× throttling. | `const until = async (check, what) => { for (let i = 0; i < 400; i++) …` vs. `Date.now() + 60000` elsewhere. | Share one `until` from `e2e/helpers.mjs` whose budget is multiplied by `E2E_CPU_SLOWDOWN`. | Medium |

### Severity counts

| Severity | Count |
| --- | --- |
| Critical | 2 |
| High | 4 |
| Medium | 4 |
| Low | 5 |
| **Total** | **15** |

### Category counts

| Category | Count |
| --- | --- |
| Bug | 5 |
| Open Item | 4 |
| Weak Design | 1 |
| Improvement | 5 |
| Future Item | 0 |

## 3. The four defects I was asked to check against the tests

| Reported defect | Would any test catch it? |
| --- | --- |
| (a) `bulkUpload.ts:263-271` writes by column **name** | **No.** No test has a page with two same-named columns (`columnsError` forbids them in the UI, but `parseOnDemandPage` and `mergeOnDemandText` do not). Probe shows it is worse than reported: the other column's value is **deleted** and the intended change is **lost** (TST-S12-01). |
| (b) the 5,000-row cap only on the preview | **No.** `tests/bulk-upload.test.mjs:236-237` proves only the preview's refusal; nothing calls `applyUpload` near the cap, and the truncation in `parseOnDemandPage` is itself unproven (M9 survived). Probe reproduces the silent loss of 80 rows (TST-S12-02). |
| (c) `ContentBulkCreate.tsx:58-61` and `createdItems` | **No test of any kind reaches this component.** On the code: `failure.createdItems` is **not** dropped — it is passed to `azure.featureCreated` (`:59`) — but the failure text names no id and the retry list is recomputed from `featureMatch`, so a retry can duplicate or silently skip a half-built hierarchy (TST-S12-06). |
| (d) `closeList.ts:26-31` misses open work under a Closed/Resolved parent | **No.** `tests/close-list.test.mjs:24` asserts only that the closed items themselves are not listed; the closed story in the fixture (`#16`) has no children. Mutation M5 (recursing through closed children) survives the whole suite, so no test pins the current behaviour either (TST-S12-04). |

`featureClosePlan` / `featureCloseQuestion` / `closeFeatureItems`: confirmed dead in production. Their three tests
therefore prove only that this unused module behaves as written; they prove **nothing** about ACT-18 as shipped, while
`docs/TEST-PLAN.md:2222` and `docs/SOFTWARE-COMPONENTS.md:295` present them as the ACT-18 evidence (TST-S12-05).

## 4. Mutation testing (copy of `src` in the scratchpad; the repository was never touched)

Baseline: `node --test tests/*.test.mjs` on the copy — 1,485 tests, 14 failures, all of them repository-artifact tests
(docs, SWBOM, traceability, release notes, desktop update) that need files the copy does not have; the slice's own files
pass. Mutants were judged against the suite without those files (baseline 4 unrelated failures) or, where only three
files import the module, against those three.

| # | Mutation | Result |
| --- | --- | --- |
| M1 | `bulkUpload.ts:284` page 5,000-row refusal removed | **killed** |
| M2 | `bulkUpload.ts:253` "value already in the row, as written" branch disabled | **survived** (full suite) |
| M3 | `bulkUpload.ts:268` row-lock skip in the plan removed | killed |
| M4 | `bulkUpload.ts:310` row-lock skip in `applyUpload` removed | killed |
| M5 | `closeList.ts:27` `closeTree` recurses through closed children (the fix for (d)) | **survived** (full suite) |
| M6 | `closeList.ts:54` parent-untick loop of `defaultTicks` removed | killed |
| M7 | `closedHistory.ts:45` `__proto__` guard removed | **survived** (full suite) |
| M8 | `contentBulk.ts:18` 255-character title limit raised | **survived** (full suite) |
| M9 | `onDemand.ts:690` `rows.slice(0, maxRows)` removed | **survived** (full suite) |
| M10 | `bulkUpload.ts:305` `capLog` removed when tagging the comment | **survived** (full suite) |
| M11 | `closeList.ts:18` Completed-Work guard of `futureMonthTask` removed | killed |
| M12 | `onDemand.ts:390` `cellProblem` never says "not in the list" | killed |
| M20 | `bulkUpload.ts:198` `sameValue` currency compare → text compare | **survived** (3 importing files) |
| M21 | `bulkUpload.ts:197` `sameValue` number compare → text compare | **survived** (3 importing files) |
| M22 | duplicate Row ID in the file no longer an error | killed |
| M23 | "Row not found" check removed | killed |
| M24 | `maxUploadChanges` (2,000) cap removed | killed |
| M25 | template validation range no longer covers the 2,000 rows below the header | killed |
| M26 | the Lists sheet no longer hidden | killed |
| M27 | `uploadName` no longer strips path and control characters | killed |
| M28 | `neutralise` (formula text) skipped | killed |

9 survivors of 21 mutants. The surviving ones are exactly the places the findings above name.

Probes (same copy): `p1.mjs` (TST-S12-01), `p2.mjs` (TST-S12-02), `p3.mjs` (TST-S12-04), `p4.mjs` (TST-S12-03,
TST-S12-08), under `/tmp/claude-0/s/308997833259/scratchpad/probe/`.

## 5. Re-checked register entries touching this slice

| Entry | Finding now |
| --- | --- |
| `KNOWN-ISSUES.md:326` **LIM-92** (bulk upload limits) | Matches the code: Multi-select accepts any text (`bulkUpload.ts:79`), validation covers 2,000 rows (`:63`), the Lists sheet is a download-time snapshot (`:77`), the Row ID column is not protected and an edited Row ID gives "Row not found" or updates another row (`:244`), Currency has no Excel check (`:83`). It does **not** mention the two-same-named-columns loss (TST-S12-01), the over-5,000 overrun (TST-S12-02) or the "ID" column collision (TST-S12-03) — those are new. |
| `KNOWN-ISSUES.md:209` **KB-252** (history read again at every fetch) | Really fixed: `closedHistory.ts:26,54,62,72` keep the no-date record per item version, and `tests/closed-history.test.mjs:65-92` proves it. Still open underneath: the `__proto__` guards of that record are untested (TST-S12-13). |
| `KNOWN-ISSUES.md:49` **KB-46** (Close Features / read-only hours) | Consistent with the code: nothing in `closeList.ts`/`closeChain.ts` writes hours to a closed Task; `closeChosen` writes hours **before** the close (`closeList.ts:97-101`), which `tests/close-list.test.mjs:111-128` proves. |
| `CODE-REVIEW-BACKLOG.md` | None of its 13 entries touches this slice (CR-P1-04 / CR-PB-03 are about shared Git snapshot upload of personal views, `SET-17`, not On-Demand bulk upload). Nothing re-checked, nothing assumed. |

## 6. Not covered / not verified

- **`src/pages/OnDemandPage.tsx` (789 lines)** has no unit test; I judged it by reading it and by the E2E that drive it
  (`e2e/on-demand.e2e.mjs`, `e2e/bulk-upload.e2e.mjs`, `e2e/row-locks.e2e.mjs` for locks, timeout drafts, hidden rows
  and the convert hint, `e2e/sample-data.e2e.mjs` for Sample). I did **not** run any E2E (the brief forbids it), so the
  E2E findings here (TST-S12-10, TST-S12-15) rest on reading the scenarios, not on executing them.
- **Rendering branches** of `OnDemandPage.tsx` and `ContentBulkCreate.tsx` (field widgets, drawer notices, the PI/Sprint
  select) were not exercised at all; I report only the absence of tests, not whether they are correct.
- `useOnDemand.ts` behaviour under React (effect ordering, `stored.current` vs. state) is **not verified** — it cannot be
  without a test harness, which is itself the gap (TST-S12-09).
- Whether TST-S12-06's retry really duplicates items in Azure DevOps is **not verified** (it would need a fake
  `createFeatureFromSetup` failing mid-hierarchy); the certain part is that no test reaches the component.
- Exports of `onDemand.ts` outside this slice's tests (narratives, chart options, pivot levels, insight filters, shared
  lists, sample rows) are covered by other test files I only grepped for; I did not re-review their strength.
