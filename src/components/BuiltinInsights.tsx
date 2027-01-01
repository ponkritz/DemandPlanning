import { FilterBar } from './FilterBar'
import { useContext, useMemo, useState } from 'react'
import { BlockDialog, BlockPanel, KpiTile } from './DashboardBlocks'
import { ChartGrid } from './ChartSize'
import { ViewActions } from './ViewActions'
import { EmptyState, Metrics, Modal, Notice, Panel, Pill, SaveQueueStatus, WriteBlocked } from './ui'
import { recordJob } from '../backgroundJobs'
import { builtinDashboardId, builtinInsightsReason, builtinPages, builtinRowsText, insightTopicSuggestions, piReviewDatasets, piReviewSourcePattern, slideMarkOf, slideTopicsUsed, type BuiltinPage } from '../builtinInsights'
import type { Area } from '../access'
import type { AzureIteration } from '../azureRead'
import type { AppState, AzureWorkItem } from '../domain'
import type { AzureConnectionProfileSummary } from '../azureCredentials'
import type { WindchillInput } from '../cumulativeReleases'
import { piSpanOf, spanMonths } from '../piSpan'
import { meetingPi } from '../piMeeting'
import { countingReleases } from '../ienEpics'
import { utcToday, type DayRange } from '../businessTime'
import { blockChartId, factoryOf, parseGridBox, sizeFromOptions, sizeText, type ChartSize } from '../chartSize'
import type { Layout } from '../chartGrid'
import { withBlockBox, withBlockSize } from '../dashboardBlockLayout'
import { blankBlock, blockTypeLabel, dashId, maxBlocks, moveBlock, narrowRows, removeBlock, upsertBlock, type Dashboard, type DashboardBlock, type Dataset } from '../dashboardPages'
import { outcomeText } from '../gitSaveQueue'
import { insightKindOf as kindOf } from '../onDemand'
import { useChartSizes } from '../useChartSize'
import { MultiSelect } from './MultiSelect'
import { narrowPeriod, offeredMonths, offeredQuarters, periodQuarters, periodYears, type Period } from '../dashboard'
import { asInsight, narrowToDays } from '../dashboardPages'
import { isNestedPivot } from '../onDemandInsights'
import { periodApplies, summaryEntries, summaryPeriod, summarySourceOf, type SiteInput } from '../piSummarySources'
import type { LoadAction } from '../dashboardSources'
import { formatDate } from '../format'
import { useDashboardPage } from '../useDashboardPage'
import { ToolValidationsContext } from '../useToolValidations'

// PGB-39: the Insights of a built-in page (Team Capacity; PIR-225: PI Review's Summary tab) — one panel after the page's table: its KPI tiles and
// charts over the page's own rows (`dataset`, worked out by the page with its period and filters), built with the
// dashboard block editor (DSH-05) and arranged as an On-Demand Dashboard's (CHT-47: Arrange on the page — drag ⠿ to move,
// the corner to size, saved for everyone; a viewer's own size otherwise, CHT-15). Saved to Git at once in
// dashboards/builtin-<page>.json (queued, merged, GIT-17), each result in Background jobs. Builders: builtinInsightsReason.
// PIS-01: PI Review's Insights read six sources — the people rows, the Tool Validations lists and the releases already
// loaded — each Insight over one of them; the viewer's areas decide (fail closed).
export interface InsightSources { site?: SiteInput; load?: (action: LoadAction) => void; iterations: AzureIteration[] | null; state: Pick<AppState, 'azureSources' | 'releaseSource'> & Partial<Pick<AppState, 'releaseSourceSettings' | 'windchillSources'>>; profiles: AzureConnectionProfileSummary[]; windchill?: WindchillInput; items?: readonly AzureWorkItem[] }
// STR-37 (items): the fetched board's work items, so PI Review's release sources count IEN from its Pulse Check source.
// PIS-14 (InsightSources): site — every other source of My dashboard's registry for the Summary's blocks; load — the app's own load of a source not loaded yet.
export type PanelSources = InsightSources & { sees: (area: Area) => boolean; pi: string }
const loadLabel: Record<LoadAction, string> = { azure: 'Fetch from Azure DevOps', history: 'Load the historical hours', windchill: 'Open Windchill exports' }
const monthShort = (month: string, withYear: boolean) => new Intl.DateTimeFormat('en', { month: 'short', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`))
export function BuiltinInsights({ page, dataset, sources }: { page: BuiltinPage; dataset: Dataset; sources?: PanelSources }) {
  const env = useContext(ToolValidationsContext)
  if (!env?.pages) return null
  return <InsightsPanel page={page} dataset={dataset} env={env.pages} sources={sources} tools={env.store} />
}

function InsightsPanel({ page, dataset, env, sources, tools }: { page: BuiltinPage; dataset: Dataset; env: NonNullable<NonNullable<React.ContextType<typeof ToolValidationsContext>>['pages']>; sources?: PanelSources; tools: NonNullable<React.ContextType<typeof ToolValidationsContext>>['store'] }) {
  const id = builtinDashboardId(page), name = builtinPages[page]
  const dash = useDashboardPage(env.git, id, page === 'pireviewsummary' ? piReviewSourcePattern : undefined)
  // PIS-14…PIS-18: PI Review → Summary is a dashboard — blocks over every data source of the site, the PI as the period
  // (the people rows of the PI are already the PI's: never limited by the period, PIS-06).
  const summary = page === 'pireviewsummary' && Boolean(sources)
  const dashboard = dash.dashboard
  const sizes = useChartSizes()
  const [editing, setEditing] = useState<{ block: DashboardBlock; isNew: boolean } | null>(null)
  const [removing, setRemoving] = useState<DashboardBlock | null>(null)
  const [arranging, setArranging] = useState(false)
  const reason = builtinInsightsReason(env.viewer, env.git, page) || (dash.loaded || !env.git.connected ? '' : `Reading the charts of ${name} from Git…`)
  const arrange = arranging && !reason
  const addReason = reason || (dashboard.blocks.length >= maxBlocks ? `At most ${maxBlocks} charts: remove one first.` : '')
  // PIS-01: the datasets of the six sources of PI Review's Insights (the page's own only on the other pages); each block reads its own.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const span = useMemo(() => sources ? piSpanOf(sources.iterations, meetingPi(sources.pi)).span : undefined, [sources?.iterations, sources?.pi])
  // PIS-13: every month the PI's dates touch (a PI ending 11 Dec keeps December), counted on the PI's own days.
  const piMonthList = useMemo(() => span ? spanMonths(span) : [], [span])
  // PIS-15: the period — the PI's months unless the viewer chose another for this PI (this visit only, never saved).
  const [chosen, setChosen] = useState<{ pi: string; period: Period } | null>(null)
  const currentYear = Number(utcToday().slice(0, 4))
  const shown = summaryPeriod(chosen && chosen.pi === sources?.pi ? chosen.period : null, piMonthList, currentYear)
  const months = summary ? shown.months : piMonthList
  const monthsKey = months.join(',')
  // PIS-13, PIS-15: at the PI's period (and on the other pages' Insights) the release sources count the PI's days only.
  const days = useMemo((): DayRange | undefined => span && (!summary || shown.atPi) ? { from: span.start, to: span.end } : undefined, [span, summary, shown.atPi])
  const releaseLoaded = Boolean(sources && (sources.state.releaseSource || sources.state.azureSources?.length || (sources.windchill?.sources.length ?? 0) > 0))
  const sixSets = useMemo(() => !sources ? [dataset] : piReviewDatasets({ sees: sources.sees, today: utcToday(), months: monthsKey ? monthsKey.split(',') : [], summary: dataset, tools: { file: tools.shown, connected: tools.connected, loaded: tools.loaded },
    releases: { loaded: releaseLoaded, input: { ...countingReleases({ state: sources.state, profiles: sources.profiles, ...(sources.windchill ? { windchill: sources.windchill } : {}) }, sources.items), excluded: [], ...(days ? { days } : {}) } } }),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [dataset, sources?.state, sources?.profiles, sources?.windchill, sources?.items, monthsKey, days, releaseLoaded, tools.shown, tools.connected, tools.loaded])
  // PIS-14: the registry's other sources — rows only for those a block reads (all while the editor is open), as My dashboard.
  const usedKey = editing ? '*' : [...new Set(dashboard.blocks.map((block) => block.source))].sort().join(',')
  const site = summary ? sources?.site : undefined
  const entries = useMemo(() => site ? summaryEntries(site, monthsKey ? monthsKey.split(',') : [], utcToday(), (key) => usedKey === '*' || usedKey.split(',').includes(key), days) : [], [site, monthsKey, usedKey, days])
  const datasets = useMemo(() => [...sixSets, ...entries.map((entry) => entry.dataset)], [sixSets, entries])
  const datasetOf = (block: DashboardBlock) => summary && sources ? summarySourceOf(sixSets, entries, block.source, sources.sees) : datasets.find((entry) => entry.key === block.source) ?? dataset
  // PIS-15: at the PI's period a block with a Date column counts the PI's days only (as its slide, PIS-06); another period: its months.
  const narrow = (source: Dataset, block: DashboardBlock) => source.problem ? null : !summary || !periodApplies(source.key) ? narrowRows(source, block, null) : shown.atPi ? (span ? narrowToDays(source, block, span).narrowed : narrowRows(source, block, null)) : narrowRows(source, block, months)
  const loadOf = (block: DashboardBlock) => { const found = summary ? entries.find((entry) => entry.dataset.key === block.source) ?? entries.find((entry) => entry.load && entry.dataset.key.split(':')[0] === block.source.split(':')[0]) : undefined
    return found?.load && found.load !== 'windchill' && found.dataset.problem && sources?.load ? <button type="button" className="ghost" onClick={() => sources.load!(found.load!)}>{loadLabel[found.load]}</button> : null }
  const topics = [...new Set([...insightTopicSuggestions, ...slideTopicsUsed(dashboard.blocks)])]
  async function save(next: Dashboard, label: string, message: string) {
    try {
      const saved = await dash.save(next, message)
      recordJob(`dashboard:${id}`, `${label} · ${name}`, { text: `${outcomeText(saved)} ${dash.path}` })
    } catch (failure) {
      recordJob(`dashboard:${id}`, `${label} · ${name}`, { text: failure instanceof Error ? failure.message : String(failure), failed: true })
      throw failure
    }
  }
  const run = (action: () => Promise<void>) => { void action().catch(() => undefined) }
  const sizeOf = (entry: DashboardBlock) => { const kind = kindOf(entry.type); const resolved = sizes.resolve(blockChartId(id, entry.id), factoryOf(kind), sizeFromOptions(entry.options, kind), kind); return arrange ? { ...resolved, size: resolved.base, source: 'owner' as const } : resolved }
  const saveSize = (entry: DashboardBlock, size: ChartSize) => save(upsertBlock(dashboard, withBlockSize(entry, size)), 'Size chart', `${name} insights: size of the ${blockTypeLabel(entry.type)} ${entry.title} (${sizeText(size, kindOf(entry.type))})`)
  const saveLayout = (layout: Layout, moved: string, mode: 'resize' | 'move') => {
    const entry = dashboard.blocks.find((block) => block.id === moved), box = layout[moved]
    return save({ ...dashboard, blocks: dashboard.blocks.map((block) => layout[block.id] ? withBlockBox(block, layout[block.id]) : block) }, mode === 'move' ? 'Move chart' : 'Size chart',
      `${name} insights: ${mode === 'move' ? `move the ${blockTypeLabel(entry?.type ?? 'bar')} ${entry?.title ?? moved} (column ${box.x + 1}, row ${box.y + 1})` : `size of the ${blockTypeLabel(entry?.type ?? 'bar')} ${entry?.title ?? moved} (${box.w} × ${box.h})`}`)
  }
  const tiles = dashboard.blocks.filter((entry) => entry.type === 'kpi')
  const panels = dashboard.blocks.filter((entry) => entry.type !== 'kpi')
  // PIS-02: the slide an Insight is on, visible without opening the editor (an older app version drops it, LIM-592).
  // PIS-16 (LIM-686): what a marked block looks like on its slide when it differs from the panel.
  const slideNote = (entry: DashboardBlock) => !entry.slide ? '' : isNestedPivot(asInsight(entry)) ? 'On the slide: by its first field' : entry.type === 'list' ? 'On the slide: its first 50 rows' : entry.type === 'heatmap' || entry.type === 'waterfall' || entry.type === 'bullet' ? 'On the slide: its figures table' : ['bar', 'line', 'area', 'histogram', 'pie', 'pareto'].includes(entry.type) ? 'In the .pptx: its figures table' : ''
  const marked = (entry: DashboardBlock, actions: React.ReactNode) => { const mark = slideMarkOf(entry), load = loadOf(entry), note = slideNote(entry); return mark || load ? <>{load}{mark && <Pill>{mark}</Pill>}{note && <small className="muted">{note}</small>}{actions}</> : actions }
  const thing = summary ? 'block' : 'chart'
  const several = periodYears(shown.period, currentYear).length > 1
  const years = [...new Set([currentYear - 3, currentYear - 2, currentYear - 1, currentYear, currentYear + 1, ...shown.period.years])].sort((a, b) => a - b)
  const setPeriod = (next: Period) => setChosen({ pi: sources?.pi ?? '', period: narrowPeriod(next, currentYear) })
  const periodText = shown.atPi ? (span ? `${meetingPi(sources?.pi ?? '')}, ${formatDate(span.start)} – ${formatDate(span.end)} — the period of the slides` : `${meetingPi(sources?.pi ?? '')} has no dates: the blocks are not limited by a period`) : `${months.map((month) => monthShort(month, true)).join(', ')} — for you, in this visit; the slides keep ${meetingPi(sources?.pi ?? '')}`
  const blockActions = (entry: DashboardBlock) => reason ? undefined : <ViewActions label={entry.title} items={[
    { key: 'edit', label: 'Edit…', onClick: () => setEditing({ block: entry, isNew: false }) },
    { key: 'up', label: 'Move up', disabled: dashboard.blocks.indexOf(entry) === 0, onClick: () => run(() => save(moveBlock(dashboard, entry.id, -1), 'Move chart', `${name} insights: move ${entry.title} up`)) },
    { key: 'down', label: 'Move down', disabled: dashboard.blocks.indexOf(entry) === dashboard.blocks.length - 1, onClick: () => run(() => save(moveBlock(dashboard, entry.id, 1), 'Move chart', `${name} insights: move ${entry.title} down`)) },
    { key: 'remove', label: 'Remove…', danger: true, onClick: () => setRemoving(entry) },
  ]} />
  return <>
    <Panel className="builtin-insights" eyebrow={name.toUpperCase()} title={summary ? 'Summary dashboard' : 'Insights'} detail={dashboard.blocks.length ? summary ? `${dashboard.blocks.length} block${dashboard.blocks.length === 1 ? '' : 's'} over the data sources of the app — the same for everyone.` : `${dashboard.blocks.length} chart${dashboard.blocks.length === 1 ? '' : 's'} over the rows of the table above, with its filters — the same for everyone.` : undefined}
      info={summary ? <>KPI tiles, charts, pivot tables and narratives over any data source of the app you may see — the people rows above, the Tool Validations lists, the releases, Pulse Check’s Counted releases, your On-Demand table pages, the Time Writing hours, Azure DevOps work, capacity, the KPI tracker, the historical hours, Windchill exports and the app’s Azure DevOps queries — as on My dashboard (a personal My view is not offered: this dashboard is shared). The period is the PI’s (its first to last day for a block with a Date column); change it with Year, Quarter and Month for yourself — the slides always use the PI. The Tool Owner and the roles allowed “Build On-Demand Dashboards” add blocks with ＋ Add block… and arrange them with Arrange on the page; each change is saved to Git at once ({dash.path}). Everyone else sees them read only. Tick “Show as a slide in the PI Review Meeting” to make a block a slide (Slide topic and Page) of the next Conduct PI Meeting; the slide is worked out with the rights of the person who builds the meeting. In the .pptx a chart is its figures table (the chart is drawn in the HTML deck) and a nested pivot table is shown by its first field.</> : <>KPI tiles, charts, summary tables and narratives over {builtinRowsText[page]}. The Tool Owner and the roles allowed “Build On-Demand Dashboards” add them with ＋ Add chart… and arrange them with Arrange on the page (drag ⠿ to move, the corner to size); each change is saved to Git at once ({dash.path}). Everyone else sees them read only and may size a chart for themselves.{sources && !summary && <> Each chart reads one data source — the people rows above, the Tool Validations master or expiry list, or the releases per stream or completed releases; tick “Show as a slide in the PI Review Meeting” to make it a slide (Slide topic and Page) of the next Conduct PI Meeting.</>}</>}
      action={<span className="button-row nowrap">
        <button type="button" className="ghost" disabled={Boolean(reason) || !panels.length} title={reason || (panels.length ? `Drag a ${thing} by ⠿ to move it, or its corner to size it, for everyone` : `No ${thing}s to arrange yet.`)} onClick={() => setArranging(!arranging)}>{arrange ? 'Done arranging' : 'Arrange on the page'}</button>
        <button type="button" className="primary" disabled={Boolean(addReason)} title={addReason || undefined} onClick={() => setEditing({ block: blankBlock(datasets.find((entry) => !entry.problem) ?? dataset, dashId('b'), 'bar'), isNew: true })}>{summary ? '＋ Add block…' : '＋ Add chart…'}</button>
      </span>}>
      <WriteBlocked reason={reason} />
      {dash.error && <Notice tone="error">{name} insights: {dash.error} The charts last read are kept.</Notice>}
      {dash.dropped.length > 0 && <Notice tone="warning">{name} insights: {dash.path} — {dash.dropped.join(' ')}</Notice>}
      <SaveQueueStatus state={dash.queue} onRetry={() => void dash.retry()} />
      {arrange && <p className="muted chart-arrange-note" role="status">Arranging for everyone: drag ⠿ to move, the corner to size, or use the arrow keys and Enter. Each change is saved to Git at once. <button type="button" className="text-button" onClick={() => setArranging(false)}>Done arranging</button></p>}
      {summary && dashboard.blocks.length > 0 && <div className="ins-bar"><FilterBar id={`page:insights:${dashboard.id}`} className="dash-filters compact-filters" label="Period of the blocks">
        <MultiSelect label="Year" options={years.map((year) => [String(year), String(year)])} value={shown.period.years.map(String)} onChange={(value) => setPeriod({ ...shown.period, years: value.map(Number) })} />
        <MultiSelect label="Quarter" options={offeredQuarters(periodYears(shown.period, currentYear)).map((quarter) => [quarter, several ? `Q${quarter.slice(6)} ${quarter.slice(0, 4)}` : `Q${quarter.slice(6)}`])} value={shown.period.quarters} onChange={(value) => setPeriod({ ...shown.period, quarters: value })} />
        <MultiSelect label="Month" options={offeredMonths(periodQuarters(shown.period, currentYear)).map((month) => [month, monthShort(month, several)])} value={shown.period.months} onChange={(value) => setPeriod({ ...shown.period, months: value })} />
        <button type="button" className="ghost" disabled={shown.atPi} onClick={() => setChosen(null)}>Reset filters</button>
      </FilterBar><p className="muted dsh-scope" role="status">Period: {periodText}.</p></div>}
      {!dashboard.blocks.length && !dash.loaded && env.git.connected ? <p className="muted" role="status">Reading the {summary ? 'blocks' : 'charts'} from Git…</p> : !dashboard.blocks.length && <EmptyState title={summary ? 'No blocks yet.' : 'No charts yet.'} detail={summary ? reason ? 'The Tool Owner adds blocks over the data sources of the app.' : 'Add the first one with ＋ Add block…: a KPI tile, a bar, line, pie or Pareto chart, a pivot table or a narrative over any data source of the app.' : reason ? 'The Tool Owner adds charts over this page’s rows.' : 'Add the first one with ＋ Add chart…: a bar, line, pie or Pareto chart, a KPI tile, a summary table or a narrative over the table above.'} />}
      {tiles.length > 0 && <Metrics>{tiles.map((entry) => <KpiTile key={entry.id} dataset={datasetOf(entry)} block={entry} narrowed={narrow(datasetOf(entry), entry)} />)}</Metrics>}
      {tiles.some((entry) => loadOf(entry)) && <p className="button-row">{[...new Map(tiles.flatMap((entry) => { const button = loadOf(entry); return button ? [[entry.source.split(':')[0], button] as const] : [] })).entries()].map(([key, button]) => <span key={key}>{button}</span>)}</p>}
      {tiles.some((entry) => entry.slide) && <p className="muted" role="note">{tiles.filter((entry) => entry.slide).map((entry) => `${entry.title} — ${slideMarkOf(entry)}`).join(' · ')}</p>}
      {panels.length > 0 && <ChartGrid className="od-insights dsh-panels" arranging={arrange} canMove={!reason}
        entries={panels.map((entry) => ({ id: entry.id, kind: kindOf(entry.type), size: sizeOf(entry).size, box: parseGridBox(entry.options?.grid, kindOf(entry.type)) }))} titleOf={(block) => dashboard.blocks.find((entry) => entry.id === block)?.title ?? block}
        onResize={(block, next) => { const entry = dashboard.blocks.find((candidate) => candidate.id === block); if (entry) sizes.setOwn(blockChartId(id, block), next, sizeOf(entry).base, kindOf(entry.type)) }}
        onLayout={(layout, _changed, block, mode) => run(() => saveLayout(layout, block, mode))}>
        {panels.map((entry) => { const { size, source, base } = sizeOf(entry); const chart = blockChartId(id, entry.id)
          return <BlockPanel key={entry.id} id={entry.id} dataset={datasetOf(entry)} block={entry} narrowed={narrow(datasetOf(entry), entry)} colors={dashboard.colors} size={size} source={source} arranging={arrange}
            onResize={(next) => arrange ? run(() => saveSize(entry, next)) : sizes.setOwn(chart, next, base, kindOf(entry.type))} onReset={arrange ? undefined : () => sizes.setOwn(chart, undefined)}
            action={marked(entry, blockActions(entry)) || undefined} /> })}
      </ChartGrid>}
    </Panel>
    {editing && <BlockDialog datasets={datasets} {...(sources ? { slide: { topics } } : {})} dashboard={dashboard} block={editing.block} isNew={editing.isNew} preview={narrow} saveNote={`Saved to Git for everyone at once (${dash.path}).`} onCancel={() => setEditing(null)}
      onSave={async (entry, colors) => { const next = upsertBlock(dashboard, entry); if (colors) next.colors = colors; else delete next.colors; await save(next, editing.isNew ? 'Add chart' : 'Edit chart', `${name} insights: ${editing.isNew ? 'add' : 'change'} the ${blockTypeLabel(entry.type)} ${entry.title}`); setEditing(null) }} />}
    {removing && <RemoveChartDialog name={name} block={removing} onCancel={() => setRemoving(null)} onRemove={async () => { await save(removeBlock(dashboard, removing.id), 'Remove chart', `${name} insights: remove the ${blockTypeLabel(removing.type)} ${removing.title}`); setRemoving(null) }} />}
  </>
}

function RemoveChartDialog({ name, block, onCancel, onRemove }: { name: string; block: DashboardBlock; onCancel: () => void; onRemove: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return <Modal eyebrow={`${name.toUpperCase()} · INSIGHTS`} title="Remove the chart" form={false} onClose={() => { if (!busy) onCancel() }}>
    <form onSubmit={(event) => { event.preventDefault(); setBusy(true); setError(''); void onRemove().catch((failure: unknown) => { setBusy(false); setError(failure instanceof Error ? failure.message : String(failure)) }) }}>
      <p>Remove <strong>{block.title}</strong> ({blockTypeLabel(block.type)}) from {name} for everyone? The page’s data is not changed. It is saved to Git at once; the history stays in GitHub.</p>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions"><button type="button" className="ghost" disabled={busy} onClick={onCancel}>Cancel</button><button className="danger-button" disabled={busy}>{busy ? 'Removing…' : 'Remove chart'}</button></div>
    </form>
  </Modal>
}
