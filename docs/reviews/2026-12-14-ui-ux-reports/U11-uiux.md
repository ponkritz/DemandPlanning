# U11 — UI/UX report

Commit `93edfda` (v19.9.0). Browser checks ran: the built `dist/` served on port 4111 with the synthetic sample, light and dark at 1300 px and at 390 px; Risks with a mocked Git repository (the fixture of `e2e/recordFixture.mjs`, 1440 px and 390 px); PI Review Testing with the mocked repository and Azure DevOps of `e2e/pi-review-testing.e2e.mjs` (deck, Escape, Add action); a published interactive HTML file built from synthetic rows with `cutTablePage` + `buildStandaloneHtml` and the built `dist/standalone-viewer.*`, opened from `file://` (no request left the file, no console error). Contrast is measured from computed styles. Scripts and screenshots: `/tmp/claude-0/s/308997833259/scratchpad/ux/work/U11/`. Query Table pages were checked from the code only.

## 1. Coverage
- src/pages/PiReviewTestingPage.tsx — read in full
- src/pages/PulseCheckPage.tsx — read in full
- src/pages/QueryTablePage.tsx — read in full
- src/pages/RecordsInsights.tsx — read in full
- src/pages/RecordsPage.tsx — read in full
- src/pages/SnapshotsPage.tsx — read in full
- src/pages/SprintCheckPage.tsx — read in full
- src/pages/TeamCapacityPage.tsx — read in full
- src/standalone/viewer.tsx — read in full
- src/standalone/ViewerApp.tsx — read in full
- src/standalone/viewerBundle.d.ts — read in full
- src/standalone/viewerFilterRules.ts — read in full
- src/standalone/ViewerFilters.tsx — read in full
- src/standalone/viewer.css — read in full
- I also read docs/UI-STANDARDS.md and docs/reviews/README.md in full, plus src/piReviewTesting.css and the CSS rules these pages use (as references, not as part of the slice).

## 2. Re-check of known problems
| Old Ref | Status | Now at | Note |
|---|---|---|---|
| M05-033 (other people's stories pre-ticked) | still open | src/pages/SprintCheckPage.tsx:53, :178, :141 | `skipMove` starts as an empty Set, so every listed row is ticked. The confirm still does not name the owner. Not runnable with the sample (Find current Sprint is disabled), so this is from the code. → UX-U11-01 |
| M08-065 (focus ring at 20 % `--focus`) | still open | src/fresh.css:276; src/index.css:5, :17 | Browser: the viewer's chart "Table" button outline is `3px rgba(79,70,229,0.2)` and the chart svg's is `2px rgba(…,0.2)`. → UX-U11-13 |
| M08-047 (`.backlog-table-scroll{background:white}`) | still open | src/App.css:17 (used by SprintCheckPage.tsx:187) | The sample has no state checks, so I could not show it in the browser. From the code. → UX-U11-10 |
| M08-077 (`--text-3` 3.09:1 / 3.76:1) | still open | src/index.css:3, :15 | Measured: table headers, KPI hints, MetricPair labels and eyebrows at 3.09 light / 3.76 dark. New use in this slice: src/piReviewTesting.css:9. → UX-U11-11 |
| M02-012 (wide tables not scrollable by keyboard) | still open | DataTable scroller (Risks, the viewer's Rows) | Browser: `.data-table-scroll` has tabIndex -1. The Risks table is 1108 px wide in a 384 px box at 390 px; the viewer's Rows table is 1324 px in a 1210 px box, so the Added on column is cut. → UX-U11-12 |
| M03-064 / M08-204 (tabs without tabpanel link and arrow keys) | still open | ResultTabs (Records, the viewer); PulseCheckPage.tsx:134; ViewerApp.tsx:122 | Browser (viewer): ArrowLeft on "Rows (7)" does nothing; both tabs are in the Tab order; `aria-controls` is null. → UX-U11-14 |
| `window.confirm` for shared writes | still open | SprintCheckPage.tsx:95, :105, :114, :141 | → UX-U11-09 |
| Text cut with no "…" / "n of m" | still open (new place) | RecordsPage.tsx:145, :218 | → UX-U11-23 |
| 28 font sizes against a scale of 7 | still open | the slice's pages | Measured on these pages: 10, 10.5, 11.5, 12.5, 13.33, 18, 18.72 and 30 px, outside the scale; the viewer uses 22 px and 16 px (viewer.css:7). → UX-U11-31 |
| Top-bar pop-ups clipped at ≤ 760 px | still visible (outside the slice) | top bar | At 390 px the top bar cuts "Time Writing" and the month picker. Seen on Risks and Pulse Check. |
| `MultiSelect` listbox without options | not re-verified | components | Outside the slice. The filter buttons are now named "Year: All" and so on. |
| Raw template code shown | not seen | — | — |
| M02-025 (restore does not say the data becomes shared) | still open | SnapshotsPage.tsx:72 | The text still says "Azure DevOps itself is not modified" and nothing more. → UX-U11-02 |
| M02-137, -138, -139, -140, -141, -142, -143, -144 | still open | SnapshotsPage.tsx:24, :61/:66, :64, :67, :72, :71, :75, :83 | Browser: nothing on the page has changed. → UX-U11-19 |
| M02-263, -266, -267, -268 | still open | SnapshotsPage.tsx:13, :52, :55, :67 | Covered by UX-U11-19. |
| M03-111 (first paint shows an error state) | still open | QueryTablePage.tsx:102, :110 | From the code. → UX-U11-18 |
| M03-112, M03-211, M03-269, M03-270, M03-271 | still open | QueryTablePage.tsx:110, :115, :56, :107, :108/:143 | From the code. |
| M04-128 (Pulse hand-built tabs) | still open | PulseCheckPage.tsx:134 | → UX-U11-14 |
| M04-170 (running period compared as complete) | still open | PulseCheckPage.tsx:224, :232 | → UX-U11-15 |
| M04-171 (period list built from last month) | still open | PulseCheckPage.tsx:112 | `recentPeriods(period.kind, last)` |
| M04-173 (work flow scope differs by view) | still open | PulseCheckPage.tsx:187 vs :220 | — |
| M04-174 (four hand-built tables) | still open | PulseCheckPage.tsx:198, :204, :235, :243 | → UX-U11-16 |
| M04-269, M04-298, M04-306, M04-307, M04-309 | still open | PulseCheckPage.tsx:159, :197, :139/:232, :198-199, :47 | — |
| M04-300 (Reset filters style) | changed | PulseCheckPage.tsx:118 is now `ghost`; the viewer's ViewerFilters.tsx:69, :85 are `text-button` | → UX-U11-30 |
| M05-035 (partial actuals shown as final) | not re-verified | teamCapacity.ts (outside the slice) | — |
| M05-163, -164, -165, -166 | still open | TeamCapacityPage.tsx:140, :172, :182-185, :216 | Browser: Standard deductions shows a bare "0"; the MetricPair labels are 3.09:1 / 3.76:1. → UX-U11-17 |
| M05-239, M05-312, M05-313 | still open | TeamCapacityPage.tsx:195, :184; Util | `util-spare` measured 4.42:1 |
| M05-156, -158, -161, -306, -309, -310, -311 | still open | SprintCheckPage.tsx:170, :95…:141, :132, :38, :29, :174, :37/:164/:188 | — |
| M08-098 (no print rules in the viewer) | still open | src/standalone/viewer.css:1-13 | — |
| M08-099 (`table.all` count) | still open | ViewerApp.tsx:194 | — |
| M08-188 (empty column label `' '`) | still open | ViewerApp.tsx:189 | — |
| M08-205 ("Publish it again from the app") | still open | ViewerApp.tsx:33 | — |
| M08-206 / M08-208 (dates, count wording) | still open | ViewerApp.tsx:68, :135, :161 | Browser: cells "2026-07-02", Added on "Jan 02, 2026, 10:00 AM UTC". → UX-U11-32 |
| M10-003 (draft overwrites the file) | fixed | PiReviewTestingPage.tsx:209-214 | `draftNotes(mine, base)` |
| M10-011 (rebuild on every render) | fixed | :145, :249-252 | — |
| M10-013 (Save and editors in Review) | still open | :402, :446, :457 | Browser-checked. → UX-U11-05 |
| M10-014 (PI picker without an empty option) | still open | :260-262 | — |
| M10-015 (no loading state) | changed | :274 | A read note now shows, but "No action written yet." still shows under it. → UX-U11-06 |
| M10-016 (no display-name check before Save) | still open | src/piReviewTesting.ts:232-241 | — |
| M10-023 (DeckView copies MeetingDeck) | still open | :304-461 | — |
| M10-029 (deck closes without asking) | changed | :277 | Escape closes at once (browser), but the draft stays and the page shows "Changes not saved yet". Leaving the page still loses it. → UX-U11-08 |
| M10-030 (disabled Save says only "Nothing changed yet") | still open | :237 | Browser: the tooltip "Nothing changed yet" with the sample. → UX-U11-05 |
| M10-035 (focus lost after ↑/↓) | fixed | :371, :394-395 | `useArrowRefocus` |
| M10-042 ("Focus area 1" lacks "(optional)") | obsolete | :513 | §3 (2026-12-12) has dropped "(optional)". |
| M10-070, -071, -073, -074, -075, -076, -077, -087 | still open | :496/:524, :529, :271, piReviewTesting.css:10-22, :259, :280, :266/:452, :276 | → UX-U11-29 |
| M10-072 (Add/Change action pop-up) | changed | :551-559 | Now has `required` and `RequiredMark`. It still uses "Add" / "Change", shows "Write the action." before any input, and puts WriteBlocked before Cancel. → UX-U11-27 |
| M10-088 (slide index moves on rebuild) | not re-verified | :351 | — |
| M10-089 (editor below the fold) | still open, now browser-checked | :436-446 | → UX-U11-07 |

## 3. Findings
| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| UX-U11-01 | Bug | High | src/pages/SprintCheckPage.tsx:53, :178, :141 | [Usability] Sprint check still ticks every listed story when the Person picker shows someone else, and moves them to the current Sprint with the viewer's PAT after a confirm that does not name the owner (old M05-033, §12 "other people's items start unticked"). | `useState<Set<number>>(new Set())`; `checked={!skipMove.has(item.id)}`; `window.confirm(\`Move ${rows.length} item… to ${shortPath(target)} in Azure DevOps?\`)`. Sequence: choose another person at the top right, Find current Sprint, then Move n items. | Start unticked when `my.me` is not the viewer (as Time Writing refuses). Name the owner in a §4 pop-up. | High (code; not runnable with the sample) |
| UX-U11-02 | Bug | High | src/pages/SnapshotsPage.tsx:72 | [Usability] The restore confirmation still does not say that the restored planning data becomes everyone's data at the next Save to Git (old M02-025). It only says Azure DevOps is not changed. | "Restore replaces the current app dataset. Azure DevOps itself is not modified. Export your current data first." | Name the shared parts that will change. Move the confirmation to a §4 pop-up with a `danger-button`. | High |
| UX-U11-03 | Bug | Medium | src/standalone/ViewerApp.tsx:52, :166, :192; src/useCan.ts:7; src/standalone/viewer.tsx:16 | [Usability] The published file has no Export on any table, although its own header says "Sort, search and Export each table below" and OND-97 / PUB-11 require Export. `DataTable` shows Export only when `can('data.export')`; the viewer has no `CanContext` provider, and the default is `() => false`. | Browser: 0 buttons named Export on the Rows tab (the toolbar shows only Columns, Wrap text and density). `createContext<(action: Action) => boolean>(() => false)`. | Wrap the viewer in a `CanContext` that allows `data.export`, or drop the promise from the text and the requirement. Add an E2E assertion. | High (browser-checked) |
| UX-U11-04 | Bug | Medium | src/pages/RecordsPage.tsx:208-214 (DataTable `oneLine`) | [Usability] At 390 px the one-line toolbar of Risks, Improvements and AI Initiatives does not wrap. "Filter by column" and "Export" stick out of the panel (right edge 406 px against the panel's 357 px), so the whole panel scrolls sideways. §5 UI-40 says "wrapping where it does not fit, never a sideways scroll". | Browser: `Filter by column L289 R406`, `Export ▾ L338 R406`, clipping parent `.panel.table-panel` with `overflow:auto` ending at 357. Screenshot risks-git-390.png. | Let the `oneLine` row wrap at phone width (flex-wrap on every group). | High (browser-checked) |
| UX-U11-05 | Bug | Medium | src/pages/PiReviewTestingPage.tsx:237, :265, :402, :446, :457 | [Usability] The deck opens in "Review (look only)", yet the Action editors and Save to Git work there (old M10-013). For people who can never save, the disabled Save says only "Nothing changed yet" until they have typed (old M10-030). | Browser: in Review mode, typing an Action shows "Close / Save to Git" in the footer. With the sample the page's Save to Git title is "Nothing changed yet". `saveWhy = !dirty ? 'Nothing changed yet' : …` | Put the editors and Save in Conduct only, or rename Review. Show `saveBlock` before any typing and disable the editors when it is set. | High (browser-checked) |
| UX-U11-06 | Bug | Medium | src/pages/PiReviewTestingPage.tsx:218, :274, :291 | [Readability] When the PI's file is not read (sample, no Git), the overview says "the file of this PI is not read from Git, so nothing the team wrote is shown" and then lists "No action written yet." for every question. The comment on line 218 says the overview never does this (PRT-20, KB-284), so the comment disagrees with the code. | `<>{readNote && <p className="muted">{readNote.text}</p>}<ActionsOverview notes={notes} /></>`. Browser: PI-Review-Testing-1300-light.png. | Show only the note, or show "—" in the rows, while the file is not read. | High (browser-checked) |
| UX-U11-07 | Weak Design | Medium | src/pages/PiReviewTestingPage.tsx:436-446; src/fresh.css `.pir-deck-stage` | [Usability] With Fit to window, the Action editor sits under the slide inside the stage's own scroll area. Typing scrolls the slide out of view, so the person cannot see the slide that "follows what is typed" (old M10-089, now browser-checked). | Browser at 1440×900: stage clientHeight 579 against scrollHeight 761, editor top at 664 px. Screenshot prt-deck-review.png shows only the bottom edge of the slide. | Put the editor beside the slide, or fit the slide to the space left above the editor. | High |
| UX-U11-08 | Weak Design | Medium | src/pages/PiReviewTestingPage.tsx:196-214, :277 | [Usability] Typed Actions, focus areas and the action list are a page-level draft with no leave guard. Navigating to another menu page or reloading drops them without asking. Closing the deck with Escape or × closes at once (§4 "unsaved changes in a full-size pop-up" asks first) — changed from M10-029: the draft now survives the close. | Browser: Escape closed the deck at once; the page then showed "Changes not saved yet". No `beforeunload` and no navigation guard in the file. | Ask Keep editing / Discard on leaving the page and on closing a deck with changes, as MeetingDeck does. | High |
| UX-U11-09 | Weak Design | Medium | src/pages/SprintCheckPage.tsx:95, :105, :114, :141 | [Uniformity] Azure DevOps writes (set a state, close a Feature after its last story, move a Feature to a PI, move n items) are confirmed with `window.confirm`, against §4 (old M05-158). `CloseItemsDialog` is already used on the same page. | `!window.confirm(\`Move Feature #${item.id} …\`)` | A §4 Modal that names the items and the owner. | High |
| UX-U11-10 | Bug | Medium | src/App.css:17 (SprintCheckPage.tsx:187) | [Readability] Dark theme: the State checks table sits on a hard-coded white background, so its light text is unreadable (old M08-047). This blocks dark-mode users. | `.backlog-table-scroll{…background:white…}` | `background:var(--surface)`. | High (code; the sample has no state checks) |
| UX-U11-11 | Bug | Medium | src/piReviewTesting.css:9; src/index.css:3, :15 | [Readability] `--text-3` text fails 4.5:1. New in this slice: PI Review Testing's empty answers ("No action written yet.", 13 px) measure 3.09:1 light / 3.76:1 dark. The known uses (table headers, Team Capacity tile hints and MetricPair labels, the viewer's eyebrow "PUBLISHED PAGE" and KPI hint) measure the same (old M08-077). | `.prt-overview dd.muted{color:var(--text-3)}`. Measured from computed styles in both themes. | Use `--text-2` for text, or darken `--text-3` to ≥ 4.5:1. | High (browser-checked) |
| UX-U11-12 | Bug | Medium | DataTable scroller on RecordsPage.tsx:208, ViewerApp.tsx:166 | [Usability] Wide tables cannot be scrolled with the keyboard (old M02-012). The viewer's Rows table cuts Added on at 1300 px, and the Risks table is 1108 px wide at 390 px. This blocks keyboard-only users. | Browser: `.data-table-scroll` tabIndex -1, scrollWidth 1324 against clientWidth 1210 (viewer) and 1108 against 384 (Risks, 390 px). | `tabIndex=0`, `role="region"` and a name on the scroller. | High |
| UX-U11-13 | Bug | Medium | src/fresh.css:276; src/index.css:5, :17 | [Usability] The keyboard focus ring of buttons is `--focus` at 20 % (light) / 33 % (dark) alpha, under 3:1 (old M08-065). This blocks keyboard users, including in the published file. | Browser (viewer): chart "Table" button `outline: 3px solid rgba(79,70,229,0.2)`; chart svg `2px rgba(79,70,229,0.2)`. | An opaque focus colour of ≥ 3:1. | High |
| UX-U11-14 | Weak Design | Medium | src/pages/PulseCheckPage.tsx:134; src/standalone/ViewerApp.tsx:122; ResultTabs | [Uniformity] Pulse Check and the viewer's dashboard tabs are hand-built `role="tab"` buttons. The shared ResultTabs used by Records and the viewer have no arrow keys, no `aria-controls` and every tab in the Tab order (old M04-128, M08-204). At 390 px Pulse Check's strip of five long tabs leaves four off-screen with no hint. | Browser: ArrowLeft on "Rows (7)" did nothing; `aria-controls` null. At 390 px the tabs end at R431, R570, R865 and R1094. | `SectionTabs` / `ResultTabs` with roving tabindex and arrows; shorter tab labels on a phone. | High |
| UX-U11-15 | Bug | Medium | src/pages/PulseCheckPage.tsx:224, :232 | [Readability] A running quarter or year is compared with the complete period before. The only signal is a muted line under the tiles, and `<=` counts the current month as elapsed (old M04-170). | `months.filter((entry) => entry <= utcToday().slice(0, 7))`; `<p className="muted">{label} is still running…` | Mark the partial period on the tiles (warning) and count only finished months. | High |
| UX-U11-16 | Weak Design | Medium | src/pages/PulseCheckPage.tsx:198, :204, :235, :243 | [Uniformity] Four hand-built `<table>`s inside `TablePanel`s: numbers left-aligned, no Export, no sticky header (§5; old M04-174). | `<table><thead><tr><th>Stream</th><th>Releases {lastName}</th>…` | `DataTable` with `align:'right'`. | High |
| UX-U11-17 | Bug | Medium | src/pages/TeamCapacityPage.tsx:140, :172, :182-185, :216 | [Readability] Team Capacity, still open: the page says "No work items yet. Fetch…" while a fetch runs (M05-163); a bare 0 for Standard deductions (M05-164, browser); MetricPair half labels at 3.09:1 / 3.76:1 (M05-165, measured); the person panel says "n of n tasks" with the Stream filter set (M05-166). | `count={\`${selected.tasks.length} of ${selected.tasks.length} tasks\`}`; `if (!azure.items.length) return <Page><EmptyState …` | As in the old rows. | High |
| UX-U11-18 | Bug | Medium | src/pages/QueryTablePage.tsx:102, :108-110 | [Usability] Before the first read, a Table (Query) page shows the error state "The rows cannot be shown." with a "Reading…" detail (old M03-111). A failed read has no next step and no Retry in the state (M03-112). | `const loading = Boolean(data?.problem && queries.reading)` | Treat "not started" as loading; add ↻ Refresh in the error state. | Medium (from the code) |
| UX-U11-19 | Weak Design | Medium | src/pages/SnapshotsPage.tsx:24, :61-67, :71-72, :75, :83-85 | [Uniformity] The Snapshots page has not changed since the review (old M02-137…144, M02-263…268). No loading state; failures shown in a neutral Notice; help in Notices, not ⓘ; hand-built cards with an h3 at 18.72 px and a Pill as eyebrow; disabled snapshot buttons with no reason; restore confirmed inline with primary before Cancel; `<label>` around a file input instead of `FileButton`; "Connect Git storage…" shown twice; a loose EmptyState outside a panel; "CSV" / "JSON" noun buttons. | Browser: Snapshots-1300-light.png. `<label>Choose a Demand Planning JSON backup<input type="file" …/>`. | Rebuild on `Page` intro / `Panel` / `FileButton` / §4 pop-up / Background jobs, as the old rows say. | High |
| UX-U11-20 | Weak Design | Low | src/pages/RecordsPage.tsx:183-191; src/pages/PiReviewTestingPage.tsx:529 | [Uniformity] Row actions differ from §5 and between the new pages. Records use "Change…" (ghost) where §5 says Edit; ↑ ↓, Change…, Close and Remove… stack in one column, so every row is about 150 px tall at 1440 px. PI Review Testing uses "Change…" as a `text-button` and "Remove…" without `danger-text` (M10-071). | Browser: risks-git-1440.png. `<button type="button" className="text-button" aria-label={\`Remove ${item.action}…\`}>Remove…</button>` | One row-action set (Edit ghost, Remove danger text) on one line; or record "Change…" as an exception in §5. | High |
| UX-U11-21 | Bug | Low | src/pages/RecordsPage.tsx:84 | [Usability] When the kind's file cannot be read (sample, no Git), the Insights tab shows the Data tab's "All risks" panel again. "Insights (0)" then opens a table panel. | `raw={store.listNote ? table : <Suspense …>}` | Show an EmptyState that says why there are no charts. | High (browser: Risks with the sample) |
| UX-U11-22 | Weak Design | Low | src/pages/RecordsPage.tsx:187-189 | [Usability] Close / Reopen writes the shared file at once on one click (the entry leaves the PI Review Meeting's Risks slide) with no confirmation and no undo note in the row. Reopen exists, but §4 asks for a pop-up for writes. | `onClick={() => act(entry, 'closed', …)}` | A short confirmation naming the risk, or an undo in the Background jobs entry. | Medium |
| UX-U11-23 | Weak Design | Low | src/pages/RecordsPage.tsx:145, :218, :123, :146 | [Readability] Titles are cut at 60 characters with no "…" in the Remove pop-up's title and in job labels, so a cut title reads as the full one (T21). | `const short = (entry) => entry.title.slice(0, 60)`; `title={\`Remove “${short(removing)}”?\`}` | Add "…" when cut. | High |
| UX-U11-24 | Weak Design | Low | src/pages/RecordsPage.tsx:212; QueryTablePage.tsx:115; ViewerApp.tsx:167 | [Uniformity] The same search box has two placeholders ("Search…" against "Search all columns"), and only Records puts it in the §7 `role="group"` filter bar. | `placeholder="Search…"` vs `placeholder="Search all columns"` | One wording. | High |
| UX-U11-25 | Weak Design | Low | src/pages/RecordsPage.tsx:255; src/pages/PiReviewTestingPage.tsx:274 | [Readability] Muted paragraphs inside the Change… pop-up and the PI Review Testing panel render larger than the 13 px of body text and fields (visibly about 16 px) and look like headings. | Screenshots risks-change.png and PI-Review-Testing-1300-light.png. `<p className="muted">Recorded by …` | `<small>` or a 13 px muted class. | Medium (size read from screenshots) |
| UX-U11-26 | Weak Design | Low | src/pages/PiReviewTestingPage.tsx:547-553 | [Usability] Add action: the Owner field shows the viewer's name as a grey placeholder, but it is saved as the owner when left empty (§12 "never a placeholder that gets saved"). | `const who = owner \|\| name`; PersonPicker `placeholder={… meLabel}`. Browser: prt-add-action.png. | Pre-fill the value visibly, or leave it empty and required. | High |
| UX-U11-27 | Weak Design | Low | src/pages/PiReviewTestingPage.tsx:556-559 | [Uniformity] The action pop-up's main buttons are "Add" / "Change" (§3: verb with object, Save). The reason "Write the action." shows before any input and sits before Cancel (M10-072, partly fixed). | Browser: the footer reads "Write the action. Cancel Add". | "Add action" / "Save"; show the reason after input, beside the button. | High |
| UX-U11-28 | Weak Design | Low | src/pages/PiReviewTestingPage.tsx:406 | [Readability] The deck's build note always shows as a warning Notice, including a neutral "Checked 3 Features changed since their check (3 reviews stored)." — the wording is hard to parse and the tone says something is wrong. | `{deck.readNote && <Notice tone="warning">…` | Info tone for notes, warning only for a read that failed; plain wording. | Medium |
| UX-U11-29 | Weak Design | Low | src/pages/PiReviewTestingPage.tsx:259, :260-262, :266, :271, :276, :280, :452, :496, :524; src/piReviewTesting.css:10-22 | [Uniformity] Still open from M10: long intro (075), PI picker without "Choose a PI…" (014), Download disabled without a reason (077), "No PI to show" with no full stop and loading text (073), Conduct reason naming People Manager (087), eyebrow without context (076), hand-built `prt-table`s (070), hand-built `prt-editor` with an uppercase "ACTION" label (074). | Browser: "ACTION" label in prt-deck-review.png. | As in the M10 rows. | High |
| UX-U11-30 | Weak Design | Low | src/standalone/ViewerFilters.tsx:69, :85 | [Uniformity] The published file's Reset filters is a `text-button`; §7 and every app page (Pulse Check, Records, Team Capacity) use `ghost`. | `<button type="button" className="text-button" …>Reset filters</button>` | `ghost`. | High |
| UX-U11-31 | Weak Design | Low | src/standalone/viewer.css:7, :9 | [Readability] The viewer header uses sizes outside the scale: h1 22 px (top-bar title is 20 px), and the "Published by" and "Data published" lines 16 px (body is 13 px). | `.pv-heading h1{…font-size:22px…}`; measured `.pv-published` 16px. | 20 px title, 13 px lines. | High |
| UX-U11-32 | Weak Design | Low | src/standalone/ViewerApp.tsx:49, :68, :135, :168, :161 | [Readability] One screen gives four counts of the same rows in different words: "7 of 8 rows", "7 of 7 rows of this file shown.", "Rows (7)", "7 of 7 rows". It also uses three date formats (old M08-206 / M08-208). | Browser: viewer-rows.png. | One §5 count wording and one date format. | High |
| UX-U11-33 | Weak Design | Low | src/standalone/ViewerApp.tsx:165 | [Uniformity] The Rows table sits in a `Panel` (not `TablePanel`), and its eyebrow is the file name in capitals, repeating the h1 ("CONQ" / "Rows"). | `<Panel className="pv-rows" eyebrow={source.name.toUpperCase()} title="Rows">` | `TablePanel` with its count, no repeated name. | High |
| UX-U11-34 | Weak Design | Low | src/pages/PulseCheckPage.tsx:104-107 | [Readability] Windchill exports: the action column has no header (§5: "Actions"), and Rows / Releases are blank instead of "—" when nothing is imported. | `{ id: 'open', label: '', … }`; `return source ? source.rows.length : ''`. Browser: Pulse-Check-1300-light.png. | Header "Actions", "—" for none. | High |
| UX-U11-35 | Weak Design | Low | src/pages/PulseCheckPage.tsx:115-117 | [Uniformity] Two label styles in one filter bar: "Period" beside its select, "STREAMS NOT COUNTED" in capitals above its MultiSelect. | Browser screenshot. | One label style (`inlineLabel`). | High |
| UX-U11-36 | Weak Design | Low | src/pages/SprintCheckPage.tsx:176-177 | [Uniformity] A hand-built segmented control (`view-switch` / `segmented` with `aria-pressed`) instead of the shared `Segmented`. The Target options show raw ISO dates "(2026-12-01 – 2026-12-14)". | `<div className="segmented">{… aria-pressed …}`; `attributes?.startDate?.slice(0, 10)` | `Segmented`; `formatDate`. | High |
| UX-U11-37 | Improvement | Low | src/pages/SprintCheckPage.tsx:29 | [Readability] The header comment documents an `assign` prop the component does not have (old M05-309). | `// assign: who is creating …` | Remove it. | High |
| UX-U11-38 | Improvement | Low | src/pages/QueryTablePage.tsx:136 (also OnDemandPage.tsx:308, CustomDashboardPage.tsx:270) | [Uniformity] The page builder's ⋯ says "Delete page…", but §1 names the action "Remove page…" for these pages. Either the code or §1 is wrong. | `{ key: 'delete', label: 'Delete page…', danger: true, … }` | Align one of the two (Improvement to the standard if "Delete" is meant). | High |
| UX-U11-39 | Weak Design | Low | src/pages/QueryTablePage.tsx:189 | [Uniformity] Change the query: the rules are a muted paragraph inside the pop-up rather than ⓘ (§2 Help). | `<small className="muted">The table stays a Table (Query) page…</small>` | Move to the pop-up's ⓘ. | High |

## UI defaults register
| Default | Value | Location | Standard / requirement | Verdict |
|---|---|---|---|---|
| Sprint check: stories to move | all ticked, also for another person | SprintCheckPage.tsx:53 | §12 pre-ticked | Fails (UX-U11-01) |
| Sprint check: target Sprint | the first of the found pairs | SprintCheckPage.tsx:132 | §12 pre-selected (one sensible value) | Fails with overlapping Sprints (M05-161) |
| Sprint check: states to move | Both | SprintCheckPage.tsx:55 | — | Visible; OK |
| Pulse Check: first tab | "Releases · {last month}", remembered per browser | PulseCheckPage.tsx:55 | §12 first tab remembered; Period = top-bar month | Shows last month, not the top-bar month. The month is named in the tab label. Accepted design (comment :49); listed as a difference from §12 |
| Pulse Check: period | Month | PulseCheckPage.tsx:63 | §7 / §12 | OK |
| Pulse Check: streams not counted | none (every stream counts), else the team default | PulseCheckPage.tsx:74-75 | QV-66/67 | OK, visible |
| Pulse Check: DP Supported list | folded | PulseCheckPage.tsx:59 | QV-32 | OK, "Show list" visible |
| Pulse Check Ongoing: stream | All streams | PulseCheckPage.tsx:148 | — | OK |
| Pulse Check Ongoing: sort | not set (table default) | PulseCheckPage.tsx:160 | §12 sort by number for work items | Not verified |
| Team Capacity: grouping | Role, then Region | TeamCapacityPage.tsx:206 | §5 / §12 (CAP-80) | OK, shown in Group by |
| Team Capacity: filters | none | TeamCapacityPage.tsx:57 | — | OK |
| Records: sort | the managers' order, else open first and newest first | RecordsPage.tsx:104 | §12 newest first for dated lists | OK, stated in the intro |
| Records: filters / grouping | none | RecordsPage.tsx:97 | §5 | OK |
| Records / Query pages: first tab | Data (ResultTabs) | RecordsPage.tsx:83; QueryTablePage.tsx:147 | §7 remembered | Not verified that it is remembered |
| PI Review Testing: PI | the PI chosen by `usePiChoice`, else none | PiReviewTestingPage.tsx:128, :260 | §12 pre-selected only when one | No empty option (M10-014) |
| PI Review Testing: deck mode | Review | PiReviewTestingPage.tsx:337 | PRT-15 "look only" | Editing works in Review (UX-U11-05) |
| PI Review Testing: slide size | Fit to window | PiReviewTestingPage.tsx:338 | §4b | OK, but hides the slide while typing (UX-U11-07) |
| PI Review Testing: action owner | the viewer, shown as a placeholder | PiReviewTestingPage.tsx:547 | §12 pre-filled | Placeholder that is saved (UX-U11-26) |
| PI Review Testing: arrangement show boxes | ticked (setup order) | PiReviewTestingPage.tsx:396 | own arrangement only | OK |
| Snapshots: history sort | Month, newest first | SnapshotsPage.tsx:76 | §12 | OK, shown in the header |
| Snapshots: restore confirmation box | unticked | SnapshotsPage.tsx:17 | §12 | OK |
| Viewer: filter row | nothing chosen (every year of the file) | viewerFilterRules.ts:12, ViewerApp.tsx:62 | OND-95 | OK, "All" shown |
| Viewer: theme | the file's choice, else the system's (Auto) | viewer.tsx:14 | — | OK, visible switch |
| Viewer: first tab | Insights / Dashboard | ViewerApp.tsx:93, :137 | §7 | OK |
| Viewer: hidden columns | Last updated by / on hidden | ViewerApp.tsx:162-163 | — | OK, "Columns (9 of 11)" shows it |
| Viewer / DataTable: density | Comfortable | DataTable | — | OK |

## Uniformity summary
| Component type | Follow | Differ | Notes |
|---|---|---|---|
| Page layout (§1) | 6 (Pulse, Team Capacity, Records ×3, Query) | 3 (Sprint check `me-bar`; Snapshots without an intro and with Notices; PI Review Testing long intro) | — |
| Panels (§2) | most | 3 (Snapshots cards; `prt-editor`; viewer Rows `Panel`) | — |
| Forms (§3) | Change…, Change the query | 2 (action pop-up labels and early reason; Snapshots restore inline) | — |
| Pop-ups (§4) | Records Remove, PRT discard / remove, Change query | 2 (Sprint check `window.confirm` ×4; deck closes without asking) | — |
| Tables (§5) | 7 DataTables | 7 hand-built (Pulse ×4, State checks, `prt-table` ×2) and the Records `oneLine` overflow at 390 px | — |
| Buttons (§6) | most | 4 (`backlog-action`; Change… / Remove… styles; Reset filters `text-button` in the viewer; "Delete page…") | — |
| Tabs and filters (§7) | Records and Team Capacity toolbars | 4 (Pulse hand-built tabs; viewer dashboard tabs; hand-built segmented on Sprint check; mixed label styles on Pulse) | — |
| Messages (§8) | Records, Query, PRT results in Background jobs | 2 (Sprint check log Notices; Snapshots results in the page) | — |
| KPI tiles (§9) | Team Capacity (10 = 2×5), Pulse | 1 (Pulse's own ± delta) | — |
| Tokens and type (§11) | — | `--text-3` text, `background:white`, 22/16/18.72 px sizes, inline widths on the State checks table | — |

## Not covered
- **Not checked in the browser:** the Query Table pages (they need a mocked saved query), Sprint check with a live connection (state checks, moving stories) and Team Capacity's Same person as… — all three from the code only.
- **The viewer's print output:** not re-run.
- **The dashboard-kind published file:** not built; only a table page with charts.
- **Owned by other slices:** RecordDialog's "RISK: FEATURES" uppercase label in Change… (seen in the browser), ReleaseQuadrants, ChartFrame focus rings and MultiSelect semantics. I give the evidence here only where the slice's own page shows it.
- **Where UI-STANDARDS is silent:**
  - row actions that need more than three buttons, such as Records' ↑ ↓ Change… Close Remove…;
  - how a page-level draft (PI Review Testing) must guard navigation;
  - how a published file should show permissions such as Export.

## 4. Counts
- **By severity:** Critical 0, High 2, Medium 17, Low 20 (39 findings).
- **By area:** Uniformity 14, Usability 13, Readability 12.
- **Known problems:** fixed 4 (M10-003, M10-011, M10-035, and M10-042 obsolete under §3); changed 4 (M10-015, M10-029, M10-072, M04-300); still open 52 rows/refs (including M05-033, M02-025, M08-047, M08-065, M08-077, M02-012, M03-064); not re-verified 4.
