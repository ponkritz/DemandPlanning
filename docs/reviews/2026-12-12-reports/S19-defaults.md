# S19 — PI meeting output (.pptx, OOXML, HTML template, executive deck, Monthly pack) — review-defaults

Reviewer: review-defaults (read only). Findings rest on reading the code; DEF-S19-01, -02 and -05 were also confirmed by running the slice's own functions with `node --experimental-strip-types` from the scratchpad (scripts in `/tmp/claude-0/s/308997833259/scratchpad/s19/`). No browser check was made.

## 1. Coverage

- src/piMeetingPptx.ts — read in full (861 lines)
- src/piMeetingHtmlTemplate.ts — read in full (680 lines)
- src/piMeetingExec.ts — read in full (460 lines)
- src/pptx.ts — read in full (66 lines)
- src/pptxTemplate.ts — read in full (256 lines)
- src/ooxmlNormalize.ts — read in full (257 lines)
- src/components/PiDeckTemplatePanel.tsx — read in full (154 lines)
- src/monthlyPack.ts — read in full (270 lines)
- src/monthlyPackBasics.ts — read in full (26 lines)
- src/useMonthlyPack.ts — read in full (75 lines)
- src/components/MonthlyPackPanel.tsx — read in full (154 lines)
- src/components/MonthlyPackSetupPanel.tsx — read in full (122 lines)
- src/packInputs.ts — read in full (52 lines)

Context read outside the slice to judge defaults (not reviewed line by line): `src/releaseOverview.ts:150-230` (stream noData / entered counts), `src/useGitStorage.ts:1005-1030` (writeMonthlyPack), `src/App.tsx:506-510`, `src/pages/PulseCheckPage.tsx:61,111,140`, `src/monthMath.ts`, `src/releaseSource.ts:248`, `src/piMeetingLayout.ts` (clamp helpers), `src/settingsTabs.ts:73`, `src/meetingWrites.ts:16`, requirements PCK-01…PCK-12, QV-58, PIR-110, PIR-113, `docs/UI-STANDARDS.md` §12, `docs/KNOWN-ISSUES.md`.

## 2. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| DEF-S19-01 | Bug | High | src/packInputs.ts:22-25; src/monthlyPack.ts:178-186, 223-229, 235 | **A stream with no data prints as 0 / disappears from the Monthly pack and its .pptx — never "—" with the reason as QV-58 requires.** `packStreamsOf` drops the stream's `noData` flag: a CP/DP/IOCC stream that is not set up or not fetched, without entered counts, becomes `{releases: [], supported: 0}` (`supported: supportedCount(stream) ?? completed` → `undefined ?? 0`). Windchill streams without an imported source do the same (`releases = …: []`, `supported: releases.length`). The pack then (a) leaves the line out of "Supported:" (`filter((line) => line.supported > 0)`), (b) leaves it out of Actions/Deliverables, (c) adds 0 into the YoY sums (`supportedOf` → `overall.ytd`, `lastYtd`), so the YoY % in Key takeaways is computed over only the streams that loaded. `StreamMonth` has no field to carry "no data"; MonthlyPackPanel shows no notice. The .pptx is read in the monthly call by people who never see the app. Confirms S17's `releaseOverview.ts:188-189` reaching the pack. | Probe with nothing fetched: `packStreamsOf(...)` → `[{"name":"DP","releases":[],"supported":0},{"name":"CP",…"supported":0},…]`; pack lines `["Clinical Platform",0,0,0,null]`; `packFill(...).takeaways` = `[]`, `deliverables` = `[]`. Trigger: open Pulse Check → Monthly pack before CP's view is fetched (or with CP not set up and no entered count) and press Download .pptx. With DP fetched and CP not, "YoY support change of ±n% overall – with … in Digital Platform" is printed from DP alone. | Carry `noData` (reason) in `StreamMonth`; print the line as "Clinical Platform = — (CP not fetched)" in Supported and Deliverables, exclude such streams from YoY and say so in the YoY line; show a notice on the tab and in the Download step ("n streams have no data: …"). Re-use `completedCount`/`supportedCount` + `noData` as the stream pages do. | High |
| DEF-S19-02 | Bug | High | src/monthlyPack.ts:130-134; src/monthlyPack.ts:266 | **Epic-metric KPI rows print "0" when the Azure DevOps items have not loaded.** `kpiValue` returns `String(below.filter(…).length)` for `open`, `closed-month` and `closed-ytd` with no "not loaded" guard; with `items = []` every Epic KPI is "0" in the KPI Pulse of the tab and of the .pptx (`packFill` only replaces an empty string by "—"). The sibling `percent-closed` at :135 already does it right (`below.length ? … : '—'`). The Capabilities bullet (PCK-11) and Epic-fed lines vanish silently the same way. | Probe: KPI rows `{metric:'open', epicId:42}` and `{metric:'closed-month', epicId:42}` with `items: []` → `packFill(...).kpis` = `{"label":"Open items","value":"0"}`, `{"label":"Closed in month","value":"0"}`. Trigger: Download .pptx while the fetch is still running, after a failed fetch, or with the Epic outside the fetched query. | Return "—" (with the reason in the tab) when the items are not loaded or the Epic is not among them (`items.some(i => i.id === row.epicId)`), as `percent-closed` does; pass a "data loaded" flag into `buildMonthlyPack`. | High |
| DEF-S19-03 | Bug | Medium | src/components/MonthlyPackPanel.tsx:139, 67-83; src/useMonthlyPack.ts:71-72, 41 | **Download .pptx is always enabled, also before the month's text and the setup are read, or after the read failed.** Until `notesLoaded`, `pack.notes` is `emptyNotes(month)`; on a read error it is `emptyNotes` too. The file then has every typed box empty, every typed KPI "—" and Overall status "Not set" — a pack that looks like nobody wrote anything. Without the setup it uses `defaultPackSetup` (or another repository's cached setup, DEF-S19-07). Nothing in the file says it is incomplete. | `<button … onClick={() => void download()}>Download .pptx</button>` has no `disabled`; `notes: notesFresh ? notesState.notes : emptyNotes(month)`; catch branch `notes: emptyNotes(month), … error`. | Disable Download (with the reason) until `notesLoaded && setupLoaded`, and refuse it while `notesError`/`setupError` is set, or ask to confirm "download without the saved text". | High |
| DEF-S19-04 | Bug | Medium | src/App.tsx:506; src/pages/PulseCheckPage.tsx:61, 140; src/monthlyPack.ts:212, 245-246 | **The pack month can be a month still running (or in the future) and is presented as complete.** The pack month is always `previousMonth(header month)`; the header month defaults to the current UTC month (`utcMonthKey()`, not the business time zone) and the `<input type="month">` has no `max`. Choosing next month in the header makes the pack the current, running month; the slide reads "December 2026 Update" and "Actual utilization was n% in December 2026." with part-month hours, and no "month in progress" marker anywhere in the tab or the .pptx. Around midnight on the 1st, the UTC default can also differ from the business-time month. | `const [month, setMonthNow] = useState(() => utcMonthKey()!)`; `const last = previousMonth(month)`; `subtitle: \`${monthLabel(pack.month)} Update\``. Trigger: 11 Dec 2026, set header to 2027-01 → pack = 2026-12. | Mark a pack whose month is not yet over ("December 2026 — month in progress, figures to 11 Dec") in the tab and in the .pptx subtitle, or cap the pack at the last complete month; derive the default from the business time zone. | High |
| DEF-S19-05 | Bug | Medium | src/pptxTemplate.ts:72-77; used at :90, src/piMeetingPptx.ts:405, :546 | **Shrink-to-fit has a floor of 30 % and then gives up silently: text overflows its box (overlapping the next one) in the Monthly pack template, the PI template slides and the native PI slides.** `fitScale` returns 0.3 when even 30 % does not fit; the shape is written with `fontScale="30000"` and the text runs outside the box. 10 pt body text becomes 3 pt (unreadable) and still overflows. Neither the panel status nor the file says a box overflowed (PCK-08 / PIR-113 promise "shrink to fit"). A file has no tooltip equivalent. | Probe: 40 bullets of 200 characters in a 3,000,000 × 1,000,000 EMU box at 10 pt → `{ scale: 0.3, effectivePt: 3, neededHeightEmu: 3657600, boxHeightEmu: 980000, overflowFactor: '3.73' }`. | Return "does not fit" from `fitScale`; set a readable floor (e.g. 60 %), and list the boxes that overflow in the Download result ("Key takeaways does not fit its box: shorten it") and as a short marker in the box. | High |
| DEF-S19-06 | Bug | Medium | src/pptx.ts:21, 33 | **The plain Monthly pack layout writes `<a:normAutofit/>` without a font scale**, so the box text opens at full 10 pt and runs outside a full box; PowerPoint applies auto-fit only when the text is edited. The template path computes the scale (`fitScale`/`withAutofit`), the plain path does not — the right implementation sits next door (theme 17). | `<a:bodyPr wrap="square" … anchor="t"><a:normAutofit/></a:bodyPr>`; no call to `fitScale` in pptx.ts. Trigger: no template in Storage (or git not connected / sample / template read failed), a long Key takeaways box. | Use `withAutofit(…, fitScale(lines, w, h, 1000))` in `textShape`. | Medium (PowerPoint's on-open behaviour not verified here) |
| DEF-S19-07 | Weak Design | Medium | src/useMonthlyPack.ts:15-17, 25, 34, 71 | **The setup cache is not keyed by the Git access scope (theme 6).** `localStorage['demand-planning-monthly-pack-setup-v1']` holds the last repository's setup and is applied to whatever repository is connected until its file is read; if that read fails, the other repository's lines, Epic ids and Department name stay in use, `hasSetup` is true so the "default lines apply" notice is hidden, and Download .pptx prints the other team's department title. | `const setupKey = 'demand-planning-monthly-pack-setup-v1'`; `setSetupState(... setup: cachedSetup(pack), cache: true)`; catch keeps `current` setup. | Key the cache by `git.accessScope` (as `setupState.scope` already is) and drop it on a read error. | High |
| DEF-S19-08 | Weak Design | Medium | src/useGitStorage.ts:1009-1013; src/components/MonthlyPackSetupPanel.tsx:24; src/components/MonthlyPackPanel.tsx:36 | **Theme 1: `writeMonthlyPack` checks no right, no read-only token and no View as.** The setup and the month text are protected only by the components (`editable = git.connected && !git.readOnly && !git.isSample` in the setup panel — no `can('pack.setup')`; the tab adds `can('pack.text')`). The template writer in the same file goes through the central guard `meetingWrites.ts` (`packTemplate: 'pack.setup'`), which is the sibling to re-use. Whether View as can reach the setup panel was not verified (the tab is gated by `needs: ['pack.setup']`, settingsTabs.ts:73). | `async function writeMonthlyPack(...) { if (!config \|\| !token) throw …; if (isSample) throw …; return trackWrite(...) }` | Route both files through the `meetingWrites` guard with `pack.setup` / `pack.text`, refusing read-only tokens and View as. | Medium |
| DEF-S19-09 | Weak Design | Medium | src/pptxTemplate.ts:239-256 | **The Monthly pack .pptx keeps the template's comments, comment authors, speaker notes, app properties and external links**; only `dc:creator` / `lastModifiedBy` are blanked. PCK-08: "the file properties shall name nobody". The PI deck already leaves out comments, notes and `commentAuthors.xml`/`authors.xml` (KB-196, piMeetingPptx.ts:184-186, 838-848) and strips external links (KB-191) — not re-used here. External links: accepted as LIM-330 (re-checked: still open). Comments/authors: no KNOWN-ISSUES entry. | `fillTemplate` writes back every file of the template; no filter on `ppt/comments/`, `ppt/commentAuthors.xml`, `ppt/notesSlides/`, `docProps/app.xml` (`<Company>`, `<Manager>`). | Apply the PI deck's part filter (`authorPart`, comments, notes) and `stripExternalLinks` to the Monthly pack too; clear `Company`/`Manager`. | High (code), the template's actual content not verified |
| DEF-S19-10 | Bug | Low | src/components/MonthlyPackPanel.tsx:92; src/monthlyPack.ts:247 | **Overall status default differs by output**: the template prints "Not set" with a grey circle (owner decision 3), the plain layout prints an empty Overall status box. | Status box generated lines `[]`; plain layout writes `para(run(' ', 1000))` for an empty box. | Print "Not set" in the plain layout when no status is chosen. | High |
| DEF-S19-11 | Bug | Low | src/components/MonthlyPackPanel.tsx:129; src/monthlyPack.ts:92, 98 | **Silent cuts on reload**: a typed KPI value has no `maxLength` but is cut to 200 characters when the file is read back; a box's text is cut to 20,000 characters on read although bullets (500 each) are unlimited in number. The cut text is then saved back. | `<input aria-label=… value={draft.kpiValues[row.id] ?? ''} …/>` (no maxLength); `notes.kpiValues[key] = entry.slice(0, 200)`; `text(…, 20000)`. Trigger: type a 250-character KPI value, Save, reload. | Same limit in the input as in the reader (`maxLength={200}`), and refuse/announce over-long boxes instead of cutting. | High |
| DEF-S19-12 | Open Item | Low | src/monthlyPack.ts:76; docs/REQUIREMENTS-SPECIFICATION.md PCK-02 | **Requirement and code disagree on unknown KPI metrics**: PCK-02 says "Unknown metrics … are dropped on reading"; the code keeps the row as a typed (`manual`) KPI, and the test asserts that ("an unknown metric becomes manual"). | `metric: (row?.metric && row.metric in kpiMetrics ? row.metric : 'manual')` | Decide; align the requirement text (keeping the row is the safer default). | High |
| DEF-S19-13 | Open Item | Low | src/components/MonthlyPackPanel.tsx:137; docs/KNOWN-ISSUES.md LIM-08 | **Outdated text about the default output**: the tab's ⓘ says "download both slides as .pptx and restyle them there", LIM-08 says "The .pptx download is a plain 16:9 layout … not the template itself" — since PCK-08 the download fills the team template when one is in Storage. | Quoted texts. | Update the ⓘ and LIM-08. | High |
| DEF-S19-14 | Weak Design | Low | src/components/MonthlyPackSetupPanel.tsx:57 | **Removing the shared template uses `window.confirm`** (theme 12), while the PI template panel uses the standard `Modal` naming what changes for everyone (PiDeckTemplatePanel.tsx:109-115, theme 17). | `if (!window.confirm('Remove the PowerPoint template from Storage? The export then uses the plain layout.')) return` | Use the `Modal` confirmation as PiDeckTemplatePanel does. | High |
| DEF-S19-15 | Bug | Low | src/components/MonthlyPackSetupPanel.tsx:50, 81 | **"In Storage (0 KB)"** after a replace that kept a newer template: the size is unknown and defaults to 0. | `setTemplate({ state: 'present' })`; `Math.round((template.size ?? 0) / 1024)` | Re-read the template, or omit the size when unknown. | High |
| DEF-S19-16 | Weak Design | Low | src/pptxTemplate.ts:117 | **Blank Department keeps whatever department the template's title holds**, so the deck can carry the template author's department name with nothing in the app saying so (the default Department is empty, MonthlyPackSetupPanel.tsx:88). | `fill.department.trim() ? … : all` | Warn on Download when the Department is empty and the template title holds text before "\|". | Medium |
| DEF-S19-17 | Weak Design | Low | src/piMeetingExec.ts:31, 77, 112, 317; src/piMeetingHtmlTemplate.ts:634 | **Silent truncation in the HTML deck (a file that leaves the app)**: chart labels are cut with "…" and the full name kept only in an SVG `<title>` tooltip; footer texts are cut with `text-overflow: ellipsis` and no tooltip at all. (Re-checked for the .pptx: native slides take the full text via `flat()`, charts are not drawn, so the .pptx has no such cut.) | `clip(entry.label, fits(left - 12))`; `.slide footer.tf>span{position:absolute;overflow:hidden;text-overflow:ellipsis}` | Wrap chart labels to two lines rather than cut; let the footer wrap or shrink. | High |
| DEF-S19-18 | Bug | Low | src/piMeetingExec.ts:190, 195 | **"Reviewed 0 %" with no Features**: `share` returns 0 when the total is 0, so the Review completion tile prints "0 %" (a figure) instead of "—", against PIR-61's "— with the reason". | `const share = (done, all) => all ? … : 0`; tile `value: \`${number(share(done, total), 1)} %\`` | Return null and print "—" ("No Features in the PI"). | High |
| DEF-S19-19 | Bug | Low | src/piMeetingPptx.ts:671-682 | **Native .pptx slides: positions scale below 0.6 but fonts are floored at 0.6**, so with a tall template title (little room) the blocks overlap. | `const scale = Math.min(1, room / (htmlBottom - htmlTop))`; `new SlideWriter(geo, Math.max(0.6, scale))`; `top + (y + by) * scale` | Use the same factor for both, or run the blocks on to the next slide. | Medium (not rendered) |
| DEF-S19-20 | Bug | Low | src/piMeetingPptx.ts:556-565, 682 | **.pptx tables are sized for the HTML's clamped rows but carry the full text**: row height is fixed per font (`rowH`), PowerPoint grows rows to the text, so a table with long cells runs below its slot or off the slide. | `const rowH = Math.round((px * 1.36 + 11) * this.geo.ey)`; cell text `escapeXml(clean(value.text))` (full). | Estimate the row height from the text (`wrapLines`) as the HTML layout does. | Low (PowerPoint rendering not verified) |
| DEF-S19-21 | Weak Design | Low | src/packInputs.ts:37-46 | **Utilisation: errors swallowed and a second implementation.** `packUtilization` turns a capacity-model error for a month into "no people", so YTD is silently computed over fewer months. `rowsUtilization` (no CAP-55 profile formula) is not called by production code — only by `tests/monthly-pack.test.mjs` — while SOFTWARE-COMPONENTS.md says packInputs is "shared by the pack tab and the Insights workspace" (theme 5). | `try { return capacityModel(…) } catch { return [] }`; `grep rowsUtilization src` → definition only. | Return null ("—") for YTD when any month fails; remove `rowsUtilization` or use it; fix the component description. | High |
| DEF-S19-22 | Open Item | Low | src/components/PiDeckTemplatePanel.tsx:94 | **Panel text says "Every slide but the title gets the slide number and the Org name"**; the code also leaves the closing slide without a footer, and writes the Org name only when it is set. | `if (entry.from === 'closing') return { xml: shown(fillSlideXml(…)) … }` (no footerShapes); `if (ftr && footer.org) …` | Say "but the title and the closing slide". | High |
| DEF-S19-23 | Improvement | Low | src/piMeetingPptx.ts:25, 691-757; src/pptx.ts:41; src/piMeetingHtmlTemplate.ts:39, 149 | **Built-in deck defaults do not "match the HTML deck"** as the comment says: the built-in .pptx uses Calibri / Calibri Light (pptx.ts theme), the HTML deck system-ui; the HTML theme fallback accent is `0B5394`, the .pptx theme default `0B2A6F` (overridden by the settings accent only in the built-in). | Quoted constants. | One set of font and colour defaults for both outputs, or correct the comment. | High |

### Known issues re-checked

- LIM-330 (Monthly pack keeps external links) — still true: `fillTemplate` never calls `stripExternalLinks`. Open (accepted).
- KB-191 (PI deck external links) — fixed: `stripExternalLinks(out)` at piMeetingPptx.ts:857.
- KB-192 (`$'` in text) — fixed in this slice: function replacers at pptxTemplate.ts:89, 96, 117-118 and piMeetingPptx.ts:819.
- KB-193 (U+FFFE etc.) — fixed: `xmlAllowed` used by `esc` (pptx.ts:13) and `escapeXml` (pptxTemplate.ts:39).
- KB-194 (template checks) — fixed: `openPptxSafely` in `checkTemplate` and again in `fillTemplate`.
- KB-196 (comment authors) — fixed for the PI deck only; the Monthly pack still copies them (DEF-S19-09).
- KB-197 (hidden layout slide) — fixed: `shown()` at piMeetingPptx.ts:823.
- KB-12, KB-13, KB-14, KB-44, KB-50 — behaviour present as described (override inputs; template page order Pulse then 2x2; `packBase` cache; wrapping textarea; `useLayoutEffect` focus).
- KB-43 (anchor by index) — still behaves so (accepted).
- LIM-08 — outdated (DEF-S19-13).
- docs/CODE-REVIEW-BACKLOG.md — no entry touches this slice.

### Theme check (known-themes.md)

- Theme 1: present (DEF-S19-08). Theme 5: DEF-S19-21. Theme 6: DEF-S19-07. Theme 7: DEF-S19-01, -02, -03, -04, -18. Theme 12: DEF-S19-14. Theme 17: DEF-S19-06, -09, -14 name the sibling to re-use.
- Not present in this slice: 2 (no impersonation-specific writer here beyond theme 1), 3 (no audit entries), 4 (KPI/line ids are stable ids; streams matched by name as documented in LIM-65), 8, 9, 10, 11 (the Monthly pack preview and the .pptx are built from the same `packSlides`; the plain and template layouts differ only as in DEF-S19-10), 13, 14, 15 (`Math.max(...)` at piMeetingPptx.ts:389, 816, 841 and piMeetingExec.ts:62, 102, 330 are over per-shape, per-slide or per-chart lists — bounded), 16.

## 3. Defaults register

| Default | Value | Location | Documented as | Verdict |
|---|---|---|---|---|
| Pack month | month before the header month | PulseCheckPage.tsx:61; App.tsx:510 | PCK-01 | OK, but no running-month marker (DEF-S19-04) |
| Header month (start) | current UTC month, no max | App.tsx:506 | UI-STANDARDS §12 "Period: the top-bar month" | UTC not business TZ; future months allowed (DEF-S19-04) |
| Pack setup when no file | 7 lines: Serviceability=S&S IT, Digital Platform=DP, Clinical Platform=CP, IOCC=IOCC, PPU=(none), Content=Content, Tool validation=Tool Validations | monthlyPackBasics.ts:9-17 | PCK-02; notice MonthlyPackPanel.tsx:143 | Matches |
| Default KPI rows | Utilization (YTD)=utilization-ytd; TEDs, AI productivity, AI competence, certifications, CAPA = manual | monthlyPackBasics.ts:18-25 | PCK-02 ("KPI rows apply") | Matches; listed only vaguely in the requirement |
| Setup used before the file is read | localStorage cache, not scoped | useMonthlyPack.ts:15-25 | — | Unsafe across repositories (DEF-S19-07) |
| Notes before / on failed read | `emptyNotes(month)` | useMonthlyPack.ts:26, 40-41, 72 | PCK-06 "blank until typed" | Used for Download without marker (DEF-S19-03) |
| Unknown KPI metric | `manual` | monthlyPack.ts:76 | PCK-02 "dropped" | Mismatch (DEF-S19-12) |
| Missing line label / id | `Line n` / `line-n`; `KPI n` / `kpi-n` | monthlyPack.ts:75-76 | — | OK |
| Capabilities label | "Capabilities (Projects & Services)" | monthlyPack.ts:26, 80, 207 | PCK-11 | Matches |
| Capabilities when no Epics | no bullet, no count | monthlyPack.ts:80, 207, 229, 234 | PCK-11/12 | Matches |
| Department | '' (template title kept as is) | monthlyPack.ts:260; pptxTemplate.ts:117 | PCK-08 | Silent keep (DEF-S19-16) |
| Overall status | '' → "Not set", grey, "–" (template); blank (plain) | pptxTemplate.ts:104-105, 141; MonthlyPackPanel.tsx:130 | PCK-08 owner decision 3 | Plain differs (DEF-S19-10) |
| Typed bullet anchor | -1 (end of box); invalid → -1; < 1000 | monthlyPack.ts:41 | PCK-10 | OK |
| Typed bullet max length | 500 (input) | MonthlyPackPanel.tsx:107 | — | OK |
| Box text on read | cut to 20,000 chars | monthlyPack.ts:92 | — | Silent cut (DEF-S19-11) |
| KPI typed value on read | cut to 200 chars; input unlimited | monthlyPack.ts:98; MonthlyPackPanel.tsx:129 | — | Silent cut (DEF-S19-11) |
| Labels / department max | 80 chars (input and reader) | monthlyPack.ts:75-80; MonthlyPackSetupPanel.tsx:88, 92, 106, 113 | — | Consistent |
| Stream without data in the pack | releases [], supported 0 | packInputs.ts:22-25 | QV-58: "—" and the reason | Wrong (DEF-S19-01) |
| Windchill stream without source | releases [], supported 0 | packInputs.ts:28-30 | — | Same issue (DEF-S19-01) |
| Epic KPI with items unloaded | "0" | monthlyPack.ts:132-134 | PCK-04 | Wrong (DEF-S19-02) |
| percent-closed with no items | "—" | monthlyPack.ts:135 | — | Correct (the sibling) |
| Utilisation not computable | null → "—"; no Summary/Capacity/Risks line | monthlyPack.ts:123, 219, 246, 251; packInputs.ts:17 | PCK-05 | OK |
| Utilisation month error | swallowed → [] people | packInputs.ts:46 | — | Silent partial YTD (DEF-S19-21) |
| YoY when last year empty | line left out | monthlyPack.ts:224 | PCK-05 | Matches; but last year "empty" may be "not loaded" (DEF-S19-01) |
| YoY per-line change when last year 0 | null → line omitted from "with …" | monthlyPack.ts:161, 225 | — | OK |
| Overload risk line | utilisation ≥ 100 % | monthlyPack.ts:251 | PCK-05 | Matches |
| KPI shown when empty | "—" | monthlyPack.ts:254, 266 | — | OK |
| Typed utilisation override | number with/without % replaces calculated | monthlyPack.ts:200-202 | PCK-07 | Matches |
| Closed month of an item | Closed Date, else last change when finished | monthlyPack.ts:120 | PCK-04 | Matches (documented) |
| Time zone for pack counts | `businessTimeZone` (not passed) | MonthlyPackPanel.tsx:45; releaseSource.ts:248 | — | Consistent with Pulse Check |
| Pack data cache | last 4 inputs | monthlyPack.ts:190 | PCK-09 | OK |
| Parent walk depth (Capabilities) | 10 | monthlyPack.ts:146 | — | OK |
| Output target (Monthly pack) | browser download `pulse-check-<month>.pptx`; text Save to Git | MonthlyPackPanel.tsx:75, 95 | PCK-06 | Matches |
| Template vs plain | template from Storage when Git connected and not sample; else plain; plain also on template error (with notice) | MonthlyPackPanel.tsx:67-83 | PCK-08 | Matches |
| Page order | Performance Pulse first, 2x2 second | MonthlyPackPanel.tsx:91-94 | PCK-08 | Matches |
| Plain slide size | 12,192,000 × 6,858,000 EMU (16:9) | pptx.ts:10 | PCK-06 "16:9" | Matches |
| Plain layout geometry | margin 360000, gap 180000, title 700000 EMU; grids 3×3 and 2×2 | pptx.ts:10; MonthlyPackPanel.tsx:92-93 | — | OK |
| Plain fonts and sizes | Calibri; title 24 pt bold 0B2A6F, subtitle 14 pt 3B5BA9, box heading 12 pt bold, bullets 10 pt 1F2A44; box fill F2F4F8 | pptx.ts:15, 29-34 | — | OK |
| Plain autofit | `<a:normAutofit/>` without scale | pptx.ts:21 | PCK-08 "shrink to fit" (template) | No fit (DEF-S19-06) |
| Empty slide list | one slide "Empty" | pptx.ts:52 | — | OK |
| Template size cap | 10 MB | pptxTemplate.ts:16 | PCK-08, PIR-110 | Matches |
| Template parts cap / unpacked | 2,000 parts / 100 MB | pptxTemplate.ts:205, 211 | PCK-08, PIR-110 | Matches |
| Run size when none | 1000 (10 pt) | pptxTemplate.ts:69 | — | OK |
| Shrink floor | 0.3, step 0.025; line reduction 10 % / 20 % below 0.8 | pptxTemplate.ts:75-79 | PCK-08 "shrink to fit" | Gives up silently (DEF-S19-05) |
| 2x2 bullet look | template's bulleted line, else Arial "•" marL 171450; 10 pt, title colour else 002060 | pptxTemplate.ts:181-185 | PCK-08 | OK |
| KPI rows beyond template rows | dropped, named in panel status | pptxTemplate.ts:164; MonthlyPackPanel.tsx:76 | PCK-08 "boxes the template lacks are named" | OK (panel only) |
| KPI frame bottom when no frame | label + 1,300,000 EMU | pptxTemplate.ts:153 | — | OK |
| Body box min width | 1,000,000 EMU | pptxTemplate.ts:58 | — | OK |
| File properties | creator, lastModifiedBy blanked; modified = now | pptxTemplate.ts:252; piMeetingPptx.ts:855 | PCK-08 "name nobody" | Comments/authors/app kept in Monthly pack (DEF-S19-09) |
| External links (Monthly pack) | kept | pptxTemplate.ts:239-256 | LIM-330 | Accepted, open |
| External links (PI deck) | removed except hyperlinks | piMeetingPptx.ts:138-147, 857 | PIR-110 decision D6 (recommended default) | Matches |
| PI deck layouts | slide 1 Title, 2 person divider, 3 Feature; last of >3 = closing; 4…n-1 ignored | piMeetingPptx.ts:190-208 | PIR-110, PIR-160 | Matches |
| PI built-in template | 16:9, Calibri theme, accent from settings else default; tableStyles Medium Style 2 – Accent 1 | piMeetingPptx.ts:691-757, 568 | PIR-118 | Fonts differ from HTML (DEF-S19-23) |
| Built-in title fields shown | only those with a value; QMS/Author/Dept/Date only with the title page | piMeetingPptx.ts:787-793 | PIR-118 | OK |
| {Epic} | "No Epic" | piMeetingPptx.ts:461 | placeholders table | Matches |
| {ScrumMaster} | Scrum Masters, else Author | piMeetingPptx.ts:421 | PIR-165, PIR-198 | Matches |
| Unknown placeholder | left as written, warned | piMeetingPptx.ts:269, 293 | PIR-111 | Matches |
| {Field:Name} not on the form | '' and warned | piMeetingPptx.ts:109, 248 | PIR-197 | Matches |
| Footer | "n / N" left, Org right; none on title and closing | piMeetingPptx.ts:642-650, 829-832 | panel text | Panel text incomplete (DEF-S19-22) |
| Native slide font floor | fontScale ≥ 0.6, size ≥ 6 pt | piMeetingPptx.ts:536, 673 | — | Overlap risk (DEF-S19-19) |
| Native table row height | (px × 1.36 + 11) px | piMeetingPptx.ts:559 | — | DEF-S19-20 |
| Charts in .pptx | not drawn; table + note | piMeetingPptx.ts:625-630, 640 | PIR-116 | Matches |
| Comments / notes / authors in PI deck | removed | piMeetingPptx.ts:184-186, 821, 838-848 | KB-196 | Matches |
| Hidden layout slide | shown | piMeetingPptx.ts:823 | KB-197 | Matches |
| Slide size of template | from `p:sldSz`, else 16:9 | piMeetingPptx.ts:764-765; piMeetingHtmlTemplate.ts:650 | LIM-315 (stretched in HTML) | OK |
| Template picture caps (HTML) | 512 KB each, 2 MB in all, PNG/JPEG/GIF only | piMeetingHtmlTemplate.ts:36-37, 192-211 | PIR-170, LIM-313 | Matches |
| Fallback fonts (HTML) | system-ui, -apple-system, Segoe UI, Roboto, Arial | piMeetingHtmlTemplate.ts:39 | — | OK |
| Theme colour fallbacks (HTML) | dk1 000000, lt1 FFFFFF, dk2 1F2937, lt2 E5E7EB, accent1 0B5394 | piMeetingHtmlTemplate.ts:149 | — | Differs from .pptx default (DEF-S19-23) |
| Run size / insets fallback (HTML) | 18 pt; l/r 91440, t/b 45720 EMU; anchor top | piMeetingHtmlTemplate.ts:381-395 | OOXML defaults | Matches OOXML |
| Contrast rule | 4.5:1 (3:1 large), own colour kept unless < 1.5:1 | piMeetingHtmlTemplate.ts:371-374 | PIR-168, PM-45 | OK |
| Footer colour | #6b778a if ≥ 4.5:1, else theme text | piMeetingHtmlTemplate.ts:613-616 | PM-28 | OK |
| Footer overflow (HTML) | hidden with ellipsis | piMeetingHtmlTemplate.ts:634 | — | Silent cut (DEF-S19-17) |
| Picture alt text | `descr` cut to 300; none → aria-hidden | piMeetingHtmlTemplate.ts:486-487 | KB-229 | OK |
| Closing slide label | first 120 chars, else "Closing slide" | piMeetingHtmlTemplate.ts:670 | — | OK (label only) |
| colspan / rowspan caps | 63 / 999 | piMeetingHtmlTemplate.ts:539 | — | OK |
| AlternateContent | first understood Choice (a/p/r), else Fallback, else left out | ooxmlNormalize.ts:211-242 | PIR-190 | Matches |
| Strict → Transitional | units in/cm/mm/pt/pc/pi, %×1000, true/false → 1/0 | ooxmlNormalize.ts:52-63 | PIR-190 | Matches |
| Unscannable part | kept as it is, noted | ooxmlNormalize.ts:82, 230 | PIR-190 | OK |
| AlternateContent loop guard | 10,000 | ooxmlNormalize.ts:247 | — | OK |
| Exec missing value | "—" with reason; `noData` text | piMeetingExec.ts:26, 36 | PIR-61 | Matches, except DEF-S19-18 |
| Review completion with 0 Features | "0 %" | piMeetingExec.ts:190 | PIR-61 | Wrong (DEF-S19-18) |
| Chart bar for unknown value | 0-length bar, label "—" | piMeetingExec.ts:176, 363, 399 | — | OK (label says —) |
| Chart label cut | "…" with SVG title | piMeetingExec.ts:31-33 | — | DEF-S19-17 |
| Epic order | settings `epicOrder` (Epic ID or Features) | piMeetingExec.ts:147-148 | PIR setup | OK |
| Series colours | closed #257de0, carried #f47230, created #1baf7a, total #8a96a8, other #c4ccd6, spike #c62828 | piMeetingExec.ts:24 | — | OK |
| Accent | settings accent if #rrggbb, else default | piMeetingExec.ts:437 | PM-42 | OK |
| PI template panel when not connected / sample | "Not read …", built-in look | PiDeckTemplatePanel.tsx:42-43, 84 | PIR-110 | OK |
| PI template removal | Modal naming every use | PiDeckTemplatePanel.tsx:109-115 | PIR-110, KB-221 | OK |
| Monthly pack template removal | `window.confirm` | MonthlyPackSetupPanel.tsx:57 | UI-STANDARDS §4 | Non-standard (DEF-S19-14) |
| Template size shown when unknown | 0 KB | MonthlyPackSetupPanel.tsx:81 | — | DEF-S19-15 |
| New setup line / KPI | "New line" no streams/Epics; "New KPI" manual | MonthlyPackSetupPanel.tsx:101, 119 | — | OK |
| Setup panel editable | connected && !readOnly && !isSample (no right check) | MonthlyPackSetupPanel.tsx:24 | PCK-08 (template writer only) | Fail-open shape (DEF-S19-08) |
| Pack text editable | connected && !readOnly && !isSample && can('pack.text') | MonthlyPackPanel.tsx:36 | CON-94 | Check only in component (DEF-S19-08) |
| Commit messages | "Monthly pack <month>", "Monthly pack setup", "Update monthly-pack-setup.json" | MonthlyPackPanel.tsx:63; MonthlyPackSetupPanel.tsx:69; useMonthlyPack.ts:56, 65 | — | OK |

Defaults inventoried: 84.

## 4. Counts

By severity: Critical 0 · High 2 · Medium 7 · Low 14 (total 23).
By category: Bug 12 (01, 02, 03, 04, 05, 06, 10, 11, 15, 18, 19, 20) · Weak Design 7 (07, 08, 09, 14, 16, 17, 21) · Open Item 3 (12, 13, 22) · Improvement 1 (23) · Future Item 0.

## 5. Not covered

- How PowerPoint renders `normAutofit` without `fontScale` on open, and tables whose text exceeds the row height (DEF-S19-06, -20): not verified (no PowerPoint here).
- Whether the fetched Azure DevOps window covers the 24 months the YoY needs (last year's months may simply be outside the query): not verified; if not, YoY is also understated — same root as DEF-S19-01.
- Whether View as can reach Admin → Monthly pack setup with Save enabled (DEF-S19-08): not verified.
- The callers that show `meetingLook(...).notes` and `DeckResult` to the user (outside the slice).
