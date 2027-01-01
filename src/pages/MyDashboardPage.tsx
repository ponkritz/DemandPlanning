import { DefaultForEveryone } from '../components/PersonalLayout'
import { usePageCommand } from '../pageCommands'
import { FilterBar } from '../components/FilterBar'
import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import type { WindchillWorkspace } from '../useWindchill'
import { capacityContext, itemsForPerson, problemBreakdown, type CapacitySettings } from '../capacity'
import { monthRange, narrowPeriod, offeredMonths, offeredQuarters, periodMonths, periodOf, periodQuarters, periodYears, personMonths, streamTotals, totals, type Period } from '../dashboard'
import { isMine, isPending, myNames, stateChecks } from '../myWork'
import { formatDate, formatHours, monthName } from '../format'
import { utcToday } from '../businessTime'
import { MyHoursTable } from './MyHoursTable'
import { CompletedWorkPanel, useWorkPeriod } from './CompletedWorkPanel'
import { myTabWorkKey, newWorkPeriod, parseWorkPeriod, workMonths, type WorkPeriod } from '../completedWork'
import { azureWorkSource } from '../dashboardSources'
import { EmptyState, Metric, Metrics, Modal, Notice, Page, Pill, RequiredLegend, RequiredMark, TablePanel } from '../components/ui'
import { SectionTabs } from '../components/SectionTabs'
import { maxPageTabName } from '../pageTabs'
import type { AzureWorkspace } from '../useAzureWorkspace'
import type { MyWork } from '../useMyWork'
import type { Page as PageId } from './registry'
import type { PageProps } from './types'
import type { PersonalViewsStore } from '../usePersonalViews'
import type { Area } from '../access'
import type { GitStorage } from '../useGitStorage'
import type { OnDemandStore } from '../useOnDemand'
import type { HistoryStore } from '../useHistory'
import { BlockDialog, BlockPanel, KpiTile } from '../components/DashboardBlocks'
import { ChartGrid, GridCell, SizeFields } from '../components/ChartSize'
import { MultiSelect } from '../components/MultiSelect'
import { ViewActions } from '../components/ViewActions'
import { factoryOf, sizeFromOptions, withSizeOptions, type GridSize } from '../chartSize'
import { blockDataset, blockTypeLabel, dashId, dataSources, narrowRows, type DashboardBlock, type Dataset } from '../dashboardPages'
import { hoursLinesCached } from '../dashboardHours'
import { countingReleases } from '../ienEpics'
import { pulseStreamsKey, readPulseStreams } from '../pulseStreams'
import { entryOf, removedSourceOf, sourceEntries, type LoadAction, type SourceInput } from '../dashboardSources'
import { useToolValidationsEnv } from '../useToolValidations'
import { addMyTabReason, moveBlock, moveMyTab, myOpenTabKey, myTabKey, myTabNameProblem, myTabOut, myTabsKey, myTabsOut, openTabOf, overviewLabel, overviewTab, parseMyTab, parseMyTabs, removeMyTab, renameMyTab, withMyTab, type MyTab } from '../myDashboard'
import { arrangeMyItems, isSection, limitToMe, maxMyBlocks, myBlankBlock, myDashboardKey, myDashboardOut, myDashboardPage, myDashboardViewKey, mySections, parseMyDashboard, sectionKindSize, withBlock, withoutBlock, type MyDashboard } from '../myDashboard'
import { cleanOptions, insightKindOf as kindOf, chartPage } from '../onDemand'
import { runInBackground } from '../backgroundJobs'
import { adhocFigures, adhocHoursText, adhocShareText } from '../adhocFigures'
import { usePageSettingsGear, useSettingGear } from '../usePageSettingsGear'
// STR-37: no Windchill exports loaded yet (one object, so ienCounting's cache holds).
const noWindchill = { views: [], sources: [] }

// What My dashboard's blocks read (MYD-15): the data the app has loaded, the viewer's areas and the loads they may start.
export interface MyDashboardSources {
  sees: (area: Area) => boolean
  // CON-89: View as — read only, the default My dashboard of the viewed role (never the viewed person's own layout).
  viewingAs: boolean
  git: GitStorage
  onDemand: OnDemandStore
  isDashboard: (id: string) => boolean
  history: HistoryStore
  settings: CapacitySettings
  items: AzureWorkspace['items']
}

const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const emptyPeriod = (): Period => ({ years: [], quarters: [], months: [] })

// My dashboard (MYD-01…MYD-04, MYD-14…MYD-24): every user's start page — their own hours against their capacity, their
// open work and their streams and releases, for the header month, as its default blocks; each person adds, removes,
// moves and resizes blocks of their own over every data source of the registry, kept with their personal views. Each
// count opens the page with the detail.
export function MyDashboardPage({ month, azure, store, my, navigate, views, canSetDefault = false, windchill, sources }: { month: string; azure: AzureWorkspace; store: PageProps['store']; my: MyWork; navigate: (page: PageId) => void; views: PersonalViewsStore; canSetDefault?: boolean; windchill?: Pick<WindchillWorkspace, 'views' | 'sources'>; sources?: MyDashboardSources }) {
  // SET-32: ⚙ Settings for this page (page actions, last), for the people who may change one of its settings.
  const settingsGear = usePageSettingsGear()
  // SET-46: the item ⚙ of a tile / panel whose figure a shared setting drives (null without the right, SET-53).
  const gear = useSettingGear()
  const [editing, setEditing] = useState(false)
  const [blockEdit, setBlockEdit] = useState<{ block: DashboardBlock; isNew: boolean } | null>(null)
  const [removing, setRemoving] = useState<DashboardBlock | null>(null)
  const [status, setStatus] = useState('')
  const [loadNote, setLoadNote] = useState('')
  const readOnly = Boolean(sources?.viewingAs)
  const sees = sources?.sees ?? (() => false)
  const currentYear = Number(utcToday().slice(0, 4))
  // MYD-23: the person's own entries only; View as reads none of them (the default layout of the viewed role).
  const parsed = useMemo(() => parseMyDashboard(readOnly ? undefined : views.ownFilter(myDashboardKey)), [readOnly, views])
  const mine = parsed.dashboard
  const layout = readOnly ? views.defaultSections(myDashboardPage) : views.sections(myDashboardPage)
  const period = readOnly ? emptyPeriod() : periodOf(views.ownFilter(myDashboardViewKey), emptyPeriod())
  const arranged = arrangeMyItems(mine, layout)
  // MYD-41…MYD-44: the person's own tabs after Overview (their own entries only; none in View as), the one last opened.
  const tabs = readOnly ? [] : parseMyTabs(views.ownFilter(myTabsKey))
  const openTab = readOnly ? overviewTab : openTabOf(views.ownFilter(myOpenTabKey), tabs)
  const onOverview = openTab === overviewTab
  const tabRead = useMemo(() => onOverview ? null : parseMyTab(views.ownFilter(myTabKey(openTab))), [onOverview, openTab, views])
  // The blocks being shown and changed: Overview's (My dashboard's own) or the open tab's.
  const current = tabRead?.dashboard ?? mine
  const shownBlocks = onOverview ? mine.blocks.filter((block) => arranged.shown.includes(block.id)) : current.blocks
  // MYD-65: a tab with Completed work has one period (a year, a PI or a date range) for it and for the tab's blocks.
  const work = useMemo(() => onOverview ? null : parseWorkPeriod(views.ownFilter(myTabWorkKey(openTab)), currentYear), [onOverview, openTab, views, currentYear])
  const setWork = (next: WorkPeriod) => views.setFilter(myTabWorkKey(openTab), next)
  const workPeriod = useWorkPeriod(work, setWork, azure, currentYear)
  const months = work ? workMonths(work, workPeriod.span) : periodMonths(period, currentYear)
  const monthsKey = months.join(',')
  const [tabEdit, setTabEdit] = useState<{ id: string; name: string; work: boolean } | null>(null)
  const [tabError, setTabError] = useState('')
  const [removingTab, setRemovingTab] = useState<MyTab | null>(null)

  // MYD-15: the sources — rows worked out only for those a shown block (or the open editor) reads.
  const used = new Set(shownBlocks.map((block) => block.source))
  const wantAll = Boolean(blockEdit)
  const areaKey = (['overview', 'insights', 'mywork', 'board', 'release', 'ondemand'] as Area[]).filter((area) => sees(area)).join(',')
  const usedKey = wantAll ? '*' : [...used].sort().join(',')
  const onDemand = sources?.onDemand, history = sources?.history, items = sources?.items ?? azure.items
  const settings = sources?.settings
  const toolStore = useToolValidationsEnv()?.store
  // MYD-25: the person's own Pulse Check Streams filter, for the Completed releases source's Counted in Pulse Check.
  const excludedKey = (views.filter(pulseStreamsKey, readPulseStreams)?.excluded ?? []).join('\u0000')
  const entries = useMemo(() => {
    if (!sources || !settings) return []
    const visibleStored = (id: string) => { const found = onDemand!.stored(id); return found ? chartPage(found) : null }
    const input: SourceInput = {
      sees, months: monthsKey ? monthsKey.split(',') : [], today: utcToday(), me: my.me, items, settings,
      // STR-37: IEN counted from its Pulse Check source, the same count as Pulse Check (ienEpics.ts countingReleases).
      releases: { ...countingReleases({ state: store.state, profiles: azure.connectionProfiles, windchill: windchill ?? noWindchill }, items), excluded: excludedKey ? excludedKey.split('\u0000') : [] },
      history: { file: history!.file, loaded: history!.loaded, connected: sources.git.connected },
      windchill: store.state.windchillSources ?? [],
      pages: dataSources(onDemand!.pages, visibleStored, sources.isDashboard, ''),
      hours: (allowed) => allowed ? hoursLinesCached(items, monthsKey ? monthsKey.split(',') : [], utcToday(), settings) : [],
      // TVL-18: the Tool Validations master list and expiry list (the app's copy of tool-validations.json).
      ...(toolStore ? { tools: { file: toolStore.shown, connected: toolStore.connected, loaded: toolStore.loaded } } : {}),
      // MYD-26: the Azure DevOps queries the app reads (streams, Tool Validations, the person's own My views).
      connections: { profiles: azure.connectionProfiles, state: store.state, viewingAs: readOnly },
    }
    // MYD-37…MYD-40: every source limited to the viewer (resolved now, never stored in a block); a source without a
    // person field stays team-wide and says so.
    return limitToMe(sourceEntries(input, (key) => usedKey === '*' || usedKey.split(',').includes(key)), my.me, myNames(items, my.me))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [areaKey, usedKey, monthsKey, items, settings, store.state, azure.connectionProfiles, history?.file, history?.loaded, onDemand?.pages, toolStore?.shown, toolStore?.connected, toolStore?.loaded, my.me.email, my.me.name, sources?.git.connected, windchill?.views, windchill?.sources, excludedKey, readOnly])
  const sourceOf = (key: string) => entryOf(entries, key, sees)
  const narrow = (dataset: Dataset, block: DashboardBlock) => dataset.problem ? null : narrowRows(dataset, block, months)
  const datasets = entries.map((entry) => entry.dataset)
  const firstSource = datasets.find((dataset) => !dataset.problem)

  // Saving: at once in this browser, in Git with the personal views (MYD-09).
  const save = (next: MyDashboard) => { views.setFilter(myDashboardKey, myDashboardOut(next)) }
  const saveCurrent = (next: MyDashboard) => { if (onOverview) save(next); else views.setFilter(myTabKey(openTab), myTabOut(next)) }
  // A change that does not fit (too many blocks, too large) says why; nothing is changed.
  const [saveError, setSaveError] = useState('')
  const trySave = (action: () => void) => { try { action(); setSaveError(''); return true } catch (failure) { setSaveError(failure instanceof Error ? failure.message : String(failure)); return false } }
  // MYD-42: choosing a tab is remembered with the person's views (Overview: nothing kept).
  const chooseTab = (key: string) => { setEditing(false); if (key === overviewTab) views.clearFilter(myOpenTabKey); else views.setFilter(myOpenTabKey, key) }
  const openTabName = tabs.find((tab) => tab.id === openTab)?.name ?? overviewLabel
  const tabReason = readOnly ? 'View as is read only.' : addMyTabReason(tabs)
  const saveTab = (event: FormEvent) => {
    event.preventDefault()
    if (!tabEdit) return
    try {
      if (tabEdit.id) { const problem = myTabNameProblem(tabs, tabEdit.name, tabEdit.id); if (problem) throw new Error(problem); views.setFilter(myTabsKey, myTabsOut(renameMyTab(tabs, tabEdit.id, tabEdit.name))) }
      else { const id = dashId('t'); views.setFilter(myTabsKey, myTabsOut(withMyTab(tabs, { id, name: tabEdit.name }))); if (tabEdit.work) views.setFilter(myTabWorkKey(id), newWorkPeriod(currentYear)); chooseTab(id) }
      setTabEdit(null); setTabError('')
    } catch (failure) { setTabError(failure instanceof Error ? failure.message : String(failure)) }
  }
  const moveTab = (by: -1 | 1) => views.setFilter(myTabsKey, myTabsOut(moveMyTab(tabs, openTab, by)))
  const removeTab = (tab: MyTab) => { views.setFilter(myTabsKey, myTabsOut(removeMyTab(tabs, tab.id))); views.clearFilter(myTabKey(tab.id)); views.clearFilter(myTabWorkKey(tab.id)); chooseTab(overviewTab); setRemovingTab(null) }
  const setOrder = (order: string[], hidden: string[]) => views.setSections(myDashboardPage, { order, hidden })
  const move = (id: string, by: -1 | 1) => { const order = [...arranged.order], from = order.indexOf(id), to = from + by; if (from < 0 || to < 0 || to >= order.length) return; [order[from], order[to]] = [order[to], order[from]]; setOrder(order, arranged.hidden) }
  const toggle = (id: string) => setOrder(arranged.order, arranged.hidden.includes(id) ? arranged.hidden.filter((entry) => entry !== id) : [...arranged.hidden, id])
  const resize = (id: string, size: GridSize | undefined) => {
    if (isSection(id)) { const sizes = { ...mine.sizes }; if (size) sizes[id] = size; else delete sizes[id]; trySave(() => save({ ...mine, sizes })); return }
    const block = current.blocks.find((entry) => entry.id === id)
    if (!block || block.type === 'kpi') return
    const kind = kindOf(block.type)
    const rest = { ...block.options }; delete rest.size; delete rest.height; delete rest.grid
    const options = cleanOptions(block.type, block.measure, size ? withSizeOptions(block.options, size, factoryOf(kind), false, kind) : rest)
    const out: DashboardBlock = { ...block }
    if (options) out.options = options; else delete out.options
    trySave(() => saveCurrent(withBlock(current, out)))
  }
  const reset = () => { views.resetSections(myDashboardPage); views.clearFilter(myDashboardKey); views.clearFilter(myDashboardViewKey); setStatus('The default My dashboard is back: your blocks, order and sizes are removed.') }
  const setPeriod = (next: Period) => views.setFilter(myDashboardViewKey, narrowPeriod(next, currentYear))
  const load = (action: LoadAction) => {
    setLoadNote('')
    if (action === 'history') void history?.reload()
    if (action === 'windchill') navigate('windchill')
    if (action === 'azure') runInBackground('mydash:fetch', 'Fetch Azure DevOps', async () => { const result = await azure.fetchCloud(); return { text: result.skipped || `${result.ok} of ${result.targets} connection${result.targets === 1 ? '' : 's'} fetched.`, failed: Boolean(result.skipped) || result.ok < result.targets } })
  }
  const loadLabel: Record<LoadAction, string> = { azure: 'Fetch from Azure DevOps', history: 'Load the historical hours', windchill: 'Open Windchill exports' }
  const addReason = readOnly ? 'View as is read only.' : current.blocks.length >= maxMyBlocks ? `${onOverview ? 'My dashboard' : 'A tab'} holds at most ${maxMyBlocks} blocks of your own: remove one first.` : !sources ? 'No data sources here.' : ''
  const addBlock = () => { const first = firstSource ?? datasets[0]; if (first) setBlockEdit({ block: myBlankBlock(first, dashId('b'), 'bar'), isNew: true }) }
  usePageCommand('dashboardBlock', !addReason, addBlock)

  if (!my.known) return <Page><EmptyState title="Who are you in Azure DevOps?" detail="Save your token in My settings, or choose your name on My Tasks [Board]." /></Page>
  const capacity = capacityContext(store.state)
  const today = utcToday()
  const name = my.me.name ?? ''
  const sixMonths = monthRange(month, 6)
  // CAP-56: the person's rows under every name they go by (their work email's Assigned To names too).
  const names = myNames(azure.items, my.me)
  const rows = names.length ? personMonths(azure.items, sixMonths, today, capacity).filter((row) => names.includes(row.person)) : []
  const now = totals(rows.filter((row) => row.month === month))
  // MYD-02, MYD-03: nothing read is assigned to this person (another spelling, not fetched yet): a reason, not zeros.
  const unmatched = azure.items.some((item) => isMine(item, my.me)) || rows.length ? undefined : `No Azure DevOps item read here is assigned to ${name || my.me.email || 'you'}. Fetch Time Writing, or check the work email on My settings.`
  const problems = problemBreakdown(itemsForPerson(azure.items, my.me, capacity), [month], capacity)
  const checks = stateChecks(azure.items, my.me, my.absenceEpicId)
  const count = (type: string) => my.pending.filter((row) => row.item.workItemType === type).length
  const toClose = checks.filter((check) => check.kind === 'close-feature' || check.kind === 'close-story').length
  const needsStory = checks.filter((check) => check.kind === 'feature-needs-active-story').length
  const streams = streamTotals(rows.filter((row) => row.month === month)).filter((stream) => stream.plan > 0 || stream.actual > 0)
  // Releases behind my Features: my open or closed Features whose Target Date falls in the month.
  const due = azure.items.filter((item) => item.workItemType === 'Feature' && isMine(item, my.me) && item.targetDate?.slice(0, 7) === month).sort((a, b) => (a.targetDate ?? '').localeCompare(b.targetDate ?? ''))
  const label = monthName(month)
  // MYD-32: the person's ad-hoc planned and recorded hours and their share of all planned / recorded ("—" when that total is
  // 0 h, and for a month of imported Historical hours, CAP-79).
  const adhocOf = (row: ReturnType<typeof totals>) => adhocFigures({ planned: row.plan, actual: row.actual, adhocPlanned: row.adhocPlan, adhocActual: row.adhocActual, history: row.imported })
  const adhocNow = adhocOf(now)
  const open = (page: PageId, text: string) => <button type="button" className="text-button" onClick={() => navigate(page)}>{text} →</button>
  const sectionNode: Record<string, ReactNode> = {
    hours: <TablePanel title={`My hours · ${label}`} setting={<>{gear('planned')}{gear('utilization')}</>} info={<ul><li>Your row of Team Capacity per month: {label} first, then the six months before it. Live figures, not the locked ones.</li><li>Overrun = hours recorded above the estimate. Ad-hoc = the Original Estimate (planned) and Completed Work (recorded) of your Tasks created after the month's planning lock, with their share. A Task can count in both.</li><li>Overrun and Ad-hoc count all your recorded work, training and NPRA hours too. The table leaves those out, so shares can differ.</li></ul>} action={open('activities', 'Time Writing')} empty={unmatched}>
      <Metrics>
        <Metric label="Overrun" value={`${formatHours(problems.overrun.total)}h`} hint="Recorded above the estimate" />
        {/* MYD-32: the ad-hoc part of Planned and Recorded and its share, in the ad-hoc colour (replaces the ad-hoc part of "Overrun · ad-hoc"). */}
        <Metric label="Ad-hoc planned · recorded" value={<span className="adhoc-figure">{adhocNow.plannedHours == null ? '—' : `${adhocHoursText(adhocNow.plannedHours)}h`} · {adhocNow.actualHours == null ? '—' : `${adhocHoursText(adhocNow.actualHours)}h`}</span>} hint={now.imported ? 'Historical hours carry no ad-hoc mark' : `${adhocShareText(adhocNow.planShare)} of planned · ${adhocShareText(adhocNow.actualShare)} of recorded`} />
      </Metrics>
      {/* MYD-33, MYD-34: Team Capacity's columns, one row per month, from the same function and column builder. */}
      <MyHoursTable items={azure.items} month={month} settings={capacity} names={names} />
    </TablePanel>,
    work: <TablePanel title="My open work" setting={gear('openWork')} info="Your New and Active work items (work under the absence Epic left out), and the state checks of Sprint check." action={open('mywork', 'My Tasks [Board]')} empty={unmatched}>
      <Metrics>
        <Metric label="Features" value={count('Feature')} hint="open, assigned to you" />
        <Metric label="User Stories" value={count('User Story')} hint={`${count('Task')} Tasks, ${count('Bug')} Bugs`} />
        <Metric label="Ready to close" value={toClose} hint="all children closed" tone={toClose ? 'negative' : undefined} />
        <Metric label="Features without an active story" value={needsStory} tone={needsStory ? 'negative' : undefined} />
      </Metrics>
      <div className="button-row">{open('mywork', 'Open my work')}{(toClose > 0 || needsStory > 0) && open('bulk', 'Fix in Sprint check')}</div>
    </TablePanel>,
    streams: <TablePanel title={`My streams and releases · ${label}`} info="The Epics you planned or recorded hours on in the month, and your Features with a Target Date in the month." empty={streams.length || due.length ? undefined : `No hours or Features due for you in ${label}.`}>
      {streams.length > 0 && <div className="azure-table"><table><thead><tr><th>Stream (Epic)</th><th>Planned</th><th>Recorded</th></tr></thead><tbody>
        {streams.map((stream) => <tr key={stream.key}><td>{stream.title}</td><td>{formatHours(stream.plan)}h</td><td>{formatHours(stream.actual)}h</td></tr>)}
      </tbody></table></div>}
      {due.length > 0 && <div className="azure-table"><table><thead><tr><th>Feature due in {label}</th><th>State</th><th>Target date</th></tr></thead><tbody>
        {due.map((item) => <tr key={item.key}><td><a href={item.url} target="_blank" rel="noreferrer">#{item.id}</a> {item.title}</td><td><Pill tone={isPending(item) ? 'open' : 'neutral'}>{item.state}</Pill></td><td>{item.targetDate ? formatDate(item.targetDate) : '—'}</td></tr>)}
      </tbody></table></div>}
    </TablePanel>,
  }

  const labelOf = (id: string) => mySections.find((section) => section.id === id)?.label ?? current.blocks.find((block) => block.id === id)?.title ?? id
  const blockSize = (block: DashboardBlock) => { const kind = kindOf(block.type), own = sizeFromOptions(block.options, kind); const factory = factoryOf(kind); return { size: { w: own?.w ?? factory.w, h: own?.h ?? factory.h }, own: Boolean(own) } }
  const sectionSize = (id: string) => mine.sizes[id] ?? sectionKindSize
  const tiles = onOverview ? arranged.shown.flatMap((id) => { const block = mine.blocks.find((entry) => entry.id === id); return block?.type === 'kpi' ? [block] : [] }) : current.blocks.filter((block) => block.type === 'kpi')
  const panels = onOverview ? arranged.shown.filter((id) => isSection(id) || mine.blocks.some((block) => block.id === id && block.type !== 'kpi')) : current.blocks.filter((block) => block.type !== 'kpi').map((block) => block.id)
  const at = (id: string) => current.blocks.findIndex((block) => block.id === id)
  const moveItem = (id: string, by: -1 | 1) => { if (onOverview) move(id, by); else trySave(() => saveCurrent(moveBlock(current, id, by))) }
  const blockMenu = (block: DashboardBlock) => readOnly ? undefined : <ViewActions label={block.title} items={[
    { key: 'up', label: 'Move up', disabled: onOverview ? arranged.order.indexOf(block.id) === 0 : at(block.id) === 0, onClick: () => moveItem(block.id, -1) },
    { key: 'down', label: 'Move down', disabled: onOverview ? arranged.order.indexOf(block.id) === arranged.order.length - 1 : at(block.id) === current.blocks.length - 1, onClick: () => moveItem(block.id, 1) },
    { key: 'edit', label: 'Edit…', onClick: () => setBlockEdit({ block, isNew: false }) },
    { key: 'remove', label: 'Remove…', danger: true, onClick: () => setRemoving(block) },
  ]} />
  const loadButton = (key: string) => { const entry = sourceOf(key); return entry.load && !readOnly ? <button type="button" className="ghost" onClick={() => load(entry.load!)}>{loadLabel[entry.load]}</button> : null }
  // MYD-30: a block whose data source was removed from the app offers Remove block… at once (not in View as).
  const removedButton = (block: DashboardBlock) => removedSourceOf(block.source) && !readOnly ? <button type="button" className="ghost" onClick={() => setRemoving(block)}>Remove block…</button> : null
  const several = periodYears(period, currentYear).length > 1
  const years = [...new Set([currentYear - 3, currentYear - 2, currentYear - 1, currentYear, ...period.years])].sort((a, b) => a - b)
  const filtered = JSON.stringify(period) !== JSON.stringify(emptyPeriod())

  // MYD-41: the tab row (SectionTabs, UI-STANDARDS §7) once the person has a tab of their own; only the open tab is drawn.
  // The choice is kept with the person's views (chooseTab), so SectionTabs remembers nothing itself (`page` unused then).
  const tabbed = (node: ReactNode) => tabs.length ? <SectionTabs page="my" remember={false} label="Tabs of My dashboard" chosen={openTab} onChoose={chooseTab}
    sections={[{ key: overviewTab, label: overviewLabel, node: onOverview ? node : null }, ...tabs.map((tab) => ({ key: tab.id, label: tab.name, node: tab.id === openTab ? node : null }))]} /> : node

  // UI-STANDARDS §1: who and which month as the intro, ＋ Add block… and Customize as the page actions.
  return <Page intro={`${name || my.me.email} · ${label}${arranged.hidden.length ? ` · ${arranged.hidden.length} hidden` : ''}`} actions={readOnly ? settingsGear ?? undefined : <>
    <button type="button" className="primary" disabled={Boolean(addReason)} title={addReason || undefined} onClick={addBlock}>＋ Add block…</button>
    <button type="button" className="ghost" disabled={Boolean(tabReason)} title={tabReason || undefined} onClick={() => { setTabError(''); setTabEdit({ id: '', name: '', work: false }) }}>＋ Add tab…</button>
    {onOverview ? <button type="button" className="ghost" aria-expanded={editing} onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Customize'}</button>
      : <ViewActions label={`Tab ${openTabName}`} items={[
        { key: 'rename', label: 'Rename tab…', onClick: () => { setTabError(''); setTabEdit({ id: openTab, name: openTabName, work: false }) } },
        { key: 'work', label: work ? 'Hide Completed work' : 'Show Completed work', onClick: () => { if (work) views.clearFilter(myTabWorkKey(openTab)); else setWork(newWorkPeriod(currentYear)) } },
        { key: 'left', label: 'Move tab left', disabled: tabs[0]?.id === openTab, onClick: () => moveTab(-1) },
        { key: 'right', label: 'Move tab right', disabled: tabs[tabs.length - 1]?.id === openTab, onClick: () => moveTab(1) },
        { key: 'remove', label: 'Remove tab…', danger: true, onClick: () => setRemovingTab(tabs.find((tab) => tab.id === openTab) ?? null) },
      ]} />}
    {settingsGear}
  </>}>
    {readOnly && <Notice tone="info">View as shows the default My dashboard of the viewed role. A person’s own blocks and layout are private: nobody else sees them.</Notice>}
    {parsed.dropped.length > 0 && <Notice tone="warning">{parsed.dropped.join(' ')}</Notice>}
    {loadNote && <Notice tone="warning">{loadNote}</Notice>}
    {editing && !readOnly && onOverview && <div className="layout-editor my-dash-editor" role="group" aria-label="Blocks of My dashboard">
      <ol>{arranged.order.map((id, index) => { const block = mine.blocks.find((entry) => entry.id === id); const text = labelOf(id); return <li key={id}>
        <label className="checkbox-label"><input type="checkbox" checked={!arranged.hidden.includes(id)} onChange={() => toggle(id)} />{text}</label>
        <small className="muted">{block ? `${blockTypeLabel(block.type)} · ${sourceOf(block.source).dataset.name}` : 'Built-in section'}</small>
        {block?.type !== 'kpi' && <SizeFields label={text} kind={block ? kindOf(block.type) : 'table'} size={block ? blockSize(block).size : sectionSize(id)} heightReason={!block || block.type === 'table' || block.type === 'narrative' || block.type === 'list' ? 'Takes the height of its content.' : ''} onChange={(size) => resize(id, size)} />}
        <span className="button-row nowrap">
          <button type="button" className="ghost" aria-label={`Move ${text} up`} disabled={index === 0} onClick={() => move(id, -1)}>↑</button>
          <button type="button" className="ghost" aria-label={`Move ${text} down`} disabled={index === arranged.order.length - 1} onClick={() => move(id, 1)}>↓</button>
          {block && <button type="button" className="ghost" aria-label={`Edit ${text}`} onClick={() => setBlockEdit({ block, isNew: false })}>Edit…</button>}
          {block && <button type="button" className="text-button danger-text" aria-label={`Remove ${text}`} onClick={() => setRemoving(block)}>Remove…</button>}
        </span>
      </li> })}</ol>
      <div className="button-row">
        <button type="button" className="ghost" onClick={reset}>Reset to the default My dashboard</button>
        {canSetDefault && <DefaultForEveryone what="the order and the hidden sections of My dashboard (not your own blocks)" onSave={() => { setStatus('Saving…'); views.saveAsDefault().then((saved) => setStatus(saved.merged ? 'Saved as the default for everyone — merged with a change by someone else.' : 'The order of the sections saved as the default for everyone (your own blocks stay yours).'), (failure: unknown) => setStatus(`Not saved: ${failure instanceof Error ? failure.message : String(failure)}`)) }} />}
      </div>
      <small className="muted">Only you see your blocks and layout. {views.inGit ? 'Kept with your personal views in Git, on every computer.' : 'Kept in this browser (connect Git storage and read your work email from your token in My settings to keep it everywhere).'} {mine.blocks.length} of {maxMyBlocks} blocks of your own.</small>
    </div>}
    {saveError && <Notice tone="error">Not saved: {saveError}</Notice>}
    {status && <Notice tone={status.startsWith('Not saved') ? 'warning' : 'info'}>{status}</Notice>}
    {views.note && <Notice tone="warning">{views.note}</Notice>}
    {tabbed(<>
    {/* MYD-24: the period of the blocks (Year / Quarter / Month as On-Demand Dashboards); the sections keep the header month. */}
    {work && <CompletedWorkPanel items={items} me={my.me} work={work} period={workPeriod} problem={sourceOf(azureWorkSource).dataset.problem} ownOnly={!sees('board')} action={loadButton(azureWorkSource)} name={openTabName} />}
    {shownBlocks.length > 0 && !work && <div className="ins-bar"><FilterBar id="page:my-dashboard" className="dash-filters compact-filters" label="Period of your blocks">
      <MultiSelect label="Year" emptyLabel={String(currentYear)} options={years.map((year) => [String(year), String(year)])} value={period.years.map(String)} onChange={(value) => setPeriod({ ...period, years: value.map(Number) })} />
      <MultiSelect label="Quarter" options={offeredQuarters(periodYears(period, currentYear)).map((quarter) => [quarter, several ? `Q${quarter.slice(6)} ${quarter.slice(0, 4)}` : `Q${quarter.slice(6)}`])} value={period.quarters} onChange={(value) => setPeriod({ ...period, quarters: value })} />
      <MultiSelect label="Month" options={offeredMonths(periodQuarters(period, currentYear)).map((entry) => [entry, several ? `${monthNames[Number(entry.slice(5)) - 1]} ${entry.slice(0, 4)}` : monthNames[Number(entry.slice(5)) - 1]])} value={period.months} onChange={(value) => setPeriod({ ...period, months: value })} />
      <button type="button" className="text-button" disabled={!filtered || readOnly} onClick={() => views.clearFilter(myDashboardViewKey)}>Reset filters</button>
    </FilterBar><p className="muted dsh-scope" role="status">Your blocks: {months.length === periodYears(period, currentYear).length * 12 ? `${periodYears(period, currentYear).join(', ')} (whole ${several ? 'years' : 'year'})` : months.map((entry) => `${monthNames[Number(entry.slice(5)) - 1]} ${entry.slice(0, 4)}`).join(', ')}. The built-in sections show {label}.</p></div>}
    {tiles.length > 0 && <Metrics>{tiles.map((block) => { const dataset = blockDataset(sourceOf(block.source).dataset, block); return <div key={block.id} className="my-dash-tile" data-block={block.id}><KpiTile dataset={dataset} block={block} narrowed={narrow(dataset, block)} />{loadButton(block.source)}{removedButton(block)}</div> })}</Metrics>}
    {panels.length > 0 && <ChartGrid className="od-insights my-dash-grid" entries={panels.map((id) => { const block = current.blocks.find((entry) => entry.id === id); return block ? { id, kind: kindOf(block.type), size: blockSize(block).size } : { id, kind: 'table' as const, size: sectionSize(id) } })} titleOf={labelOf}
      onResize={(id, size) => { if (!readOnly) resize(id, size) }}>
      {panels.map((id) => {
        const block = current.blocks.find((entry) => entry.id === id)
        if (!block) return <GridCell key={id} id={id} kind="table" title={labelOf(id)} size={sectionSize(id)} source={mine.sizes[id] ? 'viewer' : 'factory'} onResize={readOnly ? undefined : (size) => resize(id, size)} onReset={readOnly ? undefined : () => resize(id, undefined)}>
          {(cell) => <div className={`layout-section ${cell.className}`} style={{ ...cell.style, minWidth: 0 }} data-section={id}>{sectionNode[id]}{cell.footer}</div>}
        </GridCell>
        const dataset = blockDataset(sourceOf(block.source).dataset, block), sized = blockSize(block)
        const extra = loadButton(block.source) ?? removedButton(block)
        return <BlockPanel key={id} id={id} dataset={dataset} block={block} narrowed={narrow(dataset, block)} colors={mine.colors} size={sized.size} source={sized.own ? 'viewer' : 'factory'}
          onResize={readOnly ? undefined : (size) => resize(id, size)} onReset={readOnly ? undefined : () => resize(id, undefined)} action={extra || blockMenu(block) ? <>{extra}{blockMenu(block)}</> : undefined} />
      })}
    </ChartGrid>}
    {!onOverview && !work && !current.blocks.length && <EmptyState title="No blocks on this tab yet." detail="Choose ＋ Add block… to add a tile, chart or table over your data. Only you see this tab." />}
    {onOverview && !arranged.shown.length && <p className="muted">Everything is hidden. Use Customize to show the sections again, or Reset to the default My dashboard.</p>}
    </>)}

    {blockEdit && <BlockDialog datasets={datasets} dashboard={{ schema: 1, kind: 'dashboard', id: 'my-dashboard', tabs: [], filters: [], blocks: current.blocks, ...(current.colors ? { colors: current.colors } : {}) }} block={blockEdit.block} isNew={blockEdit.isNew} preview={narrow}
      saveNote="Kept with your personal views — only you see it." saveLabel="Save" onCancel={() => setBlockEdit(null)}
      onSave={async (block, colors) => { const next: MyDashboard = withBlock(current, block); if (colors) next.colors = colors; else delete next.colors; saveCurrent(next); setBlockEdit(null) }} />}
    {removing && <Modal eyebrow="MY DASHBOARD · BLOCK" title="Remove the block" onClose={() => setRemoving(null)}>
      <form onSubmit={(event) => { event.preventDefault(); if (!onOverview) { trySave(() => saveCurrent({ ...current, blocks: current.blocks.filter((block) => block.id !== removing.id) })); setRemoving(null); return } const next = withoutBlock(mine, layout, removing.id); if (trySave(() => save(next.dashboard))) setOrder(next.layout.order, next.layout.hidden); setRemoving(null) }}>
        <p>Remove <strong>{removing.title}</strong> ({blockTypeLabel(removing.type)}) from your dashboard? Its data source is not changed.</p>
        <div className="modal-actions"><button type="button" className="ghost" onClick={() => setRemoving(null)}>Cancel</button><button className="danger-button">Remove block</button></div>
      </form>
    </Modal>}
    {tabEdit && <Modal eyebrow="MY DASHBOARD · TAB" title={tabEdit.id ? 'Rename the tab' : 'Add a tab'} onClose={() => setTabEdit(null)}>
      <form onSubmit={saveTab}>
        <RequiredLegend />
        <label><span className="field-label">Tab name<RequiredMark /></span><input aria-label="Tab name" autoFocus required maxLength={maxPageTabName} value={tabEdit.name} onChange={(event) => { setTabEdit({ ...tabEdit, name: event.target.value }); setTabError('') }} /><small>Up to {maxPageTabName} characters, unique on My dashboard. Only you see your tabs: they are kept with your personal views, never shared.</small></label>
        {!tabEdit.id && <label className="checkbox-label"><input type="checkbox" checked={tabEdit.work} onChange={(event) => setTabEdit({ ...tabEdit, work: event.target.checked })} />Start with Completed work: my closed Features and User Stories</label>}
        {tabError && <Notice tone="error">{tabError}</Notice>}
        <div className="modal-actions"><button type="button" className="ghost" onClick={() => setTabEdit(null)}>Cancel</button><button className="primary">{tabEdit.id ? 'Rename' : 'Add tab'}</button></div>
      </form>
    </Modal>}
    {removingTab && <Modal eyebrow="MY DASHBOARD · TAB" title="Remove the tab" onClose={() => setRemovingTab(null)}>
      <form onSubmit={(event) => { event.preventDefault(); removeTab(removingTab) }}>
        <p>Remove the tab <strong>{removingTab.name}</strong> and its {current.blocks.length} block{current.blocks.length === 1 ? '' : 's'}? Its data sources are not changed.</p>
        <div className="modal-actions"><button type="button" className="ghost" onClick={() => setRemovingTab(null)}>Cancel</button><button className="danger-button">Remove tab</button></div>
      </form>
    </Modal>}
  </Page>
}
