# S21 — Publish, standalone HTML viewer, print/PDF, narratives — review-uiux

Browser check: **yes**. The built app (`/home/user/Test/dist`) was served read-only from the scratchpad and driven in Chromium (Playwright, `/opt/pw-browsers/chromium`) against a mocked GitHub (and a fake dev.azure.com for Team overview, as the E2E suites do). Three things were generated and checked:
- A table page (Table + Insights, with a long title, a Narrative and a long table insight) published to a **real generated standalone file**, `conq.html`.
- The report page Team overview published to `team.html`.
- Export PDF of the Insights printed to a PDF in A4 portrait.

Both generated files were opened from `file://` with every request blocked, in light and dark, at 1300 px and 390 px, by keyboard, with computed contrast, and printed to PDF. The artefacts are in `/tmp/claude-0/s/308997833259/scratchpad/uix21/out/`. Each finding says whether it rests on **[browser]** or **[code]**.

## 1. Coverage
- src/components/PublishDialog.tsx — read in full
- src/components/PublishPageButton.tsx — read in full
- src/standalone/ViewerApp.tsx — read in full
- src/standalone/ViewerFilters.tsx — read in full
- src/standalone/viewer.tsx — read in full
- src/standalone/viewer.css — read in full
- src/components/PrintView.tsx — read in full
- src/components/NarrativeFields.tsx — read in full
- src/components/NarrativeView.tsx — read in full
- src/publishCollect.ts — read in full
- src/publishData.ts — read in full
- src/publishReport.ts — read in full
- src/publishRun.ts — read in full
- src/publishSchedule.ts — read in full
- src/publishTarget.ts — read in full
- src/usePublishButton.ts — read in full
- src/usePublishScheduler.ts — read in full
- src/standaloneHtml.ts — read in full
- src/standalone/viewerBundle.d.ts — read in full
- src/standalone/viewerFilterRules.ts — read in full
- src/printExport.ts — read in full
- src/narratives.ts — read in full
- src/meetingWrites.ts — read in full (no UI; its messages only)
- Also read for context: docs/UI-STANDARDS.md (in full); the print rules in src/exports.css lines 11–34; `.eyebrow` and the `--text-3` token in src/fresh.css:44 and src/index.css:2,13.

Known issues re-checked against the code and the browser:
- **KB-248** (report target id): fixed. `reportTargetId` gives `report--slug-hash`, and the picker id `publish-…` is valid. Note that `.slice(0,32)` in publishTarget.ts:77 cuts off the hash, so two report pages with a long common slug share the picker's remembered folder. This is cosmetic.
- **LIM-43** (no page numbers in Firefox and Safari): still holds as described.
- **LIM-44** ("unknown" publisher): still holds; the file showed "Published by unknown" with no work email set.
- **LIM-47** (compact KPI row): still holds.
- **LIM-60**: still holds, but its statement "By team member … never pre-ticked" is **contradicted by the code** (UX-S21-05).
- **LIM-402** (tile hints dropped): confirmed in the browser ("Elapsed months: recorded vs planned —" has no hint).
- **LIM-407**: still holds as described.
- `docs/CODE-REVIEW-BACKLOG.md`: no entry touches this slice.

## 2. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| UX-S21-01 | Bug | High | src/components/PrintView.tsx:108-127; src/exports.css:19-23,31 | **Export PDF silently drops the columns and rows of a table insight.** A table chart is printed inside its fixed-size panel. Its columns past the panel width and its rows past the panel height are cut off, and the last visible row is cut through the middle. Nothing says "n of m rows" or that columns are missing. Because of `break-inside:avoid`, page 1 is left half empty. [browser] | Steps: Insights with a table insight (Note × Department, 76 rows) → ⋯ → Export PDF → Portrait → Export PDF. `export-portrait.pdf` page 2 shows only the NOTE column (every Department/value column is gone) and about 15 of 76 rows, the last one half visible. The note texts are cut at the right edge (`exp2z-2.png`). PrintView renders `item.render(options.filters)` in `.print-chart.print-w-…` with no handling of overflow. | Print table insights at their full height and let them break across pages (`break-inside:auto` for tables, with `thead` repeated), or print them at full width. Where a table is still cut, print a visible "Showing n of m rows / k columns not shown" line. Add an E2E case with a long, wide table. | High |
| UX-S21-02 | Bug | High | src/publishCollect.ts:77-84; src/components/PublishPageButton.tsx:56-88; src/standalone/ViewerApp.tsx:41-53 | **Theme 7: the file shows report-page figures as complete even when they were partial, stale or still loading.** `collectPage` reads only the tiles and tables, never the page's data warnings (§8 says a warning stays with the data). The file header gives the publish time but never when the data was fetched. A scheduled run fires on the **first DOM mutation** once any tile or table exists (`check(false)` from the MutationObserver; `go` needs only `tiles.length \|\| tables.length`). So a page that is still fetching, or that fell back to a Git copy, publishes its interim zeros or "—" over the last good file, with no mark in the file. [code; header content seen in the browser] | `collectPage` collects only `.metric-grid > article` and `[data-publish-table], table[data-publish-name]`. In `useReportSchedule`, `observer = new MutationObserver(() => check(false))` and `go()` checks only `if (!collected.tiles.length && !collected.tables.length) return false`. The `team.html` header shows "Published by … on 11 Dec 2026, 18:37 UTC" and nothing about the source or data age. | Collect the page's data-warning notices (and the "fetched at" stamp) into `meta.notes` and show them as warning banners in the file. Let a page mark itself "not ready" (e.g. `data-publish-ready="false"` while loading) and make the scheduled run wait for it. Contrast: the PDF path waits for each chart to be drawn (PrintView.tsx:95-105), so a readiness check already exists nearby. | Medium |
| UX-S21-03 | Bug | Medium | src/components/PrintView.tsx:110-127 | **Keyboard users cannot use the print view, which is announced as a modal dialog.** It has `role="dialog" aria-modal="true"`, but focus is not moved into it, Tab walks the page hidden behind the fixed overlay, and Escape does nothing (§4: keyboard stays inside; Escape closes). [browser] | After Export PDF, `document.activeElement` was still the "More actions: Insights" ⋯ button behind the overlay (`inView=false`). The next 6 Tabs were the filter buttons, Save view for everyone and ⓘ of the hidden page. After Escape, `.print-root` was still there (count 1). | Build the print view on `Modal` `full` (or give it the same focus trap): focus Print… on open, keep Tab inside, close on Escape, and return focus to the opener. | High |
| UX-S21-04 | Bug | Medium | src/standalone/viewer.css:1-13 | **Printing the published file loses columns and the reader's filter values.** The viewer has no print rules. On A4 the Rows table is cut at the right edge (Added by / Added on lost). The filter row prints only its labels (YEAR QUARTER MONTH DEPARTMENT) without the chosen values. The theme toggle and the Columns / Wrap / density controls are printed. [browser] | `conq.html.pdf` (`filepdf-1.png`, `filepdfR-1.png`): the Added by column shows "an" at the page edge and Added on is missing. The only `@media print` rules that reach the file are in fresh.css:1223,1291,1314 (gear, hscroll, group bar). | Add `@media print` to viewer.css: wrap or shrink tables to the page width (or print landscape), print the filter row as text ("Filters: Year 2026 · …"), and hide the toggle and table controls. | High |
| UX-S21-05 | Bug | Medium | src/publishData.ts:50-55; src/components/PublishDialog.tsx:31,49,56; src/publishReport.ts:49-54; src/components/PublishPageButton.tsx:116,136,144 | **"By team member, with names" is pre-selected after it has been used once (§12).** The last choice is remembered per page, so the next pop-up opens on the choice that shares named people's hours and figures, although nobody chose it this time. §12: never pre-ticked for something that shares with others. LIM-60 says this choice is "never pre-ticked", which the code contradicts. Unticked "Hide figures from fewer than 3 people" is also remembered. [code] | `useState(() => rememberedHoursChoices(pageId))` reads `names: value.names === true` from localStorage, written by `rememberHoursChoices(pageId, choice)` on Publish now. The report path does the same through `rememberedPeopleChoices` / `rememberPeopleChoices`. | Always open on the safe choices (Totals only, hide small groups). Remember only what the schedule needs, with the schedule. Correct LIM-60, or record a §12 exception approved by the product owner. | High |
| UX-S21-06 | Weak Design | Medium | src/components/PublishDialog.tsx:43,87; src/components/PublishPageButton.tsx:94-99,134,173 | **A scheduled publish is invisible on the page and sometimes cannot be stopped from the pop-up.** Once saved, nothing on the page or the button shows that a schedule is active; only a failure shows a notice. The Schedule fieldset (including **Off** and Save schedule) is disabled whenever no file is known: the IndexedDB handle is lost, private mode, the target is still loading, and on report pages also whenever `problem` is set (Sample, nothing to publish). While it is disabled, an active schedule cannot be switched off until the person publishes again or the schedule fails. [browser + code] | Steps: after saving a Weekly schedule and closing the pop-up, the page text contains no schedule (`page-after-schedule.txt`). Code: `<fieldset … disabled={Boolean(scheduleReason)}>` with `scheduleReason = … !target ? 'Choose the file first…'`, and for reports `disabled={Boolean(scheduleReason) \|\| target === undefined}` where `scheduleReason` includes `problem`. | Show a "Scheduled: Weekly on Monday 07:00 · Stop schedule" line next to the publish button (§8 warnings and status stay on the page). Keep **Off** / a Stop button enabled whenever a schedule is saved, whatever the file state. | High |
| UX-S21-07 | Weak Design | Medium | src/components/PublishPageButton.tsx:124,155-165; src/publishReport.ts:59-61,125 | **Theme 12: the report-page pop-up does not show everything that will be published before Publish now.** The file's header says "Names in the other tables (e.g. Assigned to) are published as shown" and "Figures from fewer than 3 people are not hidden in this file". The pop-up shows neither (PUB-17 keeps "the essentials"). Unticking "Hide figures from fewer than 3 people" gives no consequence text, unlike the dashboard pop-up (PublishDialog.tsx:73). The pop-up also does not say the chosen file is overwritten (PublishDialog says "— overwritten by each publish"). [browser] | The `report-dialog.txt` text has no "Names in the other tables" line, and `team.html` header has it. The E2E test asserts its absence (`publish-report-page.e2e.mjs`: `getByText(/…Names in the other tables…/).count() === 0`). | Name in the pop-up every disclosure the file's header names (other tables' names, small groups not hidden) and say "overwritten by each publish". This can be one short line each, or a "What the file says" ⓘ. | High |
| UX-S21-08 | Bug | Medium | src/standalone/ViewerApp.tsx:194; src/publishReport.ts:80,83-86 | **Misleading row counts in a report file.** The count uses `table.all` (the rows before the publisher's Totals-only cut). A table whose person rows were dropped reads "1 of 5 rows" with an empty search, which suggests 4 rows are filtered away in the reader's view. A Total-only table reads "0 of 4 rows". [browser] | `team.html`: "Capacity and workload — Recorded utilization % · team & people: 1 of 5 rows"; "Old Calculation December 2026: 0 of 4 rows" with only a Total row. | Count the rows in the file ("1 row; 4 rows of team members not published"). Keep `all` for the header note, not for the table status (§5 count = "{shown} of {total}" of what the reader can see). | High |
| UX-S21-09 | Bug | Medium | src/standalone/viewer.css:1-13 (inherits src/fresh.css:44 `.eyebrow{color:var(--text-3);font-size:10.5px}`, src/index.css:2,13 `--text-3`) | **Text contrast in the file is below 4.5:1 in both themes.** It affects people outside the app, who cannot change the theme tokens: the eyebrow "PUBLISHED PAGE", the KPI captions, pie percentages and every DataTable header (sort buttons). The eyebrow is also 10.5 px, against 11 px in §11. [browser] | Computed: `#8b93a1` on `#fff` = **3.09:1** (light); `#6e7583` on `#171a21` = **3.76:1** (dark). Measured on the eyebrow, `od-kpi-caption`, pie % `small`, and the table header `sort-button` at 11 px. | Darken `--text-3` to ≥4.5:1 in both themes (an app-wide token change, §11), or use `--text-2` for these texts. Make the eyebrow 11 px (§11). | High |
| UX-S21-10 | Bug | Medium | src/publishData.ts:114-118,279-282; src/publishReport.ts:123; src/standalone/ViewerApp.tsx:49 | **Theme 7: a running period is published as if it were complete.** The file states "Found on: 2026 (whole year)" and "Period: Q4 2026" on 11 Dec 2026, with no "so far / to date" mark. The default cut is the current year, so a reader takes the totals as the year's. The "December 2026 **Partial**" pill only survives inside one table cell, glued to the month. [browser] | `conq.html` header: "Data published: Found on: 2026 (whole year) · 6 of 8 rows". `team.html`: "Period: Q4 2026"; the cell reads "December 2026Partial". | Add "(to {publish date})" to any period that has not ended at publish time, and state it in the header. Collect pill texts with a separator. | High |
| UX-S21-11 | Weak Design | Low | src/components/PublishDialog.tsx:61; src/components/PublishPageButton.tsx:149 | **The two publish pop-ups have different eyebrows for the same action** (§4 `AREA · CONTEXT`). [browser] | "ON-DEMAND · COST OF …" against "PUBLISH · TEAM OVERVIEW". | Use one form, e.g. `PUBLISH · {PAGE}`, in both. | High |
| UX-S21-12 | Weak Design | Low | src/components/PublishDialog.tsx:63-99; src/components/PublishPageButton.tsx:151-184 | **The two publish pop-ups word and structure the same parts differently** (§3, §4). Schedule is a fieldset legend "Schedule (on this computer)" in one and "Schedule" in the other. File is a bare `<strong>File</strong>` pseudo-heading in both, while the other groups use legends. The file line is "Not chosen yet: Publish now asks where to save it (suggested …)" against "… — chosen on Publish now.". Help text is a muted `small` in one and not muted in the other. The table pop-up puts several sentences of help inside the warning Notice (§2: help behind ⓘ). [browser] | `dialog.txt` and `report-dialog.txt`. | Use one shared publish pop-up skeleton (a target block, the schedule block and the disclosure Notice), with help behind ⓘ. | High |
| UX-S21-13 | Weak Design | Low | src/components/PublishDialog.tsx:65,80-85,93-96; src/components/PublishPageButton.tsx:156-157,166-171,179-184 | **Text sizes in the publish pop-ups are off the §11 type scale.** [browser] | Computed: `STRONG File 16px`, `P … chosen on Publish now 16px`, `SMALL.muted 13.333px` (the browser's default `small`), and the eyebrow `10.5px`. §11 allows 11/12/13 px for these. | Style these through the form classes (13 px body, 12 px help). | High |
| UX-S21-14 | Weak Design | Low | src/standalone/ViewerApp.tsx:48,161-163,183; src/components/PublishDialog.tsx:59 | **One file and one pop-up use three date formats.** [browser] | Header "11 Dec 2026, 18:35 UTC" (`exportStamp`); Rows "Jan 02, 2026, 10:00 AM UTC" (`formatDateTime`); date cells "2026-07-02"; the schedule note "Dec 14, 2026, 07:00 AM UTC". | Use one date-time format in the file and the pop-up (standard is silent, see Not covered). | High |
| UX-S21-15 | Weak Design | Low | src/publishCollect.ts:43-47; src/standalone/ViewerApp.tsx:189 | **Hand-built tables lose their alignment and formatting in the file.** Their number columns are left-aligned (§5 says right): only the `align-right` class is read, so a `num` or other cell class is ignored. Units stay in the cells ("+678.73h") while the header says "PLAN H". A column with an empty label gets a header with the text `' '` and no accessible name. [browser] | `team.html`: "Where pressure is concentrated" and "Planning horizon" show left-aligned hours. Code: `label: column.label \|\| ' '`. | Read the alignment from the computed style or `num`; name empty headers (e.g. "Row"). | High |
| UX-S21-16 | Weak Design | Low | src/standalone/ViewerApp.tsx:83-90 (ChartGrid); NarrativeFields.tsx:96 | **A Narrative in the file does not take the height of its sentences.** The help says "A narrative takes the height of its sentences", but the Summary panel in the file is about 440 px tall for 3 lines, mostly empty. [browser] | `conq.html-light.png`: the Summary panel spans 800–1245 px. | Let the narrative's grid row size to its content in the viewer as in the help, or correct the help. | Medium |
| UX-S21-17 | Weak Design | Low | src/components/NarrativeFields.tsx:81-82 | **The move-rule buttons have the wrong class.** §6 says ↑ / ↓ are a `text-button` named "Move {item} up/down"; these are `ghost`. The names are correct. [code] | `className="ghost" … aria-label={\`Move rule ${index + 1} up\`}` | Use `text-button`. | High |
| UX-S21-18 | Weak Design | Low | src/components/NarrativeView.tsx:20 | **The empty narrative is a hand-built muted paragraph, not `EmptyState` (§8).** [code] | `<p className="muted narrative-empty">Nothing to report for this selection.</p>` | Use `EmptyState`, with a detail saying what to change. | High |
| UX-S21-19 | Weak Design | Low | src/components/PrintView.tsx:116,126; src/exports.css:11-13,25 | **The print view breaks §11 and shows a placeholder on screen.** It sets its width with an inline `style` (§11: no inline style for layout). It uses hard-coded colours (`#dfe4ea`, `#1b1f24`, `#cfd6de`, `#555`) instead of tokens. The on-screen preview footer shows the literal text "Page n of m". [code] | `style={{ width }}`; `<span className="print-footer-pages">Page n of m</span>` (hidden only in print). | Set the width with a class per paper and orientation, use tokens (or print tokens), and drop or word the placeholder ("Page numbers are added when printed"). | High |
| UX-S21-20 | Bug | Low | src/components/PrintView.tsx:95-105 | **After 5 s the print goes ahead with charts that have not drawn, with no mark (theme 7).** [code] | `if ((stable >= 2 \|\| tries > 100) && !done.current) { … latest.current() }`; `tries > 100` at 50 ms = 5 s, whatever `drawn` is. | On timeout, print a "Not drawn in time" note in the empty boxes, or tell the person in the Background job. | Medium |
| UX-S21-21 | Bug | Low | src/components/PublishDialog.tsx:38 | **Theme 11: the pop-up's preview can differ from what is published.** The row count is memoised only on the hours choices. If the page's rows or the `prepare` prop change while the pop-up is open (a newer-data reload), the warning keeps the old count, but Publish now runs the new `prepare`. [code] | `useMemo(…, [choice.names, choice.hideSmall, choice.sample])` with `eslint-disable … exhaustive-deps`. | Include `prepare` in the dependencies, or freeze the cut when the pop-up opens and publish that. | Medium |
| UX-S21-22 | Weak Design | Low | src/components/PublishDialog.tsx:43,99 | **The pop-up says "Choose the file first" while the file is still being looked up.** The schedule is disabled with that reason during loading (`target === undefined`), although a file may be chosen. The report pop-up handles this case. [code] | `!target ? 'Choose the file first: …'` (undefined is falsy). | Treat `undefined` as loading (as PublishPageButton.tsx:173). | High |
| UX-S21-23 | Improvement | Low | src/standalone/ViewerApp.tsx:33 | **The damaged-file message tells a reader outside the app to "Publish it again from the app".** [code] | `"This file’s data could not be read: it may be damaged. Publish it again from the app."` | Say "Ask the person who sent it (see the file name) to publish it again." | High |
| UX-S21-24 | Weak Design | Low | src/standalone/ViewerApp.tsx:68,135 | **The same status is worded two ways in the file.** [browser + code] | Table: "6 of 6 rows of this file shown."; Dashboard: "{n} of {m} rows of this file counted." | Use one wording (§5 Count). | High |
| UX-S21-25 | Improvement | Low | src/standalone/ViewerApp.tsx:122 | **Dashboard tabs in the file are hand-built** (`role="tab"` buttons with no `aria-controls` and no arrow-key handling) instead of `SectionTabs` / `ResultTabs` (§7). Keyboard behaviour is not verified: the dashboard file was not generated. | `<button … role="tab" aria-selected=…>` in a `div role="tablist"`. | Use the shared tabs component. | Medium |

## 3. Counts
- By severity: Critical 0 · High 2 · Medium 8 · Low 15 (total 25)
- By category: Bug 11 · Weak Design 12 · Improvement 2 · Open Item 0 · Future Item 0

## UI defaults register

| Default | Value | Location | Standard / requirement | Verdict |
|---|---|---|---|---|
| Publish: hours choice (dashboard) | Totals only, unless "with names" was used last time on this computer | PublishDialog.tsx:31; publishData.ts:50 | §12 pre-ticked / LIM-60 "never pre-ticked" | **Differs** (UX-S21-05) |
| Publish: people's figures (report) | Totals only + Hide <3, unless remembered otherwise | PublishPageButton.tsx:116; publishReport.ts:49 | §12, PUB-08 | **Differs** after first use (UX-S21-05) |
| Publish: Hide figures from fewer than 3 people | Ticked (remembered when unticked) | same | §12 safe | OK at first, remembered thereafter |
| Publish: Publish the sample hours | Unticked | publishData.ts:38 | §12 | OK |
| Publish: Tabs (Team overview) | All ticked | PublishPageButton.tsx:104 | §12 exception 2026-12-05 | OK (recorded exception) |
| Publish: what is cut | The publisher's current filter row; table pages default to the **current year** | PublishDialog / insightFilters | §7 period = top-bar month | Differs from §7, but visible in the pop-up; the file does not say "to date" (UX-S21-10) |
| Publish: target file name | `{page}.html` (suggested) | standaloneHtml.ts:13 | — | OK |
| Schedule mode | Off | publishSchedule.ts:21 | — | OK |
| Schedule day / time | Monday, 07:00 local | publishSchedule.ts:21 | — | OK, visible when Daily/Weekly is chosen |
| Scheduled run's choices with no saved setup | Safe ones | PublishPageButton.tsx:70; publishData.ts:58 | §12 | OK |
| Viewer theme | Auto (system), the file's own choice afterwards | viewer.tsx:13 | — | OK |
| Viewer filter row | Nothing narrowed (every row of the file) | viewerFilterRules.ts:6-11 | Differs from the app (current year), deliberately | OK, said in the header |
| Viewer first tab | Insights / Dashboard | ViewerApp.tsx:93,137 | §12 first tab = overview | OK |
| Viewer Rows columns | Last updated by / on hidden | ViewerApp.tsx:162-163 | — | OK (Columns n of m shown) |
| Export PDF: charts | All | PrintView.tsx:47-48 | §12 own, safe | OK |
| Export PDF: Include the active filters | On | printExport.ts:11 | own view | OK, stated under the title |
| Export PDF: paper / orientation | A4 landscape | printExport.ts:11 | — | OK, visible |
| Export PDF: footer date / time | Both on | printExport.ts:11 | — | OK |
| Narrative: auto sentences / rules | None / none; mode Every rule; period length Month | NarrativeFields.tsx:18,51,91 | — | OK |
| Narrative: threshold when ticked | Above 0 | NarrativeFields.tsx:24 | Pre-filled real default | OK |
| New rule | Total > (empty), tone Info | NarrativeFields.tsx:15 | — | OK; an empty value never matches |

## Uniformity summary

| Component type | Follow | Differ | Notes |
|---|---|---|---|
| Pop-ups (§4) | 3 (Publish table/dashboard, Publish report, Export PDF use `Modal` with Cancel then main action) | 2 | Eyebrows differ (11); the print view is a hand-built dialog without focus handling (03) |
| Forms (§3) | Cancel/primary order, `(optional)` labels and the disabled-reason line followed in all 3 forms | 3 | A `<strong>` pseudo-heading; help inside a Notice; off-scale type (12, 13) |
| Tables (§5) | Viewer Rows and report tables use `DataTable` (2/2) | 2 | Report-table count misleads (08); hand-built numbers left-aligned and units in cells (15) |
| Buttons (§6) | Primary/ghost/text-button in most places | 1 | Narrative ↑↓ are ghost (17) |
| Tabs / filters (§7) | Viewer filter row: `MultiSelect`, Reset filters last; table page `ResultTabs` | 1 | Dashboard tabs hand-built (25); Reset filters is a `text-button` where §7 says ghost — same as the app's filter rows, not counted separately |
| Messages (§8) | Results go to Background jobs (publish, PDF); loading is `p.muted role=status` | 2 | Narrative empty state (18); data warnings missing from the file (02) |
| KPI tiles (§9) | `Metrics`/`Metric`/`MetricPair` in report files | 1 | Six tiles stand as 5 + 1 in `team.html` (the standard's own "Today" note); Util colours become plain arrows in the file |
| Colours / type (§11) | viewer.css uses tokens | 3 | `--text-3` contrast (09), print view hard-coded colours and inline width (19), off-scale sizes (13) |
| Release pages (§10) | not in this slice | — | — |

## Not covered
- **The dashboard file with Time Writing hours** (`publish-hours-totals`): not generated. The hours choices and banners were judged from the code only, and the dashboard tabs' keyboard behaviour was not verified (UX-S21-25).
- **The desktop app paths** (Electron `printToPDF` footer, `publishHtml` target): not runnable here.
- **Firefox and Safari** (download mode, no page numbers): not run, only Chromium.
- `docs/UI-STANDARDS.md` is silent on:
  - one date and time format;
  - what a published or printed file must say about data age, partial periods and warnings (UX-S21-02, 10). A rule for exported artefacts would help;
  - print layout of tables (UX-S21-01, 04);
  - a page-level indicator for an active schedule (UX-S21-06).
- **Possible Improvement to the standard:** §7's "Reset filters (ghost)" disagrees with every filter row, which uses `text-button`, including the viewer's.
- **Theme status in this slice:**
  - Clean of themes 1/9/10 (no Azure or Git writes besides meetingWrites.ts, which has a central guard that fails closed), 3, 15 and 16.
  - Theme 7: found (02, 10, 20).
  - Theme 11: found (21).
  - Theme 12: found (07).
  - Theme 13: found as the remembered pre-selection (05).
