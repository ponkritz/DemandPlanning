# S17 — Streams, releases, Windchill bridge and exports — review-defaults

## 1. Coverage list
- src/streams.ts — read in full
- src/streamsUpdate.ts — read in full
- src/components/StreamsUpdatePrompt.tsx — read in full
- src/customStreams.ts — read in full
- src/useCustomStreams.ts — read in full
- src/components/CustomStreamsPanel.tsx — read in full
- src/releaseSource.ts — read in full
- src/releasePath.ts — read in full
- src/releaseOverview.ts — read in full
- src/components/ReleasePage.tsx — read in full
- src/components/ReleaseView.tsx — read in full
- src/components/ReleaseCounts.tsx — read in full
- src/components/ReleaseQuadrants.tsx — read in full
- src/components/ReleaseFeatureEditor.tsx — read in full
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
- src/components/WindchillReleasesPanel.tsx — read in full
- src/components/WindchillViews.tsx — read in full
- src/components/DeleteWindchillExport.tsx — read in full

Also read, for context only (outside the slice): src/dashboardSources.ts:300-330, src/pages/PulseCheckPage.tsx:85-100,
src/cumulativeReleases.ts:15-32, src/packInputs.ts:20-35, src/useGitStorage.ts:1220-1260, docs/UI-STANDARDS.md §10 and §12,
the requirement rows QV-58, QV-64, CON-73, CON-83, CON-87, QV-37, TVL-20, STR-01, STR-03, README line 703.

Executed evidence (read-only Node probes from the scratchpad, `/tmp/claude-0/s/308997833259/scratchpad/s17/t.mjs`, `t2.mjs`, importing the slice's .ts modules):
- `parseExportDate('03/10/2026')` → `2026-03-10T00:00:00Z` (read as 10 March, not 3 October).
- `windchillReleases` with columns `['Name','Created Date','Last Modified']` → `dateColumn: 'Created Date'`, months `['2025-05']` (the Last Modified month 2026-10 is ignored).
- A UTF-16LE (with BOM) tab export decoded the way `File.text()` decodes (UTF-8) → columns `"��N\0a\0m\0e\0"…`, no date / location column, 0 releases, **no error**.
- Columns without "Name": `['Number','Title','Modified']` → `nameColumn: 'Number'` (first column), 0 releases, every row "unmatched".
- `windchillSupported(rows without a date column)` → `[]` (0 in Pulse Check / Monthly pack); `completedCount({releases:[], noData:'not fetched yet'})` → `0`.

## Re-checked entries of KNOWN-ISSUES / CODE-REVIEW-BACKLOG
- KB-28 (Windchill release counted only in its newest document's month): **fixed** — `windchillReleases.ts:195` collects every month; `releasesInMonth` (:212) uses `months`.
- KB-92 (custom streams empty after repository change): the read-failure part is **fixed** (`customStreams.ts:113-118` throws before clearing the cache), but the cache itself is not keyed by repository — see DEF-S17-09.
- KB-161 (custom name taking a built-in connection): **fixed** — `customStreams.ts:58-64,85-88`.
- KB-162 (custom stream named "constructor"): **fixed** — `customStreams.ts:39,75,82`.
- KB-160 (my naming patterns changing shared counts): **fixed in this slice** — `releaseOverview.ts:200` uses `streamPatterns` (shared), `myStreamPatterns` only for the person's own table (`releaseSource.ts:41`).
- OI-20 (removal marker for deleted Windchill exports): **still open** — `useWindchill.ts:39,89,116` push to Git on every import / fetch / setup change with no removal check.
- OI-17 (a) custom "Like IOCC" stream has no entered counts: **still open** — `releaseSource.ts:78` `countStreams = ['CP','DP','IOCC']`, `releaseOverview.ts:180`.
- CODE-REVIEW-BACKLOG.md: no entry names a file of this slice (grep for windchill / stream / release count found none).

## 2. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| DEF-S17-01 | Bug | High | src/releaseOverview.ts:181-189; src/components/ReleaseQuadrants.tsx:25,31,37,42 | A CP / DP / IOCC month with **no data and no entered count reads 0**, not the placeholder "—" QV-58 requires. The 0 goes into the Releases summary line ("CP [0] : —"), the quadrant figure, the "All streams" total, and (through `completedCount`) into the Monthly pack, the Dashboard and the Year chart. Theme 7: this is where the S10 finding at `dashboardSources.ts:313-325` comes from. | `completedCount = (stream) => stream.noData && stream.entered?.completed != null ? stream.entered.completed : stream.releases.length` → with `noData:'not fetched yet'` and no entry it returns `releases.length` = 0 (run: `completedCount({releases:[],noData:'not fetched yet'})` → `0`). `supportedCount` likewise returns `stream.supported` (undefined, so the quadrant shows `documents` = 0). Sequence: open Pulse Check before the DP view is fetched → "DP [0]", and the total counts DP as 0. QV-58: "with none, a placeholder (—) and the reason are shown". | Let `completedCount` / `supportedCount` return `undefined` when `noData` holds and nothing was entered. Render "—" with the reason, and leave the stream out of the totals, marked "incomplete". The quadrant's warning text (:38) already exists; reuse it for the summary line and the totals. | High |
| DEF-S17-02 | Bug | High | src/releaseOverview.ts:177-185,200,221-231 | For **Content, Tool Validations and every custom Azure stream**, "not fetched" gets no `noData` flag at all. An unfetched stream counts as 0 releases / 0 documents everywhere. `StreamCounts` carries only `notSetUp`, so the Dashboard cannot tell "not fetched" from "0". | `:180 if (!countStreams.includes(stream.name)) return stream` skips the not-fetched check. `streamOf` (:40) returns `fetchedAt: source?.fetchedAt ?? ''` with `releases: []`. `streamCounts` (:225) gives `releases: found ? completedCount(found) : 0` and (:231) `notSetUp: Boolean(stream.notSetUp)` only. Sequence: a Content connection is mapped but not yet fetched → Dashboard "Releases per stream" shows Content 0 for every month. | Compute a `noData` / `notLoaded` flag for every stream (`!fetchedAt`), carry it in `StreamCounts`, and show "not loaded" instead of 0. QV-64 says counts are "never entered or guessed", so showing 0 for missing data is a guess. | High |
| DEF-S17-03 | Bug | High | src/windchillReleases.ts:226; consumers src/pages/PulseCheckPage.tsx:93, src/packInputs.ts:29, src/cumulativeReleases.ts:26 | A Windchill stream whose **export is not imported / not loaded, or has no date column**, counts **0 supported (and, in the Monthly pack and Year chart, 0 completed) releases** with no marker. The Release page instead shows "—, No date column in the export" (`WindchillViews.tsx:94`). This is a page and a shared figure disagreeing about the same thing (§12 "the same on every page"; QV-64 "an export without a date column shows — with the reason"). | `windchillSupported = (...) => releasesInMonth(cachedWindchillReleases(...).releases, month)…`: with no date column `months` is empty, so it returns `[]` (run: `windchillSupported([{Name:'A 1.0 SRS'}],['Name'],'2026-10')` → `[]`). The consumers use `source && view ? windchillSupported(...) : []`, so a missing export is also `[]`. `cumulativeReleases.ts:31` then counts `line.releases.length` as **completed**. | Return a status with the lines (`{ releases, missing?: 'not imported' \| 'no date column' }`) and render "—" with the reason in Pulse Check, the Monthly pack and the Year chart. Re-use the "—" logic of `WindchillViews.tsx:93-94`. | High |
| DEF-S17-04 | Bug | High | src/windchillReleases.ts:120,170,183 | **Silent date-column fallback.** The date that places a Windchill release in a month is the **first column in file order** whose name contains "modified", "released" or "date". A "Created Date" (or "Date Created", "Due Date") column left of "Last Modified" wins, so every release is counted in its creation month. No warning is shown, and the column can't be chosen (unlike the name and Location columns). | `const dateColumn = (columns) => columns.find((column) => /last modified\|modified\|released\|date/i.test(column))`: the alternation does not give "last modified" any priority, because `find` walks the columns. Run: columns `['Name','Created Date','Last Modified']` → `dateColumn: 'Created Date'`, months `['2025-05']` instead of `2026-10`. | Prefer "Last Modified" exactly, then "Modified", then "Released", then any "date", by priority rather than file order. Add a "Date column" select next to Read from (WindchillReleasesPanel:106-108), persisted with the export's setup, and used the same way by Pulse Check. | High |
| DEF-S17-05 | Bug | High | src/windchillReleases.ts:153-154 | **Slashed dates default to month/day/year.** "03/10/2026" is read as **10 March**, not 3 October. Exports from day-first locales put every document with day ≤ 12 in the wrong month, silently. The dotted form is day-first (:151-152), so the two separators disagree. The assumption is only in a code comment, not in the README or CON-73. | `const [month, day] = a > 12 ? [b, a] : [a, b]` (run: `parseExportDate('03/10/2026')` → `2026-03-10`). Sequence: Windchill set to en-GB / de exports "03/10/2026 09:15" → S&S IT release counted in March. | Detect the order per export: if any value has its first part above 12, the export is day-first; if any has its second part above 12, it is month-first. When it can't be decided, show a warning and a choice, rather than assuming month-first per cell. Document the rule in CON-73 / README. | Medium (depends on the locale the team's Windchill exports in) |
| DEF-S17-06 | Bug | Medium | src/components/WindchillViews.tsx:28,83,127; src/windchillExport.ts:33-37 | **Encoding default is UTF-8 only, with no check.** A UTF-16 ("Unicode text") export is decoded into garbage with NULs, parses "successfully" and shows 0 releases and no date column, with no error. Windows-1252 accents become U+FFFD. Every such import is also pushed to shared Git (DEF-S17-07). | `file.text()` always decodes UTF-8. `parseWindchillExport` only strips a UTF-8 BOM (`/^﻿/`). Run: a UTF-16LE tab export → columns `"��N\0a\0m\0e\0"…`, `dateColumn undefined`, 0 releases, no throw. | Read the file as bytes. Detect the UTF-16 LE/BE BOMs (and NULs) and decode with `TextDecoder('utf-16le')`; fall back to windows-1252 when UTF-8 decoding produces U+FFFD. Refuse a header containing `\0`. | High |
| DEF-S17-07 | Weak Design | Medium | src/useWindchill.ts:39,89,116; src/useGitStorage.ts:1226-1240 | **Shared by default, no confirmation, no right checked in the writer** (themes 1, 2, 12). With Git storage connected, every Windchill import, fetch, "Import next page" and **Logic / Project-level change** is written at once to shared `windchill-data/<id>.json`. That includes the results of a person's own browser-only Windchill searches. `pushWindchill` checks only config / token / sample, not `windchill.import`, not View as, not read-only. On a stream's page, ↻ / Upload latest export / the Logic select are not gated by `windchill.import` (App gates only the new-import form, App.tsx:977). | `if (git.connected) void git.pushWindchill(view, source)` (three places). `pushWindchill`: `if (!config \|\| !token \|\| isSample) return` and then `writeTextFile(...)`. `WindchillReleasesPanel.tsx:104` `onChange={(event) => onSetup({ logic: … })}` → `setSetup` → push: one select change rewrites the shared setup. | Put the right and View-as check inside `pushWindchill` / `importExport` / `setSetup`. Make sharing of a personal search's results opt-in. Make a Logic change a draft with Save (and the §4 confirmation), as other shared writes are. | Medium (that the pulled view setup changes how others read it: not verified in pullWindchill) |
| DEF-S17-08 | Bug | Medium | src/useWindchillReading.ts:10-13; src/components/WindchillReleasesPanel.tsx:106-108; src/windchillReleases.ts:226 | **Read from / Name column / Location column default to Automatic and are never saved.** A choice made to fix a wrong reading resets on every visit. Pulse Check, the Monthly pack and the Year chart always use Automatic, so the page's "Supported" tile (labelled "as Pulse Check counts it") can differ from Pulse Check's figure. Theme 11. | `useState<ReleaseSource \| 'auto'>('auto')`, `useState('')` ×2, local only. `windchillSupported(..., windchillOptionsForView(view))` passes no `source/nameColumn/locationColumn`. `WindchillViews.tsx:97` hint: "Each … as Pulse Check counts it". | Save the reading with the export's setup (like `logic` / `projectLevel`, CON-87) and pass it to `windchillSupported`. | High |
| DEF-S17-09 | Weak Design | Medium | src/customStreams.ts:107-109; src/useCustomStreams.ts:15,21 | **Custom-streams cache not keyed by repository** (theme 6). The custom streams of the last repository are applied at start "before any render". After a token / repository change, the other repository's streams are in the menu, Pulse Check and the Dashboard until the read finishes. If the new repository's read fails, they stay (KB-92's keep-on-failure rule makes this persist). | `customStreamsCacheKey = 'demand-planning-custom-streams-v1'` (one key). `if (typeof localStorage !== 'undefined') setCustomStreams(customStreamDefs(cached()))`. State starts `{ scope: '', entries: cached(), … }`. Contrast `streamsUpdate.ts:12`, which keys by `repository`. | Store the cache per `git.accessScope` (as `streamsUpdate.ts` does) and apply only the entry of the current scope. | High |
| DEF-S17-10 | Bug | Medium | src/components/ReleaseFeatureEditor.tsx:23-26,31 | **Create Feature's parent Epic falls back to the lowest-ID Epic on the board** when no Epic title names the stream. For a custom stream, Windchill stream or renamed Epic, the Feature is pre-set to be created under an unrelated Epic (theme 7, worst form: a default that decides a write location). §12: with several sensible values nothing should be pre-selected. | `const epic = epics.find(title === key) ?? epics.find(word.test(...)) ?? epics[0]` with `epics` sorted by id; `mode: { parent: epic! }`. Sequence: custom stream "Labeling", no Epic titled with it → parent = oldest Epic. Whether FeatureEditor lets the person change the parent: not verified. | Without a name match, use the stream's mapped bulk Epic (`useBulkEpic`) or leave the parent unchosen and require a pick. | Medium |
| DEF-S17-11 | Weak Design | Medium | src/releaseSource.ts:66; src/releaseOverview.ts:110-112 | **Tool Validations "Completed" defaults to System.ChangedDate.** Any edit to a tool's work item (a comment, a field change) makes it a Completed validation in that month. It is documented (TVL-20 notes "Changed Date moves on any edit"), but the default produces counts that move whenever someone edits the item. | `export const defaultCompletionField = 'System.ChangedDate'`. | Default to no completion field ("Completed not counted until a field is chosen", shown as —), or to a real closed / approval date when the query has one. | High |
| DEF-S17-12 | Weak Design | Medium | src/releaseSource.ts:157-162,239-241 | **Approval-date fallbacks.** (a) With no configured field, the approval date is the first field (object-key order) whose name matches `approv…date`, so a "Reviewer Approval Date" can win over "Author Approval Date". (b) Without any approval date the month is the **Changed Date**, so an approved document edited later moves its release into a later month. QV-18 asks the view to say how many items use Changed Date; the release counts (Pulse Check, `monthReleaseCount`) give no such signal. | `Object.keys(fields).filter((key) => /approv\w*\.?\s*_?date\|date\w*approv/i.test(...))`; `viewMonthOf = approvalMonthOf(item.approvalDate ?? approvalDateFrom(...) ?? item.changedDate)`. | Default `approvalDateField` to the Author Approval Date reference name and warn when another field is guessed. Count releases dated only by Changed Date separately in "What was counted". | Medium |
| DEF-S17-13 | Bug | Medium | src/windchillReleases.ts:117-119 | **Silent name-column fallback to the first column.** An export without a "Name"-like column reads document names from `columns[0]` (often "Number"): 0 releases, and every row is listed as "without a release number". No message names the column that was guessed. | `?? columns[0] ?? ''`. Run: `['Number','Title','Modified']` → `nameColumn: 'Number'`, 0 releases. | Also try "Title", and show "Name column guessed: …" as a warning when the exact match fails. | High |
| DEF-S17-14 | Improvement | Low | src/releaseSource.ts:441; src/components/ReleaseView.tsx:38,51; src/streams.ts:27 | **Threshold default 80 is written three times** (theme 5). `defaultMatchThreshold` exists, but `attachFeatures` and both ReleaseView signatures hard-code `80`. The "Closest" pill cut-off `50` (ReleaseView:95) is another unnamed constant. | `const threshold = options.threshold ?? 80`; `threshold = 80` (two places). | Import `defaultMatchThreshold` everywhere; name the 50 cut-off. | High |
| DEF-S17-15 | Weak Design | Low | src/components/ReleaseView.tsx:90-94 | **§10 column order broken on IOCC**: "Release Classification (detected)" sits between Release (#3) and Approved (#4). §10 puts stream columns (6…) after Documents. | `...(titled ? [] : [release]), ...(typed ? [{ id: 'class', … }] : []), { id: 'approved' … }, { id: 'documents' … }, ...(grouped ? [type] : [])`. | Move `class` after Documents, next to Type of Release, or record a §10 exception. | High |
| DEF-S17-16 | Improvement | Low | src/releaseSource.ts:452; src/components/ReleaseView.tsx:113 | **Default sort of the Azure Releases table is name A–Z**, not newest first. The table has an Approved date column, and §12 says "newest first for dated lists". No `sort` is passed to DataTable, so the default sort is not shown in the header. The Windchill table sorts latest-first and shows it (WindchillReleasesPanel:49). | `.sort((a, b) => a.name.localeCompare(b.name) \|\| …)`; `<DataTable … rows={register}>` with no `sort`. | Sort by Approved descending and pass it as the shown sort, as the Windchill table does. | Medium |
| DEF-S17-17 | Weak Design | Low | src/releaseSource.ts:462; src/components/ReleaseCounts.tsx:29 | **Audit entries hard-code `actor: 'u-owner'`** (theme 3) for Tool Validations settings and entered release counts. | `actor: 'u-owner'` in both. | Use the acting viewer's id / work email. | High |
| DEF-S17-18 | Weak Design | Low | src/components/ReleaseCounts.tsx:23-31,42-44 | **Entered-counts writer checks nothing** (theme 1). `save` calls `store.update` with no `canManage` / View as check; only the buttons are hidden. "Remove for {month}" writes at once with no confirmation (§4). | `const save = (next) => store.update(...)`; `{canManage && <div …>`. | Check the right inside `save`; confirm Remove. | High |
| DEF-S17-19 | Weak Design | Low | src/components/WindchillViews.tsx:85 | **"Remove this export…" uses `window.confirm`** (theme 12), not the app's Modal pop-up of §4. | `if (window.confirm(\`Remove the Windchill export …\`)) windchill.removeView(view.id)`. | Use the `Modal` confirmation as DeleteWindchillExport does. | High |
| DEF-S17-20 | Improvement | Low | src/windchillExport.ts:28-31 | **Delimiter default**: the most frequent of `,` `;` tab outside quotes in the first 20 lines; ties (including a one-column file) go to comma. Documented in README:703 / CON-33 and acceptable. Note: a quoted cell spanning lines breaks the sample's quote removal (`/"[^"]*"/` per joined lines works only within the sample). | `[',', ';', '\t'].map(...).sort((a, b) => b.count - a.count)[0]`. | None needed beyond a test with multi-line quoted cells. | Medium |
| DEF-S17-21 | Improvement | Low | src/components/CustomStreamsPanel.tsx:17,92 | **New custom stream default**: source Azure, rule "Like Content" (`title`), fuzzy off. Switching Source to Windchill and back resets the rule to "Like DP" with fuzzy **on** (`ruleOptions[0]`), so the form's start state and its reset state differ. Harmless but inconsistent. | `blank = { source: 'azure', rule: 'title', fuzzy: false }`; on source change `first = ruleOptions.find((rule) => rule.source === source)` → `dp`, `fuzzy: true`. | Use one default rule per source (e.g. `title` for Azure) in both places. | High |

## 3. Counts
- By severity: Critical 0 · High 5 · Medium 8 · Low 8 (total 21)
- By category: Bug 10 · Weak Design 8 · Improvement 3 · Open Item 0 · Future Item 0

## 4. Defaults register (80 defaults)

| Default | Value | Location | Documented as | Verdict |
|---|---|---|---|---|
| Built-in streams (order) | DP, CP, IOCC, Content, Tool Validations (azure); S&S IT, ECP (windchill) | streams.ts:17-26 | STR-01, CON-83, README | OK |
| Streams "on" | all built-in always listed; no on/off; custom appended | streams.ts:38 | STR-02 | OK |
| Fuzzy per built-in stream | DP, CP, IOCC on; Content, Tool, S&S IT, ECP off | streams.ts:18-25 | README / QV rows | OK |
| ECP alias | `QRE` | streams.ts:25 | CON-83 | OK |
| Release rule per stream | dp, cp, iocc, title, tool, path, path+project | streams.ts:18-25 | streams comment, STR-03 | OK |
| Match threshold | 80 % | streams.ts:27; releaseSource.ts:441; ReleaseView.tsx:38,51 | README, QV rows (80) | Duplicated (DEF-S17-14) |
| Closest-match pill cut-off | 50 % | ReleaseView.tsx:95; releaseSource.ts:376 | not documented | Unnamed constant |
| Custom streams list at start | cached list from localStorage (global key) | useCustomStreams.ts:15 | STR-01 | Unsafe across repos (DEF-S17-09) |
| Max custom streams / aliases / epics | 30 / 5 / 100 | customStreams.ts:12-14 | STR-01 (aliases 5, epics 100) | OK |
| New custom stream | source azure, rule title, fuzzy off, no aliases/epics | CustomStreamsPanel.tsx:17 | STR-01 | Inconsistent reset (DEF-S17-21) |
| Custom stream Epics empty | whole board | customStreams.ts:101; CustomStreamsPanel.tsx:84 | STR-01 | OK |
| Custom stream fuzzy for windchill | forced false | customStreams.ts:102 | STR-01 | OK |
| Data sets | Pedestal, DHFI with preset ids | streams.ts:186-189 | DP data sets | OK |
| Tool Validations documents query | Automatic (name → columns), `@none` = one query | streams.ts:155-166 | TVL-19, TVL-33 | OK |
| Tool category guess on Add query | Tool List unless name/columns say documents | streams.ts:134-138 | TVL-33 | OK |
| Shared connection before local | shared first | streams.ts:93 | comment | OK |
| CP tree connection | WorkItemLinks query, else first | streams.ts:90 | comment | OK |
| Windchill project level | 2 (2nd folder); invalid → 2 | streams.ts:205; windchillReleases.ts:101; useWindchill.ts:98,112; WindchillViews.tsx:139 | CON-83, CON-87 | OK |
| Export logic unset | ECP if named ECP/QRE, else standard | streams.ts:203 | CON-87 | OK |
| Import form logic | ECP when opened from a project stream, else Standard | WindchillViews.tsx:138 | STR-03, CON-87 | OK |
| Import name | stream name, else file name, else "Windchill export" | useWindchill.ts:96; WindchillViews.tsx:137 | CON-85, README | OK |
| Streams-loaded record | per repository, '' when none → pop-up shows | streamsUpdate.ts:12,43-46 | GIT-29…31 | OK |
| Streams pop-up suppressed | View as, sample, no Git, not ready, saving | streamsUpdate.ts:44 | GIT-31 | OK |
| "Continue without loading" | only during an outage | streamsUpdate.ts:51-52; StreamsUpdatePrompt.tsx:32 | GIT-32 | OK |
| Release source settings | `{}` | releaseSource.ts:28 | QV rows | OK |
| Approval date field | none → first `approv…date` field | releaseSource.ts:159 | QV-16 | Guess (DEF-S17-12) |
| Month without approval date | Changed Date | releaseSource.ts:240 | QV-16, QV-18 | Silent in counts (DEF-S17-12) |
| Business time zone for months | UTC | releaseSource.ts:248 | NAV-51 | OK |
| Tool completion field | System.ChangedDate | releaseSource.ts:66 | TVL-20 | Weak (DEF-S17-11) |
| Entered-count streams | CP, DP, IOCC | releaseSource.ts:78 | QV-58; OI-17 | OK (OI-17 open) |
| Entered count range | 0–10,000, 240 months per stream | releaseSource.ts:81,87 | QV-58 | OK |
| Epic-match streams | DP, CP, IOCC, Content (30 entries, 100 ids) | releaseSource.ts:97-107 | QV-57 | OK |
| Default release query | `State = 'Approved'` in project | releaseSource.ts:167 | not in README | OK |
| Max WIQL length | 50,000 | releaseSource.ts:127 | PGB-29 | OK |
| Link / item limit | 20,000 | releaseSource.ts:166,169 | comment | OK |
| Batch size | 200 | releaseSource.ts:205 | comment | OK |
| Ancestor depth | 10 | releaseSource.ts:220 | comment | OK |
| Proxy team | project when unset | releaseSource.ts:173 | comment | OK |
| Release rule unset | `path` | releasePath.ts:94; releaseOverview.ts:32 | comment | OK |
| IOCC anchor | `iocc` segment | releasePath.ts:58 | QV-37 | OK |
| Naming patterns | stream's shared; mine only on own table | releaseSource.ts:41-48 | QV-55, QV-60 | OK |
| Register sort | name A–Z, release desc | releaseSource.ts:452 | not in §12 | Not newest first (DEF-S17-16) |
| Fuzzy weighting | name 60 / version 40; same major.minor 0.25, major 0.1 | releaseSource.ts:373-380 | ReleaseView info text | OK |
| Stream with no data (CP/DP/IOCC) | entered count, else **0** | releaseOverview.ts:188-189 | QV-58 says "—" | Wrong (DEF-S17-01) |
| Stream not fetched (others) | 0, no flag | releaseOverview.ts:180,200 | QV-64 | Wrong (DEF-S17-02) |
| Stream not set up | `notSetUp`, 0 | releaseOverview.ts:200 | OV-10 | Partially OK (quadrant says so; totals 0) |
| Dashboard month missing | 0 | releaseOverview.ts:225 | MYD-17 | Wrong (DEF-S17-02) |
| Tool master list in toolStream | this app's | releaseOverview.ts:140 | TVL-36 | OK |
| Release page period | Selected month | WindchillViews.tsx:51 | QV-71, §12 | OK |
| Release page month | top-bar month | ReleasePage.tsx:14-16 | §12, NAV-11 | OK |
| Releases \| Source data tab | Releases first (ResultTabs main) | ReleaseView.tsx:44; WindchillViews.tsx:113 | §10 (3), QV-47 | OK |
| Count tiles | ≤3; Completed / Supported only when passed | ReleasePage.tsx:55-59 | §10 (2) | OK |
| Windchill counts without date column | "—" on page | WindchillViews.tsx:94 | QV-64 | OK on page; 0 elsewhere (DEF-S17-03) |
| Windchill line, export missing / no date | `[]` = 0 | windchillReleases.ts:226 (+ consumers) | QV-64 | Wrong (DEF-S17-03) |
| IOCC grouping | Type of Release | ReleaseView.tsx:55 | QV-37 (PO named it) | OK per §12 |
| Bulk Epic | none built in → Create Features disabled | ReleaseView.tsx:77 | QV-59 | OK (safe) |
| Bulk selection | nothing ticked | ReleaseView.tsx:79 | §12 | OK |
| Create Feature parent Epic | name match, else **lowest-ID Epic** | ReleaseFeatureEditor.tsx:26 | not documented | Unsafe (DEF-S17-10) |
| Entered-counts admin stream | own stream, else CP | ReleaseCounts.tsx:16 | SET-34 | OK |
| Entered-counts admin month | header month | ReleaseCounts.tsx:17 | QV-58 | OK |
| Windchill settings | host '', `/Windchill/servlet/odata`, login sso | windchill.ts:6 | README | OK |
| Invalid stored host / path | '' / default path, silently | windchill.ts:29-30 | — | OK (fails closed) |
| Windchill view `showInMenu` | true | windchillViews.ts:105; useWindchill.ts:98 | — | OK |
| Windchill fetch limits | 100 pages, 20,000 rows | windchillBrowser.ts:44-47; windchillBridge.ts:18-21 | comment | OK |
| Bridge timeouts | 15 s (bookmark), 10 min (app) | windchillBridge.ts:14; useWindchill.ts:147 | comment | OK |
| CSV delimiter | most frequent of `,` `;` tab; tie → comma | windchillExport.ts:28-31 | README:703, CON-33 | OK (DEF-S17-20 note) |
| CSV encoding | UTF-8 only (`File.text()`) | WindchillViews.tsx:83,127 | not documented | Wrong for UTF-16 (DEF-S17-06) |
| Header row | first row as wide as most rows | windchillExport.ts:39-42 | README:703 | OK |
| Empty / duplicate header | "Column n" / "Name (2)" | windchillExport.ts:46-48 | QEM-02 style | OK |
| Export row cap | 20,000 | windchillExport.ts:52 | comment | OK |
| Read from | Automatic (Location if found) | useWindchillReading.ts:10 | CON-72 | Not saved (DEF-S17-08) |
| Location column | "Location", else first location/folder/path | windchillReleases.ts:62-64 | CON-72 | OK |
| Name column | "Name", else first "name" col, else **first column** | windchillReleases.ts:117-119 | CON-71 | Silent (DEF-S17-13) |
| Date column | first column with modified/released/date in **file order** | windchillReleases.ts:120 | CON-73 ("date column") | Wrong pick (DEF-S17-04) |
| Slashed dates | month/day when ambiguous | windchillReleases.ts:153-154 | not documented | Risky (DEF-S17-05) |
| Windchill release sort | latest date desc, undated last | windchillReleases.ts:201; WindchillReleasesPanel.tsx:49 | CON-73, §12 | OK |
| Windchill share to Git | automatic on every import / fetch / setup change | useWindchill.ts:39,89,116 | README ("also saved to Git") | Shared by default (DEF-S17-07) |
| Snapshot retention | latest per view only; newer wins | windchillSnapshots.ts:27-38 | comment | OK (history in Git) |
| Git push skip | unchanged digest | useGitStorage.ts:1234 | comment | OK |
| Delete export | Git first, then local | DeleteWindchillExport.tsx:24-29 | CON-118 | OK |
| Locations table limit | 500 rows drawn; unmatched list 200 | WindchillReleasesPanel.tsx:117-118 | comment | OK |
