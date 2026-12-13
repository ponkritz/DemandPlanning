# S18 — PI meeting (data, prepare, arrange, layout, settings, deck UI) — review-uiux

Role: review-uiux. Read-only. A browser check ran: the built app at `/home/user/Test/dist`, served read-only from the scratchpad by a small static server, driven by Playwright (Chromium `/opt/pw-browsers/chromium`). The set-up copies `e2e/pi-meeting-arrange.e2e.mjs`: fake dev.azure.com and fake GitHub, Rita Gomez as Scrum Master, 4 Features, one with a 170-character title, and the Discussion read of #204 failing with HTTP 500. It ran at **1280×720 light** and **1920×1080 dark**. Script and screenshots: `/tmp/claude-0/s/308997833259/scratchpad/s18/` (run.mjs, `720-light-*.png`, `1080-dark-*.png`). Each finding says whether it rests on [browser] or [code].

## 1. Coverage

- src/pages/PiMeeting.tsx — read in full
- src/components/PiMeetingDeck.tsx — read in full
- src/components/PiMeetingSettingsPanel.tsx — read in full
- src/piMeeting.ts — read in full (1–769)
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
- src/piMeetingSettings.ts — read in full

Read for context only (outside the slice): docs/UI-STANDARDS.md (in full), src/fresh.css:1235–1283 and 1368 (the pir-* rules), src/pages/PiReviewPage.tsx:200–272, src/useHistory.ts, e2e/helpers.mjs, e2e/pi-meeting-arrange.e2e.mjs:1–130, and the KNOWN-ISSUES rows listed below.

**Re-checked KNOWN-ISSUES rows:**
- KB-173 (blank text in the dark theme): fixed. [browser] Slide text is readable at 1920×1080 dark.
- KB-175 (Review only on My PI Review): fixed. [code] PiMeetingDeck.tsx:130, 133.
- KB-177 (stuck on "Building the slides…"): fixed. [code] PiMeetingDeck.tsx:90, 166.
- KB-222 (zoom shrank the slide): fixed by **Actual size**. [browser] Actual size exists. Note that **Fit to window** still sizes the slide from `100vh − 320px`; see UX-S18-01.
- KB-224 (focus on close): fixed. [browser] The focus returned to "Open PI Meeting".
- KB-226: fixed. [code] PiMeeting.tsx:27.
- OI-22 (j) (the groups' Epic picker reads "title (#id)"): **still open**. The row cites line 301; the picker is now at PiMeetingSettingsPanel.tsx:306, with the label built at :44.

CODE-REVIEW-BACKLOG.md has no entry for this slice.

## 2. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| UX-S18-01 | Bug | High | src/fresh.css:1272; src/components/PiMeetingDeck.tsx:14-15 | **Fit to window does not fill the window on a 1280×720 projector.** The slide is sized from the window height less 320 px, so at 1280×720 it is 711×400 px (scale 0.556) and the right ~470 px of the pop-up stay empty. Slide text renders at 6.7 px (eyebrow, footer), 8.3 px and 8.9 px, which a room cannot read. The code comment says "the slide as large as the window allows", which the CSS does not do. At 1920×1080 the slide is 1280×720 (scale 1) and readable. | [browser] `.pir-deck-slide{width:min(100%,calc((100vh - 320px) * 16 / 9))…}`. Measured at 1280×720: slideBox 711×400; smallest rendered font sizes {6.7, 8.3, 8.9, 11.1, 15.6} px. Screenshot `720-light-deck-title.png`. | §4b: "Fit to window (… the whole slide in the pop-up)". Size the slide to the stage's measured box (width and height) rather than to `100vh − 320px`. Offer a full-screen presenting view (Fullscreen API), or let the mode/help rows collapse while presenting. Fix the comment. | High |
| UX-S18-02 | Bug | High | src/piMeetingPrepare.ts:36, 116, 126; src/usePiMeeting.ts:43; src/pages/PiReviewPage.tsx:246; src/useHistory.ts:8, 34 | **Hours slides are presented as final when the Historical hours are not loaded yet or failed to load (theme 7 / 8).** The meeting takes `history: HistoryFile \| null`, and `null` means "no history". useHistory gives `file = null` both while the read is still running and after a failed read; it sets `loaded` and `note` for those cases, but PiReviewPage passes only `history.file`. A meeting built in that window counts the months before the cut-off from Azure DevOps, or shows "No Time Writing data…", in Hours per Epic, Utilization, Trends, the PI-over-PI hours, Team hours and Releases per Epic. Nothing on any slide says the history was not read. | [code] `history: history ?? null` (PiReviewPage.tsx:246); `const [file, setFile] = useState<HistoryFile \| null>(null)` and `apply` keeps `file` unchanged on failure (useHistory.ts:8, 16, 18); `hoursAndUtilization(…, input.history)` (piMeetingData.ts:402). Trigger: open PI Review and click Conduct PI Meeting / Open PI Meeting before the Git read of history-hours.json ends, or while it fails. | Pass the loading and failed state (`history.loaded`, `history.note`) into `MeetingContext`. Disable the build with a reason while it loads. After a failure, put the note on the hours slides. The sibling that does this already exists (`useHistory` returns `loaded` / `note`; theme 17). | Medium (traced; not executed) |
| UX-S18-03 | Bug | Medium | src/components/PiMeetingDeck.tsx:100-101, 165, 168-170 | **The keyboard path of the slide viewer breaks.** (1) After the deck opens the focus is on the pop-up container (`DIV.modal`), and ← / → do nothing until the presenter clicks or Tabs to the stage. (2) Pressing Next on the last slide (or Previous on the first) disables the focused button; the focus falls to `BODY`, outside the modal, and ← → no longer work. | [browser] `focusAfterOpen: "DIV.modal modal-full …"`. After Enter on Next at 24/25: `focusAfterLastNext: "BODY …"`, and ArrowLeft then left the counter at 25/25. [code] `if (event.target !== event.currentTarget) return` (line 101); the key handler is only on `.pir-deck-stage`. | §4: "the keyboard stays inside"; §4b keys. Focus the stage when the deck opens. Handle ← → Home End on the whole viewer (not on form controls). When Previous / Next becomes disabled, move the focus to the stage (as the arrange list does with `refocus`, KB-223). | High |
| UX-S18-04 | Weak Design | Medium | src/components/PiMeetingDeck.tsx:128, 178-188; src/fresh.css:1256-1260 | **In Conduct at 1280×720 the pop-up's actions are below the visible area.** Close, Download .pptx, the Git-copy tick, Download HTML and **Save arrangement to Git** start at y = 739 in a 720 px window. The whole pop-up body scrolls (scrollHeight 770 vs clientHeight 680) instead of only the list. | [browser] `footerBox.y = 739`, `modalScroll {sh:770, ch:680}` at 1280×720 Conduct. Screenshot `720-light-conduct.png`: the footer is not visible and "Reset to setup order" is cut. | §4 full pop-up: "the header … fixed at the top and the actions fixed at the bottom, only the list between them scrolling (`modal-scroll`)". Mark the arrange list and the stage as `modal-scroll` and keep `.modal-actions` fixed. | High |
| UX-S18-05 | Bug | Medium | src/usePiMeeting.ts:162-167; src/components/PiMeetingDeck.tsx:135 | **The viewer never shows what was not read (theme 7).** `readNote` covers Discussions that could not be read, Features "now in a later PI … not checked … left out" and Story Discussions not read. It is stored on the deck but never rendered; only the arrangement note (`deck.note`) is shown. The presenter sees counts (Features in the PI, Carried forward, Team / Story reviews) with moved Features silently left out. The only trace is a Background jobs line. The title slide warns about unread Discussions of the PI's own Features, but not about the moved Features or the Story reviews. | [code] `setDeck({ …, readNote, … note: saved.note … })` (line 166); the deck renders `{deck.note && <Notice …>{deck.note}</Notice>}` only. `movedReadNote` (piMeetingMoved.ts:106-109) and `storyReadNote` (piMeetingTeam.ts:96-101) go only into `readNote`. [browser] The run with #204's read failing showed `notices: []` on the deck; only the title slide's own warning was visible. | §8: "Warnings about the data shown stay on the page". Show `deck.readNote` as a warning Notice above the slides (and in the file, on the title slide). | High |
| UX-S18-06 | Bug | Medium | src/piMeetingEpicReleases.ts:93, 98, 104-105 | **Releases per Epic shows "0 releases — none tracked by its Features" when a ticked stream's releases could not be read (theme 7).** `piReleaseList` drops a stream with `why`, and the tile then says "0" with "none tracked by its Features". The line "No release of … is tracked by a Feature of this Epic" is also shown. The "Not read: …" paragraph comes after the table, so the main figure reads as final. | [code] `{ label: 'Releases in the PI', value: number(epic.releases), detail: epic.releases ? … : 'none tracked by its Features' }`; `unread = exec.releases.filter((entry) => entry.releases == null)`. Trigger: tick a stream whose Release Details are not fetched ("No Release Details data: not fetched yet"). | Show "—" with the reason on the tile when any ticked stream is unread (as the other executive tiles do with `missingBlock`). Put the Not-read line above the figures. | High (traced) |
| UX-S18-07 | Bug | Medium | src/piMeeting.ts:193; src/components/PiMeetingDeck.tsx:102-105, 174 | **The title slide tells the presenter keys that do not work on screen.** The slide says "Keys: → or Space next, ← back, Home first, End last, O the slide overview. Print: one 16:9 slide a page." In Open PI Meeting, Space and O do nothing and there is no overview or Print. The help line under the slide names different keys, so the two disagree. | [browser] Screenshot `720-light-deck-title.png` shows the line. After Space on the focused stage the counter stayed `1 / 25`. [code] The viewer handles only ArrowRight/Left, PageUp/Down, Home, End. | §4b: "the keys are named in a help line". Leave the key line out of the slides drawn in the app (`shownOf`), or make Space work. Keep one wording. | High |
| UX-S18-08 | Weak Design | Medium | src/pages/PiMeeting.tsx:44; src/usePiMeeting.ts:110, 120-134, 199-218 | **Action results are shown as a Notice in the PI Review Meetings panel**, not in Background jobs. This covers Downloaded …, Saved to Git as …, "could not be read from Git", "not built by this version…" and "A new tab cannot be opened…". The build results are also recorded as jobs, so the same result appears twice. | [code] `{meeting.note && <Notice tone={meeting.note.tone}>{meeting.note.text}</Notice>}`; `setNote({ tone: 'success', text: \`Downloaded ${fileOf(path)}.\` })`. | §8 (owner decision 2026-11-23): results go to the top-bar Background jobs panel, not into the page. Use `recordJob` for Open / Download and drop `meeting.note`. | High |
| UX-S18-09 | Bug | Low | src/usePiMeeting.ts:164 | **A template that cannot be read is dropped silently on screen.** `readTemplate` returns a `templateNote` ("could not be read from Storage …: the built-in look is used"). openDeck keeps only `{ template }`, so the deck shows the built-in look and neither the job text nor the deck says why. Conduct PI Meeting and Download do report it. | [code] `const saved = await readSaved(pi, true), { template } = await readTemplate(git, 'html')`. | Add `templateNote` to the job text and to the deck's warnings. The sibling `deliver` (lines 102-103) does it right (theme 17). | High |
| UX-S18-10 | Weak Design | Low | src/piMeeting.ts:203 | **The Summary tile detail says "one slide each, next" for Discuss during Meeting.** Those slides sit inside the sections per person, many slides later (and anywhere after an arrangement), not next. | [code] `{ label: 'Discuss during Meeting', value: String(counts.discuss), detail: 'one slide each, next' }`. [browser] With the default order, 13 slides come between the Summary and the first section. | Say "one slide each, in the sections per person". | High |
| UX-S18-11 | Weak Design | Low | src/pages/PiMeeting.tsx:16, 28 | **Disabled main buttons without a visible reason.** Conduct PI Meeting, Download .pptx and Open PI Meeting hide the WriteBlocked line when the reason is "Choose a PI first." and while `building`. The reason is then only in the tooltip. | [code] `{meeting.why && !meeting.building && meeting.why !== 'Choose a PI first.' && <WriteBlocked …/>}`. | §3: "A disabled main button always says why — a line of text next to it (not only a tooltip)". | High |
| UX-S18-12 | Weak Design | Low | src/pages/PiMeeting.tsx:37, 40 | **The saved-meetings table differs from §5.** The count is a bare number (`${saved.paths.length}`), not "{shown} of {total} {items}". Row actions **Open** and **Download** are text-buttons without the "→" of Open. | [code] `count={saved.state === 'done' ? \`${saved.paths.length}\` : undefined}`. | §5 Count; §5/§6 Row actions ("Open →"). | High |
| UX-S18-13 | Weak Design | Low | src/components/PiMeetingDeck.tsx:182 vs 123, 157 | **One tick box in the same pop-up uses another class.** "Also save a copy to Git" uses `label.checkbox-label`, while every Show tick box uses `label.check`. | [code] `<label className="checkbox-label" …>` vs `<label className="check">`. | §11 / one look per control: use `check`. | High |
| UX-S18-14 | Weak Design | Low | src/components/PiMeetingDeck.tsx:129-130 | **Nested group names on the mode control.** A `div role="group" aria-label="Meeting mode"` wraps a `Segmented` labelled "Mode", so a screen reader announces two groups for one control. The div also holds the description and the WriteBlocked line. | [code] lines 129-130. | Drop the outer role/label; put the description in `aria-describedby`. | Medium |
| UX-S18-15 | Weak Design | Low | src/components/PiMeetingSettingsPanel.tsx:157, 160-164, 166-167, 172-173 | **Form fields override their visible labels.** Each field has `aria-label` set to the bare label. Screen readers lose "(optional)", and the help `<small>` is not linked (`aria-describedby`). The Title-page fields also put `(optional)` after the label text, while the input's name has none. | [code] `<label key={field.key}>{field.label} (optional)<input aria-label={field.label} …/>{titleHelp[field.key] && <small>…</small>}</label>`. | §3 (label above, help under, optional marked): remove the `aria-label`s and tie the help with `aria-describedby`. | High |
| UX-S18-16 | Weak Design | Low | src/components/PiMeetingSettingsPanel.tsx:44, 306 | **The groups' Epic picker shows "title (#id)"** (OI-22 (j), still open; KNOWN-ISSUES cites :301, the code is now :306). | [code] `` titles.get(id) ? `${titles.get(id)} (#${id})` : `Epic #${id}` ``. | §3 Epic picker: "#id title". Also update the line reference in OI-22. | High |
| UX-S18-17 | Weak Design | Low | src/components/PiMeetingSettingsPanel.tsx:146, 227, 253, 281 | **"Nothing changed yet." shows next to an enabled Save to Git.** The button is disabled only when blocked or busy. The reason line says "Nothing changed yet." while the button stays clickable and a click does nothing. | [code] `why = blocked \|\| (busy ? … : !changes.length ? 'Nothing changed yet.' : …)`; `<button className="primary" disabled={Boolean(blocked) \|\| busy}>`. | §3: the reason belongs to a disabled button. Disable while there are no changes, as the deck's Save does (`!dirty`, PiMeetingDeck.tsx:115). | High |
| UX-S18-18 | Weak Design | Low | src/fresh.css:1239, 1243-1248, 1264, 1280; src/components/PiMeetingSettingsPanel.tsx:83-84, 177-178, 182 | **Hard-coded colours, inline styles and off-scale font sizes in the settings editor and the arrange list.** The preview uses `#fff`, `#0b5394`, `#1b2430`, `#6b778a` and `#e3e7ec`. Swatches use inline `style={{ background }}`. Help text is 11 px. Arrange rows are 12 px, and the preview eyebrow is 10 px. | [code] `.pir-meeting-preview{…background:#fff;color:#0b5394}`; `.pir-meeting-editor small{font-size:11px}`; `.pir-preview-eyebrow{font-size:10px}`. | §11. The preview does copy the slide's own colours on purpose, but the standard does not cover that; see Not covered. Help text at 12 px. | High |
| UX-S18-19 | Weak Design | Low | src/components/PiMeetingSettingsPanel.tsx:66, 106 | **Inconsistent panel headings in one Admin area.** Meeting presentation has the eyebrow `PI REVIEW`; the Groups panel next to it has none. | [code] `eyebrow="PI REVIEW" title="Meeting presentation"` vs `title="Groups"`. | §2: the same eyebrow for panels of one area. | High |
| UX-S18-20 | Weak Design | Low | src/components/PiMeetingDeck.tsx:186; src/usePiMeeting.ts:176-186 | **Save arrangement to Git asks nothing before changing what everyone sees (theme 12).** One click rewrites the PI's `arrangement.json` for everyone presenting or downloading the PI. There is no pop-up naming the moved or hidden sections. | [code] `<button className="primary" … onClick={() => void save()}>Save arrangement to Git</button>`. | §4 Confirmations: a confirmation that names the changes (n moved, n hidden), or record an exception in §12 / §4. | Medium |
| UX-S18-21 | Improvement | Low | src/components/PiMeetingDeck.tsx:145, 152 | **A hidden section or slide cannot be previewed in Conduct.** Its name button is disabled, so the conductor must show it again to check it. | [code] `disabled={row.hidden}` / `disabled={row.hidden \|\| item.hidden}`. | Allow the click to show the slide, marked "Hidden". | High |
| UX-S18-22 | Weak Design | Low | src/fresh.css:1270-1272 | **The slide is left-aligned in Review.** At 1920×1080 it sits at x = 44 with ~550 px empty on the right; at 1280×720 ~470 px stay empty (see UX-S18-01). | [browser] Screenshots `1080-dark-deck-2.png`, `720-light-deck-10.png`. | Centre the slide in the stage (`align-items:center`). | High |
| UX-S18-23 | Improvement | Low | src/piMeeting.ts:558, 568, 603, 611; src/piMeetingLayout.ts:105 | **Slide text sizes below projector legibility.** Eyebrows, footers, fact labels, table headers and tile details are 11–12 px on the 1280 canvas. Even in the downloaded file at a 1280×720 projector (scale 0.92) they render at 10–11 px. | [code] `.eyebrow{font-size:12px}`, `.facts dt{font-size:11px}`, `.slide footer{font-size:12px}`, `table.t thead th{font-size:12px}`. | Raise the minimum on the slide canvas to about 14 px. This needs the layout constants in piMeetingLayout.ts changed with it. | Medium |
| UX-S18-24 | Weak Design | Low | src/piMeetingSettings.ts:97 | **The pre-filled Agenda sentence calls the groups "teams".** The default is "The following teams will present…", while the setting, the summary and the slides call them groups and the sections are per person. | [code] `defaultAgenda = 'The following teams will present the Features they have been working on during PI {PI}'`. | §12 Pre-filled: use the app's own term ("groups"). | High |
| UX-S18-25 | Weak Design | Low | src/components/PiMeetingSettingsPanel.tsx:45, 89-91, 115-117 | **The settings writer checks nothing itself (theme 1).** `saver` calls `store.save` directly. Only the editor's `save()` checks `blocked`, and the `block` comes from the caller. A future caller that passes `block=''` gets write access. | [code] `const saver = (store, by) => async (next, changes) => { await store.save({ …meeting: next … }) }`. | Check the right inside the store's save (as `saveArrangement` does with `arrangementSaveBlock`, piMeetingArrange.ts:186). | Medium |

**Checked and clean** ([browser] unless noted):
- §4b live region: "Slide 25 of 25: Rita Gomez".
- Unsaved arrangement: Escape asks "Discard the arrangement changes?" with Keep editing / Discard changes.
- After ↑/↓ the focus stays on "Move Summary down".
- Focus returns to "Open PI Meeting" on close.
- The arrange view has **no drag**. ↑ / ↓ buttons named "Move {item} up/down" and Show tick boxes make it fully keyboard-operable.
- Hidden rows say "Hidden" in a Pill as well as the strike-through, so colour is not the only signal.
- No clipped names in the arrange list at 1280 px.
- No page errors.

Theme 13: none in the slice. Theme 16: none. Theme 15: [code] `Math.max(...)` at piMeetingEpicReleases.ts:28 and piMeetingData.ts:247 runs only on small, bounded arrays (one Feature's matching releases; the PI's months), so it is not a UI risk.

## 3. UI defaults register

| Default | Value | Location | Standard / requirement | Verdict |
|---|---|---|---|---|
| Mode of the viewer | Review | PiMeetingDeck.tsx:56 | §12, PIR-180 (look only is safe) | OK |
| Slide size | Fit to window | PiMeetingDeck.tsx:57 | §4b (Fit to window the default) | OK by rule, but Fit is too small at 720p (UX-S18-01) |
| First slide shown | 1 (Title) | PiMeetingDeck.tsx:74 | §12 first section | OK |
| "Also save a copy to Git" (Download HTML) | Ticked; unticked + disabled with reason when blocked | PiMeetingDeck.tsx:78; piMeetingArrange.ts:229-231 | §12 exception 2026-11-30 (CON-151) | OK (recorded exception) |
| Arrangement on open | Saved arrangement of the PI, else setup order | usePiMeeting.ts:164-166 | PIR-183 | OK; the source is named in the arrange panel |
| Arrange sections expanded | All collapsed | PiMeetingDeck.tsx:75 | silent | OK |
| Discard pop-up | Keep editing first, Discard last (danger) | PiMeetingDeck.tsx:193-194 | §4 / §4a | OK |
| Review scope | Own slides unless conduct/post right | PiReviewPage.tsx:250; piMeetingArrange.ts:244 | PIR-181 | OK; said in the mode line |
| Saved meetings sort | Built, newest first | PiMeeting.tsx:35, 47 | §12 newest first for dated lists | OK |
| Conduct PI Meeting Git copy | Always saved when possible | usePiMeeting.ts:101, 144 | PIR-47 | OK; said in ⓘ (not visible on the page itself) |
| Release-based streams | None ticked | piMeetingSettings.ts:105 | PIR-54 | OK; summary says what it means |
| Long-running after | 6 months; per Epic empty = default | piMeetingSettings.ts:88; PiMeetingSettingsPanel.tsx:220 | PIR-85 | OK; placeholder "6 (default)" visible |
| Order Epics by | Epic ID ascending | piMeetingSettings.ts:105 | §12 by number for work items | OK |
| Title / Subtitle | "PI Review Meeting — PI {PI}" / "Built {date}, {time} by {builtBy}" | piMeetingSettings.ts:106 | PIR-58 | OK |
| PI name and number / Date | "PI {PI}" / "{date}" | piMeetingSettings.ts:94 | PIR-104 | OK |
| Footer text, Org name, QMS, Author, Dept, Team | Empty | piMeetingSettings.ts:106, 109 | PIR-105 | OK |
| Accent / title theme | #0b5394 / light | piMeetingSettings.ts:90, 107 | PIR-59 | OK (contrast-checked) |
| Learnings / Struggles colours | #e8f5e9 / #fdecea | piMeetingSettings.ts:103 | PIR-100 | OK |
| Agenda sentence | "The following teams will present…" | piMeetingSettings.ts:97 | §12 pre-filled | Differs in wording ("teams" vs groups), UX-S18-24 |
| General group name | "General / Misc" | piMeetingSettings.ts:99 | PIR-97 | OK |
| Slides | Default order, every kind shown | piMeetingSettings.ts:110; piMeetingSlides.ts:18 | PIR-106 | OK |
| Group editor Epics | None ticked | PiMeetingSettingsPanel.tsx:293 | §12 | OK |

## 4. Uniformity summary

| Component type | Follow | Differ | Notes |
|---|---|---|---|
| Page parts (§1) | 2 | 0 | Page actions: Conduct PI Meeting, Download .pptx, Open PI Meeting |
| Panels (§2) | 2 | 1 | Groups panel without eyebrow (UX-S18-19) |
| Forms (§3) | 3 pop-up forms | 4 | Disabled-reason (11, 17), labels/help (15), Epic picker (16) |
| Pop-ups (§4) | 4 | 2 | Full-size actions not fixed (04); no confirmation of shared Save (20) |
| Slide viewer (§4b) | 6 of 9 rules (Previous/Next ghost, counter, Segmented size, help line, live region, focus return, unsaved changes) | 3 | Fit too small (01), keyboard / focus (03), key text on slides (07) |
| Tables (§5) | 1 DataTable + 3 small grids | 1 | Count / Open → (12) |
| Buttons (§6) | ↑ ↓ named per §6; ↻ Refresh; primary/ghost per row | 0 | |
| Tabs / filters (§7) | Segmented for mode and size | 1 | Nested group label (14) |
| Messages (§8) | Loading `p.muted role=status` (2), EmptyState (2), error Notice with what to do (1) | 3 | Results in page (08); unread notes not shown (05); template note dropped (09) |
| Colours / type (§11) | tokens in deck chrome | 2 | Hard-coded preview colours, 10–12 px text (18); checkbox class (13) |

## 5. Not covered

- **§11 and slide previews.** The standard is silent on a preview that must copy a slide's own colours. The settings preview hard-codes them on purpose. Improvement to the standard: allow `.pir-meeting-preview` / `.pir-tone-preview` to use the slide palette and say so.
- **§4b and presenting mode.** §4b has no rule for full-screen presenting on a projector. A full-screen or presenter mode would be the rule; proposed as an Improvement to §4b.
- **The downloaded HTML file's own viewer** (piMeeting.ts:477-545) was judged from code only; I did not open a downloaded file in a browser.
- **The .pptx output** (piMeetingPptx.ts) is outside S18.
- **Template look on screen** was not exercised (no template in the fake Storage).
- **Phone width and zoom 200 %** were not run. Only 1280×720 and 1920×1080 were checked.
- **Contrast of the hidden-row strike-through text** (`--text-3`) was not measured with a contrast tool. Computed colours: rgb(75,85,99) light, rgb(164,170,181) dark, on muted `small`.
- **UX-S18-02** is traced, not executed. Confirming it needs a scenario that builds the meeting before `history-hours.json` resolves, or while that read fails.
