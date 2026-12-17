import { useContext, useMemo, useState } from 'react'
import { BlockDialog, BlockPanel, KpiTile } from './DashboardBlocks'
import { ChartGrid } from './ChartSize'
import { ViewActions } from './ViewActions'
import { EmptyState, Metrics, Modal, Notice, Panel, Pill, SaveQueueStatus, WriteBlocked } from './ui'
import { recordJob } from '../backgroundJobs'
import { builtinDashboardId, builtinInsightsReason, builtinPages, builtinRowsText, insightTopicSuggestions, piReviewDatasets, piReviewSourcePattern, slideMarkOf, slideTopicsUsed, type BuiltinPage } from '../builtinInsights'
import type { Area } from '../access'
import type { AzureIteration } from '../azureRead'
import type { AppState } from '../domain'
import type { AzureConnectionProfileSummary } from '../azureCredentials'
import type { WindchillInput } from '../cumulativeReleases'
import { piSpanOf, spanMonths } from '../piSpan'
import { meetingPi } from '../piMeeting'
import { defaultStreamReleases } from '../releaseOverview'
import { utcToday, type DayRange } from '../businessTime'
import { blockChartId, factoryOf, parseGridBox, sizeFromOptions, sizeText, type ChartSize } from '../chartSize'
import type { Layout } from '../chartGrid'
import { withBlockBox, withBlockSize } from '../dashboardBlockLayout'
import { blankBlock, blockTypeLabel, dashId, maxBlocks, moveBlock, narrowRows, removeBlock, upsertBlock, type Dashboard, type DashboardBlock, type Dataset } from '../dashboardPages'
import { outcomeText } from '../gitSaveQueue'
import { insightKindOf as kindOf } from '../onDemand'
import { useChartSizes } from '../useChartSize'
import { useDashboardPage } from '../useDashboardPage'
import { ToolValidationsContext } from '../useToolValidations'

// PGB-39: the Insights of a built-in page (Team Capacity; PIR-225: PI Review's Summary tab) — one panel after the page's table: its KPI tiles and
// charts over the page's own rows (`dataset`, worked out by the page with its period and filters), built with the
// dashboard block editor (DSH-05) and arranged as an On-Demand Dashboard's (CHT-47: Arrange on the page — drag ⠿ to move,
// the corner to size, saved for everyone; a viewer's own size otherwise, CHT-15). Saved to Git at once in
// dashboards/builtin-<page>.json (queued, merged, GIT-17), each result in Background jobs. Builders: builtinInsightsReason.
// PIS-01: PI Review's Insights read six sources — the people rows, the Tool Validations lists and the releases already
// loaded — each Insight over one of them; the viewer's areas decide (fail closed).
export interface InsightSources { iterations: AzureIteration[] | null; state: Pick<AppState, 'azureSources' | 'releaseSource'> & Partial<Pick<AppState, 'releaseSourceSettings' | 'windchillSources'>>; profiles: AzureConnectionProfileSummary[]; windchill?: WindchillInput }
export type PanelSources = InsightSources & { sees: (area: Area) => boolean; pi: string }
export function BuiltinInsights({ page, dataset, sources }: { page: BuiltinPage; dataset: Dataset; sources?: PanelSources }) {
  const env = useContext(ToolValidationsContext)
  if (!env?.pages) return null
  return <InsightsPanel page={page} dataset={dataset} env={env.pages} sources={sources} tools={env.store} />
}

function InsightsPanel({ page, dataset, env, sources, tools }: { page: BuiltinPage; dataset: Dataset; env: NonNullable<NonNullable<React.ContextType<typeof ToolValidationsContext>>['pages']>; sources?: PanelSources; tools: NonNullable<React.ContextType<typeof ToolValidationsContext>>['store'] }) {
  const id = builtinDashboardId(page), name = builtinPages[page]
  const dash = useDashboardPage(env.git, id, page === 'pireviewsummary' ? piReviewSourcePattern : undefined)
  const dashboard = dash.dashboard
  const sizes = useChartSizes()
  const [editing, setEditing] = useState<{ block: DashboardBlock; isNew: boolean } | null>(null)
  const [removing, setRemoving] = useState<DashboardBlock | null>(null)
  const [arranging, setArranging] = useState(false)
  const reason = builtinInsightsReason(env.viewer, env.git, page) || (dash.loaded || !env.git.connected ? '' : `Reading the charts of ${name} from Git…`)
  const arrange = arranging && !reason
  const addReason = reason || (dashboard.blocks.length >= maxBlocks ? `At most ${maxBlocks} charts: remove one first.` : '')
  // PIS-01: the datasets of the six sources of PI Review's Insights (the page's own only on the other pages); each block reads its own.
  // PIS-13: every month the PI's dates touch, each counted only on the PI's own days (start and finish day, UTC).
  const iterationList = sources?.iterations, piPath = sources?.pi
  const span = useMemo(() => piPath != null ? piSpanOf(iterationList, meetingPi(piPath)).span : undefined, [iterationList, piPath])
  const months = useMemo(() => span ? spanMonths(span) : [], [span])
  const days = useMemo(() => span ? { from: span.start, to: span.end } : undefined, [span])
  const releaseLoaded = Boolean(sources && (sources.state.releaseSource || sources.state.azureSources?.length || (sources.windchill?.sources.length ?? 0) > 0))
  const datasets = useMemo(() => !sources ? [dataset] : piReviewDatasets({ sees: sources.sees, today: utcToday(), months, summary: dataset, tools: { file: tools.shown, connected: tools.connected, loaded: tools.loaded },
    releases: { loaded: releaseLoaded, input: { state: sources.state, profiles: sources.profiles, streamsOf: (month: string, range?: DayRange) => defaultStreamReleases(sources.state, sources.profiles, month, undefined, range), ...(sources.windchill ? { windchill: sources.windchill } : {}), excluded: [], ...(days ? { days } : {}) } } }),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [dataset, sources?.state, sources?.profiles, sources?.windchill, months, days, releaseLoaded, tools.shown, tools.connected, tools.loaded])
  const datasetOf = (block: DashboardBlock) => datasets.find((entry) => entry.key === block.source) ?? dataset
  const narrow = (source: Dataset, block: DashboardBlock) => source.problem ? null : narrowRows(source, block, null)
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
  const marked = (entry: DashboardBlock, actions: React.ReactNode) => { const mark = slideMarkOf(entry); return mark ? <><Pill>{mark}</Pill>{actions}</> : actions }
  const blockActions = (entry: DashboardBlock) => reason ? undefined : <ViewActions label={entry.title} items={[
    { key: 'edit', label: 'Edit…', onClick: () => setEditing({ block: entry, isNew: false }) },
    { key: 'up', label: 'Move up', disabled: dashboard.blocks.indexOf(entry) === 0, onClick: () => run(() => save(moveBlock(dashboard, entry.id, -1), 'Move chart', `${name} insights: move ${entry.title} up`)) },
    { key: 'down', label: 'Move down', disabled: dashboard.blocks.indexOf(entry) === dashboard.blocks.length - 1, onClick: () => run(() => save(moveBlock(dashboard, entry.id, 1), 'Move chart', `${name} insights: move ${entry.title} down`)) },
    { key: 'remove', label: 'Remove…', danger: true, onClick: () => setRemoving(entry) },
  ]} />
  return <>
    <Panel className="builtin-insights" eyebrow={name.toUpperCase()} title="Insights" detail={dashboard.blocks.length ? `${dashboard.blocks.length} chart${dashboard.blocks.length === 1 ? '' : 's'} over the rows of the table above, with its filters — the same for everyone.` : undefined}
      info={<>KPI tiles, charts, summary tables and narratives over {builtinRowsText[page]}. The Tool Owner and the roles allowed “Build On-Demand Dashboards” add them with ＋ Add chart… and arrange them with Arrange on the page (drag ⠿ to move, the corner to size); each change is saved to Git at once ({dash.path}). Everyone else sees them read only and may size a chart for themselves.{sources && <> Each chart reads one data source — the people rows above, the Tool Validations master or expiry list, or the releases per stream or completed releases; tick “Show as a slide in the PI Review Meeting” to make it a slide (Slide topic and Page) of the next Conduct PI Meeting.</>}</>}
      action={<span className="button-row nowrap">
        <button type="button" className="ghost" disabled={Boolean(reason) || !panels.length} title={reason || (panels.length ? 'Drag a chart by ⠿ to move it, or its corner to size it, for everyone' : 'No charts to arrange yet.')} onClick={() => setArranging(!arranging)}>{arrange ? 'Done arranging' : 'Arrange on the page'}</button>
        <button type="button" className="primary" disabled={Boolean(addReason)} title={addReason || undefined} onClick={() => setEditing({ block: blankBlock(datasets.find((entry) => !entry.problem) ?? dataset, dashId('b'), 'bar'), isNew: true })}>＋ Add chart…</button>
      </span>}>
      <WriteBlocked reason={reason} />
      {dash.error && <Notice tone="error">{name} insights: {dash.error} The charts last read are kept.</Notice>}
      {dash.dropped.length > 0 && <Notice tone="warning">{name} insights: {dash.path} — {dash.dropped.join(' ')}</Notice>}
      <SaveQueueStatus state={dash.queue} onRetry={() => void dash.retry()} />
      {arrange && <p className="muted chart-arrange-note" role="status">Arranging the charts for everyone on the 12-column grid: drag a chart by ⠿ to move it (the others make room) and its bottom-right corner to size it — or focus ⠿ or the corner and use the arrow keys, Enter to keep. Each change is saved to Git at once. <button type="button" className="text-button" onClick={() => setArranging(false)}>Done arranging</button></p>}
      {!dashboard.blocks.length && <EmptyState title="No charts yet." detail={reason ? 'The Tool Owner adds charts over this page’s rows.' : 'Add the first one with ＋ Add chart…: a bar, line, pie or Pareto chart, a KPI tile, a summary table or a narrative over the table above.'} />}
      {tiles.length > 0 && <Metrics>{tiles.map((entry) => <KpiTile key={entry.id} dataset={datasetOf(entry)} block={entry} narrowed={narrow(datasetOf(entry), entry)} />)}</Metrics>}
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
