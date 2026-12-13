# S09 — Charts: elements, grid, size, options, chart components — Design Defaults review

Reviewer role: **Design Defaults** (`review-defaults`), independent review team (`docs/reviews/README.md`).
Slice: 17 files. Read only; nothing in `/home/user/Test` was changed.

## 1. Files read

| File | Coverage |
|---|---|
| /home/user/Test/src/chartColors.ts | read in full (59 lines) |
| /home/user/Test/src/chartEditor.ts | read in full (74) |
| /home/user/Test/src/chartElements.ts | read in full (293) |
| /home/user/Test/src/components/ChartElements.tsx | read in full (49) |
| /home/user/Test/src/chartGrid.ts | read in full (166) |
| /home/user/Test/src/chartLabels.ts | read in full (14) |
| /home/user/Test/src/components/chartLabels.tsx | read in full (25) |
| /home/user/Test/src/useDataLabels.ts | read in full (11) |
| /home/user/Test/src/chartSize.ts | read in full (211) |
| /home/user/Test/src/useChartSize.ts | read in full (59) |
| /home/user/Test/src/components/ChartSize.tsx | read in full (315) |
| /home/user/Test/src/chartUtils.ts | read in full (138) |
| /home/user/Test/src/components/ChartOptionsFields.tsx | read in full (221) |
| /home/user/Test/src/components/InsightCharts.tsx | read in full (587; lines 1–443 and 444–587 in two passes) |
| /home/user/Test/src/components/WorkloadCharts.tsx | read in full (230) |
| /home/user/Test/src/components/CumulativeReleasesChart.tsx | read in full (114) |
| /home/user/Test/src/cumulativeReleases.ts | read in full (89) |

Read for comparison (not part of the slice): `docs/REQUIREMENTS-SPECIFICATION.md` (CHT-01…CHT-56, CHT-70…CHT-83,
UI-17, QV-68, QV-69), `docs/UI-STANDARDS.md` §9 and §12, `docs/KNOWN-ISSUES.md`, `docs/CODE-REVIEW-BACKLOG.md`,
`docs/reviews/2026-11-23-design-defaults-review.md`, `src/tableDefaults.ts`, `src/App.css` (palette tokens),
`src/onDemand.ts` (`parseColors`, `paletteSize`), `src/onDemandInsights.ts` (`limitsFor`, `aggregate`, `blankInsight`,
`formatValue`), `src/businessTime.ts` (`utcToday`), `src/pages/PulseCheckPage.tsx:127-128`.

**Axis check first, because it is the most consequential group:** every value axis in this slice **starts at zero by
default**. `niceTicks` (`chartUtils.ts:10-15`) always begins at index 0 and `scale` (`InsightCharts.tsx:48-53`) forces
zero into the range (`Math.min(0, …)` / `Math.max(0, …)`), so no bar, column, line or Pareto chart defaults to a
truncated axis. The top tick always covers the largest value (step is the first of `[1,2,2.5,5,10]×10^n` that is
≥ max/count), negatives get a zero reference line (`InsightCharts.tsx:272, 396`), and a target line and trendline ends
are included in the range. **No High finding on axis defaults.**

## 2. Defaults register of the slice

`location | what it sets | default value | documented value | verdict`

| Location | What it sets | Default value | Documented as | Verdict |
|---|---|---|---|---|
| chartUtils.ts:10 | value-axis ticks | start at 0, 4 steps, nice steps 1/2/2.5/5/10×10ⁿ | CHT-16 "to scale"; InsightCharts.tsx:19 comment | OK |
| InsightCharts.tsx:48-53 | axis range | zero always in range; negatives get a 0 line | CHT-08, CHT-33 (axis includes target/trend) | OK |
| InsightCharts.tsx:209 / 317 / 440 | tick count | bar 2…5 by plot width; column 4; line 4 | not documented | OK (inconsistent, DEF-S09-07) |
| chartUtils.ts:8 / InsightCharts.tsx:45 | tick number format | "K" above 1,000 (built-in charts) vs above 10,000 (insight charts) | not documented | **Finding DEF-S09-07** |
| chartUtils.ts:10 | all-zero or non-positive max | ticks `[0, 1]` (an axis to 1 with no bars) | not documented | OK (see DEF-S09-10) |
| chartElements.ts:56 | data-label position | line `above`, pie `center`, stacked `center`, else `outsideEnd` | CHT-28 ("bars: total at the end; stacks centred; columns above; lines above; pie share in the ring") | OK |
| chartElements.ts:57 | label contents | `['percent']` for pie or Percent of total, else `['value']` | CHT-28 | OK |
| chartElements.ts:131,134 | label number format | short form (12.3K); percent 0 dp for pie, 1 dp otherwise; locale fixed `'en'` | CHT-28, CHT-06 (one decimal) | OK |
| chartElements.ts:58 | gridlines | bar `majorV`, pie none, else `majorH` | CHT-31 | OK |
| chartElements.ts:59 | legend position | pie `right`, else `top` | CHT-32 | OK |
| chartElements.ts:113-116 | title, axes, axis names, data table, trendline | title/axes/axis names on; data table off; trendline none | CHT-26, CHT-27, CHT-30, CHT-33 | OK |
| chartElements.ts:141,151,164 | label size model | 6.6 px/char, 1 line, names cut at 18 chars | CHT-29 | OK |
| chartElements.ts:144 | label collision | `keepApart` gap 1 px — **only used by the line chart's owner labels** | CHT-29 "never overlap" | **Finding DEF-S09-02** |
| chartElements.ts:166 | minor gridlines | 4 between majors (fifth of a major unit) | CHT-31 | OK |
| chartElements.ts:283,293 | grouped bars | ≤ 80 % of the band, ≤ 56 px per bar, 2 px gap; rows ≥ 30 px | CHT-40 | OK |
| tableDefaults.ts:25 + useDataLabels.ts:8 | shared Data labels default | **off** | UI-17 "off unless set" | OK (re-checked; comment at tableDefaults.ts:23 says the opposite, DEF-S09-09) |
| chartLabels.ts:14 | per-chart Data labels | the viewer's own choice wins over the owner's and the shared default | UI-17, CHT-28 | OK |
| chartLabels.ts:3, useChartSize.ts:15 | where the choices live | browser `localStorage` (sizes also personal views in Git) | UI-17 "kept per computer", CHT-18 | OK (nothing personal shared) |
| ChartOptionsFields.tsx:178 | owner's Data labels pick | "As each viewer chooses (**off** unless they turn them on)" | the shared default can be **on** (UI-17) | **Finding DEF-S09-06** |
| chartSize.ts:18-21 | grid | 12 columns, rows of 40 px, 18 px gaps, max 30 rows | CHT-43, CHT-45 | OK (UI-STANDARDS §9 says 6 columns — DEF-S09-05) |
| chartSize.ts:29,34 | size presets | ⅓/½/⅔/Full = 4/6/8/12 cols; S/M/L = 6/8/12 rows (pie 5/6/9; table 4/4/4; KPI 3/3/3) | CHT-44, CHT-45 | OK |
| chartSize.ts:31,75-82 | drawing height factor | 0.75 / 1 / 1.5, in proportion beyond, floor 0.4 | CHT-16, CHT-45 | OK |
| chartSize.ts:41 | minimum panel | KPI 2×3, chart/pie 3×5, table 4×4 | CHT-45 | OK |
| chartSize.ts:43,46 | breakpoints | 1 column below 720 px screen or 560 px grid; 6 columns below 880 px | CHT-46 | OK |
| chartSize.ts:197-202 | factory sizes | insights/dashboard 6×8 (half, Medium); built-in 12×8 (full, Medium); KPI card 3×3 | CHT-11, CHT-19, CHT-51 | OK |
| chartSize.ts:204-205 | KPI card choices | widths 2, 3; heights 3…12 rows | CHT-52 | OK |
| chartSize.ts:110 | stored grid box | x clamped 0…11, y 0…500, size clamped to the minimum | CHT-50 | OK |
| chartSize.ts:149-150 | presets left out when writing | width `half`, height `medium` assumed the default regardless of kind/factory | CHT-22, CHT-50 | OK for today's callers (pairFactory) |
| chartSize.ts:156-160 | size precedence | viewer > owner/shared > factory, field by field | CHT-17, CHT-18, CHT-48 | OK |
| chartSize.ts:190, 184 | handle snapping | whole rows (40 px + 18 px gap) and whole columns | CHT-49 | OK (§9 still says "snaps to the presets" — DEF-S09-05) |
| useChartSize.ts:20 | stored own sizes kept | the first 500 entries, silently | not documented | OK (Low, noted below) |
| useChartSize.ts:30-34 | View as | sizes kept in memory only, never saved | CHT-18 (VAS read-only) | OK |
| ChartSize.tsx:38-40 | grid width before measuring | SSR 1200 px, else `window.innerWidth − 280` | not documented | OK (Low, noted below) |
| ChartSize.tsx:148 | resize handle shown | whenever `onResize` is given and the grid has > 1 column | CHT-18, CHT-46 | OK |
| ChartSize.tsx:213, 251 | handle/grip on blur | **keeps** the change (in Arrange mode: saved for everyone) | CHT-49 names Enter keeps / Escape cancels only | **Finding DEF-S09-04** |
| ChartSize.tsx:283 | "Same height as the other charts in its row" | unticked | CHT-55 | OK |
| chartGrid.ts:90-111 | layout without places | KPI cards first at the top, then two half-width charts per row | CHT-20 (retired), CHT-43, CHT-51 | OK |
| chartUtils.ts:32,39 | chart drawing width | fallback 640 px; measurements below 200 px ignored | CHT-16 "the page never scrolls sideways" | **Finding DEF-S09-03** |
| chartUtils.ts:51-52, App.css:90,104 | palette and "Other" | `--viz-series-1…5` in order, then `--viz-other` | CHT-09, UI-STANDARDS §9 | OK as the fixed measure palette |
| InsightCharts.tsx:28-34 | colour of an extra/unmapped series | **palette wraps** (`list[at % list.length]`) — two values get the same colour | CHT-09 "values not pinned take the palette colours not pinned"; CHT-01 "at most 5 stack colours" | **Finding DEF-S09-01** |
| chartColors.ts:11-15 | palette hex copies + contrast bar | copies of the CSS tokens; 3:1 minimum warned for own colours only | CHT-41, CHT-42 | **Findings DEF-S09-08 (drift), DEF-S09-11/12 (the palette itself)** |
| chartColors.ts:37 | `pinHex` theme | `'light'` (the swatch and picker always show the light hex) | CHT-41 | OK |
| chartUtils.ts:70, WorkloadCharts.tsx:152 | Pareto threshold | 80 % | CHT-12, QV | OK |
| InsightCharts.tsx:344,399 vs WorkloadCharts.tsx:178,189 | Pareto cumulative line colour | `--viz-series-2` (insights) vs `--viz-capacity` (built-in) | §9 "colours of measures are the same everywhere" | **Finding DEF-S09-13** |
| InsightCharts.tsx:173, 290, 420, 489; WorkloadCharts.tsx:47,108,155,204 | Table / Chart toggle | **Chart** (`useState(false)`), in all eight charts | §9 (toggle required) | OK |
| WorkloadCharts.tsx:17 | `ChartFrame` legend place | `'top'` — an empty `<ul aria-label="Legend">` for donuts and for Legend: None | CHT-32 | **Finding DEF-S09-14** |
| InsightCharts.tsx:494,499,527 | pie negatives / zero slices | left out, with a line saying so | CHT-02, OND | OK |
| onDemandInsights.ts:336 + InsightCharts.tsx:446 | a period with no rows | **0** for Count/Sum (the line runs through zero), a **gap** for Average/Min/Max | CHT-03 ("also periods without rows") | OK (out of slice) |
| cumulativeReleases.ts:63-67 | missing months | months up to the current one: 0; later months: `null` → the line stops | QV-68 | OK |
| cumulativeReleases.ts:74 | panel switches | Per stream on, All streams off, Month sum on | QV-69 | OK (re-checked) |
| cumulativeReleases.ts:53-55 + PulseCheckPage.tsx:128 | which month is "current" | from `utcToday()` (UTC, not the client's time zone or locale) | QV-68 | OK (Low, noted below) |
| chartUtils.ts:5-7 | month labels | `Intl` with the fixed locale `'en'`, months parsed at local midnight | — | OK (no client-locale drift) |
| chartElements.ts:131,134; onDemandInsights.ts:419 | numbers in labels/ticks | `toLocaleString('en', …)` — fixed locale | — | OK |
| ChartOptionsFields.tsx:60,65,83,90,96,97,105 | chart options | dates by month; Show "as usual" (pie 5, bars 20, table all); Horizontal bars; Stacked; Running total off; Percent of total off; KPI as Card | CHT-01, CHT-03, CHT-04, CHT-05, CHT-06, CHT-37, CHT-40 | OK |
| ChartOptionsFields.tsx:100 | target line | empty (no target) | CHT-08 | OK |
| ChartOptionsFields.tsx:138 | a value's colour | "Default" (palette order), own colour never refused, warning only | CHT-09, CHT-41, CHT-42 | OK |
| chartEditor.ts:15-21 | editor tabs | Data first; Elements only for a chart kind; no Format for a dashboard KPI tile | CHT-70, LIM-61 (tab not remembered) | OK (LIM-61 still true) |
| onDemandInsights.ts:63-64 (out of slice, read by ChartOptionsFields) | a new chart | type `bar`, measure `Count of rows`, **first** eligible category column pre-selected, no second field | CHT-01; §12 says pre-select only when there is exactly one sensible value | out-of-slice; noted under "Not covered" |

## 3. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| DEF-S09-01 | Weak Design | Medium | src/components/InsightCharts.tsx:28-34 | The chart palette **wraps** by default: once more than five coloured buckets are drawn, two values get exactly the same colour, with nothing (dash, pattern, label) to tell them apart. Reachable without touching colours: a pie with Show = Top 10/15/20 + Other, or a page whose owner set All categories. The project's own Year chart does it better (a 6th stream gets the same colour **dashed**). | `const list = free.length ? free : epicSlots; const color = list[at % list.length]; at++` — for 10 slices, slices 6…10 repeat colours 1…5; `CumulativeReleasesChart.tsx:17-18` `streamColor = epicSlots[index % …]` **plus** `dashed(index) = index >= epicSlots.length`. Trigger: a pie insight on a column with 10 distinct values, Show = "Top 10 + Other". | Beyond five buckets either fold the rest into `--viz-other` (as the stacks/lines do via `maxSeries: 5`) or vary the mark (pattern/dashed outline) as the Year chart does; never two identical fills in one plot. | High |
| DEF-S09-02 | Bug | Medium | src/components/InsightCharts.tsx:469; src/components/InsightCharts.tsx:518 | With the **default (plain) data labels** — the ones a viewer gets from the Data labels box — labels are drawn with **no collision check**, so they overlap. CHT-29 requires that data labels never overlap. Only the owner-customised line labels go through `keepApart`/`inside` (line 448). | Line chart, plain path: `labels[0] && el.plain && count <= 24 && data.values.map(… <text … y={y(row[col]!) - 9}>` — one label per point **per series**; two series with close values at the same period draw both numbers on top of each other. Pie, plain path: `arc.share >= 6 && <text … x={cx + radius*cos(angle)} …>` — every slice of ≥ 6 % is labelled at the ring's middle, so a pie with many 6–10 % slices (Show = All) overlaps. Trigger: a two-series line insight whose series are within ~10 px of each other, Data labels on. | Put the plain labels through the same `keepApart`/`inside` filter as the custom ones (the helper already exists and is pure). | High |
| DEF-S09-03 | Bug | Medium | src/chartUtils.ts:32-47 | The drawing-width default makes a chart wider than its panel: the measured width is **ignored below 200 px** and the fallback stays **640 px**, so a chart at its documented minimum size draws a 640 px SVG inside a ~180 px panel — the page then scrolls sideways, which CHT-16 forbids. | `export function useElementWidth<T>(fallback = 640)` … `const measured = Math.round(element.getBoundingClientRect().width); if (measured >= 200) setWidth(measured)`. Trigger: a chart resized to its minimum 3 of 12 columns (`minSize.chart = { w: 3 }`, chartSize.ts:41) on a grid of ~880 px (the 12-column threshold, chartSize.ts:46): 3 × (880 − 11×18)/12 + 2×18 ≈ 206 px panel, i.e. under 200 px inside the panel's padding → width stays 640. | Keep the last good width only while it is plausible (e.g. ignore 0, accept ≥ 40 px), or clamp the drawing to the measured panel width. | High (arithmetic traced; the exact panel padding not measured in a browser) |
| DEF-S09-04 | Weak Design | Medium | src/components/ChartSize.tsx:213, 251 (with 83-99) | **Losing focus writes for everyone.** The resize handle and the move grip default to `finish(true)` on `blur` and on `onLostPointerCapture`; in Arrange mode `finish(true)` calls `onLayout(…)`, which saves the layout to Git for everyone — with no confirmation. UI-STANDARDS §12 asks that a default never writes for or shares with others, and CHT-49 names only **Enter** (keeps) and **Escape** (cancels). | `onKeyDown={key} onBlur={() => { if ((active || local) && !drag.current) finish(true) }}`; `finish` → `if (arranging && onLayout) { … onLayout(layout, changedPanels(full, layout), done.id, 'resize'); setSaid(\`… saved for everyone\`) }`. Trigger: in Arrange charts, focus the handle, press ↓ once, then Tab away — the new height is saved for everyone. | In Arrange mode treat blur as cancel (or require Enter), as the requirement states; keep blur-commits for a viewer's own size only. | High |
| DEF-S09-05 | Open Item | Low | docs/UI-STANDARDS.md §9 (lines 283-290) vs src/chartSize.ts:18, 184-190 | The approved UI standard still documents the **6-column** chart grid and a handle that **"snaps to the presets"**; the code has a 12-column grid (6 only on a medium-wide screen) snapping to whole columns and rows. CHT-43/CHT-49 superseded this and CHT-21 is retired, but §9 — the document every UI change is checked against — was not updated in the same change, as CLAUDE.md requires. | §9: "takes **Width ⅓ / ½ / ⅔ / Full** of the 6-column chart grid"; "a pointer drag snaps to the presets with a dashed outline". Code: `export const gridColumns = 12`; `snapWidth(…)` → `span * (gridColumns / cols)`; `snapHeight(from, dy, unit = rowUnit …)`. | Update §9 (and its Resize-handle bullet) to the 12-column grid and column/row snapping. | High |
| DEF-S09-06 | Bug | Low | src/components/ChartOptionsFields.tsx:178 | The owner's Data-labels option claims a default that the app does not guarantee: "As each viewer chooses (**off unless they turn them on**)". When a Tool Owner sets the shared default on (Admin → Table & chart defaults → Data labels, `tableDefaults.chartDataLabels`), that choice means labels are **on** for every viewer. | `<option value="">As each viewer chooses (off unless they turn them on)</option>` vs `useDataLabels` → `const shared = useTableDefaults().chartDataLabels` and `chartLabelsOn(own, chart, owner ?? shared)`; `TableDefaultsPanel.tsx:39` lets an Admin set it. | Word it after the real default: "As each viewer chooses (the shared default of Table & chart defaults)". | High |
| DEF-S09-07 | Improvement | Low | src/components/InsightCharts.tsx:45 vs src/chartUtils.ts:8 | The same number reads differently on two kinds of chart because two default tick formats exist: insight charts shorten to "K" only from **10,000**, the built-in charts from **1,000**. The default tick count also differs by chart type (bar 2…5 by width, column and line a fixed 4). | `const tick = (value) => Math.abs(value) >= 10000 ? \`${Number((value / 1000).toFixed(1))}K\` : formatValue(value)` vs `export const compactNumber = (value) => value >= 1000 ? … 'K' …`; `scale(min, max, Math.max(2, Math.min(5, Math.floor(plotWidth / 80))))` vs `scale(min, max, 4)`. | One shared tick formatter and one rule for the tick count. | High |
| DEF-S09-08 | Weak Design | Low | src/chartColors.ts:10-14 (with src/App.css:90, 104) | The palette and the chart background are **copied** into TypeScript constants; nothing ties them to the CSS tokens. If a token changes, the contrast warning (CHT-42) and the label text colour (`labelOn`) silently judge the old colours. | `export const chartBackground = { light: '#ffffff', dark: '#171a21' }`; `paletteHex = { light: ['#2a78d6', …], dark: [ … ] }` — the same literals as `:root{--viz-series-1:#2a78d6…}`. No test compares them (`tests/chart-colors.test.mjs` only uses `paletteHex` itself). | Add a test that parses `App.css` for the `--viz-series-*` and `--surface` values and compares them with `paletteHex` / `chartBackground` (the repo already parses CSS in `tests/theme.test.mjs`). | High |
| DEF-S09-09 | Improvement | Low | src/tableDefaults.ts:23 (read by src/useDataLabels.ts:8) | A comment states the opposite of the default it documents: "charts start with their values written on them", while the default is `chartDataLabels: false`. | `chartDataLabels: boolean // UI-17: charts start with their values written on them (each chart can switch its own)` and, two lines below, `chartDataLabels: false`. | Reword: "charts start without their values; a Tool Owner can turn them on for everyone". | High |
| DEF-S09-10 | Weak Design | Low | src/chartUtils.ts:10-11 | `niceTicks` falls back silently for a non-positive maximum: it returns `[0, 1]`, an axis up to 1 with no bars and no message. Only `scale` guards negatives; every direct caller has to remember `Math.max(1, …)`, and each one does so by hand. | `export function niceTicks(max: number, count = 4) { if (!(max > 0)) return [0, 1] …`; callers `WorkloadCharts.tsx:58, 115`, `CumulativeReleasesChart.tsx:30` each wrap with `Math.max(1, …)`. | Make the guard explicit in the signature (e.g. a `floor` argument), or return an empty-state marker the chart can show as "no values yet". | High |
| DEF-S09-11 | Improvement | Low | src/chartColors.ts:11-15 with src/App.css:90, 104 | The **default palette fails, in the light theme, the very 3:1 bar the app warns users about for their own colours** (CHT-42, `minContrast = 3`). Computed with the app's own `contrast()` against `chartBackground.light` (#ffffff): series 3 #1baf7a **2.82:1**, series 4 #eda100 **2.17:1**, series 5 #e87ba4 **2.69:1**, `--viz-other` #a8a7a0 **2.41:1** (series 1 4.42, series 2 3.20). The dark theme is fine (4.4–5.7) except `--viz-other` 2.68. | Values computed by running `chartColors.ts`'s `luminance`/`contrast` formulas over the literals of `paletteHex` and `App.css:90,104`; `export const minContrast = 3` and `contrastWarning` refuse nothing but warn below 3:1. | Darken slots 3–5 and `--viz-other` in the light theme to ≥ 3:1, or state in CHT-42 why the built-in palette is exempt. | High |
| DEF-S09-12 | Improvement | Low | src/chartUtils.ts:51-52; src/App.css:91, 105 | Colour-blind distinguishability of the default palette: in the **dark** theme series 3 (#199e70) and series 5 (#d55181) simulate to almost the same colour for deuteranopia; and the charts rely on fill colour alone (bars, slices, stacks have no pattern, lines no dash) with the legend as the only key. | Vienot-style deuteranopia simulation of the five dark tokens gives a 3-5 separation of ≈ 3.9 (next closest pair ≈ 9.0; the light theme's worst pair is ≈ 18.3). Code: `epicSlots = ['var(--viz-series-1)' … ]`, used as plain `fill`/`stroke` everywhere in this slice. | Re-pick slot 5 (or slot 3) for the dark theme and keep the simulated separation comparable to the light theme; keep direct labels or the data table reachable so colour is never the only channel. | Medium (simulation, not a measured user test) |
| DEF-S09-13 | Improvement | Low | src/components/InsightCharts.tsx:344, 399-400 vs src/components/WorkloadCharts.tsx:178, 189-190 | The same measure has two default colours: the Pareto's **cumulative share** line is `--viz-series-2` on an insight Pareto and `--viz-capacity` on the built-in Pareto. UI-STANDARDS §9 requires one colour per measure everywhere. | `<LegendLine color="var(--viz-series-2)" label="Cumulative share (%)" />` … `stroke="var(--viz-series-2)"` vs `<LegendLine color="var(--viz-capacity)" label="Cumulative share" />` … `stroke="var(--viz-capacity)"`. | Pick one token for "cumulative share" and use it in both Paretos. | High |
| DEF-S09-14 | Improvement | Low | src/components/WorkloadCharts.tsx:17-19 | `ChartFrame`'s legend default is `'top'`, so a chart that passes `legend={null}` still renders an empty labelled list — `<ul class="viz-legend" aria-label="Legend">` with no items. Both donuts do this, and a pie whose owner chose **Legend: None** gets it too (the pie never passes `legendAt`). | `legendAt = 'top'` … `{legendAt === 'top' && <ul className="viz-legend" aria-label="Legend">{legend}</ul>}`; `InsightCharts.tsx:511` `<ChartFrame legend={null} table={table} …>` (no `legendAt`), `WorkloadCharts.tsx:217` the same. | Render the list only when there is something in it, and pass the pie's `el.legend` to `ChartFrame`. | High |

**Counts** — by severity: Medium 4, Low 10 (Critical 0, High 0). By category: Bug 3, Weak Design 4, Improvement 6, Open Item 1, Future Item 0.

### Re-checked entries of the backlog and known issues (never assumed)

* `docs/CODE-REVIEW-BACKLOG.md` — **no row touches charts, chart sizes, colours or labels** (searched for chart/label/legend/palette/colour); nothing to re-check.
* `docs/KNOWN-ISSUES.md` **LIM-61** ("the chart pop-up always opens on Data; the tab opened last is not remembered") — still true: `chartEditor.ts:15-21` always returns `data` first and keeps no "last tab". Still open, and it is the one place where the code knowingly departs from UI-STANDARDS §12 ("the last choice is remembered per page").
* `docs/KNOWN-ISSUES.md` **KB-83** (labels running out of the chart) — the fitting code is present and used (`chartUtils.ts:104-124`, `chartLabels.tsx:12, 22`); fixed as recorded.
* `docs/KNOWN-ISSUES.md` **KB-89 / CHT-55-56** (charts in a row of different heights) — present: `matchRowHeights` (`chartGrid.ts:161`), the row checkbox (`ChartSize.tsx:290`) and the stretched bar rows (`InsightCharts.tsx:196`); fixed as recorded.
* `docs/KNOWN-ISSUES.md` **LIM-36, LIM-41, LIM-46** (older apps read the nearest presets) — the write-back still emits `size`/`height` beside `grid` (`chartSize.ts:143-152`); as recorded.
* `docs/reviews/2026-11-23-design-defaults-review.md` rows for this slice — "Chart data labels | off unless set" and "Pareto 80 % / chart width 640 px / Epic colours 5" are **still accurate** (`tableDefaults.ts:25`, `chartUtils.ts:32, 51, 70`); the 640 px row is accurate but, per DEF-S09-03, not safe at the minimum panel size.
* `docs/reviews/2026-11-29-streams-epics-independent-review.md` "Cumulative switches | per stream on, all off, sums on" — **still accurate** (`cumulativeReleases.ts:74`); that review lists `CumulativeReleasesChart` as *not* fully read, so this slice closes that gap.

### Safety of the defaults (opt-in, narrowest right, nothing personal shared)

* Nothing in this slice shares personal data. The viewer's own label and size choices stay in `localStorage` / that
  person's `personal-views` entry (`chartLabels.ts:3`, `useChartSize.ts:15, 34`), never in the page or dashboard file;
  `chart-size:` keys are pattern-checked (`chartSize.ts:193`), View as never saves (`useChartSize.ts:31, 41, 54`).
* Writing for everyone always needs a right **and** an action: `canSetDefault && !viewOnly && views`
  (`ChartSize.tsx:305`), `canMove = canMove && arranging && cols === 12 && Boolean(onLayout)` (`ChartSize.tsx:52`),
  `SizeDialog` with an explicit "Save to Git". The one place where a default writes for everyone without an explicit
  confirmation is the blur-commit of DEF-S09-04.
* Reading a file is defensive by default: unknown element keys, positions, contents, gridlines, legends, sizes and grid
  boxes are dropped or clamped (`chartElements.ts:65-93`, `chartSize.ts:86-111`), and a value equal to its default is not
  written back (`chartElements.ts:92`, `chartSize.ts:134`) — a chart nobody changed stays byte-for-byte as before.

## 4. Not covered

* **The default chart type and measure of a new chart** live outside the slice (`src/onDemandInsights.ts:63-64`:
  `type = 'bar'`, `measure: 'count'`, and the **first** eligible column pre-selected as Categories). I judged them only
  against §12's "pre-select when there is exactly one sensible value" — pre-selecting the first of several columns looks
  like a departure, but the file belongs to another slice, so I raise no finding here: it is for the On-Demand/Insights
  reviewer to confirm.
* **Category order depends on the client locale** — `aggregate` sorts with `localeCompare(a.key, undefined, …)`
  (`src/onDemandInsights.ts:318`, out of slice), so two viewers with different browser locales can see categories (and
  therefore palette colours by position) in a different order. Not verified beyond reading the call; out of slice.
* **Rendered appearance** — overlap (DEF-S09-02), the 640 px overflow (DEF-S09-03) and the palette's readability
  (DEF-S09-11/12) were judged from the code and from computations with the app's own formulas, not from a browser or a
  screenshot; a `pnpm test:e2e` run or a screenshot at a 3-column panel and at 10 pie slices would confirm them.
* I ran **no** test suite: every finding is traced in the code, and the brief's checks (`pnpm test`, `tsc -b`) would not
  prove or disprove any of them (no existing test asserts label non-overlap, panel-vs-SVG width or palette contrast).
* `src/useChartSize.ts:20` (only the first 500 stored sizes are read) and `src/components/ChartSize.tsx:38`
  (`window.innerWidth − 280` assumes the menu is open) are silent fallbacks I judged harmless; they are in the register
  without a finding.
* The UTC-based "current month" of the Year chart (`cumulativeReleases.ts:53-55` with `utcToday()`) leaves the current
  month empty for up to a few hours for users east of UTC on the 1st. Deliberate and consistent (one clock for
  everyone), so no finding; stated here for completeness.
