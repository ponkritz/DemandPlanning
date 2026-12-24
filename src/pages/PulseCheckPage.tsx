import { useAskedTab } from '../askedTab'
import { usePageCommand } from '../pageCommands'
import { windchillReleases } from '../windchillReleases'
import { DataTable } from '../components/DataTable'
import { SupportedReleasesTable } from '../components/DpMonthCounts'
import { lazy, Suspense, useMemo, useState, type ReactNode } from 'react'
import { NotCounted, ReleaseQuadrants, SupportedSummary, type SupportedLine } from '../components/ReleaseQuadrants'
import { MonthCountedReleases, PeriodCountedReleases } from '../components/CountedReleasesTable'
import { supportedLinesOf } from '../pulseReleaseRows'
import { MultiSelect } from '../components/MultiSelect'
import { changeText, cumulativeLines, periodLines } from '../pulseYoy'
import { ExportMenu } from '../components/ExportMenu'
import { windchillLinesOf } from '../cumulativeReleases'
import { PageViewForEveryone } from '../components/ViewForEveryone'
import { chosenOf, isCounted, notCountedNote, pulseStreamsKey, readPulseStreams, streamNames, withChosen, type PulseStreamsChoice } from '../pulseStreams'
import { CapacityMetrics, MonthSections } from '../components/MonthOverview'
import { GapsPanel } from '../components/GapsPanel'
import { ScopeSwitch } from '../components/ScopeSwitch'
import { TeamFilterBar } from '../components/TeamFilterBar'
import { defaultStreamReleases, type ReleaseStream } from '../releaseOverview'
import { allStreams, streamLabel, windchillOptionsForView, windchillStreamExports } from '../streams'
import { formatDate, formatDateTime, formatHours, formatShortDate, monthName, formatInteger } from '../format'
import { utcToday, type DayRange } from '../businessTime'
import type { WindchillWorkspace } from '../useWindchill'
import { ongoingWork, previousMonth, releaseComparison, workFlow } from '../pulseCheck'
import { periodComparison, periodContaining, periodEntries, periodStreams, periodWorkFlow, previousPeriod, pulsePeriodKinds, recentPeriods, type PeriodChange } from '../pulsePeriods'
import { compareViewKey, daysElapsed, defaultCompare, defaultPeriodsCount, periodsViewKey, readPeriodsCount, type PeriodsCount, maxRangeDays, monthRange, previousRange, rangeDays, rangeFileLabel, rangeSlices, readCompare, readPulsePeriod, type CompareWith, type PulsePeriodChoice, type RangeSlice } from '../pulseRange'
import { compareOptions, comparedPeriods, shownPeriod, type CompareTarget, type ComparedPeriod } from '../pulseCompare'
import { piMonths, spanDays, type PiSpan } from '../piSpan'
import { piLabel } from '../piReview'
import { PiPicker, RangeFields, usePiSpans, useRangeDraft } from '../components/PeriodPickers'
import { timeWritingGaps, timeWritingMonth } from '../azureInsights'
import { capacityContext, capacityModel, inTeam, itemsForPerson, itemsForTeam, teamFiltered } from '../capacity'
import { withViewedProfile } from '../calculationProfiles'
import { ProfilePicker } from '../components/CalculationProfilesPanel'
import { isMine } from '../myWork'
import { usePersonScope, useTeamFilter } from '../usePersonScope'
import { EmptyState, Metric, Metrics, Notice, Page, Pill, Segmented, TablePanel } from '../components/ui'
import type { AzureWorkspace } from '../useAzureWorkspace'
import type { GitStorage } from '../useGitStorage'
import type { MonthlyPackStore } from '../useMonthlyPack'
import { MonthlyPackPanel } from '../components/MonthlyPackPanel'
import type { MyWork } from '../useMyWork'
import type { Page as PageId } from './registry'
import type { PageProps } from './types'
import type { PersonalViewsStore } from '../usePersonalViews'
import { usePageSettingsGear } from '../usePageSettingsGear'
import { useCan } from '../useCan'
import { useTableDefaults } from '../components/tableDesign'
import { recordJob } from '../backgroundJobs'
import { writeXlsx } from '../xlsx'
import { ienCounting, ienSourceNote, ienStreamDef, withIenStream } from '../ienEpics'
import { downloadXlsx } from '../download'
import { pageMemory } from '../pageMemory'

// QV-101: the period-over-period chart, loaded on demand (its own chunk).
const PeriodComparePanel = lazy(() => import('../components/PeriodCompareChart'))
// QV-110, QV-111: the Year view's two charts of this year against last year (their own chunk).
const PeriodMonthlyPanel = lazy(() => import('../components/PulseYoyCharts').then((module) => ({ default: module.PeriodMonthlyPanel })))
const PeriodCumulativePanel = lazy(() => import('../components/PulseYoyCharts').then((module) => ({ default: module.PeriodCumulativePanel })))

type Tab = 'releases' | 'last' | 'ongoing' | 'current' | 'pack'
const tabKeys: Tab[] = ['releases', 'last', 'ongoing', 'current', 'pack']
const tabKey = 'demand-planning-pulse-tab-v1'
const dpListKey = 'demand-planning-pulse-dp-list-v1'
const periodKey = 'demand-planning-pulse-period-v1'
const streamsKey = 'demand-planning-pulse-streams-v1'
const compareKey = 'demand-planning-pulse-compare-v1'
const periodsKey = 'demand-planning-pulse-periods-v1'
const workNote = 'Every Epic counts here: the Streams filter applies to the release counts only.'
const change = (now: number, before: number) => now === before ? <span className="muted">±0</span> : <span className={now > before ? 'positive' : 'negative'}>{now > before ? '+' : '−'}{Math.abs(now - before)}</span>

// Pulse Check: the selected month's approved releases per stream, and Last month — the month
// before the selected one: the Dashboard's "This month" picture for it, its releases next to the selected month's, the
// Features and User Stories created and closed, and its Time Writing gaps.
export function PulseCheckPage({ month, azure, store, my, navigate, windchill, openWindchill, git, pack, views, canPickProfile = false }: { canPickProfile?: boolean; month: string; azure: AzureWorkspace; store: PageProps['store']; my: MyWork; navigate: (page: PageId) => void; windchill: WindchillWorkspace; openWindchill: (id: string) => void; git: GitStorage; pack: MonthlyPackStore; views?: PersonalViewsStore }) {
  // SET-32: ⚙ Settings for this page (page actions, last), for the people who may change one of its settings.
  const settingsGear = usePageSettingsGear()
  // QV-105: Download (Excel) needs "Export tables" (CON-94) and Excel among the team's export formats (UI-10), as every
  // table's Export; dates in the team's Excel format.
  const can = useCan(), tableDefaults = useTableDefaults(), excel = can('data.export') && tableDefaults.exportFormats.includes('xlsx')
  const asked = useAskedTab('pulse'), askedTab = tabKeys.find((key) => key === asked)
  const [tab, setTabState] = useState<Tab>(() => { if (askedTab) return askedTab; try { const saved = pageMemory.getItem(tabKey) as Tab; return tabKeys.includes(saved) ? saved : 'releases' } catch { return 'releases' } })
  const setTab = (next: Tab) => { setTabState(next); try { pageMemory.setItem(tabKey, next) } catch { /* convenience only */ } }
  usePageCommand('monthlyPack', true, () => setTab('pack'))
  // QV-32: the DP Supported Releases list is folded by default (the Supported summary already names them); "Show list"
  // opens it, remembered per viewer.
  const [dpList, setDpListState] = useState(() => { try { return pageMemory.getItem(dpListKey) === 'open' } catch { return false } })
  const setDpList = (open: boolean) => { setDpListState(open); try { pageMemory.setItem(dpListKey, open ? 'open' : 'closed') } catch { /* convenience only */ } }
  const last = previousMonth(month)
  // QV-50: Month (the tabs below), or a calendar Quarter / Half-year / Year compared with the period before; QV-80: a PI
  // or a Date range. The saved choice is checked on read (readPulsePeriod): what cannot be read opens Month.
  const [period, setPeriodState] = useState<PulsePeriodChoice>(() => { try { return readPulsePeriod(views?.filter('pulse', (value) => value && typeof value === 'object' ? value : undefined) ?? JSON.parse(pageMemory.getItem(periodKey) ?? '{}')) } catch { return { kind: 'month', key: '' } } })
  const setPeriod = (next: PulsePeriodChoice) => { setPeriodState(next); try { pageMemory.setItem(periodKey, JSON.stringify(next)) } catch { /* convenience only */ } views?.setFilter('pulse', next) }
  // QV-80: the From / To fields as typed; the range counted is the last valid one (period), the reason shown under them.
  const { draft, setDraft, setRange, why } = useRangeDraft(() => period.kind === 'range' && period.from && period.to ? { from: period.from, to: period.to } : monthRange(last), (next) => setPeriod({ kind: 'range', key: '', from: next.from, to: next.to }))
  const rangeWhy = period.kind === 'range' ? why : ''
  // QV-82, SM-740: the PIs and their dates — the Time Writing connection's iteration tree, read (read only, the viewer's
  // own PAT, as PI Review reads it) only while Period is PI; with any other period nothing is read.
  // The PI picker's state is shared with the Release pages (usePiSpans, QV-84).
  const { iterations, pis, chosen: piChosen } = usePiSpans(azure, period.kind === 'pi', period.key)
  // A saved PI no longer listed (once the PIs are read) opens Month.
  const kind: PulsePeriodChoice['kind'] = period.kind === 'pi' && iterations.done && period.key && !piChosen ? 'month' : period.kind
  // The default streams, in order: DP, CP, IOCC, Content and Tool Validations from their connections, S&S IT (and
  // later ECP) from their Windchill exports.
  // Each ECP export on its own line (CON-87).
  const exports = windchillStreamExports(windchill.views)
  // STR-32…STR-36: IEN (Capabilities) from the source the Tool Owner set — its Windchill exports (default), the Features
  // under the chosen Epics, or both. Every count below takes the month's streams from streamsAt (IEN's Epic stream added)
  // and the Windchill data from `counting` (IEN's exports left out with Epics only), so it is one count everywhere.
  // STR-37: the same count as My dashboard, the Monthly pack and PI Review (ienCounting, cached by its inputs).
  const { ien: ienInput, windchill: counting } = ienCounting(store.state, azure.items, windchill)
  const ien = ienInput
  const ienNote = ienSourceNote({ ...ienInput, items: azure.items })
  const streamsAt = (at: string, days?: DayRange) => withIenStream(defaultStreamReleases(store.state, azure.connectionProfiles, at, undefined, days), ienInput, at, days)
  const ienSkipped = (stream: unknown) => ien.source === 'epics' && stream === ienStreamDef()
  const streams = streamsAt(month)
  const lastStreams = streamsAt(last)
  // QV-66, QV-67: the Streams filter — the release streams not counted on this page (every view: the Month tabs and
  // Quarter / Half-year / Year). The person's own choice (personal views), else the team default saved by the Tool
  // Owner (shared views defaults), else every stream counts. Without personal views: this browser only.
  const [localChoice, setLocalChoice] = useState<PulseStreamsChoice>(() => { try { return readPulseStreams(JSON.parse(pageMemory.getItem(streamsKey) ?? 'null')) ?? { excluded: [] } } catch { return { excluded: [] } } })
  const excluded = (views ? views.filter(pulseStreamsKey, readPulseStreams) : localChoice)?.excluded ?? []
  const known = streamNames(allStreams().map((stream) => stream.name), exports.map((entry) => entry.name), streams.map((stream) => stream.name), lastStreams.map((stream) => stream.name))
  const saveChoice = (next: PulseStreamsChoice) => { if (views) views.setFilter(pulseStreamsKey, next); else { setLocalChoice(next); try { pageMemory.setItem(streamsKey, JSON.stringify(next)) } catch { /* convenience only */ } } }
  const counted = (name: string) => isCounted(excluded, name)
  // QV-102: Compare with of the period-over-period chart — the person's own (personal views), else this browser's.
  const [localCompare, setLocalCompare] = useState<CompareWith>(() => { try { return readCompare(JSON.parse(pageMemory.getItem(compareKey) ?? 'null')) ?? defaultCompare } catch { return defaultCompare } })
  const compareWith = (views ? views.filter(compareViewKey, readCompare) : localCompare) ?? defaultCompare
  const setCompareWith = (next: CompareWith) => { if (views) views.setFilter(compareViewKey, { with: next }); else { setLocalCompare(next); try { pageMemory.setItem(compareKey, JSON.stringify({ with: next })) } catch { /* convenience only */ } } }
  // QV-130: Years / Periods 2 · 3 of the line charts — the person's own (personal views), else this browser's.
  const [localPeriods, setLocalPeriods] = useState<PeriodsCount>(() => { try { return readPeriodsCount(JSON.parse(pageMemory.getItem(periodsKey) ?? 'null')) ?? defaultPeriodsCount } catch { return defaultPeriodsCount } })
  const periodsCount = (views ? views.filter(periodsViewKey, readPeriodsCount) : localPeriods) ?? defaultPeriodsCount
  const setPeriodsCount = (next: PeriodsCount) => { if (views) views.setFilter(periodsViewKey, { count: next }); else { setLocalPeriods(next); try { pageMemory.setItem(periodsKey, JSON.stringify({ count: next })) } catch { /* convenience only */ } } }
  const note = notCountedNote(excluded, known)
  const chosenStreams = chosenOf(excluded, known)
  // The Supported summary (QV-33, QV-34, QV-36): DP's and IOCC's Supported Releases, the Tool Validations' unique tools, then the Windchill
  // streams' releases with a document dated in the month — every line for the tab's month (the month filter follows the
  // page: Releases shows last month, Current month releases the header month), in the default stream order.
  // QV-75: the lines are built in pulseReleaseRows, where the Counted releases table takes its Supported rows from too.
  const supportedLines = (shown: ReleaseStream[], at: string): SupportedLine[] => supportedLinesOf(shown, counting, at, azure.connectionProfiles)
  const releases = (shown: ReleaseStream[], at: string) => <>
    {shown.length ? <ReleaseQuadrants streams={shown} month={at} supported={supportedLines(shown, at)} counted={counted} note={note} /> : <><EmptyState title="No Azure DevOps Server views under Release Details." detail="Add an on-prem connection shown in the menu (Admin → Streams); fetch it in the desktop app or load its data from Git." />{supportedLines(shown, at).some((line) => line.releases.length) && <SupportedSummary lines={supportedLines(shown, at)} month={at} counted={counted} note={note} />}</>}
    {shown.filter((stream) => stream.supportedReleases).map((stream) => <TablePanel key={`supported:${stream.id}`} title={`Supported Releases · ${streamLabel(stream.name)} · ${monthName(at)}`} info={<p>Each release once that passed at least one milestone in {monthName(at)} — DT (Design Transfer), SFV (Start of Verification / Hardening), PRD (PRD Milestone) or RPE (Release Planning Event) — with that milestone's Status Done and its Date in the month (UTC). A release passing several milestones in the month counts once; two rows with the same PsName and Release are one release. Completed Releases are those whose DT is among them.</p>} count={`${stream.supportedReleases!.length} release${stream.supportedReleases!.length === 1 ? '' : 's'} · ${stream.milestones ?? 0} milestone${stream.milestones === 1 ? '' : 's'}${counted(stream.name) ? '' : ' · Not counted'}`} action={<button type="button" className="text-button" aria-expanded={dpList} onClick={() => setDpList(!dpList)}>{dpList ? 'Hide list' : 'Show list'}</button>} empty={!dpList ? undefined : stream.supportedReleases!.length ? undefined : stream.fetchedAt ? `No release passed a milestone in ${monthName(at)}.` : 'The Digital Platform view has not been fetched yet (Release Details → Digital Platform).'}>
      {dpList && stream.supportedReleases!.length > 0 && <SupportedReleasesTable releases={stream.supportedReleases!} />}
    </TablePanel>)}
    <MonthCountedReleases streams={shown} windchill={counting} month={at} profiles={azure.connectionProfiles} counted={counted} note={note} ien={ienNote} />
    {exports.length > 0 && <TablePanel title="Windchill exports" info={<><p>The Windchill streams (Service Platform, IEN (Capabilities)): the export named like the stream, rows as last imported, and the unique releases read from the document names (release name, release number, then the document name). Open one for the release list, its columns, search and filters.</p>{note && <p>{note}</p>}<p>{ienNote}</p></>} count={`${exports.length} stream${exports.length === 1 ? '' : 's'}${exports.some((entry) => !counted(entry.name) || ienSkipped(entry.stream)) ? ` · ${exports.filter((entry) => !counted(entry.name) || ienSkipped(entry.stream)).length} not counted` : ''}`}>
      <DataTable id="pulse:windchill-exports" rows={exports} rowKey={(entry) => entry.view?.id ?? entry.name} exportName="Windchill exports" rowClassName={(entry) => counted(entry.name) && !ienSkipped(entry.stream) ? undefined : 'not-counted'} columns={[
        { id: 'stream', label: 'Stream', value: ({ name }) => streamLabel(name), render: ({ name, view }) => <><strong>{streamLabel(name)}</strong>{view?.exportFile && <small>{view.exportFile}</small>}</> },
        { id: 'counted', label: 'Counted', value: ({ name, stream }) => ienSkipped(stream) ? 'Not counted: counted from Epics' : counted(name) ? 'Counted' : 'Not counted', render: ({ name, stream }) => ienSkipped(stream) ? <><NotCounted /><small>Counted from Epics</small></> : counted(name) ? <span className="muted">Counted</span> : <NotCounted /> },
        { id: 'rows', label: 'Rows', align: 'right', value: ({ view }) => { const source = view ? windchill.sources.find((entry) => entry.viewId === view.id) : undefined; return source ? source.rows.length : '' } },
        { id: 'releases', label: 'Releases', align: 'right', value: ({ view }) => { const source = view ? windchill.sources.find((entry) => entry.viewId === view.id) : undefined; return source && view ? windchillReleases(source.rows, source.columns.length ? source.columns : view.columns, windchillOptionsForView(view)).releases.length : '' } },
        { id: 'imported', label: 'Imported', value: ({ view }) => { const source = view ? windchill.sources.find((entry) => entry.viewId === view.id) : undefined; return source?.fetchedAt ?? '' }, render: ({ view }) => { const source = view ? windchill.sources.find((entry) => entry.viewId === view.id) : undefined; return view ? source ? formatDateTime(source.fetchedAt) : 'Not imported yet' : 'No export named like the stream yet' } },
        { id: 'open', label: '', sortable: false, export: false, render: ({ view }) => <button type="button" className="text-button" onClick={() => openWindchill(view?.id ?? '')}>{view ? 'Open →' : 'Import →'}</button> },
      ]} />
    </TablePanel>}
  </>
  const tabLabels: [Tab, string][] = [['releases', `Releases · ${monthName(last)}`], ['last', `Last month · ${monthName(last)}`], ['ongoing', 'Ongoing activities'], ['current', `Current month releases · ${monthName(month)}`], ['pack', `Monthly pack · ${monthName(last)}`]]
  const calendar = kind === 'quarter' || kind === 'half' || kind === 'year' ? kind : undefined
  const choices = calendar ? recentPeriods(calendar, last) : []
  const chosen = choices.find((entry) => entry.key === period.key) ?? choices[0]
  const choose = (next: string) => {
    if (next === 'range') { const range = period.kind === 'range' && period.from && period.to ? { from: period.from, to: period.to } : monthRange(last); setDraft(range); setPeriod({ kind: 'range', key: '', ...range }) }
    else setPeriod({ kind: next as PulsePeriodChoice['kind'], key: '' })
  }
  const periodBar = <div className="button-row pulse-period" role="group" aria-label="Pulse Check period and streams">
    <label className="inline-select">Period<select value={kind} onChange={(event) => choose(event.target.value)}>{pulsePeriodKinds.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    {chosen && <label className="inline-select">{pulsePeriodKinds.find(([value]) => value === kind)?.[1]}<select value={chosen.key} onChange={(event) => setPeriod({ kind: chosen.kind, key: event.target.value })}>{choices.map((entry) => <option key={entry.key} value={entry.key}>{entry.label}</option>)}</select></label>}
    {kind === 'pi' && <PiPicker pis={pis} chosen={piChosen} done={iterations.done} onChoose={(next) => setPeriod({ kind: 'pi', key: next })} onUseDates={setRange} />}
    {kind === 'range' && <RangeFields draft={draft} why={rangeWhy} whyId="pulse-range-why" onChange={setRange} />}
    <MultiSelect label="Streams not counted" options={known.map((name) => [name, streamLabel(name)])} value={chosenStreams} onChange={(value) => saveChoice(withChosen(excluded, known, value))} emptyLabel="None — every stream counts" selectAll={false} />
    <button type="button" className="ghost" disabled={!excluded.length} onClick={() => saveChoice({ excluded: [] })}>Reset filters</button>
  </div>
  const viewLine = <PageViewForEveryone entryKey={pulseStreamsKey} what="Pulse Check streams not counted" value={{ excluded }} onUse={() => { /* the page reads the choice from the views */ }} />
  // QV-50, QV-81, QV-82: a period counted month by month — each slice a month, with the days of it in a Date range.
  const absenceEpicId = capacityContext(store.state).absenceEpicId
  const streamsOf = (slices: RangeSlice[]) => slices.map((slice) => streamsAt(slice.month, slice.days))
  const linesOf = (slices: RangeSlice[]) => slices.map((slice) => windchillLinesOf(counting, slice.month, slice.days))
  const of = (slices: RangeSlice[]) => periodStreams(streamsOf(slices), linesOf(slices))
  const whole = (months: string[]): RangeSlice[] => months.map((month) => ({ month }))
  // QV-101: Completed and Supported against the Previous period or the Same period last year, counted by `of` (the
  // period table's functions); tableRows — the table's own rows, used as they are with Previous period.
  const compare = (target: CompareTarget, tableRows?: PeriodChange[]) => <Suspense fallback={<p className="muted" role="status">Loading the comparison chart…</p>}>
    <PeriodComparePanel target={target} count={of} tableRows={tableRows} mode={compareWith} onMode={setCompareWith} counted={counted} note={note} byDay={target.kind === 'range'} />
  </Suspense>
  // QV-105: the workbook of a period view, worked out only on the click (its own chunk) from the inputs the page counts
  // with; the result goes to Background jobs.
  const download = (view: { label: string; previous: string; slices: RangeSlice[]; before: RangeSlice[]; exportLabel: string; running?: string; previousWhy?: string }) => {
    const job = `Download (Excel) · Pulse Check ${view.label}`
    void import('../pulseWorkbook').then(({ pulseWorkbookData, pulseWorkbookName, pulseWorkbookSheets }) => {
      const period = (label: string, slices: RangeSlice[]) => ({ label, months: slices.map((slice) => slice.month), days: slices.map((slice) => slice.days), perMonth: streamsOf(slices) })
      const input = { current: period(view.label, view.slices), previous: period(view.previous, view.before), previousWhy: view.previousWhy, running: view.running, windchill: counting, profiles: azure.connectionProfiles, items: azure.items, absenceEpicId, counted, notCounted: chosenStreams.map(streamLabel), made: new Date() }
      const data = pulseWorkbookData(input), file = pulseWorkbookName(view.exportLabel)
      downloadXlsx(writeXlsx(pulseWorkbookSheets(input, data), tableDefaults.excelDateFormat), file)
      recordJob('pulse:xlsx', job, { text: `${file} saved: the Summary, ${data.current.length + data.previous.length} release row${data.current.length + data.previous.length === 1 ? '' : 's'} and ${data.flow.items.length} work item row${data.flow.items.length === 1 ? '' : 's'}.` })
    }).catch((error: unknown) => { recordJob('pulse:xlsx', job, { text: `Not saved: ${error instanceof Error ? error.message : String(error)}`, failed: true }) })
  }
  // QV-110, QV-128, QV-129, QV-130: the two line charts of every period but a Month — per month each release of the
  // period once (its own entries, as the period table counts it) and the running total of that, against the period
  // compared with (the Year view: last year; else Compare with, QV-102) and, with 3, the one before that. A Date range
  // under 28 days has no month-by-month chart.
  const lineCharts = (target: CompareTarget, table: string) => {
    const year = target.kind === 'calendar' && target.period.kind === 'year'
    const shown = shownPeriod(target), current = utcToday().slice(0, 7)
    const compared = comparedPeriods(year ? 'previous' : compareWith, target, periodsCount - 1)
    const input = (period: ComparedPeriod) => ({ label: period.label, months: period.slices.map((slice) => slice.month), entries: period.why ? [] : periodEntries(streamsOf(period.slices), linesOf(period.slices)), why: period.why })
    const data = periodLines([shown, ...compared].map(input), counted, shown.slices.filter((slice) => slice.month <= current).length)
    const dates = (period: ComparedPeriod) => period.dates ? `${period.label}: ${formatShortDate(period.dates.from)} – ${formatShortDate(period.dates.to)}.` : ''
    const short = target.kind === 'range' && rangeDays(target.range) < 28 ? `${shown.label} is shorter than 28 days: the tiles and the table above count it; a chart per month needs a longer range.` : undefined
    const loading = <p className="muted" role="status">Loading the chart…</p>
    const controls = <>
      {!year && <div className="button-row pulse-compare-with" role="group" aria-label="Compare with"><span className="muted">Compare with</span><Segmented label="Compare with" value={compareWith} onChange={setCompareWith} options={compareOptions} /></div>}
      <div className="button-row pulse-periods" role="group" aria-label={year ? 'Years' : 'Periods'}><span className="muted">{year ? 'Years' : 'Periods'}</span><Segmented label={year ? 'Years' : 'Periods'} value={String(periodsCount) as '2' | '3'} onChange={(next) => setPeriodsCount(next === '3' ? 3 : 2)} options={[{ key: '2', label: '2' }, { key: '3', label: '3' }]} /></div>
    </>
    const key = year ? 'pulse-yoy' : 'pulse-period'
    return {
      monthly: <Suspense fallback={loading}><PeriodMonthlyPanel data={data} table={table} labelsKey={`${key}-monthly`} note={note} controls={controls} why={short} periods={year ? [] : [shown, ...compared].map(dates).filter(Boolean)} /></Suspense>,
      cumulative: short ? null : <Suspense fallback={loading}><PeriodCumulativePanel data={data} cumulative={cumulativeLines(data)} labelsKey={`${key}-cumulative`} note={note} /></Suspense>,
    }
  }
  const periodView = (view: { label: string; previous: string; slices: RangeSlice[]; before: RangeSlice[]; exportLabel: string; about: ReactNode; running?: string; previousWhy?: string; target: CompareTarget }) => { const rows = periodComparison(of(view.slices), of(view.before)); const yoy = lineCharts(view.target, `Releases · ${view.label} vs ${view.previous}`); return (
    <Page actions={excel ? <><button type="button" className="ghost" onClick={() => download(view)}>Download (Excel)</button>{settingsGear}</> : settingsGear ?? undefined} bar={periodBar}>{viewLine}{rangeWhy && <div id="pulse-range-why"><Notice tone="error">{rangeWhy} Still showing the last valid range.</Notice></div>}<PeriodPulse label={view.label} previous={view.previous} previousWhy={view.previousWhy} months={view.slices.map((slice) => slice.month)} days={view.slices.map((slice) => slice.days)} about={view.about} running={view.running} rows={rows} azure={azure} absenceEpicId={absenceEpicId} counted={counted} note={note} yoy={yoy} countedReleases={<PeriodCountedReleases key={kind} months={view.slices.map((slice) => slice.month)} days={view.slices.map((slice) => slice.days)} label={view.label} exportLabel={view.exportLabel} perMonth={streamsOf(view.slices)} windchill={counting} profiles={azure.connectionProfiles} counted={counted} note={note} ien={ienNote} />} ienNote={ienNote} /></Page>) }
  if (chosen) {
    const before = previousPeriod(chosen)
    const current = utcToday().slice(0, 7)
    const elapsed = chosen.months.filter((entry) => entry <= current).length
    return periodView({ label: chosen.label, previous: before.label, slices: whole(chosen.months), before: whole(before.months), exportLabel: chosen.label, target: { kind: 'calendar', period: chosen }, running: elapsed < chosen.months.length ? `${chosen.label} is still running: ${elapsed} of its ${chosen.months.length} months so far.` : undefined,
      about: <li>Per stream, the releases of every month of {chosen.label} ({chosen.months.length} months), each release once however many months it appears in; documents add up. Digital Platform counts its Completed Releases, and its Supported Releases once each.</li> })
  }
  if (kind === 'range' && period.from && period.to) {
    // QV-81: by the UTC day of each date; against the same number of days just before.
    const range = { from: period.from, to: period.to }, before = previousRange(range), days = rangeDays(range), elapsed = daysElapsed(range, utcToday())
    const label = `${formatShortDate(range.from)} – ${formatShortDate(range.to)}`
    return periodView({ label, previous: `${formatShortDate(before.from)} – ${formatShortDate(before.to)}`, slices: rangeSlices(range), before: rangeSlices(before), exportLabel: rangeFileLabel(range), target: { kind: 'range', range }, running: elapsed < days ? `${label} is still running: ${elapsed} of its ${formatInteger(days)} days so far.` : undefined,
      about: <li>Counted by the UTC day of each date: per stream, the releases whose counting date falls on a day from {formatShortDate(range.from)} to {formatShortDate(range.to)} ({formatInteger(days)} day{days === 1 ? '' : 's'}, both included), each release once however many of its months it appears in; documents add up. Every piece of evidence counts by its own date (Digital Platform: each milestone Done, of a release whose DT Date is on a day of the range in the same month; Interoperability: each document signed; Clinical Platform and Tool Validations: each QA/QE or Quality signature, and a tool's completion date; the other streams: the approval date, else Changed Date; Windchill: each document's date). Counts an Admin entered for a month are not part of a range.</li> })
  }
  if (kind === 'pi') {
    // QV-82: a PI counts its months (the month whose 15th day is inside the PI's dates), as the PI Review Meeting's
    // Releases in the PI does (PIR-243), against the PI before it by start date.
    // SM-742: a PI longer than a Date range may be (absurd iteration dates) is not counted, so the tab cannot hang.
    const countable = (span: PiSpan | undefined) => Boolean(span && spanDays(span) <= maxRangeDays)
    const tooLong = Boolean(piChosen?.span) && !countable(piChosen?.span)
    const reason = !iterations.done ? '' : !piChosen ? 'No PI is known: the PIs come from the Time Writing connection’s iterations and the fetched items.' : tooLong ? `Its dates span more than ${formatInteger(maxRangeDays)} days.` : piChosen.span ? '' : `${piChosen.why}${iterations.problem ? ` (${iterations.problem})` : ''}`
    if (!piChosen?.span || tooLong) return <Page actions={settingsGear ?? undefined} bar={periodBar}>{viewLine}{iterations.done ? <EmptyState title={`${piChosen ? piLabel(piChosen.pi) : 'PI'} cannot be counted.`} detail={`${reason} Date range still counts by day.`} /> : <p className="muted" role="status">Loading the PIs and their dates…</p>}</Page>
    const span = piChosen.span, months = piMonths(span)
    const earlier = pis.filter((entry) => entry.span && countable(entry.span) && entry.span.start < span.start).sort((a, b) => b.span!.start.localeCompare(a.span!.start))[0]
    const label = piLabel(piChosen.pi), monthsText = months.map(monthName).join(', ')
    const elapsed = months.filter((entry) => entry <= utcToday().slice(0, 7)).length
    return periodView({ label, previous: earlier ? piLabel(earlier.pi) : 'the PI before', previousWhy: earlier ? undefined : 'No earlier PI with known dates.', slices: whole(months), before: earlier ? whole(piMonths(earlier.span!)) : [], exportLabel: label, target: { kind: 'pi', pi: { pi: piChosen.pi, label, span }, pis: pis.map((entry) => ({ pi: entry.pi, label: piLabel(entry.pi), span: entry.span })) }, running: elapsed < months.length ? `${label} is still running: ${elapsed} of its ${months.length} months so far.` : undefined,
      about: <li>{label} runs from {formatShortDate(span.start)} to {formatShortDate(span.end)}. It counts the releases of its months — each month whose 15th day is inside the PI’s dates: {monthsText || 'none'} — as the PI Review Meeting’s Releases in the PI does, each release once; documents add up. Use the PI’s dates counts its exact days as a Date range instead.</li> })
  }
  // UI-33: the period bar shares the row of the page actions (⚙ last).
  return <Page actions={settingsGear ?? undefined} bar={periodBar}>
    {viewLine}
    <div className="overview-tabs" role="tablist" aria-label="Pulse Check sections">{tabLabels.map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={tab === key} className={`backlog-tab ${tab === key ? 'backlog-tab-active' : ''}`} onClick={() => setTab(key)}>{label}</button>)}</div>
    {tab === 'releases' && releases(lastStreams, last)}
    {tab === 'releases' && compare({ kind: 'calendar', period: periodContaining('month', last) })}
    {tab === 'last' && <LastMonth month={month} last={last} azure={azure} store={store} my={my} navigate={navigate} current={streams} previous={lastStreams} canPickProfile={canPickProfile} counted={counted} note={note} />}
    {tab === 'ongoing' && <Ongoing azure={azure} month={month} absenceEpicId={capacityContext(store.state).absenceEpicId} />}
    {tab === 'current' && releases(streams, month)}
    {tab === 'pack' && excluded.length > 0 && <p className="muted">The Monthly pack counts every stream: the Streams filter applies to Pulse Check's own release counts only.</p>}
    {tab === 'pack' && <MonthlyPackPanel month={last} azure={azure} store={store} git={git} pack={pack} windchill={windchill} />}
  </Page>
}

// Features and User Stories in progress now, per stream, with this month's booked hours and overdue Target Dates.
function Ongoing({ azure, month, absenceEpicId }: { azure: AzureWorkspace; month: string; absenceEpicId: number }) {
  const today = utcToday()
  const work = ongoingWork(azure.items, month, today, timeWritingMonth, absenceEpicId)
  const [stream, setStream] = useState('')
  const shown = stream ? work.items.filter((entry) => entry.stream === stream) : work.items
  return <>
    <Metrics>
      <Metric label="Features in progress" value={work.features} />
      <Metric label="User Stories in progress" value={work.stories} />
      <Metric label="People" value={work.people} hint="Assigned to in-progress items" />
      <Metric label="Past Target Date" value={work.overdue} tone={work.overdue ? 'negative' : undefined} hint="Still in progress after their Target Date" />
    </Metrics>
    <TablePanel title="Ongoing activities" info={<ul><li>Features and User Stories whose State is Active, In Progress, Committed or Doing, per stream (the Epic above them); work under the absence Epic is left out.</li><li>Booked = Completed Work in {monthName(month)} on the month's Time Writing Tasks below the item.</li><li>Past Target Date = still in progress after the Target Date.</li></ul>}
      count={`${shown.length} of ${work.items.length}`} action={<label className="inline-select">Stream<select value={stream} onChange={(event) => setStream(event.target.value)}><option value="">All streams</option>{work.streams.map((name) => <option key={name}>{name}</option>)}</select></label>}
      empty={shown.length ? undefined : 'Nothing in progress.'}>
      {shown.length > 0 && <DataTable id="pulse:ongoing" rows={shown} rowKey={(row) => row.item.key} exportName={`Ongoing activities ${month}`} columns={[
        { id: 'stream', label: 'Stream', value: (row) => row.stream },
        { id: 'item', label: 'Item', value: (row) => `#${row.item.id} ${row.item.title}`, render: ({ item, feature }) => <><a href={item.url} target="_blank" rel="noreferrer">#{item.id}</a> <strong className="inline">{item.title}</strong><small>{item.workItemType}{item.workItemType === 'User Story' && feature ? ` · ${feature.title}` : ''}</small></> },
        { id: 'type', label: 'Type', value: (row) => row.item.workItemType, defaultHidden: true },
        { id: 'state', label: 'State', value: (row) => row.item.state, render: (row) => <Pill tone="open">{row.item.state}</Pill> },
        { id: 'assigned', label: 'Assigned to', value: (row) => row.item.assignedTo, render: (row) => row.item.assignedTo || <span className="muted">Unassigned</span> },
        { id: 'iteration', label: 'Iteration', value: (row) => row.item.iterationPath.split('\\').slice(1).join(' › ') || row.item.iterationPath, render: (row) => <small className="plain">{row.item.iterationPath.split('\\').slice(1).join(' › ') || row.item.iterationPath}</small> },
        { id: 'target', label: 'Target date', value: (row) => row.item.targetDate ?? '', firstSortDesc: true, className: '', render: (row) => <span className={row.overdue ? 'negative' : ''}>{row.item.targetDate ? formatDate(row.item.targetDate) : '—'}{row.overdue && <small>past</small>}</span> },
        { id: 'booked', label: `Booked ${monthName(month)}`, align: 'right', firstSortDesc: true, value: (row) => row.booked || '', render: (row) => row.booked ? formatHours(row.booked) : '—' },
      ]} />}
    </TablePanel>
  </>
}

function LastMonth({ month, last, azure, store, my, navigate, current, previous, canPickProfile, counted, note }: { month: string; last: string; azure: AzureWorkspace; store: PageProps['store']; my: MyWork; navigate: (page: PageId) => void; current: ReleaseStream[]; previous: ReleaseStream[]; canPickProfile: boolean; counted: (name: string) => boolean; note: string }) {
  const shared = capacityContext(store.state)
  // CAP-44: an Admin can view Last month with another calculation profile (this page, this person only; not saved).
  const [viewProfile, setViewProfile] = useState('')
  const settings = canPickProfile ? withViewedProfile(shared, viewProfile) : shared
  // Same Team / Individual choice and team filter as the Dashboard (shared in this browser).
  const personScope = usePersonScope('demand-planning-overview-view-v1', 'team', my)
  const [teamFilter, setTeamFilter] = useTeamFilter()
  const { scope, individual, who } = personScope
  const teamLabel = teamFiltered(teamFilter) ? [teamFilter.region, teamFilter.roles.join(', ')].filter(Boolean).join(' · ') : 'Team'
  const items = scope ? itemsForPerson(azure.items, scope, settings) : individual ? [] : itemsForTeam(azure.items, teamFilter, settings)
  const model = capacityModel(items, last, settings)
  const releases = releaseComparison(current, previous)
  const flow = workFlow(azure.items, last, settings.absenceEpicId, undefined, (item) => scope ? isMine(item, scope) : !individual && inTeam(item.assignedTo, teamFilter, settings))
  const allGaps = timeWritingGaps(items, last)
  const gaps = scope ? { ...allGaps, storiesWithoutTask: allGaps.storiesWithoutTask.filter((story) => isMine(story, scope) || items.some((item) => item.parentId === story.id && item.workItemType === 'Task')) } : allGaps
  const lastName = monthName(last), monthLabel = monthName(month)
  return <>
    <ScopeSwitch scope={personScope} label="Last month for" note="Same choice as the Dashboard. Only this person’s Tasks and work items." />
    {!individual && <TeamFilterBar filter={teamFilter} onChange={setTeamFilter} />}
    {canPickProfile && <ProfilePicker settings={shared} value={viewProfile} onChange={setViewProfile} />}
    {individual && !scope ? <EmptyState title="Choose whose last month to show." detail="Pick a person above, or set your Azure email on the Time Writing connection to make “Me” the default." /> : <>
      <CapacityMetrics model={model} settings={settings} label={`${individual ? who : teamLabel} utilization · ${lastName}`} />
      <TablePanel title={`Releases · ${lastName} vs ${monthLabel}`} info={<><p>Releases and documents approved per Azure DevOps Server view under Release Details, in {lastName} and in the selected month {monthLabel}, with the change. A view counts when its documents carry “Release x.y.z” in their paths. Digital Platform counts from its own query: Completed Releases (DT, Design Transfer: DDT Done with its DDT Date in the month) and Supported Releases (DT, SFV = Start of Verification / Hardening, PRD = PRD Milestone and RPE = Release Planning Event, Done in the month — each release once) in place of documents. Not narrowed by Team / Individual.</p>{note && <p>{note}</p>}</>} count={`${releases.length} stream${releases.length === 1 ? '' : 's'}${releases.some((row) => !counted(row.name)) ? ` · ${releases.filter((row) => !counted(row.name)).length} not counted` : ''}`} empty={releases.length ? undefined : 'No release views fetched yet.'}>
        {releases.length > 0 && <table><thead><tr><th>Stream</th><th>Releases {lastName}</th><th>Documents {lastName}</th><th>Releases {monthLabel}</th><th>Documents {monthLabel}</th><th>Change (releases · documents)</th></tr></thead><tbody>
          {releases.map((row) => <tr key={row.name} className={counted(row.name) ? undefined : 'not-counted'}><td><strong>{streamLabel(row.name)}</strong>{!counted(row.name) && <NotCounted />}</td><td>{row.previousReleases}{row.previousSupported != null && <small>completed</small>}</td><td>{row.previousSupported != null ? <>{row.previousSupported}<small>supported</small></> : row.previousDocuments}</td><td>{row.releases}{row.supported != null && <small>completed</small>}</td><td>{row.supported != null ? <>{row.supported}<small>supported</small></> : row.documents}</td><td>{change(row.releases, row.previousReleases)} · {row.supported != null ? change(row.supported, row.previousSupported ?? 0) : change(row.documents, row.previousDocuments)}</td></tr>)}
        </tbody></table>}
      </TablePanel>
      <TablePanel title={`Work closed and opened · ${lastName}`} info={<ul><li>Features and User Stories created in {lastName} (Created Date) and closed in it (Closed Date; an item in a finished state without one counts by its last change), per stream — the Epic above them — in UTC.</li><li>Removed items and work under the absence Epic are left out.</li><li>Team counts the assignees in the team filter; Individual counts the person’s own items.</li><li>{workNote}</li></ul>}
        count={`Features +${flow.totals.Feature.created} / ✓${flow.totals.Feature.closed} · Stories +${flow.totals['User Story'].created} / ✓${flow.totals['User Story'].closed}`} empty={flow.streams.length ? undefined : `No Features or User Stories created or closed in ${lastName}.`}>
        {flow.streams.length > 0 && <table><thead><tr><th>Stream (Epic)</th><th>Features opened</th><th>Features closed</th><th>Stories opened</th><th>Stories closed</th></tr></thead><tbody>
          {flow.streams.map((stream) => <tr key={stream.key}><td>{stream.epic ? <a href={stream.epic.url} target="_blank" rel="noreferrer">#{stream.epic.id} {stream.title}</a> : stream.title}</td><td>{stream.counts.Feature.created}</td><td>{stream.counts.Feature.closed}</td><td>{stream.counts['User Story'].created}</td><td>{stream.counts['User Story'].closed}</td></tr>)}
          <tr className="matrix-total"><td>Total</td><td>{flow.totals.Feature.created}</td><td>{flow.totals.Feature.closed}</td><td>{flow.totals['User Story'].created}</td><td>{flow.totals['User Story'].closed}</td></tr>
        </tbody></table>}
        {flow.items.length > 0 && <details className="flow-items"><summary>The {flow.items.length} item{flow.items.length === 1 ? '' : 's'}</summary><ul>{flow.items.map(({ item, stream, change: kind }) => <li key={`${kind}-${item.key}`}><Pill tone={kind === 'closed' ? 'open' : 'info'}>{kind === 'closed' ? 'Closed' : 'Opened'}</Pill> <a href={item.url} target="_blank" rel="noreferrer">#{item.id} {item.title}</a> <small className="muted">{item.workItemType} · {stream}{item.assignedTo ? ` · ${item.assignedTo}` : ''}</small></li>)}</ul></details>}
      </TablePanel>
      <MonthSections items={items} month={last} settings={settings} navigate={navigate} utilizationOnly />
      <GapsPanel gaps={gaps} month={last} />
    </>}
  </>
}

// A quarter, half-year or year (QV-50), a Date range or a PI (QV-81, QV-82): each stream's releases in the period (each
// release once) against the period before, and the Features and User Stories opened and closed in it. days[i]: the days
// of months[i] in a Date range (undefined: the whole month). previousWhy: why there is no period before to compare with.
function PeriodPulse({ label, previous, previousWhy, months, days, about, running, rows, azure, absenceEpicId, counted, note, yoy, countedReleases, ienNote }: { ienNote: string; yoy?: { monthly: ReactNode; cumulative: ReactNode }; countedReleases: ReactNode; label: string; previous: string; previousWhy?: string; months: string[]; days: (DayRange | undefined)[]; about: ReactNode; running?: string; rows: ReturnType<typeof periodComparison>; azure: AzureWorkspace; absenceEpicId: number; counted: (name: string) => boolean; note: string }) {
  const monthsKey = months.join(','), daysKey = days.map((entry) => entry ? `${entry.from}/${entry.to}` : '').join(',')
  // QV-81: the days are part of the key, so a Date range never shows a month's work, nor the reverse.
  const flow = useMemo(() => periodWorkFlow(azure.items, monthsKey.split(','), absenceEpicId, undefined, daysKey.split(',').map((entry) => entry ? { from: entry.slice(0, 10), to: entry.slice(11) } : undefined)), [azure.items, monthsKey, daysKey, absenceEpicId])
  const byDay = days.some(Boolean)
  // QV-66: the streams not counted stay in the table, greyed; both periods leave them out, so the Change compares like with like.
  const countedRows = rows.filter((row) => counted(row.name))
  const total = countedRows.reduce((sum, row) => sum + row.releases, 0), totalBefore = countedRows.reduce((sum, row) => sum + row.previousReleases, 0)
  const compare = (now: number, before: number) => previousWhy ? <span className="muted">—</span> : change(now, before)
  const beforeCell = (value: number) => previousWhy ? '—' : value
  return <>
    <Metrics>
      <Metric label={`Releases · ${label}`} value={total} hint={previousWhy ?? `${previous}: ${totalBefore}`} />
      <Metric label="Change" value={previousWhy ? <span className="muted">—</span> : undefined} delta={previousWhy ? undefined : { value: total - totalBefore, against: previous, good: 'up' }} hint={previousWhy} />
      <Metric label="Features closed" value={flow.totals.Feature.closed} hint={`${flow.totals.Feature.created} opened`} />
      <Metric label="User Stories closed" value={flow.totals['User Story'].closed} hint={`${flow.totals['User Story'].created} opened`} />
    </Metrics>
    {running && <p className="muted">{running}</p>}
    <TablePanel title={`Releases · ${label} vs ${previous}`} action={rows.length > 0 && <ExportMenu name={`Releases · ${label} vs ${previous}`} table={() => ({ headers: ['Stream', `Releases ${label}`, `Releases ${previous}`, 'Change', `Documents / supported ${label}`, 'Counted', 'Releases'], rows: [...rows.map((row) => [streamLabel(row.name), row.releases, previousWhy ? null : row.previousReleases, previousWhy ? null : changeText(row.releases, row.previousReleases), row.supported ?? row.documents, counted(row.name) ? 'Yes' : 'No', row.list.join(' · ')]), ['Total', total, previousWhy ? null : totalBefore, previousWhy ? null : changeText(total, totalBefore), null, null, null]] })} />} info={<ul>{about}<li>The Windchill streams count the releases with a {byDay ? 'document dated on a day of the range' : 'date in each month'}.</li><li>{previousWhy ?? `${previous} is the period of the same length just before.`}</li><li>{ienNote}</li>{note && <li>{note} The tiles, the total and the Change leave them out in both periods.</li>}</ul>}
      empty={rows.length ? undefined : 'No release views under Release Details.'}>
      {rows.length > 0 && <table><thead><tr><th>Stream</th><th>Releases {label}</th><th>Releases {previous}</th><th>Change</th><th>Documents / supported {label}</th></tr></thead><tbody>
        {rows.map((row) => <tr key={row.name} className={counted(row.name) ? undefined : 'not-counted'}><td><strong>{streamLabel(row.name)}</strong>{!counted(row.name) && <NotCounted />}{row.list.length > 0 && <details><summary><small>{row.list.length} release{row.list.length === 1 ? '' : 's'}</small></summary><small className="plain">{row.list.join(' · ')}</small></details>}</td><td>{row.releases}</td><td>{beforeCell(row.previousReleases)}</td><td>{compare(row.releases, row.previousReleases)}</td><td>{row.supported != null ? <>{row.supported}<small>supported</small></> : row.documents}</td></tr>)}
        <tr className="matrix-total"><td>Total</td><td>{total}</td><td>{beforeCell(totalBefore)}</td><td>{compare(total, totalBefore)}</td><td /></tr>
      </tbody></table>}
    </TablePanel>
    {/* QV-112, QV-129: every period view (Year, Quarter, Half-year, PI, Date range) shows the two line charts —
        Completed releases per month and their running total (QV-110, QV-128); the Month view keeps the
        period-over-period chart (QV-101) in its Releases tab. */}
    {yoy?.monthly}
    {yoy?.cumulative}
    {countedReleases}
    <TablePanel title={`Work closed and opened · ${label}`} action={flow.streams.length > 0 && <ExportMenu name={`Work closed and opened · ${label}`} table={() => ({ headers: ['Stream (Epic)', 'Features opened', 'Features closed', 'Stories opened', 'Stories closed'], rows: [...flow.streams.map((stream) => [stream.epic ? `#${stream.epic.id} ${stream.title}` : stream.title, stream.counts.Feature.created, stream.counts.Feature.closed, stream.counts['User Story'].created, stream.counts['User Story'].closed]), ['Total', flow.totals.Feature.created, flow.totals.Feature.closed, flow.totals['User Story'].created, flow.totals['User Story'].closed]] })} />} info={`Features and User Stories created (Created Date) and closed (Closed Date) ${byDay ? 'on the days of the range (the UTC day of each date)' : 'in the months of the period'}, per stream — the Epic above them. Removed items and work under the absence Epic are left out. ${workNote}`}
      count={`Features +${flow.totals.Feature.created} / ✓${flow.totals.Feature.closed} · Stories +${flow.totals['User Story'].created} / ✓${flow.totals['User Story'].closed}`} empty={flow.streams.length ? undefined : `No Features or User Stories created or closed in ${label}.`}>
      {flow.streams.length > 0 && <table><thead><tr><th>Stream (Epic)</th><th>Features opened</th><th>Features closed</th><th>Stories opened</th><th>Stories closed</th></tr></thead><tbody>
        {flow.streams.map((stream) => <tr key={stream.key}><td>{stream.epic ? <a href={stream.epic.url} target="_blank" rel="noreferrer">#{stream.epic.id} {stream.title}</a> : stream.title}</td><td>{stream.counts.Feature.created}</td><td>{stream.counts.Feature.closed}</td><td>{stream.counts['User Story'].created}</td><td>{stream.counts['User Story'].closed}</td></tr>)}
        <tr className="matrix-total"><td>Total</td><td>{flow.totals.Feature.created}</td><td>{flow.totals.Feature.closed}</td><td>{flow.totals['User Story'].created}</td><td>{flow.totals['User Story'].closed}</td></tr>
      </tbody></table>}
    </TablePanel>
  </>
}
