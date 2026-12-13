# S07 — Page framework: page files, settings, tabs, types, rows, locks — Peer review

Role: Peer (the colleague who has to change this slice next month). Read-only; no file under `/home/user/Test` touched.

## 1. Files read

| File | Coverage |
| --- | --- |
| `/home/user/Test/src/pageFiles.ts` | read in full (148 lines) |
| `/home/user/Test/src/pageFilesGit.ts` | read in full (233) |
| `/home/user/Test/src/pageNames.ts` | read in full (35) |
| `/home/user/Test/src/usePageNames.ts` | read in full (10) |
| `/home/user/Test/src/pageSettings.ts` | read in full (213) |
| `/home/user/Test/src/components/PageSettings.tsx` | read in full (62) |
| `/home/user/Test/src/usePageSettingsGear.ts` | read in full (8) |
| `/home/user/Test/src/pageTabs.ts` | read in full (118) |
| `/home/user/Test/src/usePageTabs.tsx` | read in full (78) |
| `/home/user/Test/src/components/PageTabs.tsx` | read in full (200) |
| `/home/user/Test/src/pageType.ts` | read in full (151) |
| `/home/user/Test/src/usePageTypeChoice.tsx` | read in full (22) |
| `/home/user/Test/src/components/PageTypeField.tsx` | read in full (14) |
| `/home/user/Test/src/pageLayout.ts` | read in full (32) |
| `/home/user/Test/src/pageEdits.ts` | read in full (25) |
| `/home/user/Test/src/components/PageDialogs.tsx` | read in full (206) |
| `/home/user/Test/src/components/PageGitNotice.tsx` | read in full (34) |
| `/home/user/Test/src/pages/PagesMenuPage.tsx` | read in full (243) |
| `/home/user/Test/src/pageSpeed.ts` | read in full (178) |
| `/home/user/Test/src/usePageSpeed.ts` | read in full (13) |
| `/home/user/Test/src/rowFiles.ts` | read in full (117) |
| `/home/user/Test/src/rowPageGit.ts` | read in full (173) |
| `/home/user/Test/src/rowLocks.ts` | read in full (123) |
| `/home/user/Test/src/useRowLocks.ts` | read in full (89) |
| `/home/user/Test/src/components/SectionTabs.tsx` | read in full (21) |
| `/home/user/Test/src/components/EditorTabs.tsx` | read in full (31) |
| `/home/user/Test/src/components/ResultTabs.tsx` | read in full (29) |
| `/home/user/Test/src/qePage.ts` | read in full (44) |
| `/home/user/Test/src/useQeSource.ts` | read in full (18) |
| `/home/user/Test/src/components/QePageFields.tsx` | read in full (33) |
| `/home/user/Test/src/components/QePick.tsx` | read in full (26) |
| `/home/user/Test/src/components/GapsPanel.tsx` | read in full (16) |

32 of 32 files, 2743 lines, read in full.

## 2. The central question — the `page*` module sprawl

Direct answer: **no, a newcomer cannot tell which module owns what from the names**, because the prefix `page`
is used for six unrelated subjects, and the `X.ts` / `useX.ts` split is applied inconsistently.

What the prefix actually means, per module:

| Module | Real subject |
| --- | --- |
| `pageFiles.ts`, `pageFilesGit.ts`, `rowFiles.ts`, `rowPageGit.ts` | where a page's JSON lives in Git (names, stems, markers, row files) |
| `pageNames.ts`, `usePageNames.ts` | uniqueness of the *menu* name of any page, built-in ones included |
| `pageTabs.ts`, `usePageTabs.tsx`, `components/PageTabs.tsx` | tabs of an added page (host/tab pages, insights) |
| `pageType.ts`, `usePageTypeChoice.tsx`, `components/PageTypeField.tsx` | the four type tick boxes + the table's query source |
| `pageSettings.ts`, `components/PageSettings.tsx`, `usePageSettingsGear.ts` | the **shared-settings ⚙ catalogue** of *built-in* pages — nothing to do with added pages |
| `pageLayout.ts` | CSS margins of the page frame (NAV-50) — and collides with `menuLayout.ts`'s `MenuLayout`, which is the real page layout |
| `pageEdits.ts` | a global "something is unsaved" registry (GIT-18), not page-scoped at all |
| `pageSpeed.ts`, `usePageSpeed.ts` | per-browser draw-time measurements |

So "where do I add a page-level setting?" has three different answers depending on which meaning of "setting"
is intended (`pageSettings.ts` for a built-in page's ⚙; `menuLayout.ts` + `PageDialogs.tsx` for an added page's
placement; `pageLayout.ts` for the frame), and nothing in the names says so. The `use*` split is not meaningful
either: `usePageNames.ts` (10 lines) and `usePageSettingsGear.ts` (8 lines) are contexts that could live beside
their data; `usePageSpeed.ts` (13 lines) is one `useSyncExternalStore` whose store lives in `pageSpeed.ts`;
`usePageTabs.tsx` is React-heavy and duplicates both the header comment and the `mainKey` / `message` helpers of
`components/PageTabs.tsx`. Meanwhile `pageTabs.ts` and `pageType.ts` do earn their React-free split (they are
tested directly), which is the only consistent rule in the set — and it is nowhere written down.

Proposed structure (no behaviour change, imports only):

```
src/pages/storage/      pageFiles.ts  pageFilesGit.ts  rowFiles.ts  rowPageGit.ts   (one Git-path module per form)
src/pages/model/        pageType.ts  pageTabs.ts  pageNames.ts                      (React-free rules + tests)
src/pages/ui/           PageTypeField.tsx  PageTabs.tsx  PageDialogs.tsx  PageGitNotice.tsx  PagesMenuPage.tsx
                        + the thin hooks (usePageTypeChoice, usePageTabs, usePageNames) beside their component
src/settings/targeted/  pageSettings.ts -> targetedSettings.ts, PageSettings.tsx -> SettingsGearDialog.tsx,
                        usePageSettingsGear.ts
src/appFrame/           pageLayout.ts -> frameMargins.ts
src/state/              pageEdits.ts -> unsavedEdits.ts
src/speed/              pageSpeed.ts (split: pageSpeedStore.ts + pageDrawTracker.ts) + usePageSpeed.ts
```
Rename `pageSettings.ts` (it is the catalogue of *shared* settings reachable from a page) and `pageLayout.ts`
first: those two names are the ones that actively mislead.

## 3. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| PEER-S07-01 | Weak Design | Medium | `src/pageSettings.ts:13`, `:113`, `:143`, `:196`, `:200`, `:209-213` | Adding one settings page, or one setting, needs **seven** coordinated edits in one file with no structure tying them together; `settingsPageOf` re-spells the union as an `||` chain. | `export type SettingsPage = 'activities' \| 'mywork' \| …` (13) is repeated as keys of `pageSettingRows` (113), `itemSettings` (143), `settingsPageNames` (196), the array `listOrder` (200) and by hand in `if (page === 'activities' \|\| page === 'mywork' \|\| page === 'mydash' \|\| page === 'overview' \|\| page === 'pulse' \|\| page === 'teamcapacity') return page` (210). `Record<SettingsPage, …>` catches a missing key for three of them, nothing catches `listOrder` or `settingsPageOf`. | One `pages` record per settings page holding `{ label, rows, items, order, appPage }`; derive `SettingsPage`, `listOrder` and `settingsPageOf` from it. | High |
| PEER-S07-02 | Weak Design | Medium | `src/pageSettings.ts:16-25`, `:73`, `:95` vs `src/insightThresholds.ts:20-31` | A **user-visible label is used as a lookup key** across modules: the editor shows the thresholds whose `group` equals the label string. Editing a label for display silently empties the insight's editor. | `insightSettings = { 'thr:forecast': 'Month-end forecast', … }` (16) is passed as `{ groups: [insightSettings[id]] }` (73) and consumed by `thresholdFieldsOf(groups)` matching `insightThresholds.ts` `group: 'Month-end forecast'`. `tests/targeted-settings.test.mjs:41` only checks `label === \`Insight thresholds: ${insightSettings[id]}\`` — self-consistent, never against `thresholdFields`. | Key the insights by `ThresholdKey`/group id and keep the label for display only; or add a test asserting every `groups` entry exists in `thresholdFields`. (Not verified whether a save with zero fields then rewrites the stored thresholds.) | High (coupling) / Medium (impact) |
| PEER-S07-03 | Weak Design | Medium | `src/components/EditorTabs.tsx:11-31`, `src/components/SectionTabs.tsx:17`, `src/components/ResultTabs.tsx:20-27`; `docs/UI-STANDARDS.md:211` | **Three tab components** against the "one way per component type" rule. §7 names only two, so the standard disagrees with the code, and the three differ in accessibility, which is the part a newcomer will get wrong. | All three render `className="overview-tabs …"` + `backlog-tab` buttons with `role="tablist"`/`role="tab"`. Only `EditorTabs` has the roving `tabIndex={active ? 0 : -1}`, arrow/Home/End keys and `aria-controls={panelId(...)}`; `ResultTabs` renders a bare `<div role="tabpanel">` with no `id`/`aria-labelledby` and no `aria-controls` on its buttons; `SectionTabs` renders `{shown?.node}` with **no tabpanel at all**. `docs/UI-STANDARDS.md:211` "Sections of a page: `SectionTabs`; views of one result …: `ResultTabs`. One look for both" — `EditorTabs` is unnamed there (it is required by `CHT-70`, and `docs/SOFTWARE-COMPONENTS.md:237` lists it). | One `Tabs` primitive (tablist + roving focus + panel wiring) with three thin presets; and either name `EditorTabs` in §7 or fold it into the primitive. | High |
| PEER-S07-04 | Weak Design | Medium | `src/pageFilesGit.ts:61-114` | `writePageFile` is the riskiest function to change in the slice: 54 lines, a retry loop with three reassigned carriers (`stem`, `listed`, `latest`), an exception (`Relocate`) as control flow, a nested commit callback that writes back to the outer `text` / `to` / `dashboard`, and a three-branch nested ternary deciding the target path. | `const target = latest.text == null \|\| !stem ? pageStem(after, id) : before !== after && parseStem(stem)?.named ? pageStem(after, id) : stem` (77); `class Relocate extends Error {}` (60) thrown at 90 and caught at 107 to restart the loop; `let text = next, to = target` (85) reassigned inside the callback at 91-92. | Extract `targetStem(latest, stem, id, next)` as a tested pure function, and return a discriminated result from the commit callback instead of mutating captured `let`s. | High |
| PEER-S07-05 | Improvement | Medium | `src/pageFiles.ts:92-109` vs `:122-126` | The grouping of entries by page id **and** the "a folder wins over files" rule are written twice; `contested` is a 3-statement copy of the first half of `resolvePages`. A change to one (e.g. the marker rule) would silently leave the other choosing a different candidate. | `resolvePages`: `byId.set(page.id, [...]); const dirs = list.filter(…'dir'); const candidates = dirs.length ? dirs : list`. `contested`: `paths.set(page.id, [...]); const dirs = list.filter(…'dir'); const candidates = dirs.length ? dirs : list` — same two lines with the map renamed. | Extract `candidatesById(entries, markerShas, folder)` and have both call it. | High |
| PEER-S07-06 | Weak Design | Medium | `src/rowPageGit.ts:51`, `:63` | A **trailing optional `stem = page.id`** behind `fetchImpl` and `random` means a caller that forgets it writes to the *old-form* path for a named page — a stray `on-demand/<id>/counter.json` and row numbers handed out twice. 7 and 8 positional parameters make the mistake easy. | `takeRowNumber(config, token, page, atLeast, fetchImpl = gitFetch, tries = 6, stem = page.id)`; `createRowFile(config, token, page, row, message, stamp, fetchImpl = gitFetch, random = Math.random, stem = page.id)`. Today every production caller passes it (`src/useGitStorage.ts:768`, `:769`); the default is exercised only by `tests/row-files.test.mjs:81`. | Make `stem` (or a `PageRef`) a required leading argument, or pass one options object; drop the `page.id` default. | High |
| PEER-S07-07 | Improvement | Medium | `src/pages/PagesMenuPage.tsx:24-209` | One 185-line component holds 7 `useState`, two large column arrays, an inline IIFE in JSX, and five `async` save handlers written inside JSX props — including the multi-step delete rule (page file, then dashboard blocks, then the layout placement). Business rules live in a page component. | `{(() => { const hide = gitReason \|\| hideReason(...), hidden = isHidden(...); return <button … /> })()}` (108); the delete handler at 195-203 does `store.remove` → `git.removeDashboard` → `saveLayout(removePlacement(...))` with its own `recordJob` text. | Move the delete / edit / convert sequences into `useMenuLayout` / `useOnDemand` actions; split the groups table and the pages table into two components. | High |
| PEER-S07-08 | Improvement | Medium | `src/pageSpeed.ts:1-179` | Five concerns in one 178-line module: storage key + validation schema, pure reducers, median/freeze maths, a pub/sub listener set, and a stateful DOM tracker using rAF, `visibilitychange` and a window-global singleton. The tour logic inside `begin` is the kind of thing that gets broken by an unrelated change. | `const returning = tourBefore && !skip; tourBefore = skip` (146-147) with `const off = skip \|\| returning \|\| hidden() \|\| !validPageKey(key)` (151); module-level `let cachedText`, `let tracker` (69, 176). | Split into `pageSpeedStore.ts` (parse/read/write/reduce) and `pageDrawTracker.ts` (the DOM tracker); keep the listener set with the store. | High |
| PEER-S07-09 | Improvement | Low | `src/pageTabs.ts:15` | A fifth copy of `pageIdPattern` while `onDemand.ts` exports one — and this module already imports from `menuLayout.ts`, so the import is free. | `const pageIdPattern = /^[a-z0-9][a-z0-9-]{0,39}$/` also at `src/dashboardPages.ts:51`, `src/menuLayout.ts:39`, `src/toolValidations.ts:333`, exported at `src/onDemand.ts:295` (and imported from there by `pageFiles.ts:1`, `rowLocks.ts:1`). | Import `pageIdPattern` from `onDemand.ts` in all four copies. | High |
| PEER-S07-10 | Improvement | Low | `src/pageNames.ts:10`, `src/pageTabs.ts:17`, `src/qePage.ts:10` | Three name-normalising functions with three different rules, all comparing "as people read them". A name that clashes as a page name may not clash as a tab name. | `normalPageName`: NFKC + strip zero-width + trim + collapse + `toLocaleLowerCase('en')`. `key`: NFKC + trim + collapse + `toLowerCase()` (no zero-width strip). `normalName`: NFKC + trim + `toLowerCase` + collapse. | One exported `readableKey(name)` used by all three; keep the zero-width strip. | High |
| PEER-S07-11 | Improvement | Low | `src/usePageTabs.tsx:19-22` vs `src/components/PageTabs.tsx:30-31`; `usePageTabs.tsx:13-17` vs `PageTabs.tsx:19-24` | The hook and its component file duplicate the `'@main'` magic key, the `message()` helper and a near-verbatim 5-line header comment — two copies that have already started to differ. | `const mainKey = '@main'` in both files; `const message = (failure: unknown) => failure instanceof Error ? failure.message : String(failure)` in both; the header paragraph differs only in its last sentence. | Export `mainKey` (and a shared `errorText`) from `pageTabs.ts`; keep one header comment and point the other at it. | High |
| PEER-S07-12 | Improvement | Low | see Evidence | **Dead exports** — exported but with no caller outside their own module anywhere in `src`, `tests`, `e2e`, `scripts`. | `pageFiles.ts`: `nameSeparator` (18), `isStem` (61). `pageNames.ts`: `clashText` (18). `pageSettings.ts`: `releaseClassLabel` (74). `pageType.ts`: `querySourceOf` (119). `pageEdits.ts`: `setUnsavedEdit` (10), `unsavedEdits` (15). `pageSpeed.ts`: `validPageDraw` (36), `validGitRead` (41), `writePageSpeed` (78), `notifyPageSpeed` (118). `rowLocks.ts`: `lockFolder` (12), `isExpired` (32), `renewIntervalMs` (52). `pageFilesGit.ts`: `folderFiles` (118). `rowPageGit.ts`: `refOf` (16). (Types exported for their own file's signatures — `ParsedStem`, `FolderEntryLike`, `PageEntry`, `TabHost`, `PageType`, `DrawApi`, `PageRef`, `SettingsGears`, `QePagesEnv`, `EditPhase`, `LockDecision`, `PageDiff`, `PageListing`, `PageSaved` — are not listed as dead; several are only needed because the implementation is public.) | Drop `export` from the ones used internally; delete the rest. | High |
| PEER-S07-13 | Improvement | Low | `src/pageSettings.ts:169` vs `:172` | A branch that can never decide anything: the same condition is applied three lines later for every page. | `if (id === 'counts' && !countedStreams.includes(stream)) return false` inside `if (page === 'release')` (where `stream` is already known truthy), then `if (id === 'counts' && stream && !countedStreams.includes(stream)) return false`. | Delete line 169. | High |
| PEER-S07-14 | Bug | Low | `src/rowFiles.ts:42` + `:64-69` | The marker written into Git names a folder that does not exist for a page kept under its name: `moved` is built from the id while the folder is the stem. A person reading `on-demand/<id>.json` in GitHub is sent to the wrong path. Sequence: convert a page created from this version on (stem `CoNQ--conq`) → `on-demand/conq.json` says `moved: "on-demand/conq/"`, the rows are in `on-demand/CoNQ--conq/`. | `movedMarker = (id) => JSON.stringify({ …, moved: \`${pageFolder(id)}/\`, … })` (42) called as `movedMarker(page.id)` from `convertedFiles` (66) while the files go to `pageJsonPath(stem)`. (The id form is needed for the sha check in `pageFilesGit.ts:26`, so the fix is in the text, not the sha.) | Pass the stem for the `moved` text and keep hashing a canonical id-only marker; or drop `moved` from the marker. Also: the note's hardcoded "since app version 10" (42) is a version string no release updates. | High |
| PEER-S07-15 | Improvement | Low | `src/rowFiles.ts:11-13` vs `:27`; `src/rowPageGit.ts:102` | Comments and parameter names say "stem" where the value is an id, and the other way round — the one distinction this whole area turns on. | Header: "the paths below take the stem (an id is the stem of the old form)"; but `rowPageQueue = (id: string) => \`${pageFolder(id)}/\`` is called with the page id everywhere (`src/useGitStorage.ts:747`, `:840`, `src/useOnDemand.ts:167`) so the queue key is deliberately *not* the page's folder. `commitPageChange` does `const { stem: id } = refOf(ref)` and then calls `pageJsonPath(id)` — the variable named `id` holds a stem. | Name the queue helper `rowPageQueueKey(id)` and say in one line why it is id-based; rename the destructured `id` to `stem`. | High |
| PEER-S07-16 | Weak Design | Low | `src/components/SectionTabs.tsx:11` + `src/usePageTabs.tsx:62` | The shared section-tabs component types its identity prop as *settings* keys, so an added page's tabs have to invent a fake settings key that is then never used. | `page: SettingsTab \| SubSectionsKey`; called as `<SectionTabs page="pages:page-tabs" remember={false} …>` — with `remember={false}` the key is dead, yet it must still type-check as a settings tab. | Make the prop `rememberAs?: SettingsTab \| SubSectionsKey` and drop the separate `remember` boolean (a boolean whose meaning is not obvious at the call site). | High |
| PEER-S07-17 | Improvement | Low | `src/qePage.ts:1-45`, `src/useQeSource.ts`, `src/components/QePageFields.tsx`, `src/components/QePick.tsx` | **"QE" is never expanded anywhere in the code**, so a newcomer cannot learn from the code alone what these four modules are about (it is the Quality Engineer assigned to a release; the expansion exists only in `docs/REQUIREMENTS-SPECIFICATION.md:711` about Windchill approver roles and in `README.md`). | `qePage.ts:4-8` "the QE of a release comes from an On-Demand Table page … the column with the QE"; `QePick.tsx:2` "the QE of one release in a bulk Create Features pop-up"; no file in the slice writes the words behind the letters. | One sentence at the top of `qePage.ts` expanding QE, and a reference to the bulk-Epic setup. | High |
| PEER-S07-18 | Improvement | Low | `src/components/QePick.tsx:3`, `:18-19` | A file named after one picker holds a second, unrelated one (Release Classification) and reuses the first one's CSS class for it, so a style change to `qe-pick` silently moves the other. | `export function ClassPick(…) { return <span className="qe-pick"> … }` in `QePick.tsx`. | Split into `QePick.tsx` / `ClassPick.tsx` (or rename the file `ReleasePickers.tsx`) and give `ClassPick` its own class. | High |
| PEER-S07-19 | Improvement | Low | `src/components/GapsPanel.tsx:12-14` | Three copy-paste `<details>` blocks differing only in list and wording, each with the magic cap `60` and no named constant; the component also carries no requirement reference while every neighbour does. | `gaps.storiesWithoutTask.slice(0, 60)`, `gaps.tasksWithoutMonth.slice(0, 60)`, `gaps.tasksWithoutFeature.slice(0, 60)`; header comment is "Lists what the page did not pick up for the month and why" with no ID. | One `GapList` sub-component taking `{ count, title, info, items, render }` and a `maxShown = 60` constant; add the requirement ID. | High |
| PEER-S07-20 | Weak Design | Low | `src/usePageTabs.tsx:32` | The remembered tab is read **once** at mount, so the hook silently depends on every caller giving the host component a `key` per page id — an unwritten contract. Drop the `key` and the previous page's tab choice is carried over. | `const [chosen, setChosen] = useState(() => page ? readChosen(page.id) : mainKey)`; correct today only because of `key={onDemandPage.id}` at `src/App.tsx:967`, `:969`, `:970` and `key={tab.id}` in `PageTabs.tsx:44-46`. | Re-seed on `page.id` change (or derive `chosen` from `page.id` with a `useMemo` + stored map) and say so in the hook's comment. | High |
| PEER-S07-21 | Improvement | Low | `src/pageSettings.ts:157`, `:161` | A pass-through alias and a hardcoded parallel list: `countedStreams` adds nothing over `countStreams`, and `bulkStreams` repeats a stream list that `releaseSource.ts` owns for the counted ones. | `export const countedStreams: readonly string[] = countStreams`; `export const bulkStreams: readonly string[] = ['DP', 'IOCC', 'Content']`. | Use `countStreams` directly; move `bulkStreams` next to the other stream lists in `releaseSource.ts`. | High |
| PEER-S07-22 | Improvement | Low | `src/pageEdits.ts:1-25`, `src/pageLayout.ts:1-7` | Two names that actively mislead inside this slice: `pageEdits` is a process-wide mutable registry of unsaved edits (`Map` + listener set at module scope, nothing page-scoped), and `pageLayout` is the frame's CSS margins while `menuLayout.MenuLayout` is what the rest of the code calls the page layout. | `const edits = new Map<string, string>(); const listeners = new Set<() => void>(); let version = 0` (6-8) with the comment "what the page in use holds that is not saved to Git yet"; `pageLayoutKey = 'demand-planning-page-layout-v1'` (7) beside `src/pages/PagesMenuPage.tsx:27` `const layout = menu.layout`. | Rename to `unsavedEdits.ts` and `frameMargins.ts` (see §2). | High |

Counts — by severity: Medium 8, Low 14, High 0, Critical 0 (22 total).
By category: Weak Design 7, Improvement 14, Bug 1, Open Item 0, Future Item 0.

## 4. Re-checked backlog and known issues

- `docs/CODE-REVIEW-BACKLOG.md` — all 13 entries (CR-P1-01…08, CR-PB-01…13 rows read) concern Time Writing locks,
  the Azure work-item editor, snapshot upload, SharePoint, Feature closure, CI promotion and Pulse Check dates.
  **None touches this slice**; nothing to confirm or reopen here.
- `docs/KNOWN-ISSUES.md` LIM-115, LIM-116 (page file names, OND-120…123/127) — still accurate against the code:
  `updateMarkerPath` is written once (`pageFilesGit.ts:44-49`), the id-only form is kept for old pages
  (`pageFilesGit.ts:77`, `:142` guard on `parseStem(stem)?.named`), and "Delete older copy…" exists
  (`removeOlderCopies`, `pageFilesGit.ts:215`). LIM-116's "two copies no longer cleaned up by hand" matches.
- LIM-27 (row files and locks, OND-31…38) — matches `rowLocks.ts:11-18` (`lockBranch` / `lockFolder`) and
  `useRowLocks.ts`.
- LIM-398 (tabs dropped by an older app) — matches `pageTabs.ts:105-118` (`orphanTabs` / `restoreTabs`) and the
  "Put the tabs back" notice at `usePageTabs.tsx:59-61`. Still open, as documented.
- LIM-425, LIM-429 (page draw times kept without a switch; median of 1-5) — match `pageSpeed.ts:22`
  (`keptPageMeasurements = 5`, `maxPageKeys = 200`) and `medianMs` (104). No opt-out exists in the code, as stated.

## 5. Not covered

- I did not run `pnpm test`, `npx tsc -b` or `pnpm lint`: every finding above is structural or evidenced by the
  source text, and none needed a run to prove. PEER-S07-02's *consequence* (whether saving an insight with an
  unmatched group rewrites the stored thresholds) is **not verified** — it would need reading
  `insightThresholds.ts` `mergeThresholdGroups` / `thresholdSave`, which are outside this slice.
- Whether `components/GapsPanel.tsx` and the four `Qe*` modules belong to the "page framework" slice at all is a
  slice-composition question for the lead, not a code finding; I judged them on their own terms.
- Rendered appearance (the three tab components' look, the ⚙ colours of SET-54) was not checked in a browser;
  the UI-STANDARDS comparison in PEER-S07-03 is from the markup and the document text only.
