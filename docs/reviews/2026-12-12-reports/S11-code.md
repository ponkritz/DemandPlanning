# S11 — Insights, backlog health, KPI tracker, pulse check — Code review

Role: Code (independent review team). Read-only. Checks run: `npx tsc -b` (exit 0), `pnpm lint` (no
warning in any slice file; warnings exist elsewhere, e.g. `src/App.tsx`), plus three small read-only
reproduction scripts under `/tmp/claude-0/s/308997833259/scratchpad/s11/` that import the slice's modules.

## 1. Coverage list

| File | Coverage |
|---|---|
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

Read for context (not part of the slice, cited in findings): `src/pages/AdminPage.tsx` (lines 250–257, 390,
466), `src/settingSaves.ts` (60–100), `src/useDashboardPage.ts`, `src/useViewsForEveryone.ts`,
`src/components/ViewForEveryone.tsx`, `src/pages/BoardPage.tsx` (75–95), `src/usePersonalViews.ts` (62–105),
`src/components/AzureWorkItemTree.tsx` (28, 116), `src/components/InsightCharts.tsx` (69–96, 563–585),
`src/csv.ts`, `src/xlsx.ts`, `src/onDemand.ts` (125–126, 738–760), `src/pages/OnDemandPage.tsx` (340),
`src/pages/QueryTablePage.tsx` (124–148).

## 2. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| CR-S11-01 | Bug | High | `src/onDemandInsights.ts:244`, `src/onDemandInsights.ts:322-327` | A "line over time" silently drops **all** real data when one row carries a much earlier date: the chart draws every period from the first to the last but stops after `maxPeriods` (600 months / 4000 days), so the real periods beyond that limit never become categories. No notice is shown; the ⓘ count still says the rows were counted. | `const maxPeriods = (grain) => grain === 'day' ? 4000 : 600` and `for (let period = categories[0]; period.key <= last && periods.length < maxPeriods(grain); period = periodAfter(period.key, grain)) periods.push(period)` then `categories = periods`. Reproduced with 3 rows (`1900-01-01`, `2026-03-10`, `2026-04-10`), sum of a Number column: `categories: 600 first 1900-01 last 1949-12`, `total 305 used 3`, `2026-03 present? false` — the chart is 600 empty months and the 2026 data is gone. Trigger: any On-Demand row whose Date cell is a valid but far-earlier date (a typo such as `1900` or `0202`), on a page shared through Git. | Keep the periods that have data when the span exceeds the limit (e.g. clamp the window to the last `maxPeriods` periods, or drop the gap) and say in ⓘ / a Notice that periods were left out. | High (reproduced) |
| CR-S11-02 | Bug | High | `src/components/InsightThresholdsPanel.tsx:38` → `src/pages/AdminPage.tsx:250-257` | Every change of the Insight thresholds (which decide the whole team's RAG verdicts) is written to the audit log with a **hard-coded actor**, so the audit trail attributes the change to a fixed id instead of the person who made it. The panel's own text claims "every change is in the audit log" (`InsightThresholdsPanel.tsx:21`). | `function saveInsightThresholds(thresholds, detail) { … draft.audits.unshift({ id: crypto.randomUUID(), timestamp: …, actor: 'u-owner', action: 'Update', entity: 'CapacitySettings', entityId: 'insight-thresholds', detail: detail.slice(0, 2000) }) … }`. `grep -c "actor: 'u-owner'" src/` → 39 occurrences, so the pattern is app-wide; this one is the writer for this slice's panel. | Record the signed-in person (the same identity the Git commit and `views.who` use) as `actor`; keep `'u-owner'` only for seed data (`src/seed.ts:6`). | High |
| CR-S11-03 | Weak Design | Medium | `src/pages/AdminPage.tsx:250-251`; `src/useDashboardPage.ts:34-41` (from `src/components/BuiltinInsights.tsx:41-57`); `src/usePersonalViews.ts:62-70` (from `src/components/BacklogTable.tsx:64-82` via `src/pages/BoardPage.tsx:80-89`); `src/pages/OnDemandPage.tsx:340` and `src/pages/QueryTablePage.tsx:124` (from `src/pages/OnDemandInsights.tsx:47,170-182`) | For four shared-state writes reached from this slice the permission check lives **only in the component**; the writing function re-checks nothing. Asked explicitly: thresholds — check only in the component (`canEdit={can('capacity.rules')}` at `AdminPage.tsx:390,466`; the writer checks only `only?.blocked`, i.e. "View as"); built-in page charts — only in the component (`builtinInsightsReason` disables the buttons; `useDashboardPage.save` calls `git.writeDashboard` unconditionally); backlog "view for everyone" columns — only in the component (`onSaveColumnsForEveryone={canSetDefault && views ? … : undefined}`; `saveDefaults` checks only `if (!views) return`); On-Demand insight / filter-row changes — only in the component (`canSetup`, `setupReason`). One path does it right: `useViewsForEveryone.save/clear` re-check `canSave` inside the writer, which is what Pulse Check's "view for everyone" uses. | `saveInsightThresholds`: `if (only?.blocked) return` is the only guard before `store.update`. `useDashboardPage.save`: `const result = await git.writeDashboard(pageId, serializeDashboard(next), message)` — no right checked. `BoardPage.columnsForEveryone`: `if (!views) return` then `await views.saveDefaults(...)`. Contrast `useViewsForEveryone.save`: `if (!canSave || !views) return false`. | Re-check the right inside each writing function (one helper, as `useViewsForEveryone` does), so a component that forgets a gate cannot write shared Git state. Note honestly: with the viewer's own Git PAT in the browser this is defence in depth, not an enforceable boundary — the enforceable control is the token's write scope. | High |
| CR-S11-04 | Bug | Medium | `src/kpiTracker.ts:37` | Reading a large KPI-tracker workbook throws `RangeError: Maximum call stack size exceeded` instead of being truncated to the documented limits: the sheet width is computed with a spread over **all** rows before the 2,000-row cap is applied. Excel allows 1,048,576 rows and `src/xlsx.ts` caps only at 5 million cells, so a legitimate workbook reaches this. The page shows the raw engine message (`KpiTrackerPage.tsx:57`). | `const width = Math.max(...rows.map((row) => { let end = row.length; … }))` — `rows` is the full sheet; the `kpiLimits.rows` slice happens on the next line. Measured: 60,000 rows → ok (2,000 kept); 130,000 and 300,000 rows → `RangeError: Maximum call stack size exceeded`. | Fold the width with `reduce` (no spread), and apply `kpiLimits.rows`/`columns` before measuring. | High (reproduced) |
| CR-S11-05 | Improvement | Medium | `src/pages/BacklogHealthPage.tsx:58,62-75` | The whole Backlog Health model is rebuilt on **every render** — three list builders (each with its own `byId` map, parent-chain walk and sort), four `splitCounted` passes over all rows, a fourth `byId` map and the people / iteration / state sets — so every keystroke in the search box redoes it. No `useMemo` anywhere on the page. | `const rows: Record<List, AzureWorkItem[]> = { sprints: olderSprintItems(azure.items, dated, undefined, absenceEpicId), dod: featuresWithoutDoD(…), unassigned: unassignedItems(…) }` followed by `const split = { sprints: splitCounted(rows.sprints), … }`, `const byId = new Map(azure.items.map(…))`. Measured on a realistic 4-level backlog of 20,520 items: the three builders alone take ≈68 ms per render (679 ms for 10 renders); `underEpic` walks the parent chain per item, so a deeper or cyclic-looking chain degrades sharply (a synthetic deep chain of the same size took ≈7 s per render). | Memoise `rows`, `split`, `byId` and the filter option lists on `[azure.items, dated, absenceEpicId, openOnly]`, and build one shared `byId`/`underEpic` map for the three builders (KB-09 and KB-27 were fixed the same way for other pages). | High (measured) |
| CR-S11-06 | Improvement | Medium | `src/pages/OnDemandInsights.tsx:153,163` with `src/components/InsightCharts.tsx:78,567,585` | Each chart's full aggregation runs on every render of the Insights tab, once per insight — and a second time for the ⓘ count line. Nothing on the render path is memoised, although the inputs (`shown`, `insight`, `currency`) are already memoised values. Opening the ⋯ menu, resizing, typing in the filter row or any parent re-render repeats `aggregate` over every row for every chart. | `<InsightView quiet page={shown} insight={insight} … />` and `<KpiCard page={shown} … />`; in `InsightCharts.tsx`: `const data = chartData(page, insight, currency)` (line 78), `const data = problems.length ? null : chartData(page, insight, currency)` (line 567), and `countLines(chartData(page, insight, currency))` in `ChartCountInfo` (line 585) — a third full pass when the ⓘ is mounted. `aggregate` → `prepare` → `filterRowsFor` is one full scan of `page.rows` per call. | Memoise `chartData` per (page rows, insight, currency) — e.g. `useMemo` in `InsightView`/`KpiCard` — and pass the already-computed `data` to `ChartCountInfo` instead of recomputing it. | High |
| CR-S11-07 | Improvement | Medium | `src/pages/PulseCheckPage.tsx:124,128-129` | In the Quarter / Half-year / Year view the release side is recomputed on every render while the work-flow side is memoised — inconsistent and the expensive half is the unmemoised one: `of(chosen.months)` and `of(before.months)` call `defaultStreamReleases` once per month of both periods (24 calls for a year), and the Year view adds `monthCounts(defaultStreamReleases(...))` per month again. | `const of = (months: string[]) => periodStreams(months.map((at) => defaultStreamReleases(store.state, azure.connectionProfiles, at)), months.map(windchillLines))` … `rows={periodComparison(of(chosen.months), of(before.months))}` and `cumulative = period.kind === 'year' ? cumulativeYear(chosen.months, chosen.months.map((at) => … monthCounts(defaultStreamReleases(…), …)), …) : undefined`, next to `const flow = useMemo(() => periodWorkFlow(…), [azure.items, monthsKey, absenceEpicId])` (line 220). Also `periodWorkFlow` itself runs `workFlow` once per month, each a full scan of `azure.items` that rebuilds its own `byId` map (`src/pulsePeriods.ts:65`, `src/pulseCheck.ts:34`) — 12 passes for a year. | Memoise `of(...)`/`cumulative` on `[store.state, azure.connectionProfiles, chosen.key]`, and let `periodWorkFlow` build `byId` once and pass it to `workFlow`. KB-27 lists exactly this class of cost on this page as fixed by caching per data set; these two paths are not cached. | High |
| CR-S11-08 | Improvement | Low | `src/azureInsights.ts:125,155,172,188-190` | Quadratic scans in the shared insight helpers. `timeWritingGaps` compares every Time Writing story with every Task and runs up to four regexes per pair (`timeWritingMonth` inside the inner loop); `azureInsights` scans all items per month Task, and filters with `Array.includes` over another array. `LastMonth` calls `timeWritingGaps` on every render without memoisation (`src/pages/PulseCheckPage.tsx:188`). | `storiesWithoutTask: stories.filter((story) => !finished(story) && !tasks.some((task) => task.parentId === story.id && timeWritingMonth(task.title) === month))`; `const storiesForMonth = items.filter(item => monthlyTasks.some(task => task.parentId === item.id))`; `const counted = monthlyTasks.filter(item => !absenceTasks.includes(item))`; `const groupTasks = monthlyTasks.filter(task => group.stories.some(story => story.id === task.parentId))`. Measured: `timeWritingGaps` ≈70 ms per call on a 20,520-item backlog with 500 Time Writing stories (351 ms for 5 calls). | Index the Tasks by `parentId` once (and the absence Tasks in a `Set`) before the loops; memoise the call in `LastMonth`. | High (measured) |
| CR-S11-09 | Open Item | Low | `src/pages/BacklogHealthPage.tsx:19-21,47-48` | Dead preference path: the per-tab column choice is read from a `localStorage` key that **nothing in the repository ever writes**, so `columnsByList` is always the built-in default and the comments ("Chosen columns per tab, in this browser", "the list's own columns (chosen before the table default)") describe behaviour the code no longer has. | `const columnsKey = (list: List) => 'demand-planning-health-columns:' + list` and `loadColumns` are the only uses; `grep -rn "demand-planning-health-columns" src/ tests/ e2e/ docs/` returns that one line only. `columnsByList` is created with `useState` and has no setter. | Either write the key when the table's Columns list changes, or drop `columnsKey`/`loadColumns`/`normalizeHealthColumns`'s stored-value branch and the comments, and let `DataTable`'s own preference carry the choice. | High |
| CR-S11-10 | Improvement | Low | `src/backlogHealth.ts:13` | The sort comparator allocates two arrays on every comparison, so each list sort allocates ~2·n·log n arrays (≈120,000 for a 20,000-row list). | `const byType = (a, b) => Number(isTimeWritingItem(a)) - Number(isTimeWritingItem(b)) || [...tracked].indexOf(a.workItemType) - [...tracked].indexOf(b.workItemType) || a.id - b.id` — `tracked` is a module-level `Set`. | Precompute an order map (`const order = new Map([...tracked].map((t, i) => [t, i]))`) outside the comparator. | High |
| CR-S11-11 | Weak Design | Low | `src/insightFilters.ts:138,148,150`, `src/pages/OnDemandInsights.tsx:385,417` | The viewer's filter choices are kept in a plain object indexed by column id and read without `Object.hasOwn`, so a column whose id matches an `Object.prototype` member (`toString`, `valueOf`, `constructor`) would return an inherited value where a `FieldChoice` is expected. No prototype **pollution** is possible — `readChoice` only accepts ids matching `/^[A-Za-z0-9][\w-]{0,39}$/`, which rejects `__proto__` — and today's reads degrade to "no filter" rather than throwing, so the impact is latent, not current. | `return setup.fields.every((column) => passesField(column, choice.fields[column.id], row, currencies[column.id]))` and `const value = choice.fields[column.id] ?? {}` with `fields: Record<string, FieldChoice> = {}` (line 66). | Build the maps with `Object.create(null)` or a `Map`, or guard the reads with `Object.hasOwn`. | Medium (reasoned, not reproduced — would need a column id equal to a prototype member) |
| CR-S11-12 | Improvement | Low | `src/components/BacklogTable.tsx:13-33` | The fit-to-screen observer writes the inline style of the very element (and body) it observes, and the second correction subtracts the remaining page overflow each time it runs; the only brake is the "same value" comparison. This is the classic shape of a ResizeObserver feedback loop, and the table can only shrink, never grow back within one pass. | `const observer = … new ResizeObserver(fit); observer?.observe(document.body); observer?.observe(element)` with `if (element.style.maxHeight !== height) element.style.maxHeight = height` and `if (over > 0) { const fitted = … parseFloat(element.style.maxHeight) - over …}`. Cleanup is correct (`observer.disconnect()`, `removeEventListener`). | Measure in a `requestAnimationFrame` and write at most once per frame, or observe a wrapper that the style does not resize. | Low (read from code; not verified in a browser — a UI/UX browser check would confirm whether "ResizeObserver loop" warnings or shrink-on-resize occur) |
| CR-S11-13 | Improvement | Low | `src/pages/PulseCheckPage.tsx:55` | A cast that lies about a possibly-missing value: `localStorage.getItem` returns `string \| null` and is cast straight to `Tab`. It is validated on the next expression, so there is no live defect. | `const saved = localStorage.getItem(tabKey) as Tab; return tabKeys.includes(saved) ? saved : 'releases'` | Keep the value as `string` and narrow with the `includes` check (`(tabKeys as string[]).includes(saved ?? '')`). | High |
| CR-S11-14 | Improvement | Low | `src/components/BuiltinInsights.tsx:54-56` | `saveLayout` reads `layout[moved].x/.y/.w/.h` without checking that the moved block is in the layout; if the grid ever reports an id it did not place, the save handler throws inside a `void`-swallowed promise (`run`) and the user sees nothing. | `const entry = dashboard.blocks.find(…), box = layout[moved]` then `` `… (column ${box.x + 1}, row ${box.y + 1})` ``; the surrounding `run = (action) => { void action().catch(() => undefined) }` discards the error. | Return early when `!box`, and surface the failure through `recordJob` as the other paths do. | Medium |

## 3. Checked and found sound (no finding)

- **WIQL injection**: there is **no** query construction anywhere in this slice. `src/azureInsights.ts` despite its
  name never builds a WIQL or OData string — it computes insights from already-fetched `AzureWorkItem[]`
  (`grep -i "wiql|odata|\$top"` over all 20 files: no match). So the slice contributes no WIQL surface; the
  escaping question belongs to the access layer (S02).
- **XSS**: `grep -rn "dangerouslySetInnerHTML" src/` → no match anywhere in `src/` (confirmed, not assumed).
  Azure titles, states and types reach React as text or as a `className` suffix
  (`BacklogTable.tsx:91,97`, `BacklogHealthPage.tsx:28`), which React escapes; `href` values come from
  app-built URLs (`src/azureRead.ts:235`, `src/sampleData.ts:77`), not from an Azure field, so no
  `javascript:` href is reachable from backlog data. Descriptions pass through `plainAzureText`
  (`src/backlogView.ts:20-29`), which strips tags before rendering as text. No SVG string interpolation in
  the slice.
- **CSV / export**: `healthCsv` and `columnsCsv` quote through `csvCell`, which prefixes formula-like cells
  (`src/csv.ts:4-6`); titles, descriptions and paths are therefore not spreadsheet-executable.
- **Stored configuration as a trust boundary**: every read-back path validates — `readChoice`
  (`insightFilters.ts:63-82`, id pattern, length and count caps), `normalizeInsightThresholds`
  (`insightThresholds.ts:41-47`, per-field range, integer months, amber<green), `readPulseStreams`
  (`pulseStreams.ts:11-22`, 200 names × 120 chars), `normalizeHealthColumns`, `normalizeBacklogColumns`,
  `parseTracker` + `checkTrackerUrl` (https, no credentials, `/sites|teams/…/*.xlsx`, no `..`),
  `parseInsights` (`src/onDemand.ts:752` validates `filter.from/to` against a month pattern, so
  `monthLabel`'s `monthNames[…]` index cannot go out of range from stored data). `Object.fromEntries` is used
  for the merges, which creates own properties only — no prototype pollution found (see CR-S11-11 for the
  remaining fragility).
- **Non-finite values reaching the UI**: every percentage in the slice guards its denominator —
  `insights.ts:12` (`pct` returns `null` when `whole <= 0`), `azureInsights.ts:108` (`utilization`),
  `builtinInsights.ts:52-53` (`num`/`util`), `onDemandInsights.ts:230-235,382-383,396-400`
  (`total ? value / total * 100 : 0`). `numberOf` rejects non-finite input, so the only `NaN` in the chart
  pipeline is the deliberate withheld-figure marker (`src/onDemand.ts:125-126`), which formats as
  "fewer than 3 people". I found no path that displays a computed `NaN`/`Infinity` as a real figure.
- **Secrets**: no PAT, token or credential is read, logged or stored by any file of the slice; the KPI tracker
  keeps only the file URL (and `checkTrackerUrl` rejects a URL carrying a user name or password).
- **On-prem writes**: the slice writes only to Git (`writeDashboard`, `writeKpiTracker`, `saveDefaults`, the
  page files) and never to an Azure DevOps server; `BacklogHealthPage` reads iterations only.
- **Listeners and timers**: the only subscriptions in the slice (`BacklogTable.useFitToScreen`,
  `BacklogHealthPage`'s iteration read) are cleaned up; no timers, no unbounded cache or log.
- **Types**: `npx tsc -b` exits 0; the casts in the slice are all narrowed immediately afterwards
  (`backlogHealth.ts:70`, `pulseCheck.ts:48` guarded by the `flowTypes.includes` check at lines 40/77,
  `insightThresholds.ts:44`, `insightFilters.ts:65-70`); no `any`, no `@ts-ignore`, no inline lint disable in
  any slice file; `pnpm lint` reports nothing for these 20 files. The `!` assertions I checked
  (`backlogHealth.ts:102`, `BacklogTable.tsx:117,119`, `insightFilters.ts:119-122`) are preceded by a real
  guard. Dependencies: the slice adds none (all imports are first-party plus `react`).

## 4. Re-checked documented issues

- `docs/KNOWN-ISSUES.md` **KB-81** (Insights tab still said "saved with Save to Git") — marked fixed; the code
  agrees: `src/pages/OnDemandInsights.tsx:124` says "Each change is saved to Git at once" and the Remove
  dialog (line 185) says "It is removed from Git at once". **Correctly closed.**
- **KB-86** (preview repeated long text) — marked fixed; the code agrees: the preview header is
  `PreviewHeading`/`KpiCard` with ⓘ and "Filtered" only (`OnDemandInsights.tsx:307-310`). **Correctly closed.**
- **LIM-35** (an older app drops `insightFilters` when it saves the page) — still accurate: the setup lives in
  the page file (`insightFilters.ts:23`, `OnDemandInsights.tsx:177-182`). **Still open, as stated.**
- **KB-09 / KB-27** (Insights workspace and Pulse Check froze; fixed by bucketing and per-data-set caches) —
  the caches they describe are outside this slice; the paths in CR-S11-05, CR-S11-06, CR-S11-07 and CR-S11-08
  were *not* covered by those fixes and are still unmemoised. Not a reopening of KB-09/KB-27, but the same
  class of cost in different code.
- `docs/CODE-REVIEW-BACKLOG.md` — none of its 13 findings names a file of this slice (its P1 items concern
  Time Writing drafts, month locks, the work-item editor, snapshot upload, SharePoint central storage, Feature
  closure and CI promotion). Nothing to confirm or close here.

## 5. Counts

By severity: High 2, Medium 5, Low 7 — total 14.
By category: Bug 3, Weak Design 2, Improvement 8, Open Item 1, Future Item 0.
