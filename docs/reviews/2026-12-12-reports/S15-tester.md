# S15 — Tester review (My work, Time Writing activities, story templates, naming patterns, board)

Role: review-tester. Read only. Mutation testing ran on a copy at `/tmp/claude-0/s/308997833259/scratchpad/mutS15` (src + electron + tests). Nothing under `/home/user/Test` was changed.

## 1. Coverage list

Source:
- src/myWork.ts — read in full
- src/useMyWork.ts — read in full
- src/pages/MyWorkPage.tsx — read in full
- src/pages/MyActivitiesPage.tsx — read in full (lines 1–498, then 499–682)
- src/myStoryTemplates.ts — read in full
- src/useMyStoryTemplates.ts — read in full
- src/components/MyStoryTemplatesPanel.tsx — read in full
- src/components/StoryTemplatesPanel.tsx — read in full
- src/components/StoryTemplatePick.tsx — read in full
- src/components/StoryEditor.tsx — read in full
- src/myNamingPatterns.ts — read in full
- src/namingPatterns.ts — read in full
- src/components/NamingPatternsPanel.tsx — read in full
- src/pages/DiscussionSearch.tsx — read in full
- src/pages/SprintCheckPage.tsx — read in full
- src/pages/BoardPage.tsx — read in full
- src/dpBoardMatch.ts — read in full
- src/useDpBoardColumn.tsx — read in full
- src/components/DpBoardColumn.tsx — read in full

Tests:
- tests/my-work.test.mjs — read in full (1–471, 472–701, 702–926)
- tests/my-story-templates.test.mjs — read in full
- tests/story-templates.test.mjs — read in full
- tests/my-naming-patterns.test.mjs — read in full
- tests/naming-patterns.test.mjs — read in full
- tests/dp-board-match.test.mjs — read in full
- e2e/activities-header-row.e2e.mjs — read in full
- e2e/board-expand.e2e.mjs — read in full
- e2e/board-training.e2e.mjs — read in full
- e2e/my-story-templates.e2e.mjs — read in full

Also read in part, as evidence: src/useCan.ts, src/useAccess.ts:45–85, src/viewAs.ts:25–41, src/azureClient.ts:225–275, e2e/shell.e2e.mjs:1360–1376, e2e/time-writing-sprint.e2e.mjs:100–175, tests/access.test.mjs:55–66, tests/view-as.test.mjs:28–38, tests/azure-devops.test.mjs:693–700, docs/TEST-PLAN.md (TC-ATM-07/08/09/20/22/27, TC-BKL-39, TC-QV-41, TC-STT-04/06, TC-ACT-29, TC-PIR-78), docs/KNOWN-ISSUES.md (grep for the slice).

### Test map — which page has any test

| Source | Unit test (behaviour) | Source-text (regex) tests | E2E |
|---|---|---|---|
| myWork.ts | my-work.test.mjs (most functions); myNames → capacity.test; selfOf → app-frame.test; timeWritingMoveCandidates/canActivateHere → time-writing-sprint.test; isPastSprint → business-time.test | — | indirect |
| useMyWork.ts | **none** | — | indirect (sample login by name) |
| MyWorkPage.tsx | **none** | merge-after-write.test | board-expand, board-training (no write is completed; Close is opened then Cancelled) |
| MyActivitiesPage.tsx | **none** | leave-guard, time-writing-save, merge-after-write, theme | activities-header-row (Save hours), time-writing-sprint, time-writing-row-lock, time-writing-leave, holiday-not-leave, leave-capacity, month-task-states |
| SprintCheckPage.tsx | **none** | merge-after-write | shell TC-ATM-20 (headings only), time-writing-sprint (Find current Sprint, list, Move Time Writing panel) — **no Move N items, Set Active, Close, Move Feature to PI clicked** |
| DiscussionSearch.tsx | **none** | — | pi-review-old-format (after all Discussions read) |
| BoardPage.tsx | **none** | dp-milestone-sprints-job (regex) | backlog.e2e, release pages elsewhere |
| NamingPatternsPanel.tsx | **none** | — | shell TC-QV-37, TC-QV-41 |
| StoryEditor / StoryTemplatePick / MyStoryTemplatesPanel / StoryTemplatesPanel | **none** | my-story-templates.test:88–97 | my-story-templates.e2e |
| useMyStoryTemplates.ts | **none** | — | my-story-templates.e2e |
| dpBoardMatch.ts | dp-board-match.test; feature-epics.test; dp-milestone-sprints.test (ties) | dp-create-plan (DpBoardColumn regex) | — |
| useDpBoardColumn / DpBoardColumn | **none** | dp-create-plan.test:53 | — |

So 19 source files have 6 unit test files and 4 E2E files in the slice; **10 of 19 files (all 5 pages, both hooks, 3 panels/editors) have no behavioural unit test at all**; the pages rely on source-text regex tests and a handful of E2E scenarios.

### Azure write paths — are the refusal paths proven?

| Write path (slice) | Permission refused | View as refused | Sample refused | On-prem refused | Month lock refused |
|---|---|---|---|---|---|
| State change (MyWorkPage.finish, SprintCheckPage.applyState) → updateAzureWorkItem | central guard proven once for `update-work-item` (tests/access.test.mjs:55–66); page button gate unproven (P08 survived) | **no test drives requestAzure while viewing as** (view-as.test.mjs:28–38 tests assertNotViewingAs and Git only) | no unit test of requestAzure's sample guard (azureClient.ts:249; no test greps its message); page `blocked` gate unproven (P07 survived) | assertWritableBase proven (azure-devops.test.mjs:693) | n/a |
| Move (SprintCheckPage.moveAll, moveToPi) | central only; page gate unproven (P12 survived) | as above | page gate unproven (P11 survived) | proven centrally | n/a |
| Create from template / New User Story (StoryEditor → addUserStory) | central only | as above | as above | proven centrally | n/a |
| Time Writing save / add (MyActivitiesPage.saveAll, saveNew) | central only | as above | page `blocked` gate unproven (P03 survived) | proven centrally | **unproven: removing either lock check (P01, P02) breaks no test** |

All my-work.test.mjs write tests pass their own `transport` (e.g. my-work.test.mjs:106, 121, 147), so they never run through requestAzure and prove none of the guards.

### Mutation testing

- Batch 1 (pure modules, 46 mutants) against the 6 slice tests: 9 killed, **37 survived**. Rerun of the 37 against 12 more test files that import the slice (leave-guard, time-writing-save, merge-after-write, theme, time-writing-sprint, business-time, app-frame, capacity, feature-epics, windchill-releases, pi-review-form, dp-milestone-sprints): 7 more killed (M01, M06, M13, M17, M18, D02, D04), **30 survive every test**.
- Batch 2 (pages, hooks, panels, 20 mutants) against all 18 copied test files: **20 of 20 survived**.
- Total: **66 applied, 57 survived the slice's own tests, 50 survived all 18 test files.**
- Runner and mutant lists: /tmp/claude-0/s/308997833259/scratchpad/mutS15-tools/ (run.mjs, mutants1.mjs, mutants1b.mjs, mutants2.mjs, out1b.txt, out2.txt).

## 2. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| TST-S15-01 | Open Item | High | src/pages/MyActivitiesPage.tsx:270-277, 538-539 | The month locks on Time Writing hours are not proven by any test. Removing the plan-lock check or the actuals-lock check passes every test. | `if (planLocked && entry.planned?.trim()) return …` and `if (actualLocked && entry.actual?.trim()) return …`. Mutants P01 and P02 (each line deleted) SURVIVED all 18 test files. No E2E sets a locked month on Time Writing; the only lock E2E (month-task-states.e2e.mjs:26) is about automatic states. Hours are written by updateAzureTimeWritingEffort, which is not month-lock aware on this path. | Add E2E `TC-ACT-xx locked month`: lock days set in the past (planning locked, actuals open), mocked dev.azure.com. Assert the Planned (h) inputs are disabled, the add pop-up says "Planning for … is locked", and Save writes only CompletedWork (PATCH body has no OriginalEstimate). Then lock actuals and assert no PATCH is sent. Also add a unit test of an exported `checkHours`. | High |
| TST-S15-02 | Open Item | High | src/pages/SprintCheckPage.tsx:90-157; src/pages/MyWorkPage.tsx:86-124 | The Azure state-change and move writes on Sprint check and My Tasks [Board] are not proven by any test. No test asserts their refusal gates either. | Mutants that survived every test: P07 (MyWorkPage.finish without `blocked`), P08 (Close / Set Active button without `work.state`), P10 (moveAll ignores unticked rows, so it moves items the user excluded), P11 (moveToPi without `blocked`), P12 (Move button without `blocked`/`work.move`). shell.e2e.mjs:1360-1376 only checks headings and "Nothing to fix". time-writing-sprint.e2e.mjs:123-137 opens the move list but never clicks "Move N items", "Set User Story to Active" or "Move Feature to …". board-training.e2e.mjs:116-121 opens Close and Cancels. | E2E on a mocked dev.azure.com: (a) Sprint check: untick one story, click Move, assert PATCH ids exclude it and each body is only IterationPath; (b) Set User Story to Active on a check child, assert the story PATCH and then the Feature PATCH (ATM-28); (c) Move Feature to PI, assert the IterationPath; (d) the same page with a role lacking work.state / work.move, and with sample data: buttons disabled with the reason and no PATCH sent. | High |
| TST-S15-03 | Open Item | Medium | src/azureClient.ts:248-250 (guards every write of this slice) | Two of the four central refusals are unproven at unit level: View as, and sample mode inside requestAzure. | view-as.test.mjs:28-38 calls `assertNotViewingAs()` and a Git write only. There is no test that calls `requestAzure({operation:'update-work-item'…})` after `setViewAsGuard('x')`. A grep for "Synthetic sample data is loaded: nothing is written" finds no test. The slice's write tests bypass requestAzure through a custom transport (my-work.test.mjs:106, 121, 147, 298). | Add to access.test.mjs: for each changing operation (create-child, update-work-item, update-time-writing-effort, edit-work-item), (1) with setViewAsGuard('Pat') assert it rejects /Read only while viewing as/ and fetch is not called; (2) with the sample flag set assert it rejects /Synthetic sample/ and fetch is not called. | High |
| TST-S15-04 | Bug | Medium | src/pages/SprintCheckPage.tsx:103, 109 | A partial write is misreported. When "Set User Story to Active" writes the story and then activating its Feature fails, the page reports the story as failed. | `outcome.failed = 1; const feature = await activateFeatureOf(...); outcome.failed = 0`. A throw goes to `catch (failure) { … note({ tone: 'error', text: \`#${item.id}: ${message}\` }) }`, which names the story (item.id), already Active in Azure. Sequence: New Feature, New story; click Set User Story to Active; the story PATCH succeeds and the Feature PATCH fails, so the log shows "#<story>: …" as an error with no success line. The sibling MyWorkPage.tsx:117 does it right with its own try/catch and "The Feature could not be set to Active". No test (P-series: no applyState test at all). | Reuse the MyWorkPage:117 pattern. Test: mocked Azure that 400s the Feature PATCH; assert a success note for the story and an error note naming the Feature. | High |
| TST-S15-05 | Weak Design | Medium | tests/dp-board-match.test.mjs:198-200 (TC-QV-54) | The test passes for the wrong reason. The "earlier view-name title stays a 100% match" case scores 100 even without the alsoCreated feature. | Mutant D07 (the `alsoCreated` spread at src/dpBoardMatch.ts:93 deleted) SURVIVED. Verified directly: `releaseBoardMatch(release,'Content',created,cands([earlier]),80)` without viewName gives `feature.score` **100**, the same as with it. The fuzzy name score already reaches 100. | Use an earlier title whose fuzzy score is below 100, e.g. a view name that adds words, and assert 100 with viewName and less than 100 without it. | High |
| TST-S15-06 | Weak Design | Medium | tests/dp-board-match.test.mjs:21-22 (assertion text), src/dpBoardMatch.ts:42 | The test name and message cite a behaviour the test does not check: "the Time Writing story and the removed Feature are not candidates". The Removed filter can be deleted with no test failing. | Mutant D01 (drop `item.state.trim().toLowerCase() !== 'removed' &&`) SURVIVED all tests. The Removed Feature #14 "RSGMS Viewer old" never wins, because it has no version. | Add a Removed Feature with the exact created title (`dpFeatureTitle(row)`); assert the match is the live Feature, or none, and never #14. | High |
| TST-S15-07 | Open Item | Medium | src/myStoryTemplates.ts:27, 48, 56, 83, 86 | Parts of the STT-06 secret-and-size protection have no test: the 84-character Azure DevOps PAT pattern, the 512 KB save cap, the read cap, the 254-character email cap, and the 20-people rule for a person already present. | Survived all tests: S04 (84-char `…AZDO…` pattern removed), S03 (size check disabled), S01, S02, S05. The existing test (my-story-templates.test.mjs:31-40) uses only the 52-character PAT form. | Test: `secretIn('x'.repeat(76)+'AZDO'+'abcd')` gives 'an Azure DevOps PAT', and withMyTemplates refuses a template containing it. A list whose serialization is over 512 KB throws /too large/. A crowded 20-person file still lets an existing person update their list. | High |
| TST-S15-08 | Open Item | Medium | src/useMyWork.ts:12-38 | The hook that decides who "me" is for My Tasks, Time Writing and Sprint check has no test. Its View as mapping can be disabled with no test failing. | Mutant P20 (`viewAsPerson ? … ` → `false ? …`, so View as is ignored and the viewer's own work is shown) SURVIVED all tests. The rules for chosen name versus nameFromEmail (line 19) and for localStorage are untested. | Extract `resolveMe(email, nameFromEmail, chosen, viewAs)` and unit-test: View as with email; View as with name equal to email; a chosen name differing from the email's name gives a name-only me; empty everything gives known=false. | High |
| TST-S15-09 | Open Item | Medium | src/myWork.ts:188, 166, 331, 360, 390, 40, 286, 84, 455, 236, 110, 348, 398 | Branches of myWork.ts that no test reaches. Each mutant survived all 18 files. | M03 `legacy` branch of leaveTaskCandidates (:188); M04 Removed filter in leaveTaskCandidates (:166); M05 `feature-old-pi` for a Feature with no PI in its path (:331), which drives a Move Feature write; M07 cross-project filter of closeFollowUp (:360); M08 and M12 self-parent guards (:390, :40); M09 first name wins in assignablePeople (:286); M10 'Other' types sorted last (:84); M11 canActivateHere refuses a Time Writing story (:455); M14 'nobody' owner (:236); M15 'emergency' gives Unplanned Leave (:110); M16 Bug/Issue New closes directly (:348); M20 cross-project filter of hasOptionalStories (:398). | One test per branch, e.g.: a Feature at the project root with an Active story in PI 2026.4 is flagged `feature-old-pi` with targetPi 'Quality\\PI 2026.4'; a story in another project under the same parent id is not offered in closeFollowUp; `nextStateFor({workItemType:'Bug',state:'New'})` gives Close Bug; `absenceStoryType({title:'Emergency leave'})` gives 'Unplanned Leave'. | High |
| TST-S15-10 | Open Item | Medium | src/components/StoryEditor.tsx:191; src/useMyStoryTemplates.ts:161; src/components/MyStoryTemplatesPanel.tsx:194 | The create-from-template and personal-template guards are not proven. | Survived all tests: P14 (assignee email check disabled; the central guard still refuses, but the form's message is untested), P15 (save while View as or without email no longer throws), P16 (a new template keeps the placeholder id `m-story`, so a second "New" overwrites the first). my-story-templates.e2e.mjs creates only one template and never edits or removes one. | Unit-test useMyStoryTemplates' save with viewing=true (must throw the View as reason and leave storage unchanged). E2E: add two templates in a row and assert both rows exist, then Remove… one and assert storage holds one. | High |
| TST-S15-11 | Weak Design | Medium | src/components/NamingPatternsPanel.tsx:32-43 | The shared naming-pattern writer checks no right and writes a fixed audit actor (known themes 1 and 3). No test covers either, or the personal/shared split. | `apply` calls `store.update(...)` with no `canManage` check; only the buttons are hidden (`{canManage && …}` :55, :62). `state.audits.unshift({ … actor: 'u-owner', … })` at :39. Mutant P13 (personal mode writes to the shared settings instead of local storage) SURVIVED all unit tests. Whether shell.e2e TC-QV-41 kills it is not verified (E2E not run). | Check the right inside apply (or in store.update) and record the real actor. Test: render the panel with canManage=false, call apply, assert store unchanged; in mode 'mine' assert store.update is never called. | Medium |
| TST-S15-12 | Weak Design | Medium | tests/my-story-templates.test.mjs:88-97; tests/leave-guard.test.mjs; tests/time-writing-save.test.mjs; tests/merge-after-write.test.mjs | Requirement evidence for the pages is mostly regex over source text. It passes on wrong behaviour and fails on harmless refactors. | e.g. my-story-templates.test.mjs:96 proves "never in Git or a backup" by the absence of a string in three files. :91 matches the exact JSX of the Remove buttons. All 20 page-level mutants (P01–P20) survived these suites. | Replace the main ones with rendered-component tests (React Testing Library, jsdom) or E2E that observe effects (storage, requests). | High |
| TST-S15-13 | Weak Design | Low | e2e/shell.e2e.mjs:1360-1376; docs/TEST-PLAN.md:749 | TC-ATM-20 would pass if State checks were removed, and it cites a retired requirement. | It asserts `/Nothing to fix/` on sample data with no mismatch, which is also the output when `stateChecks` returns []. TEST-PLAN:749 lists "Req ATM-07, ATM-08, ATM-09, ATM-20", and ATM-20 is "*(Retired — see BKL-39)*" (REQUIREMENTS-SPECIFICATION:582). | Use data with one mismatch and assert the row and its action; drop ATM-20 from the case. | High |
| TST-S15-14 | Weak Design | Low | e2e/board-expand.e2e.mjs:155-175 | TC-BKL-39 checks only the glyph and aria-expanded. It would pass if expanding showed no child rows. | No assertion on `tr.work-child` after the click. (board-training.e2e covers children on different data.) | After expanding, assert the count of `.work-child` rows equals the number in the aria-label ("N child items"); after collapsing, assert 0. | High |
| TST-S15-15 | Improvement | Low | e2e/my-story-templates.e2e.mjs:302 | The test waits on time, which CLAUDE.md forbids ("wait for what the step needs, never on time"). | `for (let i = 0; i < 600 && !azure.creates.length; i++) await new Promise((resolve) => setTimeout(resolve, 50))` | Wait for the background job result in the UI (the jobs list entry "User Story #… created") or expose a promise from the mock route. | High |
| TST-S15-16 | Open Item | Low | src/namingPatterns.ts:129-136, 142; src/myNamingPatterns.ts:34 | The input caps on shared naming patterns, the SE-09 own-property guard and the change notification are untested. | Survived all tests: N03 (`__proto__` skip), N04 (30-stream cap), N06 (10-pattern cap), N07 (60-char label), N05 (`Object.hasOwn` in patternsFor, SE-09: `patternsFor({}, 'constructor')` would return Object), N01 (listeners never called). | Assert `normalizeNamingPatterns` caps at 30 streams, 10 patterns and 60-char labels and skips `__proto__`. Assert `patternsFor({}, 'constructor')` deep-equals []. Assert subscribeMyPatterns' listener fires once on setMyNamingPatterns. | High |
| TST-S15-17 | Open Item | Low | src/dpBoardMatch.ts:65, 68, 83 | The match threshold boundary, the `closest` shape and the ECP project route of windchillBoardMatch are untested. | Survived all tests: D03 (`>=` → `>`: a hit exactly at 80% is no longer a match), D06 (closest returned alongside a match), D05 (ECP projects no longer searched by number + name). | Test a candidate scoring exactly the threshold (pass threshold = its score) as a match; assert `closest` is absent when feature is set; assert `windchillBoardMatch({release:'PJ-12', name:'Pump'}, 'ECP', …)` finds 'ECP \| PJ-12 Pump'. | High |
| TST-S15-18 | Bug | Low | src/pages/MyWorkPage.tsx:136 | The "tasks missing" tile counts a Feature in `conflict` status (several possible stories, no Task) as covered. | `{candidates.length - missing.length} of {candidates.length} Features covered`, where `missing` keeps only needs-task / needs-story (:72). A conflict row has no month Task yet (monthRows :234). Untested. | Count `exists` only as covered, and say how many need a choice; add a unit test on an extracted tile figure. | Medium |
| TST-S15-19 | Open Item | Low | src/pages/DiscussionSearch.tsx:17-18 | The "Discussions not read" count is untested. Counting failed or pending reads as read breaks no test. | Mutant P19 (`entry?.state === 'done'` → any entry) SURVIVED unit tests. The E2E (pi-review-old-format.e2e.mjs:139-173) searches only after "Read all Discussions". | E2E or unit test: one Discussion read, one in error; assert the note "1 of 2 Discussions not read yet". | High |
| TST-S15-20 | Weak Design | Low | src/components/StoryTemplatesPanel.tsx:35 | Removing a linked shared template asks with `window.confirm` rather than the §4 pop-up (known theme 12), and is untested. | `if (uses && !window.confirm(\`“${item.title}” is linked in ${uses} place…\`)) return`. Mutant P18 (no confirmation) SURVIVED. It only changes the draft, so the shared write still needs Save to Git. | Use the Modal confirm and test that Remove on a linked template opens it and Cancel keeps the draft unchanged. | High |
| TST-S15-21 | Improvement | Low | tests/naming-patterns.test.mjs:52, 57 | The performance assertions use a wall-clock bound (`< 50 ms`) that can fail on a slow or loaded CI runner. | `assert.ok(performance.now() - started < 50, …)` | Bound the work instead (count matcher steps, or a generous limit such as 1 s that still catches catastrophic backtracking). | Medium |

### Known issues re-checked (slice)
- KB-130 (naming pattern ReDoS): the fix is present (linear matcher, namingPatterns.ts:63-90) and tested (naming-patterns.test.mjs:46-81, 3000 random patterns compared with the old regex). Holds, except for the wall-clock bound (TST-S15-21).
- KB-160 / SE-06 (my patterns changed shared counts): tested by my-naming-patterns.test.mjs:165-178. Holds.
- KB-242 (holiday Feature offered as leave): tested by TC-ACT-26 (my-work.test.mjs:848-886). Holds.
- docs/CODE-REVIEW-BACKLOG.md: no entry names a file of this slice (grep).

### Known themes, checked in this slice
1 (writer checks nothing): NamingPatternsPanel apply (TST-S15-11). 3 (actor 'u-owner'): NamingPatternsPanel.tsx:39. 12 (window.confirm): StoryTemplatesPanel.tsx:35, MyWorkPage.tsx:108 and :118, SprintCheckPage.tsx:95, :105, :114, :141. 14 (misleading partial report): SprintCheckPage.tsx:103 (TST-S15-04). 17 (correct sibling not used): MyWorkPage.tsx:117 versus SprintCheckPage.tsx:103. 2 (View as): the Azure writes are refused centrally (azureClient.ts:248), but untested (TST-S15-03); personal templates block View as (useMyStoryTemplates.ts:154). 10 (month lock): Time Writing checks it in the page only, untested (TST-S15-01).

## 3. Counts

By severity: Critical 0 · High 2 · Medium 10 · Low 9 (total 21).
By category: Bug 2 · Open Item 10 · Weak Design 7 · Improvement 2 · Future Item 0.

## Not covered
- E2E was not run (the brief forbids running the full suite). Whether shell.e2e TC-QV-37/41 would kill P13, and whether other E2E kill page mutants, is not verified. Mutation runs used unit tests only.
- BoardPage's ReadOnlyView counts (Tool Validations, CP, DP) depend on modules outside the slice (releaseOverview, toolQueries). I mapped their tests only by grep and did not judge their correctness.
