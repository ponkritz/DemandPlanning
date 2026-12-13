# S09 — Charts · Tester review (read-only)

## 1. Files read

Source (all read in full):

| File | Lines | Status |
| --- | --- | --- |
| src/chartColors.ts | 59 | read in full |
| src/chartEditor.ts | 74 | read in full |
| src/chartElements.ts | 293 | read in full |
| src/components/ChartElements.tsx | 49 | read in full |
| src/chartGrid.ts | 166 | read in full |
| src/chartLabels.ts | 14 | read in full |
| src/components/chartLabels.tsx | 25 | read in full |
| src/useDataLabels.ts | 11 | read in full |
| src/chartSize.ts | 211 | read in full |
| src/useChartSize.ts | 59 | read in full |
| src/components/ChartSize.tsx | 315 | read in full |
| src/chartUtils.ts | 138 | read in full |
| src/components/ChartOptionsFields.tsx | 221 | read in full |
| src/components/InsightCharts.tsx | 587 | read in full (two passes: 1–443, 444–587) |
| src/components/WorkloadCharts.tsx | 230 | read in full |
| src/components/CumulativeReleasesChart.tsx | 114 | read in full |
| src/cumulativeReleases.ts | 89 | read in full |

Tests (all read in full): `tests/chart-colors.test.mjs` (119), `tests/chart-editor.test.mjs` (69),
`tests/chart-elements.test.mjs` (148), `tests/chart-grid.test.mjs` (206), `tests/chart-labels.test.mjs` (23),
`tests/chart-options.test.mjs` (193), `tests/chart-resize.test.mjs` (127), `tests/cumulative-releases.test.mjs` (101),
`e2e/chart-editor-tabs.e2e.mjs` (260), `e2e/chart-elements.e2e.mjs` (233), `e2e/chart-grid.e2e.mjs` (399),
`e2e/chart-options.e2e.mjs` (223), `e2e/chart-resize.e2e.mjs` (317), `e2e/cumulative-releases.e2e.mjs` (132).

Also read for evidence (not part of the slice): `tests/monthly-hours.test.mjs` (the only test of
`src/chartUtils.ts`), `src/onDemand.ts:116,175-176` (`isHexColor`, `parseColors`), `src/App.css:90-106`,
`src/index.css:2,13`, `e2e/fixtures/windchill-export.csv`, `docs/REQUIREMENTS-SPECIFICATION.md` (CHT-09, CHT-41…CHT-56),
`docs/TEST-PLAN.md` §6/§7 rows for CHT-09/41/42, `docs/KNOWN-ISSUES.md`, `docs/CODE-REVIEW-BACKLOG.md`.

### What I ran (read-only)

- `node --experimental-strip-types --test` on the eight unit test files of the slice: **46/46 pass**.
- **Mutation experiments in the scratchpad only** (`/tmp/claude-0/s/308997833259/scratchpad/mut`, a copy of `src/`
  plus copies of three test files; nothing under `/home/user/Test` was touched). Each mutation was applied, the three
  copied test files were run, then the file was restored. Result (fail = tests caught it):

| Mutation (in the scratch copy) | Caught? |
| --- | --- |
| `cumulativeReleases.ts:60` `countOf` sums duplicates → takes the first entry | **no** |
| `cumulativeReleases.ts:58` name key `trim().toLowerCase()` → raw name | **no** |
| `cumulativeReleases.ts:58` names also collected from months after the current one | **no** |
| `cumulativeReleases.ts:66` All-streams sum `?? 0` → `?? 1` for empty months | **no** |
| `cumulativeReleases.ts:54` `today.slice(0,7)` → `today` | **no** |
| `cumulativeReleases.ts:55` `month <= current` → `month < current` | yes |
| `chartGrid.ts:32` upward-slide loop deleted | yes (4 tests) |
| `chartGrid.ts:96` `x` no longer clamped to `cols - w` | **no** |
| `chartGrid.ts:73` flow leaves one gap column | yes |
| `chartGrid.ts:164` `matchRowHeights` tallest → shortest | yes |
| `chartColors.ts:23` WCAG luminance weights 0.2126/0.7152/0.0722 → 0.25/0.70/0.05 | **no** |
| `chartColors.ts:32` `normalizeHex` stops trimming | yes |
| `chartColors.ts:46` `< minContrast` → `<= minContrast` | **no** |
| `chartSize.ts:46` medium-grid threshold 880 → 900 px | **no** |
- Behaviour probes against the real sources (scratch script `probe.mjs`) for the boundaries below; outputs quoted in
  the evidence column.

### Re-checked entries of KNOWN-ISSUES / CODE-REVIEW-BACKLOG that touch this slice

- **KB-83** (labels ran out of the chart) — fixed in code (`fitLabel`, `charsIn`, `WrappedLabel`) and covered
  (`chart-resize.test.mjs` CHT-23 test, `chart-resize.e2e.mjs` label-inside-chart check). Correctly closed.
- **KB-88 / KB-89** (clipped ⋯ menu, heights of a row) — `menuPlace` and `matchRowHeights` covered by
  `chart-grid.test.mjs` and `chart-grid.e2e.mjs` TC-CHT-41/42. Correctly closed.
- **KB-101** (value kept "Count of rows") — `valueText`/`ownValueName` are used in `InsightCharts.tsx:147-158`; the
  data-table/legend naming is asserted in `chart-elements.e2e.mjs:124`. Closed.
- **KB-234** (the Pulse Check Year E2E failed from 1 Dec 2026) — the fix is present
  (`cumulative-releases.e2e.mjs:67-69` guards the "December empty" assertion by the real date). See TST-S09-14 for what
  the guard now leaves unasserted.
- **LIM-36, LIM-40, LIM-41, LIM-46, LIM-61, LIM-66** (older-app behaviour and the cumulative double count) — all
  consistent with the code I read. LIM-36/LIM-41's "an older app reads the nearest preset" is only "tested" against a
  fake inside the test file (TST-S09-10).
- `docs/CODE-REVIEW-BACKLOG.md` contains **no** entry matching chart, colour, grid, label, resize, pareto, donut or
  pie (`grep -niE` returned nothing), so none of its 13 findings touches this slice.

## 2. Function-to-test map

"none" means no test calls it, directly or through another function whose result depends on it in an asserted way.

### src/cumulativeReleases.ts
| Export / branch | Proven by |
| --- | --- |
| `windchillLinesOf` | `cumulative-releases.test.mjs:63` (through `periodStreams`), `:40` (through `completedOf`) — only the "view + source present" branch; the `view ? … : undefined` / missing-source branch: **none** |
| `monthCounts` | `cumulative-releases.test.mjs:85` |
| `completedOf` | `cumulative-releases.test.mjs:40,62,96` |
| `yearMonthsOf` | `:29,82,83` |
| `cumulativeYear` — happy path, elapsed, excluded | `:45-58, :72-83` |
| `cumulativeYear` — duplicate names in one month (`countOf` reduce) | **none** (mutation survived) |
| `cumulativeYear` — name key `trim().toLowerCase()` merging | **none** (mutation survived) |
| `cumulativeYear` — stream seen only after the current month | **none** (mutation survived) |
| `cumulativeYear` — `line.monthly[index] ?? 0` for empty months in the All-streams sum | **none** (mutation survived) |
| `cumulativeYear` — non-finite / negative counts, `months: []` | **none** |
| `cumulativeViewKey` | **none** |
| `defaultSwitches`, `readSwitches` | `:89-92` (good: objects, arrays, non-booleans) |
| `completedRows` | `:96-100`; empty `months`, `today` before every month: **none** |

### src/chartGrid.ts
| Export / branch | Proven by |
| --- | --- |
| `overlaps` | indirectly through `noOverlap` (`chart-grid.test.mjs:14`); never asserted on its own (edge-touching boxes): **none** |
| `compact` (incl. `settle`, card band, card push-right) | `chart-grid.test.mjs:102, :145-183` |
| `packLayout` 12 cols / 6 cols / 1 col, unplaced flow, cards | `:41-67, :72-76 (chart-resize.test.mjs), :151-178` |
| `packLayout` x-clamp `Math.min(cols - w, …)` | **none** (mutation survived) |
| `movePanel` / `stepMove` / `resizePanel` with `cols ≠ 12` | **none** |
| `movePanel` / `stepMove` / `resizePanel` / `matchRowHeights` with an unknown id | **none** (probe: they return the layout / `null`, as documented) |
| `stepMove` arrows + non-arrow key | `:85-92` |
| `changedPanels` | `:74` |
| `layoutRows` | **none** directly (only inside `packLayout`) |
| `rowOf`, `matchRowHeights` (incl. explicit `h`) | `:188-192` |

### src/chartSize.ts
| Export | Proven by |
| --- | --- |
| `presetSize`, `heightRows`, `heightFactorOf` (6/8/12 rows, `table`), `factoryOf`, `cardFactory` | `chart-grid.test.mjs:17-27, :146` |
| `heightFactorOf` lower clamp `Math.max(0.4, …)` and h > Large | **none** (probe: `heightFactorOf(1) = 0.4`, `heightFactorOf(40) = 5`) |
| `clampSize` (kpi/chart/table, max), `kindOf`, `nearestWidth`, `nearestHeight` | `:29-36, :147` |
| `clampSize` with `cols < 12` | **none** (probe: `clampSize({w:9,h:8},'chart',6) = {w:6,h:8}`) |
| `gridColsFor` | `:38` — the 880 px boundary: **none** (mutation 880→900 survived) |
| `parseChartSize`, `storedSize`, `parseGridBox`, `sizeFromOptions`, `withSizeOptions`, `withGridBox` | `chart-grid.test.mjs:56-58, :105-121`; `chart-resize.test.mjs:14-26, :54-56` |
| `parseChartSize` rounding / `w < 1` | **none** (probe: `{w:2.6,h:5.4} → {w:3,h:5}`, `{w:0,h:0} → undefined`) |
| `resolveChartSize` | `chart-resize.test.mjs:47-52` |
| `stepSize` (incl. `cols = 6`), `snapWidth`, `snapHeight`, `spanWidth`, `sizeText` | `chart-resize.test.mjs:18-20, :80-99` |
| `snapHeight` lower clamp | **none** (probe: `snapHeight(2,-500) = 1`) |
| `chartSizeKey`, `insightChartId`, `blockChartId`, `builtInCharts` | `chart-resize.test.mjs:58-62` |
| `exactWidth`, `exactHeight`, `sameSize`, `gridText`, `isWidth`, `isHeight`, `cardWidths`, `cardRows`, `minSize`, `heightFactor`, `narrowScreen`, `rowUnit`, `gridGap`, `maxRows`, `widthLabels`, `widthNames`, `heightLabels` | **none** directly (`cardWidths` only through the E2E Width option list, `chart-grid.e2e.mjs:308`) |

### src/chartElements.ts
| Export / branch | Proven by |
| --- | --- |
| `chartKind`, `labelPositions`, `contentsFor`, `defaultPosition/Content/Gridlines/Legend` | `chart-elements.test.mjs:13-26, :70-76` |
| `cleanElements` (unknown keys, per-type drops, defaults left out) | `:34-67` |
| `resolveElements` (defaults, stacked fallback, `plain`) | `:15-25, :74-75`; content falling back when `e.content` holds only non-offered entries: **none** |
| `withElement` | `:65-66` |
| `labelNumber`, `labelPercent`, `labelText` | `:90-97`; the `isHiddenFigure` (OND-143) branch of both: **none** |
| `keepApart`, `inside`, `fitText` | `:101-106`; `keepApart`'s `gap` argument: **none** |
| `minorTicks` | `:123-124`; single-element tick list: **none** (probe: `[]`) |
| `barLabelAt` (4 positions, negative bar, no room) | `:78-84`; zero-length bar: **none** (probe: `null` / `9`) |
| `lineLabelAt` right/left/below | `:86-88`; `above` (the default return) and `center`: **none** |
| `pieLabels` center / bestFit / outsideEnd, spreading, bounds | `:110-119`; `insideEnd`: **none** |
| `linearTrend`, `trendLines`, `trendName` | `:125-133` |
| `dataTableModel` incl. Pareto row | `:137-140`; its `isHiddenFigure` branch: **none** |
| `groupedSlots`, `groupedRowHeight` | `chart-colors.test.mjs:56-72` (exact sizes and offsets) |
| `textWidth`, `shortName`, `trendlineFor`, `labelContents`, `gridlineKeys`, `legendPositions`, `positionLabels`, `contentLabels`, `gridlineLabels`, `legendLabels` | **none** directly |

### src/chartColors.ts
| Export / branch | Proven by |
| --- | --- |
| `contrast` | `chart-colors.test.mjs:100` (white/black = 21) and `:101` (a colour against itself = 1, cannot fail) |
| `luminance` | **none** directly; the weights are not pinned (mutation to 0.25/0.70/0.05 survived) |
| `normalizeHex` | `:94-96` (good) |
| `pinHex` | `:91-92` — compared with `paletteHex.dark[0]`, i.e. the table the function reads: tautological |
| `pinColor` | `:89-90` |
| `lowContrast`, `contrastWarning` | `:103-107`; the exact 3:1 boundary: **none** (mutation `<` → `<=` survived) |
| `labelOn` | `:110-118`; the tie case (`>=`) and an upper-case `#RRGGBB`: **none** (probe: `labelOn('#FFFF66') === ''`) |
| `paletteHex` / `chartBackground` matching the `--viz-series-*`, `--viz-other`, `--surface` tokens | **none** (they do match `src/App.css:90-106` and `src/index.css:2,13` today; nothing holds them together) |
| colour **stability** of a series when another is added or removed | **none** anywhere — the allocation is `colors()` in `src/components/InsightCharts.tsx:28-35`, not exported |
| fixed measure colours `--viz-capacity` (All streams), `--viz-other` (Month sum), dashed 6th stream | **none** (`CumulativeReleasesChart.tsx:16-18`) |

### src/chartUtils.ts (tested only from `tests/monthly-hours.test.mjs`)
`niceTicks` (`:35`, incl. 0 → `[0,1]`), `columnPath`/`barPath` (`:36-37`, exact path strings), `epicColors` (`:27-32`),
`paretoSeries` (`:42-46`), `arcPath` (`:49-51`), `shortFeatureTitle`/`wrapLabel` (`:75-80`), `fitLabel`
(`chart-resize.test.mjs:103-113`). **none**: `shortMonth`, `longMonth`, `monthTick`, `compactNumber`, `charsIn`,
`useElementWidth`, `epicSlots`, `otherColor`; `niceTicks` with a negative or `NaN` max (probe: `[0,1]` both).

### src/chartEditor.ts
`editorTabsFor`, `editorCounts`, `coloredColumnOf`, `firstErrorTab`, `splitProblems`, `filterError` — all covered by
`tests/chart-editor.test.mjs:10-51`. **none**: `tabId`, `panelId`, `editorTabLabels`.

### src/chartLabels.ts / src/useDataLabels.ts / src/useChartSize.ts
`readChartLabels` (incl. bad JSON and non-boolean values), `saveChartLabel`, `chartLabelsOn` —
`tests/chart-labels.test.mjs:12-22`. **none**: `saveChartLabel`'s `catch` (quota/denied storage), `readChartLabels`
with a JSON array, `useDataLabels` (hook; the owner-override order is only seen in `chart-elements.e2e.mjs:142-158`),
`useChartSizes` in full (`own`/`shared`/`setOwn`/`saveShared`, the `viewOnly` session branch), `ChartHeightContext`,
`useHeightFactor`.

### Components (src/components/*.tsx, src/components/chartLabels.tsx)
No unit test imports any of them (`git grep -l` over `tests/` finds none). Covered only by the six E2E files, which
assert element presence, text, panel/div geometry and (once) bar bounding boxes. **none** for every computed
coordinate: `InsightCharts.tsx:48-53 scale()`, `:28-35 colors()`, `:38 onFill()`, `:184-198` stack and row maths,
`:207-215` padding/axis maths, `:302-340` column maths, `:437-448` line-label maths, `:494-508` pie layout box,
`ChartSize.tsx:49 onGrid`, `:101-104 geometry()`, `:197-198` drag → size, `CumulativeReleasesChart.tsx:30-54`
(axis, band, `y()`, end-label stacking), `WorkloadCharts.tsx:53-68, :115-118, :166-177, :210-214`.

## 3. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TST-S09-01 | Open Item | High | src/components/InsightCharts.tsx:48-53, :184-215, :302-340, :437-448, :494-508; src/components/CumulativeReleasesChart.tsx:30-54; src/components/WorkloadCharts.tsx:53-68, :115-118, :166-177 | **No test asserts a single computed chart coordinate.** All value→pixel maths of the drawn charts lives in components that no unit test imports, and the E2E files only check that elements, texts and classes exist. A wrong bar height, a wrong zero baseline or a wrong axis scale would pass `pnpm test` **and** `pnpm test:e2e`. | `git grep -l` over `tests/` finds no test importing `InsightCharts`, `WorkloadCharts`, `CumulativeReleasesChart`, `ChartSize.tsx` or `components/chartLabels`. The only geometric E2E assertion in the slice is `e2e/chart-grid.e2e.mjs:115-116` (`getBBox` of two grouped bars: `first.x + first.width <= second.x` and equal `bottom`) — it checks side-by-side and a shared base, never that length is proportional to the value. `scale(min,max,count)` (`InsightCharts.tsx:48`), the only negative-value axis arithmetic in the slice, is unexported and never called by a test. | Extract the pure geometry into testable functions (e.g. `axisScale(min,max,count)`, `stackParts(row,grouped)`, `rowGeometry(factor,count)`) and unit-test them: zero, one and many categories, all-zero data, negative values, a value equal to the axis top, and `high === low` (today guarded by `|| 1` at `:211`, `:324`, `:444` — untested). Add one E2E assertion per chart kind that a bar's length ratio matches the value ratio. | High (that no test exists); Medium (that a maths regression would reach users unnoticed) |
| TST-S09-02 | Open Item | High | src/components/InsightCharts.tsx:28-35 (`colors`), :25 (`pinOf`) | **Colour stability and the free-colour allocation of CHT-09 are untested, and the test cases cited for CHT-09 do not check them.** The rule "values not pinned take the palette colours not pinned, in order" and "(none)/Other stay neutral" exist only in this unexported function. | `docs/REQUIREMENTS-SPECIFICATION.md:1599` (CHT-09, Ver. = T) is traced in `docs/TEST-PLAN.md:5072` to TC-CHT-01, TC-CHT-02, TC-CHT-10. TC-CHT-10's L1 test (`tests/chart-options.test.mjs:150-169`) only checks `parseColors` validation and the merge; TC-CHT-01/02 (`e2e/chart-options.e2e.mjs:144, :202`) only assert `path[fill="var(--viz-series-3)"]` count `> 0` for the one pinned value. Nothing asserts that an unpinned value avoids colour 3, that a series keeps its colour when another series appears or disappears, or that `(none)`/`Other` get `var(--viz-other)`. `tests/chart-colors.test.mjs` tests pin *parsing* only. | Export the allocation (or move it to `chartColors.ts`) and unit-test: (a) three series, none pinned → series-1..3 in order; (b) the middle series pinned to 3 → the others take 1 and 2, never 3; (c) a series removed → the remaining series keep their colours; (d) `(none)` and `Other` → `var(--viz-other)`; (e) a `#rrggbb` pin consumes no palette slot; (f) more than five series → wrap. | High |
| TST-S09-03 | Open Item | High | src/cumulativeReleases.ts:58, :60, :65-66 | **The pure arithmetic of `cumulativeYear` is only happy-path tested: four separate branches survive mutation.** (i) `countOf`'s sum over several entries with the same name in one month; (ii) the `trim().toLowerCase()` name key that merges spellings; (iii) names collected only from months up to the current one; (iv) `?? 0` for empty months in the All-streams sum. | Scratch mutations (see §1): replacing `.reduce((sum, entry) => sum + entry.completed, 0)` with "first entry", `entry.name.trim().toLowerCase()` with `entry.name`, `perMonth.slice(0, elapsed)` with `perMonth`, and `?? 0` with `?? 1` each left **all 46 tests passing**. Probes against the real source: duplicates → `monthly [5,0]`; `'DP '` and `'dp'` merge under the first spelling; a stream appearing only after the current month gets no line. Two Windchill exports (or a custom stream) can carry the same name, so (i) and (ii) are reachable from real data. | Add cases to `tests/cumulative-releases.test.mjs`: two entries with the same name in one month sum (assert `monthly[0] === 5`); `'DP '`/`'dp'`/`'DP'` across months form one line named by the first spelling; a stream whose only count is in a month after `today` has no line and is not in `excluded`; a month list where an elapsed month returns `[]` (assert the All-streams sum for it is `0`, not `null`/NaN). | High |
| TST-S09-04 | Weak Design | High | tests/cumulative-releases.test.mjs:57 | **A self-referential assertion:** the All-streams monthly line is compared with a sum recomputed from the very output it is checking, so the summation can never be wrong in this assertion. | `assert.deepEqual(year.total.monthly, months.map((_, index) => year.streams.reduce((sum, line) => sum + line.monthly[index], 0)))` — both sides come from the same `cumulativeYear` call and use the same formula as `src/cumulativeReleases.ts:66`. The only independent total assertion is `:58`/`:80` (December and month 11). | Assert the All-streams line against literals derived from the fixture (e.g. `assert.deepEqual(year.total.monthly, [0,1,1,2,1,…])`), and add the missing boundaries: all-zero data (every line 0, the chart's axis guard), one month (`months.length === 1`), `months: []` (probe: `{months:[],elapsed:0,streams:[],total:{monthly:[],cumulative:[]}}`), negative counts (probe: `cumulative [-5,-3]`), and a non-finite count (probe: one `NaN` makes `monthly[0]` and **every** later `cumulative` NaN — the line then disappears from the chart; whether a NaN can reach `completedCount`/`countOverrides` is **not verified**). | High |
| TST-S09-05 | Weak Design | Medium | tests/chart-colors.test.mjs:91, :100-108; src/chartColors.ts:19-23, :10-14, :46 | **The colour maths is tested so loosely that wrong WCAG luminance passes.** The palette/background constants are never tied to the CSS tokens they copy, `pinHex` is compared with the table it reads, and `contrast(x, x) === 1` holds for any implementation. | Mutating the luminance weights to 0.25/0.70/0.05 (`chartColors.ts:23`) left every test passing — `contrast('#ffffff','#000000') === 21` holds for any weights summing to 1 and the three example colours still classify the same side of 3:1. Mutating `ratio < minContrast` to `<=` also passed (the exact 3:1 boundary is never exercised). `paletteHex.light` does equal `--viz-series-1…5` in `src/App.css:90,104` and `chartBackground` equals `--surface` in `src/index.css:2,13`, but no test compares them, so a CSS change silently invalidates every contrast warning. | Pin luminance with published values (e.g. `luminance('#808080') ≈ 0.2159`, `contrast('#767676','#ffffff') ≈ 4.54`), add a colour at exactly 3:1 against `--surface` for both sides of the boundary, assert `labelOn` on a tie, assert `labelOn('#FFFF66') === ''` is intended (probe confirms upper case yields `''` because `isHexColor` is lower-case only, `src/onDemand.ts:116`), and add a test that parses `src/App.css`/`src/index.css` for `--viz-series-*`, `--viz-other`, `--viz-capacity` and `--surface` and compares them with `paletteHex`/`chartBackground` (the pattern already exists in `tests/ui-skills.test.mjs:68`). | High |
| TST-S09-06 | Open Item | Medium | src/chartUtils.ts:32-47 (`useElementWidth`); src/components/ChartSize.tsx:38-44 | **The resize machinery has no test: neither the `>= 200` guard, nor the fallback width, nor the `ResizeObserver` and its `disconnect`.** A removed or leaked observer fails nothing: the first `update()` runs synchronously, so the initial render is correct and every assertion in the slice is about the initial render or about the panel `div`, not about the SVG re-measuring. | `grep -rn ResizeObserver tests e2e` → no hit. The two viewport-changing E2E (`chart-resize.e2e.mjs:307-313`, `chart-grid.e2e.mjs:211-219`) compare `.chart-panel` boxes with the grid box and read `data-cols` — both come from CSS/React, not from `useElementWidth`. `chart-elements.e2e.mjs:165-166` only asserts the SVG does not stick out of the panel, which also holds if the SVG stayed too narrow. | Unit-test `useElementWidth` with a fake `ResizeObserver` (initial measure, a `< 200` measurement keeping the last good width, `disconnect` called on unmount — a leak check), and add one E2E assertion after a viewport change that the chart's `svg` width grew with the panel (e.g. `svg.width` within 2 px of `.viz-plot` width at 1440 and after a resize to 1024). Timing in the existing E2E is fine: both files wait on elements or poll a condition (`until`, `waitFor`) and never on elapsed time, so `E2E_CPU_SLOWDOWN=4` is safe. | High |
| TST-S09-07 | Open Item | Medium | src/useChartSize.ts:26-57; src/components/ChartSize.tsx:300-310 | **The shared-default and View-as paths of chart sizes have no test at all** — including a write to the shared views defaults in Git ("Save size for everyone", "Use the factory size for everyone") and the read-only refusal while viewing as someone else. | No unit test imports `useChartSize` (hook). In E2E, "Save size for everyone" appears only as an **absence** assertion in sample mode (`e2e/chart-resize.e2e.mjs:294`: `count() === 0`); the shared default is only *read* (`:276`, pre-seeded into localStorage). `env.viewOnly` (`useChartSize.ts:31,41,54`: session-only sizes, `saveShared` refused) is exercised by no chart test (`grep -rln "viewOnly\|View as" e2e` lists only unrelated files). | Add an E2E for a Tool Owner on Team overview: resize a built-in chart → "Save size for everyone" writes the `chart-size:overview:*` entry to the views defaults in the mocked Git, the viewer's own size is cleared, and "Use the factory size for everyone" writes `null`. Add a View-as scenario asserting the size change is kept on screen, not written to Git or local storage, and lost when the page is left. | High |
| TST-S09-08 | Open Item | Medium | src/chartGrid.ts:96; src/chartSize.ts:46; src/chartGrid.ts:116-165 | **Untested grid branches:** `packLayout`'s own x-clamp, the 880 px medium-grid boundary, and every `cols ≠ 12` call of `movePanel`/`stepMove`/`resizePanel` (which is exactly what `ChartGrid` uses on a 6-column grid, `ChartSize.tsx:60`). | Mutations that removed the x-clamp (`chartGrid.ts:96`) and moved the `gridColsFor` threshold from 880 to 900 px both left all tests passing; `tests/chart-grid.test.mjs:38` only samples 1150, 760, 360 and 900 px. `movePanel`/`stepMove`/`resizePanel` are only ever called with the default `cols` in tests (`:73-101`). `layoutRows` is never asserted; `overlaps` is only used inside the test's own `noOverlap` helper, so edge-touching boxes (`a.x + a.w === b.x`) are unchecked. | Add: a saved box with `x` beyond the scaled grid on a 6-column grid (assert `x + w <= cols`); `gridColsFor(879,1440) === 6` and `gridColsFor(880,1440) === 12`; `movePanel`/`stepMove`/`resizePanel` with `cols = 6` (assert nothing leaves the 6 columns and nothing overlaps); `overlaps` with touching edges → `false`; `layoutRows` of a known layout. | High |
| TST-S09-09 | Open Item | Medium | src/chartElements.ts:129-134, :166-170, :176-192, :200-216; :107-109 | **Untested branches of the chart-element helpers**, including every withheld-figure (OND-143) path. | `labelNumber`'s `isHiddenFigure(value)` return (`:130`) and `labelPercent`'s (`:134`) are never reached by `tests/chart-elements.test.mjs:90-97` (all inputs are finite); `dataTableModel`'s hidden-share branch (`:275`) likewise. `pieLabels` is tested for `center`, `bestFit`, `outsideEnd` but never `insideEnd` (probe shows it uses a different radius, `:210`); `lineLabelAt` is tested for right/left/below but not `above` (the default return, `:191`) or `center`; `minorTicks` with one tick → `[]` and `barLabelAt` on a zero-length bar are untested; `resolveElements`' fallback when `e.content` holds only non-offered entries (`:109,114`) is untested. | Add table-driven cases: `labelNumber(NaN, …)`/`labelPercent(NaN, …)`/`dataTableModel` with a withheld value → `hiddenFigure`; `pieLabels(..., 'insideEnd', …)` radius and `hidden` flag; `lineLabelAt('above'|'center', …)` boxes; `minorTicks([5])`; `barLabelAt('center', 50, 50, 10) === null`; `resolveElements('bar', { content: ['percent'] })` → `['value']`. | High |
| TST-S09-10 | Weak Design | Medium | tests/chart-resize.test.mjs:42-43; tests/chart-grid.test.mjs:119-121 | **The "what an older app reads" assertions test the test's own fake, not the product.** The named requirement (CHT-50) and limitation (LIM-36, LIM-41) are therefore not verified by these tests even though the test names cite them. | `const v10 = (raw) => raw.size === 'half' || raw.size === 'full' ? { size: raw.size } : undefined; assert.equal(v10({ size: 'third', height: 'large' }), undefined, 'an older app shows the chart at the default size')` — the assertion can only fail if the three-line fake in the test changes. The same holds for `const v101 = (options) => ({ size: options.size ?? 'half', … })` in `chart-grid.test.mjs:119`. | Keep the fakes but make the assertion about the product: assert what `withGridBox`/`withSizeOptions` **write** (`size`, `height` fields present and nearest), which is the part an older app reads — or drop the requirement citation from the test name and record the older-app behaviour as a documented limitation only. | High |
| TST-S09-11 | Weak Design | Low | tests/chart-editor.test.mjs:53-69 | A test that greps source text and CSS: it would pass on a tab row that renders but does not work, and fails on harmless refactoring. | `assert.match(tabs, /role="tablist"/)`, `assert.match(tabs, /ArrowRight/)`, `assert.match(css, /\.od-insight-form>\.od-insight-editor\{[^}]*overflow:auto/)` — no behaviour is exercised. The real behaviour is covered in `e2e/chart-editor-tabs.e2e.mjs:129-140`, so the unit test adds little. | Replace with assertions on `editorTabsFor`/`firstErrorTab` plus the existing E2E, or keep the grep as a lint-style check and stop citing CHT-70/CHT-73 L1 coverage for it. Also add the two missing exports: `tabId`/`panelId` (ids that tie a tab to its panel — a typo there breaks `aria-controls` silently). | High |
| TST-S09-12 | Open Item | Low | src/chartLabels.ts:10-11; src/useDataLabels.ts:7-10 | The storage failure path and the viewer-wins precedence of the data-labels switch are untested at L1. | `saveChartLabel`'s `catch { /* this visit only */ }` is never entered (the memory storage in `tests/chart-labels.test.mjs:6` never throws); `readChartLabels` is tested with bad JSON and a bad value but not with a JSON array; `useDataLabels(chart, owner)` has no unit test — the "viewer's own choice beats the owner's" rule is only seen in `e2e/chart-elements.e2e.mjs:142-158`. | Add a storage stub whose `setItem` throws (assert no exception escapes and the in-memory value still applies), `readChartLabels` with `'[true]'` → `{}`, and a small unit test of `chartLabelsOn(own, chart, owner)` for the three states (own true/false, own absent). | High |
| TST-S09-13 | Open Item | Low | src/chartSize.ts:75-82, :86-96, :190, :165-169 | Numeric edges of the size helpers are untested: the `0.4` floor and the beyond-Large growth of `heightFactorOf`, `snapHeight`'s lower clamp, `parseChartSize`'s rounding and `w < 1` guard, and `sizeText`'s KPI/table wording. | Probes: `heightFactorOf(1) = 0.4`, `heightFactorOf(0) = 0.4`, `heightFactorOf(40) = 5`, `snapHeight(2,-500) = 1`, `parseChartSize({w:2.6,h:5.4}) = {w:3,h:5}`, `parseChartSize({w:0,h:0}) = undefined`. `sizeText` is asserted once (`chart-resize.test.mjs:18`) for a chart, never for `kind = 'kpi'`/`'table'` (the "N of 12 columns, N rows" wording used in the Size… dialog). | Add the six probe values as assertions and one `sizeText({w:3,h:5},'kpi')` case. | High |
| TST-S09-14 | Open Item | Low | e2e/cumulative-releases.e2e.mjs:60-77; src/cumulativeReleases.ts:63 | After the KB-234 fix the E2E's "later months are empty" assertion is behind a real-date guard, so from December 2026 nothing in the browser checks the `null` tail of the lines; and the chart's own empty/zero paths are checked nowhere. | `if (year === '2026' && today[0] === 2026 && today[1] < 11) assert.deepEqual(december.slice(1)…)` — the condition is false from 1 Dec 2026 onward. The fixture is hard-dated 2026 (`e2e/fixtures/windchill-export.csv`), and the month input is pinned to `2026-11` (`:32`), so the numeric checks at `:61-62, :77` do keep running — only the empty-tail check lapses. Nothing (unit or E2E) covers `CumulativeReleasesChart`'s all-zero axis guard `niceTicks(Math.max(1, ...values))` (`:30`), the "Nothing to draw" state (`:47,59`), the end-label stacking loop (`:52-54`) or the dashed sixth stream (`:17-19`). | Make the empty-tail assertion date-independent by driving `cumulativeYear` from a fixed `today` in a unit test (already done at `tests/cumulative-releases.test.mjs:72-83`) and, in the E2E, assert the tail against the month the panel itself reports as current instead of the calendar. Add unit tests for the chart's label placement and a legend/colour assertion for the All-streams (`--viz-capacity`), Month-sum (`--viz-other`) and sixth-stream (dashed) cases once that logic is extracted. | High |

### Which of the eight unit test files actually assert computed numbers

- **Do assert geometry / values (a maths change fails them):** `chart-grid.test.mjs` (exact `{x,y,w,h}` boxes, preset
  columns/rows, `menuPlace` coordinates), `chart-resize.test.mjs` (`spanWidth` 591, `snapWidth`/`snapHeight`,
  `stepSize`, exact `fitLabel` strings), `chart-elements.test.mjs` (`barLabelAt` 81/19/119, `lineLabelAt` boxes,
  `linearTrend` slope/intercept, `minorTicks`), `chart-colors.test.mjs` for `groupedSlots` only (exact size, gap and
  offsets), `chart-options.test.mjs` (aggregation values plus v9.12 hashes), `cumulative-releases.test.mjs` (exact
  monthly/cumulative arrays — except the self-referential line 57).
- **Cannot fail on a maths change:** `chart-colors.test.mjs` for the colour maths (TST-S09-05: luminance weights and
  the 3:1 boundary mutate freely), `chart-editor.test.mjs`'s last test (source-text greps, TST-S09-11), and the
  "older app" assertions of `chart-resize.test.mjs`/`chart-grid.test.mjs` (TST-S09-10).
- **No unit test file asserts a coordinate of a drawn chart** (bar height, stack segment, pie slice, line point) —
  TST-S09-01.

### The six E2E files: would a maths regression break them?

| File | What it really verifies | A maths regression it would **not** catch |
| --- | --- | --- |
| chart-grid.e2e.mjs | Strong: panel boxes against the computed column width (`:276-278`), the saved `options.grid` in the mocked Git, drag/keyboard moves, `getBBox` of two grouped bars, the `#7b2ff7`/`var(--viz-series-3)` fills, KPI font growth. Waits on elements and on a polled condition (`until`), never on time. | Bar length vs value; the value axis; the unpinned-colour allocation (only "count of the pinned fill > 0"). |
| chart-resize.e2e.mjs | Strong on sizes: half/⅔/full widths measured against the grid, row height compared with the `CHT-56` formula (`:158`), the handle's `aria-label`, Git writes, 390 px full width, the long label inside the chart. | Anything inside the plot except the label's bounding box; the SVG following a container resize (TST-S09-06). |
| chart-elements.e2e.mjs | Good: leader-line count, side legend, trendline count, the data table's headers and first cell, the "defaults written == no elements" markup comparison (`:160-162`, a genuinely strong check). | Label positions and trendline slope (only presence/count); the data table's other numbers. |
| chart-options.e2e.mjs | Good: the SVG `<title>` with every value and cumulative share, the Table view rows, drill-down row ids. | Every pixel: titles and tables come from the data, not from the drawing, so a wrong `y()` passes. |
| chart-editor-tabs.e2e.mjs | Good: tab roles, arrow/Home/End, tabIndex, the error marker, the saved file, form/preview layout boxes. | Nothing chart-geometric (by design). |
| cumulative-releases.e2e.mjs | Moderate: legend entries, `path[stroke]` count ≥ 5, the table's monthly figures and the Export CSV, the switches after a reload, the Streams filter. | Bar and line geometry (only `count() >= 5` of stroked paths — the test would pass with every line drawn at the same y); the dashed/colour mapping; the empty tail from Dec 2026 (TST-S09-14). |

### Counts

**By severity:** High 4 (TST-S09-01, 02, 03, 04) · Medium 6 (05, 06, 07, 08, 09, 10) · Low 4 (11, 12, 13, 14) — 14 total.

**By category:** Open Item 10 (01, 02, 03, 06, 07, 08, 09, 12, 13, 14) · Weak Design 4 (04, 05, 10, 11 — assertions
that cannot fail) — 14 total.

## 4. Not covered / not verified

- I did **not** run the E2E suite or `pnpm build:web` (the prompt forbids it), so every E2E judgement is from reading
  the scenarios, not from observed runs.
- I did not verify whether a non-finite `completed` can actually reach `cumulativeYear` (it would need
  `completedCount` or an admin `countOverrides` entry to produce `NaN`); the consequence inside `cumulativeYear` is
  verified by probe, the reachability is **not verified**.
- `tests/monthly-hours.test.mjs` (the only test of `src/chartUtils.ts`) is outside this slice; I read the chart-related
  parts (lines 18-80) but not the whole file.
- React behaviour of `ChartSize.tsx`, `ChartOptionsFields.tsx`, `ChartElements.tsx`, `chartLabels.tsx`,
  `InsightCharts.tsx`, `WorkloadCharts.tsx` and `CumulativeReleasesChart.tsx` could only be judged by reading; there is
  no component-test harness in the repository, so I could not mutate them and observe a failure.
- `docs/TEST-PLAN.md` was checked for the CHT-09/41/42 traceability claim only; I did not re-verify every §7 row of the
  slice against its test.
