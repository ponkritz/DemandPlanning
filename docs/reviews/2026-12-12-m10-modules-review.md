# Independent review of the four M10-001 modules — 2026-12-12

Repository state reviewed: `main` at `37f4e798` (v18.12.2). This review answers finding **M10-001** of the whole-code-base
review ([2026-12-12-independent-review.md](2026-12-12-independent-review.md) §14): four modules added after the reviewed
commit `92d34d4` were over 400 lines and had never been reviewed. Only their size had been checked.

## 1. Scope and method

**Slice M10.** It has four files and 2,304 lines. All of them were read in full by every role in scope:

| File | Lines | DEV | TST | PEER | CR | UX | DEF |
|---|---|---|---|---|---|---|---|
| `src/piReviewStore.ts` | 724 | full | full | full | full | — | full |
| `src/records.ts` | 630 | full | full | full | full | — | full |
| `src/pages/PiReviewTestingPage.tsx` | 531 | full | full | full | full | full | full |
| `src/recordFields.ts` | 419 | full | full | full | full | — | full |

- **Roles.** All six reviewer roles of [README.md](README.md) ran: Developer (DEV), Tester (TST), Peer (PEER), Code (CR),
  UI/UX (UX) and Design Defaults (DEF). UI/UX read only the page, as the README says.
- **Planning.** The lead's planning step was skipped because the slice is one reviewer-sized unit.
- **Read for context, not in full.** The reviewers also read parts of these files to trace callers, copies and the
  documents:
  - `gitSaveQueue.ts`, `useGitMeetings.ts`, `piReview.ts`, `piReviewWriter.ts`, `piReviewTesting.ts`, `usePiMeeting.ts`
  - `PiMeetingDeck.tsx`, `MyPiReviewPage.tsx`, `azureRead.ts`, `azureDevOps.ts:780-813`, `App.tsx:395-411`
  - `backgroundJobs.ts`, `piMeetingText.ts`, `access.ts`
  - `UI-STANDARDS.md`, `KNOWN-ISSUES.md` (LIM-445, LIM-461…466, LIM-540…548), and the DSC, PRT, RSK, AII, REC, RCF
    requirement rows
- **Tests run.** Only the Tester ran tests.
  - 9 test files of the slice: 114 of 114 pass.
  - All of `tests/*.test.mjs` with coverage limited to the slice: 1,702 pass and 2 fail. Both failures are the
    TC-PERF-02 Preact version pin. They come from borrowed `node_modules` and are outside the slice.
- **Coverage.**
  - `piReviewStore.ts`: 91.4 % of lines, 83.1 % of branches.
  - `records.ts`: 100 % of lines, 96.6 % of branches.
  - `recordFields.ts`: 100 % of lines, 89.9 % of branches.
  - The page is loaded by no unit test. It is covered only by a source regex and 2 E2E scenarios.
- **Not run.** E2E, `tsc` and lint were not run. No finding was reproduced in a browser or against Azure DevOps.
  Findings marked "traced" were followed through the code by reading, not executed. That includes both Critical
  findings.
- **Lead's merge.**
  - Every cited location was opened in the checkout. The key lines of each merged row were read (see §6).
  - 108 role findings were merged into **89** (M10-002 … M10-090). One finding (CR-07) was dropped as contradicted by the
    code.
  - Rows are ranked by severity, then confidence, then category.

## 2. Summary

| Category | Critical | High | Medium | Low | Total |
|---|---|---|---|---|---|
| Bug | 2 | 0 | 13 | 10 | 25 |
| Open Item | 0 | 3 | 4 | 7 | 14 |
| Future Item | 0 | 0 | 0 | 0 | 0 |
| Improvement | 0 | 0 | 1 | 16 | 17 |
| Weak Design | 0 | 0 | 13 | 20 | 33 |
| **Total** | **2** | **3** | **31** | **53** | **89** |

**Role counts:** DEV 18, TST 21, PEER 23, CR 12, UX 22, DEF 12, for 108 in all. 18 rows absorbed a duplicate and 1 was
dropped.

**Severity decisions made in the merge (the "Was" column):**
- **M10-002, false permanent removal markers: High → Critical.** The check commits a removal marker to the shared Git
  store for a review that still exists. `pickEntry` lets a marker win forever (`piReviewStore.ts:189`), so no later
  check can undo it. That is a wrong write to shared storage, which the README rates Critical. The review itself stays
  in Azure DevOps, but the PI Review pages and the Meeting take the store as the answer.
- **M10-003, draft typed before the PI file is loaded: UX Critical, DEF Medium → Critical.**
  - The merge in `saveNotes` treats every value the draft did not type as removed by the person saving
    (`piReviewTesting.ts:213-221`). Other people's Actions, focus areas and action-list items are deleted from the
    shared file, and nothing warns.
  - Severity follows impact, not likelihood. The trigger is also ordinary: a slow Git read, or connecting Git while the
    page is open. Only Git history keeps the old content.
  - DEF's lower rating weighed how often it happens. That is reflected in the confidence (Medium, traced and not run),
    not in the severity.
- **Merged rows where roles gave different severities take the highest.**
  - M10-010: CR Low.
  - M10-012: CR and DEV Low, TST Medium.
  - M10-013: DEF Low.
  - M10-022: DEF and DEV Low.
  - M10-034: DEV Low.
- **Category disagreements** are shown in the row (M10-009, -011, -012, -013, -022).

**Top 10 to act on first:**

| # | ID | Severity | Why first |
|---|---|---|---|
| 1 | M10-002 | Critical | False removal markers can never be undone, and reviews vanish from the store-backed pages |
| 2 | M10-003 | Critical | A save of PI Review Testing notes can erase other people's work in the shared file |
| 3 | M10-004 | High | The two guards that stop false markers have no test |
| 4 | M10-005 | High | The weekly check that writes to Git at every app start has no test |
| 5 | M10-009 | Medium | An unusable `checked.json` makes every user re-read every Discussion at every app start |
| 6 | M10-008 | Medium | A Feature is recorded "checked" although its reviews were not stored |
| 7 | M10-007 | Medium | Reviews in an unusable person file go silently missing |
| 8 | M10-010 | Medium | A Number field turns "1,5" into 15 without a word |
| 9 | M10-012 | Medium | The PRT-12 "right checked again" check does nothing |
| 10 | M10-011 | Medium | The whole meeting deck is rebuilt on every render and job tick |

## 3. The three CLAUDE.md constraints in this slice

**(a) "PATs stay in browser / desktop local storage; never in Git, backups or SharePoint. One PAT per server."**
- **Holds.**
  - `env.pat` is only tested for being non-empty (`piReviewStore.ts:440`). It never reaches state, files, commit
    messages or errors.
  - The Git token is not part of the page's file key (`PiReviewTestingPage.tsx:180-182`).
  - The PI review store refuses text that looks like a secret (`piReviewStore.ts:114`).
- **Gap.** The strict read of the records files refuses e-mail addresses but not secrets (`records.ts:215`,
  `recordFields.ts:192`). A token pasted into a hand-edited file would be read, shown and carried forward by every merged
  save (M10-084). `secretIn` runs only on drafts (`records.ts:451`).
- **Not verified.** Whether Git error texts can contain the token.

**(b) "Writes go to dev.azure.com only; on-premises servers are read-only."**
- **Holds.** None of the four files writes to Azure DevOps.
  - The check only reads Discussions through the injected `read` (`piReviewStore.ts:511`).
  - The page's reads are GETs.
  - Create Feature goes through `useRecordFeatures` and the guard in `azureClient.ts`. Those are outside the slice and
    were not traced end to end.
- **Weak proof.** The test named "never writes Azure DevOps" has no Azure DevOps fake, so it cannot fail (M10-069).

**(c) "The desktop updater downloads only from the fixed desktop-latest release and verifies SHA-256."**
- Not applicable. No code in this slice touches the updater.

## 4. Findings

Format of [README.md](README.md). **Found by** lists every role ID that reported the item. **Was** gives the roles'
severities when the merge changed or settled them. Line numbers are at `37f4e798`.

| ID | Found by | Category | Severity | Was | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|---|---|
| M10-002 | DEV-01 (tests: see M10-004) | Bug | Critical | High | src/piReviewStore.ts:261-264, 518-520, 532-540, 189 | **A check can write a false, permanent removal marker.** A Feature whose loaded `commentCount` is still 0 is planned `'empty'` and never read. Its Discussion is then taken as empty, so every stored review of it becomes a marker. `pickEntry` lets a marker win forever, and pages then show the Feature as not reviewed. LIM-462 does not describe this permanent effect. | `planStep`: `commentCount === 0 ? 'empty' : 'read'`; `comments.get(item.id) ?? { comments: [], capped: false }`; `if (isMarker(theirs)) return theirs`. Sequence: Feature fetched with 0 comments and no check record → first review posted in My PI Review, `saveAfterPost` stores it → a check (weekly backfill still running, Check now, or the Meeting) on the same loaded items → marker committed. A later check reads the comment, but `pickEntry(marker, entry)` keeps the marker. The lead's grep found no code that updates a loaded `commentCount` after a post. | Write markers only for Features actually read (`comments.has(item.id)`). Let an entry read from Azure DevOps that is newer than a marker's `removedAt` win. Add an L1 test for the sequence. | High (traced, not run) |
| M10-003 | UX-01, DEF-01 | Bug | Critical | UX Critical / DEF Medium | src/pages/PiReviewTestingPage.tsx:194-198, 204-206; src/piReviewTesting.ts:213-221 | **A draft typed before the PI's file is loaded starts from empty notes.** Once the file loads, Save to Git is enabled. Saving then removes everything in the shared file that the person did not type: other Actions, the focus areas, every action-list item and the arrangement. This contradicts LIM-543's "the merge keeps both people's changes". | `base = current_?.base ?? emptyNotes(label)`; `change = (next) => setDraft(next(notes))`. At save, `from = base` is the loaded file. `mergeNotes` takes `mine` wherever it differs from that base, so untyped Actions become empty, and drops `theirs.items` that are in the base and not in mine. Sequence: Git not connected (or slow read) → open the meeting and type an Action → the file loads → draft dirty, Save enabled → save. | Disable the editors with "Reading the file of this PI…" until `current_.loaded`. Or keep the draft's own base and merge against it. Or rebase the draft on load. Add a test. | Medium (traced, not run) |
| M10-004 | TST-01 (relates to M10-002, M10-033) | Open Item | High | — | src/piReviewStore.ts:518, 532-541, 511 | **The two guards that stop a check writing removal markers have no test, though markers are permanent.** No `runCheck` test uses `capped: true`. `onError` never runs, so a failed Discussion read is untested. | `checkedItems = batch.filter((item) => item.commentCount === 0 \|\| comments.has(item.id))`; `if (!discussion.capped) {…}`; lcov FNDA:0 for `onError`. | Test a capped read: 0 markers and 3 reviews kept. Test a read that throws: no marker, no record, `failed === 1`, and the text "1 Discussion could not be read". | High |
| M10-005 | TST-02 | Open Item | High | — | src/piReviewStore.ts:678-691, 504-505, 545 | **`startWeeklyCheck` (DSC-10), which writes to Git at app start, has no test.** Every E2E seeds `lastCheck` = now to keep it from running. The empty weekly batch path never runs. TC-DSC-10 (TEST-PLAN.md:4500) cites only `weeklyDue` and `weeklyFeatures`. | Lines 679-691 and 505 not run. | Add unit tests with a fake `run`: due → runs and writes `lastCheck`; not due, sample, View as or `writeBlock` → false; nothing changed → one commit with `lastCheck`. Add one E2E with `lastCheck` 8 days ago. | High |
| M10-006 | TST-03 | Open Item | High | — | src/piReviewStore.ts:633-640, 649-651 | **`saveAfterPost` paths are untested:** folder read failed, more than 1,000 files (DSC-06), the `readBack` path used by `piReviewWriter.ts:93`, and text without a heading. The test named "as read back" seeds through `setDiscussion` and never calls `readBack`. | Blocks 633, 634, 636, 640, 650 and 651 not run. | Add a test for each: the list rejects; 1,001 files; `readBack` sets the author; no heading → nothing written. | High |
| M10-007 | DEV-02 (tests: TST-04) | Bug | Medium | — | src/piReviewStore.ts:393-398 | **`storedFor` treats the store as covering a Feature even when a person file is unusable,** provided one usable file has a review of it. Reviews in the unusable file are silently missing. The comment at 390-392 says such Features are read from Azure DevOps. | `if (!list && (state.unusable > 0 \|\| …)) return undefined` applies only when `!list`. | Return `undefined` whenever `state.unusable > 0`. | High |
| M10-008 | DEV-03 | Bug | Medium | — | src/piReviewStore.ts:542, 554-560, 564-569 | **The check record marks a Feature "checked" when its reviews were not written** (target file unparsable or over its limits). The Feature is not checked again until it changes in Azure DevOps. | `result.notStored.push(...); continue` runs after `records[id]` was set at 542, and the record is merged at 568-569. | Leave such Features out of `records`. | High |
| M10-009 | DEV-04, DEF-03 | Bug | Medium | DEV Bug / DEF Weak Design | src/piReviewStore.ts:272, 490, 546, 564, 678-690; src/App.tsx:405-411 | **An unusable `checked.json` means `lastCheck` is never written.** Every app start of every user with Git write access then re-reads every Discussion of every shown PI, on that user's PAT and rate limit, until someone repairs the file. The only sign is a sentence in Background jobs. | `recordUsable = !recordState.problem`; `if (recordUsable) { … written[checkedPath] … }`; `weeklyDue(null)` is true; `startWeeklyCheck` runs when `status === 'ready'` even with a problem. | Don't start the weekly check while the record is unusable, and show the reason. Or keep a per-browser "last attempt" date. Add this to LIM-463. | High |
| M10-010 | DEV-05, DEF-02, CR-11 | Bug | Medium | CR Low | src/recordFields.ts:211-214 | **A Number field drops every comma and accepts other number syntaxes, silently.** A decimal comma "1,5" becomes 15. "0x1F" becomes 31, "1e3" becomes 1000 and "0b11" becomes 3. RCF-04 states no separator rule. | `Number(text.replace(/,/g, ''))`, then only `Number.isFinite` and range checks. | Accept only a decimal pattern (a comma only as a thousands group) and refuse anything else with a reason, or document the rule. | High |
| M10-011 | CR-01, DEV-08, UX-07 | Bug | Medium | CR Bug / DEV Improvement / UX Weak Design | src/pages/PiReviewTestingPage.tsx:119, 226, 317-325 | **While the deck is open, every re-render rebuilds the whole meeting** (`buildMeetingHtml`, `DOMParser`, `deckModel`). This happens on every keystroke and every Background-jobs update, which defeats `useDeferredValue`. | `const lists = {…}` is a new object on every render and is a dependency of `arranged` (317) and `model` (325). The page subscribes to the whole job list (119). `backgroundJobs.ts:18` emits on every `update`. | Memoise `lists`. Subscribe to the running state of the page's own jobs only. | High (identity certain; lag not measured) |
| M10-012 | CR-05, DEV-07, TST-07 | Bug | Medium | CR Low Weak Design / DEV Low / TST Medium | src/pages/PiReviewTestingPage.tsx:200, 204-212 | **The "PRT-12: the right is checked again before the write" check is a no-op.** The job re-tests the same captured `saveBlock`, which line 205 has already tested, so it can never throw. A right lost between the click and the write is not seen, and no test notices. | `if (!target \|\| saveBlock \|\| …) return` … in the job: `if (saveBlock) throw new Error(saveBlock)`. | Re-read the right inside the job (ref or getter) and test a right changed after the click. Otherwise correct the comment and the PRT-12 claim. | High |
| M10-013 | UX-02, DEF-07 | Bug | Medium | UX Medium Bug / DEF Low Weak Design | src/pages/PiReviewTestingPage.tsx:239, 308, 416, 426-427 | **The deck's default mode, Review, is "look only"** (button title, PRT-15), but the Action, focus and action-list editors and Save to Git all work in Review. That includes people without `pireview.conduct`, who can never save. The shared `MeetingDeck` shows Save only in Conduct. | `useState<Mode>('review')`; `{key && <ActionEditor …/>}` has no `conducting` check; `{saveButton}` sits outside `{conducting && …}`. | Show the editors and Save only in Conduct, for people who can save. Or drop "look only" from the title, PRT-15 and the help. | High |
| M10-014 | UX-03 | Bug | Medium | — | src/pages/PiReviewTestingPage.tsx:234-237, 245 | **The PI picker has no empty option.** With overlapping PIs, `pi === ''` while the select shows the first PI, which then cannot be picked. The page says "No PI to show — Load the Time Writing data…" although the data is loaded, and `fallback.note` is never shown. | Only `{!options.length && <option value="">No PI</option>}`. Compare `PiReviewPage.tsx:234, 277`. | Add a "Choose a PI…" option and show `fallback.note`. When options exist, the empty state should say "Choose a PI." | High |
| M10-015 | UX-06 | Bug | Medium | — | src/pages/PiReviewTestingPage.tsx:194-196, 246-248, 261-268 | **The overview has no loading state (§8).** It shows "No action written yet." while the file loads, with no Git and with sample data, exactly as for a saved empty file. | `notes = base = emptyNotes(label)` whenever `current_` is null. | Show "Reading the file of this PI from Git…" (role=status) until loaded, and a muted line naming why nothing is read. | High |
| M10-016 | UX-10 | Bug | Medium | — | src/pages/PiReviewTestingPage.tsx:200, 212; src/piReviewTesting.ts:242-243 | **Save to Git is enabled when the display name is unknown.** The job then fails with "Not saved: your display name is not known". The records pages block this up front (`records.ts:612`). | `notesSaveBlock` has no name check. | Add the records' name check, with the same wording, to `notesSaveBlock`. | High |
| M10-017 | TST-04 (relates to M10-007) | Open Item | Medium | — | src/piReviewStore.ts:331, 337, 342-344, 395-397 | **The rules that send a Feature back to Azure DevOps are untested:** `tooMany`, an unreadable blob, `git.list` failing, and `storedFor` → `undefined` when `unusable > 0`. The test at 291-293 asserts `unusable === 1` but never calls `storedFor`. | Lines 343-344 and blocks 331, 337 and 395 not run. | Add a test for each, with assertions on `storedFor` and the status. | High |
| M10-018 | TST-05 | Open Item | Medium | — | src/piReviewStore.ts:489, 546, 560, 564-569, 584-586, 609 | **The check's failure paths are untested:** `git.commit` rejects; the `checked.json` read throws; the record is unusable at the start or at commit; a merge passes the limits; `lastCheck` without `by`. | Lines 585-586 and blocks 489, 546, 547, 560, 567, 568 and 609 not run. | One `runCheck` test per path. Assert stopped, the text, the writes and `checkProgress() === null`. | High |
| M10-019 | TST-06 | Open Item | Medium | — | src/piReviewStore.ts:701-724 | **`meetingStore` (DSC-13) has no unit test.** Only its happy path runs, through the pi-meeting E2E. The blocked path, a stopped or throwing check, the synthetic `discussionOf` entry and `covers` are untested. | Lines 702-724 not run. | Add unit tests with `fakeGitHub` for each. | High |
| M10-020 | TST-10 | Open Item | Medium | — | src/pages/PiReviewTestingPage.tsx:77-110, 158, 171, 229-256, 456-478 | **Much of the page has no automated test:** a deck built for another PI, PRT-09 Keep editing / Discard, the scoped deck, the "file cannot be used" notice, `risksReader` and `hiddenRiskFields`, and `KindTable` with rows. The page is never imported by a test. | Only a regex test (`pi-review-testing.test.mjs:236-239`) and 2 E2E scenarios. | Move `risksReader`, `hiddenRiskFields` and `kindList` to a pure module and unit-test them (see M10-022). Add E2E steps for these cases. | High |
| M10-021 | CR-04 | Improvement | Medium | — | src/piReviewStore.ts:496-497, 532-541, 307 | **Every check loads every PI folder ever stored, so memory grows with history.** The marker search is items × folders × files × reviews. `combineFiles` copies a Feature's array on every push. | `for (const folder of folderNames) await loadFolder(git, folder)`; nested loops; `out.set(id, [...(out.get(id) ?? []), entry])`. | Build one `featureId → entries` index per check, load only the folders needed, and use `push`. | High |
| M10-022 | PEER-01, DEF-06, DEV-18 | Weak Design | Medium | PEER Medium / DEF Low / DEV Low Bug | src/pages/PiReviewTestingPage.tsx:65-100 (copy of src/usePiMeeting.ts:29-38, 108-136) | **The Risks-slide reader is a verbatim copy of the meeting hook's reader.** The risk-slide rules (PIR-204, REC-07, RCF-13, REC-16) must be changed twice, and nothing checks the copies stay equal. The comment calls it "the meeting hook's own read". **The copy fails open:** when `records-setup.json` cannot be read, risk fields set as hidden are shown, against REC-07. The outer catch also turns any programming error into "the risks file cannot be used". | `hiddenRiskFields`: `} catch { return [] }`; outer `} catch { return { … failed('the risks file cannot be used') } }`. | Move `hiddenRiskFields` and `risksReader` to one shared module (e.g. `src/piMeetingRisks.ts`) used by both. Fail closed (fields hidden, with a note) and report the real error. | High |
| M10-023 | PEER-02, UX-08 | Weak Design | Medium | — | src/pages/PiReviewTestingPage.tsx:271-301, 307-431 | **The deck viewer is a hand-built copy of `MeetingDeck`, the §4b building block.** `shownOf`, `frameStyle` and `SlideFrame` are copied verbatim, and `DeckView` repeats the keyboard navigation, Arrange slides, stage and nav bar. The copies already differ: Save in Review, no unsaved-changes question, no refocus, no PIR-182 comment, and `Unit[]` vs `(Unit \| undefined)[]`. | Lines 276-301 against `PiMeetingDeck.tsx:22-49`; nav and arrange against `PiMeetingDeck.tsx:100-170`. | Extend `MeetingDeck` (extra slides, an editor under the slide, its own save) and use it here, or name the exception in §4b. At minimum share `shownOf`, `SlideFrame` and `ArrangeSlidesList`. | High |
| M10-024 | PEER-03 | Weak Design | Medium | — | src/records.ts:167-623 | **`build()` is one 457-line closure returning 47 members** (line 622 alone is 582 characters), and `AnyRecords` is its `ReturnType` (626). Nothing in it can be read, tested or imported alone. | It holds the file model, strict read, serialise, merge, drafts and edits, field setup, rights, list and order, Insights, Create Feature, counts, suggestions and block texts. | Split it by concern (see §5) with an explicit `AnyRecords` interface. | High |
| M10-025 | PEER-04 | Weak Design | Medium | — | src/piReviewStore.ts:1-724, 285-289 | **The module mixes six concerns around shared mutable module state:** file rules, merges, check record, in-memory store with React hook, check run, and save after post. `mergeStoreText`, loaded by the save queue (`useGitMeetings.ts:41`), pulls in the hook, check and save code. | `let scope`, `folders`, `checked`, `progressNow`, `version` are read and assigned directly at 498, 534, 579, 588, 704, 709 and 720. | Split it as in §5. Wrap state changes behind `setProgress()` and `readyFiles()`. | High |
| M10-026 | PEER-05 | Weak Design | Medium | — | src/piReviewStore.ts:485-596 | **`runCheck` is 112 lines nested six levels deep.** It counts by mutating outer variables inside the `git.commit` callback, which is re-run on retry. It has a hidden special case: a weekly check with nothing to do runs one empty batch only to set `lastCheck`. The "last batch" test is written twice, and the folder regex repeats line 373. | `for (… index < batches.length \|\| (index === 0 && weekly) …)` (504); `written = {}; counted = …` (550); 544, 582; 575 vs 373. | Extract `entriesOfBatch`, `markersFor` and a pure `commitFiles` returning `{written, counted}`. Make the weekly no-op explicit. | High |
| M10-027 | PEER-06 | Weak Design | Medium | — | src/pages/PiReviewTestingPage.tsx:112-258 | **A 147-line component handles unrelated jobs:** PI choice, meeting build, notes read/draft/save, two records stores, the discard modal and the deck. 13 lines are over 300 characters, and there is a five-step nested ternary (138-139). | One-liners at 131, 132, 163, 200, 212 and 250-252. | Extract `usePiTestingNotes` (178-219) and `usePiTestingDeck` (141-176). Move `DeckView` and the editors to their own files (§5). | High |
| M10-028 | PEER-07 | Weak Design | Medium | — | src/records.ts:75, 95, 122, 140, 143-152, 624; src/recordFields.ts:14, 42, 54, 56, 59, 231, 237-247 | **The same record rules are written twice, in two modules that import each other, with limits repeated as literals.** | `folded` = `adaptiveSuggestions`; `recordTitleKey` = `foldKey`; `line` exists twice; `isRecordName` = `isName` (literal 256); `builtInLimit` repeats `maxRecord*`; `FieldMode` is declared twice; `typeValue` (empty→undefined) differs from `typedValue` (empty→''). | Keep one copy in `recordFields.ts` and re-export it. Use one source for the limits. Delete the second `FieldMode` and rename `typeValue`. | High |
| M10-029 | UX-04 | Weak Design | Medium | — | src/pages/PiReviewTestingPage.tsx:251, 369, 420 | **Close, × and Escape shut the editing deck at once, with unsaved changes (§4, §4b).** Leaving the page also drops the draft. `MeetingDeck` asks first (`PiMeetingDeck.tsx:79, 190-195`). LIM-543 records the behaviour but not the deviation from §4b. | `onClose={() => setDeck(null)}`, with no `dirty` check. | Ask Keep editing / Discard on close when dirty, and add a leave guard. | High |
| M10-030 | UX-05 | Weak Design | Medium | — | src/pages/PiReviewTestingPage.tsx:200, 219, 231-232, 242 | **Until something is typed, the disabled Save says only "Nothing changed yet".** The real block (View as, sample, no Git, read-only token, no conduct right, unusable file) shows only after typing. The editors are enabled for people who can never save (§3, CON-102). | `saveWhy = !dirty ? 'Nothing changed yet' : saveBlock \|\| problem`; `blockedNote = dirty && (…)`. | Show `saveBlock` through `WriteBlocked` whenever it is set. Make the editors read-only for the permanent reasons. | High |
| M10-031 | TST-08 | Weak Design | Medium | — | e2e/pi-review-testing.e2e.mjs:266-283 | **TC-PRT-02 passes in either branch.** Which branch runs depends on today's date against the sample PIs, so the PRT-12 sample refusal may never run in CI. | `if (!(await opener.isEnabled())) { assert.match(…) } else { … }`. | Pin the sample PI so the else branch always runs, and test the disabled reason separately. | High |
| M10-032 | TST-11 (relates to M10-067) | Weak Design | Medium | — | tests/pi-review-store.test.mjs:366-375 | **The TC-DSC-14 "loaded on demand" test cannot see `.ts` imports and scans a fixed list.** `piReviewReminder.ts:10` and `piReviewMove.ts:7` import the store statically with `.ts`. The effect on the main chunk is not verified. | The regex needs `'` right after `piReviewStore`. | Check the built chunks instead, or allow `(?:\.ts)?` and scan everything reachable from the shell. | High |
| M10-033 | DEV-06 (tests: M10-004) | Bug | Medium | — | src/piReviewStore.ts:497, 534-540 | **Markers for deleted comments are computed only from cached `'ready'` folder states, which may be stale.** Folders in error or over 1,000 files, unusable files, and entries stored by others after the load get no marker, yet the record is advanced. | `await loadFolder(git, folder)` (cached); `if (state.status !== 'ready') continue`. | Load with `fresh: true`. Don't record a Feature as checked while a relevant folder or file is unusable. | Medium |
| M10-034 | CR-03, DEV-16 | Bug | Medium | DEV Low | src/piReviewStore.ts:174 vs 104; 549-571 | **The writer caps a Feature title at 300 code points; the strict read caps at 300 UTF-16 units.** An emoji-heavy title can be written longer than the read accepts. `runCheck` commits without a strict read-back, and a rejected file makes all of that person's reviews for the PI unusable. DEV notes Azure DevOps titles are limited to 255. | `Array.from(maskEmails(feature.title)).slice(0, maxFeatureTitle)` vs `entry.featureTitle.length > maxFeatureTitle`. | Cap by UTF-16 units without cutting a surrogate pair. Run `parsePersonFile` on each file before adding it to `written`. | Medium (by reading only) |
| M10-035 | UX-09 | Bug | Medium | — | src/pages/PiReviewTestingPage.tsx:363-366, 396-397 | **Keyboard focus is lost when ↑/↓ moves an item to the top or bottom.** The pressed button becomes disabled and focus falls to `body`. `MeetingDeck` refocuses (`PiMeetingDeck.tsx:121-122, 157-158`). | `disabled={index <= 1} onClick={…moveSection(…)}`, with no refocus. | Move focus to the other arrow, as `MeetingDeck` does. | Medium (not run) |
| M10-036 | CR-02 | Weak Design | Medium | — | src/pages/PiReviewTestingPage.tsx:276-281, 289 | **Slides are put with `innerHTML` into an open shadow root,** where event-handler attributes would run with the app's rights (localStorage holds the PAT and Git token). The input mixes Azure DevOps data, the shared notes file and the team .pptx template. Safety rests entirely on escaping outside the slice. | `root.innerHTML = \`<style>…</style><div class="stage">${html}</div>\``. Text goes through `escapeHtml(scrub())`. Values derived from the template were **not verified**. | Strip `on*`, `<script>`, `<iframe>` and `javascript:` before insertion, or render in a sandboxed iframe. Add a test with `<img src=x onerror=…>` in a title, a note and a template text. | Medium |
| M10-037 | TST-09 | Weak Design | Medium | — | e2e/pi-review-testing.e2e.mjs:143-146, 242-245 | **The PRT-21 write check filters to two path prefixes, so wrong writes elsewhere pass.** TC-PRT-01 seeds no `checked.json`, so the weekly check presumably runs alongside it. | `written.filter(… 'pi-review/meetings/' \|\| … 'pi-review-testing/')`. | Assert every write. Seed `checked.json` with `lastCheck` = now. | Medium (inferred from App.tsx:406; E2E not run) |
| M10-038 | DEV-10 | Bug | Low | — | src/recordFields.ts:111 | **Pasting dropdown values drops any table row whose first cell is "No", "Nr" or "#"**, taking it for a number header. A Yes/No list loses "No". | `/^(?:no\.?\|nr\.?\|#)$/i.test(row.cells[0])` → `[]`. | Treat it as a header only on the first row or before a separator row. | High |
| M10-039 | DEV-11 | Bug | Low | — | src/recordFields.ts:338-346 | **Adaptive dropdown renames chain:** A→B and B→C in one save turn A's entries into C. | The renames are applied in sequential passes over `list`. | Do one pass from the original values. | High |
| M10-040 | DEV-12 | Bug | Low | — | src/records.ts:175, 313, 473 | **"File is full … remove … then save again" is wrong advice.** Removals leave markers that still count, so removing frees nothing (LIM-445). | `entriesOf(file).length + drafts.length > maxRecords` counts the `RemovedRecord` markers. | Correct the message, or purge old markers. | High |
| M10-041 | DEF-05 | Bug | Low | — | src/piReviewStore.ts:634-638 | **The DSC-05 display-name fallback is ignored when the comment was read back.** Azure DevOps with no display name gives `author: 'Unknown'` (`azureDevOps.ts:793`), so the entry is `no-name` and not stored. | `name` is computed with the fallback, but `entryFromComment(comment ?? {…})` receives the comment as read. | Pass `{ ...comment, author: name }` when the author is not usable. | High (path); rare |
| M10-042 | UX-15 | Bug | Low | — | src/pages/PiReviewTestingPage.tsx:483 | "Focus area 1" lacks "(optional)", though it is optional. | `Focus area {at + 1}{at ? ' (optional)' : ''}`. | Label all three as optional, or make the first required. | High |
| M10-043 | TST-13 | Open Item | Low | — | src/piReviewStore.ts:162, 166-167, 171 | `entryFromComment` is untested for `no-pi`, `no-date`, a secret in the title, and form `setup`. | Blocks 162, 167 and 171 not run. | Add those cases. | High |
| M10-044 | TST-14 (relates to M10-086) | Open Item | Low | — | src/piReviewStore.ts:120-130, 204, 216-226, 245, 251 | **The strict-read refusals of `parseChecked`, `parsePersonFile` and the `mergeChecked` limits are untested.** The `mergeStoreText` dispatch for `checked.json` never runs, because no production code queues that file, so it is dead. | Line 251; blocks 123, 130, 204, 217, 220, 222, 226 and 245. | Add table-driven refusal tests. Remove or test the dispatch. | High |
| M10-045 | TST-16 | Open Item | Low | — | src/piReviewStore.ts:599-611 | The branches of `checkResultText` are untested: more than 10 not stored, failed reads, the 'access' and 'git' stops, and a record problem. | Blocks 604-609 not run. | Add an exact-text test per branch. | High |
| M10-046 | TST-17 (relates to M10-079) | Open Item | Low | — | src/piReviewStore.ts:318-320, 345, 352-353, 367 | The request de-duplication and the scope guards are untested. | Blocks 318, 352 and 353 not run. | Test that two `loadFolder` calls make one `list`, and a scope switch during a read. | High |
| M10-047 | TST-18 | Open Item | Low | — | src/records.ts:124-126, 333, 454, 477, 567, 620 | **Untested records branches:** an unparsable base in `mergeText`, an id-collision redraw, an invalid Feature id, `setFeatureEpic` with an invalid id, `listNote` while loading. `recordReason` and `recordStamp` are never called (FNDA:0). | lcov. | Add those cases. | High |
| M10-048 | TST-19 | Open Item | Low | — | src/recordFields.ts:144, 292-294, 381, 398-401 | **Untested:** removing the built-in Features, Tool or Benefit; `mergeSetups` with one side null; the order when a move meets an add; `changedAt` without `changedBy`. `shownFields` and `examplesText` are never called. | lcov. | Add those cases. | High |
| M10-049 | TST-21 | Open Item | Low | — | src/piReviewStore.ts:447-467 | The `usePiReviewStore` hook is untested. Its error wording and the `checked.problem` entry in `problems` are never checked. | Lines 448-467 not run. | Extract the pure derivation and test it, or add an E2E with an unusable `checked.json`. | High |
| M10-050 | DEF-08 | Improvement | Low | — | src/piReviewStore.ts:493 | **The backfill banner keys on "no `lastCheck`", not on "no record" (DSC-12).** After a Check now or a Meeting check, the weekly check still says the reviews are "being stored for the first time". | `firstTime = !recordState.record?.lastCheck`. | Use `!record \|\| !Object.keys(record.features).length`. | High |
| M10-051 | DEF-10 | Improvement | Low | — | src/recordFields.ts:137, 220 | A typed custom Adaptive dropdown value has an undocumented 80-character limit (RCF-02's value-label limit, reused). | `field.type === 'adaptive' ? maxValueLabel : maxFieldText`. | Document it in RCF-03/04, or align the limits. | High |
| M10-052 | DEF-11, PEER-13 | Improvement | Low | — | src/records.ts:74-81 vs src/recordFields.ts:83 | **There are two fallbacks for a field with no mode:** the unused `modeOf` gives 'optional', the used `modeIn` gives 'hidden'. Other exports are unused too: a duplicate `FieldMode`; `isFieldSetup` and `RecordViewParts` are used only inside the module. | `export const modeOf = … ?? 'optional'` (77); `modeIn … ?? 'hidden'`. | Delete `modeOf` and make the others private. | High |
| M10-053 | DEF-12 | Improvement | Low | — | src/piReviewStore.ts:547, 568 | The commit message says "by someone" when the name is unknown, while DSC-09 says "by {display name}". `lastCheck.by` is then omitted. | `by ${messageName(by) \|\| 'someone'}`. | Document this in DSC-09, or refuse to start without a name. | High |
| M10-054 | PEER-08 | Improvement | Low | — | src/piReviewStore.ts:42-45, 95, 616; src/records.ts:85-86, 94, 497 | **Small helpers are copied, and the copies differ.** `emailPattern` exists in 8 modules with 3 regexes. Commit-name cleaning turns brackets into '' in piReviewStore and into ' ' in records and `piReviewTesting.ts:240`, plus 4 inline copies in components. | `bytesOf` and `onlyKeys` are duplicated; `name.replace(/[[\]<>]/g, ' ')` appears in RecordFeatureDialogs, RecordFeatureEpicPanel, RecordsInsights and RecordsPage. | Make one `src/storeText.ts` with one bracket rule. | High |
| M10-055 | PEER-12 | Improvement | Low | — | src/pages/PiReviewTestingPage.tsx:519 | **`ItemDialog` validates one item through a fake notes file,** then strips "Action 1" with a regex. The hint starts mid-sentence and breaks silently if the wording changes. | `notesProblem({...}).replace(/^Action 1:? ?/, '')`. | Export `itemProblem(item)` and use it in both places. | High |
| M10-056 | PEER-14 | Improvement | Low | — | src/records.ts:8-10, 104, 123; src/pages/PiReviewTestingPage.tsx:65-66 | **Comments disagree with the code:** `chartsProblem` is said to throw but returns a string; the UTC comment at 123 is misplaced; "Everything here is pure" although defaults use random and now; the risks comment calls a copy "own read". | As cited. | Fix the comments. M10-022 and M10-024 remove some of them. | High |
| M10-057 | PEER-15 | Improvement | Low | — | src/pages/PiReviewTestingPage.tsx:124, 194, 252, 306-307, 442-443, 456 | **Names and data flow are unclear:** two `people` lists; `current_`; all props spread into `editors` and `KindTable`; `DeckView` has a 13-prop inline type. | As cited. | Use `ownerPeople`/`teamPeople` and `notesFile`, pass only what is needed, and give `DeckView` a named props interface. | High |
| M10-058 | PEER-16 | Improvement | Low | — | src/pages/PiReviewTestingPage.tsx:250, 294, 345, 348 | **Magic values:** the `'pitesting:download'` literal appears twice; slide width 1280 is unnamed (also `PiMeetingDeck.tsx:42`); the default-roles sentence exists in 4 places. | As cited. | Add `downloadJobKey`, a shared `slideWidth` and one `conductRightText`. | High |
| M10-059 | PEER-17 | Improvement | Low | — | src/pages/PiReviewTestingPage.tsx:103-110, 457-475 | "Open entries in page order, the first `maxEntries`" is written twice, once for the slide and once for the table. | 108-109 vs 459, 468. | Add a shared `openEntries(kind, store)`. | High |
| M10-060 | PEER-19 | Improvement | Low | — | piReviewStore.ts (12×), PiReviewTestingPage.tsx (6×), records.ts (3×) | The error-to-text idiom is repeated 21 times. | `failure instanceof Error ? failure.message : String(failure)`. | Add a shared `errorText`. | High |
| M10-061 | PEER-20 | Improvement | Low | — | src/pages/PiReviewTestingPage.tsx:27, 72, 82, 87 | **Some dynamic imports have no effect:** `../risks` is imported both statically and dynamically, and `../recordFields` is already static through records. | As cited. | Use static imports, or one dynamic import after M10-022. | High |
| M10-062 | PEER-21 (relates to M10-066) | Improvement | Low | — | src/recordFields.ts:237-240, 332-337, 390, 398 | **Some constructs are hard to read:** a comma expression in a ternary (390), an IIFE in a ternary (332-337), the name `base2`, and a `never` cast. | As quoted. | Use if/else, a named `putValue`, `orderToFollow`, and a generic `adaptiveSuggestions`. | High |
| M10-063 | PEER-22 | Improvement | Low | — | src/records.ts:192-194, 231, 260, 265 | Schema selection is repeated and nested: three near-identical object literals and nested ternaries. | 192-194, 265. | Use one `schemaKeys` table and build the object once. | High |
| M10-064 | CR-06, PEER-11 | Weak Design | Low | — | src/piReviewStore.ts:447-467, 452-456 | **A React hook lives in the pure store module with `exhaustive-deps` switched off.** The effect depends only on `key`, so it keeps the first render's `git` object, and a new `git` with the same scope does not reload. | `}, [key]) // eslint-disable-line react-hooks/exhaustive-deps`. | Move the hook to `usePiReviewStore.ts` and use `useEffectEvent`, as `PiReviewTestingPage.tsx:185` does. | High |
| M10-065 | CR-09 | Weak Design | Low | — | src/records.ts:10 vs 38-40, 223, 450 | **The header says "A file never holds an e-mail address", but a risk's Feature title is written to `risks/risks.json` unmasked.** Risks have no `featureMail`. | `featureChoices` (161) copies `item.title` unmasked. | Mask addresses in Feature titles when a risk is saved, or correct the header. | High |
| M10-066 | CR-10 | Weak Design | Low | — | src/records.ts:192-194, 480, 489, 493, 598; src/recordFields.ts:237, 240 | Several casts switch the type check off. | `as unknown as F/E`; `(entry: never) => …` called with `entry as never`. | Make `adaptiveSuggestions` generic and type the file shapes as a union. | High |
| M10-067 | PEER-10 (test gap: M10-032) | Weak Design | Low | — | src/piReviewStore.ts:8-9 | **The header's loading claim is wrong:** two app-wide pop-ups and two helpers import the store statically. | `PiReviewMove.tsx:14`, `PiReviewReminder.tsx:11`, `piReviewMove.ts:7`, `piReviewReminder.ts:10`; the pop-ups are mounted at `App.tsx:534-535`. | Correct the comment. After the §5 split, import only the small module that is needed. | High |
| M10-068 | TST-12 | Weak Design | Low | — | tests/pi-review-store.test.mjs:260, 265 | **The stop/resume test has weak assertions:** `reads.every` is true when `reads` is empty, and `>= 50` is loose. | As quoted. | Assert exactly 60, and reads 2060-2079. | High |
| M10-069 | TST-20 | Weak Design | Low | — | tests/pi-review-store.test.mjs:202 | **The test's name claims "never writes Azure DevOps", but nothing observes Azure DevOps,** so it cannot fail. | No Azure DevOps fake. | Drop the claim, or add a fake and assert that only GETs are made. | High |
| M10-070 | UX-12 | Weak Design | Low | — | src/pages/PiReviewTestingPage.tsx:466-475, 494-501; src/piReviewTesting.css:13-18 | **The action list and the improvement / AI lists are hand-built `<table className="prt-table">`,** not `DataTable` in a `TablePanel` (§5). The cut-line wording differs, and the "Action" and "Actions" columns sit side by side. | As cited. | Use `DataTable` and the §5 count wording, and rename one column. | High |
| M10-071 | UX-13 | Weak Design | Low | — | src/pages/PiReviewTestingPage.tsx:499 | The row actions are "Change…" and "Remove…", with no `danger-text`, while §5/§6 use Edit (ghost) and Remove (danger). | `className="text-button">Remove…`. | Add `danger-text` to Remove and use Edit per §5, or name the exception. | High |
| M10-072 | UX-14 | Weak Design | Low | — | src/pages/PiReviewTestingPage.tsx:519-528 | **The Add/Change action pop-up departs from §3:** no `required`; "Write the action." shows as soon as it opens; help is a placeholder; `WriteBlocked` sits before Cancel; the buttons are "Add" and "Change". | As cited. | Add `required` and `<small>` help, use "Add action" / "Save", and show errors after input. | High |
| M10-073 | UX-16 | Weak Design | Low | — | src/pages/PiReviewTestingPage.tsx:245 | The "No PI to show" empty state has no full stop, puts loading text in its detail, and sits outside a `Panel` (§8, §2). | `<EmptyState title="No PI to show" detail={…'Reading the PIs…'} />`. | Use a role=status loading line, and "No PI to show." inside the panel. | High |
| M10-074 | UX-17 | Weak Design | Low | — | src/pages/PiReviewTestingPage.tsx:436-449; src/piReviewTesting.css:10-12, 22 | **The editor card (`.prt-editor`) is hand-built.** The "Action" label is styled as an 11px all-caps eyebrow, and the subhead h3 has the same level as the section h3 but a different colour. | As cited. | Use the form label style, one heading style, and a shared container (or name the exception). | High |
| M10-075 | UX-18 | Weak Design | Low | — | src/pages/PiReviewTestingPage.tsx:233 | The intro is long, has several clauses and repeats the panel's ⓘ (§1). | `intro={<><strong>Preview.</strong> …</>}`. | Cut it to one sentence. | High |
| M10-076 | UX-19 | Weak Design | Low | — | src/pages/PiReviewTestingPage.tsx:253 | The discard pop-up's eyebrow lacks "· CONTEXT". | `eyebrow="PI REVIEW TESTING"`. | Use, for example, "PI REVIEW TESTING · PI". | High |
| M10-077 | UX-20 | Weak Design | Low | — | src/pages/PiReviewTestingPage.tsx:240, 345, 422-423 | Disabled buttons are explained only by a tooltip, or not at all: Open PI Meeting while building, Download during a download (§3). | `{openWhy && !building && …}`; `disabled={downloading}`. | Add short `WriteBlocked` lines. | High |
| M10-078 | DEV-09, DEF-04 | Bug | Low | — | src/piReviewStore.ts:633-638, 184-191 | **When the read-back fails, the entry gets the client clock as its date and no `updated`.** For an edited review this replaces the real `written` and drops "edited", and the next check's correct entry loses in `pickEntry`. A fast local clock also blocks real Azure DevOps edits within the skew. | `date: new Date().toISOString()`; `stampOf(mine) >= stampOf(theirs) ? mine : theirs`. | Without a read-back, don't store (DSC-05 says the next check stores it), or mark the entry so the check always replaces it. | Medium |
| M10-079 | DEV-13 (tests: M10-046) | Bug | Low | — | src/piReviewStore.ts:315-324, 345, 372-378 | **A fresh and an older non-fresh `loadFolder` for the same folder race.** The last to finish wins and can overwrite the fresh state, including what `takeWritten` added. | `if (running && !fresh) return running`; `folders.set(folder, state)` is unguarded. | Add a generation counter per folder. | Medium |
| M10-080 | DEV-15, TST-15 | Bug | Low | — | src/piReviewStore.ts:308, 407-408 | **Dates are compared as strings:** `"…:00Z" > "…:00.5Z"`, which gives the wrong "newer" when fraction formats differ. No test mixes formats. | `(comment.updated ?? comment.date) > (…)`; `localeCompare`. | Compare `Date.parse` values, and test mixed fractions and offsets. | Medium |
| M10-081 | DEV-17 | Bug | Low | — | src/records.ts:360-362 | In the Insights merge, a side that cleared Insights loses to the other side's change, whatever `mineLater` says. | `else if (!mine.insights \|\| !theirs.insights) insights = mine.insights ?? theirs.insights`. | Treat clearing as a competing change. | Medium |
| M10-082 | PEER-09 | Improvement | Low | — | src/recordFields.ts:1-419 | The setup model is mixed with UI-only helpers (paste 93-130, filters 404-419), which load with the strict reader. | Sections 62-92, 93-130, 139-182, 184-247, 249-371, 373-402, 404-419. | Split as in §5. | Medium |
| M10-083 | DEV-14, CR-12 | Weak Design | Low | — | src/piReviewStore.ts:285-299, 487, 498, 575, 579, 588 | **Concurrent checks (weekly, Check now, Meeting) share module-global state.** The first to finish clears `progressNow`, and the counts overwrite each other. A Git scope change mid-check puts the old repository's files into the new scope, because `takeWritten` has no `at === scope` guard. | `progressNow = { done, total, firstTime }`; `finally { progressNow = null }`; `takeWritten` runs after `await git.commit`. | Keep progress per run, or serialise checks through one promise. Capture the scope at the start. | Medium |
| M10-084 | CR-08 | Weak Design | Low | — | src/records.ts:215, 233; src/recordFields.ts:192 | **The strict read of the records files refuses e-mail addresses but not secrets.** A PAT-like text in a hand-edited file is read, shown and carried forward by every merged save. The Insights charts (`records.ts:111`) and the PI review store (`piReviewStore.ts:114`) do refuse secrets. | `entryProblem` tests only `emailPattern`; `storedValueProblem` has no `secretIn`. | Apply `secretIn` at read time, or at least in `serialize`. | Medium |
| M10-085 | PEER-18 | Weak Design | Low | — | src/piReviewStore.ts:184, 238, 308, 373, 407, 450, 496, 575, 703 | **The same things follow different rules:** "later" is compared 4 ways, the PI folder is matched 3 ways (`PI-[\d.]+` vs `PI-\d+(?:\.\d+)*`), and the page folder is computed twice. | As cited. | Use one `isLater`, one `folderPattern` and one `pageFolder(pi)`. | Medium |
| M10-086 | PEER-23 (relates to M10-044) | Weak Design | Low | — | src/piReviewStore.ts:203-204; src/pages/PiReviewTestingPage.tsx:25 | **`mergeStoreText` picks the merge with a regex on raw JSON,** and its parameter `_base` is used despite the underscore. `maxEntries` means 500 in `piReviewStore.ts:29` and 6 in `piReviewTesting.ts:54`. | `if (/"kind"\s*:\s*"pi-review-checked"/.test(mineText)) return mergeCheckedText(_base, …)`. | Register merges by path, rename `_base`, and use `maxFileEntries` / `maxSlideRows`. | Medium |
| M10-087 | UX-22 | Weak Design | Low | — | src/pages/PiReviewTestingPage.tsx:250; src/access.ts:160 | **The Conduct reason names People Manager, who has no access to this page by default.** The sample-data wording also differs from the records pages (`records.ts:607`). | The quoted sentence at 250. | Name only roles that see the page and hold the right, and align the wording. | Medium |
| M10-088 | UX-21 | Bug | Low | — | src/pages/PiReviewTestingPage.tsx:322, 327-328 | **Typing that shrinks a two-slide question back to one slide moves the index to the next unit.** The editor unmounts or switches and loses focus. | `setAt((now) => Math.min(now, …))` keeps the index, not the unit. | Keep the current section or item after a rebuild. | Low (traced, not run) |
| M10-089 | UX-11 | Improvement | Low | — | src/pages/PiReviewTestingPage.tsx:406-417; src/fresh.css:1282 | The editor sits under the slide in the scrolling stage, so with Fit to window the Action box is below the fold. | `.pir-deck-stage` sizing. | Put the editor beside the slide, or size the slide to leave room. | Low (not verified visually) |
| M10-090 | DEF-09 | Weak Design | Low | — | src/piReviewStore.ts:545, 685 | **The weekly `lastCheck` is set even when some Discussions failed (`failed > 0`) or the iterations read failed** (silently `null`). Failed Features are re-checked only 7 days later. The effect of null iterations on `piCutoff` / `piOptions` is not verified. | `setLast = weekly && last && !bulk.stopped`; `deps.iterations().catch(() => null)`. | Set `lastCheck` only when `failed === 0` and the iterations were read, or document this in LIM-463. | Low |

**Dropped:**
- **CR-07** ("the notes save puts the raw display name into the commit message") is contradicted by the code.
  - `saveNotes` cleans the name before writing: `const name = cleanName(by)` (`src/piReviewTesting.ts:242`), with
    `cleanName` replacing `[ ] < >` and control characters (`:240`). The message at `:250` uses the cleaned `name`.
  - The remaining point, that the cleaning rules differ ('' vs ' '), is kept in M10-054.

## 5. Module splits — the answer to M10-001

**M10-001 is confirmed and still open.** Its four files are unchanged in size at `37f4e798`. Each mixes concerns that the
reviewers could separate along existing section banners. The splits below come from PEER-03, PEER-04, PEER-06 and
PEER-09, with the lead's notes. Each split is a pure move with no behaviour change. It should land with its own tests
and a `SOFTWARE-COMPONENTS.md` update.

**`src/piReviewStore.ts` (724 lines; PEER-04, M10-025, M10-026, M10-064, M10-067):**

| New module | Lines now | Holds |
|---|---|---|
| `piReviewStoreFile.ts` | 24-181 | File rules: names, paths, strict read, limits, masking, `entryFromComment` |
| `piReviewStoreMerge.ts` | 183-252 | `pickEntry`, `mergeEntries`, `mergeStoreText`, `mergeChecked`. This is all the save queue needs (`useGitMeetings.ts:41`). |
| `piReviewCheckPlan.ts` | 254-278 | `planStep`, `checkPlan`, `batchesOf`, `weeklyDue`, `weeklyFeatures` |
| `piReviewStoreState.ts` | 280-445 | Module state behind `setProgress()` / `readyFiles()`; `loadFolder`, `loadChecked`, `takeWritten`, `storedFor`, `combinedComments` |
| `usePiReviewStore.ts` | 446-467 | The React hook, with `useEffectEvent` and no lint disable |
| `piReviewCheck.ts` | 469-616, 673-724 | `runCheck` (broken up per M10-026), `checkResultText`, `startWeeklyCheck`, `checkFeatures`, `meetingStore` |
| `piReviewSaveAfterPost.ts` | 618-671 | `saveAfterPost` |

With this split the pop-ups and helpers that import the store statically (M10-067) would pull in only
`piReviewStoreState.ts`, and DSC-14's on-demand claim could then be proven on the built chunks (M10-032).

**`src/records.ts` (630 lines; PEER-03, M10-024, M10-028):** split `build()` with a `KindContext` passed to each part.

| New module | Lines now | Holds |
|---|---|---|
| `records.ts` | 1-166, 624-630 | Types, helpers, `defineRecords`, and an explicit `AnyRecords` interface in place of `ReturnType` |
| `recordsFile.ts` | 98-113, 176-321 | File model, strict read, serialise |
| `recordsMerge.ts` | 322-372 | `mergeText`, `mergeParts` |
| `recordsEdit.ts` | 374-520 | Drafts, add, change, close, reopen, remove, field setup |
| `recordsView.ts` | 522-621 | Rights, list and order, Insights, Create Feature, counts, suggestions, block texts |

Remove the duplicated helpers first (M10-028: one copy in `recordFields.ts`, one source for the limits).

**`src/pages/PiReviewTestingPage.tsx` (531 lines; PEER-06, M10-022, M10-023, M10-027):**

| New module | Lines now | Holds |
|---|---|---|
| `src/piMeetingRisks.ts` (shared) | 65-100 | `hiddenRiskFields`, `risksReader` — one copy, used by this page and `usePiMeeting.ts`; fail closed (M10-022) |
| `usePiTestingNotes` (hook) | 178-219 | File read, draft, save — the place to fix M10-003, M10-012, M10-016 |
| `usePiTestingDeck` (hook) | 141-176 | Meeting build job and deck state |
| `pages/PiReviewTestingDeck.tsx` | 271-431 | `DeckView` — or, better, replaced by an extended `MeetingDeck` (M10-023) |
| `pages/PiReviewTestingEditors.tsx` | 433-531 | `ActionEditor`, `FocusEditor`, `ItemList`, `ItemDialog`, `KindTable` |
| `PiReviewTestingPage.tsx` | 112-269 | The page itself, at about 150 lines |

**`src/recordFields.ts` (419 lines; PEER-09, M10-082):** the smallest of the four. Splitting it is optional until it
grows.

| New module | Lines now | Holds |
|---|---|---|
| `recordFields.ts` | 1-92, 139-247 | Setup model, strict values, `draftValue` |
| `recordFieldsPaste.ts` | 93-130 | Pasting dropdown values (fix M10-038 there) |
| `recordFieldsChange.ts` | 249-402 | Applying a setup change and merging setups (fix M10-039 there) |
| `recordFieldsFilter.ts` | 404-419 | List filters |

**Order.**
1. The page and the store first: they carry both Critical findings and most of the untested code.
2. Then `records.ts`.
3. `recordFields.ts` last.

A size gate in `pnpm test` (§14 recommendation 1 of the parent report) would keep the split modules from growing back.

## 6. Spot checks by the lead

- **Confirmed at the cited lines** (lead read them):
  - `piReviewStore.ts`: 1-12, 100-106, 170-206, 258-410, 436-724.
  - `PiReviewTestingPage.tsx`: 60-130, 175-330, 360-430, 480-528.
  - `records.ts`: 1-12, 72-82, 120-126, 172-195, 213-234, 310-315, 356-364, 470-500, 604-626.
  - `recordFields.ts`: 80-84, 105-113, 135-138, 186-222, 235-241, 330-348, 386-401.
  - Outside the slice: `piReviewTesting.ts:195-255`, `usePiMeeting.ts:29-38`, `PiMeetingDeck.tsx:22-30`,
    `App.tsx:400-412`, `backgroundJobs.ts:17-18`, `azureDevOps.ts:793`, `e2e/pi-review-testing.e2e.mjs:140-147, 264-284`,
    `tests/pi-review-store.test.mjs:202, 260, 265, 366-375`, `TEST-PLAN.md:4500`, and the imports in
    `piReviewReminder.ts:10`, `piReviewMove.ts:7`, `PiReviewMove.tsx:14` and `PiReviewReminder.tsx:11`.
- **Not opened by the lead, taken as the reviewers gave them:**
  - The lcov block numbers of the Tester's Open Items.
  - `PiMeetingDeck.tsx:79-195`, `access.ts:160` and the CSS lines.
  - `piReviewWriter.ts:93`, `useGitMeetings.ts:41` and `piMeetingHtmlTemplate.ts:300`.
- **Traced, not run.** M10-002, M10-003, M10-034, M10-035, M10-037 (inferred), M10-088, M10-089 (not rendered) and
  M10-090 (null-iterations effect).
  - M10-002 relies on no code updating a loaded `commentCount` after a post. The lead's grep of `src` found no such
    assignment, which supports the assumption.
  - A live check would settle both Critical findings: post a first review on a Feature with no record, then run Check
    now on the same page load (M10-002); type an Action before the file loads, then save (M10-003).

## 7. Known issues and backlog re-checked

| Entry | Verdict | Findings |
|---|---|---|
| LIM-445 (markers count against the 1,000 limit) | Confirmed. The "remove …, then save again" message contradicts it. | M10-040 |
| LIM-461 (files belong to a display name) | Confirmed | — |
| LIM-462 (check finds changes only through count and changed date) | Confirmed, but **incomplete**: it says an old fetch "compares old values" and does not say this can write a permanent false marker | M10-002 |
| LIM-463 (weekly check at app start, on the user's PAT) | Confirmed. It should also name the repeated full re-read when `checked.json` is unusable, and `lastCheck` set despite failed reads. | M10-009, M10-090 |
| LIM-464 (size limits) | Confirmed. The writer's title cap is measured differently from the read's. | M10-034 |
| LIM-465, LIM-466 | Confirmed | — |
| LIM-543 (PI Review Testing saved directly, not asked when leaving) | Behaviour confirmed. **Contradicted** in its reason: "the merge on save keeps both people's changes" is false for a draft typed before the file loaded. | M10-003, M10-029 |
| LIM-540, LIM-541, LIM-544 (closed) | Closed correctly (UX) | — |
| LIM-542, LIM-547, LIM-548 | Still hold (UX) | — |
| `CODE-REVIEW-BACKLOG.md` | No entry names these four files | — |

## 8. Recommended fix order

1. **M10-002, then M10-004.** Write markers only for Features actually read, let a newer entry beat a marker, and add
   the missing guard tests. Check the shared store for markers that are already wrong: compare the markers against the
   Discussions once.
2. **M10-003 with M10-015 and M10-030.** Block editing until the PI's file is loaded, show the loading state and the real
   save block, and correct LIM-543. Fix M10-012 (re-check the right in the job) and M10-016 (name check) in the same
   change. All of these are in the notes hook of §5.
3. **M10-009, M10-008, M10-007, M10-033.** These are the check's record and coverage rules. Together with M10-005,
   M10-006, M10-017, M10-018 and M10-019 they make the store's write paths tested.
4. **M10-010.** Number parsing.
5. **M10-013, M10-014, M10-029.** The deck's modes, the PI picker and the unsaved-close question. Ideally fix these by
   moving the page onto `MeetingDeck` (M10-023).
6. **M10-011.** Memoise the deck inputs.
7. **M10-022.** Make the risks reader shared and fail-closed.
8. **The §5 splits**, then the Low items, file by file.
