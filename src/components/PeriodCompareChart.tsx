import { useId, useState } from 'react'
import { streamLabel } from '../streams'
import { formatShortDate } from '../format'
import { columnPath, niceTicks, useElementWidth } from '../chartUtils'
import { useDataLabels } from '../useDataLabels'
import { useHeightFactor } from '../useChartSize'
import { periodComparison, type PeriodChange, type PeriodStream } from '../pulsePeriods'
import type { RangeSlice } from '../pulseRange'
import { compareGroups, compareOptions, comparedPeriod, countChange, deltaText, percentText, shownPeriod, type CompareGroup, type CompareTarget, type CompareWith, type ComparedPeriod } from '../pulseCompare'
import { AxisTitles, WrappedLabel } from './chartLabels'
import { NotCounted } from './ReleaseQuadrants'
import { EmptyState, Panel, Segmented } from './ui'
import { ChartFrame, LegendBar, Tooltip, TooltipRow } from './WorkloadCharts'

// QV-101, QV-102 Pulse Check: Completed and Supported per stream in the period shown against the period compared with
// (Previous period, or Same period last year) — a grouped column chart in the app's chart frame (UI-STANDARDS §9:
// legend, Data labels, Table / Chart, axis names). Completed takes --viz-series-3, Supported --viz-series-4; the
// period compared with is the same colour, lighter (.viz-bar-compare); a stream not counted (QV-66) is drawn in the
// neutral colour and stays out of All streams. The counts are the period table's (periodComparison over the page's
// periodStreams); with Previous period they are the table's own rows. Loaded on demand (its own chunk).
const completedColor = 'var(--viz-series-3)', supportedColor = 'var(--viz-series-4)', mutedColor = 'var(--viz-other)'
type Series = { key: 'completed' | 'supported'; at: 0 | 1; color: string; label: string }

function Chart({ groups, shown, compared, title }: { groups: CompareGroup[]; shown: ComparedPeriod; compared: ComparedPeriod; title: string }) {
  const [wrap, width] = useElementWidth<HTMLDivElement>()
  const [table, setTable] = useState(false)
  const [hover, setHover] = useState<number | null>(null)
  const labels = useDataLabels('pulse-compare')
  const id = useId()
  const none = Boolean(compared.why)
  const anySupported = groups.some((group) => group.supported)
  const series: Series[] = [
    { key: 'completed', at: 0, color: completedColor, label: `Completed · ${shown.label}` },
    ...(none ? [] : [{ key: 'completed', at: 1, color: completedColor, label: `Completed · ${compared.label}` } as Series]),
    ...(anySupported ? [{ key: 'supported', at: 0, color: supportedColor, label: `Supported · ${shown.label}` } as Series, ...(none ? [] : [{ key: 'supported', at: 1, color: supportedColor, label: `Supported · ${compared.label}` } as Series])] : []),
  ]
  const value = (group: CompareGroup, entry: Series) => entry.key === 'completed' ? group.completed[entry.at] : group.supported?.[entry.at]
  const values = groups.flatMap((group) => series.map((entry) => value(group, entry) ?? 0))
  const ticks = niceTicks(Math.max(1, ...values), 4)
  const top = ticks[ticks.length - 1]
  const height = Math.round(300 * useHeightFactor()), pad = { top: 22, right: 14, bottom: 70, left: 56 }
  const plotWidth = Math.max(10, width - pad.left - pad.right), plotHeight = height - pad.top - pad.bottom
  const band = plotWidth / Math.max(1, groups.length)
  const barWidth = Math.max(3, Math.min(22, band * 0.8 / Math.max(1, series.length)))
  const x = (index: number) => pad.left + band * (index + 0.5)
  const y = (count: number) => pad.top + plotHeight - count / top * plotHeight
  const barX = (index: number, at: number) => x(index) - barWidth * series.length / 2 + barWidth * at
  const pick = (clientX: number, rect: DOMRect) => Math.min(groups.length - 1, Math.max(0, Math.floor((clientX - rect.left - pad.left) / band)))
  const legend = <>{series.map((entry) => <LegendBar key={`${entry.key}${entry.at}`} color={entry.color} label={entry.label} className={entry.at ? 'viz-key-compare' : undefined} />)}</>
  const change = (pair: [number, number] | undefined) => { if (!pair || none) return { delta: '—', percent: '—' }; const found = countChange(pair[0], pair[1]); return { delta: deltaText(found), percent: percentText(found) } }
  const head = (kind: string) => <><th className="num">{kind} · {shown.label}</th><th className="num">{kind} · {compared.label}</th><th className="num">{kind} Δ</th><th className="num">{kind} %</th></>
  const cells = (pair: [number, number] | undefined) => { const found = change(pair); return <><td className="num">{pair ? pair[0] : '—'}</td><td className="num">{pair && !none ? pair[1] : '—'}</td><td className="num">{found.delta}</td><td className="num">{found.percent}</td></> }
  return <ChartFrame legend={legend} table={table} setTable={setTable} labels={labels}><div ref={wrap}>
    {table ? <div className="azure-table"><table className="viz-table"><thead><tr><th>Stream</th>{head('Completed')}{anySupported && head('Supported')}</tr></thead><tbody>
      {groups.map((group) => <tr key={group.all ? ':all' : group.name} className={group.all ? 'matrix-total' : group.counted ? undefined : 'not-counted'}><td>{group.all ? 'All streams' : <>{streamLabel(group.name)}{!group.counted && <> <NotCounted /></>}</>}</td>{cells(group.completed)}{anySupported && cells(group.supported)}</tr>)}
    </tbody></table></div>
    : <div className="viz-plot">
      <svg className="viz-fixed" width={width} height={height} style={{ width, height }} viewBox={`0 0 ${width} ${height}`} role="img" aria-labelledby={`${id}-title`} tabIndex={0}
        onPointerMove={(event) => setHover(pick(event.clientX, event.currentTarget.getBoundingClientRect()))} onPointerLeave={() => setHover(null)}
        onKeyDown={(event) => { if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); setHover((at) => Math.min(groups.length - 1, Math.max(0, (at ?? -1) + (event.key === 'ArrowLeft' ? -1 : 1)))) } else if (event.key === 'Escape') setHover(null) }}>
        <title id={`${id}-title`}>{`${title}: ${groups.map((group) => `${group.all ? 'All streams' : streamLabel(group.name)} Completed ${group.completed[0]}${none ? '' : ` vs ${group.completed[1]}`}${group.supported ? `, Supported ${group.supported[0]}${none ? '' : ` vs ${group.supported[1]}`}` : ''}`).join('; ')}`}</title>
        {ticks.map((tick) => <g key={tick}><line className="viz-grid" x1={pad.left} x2={pad.left + plotWidth} y1={y(tick)} y2={y(tick)} /><text className="viz-tick" x={pad.left - 8} y={y(tick)} textAnchor="end" dominantBaseline="middle">{tick}</text></g>)}
        {hover != null && <rect className="viz-selected-band" x={x(hover) - band / 2} y={pad.top} width={band} height={plotHeight} rx={4} />}
        {groups.map((group, index) => <g key={group.all ? ':all' : group.name}>
          {series.map((entry, at) => { const count = value(group, entry); return count == null || count <= 0 ? null : <path key={at} className={`viz-bar ${entry.at ? 'viz-bar-compare' : ''} ${index === hover ? 'viz-bar-active' : ''}`} d={columnPath(barX(index, at), y(count), barWidth, pad.top + plotHeight - y(count), 3)} fill={group.counted ? entry.color : mutedColor} stroke={entry.at ? (group.counted ? entry.color : mutedColor) : undefined}><title>{`${group.all ? 'All streams' : streamLabel(group.name)} · ${entry.label}: ${count}`}</title></path> })}
          {labels[0] && series.map((entry, at) => { const count = value(group, entry); return count == null || count <= 0 ? null : <text key={`label-${at}`} className="viz-data-label" x={barX(index, at) + barWidth / 2} y={y(count) - 5} textAnchor="middle">{count}</text> })}
          <WrappedLabel text={group.all ? 'All streams' : `${streamLabel(group.name)}${group.counted ? '' : ' (not counted)'}`} x={x(index)} y={height - pad.bottom + 16} chars={Math.max(6, Math.floor(band / 7))} />
        </g>)}
        <AxisTitles x="Stream" y="Releases" left={pad.left} right={pad.left + plotWidth} bottom={height - 6} height={pad.top * 2 + plotHeight} />
      </svg>
      {hover != null && groups[hover] && <Tooltip left={x(hover)} width={width}><strong>{groups[hover].all ? 'All streams' : streamLabel(groups[hover].name)}{groups[hover].counted ? '' : ' · not counted'}</strong>
        {series.map((entry) => { const count = value(groups[hover], entry); return count == null ? null : <TooltipRow key={`${entry.key}${entry.at}`} color={entry.color} value={String(count)} label={entry.label} /> })}
        {!none && <TooltipRow color={completedColor} value={change(groups[hover].completed).delta} label={`Completed change (${change(groups[hover].completed).percent})`} />}
        {!none && groups[hover].supported && <TooltipRow color={supportedColor} value={change(groups[hover].supported).delta} label={`Supported change (${change(groups[hover].supported).percent})`} />}</Tooltip>}
    </div>}
  </div></ChartFrame>
}

const dates = (period: ComparedPeriod) => period.dates ? `${formatShortDate(period.dates.from)} – ${formatShortDate(period.dates.to)}` : 'dates not known'

// The panel: the Compare with control (remembered per person by the page), the chart and ⓘ naming both periods with
// their dates and the counting rule. tableRows: the period table's rows (this period against the previous one) — used
// as they are with Previous period.
export default function PeriodComparePanel({ target, count, tableRows, mode, onMode, counted, note, byDay }: { target: CompareTarget; count: (slices: RangeSlice[]) => PeriodStream[]; tableRows?: PeriodChange[]; mode: CompareWith; onMode: (next: CompareWith) => void; counted: (name: string) => boolean; note: string; byDay: boolean }) {
  const shown = shownPeriod(target)
  const compared = comparedPeriod(mode, target)
  const rows = mode === 'previous' && tableRows ? tableRows : periodComparison(count(shown.slices), compared.why ? [] : count(compared.slices))
  const groups = compareGroups(rows, counted)
  const title = `Completed and Supported · ${shown.label} vs ${compared.label}`
  const year = target.kind === 'calendar' && target.period.kind === 'year'
  const month = target.kind === 'calendar' && target.period.kind === 'month'
  return <Panel className="pulse-compare" title={title} info={<ul>
    <li>{shown.label}: {dates(shown)}. Compared with {compared.label}{compared.why ? '' : `: ${dates(compared)}`}.{compared.why ? ` ${compared.why}` : ''}</li>
    <li>{mode === 'previous' ? 'Previous period: the period the table above compares with — the month, quarter, half-year or year just before, the range of the same number of days just before, or the PI with known dates that starts last before this one.' : `Same period last year: the same months a year earlier${year ? ' (for a Year the year before, the same as Previous period)' : ''}; a Date range the same days a year earlier (29 February counts as 28 February, so the range can be a day shorter); a PI the PI with known dates that holds the day one year before its middle day.`}</li>
    <li>Per stream, counted as the period table counts: Completed is the stream’s releases in the period, each release once however many months it appears in ({byDay ? 'by the UTC day of each date' : 'by month'}; the Windchill streams their releases with a dated document); Supported is shown for the streams that count Supported releases (the table’s supported figures), each once. Counts an Admin entered for a month are not part of it, as in the table.</li>
    {month && <li>The month counts as the Quarter, Half-year and Year views count it, so it can differ from this tab: the Windchill streams’ releases are Completed here while the Supported summary above lists them as Supported, and a count an Admin entered for a stream without data, shown in its quadrant above, is not in the chart.</li>}
    <li>Change: the difference (Δ) and its percentage of the period compared with; “—” when that count is 0.</li>
    {note && <li>{note} They stay in the chart greyed and are not in All streams.</li>}
  </ul>} action={<div className="button-row pulse-compare-with" role="group" aria-label="Compare with"><span className="muted">Compare with</span><Segmented label="Compare with" value={mode} onChange={onMode} options={compareOptions} /></div>}>
    {rows.length ? <Chart groups={groups} shown={shown} compared={compared} title={title} /> : <EmptyState title="No release views under Release Details." />}
  </Panel>
}
