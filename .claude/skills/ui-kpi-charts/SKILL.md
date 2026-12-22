---
name: ui-kpi-charts
description: How to build KPI tiles and charts in the Demand Planning app — Metrics / Metric tiles with the shared delta format, charts inside ChartFrame with legend, Data labels and Table / Chart toggle, fixed measure colours (--viz-series-*, --viz-capacity), chart sizes and the resize handle (UI-STANDARDS §9). Use for any number tile or chart.
---

# KPI tiles and charts (UI-STANDARDS §9)

## Building blocks

- `Metrics` — `src/components/ui.tsx` (the tile row)
- `Metric` — `src/components/ui.tsx` (`label`, `value`, `hint`, `tone: 'positive' | 'negative'`, `setting`: the item ⚙ after the label, `band`: the band tint, `delta`: the change of the figure)
- `MetricDelta` — `src/metricDelta.ts` (`{ value, against, good?: 'up' | 'down', unit?, format?, percent? }`; `deltaText` / `deltaTone` the text and colour)
- `DeltaValue` — `src/components/ui.tsx` (the difference alone, inline in a sentence or a Team overview headline tile)
- `MetricPair` — `src/components/ui.tsx` (two counts of one subject in the space of one tile: `label`, `parts` of `{ label, value, note?, band? }`)
- `BandTint` — `src/components/ui.tsx` (`'warning' | 'over' | 'balanced' | 'spare'`)
- `.band-tint` — `src/fresh.css` (the tint of a tile or cell from the `--hl-*` tokens, with `.band-tint-warning` / `-over` / `-balanced` / `-spare`)
- `Util` — `src/components/Util.tsx` (a utilization in the Utilization bands: ↑ red over, green balanced, ↓ blue spare; `unit={false}` in a table column whose header carries the %. Bands from the capacity settings: `{ overloadedAt, availableBelow }`)
- `useSettingGear` — `src/usePageSettingsGear.ts` (the item ⚙ of a tile whose number a shared setting drives — rules in `ui-buttons`)
- `ChartFrame` — `src/components/WorkloadCharts.tsx` (`legend`, `table`, `setTable`, `labels`, `legendAt`, `exportMenu`)
- `ExportMenu` — `src/components/ExportMenu.tsx` (Export ▾ of a chart's Table view — Excel / CSV with DataTable's formats and permission — and, with `extra`, the chart image; pass it as `ChartFrame`'s `exportMenu`)
- `chartPng` — `src/chartImage.ts` (a chart's SVG as a PNG with its title and legend, light theme, 2×)
- `Panel` — `src/components/ui.tsx` (every chart sits in one; header rules in `ui-panels`)
- `--viz-series-1` — `src/App.css` (Actual)
- `--viz-series-2` — `src/App.css` (Planned)
- `--viz-capacity` — `src/App.css` (Capacity / available hours)
- `epicSlots` — `src/chartUtils.ts` (colours for per-Epic series, in order)

## Rules — tiles

- `Metrics` / `Metric` only: label, number (one size, 24 px — from the CSS), optional hint. No hand-built tiles, no other number sizes.
- A change against another figure uses **one** delta format, the `delta` prop (UI-82): `delta={{ value: now - before, against: 'October', good: 'up' }}` draws `+12h` (sign, difference, unit, optional percentage), green / red by the good direction (plain without one, muted ±0) and "against October" under the value. A tile whose number is the change itself has `delta` and no `value`. Never ▲ / ▼, a `+` added by hand or "against …" in `value` or `hint` — a static test fails (`tests/kpi-delta.test.mjs`).
- At most what the page needs; Release pages at most three tiles (see `ui-release-pages`). The shared grid sets the tiles per row (UI-STANDARDS §9): up to four in one row of four, five or six in rows of five, seven or eight in two even rows of four, nine or more in rows of five — never set your own column count (six tiles still stand 5 + 1: to convert, not to copy). An Admin may set 4, 5 or 6 per row and Compact / Roomy tiles in Admin → Design defaults → KPI cards (UI-55); `Metrics` reads it — so build every tile row with `Metrics`.
- A utilization (tile value, tile hint, table cell, Total or group row) is `<Util value={…} bands={{ overloadedAt, availableBelow }} />` from the capacity settings — ↑ over `--danger`, balanced `--success`, ↓ spare `--viz-series-1`; `unit={false}` in a column whose header has the %. Never a plain or grey percentage, never your own colours. A status next to it (Overloaded, Balanced, Capacity) uses the same bands (`bandOf`), so status and colour agree.
- A tile whose number depends on a shared setting carries the item ⚙ after its label: `<Metric setting={gear('key')} …>` (§6, `ui-buttons`); in a row of tiles driven by one setting only the first has it.
- A tile that stands for a state is tinted with `band` (warning amber, over red, balanced green, spare blue) — never a class or style of your own; a warning state is named in the hint too ("Actuals not updated · …"), not by colour alone (UI-STANDARDS §9).
- Two counts of one subject are **one** `MetricPair` tile (two halves, a 1 px divider, short labels), the size of its neighbours — not two tiles, never more than two halves.

## Rules — charts

- Every chart is inside `ChartFrame`: legend, **Data labels** toggle and **Table / Chart** toggle come with it, plus axis names (UI-17). A chart without a table view is not allowed.
- A chart that may be exported gets **Export ▾** through `ChartFrame`'s `exportMenu`: an `ExportMenu` with the Table view's rows and, as `extra`, **Chart image (.png)** with `chartPng` (disabled with the reason while the Table view is shown). Never a second export menu or an own CSV writer.
- **Measure colours are fixed everywhere**: Actual `var(--viz-series-1)`, Planned `var(--viz-series-2)`, Capacity `var(--viz-capacity)`. Per-Epic series take `epicSlots` in order. Never pick your own palette; never hard-code a hex.
- Charts are inline SVG built like the existing ones in `src/components/WorkloadCharts.tsx` / `InsightCharts.tsx`; no external chart library.
- **Size**: Width ⅓ / ½ / ⅔ / Full of the 6-column grid, Height Small / Medium / Large; owner sets it in the chart's pop-up (Display), Size… or Arrange; every viewer may resize for themselves with the resize handle; "Size: yours · Reset to default" on a chart with an own size; below 720 px full width, no handle. Use the existing chart-size code (`src/components/ChartSize.tsx`) — do not build a second one.
- **Resize handle**: the only drag control — 20 px button bottom-right, snaps to presets with a dashed outline naming the size, arrow keys step, Enter keeps, Escape cancels, `aria-label` "Resize {object}: {size}" plus a polite live region; never on phones.

## Pattern

```tsx
<Metrics>
  <Metric label="Planned (h)" value={formatHours(planned)} />
  <Metric label="Actual (h)" value={formatHours(actual)} delta={{ value: actual - last, against: 'October', good: 'up', unit: 'h', format: formatHours }} />
  <Metric label="Change" delta={{ value: releases - releasesBefore, against: 'Q3 2026', good: 'up' }} />
</Metrics>

<Panel title="Hours per month" info="Bar chart. Actual hours booked on Month Tasks against planned hours, per month of the PI.">
  <ChartFrame legend={<>{/* legend items in the series colours */}</>} table={asTable} setTable={setAsTable} labels={[labels, setLabels]}>
    {asTable ? <DataTable … /> : <svg …>{/* bars in var(--viz-series-1), line in var(--viz-series-2) */}</svg>}
  </ChartFrame>
</Panel>
```

Copy the legend items and SVG markup from `WorkloadCharts.tsx` (it uses `LegendBar` / `LegendLine` and the series tokens).

## Do not

- Tiles with their own markup or font size; a second delta format (▲ / ▼, a hand-built sign or "against …" in a hint).
- A chart outside `ChartFrame`, without the table view, or in a colour other than its measure's token.
- A chart type eyebrow in the panel header.

## Checklist

- [ ] `Metrics` / `Metric`; a change only through `delta` (value, against, good); no own column count.
- [ ] Every utilization is `Util` with the settings' bands; a status beside it on the same bands.
- [ ] A state tile uses `band` (text at 4.5:1 checked in light and dark); two counts of one subject are a `MetricPair` as large as its neighbours.
- [ ] A new tile / panel driven by a shared setting gets its `setting` (the item ⚙: `setting={gear('key')}`) and a catalogue entry in `src/pageSettings.ts` (`itemSettings` for its page, the setting in `settingsCatalogue` and in the page's `pageSettingRows`).
- [ ] `ChartFrame` with legend, Data labels, Table / Chart.
- [ ] Actual / Planned / Capacity colours from the tokens.
- [ ] Sizes and resize from the shared chart-size code.
