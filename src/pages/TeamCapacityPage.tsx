import { auditActor } from '../auditActor'
import { useAskedTab } from '../askedTab'
import { Suspense, useContext, useMemo, useState, type ReactNode } from 'react'
import { SectionTabs } from '../components/SectionTabs'
import { azureEmailsVersion, capacityContext, normalizeProfiles, profileKeyOf, profileOf } from '../capacity'
import { DataTable, type DataColumn } from '../components/DataTable'
import { useFormulaColumns } from '../components/FormulaColumns'
import type { RawColumn } from '../tableFormulas'
import { useTeamFilters } from '../useTeamFilters'
import type { TeamSelection } from './DashboardPage'
import type { PersonalViewsStore } from '../usePersonalViews'
import { SamePersonDialog } from '../components/SamePersonDialog'
import { EmptyState, Metric, Modal, MetricPair, Metrics, Notice, Page, TablePanel, WriteBlocked } from '../components/ui'
import { Util } from '../components/Util'
import type { Bands } from '../dashboard'
import { actualTint, adhocCell, teamCapacityColumns } from '../teamCapacityColumns'
import { countedFromText, monthOpenText, share, utilOf, type TeamCapacityRow } from '../teamCapacityColumnSpecs'
import { recordJob } from '../backgroundJobs'
import { formatDate, formatHours, monthName, formatInteger } from '../format'
import { linkProfile } from '../people'
import { ProfileNote, ProfileSelect } from '../components/CalculationProfilesPanel'
import { adhocSums, capacitySums, taskSums, teamCapacity, teamCapacityPeriod, type CapacitySums, type TeamCapacityTask } from '../teamCapacity'
import type { AzureWorkspace } from '../useAzureWorkspace'
import type { GitStorage } from '../useGitStorage'
import { ReadOnlyContext, useWriteBlock } from '../useCan'
import { saveBlocked } from '../peopleLog'
import { viewingAs } from '../viewAs'
import type { PageProps } from './types'
import { usePageSettingsGear, useSettingGear } from '../usePageSettingsGear'
import { teamCapacityDataset } from '../builtinInsights'
import { adhocFigures, adhocHoursText, adhocShareHint, adhocShareText, type AdhocFigures } from '../adhocFigures'
// PGB-39: the page's Insights (charts the team adds over the table's rows), in the page's own chunk (NFR-08).
import { BuiltinInsights } from '../components/BuiltinInsights'
import { ViewActions } from '../components/ViewActions'
import { PublishedTabs } from '../components/PublishedTabs'
import { useBuiltinPageTabs } from '../useBuiltinPageTabs'
import { rangeDays } from '../pulseRange'
import { pageMemory } from '../pageMemory'

// CAP-65…CAP-67: Team Capacity — the month of the top bar (UI-STANDARDS §7: one period control), the people's capacity
// after PTO, regional holidays and the shared monthly deductions, beside their planned and actual work.
// CAP-71: team — the members of the Time Writing connection's team, read once per session by the app (none with the sample).
// CAP-79: azure — the report pages' items (the Historical hours merged in before historyCutoff by HIS-05, once in App);
// historyCutoff — the first month from Azure DevOps when a history file exists.
// CAP-87, CAP-121: overviewTab — one of the tabs over a period (its own period and filters inside the tab), drawn by the
// app: openTab — a headline tile opens another tab; profile — the calculation profile an Admin views the tabs with
// (CAP-44); offscreen — drawn out of view for Publish (PUB-16).
type OverviewTab = 'overview' | 'capacity' | 'streams' | 'quality' | 'utilization' | 'definitions'
export interface OverviewTabOptions { openTab: (tab: OverviewTab) => void; profile: string; offscreen: boolean; selection: TeamSelection }
type Props = { setMonth: (month: string) => void; canPickProfile?: boolean; azure: AzureWorkspace; store: PageProps['store']; month: string; git?: GitStorage; team?: readonly { name: string }[]; historyCutoff?: string; views?: PersonalViewsStore; me?: string; overviewTab?: (tab: OverviewTab, options: OverviewTabOptions) => ReactNode }
// CAP-87, CAP-121: Overview first, then Team members and the other tabs over a period, then the page's added tabs (PGB-41).
const firstTab: [OverviewTab, string] = ['overview', 'Overview']
const laterTabs: [OverviewTab, string][] = [['capacity', 'Workload'], ['streams', 'Streams'], ['quality', 'Plan quality'], ['utilization', 'Utilization']]
const overviewTabs = [firstTab, ...laterTabs]
const membersKey = '@main'
const tabKey = 'demand-planning-team-capacity-tab-v1'
const readTab = () => { try { return pageMemory.getItem(tabKey) ?? firstTab[0] } catch { return firstTab[0] } }
const hours = (value: number | undefined) => value == null ? '—' : formatHours(value)
const kindLabel: Record<TeamCapacityTask['kind'], string> = { work: 'Work', pto: 'PTO', leave: 'Other leave', holiday: 'Holiday', shared: 'Common activity', other: 'Other (NPRA, training)' }
type Row = TeamCapacityRow
const datesText = (entry: { joinedOn?: string; leftOn?: string }) => [entry.joinedOn && `from ${formatDate(entry.joinedOn)}`, entry.leftOn && `left on ${formatDate(entry.leftOn)}`].filter(Boolean).join(', ')
export function TeamCapacityPage({ setMonth, canPickProfile = false, azure, store, month, git, team, historyCutoff, views, me = '', overviewTab }: Props) {
  // SET-50, SET-52: the page ⚙ and the item ⚙s of the tiles a shared setting drives (null without the right, SET-53).
  const settingsGear = usePageSettingsGear(), gear = useSettingGear()
  // PGB-41: tabs of the page's own after its content (＋ Add tab…, Tabs…, Co-owners… in the page's ⋯).
  const tabsUi = useBuiltinPageTabs('teamcapacity')
  // CAP-87: the tab shown — Overview first, else the one remembered in this browser (UI-87), or an added tab.
  const asked = useAskedTab('teamcapacity')
  const [ownTab, setOwnTab] = useState(() => asked ?? readTab())
  const builtIn = overviewTab ? overviewTabs : []
  const added = tabsUi.sections ?? []
  // NAV-105: a built-in tab asked for by name wins over the added tab shown last.
  const [askedOwn, setAskedOwn] = useState(Boolean(asked))
  const shownTab = !askedOwn && tabsUi.chosen && added.some(entry => entry.key === tabsUi.chosen) ? tabsUi.chosen : builtIn.some(([key]) => key === ownTab) ? ownTab : membersKey
  const chooseTab = (key: string) => {
    setAskedOwn(false)
    if (key !== membersKey && !builtIn.some(([entry]) => entry === key)) { tabsUi.choose?.(key); return }
    setOwnTab(key); try { pageMemory.setItem(tabKey, key) } catch { /* this visit only */ }
    tabsUi.choose?.(membersKey)
  }
  // CAP-44: the profile an Admin views the tabs with, for this visit to the page.
  const [viewProfile, setViewProfile] = useState('')
  const nothing = <EmptyState title="Nothing counted in this range." detail="Team Capacity counts whole months only." />
  const drawTab = (key: OverviewTab, offscreen = false) => <Suspense fallback={<p className="muted" role="status" data-publish-loading>Loading the tab…</p>}>{overviewTab?.(key, { openTab: chooseTab, profile: viewProfile, offscreen, selection })}</Suspense>
  const withTabs = (members: ReactNode) => {
    // PUB-11, CAP-123: every tab names the same period and filters, so a published file writes them once.
    const named = JSON.stringify(filters.published(model.options.streams))
    const marked = (node: ReactNode) => <div className="publish-tab-body" data-publish-filters={named}>{node}</div>
    // CAP-93: a range without a whole month counts nothing, on any tab.
    const drawn = (key: OverviewTab, offscreen: boolean) => marked(nothingCounted ? nothing : drawTab(key, offscreen))
    const own = [...builtIn.slice(0, 1).map(([key, label]) => ({ key: key as string, label, draw: (offscreen: boolean) => drawn(key, offscreen) })), { key: membersKey, label: 'Team members', draw: () => marked(members) }, ...builtIn.slice(1).map(([key, label]) => ({ key: key as string, label, draw: (offscreen: boolean) => drawn(key, offscreen) }))]
    if (own.length + added.length < 2) return members
    return <PublishedTabs tabs={own} open={shownTab} openLabel={added.find((entry) => entry.key === shownTab)?.label}>
      <SectionTabs page="pages:team-capacity" remember={false} label="Team Capacity tabs" chosen={shownTab} onChoose={chooseTab}
        sections={[...own.map(({ key, label, draw }) => ({ key, label, node: key === shownTab ? draw(false) : null })), ...added]} />
    </PublishedTabs>
  }
  // UI-STANDARDS §6: the page ⚙ stays last in the page actions.
  // CAP-123, CAP-124: the one period and the one set of filters of every tab, above the tabs.
  const filters = useTeamFilters({ month, setMonth, azure, views })
  const { ranged, whole, wholeText, nothingCounted, name: periodName, slices, members: filter } = filters
  const [linking, setLinking] = useState<string | null>(null)
  // CAP-126: every formula and threshold, for all tabs.
  const [definitions, setDefinitions] = useState(false)
  // CAP-131: Definitions and the view for everyone stand with the page's own buttons, not in rows of their own.
  const actions = <>{filters.viewForEveryone}<button type="button" className="text-button" onClick={() => setDefinitions(true)}>Definitions</button>{tabsUi.items.length > 0 && <ViewActions label="page Team Capacity" items={tabsUi.items} />}{settingsGear}</>
  // CAP-44: the profile, on the tabs over a period (Team members does not use it).
  const profileSettings = capacityContext(store.state), withProfile = canPickProfile && shownTab !== membersKey && builtIn.some(([key]) => key === shownTab)
  // CAP-70: linking changes the People profiles, as the People drawer does (Edit people); PAL-04: saved to Git at once,
  // so it is disabled with the reason wherever such a save cannot be made (no writable Git token, sample, View as, the
  // roles not loaded, the planning data still one file).
  const rolesRead = !useContext(ReadOnlyContext)
  const blocked = useWriteBlock().noteFor('in People', 'people.edit') || saveBlocked({ connected: Boolean(git?.connected), isSample: azure.isSample || Boolean(git?.isSample), readOnly: Boolean(git?.readOnly), viewingAs: Boolean(viewingAs()), rolesLoaded: rolesRead, planningMode: git?.planningMode ?? 'none' }, true).replace('choose Move to one file per part (above the list)', 'choose Move to one file per part in Admin → People & access → People')
  // KB-237: recomputed when the Azure DevOps e-mails change (the team's members are read after the start fetch).
  const emailsVersion = azureEmailsVersion()
  const settings = useMemo(() => capacityContext(store.state), [store.state, emailsVersion]) // eslint-disable-line react-hooks/exhaustive-deps
  const people = useMemo(() => team?.map(member => member.name), [team])
  const bands: Bands = { overloadedAt: settings.overloadedAt, availableBelow: settings.availableBelow }
  const utilCell = (hours: number, capacity: number) => <Util value={utilOf(hours, capacity)} bands={bands} unit={false} />
  // CAP-83: the tint of the actual-hours figures — amber while the actuals are not completed (CAP-82, CAP-85), else the band of the
  // actual utilization (over red, balanced green; spare: blue on the tile, none in a row, so the table stays calm).
  // The figures of the Total / team row and (CAP-80) of a group row: the hour sums, the utilizations recomputed from them
  // (sum of planned or actual ÷ sum of available, in the cells' colours); Status and the text columns stay empty.
  const figures = (sums: CapacitySums) => ({
    gross: sums.grossHours, pto: sums.ptoHours, leave: sums.leaveHours, holiday: sums.holidayHours, deductions: sums.sharedHours,
    available: sums.capacityHours, planned: sums.plannedHours, planUtil: utilCell(sums.plannedHours, sums.capacityHours),
    gap: sums.remainingHours, actual: sums.actualHours, actualUtil: utilCell(sums.actualHours, sums.capacityHours),
    actualFree: sums.capacityHours - sums.actualHours,
  })
  // CAP-92: a PI or a Date range adds up its whole months (teamCapacityPeriod); Selected month is counted as before. A
  // range without a whole month counts nothing (the notice below; the selected month is computed only to keep the hooks).
  const model = useMemo(() => slices ? teamCapacityPeriod({ items: azure.items, settings, people }, slices, filter) : teamCapacity({ items: azure.items, month, settings, people }, filter), [azure.items, month, settings, people, filter, slices])
  const check = model.actualsWindow
  // CAP-86: the ad-hoc planned and actual work of a row, a group or the team, with their share of all planned / actual
  // work ("—" when that total is 0 h, and for a month of imported Historical hours, CAP-79) — highlighted in the ad-hoc colour.
  const adhocOf = (sums: { plannedHours: number; actualHours: number; adhocPlannedHours: number; adhocActualHours: number }): AdhocFigures => adhocFigures({ planned: sums.plannedHours, actual: sums.actualHours, adhocPlanned: sums.adhocPlannedHours, adhocActual: sums.adhocActualHours, history: model.history })
  const adhocValues = (figures: AdhocFigures) => ({ adhocPlanned: adhocCell(adhocHoursText(figures.plannedHours)), adhocPlanShare: adhocCell(adhocShareText(figures.planShare)), adhocActual: adhocCell(adhocHoursText(figures.actualHours)), adhocActualShare: adhocCell(adhocShareText(figures.actualShare)) })
  const adhocExport = (figures: AdhocFigures) => ({ adhocPlanned: figures.plannedHours ?? '—', adhocPlanShare: figures.planShare ?? '—', adhocActual: figures.actualHours ?? '—', adhocActualShare: figures.actualShare ?? '—' })
  // MYD-34: the columns after Team member are the shared ones (the My hours table of My dashboard draws the same).
  // CAP-80: Group by Role, Region, Plan status or Actual status (CAP-84); not by a person, a date or a figure.
  const columns: DataColumn<Row>[] = [
    { id: 'person', label: 'Team member', value: row => row.name, groupable: false },
    ...teamCapacityColumns({ settings, planBelow: model.planBelow, actualsBelow: model.actualsBelow, actualsWindow: check }, bands),
  ]
  // QFC-21: Formula columns of Team workload; a figure without a value ("—") is empty for the formula.
  const raw: RawColumn<Row>[] = columns.map((column) => ({ id: column.id, name: column.label, type: column.align === 'right' ? 'number' : column.id === 'countedFrom' ? 'date' : 'text', value: (row: Row) => { const value = column.value?.(row); return value === '—' ? undefined : value } }))
  const formulas = useFormulaColumns({ viewId: 'teamcapacity', table: 'team', tableName: 'Team Capacity · Team workload', raw, rows: model.rows })
  // CAP-124: the Status filter on the other tabs keeps the people whose status over the period is one of the chosen.
  const selection: TeamSelection = { months: filters.months, name: periodName, inUse: filters.inUse, filter: { ...filters.filter, people: filter.planStatuses?.length || filter.actualStatuses?.length ? (model.rows.length ? model.rows.map((row) => row.name) : ['@nobody']) : filters.filter.people } }
  const taskColumns: DataColumn<TeamCapacityTask>[] = [
    // CAP-79: an imported row is plain text marked (Historical hours) — it is not in Azure DevOps.
    // CAP-80: Group by Epic ID, Feature ID or Type, with the hours of each group.
    { id: 'task', label: 'Task', groupable: false, value: task => task.title, render: task => task.imported ? <>{task.title} <span className="muted">(Historical hours)</span></> : task.url ? <a href={task.url} target="_blank" rel="noreferrer">{task.title}</a> : task.title,
      exportValue: task => task.imported ? `${task.title} (Historical hours)` : task.title },
    { id: 'epic', label: 'Epic ID', value: task => task.epicId ?? '—', shown: task => task.epicId == null ? '' : String(task.epicId) },
    { id: 'feature', label: 'Feature ID', value: task => task.featureId ?? '—', shown: task => task.featureId == null ? '' : String(task.featureId) },
    { id: 'story', label: 'User Story ID', value: task => task.storyId ?? '—', groupable: false },
    { id: 'type', label: 'Type', value: task => kindLabel[task.kind] },
    { id: 'plan', label: 'Original estimate (h)', value: task => task.originalEstimate ?? '', align: 'right', groupable: false },
    { id: 'actual', label: 'Completed work (h)', value: task => task.completedWork ?? '', align: 'right', groupable: false },
  ]
  if (!azure.items.length) return <Page actions={actions}>{tabsUi.notice}{withTabs(azure.busy ? <p className="muted" role="status">Reading the Time Writing data from Azure DevOps…</p> : <EmptyState title="No work items yet." detail="Fetch the Time Writing data from Azure DevOps to see the team's capacity." />)}{tabsUi.dialogs}</Page>
  const selected = filter.people?.length === 1 ? model.rows.find(row => row.name === filter.people?.[0]) : undefined
  const { totals } = model
  const teamAdhoc = adhocOf(model.adhocTotals)
  // CAP-79: the months before the cut-off of the Historical hours count the imported hours (HIS-05).
  const historicalUntil = historyCutoff && (whole?.counted[0] ?? month) < historyCutoff ? monthName(historyCutoff) : ''
  // CAP-93: the ⓘ line of a PI or a Date range — how it is counted.
  const range = filters.shown.range
  const periodInfo = !ranged || !range ? '' : `Period: ${filters.shown.label}${filters.shown.kind === 'pi' ? `, its months ${(filters.shown.months ?? []).map(monthName).join(', ')} (each month whose 15th day is inside the PI's dates)` : ` (${formatInteger(rangeDays(range))} days, both included)`}. Whole months only.${wholeText ? ` ${wholeText}` : ''} Every figure is the sum of the months counted, each month counted as on its own; utilization and the statuses are worked out again from the sums. Actuals not completed is checked in a month of the period whose check is open. `
  const historyInfo = historyCutoff ? ` Hours before ${monthName(historyCutoff)} from Historical hours (Admin → Data & history → Historical hours); from ${monthName(historyCutoff)} on, Azure DevOps — never both for a month.` : ''
  const source = linking ? settings.profiles?.[linking] : undefined
  // CAP-70, PAL-04: the same change of the profiles as Admin's People drawer — one commit to Git at once with its
  // entries of the People and access log (the work email of each name for the entries, CAP-68's emails).
  async function link(from: string, to: string) {
    try {
      if (!git || blocked) throw new Error(blocked || 'Connect Git storage first.')
      const targetKey = profileKeyOf(to, settings) ?? to
      const base = normalizeProfiles(store.state.resourceProfiles)
      const { detail, profiles } = linkProfile(base, from, to, targetKey)
      await git.savePeople({ message: `People & access: Same person as… ${from} → ${to}`, profiles: { base, mine: profiles, link: { from, to } }, emailOf: (name) => settings.azureEmails?.[name] })
      store.update((draft) => { draft.audits.unshift({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), actor: auditActor(), action: 'Update', entity: 'Resource', entityId: to, detail: detail.slice(0, 2000) }); return draft })
      recordJob('people-profile', `Same person · ${to}`, { text: `${detail} Saved to Git with its change log entries.` })
      setLinking(null)
    } catch (failure) {
      recordJob('people-profile', `Same person · ${to}`, { text: `Not linked: ${failure instanceof Error ? failure.message : String(failure)}`, failed: true })
    }
  }
  return <Page className="team-capacity-page" intro={`Capacity in ${periodName} beside planned and actual work${historicalUntil ? ` — from Historical hours, as every month before ${historicalUntil}` : ''}.`} actions={actions}>
    {tabsUi.notice}
    {filters.filters(model.options, me, withProfile && <ProfileSelect settings={profileSettings} value={viewProfile} onChange={setViewProfile} />)}
    {withProfile && <ProfileNote settings={profileSettings} value={viewProfile} />}
    {filters.notice}
    {definitions && <Modal eyebrow="TEAM CAPACITY" title="Definitions, assumptions & source" wide form={false} onClose={() => setDefinitions(false)}>{drawTab('definitions')}</Modal>}
    {nothingCounted && <Notice tone="warning" className="team-capacity-nothing">{wholeText} Choose a range that holds at least one whole month, a PI, or Selected month.</Notice>}
    {withTabs(<>
    {nothingCounted ? nothing : <>
    <Metrics people={model.rows.length}>
      <Metric label="Full capacity (h)" setting={gear('fullCapacity')} value={hours(totals.grossHours)} />
      <Metric label="Leave (h)" setting={gear('pto')} value={hours(totals.ptoHours + totals.leaveHours)} hint={`PTO ${hours(totals.ptoHours)} · other leave ${hours(totals.leaveHours)}`} />
      <Metric label="Holidays (h)" setting={gear('holidays')} value={hours(totals.holidayHours)} />
      <Metric label="Standard deductions (h)" setting={gear('deductions')} value={hours(totals.sharedHours)} />
      <Metric label="Available (h)" value={hours(totals.capacityHours)} />
      <Metric label="Planned work (h)" value={hours(totals.plannedHours)} hint={<Util value={utilOf(totals.plannedHours, totals.capacityHours)} bands={bands} />} />
      {/* CAP-86: the ad-hoc part of the planned work and its share, in the ad-hoc colour. */}
      <Metric label="Ad-hoc plan (h)" value={adhocCell(adhocHoursText(teamAdhoc.plannedHours))} hint={model.history ? 'Historical hours carry no ad-hoc mark' : adhocShareHint(teamAdhoc.planShare, 'planned work')} />
      {/* CAP-83: the tile tinted by the team's actual side; CAP-82's threshold is behind its ⚙ (with the bands). */}
      <Metric label="Actual work (h)" setting={gear('actual')} value={hours(totals.actualHours)} band={actualTint(model.teamActualsNotCompleted, totals.actualHours, totals.capacityHours, true, bands)}
        hint={<>{model.teamActualsNotCompleted ? 'Actuals not completed · ' : ''}{model.monthOpen ? `${monthOpenText} · ` : ''}<Util value={utilOf(totals.actualHours, totals.capacityHours)} bands={bands} /></>} />
      <Metric label="Ad-hoc actual (h)" value={adhocCell(adhocHoursText(teamAdhoc.actualHours))} hint={model.history ? 'Historical hours carry no ad-hoc mark' : adhocShareHint(teamAdhoc.actualShare, 'actual work')} />
      {/* CAP-83, CAP-85: one tile, two counts — Planning not completed | Actuals not completed (CAP-82, only in its window). */}
      <MetricPair label="Not completed (people)" parts={[
        { label: 'Planning', value: String(totals.planningNotCompleted), note: `Planning not completed: ${totals.planningNotCompleted} of ${totals.people} people — planned work below ${model.planBelow}% of the available hours, none planned included` },
        { label: 'Actuals', value: check.open ? String(model.actualsNotCompleted) : '—', note: check.open ? `Actuals not completed: ${model.actualsNotCompleted} of ${totals.people} people — actual work below ${model.actualsBelow}% of planned work (checked until ${formatDate(check.until)})` : `Actuals not completed is checked from ${formatDate(check.from)} until ${formatDate(check.until)}` },
      ]} />
    </Metrics>
    <TablePanel title="Team workload" count={`${model.rows.length} of ${model.options.people.length} people`} info={`${periodInfo}Everyone in the team, with Tasks in the month or added in People, if their role counts and they are employed in the month. Leave of every kind uses completed work when recorded, else the original estimate. The Stream filter narrows work hours, not capacity. Planning not completed: planned work is below the set share of the available hours.${historyInfo}`}>
      {model.unmatchedProfiles.length > 0 && <Notice tone="warning" className="team-capacity-unmatched">
        <p>Dates saved for names with no work in Azure DevOps: {model.unmatchedProfiles.map(entry => `${entry.name} (${datesText(entry)})`).join(', ')}. They count for no one. Link each name with Same person as…</p>
        <WriteBlocked reason={blocked} />
        <ul className="team-capacity-unmatched-list">{model.unmatchedProfiles.map(entry => <li key={entry.name}><strong>{entry.name}</strong> ({datesText(entry)}){' '}
          <button type="button" className="ghost" disabled={Boolean(blocked)} title={blocked || undefined} aria-label={`Same person as… ${entry.name}`} onClick={() => setLinking(entry.name)}>Same person as…</button></li>)}</ul>
      </Notice>}
      {formulas.notices}
      <DataTable className="team-capacity-striped" id="team-capacity" columns={[...columns, ...formulas.columns]} rows={model.rows} rowKey={row => row.name} exportName="Team capacity" publishPeople={{ kind: 'rows', column: 'person' }}
        rowClassName={row => row.planningNotCompleted ? 'tvl-hl tvl-hl-amber' : undefined}
        // CAP-66, CAP-80, CAP-123: the filters stand above the tabs; grouped by Role, then Region until a view says otherwise.
        // QFC-21: the team's own columns (Column options → Formula columns…).
        columnsExtra={formulas.columnsExtra}
        groupFilter filterByColumn={false} defaultGroupBy={['role', 'region']} groupTotals={rows => ({ ...figures(capacitySums(rows)), ...adhocValues(adhocOf(adhocSums(rows))) })}
        totals={{ label: 'Total / team', values: { ...figures(totals), ...adhocValues(teamAdhoc) }, exportValues: { ...adhocExport(teamAdhoc),
        gross: totals.grossHours, pto: totals.ptoHours, leave: totals.leaveHours, holiday: totals.holidayHours, deductions: totals.sharedHours,
        available: totals.capacityHours, planned: totals.plannedHours, planUtil: share(totals.plannedHours, totals.capacityHours),
        gap: totals.remainingHours, actual: totals.actualHours, actualUtil: share(totals.actualHours, totals.capacityHours),
        actualFree: totals.capacityHours - totals.actualHours,
      } }} empty="No people match the selected filters." />
    </TablePanel>
    {/* PGB-39: the Insights over the rows above (with the table's filters). */}
    <BuiltinInsights page="teamcapacity" dataset={teamCapacityDataset(model.rows, periodName)} />
    {selected && <TablePanel title={`${selected.name} · Time Writing`} detail={`Counted from ${countedFromText(selected)}`} count={`${selected.tasks.length} of ${selected.tasks.length + selected.otherStreamTasks} tasks`} info={`Original Estimate and Completed Work from the ${ranged ? `Tasks of ${periodName} (whole months only)` : `selected month's Tasks`}.${historicalUntil ? ` Before ${historicalUntil} these are imported Historical hours, without links.` : ''}`}>
      <DataTable className="team-capacity-striped" id="team-capacity-person" columns={taskColumns} rows={selected.tasks} rowKey={task => task.key} exportName="Team member Time Writing" publishPeople={{ kind: 'one' }}
        groupFilter filterByColumn={false} groupTotals={tasks => { const sums = taskSums(tasks); return { plan: sums.originalEstimate ?? '', actual: sums.completedWork ?? '' } }} empty={`No Tasks in ${periodName}.`} />
    </TablePanel>}
    </>}
    </>)}
    {tabsUi.dialogs}
    {linking && source && <SamePersonDialog eyebrow="TEAM CAPACITY · SAME PERSON" from={linking} profile={source} blocked={blocked}
      targets={model.linkTargets.filter(name => name !== linking).map(name => ({ name, profile: profileOf(name, settings) }))}
      onClose={() => setLinking(null)} onLink={to => { void link(linking, to) }} />}
  </Page>
}
