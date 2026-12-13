# S18 — PI meeting: data, prepare, arrange, layout, settings, deck UI — review-code

## 1. Coverage

- /home/user/Test/src/piMeeting.ts — read in full (768 lines)
- /home/user/Test/src/piMeetingData.ts — read in full (439)
- /home/user/Test/src/piMeetingPrepare.ts — read in full (135)
- /home/user/Test/src/piMeetingSources.ts — read in full (50)
- /home/user/Test/src/piMeetingTeam.ts — read in full (101)
- /home/user/Test/src/piMeetingText.ts — read in full (23)
- /home/user/Test/src/piMeetingFile.ts — read in full (40)
- /home/user/Test/src/piMeetingSlides.ts — read in full (72)
- /home/user/Test/src/piMeetingMoved.ts — read in full (109)
- /home/user/Test/src/piMeetingEpicReleases.ts — read in full (110)
- /home/user/Test/src/piMeetingArrange.ts — read in full (245)
- /home/user/Test/src/piMeetingLayout.ts — read in full (292)
- /home/user/Test/src/usePiMeeting.ts — read in full (225)
- /home/user/Test/src/pages/PiMeeting.tsx — read in full (49)
- /home/user/Test/src/components/PiMeetingDeck.tsx — read in full (198)
- /home/user/Test/src/piMeetingSettings.ts — read in full (444)
- /home/user/Test/src/components/PiMeetingSettingsPanel.tsx — read in full (312)

Read outside the slice, only to trace a finding: src/meetingWrites.ts (lines 1–80), src/useGitStorage.ts:604–608 and
:1030, src/usePiFormSetup.ts:45–75, src/pages/PiReviewSetupPage.tsx:1–31, src/standaloneHtml.ts:12, vite.config.ts:17–30,
src/piMeetingExec.ts:437, grep of src/piMeetingHtmlTemplate.ts.

Checks run: `npx tsc -b` — exit 0, no errors. `npx oxlint <the 17 slice files>` — exit 0, no diagnostics. No
`eslint-disable`, `oxlint-disable`, `@ts-ignore` or `@ts-expect-error` in the slice.

Things run (all in the scratchpad):
- `s18/bypass.mjs`: calls the real `buildMeetingHtml` and `isMeetingHtml` from the repository on hand-changed files (CR-S18-01).
- `s18/browser.cjs`: Playwright Chromium opens a blob: document holding the meta tag that gets through (CR-S18-01).
- `s18/perf.mjs`: times `deckSlides`, `meetingSlides` and `buildMeetingHtml` on decks built in code with 500, 1,500
  and 3,000 reviewed Features (CR-S18-03, CR-S18-04, CR-S18-10).

## 2. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| CR-S18-01 | Bug | High | src/piMeeting.ts:750-753 (use: src/usePiMeeting.ts:209-213) | **`isMeetingHtml` can be bypassed, so a meeting file changed in Git still opens from the app and sends the tab to any URL.** KB-198 / PM-61 / SM-272 say Open refuses a file with a meta refresh. The check is regexes over the raw text, and two inputs get past it. (a) **Character references in the attribute value.** The refresh test is `/http-equiv\s*=\s*["']?\s*refresh/i` on the raw tag, but the browser decodes `&#114;efresh` to `refresh`. (b) **A `>` inside a quoted value.** The tag splitter `/<[A-Za-z][^>]*>/g` stops at the first `>`, even inside quotes. So `<meta name="x>" http-equiv="refresh" …>` is cut into `<meta name="x>`: it counts as one of the 5 metas and its `http-equiv` is never seen. The CSP cannot stop this: it has no directive for meta-refresh navigation. The file is then opened as a blob: URL in the app's origin (`tab.location.href = url`). The comment at piMeeting.ts:733-735 ("it holds no markup that navigates") and the KB-198 row "Fixed" do not match the code. | Trigger: someone with write access to the Git data repository edits a saved `pi-review/meetings/PI-x/….html`. They replace `<meta name="generator" …>` (the meta count stays 5) with `<meta http-equiv="&#114;efresh" content="0;url=https://evil/">` or `<meta name="x>" http-equiv="refresh" content="0;url=https://evil/">`. Another user clicks **Open**. Executed with the real code (`s18/bypass.mjs`): `entity refresh accepted: true`, `quoted > refresh accepted: true`, while the plain refresh gives `false`. Chromium (Playwright, `s18/browser.cjs`): a blob document with `http-equiv="&#114;efresh"` ends at `final url: https://example.invalid/x`. | Do not regex raw HTML. Parse it with `DOMParser` (no script runs, nothing loads) and check the parsed DOM: element names, each attribute's decoded name and value, and exactly the five expected `meta` elements with their exact attributes. Better still, rebuild the head and compare it byte for byte. Add both inputs above to the tests of TC-PIR-208, and reopen KB-198. | High |
| CR-S18-02 | Weak Design | Medium | src/components/PiMeetingSettingsPanel.tsx:45, 65, 90, 105, 116 → src/usePiFormSetup.ts:53-57 → src/useGitStorage.ts:604-608 | **Known theme 1 and theme 2, in this slice: the Meeting presentation and Groups settings are written to shared Git with no right, View as or read-only check in the writer.** The panels call `store.save` → `git.writePiForm`. `writePiForm` checks only "connected" and "sample". It does not check `pireview.setup`, `viewingAs()` or a read-only token. The only protection is the `block` prop that the page passes (`disabled={Boolean(block)}`). A new caller, or a wrong `block`, gets write access to `pi-review-form.json`. That file controls the deck everyone builds: title, footer, groups, streams, slides. The sibling that does it right is src/meetingWrites.ts:27-35 `meetingWriteRefusal` (theme 17). It guards the meeting file, the arrangement and the templates in the writer, and fails closed. | `async function writePiForm(text, commitMessage) { if (!config \|\| !token) throw …; if (isSample) throw …; return queueText(…) }`. No `viewingAs` and no right. The panel: `const save = saver(store, by)` → `store.save({...setupOf(store), meeting: next, …})`. | Send `writePiForm` through a guard like `meetingWriteRefusal`: the `pireview.setup` right, `viewingAs()`, `readOnly`, failing closed. | High (the writer was traced; whether the page's `block` is right today was not verified) |
| CR-S18-03 | Improvement | Medium | src/components/PiMeetingDeck.tsx:82-93, 22-27; src/usePiMeeting.ts:167 | **Every ↑ / ↓ / Show click in Conduct rebuilds the whole deck twice on the main thread, then parses the whole file.** `arranged` changes with each `draft`, so `shownOf` runs each time. It runs `buildMeetingHtml` (which runs `meetingSlides` and two SHA-256 hashes), then `meetingSlides(meeting)` again for `units`, then `DOMParser` on the whole file, keeping only one `<style>` and the sections. Opening the deck builds it twice more: `deckModel(deckSlides(...))` in the memo and the `meetingSlides(...).length` of the job text at usePiMeeting.ts:167. | Measured (`s18/perf.mjs`, Node, machine of this session). At 1,500 reviewed Features: `deckSlides` 1.3 s, `meetingSlides` 1.1 s, `buildMeetingHtml` 1.3 s, file 7.85 MB. At 3,000: about 4 s each, 15 MB. So one arrange click on a 1,500-Feature PI is about 2.4 s of build plus parsing an 8 MB document, with the UI frozen. A real browser will differ: not measured in Chromium. | Build the slides once per deck: memoise `deckSlides(meeting)` and arrange them with `arrangeEntries` per draft. Turn only the slides shown into section HTML, and the style once. Do not run `buildMeetingHtml` + `DOMParser` on each click. | High (timings are from Node) |
| CR-S18-04 | Improvement | Medium | src/piMeeting.ts:373-395 (378-379), 211, 300 | **The deck build grows faster than the number of Features.** `personSlides` runs once per person. Each time it calls `groupSections(meeting)` (a pass over all Features) and `features.some((feature) => group.features.includes(feature))` for each group, which is O(G × Fp × Fg). Summed over people this is about O(F²). It also sorts all Features again (`[...features].sort(epicOrderOf(meeting))`, and `epicOrderOf` runs `epicRank`/`epicGroups` again per person via `byPersonOrder`). `epicSlides` builds its groups with `[...(groups.get(key) ?? []), feature]` (a copy for every Feature). | Measured: 500 → 3,000 Features (6×) makes `deckSlides` 456 ms → 4,149 ms (9×) and `buildMeetingHtml` 301 → 3,944 ms (13×). The exact share of each hot spot was not profiled. | Work out `groupSections`/`groupOfFeature` and the Epic rank once per build and pass them in. Use a `Set` of Feature ids per group. Use push instead of copy-on-append. | Medium |
| CR-S18-05 | Improvement | Low | src/piMeetingTeam.ts:33-41 | `underFeatures` builds its child map with `children.set(id, [...(children.get(id) ?? []), item])`, which is O(k²) per parent. It walks with `queue.shift()`, which is O(n) per step. Each build creates it twice: `featureTeams` and `storiesToRead`. A Feature with thousands of month Tasks costs quadratic time. | Code as quoted. Not timed separately. | Use `push` into the existing array, an index pointer instead of `shift`, and build the map once per build. | Medium |
| CR-S18-06 | Weak Design | Low | src/piMeeting.ts:261, 408, 425; 64 | Unchecked non-null assertions and a cast that lies. `featureBlocks` uses `feature.review!`, and `themeItems` uses `feature.review!` twice. Both rely on "status 'reviewed' ⇒ review set", which the type `MeetingFeature` (`status: MeetingStatus; review?: MeetingReview`) does not guarantee. `meetingCounts` guards the same case (`feature.status !== 'reviewed' \|\| !review`), the slide makers do not. `groupedThemes` calls `themeItems({ features: [...features] } as Meeting, which)`, a `Meeting` without `pi`, `builtAt`, `start` … that only works because `themeItems` reads nothing else. | `const review = feature.review!` (261); `feature.review![which]` (408); `{ features: [...features] } as Meeting` (425). Not reachable from today's builder (`meetingFeatures` always sets `review` with `'reviewed'`). | Make `MeetingFeature` a union keyed by status (`{status:'reviewed'; review: MeetingReview} \| {status: …; review?: undefined}`). Have `themeItems` take `features`, not `Meeting`. | High |
| CR-S18-07 | Weak Design | Low | src/piMeetingTeam.ts:49-60; src/piMeeting.ts:348-358; src/piMeetingArrange.ts:15, 234-240 | Known theme 4, instances in this slice: people are identified by their display name. Team hours are summed in a `Map` keyed by `assigneeOf(...)` (display name), so two people with the same display name become one Team member with both people's hours. Person sections and their arrangement key are `person:<lower-cased display name>`, so a rename in Azure DevOps drops that person's saved arrangement. `inScope` falls back to comparing display names when an item has no `assignedToEmail`. The "Unknown" part is accepted (LIM-351); the same-name merge and the rename loss are not recorded there. | `hours.set(name, (hours.get(name) ?? 0) + …)` with `name = person(item.assignedTo)`; `personKey = (name) => \`person:${name.trim().toLowerCase()}\``. | Key Team hours by a stable id (unique name / e-mail when present) and show the display name. Record the rename behaviour of the arrangement in KNOWN-ISSUES. | Medium |
| CR-S18-08 | Weak Design | Low | src/piMeeting.ts:145; src/piMeetingData.ts:109, 119; src/piMeetingData.ts:79-88, 254-264; src/piMeetingSources.ts:21-25 | Known theme 5, instances in this slice. The Epic key formula `epicId != null ? \`#${id}\` : epic ? \`name:${epic}\` : ''` is written three times (`epicKey`, `epicGroups`, `epicRank`). The month walk from a span (`new Date(\`${start.slice(0,7)}-01T00:00:00Z\`)` … `setUTCMonth(+1)`) is written three times (`piMonths`, `piBuckets`, `monthsTouching`). They agree today; nothing keeps them in step. | Code as cited. | One exported `epicKeyOf` and one `monthsBetween`. | High |
| CR-S18-09 | Improvement | Low | src/usePiMeeting.ts:211-213 | A saved meeting is opened as a `blob:` URL created by the app, so the document runs in the **app's origin** (same `localStorage`, where the PATs are). Only the file's own CSP hash keeps a planted script from running there. CR-S18-01 shows that the content check before it can be bypassed. Defence in depth is missing. | `URL.createObjectURL(new Blob([html], …)); tab.opener = null; tab.location.href = url`. No script runs today: the `script-src 'sha256-…'` in the required head only allows the known scripts (verified by reading `isMeetingHtml`'s head match). | Open the file in an opaque origin, e.g. a `data:` URL, or show it in a sandboxed `iframe` (`sandbox="allow-scripts"`, no `allow-same-origin`) from an `srcdoc`. | Medium |
| CR-S18-10 | Future Item | Low | src/piMeetingFile.ts:33; src/usePiMeeting.ts:123-124 | A large PI's meeting is never kept in Git. `maxMeetingBytes` is 5 MB, and the HTML deck passes it at roughly 1,000 reviewed Features. Above that, Conduct PI Meeting always ends "Not saved to Git" (as an error). | Measured file sizes: 2.87 MB at 500 Features, 7.85 MB at 1,500. | Plan for it: compress, split, or raise the limit. At least state the size limit in the README / TEST-PLAN. | Medium |
| CR-S18-11 | Open Item | Low | src/components/PiMeetingDeck.tsx:111, 186 | **Save arrangement to Git** changes what everyone presenting or downloading the PI gets (`text: …everyone presenting or downloading ${pi} gets it`) in one click, with no confirmation step (known theme 12). Whether `docs/UI-STANDARDS.md` §4 asks for a confirmation for this write was not checked (UI/UX reviewer's area). | `onClick={() => void save()}` → `meeting.saveDeckArrangement(draft)`. | UI/UX reviewer to check against §4. | Low |

## 3. Counts

By severity: Critical 0 · High 1 · Medium 3 · Low 7 (total 11).
By category: Bug 1 · Open Item 1 · Future Item 1 · Improvement 4 · Weak Design 4.

## 4. Known themes and known issues re-checked

- Theme 1 (permission in the component, not the writer): the meeting HTML file, the arrangement and the templates are
  **clean**. `meetingWrites.ts` checks the right, View as, sample, read-only and the path inside the writer, failing closed.
  `saveArrangement` (piMeetingArrange.ts:185-187) checks `arrangementSaveBlock` again itself. The meeting settings and
  groups (pi-review-form.json) are **not clean**: CR-S18-02.
- Theme 2 (View as): clean for the meeting, arrangement and templates (writer reads `viewingAs()`); not clean for
  pi-review-form.json (CR-S18-02).
- Theme 3 (`actor: 'u-owner'`): none in the slice (grep). `savedBy`/`changedBy` come from `viewer.env.name` / `by`.
- Theme 4: CR-S18-07. Theme 5: CR-S18-08. Theme 6: `savedMeetingsKey` includes owner/repo@branch (PM-23): clean.
  The in-memory history cache `histories` (piMeetingMoved.ts:74-76) is keyed by `item.key@changedDate`. Whether
  `item.key` includes the server/organisation was not verified.
- Theme 7/8: `readSavedArrangement` fails closed (`blocked`) on a failed or unknown read: clean. `featureHours` gives
  `null` ("—") when the PI's months are unknown: clean.
- Theme 11, 14: `deliver` reports "Downloaded … Not saved to Git: …" correctly after a failed Git write: clean.
- Theme 15 (`Math.max(...)`): piMeetingData.ts:247 (points = months or sprints) and piMeetingEpicReleases.ts:28 (releases
  matched by one title) are bounded: clean. piMeetingLayout.ts:130 spreads the columns only: clean.
- Theme 16: no raw template code in JSX strings found.
- KB-198 (Open refuses navigating markup): **re-checked, not fixed as described.** See CR-S18-01.
- KB-182 (piSlug trailing "-"/"."): re-checked, fixed (`.slice(0, 40).replace(/[-.]+$/, '')`, piMeetingFile.ts:11).
- KB-231 (ids over 200 chars): re-checked, fixed (`maxArrangementId = 400` used by both `ids()` in read and serialize).
- KB-212 (person sections key): re-checked, fixed (`personSectionKey` used for both grouping and arrangement).
- LIM-322: re-checked, the Close / Escape confirmation exists (PiMeetingDeck.tsx:116, 190-196).
- docs/CODE-REVIEW-BACKLOG.md: no entry names a file of this slice (grep for piMeeting / meeting file / isMeetingHtml).

## 5. Traced clean (security)

- Azure DevOps text → DOM. Feature titles, Descriptions (`plainFieldText` → `editableText`, never HTML), review texts,
  Story titles, authors, Epic names, PI names and every settings text reach the deck only through `text()` =
  `escapeHtml(scrub(...))`. `escapeHtml` escapes `& < > " '`, so attribute contexts (`title=`, `aria-label=`,
  `data-value=`) are safe too. The raw-HTML parameters of the layout (`opts.html`, `prefix`, `suffix`, `rowClass`,
  `className`, `spec.foot`) only receive strings built in code from escaped values or constants.
- `PiMeetingDeck` uses `innerHTML` on a shadow root with the app's own built HTML. The app CSP (`script-src 'self' file:`,
  vite.config.ts:24) blocks inline handlers. There is no `dangerouslySetInnerHTML` in the slice.
- Template pages (`page.html`, `look.style`) come from `piMeetingHtmlTemplate.ts` (another slice; it escapes text with
  `text()` by grep). Not reviewed here.
- Settings shared through Git: the accent (`accentOf` → `isHexColour`), the discussion colours (`safeDiscussionColour`)
  and the epic order / theme (validated by `meetingSettingsProblems` in `parseMeetingSettings`). Only a validated
  `#rrggbb` reaches CSS, so a stored setting cannot deliver a URL, style or script. Keys such as `__proto__` in
  `longRunningMonths` / arrangement `items` become own data properties through `Object.fromEntries` and fail the Epic-ID
  regex. Arrangement ids are prefixed (`kind:`, `person:`), so no prototype key is ever looked up.
- `readArrangement` checks the shape and bounds lists (1,000 entries, 400 chars, `savedBy` 120). The total file size is
  not bounded here (it depends on the Git reader).
- No PAT or token reaches the Meeting object, the HTML, the arrangement or the settings. `prepareMeeting` passes `pat`
  only into `requestAzure`/`readDiscussionInto` (GET reads: `updates`, Discussions). Nothing in the slice writes to Azure
  DevOps.
- Paths: `isMeetingPath`/`isArrangementPath` limit reads and writes to the meeting folder. The writer checks them again.

## 6. Not covered

- Performance in a real browser. The timings are from Node; Chromium's DOMParser and the shadow-root render were not
  timed.
- `piMeetingExec.ts`, `piMeetingHtmlTemplate.ts`, `piMeetingPptx.ts` (other slices). Only the lines named above were read.
- Whether `block` on PiReviewSetupPage includes View as / read-only (it comes from `formSetupBlock`, outside the slice).
- Whether the history cache key `item.key` carries the server scope (theme 6).
