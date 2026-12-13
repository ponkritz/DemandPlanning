# S19 — PI meeting output (.pptx, OOXML, HTML template, executive deck, Monthly pack) — review-uiux

Reviewer: review-uiux (independent review team). Read only; every file created lives in the scratchpad.

**Browser check: yes.** The built app (`/home/user/Test/dist`) was served by a static server from the scratchpad and driven
with Playwright (Chromium at `/opt/pw-browsers/chromium`; the shared e2e helpers and fakes imported read-only). Runs:
(1) synthetic sample → Pulse Check → Monthly pack (1280 px, 390 px, dark), Download .pptx, Admin → Pages & reports →
Monthly pack; (2) mocked GitHub + Azure (the TC-PIR-119 fixtures copied to the scratchpad) → PI Review → Download .pptx
and Conduct PI Meeting without a template, then PI Review setup → PowerPoint template: uploads of `notes.txt`, a broken
`.pptx`, a 2-slide `.pptx`, a `.pptm`, then the synthetic template; Remove dialog; both decks again with the template;
(3) mocked Git token → Monthly pack setup uploads (`notes.txt`, broken zip, a .pptx without the two slides, our own plain
export). **Generated files inspected:** `pack.pptx` (plain Monthly pack), `pi-builtin.pptx`, `pi-template.pptx`,
`pi-builtin.html`, `pi-template.html` (unzipped / rendered at 1280 × 720 in the scratchpad; font sizes, title
placeholders, shape order, overflow and headings measured). Each finding says whether it rests on the browser / file
check (**[B]**) or on reading the code (**[C]**).

## 1. Coverage

- src/components/PiDeckTemplatePanel.tsx — read in full
- src/components/MonthlyPackPanel.tsx — read in full
- src/components/MonthlyPackSetupPanel.tsx — read in full
- src/piMeetingPptx.ts — read in full (lines 1–472 and 473–861)
- src/piMeetingHtmlTemplate.ts — read in full (lines 1–529 and 530–680)
- src/piMeetingExec.ts — read in full
- src/pptx.ts — read in full
- src/pptxTemplate.ts — read in full
- src/ooxmlNormalize.ts — read in full
- src/monthlyPack.ts — read in full
- src/monthlyPackBasics.ts — read in full
- src/useMonthlyPack.ts — read in full
- src/packInputs.ts — read in full
- Context read (not in the slice): docs/UI-STANDARDS.md (in full); src/meetingWrites.ts:1–60; src/useGitStorage.ts:1005–1060;
  src/releaseOverview.ts (noData lines 27–29, 158–189); src/access.ts:92–93; src/pages/AdminPage.tsx:340–370;
  e2e/helpers.mjs, e2e/monthly-pack.e2e.mjs:1–80, e2e/pi-meeting-pptx.e2e.mjs:1–230.

**Known issues re-checked** (docs/KNOWN-ISSUES.md; docs/CODE-REVIEW-BACKLOG.md has no entry touching this slice):
KB-220 (FileButton) — fixed, both upload buttons are real `<button>`s [B]; KB-221 (Remove names every use) — fixed, the
dialog text verified [B]; KB-75 (Epic selects overflow) — fixed at 1280 px [B]; KB-194 (Monthly pack template safe open) —
fixed, `openPptxSafely` used (pptxTemplate.ts:227, 241) [C]; KB-192 / KB-193 — fixed in the replacers and `xmlAllowed` [C];
KB-197 (hidden slides) — fixed, `shown()` piMeetingPptx.ts:823 [C]; KB-43 (bullet anchor by index) — still present as
accepted (monthlyPack.ts:41–63) [C]; LIM-291 / LIM-316 (shrink to 30 %) — still present (pptxTemplate.ts:75–76) [C];
LIM-330 (Monthly pack keeps external links) — still present, `fillTemplate` never strips links (pptxTemplate.ts:239–256) [C];
OI-22 (d)(e)(f) Epic pickers in the pack setup — still open (plain `<select>` "Add Epic…", "Choose an Epic…") [B];
LIM-08 — its text is out of date (UX-S19-29).

**Cross-cutting themes checked in this slice:** 1 and 2 found (UX-S19-02); 7 found (UX-S19-01, -03, -04, -05, -15, -18);
8 found (UX-S19-04, -10); 12 found (UX-S19-08, -12); 14 found for the Monthly pack (UX-S19-01: the produced file never
says a stream is missing); 17 named where a sibling does it right (UX-S19-01, -08, -10, -17). Themes 3, 4, 5, 6, 9, 10,
11, 13, 15, 16: no instance in these files (no audit entries, no Azure writes, no locks, no previews, no `Math.max(...)` on
an unbounded list in a UI path that I could make large — piMeetingPptx.ts:816 spreads the shape ids of one slide only; no
raw `{T(...)}` in JSX).

## 2. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| UX-S19-01 | Bug | High | src/packInputs.ts:22-25; src/monthlyPack.ts:229, 235, 223-224; src/components/MonthlyPackPanel.tsx:121 | **A stream without data disappears from the Monthly pack and from its .pptx without a word** (themes 7 and 14). A stream that is "not set up" or "not fetched yet" (and has no entered counts) becomes `releases: []`, `supported: 0`; the Deliverables line is filtered out (`filter((line) => line.releases.length)`), the "Supported:" line drops it (`line.supported > 0`) and the YoY sums treat it as zero. The panel shows "No bullets yet." and the exported box is blank, so the monthly call's slide reads as "nothing was released", which is a different statement. | **[B]** Synthetic sample: Pulse Check → Releases says for every stream "Not set up … No data (not set up): an Admin can enter the counts"; the Monthly pack tab for the same month shows *Actions/Deliverables Realized: "No bullets yet."*, *Key takeaways: "No bullets yet."*; `pack.pptx` slide 2 "Actions/Deliverables Realized" holds one blank run. Code: `entered ? (…) : stream.releases.map(label), supported: supportedCount(stream) ?? completed` — `stream.noData` is read only for `entered` and never passed on (StreamMonth has no field for it). | Carry `noData` into `StreamMonth` and write a generated line per affected slide line ("DP: no data for November 2026 — not fetched") in the panel and in both .pptx paths; the sibling that does it right is Pulse Check's Releases tab (`releaseOverview.ts:181` noData text). | High |
| UX-S19-02 | Bug | High | src/components/MonthlyPackSetupPanel.tsx:24, 74, 79; src/components/MonthlyPackPanel.tsx:36; src/useGitStorage.ts:1009-1013 | **The shared Monthly pack setup is editable without "Monthly pack: setup", and pack text and setup are editable in View as** (themes 1 and 2). The setup panel unlocks every field and Save to Git on `git.connected && !git.readOnly && !git.isSample` — no `can('pack.setup')`, no `viewingAs`; the text panel checks `can('pack.text')` but not View as; the writer `writeMonthlyPack` checks only connection and sample. The template writer next to it is guarded (meetingWrites.ts:31-36 checks View as, read-only and `pack.setup`) — the JSON writers are not. | Code: `const editable = git.connected && !git.readOnly && !git.isSample` (Setup:24); `writeMonthlyPack(…) { if (!config \|\| !token) …; if (isSample) …; return trackWrite(…) }`. Sequence: a person with a writable Git token but without `pack.setup` (or anyone in View as) opens Admin → Pages & reports → Monthly pack, changes a line's streams, Save to Git → `monthly-pack-setup.json` is overwritten for everyone. Not run in the browser (needs a writable mocked repo); whether such a person can reach the Admin section depends on AdminPage's area gate (not in the slice). | Give `writeMonthlyPack` the same refusal list as `meetingWriteRefusal` (right per file: `pack.setup` for the setup, `pack.text` for a month's text, plus View as); in the panels disable with the reason (`WriteBlocked`, §3 Missing permission). | Medium |
| UX-S19-03 | Bug | Medium | src/piMeetingPptx.ts:624-629, 640, 685; src/piMeetingExec.ts:415-418 | **The .pptx drops the figures of the trend charts but says they are in its table.** On a "Trends, peaks and spikes" slide the `side-by-side` block holds the line chart and either the spikes table or "No spike in this PI."; `drawBlock` draws only a `<table>` found there, so the per-month points are never written (and the "No spike" sentence is dropped too), while the chart note on the slide says "here each chart's figures are in its table" (theme 7: a missing figure presented as present). | **[B]** `pi-builtin.pptx` slides 15 and 16 ("Features closed (by month)", "Ad-hoc Features added (by month)"): text = cards (Average, Peak, Spikes), the Rule sentence, then "Charts are drawn in the HTML deck; here each chart's figures are in its table." — no month or value anywhere. Code: `if (table) drawBlock(out, table, …); return true` (624-629). | For a line chart write its points as a two-column table (month, value) — the HTML deck has them in `trend.points` — and draw the paragraph when there is no table; or change the note on such slides to say the line is only in the HTML deck. | High |
| UX-S19-04 | Bug | Medium | src/packInputs.ts:46-51; src/monthlyPack.ts:217-220, 246, 251, 128-129 | **A failure of the capacity model silently removes the utilisation lines** (themes 7 and 8). `packUtilization` catches any error of `capacityModel` and returns `[]` → `null`; then the Summary sentence, the Capacity lines of Observations and Support, and the Overload risk are not generated and the KPI shows "—" — nothing says the figure could not be worked out or why. | Code: `try { return capacityModel(…).people… } catch { return [] }`; `if (u.month == null) return ''`. Not provoked in the browser. | Keep the error and show "Utilisation: not worked out (reason)" in the panel and the exported Summary, as the PI deck's `missingBlock` does (piMeetingExec.ts:36, "— with the reason"). | Medium |
| UX-S19-05 | Bug | Medium | src/monthlyPack.ts:179-186, 222-227 | **The YoY line has no caveat for missing or partial last-year data.** Last year's months count 0 when their release data is not loaded (most sources hold only recent months); with `lastYtd === 0` the line disappears, and with a part of last year loaded it prints a confident "+n% … (Nov YTD vs. last year)". | Code: `lastYtd = lastYear.reduce((sum, at) => sum + supportedOf(line, at), 0)`; `if (!withData.length \|\| pack.overall.lastYtd === 0) return ''`. Not verified with real data. | Count the months of each year that have data; say "YoY not available: no data for 2025" or "based on n of 11 months" in the line. | Medium |
| UX-S19-06 | Weak Design | Medium | src/piMeetingPptx.ts:662-669, 704-739; src/pptx.ts:28-29 | **The generated decks have no slide titles for assistive technology, and the eyebrow is read before the title.** Without a title placeholder in the layout, every native slide writes the eyebrow and the title as plain text boxes (eyebrow first in the shape tree); the built-in template and the Monthly pack's plain export have no title placeholder at all, so PowerPoint's accessibility checker reports "Missing slide title" on every slide and screen-reader slide lists are empty. | **[B]** `pi-builtin.pptx`: 28 of 28 slides without `<p:ph type="title">`, order "Eyebrow 2:AGENDA \| Title 3:Agenda …"; `pi-template.pptx`: 4 of 29 (title, dividers, closing); `pack.pptx`: 2 of 2. With a template that has a title placeholder the order is right ("Title 2 \| Eyebrow 3"). | Give the built-in layout and `pptx.ts`'s layout a title placeholder and write each slide's title into it (first in the tree), the eyebrow after it. | High |
| UX-S19-07 | Improvement | Medium | src/piMeetingPptx.ts:536, 546-547, 672-673; src/pptxTemplate.ts:72-77; src/pptx.ts:33 | **Body text of the exported decks is small for a projected meeting deck.** CSS px are written as `px × 0.75 pt` on a 13.33 in slide (12 px → 9 pt), native slides scale fonts down to 60 % (`Math.max(0.6, scale)`) with a 6 pt floor, and shrink on overflow goes to 30 % (LIM-291 accepts it for the template's Feature slide only, not for native slides). The plain Monthly pack writes its bullets at 10 pt. | **[B]** Effective sizes measured in `pi-builtin.pptx`: most runs 8.8–11.2 pt, minimum 6.7 pt (slides 3, 6); `pi-template.pptx`: 6.3–10.1 pt on native slides, template slides 14 pt; `pack.pptx`: 10 pt bullets. HTML deck at 1280 × 720: 11–12 px minimum. | Set a minimum of about 12 pt for body text in the .pptx (run on to "(n of N)" slides instead of shrinking below it), and record the accepted floor in the requirement. | High |
| UX-S19-08 | Weak Design | Medium | src/components/MonthlyPackSetupPanel.tsx:57 | **Removing the Monthly pack template uses `window.confirm`** for a shared write that changes everyone's export (UI-STANDARDS §4 Confirmations; theme 12). The PI Review template's removal next door uses a `Modal` naming what changes and where (PiDeckTemplatePanel.tsx:109-115) — the sibling to re-use. | Code: `if (!window.confirm('Remove the PowerPoint template from Storage? The export then uses the plain layout.')) return`. | Use the same Modal (eyebrow `PULSE CHECK · TEMPLATE`, Cancel ghost / Remove template `danger-button`, names the repository and that the file stays in history). | High |
| UX-S19-09 | Weak Design | Medium | src/components/MonthlyPackSetupPanel.tsx:20, 41-71, 77; src/components/MonthlyPackPanel.tsx:29, 60-83, 147 | **Results of actions are shown in the page, not in Background jobs (§8), and the slice does it two ways.** Upload, Remove, Save to Git, Copy and Download results are a `Notice` in the panel (an error shown as tone `warning`, a success as tone `info`); the PI template panel sends the same kind of results to Background jobs (`recordJob`, PiDeckTemplatePanel.tsx:67-80). | **[B]** Monthly pack setup upload of `notes.txt`: in-panel notice "This is not a PowerPoint (.pptx) file." (class `notice warning`), no Background jobs entry; PI template upload of the same file: nothing on the panel, Background jobs "notes.txt is not saved: Choose a PowerPoint Presentation (.pptx)." | Move the results of the pack panels to Background jobs (§8), keeping only warnings about the data on the page; name the file in the message as the PI panel does. | High |
| UX-S19-10 | Bug | Medium | src/components/MonthlyPackSetupPanel.tsx:36, 81, 84-86 | **A template that cannot be read looks like no template** (theme 8). A failed read sets `state: 'unknown'`, so the panel shows no template line at all, offers **Upload template…** (not Replace) and hides Remove and History — the person cannot tell a template exists. The PI panel shows "Could not be read: {error}" (PiDeckTemplatePanel.tsx:85) — the sibling to re-use. | Code: `.catch(() => { if (live) setTemplate({ state: 'unknown' }) })`; text: `template.state === 'present' ? … : template.state === 'none' ? … : ''`. | Keep the error and show "Could not be read: …" with Retry, as the PI panel does. | High |
| UX-S19-11 | Bug | Medium | src/components/MonthlyPackSetupPanel.tsx:98, 116 | **The ↑ / ↓ buttons of the slide lines and KPI rows have no accessible name but the arrow** (§6: "Move {item} up" / "Move {item} down"); a screen reader hears "up arrow, button" seven and six times with no object. | **[B]** Accessible names read from the page: `BUTTON:↑`, `BUTTON:↓`, `BUTTON:Remove` per row. | `aria-label={\`Move ${line.label} up\`}` (and down, and "Remove {label}" for the row's Remove). | High |
| UX-S19-12 | Weak Design | Medium | src/components/MonthlyPackSetupPanel.tsx:39-55, 74, 79-88 | **Two save models in one form, and an upload offered to people who may not save it.** The template upload writes to shared Storage the moment a file is chosen, while the Department name and the lines next to it wait for **Save to Git** (§3: every shared change has a Save; theme 12). The Upload button is enabled for anyone with a writable token; without `pack.setup` the writer refuses only after the file is picked — no disabled state with a reason line (§3 File upload / Missing permission). | Code: `FileButton … onFile={(file) => void uploadTemplate(file)}` with no `disabled`; refusal comes from meetingWrites.ts:35. | Show the template in a `SettingsSummary` with **Replace template…** in the panel's `action` and `WriteBlocked` under the heading when it is disabled (the PI panel's layout); keep Department name with the other fields behind Save. | High |
| UX-S19-13 | Weak Design | Medium | src/components/MonthlyPackPanel.tsx:127, 129, 149; src/components/MonthlyPackSetupPanel.tsx:80-89, 103, 110 | **Headings and type sizes off the standard** (§2 "never h4", §11 type scale). Boxes use `h4`; the slide and setup sub-headings render at 18.72 px (browser-default h3; §11: 14 px), help paragraphs at 16 px (13 px), the "Calculated …; type to override" line at 10 px (below the 11 px minimum), the Department name input at 11 px / 600 (form fields 13 px), buttons and inputs at 12.5 px. | **[B]** Computed: pack panel h3 18.72 px, `small.pack-kpi-calc` 10 px, `p.pack-empty` 12.5 px; setup panel `p` 16 px, `h3` 18.72 px, Department input 11 px/600. | Use `h3` for the boxes (14 px) and panel sub-headings, the shared form field and help classes; remove the 10 px size. | High |
| UX-S19-14 | Bug | Medium | src/pptx.ts:19-21, 33 | **The plain Monthly pack .pptx can open with text running out of its boxes.** Every box is `<a:normAutofit/>` without a `fontScale`, which PowerPoint applies only when the text is next edited; a box with many or long bullets (a Deliverables line lists every release name) opens overflowing. The template path computes the scale (`fitScale`, pptxTemplate.ts:90) — the plain path does not. | Code: `<a:bodyPr …><a:normAutofit/></a:bodyPr>` for every box. **[B]** confirmed the attribute in `pack.pptx`; the overflow itself not rendered (no PowerPoint here). | Use `withAutofit(…, fitScale(lines, w, h, 1000))` as the template path does. | Medium |
| UX-S19-15 | Bug | Medium | src/monthlyPack.ts:247; src/components/MonthlyPackPanel.tsx:84-95; src/pptxTemplate.ts:103-105, 141-142 | **The plain .pptx leaves Overall status blank when none is chosen; the template path writes "Not set".** PCK-08's rule ("never a green On Track nobody judged" — "Not set" in grey) is applied only when a template is in Storage; the plain export has an empty status box, and every box without bullets is blank (no "none"). | **[B]** `pack.pptx` slide 1 "Text 4: Overall status / ' '" (one blank run). | Write `notSetStatus` into the plain status box, and "—" or "None this month" in an empty box. | High |
| UX-S19-16 | Weak Design | Medium | src/pptxTemplate.ts:42-52, 226-236 | **The Monthly pack template is read with exact raw-XML patterns, without the normalisation the PI template gets** (theme 17). `shapesOf` matches only `<p:sp>` / `<a:p>` / `<a:t>` without attributes and `checkTemplate` searches `/KPI PULSE/i` in the raw XML, so a label split over two runs (spell check, a format change) or a file saved by another program is refused with "No Performance Pulse slide (with KPI PULSE) was found." although it is there. `normalizePackage` and `paragraphText` (ooxmlNormalize.ts:196, piMeetingPptx.ts:209) already solve this for the PI deck. | Code as cited. Not reproduced with a real third-party file. | Open the pack template with `openTemplate` (normalised) and match labels on the joined paragraph text. | Medium |
| UX-S19-17 | Bug | Low | src/piMeetingExec.ts:148, 182, 201; src/piMeetingPptx.ts:633 | **Instructions for the interactive HTML deck are printed in the .pptx.** The notes under the executive and completion tables say "click a column header to re-sort" and "A Not reviewed number opens the list of the Features not reviewed" — neither works in PowerPoint. | **[B]** `pi-builtin.pptx` slides 6 and 7 carry both sentences verbatim. | Leave those sentences out of the native slides (e.g. a class on the sentence that `drawBlock` skips). | High |
| UX-S19-18 | Weak Design | Low | src/piMeetingPptx.ts:730-738, 793 | **Labelled boxes with nothing in them on Feature slides** (theme 7, mild). The built-in Feature slide shows "Feature description" and "Definition of Done" for every Feature once any Feature has them, "Additional Remarks" and "Review meeting" always — empty for most, with no "none / not given". | **[B]** `pi-builtin.pptx` slide 19: "Definition of Done \| Learnings …"; slide 20: "Feature description \| Definition of Done \| … Review meeting \| Additional Remarks" all without a value. | Fill an empty value with "—" (or "Not given") in `featureValues`, as the HTML deck's "—" rule (PIR-61) does. | High |
| UX-S19-19 | Bug | Low | src/components/MonthlyPackSetupPanel.tsx:76 | **Wrong reason when the sample is loaded**: the setup says "Connect Git storage to change the setup." while the Pulse Check panel for the same state says "Synthetic sample data is loaded: the text cannot be saved." | **[B]** Setup text with the sample loaded: "Connect Git storage to change the setup." | Use the reason list of MonthlyPackPanel.tsx:146 (role, sample, read-only token, not connected). | High |
| UX-S19-20 | Weak Design | Low | src/components/MonthlyPackPanel.tsx:127 | **Thirteen buttons named only "Copy"**: the accessible name does not say which box is copied (WCAG 2.4.6). | **[B]** Button names: "Copy" × 13, "Copy slide as text" × 2. | `aria-label={\`Copy ${entry.title}\`}`. | High |
| UX-S19-21 | Weak Design | Low | src/components/MonthlyPackPanel.tsx:126-134 (CSS `.pack-box`) | **A box's title floats down the box when its row is tall**: `.pack-box` is a grid whose rows stretch, so in the row of KPI Pulse the "Proposed mitigation" and "Leadership support requested" titles sit 67 px below the top and "No bullets yet." near the bottom. | **[B]** Box 379 px high, `h4` top 67 px below the box top (`display: grid`, `align-content: normal`); screenshot `pack-mitigation-box.png`. | `align-content: start` on `.pack-box`. | High |
| UX-S19-22 | Weak Design | Low | src/components/MonthlyPackSetupPanel.tsx:90, 111; src/components/MonthlyPackPanel.tsx:129 | **Hand-built tables differ from §5**: the setup tables' last column header is empty (§5: "Actions"); the KPI value table in the pack has no header row at all. | Code: `<th />`; `<table className="pack-kpi"><tbody>`. | Header "Actions"; `<th scope="row">` for the KPI label. | High |
| UX-S19-23 | Weak Design | Low | src/components/MonthlyPackPanel.tsx:105, 122; src/components/MonthlyPackSetupPanel.tsx:95, 107 | **Symbols differ from §6**: "+" and "+ Add bullet" instead of "＋" (the setup next door uses "＋ Add line"); "×" to remove an Epic chip instead of "✕". | Code as cited. | Use ＋ and ✕. | High |
| UX-S19-24 | Weak Design | Low | src/components/MonthlyPackPanel.tsx:141; src/components/MonthlyPackSetupPanel.tsx:86, 119; src/components/PiDeckTemplatePanel.tsx:107 | **One link, two names**: "History" (pack text, pack template) and "History in GitHub" (setup, PI template). | Code as cited. | One wording, "History in GitHub". | High |
| UX-S19-25 | Bug | Low | src/components/PiDeckTemplatePanel.tsx:60, 87 | **The reason line says "Saving the template to Git — see Background jobs." while the file is only being checked**, and nothing is in Background jobs yet (`recordJob` runs at the end). | Code: `setBusy(true)` before `checkDeckTemplate`; `why = … (busy ? 'Saving the template to Git — see Background jobs.' : '')`. | "Checking the template…" until the write starts, or a running job from the start (§8 Long work). | High |
| UX-S19-26 | Weak Design | Low | src/components/MonthlyPackSetupPanel.tsx:88, 101, 119 | **Form details off §3 / §12**: Department name is optional but its label has no "(optional)"; new rows are pre-filled "New line" / "New KPI", which are saved as they are when not changed. | Code as cited. | "(optional)"; start a new row's label empty with `required`. | High |
| UX-S19-27 | Weak Design | Low | src/components/MonthlyPackPanel.tsx:140; src/components/MonthlyPackSetupPanel.tsx:74 | **Disabled Save to Git without a reason line** (§3: "A disabled main button always says why"). | **[B]** Setup: "Save to Git" disabled at load, no text beside it. | "No changes to save." next to it. | High |
| UX-S19-28 | Weak Design | Low | src/piMeetingPptx.ts:528, 548; src/pptx.ts:15, 29, 34 | **Fixed colours in the .pptx ignore the template's background**: the warning tone is `8A5300`, the plain pack text `1F2A44` / titles `0B2A6F` on `F2F4F8`; the HTML path checks contrast against what is behind (piMeetingHtmlTemplate.ts:398, `readableOn`), the .pptx path does not, so warning text on a dark template background would be unreadable. | Code as cited. Not reproduced with a dark template. | Use scheme colours (or the HTML path's contrast rule) for the warning tone. | Medium |
| UX-S19-29 | Open Item | Low | docs/KNOWN-ISSUES.md:264 (LIM-08) | **A document that disagrees with the code**: LIM-08 says "The .pptx download is a plain 16:9 layout … not the template itself", but since KB-13 the download fills the team template from Storage (MonthlyPackPanel.tsx:69-78). | Doc vs code as cited. | Update LIM-08 to the template fill with the plain layout as fallback. | High |
| UX-S19-30 | Weak Design | Low | src/components/PiDeckTemplatePanel.tsx:138, 151 | **Counts not in the §5 form** "{shown} of {total} {items}": "4 template slides", "35 placeholders". | **[B]** panel text. | "4 of 4 template slides" (or let DataTable write the count). | Medium |
| UX-S19-31 | Weak Design | Low | src/piMeetingHtmlTemplate.ts:512-514 | **Template slides without a title placeholder have no heading in the HTML deck** (the Title, dividers and closing slide of a template made with text boxes); the section's `aria-label` still names the slide. | **[B]** `pi-template.html` slides 1, 18, 21, 29: no `h1–h3` / `role="heading"`. | Mark the box holding `{PITitle}` / `{AssignedTo}` as the heading when no title placeholder exists. | High |
| UX-S19-32 | Weak Design | Low | src/piMeetingExec.ts:24, 176 | **"Other" bars in the executive chart are #c4ccd6 on white (≈1.6:1)**, below the 3:1 non-text contrast of WCAG 1.4.11; the table beside it carries the numbers, so no information is lost. | Code: `other: '#c4ccd6'`. | A darker neutral (≥ 3:1). | Medium |
| UX-S19-33 | Weak Design | Low | src/piMeetingPptx.ts:780, 859 | `DeckResult.warnings` is always `[]` and nothing reads it — a field that suggests the deck reports problems when it never does. | Code: `return { …, warnings: [] }`; no reader in src. | Remove it, or fill it (e.g. the trend data left out, UX-S19-03). | High |
| UX-S19-34 | Improvement | Low | docs/UI-STANDARDS.md §12 (Period) vs src/components/MonthlyPackPanel.tsx:137 | **The standard has no rule for a page whose period is deliberately not the top-bar month**: the Monthly pack is for the month before the header month (PCK-01), which §12 "Period: the top-bar month" does not allow. | **[B]** top bar December 2026, pack "November 2026 · two slides". | Add the exception to §12 (the pack's month shown in the tab and panel title). | High |

### Counts

| Severity | Count |
|---|---|
| Critical | 0 |
| High | 2 |
| Medium | 14 |
| Low | 18 |

| Category | Count |
|---|---|
| Bug | 12 |
| Weak Design | 19 |
| Improvement | 2 |
| Open Item | 1 |
| Future Item | 0 |

## 3. UI defaults register

| Default | Value | Location | Standard / requirement | Verdict |
|---|---|---|---|---|
| Monthly pack month | The month before the top-bar month | MonthlyPackPanel.tsx:137 (month from the page) | §12 Period: top-bar month; PCK-01 | Differs from §12 by requirement; visible in tab and title — standard needs the exception (UX-S19-34) |
| Pack setup when none in Git | Default lines (S&S IT, DP, CP, IOCC, PPU, Content, Tool validation) and six KPI rows | monthlyPackBasics.ts:7-26; MonthlyPackPanel.tsx:143 | §12 visible default | OK — named in an info notice |
| PPU line | No streams, no Epics | monthlyPackBasics.ts:14 | — | Weak: a default line that always counts 0 with no hint (part of UX-S19-01) |
| Overall status | "Not set" | MonthlyPackPanel.tsx:130; pptxTemplate.ts:104 | PCK-08 | OK in panel and template; plain .pptx blank (UX-S19-15) |
| KPI value | Empty; placeholder shows the calculated value; "—" when none | MonthlyPackPanel.tsx:129 | §12 pre-filled | OK — placeholder, not saved |
| Typed bullet | Empty, placeholder "Type the bullet…" | MonthlyPackPanel.tsx:107 | §12 | OK — empty bullets are not saved (monthlyPack.ts:102-105) |
| Download .pptx layout | Team template when one is in Storage, else plain layout | MonthlyPackPanel.tsx:67-83 | §12 "a default that matters is visible" | Weak: which one you get is said only after the download |
| Department name | Empty (template title text kept) | MonthlyPackSetupPanel.tsx:88 | §3 optional | OK value; label lacks "(optional)" (UX-S19-26) |
| Capabilities label | "Capabilities (Projects & Services)" pre-filled | MonthlyPackSetupPanel.tsx:106 | §12 pre-filled = real default | OK |
| New slide line / KPI row | "New line" / "New KPI", metric "Typed per month", no streams | MonthlyPackSetupPanel.tsx:101, 119 | §12 pre-filled | Weak: placeholder text that gets saved (UX-S19-26) |
| Streams of a new line | None ticked | MonthlyPackSetupPanel.tsx:101 | §12 pre-ticked | OK |
| KPI Epic | "Choose an Epic…" (none) | MonthlyPackSetupPanel.tsx:115 | §12 pre-selected | OK |
| File picker filter | `.pptx` + presentation MIME | PiDeckTemplatePanel.tsx:91; MonthlyPackSetupPanel.tsx:84 | §3 File upload | OK |
| PI deck template | Built-in look when none in Storage | PiDeckTemplatePanel.tsx:30, 84-85 | PIR-118 | OK — "None: … use the built-in look" visible |
| Built-in template accent | The meeting setup's accent, else the default | PiDeckTemplatePanel.tsx:106; piMeetingPptx.ts:693 | PIR-118 | OK |
| Built-in Title fields | Only fields with a value (QMS, Author, Dept, Date only with the title page) | piMeetingPptx.ts:787-793 | PIR-118 | OK |
| Built-in Feature slide boxes | Description / DoD boxes on every Feature slide once one Feature has them | piMeetingPptx.ts:793 | — | Weak: empty labelled boxes (UX-S19-18) |
| Template slides used | Slides 1–3; the last slide of more than three = closing; slides between ignored | piMeetingPptx.ts:190-208 | PIR-110, PIR-160 | OK — said in the summary and as a warning |
| Unknown placeholder | Left as written in the deck | piMeetingPptx.ts:293, 269 | PIR-111 | OK — warned after the upload; shows "{Mystery}" to the audience if ignored |
| External links in the template | Removed (hyperlinks kept) — PI deck only | piMeetingPptx.ts:137-182, 857 | D6 recommended default | OK for PI deck; Monthly pack keeps them (LIM-330, still open) |
| Native slide font scale | Down to 60 %, 6 pt floor; shrink to 30 % | piMeetingPptx.ts:536, 672-673; pptxTemplate.ts:75 | LIM-291 (template slides only) | Weak (UX-S19-07) |
| Charts in .pptx | Not drawn; table carries the figures; a note says so | piMeetingPptx.ts:624-630, 685 | PIR-116 | Wrong for line charts (UX-S19-03) |
| Footer | "n / N" left, Org name right, on every slide but Title and closing | piMeetingPptx.ts:642-650 | PIR-169 | OK |
| Template removal confirmation | PI: Modal; Monthly pack: `window.confirm` | PiDeckTemplatePanel.tsx:109; MonthlyPackSetupPanel.tsx:57 | §4 | Differs between the two (UX-S19-08) |
| Epic order in exec tables | Setup's epicOrder (Epic ID or number of Features) | piMeetingExec.ts:147-148 | PIR-51 | OK — named in the note |

## 4. Uniformity summary

| Component type (UI-STANDARDS) | Places | Follow | Differ | Notes |
|---|---|---|---|---|
| §1 Page layout | 0 own pages (panels only) | — | — | Not applicable |
| §2 Panels | 4 (PI template, Template check, Placeholders, Pack, Pack setup = 5) | 3 | 2 | Pack panels: `h4` boxes, sub-headings outside the standard sizes (UX-S19-13) |
| §3 Forms | 3 (PI template, Pack text, Pack setup) | 1 (PI template) | 2 | Setup edits inline without SettingsSummary/Edit…, mixed save models, no reason on disabled Save, no "(optional)" (UX-S19-12, -26, -27) |
| §3 File upload | 2 | 1 | 1 | Pack upload not in the `action` slot and no `WriteBlocked` reason (UX-S19-12) |
| §3 Epic picker | 3 (setup lines, Capabilities, KPI Epic) | 0 | 3 | OI-22 (d)(e)(f), still open |
| §4 Pop-ups / confirmations | 2 | 1 | 1 | `window.confirm` (UX-S19-08) |
| §5 Tables | 5 (2 DataTable, 3 hand-built) | 2 | 3 | Hand-built setup/KPI tables without "Actions" header or headers (UX-S19-22); counts form (UX-S19-30) |
| §6 Buttons / symbols | 3 panels | 1 | 2 | ↑ ↓ unnamed, + / × (UX-S19-11, -23); "Copy" names (UX-S19-20) |
| §8 Messages | 3 panels | 1 (PI template → Background jobs) | 2 | In-page results (UX-S19-09); loading line only in PI panel (`role="status"` "Loading the template…") |
| §9 KPI tiles / charts | Generated decks only | — | — | Deck charts are inline SVG by design (PIR-109); outside the app's `ChartFrame` rule |
| §11 Colours / type | 3 panels + generated files | 1 | 2 | Type sizes (UX-S19-13); fixed colours in the .pptx (UX-S19-28) |
| §12 Defaults | see register | 19 | 6 | |

## 5. Not covered

- **The generated documents are outside UI-STANDARDS.** The standard covers `src/pages` and `src/components`; it says nothing about
  the .pptx / HTML deck (minimum text size, slide titles, reading order, colours). Findings UX-S19-03, -06, -07, -14, -15, -17,
  -18, -28, -31, -32 are judged against WCAG and the requirements, not a section of the standard — a rule for exported documents
  would be an Improvement to the standard.
- **Rendering in PowerPoint / LibreOffice** was not available: overflow (UX-S19-14) and the effect of shrink-on-overflow were
  judged from the XML, not from a rendered slide.
- **Successful Monthly pack template upload and removal** could not be completed in the browser (the mocked repository refused the
  binary write: "Repository example/storage or branch main was not found"), so the success texts and the template-filled .pptx
  were judged from the code only.
- **Who reaches Admin → Pages & reports** (AdminPage's area gate) is outside the slice; it bounds how many people UX-S19-02 affects.
- **"Move to next PI: No · to PI 2027.1"** seen on Feature slides of both decks (a "to PI …" after No) comes from `moveLabel`
  in `piMeeting.ts`, outside the slice; not judged.
- **The HTML deck's own layout** (piMeeting.ts, piMeetingLayout.ts) and the in-app slide viewer (§4b) belong to S18; only the
  template drawing (piMeetingHtmlTemplate.ts) and the executive slides (piMeetingExec.ts) were judged here.
- **Keyboard in the Monthly pack text** (Enter / Backspace in bullets, focus of a new bullet — KB-50) was not re-run: the sample
  is read-only and the writable run needs the TC-PCK-08 mock; checked in code only.

## Files created (scratchpad only)

/tmp/claude-0/s/308997833259/scratchpad/s19/ (serve.mjs, pack.mjs, pack2.mjs, pi.mjs, pifix.mjs, packtpl.mjs, html.mjs, m.mjs,
an/pptx_an.py) and /tmp/claude-0/s/308997833259/scratchpad/s19/out/ (pack.pptx, pi-builtin.pptx, pi-template.pptx,
pi-builtin.html, pi-template.html, screenshots).
