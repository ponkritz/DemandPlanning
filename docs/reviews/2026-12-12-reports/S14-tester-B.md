# S14 — Capacity, time writing, month tasks — Tester review, **pass B (E2E scenarios only)**

Reviewer: review-tester. Scope: the twelve E2E scenarios named in the brief, judged against every line of the
fifteen source files. `tests/*.test.mjs` deliberately **not** reviewed (pass A, another reviewer). No file under
`/home/user/Test` was changed; nothing was written to Azure DevOps, Git or SharePoint. No test suite was executed
(the brief forbids running the E2E suite); every finding rests on reading the code and the scenarios, and is marked
where an assumption remains.

## 1. Files read

Source (read to judge what the scenarios cover):

| File | Coverage |
| --- | --- |
| src/capacity.ts | read in full (700 lines, in two parts) |
| src/teamCapacity.ts | read in full |
| src/pages/TeamCapacityPage.tsx | read in full |
| src/leaveGuard.ts | read in full |
| src/storyHours.ts | read in full |
| src/timeWritingSave.ts | read in full |
| src/timeWritingTitleScan.ts | read in full |
| src/components/FixTimeWritingTitles.tsx | read in full |
| src/components/MoveTimeWritingItems.tsx | read in full |
| src/monthTaskStates.ts | read in full |
| src/monthTaskAction.ts | read in full |
| src/components/MonthTasksDialog.tsx | read in full |
| src/components/MonthOverview.tsx | read in full |
| src/calculationProfiles.ts | read in full |
| src/cpReporting.ts | read in full |

E2E scenarios:

| File | Coverage |
| --- | --- |
| e2e/team-capacity.e2e.mjs | read in full (711 lines) |
| e2e/team-capacity-history.e2e.mjs | read in full |
| e2e/leave-capacity.e2e.mjs | read in full |
| e2e/holiday-hours.e2e.mjs | read in full |
| e2e/holiday-not-leave.e2e.mjs | read in full |
| e2e/hours-per-story.e2e.mjs | read in full |
| e2e/month-task-states.e2e.mjs | read in full |
| e2e/time-writing-leave.e2e.mjs | read in full (606 lines) |
| e2e/time-writing-row-lock.e2e.mjs | read in full (560 lines) |
| e2e/time-writing-sprint.e2e.mjs | read in full |
| e2e/time-writing-titles.e2e.mjs | read in full |
| e2e/board-time-writing-bucket.e2e.mjs | read in full |
| e2e/fakeGitHub.mjs | read in full |

Read for evidence only (not part of the slice, not reviewed): `src/pages/MyActivitiesPage.tsx` (lines 100-135,
270-490, to see whether any write path reads the row lock), `e2e/backlog.e2e.mjs:355-410`, `e2e/shell.e2e.mjs:500-625`,
`e2e/pi-meeting-pptx.e2e.mjs:326-410`, `docs/KNOWN-ISSUES.md`.

## 2. What `e2e/time-writing-row-lock.e2e.mjs` proves — and what it does not

**Proves** (real, non-trivial, condition-waited):
- A changed row carries `act-changed`, the amber token in every shown cell in both themes and at 390 px, reads
  "Unsaved", and the count on Save / the tile / the marked rows agree (TC-ACT-33, lines 359-469).
- While a save runs, the rows that save writes have `disabled` hour inputs and tick boxes and read "Saving…", while
  every other row stays editable (lines 200-234, 318-319, 512-514, 544-546).
- Save and the four actions that can start a save are disabled, the explaining line is shown, and a forced click on
  Save produces no extra PATCH (lines 206-216).
- The hold survives leaving the page and coming back (lines 483-495) and is scoped to month+person
  (`time-writing-leave.e2e.mjs:327-389`: the same row key in another month is neither held nor marked).
- The draft rules: a failed row keeps its hours and its mark and is written by the next Save; a Task created whose
  hours failed carries the hours to the new Task's row; the values written are those of the moment Save was pressed
  (lines 272-357, 244-253).

**Does not prove** — and cannot, because the product does not do it: **no write path reads the lock.**
`rowSave` is read in exactly one place, `src/pages/MyActivitiesPage.tsx:112`
(`const rowSave = rowSaveFor(useSyncExternalStore(subscribeRowSave, rowSaveSnapshot), scope)`), and used only to set
`disabled` / the "Saving…" word. `saveAll` (MyActivitiesPage.tsx:280-345), `runClose` (:433-451) and `saveNew`
(:453-481) call `beginRowSave(...)` and then write from their own captured snapshot; none of them consults
`rowSave.keys` before a PATCH. The only real protection against two writes to the same month Task is the shared
background-job id `'activities:save'` in all three functions, i.e. `runInBackground`'s one-job rule (ACT-44), not the
row lock. So the scenario proves the **appearance** of a lock (disabled inputs, one-job guard), not protection:
nothing in it, or anywhere in `e2e/`, writes to a held Task from another surface (Backlog Edit, Bulk actions, a second
browser tab — the lock is module state per tab and per month+person), and nothing would refuse such a write.

## 3. `e2e/fakeGitHub.mjs` and read-only tokens

`fakeGitHub` itself **cannot** present a read-only token: `handle` answers `GET /repos/<owner>/<repo>` with a fixed
`{ permissions: { push: true } }` (line 75) and takes no option to change it. It is, however, **provable in E2E** by
overriding that one route in the scenario, which other suites already do
(`e2e/pi-meeting-pptx.e2e.mjs:340`, `e2e/shell.e2e.mjs:1393`: `{ permissions: { push: false } }`). So the read-only
refusal of this slice (`storyHoursBlock` in `src/storyHours.ts:115`) is unproven by choice, not by impossibility —
see TST-S14B-05. (Correction to the brief's premise: "cannot present a read-only token" holds for the helper, not for
the E2E layer.)

## 4. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TST-S14B-01 | Weak Design | High | e2e/time-writing-row-lock.e2e.mjs:199-216, 498-546; src/timeWritingSave.ts:58-78; src/pages/MyActivitiesPage.tsx:112, 289, 438, 464 | The per-row lock (ACT-41) is proven only as UI disabling. No write path reads `rowSave`; the one effective guard is the shared job id `'activities:save'`. No scenario writes to a held Task from a second surface, so the protection users are told about ("read-only until the save ends") is unverified and, outside this page's own month+person scope, absent. | `rowSaveFor(...)` is read once, at `MyActivitiesPage.tsx:112`, and only feeds `disabled`/"Saving…"; `saveAll` writes from its own `edits` snapshot (`:286-340`) without consulting `rowSave.keys`; all three writers share `runInBackground('activities:save', …)`. The scenario asserts `isDisabled() === true` and a forced Save click (`:215-216`), never a write that bypasses the UI. | Add an E2E that, while a hour PATCH of Task #202 is held, writes the same Task from another surface in the same session (e.g. Backlog → Edit hours, or Bulk actions) and asserts what the app does: either the second write is refused with a reason, or the result after the save is deterministic. If no refusal is intended, say so in ACT-41 and in the test name, so no reader takes "read-only" for a write guard. | High |
| TST-S14B-02 | Weak Design | Medium | e2e/team-capacity-history.e2e.mjs:78 | An assertion that can hardly fail: a row's Plan status is matched against a regex listing four of the five possible statuses, under the comment "imported planned hours: judged by the 50 % rule". It checks nothing about the 50 % rule. | `assert.match(await text(rowOf(page, ada).locator('.pill').first()), /^(Planning not completed\|Capacity\|Balanced\|Overloaded)$/, 'imported planned hours: judged by the 50 % rule')` — Ada has 30 h planned from the history; the expected status is computable and single-valued. | Assert the one expected status for Ada's imported 30 h against her available hours (and the opposite once the threshold is changed), as TC-CAP-55 does for the Azure DevOps rows. | High |
| TST-S14B-03 | Weak Design | Medium | e2e/team-capacity.e2e.mjs:92-99, 119 | Team Capacity's hour arithmetic is checked against figures read from the page itself: `gross` comes from the Full capacity tile, and Available, the Total / team row and both utilizations are derived from it. The scenario would pass with a wrong Full capacity (wrong working days, wrong Funded hours per day, holidays double-counted). | `const gross = Number(await tile(page, 'Full capacity (h)').locator('strong').innerText())`; `await checkTile(page, 'Available (h)', gross - 10)`; `assert.deepEqual(await total.getByRole('cell').allTextContents(), [… String(gross) …, utilText(50 / net * 100) …])`. `e2e/leave-capacity.e2e.mjs:24-25` shows the right pattern: the test computes `workingDays * 8` itself. | Compute the month's working days and `grossHours` in the test (as leave-capacity does) and assert the tile, Available and the Total row against those numbers. | High |
| TST-S14B-04 | Open Item | Medium | e2e/hours-per-story.e2e.mjs (whole file); src/monthTaskAction.ts:12-35; src/components/MonthTasksDialog.tsx:33-36, 75-76 | The user-facing half of BKL-56/BKL-62 has no browser scenario: nothing checks that, with hours per User Story on, a month Task is actually created **under the User Story** (`storyTargetOf` → `addMonthTasks(..., story?.id)`), that the pop-up shows the "tracks hours per User Story" notice and the story's title, or that `existingMonthTasks` then counts only that story's Tasks. Only the Admin toggle and the Git file are covered. | `git grep -l "story-hours\|storyHours" e2e` returns only `hours-per-story.e2e.mjs`, whose two tests end at "saved to Git" / "read only"; `addMonthTasksFor` passes `story?.id` (monthTaskAction.ts:31) and the dialog renders the notice at `MonthTasksDialog.tsx:76` — neither is asserted anywhere in `e2e/`. | Add an E2E against the mocked dev.azure.com: switch Feature #201 on, then from a User Story row add a month Task and assert the POST's `/relations/-` parent is the User Story (not the Feature's Time Writing story), the title is "<Month> | <story title>", and the dialog showed the notice; and a second month for the same story reuses the Task. | High |
| TST-S14B-05 | Open Item | Medium | e2e/hours-per-story.e2e.mjs:54-78; src/storyHours.ts:112-118 | Three of the four refusal branches of `storyHoursBlock` have no scenario: sample data loaded, Git not connected, and a Git token that can only read. Only the role branch (`canEdit`) is covered. The read-only branch is the project constraint "a read-only token writes nothing" and is provable (see §3). | `storyHoursBlock` returns four distinct reasons (`storyHours.ts:113-116`); the only assertion is `member.page.getByText(/Edit the shared Feature setup/)` (line 75). `fakeGitHub.mjs:75` always answers `push: true`, but `e2e/pi-meeting-pptx.e2e.mjs:340` shows the two-line route override that yields `push: false`. | Add the read-only-token case with that route override and assert the exact reason text plus `gh.writes` empty; add a sample-data case asserting the sample reason and no GitHub call. | High |
| TST-S14B-06 | Open Item | Medium | e2e/time-writing-sprint.e2e.mjs:140-162; src/components/MoveTimeWritingItems.tsx:28, 73, 82, 85, 91 | Only the all-success move is covered. No scenario covers: the on-premises refusal ("The Time Writing connection is on-premises (read-only): nothing is moved." — a stated project constraint), no current Sprint found, the iterations read failing, an item skipped because it was moved/closed/removed meanwhile, a failed PATCH with the SPD-10 refresh, or a second move while one runs. | `MoveTimeWritingItems.tsx:28` builds the on-premises reason; `:73` pushes to `skipped`; `:74` to `failed`; `:85` computes the four `stop` reasons; `:91` renders "No current Sprint found." The scenario asserts only `3 of 3 moved` and three identical PATCH bodies. | Add one scenario with the mock answering a changed `iterationPath` for one item and 400 for another, asserting the result text names both and that only the third was written; and one with an on-premises connection asserting the panel's button is disabled with the reason and no PATCH. | High |
| TST-S14B-07 | Open Item | Medium | e2e/time-writing-titles.e2e.mjs:88-146; src/components/FixTimeWritingTitles.tsx:36, 59, 69; src/timeWritingTitleScan.ts:55, 68 | Fix Time Writing titles has E2E for the happy path and the sample refusal only. Uncovered: the "n Features not checked against the title history" warning (`notChecked`, over `scanHistoryLimit`), a rename that fails (the "n not renamed — …" half of the result), the scan itself failing (the error notice), "already being renamed", and the blocked reasons for a missing `work.edit` right or a missing PAT. | `FixTimeWritingTitles.tsx:69` renders the notChecked notice; `:56` builds the failed half of the result; `:59` the already-running error; `:36` the scan error; `:17` the three blocked reasons. The scenario asserts `3 of 3 … renamed` and the disabled button with the sample. | Add a scenario where the mocked `/updates` endpoint fails for one Feature and a PATCH returns 400: assert the preview's unproven row stays unticked, the job result names the failed id, and the unticked story's title in the mock world is unchanged. | High |
| TST-S14B-08 | Open Item | Medium | e2e/team-capacity.e2e.mjs:48-50, 558-609; src/teamCapacity.ts:43-49, 227-228 | The Actuals-not-completed window is exercised only before and inside it, and only for April (a 30-day month). Never asserted: the state **after** the actuals closure, a month locked **early** (MON-07, `actualsLocked` true inside the date range), the `from = last-6` boundary for a 31-day month and February, and the `No capacity` status for a person whose available hours are 0 (e.g. a full month of leave). | `actualsWindow` computes `from` from the month's last day and `open` from `actualsLocked` (`teamCapacity.ts:44-46`); `planStatus`/`actualStatus` return `'No capacity'` at `capacityHours <= 0` (`:227-228`), and `statusTone` has a tone for it (`TeamCapacityPage.tsx:36`). The scenario fixes 20 and 28 April only; `outsideWindow` (July 15) is used as a neutral date and never asserts the pair tile's "—". | Extend TC-CAP-53 with: the same April after the closure (assert the Actuals half reads "—" with the window text), April locked early from Month locks (same), and a February fixture to pin `from` on the 22nd; add a member with 0 available hours and assert both pills read No capacity in the grey tone. | High |
| TST-S14B-09 | Weak Design | Medium | e2e/board-time-writing-bucket.e2e.mjs:22-30, 59 | The scenario checks only internal consistency with sample data: the number of rows is compared with the chip count read from the same filter, after `assert.ok(timeWriting > 0)`. It would pass if the bucket rule put the wrong stories in (both numbers come from one classification), and gives no expected value. | `const timeWriting = await chipCount(bucket)`; `assert.ok(timeWriting > 0, 'Chen Wei has Time Writing User Stories in the sample')`; `assert.equal(await rows.count(), timeWriting)`; `assert.equal(… .work-tw-tag').count(), timeWriting)`. | Assert the expected count (and the expected story ids) from the sample for the chosen person, or build a small fixture world as the other Time Writing scenarios do, and assert that a non-Time-Writing story of the same person is **not** in the bucket. | High |
| TST-S14B-10 | Weak Design | Medium | e2e/holiday-hours.e2e.mjs:17, 105 | The expected write depends on the real calendar day: `planOpen = now.getUTCDate() <= 5` selects which fields the test expects. On days 1-5 only the plan-open branch runs; from the 6th only the plan-locked branch. Each branch is therefore unexercised for most of the month, and a regression in the other one is invisible — unlike the sibling scenarios, which fix the day with `page.clock`. | `const planOpen = now.getUTCDate() <= 5`; `assert.deepEqual(written, planOpen ? { OriginalEstimate: 4, CompletedWork: 4 } : { CompletedWork: 4 }, 'the hours follow the month’s planning lock')`. `e2e/team-capacity.e2e.mjs:50, 565, 572` fix the day with `page.clock.setFixedTime`. | Fix the clock twice in the scenario (a day before and a day after the plan lock) and assert both expected PATCH bodies, so both branches run on every CI run. | High |
| TST-S14B-11 | Open Item | Medium | e2e/backlog.e2e.mjs:362-406 (the only scenario of src/components/MonthTasksDialog.tsx); src/monthTaskAction.ts:41-58, 76-93 | The month-Tasks pop-up has no E2E that reaches Azure DevOps: its one scenario runs on the synthetic sample and asserts only that a background job was listed. Never covered: the override confirmation when the person already has a Task for a month (`overrideConfirmText`, `window.confirm`), the per-month "There is already a Time Writing Task …" note, the hours-right branch (`work.hours` missing → fields disabled, Tasks created without hours), and the failure path that still hands back the Tasks created before the stop (`HierarchyCreationError.createdItems`). | `assert.match(await text(panel), /Time Writing Tasks .* · #\d+/, 'the job is listed …')` is the last assertion; `MonthTasksDialog.tsx:65-66` gates on `window.confirm(overrideConfirmText(existing))`; `:81, 87-88` disable the hour fields; `monthTaskAction.ts:86-89` builds the "Made before it stopped" text. | Add a scenario against the mocked dev.azure.com: a Feature where the person already has this month's Task — assert the row note, the confirm text, that Cancel writes nothing, that OK sends no second POST and one hours PATCH; and a run where the second month's POST returns 400, asserting the job text names the Tasks made before the stop. | High |
| TST-S14B-12 | Open Item | Medium | e2e/month-task-states.e2e.mjs:139-164; e2e/time-writing-leave.e2e.mjs:476-514; src/monthTaskStates.ts:144-152 | Two refusal branches of `monthTaskStatesBlocked` are unproven: `'view-as'` and `'no-right'`. The View as scenario asserts zero writes, but its fixture has no Task due to close or activate, so it would pass if View as were allowed to write. | `monthTaskStatesBlocked` refuses in order sample, view-as, no-right, not-connected, on-premises, not-ready (`monthTaskStates.ts:145-150`). `month-task-states.e2e.mjs` covers sample and on-premises only; `time-writing-leave.e2e.mjs:514` asserts `[azure.patches.length, azure.posts.length] === [0, 0]` on a world whose items are all Active in the current month. | In the month-task-states fixture (which has a Task due to close), start View as and assert the job does not appear and no PATCH arrives; repeat with a role denied the State right. | High |
| TST-S14B-13 | Weak Design | Low | e2e/time-writing-row-lock.e2e.mjs:214-216 | An assertion placed immediately after a click, with nothing waited on: if the disabled Save did start a save, the PATCH would still be in flight when the count is read, so the step can pass for the wrong reason. | `await save.click({ force: true }); assert.deepEqual(hourPatches(azure), [[202, { CompletedWork: 4 }]], 'one PATCH, for A, with Completed Work 4')`. | After the forced click, wait for a condition that would change if a second save had started (e.g. the Save label, or a short `page.waitForFunction` on the mock's recorded request count exposed to the page) before counting; or assert the count again after the held write is released, where several awaits have passed. | Medium |
| TST-S14B-14 | Weak Design | Low | e2e/time-writing-row-lock.e2e.mjs:172, 259 | The plan-lock claim is checked against the page's own earlier reading: `planBefore` is read from the UI and compared with itself after the save. It detects a change caused by the save (useful) but never asserts which state is correct, although the file's header says "Planned (h) is read-only after the month's planning lock (the 5th)". | `const planBefore = await Promise.all([a, b, c, d].map((row) => plan(row).isDisabled()))` … `assert.deepEqual(await Promise.all(…), planBefore, 'Planned (h) is as before the save (the month’s planning lock only)')`. | Fix the clock to a day after the 5th and assert `planBefore` equals `[true, true, true, true]`, so the expected state is named, not inherited. | High |
| TST-S14B-15 | Weak Design | Low | e2e/team-capacity.e2e.mjs:193-215 | The expected row order encodes state carried over from the previous loop iteration (`theme === 'light' ? [ada, sam] : [sam, ada]`, because the light pass sorted the table twice). A reader cannot tell the expectation from the requirement, and a change to the default sort fails the dark pass for the wrong reason. | `const initialOrder = theme === 'light' ? [ada, sam] : [sam, ada]`; the order in the dark pass comes from `await sort.click()` twice at lines 199-200. | Reset the sort (or re-open the page) at the start of each theme pass and expect one order in both. | High |
| TST-S14B-16 | Open Item | Low | src/components/MonthOverview.tsx:52-57, 61-63, 78-85; src/capacity.ts:689-698 | Branches of the month overview that the slice's scenarios never reach and that the external ones (`e2e/shell.e2e.mjs:507-553`) do not assert: the employment note (prorated / not employed / removed / not counted for capacity, i.e. `capacityGap`'s four reasons), the NPRA panel's over-the-maximum pill and its "no maximum set" wording, and the absence donut's empty state. | `MonthOverview.tsx:53-56` renders the four employment sentences; `:62` the `npraOver` danger pill; `:61` the two NPRA wordings by `npraHoursPerMonth > 0`; `capacity.ts:692-697` returns the four gap reasons. `shell.e2e.mjs` asserts the table headers, the four cards and row arithmetic only. | Add a fixture with a joiner mid-month, a removed person, a Lead and a person over the NPRA maximum, and assert each sentence and the pill once. | Medium |
| TST-S14B-17 | Improvement | Low | e2e/time-writing-row-lock.e2e.mjs:48; e2e/time-writing-leave.e2e.mjs:47; e2e/hours-per-story.e2e.mjs:52; e2e/time-writing-titles.e2e.mjs:150-153 | No scenario of this slice waits on time in the forbidden sense: the only timers are failure guards (`within`, 60 s) and condition polls (`until`). Recorded as a positive, with one caveat: `hours-per-story`'s `until` polls the mock every 50 ms for up to 60 s, which under `E2E_CPU_SLOWDOWN=4` spends its budget on polls rather than on the condition; the rAF-based `until` of `time-writing-titles` is the better pattern. | `const within = (promise, what) => … setTimeout(… 60000)` (a guard, not a wait); `const until = async (check, what) => { … await new Promise((resolve) => setTimeout(resolve, 50)) }`. | Keep the guards; align `hours-per-story`'s `until` with the rAF loop of `time-writing-titles.e2e.mjs:150`. | High |

## 5. Re-checked entries of docs/KNOWN-ISSUES.md touching this slice

- **KB-235** (joiners counted before their Time tracking started, CAP-68): recorded fixed — the E2E does cover it
  (`team-capacity.e2e.mjs:122-129`: no joiner row in April, one row in May, "saved as joy EXAMPLE"). Found consistent.
- **KB-239 / KB-240** (standard deductions, v3 the default): recorded fixed — covered
  (`team-capacity.e2e.mjs:62-99`: 10 h deductions, Available = gross − 10, v3 marked Default). Consistent, though the
  figures rest on the page's own gross (TST-S14B-03).
- **LIM-210** (planned leave keeps lowering the capacity): recorded as an accepted limitation — matches the code
  (`capacity.ts:459` `const own = work || planned`) and is covered by `leave-capacity.e2e.mjs:68-71`. Still accurate.
- **OI-05** (invalid stored capacity values replaced silently): recorded open — still open; the normalizers
  (`capacity.ts:180-208`) drop bad values without a message and no E2E touches it. Out of E2E reach by nature.
- **KB-248** (publish target id) is referenced from Team Capacity but belongs to the publish slice; not re-checked here.

## 6. Not covered

- `src/cpReporting.ts`: none of the twelve scenarios of this pass touches CP release reporting. Browser coverage, if
  any, lives in `e2e/documents-and-data.e2e.mjs` and `e2e/cumulative-releases.e2e.mjs`, which are outside this pass —
  **not verified**, so no judgement on CP reporting's E2E coverage is offered here.
- Unit tests (`tests/*.test.mjs`) for every file of the slice: excluded by the brief (pass A).
- No scenario was executed: the brief forbids running the E2E suite, so each finding is a reading of the code and the
  test. TST-S14B-13's race and TST-S14B-01's concurrency gap would be confirmed by running the suggested scenarios.
- `src/leaveGuard.ts` is covered end to end by `time-writing-leave.e2e.mjs` (every cause: page, month, person, tour,
  plus the browser's own `beforeunload`, Keep/Escape/×/Discard and the running-save sentence). I found no gap in it;
  the one state it never shows is a `count` changing while the question is open — judged not worth a scenario.

## 7. Counts

By severity: High 1 · Medium 11 · Low 5 (total 17).
By category: Weak Design 8 · Open Item 8 · Improvement 1 · Bug 0 · Future Item 0.
