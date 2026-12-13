# S09 — Charts: elements, grid, size, options, chart components — Code review

Role: Code (security, types, performance, standards). Read-only review; no file under /home/user/Test was changed.
Checks run to support findings: `npx tsc -b` (exit 0), `pnpm lint` (oxlint — **no warning in any file of this slice**;
warnings exist elsewhere in the repo).

## 1. Files read

| File | Coverage |
|---|---|
| /home/user/Test/src/chartColors.ts | read in full (59 lines) |
| /home/user/Test/src/chartEditor.ts | read in full (74 lines) |
| /home/user/Test/src/chartElements.ts | read in full (293 lines) |
| /home/user/Test/src/components/ChartElements.tsx | read in full (49 lines) |
| /home/user/Test/src/chartGrid.ts | read in full (166 lines) |
| /home/user/Test/src/chartLabels.ts | read in full (14 lines) |
| /home/user/Test/src/components/chartLabels.tsx | read in full (25 lines) |
| /home/user/Test/src/useDataLabels.ts | read in full (11 lines) |
| /home/user/Test/src/chartSize.ts | read in full (211 lines) |
| /home/user/Test/src/useChartSize.ts | read in full (59 lines) |
| /home/user/Test/src/components/ChartSize.tsx | read in full (315 lines) |
| /home/user/Test/src/chartUtils.ts | read in full (138 lines) |
| /home/user/Test/src/components/ChartOptionsFields.tsx | read in full (221 lines) |
| /home/user/Test/src/components/InsightCharts.tsx | read in full (586 lines, in two parts: 1–443, 444–587) |
| /home/user/Test/src/components/WorkloadCharts.tsx | read in full (230 lines) |
| /home/user/Test/src/components/CumulativeReleasesChart.tsx | read in full (114 lines) |
| /home/user/Test/src/cumulativeReleases.ts | read in full (89 lines) |

Read for evidence (outside the slice, not reviewed): `src/onDemand.ts` (`parseColors`, `cleanOptions`, `finiteNumber`),
`src/onDemandInsights.ts` (`aggregate`, `limitsFor`, `maxPeriods`), `src/App.css`/`src/index.css` (viz tokens),
`src/pages/OnDemandInsights.tsx` and `src/components/ChartSize.tsx` callers of `ChartGrid`,
`docs/UI-STANDARDS.md` §11, `docs/KNOWN-ISSUES.md`, `docs/CODE-REVIEW-BACKLOG.md`.

## 2. What I traced and found clean (no finding)

Stated so the gaps in the findings table are not read as "not looked at".

- **SVG injection / XSS.** No `dangerouslySetInnerHTML`, no `innerHTML`, no string-built SVG markup and no
  `href`/`xlink:href` built from data anywhere in the slice (grep over all seven .tsx files: no match). Every
  Azure-supplied value (series name, category label, axis name, insight title) reaches the DOM as a JSX text child of
  `<text>`, `<tspan>`, `<title>` or `<desc>`, or as a React attribute — both escaped by React. Path data (`columnPath`,
  `barPath`, `arcPath`, `linePath`, leader `points`) is built only from numbers. The single `href` in the slice,
  `src/components/InsightCharts.tsx:545`, is guarded: `row.link && /^https:\/\//.test(row.link)` with
  `rel="noreferrer"`, so `javascript:`/`data:` cannot reach it.
- **Stored chart configuration as a trust boundary.** Traced end to end: a colour pin reaching `fill=` /
  `style={{background}}` (`pinColor`, `src/chartColors.ts:42`) is **not** sanitised in that function, but every entry
  is validated at parse time — `parseColors` (`src/onDemand.ts:169-178`) keeps a slot only when it is an integer
  1…`paletteSize`, or a string matching `/^#[0-9a-f]{6}$/` (`isHexColor`). So no attacker-chosen CSS/colour string from
  shared Git storage can reach a `style` or an attribute. Same for the rest of a stored config: `cleanOptions`
  (target value `Number.isFinite` and `|value| ≤ 1e12`, axis titles trimmed/length-capped), `cleanElements`
  (`src/chartElements.ts:65-93`, unknown keys and values dropped, enums checked against their own lists),
  `parseGridBox`/`parseChartSize` (`src/chartSize.ts:86-111`, integers clamped). No `JSON.parse` of a stored chart
  config in this slice; the two `JSON.parse` calls are over `localStorage` and both are wrapped in `try`/`catch` and
  re-validated (`src/chartLabels.ts:4-9`, `src/useChartSize.ts:16-23`).
- **Prototype pollution via merged option objects.** `withElement` (`chartElements.ts:120-125`) and `withSizeOptions`
  (`chartSize.ts:128-141`) only spread and then re-validate through `cleanElements`/`parseGridBox`; keys are typed
  literals. No `Object.assign` deep merge, no recursive merge. One residual untrusted-key issue is CR-S09-03.
- **Non-finite values reaching the DOM.** Traced every scale: `niceTicks` guards `!(max > 0)`, `scale()` always
  includes 0 so `min ≤ 0 ≤ max`, every divisor is guarded (`(high - low || 1)`, `Math.max(1, count)`,
  `plotWidth = Math.max(10, …)`), `columnPath`/`barPath`/`arcPath` return `''` for non-positive width/height/sweep, and
  the withheld figure (`hiddenFigure` = NaN) is converted by `num()`/filtered by `gone()`/`isHiddenFigure` before it can
  reach a coordinate. Cell numbers are capped at `|v| ≤ 1e15` (`onDemand.ts:224`), so an overflow to `Infinity` (which
  would make `scale()` return `[]` and emit `NaN` coordinates) is not reachable from data. The donut divides by a zero
  total (`InsightCharts.tsx:497`, `WorkloadCharts.tsx:210`) but the `!total` branch renders the table/`null` instead, so
  the `NaN` never reaches the DOM.
- **Listeners, timers, animation frames.** The only subscription in the slice is the `ResizeObserver` of
  `useElementWidth` (`chartUtils.ts:32-47`), which is `disconnect()`-ed in the effect cleanup; no `window`/`document`
  listener, no `setTimeout`/`setInterval`, no `requestAnimationFrame`, no unbounded cache or log. `setPointerCapture`
  without an explicit release is safe (the browser releases on pointerup, and `onLostPointerCapture` commits).
  **No leak per chart mount found.**
- **Charting library / bundle.** None. `package.json` dependencies are `react` and `react-dom` only; all charts are
  hand-written SVG, so this slice adds no third-party chart code to the bundle. No `as any`, no `any`, no `unknown`
  used unchecked, no inline lint suppression (`eslint-disable`, `@ts-ignore`, `@ts-expect-error`) in any slice file.
- **KNOWN-ISSUES re-checked against the code** (never assumed): KB-83 (labels ran out of the chart) — fixed in code:
  `fitLabel`/`charsIn` with `<title>` fallback is used by `AxisTitles` and `WrappedLabel` (`components/chartLabels.tsx:12-24`).
  KB-89 (charts in a row had different heights) — fixed in code: `matchRowHeights`/`rowOf` (`chartGrid.ts:158-166`) and
  the `row` checkbox of `SizeDialog` (`ChartSize.tsx:290`). KB-101 (value kept the measure name) — fixed in code:
  `ownValueName`/`valueText` used in `PivotTable`, legend, data table and labels. LIM-61 (a half-typed `#rrggbb` is
  cleared when the tab changes) — still true: `ColorPick` keeps the text in local state
  (`ChartOptionsFields.tsx:126`) which is lost when the tab unmounts; accepted limitation, consistent with the code.
  `docs/CODE-REVIEW-BACKLOG.md` contains **no** entry touching charts, the chart grid or chart sizes (grep for
  chart/svg/grid/resize/memo: no match), so none of its 13 unconfirmed findings applies to this slice.

## 3. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| CR-S09-01 | Weak Design | Medium | src/components/InsightCharts.tsx:429-448, 466-471; src/chartElements.ts:144-147 | A line chart draws every point with no downsampling and lays out the owner's data labels with an O(n²) overlap test, all of it recomputed on each re-render. A day-grain line chart is capped at 4000 categories (`maxPeriods`, src/onDemandInsights.ts:244) × 5 series = up to 20 000 markers, 20 000 label texts and 20 000 label boxes. | `keepApart` is `for (const box of boxes) if (!kept.some(…))` — quadratic; it is fed `data.series.flatMap(… data.values.map(…))`, i.e. categories × series boxes (`InsightCharts.tsx:448`). `path(col)` rebuilds the whole `d` string for every series and `{data.values.map(… <circle …>)}` emits one node per point (`:466-468`). Nothing in the chart components is memoised, so every `setHover` that crosses a band (`onPointerMove`, `:456`) redoes all of it. 20 000 boxes ≈ 2·10⁸ pair comparisons per hover step. | Memoise `texts`, `path`, `placed` on the data/geometry (`useMemo`), replace `keepApart` with a grid/interval index or cap the number of labels, and downsample markers above a few hundred points. | Medium (traced in code, not measured in a browser) |
| CR-S09-02 | Improvement | Medium | src/components/InsightCharts.tsx:74, 78, 96, 107 | `InsightView` re-aggregates every row of the page during render, with no memoisation, and a second full aggregation when Percent of total needs the raw amounts for labels. Opening the drill-down pop-up (`setDrilled`) or picking a currency re-runs both. | `const problems = insightProblems(page, insight)` (`:74`), `const data = chartData(page, insight, currency)` (`:78`), `const raw = … ? chartData(page, { …insight, options: { …insight.options, percent: undefined } }, currency) : undefined` (`:96`); `onDrill` sets state in the same component (`:93`, `:107`), so clicking a bar re-aggregates the whole page before the pop-up opens. `aggregate` walks all prepared rows (src/onDemandInsights.ts:308-313). | `useMemo` on `[page, insight, currency]` for `chartData`/`insightProblems`, or lift the drill state out of `InsightView` so a drill click does not re-aggregate. | High |
| CR-S09-03 | Bug | Low | src/components/InsightCharts.tsx:25, 28-34; src/chartEditor.ts:40; src/components/ChartOptionsFields.tsx:37, 115 | Colour pins are looked up with a bare index on a plain object, so a category or series value whose text is an inherited `Object.prototype` member is treated as pinned, and a value named `__proto__` can never be pinned. | `const pinOf = (bucket, pins) => … pins?.[bucket.key]` (`:25`) and `if (pin) return pinColor(pin)` (`:34`): with any pins object present and a bucket key `constructor` / `toString` / `valueOf` / `hasOwnProperty`, `pins['constructor']` is `Object.prototype.constructor` — verified in node: `typeof ({A:2})['constructor'] === 'function'`, `Boolean(...) === true`. `pinColor` then returns that function, which is handed to `fill={palette[at]}` (`:254`, `:262`) and `style={{ background: pinColor(pin) }}` (ChartOptionsFields.tsx:135), so the bar/slice loses its colour. The same lookup makes `editorCounts` count a pin that does not exist (`chartEditor.ts:40`, `pins?.[value] != null`). Conversely `pin()` does `next[value] = slot` (ChartOptionsFields.tsx:37) — verified in node: with `value === '__proto__'` and a numeric slot the assignment is silently dropped (`Object.keys` unchanged), so choosing a colour for such a value does nothing. | Use `Object.hasOwn(pins, key)` (or build pins with `Object.create(null)` / a `Map`) in `pinOf`, `editorCounts` and the editor's `pin()`. | Medium (code path traced and the JS semantics verified; needs a data value with that exact text) |
| CR-S09-04 | Weak Design | Medium | src/chartColors.ts:10-17 | The theme's palette and surface colours are copied as literal hexes into TypeScript, with no test or build step tying them to the CSS tokens they must equal. The WCAG contrast warning (CHT-41) and the label text colour are computed from these copies, so after a token change in CSS the app would warn — or not warn — about the wrong colours while looking right. | `export const chartBackground = { light: '#ffffff', dark: '#171a21' } as const`, `paletteHex = { light: ['#2a78d6', …], dark: ['#3987e5', …] }`, `darkText = '#111827'`. The real tokens are in `src/App.css:90-106` (`--viz-series-1…5`) and `src/index.css:2,13` (`--surface`, `--text`); they happen to match today. `tests/chart-colors.test.mjs` only uses `paletteHex`/`chartBackground` as its own expectation (`assert.equal(pinHex(1,'dark'), paletteHex.dark[0])`) — it cannot detect drift. UI-STANDARDS §11 also says "No hard-coded colour in CSS or TSX". | Add a test that parses `src/App.css`/`src/index.css` and asserts `paletteHex`, `chartBackground` and `darkText` equal the tokens (the repo already parses CSS in other tests), or generate the table from the CSS. | High |
| CR-S09-05 | Bug | Medium | src/chartUtils.ts:32-45; used by every chart | A chart inside a container narrower than 200 px keeps the 640 px fallback width and is drawn at 640 px, overflowing (or being clipped by) its panel; the inline width also beats the stylesheet's `width:100%`. | `const update = () => { const measured = Math.round(element.getBoundingClientRect().width); if (measured >= 200) setWidth(measured) }` with `useElementWidth<T>(fallback = 640)`. The SVG is rendered `width={width} style={{ width, height }}` (`InsightCharts.tsx:233`, `:353`, `:455`; `WorkloadCharts.tsx:74`, `:128`, `:182`; `CumulativeReleasesChart.tsx:61`) and `.viz-plot svg.viz-fixed{max-width:none}` (src/App.css:114) removes the only guard. Trigger: a 6-column grid (`gridColsFor`: grid width 560–880 px) with a minimum-size chart — 2 of 6 columns of a 560 px grid ≈ 174 px — or any collapsed/narrow panel: the chart draws 640 px wide inside it. | Separate "ignore a transient zero width" from "the container really is narrow": accept any measured width above a small floor (e.g. > 0 or ≥ 40 px), or clamp the drawn width to the container. | Medium (geometry traced from `gridColsFor`/`minSize`; not confirmed in a browser) |
| CR-S09-06 | Improvement | Low | src/components/ChartSize.tsx:43-47, 51-106 | The grid's two `useMemo`s never hit, because every caller passes a freshly built `entries` array, so the full layout (`packLayout`, twice) and the kind/size maps are recomputed on every render — including both renders caused by each pointer move of a drag (`setPreview` + `setSaid`). The context value is also a new object each render, re-rendering every panel of the grid per pointer move (the chart subtrees themselves bail out, as their `children` elements are referentially identical). | `const base = useMemo(() => packLayout(entries, cols), [entries, cols])` and `const full = useMemo(…, [entries, cols, base])`; callers: `entries={entries}` where `const entries = [...cards, ...panels].map(…)` (src/pages/OnDemandInsights.tsx:67) and `const entries = ids.map((id) => …)` (ChartSize.tsx:313). `api` is rebuilt inline (`:51`) and passed as `<GridContext.Provider value={api}>`. `compact` additionally does `order.indexOf(id)` inside its comparator (chartGrid.ts:39-40). | Memoise `entries` in the callers (or key the memo on a stable signature), build the context value with `useMemo`, and precompute the `order` ranks into a `Map` in `compact`. | High |
| CR-S09-07 | Improvement | Low | src/components/ChartSize.tsx:111-112, 147, 152; src/components/InsightCharts.tsx:233, 572; src/components/WorkloadCharts.tsx:25 | Layout is set with inline `style` in several places, which UI-STANDARDS §11 forbids ("no inline `style` for layout (widths and indents go in CSS classes)"); no deviation is named in the code. Some of it is unavoidable for a dynamic grid, which is exactly why it should be stated. | `style={{ gridTemplateColumns: \`repeat(${cols}, minmax(0, 1fr))\` }}`, `style={{ gridColumn: \`${box.x + 1} / span ${box.w}\`, gridRow: … }}`, `style={{ width, height }}` on each SVG, `style={{ left: …, top }}` on `Tooltip`, `{ '--kpi-rows': frame.rows } as CSSProperties`. | Move the fixed parts into classes, keep only the computed values, and prefer CSS custom properties (as `--kpi-rows` already does); record the remaining dynamic-grid exception in UI-STANDARDS §11. | High |
| CR-S09-08 | Improvement | Low | src/chartGrid.ts:95; src/components/ChartSize.tsx:153, 222; src/components/ChartOptionsFields.tsx:113-114; src/components/InsightCharts.tsx:41, 448, 468-469 | Non-null assertions carry invariants the type system does not: each is correct today, but a later change to the guard above it fails silently at runtime instead of at compile time. | `const box = entry.box!` (after `.filter((entry) => entry.box)`), `onCommit={onResize!}` (after `Boolean(onResize)` in `resizable`), `useContext(GridContext)!` in `MoveGrip`, `colored!.name` (after `values.length > 0`), `num = (value) => gone(value) ? 0 : value!`, `y(row[col]!)` (after `!gone(row[col])`). | Narrow with a type predicate or a local const (`const box = entry.box; if (!box) return …`) so the guard and the use cannot drift apart. | High |
| CR-S09-09 | Weak Design | Low | src/chartSize.ts:128-141 | `withSizeOptions` invents a place on the grid when a size is not an exact preset and the options carry no `grid` yet: it writes `{ x: 0, y: 0, w, h }`, i.e. the top-left cell, for everyone. Reachable today only through a size that already has a `grid` (so x/y are preserved), which is why I rate it Low — but the fallback is a silent "move everyone's chart" hidden in a size function. | `if (grid \|\| !exact) return withGridBox(out, { x: grid?.x ?? 0, y: grid?.y ?? 0, w, h }, kind)`; `SizeFields` only offers the presets plus the current value, and a non-preset current value can only come from an existing `options.grid` (`sizeFromOptions` reads `grid` first). | Keep the size and the place apart: return without a `grid` when none existed, or require the caller to pass the place. | Medium (the unreachability argument depends on `SizeFields` being the only caller path I found) |
| CR-S09-10 | Bug | Low | src/useChartSize.ts:20, 42-46 | A viewer's own size is written to this browser's list under an id that `readLocal` will drop, so the size is silently lost on reload when the chart id does not match the key pattern. | `setOwn` computes `const key = chartSizeKey(id)` but writes `next[id] = storedSize(size!, kind)` regardless and only skips the personal-views write (`if (!key \|\| !env.views) return`); `readLocal` keeps an entry only `if (parseChartSize(value) && chartSizeKey(id))` (`:20`), i.e. when `/^[\w:.-]{1,80}$/` matches `chart-size:${id}`. Trigger: a page or insight id containing any other character (ids are generated today, so this depends on the id generator). | Compute the key once and skip, or sanitise, both writes — or drop the regex and store the raw id consistently. | Medium (depends on whether an id can hold such a character; not verified) |
| CR-S09-11 | Improvement | Low | src/components/WorkloadCharts.tsx:124, 178; src/components/InsightCharts.tsx:504-507 | Two smaller standards/robustness points. (a) Legend keys for data marks use text tokens as mark colours instead of the fixed measure colours of §11 (`--viz-series-*`, `--viz-capacity`). (b) A donut's label box is grown from a hard-coded 150 px text width regardless of the panel's real width, and the resulting SVG width is never clamped to the container, so wide outside labels can push the drawing past its panel. | `<LegendBar color="var(--text-3)" label="Booked hours (Epic colour)" />`, `<LegendBar color="var(--text-3)" label={\`Share of ${measure} (Epic colour)\`} />`; `fitText(text, 150, 2) ?? fitText(text, 150, 3) ?? [text]` and `svgWidth = Math.round(box.right - box.left)` with no `Math.min(width, …)`. | Use a viz token (or a dedicated `--viz-key-*` token) for legend marks; derive the pie label width from the measured container width and clamp `svgWidth`. | High (a) / Medium (b, not confirmed in a browser) |

## 4. Counts

By severity: Critical 0 · High 0 · **Medium 4** (CR-S09-01, -02, -04, -05) · **Low 7** (CR-S09-03, -06, -07, -08, -09, -10, -11).
By category: Bug 3 (CR-S09-03, -05, -10) · Weak Design 3 (CR-S09-01, -04, -09) · Improvement 5 (CR-S09-02, -06, -07, -08, -11) · Open Item 0 · Future Item 0.

## 5. Not covered

- **Browser behaviour.** Rendering, overflow and real frame times were not measured (no browser run): CR-S09-01,
  CR-S09-05 and CR-S09-11(b) are reasoned from the code and the geometry, as their Confidence says.
- **The React element identity bail-out** that keeps chart subtrees from re-rendering during a grid drag was reasoned
  from React's semantics, not observed with a profiler.
- Files outside the slice that this slice depends on (`src/onDemand.ts`, `src/onDemandInsights.ts`, `src/App.css`,
  the `ChartGrid` caller pages, `src/components/ui.tsx`, `NestedPivot`, `NarrativeView`, `DataTable`) were read only
  where they were needed as evidence; they belong to other slices.
- `pnpm test` was not run for this slice (tsc and lint were); no finding here depends on a test result.
