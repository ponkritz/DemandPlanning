import { useId, useRef, useState, type ReactNode } from 'react'
import { longMonth, niceTicks, shortMonth, useElementWidth } from '../chartUtils'
import { useDataLabels } from '../useDataLabels'
import { useHeightFactor } from '../useChartSize'
import { chartPng } from '../chartImage'
import { downloadPng } from '../download'
import { linesTable, namesDiffer, positionName, type LinesTable, type PeriodLine, type PeriodLines } from '../pulseYoy'
import { AxisTitles } from './chartLabels'
import { ExportMenu } from './ExportMenu'
import { EmptyState, Panel } from './ui'
import { ChartFrame, LegendLine, Tooltip, TooltipRow } from './WorkloadCharts'

// QV-110, QV-128, QV-129, QV-130, QV-131 Pulse Check's line charts, one implementation for every period but a Month: the
// Year view (this year against last year, Years 2 · 3) and the Quarter, Half-year, PI and Date range views (the period
// against the period compared with, Periods 2 · 3). Two panels, each a line chart in the app's chart frame
// (UI-STANDARDS §9: legend, Data labels, Table / Chart, axis names Month and Completed releases, and Export: the chart
// as an image, its Table view as Excel or CSV), the period shown in --viz-series-1, the period compared with in
// --viz-series-2, the one before that in --viz-series-3. The numbers come from src/pulseYoy.ts: the monthly lines from
// the periods' own entries, the cumulative lines their running total. Loaded on demand (its own chunk).
const colors = ['var(--viz-series-1)', 'var(--viz-series-2)', 'var(--viz-series-3)']

type Line = PeriodLine & { color: string; name: string; at: number }

function Lines({ data, monthly, title, labelsKey, table, cumulative }: { data: PeriodLines; monthly: PeriodLines; title: string; labelsKey: string; table: LinesTable; cumulative: boolean }) {
  const [wrap, width] = useElementWidth<HTMLDivElement>()
  const [asTable, setTable] = useState(false)
  const [hover, setHover] = useState<number | null>(null)
  const labels = useDataLabels(labelsKey)
  const svg = useRef<SVGSVGElement>(null)
  const id = useId()
  const count = data.positions
  const lines: Line[] = data.lines.map((line, at) => ({ ...line, at, color: colors[at] ?? colors[colors.length - 1], name: cumulative ? `${line.label} (cumulative)` : line.label })).filter((line) => !line.why)
  const differ = namesDiffer(monthly)
  // Counts are whole releases: the axis goes to at least 4, so its ticks are never halves.
  const ticks = niceTicks(Math.max(4, ...lines.flatMap((entry) => entry.values).filter((value): value is number => value != null)), 4)
  const top = ticks[ticks.length - 1]
  const narrow = width < 520
  const height = Math.round(300 * useHeightFactor()), pad = { top: 22, right: 14, bottom: 52, left: 56 }
  const plotWidth = Math.max(10, width - pad.left - pad.right), plotHeight = height - pad.top - pad.bottom
  const band = plotWidth / Math.max(1, count)
  const x = (index: number) => pad.left + band * (index + 0.5)
  const y = (value: number) => pad.top + plotHeight - value / top * plotHeight
  const step = band < 30 ? 2 : 1
  const path = (series: (number | null)[]) => series.map((value, index) => value == null ? '' : `${index === 0 || series[index - 1] == null ? 'M' : 'L'}${x(index).toFixed(1)},${y(value).toFixed(1)}`).join('')
  const pick = (clientX: number, rect: DOMRect) => Math.min(count - 1, Math.max(0, Math.floor((clientX - rect.left - pad.left) / band)))
  const legend = <>{lines.map((entry) => <LegendLine key={entry.at} color={entry.color} label={entry.name} />)}</>
  const end = (entry: Line) => entry.values.reduce<number | null>((last, value) => value ?? last, null) ?? 0
  const tick = (index: number) => { const month = data.lines.map((line) => line.months[index]).find(Boolean); return month ? shortMonth(month) : `M${index + 1}` }
  const cell = (value: string | number | null | undefined) => value ?? '—'
  const exportMenu = <ExportMenu name={title} table={() => ({ headers: table.headers, rows: [...table.rows, ...(table.total ? [table.total] : [])] })}
    extra={{ label: 'Chart image (.png)', disabled: asTable ? 'Show the chart (Chart) to save it as an image.' : undefined, run: async () => {
      if (!svg.current) throw new Error('Show the chart (Chart) to save it as an image.')
      const file = `${title.replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '')}.png`
      downloadPng(await chartPng(svg.current, title, lines.map((entry) => ({ label: entry.name, color: entry.color }))), file)
      return `${file} saved: the chart with its title and legend.`
    } }} />
  return <ChartFrame legend={legend} table={asTable} setTable={setTable} labels={labels} exportMenu={exportMenu}><div ref={wrap}>
    {asTable ? <div className="azure-table"><table className="viz-table"><thead><tr>{table.headers.map((header, index) => <th key={header} className={index ? 'num' : undefined}>{header}</th>)}</tr></thead><tbody>
      {table.rows.map((row, index) => <tr key={index}>{row.map((value, column) => <td key={column} className={column ? 'num' : undefined}>{cell(value)}</td>)}</tr>)}
      {table.total && <tr className="matrix-total">{table.total.map((value, column) => <td key={column} className={column ? 'num' : undefined}>{cell(value)}</td>)}</tr>}
    </tbody></table></div>
    : <div className="viz-plot">
      <svg ref={svg} className="viz-fixed" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-labelledby={`${id}-title`} tabIndex={0}
        onPointerMove={(event) => setHover(pick(event.clientX, event.currentTarget.getBoundingClientRect()))} onPointerLeave={() => setHover(null)}
        onKeyDown={(event) => { if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); setHover((value) => Math.min(count - 1, Math.max(0, (value ?? -1) + (event.key === 'ArrowLeft' ? -1 : 1)))) } else if (event.key === 'Escape') setHover(null) }}>
        <title id={`${id}-title`}>{`${title}: ${lines.map((entry) => `${entry.name} ${end(entry)}`).join(', ')}`}</title>
        {ticks.map((value) => <g key={value}><line className="viz-grid" x1={pad.left} x2={pad.left + plotWidth} y1={y(value)} y2={y(value)} /><text className="viz-tick" x={pad.left - 8} y={y(value)} textAnchor="end" dominantBaseline="middle">{value}</text></g>)}
        {hover != null && <rect className="viz-selected-band" x={x(hover) - band / 2} y={pad.top} width={band} height={plotHeight} rx={4} />}
        {[...lines].reverse().map((entry) => <g key={entry.at}>
          <path d={path(entry.values)} fill="none" stroke={entry.color} strokeWidth={entry.at === 0 ? 3 : 2} strokeLinejoin="round" strokeLinecap="round" />
          {entry.values.map((value, index) => value == null ? null : <circle key={index} className="viz-marker" cx={x(index)} cy={y(value)} r={index === hover ? 5 : narrow ? 2.5 : 3.5} fill={entry.color} />)}
        </g>)}
        {labels[0] && lines.map((entry) => entry.values.map((value, index) => value == null || value <= 0 ? null : <text key={`${entry.at}-${index}`} className="viz-data-label" x={x(index)} y={y(value) + (entry.at === 0 ? -8 : 14)} textAnchor="middle">{value}</text>))}
        {Array.from({ length: count }, (_, index) => index % step === 0 && <text key={index} className="viz-tick" x={x(index)} y={height - pad.bottom + 16} textAnchor="middle">{tick(index)}</text>)}
        <AxisTitles x="Month" y="Completed releases" left={pad.left} right={pad.left + plotWidth} bottom={height - 6} height={pad.top * 2 + plotHeight} />
      </svg>
      {hover != null && <Tooltip left={x(hover)} width={width}><strong>{positionName(monthly, hover) || `Month ${hover + 1}`}</strong>
        {lines.map((entry) => { const value = entry.values[hover], month = entry.months[hover]; if (value == null) return null
          const added = cumulative ? monthly.lines[entry.at]?.values[hover] : undefined
          return <TooltipRow key={entry.at} color={entry.color} value={String(value)} label={`${entry.name}${differ && month ? ` · ${shortMonth(month)}` : ''}${added != null ? ` (+${added})` : ''}`} /> })}</Tooltip>}
    </div>}
  </div></ChartFrame>
}

const names = (labels: string[]) => labels.length < 2 ? labels.join('') : `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`
const totals = (data: PeriodLines, by = '') => data.lines.map((line, at) => `${line.label}: ${line.total ?? '—'}${at === 0 ? by : ''}`).join(' · ')

// Shared by both panels: the periods, the table the counts come from, the controls (Compare with, Years / Periods) and
// the note on the streams not counted. periods: one line of ⓘ per period (its dates); why: no chart (a Date range under a
// month), said in the panel.
export interface LinesPanelProps { data: PeriodLines; table: string; labelsKey: string; note: string; periods?: string[]; controls?: ReactNode; why?: string }

// QV-110, QV-129 Completed releases per month: the releases of each period, each in the latest month it is counted in.
export function PeriodMonthlyPanel({ data, table: tableTitle, labelsKey, note, periods = [], controls, why }: LinesPanelProps) {
  const [shown, compared] = data.lines
  const title = `Completed releases per month · ${data.lines.map((line) => line.label).join(' vs ')}`
  const others = data.lines.slice(1).map((line) => line.label)
  return <Panel className="pulse-yoy" title={title} info={<ul>
    <li>Line chart. Per month, the Completed releases of {shown?.label} and of {names(others)} over the streams counted — the releases of the table “{tableTitle}” above, counted as it counts them.</li>
    {periods.map((line) => <li key={line}>{line}</li>)}
    <li>Each release counts once, in the latest month of its period it is counted in (the Month column of Download (Excel)), so the months of each line add up to that period's Total (the Total row of the Table view).</li>
    {namesDiffer(data) && <li>Month by position: the first month of each period above the first, and so on; the tooltip and the Table view name each period's month.</li>}
    {compared && !compared.why && <li>Change: the difference and its percentage of {compared.label}; “—” when {compared.label} has 0 in the month.</li>}
    {data.running && <li>{shown?.label}'s line stops at the current month.</li>}
    {data.lines.filter((line) => line.why).map((line) => <li key={line.label}>{line.label}: {line.why}</li>)}
    <li>Export: the chart as an image (.png, with its title and legend) or its Table view as Excel or CSV.</li>
    {note && <li>{note} They are not in any line.</li>}
  </ul>} action={<div className="button-row">{controls}<span className="record-count">{totals(data)}</span></div>}>
    {why ? <EmptyState title="No month-by-month chart." detail={why} />
      : <Lines data={data} monthly={data} title={title} labelsKey={labelsKey} table={linesTable(data)} cumulative={false} />}
  </Panel>
}

// QV-128 Cumulative: the running total of the chart above, month by month, for each period.
export function PeriodCumulativePanel({ data: monthly, cumulative, labelsKey, note }: { data: PeriodLines; cumulative: PeriodLines; labelsKey: string; note: string }) {
  const [shown] = monthly.lines
  const title = `Completed releases · ${names(monthly.lines.map((line) => line.label))}, cumulative`
  const last = shown ? shown.values.reduce<number>((at, value, index) => value == null ? at : index, -1) : -1
  const by = monthly.running && last >= 0 && shown?.months[last] ? ` by ${longMonth(shown.months[last])}` : ''
  return <Panel className="pulse-yoy-cumulative" title={title} info={<ul>
    <li>Line chart. Month by month from the first month of each period, the running total of the chart “Completed releases per month” above: {names(monthly.lines.map((line) => line.label))}.</li>
    <li>Each line is that chart's line added up, so it ends at the same Total — the period table's Total: each release once, in its latest month.</li>
    <li>{monthly.running ? `${shown?.label}'s line stops at the current month; the other lines have every month.` : 'Every month of each period.'}</li>
    {note && <li>{note} They are not in any line.</li>}
  </ul>} action={<span className="record-count">{totals(cumulative, by)}</span>}>
    <Lines data={cumulative} monthly={monthly} title={title} labelsKey={labelsKey} table={linesTable(monthly, cumulative)} cumulative />
  </Panel>
}
