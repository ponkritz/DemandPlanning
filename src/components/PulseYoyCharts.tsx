import { useId, useState, type ReactNode } from 'react'
import { longMonth, niceTicks, shortMonth, useElementWidth } from '../chartUtils'
import { useDataLabels } from '../useDataLabels'
import { useHeightFactor } from '../useChartSize'
import { countChange, deltaText, percentText } from '../pulseCompare'
import type { YoyCumulative, YoyMonthly } from '../pulseYoy'
import { AxisTitles } from './chartLabels'
import { Panel } from './ui'
import { ChartFrame, LegendLine, Tooltip, TooltipRow } from './WorkloadCharts'

// QV-110, QV-111 Pulse Check → Year, shown by default: this year against last year, month by month. Two panels, each a
// line chart in the app's chart frame (UI-STANDARDS §9: legend, Data labels, Table / Chart, axis names Month and
// Completed releases), this year in --viz-series-1, last year in --viz-series-2. The numbers come from src/pulseYoy.ts,
// which takes the period table's entries and the cumulative years (cumulativeYear over the Month tabs' counts) as they are. Loaded on demand (its own chunk).
const nowColor = 'var(--viz-series-1)', beforeColor = 'var(--viz-series-2)'
const monthName = (month: string) => new Intl.DateTimeFormat('en', { month: 'long' }).format(new Date(`${month}-01T00:00:00`))
const change = (now: number, before: number) => { const found = countChange(now, before); return `${deltaText(found)} (${percentText(found)})` }

type Line = { key: 'now' | 'before'; series: (number | null)[]; color: string; label: string; added?: (number | null)[] }

// The two lines over January to December: this year's stops at the current month (elapsed), last year's has every month.
function YearLines({ months, lines, elapsed, title, labelsKey, table }: { months: string[]; lines: Line[]; elapsed: number; title: string; labelsKey: string; table: ReactNode }) {
  const [wrap, width] = useElementWidth<HTMLDivElement>()
  const [asTable, setTable] = useState(false)
  const [hover, setHover] = useState<number | null>(null)
  const labels = useDataLabels(labelsKey)
  const id = useId()
  const count = months.length
  // Counts are whole releases: the axis goes to at least 4, so its ticks are never halves.
  const ticks = niceTicks(Math.max(4, ...lines.flatMap((entry) => entry.series).filter((value): value is number => value != null)), 4)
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
  const legend = <>{lines.map((entry) => <LegendLine key={entry.key} color={entry.color} label={entry.label} />)}</>
  const end = (entry: Line) => entry.key === 'now' ? elapsed - 1 : count - 1
  return <ChartFrame legend={legend} table={asTable} setTable={setTable} labels={labels}><div ref={wrap}>
    {asTable ? <div className="azure-table">{table}</div>
    : <div className="viz-plot">
      <svg className="viz-fixed" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-labelledby={`${id}-title`} tabIndex={0}
        onPointerMove={(event) => setHover(pick(event.clientX, event.currentTarget.getBoundingClientRect()))} onPointerLeave={() => setHover(null)}
        onKeyDown={(event) => { if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); setHover((value) => Math.min(count - 1, Math.max(0, (value ?? -1) + (event.key === 'ArrowLeft' ? -1 : 1)))) } else if (event.key === 'Escape') setHover(null) }}>
        <title id={`${id}-title`}>{`${title}: ${lines.map((entry) => `${entry.label} ${end(entry) >= 0 ? entry.series[end(entry)] ?? 0 : 0}`).join(', ')}`}</title>
        {ticks.map((value) => <g key={value}><line className="viz-grid" x1={pad.left} x2={pad.left + plotWidth} y1={y(value)} y2={y(value)} /><text className="viz-tick" x={pad.left - 8} y={y(value)} textAnchor="end" dominantBaseline="middle">{value}</text></g>)}
        {hover != null && <rect className="viz-selected-band" x={x(hover) - band / 2} y={pad.top} width={band} height={plotHeight} rx={4} />}
        {[...lines].reverse().map((entry) => <g key={entry.key}>
          <path d={path(entry.series)} fill="none" stroke={entry.color} strokeWidth={entry.key === 'now' ? 3 : 2} strokeLinejoin="round" strokeLinecap="round" />
          {entry.series.map((value, index) => value == null ? null : <circle key={index} className="viz-marker" cx={x(index)} cy={y(value)} r={index === hover ? 5 : narrow ? 2.5 : 3.5} fill={entry.color} />)}
        </g>)}
        {labels[0] && lines.map((entry) => entry.series.map((value, index) => value == null || value <= 0 ? null : <text key={`${entry.key}-${index}`} className="viz-data-label" x={x(index)} y={y(value) + (entry.key === 'now' ? -8 : 14)} textAnchor="middle">{value}</text>))}
        {months.map((month, index) => index % step === 0 && <text key={month} className="viz-tick" x={x(index)} y={height - pad.bottom + 16} textAnchor="middle">{shortMonth(month)}</text>)}
        <AxisTitles x="Month" y="Completed releases" left={pad.left} right={pad.left + plotWidth} bottom={height - 6} height={pad.top * 2 + plotHeight} />
      </svg>
      {hover != null && <Tooltip left={x(hover)} width={width}><strong>{monthName(months[hover])}</strong>
        {lines.map((entry) => entry.series[hover] == null ? null : <TooltipRow key={entry.key} color={entry.color} value={String(entry.series[hover])} label={entry.added ? `${entry.label} (+${entry.added[hover] ?? 0})` : entry.label} />)}</Tooltip>}
    </div>}
  </div></ChartFrame>
}

const cell = (value: number | null | undefined) => value ?? '—'

// QV-110 Completed releases per month: the period table's releases of each year, each in the latest month it is counted.
export function YoyMonthlyPanel({ data, year, last, note }: { data: YoyMonthly; year: string; last: string; note: string }) {
  const title = `Completed releases per month · ${year} vs ${last}`
  const table = <table className="viz-table"><thead><tr><th>Month</th><th className="num">{year}</th><th className="num">{last}</th><th className="num">Change</th></tr></thead><tbody>
    {data.months.map((month, index) => <tr key={month}><td>{monthName(month)}</td><td className="num">{cell(data.now[index])}</td><td className="num">{cell(data.before[index])}</td><td className="num">{data.now[index] == null ? '—' : change(data.now[index] ?? 0, data.before[index] ?? 0)}</td></tr>)}
    <tr className="matrix-total"><td>Total</td><td className="num">{data.nowTotal}</td><td className="num">{data.beforeTotal}</td><td className="num">{change(data.nowTotal, data.beforeTotal)}</td></tr>
  </tbody></table>
  return <Panel className="pulse-yoy" title={title} info={<ul>
    <li>Line chart. Per month, the Completed releases of {year} and of {last} over the streams counted — the releases of the table “Releases · {year} vs {last}” above, counted as it counts them.</li>
    <li>Each release counts once, in the latest month of its year it is counted in (the Month column of Download (Excel)), so the twelve months add up to the table's Total of each year (the Total row of the Table view).</li>
    <li>Change: the difference and its percentage of {last}; “—” when {last} has 0 in the month.{data.elapsed < data.months.length ? ` ${year}'s line stops at the current month.` : ''}</li>
    {note && <li>{note} They are not in either line.</li>}
  </ul>} action={<span className="record-count">{year}: {data.nowTotal} · {last}: {data.beforeTotal}</span>}>
    <YearLines months={data.months} elapsed={data.elapsed} title={title} labelsKey="pulse-yoy-monthly" table={table}
      lines={[{ key: 'now', series: data.now, color: nowColor, label: year }, { key: 'before', series: data.before, color: beforeColor, label: last }]} />
  </Panel>
}

// QV-111 Cumulative, two years: the All streams running total of the Month tabs' counts (cumulativeYear, monthCounts), this year beside last year.
export function YoyCumulativePanel({ data, year, last, note }: { data: YoyCumulative; year: string; last: string; note: string }) {
  const title = `Completed releases · ${year} and ${last}, cumulative`
  const current = data.elapsed > 0 && data.elapsed < data.months.length ? ` by ${longMonth(data.months[data.elapsed - 1])}` : ''
  const table = <table className="viz-table"><thead><tr><th>Month</th><th className="num">{year} month</th><th className="num">{year} cumulative</th><th className="num">{last} month</th><th className="num">{last} cumulative</th></tr></thead><tbody>
    {data.months.map((month, index) => <tr key={month}><td>{monthName(month)}</td><td className="num">{cell(data.nowMonthly[index])}</td><td className="num">{cell(data.now[index])}</td><td className="num">{cell(data.beforeMonthly[index])}</td><td className="num">{cell(data.before[index])}</td></tr>)}
  </tbody></table>
  return <Panel className="pulse-yoy-cumulative" title={title} info={<ul>
    <li>Line chart. Month by month from January, the Completed releases of all streams counted, added up (a running total): {year} beside {last}. Each month counts the Completed releases of its Month tab over the streams counted.</li>
    <li>Unlike “Completed releases per month”, which counts each release once in its latest month, a month here counts as its Month tab does (the same functions), so a release counted in two months counts in both and the counts an Admin entered for a month without data are included: the end of a line can be higher than the table's Total.</li>
    <li>{data.elapsed < data.months.length ? `${year}'s line stops at the current month; ${last}'s line has every month.` : 'Every month of both years.'}</li>
    {note && <li>{note} They are not in either line.</li>}
  </ul>} action={<span className="record-count">{year}: {data.nowTotal}{current} · {last}: {data.beforeTotal}</span>}>
    <YearLines months={data.months} elapsed={data.elapsed} title={title} labelsKey="pulse-yoy-cumulative" table={table}
      lines={[{ key: 'now', series: data.now, color: nowColor, label: `${year} (cumulative)`, added: data.nowMonthly }, { key: 'before', series: data.before, color: beforeColor, label: `${last} (cumulative)`, added: data.beforeMonthly }]} />
  </Panel>
}
