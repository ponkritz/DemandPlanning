# S18 — PI meeting (data, prepare, arrange, layout, settings, deck UI) — review-defaults

Reviewer role: review-defaults. All findings rest on reading the code. No browser check was run and no test was executed.

## 1. Coverage list

- /home/user/Test/src/piMeeting.ts: read in full (768 lines)
- /home/user/Test/src/piMeetingData.ts: read in full
- /home/user/Test/src/piMeetingPrepare.ts: read in full
- /home/user/Test/src/piMeetingSources.ts: read in full
- /home/user/Test/src/piMeetingTeam.ts: read in full
- /home/user/Test/src/piMeetingText.ts: read in full
- /home/user/Test/src/piMeetingFile.ts: read in full
- /home/user/Test/src/piMeetingSlides.ts: read in full
- /home/user/Test/src/piMeetingMoved.ts: read in full
- /home/user/Test/src/piMeetingEpicReleases.ts: read in full
- /home/user/Test/src/piMeetingArrange.ts: read in full
- /home/user/Test/src/piMeetingLayout.ts: read in full
- /home/user/Test/src/usePiMeeting.ts: read in full
- /home/user/Test/src/pages/PiMeeting.tsx: read in full
- /home/user/Test/src/components/PiMeetingDeck.tsx: read in full
- /home/user/Test/src/piMeetingSettings.ts: read in full
- /home/user/Test/src/components/PiMeetingSettingsPanel.tsx: read in full

The following were checked against the code: docs/UI-STANDARDS.md §4, §4b and §12; README.md lines 204–228; and REQUIREMENTS-SPECIFICATION rows PIR-47, PIR-57, PIR-58, PIR-62, PIR-65, PIR-85, PIR-102, PIR-104, PIR-105, PIR-188, PIR-199, PIR-200 and CON-151.

## 2. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| DEF-S18-01 | Bug | Medium | src/piMeetingEpicReleases.ts:59-71, 94, 99-100; src/piMeetingData.ts:197-205, 234 | **Releases per Epic presents partial Epic hours and the Average per Epic as complete (theme 7).** Sometimes the PI has months before the Historical-hours cut-off that have no Historical hours, while other months do have data. In that case `hours.why` is `''` and only `missingWhy` is set, so the slide shows "Epic hours in the PI: X h · as on Hours per Epic" and divides that total by the releases. The total silently leaves out the missing months, and nothing on the slide mentions them: the `lead` note names only `historyNote`, never `missingWhy`. The sibling code already handles this correctly (theme 17): the previous PI (PIR-155) gives `hours: beforeHours.why \|\| beforeHours.missingWhy ? null : …`. | `const epicHours = exec && !exec.hours.why ? round1(entry?.hours ?? 0) : null` (EpicReleases:65). Compare `hours: beforeHours.why \|\| beforeHours.missingWhy ? null : beforeHours.total` (Data:423). **Trigger:** history cut-off Nov 2026, PI Sep–Dec 2026, Historical hours for Oct only. Sep is then missing, but the tile still shows a number and an average. | Treat `exec.hours.missingWhy` like `why`: either "—" with the reason, or show the number with the `missingWhy` sentence in the tile detail. | High |
| DEF-S18-02 | Bug | Medium | src/piMeetingEpicReleases.ts:57, 98; src/piMeetingData.ts:317 | **A stream whose Release Details were not loaded shows "Releases in the PI: 0 · none tracked by its Features" (theme 7).** `piReleaseList` drops every stream with `input.why` (for example "not fetched yet"). Each Epic therefore gets 0 releases, and the tile detail states as a fact that its Features track none. The truth is only shown in a muted "Not read: …" line, which is clamped to 2 lines and can be cut when several streams are unread. | `if (input.why) return []` (Data:317); `detail: epic.releases ? … : 'none tracked by its Features'` (EpicReleases:98). **Trigger:** a stream is ticked but its Release Details were never fetched in this session. | When any ticked stream is unread, show the Releases tile as "—" with "not read: <stream>", or at least change the detail to "none found in the streams read". | High |
| DEF-S18-03 | Weak Design | Medium | src/piMeetingPrepare.ts:77-84, 111; src/piMeetingMoved.ts:94-109; src/piMeeting.ts:184-192 | **Features moved to a later PI are left out of the deck when their history was not read, and the deck itself never says so (theme 7).** The reason goes only to the job result and the page notice (`readNote`). The title-slide warning counts unread Discussions only. As a result, the Summary "Features in the PI", Carried forward, the dividers and the PI-over-PI trend are understated in the file that management sees and that is saved in Git. This happens without a PAT, with a blocked read, or on an access or rate-limit stop. | `if (!pis) { unread += 1; continue }` (Moved:99); `readNote += historyNote + storyNote` (Prepare:111). The title slide uses only `feature.status === 'unread' \|\| 'error'` (piMeeting:184). | Carry the unread-history count on `Meeting` and add a warning line on the title slide (as is done for unread Discussions) and on the Summary. | High |
| DEF-S18-04 | Improvement | Medium | src/piMeeting.ts:233, 245, 268, 273, 277; src/piMeetingLayout.ts:77-79, 96, 140 | **Silent truncation in print, PDF and the .pptx-equivalent HTML.** Feature facts (Epic, Product Owner, Assigned to, State) are clamped to **1 line**, the Team line to 2, Move to next PI and Review meeting to 2, the byline to 1, and table cells to 2 (`column.lines ?? 2`). The paragraph default is `max = 3`. The cut text is kept only in a `title` tooltip, which a projected or printed slide never shows. A Feature with a large Team loses names and hours after line 2. PIR-65 documents clamping "the full text in a title", so this is designed behaviour. Still, nothing on the slide beyond the ellipsis says that people or text were dropped. | `facts([...], 'facts', 1)` (piMeeting:268); `paragraph('team', plain, { … max: 2 …})` (245); `const font = opts.font ?? 15, … max = opts.max ?? 3` (Layout:94). | For the Team line, let the block grow (use a section of points) or append "+ n more" as personThemeSlides does. For fact cells, allow 2 lines. | High |
| DEF-S18-05 | Bug | Low | src/piMeeting.ts:440-449 | **Learnings and Struggles per person can drop a third slide with no "+ n more" line.** The loop stops when `shownL <= 1 && shownS <= 1` even if the slides still exceed `personThemeMax` (2). It then does `slides.slice(0, 2)`, so the rest is cut without the "+ n more — on the Feature slides" point that PIR-199 promises. | `if (slides.length <= personThemeMax \|\| (shownL <= 1 && shownS <= 1)) break` … `return slides.slice(0, personThemeMax)`. **Trigger:** one grouped Learning and one Struggle so long (up to the 3,000-character field) that the two columns need 3 or more slides. | When the break is caused by the floor, add a "continued on the Feature slides" point, or allow the overflow. | Medium (the trigger was reasoned from the code, not run) |
| DEF-S18-06 | Weak Design | Low | src/piMeetingPrepare.ts:89, 105-110; src/piMeetingTeam.ts:20, 68-71, 96-100 | **Story reviews over the 200-Story limit, or with an unread Discussion, are left out with a note only in the job result.** The Feature slide shows the owner's review as if no member had written one. | `return { stories: all.slice(0, max), over: … }`; `storyReadNote(...)` is appended only to `readNote`. | Put the count on the meeting and show it on the title slide next to the Discussion warning. | High |
| DEF-S18-07 | Open Item | Low | README.md:206; docs/REQUIREMENTS-SPECIFICATION.md PIR-58 ("only the values that differ from the defaults"); src/piMeetingSlides.ts:4-5 | **The documents and a code comment contradict PIR-200 / commit 99aa59f.** README says "The defaults themselves are not stored: a default changed in a later version changes every deck that kept it (LIM-340)". PIR-58 still says `meeting` holds "only the values that differ from the defaults". The piMeetingSlides header says slideOrder and hiddenSlides are "written only when they differ from the default". The code now writes them always. | `serializeMeetingSettings`: `out.slideOrder = [...]`, `out.hiddenSlides = [...]` ("also when none is hidden"), and every scalar key is written (piMeetingSettings.ts:391-410). | Update README §206, add a "*Changed by PIR-200*" note to PIR-58, and fix the comment in piMeetingSlides.ts. | High |
| DEF-S18-08 | Improvement | Low | src/components/PiMeetingSettingsPanel.tsx:142, 146; src/piMeetingSettings.ts:428-443 | **An older (pre-PIR-200) settings file cannot be pinned without a dummy change.** LIM-340 says such a file "is pinned only at its next save". However, Save to Git is refused with "Nothing changed yet." because `meetingSettingsChanges` compares parsed values, which are equal to the defaults. Until someone edits a value, a later default still changes that team's deck. | `if (blocked \|\| problems.length \|\| !changes.length) return`; `!changes.length ? 'Nothing changed yet.'`. | Count "the file is not stored in full" as a change, or offer a one-off "Store current values". | High |
| DEF-S18-09 | Weak Design | Low | src/usePiMeeting.ts:101 | **`deliver(..., copy = true)` is a default parameter that fails open towards a Git write.** The page's Conduct PI Meeting relies on it (PIR-47: always saves). A future caller that omits the argument writes a copy to Git. In the same file `deckDownload` defaults to `copy = false`, and the scope parameter is deliberately required "so a new caller … cannot … (no fail-open default)" (line 48-49). | `async function deliver(format, meeting, at, file, readNote, progress, target, pi, copy = true)` | Make `copy` required, and pass `true` explicitly from `run`. | High |
| DEF-S18-10 | Open Item | Low | src/components/PiMeetingDeck.tsx:77-78; docs/UI-STANDARDS.md §12; CON-151 | **"Also save a copy to Git" is pre-ticked (theme 13).** CON-151 calls this "an approved exception to UI-STANDARDS §12", but §12 itself does not record any exception. It writes to shared storage, which everyone with repository read access can see (LIM-173). LIM-342 accepts it. That was re-checked: still `useState(true)`. | `const [copyTicked, setCopyTicked] = useState(true)` | Record the exception in §12 (the standard), or untick it by default. | High |
| DEF-S18-11 | Improvement | Low | src/components/PiMeetingDeck.tsx:111, 186; src/piMeetingArrange.ts:209-214 | **Save arrangement to Git is a one-click shared write with no confirmation pop-up (theme 12).** The success text says "everyone presenting or downloading <PI> gets it". Hidden sections, for example a person's section, then disappear for every conductor. | `onClick={() => void save()}` → `saveDeckArrangementTo(...)` with no confirm. | Add a §4 confirmation that names what changes (the sections and slides hidden or moved). | High |
| DEF-S18-12 | Improvement | Low | src/components/PiMeetingSettingsPanel.tsx:219 | **Clearing "Long-running after, default" silently puts back 6.** The field cannot be emptied: it jumps back to 6 instead of showing "enter a number", so the person may not notice that the value changed. | `set({ longRunningMonthsDefault: event.target.value === '' ? defaultLongRunning : Number(event.target.value) })` | Keep the empty value in the draft and let `meetingSettingsProblems` report it, as for the per-Epic rows. | High |
| DEF-S18-13 | Improvement | Low | src/piMeetingSettings.ts:105; src/piMeetingSlides.ts:18; src/piMeetingEpicReleases.ts:90; src/piMeetingData.ts:339, 435 | **The out-of-the-box deck shows three "nothing chosen" slides to management.** By default no streams are ticked, yet the default slide order shows Releases in the PI, Long-running Features and Releases per Epic, each saying "No release-based streams chosen" plus an Admin path. | `streams: []` together with `hiddenSlides: []`. | Hide the three stream-based kinds while no stream is ticked, or make that their default hidden state. | High |
| DEF-S18-14 | Improvement | Low | src/piMeetingPrepare.ts:58; src/usePiMeeting.ts:181 | **Builder and saver fall back to "Unknown".** Without an environment name, the title placeholder {builtBy} and the arrangement's `savedBy` become "Unknown". The "Saved arrangement … by Unknown" line and the conflict text then name nobody. | `builtBy = viewer.env?.name?.trim() \|\| 'Unknown'`; `viewer.env?.name?.trim() \|\| 'Unknown'` | Fall back to the work e-mail's display name from the roles, or say "(name not set)". | High |
| DEF-S18-15 | Improvement | Low | src/usePiMeeting.ts:56 | **"No Features in this PI." is shown while the rows are simply not loaded yet.** `!rows.length` cannot tell "not fetched" from "really none". This fails safe (the build is blocked) but states a false fact. | `!rows.length ? 'No Features in this PI.'` | Pass a loaded flag and say "The PI's Features are not loaded yet." | Medium (it was not checked whether the page passes rows before the fetch) |

### Re-checked known items (from KNOWN-ISSUES; CODE-REVIEW-BACKLOG has no PI-meeting entries)

- **LIM-340 / PIR-200 (commit 99aa59f).** Fixed for saved settings. `serializeMeetingSettings` writes every scalar key, the title-page fields, `general.name`, `agenda`, both discussion colours, `slideOrder` and `hiddenSlides`. Every setting the panel offers is a `MeetingSettings` key that is written and read back by `parseMeetingSettings`. The following are written only when non-empty: streams, months per Epic, groups and General/Misc Epics. Their default is empty, so restore gives the same result. A key missing from an older file takes **today's** default through `parseMeetingSettings` (text() → `base[key]`, `readSlides` → `completeOrder(defaultSlideOrder)`), with no note. The residuals are DEF-S18-07 and DEF-S18-08.
- **LIM-342 (copy ticked, not remembered).** Still as described; see DEF-S18-10.
- **LIM-350 (each member's booked hours on every Feature slide, no setting to leave them out).** Still present (piMeeting.ts:238-246, 269; piMeetingTeam.ts:46-64), and it is on by default in the Git copy and in scoped Review. It was accepted by the product owner (D2), so it is not re-reported. From the safe-defaults view, it is personal data shared by default with no opt-out.
- **KB-208 (Download HTML always saved).** Fixed: a copy is written only when `copy.checked` (PiMeetingDeck.tsx:183, usePiMeeting.ts:122).
- **KB-213 (Unassigned/Unknown).** Fixed: `assigneeOf` is used throughout (piMeetingText.ts:22).

### Theme check for this slice

- 1 and 2: the arrangement write checks rights, View as, sample data and token in `saveArrangement` (central). The meeting copy uses `meetingSaveBlock`, which includes viewingAs. Clean in this slice.
- 3: no audit `actor`. Clean.
- 4: the arrangement person sections are keyed by display name (`personKey`, documented LIM-351). This is not a default, so it is not reported here.
- 7: DEF-S18-01, -02, -03, -06 and -15. Also handled correctly: the title-slide warning for unread Discussions, "— h" when the PI dates are unknown, and executive figures carrying `why`.
- 8: an arrangement read failure blocks Save (fail closed). Clean.
- 12: DEF-S18-11. 13: DEF-S18-10. 15: `Math.max(...)` is used only on small bounded lists (releases matched, trend points). Clean.
- 17: DEF-S18-01 (the previous-PI sibling), DEF-S18-05 (the "+ n more" sibling in the same function).

## 3. Defaults register

| Default | Value | Location | Documented as | Verdict |
|---|---|---|---|---|
| Release-based streams | none ticked | piMeetingSettings.ts:105 | PIR-58 "none ticked by default" | OK; see DEF-S18-13 |
| Long-running after, default | 6 months | piMeetingSettings.ts:88 | PIR-85, README "default 6 months" | OK |
| Long-running max / Epics | 120 months / 200 Epics | piMeetingSettings.ts:89, 91 | PIR-58 "1–120" | OK |
| Long-running per Epic | {} (use default) | piMeetingSettings.ts:105, 414 | PIR-57 | OK |
| Epic order | 'id' (Epic ID ascending, No Epic last) | piMeetingSettings.ts:105; piMeetingData.ts:113 | PIR-62 | OK |
| Title | "PI Review Meeting — PI {PI}" | piMeetingSettings.ts:106 | PIR-58 | OK |
| Subtitle | "Built {date}, {time} by {builtBy}" | piMeetingSettings.ts:106 | PIR-58 | OK |
| Footer text | '' | piMeetingSettings.ts:106 | PIR-105 "empty by default" | OK |
| Team name | '' → meeting.team (ADO project) → '' | piMeetingSettings.ts:106; piMeeting.ts:169 | PIR-58 | OK |
| Accent colour | #0b5394 | piMeetingSettings.ts:90 | not stated as a value in README | OK |
| Title theme | light | piMeetingSettings.ts:107 | PIR-59 | OK |
| Groups | [] (no Agenda, no Features per group) | piMeetingSettings.ts:107 | README/PIR-86 | OK |
| General / Misc name | "General / Misc", Epics [] | piMeetingSettings.ts:99, 107 | PIR-97 | OK |
| Agenda sentence | "The following teams will present … during PI {PI}" | piMeetingSettings.ts:97 | README:210 | OK |
| Learnings colour | #e8f5e9 | piMeetingSettings.ts:103 | "light green" | OK |
| Struggles colour | #fdecea | piMeetingSettings.ts:103 | "light red" | OK |
| Title page Org/QMS/Author/Dept | '' | piMeetingSettings.ts:109 | PIR-104 | OK |
| PI name and number | "PI {PI}" | piMeetingSettings.ts:94 | PIR-104 | OK |
| Title-page Date | "{date}" | piMeetingSettings.ts:94 | PIR-104 | OK |
| Title page in use | false until a non-default field is filled | piMeetingSettings.ts:125-130 | PIR-104 | OK |
| Slide order | 21 kinds, Title first, all shown | piMeetingSlides.ts:18 | README:214, PIR-106 | OK; see DEF-S18-13 |
| Hidden slides | [] | piMeetingSettings.ts:110 | PIR-106 | OK |
| Missing kind in a saved order | at its default place | piMeetingSlides.ts:39-50 | PIR-107 | OK |
| Setting missing in an older file | today's default, no note | piMeetingSettings.ts:302, 325 | LIM-340 | Accepted; DEF-S18-08 |
| Invalid setting in the file | default + fieldNote | piMeetingSettings.ts:355-363 | PIR-58 | OK (fail visible) |
| Saving writes defaults | every keyed value | piMeetingSettings.ts:391-410 | PIR-200 vs README:206/PIR-58 | Mismatch; DEF-S18-07 |
| Title / text caps | 120/200/160/60; title page 80/80/120/80/80/40; agenda 200 | piMeetingSettings.ts:91-96 | PIR-104 | OK |
| Groups caps | 20 groups, name 60, short 12, 50 Epics | piMeetingSettings.ts:96 | PIR-86 | OK |
| Min contrast | 4.5:1 | piMeetingSettings.ts:140 | WCAG AA | OK |
| Settings absent (schema 1) | defaultMeetingSettings() everywhere (`?? defaultMeetingSettings()`) | piMeeting.ts:147, 171; Prepare:61; EpicReleases:52, 89; Panel:61, 101 | PIR-58 | OK, consistent |
| Arrangement | empty (setup order) | piMeetingArrange.ts:31 | PIR-183 | OK |
| Arrangement on read failure | empty + Save blocked | piMeetingArrange.ts:156-161 | PIR-187 | OK (fail closed) |
| Arrangement id limit / entries | 400 chars / 1,000 | piMeetingArrange.ts:121-122 | KB-231 | OK |
| Scoped Review kinds | title, team, not-reviewed | piMeetingArrange.ts:244 | PIR-181 | OK |
| Review scope | required param (no default) | usePiMeeting.ts:48-50 | PM-60 | OK (fail closed) |
| Deck mode | 'review' | PiMeetingDeck.tsx:56 | README:204 | OK (safe) |
| Slide size | 'fit' | PiMeetingDeck.tsx:57 | §4b, README | OK |
| Also save a copy to Git | ticked | PiMeetingDeck.tsx:78 | CON-151 / LIM-342; §12 silent | DEF-S18-10 |
| Conduct PI Meeting copy to Git | always (copy = true) | usePiMeeting.ts:101 | PIR-47 | DEF-S18-09 |
| deckDownload copy | false | usePiMeeting.ts:191 | CON-151 | OK |
| Saved-meetings list | listed when Git is connected (lists = true) | usePiMeeting.ts:50, 59 | PIR-47 | OK |
| Saved-meetings sort | Built, newest first | PiMeeting.tsx:35, 47; usePiMeeting.ts:70 | §12, PIR-47 | OK |
| Max file kept in Git | 5 MB | piMeetingFile.ts:33 | PIR-47 | OK |
| Builder / saver name | 'Unknown' | Prepare:58; usePiMeeting.ts:181 | — | DEF-S18-14 |
| Unread Discussion | status 'unread' → "not reviewed" + title warning | piMeeting.ts:105, 184-192 | PIR-42 | OK (visible) |
| Unread moved-Feature history | left out, job note only | piMeetingMoved.ts:99; Prepare:84 | README:228 | DEF-S18-03 |
| Story Discussions read | at most 200 | piMeetingTeam.ts:20 | README:212 | DEF-S18-06 |
| Team hours when PI dates unknown | null → "— h" | piMeetingTeam.ts:58 | PIR-102 | OK |
| Team member hours without month Tasks | 0 h (`completedWork ?? 0`) | piMeetingTeam.ts:55 | LIM-270 | OK as documented |
| Feature hours, no Team | 0 when span known, else null | piMeetingEpicReleases.ts:42 | PIR-162 | OK |
| Epic hours with months missing history | partial number | piMeetingEpicReleases.ts:65 | PIR-155 says "—" for the previous PI | DEF-S18-01 |
| Releases of an unread stream | 0, "none tracked" | Data:317; EpicReleases:98 | PIR-161 | DEF-S18-02 |
| Move to next PI without a PI named | "the next PI (not named)" | piMeeting.ts:156; Data:100 | PIR-51 | OK |
| No Epic label / place | "No Epic", last | piMeeting.ts:143; Data:103, 113 | PIR-62 | OK |
| Unassigned label / place | "Unassigned", last; e-mail only → "Unknown" | piMeetingText.ts:12, 19-23 | PIR-99, LIM-351 | OK |
| Previous PI carried when Discussions unread | counted as not carried, with why | Data:415, 424 | PIR-52 | OK (visible) |
| Spike factor | 1.5 × average | Data:239 | README:206 | OK |
| Trend top-N detail | 3 | Data:266 | — | OK |
| Month belongs to PI | the PI holding its 15th | Data:78-88 | PIR-55 | OK |
| Months per year / PI length | 30.44 days / 365.25 / PI days | Data:360 | PIR-57 | OK |
| Feature Description/DoD cap | 3,000 chars + "…" | piMeeting.ts:88-89 | PIR-196 | OK |
| Canvas | 1280 × 720, padding 48/28/12 | piMeetingLayout.ts:15-16 | PIR-64 | OK |
| Char width | 0.6 × font | piMeetingLayout.ts:33 | PIR-65 | OK |
| Title lines | at most 2 (title slide 3) | Layout:21; piMeeting.ts:683 | PIR-64 | OK |
| Paragraph defaults | 15 px / 21 px, max 3 lines | Layout:94 | PIR-65 | DEF-S18-04 |
| Table cell lines | 2 (`column.lines ?? 2`) | Layout:140 | PIR-65 | DEF-S18-04 |
| Feature facts lines | 1; Move/Review 2; Team 2; byline 1 | piMeeting.ts:245, 268, 273, 277 | PIR-102 "at most two lines" | DEF-S18-04 |
| Point part length | 6 lines | Layout:173 | PIR-65 | OK |
| Clamp ceiling | 12 lines | Layout:78 | — | OK |
| Tile height | 112 px, detail 2 lines | Layout:100-105 | — | OK |
| Learnings and Struggles per person | at most 2 slides | piMeeting.ts:432 | PIR-199 | DEF-S18-05 |
| Theme dedupe key | lower case, spaces, trailing .;:! ignored | piMeeting.ts:422 | PIR-199 | OK |
| Review show | 'both' when not set | piMeeting.ts:248 | PIR-195 | OK |
| Slug fallback | "PI", 40 chars | piMeetingFile.ts:11 | LIM-324 | OK |
| History cache | per page load, key@changedDate | piMeetingMoved.ts:74-76 | PIR-93 | OK |
| Long-running input cleared | resets to 6 | Panel:219 | — | DEF-S18-12 |
| Footer/preview example values | PI 26.4, Rita Gomez, team "Project" | Panel:34, 139 | — | OK (preview only) |

Defaults inventoried: 72.

## 4. Counts

- By severity: Critical 0, High 0, Medium 4, Low 11. Total 15.
- By category: Bug 3 (01, 02, 05); Weak Design 3 (03, 06, 09); Improvement 7 (04, 08, 11, 12, 13, 14, 15); Open Item 2 (07, 10); Future Item 0.

## 5. Not covered

- `src/piMeetingExec.ts` (executive slides, `missingBlock`, `accentOf`) and `src/piMeetingPptx.ts` / `src/piMeetingHtmlTemplate.ts` are outside S18. It was not checked whether Hours per Epic shows `missingWhy`; DEF-S18-01 does not depend on that.
- `store.save` (usePiFormSetup) was not read: whether it checks "PI Review: set up the review form" itself (theme 1) or relies on the panel's `block` is not verified.
- `rolesMissing: viewer.readOnly` (usePiMeeting.ts:58, 171): whether `ReviewViewer.readOnly` means "roles not loaded" was not verified.
- DEF-S18-15: whether the page passes empty `rows` before the fetch completes was not verified.
- No tests or browser runs were made.
