# S18 — PI meeting (data, prepare, arrange, layout, settings, deck UI) — review-tester

Role: review-tester (read-only). Method: every source and test file below read in full; each exported function / branch mapped to the
test that reaches it; **mutation testing** in a scratch copy (`/tmp/claude-0/s/308997833259/scratchpad/s18mut`, a copy of `src`,
`tests`, `e2e`; `/home/user/Test` untouched). 60 mutants were written; 58 applied (M54 did not match; M03 re-applied in batch 2). Each was run against the 11 slice
test files, and each survivor again against the 13 other unit-test files that import the slice (pi-meeting-exec, -deck, -pptx,
-html-template, -deck-text, -template-text, meeting-writes, epic-owners, pi-review*, tool-validations …). E2E was **not** run
(brief: do not run the E2E suite); E2E findings rest on reading the code.

Baseline: `node --test` on the slice tests — 141 tests pass (glob pi-meeting*).

## 1. Coverage list

- src/piMeeting.ts — read in full
- src/piMeetingData.ts — read in full
- src/piMeetingPrepare.ts — read in full
- src/piMeetingSources.ts — read in full
- src/piMeetingTeam.ts — read in full
- src/piMeetingText.ts — read in full
- src/piMeetingFile.ts — read in full
- src/piMeetingSlides.ts — read in full
- src/piMeetingMoved.ts — read in full
- src/piMeetingEpicReleases.ts — read in full
- src/piMeetingArrange.ts — read in full
- src/piMeetingLayout.ts — read in full
- src/usePiMeeting.ts — read in full
- src/pages/PiMeeting.tsx — read in full
- src/components/PiMeetingDeck.tsx — read in full
- src/piMeetingSettings.ts — read in full
- src/components/PiMeetingSettingsPanel.tsx — read in full
- tests/pi-meeting.test.mjs — read in full
- tests/pi-meeting-arrange.test.mjs — read in full
- tests/pi-meeting-groups.test.mjs — read in full
- tests/pi-meeting-history.test.mjs — read in full
- tests/pi-meeting-layout.test.mjs — read in full
- tests/pi-meeting-moved.test.mjs — read in full
- tests/pi-meeting-prepare.test.mjs — read in full
- tests/pi-meeting-sources.test.mjs — read in full
- tests/pi-meeting-teams.test.mjs — read in full
- tests/pi-meeting-epic-releases.test.mjs — read in full
- tests/pi-meeting-feature-texts.test.mjs — read in full
- e2e/pi-meeting.e2e.mjs — read in full
- e2e/pi-meeting-arrange.e2e.mjs — read in full

Also consulted (not part of the slice, read only where cited): docs/TEST-PLAN.md lines 484, 3247, 3331, 3472, 3505, 3507;
docs/KNOWN-ISSUES.md (PI-meeting rows); e2e/pi-review-advice.e2e.mjs:120-131; src/piReview.ts:215, 375.

## Mutation results (raw)

| Mutant | Location | Change | Slice tests | Other unit tests |
|---|---|---|---|---|
| M01 | piMeeting.ts:156 | `'Partly'` never counted as partly | SURVIVED | SURVIVED |
| M02 | piMeeting.ts:200 | Summary "n not reviewed" drops unread | SURVIVED | SURVIVED |
| M03 | piMeeting.ts:200 | Summary Reviewed tile = reviewed + none | SURVIVED | SURVIVED |
| M04 | piMeeting.ts:217 | Summary by Epic "Not reviewed" drops unread | SURVIVED | SURVIVED |
| M05 | piMeeting.ts:201 | Summary "Move: Yes" tile adds Partly | SURVIVED | SURVIVED |
| M06 | piMeeting.ts:154 | error counted as none | killed | — |
| M07 | piMeeting.ts:184 | title-slide warning ignores read errors | SURVIVED | SURVIVED |
| M08 | piMeeting.ts:212 | Summary by Epic with one Epic | SURVIVED | SURVIVED |
| M09 | piMeeting.ts:375 | divider not-reviewed drops unread | killed | — |
| M10 | piMeeting.ts:112 | move reason kept for any move value | SURVIVED | SURVIVED |
| M11 | piMeeting.ts:760 | save-block order changed | SURVIVED | SURVIVED |
| M12 | piMeeting.ts:752 | meta count `!== 5` → `> 5` | SURVIVED | SURVIVED |
| M13 | piMeeting.ts:737 | `ping` removed from navigating attributes | SURVIVED | SURVIVED |
| M14 | piMeeting.ts:287 | offline list unsorted | SURVIVED | SURVIVED |
| M15 | piMeetingData.ts:93 | Done not closed | killed | — |
| M16 | piMeetingData.ts:75 | span end exclusive | killed | — |
| M17 | piMeetingData.ts:98 | carried forward = moveValue !== 'No' | SURVIVED | SURVIVED |
| M18 | piMeetingData.ts:84 | month rule 1st instead of 15th | killed | — |
| M19 | piMeetingData.ts:414 | tooEarly `<` → `<=` | SURVIVED | SURVIVED |
| M20 | piMeetingData.ts:420 | previous PI closed ignores its dates | SURVIVED | SURVIVED |
| M21 | piMeetingData.ts:415 | previous unread ignores errors | SURVIVED | SURVIVED |
| M22 | piMeetingData.ts:419 | previous ad-hoc = all | SURVIVED | killed (pi-meeting-exec) |
| M23 | piMeetingData.ts:137 | carry streak continues on Partly / not given | SURVIVED | SURVIVED |
| M24 | piMeetingData.ts:429 | streak ≥ 1 | killed | — |
| M25 | piMeetingData.ts:226 | missing history months' capacity counted | SURVIVED | SURVIVED |
| M26 | piMeetingData.ts:188 | team cut-off `<` → `<=` | SURVIVED | SURVIVED |
| M27 | piMeetingPrepare.ts:103 | "could not be read" note never set | SURVIVED | SURVIVED |
| M28 | piMeetingPrepare.ts:131 | Scrum Masters also with sample data | SURVIVED | SURVIVED |
| M29 | piMeetingPrepare.ts:64 | previous PI also in scoped build | killed | — |
| M30 | piMeetingPrepare.ts:73 | long-running candidates read in scoped build | SURVIVED | SURVIVED |
| M31 | piMeetingPrepare.ts:121 | exec in scoped build | killed | — |
| M32 | piMeetingSources.ts:173 | bulk-creation Epic ignored for classification | SURVIVED | SURVIVED |
| M33 | piMeetingSources.ts:168 | Windchill stream read | killed | — |
| M34 | piMeetingTeam.ts:236 | Team counts any child type | SURVIVED | SURVIVED |
| M35 | piMeetingTeam.ts:274 | Story reviews unsorted | SURVIVED | SURVIVED |
| M36 | piMeetingText.ts:309 | Unassigned not last | killed | — |
| M37 | piMeetingFile.ts:335 | folder/file PI mismatch accepted | killed | — |
| M38 | piMeetingFile.ts:326 | "-2" suffix dropped | killed | — |
| M39 | piMeetingMoved.ts:36 | name-order fallback inverted | SURVIVED | SURVIVED |
| M40 | piMeetingMoved.ts:99 | unread history not counted | killed | — |
| M41 | piMeetingEpicReleases.ts:180 | average ÷ rows | killed | — |
| M42 | piMeetingEpicReleases.ts:202 | "Not read" streams dropped | killed | — |
| M43 | piMeetingArrange.ts:411 | identical arrangement by someone else = "kept" | SURVIVED | SURVIVED |
| M44 | piMeetingArrange.ts:324 | hiding a setup-hidden section shows it | SURVIVED | SURVIVED |
| M45 | piMeetingArrange.ts:455 | Product Owner Epic scope dropped | killed | — |
| M46 | piMeetingArrange.ts:327 | Title item can be hidden | SURVIVED | SURVIVED |
| M47 | piMeetingArrange.ts:405 | blocked deck may save | killed | — |
| M48 | piMeetingLayout.ts:161 | total row may overflow | SURVIVED | SURVIVED |
| M49 | piMeetingSettings.ts:327 | PI-name rule of usesTitlePage | SURVIVED | killed (pi-meeting-deck) |
| M50 | piMeetingSettings.ts:621 | long-running `<` → `<=` | SURVIVED | killed (pi-meeting-exec) |
| M51 | piMeetingSettings.ts:573 | merge ignores mineLater | SURVIVED | killed (pi-meeting-exec) |
| M52 | piMeetingSettings.ts:632 | footer change not named | SURVIVED | SURVIVED |
| M53 | piMeetingSlides.ts:395 | missing kind placed first | SURVIVED | killed (deck, pptx) |
| M55 | piMeeting.ts:205 | "No Feature has a review" never shown | SURVIVED | SURVIVED |
| M56 | piMeeting.ts:158 | no-advice counted offline | killed | — |
| M57 | piMeeting.ts:156 | next PI name ignored | killed | — |
| M58 | usePiMeeting.ts:414 | unticked copy still saved | killed (source-text grep only) | — |
| M59 | usePiMeeting.ts:416 | 5 MB Git cap not enforced | SURVIVED | SURVIVED (E2E not run) |
| M60 | usePiMeeting.ts:457 | deck opened after PI switch | SURVIVED | SURVIVED (E2E not run) |

Totals: 58 applied; 22 killed by slice tests; of the 36 slice survivors 5 are killed by other unit tests; **31 survive every unit test**.

## 2. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| TST-S18-01 | Open Item | High | src/piMeeting.ts:195-206, 207-218; tests/pi-meeting.test.mjs:39-61 | The Summary and Summary-by-Epic slides that management reads are never asserted. TC-PIR-42 says "the counts of the Summary", but its test checks only `meetingCounts()`. No unit or E2E test checks a tile value or detail of the Summary slide, or a cell of Summary by Epic other than "Features" (groups.test:394). | Mutants M02 (`${counts.none}` in place of `none + unread`), M03 (Reviewed tile = reviewed + none), M04 (Summary-by-Epic "Not reviewed" drops unread) and M05 (Yes tile adds Partly) survive all unit tests. The one E2E check, e2e/pi-review-advice.e2e.mjs:129, asserts only Discuss=2 and Offline=1. | Add a test "Summary tiles: independent expected figures". It builds a fixture of 8 Features with a known mix (2 Yes with 2 named next PIs, 1 No, 1 Partly, 1 not given, 1 none, 1 unread, 1 error). It then parses the Summary slide's `<dt>/<strong>/<small>` and asserts the hand-written values: Features 8, Reviewed 5 / "3 not reviewed (2 Discussions not read)", Yes 2 / "1 to PI 27.1, 1 to PI 27.2", No 1 / "1 partly, 1 not given", Discuss n, Offline n. Do the same for every column of a Summary-by-Epic row. | High |
| TST-S18-02 | Open Item | High | src/piMeetingData.ts:98; tests/pi-meeting-groups.test.mjs:95-108; tests/pi-meeting-moved.test.mjs:147-150 | "Carried forward" (Executive summary, Features per group, person dividers, previous PI) is proven only with reviews whose Move value is Yes or No. No fixture has a reviewed Feature with Move = Partly or no Move value. | Mutant M17 `moveValue !== 'No'` (Partly and "not given" counted as carried forward) survives all unit tests. Every review in the fixtures is Yes/No (groups.test:38-40, moved.test:125-127). | Add a test to TC-PIR-100 / TC-PIR-96: Features reviewed Partly and with no Move value plus one Yes, and assert `groupCounts(...).carried === 1` and `features.filter(carriedForward)` = [the Yes one]. | High |
| TST-S18-03 | Open Item | High | src/piMeetingData.ts:420 | The previous PI's "Closed" figure (PI-over-PI trend) is never checked against its date window. A count of every Closed/Done Feature, whenever it closed, passes every test. | Mutant M20 `features.filter((f) => isClosedState(f.state))` survives all unit tests (slice, pi-meeting-exec, pptx …). | Add a test "PIR-52: previous PI Closed counts only closures inside its dates". Previous-PI Features: one Closed inside PI 26.3, one Closed the day after its end, one Done before its start. Assert `exec.previous.closed === 1`. | High |
| TST-S18-04 | Open Item | Medium | src/piMeetingData.ts:131-142 | Repeat carry-overs: the streak is proven only for Yes and for a missing review. A Partly or not-given review in an earlier PI that continues the streak is not caught. | Mutant M23 (`=== 'No'` in place of `!== 'Yes'`) survives all unit tests. | Add a test to TC-PIR-96: `carryStreak(discussion with PI 26.4 Yes and PI 26.3 Partly, …, ['PI 26.4','PI 26.3'])` deepEquals `['PI 26.4']`. | High |
| TST-S18-05 | Open Item | Medium | src/piMeeting.ts:156; tests/pi-meeting.test.mjs:50 | The Partly branch of `meetingCounts` is never reached. The expected `partly: 0` holds whether Partly is counted or not. | Mutant M01 (`'Partial'`) survives. No slice fixture contains a Partly answer (grep: only feature-texts' unrelated "Partly done" field). | Extend the TC-PIR-42 fixture with one "shifted …: Partly" review. Assert `partly: 1`, `noMove` unchanged and `carriedForward(...) === false`. | High |
| TST-S18-06 | Weak Design | Medium | tests/pi-meeting-history.test.mjs:93-94; src/piMeetingData.ts:226 | The assertion "September's capacity is not set against hours never recorded" cannot fail. In this fixture September has no person-month row, so counting it or not gives the same capacity. | Mutant M25 `const counted = rows` (the filter removed) survives every unit test. | Give the fixture a person with a capacity row in the missing month (e.g. Azure DevOps hours in Sep before the cut-off). Assert a hand-computed `utilization.capacity` (Oct + Nov working-day hours) that is lower than the total with Sep. | Medium |
| TST-S18-07 | Open Item | Medium | src/piMeetingPrepare.ts:95-106 | The real read path of `prepareMeeting` (config ≠ null) is not unit-tested. Every test passes `config: null`. The notes "n Discussions could not be read", "… of the previous PI or of long-running Features could not be read", the story-read failure note and the history-read reasons (`access` / `rate-limit`) are never asserted. Only E2E TC-PIR-46 runs reads, and all of them succeed. | Mutant M27 (`if (false) readNote = …could not be read`) survives every unit test. `git grep "could not be read: listed"` finds no test. | Add a prepare test with a config whose `requestAzure` stub refuses one Discussion (500) and one history (403). Assert the readNote word for word (" 1 Discussion could not be read: listed as not reviewed. 1 Feature now in a later PI … (access to the history was refused): left out.") and the Feature's status `error`/`unread`. | High |
| TST-S18-08 | Open Item | Medium | src/usePiMeeting.ts:342-515; src/components/PiMeetingDeck.tsx | No unit test imports the hook or the deck component. Their failure paths are proven nowhere: template read failure note (384), the 5 MB Git cap (416), Git write failure "Not saved to Git" (424-426), saved-list error (362), Open of a non-app file (501), pop-up-blocked fallback (502), "built but not opened" after a PI switch (457), and the deck's "slides could not be built" (166). | Mutants M59 (cap removed) and M60 (`if (false)` on the PI-switch check) survive every unit test. `git grep` finds none of these messages in tests/ or e2e/. | Add E2E scenarios: (a) a fake GitHub that rejects the meeting PUT → notice "Not saved to Git: …"; (b) a saved file in Git edited to an unknown script hash → Open shows "was not built by this version"; (c) switch the PI while Open PI Meeting builds → Background jobs says "built but not opened" and no dialog opens. | High |
| TST-S18-09 | Bug | Medium | docs/TEST-PLAN.md:3472; tests/pi-meeting-arrange.test.mjs:284-300 | Traceability truth: the test cited for TC-PIR-192 is named "… a build that ends after the switch is not opened", but it calls only `deckFor(deck, …)` with a hand-made object. The hook's check that a finished build is not opened (`usePiMeeting.ts:457`) is not exercised. | Mutant M60 disables that check and every test still passes. The TEST-PLAN row admits it only as a manual "Browser check". | Rename the unit test to what it proves, or add the E2E of TST-S18-08(c) and cite it. | High |
| TST-S18-10 | Weak Design | Medium | tests/pi-meeting-arrange.test.mjs:389-418; tests/pi-meeting-groups.test.mjs:397-407 | Several tests cited as requirement evidence (TC-CON-111, TC-PIR-213, TC-PIR-214, TC-PIR-225) only grep the source text, e.g. `assert.match(hook, /if \(!copy\) return finish\(/)`. They pass whatever that line does at run time (e.g. if it were moved after the Git write) and fail on a harmless rename. | arrange.test:397-401, 405-408, 412-417; groups.test:404-406. M58 was killed only by this grep. Moving the line after `writeMeeting` would not be caught. | Replace them with behaviour tests: extract `deliver`'s Git-copy decision into a pure function, or add an E2E that unticks the box and asserts `gh.writes` has no new meeting (arrange.e2e:171-175 already does this — cite it instead). For TC-PIR-213 keep `tsc -b` as the evidence. | High |
| TST-S18-11 | Open Item | Medium | src/piMeetingArrange.ts:321-325 | Hiding a section that is hidden in the setup and was shown again for this meeting (untick Show on a `bySetup` row) is untested. If it breaks, the Show tick box does nothing for such rows. | Mutant M44 (`shown: bySetup ? [...shown, section] : shown`) survives all tests. The tests only call `showSection(value, 'kind:learnings', true, true)`. | Add to TC-PIR-181: `showSection(showSection(empty, 'kind:learnings', true, true), 'kind:learnings', false, true)` deepEquals the empty arrangement, and `meetingSlides` has no `learnings` slide. | High |
| TST-S18-12 | Open Item | Medium | src/piMeetingTeam.ts:236 | The Team of a Feature counts only User Stories and Tasks. No fixture has another child type (Bug, nested Feature), so a change that books their assignees and hours into the Team is not caught. | Mutant M34 (type filter removed) survives all tests. The fixtures at groups.test:264-271 hold only User Story / Task children. | Add a Bug child with an assignee and a month Task under it. Assert the Bug's assignee is absent from `featureTeams(...).get(201)`. | High |
| TST-S18-13 | Open Item | Medium | src/piMeetingSources.ts:173-175 | The bulk-creation Epic used to classify a stream's releases (the first branch of the Epic choice) is never reached. Only the custom "Platform" stream (not a bulk stream) is tested. | Mutant M32 (`const bulk = undefined`) survives all tests. | Add to TC-PIR-243: a DP stream with fetched data, a bulk Epic set in `releaseSourceSettings.bulkEpics` that has a classification list, and a mapped Epic with a different list. Assert `classify('2.1')` uses the bulk Epic's rule. | High |
| TST-S18-14 | Open Item | Medium | src/piMeetingMoved.ts:32-37 | `isLaterPi`'s fallback for PI names without numbers is untested. Inverting it decides wrongly which Features are moved candidates. | Mutant M39 (`> 0` → `< 0`) survives all tests. Every test PI has a number. | Add to TC-PIR-93: `isLaterPi('p\\Release B', 'p\\Release A') === true` and `movedCandidates` for such paths. | High |
| TST-S18-15 | Open Item | Medium | src/piMeetingData.ts:414 | The boundary "previous PI ended before PI Review starts" is untested: a PI ending on the start day (`end === start`) can be treated either way. | Mutant M19 (`<=`) survives all tests. moved.test:161 uses start 2026-09-10 against an end of 2026-09-06 (4 days apart). | Add `execOf({ start: '2026-09-06' })` (= PI 26.3's last day). Assert `previous.why.carried` has no "ended before PI Review starts" and `carried` follows the reviews. | High |
| TST-S18-16 | Open Item | Low | src/piMeeting.ts:184, 192 | The title-slide warning "n Discussions were not read" is asserted only when every Feature is unread (pi-meeting.test:104). Read errors are never shown to be counted. | Mutant M07 (errors left out) survives. The default fixture has 1 error + 1 unread, and its title text is not asserted. | Assert `slidesOf(meetingOf())[0].body` matches /2 Discussions were not read/. | High |
| TST-S18-17 | Open Item | Low | src/piMeeting.ts:112 | The Move reason (`moveReason`, {ReasonForNotCompletingFeature}) is never proven to be dropped for No / Partly answers that carry text. | Mutant M10 (condition reduced to `split.moveRest`) survives all tests. The fixtures' No answers have no rest. | Add a review "shifted …: No — scope fixed" and assert `review.moveReason === undefined`. | High |
| TST-S18-18 | Open Item | Low | src/piMeeting.ts:745-754 | `isMeetingHtml` is the gate before a Git file is opened in the app's origin. Two of its checks are unproven: a file with fewer than five meta elements, and the attribute list (e.g. `ping`). | Mutants M12 (`!== 5` → `> 5`) and M13 (`ping` removed) survive all tests. | Add to TC-PIR-208: a file with the `viewport` meta removed → false; `<button ping="https://x.invalid">` after `<main>` → false. | Medium |
| TST-S18-19 | Open Item | Low | src/piMeetingArrange.ts:404-413, 326-330 | `saveArrangement`'s rule "the same arrangement saved by someone else counts as saved" (its comment at 410) and `showItem`'s Title guard are untested. | Mutants M43 (`keptNewer = result.text !== text`) and M46 (guard removed) survive. | Test: a target returning `serializeArrangement(pi, value, 'Ken Ito')` → `keptNewer === false`. Test: `showItem(v, titleSection, 'slide:x', false)` returns `v`. | High |
| TST-S18-20 | Open Item | Low | src/piMeeting.ts:205, 212, 287; src/piMeetingTeam.ts:274; src/piMeetingLayout.ts:161; src/piMeetingSettings.ts:632; src/piMeetingPrepare.ts:73,131 | Smaller branches that no test reaches: the "No Feature has a review" line (M55), Summary by Epic left out with one Epic (M08), the offline list order (M14), the Story review order (M35), the total row moved to the next part (M48), the "footer" change in the commit message (M52), the long-running read skipped in a scoped build (M30), and no Scrum Masters with sample data (M28). | Each mutant survives every unit test. | Add one assertion per branch, each with an expected value written in the test. | High |
| TST-S18-21 | Weak Design | Low | tests/pi-meeting-groups.test.mjs:319-320; tests/pi-meeting-history.test.mjs:73-76 | Self-comparison checks. "Story reviews never count" compares `meetingCounts(withStories)` with `meetingCounts(features)` and the Completion slide with itself; `meetingCounts` never reads `storyReviews`, so these cannot fail. Utilization percent and capacity are compared with `totals(personMonths(...))`, the same functions production calls. Agreement with the Dashboard is the requirement, but no hand-computed percentage proves the formula. | Code reading: piMeeting.ts:150-161 has no reference to storyReviews; piMeetingData.ts:204-229 calls the same `personMonths`/`totals`. | Assert the absolute figures: `meetingCounts(withStories).reviewed === 7`. For utilization, write out one month's capacity in the test (working days × 8 h × people) and the expected percent. | High |
| TST-S18-22 | Bug | Low | docs/TEST-PLAN.md:3331 | Traceability truth: TC-PIR-91 cites the test "PIR-86, PIR-88: without groups the deck is exactly as before — the same slides, no Agenda, no sections". The test in tests/pi-meeting-teams.test.mjs:164 is now named "PIR-86, PIR-88, PIR-166: without groups — no Agenda, no Features per group, no group names; the sections per person stay", and it asserts that the sections stay. The cited name and its description ("no sections") no longer exist or hold. | TEST-PLAN.md:3331 vs tests/pi-meeting-teams.test.mjs:164. | Update the citation to the current test name and behaviour. Not verified whether `scripts/traceability.mjs --check` matches test names. | High |
| TST-S18-23 | Open Item | Low | e2e/pi-meeting.e2e.mjs:105-230 | The UAT E2E (TC-PIR-46) checks the slide titles, navigation and offline safety, but no figure. The Summary of 3 Features (1 Discuss + Yes, 1 no advice, 1 not reviewed) is never compared with an expected count, so a wrong Summary passes the UAT scenario. | Lines 139-148 collect titles only. TEST-PLAN TC-PIR-42 leaves "the Summary's tiles match" to a manual browser check. | In the E2E, go to the Summary slide and assert /Features in the PI 3 .*Reviewed 2 1 not reviewed.*Move to next PI: Yes 1 1 to PI 2027\.1/ (values written from the fixture, not read from the page). | High |

### Positive evidence (re-checked, not findings)
- `meetingCounts` is asserted against a hand-written expectation (tests/pi-meeting.test.mjs:50). `groupCounts` uses hand-computed boundary cases: created the first day / the day before, closed the last day / the day after, Done, and Resolved with a Closed Date (tests/pi-meeting-groups.test.mjs:95-108). The previous PI's carried figure and the moved-once rule are checked against independent numbers (moved.test:149-164). Mutants M06, M09, M15, M16, M18, M24, M56, M57 are killed.
- Older-format files: a meeting built by an earlier released script (TC-PIR-238, pi-meeting.test:221-237), an older settings object or file (teams.test:170-178, groups.test:331-336), retired slide kinds (groups.test:201-203) and arrangement schema/PI mismatches (arrange.test:88-105, 335-358) are all covered. `piMeetingFile.ts` holds only paths and names, with no file format of its own. Its path round trip (`meetingPath` → `isMeetingPath` → `meetingBuiltOf`, "-2" suffix, 40-character slug) is covered, and mutants M37 and M38 are killed.
- KNOWN-ISSUES re-checked against the tests: KB-179 (deckFor / save to the deck's PI — unit-proven, but the hook's open check is not, see TST-S18-09), KB-180 and KB-181 (stale save / blocked save — proven through the real queued write and fake GitHub, M47 killed), KB-182 (slug — proven), KB-207 (scope required — proven only by source grep and tsc, see TST-S18-10), KB-177 (deck build failure notice — no test reaches it, see TST-S18-08). docs/CODE-REVIEW-BACKLOG.md has no PI-meeting entry (grep found none).
- Known theme "tests that check the page against itself": instances in this slice are TST-S18-21. Theme "read-only token simulated in E2E": the slice E2E never overrides the GitHub route for a read-only token or a refused write (see TST-S18-08).

## 3. Counts

By severity: Critical 0 · High 3 · Medium 12 · Low 8 (total 23).
By category: Bug 2 · Open Item 18 · Weak Design 3 · Improvement 0 · Future Item 0.

Mutation: 58 applied (60 written; M54 did not apply), 22 killed by the slice tests, 36 survived the slice tests, 31 survived every unit test.

## Not covered
- E2E suites were not run (brief). E2E conclusions (TST-S18-08, -23) rest on reading e2e/pi-meeting*.e2e.mjs and on `git grep` for the messages.
- PiMeetingSettingsPanel.tsx (editor save, problem notices, group editor) is exercised by e2e/admin-seven-pages.e2e.mjs and e2e/pi-meeting-executive.e2e.mjs, which are outside this slice. That coverage is not verified line by line here.
- No memory notes were used. Nothing in this report came from memory.
