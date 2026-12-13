# S20 — PI review: form, setup, bulk, writer, narratives — review-tester, pass A (unit tests only)

## 1. Coverage list

Source:
- src/piReview.ts — read in full
- src/piReviewPost.ts — read in full
- src/piReviewSetup.ts — read in full
- src/piReviewBulk.ts — read in full
- src/piReviewOldFormat.ts — read in full
- src/piReviewStart.ts — read in full
- src/piReviewWriter.ts — read in full
- src/piFormBlock.ts — read in full
- src/piFormCore.ts — read in full
- src/usePiFormSetup.ts — read in full
- src/components/PiFormSetupPanel.tsx — read in full
- src/pages/PiReviewPage.tsx — read in full
- src/pages/PiReviewForm.tsx — read in full
- src/pages/PiReviewSetupPage.tsx — read in full
- src/pages/MyPiReviewPage.tsx — read in full
- src/pages/OldFormatParts.tsx — read in full
- src/pages/BulkReviewDialog.tsx — read in full
- src/pages/usePiChoice.ts — read in full

Unit tests:
- tests/pi-review.test.mjs — read in full
- tests/pi-review-advice.test.mjs — read in full
- tests/pi-review-bulk.test.mjs — read in full
- tests/pi-review-edit.test.mjs — read in full
- tests/pi-review-form.test.mjs — read in full
- tests/pi-review-heading.test.mjs — read in full
- tests/pi-review-old-format.test.mjs — read in full
- tests/pi-review-setup.test.mjs — read in full
- tests/pi-review-start.test.mjs — read in full

Read for context only (outside the slice, to check the write guards): src/azureClient.ts lines 195–270, src/useGitStorage.ts lines 115–130 and 596–615, src/meetingWrites.ts lines 1–40, tests/sample-guard.test.mjs, tests/view-as.test.mjs lines 25–42.

## Method

- Baseline: the 9 slice test files, 101 tests, all pass (copy of the repository in the scratchpad).
- Mutation testing on a scratchpad copy (`/tmp/claude-0/s/308997833259/scratchpad/s20mut`, `s20full`, `s20full2`; scripts in `/tmp/claude-0/s/308997833259/scratchpad/s20tools`). Each mutant replaces one expression; killed = at least one test fails.
- **131 mutants applied** (128 in slice source, 3 in the transport guard `src/azureClient.ts` to check whether the PI-review refusal paths are proven). Against the 9 slice test files: **78 of 128 slice mutants survived** (2 of them equivalent: P21, P33). The first 40 survivors were re-run against the 45 test files that touch the slice or the Azure client: only P08 (by an epic-owners / transport test) and P36 (by tests/epic-owners.test.mjs) were killed there; the rest still survive. The remaining survivors (O10…W06, the setup, start, core and writer mutants) were not re-run against the wider suite (time) — their survival is proven only against the slice tests. Transport mutants were run against the full unit suite: A01 (View as) and A03 (on-premises) killed, **A02 (sample) survived**.
- The earlier slices' pattern holds here: the pure modules are well tested for their main rules (heading match, split, next PI, None tick boxes, rights strings), but the hook / page layer (`piReviewWriter.ts`, `usePiFormSetup.ts`, `piFormCore.ts`, `usePiChoice.ts`, all 7 .tsx files) has **no behavioural unit test at all** — `piReviewWriter.ts` and two pages are only read as source text with regexes.

Mutant table (S = survived against slice tests; F = also survived the wider re-run; K = killed):

| ID | File | Mutation | Result |
|---|---|---|---|
| P01–P03, P05 | piReviewPost.ts:216–222 | drop View as / sample / roles-not-loaded / on-premises reason | K |
| P04 | piReviewPost.ts:221 | `catch { cloud = false }` → `true` (fail open on a bad URL) | S, F |
| P06, P07 | piReviewPost.ts:232–233 | drop `work.comment` / epic-owner branch | K |
| P08 | piReviewPost.ts:407 | postReview: no length cap | S (killed in wider suite) |
| P09 | piReviewPost.ts:407 | postReview accepts empty text | S, F |
| P10, P11 | piReviewPost.ts:409, 419 | accept a response without a numeric id | S, F |
| P12 | piReviewPost.ts:417 | updateReview: no empty/length check | S, F |
| P13 | piReviewPost.ts:339 | reviewFormProblems: no 30,000-character check | S, F |
| P14 | piReviewPost.ts:350 | read-back: reviewed PI never compared | S, F |
| P15 | piReviewPost.ts:352 | read-back: Move reason and Moves to never compared | S, F |
| P16 | piReviewPost.ts:367 | formSetupProblems: one round instead of one per option | S, F |
| P17, P18, P22, P26, P28–P32, P34, P37, P38 | piReviewPost.ts | various | K |
| P19 | piReviewPost.ts:468 | stale read's **error** overwrites the newer read | S, F |
| P21 | piReviewPost.ts:308 | heading not escaped | S (equivalent: heading is always "Feature Review for PI n.n") |
| P23, P24 | piReviewPost.ts:96, 122 | accept finish < start | S, F |
| P25 | piReviewPost.ts:139 | leftOutNote `more > 0` → `>= 0` | S, F |
| P33 | piReviewPost.ts:333 | `reviewLines(value).length` → `value` | S (equivalent: value is trimmed) |
| P36 | piReviewPost.ts:207 | sameEmail case-sensitive | S (killed by tests/epic-owners.test.mjs) |
| R01 | piReview.ts:123 | drop the 1 s floor of the 429 wait | S, F |
| R02, R07, R10–R12, R14–R16, R19, R20, R22, R23 | piReview.ts | various | K |
| R03 | piReview.ts:123 | retry although another worker stopped the run | S, F |
| R04 | piReview.ts:125 | access stop does not call onError | S, F |
| R05, R06 | piReview.ts:132–133 | unread not sorted; workers not capped | S, F |
| R08 | piReview.ts:48 | epicOf cycle guard weakened | S, F |
| R09 | piReview.ts:509 | keyword split drops the heading's PI | S, F |
| R13 | piReview.ts:13 | isRemoved case/space sensitive | S, F |
| R17 | piReview.ts:494 | Move value with two Move sentences | S, F |
| R24 | piReview.ts:98 | setDiscussion does not bump the version | S, F |
| B01, B03, B11–B13, B16 | piReviewBulk.ts | various | K |
| B02 | piReviewBulk.ts:214 | 429 / refused PAT on the pre-write read not passed on | S, F |
| B04 | piReviewBulk.ts:206 | a refused PAT on a write does not stop the run | S, F |
| B05 | piReviewBulk.ts:229 | stop reason always "429" | S, F |
| B06 | piReviewBulk.ts:245 | a run with only "not read back" notes reported as not failed | S, F |
| B07 | piReviewBulk.ts:62 | stale `replace` kept when the row no longer has mine | S, F |
| B08 | piReviewBulk.ts:99 | old-format comment used for "others" | S, F |
| B09 | piReviewBulk.ts:131 | composeRow keeps noTexts | S, F |
| B10 | piReviewBulk.ts:255 | inBulkJob always false | S, F |
| B14 | piReviewBulk.ts:164 | problems computed for blocked/unchanged rows | S, F |
| B15 | piReviewBulk.ts:57 | shared PI from the page PI only | S, F |
| O04–O07, O09, O12 | piReviewOldFormat.ts | various | K |
| O01–O03, O08 | piReviewOldFormat.ts:47, 105, 111, 170 | length cap; move sentence appended with a Move heading; last move sentence wins; search `more` boundary | S, F |
| O10, O11, O13 | piReviewOldFormat.ts:85, 149, 120 | empty-match guard; convertBlock page check; tie sort | S |
| S01–S20, S23–S25 | piReviewSetup.ts:113–188, 209, 219, 263, 261, 90 | duplicate id, custom id, label/help/heading limits and newlines, heading end char, options count/length/characters, longtext options/default, schema 1 + meeting, options/shows/field not object, changedBy cap, merge with unreadable theirs, merge drops their meeting, Move not required, fieldsOf default, new field heading, newFieldId collision | S |
| S21, S22, S26 | piReviewSetup.ts | shows on another field; reviewed PI alone; setupChanges order | K |
| T01–T03, T05 | piReviewStart.ts:41, 28, 31, 38 | undated = last ended; lastEnded not highest; bad date; Sprint-number PI | S |
| T04, T06 | piReviewStart.ts | quarter formula; notBeforeStart | K |
| F01–F03 | piFormBlock.ts:16–18 | read-only token, error, not loaded | K |
| C01 | piFormCore.ts:15 | readPiFormSetup skips the read-back check | S |
| W01–W06 | piReviewWriter.ts:72–150 | no config check, audit actor, bulk post with a PI problem, convert audits page PI, double post not reported, startForm moveShort | S |
| A01, A03 | azureClient.ts:242, 250 | View as / on-premises not enforced for review writes | K (full suite) |
| A02 | azureClient.ts:243 | sample not enforced for review writes (`reviewOf != null`) | S (full suite) |

## 2. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| TST-S20A-01 | Open Item | High | src/piReviewWriter.ts:21-267; src/usePiFormSetup.ts:20-78; src/piFormCore.ts:12-17; src/pages/usePiChoice.ts:13-44; src/pages/*.tsx and src/components/PiFormSetupPanel.tsx (slice) | The whole write orchestration of PI Review has no behavioural unit test: `postAndAudit`, `editAndAudit`, `startForm`, `useReviewWriter` (start/startEdit/startConvert/saveEdit/postNew), `useBulkReview` (start/run/post, Retry failed), `useOwnReview`, `useDiscussionsReadState`, `forgetDiscussion`, `formSetupOf`, `usePiFormSetup` (load, cache, save), `readPiFormSetup`, `usePiChoice`, `usePiIterations`, `statusOf` of My PI Review, `ReviewDialog`'s confirm branch (which callback gets the text), `BulkReviewDialog.post` (one post per pop-up, skipped rows). `git grep` finds `piReviewWriter` only in tests/pi-review-heading.test.mjs as source text; `piFormCore`, `usePiFormSetup`, `usePiChoice`, `OldFormatParts`, `PiReviewSetupPage` are imported by no unit test. | Mutants W01 (`if (!env.config) throw` removed), W02 (audit actor changed), W03 (`if (!writing \|\| writing.problem) return` → `if (!writing) return`: a bulk post across two PIs), W04 (convert audits the page PI), W05 (double post not reported), W06 and C01 (`readPiFormSetup` no longer runs `formSetupProblems`) all survive. | Extract the decisions of the hooks into pure functions (e.g. `bulkPostAllowed(writing)`, `convertReviewedPi(form, current)`, `auditEntryOfPost(...)`) and test them; add a test of `readPiFormSetup` refusing a setup whose read-back fails (e.g. the "None" heading of pi-review-setup.test.mjs:185) — asserts it throws `cannot be used`; a test of `postAndAudit` with a fake env: no config → throws, nothing sent; success → `addAudit` called once with `entityId` and the comment id. | High |
| TST-S20A-02 | Open Item | High | src/piReviewBulk.ts:194, 206, 214, 229; src/piReview.ts:125 | The bulk writer's refusal-stop path is unproven: a rejected PAT / Access denied on a write must stop the run (no more posts with a dead PAT) and report "refused the PAT"; a 429 or refused PAT on the pre-write `ownNow` read must be passed on, not turned into a per-row failure. Only the 429-on-post path is tested (pi-review-bulk.test.mjs:148-160). | B04 (`passOn` without `accessProblem`): every remaining row is still attempted — survives. B05 (stop text always the 429 one) survives. B02 (no `passOn` in the `ownNow` catch) survives. R04 (access branch without `onError`) survives. | Test "PIR-84: a refused PAT stops the bulk run": `fakeWrites` whose transport throws `The PAT was rejected…` for 202, concurrency 1, rows 201…205 → assert `sent` has no request after 202, outcomes 203–205 `failed` with `/refused the PAT or the access/`, 202's reason the transport message. A second test with `ownNow` throwing a 429 once → assert the row is retried and posted, `waits` = [1000]. | High |
| TST-S20A-03 | Weak Design | Medium | src/usePiFormSetup.ts:53-67; src/useGitStorage.ts:604-608 | The shared form-setup writer (also used for "PI Review starts from" and the meeting settings, which live in the same pi-review-form.json) checks neither "PI Review: set up the review form" nor a read-only token: `save` checks nothing and `writePiForm` only Git connected and sample. Only the components (`PiFormSetupPanel`, `ReviewStartPanel`, via `formSetupBlock`) refuse. Known theme 1; the correct sibling exists: `meetingWriteRefusal` in src/meetingWrites.ts (KB-190) for the other meeting files. No test reaches the writer; only the message strings of `formSetupBlock` are tested (pi-review-setup.test.mjs:146-156). | `const result = await git.writePiForm(serializePiFormSetup(next), message)` (usePiFormSetup.ts:57) with no guard; `if (isSample) throw …` is the only check in writePiForm. KB-190 re-checked: fixed for writeMeeting / writeMeetingArrangement / writeTemplateFile only. | Route writePiForm through the meetingWrites guard (kind `piForm`, right `pireview.setup`, read-only token) and add a test like TC-PIR-200: a writer without the right / with a read-only token → rejects, `fetch` not called. | High |
| TST-S20A-04 | Open Item | Medium | src/azureClient.ts:243 (guard used by src/piReviewPost.ts:406-421) | Refusal paths of the review writes at the transport: View as (A01) and on-premises (A03) are proven, but **sample mode is not proven for add-comment / update-comment**: tests/sample-guard.test.mjs covers create-child, update-time-writing-effort and update-work-item only. The slice tests prove only the UI reason strings (`reviewPageBlock`, pi-review-form.test.mjs:194-198), not that a post is refused. "Read-only token" does not apply to Azure writes (no such concept); the roles-not-loaded refusal is proven (pi-review-form.test.mjs:220-221). | Mutant A02 `… && sampleLoaded() && request.reviewOf == null` survives the full unit suite (1513 tests). | Extend sample-guard.test.mjs with `postReview(...)` and `updateReview(...)` under `guardSampleWrites(() => true)` → both reject `/Synthetic sample data/`, `sent.length === 0`. | High |
| TST-S20A-05 | Open Item | Medium | src/piReviewPost.ts:346-357 | The read-back safety check of the form (a review that would be read back differently is refused) is only half proven: comparing the reviewed PI and the Move reason / Moves to are never exercised by a failing case. A review whose reason line looks like a heading ("Issues: vendor") would post and land in Struggles in PI Review and the meeting if these comparisons broke. | P14 (`piDiffers = false`) and P15 (move compared by value only) survive; P16 (formSetupProblems one round only, so options 2…n of a choice are never read back) survives. | Tests: `reviewFormProblems({...form, reviewedPi:'PI 26.4', move:'Yes', moveReason:'Issues: vendor late'})` → one problem naming "Move to next PI"; a setup whose second dropdown option is "Remarks" → `formSetupProblems` reports it. | High |
| TST-S20A-06 | Open Item | Medium | src/piReviewPost.ts:407, 409, 417, 419 | `postReview` / `updateReview` own guards are untested: empty text, over-length text on update, and the "could not be confirmed" error when Azure DevOps answers without an id (the message that tells the user to check before posting again — the double-post protection). | P09, P10, P11, P12 survive the wider suite. | Tests with a fake transport: `postReview(config,'p',f,'  ')` rejects, transport not called; transport returning `{}` → rejects `/could not be confirmed/`; same for updateReview with 30,001 characters. | High |
| TST-S20A-07 | Bug | Medium | src/piReviewWriter.ts:74, 80 | Audit entries of a posted, edited or converted PI review name `actor: 'u-owner'`, not the person who posted (known theme 3, instance in this slice); untested (W02 survives). | `env.addAudit({ actor: 'u-owner', action: 'Post PI review', …` — any post by any user. | Take the actor from the viewer (the env's email / id) and test the audit entry's actor. | High |
| TST-S20A-08 | Bug | Medium | src/usePiFormSetup.ts:16-18, 27-36, 46, 70 | The form setup is cached in one browser-wide key (`demand-planning-pi-review-form-v1`) not keyed by the Git access scope (theme 6), and `setup = state.file ?? builtIn` is not gated by `fresh`. Sequence: connected to repository A (A's file read and cached) → switch Git to repository B → B's read fails → the catch keeps `current.file` (A's) and only sets `error`, so A's headings and A's "PI Review starts from" (setDiscussionsFrom) are used to split, prefill and post reviews for B; on a fresh page load B starts with A's cached copy until B's read returns. No test. | `catch (failure) { setState((current) => ({ ...current, scope, loaded: true, error: … })) }` keeps `file`; `const setup = state.file ?? builtIn`. | Key the cache by `git.accessScope`; drop `file` when `state.scope !== scope`; test with a hook harness or by extracting `setupInUse(state, scope, builtIn)`. | Medium |
| TST-S20A-09 | Open Item | Medium | src/piReviewSetup.ts:100-201, 207-222 | The strict reader / setup checks are largely unproven: 20 of the checks can be removed without a slice test failing — duplicate field id, invalid custom id, label/help/heading length, newline in label or help, heading end character, more than 10 options, option length and forbidden characters (":", "<", leading bullet — which would break the comment's read-back), options/default on a paragraph, schema 1 with meeting, options or shows not texts, a field that is not an object, changedBy cap; merge when theirs is unreadable and merge losing their meeting settings. | S01–S20, S23–S25 survive the slice tests (not re-run against the wider suite). | One table-driven test: for each invalid variant of `changed()` assert `setupProblems` contains the named message and `parsePiFormSetup(serialize…)` throws; a merge test with `theirsText = '{'` → returns mineText. | Medium |
| TST-S20A-10 | Open Item | Medium | src/piReviewPost.ts:464-468 | KB-140 re-checked: fixed and the stale **success** case is tested (pi-review-edit.test.mjs:174-209), but a stale read that **fails** last is not: an older read rejecting after the newer one succeeded must not overwrite "done" with "error". | P19 (`if (current())` → `if (true)` in the catch) survives the wider suite. | In the KB-140 test, reject `gates[0]` after the new read resolved → assert `discussionOf(key).state === 'done'`. | High |
| TST-S20A-11 | Open Item | Medium | src/piReviewOldFormat.ts:100-115, 126-142 | The old-format parse → form → comment round trip is not proven to lose nothing. Tests check selected fields (pi-review-old-format.test.mjs:71-95), never that every line of the old comment ends up somewhere in the converted review. Unproven: a move sentence under Struggles **plus** a "Moving to next PI" heading (O02: the sentence is appended to the Move answer), several move sentences (O03: only the first is kept as the answer, the others are taken out of their section and lost — `filter` drops every move sentence, `sentence ??= found` keeps one), the 400-character cap (O01). | O01, O02, O03 survive the wider suite. Code: piReviewOldFormat.ts:102-106 removes every line `moveSentenceOf` matches, but only the first is stored. Input `Struggles: x\nFeature will not be shifted\nLearnings: y\nTo be moved to the next PI` → second sentence disappears from the converted form (not verified by execution). | Property-style test: for a set of old comments, every non-empty line (tidied) of `plainLines(text)` appears in `commentText(buildReviewComment(oldFormatForm(...)))` or in the "Why it does not move" remark; assert the two-move-sentence case keeps both. | Medium |
| TST-S20A-12 | Open Item | Low | src/piReviewBulk.ts:57, 62, 99, 131, 164, 245, 255 | Smaller bulk rules unproven: a run whose rows were all posted but not read back is "failed" (B06); a blocked/unchanged row has no problems (B14); the shared PI comes from the first Feature (B15); a lead's rows never start from an old-format comment (B08); composeRow drops noTexts (B09); `inBulkJob`/`markBulk` (B10). | B06–B10, B14, B15 survive the wider suite. | Add assertions: `bulkSummary([{item, result:'posted', note:'x'}]).failed === true`; `rowResultOf(row, setup, 'blocked').problems` empty with an empty Learnings row; `rowStartOf(oldDiscussion, …, others=true).from === 'none'`. | High |
| TST-S20A-13 | Improvement | Low | tests/pi-review.test.mjs:261 | Weak test: "two Move sentences give no value" passes for the wrong reason — with `moves.length >= 1` the first sentence ("We carry over the docs.") has no yes/no after the phrase, so no value either way. | R17 (`moves.length === 1` → `>= 1`) survives. | Use two sentences that each carry a value, e.g. `Carry over: yes. Spill over - no.` → assert `moveValue` undefined. | High |
| TST-S20A-14 | Improvement | Low | tests/pi-review-bulk.test.mjs:31-34; src/piReviewBulk.ts:168; docs/TEST-PLAN.md:3239 | Traceability truth: TC-PIR-38 cites "the ticked Features become targets … the comment ID to replace" as evidence, but `bulkTargets` is never called by production (My PI Review builds targets through `startBulkForm` + `rowStartOf`, piReviewWriter.ts:234). Likewise `nextPi` (piReviewPost.ts:60) is used only by tests. | `git grep bulkTargets -- src` → only its definition. | Assert the replace target through `startBulkForm(..., startOf=rowStartOf)` (as the grid tests do) and remove or mark the test-only exports. | High |
| TST-S20A-15 | Improvement | Low | tests/pi-review-bulk.test.mjs:330-342; tests/pi-review-heading.test.mjs:32-36 | Source-text checks stand in for behaviour: regexes over MyPiReviewPage.tsx / BulkReviewDialog.tsx / PiReviewForm.tsx (e.g. `/if \(!actions\.rowActions\) return null/`, counting `buildReviewComment(form, setup)`). They pass if the code is reformatted to the same text but wrong, and fail on harmless renames; they prove nothing about what is posted. | pi-review-bulk.test.mjs:335 `assert.match(page, /if \(!actions\.rowActions\) return null/ …)`. | Keep the pure assertion (`bulkActionsOf`) and leave the page behaviour to the E2E pass. | High |
| TST-S20A-16 | Improvement | Low | src/piReview.ts:123, 132-133 | readDiscussions edges unproven: the 1 s floor when Retry-After is missing (rateLimitWait returns 0), no retry after another worker has stopped the run, sorted `unread`, workers capped by the number of ids. | R01, R03, R05, R06 survive the wider suite. | Add: a 429 with `rateLimitMessage(null)` → `waits` = [1000]; `unread` asserted with a full deepEqual including order. | High |
| TST-S20A-17 | Improvement | Low | src/piReviewPost.ts:96, 122, 139, 221; src/piReview.ts:13, 48, 509; src/piReviewStart.ts:28, 31, 38, 41 | Boundary cases without a test: reversed iteration dates (finish < start) ignored (P23, P24); exactly 5 / 6 left-out names (P25); a malformed base URL fails closed in `reviewPageBlock` (P04); a "removed" state in other case or with spaces (R13); a parent cycle in `epicOf` (R08); the keyword split of a headed comment keeps its reviewed PI (R09); piCutoff: lastEnded the highest-numbered ended PI (T02), undated PI equal to the last ended one hidden (T01), invalid start date (T03), "PI 26.2.1" judged as PI 26.2 (T05). | Mutants listed survive (T* only against slice tests). | One test each with the boundary input and the expected output. | High |
| TST-S20A-18 | Improvement | Low | tests/pi-review-bulk.test.mjs:20, 25, 39 | Duplicate and self-referential assertions: line 25 repeats line 20 verbatim; line 39 compares `writing.next` with `nextPiFor` called with the same arguments (the code against itself) — saved only by line 40's literal 'PI 27.1'. | `assert.equal(bulkBlock('', { discussion: done }), '')` twice. | Drop the duplicate; assert the full expected NextPi literally. | High |

## 3. Counts

By severity: Critical 0 · High 2 · Medium 9 · Low 7 (total 18).

By category: Bug 2 (TST-S20A-07, -08) · Open Item 10 · Future Item 0 · Improvement 5 · Weak Design 1.

Mutation: 131 applied, 78 of 128 slice mutants survived the slice tests (2 equivalent), 76 of the re-checked set still survive the wider suite where re-run; 1 of 3 transport mutants survived the full suite (A02).

## Known themes and backlog re-checked

- Theme 1 (permission only in the component): instance TST-S20A-03 (Git). Azure review writes are guarded centrally (requestAzure: View as, sample, rights incl. `reviewPostAllowed`, assertWritableBase) — sample path unproven (TST-S20A-04).
- Theme 3 (`actor: 'u-owner'`): instance TST-S20A-07.
- Theme 6 (cache without access scope): instance TST-S20A-08.
- Theme 14 (partial-write reporting): bulk reporting is per row and proven for post failures and not-read-back notes; the access-stop wording is unproven (TST-S20A-02).
- Theme 17: correct sibling for TST-S20A-03 is src/meetingWrites.ts.
- KB-140 re-checked: fixed; stale-error case untested (TST-S20A-10). KB-155: fixed and tested (pi-review-bulk.test.mjs:87-114, 306-326). KB-190: fixed for the three meeting writers; pi-review-form.json writer not covered (TST-S20A-03). KB-96/97/98: tests present and passing. docs/CODE-REVIEW-BACKLOG.md has no entry touching this slice.

## Not covered

- E2E (`e2e/`) — another reviewer's pass B, by instruction.
- Survivors O10–W06 and S/T/C mutants were not re-run against the full unit suite (time); their survival is proven against the 9 slice test files only.
- TST-S20A-08 and the second half of TST-S20A-11 were traced by reading, not executed (Confidence Medium).
