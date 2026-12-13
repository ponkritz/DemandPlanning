# S11 — Insights, backlog health, KPI tracker, pulse check — Design Defaults review

Reviewer role: **Design Defaults**. Slice S11, 20 files. Read-only review; no file under `/home/user/Test` was
changed. Everything below rests on reading the code (no browser run).

## 1. Files read

| File | Coverage |
| --- | --- |
| `/home/user/Test/src/insights.ts` | read in full (164 lines) |
| `/home/user/Test/src/azureInsights.ts` | read in full (192 lines) |
| `/home/user/Test/src/builtinInsights.ts` | read in full (62 lines) |
| `/home/user/Test/src/components/BuiltinInsights.tsx` | read in full (106 lines) |
| `/home/user/Test/src/insightFilters.ts` | read in full (212 lines) |
| `/home/user/Test/src/insightThresholds.ts` | read in full (48 lines) |
| `/home/user/Test/src/components/InsightThresholdsPanel.tsx` | read in full (45 lines) |
| `/home/user/Test/src/onDemandInsights.ts` | read in full (524 lines) |
| `/home/user/Test/src/pages/OnDemandInsights.tsx` | read in full (461 lines) |
| `/home/user/Test/src/backlogHealth.ts` | read in full (140 lines) |
| `/home/user/Test/src/pages/BacklogHealthPage.tsx` | read in full (131 lines) |
| `/home/user/Test/src/backlogView.ts` | read in full (45 lines) |
| `/home/user/Test/src/backlogViews.ts` | read in full (48 lines) |
| `/home/user/Test/src/components/BacklogTable.tsx` | read in full (121 lines) |
| `/home/user/Test/src/kpiTracker.ts` | read in full (79 lines) |
| `/home/user/Test/src/pages/KpiTrackerPage.tsx` | read in full (97 lines) |
| `/home/user/Test/src/pulseCheck.ts` | read in full (84 lines) |
| `/home/user/Test/src/pulsePeriods.ts` | read in full (74 lines) |
| `/home/user/Test/src/pulseStreams.ts` | read in full (54 lines) |
| `/home/user/Test/src/pages/PulseCheckPage.tsx` | read in full (249 lines) |

Read for evidence (not part of the slice, quoted where a finding needs them): `src/releaseSource.ts`
(`approvalMonthOf`), `src/businessTime.ts`, `src/myWork.ts` (`isPastSprint`, `isPending`), `src/dashboard.ts`
(`monthStatus`, `defaultBands`, `concentrationTop` use), `src/capacity.ts` (who becomes a person-month row),
`src/closedHistory.ts`, `src/cumulativeReleases.ts`, `src/onDemand.ts`, `src/components/DataTable.tsx`,
`docs/REQUIREMENTS-SPECIFICATION.md` (CAP-47, CON-40, CON-48, CON-49, KPT-01…05, QV-32, QV-50, QV-66…69, FET-24),
`docs/UI-STANDARDS.md` §9, `docs/KNOWN-ISSUES.md`, `docs/CODE-REVIEW-BACKLOG.md`, `docs/DFMEA.md` (DF-79),
`docs/SECURITY-ASSESSMENT.md` (SM-55), previous review reports under `docs/reviews/`.

## 2. Defaults register

`location | what it sets | default value | documented value | verdict`

### 2.1 The insight thresholds (`src/insightThresholds.ts:12-18`) — every one, with its comparison

| Location | What it sets | Default value | Documented value | Verdict |
| --- | --- | --- | --- | --- |
| insightThresholds.ts:13 / insights.ts:38 | Forecast "on track" band | `forecastOnTrack: 10` %, applied as `Math.abs(vsPlan)/plan <= 10/100` (**inclusive at 10 %**) | CAP-47 "within ±10 % of the plan" | Matches; comparison right |
| insightThresholds.ts:13 / insights.ts:55 | "Reliable" plan accuracy | `accuracyReliable: 15` %, `error <= 15` (**inclusive**) | CAP-47 "error ≤ 15 %" | Matches |
| insightThresholds.ts:13 / insights.ts:55 | Under-records / over-runs bias | `accuracyBias: 20` %, `bias <= -20` / `bias >= 20` (**inclusive both sides**) | CAP-47 "bias of ±20 %" | Matches |
| insightThresholds.ts:14 / insights.ts:74 | Momentum window length | `momentumMonths: 3` (elapsed months per window) | CAP-47 "windows of 3 months" | Matches |
| insightThresholds.ts:14 / insights.ts:90 | Rising / falling change | `momentumChange: 20` %, `change >= 20` / `<= -20` (**inclusive**) | CAP-47 "±20 %" | Matches |
| insightThresholds.ts:14 / insights.ts:90 | Momentum minimum hours | `momentumMinHours: 8` h, `|recentAvg − earlierAvg| >= 8` (**inclusive**) | CAP-47 "at least 8 hours" | Matches |
| insightThresholds.ts:15 / insights.ts:115 | Single point of failure | `resilienceSinglePoint: 80` %, `topShare >= 80` (**inclusive**) | CAP-47 "rests on one person at 80 %" | Matches |
| insightThresholds.ts:15 / insights.ts:120 | Specialist | `resilienceSpecialist: 90` %, `mainShare >= 90` (**inclusive**) | CAP-47 "a specialist at 90 %" | Matches |
| insightThresholds.ts:16 / insights.ts:137 | Unusual-month change | `unusualChange: 50` %, flagged unless `|change| < 50` (**inclusive at 50**) | CAP-47 "±50 %" | Matches, but see DEF-S11-02 (change is forced to 100 on a zero baseline) |
| insightThresholds.ts:16 / insights.ts:137 | Unusual-month minimum hours | `unusualMinHours: 8` h (**inclusive**) | CAP-47 "at least 8 hours" | Matches |
| insightThresholds.ts:16,31 / insights.ts:132 | Months needed for an unusual month | `unusualMinMonths: 3`, gate `group.rows.length < 3` | CAP-47 / field label "3 elapsed months **of data**" | **Mismatch** — DEF-S11-03 |
| insightThresholds.ts:17 / DashboardPage.tsx:513,752 | Plan-health green band | `healthGreen: 75`, `score >= 75` (**inclusive**) | CAP-47 "green from 75" | Matches |
| insightThresholds.ts:17 / DashboardPage.tsx:514 | Plan-health amber band | `healthAmber: 50`, `score >= 50` (**inclusive**), red below | CAP-47 "amber from 50 (amber below green)" | Matches |
| insightThresholds.ts:17 / DashboardPage.tsx:304 | Persistent overload streak | `persistentMonths: 3` consecutive elapsed months | CAP-47 "3 consecutive elapsed months" | Value matches; the page's ⓘ hard-codes 3 — DEF-S11-07 |
| insightThresholds.ts:17 / dashboard.ts:207 | Concentration top share | `concentrationTop: 20` %, `people.slice(0, ceil(n·20/100))` | CAP-47 "top 20 % of people" | Matches |
| insightThresholds.ts:20-35 | Allowed range of each threshold | 1–100 %, 1–6 months, 1–500 %, 0–1000 h, 2–12 months, 50–100 %, 1–100 / 0–99 points | CAP-47 "each threshold's allowed range" (ranges not enumerated in the requirement) | OK; ranges only in code |
| insightThresholds.ts:44 | A missing / out-of-range / non-numeric stored value | takes the built-in value silently | CAP-47 "out-of-range values take the built-in value" | Matches; no message (DEF-S11-10) |
| insightThresholds.ts:45 | amber ≥ green in a stored file | **both** reset to 75 / 50 | CAP-47 "(amber below green)" — does not say both reset | Silent, wider than documented — DEF-S11-10 |
| insightThresholds.ts:46 | Storing a set equal to the built-ins | stored as `undefined` (nothing kept) | not documented | Weak — DEF-S11-09 |
| insightThresholds.ts:48 / insights.ts:4 | Threshold source when none is set | `defaultInsightThresholds` | CAP-47 "without them the built-in values apply" | Matches |
| InsightThresholdsPanel.tsx:11,33 | Who may change them | `canEdit` from the caller; otherwise read only ("Changed by roles that manage shared settings") | CAP-47 / SM-55 "*Manage shared settings* only, audited" | Correct and safe |
| InsightThresholdsPanel.tsx:38 | **Scope of a threshold change** | **shared** (one shared value for everyone, saved with the capacity settings in Git) — there is no personal threshold | CAP-47: shared in Git, audited | Correct by design, role-gated, with an explicit "Save to Git so everyone gets them"; **not** an accidental shared default |
| InsightThresholdsPanel.tsx:29 | Editor step | 1 for months, 0.5 otherwise | not documented | OK |
| InsightThresholdsPanel.tsx:39 | "Use built-in values" | fills the shown group with `defaultInsightThresholds` | CAP-47 | Matches |
| insights.ts:33,58,71,100,128,160 | `bands` parameter when a caller omits it | `defaultBands` → built-in thresholds and built-in utilization bands | not documented | Latent risk — DEF-S11-13 (all current callers pass `bands`) |

### 2.2 Backlog Health rule limits and defaults

| Location | What it sets | Default value | Documented value | Verdict |
| --- | --- | --- | --- | --- |
| backlogHealth.ts:12 | Work-item types in all three lists | `Feature`, `User Story`, `Task` (Bugs and Epics never listed) | CON-40 "open Features, User Stories and Tasks" | Matches (Bugs deliberately out) |
| backlogHealth.ts:30,32 + myWork.ts:265-269 | "Sprint has ended" | `finishDate < utcToday()` (**strict**, UTC per NAV-51); undated or unknown iteration ⇒ **not** past | CON-40 "Sprint dates read from Azure DevOps" | Right time zone; missing data counts as **passing** (DEF-S11-11) |
| backlogHealth.ts:30 | `date` parameter | `new Date()`, only ever used through `utcToday(date)` | NAV-51 midnight UTC | UTC-correct |
| backlogHealth.ts:36 | DoD rule | `/\bDoD\b/i` anywhere in the Description with HTML stripped | CON-40 "Description does not mention DoD" | Matches text, but "no DoD yet" passes — DEF-S11-12 |
| backlogHealth.ts:37 / BacklogHealthPage.tsx:43 | Features-without-DoD scope | `openOnly = true` | CON-40 "open only by default" | Matches |
| backlogHealth.ts:36,51 | Item without a Description | `description ?? ''` ⇒ no DoD ⇒ **listed as failing** | CON-40 | Safe direction (does not flatter) |
| backlogHealth.ts:30,37,42 | Absence Epic work | always excluded (`absenceEpicId` from capacity settings) | CON-40 "leaving out work under the absence Epic" | Matches |
| backlogHealth.ts:54 | People a row can be filtered by | assignee; for Unassigned, Created By + Updated By | CON-48 | Matches |
| backlogHealth.ts:57,61 | Health CSV | quoted, comma, CRLF, URL always, Description only on request | CON-48, CON-69 | Matches |
| backlogHealth.ts:100-101 | Default columns per tab | sprints/unassigned: id, type, title, areaPath, iterationPath, state, assignedTo, createdBy, changedBy, createdDate, changedDate; dod: id, title, type, state, assignedTo, iterationPath, parent, description | CON-48, CON-49 ("the tab's default … includes Assigned To on every tab") | Matches |
| backlogHealth.ts:105-110 | Stored column list that is not an array | falls back to the tab default | CON-49 | Matches |
| backlogHealth.ts:105-110 | Stored list of only unknown ids / empty list | **`['id']` only** (not the default) | CON-49 "Reset defaults restores the tab's default" | Surprising fallback, own comment disagrees — DEF-S11-14 |
| BacklogHealthPage.tsx:41,42,44,45,46 | Start filters | all three types on, empty search, person '' = Everyone, iteration '' = all, state '' = all | CON-40, CON-48 | "All", no silent exclusion — safe |
| BacklogHealthPage.tsx:40,48 | Column memory | `demand-planning-health-columns:<list>`, this browser, read once at mount | CON-49 "saved per tab in this browser" | Matches |
| BacklogHealthPage.tsx:58,106,108,122 | Sprint list before the iterations are read | `dated = []` ⇒ 0 rows, tile "—", tab "…", empty text names the reason | — | Good handling in the UI; **not** in the export (DEF-S11-05) |
| backlogView.ts:13 | Backlog board columns | order, id, type, title, description, state, storyPoints, actions | BKL (not restated in CAP/CON rows read) | OK |
| BacklogTable.tsx:50,53 | Board level and page size | level `Epic`, `pageSize = 200` rows a page | page size not in the requirements; the footer states it | Visible, undocumented |
| BacklogTable.tsx:42-44 | Column precedence | own (browser) → team default → built-in | BKL-47 | Matches |
| backlogViews.ts:15,18 | Backlog name when no connection names one | `QMS-0025` | README / NAV-53 | Matches |
| backlogViews.ts:33 | Remembered backlog tab | `''` (first) | — | OK |

### 2.3 Pulse Check and the periods

| Location | What it sets | Default value | Documented value | Verdict |
| --- | --- | --- | --- | --- |
| PulseCheckPage.tsx:55 | Opening tab | `releases` (Releases · last month) | — | OK, remembered per browser |
| PulseCheckPage.tsx:59 | DP Supported Releases list | folded (`false`) | QV-32 "folded by default … remembered per viewer" | Matches |
| PulseCheckPage.tsx:63 | **Period** | `{ kind: 'month', key: '' }` → the Month tabs | QV-50 (Month = the monthly tabs as before) | Matches |
| PulseCheckPage.tsx:112-113 + pulsePeriods.ts:28 | Which period is selected | `recentPeriods(kind, last, 8)[0]` = the period holding **the month before the header month**, i.e. **the in-progress period** | QV-50 "the latest eight periods up to the one holding the month before the header month"; "a period still running says how many of its months have passed" | Documented, but a partial period is compared with a complete one — DEF-S11-06 |
| pulsePeriods.ts:28 | Periods offered | `count = 8` | QV-50 "latest eight periods" | Matches |
| pulsePeriods.ts:16-26 | Period boundary | month strings only (`YYYY-MM`), quarters Jan–Mar, halves Jan–Jun, years Jan–Dec; no `Date` arithmetic, so **no local-time boundary** | QV-50 calendar terms | Correct; no browser-locale leak here |
| PulseCheckPage.tsx:127-128, 224 / cumulativeReleases.ts:55 | "Current" month for the cumulative chart and the running note | `utcToday().slice(0,7)` | NAV-51 midnight UTC | **UTC everywhere in this slice** (unlike `format.ts` / `xlsx.ts`) |
| PulseCheckPage.tsx:224,232 | "still running" note | months `<= current` counted as elapsed (the partial month counts as passed) | QV-50 "says how many of its months have passed" | Slightly overstates; Low (DEF-S11-06 evidence) |
| pulseStreams.ts:6,21 / PulseCheckPage.tsx:74-78 | Streams not counted | `{ excluded: [] }` → **every stream counts**; personal choice wins over the team default | QV-66, QV-67 "without a team default every stream counts" | Matches; inclusive default, no silent exclusion |
| pulseStreams.ts:11-21 | Malformed stored choice | `{ excluded: [] }` (count everything), at most 200 names of 120 chars | QV-67 | Matches; safe direction |
| cumulativeReleases.ts:74 (read at PulseCheckPage.tsx:80-81) | Year chart switches | `{ streams: true, all: false, sums: true }` | QV-69 "Per stream (on), All streams (off), Month sum (on)" | Matches |
| pulseCheck.ts:26,36 | "Closed" month of an item | Closed Date; a finished item without one → **Changed Date** (upstream `fillClosedDates` fills State Change Date / history first, at most 200 items a fetch) | FET-24, QV-50 ⓘ "in UTC" | Same rule as `monthlyPack.ts:120`; two copies (DEF-S11-15) |
| pulseCheck.ts:33,36,43 + releaseSource.ts:248 | Time zone a month is read in | `timeZone` undefined ⇒ `businessTimeZone = 'UTC'` | NAV-51 | **Correct (UTC)** |
| pulseCheck.ts:26,40 | Which items count | Features and User Stories only; `Removed` dropped by state name; absence Epic dropped | QV-50, QV-66 | Matches |
| pulseCheck.ts:65 | "In progress" states | `active|in progress|committed|doing` | the panel's ⓘ says the same | Matches |
| pulseCheck.ts:67,80 | Overdue | `targetDate < utcToday()` (strict, UTC) | — | Correct |
| PulseCheckPage.tsx:187 vs :220 | **Scope of "Work closed and opened"** | Month view: the Team/Individual scope **and** the team filter apply; Quarter / Half-year / Year: **no filter at all** (whole team) | QV-50 says nothing; QV-66 only excludes the Streams filter | Inconsistent default scope, not stated in ⓘ — DEF-S11-04 |
| PulseCheckPage.tsx:180 | Team / Individual on "Last month" | `'team'` (shared with the Dashboard) | "Same choice as the Dashboard" | Matches |
| PulseCheckPage.tsx:118 | Reset filters | clears the streams only, not the period | QV-66 "Reset filters counts every stream again" | Matches the requirement; period not resettable — DEF-S11-17 |
| PulseCheckPage.tsx:148 | Ongoing-activities stream filter | `''` = All streams | — | Safe |

### 2.4 Dashboard insights (`src/insights.ts`) — the date field and the data each metric reads

| Location | What it sets | Default value | Documented value | Verdict |
| --- | --- | --- | --- | --- |
| insights.ts:17-25 | Elapsed share of a month | weekdays Mon–Fri, computed with `Date.UTC` only, today included | DashboardPage ⓘ "the month's weekdays already gone (today included)" | Matches; UTC-only arithmetic |
| insights.ts:33-43 | Which month the forecast attributes hours to | the person-month rows of the chosen month (hours come from the **month Task title**, not a date field) | CAP/OVR | Consistent with the Dashboard |
| insights.ts:59,102,131,153 | Months each insight uses | **elapsed only** (`monthStatus`: the current month is `partial`) | DashboardPage ⓘ "Elapsed months only" | Correct — the partial month cannot fake a collapse |
| insights.ts:151-152 | Who counts in the "balance" component | only rows with `capacity > 0 && plan > 0`; people with no plan are **left out** | CAP-47 / ⓘ "share of people planned in the balanced band" | Biases the score **up** — DEF-S11-02 |
| insights.ts:154-155 | "recording" component | planned lines minus blank actuals; a blank actual counts as **failing** | ⓘ | Safe direction |
| insights.ts:156 | "resilience" component | share of streams **not** resting on one person; streams with no hours excluded | ⓘ | OK |
| insights.ts:157-158 | Score when a component has no data | average of the components that have data | ⓘ "the average of the components that have data" | Matches |
| insights.ts:136 | `change` when the typical month is 0 | hard-coded **100** | ⓘ "differ … by {unusualChange}% or more" | Not a measured change — DEF-S11-01 |
| insights.ts:12 | Percentage when the denominator is 0 | `null` | — | Safe |

### 2.5 On-Demand Insights (charts, filter row) and built-in-page insights

| Location | What it sets | Default value | Documented value | Verdict |
| --- | --- | --- | --- | --- |
| onDemandInsights.ts:63-66 | A new insight | type `bar`, `measure: 'count'`, category = first fitting column, no filter, `sort: 'value'` (largest first), line charts `sort: 'label'` | the file's own rule line; OND-11…OND-17 | Matches |
| onDemandInsights.ts:40 | Date grouping of a chart | `month` | CHT-03 | Matches |
| onDemandInsights.ts:351-355 | Categories / series kept | pie 5 + Other; bar/pareto/table **20** categories and **5** series; line all categories, 5 series | the comment at :346 ("a pie: the 5 largest …; bars: 20 and 5 stacks") | Value fine; **never stated in ⓘ unless Top N is set** — DEF-S11-03 |
| onDemandInsights.ts:244,326 | Periods a line chart draws | 600 (4000 for days), then the line silently stops | not documented | DEF-S11-16 |
| onDemandInsights.ts:339 | Total with no measured rows | `0` for count/sum, `null` for average/min/max | — | OK |
| onDemandInsights.ts:261 | Currency shown for a Currency measure | the currency of most matched rows, else the column's, else '' | OND-24 | Matches; rows in other currencies left out and counted in ⓘ |
| onDemandInsights.ts:188-194 | A value that is empty, unknown or not a date | `(none)` bucket; a line chart drops it and counts it as `noDate` | ⓘ line at :507 | Matches, and the ⓘ says so |
| insightFilters.ts:55-56, 85 | Filter-row start | `period: { years: [], quarters: [], months: [] }` = **the current year**, no field filter | OND-53 / DSH-07 "nothing ticked = the current year" | Documented; narrows silently to one year but `scopeText` states it on screen |
| OnDemandInsights.tsx:51 | Which year "the current year" is | `utcToday().slice(0,4)` | NAV-51 | **UTC** — correct |
| insightFilters.ts:99-100 | Filter-row currency when none is picked | currency of most rows → column default → `defaultCurrency` (`EUR`, onDemand.ts:372) | OND-57 | EUR as the last resort is a code-only default |
| insightFilters.ts:103-105 | From above To | **not applied**, error shown | OND-59 "never swapped silently" | Correct and explicit |
| insightFilters.ts:68-77 | Remembered choice read back | at most 60 fields, 200 values of 120 chars, months must match `YYYY-MM`, `|number| <= 1e15` | OND-55 | Safe |
| insightFilters.ts:200, onDemandInsights.ts:200 | A filter whose column is gone | filters **nothing** (every row passes) and is reported | OND-17 | Inclusive, visible |
| onDemand.ts:873 (used at insightFilters.ts:35,46) | Filters in the row | at most 6 | OND-51 | Matches |
| builtinInsights.ts:12-13 | Built-in pages with Insights | `teamcapacity` only | PGB-39 | Matches |
| builtinInsights.ts:19-25 | Who may add built-in-page charts | fail closed: not connected / read-only / sample / roles not loaded / View as ⇒ read only; else Tool Owner or `dashboards.build` | PGB-39, CON-101, CON-107 | Correct, fails closed |
| BuiltinInsights.tsx:33-39 | New built-in insight | **no chart exists by default** (empty dashboard), `blankBlock(…, 'bar')`, at most `maxBlocks = 40` | PGB-39, DSH-08 | Safe: nothing is shown until someone adds it |
| BuiltinInsights.tsx:41-52, 90-92 | Scope of a built-in chart change | **shared** (`dashboards/builtin-teamcapacity.json` in Git) — stated in the pop-up, the panel text and every confirm dialog | PGB-39 "the same for everyone" | Shared by design, role-gated, announced |
| BuiltinInsights.tsx:51,63 | Chart size | viewer's own size, else the owners', else the factory size | CHT-15…CHT-18 | Matches |
| OnDemandInsights.tsx:27,63 | KPI shown as | card (not panel), factory size 3 × 3 | CHT-36, CHT-51 | Matches |

### 2.6 KPI tracker

| Location | What it sets | Default value | Documented value | Verdict |
| --- | --- | --- | --- | --- |
| kpiTracker.ts:8 | Workbook limits kept | 20 sheets, 2 000 rows, 100 columns, 1 000 chars a cell; more is cut and `truncated: true` | KPT-03 names exactly these | Matches, and the page says it was cut |
| kpiTracker.ts:7 | Git file | `kpi-tracker.json` | KPT-03 | Matches |
| kpiTracker.ts:17-27 | Accepted link | https only, no user/password, `/sites/` or `/teams/`, `.xlsx`, no `..` | KPT-02 | Correct, read-only by construction |
| kpiTracker.ts:26 | Link longer than 2 000 chars | silently **truncated** after being validated whole | KPT-02/03 do not mention truncation | DEF-S11-18 |
| kpiTracker.ts:40,59 | Sheet without a name | `'Sheet'` | KPT-04 ("Column N", " (2)" for headers) | OK |
| kpiTracker.ts:66-78 | Header row | first row with text; blanks → `Column N`; repeats → ` (2)` | KPT-04 | Matches |
| kpiTracker.ts:52,55 | Git copy that is not schema 1 / has a bad link | throws a named error / link dropped to `''` | KPT-04 "checked when read" | Matches |
| KpiTrackerPage.tsx:20,67 | Sheet shown | the first (`sheetIndex = 0`), clamped | KPT-01 | OK |
| KpiTrackerPage.tsx:35 | Who replaces the Git copy | `canManage && connected && !readOnly && !isSample` | KPT-03 | Correct, fails closed |
| KpiTrackerPage.tsx:81,85 | Live read | desktop only; the browser shows the Git copy and says so | KPT-02 | Matches; nothing written to SharePoint |
| KpiTrackerPage.tsx:93 | Rows drawn | first 500, with "Showing the first 500 of N … or Export for all" | UI-12 | OK |
| — | **KPI targets, direction of "good", RAG bands** | **none exist in this slice** | KPT-01…05 describe a read-only workbook view only | Nothing to judge — see §4 |

## 3. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| DEF-S11-01 | Bug | Medium | `src/insights.ts:136-138` | When a person's typical (median) month is 0 hours, the "unusual month" change is **hard-coded to 100 %** instead of being measured. The `unusualChange` threshold (range 1–500) therefore behaves as a step at 100: set to any value ≤ 100 (default 50) every zero-baseline month with ≥ `unusualMinHours` hours is flagged as a +100 % spike whatever its size; set above 100 (allowed) **no** zero-baseline month is ever flagged, however extreme. | `const change = typical > 0 ? pct(row.actual - typical, typical) : 100` then `if (change == null \|\| Math.abs(row.actual - typical) < t.unusualMinHours \|\| Math.abs(change) < t.unusualChange) continue`. Trigger: a person with elapsed month Tasks in 2026-08/09 carrying no Completed Work and 40 h in 2026-10 → median 0 → row "spike, typical 0, +100 %"; with `unusualChange = 150` the same 40 h after two empty months is never reported. | Treat a zero baseline explicitly: report it as "from no recorded hours" (no percentage) with its own rule, rather than a synthetic 100 %. | High |
| DEF-S11-02 | Weak Design | Medium | `src/insights.ts:151-152` | The plan-health **balance** component counts only people who already have a plan (`capacity > 0 && plan > 0`); people with no plan at all are left out of the denominator. The default therefore **flatters** the score in exactly the case it should punish: a team where half the people are unplanned can still score 100 on balance. | `const planned = rows.filter((row) => row.capacity > 0 && row.plan > 0)`; `balance = pct(planned.filter(bandOf(...) === 'balanced').length, planned.length)`. The score is then averaged into the Plan health tile and its RAG colour (`DashboardPage.tsx:513,752`). | Either count people with capacity but no plan as not balanced, or show "n of m people have no plan" beside the balance figure so the exclusion is visible. | High |
| DEF-S11-03 | Improvement | Medium | `src/onDemandInsights.ts:351-355, 508-510` | By default a bar / Pareto / pivot chart keeps only the **20 largest categories** and **5 series** and merges everything else (plus "(none)") into "Other" — but the ⓘ "how it counts" only mentions the limit when the owners set a Top N (`&& top`). A chart over 200 suppliers silently shows 20 bars plus one "Other" with no explanation of what went into it; the same for the 5-series cap on stacks and lines. | `return { maxCategories: top ? chosen : 20, maxSeries: 5 }`; `else if ((insight.type === 'bar' \|\| … ) && top) lines.push(…)` — no line when `top` is undefined. | Always state the limit in ⓘ ("The 20 largest categories; the rest, with “(none)”, as “Other”" / "at most 5 series"), as the pie branch already does. | High |
| DEF-S11-04 | Weak Design | Medium | `src/pages/PulseCheckPage.tsx:187` vs `:220` | The same "Work closed and opened" table has **two different default scopes** on one page: the Month view passes an `include` that applies the Team/Individual choice and the team filter, the Quarter / Half-year / Year view passes none, so it counts the **whole team**. Switching Period from Month to Quarter therefore raises the Features/Stories figures with no change of filter and no note; the period view's ⓘ says nothing about scope (it only repeats the Streams caveat). | Month: `workFlow(azure.items, last, settings.absenceEpicId, undefined, (item) => scope ? isMine(item, scope) : !individual && inTeam(...))`. Period: `periodWorkFlow(azure.items, monthsKey.split(','), absenceEpicId)` — `include` left undefined, default `() => true` (`pulseCheck.ts:33`). | Decide one default: either carry the scope/team filter into the period view, or state in the period ⓘ that it counts every person whatever the Dashboard filter says. | High |
| DEF-S11-05 | Bug | Medium | `src/pages/BacklogHealthPage.tsx:58, 100` | **Export all lists** silently exports an empty "In older Sprints" list whenever the Sprint dates are not loaded (no PAT, sample data, or the iterations read failed). The screen handles this honestly (tile "—", tab "…", "Waiting for the Sprint dates"), the CSV does not: it contains the header and the other two lists only, so a reader cannot tell the list was not computed. | `const dated = iterations ?? []` then `sprints: olderSprintItems(azure.items, dated, undefined, absenceEpicId)` → `isPastSprint` finds no iteration → `[]`. `exportAll` joins `healthCsv(rows[entry.key], …)` for all three lists with no state check; reachable with `can('data.export')` while `iterations === null`. | Disable Export all lists (or add a "Sprint dates not available — list not computed" row / refuse) while `iterations === null` or `iterationError` is set. | High |
| DEF-S11-06 | Improvement | Medium | `src/pages/PulseCheckPage.tsx:112-113, 223-232` | The period view defaults to the period holding **last month**, which is normally still running, and puts its **Releases** total and **Change** tile straight against the complete previous period. The default therefore shows a drop that is an artefact of the calendar (a Q4 opened in November compares 2 months with 3). The only warning is a muted sentence **below** the tiles, and the "still running" count itself treats the current, partial month as passed. | `const choices = recentPeriods(period.kind, last)`; `const chosen = choices.find(…) ?? choices[0]`; `const elapsed = months.filter((entry) => entry <= utcToday().slice(0, 7)).length`; `{elapsed < months.length && <p className="muted">{label} is still running: …</p>}`. QV-50 does prescribe this choice of period. | Mark the partial period on the tiles themselves (hint "2 of 3 months" on Releases and Change), or compare like periods (the same number of elapsed months) while it is running. | High |
| DEF-S11-07 | Bug | Medium | `src/pages/DashboardPage.tsx:335` | Re-checked from the earlier reviews (UX-27): the Workload monitor ⓘ still hard-codes "at least 3 consecutive elapsed months" while the calculation uses the configurable `persistentMonths` (2–12). After an admin changes the threshold the explanation of everyone's ⚠ is wrong. (Outside the slice's file list, but it is this slice's threshold.) | `info={\`Persistent overload = above ${bands.overloadedAt}% of capacity in at least 3 consecutive elapsed months …\`}` beside `persistentOverload(rows, months, 'actual', (bands.thresholds ?? defaultInsightThresholds).persistentMonths, bands)` at :304. | `${T(bands).persistentMonths}`; a test that no insight text contains a literal threshold number. | High |
| DEF-S11-08 | Bug | Medium | `src/pages/DashboardPage.tsx:562, 584, 598, 601` | Re-checked (UX-13 / SE-43, both reported as open): four insight explanations are plain double-quoted JSX attributes containing `{T(bands).accuracyReliable}`, `{T(bands).resilienceSinglePoint}`, `{T(bands).resilienceSpecialist}`, `{T(bands).unusualChange}`, `{T(bands).unusualMinHours}`, `{T(bands).unusualMinMonths)`, so the **code is printed literally** and the thresholds that decide Plan accuracy, Resilience and Unusual months are never shown to anyone. Still present at today's HEAD. | e.g. `info="… Reliable at an error of {T(bands).accuracyReliable}% or less; under-records at a bias of −{T(bands).accuracyBias}% or lower …"` (:562); `EmptyState detail="… by {T(bands).unusualChange}% or more — or fewer than {T(bands).unusualMinMonths} elapsed months with data."` (:601). | Template literals, plus the render test the earlier reviews proposed. | High |
| DEF-S11-09 | Weak Design | Low | `src/insightThresholds.ts:46` | A saved set that happens to equal the built-in values is stored as **nothing** (`undefined`). A team that deliberately confirmed 80 / 90 keeps no record of that decision, and if a future release changes a built-in value, everyone's RAG status moves silently with it — the most consequential defaults in the app have no "chosen on purpose" state. | `return thresholdFields.every(({ key }) => result[key] === defaultInsightThresholds[key]) ? undefined : result`. | Keep the stored object once it has been saved (or store a `setBy`/`setAt` marker), so a change of a built-in value never moves a team that already decided. | High |
| DEF-S11-10 | Open Item | Low | `src/insightThresholds.ts:44-45` | Two silent fallbacks on read, with no message anywhere: (a) any out-of-range, blank or non-numeric value takes the built-in one; (b) if `healthAmber >= healthGreen` **both** bands are reset to 75 / 50 — a hand-edited or merge-damaged `kpi`/capacity file can move everyone's plan-health colours back to the built-ins without anyone being told. CAP-47 documents (a) but not the double reset in (b). | `… validThreshold(key, number) ? number : defaultInsightThresholds[key]`; `if (result.healthAmber >= result.healthGreen) { result.healthAmber = default…; result.healthGreen = default… }`. Not verified whether any page shows a notice when a stored threshold was dropped. | Return what was dropped and show it where the capacity settings are shown ("3 insight thresholds in Git were out of range and use the built-in values"). | High |
| DEF-S11-11 | Weak Design | Low | `src/backlogHealth.ts:30,32` + `src/myWork.ts:265-269` | "In older Sprints" counts an item whose iteration has **no finish date, or whose iteration is unknown to the read list, as passing** (not in an ended Sprint). Missing data therefore flatters the list — exactly the direction a hygiene report should avoid — and nothing on the page says how many items were skipped for want of a Sprint date. | `isPastSprint`: `return Boolean(finish && /^\d{4}-\d{2}-\d{2}$/.test(finish) && finish < utcToday(date))`; `olderSprintItems` filters on it with no counter. | Count and show "n items whose Sprint has no finish date are not judged" beside the list. | High |
| DEF-S11-12 | Weak Design | Low | `src/backlogHealth.ts:36` | The DoD rule is "the word DoD appears anywhere in the Description", so a Feature whose Description says "DoD missing", "no DoD yet" or "DoD: TBD" **passes** by default. The rule reads as a check but is a word search; the direction flatters the metric. | `export const hasDoD = (item) => /\bDoD\b/i.test((item.description ?? '').replace(/<[^>]*>/g, ' '))`. CON-40 only promises "does not mention DoD", so code and requirement agree — the default rule itself is weak. | Either keep the word search and name it as such in the page text ("mentions DoD"), or require a pattern such as `DoD:` followed by text. | High |
| DEF-S11-13 | Weak Design | Low | `src/insights.ts:33,58,71,100,128,160` | Every insight function defaults `bands = defaultBands`, which carries **no** `thresholds`, so a caller that forgets the argument silently computes RAG with the built-in thresholds and built-in utilization bands instead of the team's. All six current callers pass `bands` (`DashboardPage.tsx:170,519-524,740-741`), so this is latent only. | `export function resilience(rows: PersonMonth[], bands: Bands = defaultBands)`; `const th = (bands: Bands) => bands.thresholds ?? defaultInsightThresholds`. | Make `bands` a required parameter so a new page cannot quietly use built-in limits. | High |
| DEF-S11-14 | Improvement | Low | `src/backlogHealth.ts:104-110` | A stored column list that is an array but holds no known id (empty list, or ids from a removed build) yields **`['id']`** — a table with the ID column only — although the function's own comment says "anything else falls back to the default" and CON-49 says Reset defaults restores the tab's default. | `if (!Array.isArray(value)) return [...defaultHealthColumns[list]]` … `return picked.includes('id') ? picked : ['id', ...picked]` — with `picked = []` the result is `['id']`. | Fall back to `defaultHealthColumns[list]` when nothing known survives, and fix the comment. | High |
| DEF-S11-15 | Weak Design | Low | `src/pulseCheck.ts:36` and `src/monthlyPack.ts:120` | The default "month an item is treated as closed in" is implemented **twice**, in identical but separate code (Closed Date, else Changed Date for a finished item). CR-PB-08 was precisely a divergence of this rule; today the two agree, so this is a maintenance risk, not a wrong figure. The fallback itself means a later edit of a finished item without a Closed Date moves it into a later month (mitigated upstream by `fillClosedDates`, which fills at most 200 items a fetch — beyond that Pulse Check attributes items by last change with no indication). | `pulseCheck.ts:36`: `item.closedDate ? approvalMonthOf(item.closedDate, timeZone) : finished.has(item.state.trim().toLowerCase()) ? approvalMonthOf(item.changedDate, timeZone) : undefined`; `monthlyPack.ts:120` `closedMonthOf` is the same expression. FET-24 sets the 200-item limit. | Export one `closedMonthOf` and use it in both places; say in the ⓘ when the month came from the last change. | High (duplication) / Medium (the 200-item effect, not reproduced here) |
| DEF-S11-16 | Improvement | Low | `src/onDemandInsights.ts:244, 326` | A line chart silently stops drawing after 600 periods (4 000 for days) — the axis ends early with no note, so a long data set looks as if it had no later rows. | `const maxPeriods = (grain: DateGroup) => grain === 'day' ? 4000 : 600`; `for (… period.key <= last && periods.length < maxPeriods(grain) …)`. | Say it in ⓘ when the cap bites ("only the first 600 months are drawn"). | High |
| DEF-S11-17 | Improvement | Low | `src/pages/PulseCheckPage.tsx:112-118, 63` | Two small fallbacks around the remembered period: a saved period key older than the latest eight silently becomes the newest period (`?? choices[0]`) with no word that the saved choice was dropped, and **Reset filters** is disabled unless a stream is excluded, so it cannot bring the page back to its default Month view. | `const chosen = choices.find((entry) => entry.key === period.key) ?? choices[0]`; `<button … disabled={!excluded.length} onClick={() => saveChoice({ excluded: [] })}>Reset filters`. | Let Reset filters also return Period to Month, and keep the saved key in the list (or say it was dropped). | High |
| DEF-S11-18 | Bug | Low | `src/kpiTracker.ts:26` | `checkTrackerUrl` validates the **whole** link and then returns `value.slice(0, 2000)`. A link longer than 2 000 characters is therefore accepted and then read / stored **truncated** — a different address, which will fail or point elsewhere, with the error blaming SharePoint. | `return value.length > 2000 ? value.slice(0, 2000) : value`; `KpiTrackerPage.tsx:39,42`: `fileUrl = checkTrackerUrl(link)` → `window.sharePointFile[action]({ fileUrl })`. | Refuse a link over 2 000 characters with a message instead of truncating it. | High |
| DEF-S11-19 | Open Item | Low | `src/insightThresholds.ts:12-18` | **No documented basis for any default threshold.** CAP-47, the release notes ("the built-in values are the ones used so far") and DF-79 all restate the fifteen numbers; nothing anywhere says why 80 % is a single point of failure, 15 % a reliable plan or 75 points green. These defaults decide every person's and stream's RAG status for teams that never open the panel, and DF-79 itself rates a wrong threshold 27 RPN. | `forecastOnTrack: 10, accuracyReliable: 15, accuracyBias: 20, momentumMonths: 3, momentumChange: 20, momentumMinHours: 8, resilienceSinglePoint: 80, resilienceSpecialist: 90, unusualChange: 50, unusualMinHours: 8, unusualMinMonths: 3, healthGreen: 75, healthAmber: 50, persistentMonths: 3, concentrationTop: 20`. | Record the owner's rationale per threshold (one line each) in CAP-47 or a decision note, so a later change is a decision and not a guess. | High |
| DEF-S11-20 | Improvement | Low | `src/pages/PulseCheckPage.tsx:47` | The period-to-period delta is drawn by a page-local helper (`+N` / `−N` with `positive` / `negative` classes) instead of the one shared delta format UI-STANDARDS §9 prescribes ("▲ / ▼ with the difference"); no shared delta component exists in `src/` (no `▲` outside `piMeeting*`), so the standard is unmet here and on every stream row and the Change tile. | `const change = (now, before) => now === before ? <span className="muted">±0</span> : <span className={now > before ? 'positive' : 'negative'}>{now > before ? '+' : '−'}{Math.abs(now - before)}</span>`; UI-STANDARDS §9 "a change against a previous period uses one shared delta format (▲ / ▼ with the difference)". | Build the shared delta once and use it here (also settles the colour tokens and both themes in one place). | High |

**Re-checks asked for by the brief**

- `docs/KNOWN-ISSUES.md` **LIM-160** (Thresholds holds the Insight thresholds only; the Overloaded / Has capacity bands
  stay with the capacity settings): **still true of the code** — `insightThresholds.ts` holds no utilization band and
  `thresholdFields` has no entry for them; `InsightThresholdsPanel.tsx:21` says so in its ⓘ. Accurate, still open as a
  structural item.
- `docs/KNOWN-ISSUES.md` **KB-27** (Pulse Check froze; one date formatter per time zone): the formatter cache is in
  `releaseSource.ts:245-247` and `pulsePeriods`/`pulseCheck` go through it; nothing in this slice creates a formatter per
  date. Consistent with "fixed".
- `docs/reviews/2026-11-23-design-defaults-review.md` **DEF-50 / CR-PB-08** (closed month from Changed Date): the
  fallback is still there and now exists in **two** places (DEF-S11-15), but Pulse Check and the Monthly pack **agree**
  today, and `fillClosedDates` fills State Change Date / history before it. Not the divergence CR-PB-08 described.
- Earlier **UX-13 / SE-43** and **UX-27** (threshold texts): both **still present** — DEF-S11-08 and DEF-S11-07.
- `docs/CODE-REVIEW-BACKLOG.md`: no entry names a file of this slice (searched for insights, pulse, backlog health,
  KPI tracker, thresholds); nothing to confirm or retire here.

## 4. Not covered

- **Default KPI targets and the direction of "good"** — they do not exist. `src/kpiTracker.ts` and
  `src/pages/KpiTrackerPage.tsx` show a SharePoint workbook verbatim (text cells, no numbers parsed, no target, no RAG,
  no "higher is better"), as KPT-01…KPT-05 describe. The only KPI-value parsing is `MYD-20` in another module, outside
  this slice. Nothing to judge; no finding.
- **RAG colours in both themes** — judged by reading only: the tones used in this slice come from the shared
  components (`Metric` tone/band, `Pill`, `Notice`) and from the plan-health bands in `DashboardPage.tsx`. I did not run
  the built app, so contrast ratios of `positive` / `negative` and `heat-*` in light and dark are **not verified**
  (DEF-S11-20 is about the format, not the contrast).
- **Whether a dropped threshold is reported anywhere on screen** (DEF-S11-10 (b)) — not verified; I did not read every
  consumer of the capacity-settings read path.
- **The 200-item `fillClosedDates` limit in practice** (DEF-S11-15) — the effect on a real board was not measured; the
  limit is `FET-24` and `closedHistory.ts`, outside the slice.
- `src/azureInsights.ts` was read in full for the defaults it contributes here (`isTimeWritingItem`,
  `notCountedLabel`, `splitCounted`, `timeWritingGaps`, `timeWritingMonth`); its own hard-coded defaults (absence Epic
  37778, 8 h a day — the standing DEF-55 item) belong to another slice's register and are only noted here.

## 5. Counts

By severity: **Critical 0 · High 0 · Medium 8 · Low 12** (20 findings).

By category: **Bug 5** (DEF-S11-01, -05, -07, -08, -18) · **Weak Design 6** (-02, -04, -09, -11, -12, -13, -15 → 7)
· **Improvement 5** (-03, -06, -14, -16, -17, -20 → 6) · **Open Item 2** (-10, -19) · **Future Item 0**.
Exact category tally: Bug 5, Weak Design 7, Improvement 6, Open Item 2.
