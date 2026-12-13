# S08 — Design Defaults review

Slice: Query tables, tool queries, shared lists, formulas, file formats (26 files).
Role: review-defaults. Read-only; nothing under /home/user/Test was changed.

## 1. Files read

| File | Coverage |
|---|---|
| src/queryView.ts | read in full (207 lines) |
| src/components/QueryView.tsx | read in full (70) |
| src/pages/QueryTablePage.tsx | read in full (205) |
| src/toolQueries.ts | read in full (242) |
| src/components/ToolQueriesPanel.tsx | read in full (55) |
| src/components/ToolQueriesView.tsx | read in full (46) |
| src/sharedLists.ts | read in full (273) |
| src/useSharedLists.ts | read in full (55) |
| src/components/SharedListsPanel.tsx | read in full (169) |
| src/formula.ts | read in full (126) |
| src/components/FormulaBar.tsx | read in full (37) |
| src/replaceValues.ts | read in full (108) |
| src/components/ReplaceDialog.tsx | read in full (89) |
| src/format.ts | read in full (47) |
| src/csv.ts | read in full (6) |
| src/download.ts | read in full (52) |
| src/fileNames.ts | read in full (7) |
| src/exportNote.ts | read in full (7) |
| src/xlsx.ts | read in full (312) |
| src/markdown.ts | read in full (130) |
| src/components/Markdown.tsx | read in full (37) |
| src/monthMath.ts | read in full (6) |
| src/businessTime.ts | read in full (39) |
| src/regionalHolidays.ts | read in full (66) |
| src/components/StartFromFileDialog.tsx | read in full (96) |
| src/startFromFile.ts | read in full (171) |

Read as evidence for defaults that leave the slice (not part of my slice, not reviewed line by line):
`src/components/DataTable.tsx:265-312`, `src/tableDefaults.ts:11-36`, `src/connectionPresets.ts:15,17,19`,
`src/azureQuerySources.ts:27,112-125,266-278`, `src/releaseSource.ts:66,130-199`, `src/capacity.ts:88`,
`docs/REQUIREMENTS-SPECIFICATION.md`, `docs/UI-STANDARDS.md` §12, `README.md`, `docs/KNOWN-ISSUES.md`,
`docs/reviews/2026-11-29-streams-epics-independent-review.md`.

Probes run (read-only, in the scratchpad): `/tmp/claude-0/s/308997833259/scratchpad/probe/s08.mjs` and `s08b.mjs`
(`npx tsx`), which import the slice's modules and print the actual default behaviour quoted in the evidence below.

## 2. Defaults register

| Location | What it sets | Default value | Documented as | Verdict |
|---|---|---|---|---|
| businessTime.ts:7 | the business time zone | `'UTC'` (fixed, not client-local) | NAV-51; comment lines 1-6 | OK — one rule for every viewer |
| businessTime.ts:16 | business "today" | `now.toISOString().slice(0,10)` (UTC) | NAV-51 | OK |
| businessTime.ts:27 | month of a value, no argument | `new Date()` in UTC | NAV-51 | OK |
| businessTime.ts:39 | when a lock day ends | `${date}T23:59:59.999Z` (end of the UTC day) | NAV-51 "midnight UTC for everyone" | OK |
| businessTime.ts:21,28 | a plain `YYYY-MM-DD` | kept as its own calendar date, never shifted | NAV-51 | OK |
| monthMath.ts:3 | previous month | arithmetic on the string, no validation | NFR-08 | Weak — `previousMonth('2026')` = `2026-NaN` (DEF-S08-10) |
| regionalHolidays.ts:22 | a person's region | the first region found among their names; **none** when no profile | CAP-73 | OK — without a region only "everyone" holidays apply (narrow default) |
| regionalHolidays.ts:31 | hours of a holiday | `completedWork \|\| originalEstimate \|\| settings.hoursPerDay` | CAP-60 "else one working day" | OK as documented; an explicit 0 h becomes a full day (DEF-S08-15) |
| capacity.ts:88 (read for the above) | hours per day | `8` | CAP-02 "default 8" | OK |
| formula.ts (figure "Working days") | working week | Mon–Fri | CAP-14 | OK |
| format.ts:8 | long date locale / zone | `Intl.DateTimeFormat(undefined, …)` — **browser locale**, viewer's zone (UTC only for plain dates) | comment lines 4-7; no doc row | Weak — export content differs per viewer (DEF-S08-05) |
| format.ts:16 | date-time | browser locale + viewer's zone, zone name shown | comment lines 14-15 | OK for "fetched at / saved at" |
| format.ts:20 | month name | locale fixed `'en'`, parsed in **local** time, **no fallback** | — | Bug — throws on a bad month (DEF-S08-07); locale differs from every other formatter (DEF-S08-05) |
| format.ts:2 | hours | 2 decimals, `toLocaleString()` → **browser** grouping/decimal mark; `null` → `—` | — | Weak (DEF-S08-05) |
| format.ts:3 | percent | 1 decimal, `toFixed` (half away from zero); `null` → `—` | — | OK |
| format.ts:11 | unparseable date | silently `value.slice(0,10)` | — | Weak — shows nonsense, no message (DEF-S08-08) |
| format.ts:23 | `todayIso` (file names) | **viewer-local** calendar date | comment lines 21-22 | Weak — file name date differs per viewer (DEF-S08-05) |
| format.ts:29-41 | relative time | "just now" < 45 s, 7-day cut-off, then local `toLocaleDateString()` | — | OK |
| format.ts:46 | integer grouping | fixed `'en-US'` | — | OK (deliberately fixed) |
| csv.ts:4-6 | formula neutralising | **on, unconditionally** for every cell (`^[\t\r=@]`, `+`/`-` when not numeric) | KB-01, SECURITY-ASSESSMENT PT-01 | OK; leading-space case missed (DEF-S08-09) |
| csv.ts:6 | CSV quoting | quote only when `"`, `,`, CR or LF | QV-09 | OK |
| xlsx.ts:194-198 | CSV **delimiter** on read | the most frequent of `,` `;` tab in the first line; ties and "none found" → `,` | header comment line 6 | OK |
| xlsx.ts:195 | BOM on read | stripped | — | OK |
| download.ts:35 | CSV encoding on write (`downloadCsv`) | UTF-8 **with** BOM, `text/csv;charset=utf-8` | — | OK |
| download.ts:25 | CSV encoding of `exportEffortCsv` | UTF-8 **without** BOM | — | Bug — two different CSV defaults (DEF-S08-04) |
| download.ts:14,25 | quoting of `exportEffortCsv` | every cell quoted, `csvSafe` applied | QV-09 | OK |
| download.ts:30 | backup file name date | `new Date().toISOString()` (UTC) | SET-17 | OK |
| xlsx.ts:283-284 | Excel date format | `'yyyy-mm-dd hh:mm'`, unknown value falls back to it | tableDefaults.ts:25 (`excelDateFormat`) | OK — same in both places |
| xlsx.ts:257 | date written to .xlsx | serial from the **viewer's wall clock** | comment lines 225-226 | Weak — same instant, different cell per zone (DEF-S08-06) |
| xlsx.ts:286-291 | cell type of text | `t="inlineStr"` literal text (no `<f>`) | — | OK — an `=…` value cannot run as a formula |
| xlsx.ts:120 | Excel epoch | `date1904 = false` | — | OK (read from `workbookPr` when set) |
| xlsx.ts:15,133 | reader limits | 100 MB unpacked (per file **and** per zip), 1,048,576 rows, 16,384 columns, 5,000,000 cells | KB-04, OND-107 | OK |
| xlsx.ts:246,266 | validation defaults | inline list max 255 chars; `allowBlank="1"`; `strict` defaults to **true** | OND-104 | OK |
| xlsx.ts:294 | sheets when none given | one `Sheet1` | — | OK |
| exportNote.ts:6-7 | export marking | context default `null` (no note); sample note prefix `'Sample-'` | OND-67 | OK |
| QueryTablePage.tsx:129 | export note of a query page | `{prefix:'Capped-'}` when capped, else **`null`** | — | Weak — overrides an outer note with null (DEF-S08-11) |
| fileNames.ts:3-7 | shared file names | `monthly-pack-template.pptx`, `pi-review-form.json`, `windchill-analysis`, `dashboards/<id>.json` | OND/PIR/DSH rows | OK — no date, no time zone in them |
| formula.ts:19 | formula length | 1,000 characters | CAP-55 | OK |
| formula.ts:64 | a figure with no value | `null` (blank) | header comment line 3 | OK in arithmetic |
| formula.ts:88 | division by zero | `null` (blank) | FormulaBar.tsx:35 "dividing by 0 gives blank" | OK |
| formula.ts:73 | `IF` test that is blank | **takes the else branch** (a number) | header comment line 3 says a missing figure gives blank | **Wrong** (DEF-S08-01) |
| formula.ts:74 | `ROUND` digits when the figure is blank | `?? 0` → rounds to an integer | as above | **Wrong** (DEF-S08-01) |
| formula.ts:62 | an unknown `[figure]` | throws, shown as the error in the fx bar | CAP-55 | OK — no silent zero |
| formula.ts:109,112 | an empty formula / no figure | throws with a message | CAP-55 | OK |
| formula.ts:125 | formula from the tick boxes | numerator `0` when nothing is ticked | CAP-54 | OK |
| replaceValues.ts:8-9 | case / whitespace | case-insensitive, trimmed | OND-100 | OK |
| replaceValues.ts:9,51 | match shape | **whole cell**, never a substring | OND-100 | OK — the safe default |
| replaceValues.ts:73 | scope of the replace | **all rows of the page** (search and column filters ignored), hidden rows skipped, rows locked by someone else skipped | OND-100/101 (and retired QEM-13: "also rows the search or filters hide") | Matches the requirement; the UI never says it (DEF-S08-12) |
| replaceValues.ts:33 | new value length | 2,000 characters | OND-100 | OK |
| replaceValues.ts:39 | replaceable column types | text, longtext, dropdown, multi (never number/currency/date) | OND-100 | OK |
| replaceValues.ts:92 | author written to the log | `'unknown'` when blank, cut to 200 | OND-20/21 | OK |
| ReplaceDialog.tsx:26-29 | pre-selected column / value | nothing unless `initialColumn` matches; Find and Replace with empty | UI-STANDARDS §12 | OK |
| ReplaceDialog.tsx:13 | preview size | first 10 rows | OND-100 | OK |
| queryView.ts:12 | columns when the query selects only the ID | the 6 `defaultViewColumns` | queryView comment lines 7-9 | OK |
| queryView.ts:51 | columns otherwise | exactly the SELECT list, de-duplicated, in its order | QV / TVL-31 | OK |
| queryView.ts:54 | sort direction | `desc` only when the entry ends in `DESC`; **an entry that does not resolve is dropped silently** | §12 "the default sort shows in the header" | **Wrong** (DEF-S08-02) |
| queryView.ts:49,57 | unresolved entries | reported — for the **SELECT only**, never for ORDER BY | QV notice | Gap (DEF-S08-02) |
| queryView.ts:146-150 | sort of blanks / strings | blanks last; `localeCompare` with `numeric`, `sensitivity:'base'`, locale `undefined` (browser) | — | Low: row order can differ per locale |
| queryView.ts:160-168 | summary strip | "changed" window 7 days (UTC); not-open = finished + removed/cut/approved | queryView comment 157-159 | OK |
| queryView.ts:180-183 | column chooser fallback | with every column hidden the first one stays | comment 178-179 | OK, but dead code (DEF-S08-14) |
| QueryView.tsx:23 | `summary`, `queryOnly`, `lead`/`more` | summary on, `queryOnly` off, no extra columns | QV-35 | OK |
| QueryView.tsx:31-32 | initial sort / today | the query's `orderBy`; `utcToday` | NAV-51, QV | OK |
| QueryView.tsx:42,61 | chips shown | 8 states / 8 types / 8 people | — | OK |
| QueryView.tsx:64 | rows shown | `limit={500}` | QV-10 "at most 500 rows" | OK |
| DataTable.tsx:278-304 (read for the slice) | columns in an export | **visible columns only** (plus a grouped-by column), filtered rows | QV-09, UI-25 | OK — exports no more than is shown |
| azureQuerySources.ts:27 (read) | query page limits | 5,000 rows, 30 columns | QueryTablePage info line 106; PGB | OK — same number in both |
| toolQueries.ts:31,45 | completion field | `System.ChangedDate` | TVL-20 "Changed Date by default" | OK, and the panel warns it moves on any edit |
| toolQueries.ts:52,70 | month of a date | `approvalMonthOf(date, options.timeZone)` → `businessTimeZone` = UTC when unset | TVL-20/21 "(UTC)" | OK |
| toolQueries.ts:60 | qualifying roles | `defaultCpReportingSettings.roles` | TVL-21 | OK (set elsewhere) |
| toolQueries.ts:70 | month of a signature when the zone fails | `date.slice(0,7)` (the raw date's month) | — | Low: a silent second rule, not reachable with the UTC default |
| toolQueries.ts:133,142 | a document with no Parent / an unread name | "No Parent" / `#<id>` with the reason, **never counted** | TVL-31 | OK — fail-closed |
| toolQueries.ts:157,170 | parent-title read | no PAT → an error per id, batches of 200, read only | TVL-31 | OK |
| toolQueries.ts:219-233 | a tool with no ID or another source | blank status (not Completed, not Supported) | TVL-35 | OK |
| ToolQueriesPanel.tsx:36-43 | documents query / completion field | "Automatic (by name or columns)" / Changed Date | TVL-19, TVL-20 | OK |
| sharedLists.ts:17 | list limits | 50 lists, 1,000 items, 60-char name, 50 log entries, 20 names per entry | LST-04, LST-05 | OK |
| sharedLists.ts:34 | who is written | a display name; an address becomes `'someone'`; blank → `'unknown'` | LST-04 "No email" | OK — safe default |
| sharedLists.ts:45,96 | what a list item keeps | name + identity GUID only (emails dropped on read **and** write) | LST-04 | OK |
| sharedLists.ts:92 | `createdAt` when missing | `1970-01-01T00:00:00Z` | — | Weak — shown as a real date (DEF-S08-13) |
| sharedLists.ts:109,113 | merge when a file is unreadable | keeps my text / the later save | GIT-17, LST-02 | OK |
| sharedLists.ts:159 | scope of a new list | **shared** (written to `shared-lists.json` for everyone) | LST-01, LST-02 | OK — the feature is a shared catalog; creation needs `lists.manage` or page co-ownership and is an explicit "Save to Git" |
| sharedLists.ts:193-203 | twin names | `Name (#3f2a)`, 4 hex characters, grown on a clash | LST-15 | OK — no email used |
| sharedLists.ts:260-272 | who may change / remove | fails closed on View as, read-only, missing right, sample, unread file; remove needs `lists.manage` **and** no column using it | CON-115, LST-12 | OK |
| useSharedLists.ts:11-18,49 | lists while loading | the **cached** file of this browser, returned even when the Git scope has changed | LST-02 (cache documented; cross-scope not) | **Wrong** (DEF-S08-03) |
| SharedListsPanel.tsx:67 | source of a new list | the Time Writing connection's server/project/team, else empty | LST-03 | OK — one sensible value |
| SharedListsPanel.tsx:73,85 | emails of a read | kept in memory, shown in the pop-up, never saved | LST-04 | OK |
| startFromFile.ts:15-19 | suggestion thresholds | dropdown ≤ 10 values and each repeating; long text > 255; full-size pop-up > 12 columns | OND-137 | OK |
| startFromFile.ts:108 | `Required` of a new column | **false** | OND-137/StartFromFileDialog comment | OK |
| startFromFile.ts:58,115,117 | currency when no code is found | `defaultCurrency` (EUR) | OND-137 | OK |
| startFromFile.ts:36-42 | options of a dropdown | the column's distinct values, first spelling, capped at `maxOptions` | OND-05 | OK |
| startFromFile.ts:77-96 | column mapping | by header position; blank header → "Column C"; duplicate → " (2)"; a **"Row ID" column is left out**; > 60 columns refused whole | OND-136 | OK — and the refusal is explicit, not silent |
| StartFromFileDialog.tsx:74 | file limits shown/applied | 10 MB, `maxUploadRows` | OND-107 | OK |
| startFromFile.ts:120-131 | save when a name clashes meanwhile | refused with the reason, nothing saved | OND-142 | OK |
| markdown.ts:93-99 | video / image rendering | only `src`, `poster`, `title`; anything else is a paragraph; media only from this build | DOC-13 | OK — no HTML injected |
| markdown.ts:123-129 | a link that is neither a bundled doc, an anchor nor `https://` | shown as plain text | markdown comment 120-122 | OK — safe default |
| Markdown.tsx:33 | video element | `controls muted preload="none"` | DOC-13 | OK |

## 3. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| DEF-S08-01 | Bug | High | src/formula.ts:73-74 (and 83-107) | A blank figure inside `IF(...)` or as `ROUND`'s digits does **not** give blank: `IF` silently takes the **else** branch and `ROUND` silently rounds to **0 digits**, so a utilization formula with a missing figure shows a confident wrong number instead of blank. The module's own rule (line 3: "a division by 0 or a missing figure gives blank (null), not an error") and the fx bar's help text are therefore wrong about the code. | `if (name === 'IF') { … return args[0] ? args[1] : args[2] }`; `const factor = 10 ** (args[1] ?? 0)`. Probe: `evaluateFormula('=IF([Project work] > 0, 1, 99)', {})` → `{"value":99}` — identical to the result for `Project work = 0`; `evaluateFormula('=ROUND([Project work], [Hours per day])', {'Project work':1.2345})` → `{"value":1}`. `checkFormula` reports both as "Valid formula". | Treat a `null` argument of `IF` (test) and `ROUND` (digits) like every other operator: return `null`. If a tri-state test is wanted, say so in the help text and in CAP-55, and show the blank case in the fx bar. | High |
| DEF-S08-02 | Bug | Medium | src/queryView.ts:21,54 (with src/connectionPresets.ts:15,17,19) | An `ORDER BY` entry that does not resolve to a field is **dropped without a word**, so the view falls back to the order Azure DevOps happens to return (`[System.Id] ASC`, the paging order of `pagedReleaseQuery`). Three shipped presets (CP [Completed Releases], Content [Completed Releases], DHFI [Approved]) end `ORDER BY [ID] DSC`: the intended newest-first order becomes **oldest-first** with no notice. The `unresolved` notice (line 49, surfaced at QueryView.tsx:57) covers SELECT entries only, and UI-STANDARDS §12 requires the default sort to show in the header. | `entryText` strips only `\s+(ASC\|DESC)$`, so `[ID] DSC` keeps the suffix and resolves to nothing; `orderBy = splitList(order).flatMap((part) => { const ref = resolve(part); return ref ? [{ ref, desc: /\bDESC$/i.test(part) }] : [] })`. Probe on the real preset: `queryLayout(cp.query, {}).orderBy` → `[]`; the control `… ORDER BY [ID] DESC` → `[{"ref":"System.Id","desc":true}]`. Re-check of the earlier review's `SE-82`: **still open** — the presets still say `DSC`, and the display consequence it did not name is this one. | Fix the three presets to `DESC`; report unresolved ORDER BY entries in the same notice as unresolved SELECT entries; accept `DESC`/`DSC`/`ASC` case- and typo-tolerantly or refuse the query text when saving a connection. | High |
| DEF-S08-03 | Bug | Medium | src/useSharedLists.ts:12,18,49 | The default while (and after) loading is **the cached shared lists of whichever Git workspace this browser last read**: `file` is returned ungated while `error` and `loaded` are gated by `fresh` (`state.scope === scope`). After switching the data repository (or on a failed read) the column drop-downs of On-Demand pages offer the **other workspace's team members' names**, presented as this workspace's built-in lists. The cache is also never cleared when Git storage is disconnected (`remember(null)` runs only when the file is absent in Git), so those names stay in `localStorage` indefinitely. | `useState(() => ({ scope: '', file: cached(), … }))`; `return { file: state.file, error: fresh ? state.error : '', loaded: fresh && state.loaded, … }`. Sequence: open workspace A (lists cached) → switch Git storage to workspace B → before B's `shared-lists.json` is read, `listCatalog` is built from A's lists; if B's file is missing or unreadable, A's lists stay. Re-check of the backlog's CR-PB-09 (cached data from an old scope): the same pattern is **still open** here. | Key the cache by `git.accessScope` and return `file` only when `fresh`; clear the cache when the scope changes or Git is disconnected. | High |
| DEF-S08-04 | Bug | Medium | src/download.ts:25 vs :35 | Two different CSV defaults in one module: `downloadCsv` writes a UTF-8 **BOM**, `exportEffortCsv` writes the same MIME type **without** one. Opened in Excel, the effort export mangles every non-ASCII name ("Müller" → "MÃ¼ller"); the other exports do not. | `saveBlob([header, …].map(…).join('\r\n'), 'text/csv;charset=utf-8', …)` (no BOM) against `saveBlob(`﻿${contents}`, 'text/csv;charset=utf-8', filename)`. | Route `exportEffortCsv` through `downloadCsv` so one function decides the CSV encoding, delimiter and BOM for every path. | High |
| DEF-S08-05 | Weak Design | Medium | src/format.ts:8,12,20,23,2 (used by src/queryView.ts:140,175) | Formatting defaults come from the **browser**, so the exported file is not the same file for two people: `formatDate` and `formatDateTime` pass locale `undefined`, `formatHours` uses bare `toLocaleString()`, and `todayIso` (used in export file names, e.g. `backlog-health-<date>.csv`) uses the **viewer-local** calendar date while every business boundary is UTC (NAV-51). `monthName` is the one formatter with a fixed locale (`'en'`), so the same month reads differently in different places of one screen. | `new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', year: 'numeric', … })`; `Number(value.toFixed(2)).toLocaleString()`; `todayIso(now = new Date(), timeZone?)` with no zone → local; `monthName` → `Intl.DateTimeFormat('en', …)`. `viewCsv` (queryView.ts:175) exports date cells through `formatCell` → `formatDate`, i.e. localised text inside the file. | Decide one export locale (the app already fixes `'en-US'` in `formatInteger`) and use the UTC date for file names; keep the browser locale for on-screen "fetched at / saved at" only, and say so in a document. | High |
| DEF-S08-06 | Weak Design | Medium | src/xlsx.ts:257 | A date written into an .xlsx is built from the **viewer's wall clock** (`getFullYear/getMonth/getDate/getHours`), so the same instant exports as a different Excel date-time for every viewer, while the app's months, locks and counts are UTC. | `export const excelSerial = (date: Date) => (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), date.getMinutes(), date.getSeconds()) - Date.UTC(1899, 11, 30)) / 86_400_000`. | Write UTC parts (`getUTC*`) for timestamps, or carry the zone in the header line; state the rule next to `businessTimeZone`. | High |
| DEF-S08-07 | Bug | Low | src/format.ts:20 | `monthName` has **no fallback** for a month it cannot parse and throws, unlike `formatDate`/`formatDateTime` which take a `fallback` argument: a malformed month string crashes the render of its page (e.g. ToolQueriesView.tsx:41 `monthName(report.month)`). | `export function monthName(month: string) { return new Intl.DateTimeFormat('en', …).format(new Date(`${month}-01T00:00:00`)) }`. Probe: `monthName('')` → `RangeError: Invalid time value`; `monthName('2026-13')` → the same. | Give `monthName` the same `fallback = '—'` contract as the other formatters. | High |
| DEF-S08-08 | Improvement | Low | src/format.ts:11 | An unparseable date falls back **silently to the first ten characters** of the value, so a broken field shows as plausible text instead of a dash or a message. | `if (!plain && !Number.isFinite(Date.parse(value))) return value.slice(0, 10)`. Probe: `formatDate('not a date at all')` → `"not a date"`. | Return the `fallback` ('—'), optionally with the raw value as the cell's title. | High |
| DEF-S08-09 | Improvement | Low | src/csv.ts:4 | Formula neutralising is on for every path, but the pattern anchors on the first character, so a value whose formula starts **after a leading space** is written through unprefixed. | `const formulaLike = /^[\t\r=@]\|^[+-](?![\d.,\s]*$)/`. Probe: `csvSafe(' =1+1')` → `" =1+1"` (unchanged), while `csvSafe('=1+1')` → `"'=1+1"`. Not verified in Excel itself, which is why this is Low. | Test the value with its leading whitespace trimmed (`/^\s*[\t\r=@+-]/` style) before deciding to prefix. | Medium |
| DEF-S08-10 | Improvement | Low | src/monthMath.ts:3-6 | `previousMonth` validates nothing and returns a string that is not a month, which then flows into a month key (`useMonthlyPack(git, previousMonth(month))`, App.tsx:510). | `const [year, number] = month.split('-').map(Number)` … Probe: `previousMonth('2026')` → `'2026-NaN'`. | Return `undefined` (or throw) for input that is not `YYYY-MM`, and let the caller show the reason. | High |
| DEF-S08-11 | Improvement | Low | src/pages/QueryTablePage.tsx:129 | The page always provides an `ExportNoteContext` value — `null` when the read is not capped — so it **overrides** any outer note (e.g. `sampleExportNote`'s `Sample-` prefix and first line) rather than leaving it alone. | `<ExportNoteContext.Provider value={data?.capped ? { prefix: 'Capped-', line: data.capped } : null}>`. | Provide the context only when there is a note (or merge with the outer one) so a mark set further up cannot be dropped. | High |
| DEF-S08-12 | Improvement | Low | src/replaceValues.ts:73; src/components/ReplaceDialog.tsx:63 | The replace scope defaults to **every row of the page** — as OND-100/101 require — but the pop-up never says that the table's search and column filters do not apply; its only scope line talks about the cell match. The preview count is the sole hint. | `for (const row of page.rows) { … }`; the dialog's `<small>` reads "The whole cell must be this value; upper and lower case and spaces around it do not matter." | Add one line to the pop-up: "Every row of the page is changed, including rows the search or filters hide (hidden rows are not)." | High |
| DEF-S08-13 | Improvement | Low | src/sharedLists.ts:92 | A list whose `createdAt` is missing or invalid silently becomes **1 January 1970**, which the panel then shows as a real creation date. | `createdAt: isoTime(list.createdAt) \|\| new Date(0).toISOString()`. | Keep the field absent and show "—" where it is unknown. | High |
| DEF-S08-14 | Weak Design | Low | src/queryView.ts:178-207; src/components/QueryView.tsx:23 | A second, now dead set of column defaults lives beside the shared table's: `visibleColumns`, `orderColumns`, `moveColumnTo/By` and `viewCsv` have no production caller (only `tests/query-view.test.mjs`), the per-view keys are read once for migration (QueryView.tsx:27), and the `choose?: boolean` prop is declared but never destructured or used — so the documented "column chooser of a query view" behaviour is proven by tests that exercise nothing a user reaches. | `git grep` for each export outside `src/queryView.ts` returns only `tests/query-view.test.mjs` plus the migration read of `hiddenColumnsKey`/`columnOrderKey`; `QueryView({ … choose?: boolean … })` — `choose` is absent from the destructuring at line 23. | Delete the superseded helpers and the `choose` prop (with their tests) or mark them as the migration path only; the column defaults then have one home (`tableDefaults`/`DataTable`). | High |
| DEF-S08-15 | Improvement | Low | src/regionalHolidays.ts:31 | A holiday booked explicitly as **0 hours** is counted as a full working day, because the fallback chain uses `\|\|`: a zero cannot be expressed, although CAP-76's editor accepts 0 ("Hours must be a number from 0 to 1,000", line 64). | `const hours = (task.completedWork ?? 0) \|\| (task.originalEstimate ?? 0) \|\| settings.hoursPerDay`. | Use `??` over the recorded values and keep `hoursPerDay` only for a Task with neither value, or refuse 0 in `holidayHoursOf`. | High |
| DEF-S08-16 | Improvement | Low | src/download.ts:5-12 | Every download revokes its object URL **in the same tick as `anchor.click()`**, with the anchor never added to the document; browsers that start the transfer asynchronously can cancel the file. | `anchor.click(); URL.revokeObjectURL(url)`. Not verified against a browser here, so Low. | Revoke in a `setTimeout`/`requestAnimationFrame` after the click, as the usual pattern. | Medium |

### Re-checks of recorded issues touching this slice

- `KB-01` (CSV header written without neutralising/quoting) — **genuinely fixed** in this slice's paths: `viewCsv` passes
  column names through `csvCell` (queryView.ts:176) and `DataTable`'s export does the same for labels.
- `KB-03` (a crafted rich-text field freezing the page) — **genuinely fixed**: `htmlToText` is one left-to-right pass
  with bounded work per character (queryView.ts:112-137), including unclosed `<script>`/`<style>`.
- `KB-04` (the .xlsx reader padding rows/columns, zip inflation) — **genuinely fixed**: `maxInflatedBytes` per entry *and*
  accumulated per zip (xlsx.ts:49-53), `maxSheetRows/Columns/Cells` enforced with padding counted (xlsx.ts:133-163).
- `SE-82` of `docs/reviews/2026-11-29-streams-epics-independent-review.md` (`ORDER BY [ID] DSC` in three presets) —
  **still open**, and worse than recorded: see DEF-S08-02.
- `CR-PB-09` (cached data from an old connection scope) — the same pattern is **still open** for the shared lists cache
  (DEF-S08-03).
- No row of `docs/KNOWN-ISSUES.md` or `docs/CODE-REVIEW-BACKLOG.md` names `formula.ts`, `replaceValues.ts`,
  `format.ts`, `businessTime.ts`, `startFromFile.ts` or `sharedLists.ts`.

## 4. Counts

By severity: High 1, Medium 5, Low 10 (16 total). Critical 0.
By category: Bug 5, Weak Design 3, Improvement 8. Open Item 0, Future Item 0.

## 5. Not covered

- **Excel's own behaviour** for a CSV cell whose formula starts after a leading space (DEF-S08-09) — judged from the
  pattern only; no Excel available here. Marked Medium confidence.
- **Browser download behaviour** after an immediate `revokeObjectURL` (DEF-S08-16) — not reproduced in a browser.
- Whether the three `DSC` presets are still in use on the real servers (the preset rows exist in the code; the
  connections a team has are not in the repository). The display consequence of DEF-S08-02 does not depend on it.
- The defaults of modules this slice only calls — `DataTable`/`tableDefaults` (export formats, density, Excel date
  format), `bulkUpload` limits, `onDemand` column defaults, `capacity` settings, `cpReporting` roles,
  `azureQuerySources` row/column caps: read where the register needed the value, not reviewed line by line (other
  slices own them).
- `queryView.ts:150` row order under a non-English `localeCompare` is noted in the register but not measured against a
  specific locale.
