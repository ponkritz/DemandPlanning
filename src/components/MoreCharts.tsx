import { useId, useState, type KeyboardEvent, type ReactNode } from 'react'
import { barPath, columnPath, useElementWidth } from '../chartUtils'
import { textWidth } from '../chartElements'
import { formatShown, formatValue, planShare, valueText, waterfallBars } from '../onDemandInsights'
import { useHeightFactor } from '../useChartSize'
import { useDataLabels } from '../useDataLabels'
import { AxisTitles, WrappedLabel } from './chartLabels'
import { LegendAround } from './ChartElements'
import { drillHint, gone, name, num, PivotTable, scale, tickOf, valueFormat, type ChartProps } from './InsightCharts'
import { ChartFrame, LegendBar, Tooltip, TooltipRow } from './WorkloadCharts'
import { useHover } from '../useHover'

// CHT-92…CHT-94 The heatmap, Planned against actual and waterfall of an insight, in the app's chart frame like the
// charts of InsightCharts.tsx: legend, Data labels (on unless switched off), Table / Chart, keyboard, tooltip and the
// rows behind a cell or bar.

const actualColor = 'var(--viz-series-1)', planColor = 'var(--viz-series-2)'
// Along the rows or columns with the arrow keys, Enter lists the rows, Escape leaves.
function useMark(count: number, back: string, forth: string, open?: (index: number) => void) {
  const [hover, setHover] = useHover(count)
  const keyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    if (event.key === back || event.key === forth) { event.preventDefault(); setHover((value) => Math.min(count - 1, Math.max(0, (value ?? -1) + (event.key === back ? -1 : 1)))) }
    else if (event.key === 'Enter' && hover != null && open) { event.preventDefault(); open(hover) }
    else if (event.key === 'Escape') setHover(null)
  }
  return { hover, setHover, keyDown }
}
// The frame and the SVG every chart here shares. words: what a screen reader hears, after the chart's title.
function Frame({ chart, words, legend, labels, width, height, keyDown, leave, tooltip, wrap, children }: {
  chart: ChartProps; words: string; legend: ReactNode; labels: [boolean, (on: boolean) => void]; width: number; height: number
  keyDown: (event: KeyboardEvent<SVGSVGElement>) => void; leave: () => void; tooltip: ReactNode; wrap: React.Ref<HTMLDivElement>; children: ReactNode
}) {
  const { page, insight, data, el, onDrill } = chart
  const [table, setTable] = useState(false)
  const id = useId()
  return <ChartFrame legend={legend} legendAt={el.legend} table={table} setTable={setTable} labels={labels}><LegendAround at={el.legend} legend={legend}><div ref={wrap}>
    {table ? <PivotTable page={page} insight={insight} data={data} /> : <div className="viz-plot">
      <svg className={`viz-fixed${onDrill ? ' viz-drill' : ''}`} width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-labelledby={`${id}-title`} aria-describedby={onDrill ? `${id}-desc` : undefined} tabIndex={0} onKeyDown={keyDown} onPointerLeave={leave}>
        <title id={`${id}-title`}>{`${insight.title}: ${words}`}</title>
        {onDrill && <desc id={`${id}-desc`}>{drillHint}</desc>}
        {children}
      </svg>
      {tooltip}
    </div>}
  </div></LegendAround></ChartFrame>
}

// CHT-92: categories down, the second field across; the number in each cell. The colour goes no darker than 70 %, so
// that the number stays readable on every cell, in the light and the dark theme.
const shadeFrom = 0.06, shadeTo = 0.7
export function HeatmapChart(props: ChartProps) {
  const { page, insight, data, el, onDrill } = props
  const [wrap, width] = useElementWidth<HTMLDivElement>()
  const labels = useDataLabels(`ondemand-${insight.id}`, el.labels ?? true)
  const rows = data.categories.length, cols = data.series.length
  const { hover, setHover, keyDown: along } = useMark(rows * cols, 'ArrowLeft', 'ArrowRight', onDrill && ((cell) => onDrill(Math.floor(cell / cols), cell % cols)))
  const keyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') { along(event); return }
    event.preventDefault()
    const next = (hover ?? -cols) + (event.key === 'ArrowUp' ? -cols : cols)
    if (next >= 0 && next < rows * cols) setHover(next)
  }
  const factor = useHeightFactor()
  const cellHeight = Math.round(Math.max(30, Math.min(46, (320 - 70) / Math.max(1, rows))) * factor)
  const pad = { top: el.axisX ? 40 : 6, right: 8, bottom: el.titleX ? 24 : 6, left: el.axisY ? Math.min(width < 520 ? 110 : 180, Math.round(width * 0.34)) : el.titleY ? 28 : 8 }
  const plotWidth = Math.max(10, width - pad.left - pad.right), cellWidth = plotWidth / Math.max(1, cols)
  const height = pad.top + rows * cellHeight + pad.bottom
  const values = data.values.flat().filter((value): value is number => !gone(value))
  const least = values.length ? Math.min(...values) : 0, most = values.length ? Math.max(...values) : 0
  const shade = (value: number) => most > least ? shadeFrom + (value - least) / (most - least) * (shadeTo - shadeFrom) : shadeTo
  const swatch = (part: number) => `color-mix(in srgb, ${actualColor} ${Math.round(part * 100)}%, var(--surface))`
  const show = (value: number | null) => formatShown(value, data.unit)
  const format = valueFormat(el, data), short = tickOf(data.unit)
  const text = (value: number) => el.decimals == null && !el.code ? short(value) : format(value)
  const step = Math.max(1, Math.ceil(34 / cellWidth)), chars = Math.max(4, Math.floor(cellWidth * step / 6.6))
  const at = hover == null ? null : { row: Math.floor(hover / cols), col: hover % cols }
  const measure = valueText(page, insight, data.currency)
  return <Frame chart={props} wrap={wrap} labels={labels} width={width} height={height} keyDown={keyDown} leave={() => setHover(null)}
    words={data.categories.map((cat, row) => `${cat.label} (${data.series.map((ser, col) => `${ser.label} ${show(data.values[row][col])}`).join(', ')})`).join(', ')}
    legend={<><LegendBar color={swatch(shadeFrom)} label={`${formatValue(least)} — lowest`} /><LegendBar color={swatch(shadeTo)} label={`${formatValue(most)} — highest`} /></>}
    tooltip={at && <Tooltip left={pad.left + cellWidth * (at.col + 0.5)} top={pad.top + cellHeight * (at.row + 1)} width={width}><strong>{data.categories[at.row].label} · {data.series[at.col].label}</strong>
      <TooltipRow color={actualColor} value={show(data.values[at.row][at.col])} label={measure} /></Tooltip>}>
    {el.axisX && data.series.map((ser, col) => col % step === 0 && <WrappedLabel key={ser.key} text={ser.label} x={pad.left + cellWidth * (col + 0.5)} y={16} chars={chars} />)}
    {data.categories.map((cat, row) => <g key={cat.key}>
      {el.axisY && <WrappedLabel className="viz-row-label" text={cat.label} x={pad.left - 8} y={pad.top + cellHeight * (row + 0.5)} anchor="end" middle chars={Math.max(6, Math.floor((pad.left - 14) / 6.6))} lineHeight={12} />}
      {data.series.map((ser, col) => {
        const value = data.values[row][col], index = row * cols + col, label = gone(value) ? '' : text(value!)
        const x = pad.left + cellWidth * col, y = pad.top + cellHeight * row
        return <g key={ser.key} onPointerEnter={() => setHover(index)} onClick={onDrill ? () => onDrill(row, col) : undefined}>
          <rect className={index === hover ? 'viz-cell viz-cell-active' : 'viz-cell'} x={x + 1} y={y + 1} width={Math.max(1, cellWidth - 2)} height={cellHeight - 2} rx={4} fill={actualColor} fillOpacity={gone(value) ? 0 : shade(value!)} />
          {labels[0] && label && textWidth(label) <= cellWidth - 4 && <text className="viz-end-label" x={x + cellWidth / 2} y={y + cellHeight / 2} textAnchor="middle" dominantBaseline="middle">{label}</text>}
        </g>
      })}
    </g>)}
    <AxisTitles x={insight.options?.xTitle || name(page, insight.second)} y={insight.options?.yTitle || name(page, insight.category)} left={pad.left} right={pad.left + plotWidth} bottom={height - 4} height={pad.top * 2 + rows * cellHeight} showX={el.titleX} showY={el.titleY} />
  </Frame>
}

// CHT-93: a bar for the actual on a light band as long as the plan, the plan's mark at its end, and actual ÷ planned.
export function BulletChart(props: ChartProps) {
  const { page, insight, data, el, onDrill } = props
  const [wrap, width] = useElementWidth<HTMLDivElement>()
  const labels = useDataLabels(`ondemand-${insight.id}`, el.labels ?? true)
  const rows = data.categories.length
  const { hover, setHover, keyDown } = useMark(rows, 'ArrowUp', 'ArrowDown', onDrill && ((row) => onDrill(row, null)))
  const factor = useHeightFactor()
  const rowHeight = Math.round(Math.max(34, Math.min(60, (320 - 50) / Math.max(1, rows))) * factor), band = Math.round(rowHeight * 0.62), bar = Math.round(rowHeight * 0.3)
  const pad = { top: 6, right: 72, bottom: el.axisX ? el.titleX ? 44 : 30 : el.titleX ? 26 : 10, left: el.axisY ? Math.min(width < 520 ? 110 : 180, Math.round(width * 0.34)) : el.titleY ? 28 : 10 }
  const plotWidth = Math.max(10, width - pad.left - pad.right), height = pad.top + rows * rowHeight + pad.bottom
  const values = data.values.flat().filter((value): value is number => !gone(value))
  const ticks = scale(Math.min(0, ...values), Math.max(0, ...values), Math.max(2, Math.min(5, Math.floor(plotWidth / 80))))
  const low = ticks[0], high = ticks[ticks.length - 1]
  const x = (value: number) => pad.left + (value - low) / (high - low || 1) * plotWidth
  const ticked = tickOf(data.unit), format = valueFormat(el, data)
  const [actualName, planName] = data.series.map((ser) => ser.label)
  // "Actual hours" says what it is; "Hours" is named "Actual: Hours".
  const named = (word: string, label: string) => label.toLowerCase().includes(word.toLowerCase()) ? label : `${word}: ${label}`
  // The number at the end: the share of the plan; without a plan the actual itself.
  const endText = (row: number) => { const share = planShare(data.values[row]); return share == null ? format(data.values[row][0]) : formatShown(gone(share) ? share : Math.round(share), '%') }
  const strip = (from: number, to: number, y: number, size: number) => { const left = Math.min(x(from), x(to)), w = Math.abs(x(to) - x(from)); return to > from ? barPath(left, y, w, size, Math.min(4, size / 2)) : w > 0 ? `M${left},${y}h${w}v${size}h${-w}Z` : '' }
  return <Frame chart={props} wrap={wrap} labels={labels} width={width} height={height} keyDown={keyDown} leave={() => setHover(null)}
    words={data.categories.map((cat, row) => { const share = planShare(data.values[row]); return `${cat.label} ${actualName} ${format(data.values[row][0])}, ${planName} ${format(data.values[row][1])}${share == null || gone(share) ? '' : ` (${Math.round(share)}% of the plan)`}` }).join(', ')}
    legend={<><LegendBar color={actualColor} label={named('Actual', actualName)} /><LegendBar color={`color-mix(in srgb, ${planColor} 25%, var(--surface))`} label={named('Planned', planName)} /><li><i className="viz-key-tick" aria-hidden="true" />Plan mark</li></>}
    tooltip={hover != null && <Tooltip left={x(Math.max(0, num(data.values[hover][0])))} top={pad.top + rowHeight * (hover + 1)} width={width}><strong>{data.categories[hover].label}</strong>
      <TooltipRow color={actualColor} value={format(data.values[hover][0])} label={actualName} /><TooltipRow color={planColor} value={format(data.values[hover][1])} label={planName} />
      <small>Actual ÷ planned: {formatShown(planShare(data.values[hover]), '%')}</small></Tooltip>}>
    {ticks.map((value) => <g key={value}><line className="viz-grid" x1={x(value)} x2={x(value)} y1={pad.top} y2={height - pad.bottom} />{el.axisX && <text className="viz-tick" x={x(value)} y={height - pad.bottom + 16} textAnchor="middle">{ticked(value)}</text>}</g>)}
    {data.categories.map((cat, row) => {
      const [actual, plan] = data.values[row], middle = pad.top + rowHeight * (row + 0.5)
      return <g key={cat.key} onPointerEnter={() => setHover(row)} onClick={onDrill ? () => onDrill(row, null) : undefined}>
        <rect className={row === hover ? 'viz-row-active' : 'viz-row-hit'} x={0} y={pad.top + row * rowHeight} width={width} height={rowHeight} rx={4} />
        {el.axisY && <WrappedLabel className="viz-row-label" text={cat.label} x={pad.left - 8} y={middle} anchor="end" middle chars={Math.max(6, Math.floor((pad.left - 14) / 6.6))} lineHeight={12} />}
        {!gone(plan) && <path d={strip(0, plan!, middle - band / 2, band)} fill={planColor} fillOpacity={0.25} />}
        {!gone(actual) && <path className="viz-bar viz-bar-active" d={strip(0, actual!, middle - bar / 2, bar)} fill={actualColor} />}
        {!gone(plan) && <line className="viz-tick-mark" x1={x(plan!)} x2={x(plan!)} y1={middle - band / 2 - 2} y2={middle + band / 2 + 2} />}
        {labels[0] && <text className="viz-end-label" x={x(Math.max(0, num(actual), num(plan))) + 8} y={middle} dominantBaseline="middle">{endText(row)}</text>}
      </g>
    })}
    <AxisTitles x={insight.options?.xTitle || valueText(page, insight, data.currency)} y={insight.options?.yTitle || name(page, insight.category)} left={pad.left} right={pad.left + plotWidth} bottom={height - 4} height={pad.top * 2 + rows * rowHeight} showX={el.titleX} showY={el.titleY} />
  </Frame>
}

// CHT-94: from the running total before a category to the one after it. Up and down differ by colour and by the sign on
// the number — a light blue with a blue edge and a grey, never green and red: a waterfall does not know whether more is good.
const waterfallColors = { total: actualColor, up: `color-mix(in srgb, ${actualColor} 40%, var(--surface))`, down: 'var(--viz-other)' }
export function WaterfallChart(props: ChartProps) {
  const { page, insight, data, el, onDrill } = props
  const [wrap, width] = useElementWidth<HTMLDivElement>()
  const labels = useDataLabels(`ondemand-${insight.id}`, el.labels ?? true)
  const bars = waterfallBars(data, insight.options?.startTotal)
  const open = (index: number) => { const category = bars[index].category; if (category != null) onDrill?.(category, null) }
  const { hover, setHover, keyDown } = useMark(bars.length, 'ArrowLeft', 'ArrowRight', onDrill && open)
  const height = Math.round(320 * useHeightFactor())
  const pad = { top: 24, right: 20, bottom: el.axisX ? el.titleX ? 72 : 56 : el.titleX ? 26 : 10, left: el.axisY ? 62 : el.titleY ? 28 : 10 }
  const plotWidth = Math.max(10, width - pad.left - pad.right), plotHeight = height - pad.top - pad.bottom
  const ends = bars.flatMap((bar) => [bar.from, bar.to]).filter((value) => !gone(value))
  const ticks = scale(Math.min(0, ...ends), Math.max(0, ...ends), 4)
  const low = ticks[0], high = ticks[ticks.length - 1]
  const y = (value: number) => pad.top + plotHeight - (value - low) / (high - low || 1) * plotHeight
  const band = plotWidth / Math.max(1, bars.length), barWidth = Math.max(4, Math.min(72, band * 0.66))
  const cx = (index: number) => pad.left + band * (index + 0.5)
  const step = Math.max(1, Math.ceil(40 / band)), chars = Math.max(4, Math.min(14, Math.floor(band * step / 6.6)))
  const ticked = tickOf(data.unit), format = valueFormat(el, data)
  const text = (value: number) => el.decimals == null && !el.code ? ticked(value) : format(value)
  const signed = (bar: typeof bars[number], words: (value: number) => string) => bar.kind === 'total' || gone(bar.value) ? words(bar.value) : `${bar.kind === 'up' ? '+' : '−'}${words(Math.abs(bar.value))}`
  const measure = valueText(page, insight, data.currency)
  return <Frame chart={props} wrap={wrap} labels={labels} width={width} height={height} keyDown={keyDown} leave={() => setHover(null)}
    words={bars.map((bar) => `${bar.label} ${signed(bar, format)}`).join(', ')}
    legend={<><LegendBar color={waterfallColors.total} label="Total" /><LegendBar color={waterfallColors.up} label="Up (+)" />{bars.some((bar) => bar.kind === 'down') && <LegendBar color={waterfallColors.down} label="Down (−)" />}</>}
    tooltip={hover != null && bars[hover] && <Tooltip left={cx(hover)} width={width}><strong>{bars[hover].label}</strong>
      <TooltipRow color={waterfallColors[bars[hover].kind]} value={signed(bars[hover], format)} label={measure} />
      {bars[hover].kind !== 'total' && <small>Running total: {format(bars[hover].to)}</small>}</Tooltip>}>
    {ticks.map((value) => <g key={value}><line className="viz-grid" x1={pad.left} x2={pad.left + plotWidth} y1={y(value)} y2={y(value)} />{el.axisY && <text className="viz-tick" x={pad.left - 8} y={y(value)} textAnchor="end" dominantBaseline="middle">{ticked(value)}</text>}</g>)}
    {bars.map((bar, index) => {
      const drawn = !gone(bar.from) && !gone(bar.to), top = drawn ? y(Math.max(bar.from, bar.to)) : 0, size = drawn ? Math.abs(y(bar.from) - y(bar.to)) : 0, left = cx(index) - barWidth / 2
      const label = signed(bar, text)
      return <g key={bar.category ?? 'total'} onPointerEnter={() => setHover(index)} onClick={onDrill ? () => open(index) : undefined}>
        <rect className={index === hover ? 'viz-row-active' : 'viz-row-hit'} x={pad.left + band * index} y={pad.top} width={band} height={plotHeight} rx={4} />
        {drawn && <path className="viz-bar viz-bar-active" d={bar.kind === 'total' && bar.to > 0 ? columnPath(left, top, barWidth, size) : `M${left},${top}h${barWidth}v${Math.max(1, size)}h${-barWidth}Z`} fill={bar.kind === 'down' ? waterfallColors.down : actualColor} fillOpacity={bar.kind === 'up' ? 0.4 : 1} stroke={bar.kind === 'up' ? actualColor : 'none'} />}
        {drawn && index < bars.length - 1 && <line className="viz-reference viz-target" x1={left + barWidth} x2={cx(index + 1) - barWidth / 2} y1={y(bar.to)} y2={y(bar.to)} />}
        {labels[0] && drawn && textWidth(label) <= band && <text className="viz-data-label" x={cx(index)} y={top - 6} textAnchor="middle">{label}</text>}
        {el.axisX && index % step === 0 && <WrappedLabel text={bar.label} x={cx(index)} y={height - pad.bottom + 16} chars={chars} />}
      </g>
    })}
    {low < 0 && <line className="viz-reference" x1={pad.left} x2={pad.left + plotWidth} y1={y(0)} y2={y(0)} />}
    <AxisTitles x={insight.options?.xTitle || name(page, insight.category)} y={insight.options?.yTitle || measure} left={pad.left} right={pad.left + plotWidth} bottom={height - 4} height={pad.top * 2 + plotHeight} showX={el.titleX} showY={el.titleY} />
  </Frame>
}
