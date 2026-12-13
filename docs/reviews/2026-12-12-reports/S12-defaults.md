# S12 — On-demand module, bulk upload, closing items — Design Defaults review

Reviewer: `review-defaults`. Read-only. Slice S12, 11 files.

## 1. Files read

| File | Coverage |
|---|---|
| /home/user/Test/src/onDemand.ts | read in full (1–882, in two parts) |
| /home/user/Test/src/useOnDemand.ts | read in full (1–214) |
| /home/user/Test/src/pages/OnDemandPage.tsx | read in full (1–788, in two parts) |
| /home/user/Test/src/bulkUpload.ts | read in full (1–329) |
| /home/user/Test/src/components/BulkUploadDialogs.tsx | read in full (1–144) |
| /home/user/Test/src/contentBulk.ts | read in full (1–39) |
| /home/user/Test/src/components/ContentBulkCreate.tsx | read in full (1–88) |
| /home/user/Test/src/components/CloseItemsDialog.tsx | read in full (1–130) |
| /home/user/Test/src/closeChain.ts | read in full (1–140) |
| /home/user/Test/src/closeList.ts | read in full (1–109) |
| /home/user/Test/src/closedHistory.ts | read in full (1–80) |

Supporting files read only as far as a default had to be traced (not part of the slice, not reviewed):
`src/myWork.ts` (isPending, closeStates, isMine), `src/businessTime.ts` (utcMonthLabel), `src/planningLock.ts`
(adhocAfterLock), `src/azureDevOps.ts` (ensureMonthTask), `src/azureRead.ts` (item.key), `src/useRowLocks.ts`,
`src/xlsx.ts` (excelSerial / excelDate), `src/components/FeatureEditor.tsx` and `src/components/DpBulkCreate.tsx`
(PI/Sprint default, for comparison), `docs/REQUIREMENTS-SPECIFICATION.md`, `docs/UI-STANDARDS.md` §12,
`docs/KNOWN-ISSUES.md`, `docs/CODE-REVIEW-BACKLOG.md`.

## 2. Defaults register

`location | what it sets | default value | documented value | verdict`

### 2a. Closing items (the dangerous ones)

| Location | What it sets | Default value | Documented as | Verdict |
|---|---|---|---|---|
| `src/closeList.ts:50-56` `defaultTicks` | which rows of the Close pop-up start ticked | the viewer's own open items + the item asked about (`row.item.id === asked`), and **every** later-month Task to remove (`row.remove`, whoever it belongs to); a parent is unticked again while an open child is unticked | BKL-39 "the person's own items (and the item asked about) start ticked, other people's do not"; BKL-43 later months' Tasks "of **everyone**, ticked" | Matches the requirements. The `row.remove` pre-tick writes to other people's items by default and is **not** in the §12 exception list → **DEF-S12-04** |
| `src/closeList.ts:26-31` `closeTree` | the default scope of the cascade (which items are listed) | the root and, recursively, only **open** children of **open** parents | BKL-39 "the Feature with every open User Story and Task under it" | **Wrong** — open work under a closed/resolved intermediate is never listed or closed → **DEF-S12-01** |
| `src/closeList.ts:59-70` `toggleTick` | cascade of a tick | ticking an item ticks everything below it; unticking unticks everything above it | BKL-39, same wording | OK |
| `src/closeList.ts:79` `closeSelection` | what a tick actually closes | only rows with `closeStates(row.item).length`; a ticked row in a state that cannot be closed is dropped **silently** | BKL-39 "the result is reported"; the sibling paths report it (`closeChain.ts:27`, `:61`) | **Silent skip** → **DEF-S12-02** |
| `src/closeList.ts:79-80`, `src/closeChain.ts:81,105` | close transition applied | `closeStates`: Feature/User Story New → `Active`,`Closed`; Active → `Closed`; other types → `Closed` | BKL-39 "children first (New → Active → Closed)" | OK |
| `src/closeList.ts:86-108` `closeChosen` | order and failure behaviour | removals first (0 h then `Removed`), then typed hours, then closes deepest-first; a failure marks every ancestor bad, which is **reported** (`failed` / `skipped`), never silently skipped | BKL-39, BKL-43, BKL-58 | OK |
| `src/closeList.ts:14-19` `monthKeyNow` / `futureMonthTask` | which months count as "later" | `utcMonthLabel(new Date())` → UTC month (verified `src/businessTime.ts:33`) | NAV-51 (b): UTC decides the "later months" of a closing Feature | OK — UTC, not browser locale |
| `src/components/CloseItemsDialog.tsx:29` | "I have updated my Time Writing hours" | `false` (never pre-ticked); Close disabled until ticked | BKL-59 "Never pre-ticked" | OK |
| `src/components/CloseItemsDialog.tsx:34` `hoursOf` | hours fields of a month Task | the Task's own Original Estimate / Completed Work; `placeholder="0"` is never saved; only a changed value is written (`:41`) | BKL-58 | OK |
| `src/components/CloseItemsDialog.tsx:122-123` | hours fields read-only | planning locked → Original Estimate read-only; actuals locked or a later month → Completed Work read-only; `work.hours` right blocks both | BKL-58 | OK |
| `src/components/CloseItemsDialog.tsx:56-57` | PI review asked in the pop-up | asked only when exactly one Feature is ticked and the viewer may post; Move to next PI pre-selected **No**; texts optional; prefilled from the latest review comment, **including one written for another person** (only a muted warning, `:105`) | PIR-18, §12 exception of 2026-11-25 for "Move to next PI = No"; LIM-95 | Pre-selected No: OK (documented exception). Prefill from someone else's review: **DEF-S12-13** |
| `src/closeChain.ts:10-15` `activateFeatureOf` | Feature made Active with no question | writes `state: 'Active'` without any confirmation | ATM-28 "no question asked" | OK — documented |
| `src/closeChain.ts:43-67` `featureClosePlan` | ACT-18 scope | traverses **all** live children (also under closed ones), keeps a parent open for other people's open work, reports every kept item with its reason | ACT-18 | OK (and the counter-example to DEF-S12-01) |
| `src/closeChain.ts:120-139` `startMonthTaskStatesJob` | background State job | `now = () => new Date()`, filter `() => true`, states re-read before any write, only what is still due is written | ACT-26 | OK |

### 2b. Bulk upload

| Location | What it sets | Default value | Documented as | Verdict |
|---|---|---|---|---|
| `src/bulkUpload.ts:14` | file size limit | 10 MB, refused before reading | OND-107 "larger than 10 MB … refused before it is read" | OK |
| `src/bulkUpload.ts:15` | data rows read | 5,000 (`maxRows`), whole file refused above it | OND-107 / OND-08 | OK |
| `src/bulkUpload.ts:16` | rows one upload may change | 2,000, whole upload refused above it | OND-107 | OK |
| `src/bulkUpload.ts:18` | preview rows | 50, errors first, with "Showing the first 50 of N rows" (`BulkUploadDialogs.tsx:55`) | OND-105 "the first 50 rows (rows with errors first)"; UI-STANDARDS §5 truncation disclosed | OK |
| `src/bulkUpload.ts:20,122` | the ID column | header `Row ID`, also `ID` accepted | OND-105 | OK |
| `src/bulkUpload.ts:22` | Multi-select separator | `;` (`,` accepted when every part is an option) | OND-105 | OK |
| `src/bulkUpload.ts:132-148` `matchHeader` | default column mapping | by column **name**, case and spaces ignored; a header that is no column is **ignored and listed**; a name twice is read from its first place; required columns missing are listed | OND-105 | OK |
| `src/bulkUpload.ts:151-157` `pickSheet` | which sheet is read | the sheet named after the page, else the best header match, else the first | OND-105 | OK |
| `src/bulkUpload.ts:172` | a missing value | empty → `''`; required and empty → an error; an empty cell of a present column **clears** the value | OND-105 "an empty cell clears the value" | OK |
| `src/bulkUpload.ts:241-245` | a row whose Row ID is not found | **error** "Row not found", never added; the same ID twice is an error the second time | OND-105 | OK — safe (no silent create) |
| `src/bulkUpload.ts:259` | required column missing from the file | rows to **add** get an error; rows to **update** keep their value | OND-105 | OK |
| `src/bulkUpload.ts:268`, `:302,310` | rows another person is editing | skipped and counted — **but only when the lock set is non-empty**; the parameter defaults to `new Set()` | OND-106 "Rows locked by someone else … are skipped" | Fail-open default → **DEF-S12-05** |
| `src/bulkUpload.ts:282-285` | refusal of the whole file | over 2,000 changes, or page over 5,000 rows → `refused`, nothing saved | OND-107 | OK |
| partially valid file: `src/bulkUpload.ts:301-321` + `BulkUploadDialogs.tsx:134` | what a file with some bad rows does | **commits the valid rows**, the bad ones are listed and downloadable; the pop-up says "Only the {n} valid row(s) are saved to Git … the {e} with errors are left out" | OND-106 "shall save **only the valid rows** (the pop-up says so)" | OK — committing valid rows is the documented default and is disclosed |
| `src/bulkUpload.ts:303` | update-log comment | "Bulk upload from {file}", cut to 500 | OND-106 | OK |
| `src/bulkUpload.ts:163,189` | formula-looking text | stored with a leading apostrophe (`csvSafe`), counted in the preview | OND-108 | OK |
| `src/components/BulkUploadDialogs.tsx:80,126` | "Add “{name}” as a new column" | **unticked**, and disabled with the reason without the setup right (the columns then stay ignored) | OND-140 "unticked by default, UI-STANDARDS §12", OND-141 | OK |
| `src/components/BulkUploadDialogs.tsx:15` | template choice | "With the {n} rows shown" pre-selected when the table shows rows, else "Empty template" | OND-103 "preselected when there are any"; §12 "exactly one sensible value" | OK |
| `src/bulkUpload.ts:63,79-82` | template validation range | rows written or 2,000 rows below the header; Dropdown strict, Multi-select non-strict; Date 1900-01-01…9999-12-31; Number ±1e15; text lengths 2,000 / 10,000 | OND-104, LIM-92 | OK — LIM-92 re-checked and still accurate (Row ID has `type: 'none'`, i.e. not protected; Currency has no Excel check) |
| `src/bulkUpload.ts:33` + `src/xlsx.ts:257,120` | date cells of the template | written from local calendar components and read back with the matching inverse → no day shift in any time zone (traced, not browser-tested) | — | OK |

### 2c. Content bulk creation

| Location | What it sets | Default value | Documented as | Verdict |
|---|---|---|---|---|
| `src/contentBulk.ts:11` | Feature DoD | "All Documents are approved" | CNB-01 | OK |
| `src/contentBulk.ts:11` | month Task Original Estimate | **4 h**, written on the newly created Task | CNB-01 "the month Task of **4 h** Original Estimate" | Value OK; it is written even when that month's planning is locked (only tagged ad-hoc) → **DEF-S12-07** |
| `src/components/ContentBulkCreate.tsx:25-29` | assignee | **no default** — `person` starts `''`, Create blocked until an email resolves; a per-row pick overrides | CNB-02, DPF-06 | OK — never assigns other people's work silently |
| `src/components/ContentBulkCreate.tsx:20` | the bulk Epic | `useBulkEpic('Content').epicId ?? 0`; 0 blocks Create with the reason | QV-59, DPF-09 "none built in" | OK |
| `src/components/ContentBulkCreate.tsx:33,42,79` | PI / Sprint | `choice = 0` → **the first current pair is pre-selected** even when several overlap | CNB-02 "chosen when several are current"; UI-STANDARDS §12 "with several (overlapping PI / Sprint), nothing is chosen and the person must pick" | **DEF-S12-03** |
| `src/components/ContentBulkCreate.tsx:38` | when no current pair exists | silent fallback to `futureIterationPairs(options)[0]` | CNB-02 "The PI / Sprint is the current one" | **DEF-S12-10** |
| `src/components/ContentBulkCreate.tsx:47` | the month of the Task | `utcMonthLabel()` (UTC) | NAV-51 (b) | OK |
| `src/components/ContentBulkCreate.tsx:54-55` | created items | stories `[]`, `reviewStory: true`, Task title `{month} \| {feature}`, area from the Epic, Feature iteration = PI, story iteration = Sprint, no Release Classification line | CNB-01, DPF-09 | OK |
| `src/components/ContentBulkCreate.tsx:43` | blocked by default | sample data, no PAT, no Epic, Epic not loaded, no pair, nothing creatable, or an unresolved person | CNB-01, CNB-02 | OK — fails closed |

### 2d. On-Demand module

| Location | What it sets | Default value | Documented as | Verdict |
|---|---|---|---|---|
| `src/onDemand.ts:300-301` | the built-in page | `conq` / "CoNQ" / "Cost of Non-Quality" / prefix `CONQ`, no columns, no rows | OND-02, OND-18 | OK |
| `src/onDemand.ts:302,312` | a new page's key prefix | `prefixFor(name)`, fallback `ROW` | OND-18 | OK |
| `src/onDemand.ts:288-289,293` | limits | 900,000 bytes a file; 60 columns; 200 options; 5,000 rows; 2,000 chars a value; 10,000 a Long text; 100 log entries; 500 chars a log value / comment; 300 a description | OND-08, OND-21, OND-22, OND-25 | Values OK; the **silent truncation on read** is not → **DEF-S12-08** |
| `src/onDemand.ts:372,381,383` | currency | `defaultCurrency = 'EUR'`; digits from `Intl.NumberFormat('en', …)`, 2 for an unknown code; formatted with `toLocaleString('en')` | OND-23 | OK — fixed `'en'`, **not** the browser locale |
| `src/onDemand.ts:370` | currency list | 22 ISO codes, EUR first | OND-23 "EUR, USD, GBP, INR, CHF, JPY, CNY …" | OK |
| `src/onDemand.ts:470,496` | who a change is recorded as | `edit.by` cut to 200, else `'unknown'`; time `new Date(now()).toISOString()` (UTC) | OND-20, OND-21 | OK |
| `src/onDemand.ts:313-319` | row key | prefix + UTC `yymmdd` + 4 characters of a 31-character alphabet, checked against the page's keys | OND-18 | OK |
| `src/onDemand.ts:505-507` | hidden rows | left out of the page everyone gets (table, Insights, exports, dashboards) | OND-39 | OK — safe default |
| `src/onDemand.ts:746,760` | an insight read from a file | measure `count`, title "Untitled", `second`/`value` cleared for the types that have none, sort `label` for a line chart, `value` for Pareto/Narrative, else `value` unless `label` is stored | OND-16, CHT | OK |
| `src/onDemand.ts:138,150,151,160` | chart options absent | dateGroup month, size half, medium height, KPI as a card, stacked bars, horizontal bars | CHT-02…CHT-16 ("the defaults when absent") | OK |
| `src/onDemand.ts:128,130,180` | chart caps | top 50, 40 insights, 10 filters, 200 colour pins, palette 5 | CHT, OND-16 | OK |
| `src/onDemand.ts:214` `blankNarrative` | a new Narrative's sentences | **`['total','top']` pre-ticked** | CHT-61/CHT-66 name the sentences the owners tick; no default documented | **DEF-S12-11** |
| `src/onDemand.ts:211-212,233,236,242` | narrative fallbacks | mode: every rule that matches; grain month; threshold op `above`; unknown tone → `info` | CHT-63, CHT-68 | OK |
| `src/onDemand.ts:125-126` | withheld figure | "fewer than 3 people", measured as NaN so every total containing it is withheld | OND-143 | OK — safe privacy default |
| `src/onDemand.ts:786,788` | row-files suggestion | more than 500 rows **or** over 600,000 bytes; a page too large counts as over | OND-62 | OK |
| `src/onDemand.ts:655,661,669,673` | invalid file content | unknown type → Text; bad/duplicate id dropped; duplicate key/seq dropped (regained on the next save); bad currency → EUR; bad time dropped | OND-08, OND-18, OND-19 | OK |
| `src/onDemand.ts:802-805` | merge of two saves | the side that changed an entry wins; both changed → the later save | OND-09, GIT-17, LIM-17/LIM-24 (re-checked, still accurate) | OK |
| `src/useOnDemand.ts:42` | sample / lists | `isSample = () => false`, `lists = []` | OND-63…OND-66, LST-08 | OK — Live by default |
| `src/useOnDemand.ts:20-25,115` | offline copy | every page serialized into `localStorage` key `demand-planning-on-demand-v1`, **not keyed by Git access scope**, and shown before the new scope has loaded | OND-08 "The pages last read are kept in this browser" | **DEF-S12-06** |
| `src/useOnDemand.ts:47` | row-lock timeout | `defaultLockSettings` until `row-locks.json` is read; a failed read keeps the previous value | OND-36 | OK |
| `src/useOnDemand.ts:146` | base of a change | `stored.current.find(id) ?? conqPage()` | — | **DEF-S12-09** |
| `src/useOnDemand.ts:132-141` | scope of a row save | **shared Git**, at once, no confirmation step and no unsaved-changes bar | OND-28, OND-33 ("saved to Git at once"), stated in the drawer and the panel ⓘ | OK — documented and disclosed; nothing personal is written silently beyond the editor's email (OND-20) |
| `src/pages/OnDemandPage.tsx:65-66` | Show hidden rows | `false`, remembered per page in `demand-planning-od-show-hidden-v1` | OND-39 | OK |
| `src/pages/OnDemandPage.tsx:67,110` | default filter | no search, no filter — every non-hidden row of the page is shown | OND-03, OND-132 | OK |
| `src/pages/OnDemandPage.tsx:247-273` | default visible columns | ID, Key, every page column, Added by, Added on; **Last updated by / on hidden** (`defaultHidden`, `export: 'always'`) | OND-21 "offered hidden at first … always exported" | OK |
| `src/pages/OnDemandPage.tsx:250,265,267` | default sort help | ID sorts by `seq` (rows without one last), the dated columns sort newest first (`firstSortDesc`) | §12 "newest first for dated lists, by number for work items" | OK |
| `src/pages/OnDemandPage.tsx:333` | row count | `"{shown} of {total} rows"` plus "(n hidden)" | §5, OND-132 | OK — truncation/filtering disclosed |
| `src/pages/OnDemandPage.tsx:287,290` | data mode | `'live'` | OND-63 | OK |
| `src/pages/OnDemandPage.tsx:61` | page kind | `kind = 'table-insights'`; first tab Data, remembered per page (`ResultTabs id`) | PGB-01, OND-11, §12 | OK |
| `src/pages/OnDemandPage.tsx:437-438,540` | drawer | opens in **view** mode (edit only for a new row or the Edit button); on a row-file page Edit must first take the lock | OND-27, OND-35 | OK — read-only until asked |
| `src/pages/OnDemandPage.tsx:728` | a new column draft | type `text`, `required: false`, no options | OND-05 | OK |
| `src/pages/OnDemandPage.tsx:679-680` | currency field | the value's code, else the column's, else EUR | OND-23 | OK |
| `src/pages/OnDemandPage.tsx:89,94-106` | write rights | every write path fails closed (no Git / read-only token / sample / Sample page / View as / missing right / missing work email), each disabled with its reason | OND-07, OND-107, PGB-09/10 | OK |
| `src/closedHistory.ts:22,26,31,53` | closed-date history cache | keys `demand-planning-closed-history-v1` / `-none-v1`, at most 5,000 entries each (oldest added dropped first), at most 200 history reads per fetch, `localStorage` | FET-24, word for word | OK |
| `src/closedHistory.ts:11-19,70-72` | what is recorded | the date of the **last** move into a finished state, or the item version when no such change exists; only whole ISO dates taken over; `__proto__` ignored; a failed read is retried next fetch | FET-24, owner decision 10 | OK — no personal data, no time-based expiry documented or needed |

## 3. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| DEF-S12-01 | Bug | High | `src/closeList.ts:26-31` | The default scope of the Close pop-up **skips open work below a non-open item**: only open children of open parents are listed, so a Feature can be ticked and closed while an open Task survives under a Closed/Resolved User Story. Contradicts BKL-39 ("the Feature with every open User Story and Task under it") and the same app's other closing path (`closeChain.ts:47-49` builds its children from **all** live items). Confirms imported backlog items CR-P1-07 / CR-PB-05 against this repository. | `const below = items.filter((item) => item.parentId === root.id && same(item, root) && open(item))` … `return [...row, ...below.flatMap((child) => closeTree(items, child, me, depth + 1, root.id, now))]`. Sequence: Feature #1 (Active, mine) → User Story #2 (**Closed**) → Task #3 (Active, mine). `closeTree(items, feature, me)` returns rows for #1 only; #3 is never listed, never closed, and does not keep #1 open. | Recurse through every live child (as `featureClosePlan` does) and list the open descendants of closed intermediates; keep the parent unticked while such work is open. | High |
| DEF-S12-02 | Bug | Medium | `src/closeList.ts:79-80` | A **ticked** item whose state cannot be closed from here is dropped from the selection **silently**: it is not counted in "Close n items", gets no marker in the list and no note, so the person believes they closed it. The two sibling paths report exactly this case (`closeChain.ts:27` "#id is {state} and cannot be closed from here", `closeChain.ts:61`). | `const chosen = rows.filter((row) => ticked.has(row.item.id) && !row.remove && closeStates(row.item).length)` — `closeStates` returns `[]` for a Feature/User Story in any pending state other than New or Active (a custom workflow state, `src/myWork.ts:375`). Such a row is still listed and pre-ticked when it is the viewer's (`closeList.ts:52`). | Keep the row out of the ticks or show "cannot be closed from here" on it, and name it in the dialog and the result as the other paths do. | High |
| DEF-S12-03 | Bug | Medium | `src/components/ContentBulkCreate.tsx:33,42,79` | With **several overlapping current PI / Sprint pairs** the Content bulk pop-up **pre-selects the first one** (`choice = 0`) and Create is enabled, so every Feature, Story and Task of the batch is written into a PI/Sprint nobody chose. UI-STANDARDS §12 names this very case ("with several (overlapping PI / Sprint), nothing is chosen and the person must pick") and CNB-02 says the pair is chosen when several are current. `FeatureEditor.tsx:174-176` implements the standard correctly ("Several current PI/Sprint branches overlap. Select the correct team schedule below."). | `const [choice, setChoice] = useState(0)` / `const pair = pairs?.[choice]` / `blocked = … !pair ? … : …` — `pair` is truthy as soon as two or more pairs exist, so nothing blocks Create; the `<select>` shows index 0. | Start with nothing chosen when `pairs.length > 1` and block Create with the reason, as `FeatureEditor` does (`DpBulkCreate.tsx:49` has the same default and should be changed with it). | High |
| DEF-S12-04 | Weak Design | Medium | `src/closeList.ts:52` (+ `src/components/CloseItemsDialog.tsx:92`) | The Close pop-up **pre-ticks other people's work items for a write**: every later-month Time Writing Task is ticked "whoever it belongs to" and on Close is set to 0 h Original Estimate and State Removed. The code matches BKL-43, but UI-STANDARDS §12 says pre-ticked is "never for something that writes for or shares with others (other people's items start unticked)" and its change log lists its exceptions one by one (PUB-16 Tabs, CON-151 copy to Git, PIR-18 Move to next PI) — this one is missing, so code and standard disagree. | `rows.filter((row) => row.mine \|\| row.remove \|\| row.item.id === asked)`; the dialog discloses it in a muted line: "their Time Writing Tasks (everyone's, without Completed Work) are set to 0 h Original Estimate and Removed". | Either record BKL-43 as a named §12 exception (product-owner approval row, as the other three have) or start those rows unticked. | High |
| DEF-S12-05 | Weak Design | Medium | `src/bulkUpload.ts:229,302` with `src/pages/OnDemandPage.tsx:201` and `src/useRowLocks.ts:38-39` | The lock set of a bulk upload defaults to **empty**, and when the lock listing **failed** the app keeps `active: true` with `locks: {}` — so `lockedKeys` is empty and Save to Git **overwrites rows other people are editing**, with nothing in the upload pop-up saying so. OND-106 requires locked rows to be skipped. | `planUpload(page, sheet, { locked = new Set<string>() } = {})`; `applyUpload`'s `{ locked = new Set<string>() }`; `lockedKeys = new Set(page.rows.flatMap((row) => row.key && holderOf(row) ? [row.key] : []))` with `holderOf` reading `locking.locks`; `useRowLocks.refresh` on failure only sets `error`, leaving `locks` as `{}`. The page-level notice (`OnDemandPage.tsx:322`) speaks of the drawer and field-by-field merging, not of bulk writes. | Fail closed for bulk writes when the locks could not be read: refuse the upload (and Replace…) with the reason, or at least say in the pop-up that locked rows cannot be detected. | Medium |
| DEF-S12-06 | Weak Design | Medium | `src/useOnDemand.ts:20-25,57,115,123-124` | The browser copy of every On-Demand page is stored under **one key that carries no Git access scope**, and the pages are given out before the current scope has loaded (`fresh` gates only `errors`/`copies`, not `pages`). After a change of token or data repository — or for a second person on the same browser profile — the **previous repository's rows** (including the work emails of OND-20/21) are shown as the pages of the new scope until `load()` finishes. The row-lock drafts next door do scope their storage (`draftKey` uses `git.accessScope`). | `const cacheKey = 'demand-planning-on-demand-v1'`; `useState(() => { const pages = cached(); return { scope: '', pages: pages ?? [], … } })`; `const saved = state.pages.length ? state.pages : [conqPage()]`; `pages` is returned unconditionally in the hook's result. | Key the cache by `git.accessScope` (or clear it when the scope changes) and give out no cached page while `state.scope !== scope`. | Medium |
| DEF-S12-07 | Open Item | Medium | `src/contentBulk.ts:11` + `src/components/ContentBulkCreate.tsx:47,55` | The default **4 h Original Estimate** is written onto every newly created month Task even when that month's **planning is locked**: `adhocAfterLock(month)` only *tags* the Task `ad-hoc`, and `ensureMonthTask` then writes `defaultHours` regardless (`azureDevOps.ts:337`). This is the imported backlog item CR-P1-02 / CR-PB-01 ("An ad-hoc Task can receive Original Estimate") — re-checked here and **still true** for the Content bulk path. BKL-22/BKL-56 do describe default hours on an ad-hoc new Task, so requirements and locks disagree rather than the code being plainly wrong; MON-09 (the retired rule) forbade an estimate on an ad-hoc Task. | `export const contentBulk = { featureDoD: …, taskEstimate: 4 } as const`; `const adhoc = adhocAfterLock(month)`; `task: { … originalEstimate: contentBulk.taskEstimate … }`; `if (defaultHours != null) task = await updateAzureTimeWritingEffort(config, pat, task.id, defaultHours, undefined, false, transport)`. | Decide the rule once with the product owner and write it into the requirements: either skip the default estimate when the month's planning is locked (and say so in the pop-up) or state explicitly that an ad-hoc Task may carry it. Close or confirm CR-P1-02 / CR-PB-01 with that decision. | High (behaviour) / Medium (that it is wrong) |
| DEF-S12-08 | Weak Design | Medium | `src/onDemand.ts:662,690,656,683` | Reading a page file **silently truncates** it to 60 columns, 5,000 rows and 200 options, and the next save writes the truncated page — the dropped rows are lost from the file (they stay only in the Git history). Nothing tells the viewer; `store.errors` is only for files that fail to parse. OND-08 says "sizes are capped" but not that a save then removes the extra rows. | `.slice(0, maxColumns)` / `.slice(0, maxRows)` in `parseOnDemandPage`, and `serializeOnDemandPage` writes exactly the parsed page. Input: an `on-demand/<page>.json` with 5,001 rows (written by another tool, a hand edit or a merge) → the 5,001st row disappears at the next row save. | Report a truncated file as a warning on the page and refuse to save it until the page is split, instead of writing the shortened page. | High |
| DEF-S12-09 | Weak Design | Low | `src/useOnDemand.ts:146` | A change for an **unknown page id** silently falls back to a blank **CoNQ** page, so the change would be serialized with `id: 'conq'` and written to CoNQ's file instead of being refused. No triggering sequence proven in this slice (every caller passes a listed page id). | `const base = stored.current.find((page) => page.id === id) ?? conqPage()`; `save()` then uses `page.id` ( = `'conq'`) for `git.writeOnDemand`. | Throw ("the page is no longer loaded") instead of defaulting to CoNQ; only `conqId` should ever fall back to `conqPage()`. | Medium |
| DEF-S12-10 | Improvement | Low | `src/components/ContentBulkCreate.tsx:38,80` | When no **current** PI/Sprint pair is found, the pop-up falls back to `futureIterationPairs(options)` and shows the chosen pair as a plain line ("PI / Sprint: X / Y") without saying it is a **future**, not a current, Sprint — CNB-02 says the PI / Sprint is the current one. `FeatureEditor.tsx:175-176` says it explicitly ("No current dated Sprint was found. Select one future PI/Sprint below."). | `readAzureIterations(...).then((options) => { … setPairs(current.length ? current : futureIterationPairs(options)) })`; `{pair && pairs?.length === 1 && <p className="muted">PI / Sprint: …</p>}`. | Say which it is ("no current Sprint was found; the next PI / Sprint is used") so the writer can stop. | High |
| DEF-S12-11 | Improvement | Low | `src/onDemand.ts:214` | A new Narrative starts with **two sentences already ticked** (`total`, `top`), a default that is saved into the shared page file for everyone; neither CHT-61 nor CHT-66 documents any pre-ticked sentence. | `export const blankNarrative = (): Narrative => ({ auto: ['total', 'top'], rules: [] })` | Either document the two pre-ticked sentences in CHT-66 (with §12's "one sensible value" reasoning) or start with none ticked. | High |
| DEF-S12-12 | Improvement | Low | `src/components/ContentBulkCreate.tsx:58-61` | When a Feature's hierarchy fails half-way, the created items **are** handed to the workspace but the failure text names only the release title, not the IDs that were created — the result cannot tell the person what exists in Azure DevOps now. This is imported backlog item CR-PB-11, re-checked: partly true here. | `if (failure instanceof HierarchyCreationError && failure.createdItems.length) azure.featureCreated([epic, ...failure.createdItems]); failed.push(\`${line.title}: ${…}\`)` — `failure.createdItems` is dropped from the message. | Name the created IDs in the failure line, as `done` does for the successes. | High |
| DEF-S12-13 | Improvement | Low | `src/components/CloseItemsDialog.tsx:56,105-106` | The Close pop-up's PI review is **pre-filled from the latest review comment even when that comment was written for another person**; the only guard is a muted line ("Prefilled from the latest review comment, written for {other}: check it before posting."), and the pre-filled text is posted to the Feature's Discussion for everyone. §12 wants pre-filled text to be "a real default the person would keep". (How `startForm` picks it is in `src/piReviewWriter.ts`, outside this slice — not verified there.) | `startForm(reviewed, '', viewer.env!.items, setup, …)` → `prefilledOther`; `{start.prefilledOther && <p className="muted">Prefilled from the latest review comment, written for {start.prefilledOther}: check it before posting.</p>}` | Start empty when the latest review is someone else's (offer it behind a "Copy the last review" button), or make the warning a `Notice tone="warning"` as §3 would. | Medium |

### Counts

By severity: High 1, Medium 7, Low 5 (13 total).
By category: Bug 3, Weak Design 4, Open Item 1, Improvement 5, Future Item 0.

### Re-checked documents

- `docs/KNOWN-ISSUES.md` **LIM-92** (bulk upload): re-checked against the code — still accurate (Row ID validation is `type: 'none'`, Multi-select non-strict, Currency unchecked, lists fixed at download).
- **LIM-17 / LIM-24** (merge by row, later save wins): re-checked in `mergeOnDemandText` / `mergeRows` — still accurate.
- **LIM-19** (an older app drops `seq`, `addedBy`, logs, descriptions, currencies): matches `serializeOnDemandPage`'s optional fields — still accurate.
- `docs/CODE-REVIEW-BACKLOG.md` **CR-P1-07 / CR-PB-05** (closure skips open descendants): **confirmed** in this repository for the Close pop-up path → DEF-S12-01; **not** true for `featureClosePlan` (ACT-18).
- **CR-P1-02 / CR-PB-01** (ad-hoc Task can receive Original Estimate): **confirmed** for the Content bulk path → DEF-S12-07.
- **CR-PB-11** (bulk creates items, then omits the created IDs from the result): **partly confirmed** → DEF-S12-12.

## 4. Not covered

- **"Create missing parents" / a row referencing a missing parent** in the bulk upload: the On-Demand bulk upload has **no parent concept** — a row either carries a Row ID (update) or none (add), and an unknown Row ID is an error, never a create. There is no such default to judge.
- **Default row limit of the On-Demand view** and the table's own default sort, page size, grouping and Reset filters: they live in `src/components/DataTable.tsx` (not in this slice); only the column definitions and the `status` text were judged here.
- `src/startFromFile.ts` defaults (suggested type, Required unticked, `dropdownMaxValues`) are used by `BulkUploadDialogs.tsx` but defined outside the slice — the tick box default (unticked) was verified here, the suggestion rules were not.
- `src/piReviewWriter.ts` / `src/piReviewPost.ts` defaults of the review form reached from the Close pop-up (which comment is prefilled, what `reviewFormProblems` requires) — outside the slice; DEF-S12-13 is limited to what the dialog itself does.
- `src/sampleRows.ts` sample defaults (50 rows, guessed ranges — LIM-42) are referenced from `OnDemandPage.tsx` but defined outside the slice.
- All findings rest on reading the code and the documents; **no browser run and no test run** were used in this slice.
