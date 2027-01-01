import { auditActor } from '../auditActor'
import { viewAsBlocked } from '../viewAs'
import { useContext, useState, type ReactNode } from 'react'
import { DeltaLine, DeltaValue, EmptyState, Info, Metric, Metrics, Notice, Page, Panel, Pill, RequiredLegend, RequiredMark, TablePanel, type MetricDelta, WriteBlocked } from '../components/ui'
import { EpicMixChart, ParetoChart } from '../components/WorkloadCharts'
import { BuiltInChart } from '../components/ChartSize'
import { builtInCharts } from '../chartSize'
import { useChartSizes } from '../useChartSize'
import { AxisTitles, DataLabelsToggle } from '../components/chartLabels'
import { useDataLabels } from '../useDataLabels'
import { epicColors, shortFeatureTitle } from '../chartUtils'
import { capacityContext, capacityModel, monthlyHours, normalizeCapacitySettings, problemBreakdown, type Region, type ResourceRole } from '../capacity'
import { applyFilter, bandOf, byPerson, byRole, byStream, change, concentration, groupBy, persistentOverload, personMonths, plannedOverload, rebalancing, streamTotals, totals, type Bands, type Dimension, type PersonMonth, type DashboardFilter } from '../dashboard'
import { anomalies, healthScore, monthForecast, planAccuracy, resilience, streamMomentum, type ForecastStatus, type AccuracyVerdict, type Momentum } from '../insights'
import { streamCounts, type StreamCounts } from '../releaseOverview'
import { formatDateTime, formatHours, formatPercent, monthName } from '../format'
import { utcToday } from '../businessTime'
import type { AzureWorkspace } from '../useAzureWorkspace'
import type { MyWork } from '../useMyWork'
import type { Page as PageId } from './registry'
import type { PageProps } from './types'
import type { PersonalViewsStore } from '../usePersonalViews'
import { CustomizableSections } from '../components/PersonalLayout'
import { VisualGrid, VisualsProvider, type VisualItem } from '../components/Visuals'
import { VisualTable, VisualTiles } from '../components/VisualParts'
import { useVisualRows, VisualStoreContext } from '../useVisuals'
import { capacityDatasets } from '../capacityVisuals'
import { UtilizationTable } from '../components/MonthOverview'
import { Util } from '../components/Util'
import { defaultInsightThresholds, thresholdsOf } from '../insightThresholds'
const T = (bands: Bands) => bands.thresholds ?? defaultInsightThresholds
import { activeFigureLock, defaultProfile, groupUtilization, lockedPeople, profileFormula, termsOf, withViewedProfile, type TermKey } from '../calculationProfiles'
import { useSettingGear } from '../usePageSettingsGear'
import { askConfirm } from '../confirm'

// The tabs of Team Capacity over a period (CAP-87, CAP-121): demand (planned hours), recorded hours and capacity per
// person and month, with one utilization model everywhere — the bands from Admin → Capacity & time (overloaded strictly
// above overloadedAt %, spare below availableBelow %, balanced in between). Hour differences are shown without colour;
// colour is reserved for utilization against capacity. MYD-10…MYD-12: the Overview's six tiles each open the tab that
// explains them; delivery counts live on Pulse Check only. Team overview, the page that held them, is retired (OV-17).
export type TeamOverviewTab = 'overview' | 'capacity' | 'streams' | 'quality' | 'utilization' | 'definitions'
type Tab = TeamOverviewTab
const h = (value: number | undefined) => value == null ? '—' : formatHours(value)
// A difference in hours or percent: direction and size, no colour (colour is for utilization only).
// UI-82: on a tile the shared delta of ui.tsx (hours, no good direction: the plain text colour).
const hoursDelta = (value: number, against: string): MetricDelta => ({ value, against, unit: 'h', format: formatHours })
const signed = (value: number | undefined, unit = 'h') => value == null ? <span className="muted">—</span> : <span className="delta">{value > 0 ? '+' : value < 0 ? '−' : ''}{formatHours(Math.abs(value))}{unit}</span>
const short = (month: string) => new Intl.DateTimeFormat('en', { month: 'short', year: '2-digit' }).format(new Date(`${month}-01T00:00:00`))
const statusLabel = { elapsed: 'Elapsed', partial: 'Partial', future: 'Future' } as const
const pctText = (value: number | null | undefined) => value == null ? '—' : `${value}%`
const signedPct = (value: number | null | undefined) => value == null ? '—' : `${value > 0 ? '+' : ''}${value}%`

// Lists cut at a limit, with the rest a click away.
function useMore<T>(items: T[], standard: number) {
  const limit = useVisualRows(standard)
  const [all, setAll] = useState(false)
  const shown = all ? items : items.slice(0, limit)
  const more = items.length - shown.length
  const button = more > 0 || all ? <button type="button" className="text-button" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all (+${more} more)`}</button> : null
  return { shown, button }
}
function MoreTable<T>({ items, limit = 8, render, head, name }: { items: T[]; limit?: number; render: (item: T) => ReactNode; head: ReactNode; name?: string }) {
  const { shown, button } = useMore(items, limit)
  return <><div className="azure-table"><VisualTable name={name} all={items.length}><thead>{head}</thead><tbody>{shown.map(render)}</tbody></VisualTable></div>{button}</>
}

// CAP-123: the page's one period and filters, as every tab uses them: the whole months counted, their name, the filter with
// the Status and Product Owner filters worked in, and the names of the filters in use.
export interface TeamSelection { months: string[]; name: string; filter: DashboardFilter; inUse: string[] }

// CAP-87, CAP-121: only — the tab drawn; onOpenTab — the tab a headline tile opens; viewProfile — the profile an Admin
// views the tabs with (CAP-44), kept by Team Capacity so that every tab shows it; offscreen — drawn out of view for
// Publish (PUB-16: nothing to change there).
export function DashboardPage({ month, azure, store, my, views, navigate, canSetDefault = false, canLock = false, viewingAs = false, only, onOpenTab, viewProfile, offscreen = false, selection }: { viewingAs?: boolean; selection: TeamSelection; only: TeamOverviewTab; onOpenTab: (tab: TeamOverviewTab) => void; viewProfile: string; offscreen?: boolean; month: string; azure: AzureWorkspace; navigate: (page: PageId) => void; store: PageProps['store']; my: MyWork; views?: PersonalViewsStore; canSetDefault?: boolean; canLock?: boolean }) {
  // SET-49: the item ⚙ of a tile whose figure a shared setting drives (null without the right, SET-53).
  const gear = useSettingGear()
  const shared = capacityContext(store.state)
  // CAP-44: an Admin can view these tabs with another calculation profile (this visit, this person only; not saved).
  const settings = canLock ? withViewedProfile(shared, viewProfile) : shared
  // CAP-43 Lock figures (Admins): the month's person figures as shown now are kept with the capacity settings (shared
  // in Git); unlocking needs a reason and keeps the entry as history. Both are audited.
  const who = my.me.name || 'Admin'
  const lockFigures = (lockMonth: string) => store.update((draft) => {
    const current = normalizeCapacitySettings(draft.capacitySettings), newest = current.figureLocks?.[lockMonth]?.at(-1)
    if (newest && !newest.unlockedOn) return draft // locked already (another tab, a second click)
    const model = capacityModel(azure.items, lockMonth, { ...withViewedProfile(capacityContext(draft), viewProfile), figureLocks: undefined })
    const entry = { lockedOn: new Date().toISOString(), lockedBy: who, profileName: model.profile.name, formula: model.profile.formula, people: lockedPeople(model.people) }
    draft.capacitySettings = normalizeCapacitySettings({ ...current, figureLocks: { ...current.figureLocks, [lockMonth]: [...(current.figureLocks?.[lockMonth] ?? []), entry].slice(-5) } })
    draft.audits.unshift({ id: crypto.randomUUID(), timestamp: entry.lockedOn, actor: auditActor(), action: 'Update', entity: 'CapacitySettings', entityId: `figures-${lockMonth}`, detail: `Figures of ${monthName(lockMonth)} locked by ${who} with profile ${model.profile.name}: ${model.people.length} people, ${formatHours(model.totals.utilized)}h total actual ÷ ${formatHours(model.totals.available)}h = ${formatPercent(model.totals.utilization)}` })
    return draft
  })
  const unlockFigures = (lockMonth: string, why: string) => store.update((draft) => {
    const current = normalizeCapacitySettings(draft.capacitySettings), list = current.figureLocks?.[lockMonth] ?? []
    if (!list.length || list[list.length - 1].unlockedOn) return draft
    const now = new Date().toISOString()
    draft.capacitySettings = normalizeCapacitySettings({ ...current, figureLocks: { ...current.figureLocks, [lockMonth]: [...list.slice(0, -1), { ...list[list.length - 1], unlockedOn: now, unlockedBy: who, unlockReason: why }] } })
    draft.audits.unshift({ id: crypto.randomUUID(), timestamp: now, actor: auditActor(), action: 'Update', entity: 'CapacitySettings', entityId: `figures-${lockMonth}`, detail: `Figures of ${monthName(lockMonth)} unlocked by ${who}: ${why}`.slice(0, 2000) })
    return draft
  })
  // CAP-36: the Standard Hours breakup is kept with the capacity settings (planning data, shared in Git).
  const bands: Bands = { overloadedAt: settings.overloadedAt, availableBelow: settings.availableBelow, thresholds: thresholdsOf(settings) }
  const today = utcToday()
  const { months, filter: effective } = selection
  const everyone = personMonths(azure.items, months, today, settings)
  const rows = applyFilter(everyone, effective)
  const all = totals(rows)
  const elapsed = totals(rows.filter((row) => row.status === 'elapsed'))
  const thisMonth = today.slice(0, 7)
  const forecast = months.includes(thisMonth) ? monthForecast(rows, thisMonth, today, bands) : null
  const notNow = months.filter((entry) => entry >= thisMonth)
  const overload = plannedOverload(rows, bands)
  const filtered = selection.inUse.length > 0
  // Streams tab charts: the work items with only the Tasks of the people left by the region, role and person filters
  // (unassigned Tasks such as regional holidays stay); the stream filter does not apply there and the tab says so.
  const chartPeople = new Set(applyFilter(everyone, { ...effective, streams: [] }).map((row) => row.person))
  const chartItems = filtered ? azure.items.filter((item) => item.workItemType !== 'Task' || !item.assignedTo || chartPeople.has(item.assignedTo)) : azure.items
  const filterNote = filtered ? `Filters: ${selection.inUse.join(', ')}` : 'No filters'

  // The figures of the period above the Overview's tiles.
  const headline = <Metrics people={all.people}><VisualTiles>
    <Metric label="Planned utilization" setting={gear('plannedUtilization')} value={<Util value={all.planUtil} bands={bands} />} hint={`${formatHours(all.plan)}h plan / ${formatHours(all.capacity)}h capacity`} />
    <Metric label="Actual utilization" value={<Util value={all.actualUtil} bands={bands} />} hint={`${formatHours(all.actual)}h recorded`} />
    <Metric label="Elapsed months: recorded vs planned" value={elapsed.ratio == null ? '—' : formatPercent(elapsed.ratio)} delta={elapsed.plan ? hoursDelta(Math.round((elapsed.actual - elapsed.plan) * 100) / 100, 'planned') : undefined} hint={elapsed.plan ? `${formatHours(elapsed.actual)}h of ${formatHours(elapsed.plan)}h` : 'No elapsed month with a plan in the period'} />
    <Metric data-col="forecast" label={forecast ? `${short(thisMonth)}: projected vs plan` : 'This month: projected vs plan'} value={forecast && forecast.people.length && forecast.share > 0 ? undefined : '—'} delta={forecast && forecast.people.length && forecast.share > 0 ? hoursDelta(forecast.vsPlan, 'plan') : undefined} hint={forecast && forecast.people.length && forecast.share <= 0 ? 'The month has no weekday behind it yet' : forecast && forecast.people.length ? `${formatHours(forecast.projected)}h projected · ${forecast.share}% of the month gone · ${forecast.counts['over-capacity']} heading over capacity` : 'The current month is not in the period'} tone={forecast && forecast.counts['over-capacity'] ? 'negative' : undefined} />
    <Metric label="Planned overload" value={`${overload.over.length} / ${overload.people}`} hint={`People planned above ${bands.overloadedAt}% of capacity over the period`} tone={overload.over.length ? 'negative' : undefined} />
    <Metric label="Unplanned capacity" setting={gear('unplannedCapacity')} delta={hoursDelta(all.gap, 'plan')} hint={all.gap >= 0 ? 'Capacity − plan over the period: not yet allocated' : 'Capacity − plan: the plan is above capacity'} />
  </VisualTiles></Metrics>
  const summary = (part: SummaryPart) => <SummaryTab rows={rows} months={months} bands={bands} part={part} />
  const insight = (part: InsightPart) => <InsightsTab rows={rows} months={months} today={today} bands={bands} part={part} />
  const tabBody = (key: Tab): ReactNode => {
    switch (key) {
      case 'overview': return <><VisualGrid group="headline" items={[{ id: 'headline', bare: true, node: headline }]} /><CustomizableSections page="team" views={views ?? noViews} canSetDefault={canSetDefault} sections={[
        { id: 'tiles', label: 'Headline tiles', node: <VisualGrid group="tiles" items={[{ id: 'tiles', bare: true, node: <OverviewTiles rows={rows} months={months} today={today} bands={bands} delivery={streamCounts(store.state, azure.connectionProfiles, months)} open={onOpenTab} openPulse={() => navigate('pulse')} /> }]} /> },
        { id: 'demand', label: 'Demand against capacity and findings', node: <NoHours rows={rows}><VisualGrid group="demand" items={[{ id: 'demand', node: summary('demand') }, { id: 'findings', node: summary('findings') }]} /></NoHours> },
      ]} /></>
      // CAP-125: five visuals on Workload, four on Streams; each question is answered once.
      case 'capacity': return <NoHours rows={rows}><ColourKey bands={bands} /><VisualGrid group="capacity" items={[{ id: 'rebalancing', node: summary('rebalancing') }, { id: 'forecast', node: insight('forecast') }, { id: 'heatmap', node: <MonthsTab rows={rows} months={months} bands={bands} /> }, { id: 'compare', node: <Comparison rows={rows} months={months} bands={bands} /> }, { id: 'look', node: insight('look') }]} /></NoHours>
      case 'streams': return <NoHours rows={rows}><StreamsTab rows={rows} months={months} items={chartItems} settings={settings} bands={bands} streamFiltered={effective.streams.length > 0} /></NoHours>
      case 'quality': return <NoHours rows={rows}><ColourKey bands={bands} /><VisualGrid group="quality" items={[{ id: 'health', node: insight('health') }, { id: 'accuracy', node: insight('accuracy') }, { id: 'horizon', node: summary('horizon') }]} /></NoHours>
      case 'utilization': return <VisualGrid group="utilization" items={[{ id: 'utilization', node: <UtilizationTab rows={rows} terms={termsOf(settings, defaultProfile(settings).id)} items={azure.items} months={months} headerMonth={month} settings={settings} filter={effective} profiles={settings.profiles ?? {}} bands={bands} canLock={!offscreen && canLock} blocked={viewingAs ? viewAsBlocked : ''} onLock={lockFigures} onUnlock={unlockFigures} /> }]} />
      case 'definitions': return <DefinitionsTab terms={termsOf(settings, defaultProfile(settings).id)} hoursPerDay={settings.hoursPerDay} absenceEpicId={settings.absenceEpicId} bands={bands} formula={profileFormula(defaultProfile(settings), settings)} />
    }
  }
  // CAP-126: the definitions open in a pop-up of the page, for every tab.
  if (only === 'definitions') return tabBody(only)
  const scopeLine = <p className="muted dash-scope">{selection.name} · {all.people} {all.people === 1 ? 'person' : 'people'} · {rows.length} person-months · {filterNote}{months.some((entry) => activeFigureLock(settings, entry)) && <> · <span role="note">🔒 Locked figures: {months.filter((entry) => activeFigureLock(settings, entry)).map((entry) => { const lock = activeFigureLock(settings, entry)!; return `${short(entry)} (${lock.profileName}, ${formatDateTime(lock.lockedOn)} by ${lock.lockedBy})` }).join(', ')}</span></>}{notNow.length > 0 && <> · <span className="warning-text">{notNow.length === 1 ? `${short(notNow[0])} is` : `${notNow.map(short).join(', ')} are`} not finished: {notNow.length === 1 ? 'its' : 'their'} ratios are not results</span></>} <Info label="Utilization colours">{profileFormula(defaultProfile(settings), settings)} Locked months keep the figures they were locked with. <span className="util util-over">↑ red</span> above {bands.overloadedAt}% (overloaded), <span className="util util-balanced">green</span> balanced, <span className="util util-spare">↓ blue</span> below {bands.availableBelow}% (spare). Set in Admin → Capacity & time.</Info></p>
  // CAP-44: the calculation profile is a way to look at these tabs, not a filter: it stands in the tab.
  return <Page embedded>
    {scopeLine}
    {!rows.length ? <EmptyState title="No Time Writing data for this selection." detail="Change the period or filters above the tabs, refresh from Azure, or load the synthetic sample." /> : <VisualsProvider offscreen={offscreen} datasets={() => capacityDatasets(rows, problemBreakdown(chartItems, months, settings))}>{tabBody(only)}</VisualsProvider>}
  </Page>
}

// item (SET-49): the section's key in pageSettings.ts itemSettings.teamcapacity — its ⚙ "Change <setting>" follows the title.
function Section({ eyebrow, title, info, children, action, item }: { eyebrow?: string; title: string; info?: ReactNode; children: ReactNode; action?: ReactNode; item?: string }) {
  const gear = useSettingGear()
  return <Panel className="dash-section" eyebrow={eyebrow} title={title} info={info} action={action} setting={item ? gear(item) : undefined}>{children}</Panel>
}
// UI-82: delta as on Metric — under the value, or as the card's number with "against …" under it.
function Card({ label, value, hint, tone, delta }: { label: string; value?: ReactNode; hint?: ReactNode; tone?: 'danger' | 'warning' | 'ok'; delta?: MetricDelta }) {
  const own = value !== undefined || !delta
  return <div className={`dash-card ${tone ? `dash-card-${tone}` : ''}`}><span>{label}</span><strong>{own ? value : <DeltaValue delta={delta} />}</strong>{delta && (own ? <DeltaLine delta={delta} /> : <small className="metric-delta-line">against {delta.against}</small>)}{hint && <small>{hint}</small>}</div>
}
function monthSeries(rows: PersonMonth[], months: string[]) {
  return months.map((month) => { const entries = rows.filter((row) => row.month === month); return { month, status: entries[0]?.status, rows: entries, ...totals(entries), planLines: entries.reduce((sum, row) => sum + row.planLines, 0), blankActuals: entries.reduce((sum, row) => sum + row.blankActuals, 0) } })
}
const hasHours = (rows: PersonMonth[]) => rows.some((row) => row.plan > 0 || row.actual > 0)
// A tab or panel without hours says so instead of drawing empty charts.
function NoHours({ children, rows, title = 'Nothing planned or recorded for this selection.' }: { children: ReactNode; rows: PersonMonth[]; title?: string }) {
  return hasHours(rows) ? <>{children}</> : <EmptyState title={title} detail="The people match the filters, but none of their month Tasks in the period carries planned or recorded hours." />
}

// Planned and actual bars per month with the capacity as a dashed line; partial and future months shaded.
export function DemandChart({ rows, months }: { rows: PersonMonth[]; months: string[] }) {
  const series = monthSeries(rows, months)
  const [labels, setLabels] = useDataLabels('dashboard-demand')
  const max = Math.max(1, ...series.flatMap((point) => [point.plan, point.actual, point.capacity]))
  // UI-17: room on the left and below for the axis names.
  const shift = 26, plotWidth = Math.max(480, months.length * 70), width = plotWidth + shift, height = 258, top = 16, bottom = 210, slot = plotWidth / months.length, bar = Math.min(22, slot / 4)
  const y = (value: number) => bottom - value / max * (bottom - top)
  const line = series.map((point, index) => `${index ? 'L' : 'M'}${index * slot + slot / 2},${y(point.capacity)}`).join(' ')
  return <div className="dash-chart">
    <div className="legend"><span><i className="dash-dot dash-plan" />Planned</span><span><i className="dash-dot dash-actual" />Recorded</span><span><i className="dash-dot dash-cap" />Net capacity</span><DataLabelsToggle on={labels} set={setLabels} /></div>
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Planned and recorded hours against capacity by month">
      <g transform={`translate(${shift} 0)`}>
      {series.map((point, index) => <g key={point.month}>
        {point.status !== 'elapsed' && <rect x={index * slot} y={top} width={slot} height={bottom - top} className="dash-shade" />}
        <rect x={index * slot + slot / 2 - bar - 1} y={y(point.plan)} width={bar} height={bottom - y(point.plan)} className="dash-plan"><title>{`${monthName(point.month)}: ${formatHours(point.plan)}h planned`}</title></rect>
        <rect x={index * slot + slot / 2 + 1} y={y(point.actual)} width={bar} height={bottom - y(point.actual)} className="dash-actual"><title>{`${monthName(point.month)}: ${formatHours(point.actual)}h recorded`}</title></rect>
        {labels && point.plan > 0 && <text className="viz-data-label" x={index * slot + slot / 2 - bar / 2 - 1} y={y(point.plan) - 4} textAnchor="middle">{formatHours(point.plan)}</text>}
        {labels && point.actual > 0 && <text className="viz-data-label" x={index * slot + slot / 2 + bar / 2 + 1} y={y(point.actual) - 4} textAnchor="middle">{formatHours(point.actual)}</text>}
        <text x={index * slot + slot / 2} y={bottom + 20} textAnchor="middle">{short(point.month)}</text>
      </g>)}
      <path d={line} className="dash-cap-line" />
      {series.map((point, index) => <circle key={point.month} cx={index * slot + slot / 2} cy={y(point.capacity)} r={3} className="dash-cap-dot"><title>{`${monthName(point.month)}: ${formatHours(point.capacity)}h capacity`}</title></circle>)}
      {labels && series.map((point, index) => point.capacity > 0 && <text key={point.month} className="viz-data-label viz-data-label-muted" x={index * slot + slot / 2 + 6} y={y(point.capacity) - 6}>{formatHours(point.capacity)}</text>)}
      </g>
      <AxisTitles x="Month" y="Hours" left={shift} right={width} bottom={height - 4} height={top + bottom} />
    </svg>
    <small className="muted">Shaded: partial and future months.</small>
  </div>
}

type SummaryPart = 'demand' | 'findings' | 'rebalancing' | 'horizon'
function SummaryTab({ rows, months, bands, part }: { rows: PersonMonth[]; months: string[]; bands: Bands; part: SummaryPart }) {
  const show = (wanted: SummaryPart) => part === wanted
  const people = groupBy(rows, (row) => row.person)
  const all = totals(rows), moves = rebalancing(rows), series = monthSeries(rows, months)
  const withData = series.filter((point) => point.plan > 0 || point.actual > 0 || point.capacity > 0)
  const elapsed = rows.filter((row) => row.status === 'elapsed')
  const highest = [...people].filter((person) => person.planUtil != null).sort((a, b) => (b.planUtil ?? 0) - (a.planUtil ?? 0))[0]
  const overActual = groupBy(elapsed, (row) => row.person).filter((person) => bandOf(person.actualUtil, bands) === 'over')
  const gapPerson = groupBy(elapsed, (row) => row.person).sort((a, b) => (b.plan - b.actual) - (a.plan - a.actual))[0]
  return <>
    {show('demand') && <Panel title="Demand against available capacity" info="Monthly hours for the selected people: planned (Original Estimate), recorded (Completed Work) and net capacity (less absence)."><DemandChart rows={rows} months={months} /></Panel>}
    {show('findings') && <Panel title="What the numbers mean" info="Findings for the selected period and filters, recalculated with every change.">
        <dl className="dash-findings">
          <dt>{signed(all.gap)} capacity − plan</dt><dd>{all.gap >= 0 ? `${formatHours(all.gap)}h of capacity is not yet planned. At most ${formatHours(moves.movable)}h of overload could move to headroom in the same role and month.` : `The plan is ${formatHours(-all.gap)}h above capacity. Review scope, timing and priorities.`}</dd>
          {highest && <><dt>{highest.name} has the highest planned utilization</dt><dd>{formatHours(highest.plan)}h planned against {formatHours(highest.capacity)}h capacity (<Util value={highest.planUtil} bands={bands} />).</dd></>}
          <dt>{overActual.length} {overActual.length === 1 ? 'person is' : 'people are'} overloaded on recorded hours</dt><dd>{overActual.length ? overActual.map((person) => person.name).join(', ') + '. ' : ''}Elapsed months only, above {bands.overloadedAt}% of capacity. Check that the hours are complete first.</dd>
          {gapPerson && gapPerson.plan - gapPerson.actual > 0 && <><dt>{gapPerson.name} has a {formatHours(gapPerson.plan - gapPerson.actual)}h plan-to-recorded gap</dt><dd>Elapsed months only: planned {formatHours(gapPerson.plan)}h, recorded {formatHours(gapPerson.actual)}h.</dd></>}
          <dt>{formatHours(all.absence)}h absence</dt><dd>Leave and public holidays lower capacity; they are not counted as demand.</dd>
        </dl>
      </Panel>}
    {show('rebalancing') && <Section eyebrow="REBALANCING" title="Rebalancing has a limit" info="Overload can only move to headroom of the same role and month, from the current month on.">
      <div className="dash-cards dash-cards-4"><VisualTiles name="Cards"><Card label="Gross monthly overload" value={`${formatHours(moves.overload)}h`} tone={moves.overload ? 'danger' : undefined} hint="Plan above capacity, summed per person and month" /><Card label="Headroom (current & future)" value={`${formatHours(moves.headroom)}h`} hint="Capacity above plan in months not yet over" /><Card label="Movable in same role & month" value={`${formatHours(moves.movable)}h`} hint="The most that could move" /><Card label="Remaining shortfall" value={`${formatHours(moves.shortfall)}h`} tone={moves.shortfall ? 'warning' : undefined} hint="Overload no move can absorb" /></VisualTiles></div>
      {moves.unmapped.people > 0 && <p className="muted">{moves.unmapped.people} {moves.unmapped.people === 1 ? 'person' : 'people'} without a role ({formatHours(moves.unmapped.overload)}h overload, {formatHours(moves.unmapped.headroom)}h headroom) {moves.unmapped.people === 1 ? 'is' : 'are'} left out. Give them a role in Admin → People & access → People.</p>}
      <div className="dash-stack">
        <div><h3>Largest planned relief needs</h3>{moves.needs.length ? <MoreTable name="Largest planned relief needs" items={moves.needs} head={<tr><th>Person</th><th>Month</th><th>Plan h</th><th>Capacity h</th><th>Relief h</th></tr>} render={(entry) => <tr key={`${entry.person}-${entry.month}`} data-person><td>{entry.person}<small>{[entry.region, entry.role].filter(Boolean).join(' · ')}</small></td><td>{short(entry.month)}</td><td>{h(entry.plan)}</td><td>{h(entry.capacity)}</td><td className="negative">{h(entry.need)}</td></tr>} /> : <p className="muted">Nobody is planned above capacity.</p>}</div>
        <div><h3>Potential receivers</h3>{moves.receivers.length ? <MoreTable name="Potential receivers" items={moves.receivers} head={<tr><th>Person</th><th>Month</th><th>Plan h</th><th>Headroom h</th></tr>} render={(entry) => <tr key={`${entry.person}-${entry.month}`} data-person><td>{entry.person}<small>{[entry.region, entry.role].filter(Boolean).join(' · ')}</small></td><td>{short(entry.month)}</td><td>{h(entry.plan)}</td><td className="positive">{h(entry.headroom)}</td></tr>} /> : <p className="muted">No headroom in the current or future months of the period.</p>}</div>
      </div>
    </Section>}
    {show('horizon') && <TablePanel title="Planning horizon & recording coverage" info="Blank actual: a planned Task without Completed Work. An entered 0 counts as recorded." count={`${withData.length} of ${months.length} month${months.length === 1 ? '' : 's'}`}>
      {withData.length ? <VisualTable name="Planning horizon & recording coverage"><thead><tr><th>Month</th><th>Plan h</th><th>Actual h</th><th>Capacity h</th><th>Planned utilization</th><th>Actual utilization</th><th>Lines with plan &gt; 0</th><th>Of these: blank actual</th><th>Absence h</th></tr></thead><tbody>
        {withData.map((point) => <tr key={point.month} data-people={point.people}><td><strong>{monthName(point.month)}</strong>{point.status && <small>{statusLabel[point.status]}</small>}</td><td>{h(point.plan)}</td><td>{h(point.actual)}</td><td>{h(point.capacity)}</td><td><Util value={point.planUtil} bands={bands} /></td><td><Util value={point.actualUtil} bands={bands} /></td><td>{point.planLines}</td><td>{point.blankActuals}</td><td>{h(point.absence)}</td></tr>)}
      </tbody></VisualTable> : <p className="muted">No month of the period has data.</p>}
      {withData.length < months.length && <small className="muted">{months.length - withData.length} month{months.length - withData.length === 1 ? '' : 's'} without data hidden.</small>}
    </TablePanel>}
  </>
}

type Measure = 'actual' | 'plan'
// A person × month (or group × month) grid of utilization in the Settings bands; a month with Tasks but 0 recorded
// hours is "0 recorded" (grey), not spare capacity; the tooltip names the hours, capacity and absence.
function Heatmap({ title, info, label, action, lines, months, measure, bands }: { title: string; info: string; label: string; action: ReactNode; lines: { name: string; detail?: string; rows: PersonMonth[]; person?: boolean }[]; months: string[]; measure: Measure; bands: Bands }) {
  return <TablePanel title={title} info={info} action={action}><div className="azure-table"><table className="dash-heat" data-publish-name={title}><thead><tr><th>{label}</th>{months.map((month) => <th key={month}>{short(month)}</th>)}</tr></thead><tbody>
    {lines.map((line) => <tr key={line.name} data-person={line.person || undefined} data-people={line.person ? undefined : new Set(line.rows.map((row) => row.person)).size}><td><strong>{line.name}</strong>{line.detail && <small>{line.detail}</small>}</td>{months.map((month) => {
      const entries = line.rows.filter((row) => row.month === month); const t = totals(entries)
      const hours = measure === 'actual' ? t.actual : t.plan, util = measure === 'actual' ? t.actualUtil : t.planUtil
      const tracked = entries.length > 0 && entries.some((row) => row.tasks || row.absence)
      const zero = tracked && hours <= 0
      const band = tracked && !zero ? bandOf(util, bands) : null
      const reserved = entries.reduce((sum, row) => sum + row.reserved, 0)
      const tip = entries.length ? `${formatHours(hours)}h ${measure === 'actual' ? 'recorded' : 'planned'} / ${formatHours(t.capacity)}h capacity${t.absence ? ` · ${formatHours(t.absence)}h absence` : ''}${reserved ? ` · ${formatHours(reserved)}h common activities` : ''}` : 'No entry'
      return <td key={month} className={zero ? 'heat-zero' : band ? `heat-${band}` : 'heat-none'} title={tip}>{!tracked ? <span className="muted">No entry</span> : zero ? <span className="muted">0 {measure === 'actual' ? 'recorded' : 'planned'}</span> : <Util value={util} bands={bands} />}</td> })}</tr>)}
  </tbody></table></div></TablePanel>
}

function MeasureSwitch({ value, onChange }: { value: Measure; onChange: (value: Measure) => void }) {
  return <div className="chip-row" role="group" aria-label="Measure">{(['actual', 'plan'] as const).map((entry) => <button key={entry} type="button" className={`chip ${value === entry ? 'chip-on' : ''}`} aria-pressed={value === entry} onClick={() => onChange(entry)}>{entry === 'actual' ? 'Recorded' : 'Planned'}</button>)}</div>
}

type HeatGroup = 'person' | 'role' | 'region'
const heatLabel: Record<HeatGroup, string> = { person: 'Team member', role: 'Role', region: 'Region' }
function Switch<T extends string>({ label, options, value, onChange }: { label: string; options: readonly (readonly [T, string])[]; value: T; onChange: (value: T) => void }) {
  return <div className="chip-row" role="group" aria-label={label}>{options.map(([key, text]) => <button key={key} type="button" className={`chip ${value === key ? 'chip-on' : ''}`} aria-pressed={value === key} onClick={() => onChange(key)}>{text}</button>)}</div>
}
// CAP-125: one heatmap — the team and its members, roles or regions per month.
function MonthsTab({ rows, months, bands }: { rows: PersonMonth[]; months: string[]; bands: Bands }) {
  const [measure, setMeasure] = useState<Measure>('actual'), [group, setGroup] = useState<HeatGroup>('person')
  const by = (row: PersonMonth) => group === 'person' ? row.person : group === 'role' ? row.role ?? 'No role' : row.region ?? 'No region'
  const lines = groupBy(rows, by).sort((a, b) => a.name.localeCompare(b.name)).map((entry) => ({ name: entry.name, rows: entry.rows, ...(group === 'person' ? { person: true, detail: [entry.rows[0]?.region, entry.rows[0]?.role].filter(Boolean).join(' · ') } : {}) }))
  return <>
    <Heatmap measure={measure} bands={bands} title={`${measure === 'actual' ? 'Recorded' : 'Planned'} utilization by month`} label={heatLabel[group]} months={months} lines={[{ name: 'Selected team', rows }, ...lines]}
      info={`${measure === 'actual' ? 'Recorded' : 'Planned'} hours ÷ net capacity. "No entry": no Time Writing Task that month. Point at a cell for the hours.`}
      action={<><Switch label="Group by" options={[['person', 'Team members'], ['role', 'Roles'], ['region', 'Regions']]} value={group} onChange={setGroup} /><MeasureSwitch value={measure} onChange={setMeasure} /></>} />
  </>
}

function ChangeTable({ title, rows, previous, current, dimension, label, action }: { title: string; action: ReactNode; rows: PersonMonth[]; previous: string; current: string; dimension: Dimension; label: string }) {
  const lines = change(rows, previous, current, dimension)
  // PUB-15: the people behind a line (a line of the team member table is one person).
  const peopleOf = (name: string) => new Set(rows.filter((row) => (row.month === previous || row.month === current) && dimension(row).some((entry) => entry.name === name)).map((row) => row.person)).size
  return <TablePanel title={title} action={action} info="Recorded hours in both months under the same filters. Missing entries mean nothing was recorded, not zero effort." empty={lines.length ? undefined : 'Nothing recorded in either month.'}>
    {lines.length > 0 && <VisualTable name={title} part="Change"><thead><tr><th data-col="line">{label}</th><th data-col="before">{short(previous)} h</th><th data-col="now">{short(current)} h</th><th>Change h</th><th>Change %</th></tr></thead><tbody>{lines.map((line) => <tr key={line.name} data-person={dimension === byPerson || undefined} data-people={dimension === byPerson ? undefined : peopleOf(line.name)}><td>{line.name}</td><td>{h(line.previous)}</td><td>{h(line.current)}</td><td>{line.change == null ? <span className="muted">No comparable entries</span> : signed(line.change)}</td><td>{line.percent == null ? '—' : signed(line.percent, '%')}</td></tr>)}</tbody></VisualTable>}
  </TablePanel>
}

// Month-on-month comparison of recorded hours: a month against the one before it, for pairs with data in both.
function Comparison({ rows, months, bands }: { rows: PersonMonth[]; months: string[]; bands: Bands }) {
  const series = monthSeries(rows, months)
  const pairs = months.slice(1).filter((_, index) => series[index + 1].actual > 0)
  const [chosen, setChosen] = useState(''), [changeBy, setChangeBy] = useState<'role' | 'stream' | 'person'>('stream')
  const current = pairs.includes(chosen) ? chosen : pairs[pairs.length - 1]
  if (!current) return <Section eyebrow="MONTH ON MONTH" title="Recorded hours against the month before"><EmptyState title="Nothing to compare." detail="The comparison needs two consecutive months of the period with recorded hours." /></Section>
  const previous = months[months.indexOf(current) - 1]
  const now = series.find((point) => point.month === current)!, before = series.find((point) => point.month === previous)!
  const max = Math.max(1, ...series.map((point) => point.actual))
  return <Section eyebrow="MONTH ON MONTH" title={`Recorded hours: ${monthName(current)} against ${monthName(previous)}`} info="Each month against the one before it, with the same filters." action={pairs.length > 1 ? <div className="chip-row">{pairs.map((month) => <button key={month} type="button" className={`chip ${month === current ? 'chip-on' : ''}`} onClick={() => setChosen(month)}>{short(month)}</button>)}</div> : undefined}>
    {now.status !== 'elapsed' && <Notice tone="warning">{monthName(current)} is a {now.status} month: its recorded hours are not comparable with a completed month.</Notice>}
    <div className="dash-cards dash-cards-4"><VisualTiles name="Cards">
      <Card data-col="now" label={`${short(current)} recorded`} value={`${formatHours(now.actual)}h`} hint={<>Utilization <Util value={now.actualUtil} bands={bands} /></>} />
      <Card data-col="before" label={`${short(previous)} recorded`} value={`${formatHours(before.actual)}h`} hint={<>Utilization <Util value={before.actualUtil} bands={bands} /></>} />
      <Card label="Change" delta={{ ...hoursDelta(Math.round((now.actual - before.actual) * 100) / 100, short(previous)), percent: before.actual > 0 ? Math.round((now.actual - before.actual) / before.actual * 1000) / 10 : undefined }} hint={before.actual > 0 ? undefined : 'New from zero'} />
      <Card label="People with entries" value={`${new Set(now.rows.filter((row) => row.actual > 0).map((row) => row.person)).size} / ${now.people}`} hint={short(current)} />
    </VisualTiles></div>
    <div className="dash-columns">{series.map((point) => <div key={point.month} className={point.month === current ? 'is-current' : point.month === previous ? 'is-previous' : ''}><span>{formatHours(point.actual)}</span><i style={{ height: `${point.actual / max * 140}px` }} /><small>{short(point.month)}</small></div>)}</div>
    <ChangeTable title={`Change by ${changeBy === 'person' ? 'team member' : changeBy}`} rows={rows} previous={previous} current={current} dimension={changeBy === 'role' ? byRole : changeBy === 'stream' ? byStream : byPerson} label={changeBy === 'role' ? 'Role' : changeBy === 'stream' ? 'Stream (Epic)' : 'Team member'}
      action={<Switch label="Change by" options={[['role', 'By role'], ['stream', 'By stream'], ['person', 'By team member']]} value={changeBy} onChange={setChangeBy} />} />
  </Section>
}

// CAP-39: a CAP-38 part summed over a person's months.
const sumRows = (rows: PersonMonth[], key: 'contractual' | 'work' | 'training' | 'npraOther' | 'activities') => Math.round(rows.reduce((total, row) => total + row[key], 0) * 100) / 100

// CAP-39: the Utilization tab over the whole period — the split per person, highest planned utilization first.
function PeriodTable({ rows, months, bands, terms }: { rows: PersonMonth[]; months: string[]; bands: Bands; terms: Record<TermKey, string> }) {
  const persistent = new Set(persistentOverload(rows, months, 'actual', T(bands).persistentMonths, bands))
  const people = groupBy(rows, (row) => row.person).sort((a, b) => (b.planUtil ?? 0) - (a.planUtil ?? 0))
  return <div className="azure-table"><VisualTable name="Utilization over the period"><thead><tr><th>Person</th><th>Region · role</th><th>{terms.funded}</th><th>{terms.absence}</th><th>{terms.available}</th><th>{terms.work}</th><th>Training</th><th>Other NPRA</th><th>Common activities</th><th>Total planned</th><th>Total actual</th><th>Planned utilization</th><th>Actual utilization</th><th>Actual − plan h</th></tr></thead><tbody>
    {people.map((person) => <tr key={person.name} data-person><td><strong>{person.name}{persistent.has(person.name) && <span className="negative" title="Persistent overload on recorded hours"> ⚠</span>}</strong></td><td>{[person.rows[0]?.region, person.rows[0]?.role].filter(Boolean).join(' · ') || '—'}</td><td>{h(sumRows(person.rows, 'contractual'))}</td><td>{h(person.absence)}</td><td>{h(person.capacity)}</td><td>{h(sumRows(person.rows, 'work'))}</td><td>{h(sumRows(person.rows, 'training'))}</td><td>{h(sumRows(person.rows, 'npraOther'))}</td><td>{h(sumRows(person.rows, 'activities'))}</td><td>{h(person.plan)}</td><td>{h(person.actual)}</td><td><Util value={person.planUtil} bands={bands} /></td><td><Util value={person.actualUtil} bands={bands} /></td><td>{signed(Math.round((person.actual - person.plan) * 100) / 100)}</td></tr>)}
  </tbody></VisualTable></div>
}

function StreamsTab({ rows, months, items, settings, bands, streamFiltered }: { rows: PersonMonth[]; months: string[]; items: Parameters<typeof monthlyHours>[0]; settings: ReturnType<typeof capacityContext>; bands: Bands; streamFiltered: boolean }) {
  const gear = useSettingGear()
  const streams = streamTotals(rows), momentum = streamMomentum(rows, months, bands), strength = resilience(rows, bands)
  const max = Math.max(1, ...streams.flatMap((stream) => [stream.plan, stream.actual]))
  const trendOf = new Map(momentum.streams.map((entry) => [entry.key, entry])), restsOn = new Map(strength.streams.map((entry) => [entry.key, entry]))
  const assignments = streams.map((stream) => ({ stream, people: groupBy(rows.filter((row) => row.streams.some((entry) => entry.key === stream.key)).map((row) => { const entry = row.streams.find((item) => item.key === stream.key)!; return { ...row, plan: entry.plan, actual: entry.actual } }), (row) => row.person).sort((a, b) => b.actual - a.actual || b.plan - a.plan) }))
  const specialists = strength.people.filter((entry) => entry.specialist)
  const store = useContext(VisualStoreContext), first = store?.change('who').rows ?? 3
  const [openStreams, setOpenStreams] = useState<string[]>([])
  // Epic mix and the Pareto charts read the Tasks themselves over the period's months (region, role and team member
  // filters applied; the stream filter is not).
  const span = months.length ? Math.max(1, (Number(months[months.length - 1].slice(0, 4)) - Number(months[0].slice(0, 4))) * 12 + Number(months[months.length - 1].slice(5)) - Number(months[0].slice(5)) + 1) : 1
  const trend = months.length ? monthlyHours(items, months[months.length - 1], span, settings).filter((point) => months.includes(point.month)) : []
  const problems = problemBreakdown(items, months, settings)
  const colors = epicColors(trend)
  const [unplanned, setUnplanned] = useState<'overrun' | 'adhoc'>('overrun'), [level, setLevel] = useState<'feature' | 'epic'>('feature')
  const sizes = useChartSizes()
  const shown = problems[unplanned], tasks = `${shown.tasks} Task${shown.tasks === 1 ? '' : 's'}`
  const visuals: VisualItem[] = [
    { id: 'streams', node: <>
    <TablePanel title="Planned demand and effort per stream" setting={gear('momentum')} info={`Hours per stream (the Epic above the Time Writing Task), without absence. Trend: average recorded hours per month in ${momentum.recentMonths.map(short).join(', ') || 'no month'} against ${momentum.earlierMonths.map(short).join(', ') || 'no earlier month'}; rising or falling from ${T(bands).momentumChange}% and ${T(bands).momentumMinHours} hours.`} count={`${streams.length} streams`} empty={streams.length ? undefined : 'No hours in this selection.'}>
      {streams.length > 0 && <VisualTable name="Planned demand and effort per stream"><thead><tr><th>Stream (Epic)</th><th>Plan h</th><th>Actual h</th><th>Actual − plan h</th><th>Share of plan</th><th>People</th><th>Plan vs recorded</th><th>Recent h / month</th><th>Earlier h / month</th><th>Trend</th></tr></thead><tbody>
        {streams.map((stream) => { const trend = momentum.earlierMonths.length ? trendOf.get(stream.key) : undefined; return <tr key={stream.key} data-people={stream.people.length}><td><strong>{stream.title}</strong></td><td>{h(stream.plan)}</td><td>{h(stream.actual)}</td><td>{signed(Math.round((stream.actual - stream.plan) * 100) / 100)}</td><td>{stream.share == null ? '—' : `${stream.share.toFixed(1)}%`}</td><td title={stream.people.join(', ')}>{stream.people.length}</td><td className="dash-pair"><i className="dash-plan" style={{ width: `${stream.plan / max * 100}%` }} /><i className="dash-actual" style={{ width: `${stream.actual / max * 100}%` }} /></td><td>{h(trendOf.get(stream.key)?.recent)}</td><td>{h(trend?.earlier)}</td><td>{trend ? <Pill tone={trendTone[trend.trend]}>{`${trendLabel[trend.trend]}${trend.change == null ? '' : ` ${signedPct(trend.change)}`}`}</Pill> : '—'}</td></tr> })}
      </tbody></VisualTable>}
    </TablePanel>
    {streams.length > 0 && !momentum.earlierMonths.length && <p className="muted">A trend needs earlier elapsed months to compare with: choose a longer period.</p>}
    </> },
    // CAP-125: who works on each stream and where a stream rests on one person, in one table.
    { id: 'who', node:
    <Section item="resilience" eyebrow="PEOPLE" title="Who works on each stream" info={`The three people with the most recorded hours; open a stream for the rest. Rests on one person: ${T(bands).resilienceSinglePoint}% or more of the stream's hours in elapsed months. Specialist: ${T(bands).resilienceSpecialist}% or more of their hours in one stream.`}>
      <div className="dash-cards dash-cards-4"><VisualTiles name="Cards">
        <Card label="Streams on one person" value={strength.singlePoints} tone={strength.singlePoints ? 'warning' : undefined} hint={`of ${strength.streams.length} with recorded hours`} />
        <Card label="Specialists" value={strength.specialists} hint={specialists.map((entry) => `${entry.person}: ${entry.main} ${entry.mainShare}%`).join(' · ') || `of ${strength.people.length} people with recorded hours`} />
      </VisualTiles></div>
      <div className="azure-table"><VisualTable name="Who works on each stream"><thead><tr><th>Stream (Epic)</th><th>Person</th><th>Plan h</th><th>Actual h</th><th>Rests on one person</th></tr></thead><tbody>
        {assignments.flatMap(({ stream, people }) => { const open = openStreams.includes(stream.key), rests = restsOn.get(stream.key); return [
          ...(open ? people : people.slice(0, first)).map((person, index) => <tr key={`${stream.key}-${person.name}`} data-person><td>{index === 0 ? <strong>{stream.title}</strong> : ''}</td><td>{person.name}</td><td>{h(person.plan)}</td><td>{h(person.actual)}</td><td>{rests?.singlePoint && rests.top === person.name ? <Pill tone="warning">{`${rests.topShare}%`}</Pill> : ''}</td></tr>),
          ...(people.length > first ? [<tr key={`${stream.key}-more`} data-publish-skip><td /><td colSpan={4}><button type="button" className="text-button" onClick={() => setOpenStreams(open ? openStreams.filter((key) => key !== stream.key) : [...openStreams, stream.key])}>{open ? 'Show fewer' : `Show all (+${people.length - first} more)`}</button></td></tr>] : []),
        ] })}
      </tbody></VisualTable></div>
    </Section> },
    // CHT-19, CHT-48: the charts by stable id on the chart grid, each resizable in grid units (the viewer's own size, else the
    // Tool Owner's for everyone, else full width).
    ...(trend.some((point) => point.actual != null) ? [{ id: 'epicMix' as const, node:
      <BuiltInChart sizes={sizes} id={builtInCharts.epicMix} title="Epic mix by month" info="Bars: recorded hours per Epic. Line: available hours.">
        <EpicMixChart series={trend} selected={[...trend].reverse().find((point) => point.actual)?.month ?? months[months.length - 1]} colors={colors} />
      </BuiltInChart> }, { id: 'overrun' as const, node:
      <BuiltInChart sizes={sizes} id={builtInCharts.overrun} title="Overrun and ad-hoc hours" detail={unplanned === 'overrun' ? `${formatHours(shown.total)}h above estimate on ${tasks}` : `${formatHours(shown.total)}h on ${tasks} — ${formatPercent(problems.adhoc.share)} of recorded hours`} info="Overrun: Completed Work above Original Estimate per Task. Ad-hoc: hours on Tasks tagged ad-hoc, which arrived after planning locked. Start with those up to the 80% line."
        action={<><Switch label="Show hours" options={[['overrun', 'Overrun'], ['adhoc', 'Ad-hoc']]} value={unplanned} onChange={setUnplanned} /><Switch label="Group by" options={[['feature', 'By Feature'], ['epic', 'By Epic']]} value={level} onChange={setLevel} /></>}>
        <ParetoChart items={shown[level]} colors={colors} noun={level === 'feature' ? 'Feature' : 'Epic'} measure={unplanned === 'overrun' ? 'overrun hours' : 'ad-hoc hours'} shortLabel={level === 'feature' ? shortFeatureTitle : undefined} />
      </BuiltInChart> }] : []),
  ]
  return <>
    {streamFiltered && <Notice tone="info">The stream filter does not apply to Epic mix and Overrun and ad-hoc hours: they show every Epic for the selected people.</Notice>}
    <VisualGrid group="streams" items={visuals} />
  </>
}

// Insights: what the numbers say beyond the totals — see insights.ts for every rule; the thresholds are in the Info
// texts. Colours: green = as planned or healthy; amber = deviates, worth a look; red = above the overloaded
// threshold; blue = more than planned (not a fault by itself).
const forecastTone: Record<ForecastStatus, 'open' | 'warning' | 'danger' | 'neutral' | 'info'> = { 'on-track': 'open', ahead: 'info', behind: 'warning', 'over-capacity': 'danger', 'no-data': 'neutral', 'not-started': 'neutral' }
const forecastLabel: Record<ForecastStatus, string> = { 'on-track': 'On track', ahead: 'More than planned', behind: 'Behind plan', 'over-capacity': 'Heading over capacity', 'no-data': 'Nothing recorded yet', 'not-started': 'Month not started' }
const verdictTone: Record<AccuracyVerdict, 'open' | 'warning' | 'danger' | 'neutral' | 'info'> = { reliable: 'open', 'under-records': 'warning', 'over-runs': 'warning', uneven: 'warning', 'no-plan': 'neutral' }
const verdictLabel: Record<AccuracyVerdict, string> = { reliable: 'Reliable', 'under-records': 'Under-records', 'over-runs': 'Over-runs', uneven: 'Uneven', 'no-plan': 'No plan' }
const trendLabel: Record<Momentum, string> = { rising: '↑ Rising', falling: '↓ Falling', steady: '→ Steady', new: '✦ New', gone: '○ Gone' }
const trendTone: Record<Momentum, 'open' | 'warning' | 'danger' | 'neutral' | 'info'> = { rising: 'info', falling: 'warning', steady: 'neutral', new: 'open', gone: 'neutral' }
const scoreTone = (value: number | null, bands: Bands) => value == null ? 'neutral' : value >= T(bands).healthGreen ? 'open' : value >= T(bands).healthAmber ? 'warning' : 'danger'
const scoreClass = (value: number | null, bands: Bands) => value == null ? '' : value >= T(bands).healthGreen ? 'heat-balanced' : value >= T(bands).healthAmber ? 'heat-mid' : 'heat-over'
const ColourKey = ({ bands }: { bands: Bands }) => <p className="muted dash-key">Colours in this tab: <Pill tone="open">green</Pill> as planned · <Pill tone="warning">amber</Pill> deviates, worth a look · <Pill tone="danger">red</Pill> above {bands.overloadedAt}% of capacity · <Pill tone="info">blue</Pill> more than planned.</p>
type InsightPart = 'health' | 'forecast' | 'accuracy' | 'look'
function InsightsTab({ rows, months, today, bands, part }: { rows: PersonMonth[]; months: string[]; today: string; bands: Bands; part: InsightPart }) {
  const show = (wanted: InsightPart) => part === wanted
  const current = months.find((month) => month === today.slice(0, 7)) ?? months.filter((month) => month <= today.slice(0, 7)).at(-1) ?? months[0]
  const forecast = monthForecast(rows, current, today, bands)
  const accuracy = planAccuracy(rows, bands)
  const unusual = anomalies(rows, bands)
  const health = healthScore(rows, months, bands)
  const persistentActual = persistentOverload(rows, months, 'actual', T(bands).persistentMonths, bands), persistentPlan = persistentOverload(rows, months, 'plan', T(bands).persistentMonths, bands)
  const covered = new Set(rows.filter((row) => row.actual > 0 || row.tasks > 0).map((row) => row.person)).size
  const top = concentration(rows, 'actual', bands), gear = useSettingGear()
  const attention = forecast.people.filter((entry) => entry.status === 'behind' || entry.status === 'over-capacity')
  const forecastRows = useMore(forecast.people, 8), accuracyRows = useMore(accuracy.people, 8), unusualRows = useMore(unusual, 8)
  return <>
    {show('health') && <Section item="health" eyebrow="HEALTH" title="How healthy is the plan?" info={`0–100: the average of balance, recording and resilience. Green from ${T(bands).healthGreen}, amber from ${T(bands).healthAmber}. See Definitions.`}>
      <div className="dash-cards dash-cards-4"><VisualTiles name="Cards">
        <Card label="Health score" value={<Pill tone={scoreTone(health.overall.score, bands)}>{health.overall.score ?? '—'}</Pill>} hint="Average of the three components" />
        <Card label="Balance" value={pctText(health.overall.balance)} tone={health.overall.balance == null ? undefined : health.overall.balance >= T(bands).healthGreen ? 'ok' : health.overall.balance >= T(bands).healthAmber ? 'warning' : 'danger'} hint={`People planned at ${bands.availableBelow}–${bands.overloadedAt}% of capacity`} />
        <Card label="Recording" value={pctText(health.overall.recording)} tone={health.overall.recording == null ? undefined : health.overall.recording >= T(bands).healthGreen ? 'ok' : health.overall.recording >= T(bands).healthAmber ? 'warning' : 'danger'} hint="Planned Tasks with an actual (elapsed months)" />
        <Card label="Resilience" value={pctText(health.overall.resilience)} tone={health.overall.resilience == null ? undefined : health.overall.resilience >= T(bands).healthGreen ? 'ok' : health.overall.resilience >= T(bands).healthAmber ? 'warning' : 'danger'} hint="Streams not resting on one person" />
      </VisualTiles></div>
      {health.byMonth.some((entry) => entry.score != null) && <div className="azure-table"><table className="dash-heat" data-publish-name="Health by month" data-people={new Set(rows.map((row) => row.person)).size}><thead><tr><th>Component</th>{months.map((month) => <th key={month}>{short(month)}</th>)}</tr></thead><tbody>
        {([['Score', 'score'], ['Balance', 'balance'], ['Recording', 'recording'], ['Resilience', 'resilience']] as const).map(([label, key]) => <tr key={key}><td><strong>{label}</strong></td>{health.byMonth.map((entry) => <td key={entry.month} className={scoreClass(entry[key], bands)}>{pctText(entry[key])}</td>)}</tr>)}
      </tbody></table></div>}
    </Section>}
    {show('forecast') && <Section item="forecast" eyebrow="FORECAST" title={`Where ${monthName(current)} is heading`} info={`Projected month-end hours: recorded so far ÷ share of weekdays gone. On track: within ±${T(bands).forecastOnTrack}% of the plan. Heading over: ${bands.overloadedAt}% of net capacity or more.`}>
      <div className="dash-cards dash-cards-4"><VisualTiles name="Cards">
        <Card label="Month elapsed" value={`${forecast.share}%`} hint="Share of weekdays gone" />
        <Card label="Projected hours" value={`${formatHours(forecast.projected)}h`} delta={forecast.share > 0 ? hoursDelta(forecast.vsPlan, `${formatHours(forecast.plan)}h planned`) : undefined} hint={forecast.share > 0 ? undefined : 'The month has no weekday behind it yet'} />
        <Card label="Needs attention" value={attention.length} tone={attention.length ? 'danger' : undefined} hint={`${forecast.counts.behind} behind plan · ${forecast.counts['over-capacity']} heading over capacity`} />
        <Card label="On track" value={`${forecast.counts['on-track']} / ${forecast.people.length}`} hint={`${forecast.counts.ahead} more than planned · ${forecast.counts['no-data']} nothing recorded yet`} />
      </VisualTiles></div>
      {forecast.people.length ? <><div className="azure-table"><VisualTable name="Forecast by team member" all={forecast.people.length}><thead><tr><th>Person</th><th>Plan h</th><th>Recorded h</th><th>Projected h</th><th>vs plan</th><th>Capacity h</th><th>Status</th></tr></thead><tbody>
        {forecastRows.shown.map((entry) => <tr key={entry.person} data-person><td><strong>{entry.person}</strong>{entry.role && <small>{entry.role}</small>}</td><td>{h(entry.plan)}</td><td>{h(entry.actual)}</td><td>{h(entry.projected)}</td><td>{signed(entry.vsPlan)}</td><td>{h(entry.capacity)}</td><td><Pill tone={forecastTone[entry.status]}>{forecastLabel[entry.status]}</Pill></td></tr>)}
      </tbody></VisualTable></div>{forecastRows.button}</> : <EmptyState title={`No rows for ${monthName(current)}.`} />}
    </Section>}
    {show('accuracy') && <Section item="accuracy" eyebrow="PLAN ACCURACY" title="How well do plans predict the hours?" info={`Elapsed months. Error: how far hours land from the plan. Bias: − less recorded than planned, + more. Reliable: an error of ${T(bands).accuracyReliable}% or less. See Definitions.`}>
      <div className="dash-cards dash-cards-4"><VisualTiles name="Cards">
        <Card label="Team error" value={pctText(accuracy.team.error)} hint={`Over ${accuracy.months} elapsed month${accuracy.months === 1 ? '' : 's'}`} />
        <Card label="Team bias" value={signedPct(accuracy.team.bias)} hint={accuracy.team.bias == null ? '' : accuracy.team.bias < 0 ? 'Less recorded than planned' : 'More recorded than planned'} />
        <Card label="Reliable planners" value={`${accuracy.people.filter((entry) => entry.verdict === 'reliable').length} / ${accuracy.people.length}`} hint={`Error ≤ ${T(bands).accuracyReliable}%`} />
        <Card label="Under-recording" value={accuracy.people.filter((entry) => entry.verdict === 'under-records').length} tone={accuracy.people.some((entry) => entry.verdict === 'under-records') ? 'warning' : undefined} hint={`Bias ≤ −${T(bands).accuracyBias}%: time not written or plans too generous`} />
      </VisualTiles></div>
      {accuracy.people.length ? <div className="dash-grid-2">
        <div><div className="azure-table"><VisualTable name="Plan accuracy by team member" all={accuracy.people.length}><thead><tr><th>Person</th><th>Months</th><th>Plan h</th><th>Actual h</th><th>Error</th><th>Bias</th><th>Verdict</th></tr></thead><tbody>
          {accuracyRows.shown.map((entry) => <tr key={entry.person} data-person><td><strong>{entry.person}</strong>{entry.role && <small>{entry.role}</small>}</td><td>{entry.months}</td><td>{h(entry.plan)}</td><td>{h(entry.actual)}</td><td>{pctText(entry.error)}</td><td>{signedPct(entry.bias)}</td><td><Pill tone={verdictTone[entry.verdict]}>{verdictLabel[entry.verdict]}</Pill></td></tr>)}
        </tbody></VisualTable></div>{accuracyRows.button}</div>
        <div className="azure-table"><VisualTable name="Plan accuracy by month" people={new Set(rows.filter((row) => row.status === 'elapsed').map((row) => row.person)).size}><thead><tr><th>Month</th><th>Plan h</th><th>Actual h</th><th>Error</th><th>Bias</th></tr></thead><tbody>
          {accuracy.byMonth.map((entry) => <tr key={entry.month}><td><strong>{short(entry.month)}</strong></td><td>{h(entry.plan)}</td><td>{h(entry.actual)}</td><td>{pctText(entry.error)}</td><td>{signedPct(entry.bias)}</td></tr>)}
        </tbody></VisualTable></div>
      </div> : <EmptyState title="No elapsed months with a plan in the selection." detail="Plan accuracy needs at least one month that has ended." />}
    </Section>}
    {/* CAP-125: repeated overload, concentration and unusual months in one panel. */}
    {show('look') && <Section item="monitor" eyebrow="PEOPLE" title="People to look at" info={`Repeated overload: above ${bands.overloadedAt}% of capacity in ${T(bands).persistentMonths} or more elapsed months in a row. Concentration: hours of the top ${T(bands).concentrationTop}% of people against their share of capacity; alert from 10 points.`}>
      <div className="dash-cards dash-cards-4"><VisualTiles name="Cards">
        <Card label="Repeated overload · recorded" value={`${persistentActual.length} ${persistentActual.length === 1 ? 'person' : 'people'}`} hint={persistentActual.join(', ') || 'None'} tone={persistentActual.length ? 'danger' : undefined} />
        <Card label="Repeated overload · planned" value={`${persistentPlan.length} ${persistentPlan.length === 1 ? 'person' : 'people'}`} hint={persistentPlan.join(', ') || 'None'} tone={persistentPlan.length ? 'danger' : undefined} />
        <Card label="People with entries" value={`${covered} / ${new Set(rows.map((row) => row.person)).size}`} hint="At least one Time Writing Task" />
        <Card label="Concentration of recorded hours" value={`${top.hoursShare ?? 0}%`} tone={top.alert ? 'warning' : undefined} hint={`Top ${top.top.length} of ${top.of}: ${top.top.map((person) => person.name).join(', ') || '—'} · capacity share ${top.capacityShare ?? 0}%`} />
      </VisualTiles></div>
      <h3>Unusual months {gear('unusual')} <Info label="Unusual months">{`Months that differ from the person's median by ${T(bands).unusualChange}% or more and at least ${T(bands).unusualMinHours} hours. Leave, a release or late entries can explain it.`}</Info></h3>
      {unusual.length ? <><div className="azure-table"><VisualTable name="Unusual months" all={unusual.length}><thead><tr><th>Person</th><th>Month</th><th>Recorded h</th><th>Typical h</th><th>Change</th><th></th></tr></thead><tbody>
        {unusualRows.shown.map((entry) => <tr key={`${entry.person}-${entry.month}`} data-person><td><strong>{entry.person}</strong></td><td>{short(entry.month)}</td><td>{h(entry.actual)}</td><td>{h(entry.typical)}</td><td>{entry.change == null ? 'No hours usually' : signedPct(entry.change)}</td><td><Pill tone={entry.kind === 'spike' ? 'info' : 'warning'}>{entry.kind === 'spike' ? 'Spike' : 'Drop'}</Pill></td></tr>)}
      </tbody></VisualTable></div>{unusualRows.button}</> : <EmptyState title="No unusual months." detail={`Nothing differs by ${T(bands).unusualChange}% or more, or there are fewer than ${T(bands).unusualMinMonths} elapsed months with data.`} />}
    </Section>}
  </>
}

// CAP-39 Utilization: one month of the period, per person, the CAP-38 split (as Pulse Check → Last month). Region,
// role and team member filters apply; the team figure adds up the people shown.
function UtilizationTab({ rows, terms, items, months, headerMonth, settings, filter, profiles, bands, canLock, blocked, onLock, onUnlock }: { rows: PersonMonth[]; terms: Record<TermKey, string>; items: AzureWorkspace['items']; months: string[]; headerMonth: string; settings: ReturnType<typeof capacityContext>; filter: DashboardFilter; profiles: Record<string, { region?: Region; role?: ResourceRole }>; bands: Bands; canLock: boolean; blocked: string; onLock: (month: string) => void; onUnlock: (month: string, reason: string) => void }) {
  const gear = useSettingGear()
  const fallback = months.includes(headerMonth) ? headerMonth : months[months.length - 1]
  // Several months: the whole period first; a month of the list shows (and locks) that month.
  const [picked, setPicked] = useState('')
  const [unlockReason, setUnlockReason] = useState<string | null>(null)
  const chosen = months.includes(picked) ? picked : fallback
  const has = <T,>(list: T[], value: T | undefined) => !list.length || (value != null && list.includes(value))
  const model = capacityModel(items, chosen, settings)
  const people = model.people.filter((person) => person.name !== 'Unassigned' && has(filter.regions, profiles[person.name]?.region) && has(filter.roles, profiles[person.name]?.role) && has(filter.people, person.name))
  const available = people.reduce((total, person) => total + person.available, 0), utilized = people.reduce((total, person) => total + person.utilized, 0), planned = people.reduce((total, person) => total + person.utilizedPlanned, 0)
  const percentOf = (part: number) => available > 0 ? Math.round(part / available * 10000) / 100 : null
  // CAP-55: with a typed formula the team figure is the formula on the people's figures added up.
  const team = groupUtilization(people, model.locked ? undefined : model.profile.definition)
  const profileLine = (name: string) => [profiles[name]?.role, profiles[name]?.region].filter(Boolean).join(' · ')
  const info = `${model.profile.formula} ${monthName(chosen)} has ${model.workingDays} working days. Admins can lock a month's figures.${filter.streams.length ? ' The stream filter does not apply here.' : ''}`
  const choose = months.length > 1 && <label className="dash-select">Month<select value={months.includes(picked) ? picked : ''} onChange={(event) => setPicked(event.target.value)}><option value="">Whole period</option>{months.map((entry) => <option key={entry} value={entry}>{monthName(entry)}</option>)}</select></label>
  if (months.length > 1 && !months.includes(picked)) { const count = new Set(rows.map((row) => row.person)).size; return <Section eyebrow="UTILIZATION" title={`Whole period · ${count} ${count === 1 ? 'person' : 'people'}`} info={`${model.profile.formula} ⚠: overloaded in ${T(bands).persistentMonths} or more elapsed months in a row. Choose a month to see or lock its figures.`} action={choose}><PeriodTable rows={rows} months={months} bands={bands} terms={terms} /></Section> }
  const lock = model.locked, history = settings.figureLocks?.[chosen]?.filter((entry) => entry.unlockedOn) ?? []
  return <Section eyebrow="UTILIZATION" title={`${monthName(chosen)} · ${people.length} ${people.length === 1 ? 'person' : 'people'}`} info={info} action={choose || undefined}>
    <div className="standard-hours" role="group" aria-label="Figures of the month">
      {lock ? <strong>🔒 Figures locked on {formatDateTime(lock.lockedOn)} by {lock.lockedBy}, profile {lock.profileName}</strong> : <span>Profile: <strong>{model.profile.name}</strong> · live figures{gear('profileLine')}</span>}
      {canLock && !lock && people.length > 0 && <button type="button" className="ghost" disabled={Boolean(blocked)} title={blocked || undefined} onClick={async () => { if (await askConfirm({ eyebrow: 'DASHBOARD · LOCK', title: `Lock the figures of ${monthName(chosen)}?`, body: `The figures of ${monthName(chosen)} stay as they are now for everyone, whatever changes later, until an Admin unlocks them.`, action: 'Lock figures' })) onLock(chosen) }}>Lock figures</button>}
      {canLock && lock && unlockReason == null && <button type="button" className="ghost" disabled={Boolean(blocked)} title={blocked || undefined} onClick={() => setUnlockReason('')}>Unlock…</button>}
      {canLock && <WriteBlocked reason={blocked} />}
      {!canLock && <span className="muted"> (Admins lock and unlock figures)</span>}
      {history.length > 0 && <small className="muted">Unlocked before: {history.map((entry) => `${formatDateTime(entry.unlockedOn!)} by ${entry.unlockedBy} — ${entry.unlockReason}`).join(' · ')}</small>}
    </div>
    {canLock && lock && unlockReason != null && <form className="standard-hours" aria-label="Unlock figures" onSubmit={(event) => { event.preventDefault(); if (unlockReason.trim()) { onUnlock(chosen, unlockReason.trim()); setUnlockReason(null) } }}>
      <RequiredLegend />
      <label><span className="field-label">Reason for unlocking {monthName(chosen)}<RequiredMark /></span><input value={unlockReason} maxLength={500} required onChange={(event) => setUnlockReason(event.target.value)} /></label>
      <div className="button-row"><button type="submit" className="primary" disabled={!unlockReason.trim()}>Unlock figures</button><button type="button" className="ghost" onClick={() => setUnlockReason(null)}>Cancel</button></div>
    </form>}
    {!people.length ? <EmptyState title={`No Time Writing data for ${monthName(chosen)}.`} detail="Choose another month or change the filters." /> : <>
      {model.profile.definition.formula && !model.locked ? <p className="muted" role="note">Team (the profile’s typed formula on everyone’s figures added up): <strong><Util value={team.actual} bands={bands} /> actual utilization</strong> · <Util value={team.planned} bands={bands} /> planned utilization</p>
        : <p className="muted" role="note">Team: <strong>{formatHours(utilized)}h total actual ÷ {formatHours(available)}h available hours = <Util value={percentOf(utilized)} bands={bands} /> actual utilization</strong> · {formatHours(planned)}h total planned = <Util value={percentOf(planned)} bands={bands} /> planned utilization</p>}
      <div className="azure-table"><UtilizationTable bands={{ overloadedAt: settings.overloadedAt, availableBelow: settings.availableBelow }} publishName={`Utilization ${monthName(chosen)}`} people={people} profileLine={profileLine} terms={termsOf(settings, defaultProfile(settings).id)} /></div>
    </>}
  </Section>
}

function DefinitionsTab({ terms, hoursPerDay, absenceEpicId, bands, formula }: { terms: Record<TermKey, string>; hoursPerDay: number; absenceEpicId: number; bands: Bands; formula: string }) {
  return <dl className="dash-findings">
      <dt>Calculation profile</dt><dd>{formula} Set in Admin → Capacity & time → Calculation profiles (CAP-41, CAP-42); the definitions below describe the built-in “v2 — Current”. A month whose figures are locked (Utilization tab) keeps the figures it was locked with (CAP-43).</dd>
      <dt>Source</dt><dd>The Time Writing connection (QMS-0025): month Time Writing Tasks, matched to a month when their title starts or ends with the month and year.</dd>
      <dt>Total planned</dt><dd>Original Estimate on the month's work, training and other NPRA Tasks, plus the common activities that apply to the person.</dd>
      <dt>Total actual</dt><dd>Completed Work on the month's work, training and other NPRA Tasks, plus common activities. A blank value is missing, a 0 is recorded zero.</dd>
      <dt>{terms.available}</dt><dd>{terms.funded} − {terms.absence}: working days employed × {hoursPerDay}h, less leave, public holidays and other absence under Epic #{absenceEpicId}; never below 0 per person. Trainings, other NPRA and common activities are not deducted: they count as utilized hours.</dd>
      <dt>Utilization and its colours</dt><dd>Planned or recorded hours ÷ capacity. One model for the whole Dashboard, from Admin → Capacity & time: <span className="util util-over">↑ red</span> above {bands.overloadedAt}% (overloaded), <span className="util util-balanced">green</span> balanced, <span className="util util-spare">↓ blue</span> below {bands.availableBelow}% (spare). Colours show capacity position, not performance. Hour differences (+ / −) carry no colour.</dd>
      <dt>Month status</dt><dd>Elapsed (before the current month), partial (the current month) and future. Partial and future months do not establish spare capacity or results.</dd>
      <dt>Region and role</dt><dd>From Admin → People & access → People; people without a mapping show as No region / No role and are left out of rebalancing.</dd>
      <dt>Stream</dt><dd>The Epic above the Task. The stream filter keeps only that stream's hours and the people who book on it (their whole capacity still counts); it does not apply to the Epic mix and the overrun and ad-hoc chart, which say so.</dd>
      <dt>Planned overload</dt><dd>A person whose planned utilization over the period is above {bands.overloadedAt}%.</dd>
      <dt>Persistent overload</dt><dd>Above {bands.overloadedAt}% of capacity in {T(bands).persistentMonths} or more consecutive elapsed months.</dd>
      <dt>Rebalancing</dt><dd>Overload in hours (plan above capacity) can only move to headroom of the same role in the same month, and only in current or future months.</dd>
      <dt>Elapsed months: recorded vs planned</dt><dd>Σ recorded ÷ Σ planned over the months of the period that have ended.</dd>
      <dt>Month-end forecast</dt><dd>Recorded hours so far ÷ the share of the month's weekdays gone (today included). On track within ±{T(bands).forecastOnTrack}% of the plan; heading over capacity when the projection reaches {bands.overloadedAt}% of net capacity.</dd>
      <dt>Plan accuracy</dt><dd>Elapsed months only. Error = Σ|actual − plan| ÷ Σplan; bias = (Σactual − Σplan) ÷ Σplan. Reliable at an error ≤ {T(bands).accuracyReliable}%; under-records at a bias ≤ −{T(bands).accuracyBias}%; over-runs at ≥ +{T(bands).accuracyBias}%.</dd>
      <dt>Stream momentum</dt><dd>Average recorded hours per month over the latest up to {T(bands).momentumMonths} elapsed months against the up to {T(bands).momentumMonths} before. Rising / falling at ±{T(bands).momentumChange}% and at least {T(bands).momentumMinHours} hours.</dd>
      <dt>Resilience</dt><dd>A stream rests on one person when they recorded ≥ {T(bands).resilienceSinglePoint}% of its hours; a specialist put ≥ {T(bands).resilienceSpecialist}% of their hours into one stream. Elapsed months.</dd>
      <dt>Unusual months</dt><dd>A person's recorded hours differ from the median of their other elapsed months by ≥ {T(bands).unusualChange}% and ≥ {T(bands).unusualMinHours} hours ({T(bands).unusualMinMonths} elapsed months with data needed).</dd>
      <dt>Health score</dt><dd>Average of the components with data: balance (people planned in the {bands.availableBelow}–{bands.overloadedAt}% band), recording (planned Tasks with a recorded actual, elapsed months) and resilience (streams not resting on one person). Green from {T(bands).healthGreen}, amber from {T(bands).healthAmber}, red below.</dd>
      <dt>Overrun and ad-hoc</dt><dd>Overrun = Completed Work above Original Estimate per Task; ad-hoc = hours on Tasks tagged ad-hoc. Both over the period, ranked so the few Features or Epics up to the 80% line stand out.</dd>
    </dl>
}

// The six headline tiles of Team Capacity’s Overview (MYD-10, MYD-11): one figure each with what it means, opening the tab
// that explains it (delivery opens Pulse Check). Same calculations as the tabs.
const noViews = { views: { schema: 1, kind: 'personal-views', sections: {}, menu: { pinned: [], hidden: [] }, filters: {} }, note: '', inGit: false, sections: () => undefined, setSections: () => {}, resetSections: () => {}, menu: { pinned: [], hidden: [] }, ownPins: [], roleHome: {}, ownCards: [], setOwnCards: () => undefined, setMenu: () => {}, filter: () => undefined, setFilter: () => {}, saveAsDefault: async () => ({ merged: false }), defaultsQueue: { waiting: 0, failed: 0, error: '' }, retryDefaults: async () => [] } as unknown as PersonalViewsStore
// MYD-10: only what the KPI tiles above do not say already; each number stands once on the page.
function OverviewTiles({ rows, months, today, bands, delivery, open, openPulse }: { rows: PersonMonth[]; months: string[]; today: string; bands: Bands; delivery: StreamCounts[]; open: (tab: Tab) => void; openPulse: () => void }) {
  const accuracy = planAccuracy(rows, bands)
  const health = healthScore(rows, months, bands)
  const releases = delivery.reduce((sum, stream) => sum + stream.releases, 0)
  const tile = (label: string, value: ReactNode, hint: ReactNode, action: string, go: () => void, tone?: 'danger' | 'warning' | 'ok') => <article role="listitem" data-col={label} className={`dash-tile${tone ? ` dash-tile-${tone}` : ''}`}>
    <span>{label}</span><strong>{value}</strong><small>{hint}</small><button type="button" className="text-button" onClick={go}>{action} →</button>
  </article>
  void today
  return <div className="dash-tiles" role="list" aria-label="Headline tiles"><VisualTiles>
    {tile('Plan accuracy', pctText(accuracy.team.error), accuracy.months ? <>team error over {accuracy.months} elapsed month{accuracy.months === 1 ? '' : 's'} · bias {signedPct(accuracy.team.bias)}</> : 'No elapsed month with a plan yet', 'Plan quality', () => open('quality'))}
    {tile('Plan health', health.overall.score ?? '—', 'score 0–100: balance, recording, resilience', 'Plan quality', () => open('quality'), health.overall.score == null ? undefined : health.overall.score >= T(bands).healthGreen ? 'ok' : health.overall.score >= T(bands).healthAmber ? 'warning' : 'danger')}
    {tile('Delivery', releases, `releases in the period · ${delivery.filter((stream) => !stream.notSetUp).length} streams counted`, 'Pulse Check', openPulse)}
  </VisualTiles></div>
}
