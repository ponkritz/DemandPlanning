# S11 — Insights, backlog health, KPI tracker, pulse check — Tester report

Role: Tester (independent review team, `docs/reviews/README.md`). Read-only; nothing under `/home/user/Test` was
changed. All mutation experiments ran on copies in
`/tmp/claude-0/s/308997833259/scratchpad/s11-tester-mut/` (runner `run.mjs`: it copies the source file, rewrites its
relative imports to absolute ones, applies one textual mutation, copies every test file that imports the module and
points it at the mutated copy, then runs `node --test`). Baseline before any mutation: the nine slice unit test files
pass (27 tests).

## 1. Files read

Source (all 20, each read in full):

| File | |
|---|---|
| `/home/user/Test/src/insights.ts` | read in full (164) |
| `/home/user/Test/src/azureInsights.ts` | read in full (192) |
| `/home/user/Test/src/builtinInsights.ts` | read in full (62) |
| `/home/user/Test/src/components/BuiltinInsights.tsx` | read in full (106) |
| `/home/user/Test/src/insightFilters.ts` | read in full (212) |
| `/home/user/Test/src/insightThresholds.ts` | read in full (48) |
| `/home/user/Test/src/components/InsightThresholdsPanel.tsx` | read in full (45) |
| `/home/user/Test/src/onDemandInsights.ts` | read in full (524) |
| `/home/user/Test/src/pages/OnDemandInsights.tsx` | read in full (461) |
| `/home/user/Test/src/backlogHealth.ts` | read in full (140) |
| `/home/user/Test/src/pages/BacklogHealthPage.tsx` | read in full (131) |
| `/home/user/Test/src/backlogView.ts` | read in full (45) |
| `/home/user/Test/src/backlogViews.ts` | read in full (48) |
| `/home/user/Test/src/components/BacklogTable.tsx` | read in full (121) |
| `/home/user/Test/src/kpiTracker.ts` | read in full (79) |
| `/home/user/Test/src/pages/KpiTrackerPage.tsx` | read in full (97) |
| `/home/user/Test/src/pulseCheck.ts` | read in full (84) |
| `/home/user/Test/src/pulsePeriods.ts` | read in full (74) |
| `/home/user/Test/src/pulseStreams.ts` | read in full (54) |
| `/home/user/Test/src/pages/PulseCheckPage.tsx` | read in full (249) |

Tests (all 12, each read in full): `tests/insights.test.mjs`, `tests/azure-insights.test.mjs`,
`tests/insight-filters.test.mjs`, `tests/insight-thresholds.test.mjs`, `tests/on-demand-insights.test.mjs`,
`tests/backlog-health.test.mjs`, `tests/kpi-tracker.test.mjs`, `tests/pulse-check.test.mjs`,
`tests/pulse-streams.test.mjs`, `e2e/insights-filters.e2e.mjs`, `e2e/backlog.e2e.mjs`, `e2e/pulse-streams.e2e.mjs`
(all under `/home/user/Test/`).

Also opened, because they import the slice and therefore decide what is really covered (read in the parts that touch
the slice, by `git grep`): `tests/time-writing-sprint.test.mjs`, `tests/page-tabs.test.mjs`,
`tests/azure-devops.test.mjs`, `tests/release-counts.test.mjs`, `tests/cumulative-releases.test.mjs`,
`tests/tool-queries.test.mjs`, `tests/my-work.test.mjs`, `tests/monthly-hours.test.mjs`,
`tests/business-time.test.mjs`, `tests/targeted-settings.test.mjs`, `tests/narratives.test.mjs`,
`tests/standalone-html.test.mjs`, `e2e/shell.e2e.mjs` (TC-CAP-21, TC-KPT-01), `e2e/targeted-settings.e2e.mjs`.

## 2. Function-to-test map

"proved" = a mutation of that rule makes a test fail (verified where marked ✎), or an assertion plainly exercises it.
"none" = no test reaches it, or every mutation I tried stayed green.

### `src/insights.ts`
| Export / branch | Test that proves it |
|---|---|
| `elapsedShare` (past / future / partial month, today included) | `insights.test.mjs` "elapsed share counts the weekdays gone" ✎ RED on `<= day` → `< day` |
| `elapsedShare` month with no weekday (`all.length` 0) | none |
| `monthForecast` statuses ahead / behind / over-capacity / no-data | `insights.test.mjs` "month-end forecast…" ✎ (`actual <= 0` RED) |
| `monthForecast` on-track **boundary** (vsPlan exactly ±forecastOnTrack) | none ✎ `<=`→`<` GREEN |
| `monthForecast` `share > 0` guard (future month with actuals) | none ✎ guard removal GREEN |
| `monthForecast` person with `plan = 0` | none (guard is behaviour-equivalent there, but the case is untested) |
| `monthForecast` empty row list | none |
| `planAccuracy` verdicts reliable / under-records / over-runs / uneven / no-plan | `insights.test.mjs`, `insight-thresholds.test.mjs` |
| `planAccuracy` **boundaries** (error == accuracyReliable, bias == ±accuracyBias) | none ✎ all three `<=`/`>=`→`<`/`>` GREEN |
| `streamMomentum` rising / falling / new / steady, windows | `insights.test.mjs`, `insight-thresholds.test.mjs` ✎ rising `>=`→`>` RED |
| `streamMomentum` `gone` trend | none (no fixture has a stream only in the earlier window) |
| `streamMomentum` falling boundary (`change == -momentumChange`) and `momentumMinHours` boundary | none ✎ both GREEN |
| `resilience` singlePoint / specialist | `insights.test.mjs`, `insight-thresholds.test.mjs` ✎ specialist `>=`→`>` RED |
| `resilience` singlePoint **boundary** (topShare exactly 80 %) | none ✎ `>=`→`>` GREEN |
| `anomalies` spike / drop, min months | `insights.test.mjs`, `insight-thresholds.test.mjs` ✎ `unusualMinMonths` RED |
| `anomalies` boundaries (change == 50 %, diff == 8 h), even-count median, all-zero months | none ✎ three mutations GREEN |
| `healthScore` balance / recording / resilience / average, empty input | `insights.test.mjs` "health score averages the components that have data" ✎ average RED |
| `healthScore` balance denominator (`plan > 0` filter) | none ✎ GREEN |
| `pct()` divide-by-zero guard (`whole > 0`) | none ✎ guard removal GREEN |

### `src/azureInsights.ts` (slice part)
| Export / branch | Test |
|---|---|
| `timeWritingMonth` leading / trailing, named / numeric, middle refused | `azure-insights.test.mjs` |
| `isTimeWritingItem`, `splitCounted`, `notCountedNote`, `notCountedLabel` | `time-writing-sprint.test.mjs` |
| `timeWritingStoryIds` | `my-work.test.mjs` |
| `planMonthStory` (exists / use / create / conflict) | `monthly-hours.test.mjs` |
| `workingDays`, `closedMonth` | `azure-insights.test.mjs`, `capacity.test.mjs` |
| `azureInsights` plan / actual / variance / absence / utilization / trend / epicBreakdown | `azure-insights.test.mjs` ✎ trend window RED |
| `azureInsights.overdue` boundary (target == today) | `azure-insights.test.mjs` ✎ `<`→`<=` RED (covered) |
| `azureInsights.flags` boundary (completedWork == 125 % of estimate) | none ✎ `>`→`>=` GREEN |
| `azureInsights.priorClosures` | **none** ✎ "last year" → "this year" GREEN |
| `utilization()` zero-denominator guard | none ✎ guard removal GREEN |
| `total()` negative / non-finite value filter | none ✎ `value >= 0` → `true` GREEN |
| `timeWritingGaps` | `monthly-hours.test.mjs` |

### `src/builtinInsights.ts` / `src/components/BuiltinInsights.tsx`
| Export / branch | Test |
|---|---|
| `builtinSource`, `builtinDashboardId`, `teamCapacityDataset` (incl. `util` with capacity 0) | `page-tabs.test.mjs` TC-PGB-30 |
| `builtinInsightsReason` manager / `dashboards.build` / neither / viewingAs / isSample | `page-tabs.test.mjs` |
| `builtinInsightsReason` `!git.connected`, `git.readOnly`, `viewer.readOnly` (fail closed, CON-101) | **none** ✎ all three removals GREEN |
| `num()` non-finite guard | none ✎ GREEN |
| `teamCapacityFields` as a list | none (only the first six names are asserted) |
| `BuiltinInsights.tsx` (panel, save, remove dialog, arrange) | no unit test (React); E2E `page-tabs-insights.e2e.mjs` exists outside this slice |

### `src/insightFilters.ts`
| Export / branch | Test |
|---|---|
| `resolveFilterSetup` (removed, retyped, renamed, period not a Date) | `insight-filters.test.mjs` TC-OND-41 |
| `cleanSetup`, `filterRowColumns`, `periodColumns`, `filterKind` | `insight-filters.test.mjs` |
| `readChoice` shape dropping, bad ids, month pattern, finite amounts, currency code | `insight-filters.test.mjs` TC-OND-44/47 ✎ 60-field cap RED |
| `readChoice` 200-value cap, 120-char text cap | none ✎ both GREEN |
| `isFiltered`, `emptyChoice`, `noPeriod`, `insightsViewerKey`, `insightsLocalKey` | `insight-filters.test.mjs` |
| `currenciesOf`, `currencyFilterDefault`, `filterCurrency`, `anyCurrency`, `amountProblem` | `insight-filters.test.mjs` TC-OND-46/47 ✎ `>`→`>=` RED |
| `passesField` values / months / text / range / money, **min** boundary | `insight-filters.test.mjs` ✎ min `>=`→`>` RED |
| `passesField` **max** boundary (value exactly == max) | none ✎ both `<=`→`<` GREEN |
| `narrowInsightRows` incl. `base` (CHT-62) | `insight-filters.test.mjs`, `narratives.test.mjs` ✎ base removal RED |
| `chartCurrency`, `periodText`, `fieldText`, `scopeText`, `offeredYears` | `insight-filters.test.mjs` ✎ year range, whole-year wording RED |
| `scopeText` singular "1 row counted" | none ✎ GREEN |

### `src/insightThresholds.ts` / `InsightThresholdsPanel.tsx`
| Export / branch | Test |
|---|---|
| `defaultInsightThresholds` effect on each insight | `insight-thresholds.test.mjs` |
| `normalizeInsightThresholds` out of range / not a number / non-integer months / all built-in | `insight-thresholds.test.mjs` ✎ "always return" RED |
| `normalizeInsightThresholds` values exactly at `min` / `max` | none ✎ `>=`→`>`, `<=`→`<` GREEN |
| amber == green (equality) | none ✎ `>=`→`>` GREEN (amber above green is covered) |
| stored empty string `''` | none ✎ guard removal GREEN |
| `validThreshold` (directly), `thresholdsOf` | **none** ✎ `thresholdsOf` default removal GREEN |
| `thresholdFields` labels / ranges, panel UI | `targeted-settings.test.mjs`; E2E `shell.e2e.mjs` TC-CAP-21, `targeted-settings.e2e.mjs` |

### `src/onDemandInsights.ts`
| Export / branch | Test |
|---|---|
| `aggregate` count / sum / average / min / max / distinct, series, totals, "(none)", Other | `on-demand-insights.test.mjs`, `chart-options.test.mjs`, `pivot-table.test.mjs` |
| `aggregate` Top-N **boundary** (`real.length == max`) | none ✎ `<=`→`<` GREEN |
| `periodOf` / `periodAfter` day / week / month / quarter / year | `chart-options.test.mjs` TC-CHT-04 ✎ ISO-week offset, quarter wrap RED |
| `maxPeriods` month cap | `chart-options.test.mjs` ✎ RED; **day cap (4000)** none ✎ GREEN |
| `insightProblems`, `insightError`, `withType`, `withPivotFields`, `limitsFor`, `insightRules`, `filterText`, `insightSubject`, `prepare`, `drillRows`, `chartData`, `kpiData`, `countLines`, `currencyText`, `formatValue`, `formatShown`, `valueText`, `autoAxisTitles`, `ownValueName`, `measureText` | covered across `on-demand-insights.test.mjs`, `chart-*.test.mjs`, `narratives.test.mjs`, `publish-hours.test.mjs` |

### `src/backlogHealth.ts` / `BacklogHealthPage.tsx`
| Export / branch | Test |
|---|---|
| `olderSprintItems`, `featuresWithoutDoD` (open / all), `unassignedItems`, absence Epic | `backlog-health.test.mjs`, `time-writing-sprint.test.mjs` |
| Sprint-end **boundary** (finish == today, midnight UTC) | `business-time.test.mjs` (via `isPastSprint`) — covered |
| `hasDoD` word match, "Dodo", missing description | `backlog-health.test.mjs` |
| `hasDoD` case-insensitivity (`/i`) and HTML stripping | none ✎ both mutations GREEN |
| `byType` ordering: Time Writing last | `time-writing-sprint.test.mjs` ✎ RED |
| `byType` ordering: Feature → Story → Task, id tiebreak | none ✎ both GREEN |
| `sprintEnd` case-insensitive path match | none ✎ GREEN |
| `unassignedItems` whitespace-only assignee | none ✎ `.trim()` removal GREEN |
| `healthType`, `healthCsv`, `columnsCsv`, `normalizeHealthColumns`, `hierarchyOf`, `peopleOf`, `descriptionText` | `backlog-health.test.mjs`, `time-writing-sprint.test.mjs` |
| `healthValue` directly (incl. the `#id` fallback for a parent outside the data) | none (only through `columnsCsv`; not verified by mutation) |
| `BacklogHealthPage.tsx` (tiles, tabs, filters, Export all lists) | no unit test; E2E `time-writing-sprint.e2e.mjs`, `documents-and-data.e2e.mjs`; TEST-PLAN TC-SCR-01…03 call the rest a manual "browser check" |

### `src/backlogView.ts`, `src/backlogViews.ts`, `BacklogTable.tsx`
| Export / branch | Test |
|---|---|
| `visibleBacklogRows` (level, depth, order, expandAll, search) | `azure-devops.test.mjs` |
| `plainAzureText` (script / style, entities, tags) | `azure-devops.test.mjs` |
| `normalizeBacklogColumns`, `defaultBacklogColumns` | `azure-devops.test.mjs` |
| `backlogColumns` widths used for the table width | none |
| `timeWritingView`, `backlogViews`, `otherMenuViews`, `defaultBacklogName` | `connections.test.mjs`, `custom-streams.test.mjs`, `cp-reporting.test.mjs` |
| `loadBacklogTab` / `saveBacklogTab` (incl. the storage-throws path) | **none** |
| `BacklogTable.tsx` columns / paging (200 rows) / team default | E2E `backlog.e2e.mjs` TC-BKL-34/36; the 200-row pager has no test |

### `src/kpiTracker.ts` / `KpiTrackerPage.tsx`
| Export / branch | Test |
|---|---|
| `checkTrackerUrl` `.xlsx` and encoded `..` refusals, trimming | `kpi-tracker.test.mjs` |
| `checkTrackerUrl` non-https, credentials, unparsable URL, bad percent-encoding, 2000-char cap | none ✎ `https` check removal GREEN (only the electron twin `sharePointFileUrl` is tested for these) |
| `trackerFromWorkbook` trailing blank rows/columns, over-limit rows and cells, sheet-name fallback | `kpi-tracker.test.mjs` ✎ name fallback RED |
| `trackerFromWorkbook` **exact** limits (20 sheets, 2000 rows, 100 columns, 1000-char cell) | none ✎ three `>`→`>=` mutations GREEN |
| `parseTracker` bad JSON, wrong schema, bad link, cell coercion; `serializeTracker` round trip | `kpi-tracker.test.mjs` |
| `sheetTable` header pick, blank and repeated headings, all-blank sheet | `kpi-tracker.test.mjs` |
| `kpiTrackerFile`, `kpiLimits` | used by the tests |
| `KpiTrackerPage.tsx` (Git load, live read, GIT-17 merge, notices, sheet picker) | **none** — no unit test and no E2E; `shell.e2e.mjs` TC-KPT-01 only asserts the page is **not** in the menu |

### `src/pulseCheck.ts`
| Export / branch | Test |
|---|---|
| `previousMonth` incl. year boundary | `pulse-check.test.mjs` |
| `releaseComparison` streams of either month, supported branch, name sort | `pulse-check.test.mjs`, `release-counts.test.mjs` ✎ both RED |
| `workFlow` created / closed / Removed / absence / other months / `include` | `pulse-check.test.mjs` ✎ changedDate fallback RED |
| `workFlow` `timeZone` argument | none ✎ `'UTC'` → `undefined` GREEN (the default is already UTC, so the argument is unproven) |
| `workFlow` agreement with the dashboard's `closures` | **none** — see TST-S11-01 |
| `ongoingWork` items, booked (chain), overdue, features / stories / streams | `pulse-check.test.mjs` ✎ booked chain RED |
| `ongoingWork` `people` (the "People" tile) | none ✎ `→ 0` GREEN |
| `ongoingWork` overdue boundary (target == today) | none ✎ `<`→`<=` GREEN |

### `src/pulsePeriods.ts`, `src/pulseStreams.ts`, `PulseCheckPage.tsx`
| Export / branch | Test |
|---|---|
| `periodContaining` quarter / half / year, `previousPeriod` across the year, `recentPeriods(…, 3)` | `pulse-check.test.mjs` ✎ index and month-before mutations RED |
| `periodContaining('month', …)` and `recentPeriods('month', …)` | **none** ✎ label and key broken, still GREEN (and the page never calls them: `PulseCheckPage.tsx:112`) |
| `recentPeriods` default count 8 (what the page offers) | none ✎ 8 → 4 GREEN |
| `periodStreams` dedupe key, documents summed, Windchill `extra` | `pulse-check.test.mjs`, `cumulative-releases.test.mjs` ✎ RED |
| `periodStreams` case-insensitive `has()` check | not really proved: the fixture's variant (`'cupid'`) is already lower case, so `has(label.toLowerCase())` → `has(label)` stays GREEN |
| `periodStreams` union of `supported` across months | none ✎ `??=` → `=` GREEN |
| `periodStreams` release sort (numeric collation) | none ✎ sort removal GREEN |
| `periodComparison` counts and `supported` | `pulse-check.test.mjs`, `pulse-streams.test.mjs` |
| `periodComparison` stream order (current period first) | none ✎ order reversed, GREEN |
| `periodWorkFlow` summing per stream | `pulse-check.test.mjs` |
| `periodWorkFlow` absence-Epic pass-through | none ✎ `absenceEpicId` → `undefined` GREEN |
| `periodStreams([])` / `periodWorkFlow(…, [])` (empty period) | none |
| `readPulseStreams`, `streamNames`, `isCounted`, `notCounted`, `countedOnly`, `chosenOf`, `withChosen`, `notCountedNote` | `pulse-streams.test.mjs`, E2E `pulse-streams.e2e.mjs` |
| `PulseCheckPage.tsx` (tabs, period bar, Streams filter, Last month, Ongoing, Monthly pack) | E2E `pulse-streams.e2e.mjs`, `cumulative-releases.e2e.mjs`, `monthly-pack.e2e.mjs`; the Ongoing tab's tiles and the Last month tab have no E2E assertion of their figures |

### `src/pages/OnDemandInsights.tsx`
Covered by `e2e/insights-filters.e2e.mjs` (filter row, setup dialog, drill-down, reload, Reset, Currency),
`e2e/chart-editor-tabs.e2e.mjs`, `e2e/chart-resize.e2e.mjs`, `e2e/pdf-export.e2e.mjs`. No test for
`readStoredChoice`'s `localStorage` fallback, `withInsightSize` / `withInsightBox` (only through chart-size tests),
or `insightTabErrors` for a tab the type does not show.

## 3. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| TST-S11-01 | Bug | High | `src/pulseCheck.ts:36`, `src/azureInsights.ts:132`; `docs/CODE-REVIEW-BACKLOG.md:31`, `docs/KNOWN-ISSUES.md:73` | The two pages still use different definitions of "closed", and **no test anywhere asserts that they agree** — so the very defect CR-PB-08 / KB-70 declare "Fixed" is unproven and still reproducible. Cross-page consistency is unproven by construction. | `pulseCheck.ts:36` `item.closedDate ? approvalMonthOf(item.closedDate…) : finished.has(state) ? approvalMonthOf(item.changedDate…)`; `azureInsights.ts:132` `features.filter(item => closed(item) && closedMonth(item.closedDate) === month)` (no fallback). Input: one Feature, `state:'Closed'`, **no** `closedDate`, `changedDate:'2026-10-05T10:00:00Z'` → dashboard `closures.length` = **0**, Pulse Check `totals.Feature.closed` = **1** (script `/tmp/claude-0/s/308997833259/scratchpad/s11-tester-mut/…/xpage.mjs`, run against the real modules). No test file imports both `closures` and `workFlow`. | Add `tests/pulse-check.test.mjs` "FET-24, CR-PB-08: the dashboard and Pulse Check count the same closures for the same data": one finished Feature with a Closed Date, one finished without one, one finished then edited a month later; assert `azureInsights(...).closures.length === workFlow(...).totals.Feature.closed` for both months. Then either give both pages one `closedMonthOf(item)` helper or correct the two documents. | High |
| TST-S11-02 | Open Item | High | `src/insights.ts:38,55,90,115,120,137`; `tests/insights.test.mjs`, `tests/insight-thresholds.test.mjs` | Almost no RAG-band threshold in `insights.ts` has a test with a value **exactly on** the boundary, so a `>=`/`>` slip that moves a person or a stream between bands passes the whole suite. | Mutations that stayed GREEN (10 pass / 0 fail): `Math.abs(vsPlan)/row.plan <= forecastOnTrack/100` → `<`; `error <= accuracyReliable` → `<`; `bias <= -accuracyBias` → `<`; `bias >= accuracyBias` → `>`; `Math.abs(recentAvg-earlierAvg) >= momentumMinHours` → `>`; `change <= -momentumChange` → `<`; `topShare >= resilienceSinglePoint` → `>`; `Math.abs(change) < unusualChange` → `<=`; `Math.abs(row.actual-typical) < unusualMinHours` → `<=`. (Only `momentumChange` rising, `resilienceSpecialist` and `unusualMinMonths` are RED.) | One test per threshold with the value exactly on the limit and one just inside/outside: e.g. "CAP-47: a projection exactly 10 % above plan is on track, 10.1 % is ahead"; "a stream with exactly 80 % on one person is a single point, 79.9 % is not"; "a month exactly 50 % / 8 h from the typical month is unusual". | High |
| TST-S11-03 | Open Item | High | `src/builtinInsights.ts:20-23`; `tests/page-tabs.test.mjs:122-126` | The three **refusal** branches of `builtinInsightsReason` — Git not connected, Git token read-only, and the fail-closed "access roles are not loaded yet" (CON-101) — have no test. A regression would show ＋ Add chart… enabled to a viewer who may not write. | Deleting each of `if (!git.connected) …`, `if (git.readOnly) …`, `if (viewer.readOnly) …` leaves `page-tabs.test.mjs` GREEN (8 pass / 0 fail). The test only builds `git = { connected: true, readOnly: false, isSample: false }` and never a `readOnly` viewer. | Add to `page-tabs.test.mjs`: assert `builtinInsightsReason(viewer(), { connected:false,… })` matches /Connect Git storage/, `{ readOnly:true }` matches /View only/, and `viewer({ manager:true, readOnly:true })` matches /access roles are not loaded/ (fail closed, CON-101). | High |
| TST-S11-04 | Open Item | High | `src/azureInsights.ts:133` | `priorClosures` (the same month one year earlier, shown next to this month's closures) has **no test at all**: the year arithmetic can be wrong by a whole year and every test passes. | Mutation `Number(month.slice(0,4)) - 1` → `Number(month.slice(0,4))` (i.e. count this month's closures as "last year's") → 91 pass / 0 fail across `azure-insights`, `time-writing-sprint`, `monthly-hours`, `sample-data`, `my-work`, `pulse-check`, `leave-capacity`. | Add to `azure-insights.test.mjs`: Features closed in `2025-10` and `2026-10`, month `2026-10` → `closures.length === 1` and `priorClosures === 1`; and a January month to cover the year roll-over (`2026-01` → `2025-01`). | High |
| TST-S11-05 | Open Item | High | `src/insights.ts:12,36`; `src/azureInsights.ts:108` | The divide-by-zero guards that stop `Infinity` / `NaN` being shown as a real figure are untested: percentages, the month-end projection and the utilization figure. | GREEN mutations: `pct = (part, whole) => whole > 0 ? … : null` → unguarded division; `share > 0 ? round(row.actual/share) : 0` → unguarded; `utilization(fundedHours, actual)` guard `actual != null && actual > 0 && fundedHours > 0` → `true`. No test asserts `null` for a zero denominator in any of the three. | Tests: "a person with plan 0 shows no error or bias (not Infinity)"; "a future month (elapsed share 0) projects 0, not Infinity"; "a month with no recorded hours shows no utilization (null), not Infinity" — assert `null`, and that no rendered figure is `NaN`/`Infinity`. | High |
| TST-S11-06 | Open Item | Medium | `src/pulsePeriods.ts:65` | `periodWorkFlow` passes `absenceEpicId` to `workFlow`; nothing tests that it does, so the Quarter / Half-year / Year view could count leave as work with a green suite. | Mutation `workFlow(source, month, absenceEpicId, undefined, include)` → `workFlow(source, month, undefined, undefined, include)` → GREEN (14 pass). The one `periodWorkFlow` test (`pulse-check.test.mjs:79`) passes no absence Epic. | Extend that test: add a Feature under an absence Epic created inside the period and assert `flow.totals.Feature.created` is unchanged when the Epic id is passed, and that the `include` callback narrows too. | High |
| TST-S11-07 | Open Item | Medium | `src/pulsePeriods.ts:46` | The union of DP's **Supported Releases** over the months of a period is not tested: a release supported in an earlier month only would silently disappear from the quarter. | Mutation `found.supported ??= new Map()` → `found.supported = new Map()` (keep only the last month's) → GREEN. The fixture's August list is a superset of July's, so overwriting gives the same answer. | Change the fixture so July has `{ key:'a' }` and August `{ key:'b' }` and assert `supported === ['Dose 2.1','RSGMS 3.0']` (both), i.e. the union, not the last month. | High |
| TST-S11-08 | Open Item | Medium | `src/backlogHealth.ts:36` | `hasDoD` is documented as "DoD as a word anywhere in the Description (HTML tags ignored)", but neither the case-insensitivity nor the tag stripping is proved — both decide whether a Feature appears in "Features without DoD". | GREEN mutations: `/\bDoD\b/i` → `/\bDoD\b/`; removing `.replace(/<[^>]*>/g, ' ')`. The test only uses the exact spelling `DoD` (`backlog-health.test.mjs:24`). | Extend that line: `hasDoD({ description: 'the dod is signed' })` → true, `hasDoD({ description: '<img alt="DoD">' })` → false (only inside a tag), `hasDoD({ description: 'DoDgy' })` → false. | High |
| TST-S11-09 | Open Item | Medium | `src/kpiTracker.ts:32,38,39` | No test uses a workbook **exactly at** the limits, so an off-by-one would mark a workbook of 20 sheets / 2,000 rows / 100 columns / 1,000-character cells "truncated" (and tell the user data is missing) with the suite green. | GREEN mutations: `sheets.length > kpiLimits.sheets` → `>=`; `rows.length > kpiLimits.rows` → `>=`; `cell.length > kpiLimits.cell` → `>=`. The test only uses `rows + 5` and `cell + 10` (over the limit). | Add "KPT-03: a workbook exactly at the limits is kept whole and not marked truncated": 20 sheets, 2,000 rows, 100 columns, a 1,000-character cell → `truncated === undefined`, and 2,001 rows → `truncated === true`. | High |
| TST-S11-10 | Open Item | Medium | `src/kpiTracker.ts:20-26` | `checkTrackerUrl`'s refusals are only tested for `.xlsx` and the encoded `..`; the https, credentials, unparsable-URL, bad-percent-encoding and 2,000-character branches are untested in the app module (they are tested only for the electron twin `sharePointFileUrl`). | Mutation `url.protocol !== 'https:'` → `url.protocol === 'nope:'` (accept `http://`) → GREEN (4 pass). `kpi-tracker.test.mjs:13-14` exercises `sharePointFileUrl`, not `checkTrackerUrl`. | In `kpi-tracker.test.mjs` assert `checkTrackerUrl` throws for `http://…`, for `https://me:pw@…`, for `not a url`, for `%E0%A4%A` (bad escape), and caps a 3,000-character link at 2,000 — the same table the electron twin already has. | High |
| TST-S11-11 | Open Item | Medium | `src/insightThresholds.ts:38,44,45,48` | The threshold validator's own boundaries and guards are untested: a value exactly at `min` or `max`, `amber === green`, a stored empty string, and `thresholdsOf` / `validThreshold` have no direct test at all. | GREEN mutations: `value >= min` → `>`; `value <= max` → `<`; `result.healthAmber >= result.healthGreen` → `>`; removing `input[key] !== '' &&`; `settings.insightThresholds ?? defaultInsightThresholds` → `settings.insightThresholds`. (The non-integer-months and all-built-in rules are covered.) | Add "CAP-47: a threshold exactly at its lowest and highest allowed value is kept" (e.g. `forecastOnTrack: 1` and `100`, `resilienceSinglePoint: 50`), "amber equal to green falls back to the built-in pair", "an empty value takes the built-in value" and a direct `thresholdsOf({})` → built-ins. | High |
| TST-S11-12 | Open Item | Medium | `src/insights.ts:13,128-141` | `anomalies` has no test for an **even** number of comparison months (the `(a+b)/2` median branch) nor for a person whose months are all zero (the `typical <= 0 && actual <= 0` skip). | GREEN mutations: `sorted.length % 2 ? sorted[mid] : (sorted[mid-1]+sorted[mid])/2` → `sorted[mid]`; removing `if (typical <= 0 && row.actual <= 0) continue`. Every fixture person has 4 elapsed months (3 others → odd). | Add a person with 5 elapsed months (4 others, even median) and a person with four zero months; assert the typical value and that no anomaly is reported for all-zero months. | High |
| TST-S11-13 | Open Item | Medium | `src/insights.ts:151-152` | The balance component's denominator rule (`capacity > 0 && plan > 0`) is untested: a person with capacity but no plan would silently enter the denominator and lower the whole team's plan-health score. | Mutation `rows.filter((row) => row.capacity > 0 && row.plan > 0)` → `row.capacity > 0` → GREEN. No fixture row has `plan: 0` with a capacity. | Add to "health score averages the components that have data": a fourth person with `plan: 0`, `capacity: 160`; assert `balance` stays 33.3 (they are not counted) and the score does not move. | High |
| TST-S11-14 | Open Item | Medium | `src/pulseCheck.ts:80,83` | On the Ongoing activities tab the "People" tile and the Past-Target-Date boundary are untested: the tile can return 0 and the overdue rule can count an item **due today** as overdue, with the suite green. | GREEN mutations: `people: new Set(items.map(e => e.item.assignedTo).filter(Boolean)).size` → `0`; `item.targetDate.slice(0,10) < today` → `<= today`. `pulse-check.test.mjs:56` asserts `[features, stories, overdue, streams]` but never `people`. | Extend that test: two items for one person and one for another → `people === 2`, an unassigned item not counted; and an item whose Target Date **is** `today` → `overdue === false`, the day before → `true` (the same boundary `azure-insights.test.mjs` already proves for the dashboard). | High |
| TST-S11-15 | Open Item | Medium | `src/insightFilters.ts:119,126` | The **upper** end of every amount / number range is untested (a row whose value is exactly the "to" value). The lower end is covered. | GREEN mutations: `money.amount <= choice!.max` → `<`; `value <= choice!.max` → `<`. The fixtures hit `min` exactly (100, 50) but never `max` (500, 150). | Add a row with cost exactly 500 (and a number exactly 150) and assert it is kept by `100–500`; a row at 501 is left out. | High |
| TST-S11-16 | Open Item | Medium | `src/insightFilters.ts:71,74` | The caps that protect the viewer's remembered choice — at most 200 ticked values, 120 characters of text — are untested. | GREEN mutations: `.slice(0, 200)` → `.slice(0, 2)` on `values`; `item.text.slice(0, 120)` → `.slice(0, 5)`. (The 60-field cap is covered by accident.) | Extend TC-OND-44: `readChoice` with 300 values keeps 200 and with a 300-character text keeps 120. | High |
| TST-S11-17 | Open Item | Medium | `src/backlogHealth.ts:13,48,44` | Three list rules are untested: the Feature → User Story → Task ordering of every Backlog Health list, the id tiebreak, the case-insensitive matching of the Sprint path, and an assignee of only spaces. | GREEN mutations: `[...tracked].indexOf(a.workItemType) - [...tracked].indexOf(b.workItemType)` → `0`; `a.id - b.id` → `0`; `entry.path.trim().toLowerCase() === item.iterationPath.trim().toLowerCase()` → `entry.path === item.iterationPath`; `!item.assignedTo.trim()` → `!item.assignedTo`. The fixtures are already in id and type order and use identical path spellings. | Add rows whose id order contradicts the type order (a Task with a lower id than its Feature) and assert the list order; add an iteration whose path differs only in case/spacing and assert `sprintEnd` still finds it; add an item with `assignedTo: '   '` and assert it is listed as unassigned. | High |
| TST-S11-18 | Open Item | Medium | `src/pulsePeriods.ts:28,49,54` | Three visible period rules are untested: how many periods the picker offers (`count = 8`), the numeric sort of a stream's release list, and the stream order of the comparison table. | GREEN mutations: `count = 8` → `4`; removing the `localeCompare(…, { numeric: true })` sort; `[...current, ...previous]` → `[...previous, ...current]`. The only `recentPeriods` test passes an explicit `3`, and `periodComparison` is asserted with `.find()`, never by order. | Assert `recentPeriods('quarter','2026-11').length === 8` and its first/last labels; assert a release list sorts `2.9` before `2.10`; assert `periodComparison` returns the current period's streams first, then those only in the previous one. | High |
| TST-S11-19 | Weak Design | Medium | `src/pages/KpiTrackerPage.tsx:1-97`; `src/pages/registry.ts:16` | The whole KPI tracker **page** is untested (no unit test, no E2E) while being `hidden: true` in the registry yet still routed in `App.tsx:966`: its Git load, the live read, the GIT-17 merge display, the "not saved to Git" wording and the sheet picker are only reachable by reading the code. The only E2E about it asserts it is *absent* from the menu. | `e2e/shell.e2e.mjs:1424` "TC-KPT-01: the KPI tracker page is hidden from the menu (kept in the build)"; `git grep -l KpiTrackerPage tests e2e` → nothing. `kpiTracker.ts` is tested, the page is not. | Decide whether the page stays. If it stays, add an E2E with a mocked GitHub serving `kpi-tracker.json` (shown read-only, sheet picker, a parse error reported) — if not, remove the route and the page, and retire its requirement rows. | High |
| TST-S11-20 | Open Item | Medium | `src/onDemandInsights.ts:298,244` | Two aggregation limits are untested: the Top-N boundary (exactly `max` real categories — no "Other") and the day-grain period cap. | GREEN mutations: `if (!max || real.length <= max) return null` → `real.length < max`; `grain === 'day' ? 4000 : 600` → `10`. `on-demand-insights.test.mjs:100` asserts "no Other with **5 or fewer**" but with 4 real categories, not 5. | Add a page with exactly 5 real categories plus "(none)" → no `Other`; 6 → `Other`. Add a line over days spanning more than 4,000 days and assert the cap. | High |
| TST-S11-21 | Bug | Medium | `e2e/backlog.e2e.mjs:382` | The E2E references an identifier that does not exist in the file: `(header \|\| india)`. If `header` is ever empty the test dies with a `ReferenceError` instead of failing on its subject (`india` is a local of `e2e/people.e2e.mjs`, copied by mistake). | `const [year, month] = (header || india).split('-').map(Number)` — `git grep -n india e2e` finds `india` only in `e2e/people.e2e.mjs:31`. `header` comes from `…inputValue().catch(() => utcMonth)`, so the branch is reachable whenever the month input is empty. | Replace `india` with `utcMonth`. (A lint rule for undefined identifiers in `e2e/` would have caught it; `pnpm lint` does not flag it today.) | High |
| TST-S11-22 | Improvement | Medium | `e2e/backlog.e2e.mjs:182-183` | A time-bounded wait followed by a hard assertion: a focus check that may fail only on a slow machine. CI runs E2E at `E2E_CPU_SLOWDOWN=4`. | `await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Section 3: User Stories', null, { timeout: 5000 }).catch(() => {})` then `assert.equal(await page.evaluate(…), 'Section 3: User Stories')`. The `.catch(() => {})` hides the timeout and turns it into an assertion failure. | Drop the `.catch` and the 5,000 ms override (use the suite's default timeout), or wait on `expect(locator).toBeFocused()`; the assertion then waits for the element instead of for a clock. | High |
| TST-S11-23 | Improvement | Medium | `e2e/pulse-streams.e2e.mjs:20` | A step whose failure is swallowed: if the Windchill name field is not found or not filled, the test carries on and the later assertions can pass for the wrong reason (or fail far from the cause). | `await page.getByLabel(/name/i).first().fill('S&S IT').catch(() => {})` | Either make the step required (no `.catch`) or state the condition the test needs and wait for it (`await page.locator(...).waitFor()`); if the field is genuinely optional, assert which of the two layouts is present. | High |
| TST-S11-24 | Improvement | Low | `e2e/insights-filters.e2e.mjs:112,199` | A hand-written 30-second polling cap for a Git write, where the other suite uses 60 s (`e2e/pulse-streams.e2e.mjs:83`). Under `E2E_CPU_SLOWDOWN=4` the queued save plus the mocked round trip can approach it, and the failure then shows as a confusing `deepEqual` on `undefined`. | `for (const until = Date.now() + 30000; !saved()?.data.insightFilters && Date.now() < until;) await new Promise((resolve) => setTimeout(resolve, 50))` followed directly by `assert.deepEqual(saved().data.insightFilters, …)` | Use one shared `until(check, what)` helper (as `pulse-streams.e2e.mjs` has) with a 60 s budget and a message naming what was awaited, or wait on a UI element that only appears after the save. | High |
| TST-S11-25 | Improvement | Low | `e2e/insights-filters.e2e.mjs:98` | An "absence" assertion made without first waiting for the thing that would prove the page has rendered: it can pass because the filter row has not been drawn yet, not because the setup is missing. | `assert.equal(await row(page).count(), 0)` — `openInsights` waits for the chart `svg`, but the filter row is rendered by a different branch of the same component. | Assert the positive fact instead (e.g. the scope line is absent **and** the KPI already reads 8 — the latter is asserted on the next line; swap the order), or wait for a marker that the Insights tab finished rendering. | Medium |
| TST-S11-26 | Open Item | Low | `src/pulseCheck.ts:23`, `src/pulseCheck.ts:36` | The comment says the counts are "in the viewer's time zone", while the code uses `approvalMonthOf`, whose default is the **business** zone (`businessTimeZone = 'UTC'`, NAV-51) — and the page's own ⓘ says "in UTC". No test pins the zone: passing `'UTC'` or nothing is indistinguishable. | `src/releaseSource.ts:248` `approvalMonthOf(date, timeZone: string = businessTimeZone)`; `src/businessTime.ts:7` `businessTimeZone = 'UTC'`; `PulseCheckPage.tsx:187` passes `undefined`. Mutation `approvalMonthOf(item.closedDate, timeZone)` → `(item.closedDate, undefined)` → GREEN. | Correct the comment to "in UTC (NAV-51)" and add a test with a date at `2026-09-30T20:00:00Z` asserting the September bucket (the same case `azure-insights.test.mjs:98` makes for `closedMonth`), so the zone is pinned by a test. | High |
| TST-S11-27 | Open Item | Low | `src/pulsePeriods.ts:16-32`; `src/pages/PulseCheckPage.tsx:112` | The `'month'` kind of `periodContaining` / `recentPeriods` is both untested and unreachable: the page uses the Month **tabs** instead (`period.kind === 'month' ? [] : recentPeriods(...)`). | Breaking the month label and the month key (`kind === 'month' ? month` → `'x'`) leaves 34 tests GREEN across the five files that import `pulsePeriods`. `periodKinds` still offers `['month','Month']`. | Either test the branch (`periodContaining('month','2026-01')` → label `Jan 2026`, key `2026-01`) or drop it and keep `'month'` only as the tab-mode marker. | High |
| TST-S11-28 | Open Item | Low | `src/azureInsights.ts:105,131` | Two input-hygiene rules of the dashboard figures are untested: negative or non-finite effort values are meant to be ignored, and the 125 % over-run flag's boundary. | GREEN mutations: `value >= 0` → `true` in `total()`; `item.completedWork! > item.originalEstimate! * 1.25` → `>=`. | Add a Task with `completedWork: -4` (ignored, `count` unchanged) and one with `completedWork` exactly 1.25 × estimate (not flagged), plus one just above (flagged). | High |
| TST-S11-29 | Open Item | Low | `src/backlogViews.ts:33-34`; `src/backlogView.ts:3-11`; `src/components/BacklogTable.tsx:53-55` | Small exported pieces with no test: `loadBacklogTab` / `saveBacklogTab` (including the "storage unavailable" catch), the column widths the table's width is computed from, and the 200-row pager. | `git grep -l loadBacklogTab tests e2e` → nothing; `backlogColumns` is never imported by a test; no test or E2E has more than 200 expanded rows. | Add a `backlogViews` test with a fake `Storage` that throws on `getItem`/`setItem` (falls back to `''`, keeps the session), and an E2E or unit case for a tree of 250 rows asserting "1–200 of 250 expanded rows" and that Next shows the rest. | High |
| TST-S11-30 | Improvement | Low | `src/insightFilters.ts:204`; `src/backlogHealth.ts:112-133` | Two small output rules are untested: the singular form of the scope line ("1 row counted") and `healthValue` called directly — notably the `#id` fallback when a parent is not in the loaded data (`parent` column) and the Epic / Feature / Story labels. | GREEN mutation: `narrowed.all === 1 ? '' : 's'` → `'s'`. `git grep -l healthValue tests e2e` → nothing (it is reached only through `columnsCsv`); the `#id` fallback is not verified (not mutation-tested). | Assert `scopeText` on a one-row page; add a `healthValue` test per column including a `parentId` whose item is missing (→ `#123`) and an item whose Epic is absent (→ `''`). | Medium |

### Answers to the specific questions in the task

- **Threshold boundaries.** Every threshold of `src/insightThresholds.ts` that `insights.ts` compares against is listed
  in TST-S11-02 (eight of eleven comparisons have no on-the-boundary test; `momentumChange` (rising),
  `resilienceSpecialist` and `unusualMinMonths` do). The validator's own `min` / `max` boundaries and the
  amber/green equality are in TST-S11-11. `src/backlogHealth.ts` has **no numeric thresholds** — its rules are
  set membership (`tracked`), `isPending`, `isPastSprint` (its midnight-UTC boundary **is** covered, in
  `tests/business-time.test.mjs:47-48`), the `\bDoD\b` match (TST-S11-08) and `assignedTo` emptiness (TST-S11-17).
- **Empty and degenerate inputs.** Covered: `healthScore([])` → `null` (`insights.test.mjs:92`);
  `olderSprintItems` with no iterations (`backlog-health.test.mjs:23`); `hasDoD({})`; `peopleOf` with no assignee;
  `sheetTable` of an all-blank sheet and a sheet dropped for being empty (`kpi-tracker.test.mjs:44,61`);
  `currencyFilterDefault` on a page with no rows; `parseInsights('nope')` → `[]`; `narrowInsightRows` without a setup.
  **Not covered:** zero rows for `monthForecast`, `planAccuracy`, `streamMomentum`, `resilience`, `anomalies`,
  `workFlow`, `ongoingWork`, `periodStreams([])`, `periodWorkFlow(…, [])`, `releaseComparison([],[])`; one-item inputs
  for `resilience` / `streamMomentum`; empty denominators (TST-S11-05); all items missing the field a rule reads
  (every Task without `completedWork`, every Feature without a `closedDate`, every row without a date in the period
  column); `trackerFromWorkbook([])`.
- **Date-field agreement (CR-PB-08).** There is **no** test that asserts two pages produce the same number for the
  same data — not for closures, not for utilization (KB-40 names the same class of defect). Cross-page consistency is
  unproven by construction, and TST-S11-01 shows the dashboard and Pulse Check still differ (0 vs 1) for a finished
  item without a Closed Date, although both `docs/CODE-REVIEW-BACKLOG.md:31` and `docs/KNOWN-ISSUES.md:73` say the
  defect is fixed. This is the finding that matters most in this slice.
- **Period boundaries (`src/pulsePeriods.ts`).** An item exactly on a boundary cannot arise inside this module — it
  works on `YYYY-MM` strings only and never parses a date, so NAV-51's midnight-UTC rule lives in `workFlow` /
  `approvalMonthOf` (unpinned by any test here, TST-S11-26). The month-before and quarter-index boundaries **are**
  covered (both mutations RED). Untested: the `'month'` kind (TST-S11-27), an empty period (`months: []`), the
  periods offered by the picker (TST-S11-18), and a period that is still running (`elapsed < months.length`,
  `PulseCheckPage.tsx:232` — asserted only indirectly by `e2e/cumulative-releases.e2e.mjs`, see KB-234).
- **`src/kpiTracker.ts` — zero target, missing target, "lower is better".** None of these exist: the module has no KPI
  computation, no target and no direction. It only checks a SharePoint link, turns a workbook into text sheets within
  limits, serialises / parses the Git copy and lays a sheet out as a table. The real gaps there are TST-S11-09,
  TST-S11-10 and TST-S11-19.
- **Tests that cannot fail.** No test in this slice asserts on its own fixture, re-implements the computation or
  snapshots output; the weaknesses are of the "passes for the wrong reason" kind. The mutation technique applied to
  the three files named in the task: `tests/backlog-health.test.mjs` → four surviving mutations (TST-S11-08,
  TST-S11-17); `tests/insight-thresholds.test.mjs` → five surviving mutations (TST-S11-02 partly, TST-S11-11);
  `tests/pulse-check.test.mjs` → five surviving mutations (TST-S11-06, TST-S11-07, TST-S11-14, TST-S11-26, plus the
  `recentPeriods`/`periodComparison` ones in TST-S11-18). One fixture is weak in the stated sense:
  `tests/pulse-check.test.mjs:69` means to prove case-insensitive release de-duplication with `'cupid'` vs
  `'Cupid'`, but because the lower-case spelling equals the stored key, making the lookup case-sensitive does not
  fail the test — use `'CUPID 26.6'`.
- **Flaky waits in the three E2E files.** TST-S11-21 (an undefined identifier), TST-S11-22 (a 5 s
  `waitForFunction` with a swallowed timeout before a hard assertion — the one real `E2E_CPU_SLOWDOWN=4` risk),
  TST-S11-23 (a swallowed `fill`), TST-S11-24 (a 30 s hand-rolled poll where the sibling suite allows 60 s),
  TST-S11-25 (an absence assertion with no wait). Nothing in the three files waits on a fixed `sleep`, and
  `e2e/pulse-streams.e2e.mjs` is otherwise a good example (every step waits for what it needs).
- **Traceability truth.** I found no test whose name cites a requirement it does not check, with one qualification:
  `tests/insight-thresholds.test.mjs:11` is named "each insight threshold moves its insight" but only eight of the
  fifteen thresholds are exercised there (`momentumMinHours`, `unusualMinHours`, `healthGreen`, `healthAmber`,
  `persistentMonths` and `resilienceSpecialist`'s boundary are not), and `docs/TEST-PLAN.md:282-286` (TC-SCR-01…03)
  counts several Backlog Health behaviours as automated L1 cases that are in fact manual "browser checks".

### Re-checked backlog / known-issues entries touching this slice

| Entry | Claim | What the code and tests show |
|---|---|---|
| `CR-PB-08` (P2, "Fixed … FET-24") | One definition of closure, tested in both views | **Not closed.** The `changedDate` fallback is still only in `pulseCheck.ts:36`; the dashboard still requires `closedDate`; the two disagree (TST-S11-01) and the recommended cross-view test does not exist. |
| `KB-70` ("Fixed — one finished list; the close date from the State Change Date or the history") | A finished item without a Closed Date is no longer counted by its last edit | The upstream fill (`closedHistory.fillClosedDates`, used by `azureRead.ts`) is real, but the last-change fallback remains in Pulse Check and is not guarded by a test; for data without a history read (Git snapshots, on-prem) the old behaviour returns. Partly open. |
| `KB-40` (Pulse Check vs Team overview utilization, "Fixed in v4.0.0") | Every page adds up the people | Not re-provable from this slice: no test compares the two pages' figures (same gap class as TST-S11-01). Not verified. |
| `KB-27` (Pulse Check performance, "Fixed in v1.24.1/.2") | Caching per data set | Outside this slice's modules (`releaseSource`, caches); `pulsePeriods` recomputes per month on purpose. No contradiction found. |
| `KB-234` (the Year E2E failed from 1 Dec 2026) | Fixed | `e2e/pulse-streams.e2e.mjs` pins the month (`fill('2026-11')`), so it is date-stable; `PulseCheckPage.tsx:224,128` still compares against `utcToday()`, which is correct. No contradiction found. |
| `KB-81` (the Insights ⓘ still said "Save to Git") | Fixed | `src/pages/OnDemandInsights.tsx:124,315,185` now say "saved to Git at once" / "removed from Git at once". Consistent. |

## 4. Counts

By severity: **High 5**, **Medium 15**, **Low 10** — 30 findings.
By category: **Bug 2** (TST-S11-01, TST-S11-21), **Open Item 20**, **Improvement 5**, **Weak Design 1**
(TST-S11-19), **Future Item 0**.

## 5. Not covered / not judged

- I ran only the unit tests of the slice (and the other unit files that import its modules). I did **not** run
  `pnpm test:e2e`, `pnpm build:web` or `pnpm -s build:web` (forbidden by the task); the E2E findings rest on reading
  the three files and on how `E2E_CPU_SLOWDOWN=4` is used by CI, not on a run.
- The React components of the slice (`BuiltinInsights.tsx`, `InsightThresholdsPanel.tsx`, `OnDemandInsights.tsx`,
  `BacklogHealthPage.tsx`, `BacklogTable.tsx`, `KpiTrackerPage.tsx`, `PulseCheckPage.tsx`) have no unit tests by
  design; I judged their coverage only through the E2E files named above and through `git grep`. Whether their
  rendering is right (layout, focus, contrast) is the UI/UX reviewer's slice.
- `healthValue`'s `#id` parent fallback (TST-S11-30) is the one claim I did not confirm with a mutation — marked
  Medium confidence.
- Three mutation attempts were discarded because my replacement text was malformed (a `||` inside the pattern or a
  shell quoting slip) and produced a syntax error rather than a behaviour change; they are not reported as results.
  Every GREEN/RED result above comes from a run whose baseline count of passing tests was unchanged.
- One scratchpad collision: another reviewer's run replaced my first working directory mid-session, so the
  experiments were repeated in `/tmp/claude-0/s/308997833259/scratchpad/s11-tester-mut/`. No repository file was
  touched at any point.
