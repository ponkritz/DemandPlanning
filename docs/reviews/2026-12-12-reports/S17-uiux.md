# S17 — Streams, releases, Windchill bridge and exports — review-uiux

Role: review-uiux (read only). Date: 2026-12-11. Standard: `docs/UI-STANDARDS.md` (UIS-DPH-001) and `.claude/skills/ui-release-pages/SKILL.md`.

## 1. Coverage list

- src/components/StreamsUpdatePrompt.tsx — read in full
- src/components/CustomStreamsPanel.tsx — read in full
- src/components/ReleasePage.tsx — read in full
- src/components/ReleaseView.tsx — read in full
- src/components/ReleaseCounts.tsx — read in full (holds `ReleaseCountsAdmin`, Admin → Streams → Release counts)
- src/components/ReleaseQuadrants.tsx — read in full
- src/components/ReleaseFeatureEditor.tsx — read in full
- src/components/WindchillReleasesPanel.tsx — read in full
- src/components/WindchillViews.tsx — read in full
- src/components/DeleteWindchillExport.tsx — read in full
- src/streams.ts — read in full
- src/streamsUpdate.ts — read in full
- src/customStreams.ts — read in full
- src/useCustomStreams.ts — read in full
- src/releaseSource.ts — read in full
- src/releasePath.ts — read in full
- src/releaseOverview.ts — read in full
- src/windchill.ts — read in full
- src/windchillBridge.ts — read in full
- src/windchillBrowser.ts — read in full
- src/windchillExport.ts — read in full
- src/windchillReleases.ts — read in full
- src/windchillRemoval.ts — read in full
- src/windchillSnapshots.ts — read in full
- src/windchillViews.ts — read in full
- src/useWindchill.ts — read in full
- src/useWindchillReading.ts — read in full

Context read outside the slice (only to trace a finding): `src/App.tsx:144-145, 947, 977`; `src/components/OtherViewActions.tsx:1-40`; `src/useGitStorage.ts:1220-1264`; `docs/KNOWN-ISSUES.md` rows KB-230, OI-21, OI-22.

### Browser check (ran)

Built app `/home/user/Test/dist` served read-only from the scratchpad, driven with Playwright (Chromium `/opt/pw-browsers/chromium`), 1300×1000 and 390×800, synthetic sample loaded, roles cached as Tool Owner for the second pass. Screenshots in `/tmp/claude-0/s/308997833259/scratchpad/s17/`.

- **Reached:** **S&S IT** (import of `e2e/fixtures/windchill-export.csv`) and **ECP** (import of `e2e/fixtures/windchill-ecp.csv`), plus an export without a date column and an HTML file posing as CSV.
- **Not reached:** **DP, CP, IOCC, Content, Tool Validations**. With the synthetic sample all five are menu entries "＋ DP" etc. (not set up) that open Admin → Streams, so their Release pages cannot be shown without a mapped connection. Their findings rest on reading `ReleaseView.tsx` / `ReleasePage.tsx`. The tiles and source bar of the Azure pages are built in `src/pages/BoardPage.tsx` (outside this slice).
- Seen in the browser: S&S IT and ECP follow §10 parts 1–3 (bar "Selected month | All months ↻ ⋯", 2 tiles, tabs "Releases | Source data (n)"), and the S&S IT column order matches §10. The ⋯ menu holds "Upload latest export…" and "Remove this export…". Remove opens a **native `confirm`**. ↻ and "Choose CSV export…" are `<label tabindex=-1>` around a `display:none` input, so the keyboard cannot reach them. An export without a date column shows an empty message that blames the month. An HTML file gives a clear error. No horizontal overflow at 390 px on S&S IT. No page errors.
- Not checked in the browser: contrast in light and dark mode, and zoom.

## 2. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| UX-S17-01 | Bug | Critical | src/components/WindchillViews.tsx:74, 79-85, 104-105 (via WindchillReleasesPanel.tsx:104-105); src/useWindchill.ts:39, 89, 108-117; src/useGitStorage.ts:1226-1228 | The Windchill page's write actions check no right and no View as. ↻ Import newer export, ⋯ Upload latest export… and the Logic / Project details selects all replace the export (or its setup) and push it to Git (`windchill-data/<id>.json`), which every browser loads. Only the import *form* is gated by `windchill.import` (App.tsx:977). Delete is gated (OtherViewActions `exportPageActions`). The page's own controls are not, and the Git writer checks only that a token exists. This is themes 1 and 2. | `primary = view.exportFile ? <ExportFileButton … onFile={(text, file) => windchill.importExport(text, file, '', view.id)} />`; `onSetup={view.exportFile ? (setup) => windchill.setSetup(view.id, setup) : undefined}`; `if (git.connected) void git.pushWindchill(view, source)`; `pushWindchill`: `if (!config \|\| !token \|\| isSample) return` (no `viewingAs`, no right). Sequence: an Admin uses View as for a role without "Import Windchill exports", opens S&S IT and changes Logic to "ECP (projects)". The shared snapshot is rewritten in Git. | Disable these controls with `WriteBlocked` reasons from `useWriteBlock()` (§3 Missing permission), the way `exportPageActions` does for Delete. Add a central `viewingAs` / right check inside `pushWindchill`. The sibling `pushWindchillAnalysis` callers already check `!git.readOnly`. | Medium (traced in code; the View as path was not run in the browser) |
| UX-S17-02 | Bug | Medium | src/components/WindchillReleasesPanel.tsx:104-105; src/useWindchill.ts:108-117 | A single select change writes the shared setup. Logic and Project details call `onSetup` on change, which saves the view and pushes it with its results to Git at once. There is no Save and no pop-up saying that every reader's S&S IT / ECP counts, Pulse Check and Monthly pack change. This is theme 12. | `<select aria-label="Logic" … onChange={(event) => onSetup({ logic: … })}>` then `setSetup` → `void git.pushWindchill(view, source)` | §3 Forms: "Nothing shared is saved on a … single tick". Use an Edit… pop-up (§4) naming the effect, with Cancel / Save to Git. | High |
| UX-S17-03 | Bug | Medium | src/components/WindchillViews.tsx:74, 79-84; src/useWindchill.ts:93-105 | ↻ and "Upload latest export…" replace an export's results as soon as a file is chosen, then push them to Git. There is no confirmation naming the export, the old and new row counts, or a change of columns. A wrong file (the ECP CSV chosen on the S&S IT page) silently replaces S&S IT for everyone. | `importExport(text, file.name, '', view.id)` keeps the existing id and name: `name: title, columns, exportFile: fileName` then `saveResults` → `git.pushWindchill` | §4: "Confirmations of a write … use a pop-up that names what will change". Show "Replace S&S IT (7 rows, imported …) with file X (n rows)?", and warn when the columns differ. | High |
| UX-S17-04 | Bug | Medium | src/components/WindchillViews.tsx:122-129 (ExportFileButton), 36 (WindchillImport "Import file" / "Import next page") | The page's main action ↻ (Import newer export) and the import form's "Choose CSV export…" cannot be reached with the keyboard. **KB-230 re-checked: still open.** The same `<label>` pattern is also used by "Import file" / "Import next page" of a Windchill search view. | `<label className={className} … aria-label={title}>{label}<input type="file" …/></label>`. Browser: `{ tag:'LABEL', tabIndex:-1, inputDisplay:'none' }` for both ↻ and Choose CSV export…. | §3 File upload: use the shared `FileButton` (`components/ui.tsx`). | High (browser) |
| UX-S17-05 | Bug | Medium | src/components/WindchillViews.tsx:85 | "Remove this export…" uses `window.confirm`. It removes the export's page, setup and imported rows from this app, and it is not undoable except by importing again. This is theme 12 and §4. **OI-21 re-checked:** the stream exports still have only this removal. | `onClick: () => { if (window.confirm(\`Remove the Windchill export “${view.name}” from this app?\`)) windchill.removeView(view.id) }`. Browser: `NATIVE DIALOG: confirm Remove the Windchill export “ECP” from this app?` | §4 Pop-ups: a `Modal` that names what is removed (as `DeleteWindchillExport` already does — re-use it, theme 17), with Cancel / Remove export (`danger-button`). | High (browser) |
| UX-S17-06 | Bug | Medium | src/components/ReleaseView.tsx:55, 75, 107-113 | IOCC with QMS-0025 loaded cannot change or collapse its grouping. `typed` starts grouped by Type of Release. `bulk` is true for IOCC with `azure`, and the toolbar then shows only the bulk controls, so the Group by / then by selects and Collapse all / Expand all are never shown while the grouping stays on. The grouping is also built by hand rather than by `DataTable` `groupFilter`. | `useState<string[]>(typed ? ['type'] : [])`; `const bulk = (titled \|\| Boolean(typed)) && Boolean(azure)`; `toolbar={bulk ? <>…Create Features…</> : grouping}` | §5 Group by ("they sit in one row under the toolbar … no page builds its own"); §12 Grouping ("a chosen grouping or No grouping wins"). Show both, or move onto `DataTable` `groupFilter` with `defaultGroupBy`. | High (code); not seen in the browser (IOCC not set up in the sample) |
| UX-S17-07 | Bug | Medium | src/components/ReleaseQuadrants.tsx:42 | In Pulse Check's "All streams" table, the Total of the "Documents" column does not add up the cells above it. For streams with a Supported count (DP, CP, IOCC, Tool Validations) the cell shows "n supported", but the Total adds `stream.documents` (DP: 0). The header "Documents" mixes two measures. | Cell: `supportedCount(stream) != null ? <>{supportedCount(stream)}<small> supported</small></> : stream.documents`; Total: `<td>{documents}</td>` where `documents = … + stream.documents` | Split the column into Supported and Documents, each with its own total. §5: one measure per column, unit in the header. | High |
| UX-S17-08 | Bug | Medium | src/components/WindchillReleasesPanel.tsx:59-61, 112; src/components/WindchillViews.tsx:94 | When an export has no date column, the Releases panel (Selected month, the default) tells the user to pick another month. No month can help: without a date column every release has `months: []`. The tiles at the same time say "No date column in the export". The two messages disagree, and the table gives the wrong next step. | Browser (CSV `Number,Name,State`): tiles "— No date column in the export", panel "No release has its latest date in December 2026. Choose another month in the header, or choose All months (next to ↻)." | §8 No data: "the detail says what to do next". When `!result.dateColumn`, say "The export has no date column (Last Modified, Modified, Released or Date): choose All months, or export with a date column." | High (browser) |
| UX-S17-09 | Bug | Medium | src/components/WindchillViews.tsx:96-98; src/useWindchillReading.ts:275-280 | The Supported tile's hint says "as Pulse Check counts it", but the tile follows this page's own Read from / Name column / Location column choices (per visit, not saved). Pulse Check counts with Automatic. After "Read from: Document name" the tile and Pulse Check show different numbers under the same claim. ⓘ admits "(with Read from on Automatic)", but the visible hint does not. | `supported={counted(\`Each ${noun} with a document dated in the month, as Pulse Check counts it\`)}`; `windchillReleases(rows, columns, { source, nameColumn…, locationColumn… })` | §12: "a default that matters is visible". Drop the claim, or add "(differs: Read from is not Automatic)" when it differs. | High |
| UX-S17-10 | Weak Design | Medium | src/components/ReleaseView.tsx:90-94 | The IOCC Releases table breaks the §10 column order and naming. Column 3 is headed **Version**, not Release. The stream column "{Classification} (detected)" comes **before** Approved and Documents, and Type of Release comes after Documents. §10 says stream columns go only after the common ones. | `label: typed ? 'Version' : 'Release'`; the order of the array: pick, name, release, `class` (typed), approved, documents, type, feature, planned, booked, match | §10 (4) and the ui-release-pages checklist "Column order". Move `class` after Documents next to Type of Release, and head column 3 "Release" (or record the exception in §10). | High (code); IOCC not reachable in the sample |
| UX-S17-11 | Bug | Medium | src/components/ReleaseCounts.tsx:29; src/releaseSource.ts:462 | Audit entries for entered release counts and for the Tool Validations query settings name the fixed `'u-owner'`, not the person who acted (theme 3). | `actor: 'u-owner', action: 'Update', entity: 'ReleaseSourceSettings'` (both places) | Use the signed-in viewer's id, as the audit's purpose needs. | High |
| UX-S17-12 | Bug | Medium | src/customStreams.ts:107-109; src/useCustomStreams.ts:12-21, 49 | The custom streams cache is one browser-wide key, not one per repository (theme 6). After Git storage is moved to another repository, the menu, Release pages and the Custom streams list show the **previous** repository's custom streams until the new file is read. They stay if that read fails (it keeps the cache). | `customStreamsCacheKey = 'demand-planning-custom-streams-v1'`; `setCustomStreams(customStreamDefs(cached()))` at module load; `entries: state.entries` with `state` initialised from `cached()` whatever the scope | Key the cache by `git.accessScope` (as `loadedKey` in streamsUpdate.ts keys by repository), and show nothing until the current repository's file is read. KB-92 describes the same move scenario. | Medium |
| UX-S17-13 | Bug | Medium | src/components/ReleaseFeatureEditor.tsx:26, 31 | Create Feature pre-selects an arbitrary parent. When no Epic is named like the stream, the Feature goes under `epics[0]`, the lowest-numbered Epic on the board — a default that writes to a place the person did not choose (theme 7, §12 Pre-selected). | `?? epics.find(…word…) ?? epics[0]`; `mode: { parent: epic! }` | §12: "with several, nothing is chosen and the person must pick". Leave the parent empty, use the stream's bulk Epic (`useBulkEpic`), or say which Epic is used and why. Not verified whether `FeatureEditor` shows and lets the person change the parent. | Medium |
| UX-S17-14 | Bug | Low | src/components/DeleteWindchillExport.tsx:18, 43, 48 | If the files in Git cannot be listed, the pop-up says "try again" but has no Retry. **Delete export** stays disabled (`files === null`), and the only way forward is to close and reopen. | `setError(\`Its files in Git could not be listed: … Nothing was deleted; try again.\`)`; `disabled={busy \|\| files === null}` | §3 Errors: say what to do and offer it. Add a Retry (ghost) next to the error. Otherwise the pop-up meets §4 (Modal, eyebrow, Cancel then `danger-button`, names the files). | High |
| UX-S17-15 | Bug | Low | src/useCustomStreams.ts:45; src/components/CustomStreamsPanel.tsx:56, 97 | A save conflict tells the user to "Reload it and make your change again", but the Custom streams panel has no Reload. `store.reload` exists but is not offered. | `throw new Error(\`${customStreamsFile} was changed in Git since it was loaded. Reload it and make your change again.\`)` | Offer "↻ Reload custom streams" in the error, or name the real path (Load latest Release Details). | High |
| UX-S17-16 | Weak Design | Low | src/components/ReleaseCounts.tsx:23-46 | Release counts (entered) is a shared setting edited inline. It has no SettingsSummary + Edit… pop-up. **Remove for {month}** deletes the shared entry in one click with no confirmation (theme 12). The error is a hand-built `<p className="negative">`. Save is disabled with no reason. The hand-built table's numbers are not right-aligned. | `<button … className="ghost" onClick={() => { save(undefined); … }}>Remove for {monthName(at)}</button>`; `<p className="negative">Enter whole numbers …</p>`; `<td>{entry.counts.completed ?? '—'}</td>` | §3 Shared settings / Errors / disabled reason; §4 Confirmations; §5 Numbers right-aligned; §6 destructive style (`text-button danger-text`). | High |
| UX-S17-17 | Weak Design | Low | src/components/CustomStreamsPanel.tsx:73, 87, 96 | Custom streams: Epics are typed as comma-separated IDs (**OI-22 re-checked: still open** here). The panel's main action "＋ Add stream…" is `ghost`, not primary. The empty list is a `p.muted`, not `EmptyState`. | `placeholder="e.g. 12345, 67890" inputMode="numeric"`; `className="ghost" … ＋ Add stream…`; `<p className="muted">No custom streams yet.…` | §3 Epic picker (`MultiSelect`, "#id title"); §2 panel's main action is the one primary; §8 No data → `EmptyState`. | High |
| UX-S17-18 | Weak Design | Low | src/components/WindchillReleasesPanel.tsx:103-111 | The Windchill Releases table's own controls (Logic, Project details, Read from, Location / Name column) sit in the panel's `action` slot next to the primary Save locations to Git, not on the table's toolbar line. "Read from" and the column selects are labelled only by their wrapping `<label>` text. | `action={<div className="button-row release-controls">…<label className="inline-field">Read from<select …>` | §7 "A table's filters … passed as its `toolbar` — one `button-row` with `role="group"`". §2: the panel action slot holds panel actions. | Medium |
| UX-S17-19 | Weak Design | Low | src/components/ReleasePage.tsx:14-17 | The period toggle is a hand-built `role="radiogroup"` of buttons. Each one is a Tab stop and there is no arrow-key handling, against the radio pattern, and it does not use the shared `Segmented` (§4b, §7). | `<div className="segmented" role="radiogroup" aria-label="Show">{… <button … role="radio" aria-checked=… onClick=…>}` | Use the shared `Segmented` (or add roving tabindex and arrow keys). | Medium (keyboard pattern not measured in the browser) |
| UX-S17-20 | Weak Design | Low | src/components/ReleaseView.tsx:111, 113 | The Product Owner filter narrows the releases, but the count still reads "n releases", not "{shown} of {total} releases". The reason Create Features is disabled for lack of the right to assign to others is only a tooltip. | `count={register.length ? \`${register.length} release…\` : undefined}`; `title={… (assign?.canChoose ? … : 'Needs the right to create work items for other people …')}` | §5 Count; §3 "A disabled main button always says why — a line of text". | High |
| UX-S17-21 | Weak Design | Low | src/components/WindchillReleasesPanel.tsx:73-74, 102, 112 (ECP) | On ECP (a release is a project, CON-83) the table still reads "Release name" / "Release" and the empty text says "No release has…", while the tiles and ⓘ say "projects". | Browser ECP: headers `RELEASE NAME, RELEASE, LATEST LAST MODIFIED, DOCUMENTS, LOCATIONS…`; tiles "The projects the Releases table lists for the month". | §10 allows the stream's own name where the common one is wrong. Use "Project" / "Project number" for `isProject`. | High (browser) |
| UX-S17-22 | Weak Design | Low | src/components/ReleaseQuadrants.tsx:37, 42 | The stream quadrants draw their own count tiles (`quadrant-counts`), not `Metric`. The totals table is hand-built with numbers not right-aligned. | `<div className="quadrant-counts"><div><strong>{completedCount(stream)}</strong>…`; `<td>{completedCount(stream)}…</td>` | §9 Tiles (`Metrics` / `Metric` only); §5 Numbers right-aligned. | High |
| UX-S17-23 | Bug | Low | src/components/WindchillReleasesPanel.tsx:118 | "First 200 shown." depends on the raw count of documents without a release, but the list is de-duplicated first. With 250 rows sharing one name, the note says 200 are shown when only 1 line is listed. | `[...new Set(result.unmatched)].slice(0, 200)…{result.unmatched.length > 200 && <p className="muted">First 200 shown.</p>}` | Compare the unique count, and say "First 200 of N". | High |
| UX-S17-24 | Bug | Low | src/components/WindchillReleasesPanel.tsx:49, 75 | The default sort is `latest` (newest first). Without a date column that column does not exist, so no header shows the sort (§12 "the default sort shows in the header"), and rows come out in name order with nothing saying so. | `useState({ key: 'latest', desc: true })`; `...(result.dateColumn ? [{ id: 'latest', … }] : [])` | Fall back to `name` when there is no date column. | High |
| UX-S17-25 | Weak Design | Low | src/components/StreamsUpdatePrompt.tsx:32 | "Continue without loading" has no button class, so it gets the browser default look in a §4 footer. | `<button type="button" onClick={onContinue}>Continue without loading</button>` | §6: `ghost` for the secondary action. | High |
| UX-S17-26 | Weak Design | Low | src/components/WindchillViews.tsx:35, 39 | "Open in browser" and "Fetch via Windchill tab" are disabled with their reason only in a tooltip. | `<button … disabled title="Set the Windchill host in Settings first">Open in browser</button>` | §3 disabled reason as visible text. | High |
| UX-S17-27 | Weak Design | Low | src/components/ReleaseFeatureEditor.tsx:34-36 | The Create Feature cell's label lacks the §10 "＋". A partial result is written into the table cell (`small.negative`), not into Background jobs. The disabled reason sits as text in every row's cell rather than once above the table. | `>Create Feature</button>`; `{note && <small className="negative">{note}</small>}`; `{blocked && <small className="muted">{blocked}</small>}` | §10 last column "＋ Create Feature"; §8 results → Background jobs; §3 "for a table of row buttons once above the table". | High |
| UX-S17-28 | Improvement | Low | docs/UI-STANDARDS.md:31-32 vs src/components/WindchillViews.tsx:102 | The standard's "Today" note is out of date: it says "the Windchill pages (S&S IT, ECP) have no `Page` wrapper", but `WindchillPage` renders `<Page className="release-page" … bar={<ReleaseSourceBar …/>}>` (browser: `.release-page` present). | `return <Page className="release-page" actions={settingsGear ?? undefined} bar={…}>` | Update §1 Today in the next standards change. | High |

### Known issues re-checked

- **KB-230** (ExportFileButton not reachable by keyboard): still open, confirmed in the browser (UX-S17-04).
- **OI-21** (stream exports keep the browser-only Remove): still true, and it uses `window.confirm` (UX-S17-05).
- **OI-22** (Epic pickers): the custom streams' Epics field is still a typed ID list (UX-S17-17).
- **KB-28** (Windchill month counting): the code now counts every month a document is dated in (`windchillReleases.ts:195`, `releasesInMonth`). It looks fixed; I did not re-measure it.
- **KB-01 / KB-05**: `windchillCsv` uses `csvCell` (windchillViews.ts:101) and the snapshot drops non-object rows (windchillSnapshots.ts:246). Both are fixed as stated.
- `docs/CODE-REVIEW-BACKLOG.md`: no entry touches this slice's UI.

### Themes checked in this slice

- Theme 1/2: instance found (UX-S17-01).
- Theme 3: instance found (UX-S17-11).
- Theme 6: instance found (UX-S17-12).
- Theme 7: instances found (UX-S17-13, UX-S17-08).
- Theme 12: instances found (UX-S17-02, -03, -05, -16).
- Theme 15: `Math.max(...ids)` (releaseSource.ts:196) is limited to one WIQL page, and `nameScore` spreads only a title's parts. Clean.
- Theme 16: no raw template code shown. Clean.
- Theme 17: noted in UX-S17-05 (`DeleteWindchillExport` is the right pop-up to re-use).

## 3. UI defaults register

| Default | Value | Location | Standard / requirement | Verdict |
|---|---|---|---|---|
| Release page period | Selected month (top-bar month) | WindchillViews.tsx:51 (`useState<ReleaseScope>('month')`) | §7 Period / §12 Period | OK. Visible as a highlighted segment. Not remembered between visits (§7 asks a choice to be remembered per page for tabs only; for the period the standard is silent). |
| First tab of a Release page | Releases | ReleaseView.tsx:44, WindchillViews.tsx:113 (`ResultTabs`) | §12 First tab: overview; §10 (3) | OK |
| Windchill Releases sort | Latest {date} newest first | WindchillReleasesPanel.tsx:49 | §12 Sort: newest first for dated lists | OK with a date column. Without one, no visible sort (UX-S17-24). |
| Azure Releases table sort | By name, then release descending | releaseSource.ts:452 | §12 by name otherwise | OK. Whether `DataTable` shows it in the header was not verified (IOCC/Content not reachable). |
| IOCC grouping | Type of Release | ReleaseView.tsx:55 | §5 Default grouping: none unless the product owner names one; §12 | Differs: there is no owner record in §5 for this grouping, and with QMS-0025 loaded it cannot be changed (UX-S17-06). |
| Windchill Read from | Automatic (Location if found, else Document name) | useWindchillReading.ts:276 | Not covered | OK. It is visible in the select, but the counts claim parity with Pulse Check even after a change (UX-S17-09). |
| Windchill Name column | "Name", else the first column containing "name", else **the first column** | windchillReleases.ts:117-119 | Not covered | Weak. A missing Name column silently reads the first column. Visible in the select only once Read from is Document name. |
| Windchill Location column | "Location", else the first column with location/folder/path | windchillReleases.ts:62-64 | Not covered | OK, visible in the select. |
| Date column for month counts | First column matching last modified / modified / released / date | windchillReleases.ts:120 | Not covered | Hidden. Named only in the header "Latest …" and in ⓘ, and it cannot be chosen. |
| Import form Logic | Standard; ECP when the stream is ECP or "Like ECP" | WindchillViews.tsx:138 | §12 Pre-selected (one sensible value) | OK, visible. |
| ECP project folder | 2nd folder | WindchillViews.tsx:139; useWindchill.ts:98; windchillViews.ts:12 | Not covered (CON-83) | OK, visible in the select. |
| Import form Name | The stream name ("S&S IT"), else the file name | WindchillViews.tsx:137, useWindchill.ts:96 | §12 Pre-filled: a real default | OK |
| Create Feature parent Epic | The Epic named like the stream, else the first word match, else **the lowest-ID Epic** | ReleaseFeatureEditor.tsx:26 | §12 Pre-selected | Differs: the last fallback writes under an arbitrary Epic (UX-S17-13). |
| Bulk Select boxes | Unticked; "Select all shown" skips 100 % matches | ReleaseView.tsx:79, 113 | §12 Pre-ticked | OK |
| Fuzzy Feature matching (custom stream) | From the rule (DP/IOCC on, others off) | CustomStreamsPanel.tsx:17, 92-93 | §12 | OK, visible as a checkbox. |
| Custom stream Source / Rule | Azure DevOps / Like Content | CustomStreamsPanel.tsx:17 | §12 Pre-selected (several sensible values) | Weak: a rule is pre-chosen though several fit; the person can see and change it. |
| Match threshold | 80 % | streams.ts:27; ReleaseView.tsx:38 | Not covered (Admin setting) | OK, named in ⓘ. The 50 % "Closest" cut-off (ReleaseView.tsx:95) is hard-coded and not shown. |
| Release counts admin month | The month passed in (top-bar month) | ReleaseCounts.tsx:17 | §12 Period | OK |
| Release counts admin stream | The page's stream, else CP | ReleaseCounts.tsx:16 | §12 | OK |
| Forced load pop-up focus | "Load latest Release Details" / Retry (autoFocus) | StreamsUpdatePrompt.tsx:33 | §4 | OK |
| Delete export focus / default button | No autofocus; Delete export is the submit (Enter) | DeleteWindchillExport.tsx:37, 48 | §4 | Weak: Enter in the form submits the destructive action. Focus placement was not measured. |
| Windchill Source data search | Empty; limit 1000 rows | WindchillViews.tsx:113-115 | §5 cut list "always says so" | OK, `status` "n of m". |

## 4. Uniformity summary (per component type)

| Component type | Places in slice | Follow the standard | Differ | Notes |
|---|---|---|---|---|
| Page layout (§1) | 2 (WindchillPage; WindchillExportImport in App's Page) | 2 | 0 | §1 "Today" note out of date (UX-S17-28) |
| Release pages (§10), S&S IT / ECP (browser) | 2 | 2 parts 1–3 | 1 (ECP naming, UX-S17-21) | ≤3 tiles: yes (2). Tabs: yes. Source bar: yes. Results to Background jobs: yes. |
| Release pages (§10), Azure streams Releases table (code) | 5 (DP, CP, IOCC, Content, Tool Validations share ReleaseView, except DP/CP tables built in BoardPage) | Content, Tool Validations, general | IOCC (UX-S17-10, UX-S17-06) | DP's own table is outside this slice (§10 Today) |
| Panels (§2) | 8 | 6 | 2 (CustomStreams main action ghost; Windchill table controls in action slot) | |
| Forms (§3) | 4 (custom stream form, import form, counts admin, forced-load connection form) | 2 | 2 (counts admin inline; Epics typed IDs) | File upload: 3 places differ (UX-S17-04) |
| Pop-ups (§4) | 5 Modal + 1 `window.confirm` | 5 | 1 (Remove this export) | DeleteWindchillExport and the custom stream Remove follow §4 |
| Tables (§5) | 4 DataTable, 3 hand-built | 4 | 3 (counts admin, custom streams up to 30 rows, quadrant totals: numbers not right-aligned / Total mismatch) | |
| Buttons (§6) | ~30 | ~27 | 3 (unclassed Continue, Remove for month ghost, Create Feature without ＋) | |
| Tabs and filters (§7) | 3 | 1 | 2 (PeriodSelect not shared Segmented; Windchill filters not toolbar) | |
| Messages (§8) | ~14 | 11 | 3 (no-date empty text, page-cell partial note, `p.negative` error) | |
| KPI tiles (§9) | 2 (ReleaseCounts, quadrants) | 1 | 1 (quadrant-counts hand-built) | |
| Colours / tokens (§11) | — | No hard-coded colours or inline styles found in the slice's TSX | 0 | |

## 5. Not covered

- **DP, CP, IOCC, Content and Tool Validations Release pages in the browser.** The synthetic sample leaves them unmapped ("＋" menu entries that open Admin → Streams), so their tiles, source bar and table were judged from code only. Their tiles, source bar and DP/CP tables are built in `src/pages/BoardPage.tsx`, outside this slice.
- **Contrast in light and dark mode, and zoom:** not measured.
- **Whether `FeatureEditor` lets the person see and change the pre-selected parent Epic** (UX-S17-13): outside this slice, not verified.
- **Where the standard is silent:**
  - remembering the Release page period and the Windchill "Read from" / column choices across visits;
  - how a Windchill export's date column is chosen (and whether it must be visible);
  - the windchill bridge bookmarklet's native `alert` messages (windchill.ts:54-64). They run on the Windchill page, not in the app, so §4 cannot apply; their wording is clear;
  - what the Windchill page should show when the export lacks the Name column (today it silently reads the first column).
- **`windchillBrowser.ts`, `windchillBridge.ts`, `windchillRemoval.ts`, `windchillSnapshots.ts`, `streams.ts`, `streamsUpdate.ts`, `releasePath.ts`:** logic without UI of their own. They were read in full for the messages they produce; those messages were checked and have no UI finding beyond those listed.

## Counts

- By severity: Critical 1, High 0, Medium 12, Low 15 (total 28).
- By category: Bug 16, Weak Design 11, Improvement 1, Open Item 0, Future Item 0.

Findings resting on the browser check: UX-S17-04, -05, -08, -21, -28 (and the §10 conformance of S&S IT / ECP). All others rest on reading the code.
