import { auditActor, setAuditActor } from './auditActor'
import { askTab } from './askedTab'
import type { SnapshotBase } from './pulseSnapshotSave'
import { pageTabList, type PageTabEntry } from './pageTabList'
import { PageCommandContext, type PageCommand, type PageRequest } from './pageCommands'
import { AppLocationContext, useAppLocation } from './useAppLocation'
import { AppMovedNotice } from './components/AppMovedNotice'
import { ChartSizeEnvContext } from './useChartSize'
import { runInBackground } from './backgroundJobs'
import { TableDefaultsContext } from './components/tableDesign'
import { ReleaseSettingsContext } from './useStreamEpics'
import { normalizeTableDefaults, widthCss, widthSizes, widthVariable } from './tableDefaults'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, Suspense } from 'react'
import './App.css'
import './fresh.css'
import './exports.css'
import { useAppStore } from './store'
import { ConfirmHost, Modal, Notice } from './components/ui'
import { leaveAsks, leaveDiscard, leaveEyebrow, leaveGuardSnapshot, leaveKeep, leaveQuestion, leaveSavingNote, leaveTitle, subscribeLeaveGuard, type LeaveCause } from './leaveGuard'
import { StreamsUpdatePrompt } from './components/StreamsUpdatePrompt'
import { usePersonalViews } from './usePersonalViews'
import { usePlayground } from './usePlayground'
import { ThemeToggle } from './components/Clock'
import { TopbarMore } from './components/TopbarMore'
import { DataNotices, DataStatus } from './components/DataStatus'
import { JobsIndicator } from './components/JobsIndicator'
import { menuLabel as builtInMenuLabel, pageFor, pages, pageMeta, retiredPages, setMenuNames, type Page } from './pages/registry'
import { extraPlaces, ownItems, troubleshootingAnchor } from './appSearch'
import { loadStartView, saveStartView, startPageOf, type HomeLink, type StartView } from './homeTiles'
import { piSetupTab, settingsAreas, settingsPages, settingsDestination, type AdminDraft, type SubSectionsKey, lookLabel, mySettingsLabel, readSettingsTab, sectionAllowed, resolveSettings, saveSettingsSection, saveSettingsTab, settingsLabel, settingsPagesFor, shownSettingsTab, type SettingsTab } from './settingsTabs'
import { modelFolderFilter, normalizeReleaseSourceSettings } from './releaseSettings'
import { ToolValidationsContext } from './useToolValidations'
import { allStreams, windchillStreamExports, labelOf, profileForStream, labelForView, setModelReleaseFilter, setWindchillSetupViews, setToolDocumentsQuery } from './streams'
import { CustomStreamsContext, useCustomStreams, useStreamsVersion } from './useCustomStreams'
import { useAzureWorkspace, type FetchListener, type GitDataSource } from './useAzureWorkspace'
import { sharedThroughGit } from './gitSnapshots'
import { useGitStorage } from './useGitStorage'
import { PageGitNotice } from './components/PageGitNotice'
import { useWindchill } from './useWindchill'
import { viewAsLabel, viewAsPeople, type ViewAs } from './viewAs'
import { useHistory } from './useHistory'
import { withHistory } from './history'
import { CanContext, ReadOnlyContext } from './useCan'
import { ReviewEnvContext, type PiReviewGit, type ReviewEnv } from './reviewEnv'
import { featureOwner } from './epicOwners'
import { formWaitOf, usePiFormSetup } from './usePiFormSetup'
import { formSetupBlock } from './piFormBlock'
import { EpicSetupContext, useEpicSetup } from './useEpicSetup'
import { OnPremContext } from './onPremValues'
import { myPatternsVersion, subscribeMyPatterns } from './myNamingPatterns'
import { useAccess } from './useAccess'
import { useFeatureSetup } from './useFeatureSetup'
import { useOnDemand } from './useOnDemand'
import { useDataMode } from './useDataMode'
import { useMenuLayout } from './useMenuLayout'
import { builtInGroupOf, builtInGroupOfPage, builtInPagesOf, canBuildDashboard, editableBuiltIn, findGroup, gitReasonOf, groupsForAdding, isDashboard, isHidden, kindOf, menuGroups, pageRights, pagesOfGroup, placementOf, playgroundGroup, type Viewer } from './menuLayout'
import { usePublishScheduler } from './usePublishScheduler'
import type { StartFile } from './components/StartFromFileDialog'
import { OwnerPeopleContext, PageNamesContext } from './usePageNames'
import { setPeopleSettings } from './activePeople'
import { knownPeople } from './ownerPeople'
import { duplicatePageNames, menuLabel, type MenuPageName } from './pageNames'
import { useMonthlyPack } from './useMonthlyPack'
import { previousMonth } from './monthMath'
import { canManagePages, defaultPolicy, writeBlockedReason, type Area, type Role } from './access'
import { PublishButtonContext, PublishNoticeContext } from './usePublishButton'
import { useMyWork } from './useMyWork'
import { actualsLockDate, setLockSettings, sharedSettingsWait } from './planningLock'
import { actualsDone, markActualsDone, openActuals } from './actualsPage'
import { DesktopDownload } from './components/DesktopDownload'
import { downloadJsonText, exportStateJson } from './download'
import { ErrorBoundary } from './components/ErrorBoundary'
import { ZoomControl } from './components/ZoomControl'
import { applyPageLayout, effectivePageLayout, loadOwnPageLayout } from './pageLayout'
import { openDocsEvent, type DocsTarget } from './docsLink'
import { PersonPicker } from './components/PersonPicker'
import { ProfileMenu, type ProfileAction } from './components/ProfileMenu'
import { isReleasePinId, releasePins } from './releasePins'
import type { LinkPage } from './broadcasts'
import type { AskTarget } from './askTheApp'
import { backlogViews, loadBacklogTab, otherMenuViews, saveBacklogTab, timeWritingView, toolSourceRefs } from './backlogViews'
import { mergeAzureWorkItems } from './azureRead'
import { formatDateTime, setDisplayFormat } from './format'
import { utcMonthKey, utcToday } from './businessTime'
import { loadModule, useModule } from './useModule'
import { HeaderSlot } from './headerSlot'
import { SettingsGearContext } from './usePageSettingsGear'
import type { SettingId } from './pageSettings'
import { confirmReplace, defaultGitRepository, isRepositoryUnreadable, movedRepositoryTarget, setCommitSaver } from './gitStorage'
import { guideKey, requiredOpen, setupSteps } from './setupGuide'
import { setupRows } from './setupConnections'
import { usedServers } from './setupServers'
import { connectionPresets, presetsVersion, subscribePresets } from './connectionPresets'
import { markTourSeen, readTourFlag, tourStartsByItself, tourSteps } from './guidedTour'
import { pageDraws } from './pageSpeed'
import { capacityContext, profileOf, setAccessRoles, setAzureEmails } from './capacity'
import { hasServerPat, savedCloudOrganizations, loadServerPat } from './azureCredentials'
import { ListCatalogContext, useSharedLists } from './useSharedLists'
import { StoryHoursContext, useStoryHours } from './useStoryHours'
import { RecordsSetupContext, useRecordsSetup, type RecordsSetupEnv } from './useRecordsSetup'
import { TableFormulasContext, useTableFormulas, useTableFormulasEnvOf } from './useTableFormulas'
import { listCatalog, listsBlock, listUsage, ownsAPage, removeListBlock, serverPatKey } from './sharedLists'
import { collectionUrl, guardEpicOwners } from './azureClient'
import { useMonthTaskStates } from './useMonthTaskStates'
import { DpMilestoneContext, type DpMilestoneView } from './useDpMilestoneSprints'
import { dpCopyNames } from './bulkEpics'
import { valuesOf } from './onDemand'
import type { SharedListsEnv } from './components/SharedListsPanel'
import { AskTheApp, BuildStatus, GuidedTour, MenuCustomizer, PiReviewCompletion, PiReviewMove, PiReviewReminder, RecordCenter, RiskCenter, SettingsSearch, SetupGuide, StartNotices, ViewAsDialog, dashboardAppCore, isRecordsPage, settingSavesModule } from './appModules'
import { useStartupSync } from './useStartupSync'
import { useRoleStarters } from './useRoleStarters'
import { useLoadJobs } from './useLoadJobs'
import { useToolValidationsEnv } from './useToolValidationsEnv'
import { useDpMilestones } from './useDpMilestones'
import { useSidebarState } from './useSidebarState'
import { pinnedEntriesOf } from './pinnedEntries'
import { homeTilesOf } from './appHomeTiles'
import { useBarHeights } from './useBarHeights'
import { pageSettingsOf } from './appPageSettings'
import { usePageGitChanges } from './usePageGitChanges'
import { AppSidebar } from './AppSidebar'
import { AppPages } from './AppPages'
import { AppPageDialogs } from './AppPageDialogs'
import { pageMemory } from './pageMemory'


// STR-28: the milestone Sprints of one copy of Digital Platform (its own switch, releases, Epics and job); renders
// nothing and reports its view to App, which provides it to the copy's table and Admin panel.
type MilestoneArgs = Parameters<typeof useDpMilestones>
function DpCopyMilestones({ stream, store, azure, git, access, my, releaseSources, onView }: { stream: string; store: MilestoneArgs[0]; azure: MilestoneArgs[1]; git: MilestoneArgs[2]; access: MilestoneArgs[3]; my: MilestoneArgs[4]; releaseSources: number; onView: (stream: string, view: DpMilestoneView | null) => void }) {
  const view = useDpMilestones(store, azure, git, access, my, releaseSources, stream)
  useEffect(() => { onView(stream, view) }, [stream, view, onView])
  useEffect(() => () => onView(stream, null), [stream, onView])
  return null
}

// CAP-131, QV-134: these pages (and the Release pages of Azure DevOps, page board) have the month in their own filter row.
const ownMonth: ReadonlySet<Page> = new Set<Page>(['teamcapacity', 'pulse', 'windchill'])

export default function App() {
  const store = useAppStore()
  // The Task creation paths check the planning lock of Settings' periods (ad-hoc tag after the lock).
  // Month locks (MON-21): the lock dates kept with the capacity settings in Git apply on every page.
  setLockSettings(capacityContext(store.state)); setPeopleSettings(capacityContext(store.state))
  // TVL-19: which Tool Validations connection is the Signed documents query (the shared settings), for every lookup of
  // the stream's connections (streams.ts toolQueries) on this render.
  setToolDocumentsQuery(normalizeReleaseSourceSettings(store.state.releaseSourceSettings).toolValidations?.documentsQuery)
  // CMR-03, CMR-11: the folder filter of Content / Model Releases, for the plain functions that read S&S IT's export.
  setModelReleaseFilter(modelFolderFilter(store.state.releaseSourceSettings))
  const onFetched = useRef<FetchListener | undefined>(undefined)
  const gitData = useRef<GitDataSource | undefined>(undefined)
  const azure = useAzureWorkspace(store, onFetched, gitData)
  const git = useGitStorage(store, azure.isSample)
  // GIT-24: a connection still saved to a repository the team data has moved away from.
  const movedGit = movedRepositoryTarget(git.config)
  // On-prem views can load the data the desktop app saved to Git: on request, or when a fetch cannot run.
  gitData.current = {
    available: (id) => { const profile = azure.connectionProfiles.find((entry) => entry.id === id); return Boolean(git.connected && !azure.isSample && profile && sharedThroughGit(profile)) },
    load: async (id) => {
      const result = await git.pullSnapshot(id)
      if (!result) return null
      // Git's data was fetched with another query than this connection has (an older shared setup): not loaded.
      if (result.otherQuery) throw new Error(`the data in Git (fetched ${formatDateTime(result.fetchedAt)}) was fetched with another query than this connection has now, so it was not loaded. Fetch with the desktop app, and save the connection setup to Git so everyone fetches with the new query`)
      // SPD-30: the work items in the file go with the result, for the measurement of this load.
      return { text: result.applied ? `loaded the data saved to Git (fetched ${formatDateTime(result.fetchedAt)})` : `the data here is already the latest in Git (fetched ${formatDateTime(result.fetchedAt)})`, items: result.items }
    },
  }
  const windchill = useWindchill(store, git)
  // CMR-18: the Windchill exports of the menu, so that Content / Model Releases reads S&S IT's export as its page does.
  setWindchillSetupViews(windchill.views.filter((entry) => entry.exportFile && entry.showInMenu))
  // Every fresh fetch of on-prem data (desktop app, or the browser where the server is reachable) is saved to Git
  // storage automatically, so everyone sees it.
  onFetched.current = (profile, source) => { if (git.connected && !git.readOnly && !azure.isSample && !access.viewingAs && sharedThroughGit(profile)) void git.pushSnapshot(profile, source) }
  // GIT-24, GIT-47, KB-38, PGB-21, SPD-33: the start-up reads of Git, the start-up fetch and the on-prem views' data (useStartupSync.ts).
  const { setupSynced, teamPeople } = useStartupSync(store, git, azure, windchill)
  // View as (CON-89…CON-92): an Admin sees the app as a person or a role, read-only, for this page load only.
  const [viewAs, setViewAs] = useState<ViewAs | null>(null)
  // SET-46, SET-52: the ⚙ pop-up that is open — the page it belongs to (its page key and name), whether it is the page ⚙'s
  // list (list) or an item ⚙, the setting shown (null: the list) and the stream of a row's ⚙ — else null.
  const [settingsAt, setSettingsAt] = useState<{ key: string; list: boolean; setting: SettingId | null; stream?: string; month?: string } | null>(null)
  const [viewAsOpen, setViewAsOpen] = useState(false)
  const access = useAccess(git, azure, viewAs)
  // SET-23: the starter views of the person's own access roles (useRoleStarters.ts).
  const startersRef = useRoleStarters(azure, git, access, setupSynced)
  // CAP-50: capacity counts people by their app access roles too; every render uses the loaded access.json.
  setAccessRoles(access.policy?.members)
  setAzureEmails(azure.items, azure.isSample ? [] : teamPeople)
  const viewedPerson = access.viewingAs?.kind === 'person' ? access.viewingAs : undefined
  const my = useMyWork(azure, store, viewedPerson)
  // GIT-22: the app user named in every commit the app writes — the display name Azure DevOps gives for the work email
  // and the work email itself (none while viewing as someone else: nothing is saved then).
  const saverName = my.self.me.email ? my.self.me.name ?? '' : '', saverEmail = azure.isSample ? '' : azure.creatorEmail
  // The changes of the planning data name the same person (auditActor.ts).
  useEffect(() => { setAuditActor({ name: saverName, email: saverEmail }) }, [saverName, saverEmail])
  useEffect(() => { setCommitSaver(access.viewingAs ? {} : { name: saverName, email: saverEmail }) }, [access.viewingAs, saverName, saverEmail])
  // GIT-29…GIT-38: Load everything and Load latest Release Details, and the Streams update prompt (useLoadJobs.ts).
  const { startJob, streamsRun, setStreamsRun, loadRunning, streamsSkipped, setStreamsSkipped, streamsDue } = useLoadJobs({ git, azure, windchill, access, setupSynced, startersRef, reloadFeatureSetup: () => featureSetup.reload(), reloadCustomStreams: () => customStreams.reload(true) })
  // MYD-06…MYD-09: each person's sections, menu and filters, in Git per person.
  const personalViews = usePersonalViews(git, viewedPerson?.email ?? azure.creatorEmail, access.rights.roles, access.viewingAs?.kind === 'role', Boolean(access.viewingAs))
  // Historical hours (HIS-05): the report pages (and Team Capacity, CAP-79) read the Azure DevOps items with the history
  // merged in before its cut-off month; every other page (and every write) keeps the Azure DevOps items only.
  const history = useHistory(git)
  const reportAzure = useMemo(() => history.file ? { ...azure, items: withHistory(azure.items, history.file).items } : azure, [azure, history.file])
  const [menuEditor, setMenuEditor] = useState(false)
  // ADM-03, NAV-113: Search the app, from Ctrl K / ⌘ K anywhere.
  const [searchOpen, setSearchOpen] = useState(false)
  useEffect(() => { const onKey = (event: KeyboardEvent) => { if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') { event.preventDefault(); setSearchOpen(true) } }; window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey) }, [])
  const featureSetup = useFeatureSetup(git, azure.creatorEmail)
  const epicSetup = useEpicSetup(git)
  // PIR-19: the PI Review form setup (pi-review-form.json in Git), the built-in form without one.
  const piForm = usePiFormSetup(git)
  // REC-06…REC-08: which of risks, improvements and AI initiatives are on and the fields of their forms (records-setup.json),
  // read at start with the other shared setup; until it is read, and when it cannot be used, everything is as released.
  const recordsSetup = useRecordsSetup(git, azure.isSample)
  // LST-02, LST-08: the built-in lists (shared-lists.json in Git) and the Epic setup's Value lists, for the On-Demand columns.
  const sharedLists = useSharedLists(git)
  // QFC-05: the Formula columns of the view and Release tables (table-formulas.json in Git); QFC-04: who may change them.
  const tableFormulas = useTableFormulas(git)
  const listCatalogEntries = useMemo(() => listCatalog(sharedLists.file, epicSetup.file?.lists ?? []), [sharedLists.file, epicSetup.file])
  // EPS-06: the fetched on-prem data, for the drop-downs of Feature fields that name an on-prem field.
  // DSH-16: the Time Writing hours of the On-Demand Dashboards — Team Capacity's items (with the historical hours) and
  // capacity settings; viewing follows who may see Team Capacity ("Team insights").
  // (the access roles and Azure emails capacityContext reads are set from the policy and the items: renewed with them)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const dashboardHoursSettings = useMemo(() => capacityContext({ capacitySettings: store.state.capacitySettings, resourceProfiles: store.state.resourceProfiles }), [store.state.capacitySettings, store.state.resourceProfiles, access.policy, reportAzure.items])
  const onPremSources = useMemo(() => [...(store.state.releaseSource ? [store.state.releaseSource] : []), ...(store.state.azureSources ?? [])], [store.state.releaseSource, store.state.azureSources])
  // QV-60: my own naming patterns changing redraws the figures.
  useSyncExternalStore(subscribeMyPatterns, myPatternsVersion)
  // STR-01…06: the custom streams from Git; a change redraws the menu, Home and every stream list.
  const customStreams = useCustomStreams(git, access.sampleOwner)
  useStreamsVersion()
  // OND-01…10: the On-Demand pages (CoNQ, and those added), each in the menu by its name.
  // OND-63: Live | Sample per table page and person; the store gives the pages in Sample with their sample rows.
  const dataMode = useDataMode(personalViews)
  const onDemand = useOnDemand(git, dataMode.isSample, listCatalogEntries)
  const tableFormulasEnv = useTableFormulasEnvOf(tableFormulas, { allowed: access.can('layout.defaults'), viewingAs: Boolean(access.viewingAs), connected: git.connected, readOnly: git.readOnly, sample: git.isSample }, onDemand.lookups)
  const [onDemandId, setOnDemandId] = useState(() => { try { return localStorage.getItem('demand-planning-on-demand-page-v1') ?? '' } catch { return '' } })
  const sharedOnDemandPage = onDemand.pages.find((entry) => entry.id === onDemandId) ?? onDemand.pages[0]
  // PGB-02…PGB-11: the menu layout (menu-layout.json): custom groups, group settings, each added page's place, type and
  // co-owners; and the viewer as its rights see them (the work email, the role rights, the Tool Owner right, CON-106).
  const menu = useMenuLayout(git)
  // BKL-55: the Features that track hours per User Story (story-hours.json), for every page.
  const storyHours = useStoryHours(git)
  const viewedEmail = access.viewingAs?.kind === 'person' ? (access.viewingAs.email ?? '').trim().toLowerCase() : access.viewingAs ? '' : access.email
  const viewer: Viewer = { email: viewedEmail, can: access.can, readOnly: access.readOnly, manager: access.sampleOwner || canManagePages(access.policy, access.rights), viewingAs: Boolean(access.viewingAs) }
  // PGB-90…PGB-97 My Playground: the signed-in person's own private pages (never another person's, none in View as); the
  // page components get the private store, layout and rights while one of them is open (the person owns their pages).
  const playground = usePlayground({ git, email: access.email, viewingAs: Boolean(access.viewingAs), layout: menu.layout, sharedIds: [...onDemand.pages.map((entry) => entry.id), ...Object.keys(menu.layout.pages)], views: azure.connectionProfiles, removeView: azure.removeConnection, lookups: onDemand.lookups })
  const privatePage = playground.pages.find((entry) => entry.id === onDemandId)
  const onDemandPage = privatePage ?? sharedOnDemandPage
  const privateViewer: Viewer = { email: access.viewingAs ? '' : access.email.trim().toLowerCase(), can: access.can, readOnly: Boolean(access.viewingAs), manager: true, viewingAs: Boolean(access.viewingAs) }
  const [addPageFor, setAddPageFor] = useState<string | null>(null)
  // NAV-61: ＋ Add page… on Home opens Add page with Show a button on Home ticked (PGB-40).
  const [addFromHome, setAddFromHome] = useState(false)
  const addPageOn = (group: string | null) => { setAddFromHome(false); setAddPageFor(group) }
  // OND-136: the file chosen in Add page → Start from a file, handed to the new page once.
  const [startFile, setStartFile] = useState<{ pageId: string; file: StartFile } | null>(null)
  const startFileUsed = useCallback(() => setStartFile(null), [setStartFile])
  // TVL-01…TVL-36, DSH-17…DSH-19: the Tool Validations master list and the dashboards' data sources (useToolValidationsEnv.ts).
  const { releaseSources, toolValidations, toolDatasetList, dashboardAzure, toolEnv } = useToolValidationsEnv({ store, azure, git, windchill, onDemand, menu, viewer, access, my, personalViews, dataMode, reportAzure, dashboardHoursSettings })
  // OND-73, OND-78, OND-90: who an interactive HTML file is published by; the publish schedules of this computer run while the app
  // is open, each only while the person may still publish the page (the Tool Owner or its co-owners).
  const publisherName = my.self.me.name?.trim() || azure.creatorEmail.trim()
  // OND-96: a dashboard's scheduled run reads its definition from Git; a failed read is a failed run.
  const dash = useModule(dashboardAppCore)
  // NFR-08: the values shown in a ⚙ pop-up (settingSaves.ts) load after the first screen.
  const settingSaves = useModule(settingSavesModule)
  const dashboardOf = async (id: string) => { const core = await loadModule(dashboardAppCore); try { const read = await git.readDashboard(id); return read.text == null ? null : core.parseDashboard(read.text, id).dashboard } catch (failure) { throw new Error(`The dashboard could not be read from Git: ${failure instanceof Error ? failure.message : String(failure)}`) } }
  // OND-79, PUB-19: a scheduled publish waits, uncounted, while the data its figures come from is still loading.
  const dataLoading = !store.ready || azure.busy || git.status === 'loading' || (git.connected && !setupSynced) || !history.loaded
  usePublishScheduler({ store: onDemand, views: personalViews, publishedBy: publisherName, kindOf: (id) => kindOf(menu.layout, id), dashboardOf, ready: Boolean(dash) && !dataLoading && menu.loaded && access.loaded && !access.viewingAs, repo: git.accessScope, hours: (months) => ({ ...dash!.hoursFor(access.sees('insights'), access.sees('insights') ? dash!.hoursLinesCached(reportAzure.items, months, utcToday(), dashboardHoursSettings) : [], dashboardHoursSettings), ...(reportAzure.isSample ? { sample: true } : {}) }), allowed: (id) => viewer.manager || pageRights(viewer, menu.layout, id).owner ? '' : 'You are no longer the Tool Owner or a co-owner of the page: the scheduled publish did not run.' })
  // Who creates new work items (the email on the Time Writing connection) and whether they may assign them to others.
  const assign = { me: azure.creatorEmail.trim().toLowerCase(), canChoose: access.can('azure.createForOthers') }
  // ACT-26, ACT-27: after the Time Writing fetch (and when the items change), the signed-in person's own Month Tasks
  // are brought to their State — Active with hours, Closed once the month's Actuals are locked or the Feature is
  // finished — as a background job in Jobs done. Never in View as, with the sample, without the right or on-premises.
  useMonthTaskStates({ config: azure.config, pat: azure.pat, items: azure.items, email: azure.creatorEmail, locks: dashboardHoursSettings, fetched: azure.lastRefreshed, busy: azure.busy, isSample: azure.isSample || git.isSample, viewingAs: Boolean(access.viewingAs), canWrite: !access.readOnly && access.can('work.state'), locksLoaded: !git.connected || ['synced', 'saving', 'empty'].includes(git.status), onChanged: (changed) => azure.applyWorkItems(changed, 'Month Task states', `Month Task states checked: ${changed.map((item) => `#${item.id} ${item.state}`).join(', ')}.`.slice(0, 300)) })
  // DMS-10…DMS-19: DP milestone Sprints (useDpMilestones.ts).
  const dpMilestoneView = useDpMilestones(store, azure, git, access, my, releaseSources)
  // STR-28: each copy of Digital Platform has its own milestone Sprints (DpCopyMilestones below); DP's view as above.
  const [copyMilestoneViews, setCopyMilestoneViews] = useState<Record<string, DpMilestoneView>>({})
  const onCopyMilestoneView = useCallback((stream: string, view: DpMilestoneView | null) => setCopyMilestoneViews((prev) => {
    if (view ? prev[stream] === view : !(stream in prev)) return prev
    const next = { ...prev }
    if (view) next[stream] = view; else delete next[stream]
    return next
  }), [])
  const dpMilestoneViews = useMemo(() => ({ ...copyMilestoneViews, DP: dpMilestoneView }), [copyMilestoneViews, dpMilestoneView])
  // NAV-42, NAV-46: the start page — Home (the tiles) in the tile view, My dashboard in the classic view.
  const [startView, setStartView] = useState<StartView>(() => loadStartView())
  const [requested, setPageNow] = useState<Page>(() => startPageOf(loadStartView()))
  // ACT-46, ACT-47, ACT-51: with unsaved Time Writing changes (the page's own count, ACT-45) what the person asked for
  // waits for the answer to one question; without them it runs at once. go: what was asked for; why: the reason named.
  const [leaveAsk, setLeaveAsk] = useState<{ go: () => void; why: LeaveCause; count: number; saving: boolean; monthLabel: string; where?: string } | null>(null)
  const leaveGuard = useSyncExternalStore(subscribeLeaveGuard, leaveGuardSnapshot)
  const guarded = (go: () => void, why: LeaveCause) => {
    const guard = leaveGuardSnapshot()
    if (guard && leaveAsks(guard)) setLeaveAsk({ go, why, count: guard.count, saving: guard.saving, monthLabel: guard.monthLabel, where: guard.where }); else go()
  }
  // Every page change asked for by the person passes here (the page already shown: nothing to ask); the app's own
  // page changes use setPageNow (ACT-51).
  // PIR-261: a key of a retired page opens the page that took its place (PI Review Testing → PI Review).
  const setPage = (asked: Page) => { const next = pageFor(asked) ?? 'home'; if (next === page) setPageNow(next); else guarded(() => setPageNow(next), 'page') }
  const switchView = (next: StartView) => guarded(() => { setStartView(saveStartView(next)); setPageNow(startPageOf(next)) }, 'page')
  const [headerSlot, setHeaderSlot] = useState<HTMLDivElement | null>(null)
  // The selected month starts on the current month in UTC (NAV-11, NAV-51), the same for every viewer.
  const [month, setMonthNow] = useState(() => utcMonthKey()!)
  // ACT-47: the header's Month asks first; the control shows the month in use until Discard changes.
  // The month asked for last is kept in a ref, so two steps in one event (‹ pressed twice) count from each other.
  const monthNow = useRef(month)
  useEffect(() => { monthNow.current = month }, [month])
  const setMonth = (value: string | ((current: string) => string)) => { const next = typeof value === 'function' ? value(monthNow.current) : value; if (next !== month) guarded(() => { monthNow.current = next; setMonthNow(next) }, 'month') }
  // The Monthly pack is for the month before the header month (the month presented in the following month's call).
  const monthlyPack = useMonthlyPack(git, previousMonth(month))

  const sampleRequested = useRef(new URLSearchParams(window.location.search).get('sample') === '1')
  useEffect(() => {
    if (!store.ready || !sampleRequested.current) return
    sampleRequested.current = false
    if (!(store.state.azureWorkItems?.length)) void azure.loadSampleData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.ready])
  // Azure DevOps views: connections marked "Show in menu", each in the sidebar and as a tab.
  const views = backlogViews(azure.connectionProfiles, azure.activeConnectionProfileId)
  const timeWriting = timeWritingView(azure.connectionProfiles, azure.activeConnectionProfileId)
  const [viewId, setViewId] = useState(loadBacklogTab)
  const view = views.find((entry) => entry.id === viewId) ?? views[0] ?? timeWriting
  const openView = (id: string) => guarded(() => { setViewId(id); saveBacklogTab(id); setPageNow('board') }, 'page')
  // DOC-12: the profile menu's User guide opens the Tool Documentation page on the user guide (a new mount picks the tab).
  const [docsVisit, setDocsVisit] = useState(0)
  const openUserGuide = () => guarded(() => { try { pageMemory.setItem('demand-planning-docs-tab-v1', 'USER-GUIDE.md') } catch { /* the guide is the first tab anyway */ } setDocsVisit((visit) => visit + 1); setPageNow('docs') }, 'page')
  // HLP-06: Ask the app's "Open in Tool Documentation →" opens a document at its section (the heading's anchor), for that visit only.
  const [docsAt, setDocsAt] = useState({ visit: 0, anchor: '' })
  const openDocAt = (file: string, anchor: string) => guarded(() => { try { pageMemory.setItem('demand-planning-docs-tab-v1', file) } catch { /* this visit only */ } setDocsAt({ visit: docsVisit + 1, anchor }); setDocsVisit((visit) => visit + 1); setPageNow('docs') }, 'page')
  // HLP-01: the Ask the app drawer, loaded with its first opening (NFR-08).
  const [askOpen, setAskOpen] = useState(false)
  // NAV-115: a question handed over by the search.
  const [askFirst, setAskFirst] = useState('')
  const [askedRow, setAskedRow] = useState<string | null>(null)
  const openOnDemand = (id: string) => guarded(() => { setOnDemandId(id); try { localStorage.setItem('demand-planning-on-demand-page-v1', id) } catch { /* this visit only */ } setPageNow('ondemand') }, 'page')
  // Access roles: each menu entry belongs to an area; Settings is always there (each person's own connections and tokens).
  // A page the viewer's roles do not include falls back to the first one they do.
  const areaOf = (id: Page): Area | null => id === 'admin' || id === 'home' || id === 'people' ? null : id === 'board' ? (view.onPrem ? 'release' : 'board') : id === 'windchill' || id === 'brite' ? 'release' : id === 'teamcapacity' || id === 'pulse' || id === 'pireview' ? 'insights' : id === 'mydash' ? 'overview' : id === 'activities' || id === 'actuals' ? 'monthly' : id === 'mypireview' ? 'mywork' : id === 'roles' ? 'docs' : id
  // REC-06: a kind turned off has no page — not in the menu, not on Home, not opened by a link or a remembered choice.
  // CAP-120: the page People needs the right to edit people, as its place in Admin does.
  // ACT-55, ACT-58: last month's actuals, while open and not marked as done; '' hides the page and the message. Not before
  // the shared lock days are read from Git. The mark is the person's own: View as shows the page without it.
  const [, setActualsMarks] = useState(0)
  const locks = capacityContext(store.state), actualsPerson = access.email || my.self.me.name || ''
  const actualsMonth = !my.known || sharedSettingsWait(git, store.state.capacitySettings) ? '' : openActuals(locks, access.viewingAs ? '' : actualsDone(actualsPerson))
  const allowed = (id: Page) => { if (id === 'actuals' && !actualsMonth) return false; if (id === 'home' && startView === 'classic') return false; if (isRecordsPage(id) && !recordsSetup.setup[id].on) return false; if (id === 'people') return access.can('people.edit'); const area = areaOf(id); return area == null || access.sees(area) }
  const page = allowed(requested) ? requested : pages.find((entry) => allowed(entry.id))?.id ?? 'admin'
  // NAV-45: count the page opened, unless the person turned My page usage off (this browser only).
  // TOUR-08: the pages the guided tour opens are not counted as visits.
  const touring = useRef(false)
  // The page shown while the access roles are still read is a stand-in: not counted.
  const accessRead = access.loaded
  useEffect(() => { if (accessRead && !touring.current) import('./usageCounts').then((usage) => usage.recordVisit(page)).catch(() => undefined) }, [page, accessRead])
  const meta = pageMeta(page)
  // Windchill exports, each in the sidebar under Release Details ('' = the import page).
  const windchillViews = windchill.views.filter((entry) => entry.exportFile && entry.showInMenu)
  const [windchillId, setWindchillId] = useState('')
  const windchillView = windchillViews.find((entry) => entry.id === windchillId)
  // "＋ ECP" / "＋ S&S IT" (not imported yet) open the import named after that stream, so the export lands on it (CON-85).
  const [windchillFor, setWindchillFor] = useState('')
  // UI-57: the team's date and number format is set for the shared format helpers before the pages render with it.
  const tableDesign = useMemo(() => { const design = normalizeTableDefaults(store.state.tableDefaults); setDisplayFormat(design); return design }, [store.state.tableDefaults])
  // MOV-01, MOV-03: where the app now lives (Admin → App address), read from Git; the notice and the download links follow it.
  const [appLocation, setAppLocation] = useAppLocation(git.connected ? git.readAppLocation : null, git.accessScope ?? '')
  const appLocationValue = useMemo(() => ({ location: appLocation, setLocation: setAppLocation }), [appLocation, setAppLocation])
  // UI-47, UI-53, UI-54: the pop-up and drawer widths of Admin → Design defaults (% of the window with limits), for every
  // Modal and Drawer (they are portalled to <body>, so on the root).
  const widthsCss = widthSizes.map((size) => widthCss(tableDesign[size])).join('|')
  // eslint-disable-next-line react-hooks/exhaustive-deps -- set again when one of the widths changes
  useEffect(() => { const root = document.documentElement.style; for (const size of widthSizes) root.setProperty(widthVariable[size], widthCss(tableDesign[size])) }, [widthsCss])
  // NAV-50, UI-58: the page margins and border — the person's own (Look & feel, applied at once when changed there), else
  // the team default of Admin → Design defaults → Page layout, else the built-in one.
  const teamLayout = JSON.stringify(tableDesign.pageLayout)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- applied again when the team default changes
  useEffect(() => { applyPageLayout(effectivePageLayout(loadOwnPageLayout(), tableDesign.pageLayout)) }, [teamLayout])
  // UI-59: a Documentation link (a fixed rule of Design defaults) opens the Tool Documentation page on its section, as Ask the
  // app's does (openDocAt, HLP-06: through the leave guard).
  useEffect(() => { const go = (event: Event) => { const { file, section } = (event as CustomEvent<DocsTarget>).detail; openDocAt(file, section) }; window.addEventListener(openDocsEvent, go); return () => window.removeEventListener(openDocsEvent, go) })
  const openWindchill = (id: string, stream = '') => guarded(() => { setWindchillId(id); setWindchillFor(id ? '' : stream); setPageNow('windchill') }, 'page')
  // Views shown in the menu that are not the Time Writing backlog nor a default stream: listed under "Other views".
  // NAV-63: the views that are sources of Tool Validations are listed under Release Details, after Tool Validations.
  const others = otherMenuViews(views, azure.connectionProfiles, windchillViews, toolSourceRefs(toolValidations.shown.sources))
  const isOther = page === 'board' ? others.azure.some((entry) => entry.id === view.id) : page === 'windchill' && Boolean(windchillView) && others.windchill.some((entry) => entry.id === windchillView?.id)
  // Menu headings and sub-lists can be collapsed; which ones are closed is remembered in this browser.
  // Phones: the sidebar is an off-canvas menu opened from the top bar; it closes on a choice, on Escape or on the backdrop.
  const [navOpen, setNavOpen] = useState(false)
  // UI-16, NAV-37, NAV-52, NAV-53: the side menu folded to icons and its collapsed headings (useSidebarState.ts).
  const { menuMini, toggleMenuMini, collapsed, setCollapsed, saveCollapsed, toggleNav } = useSidebarState()
  useEffect(() => { setNavOpen(false) }, [page, viewId, windchillId, onDemandId])
  useEffect(() => { if (!navOpen) return; const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setNavOpen(false) }; window.addEventListener('keydown', close); return () => window.removeEventListener('keydown', close) }, [navOpen])
  // The phone menu takes the focus when it opens and gives it back to ☰ when it closes (the guided tour keeps its own).
  const menuButton = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!navOpen || touring.current) return
    const button = menuButton.current
    const frame = requestAnimationFrame(() => document.querySelector<HTMLElement>('.sidebar nav button')?.focus())
    return () => { cancelAnimationFrame(frame); const at = document.activeElement; if (!at || at === document.body || at.closest('.sidebar')) button?.focus() }
  }, [navOpen])
  // PGB-04: the menu groups — the built-in ones, with the custom groups of the menu layout after On-Demand (PGB-44: in
  // the order the Tool Owner set).
  const customGroups = menuGroups(menu.layout).filter((group) => !group.builtIn)
  // PGB-44, PGB-45: Customize menu lists the groups in the menu's order, a group's pages of the tool in its page order.
  const inMenuOrder = <T extends { id: string; group: string }>(list: T[]): T[] => {
    const groupRank = ['Home', ...menuGroups(menu.layout).map((group) => group.name), 'Settings']
    const pageRank = (entry: T) => { const id = builtInGroupOf(entry.group) || menuGroups(menu.layout).find((group) => group.name === entry.group)?.id; const at = id ? builtInPagesOf(menu.layout, id).findIndex((item) => item.id === entry.id) : -1; return at < 0 ? 999 : at }
    const rankOf = (group: string) => { const at = groupRank.indexOf(group); return at < 0 ? groupRank.length : at }
    return list.map((entry, index) => ({ entry, index })).sort((a, b) => rankOf(a.entry.group) - rankOf(b.entry.group) || pageRank(a.entry) - pageRank(b.entry) || a.index - b.index).map(({ entry }) => entry)
  }
  // PGB-50: the names the Tool Owner gave the pages of the tool, for the menu, Home and the top bar (registry menuLabel).
  setMenuNames(Object.fromEntries(Object.entries(menu.layout.builtInPages ?? {}).flatMap(([id, edit]) => edit.name ? [[id, edit.name]] : [])))
  const groupNameOf = (id: string) => findGroup(menu.layout, id)?.name ?? 'On-Demand'
  // PGB-04: the added pages of a group that the viewer sees — the On-Demand area (all added pages share it, CON-103) —
  // less the ones hidden in their own menu (MYD-08: "On-Demand" hides them all).
  const addedPages = (groupId: string) => !allowed('ondemand') || personalViews.menu.hidden.includes('ondemand') ? [] : pagesOfGroup(menu.layout, onDemand.pages, groupId).filter((entry) => !personalViews.menu.hidden.includes(`ondemand:${entry.id}`) && !isHidden(menu.layout, entry.id))
  // PGB-15…PGB-17: every page name in the menu, for the unique-name check of the page dialogs; an added page whose name
  // another page also has (two saves at the same time, or older files in Git) shows its group in the menu.
  const menuNames: MenuPageName[] = [
    ...pages.filter((item) => !item.hidden && item.id !== 'ondemand' && item.id !== 'admin' && item.id !== 'board').map((item) => ({ key: `page:${item.id}`, name: item.label, group: item.group === 'Home' ? 'Home' : item.group })),
    ...settingsPages.map((item) => ({ key: `admin:${item.key}`, name: item.label, group: 'Admin' })),
    ...allStreams().map((stream) => ({ key: `stream:${stream.name}`, name: labelOf(stream), group: 'Release Details' })),
    ...onDemand.pages.map((entry) => ({ key: `ondemand:${entry.id}`, name: entry.name, group: groupNameOf(placementOf(menu.layout, entry.id).group) })),
  ]
  const duplicateNames = duplicatePageNames(menuNames)
  // PGB-18: the people co-owners are picked from — everyone Assigned To fetched work (CAP-51), with their work email,
  // the members of the Time Writing team read at start (PGB-21) and the people given app roles by work email.
  const ownerPeople = knownPeople(azure.items, [...(azure.isSample ? [] : teamPeople), ...Object.keys(access.policy?.members ?? {}).map((email) => ({ name: email, email }))])
  const addedLabel = (entry: { id: string; name: string }) => menuLabel({ key: `ondemand:${entry.id}`, name: entry.name, group: groupNameOf(placementOf(menu.layout, entry.id).group) }, duplicateNames)
  const addedLinks = (groupId: string): HomeLink[] => addedPages(groupId).map((entry) => ({ key: `ondemand:${entry.id}`, label: addedLabel(entry), icon: placementOf(menu.layout, entry.id).icon, open: () => openOnDemand(entry.id) }))
  // SMP: with the synthetic sample ＋ Add page keeps the page in this browser (useOnDemand, useMenuLayout), so Git is not needed.
  const menuGitReason = git.isSample ? '' : gitReasonOf(git)
  // Settings pages (SET-14): one menu entry each; opening one on a given section (e.g. Stream mapping) shows that
  // section. The page is remounted so it picks up the section asked for.
  const [settingsAsked, setSettingsTab] = useState<SettingsTab>(readSettingsTab)
  // CON-94, SET-27: a page the viewer may not see (Capacity & time without any of its rights) opens the Overview, header included.
  const settingsTab = shownSettingsTab(settingsAsked, access.can)
  const [settingsVisit, setSettingsVisit] = useState(0)
  const [adminDraft, setAdminDraft] = useState<AdminDraft>()
  useEffect(() => { if (page !== 'admin') setAdminDraft(undefined) }, [page])
  // SET-15: an older page or section opens where it lives now.
  // NAV-105: a page opened on one of its tabs (a Documentation document is one too); SET-80: PI Review setup is such a tab.
  const [pageVisit, setPageVisit] = useState(0)
  const openPageTab = (target: Page, tab: string) => target === 'docs' ? openDocAt(tab, '') : guarded(() => { askTab(target, tab); setPageVisit((visit) => visit + 1); setPageNow(target) }, 'page')
  const tabAllowed = (entry: PageTabEntry) => allowed(entry.page) && (entry.needs ?? []).every((need) => access.can(need))
  const settingsPageAllowed = (tab: string) => tab === piSetupTab ? allowed('pireview') && access.can('pireview.setup') : allowed('admin') && settingsPagesFor(access.can).some((entry) => entry.key === tab)
  const openSettings = (asked: SettingsTab, askedSection?: string, child?: { page: SubSectionsKey; key: string }, draft?: AdminDraft) => { const { tab, section } = resolveSettings(asked, askedSection); if (tab === piSetupTab) openPageTab('pireview', section ? `setup:${section}` : 'setup'); else guarded(() => { setAdminDraft(draft); if (section) saveSettingsSection(tab, section); if (child) saveSettingsSection(child.page, child.key); saveSettingsTab(tab); setSettingsTab(tab); setSettingsVisit((visit) => visit + 1); setPageNow('admin') }, 'page') }
  // Azure DevOps connections: the Stream mapping section of Admin → Streams.
  const openConnection = () => openSettings('connections', 'mapping')
  // Get started: the setup steps with their live status; the pop-up opens by itself while a required step is open,
  // unless dismissed in this browser. The Setup button in the top bar reopens it.
  // CON-258: one step per row of the shared connections list, in its order.
  useSyncExternalStore(subscribePresets, presetsVersion)
  const gitPlace = { ...defaultGitRepository, ...git.config }
  const connectionRows = setupRows(store.state.setupLinks?.connections, usedServers(azure.connectionProfiles, connectionPresets), { where: `${gitPlace.owner}/${gitPlace.repo}` }, { github: 'https://github.com/settings/personal-access-tokens/new', ...(azure.config?.organization ? { azure: `https://dev.azure.com/${encodeURIComponent(azure.config.organization)}/_usersSettings/tokens` } : {}), ...store.state.setupLinks })
  const ownProfile = my.me.name ? profileOf(my.me.name, capacityContext(store.state)) : undefined
  const steps = setupSteps({
    gitConnected: git.connected, gitReadOnly: git.readOnly,
    connections: connectionRows, tokens: connectionRows.filter((row) => row.type === 'ado' && (hasServerPat(row.key) || (row.timeWriting && Boolean(azure.pat.trim())))).map((row) => row.key), email: azure.creatorEmail.trim(),
    fetched: azure.items.length > 0 && !azure.isSample, sample: azure.isSample,
    region: ownProfile?.role ? ownProfile.region : undefined, canManage: access.can('people.edit'),
    fetchProblem: azure.fetchProblem?.kind, organizations: savedCloudOrganizations(),
  })
  // NAV-103: a token saved before its connection was known is taken over once when the connection (or its preset) arrives,
  // as if it was saved now: the connection is set up and the email is read. A refusal leaves the step open.
  const earlyToken = useRef(false), timeWritingKey = connectionRows.find((row) => row.timeWriting)?.key ?? ''
  const awaitsConnection = !timeWritingKey && savedCloudOrganizations().length > 0
  useEffect(() => {
    if (awaitsConnection) { earlyToken.current = true; return }
    if (!earlyToken.current || !timeWritingKey) return
    earlyToken.current = false
    const token = loadServerPat(timeWritingKey)
    if (token) azure.saveToken(timeWritingKey, token).catch(() => { /* the step stays open and takes a new token */ })
  }, [awaitsConnection, timeWritingKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const openSteps = requiredOpen(steps)
  const [guideOpen, setGuideOpen] = useState(false)
  // NAV-102: switched off for everyone in My settings → Connections: it then opens from the Setup button only.
  const guideOff = store.state.setupLinks?.guideOff === true
  const [guideAuto, setGuideAuto] = useState(() => { try { return localStorage.getItem(guideKey) !== 'dismissed' } catch { return true } })
  // TOUR-01…TOUR-03, TOUR-09: the guided tour. It starts by itself on the very first open (the flag not set, Get started
  // not dismissed, no required step done), before Get started, which waits for it (TOUR-02); Take the tour starts it again.
  // When it ends the app is back on the page it started from.
  const [tour, setTour] = useState<{ from: Page } | null>(null)
  const [tourPending, setTourPending] = useState(() => { try { return tourStartsByItself({ flag: readTourFlag(), guide: localStorage.getItem(guideKey), requiredDone: 0 }) } catch { return false } })
  const requiredDone = steps.filter((step) => step.required && step.state === 'done').length
  // ACT-51: Take the tour opens other pages, so it asks first; the pages it then opens (openTourPage) and the page it
  // returns to (endTour) do not ask again.
  const startTour = () => guarded(() => { markTourSeen(); touring.current = true; setGuideOpen(false); setTour({ from: requested }) }, 'tour')
  const tourReady = tourPending && store.ready && git.status !== 'loading'
  useEffect(() => {
    if (!tourReady) return
    setTourPending(false)
    // ACT-51: never over unsaved Time Writing changes — it stays unseen and starts with the next start of the app.
    if (leaveAsks()) return
    if (tourStartsByItself({ flag: readTourFlag(), guide: guideAuto ? null : 'dismissed', requiredDone })) { markTourSeen(); touring.current = true; setTour({ from: requested }) }
  }, [tourReady, guideAuto, requiredDone, requested])
  // The page shown again at the end is not counted as a visit either: the flag is cleared after that render (TOUR-08, TOUR-09).
  const endTour = () => { if (tour) setPageNow(tour.from); setTour(null); setNavOpen(false) }
  useEffect(() => { if (!tour) touring.current = false }, [tour])
  const openTourPage = useCallback((next: Page) => setPageNow(next), [])
  const tourMenu = useCallback((open: boolean) => setNavOpen(open), [])
  useEffect(() => { if (store.ready && guideAuto && !guideOff && !tourPending && !tour && openSteps > 0 && git.status !== 'loading') { setGuideOpen(true); setGuideAuto(false) } }, [store.ready, guideAuto, guideOff, tourPending, tour, openSteps, git.status])
  // NAV-41: when the Time Writing data cannot be fetched (token missing, wrong or expired, no connection), Get started
  // opens with the reason — also after "Don't show again automatically" — once per failure; after the tour (TOUR-02).
  const problemAt = azure.fetchProblem?.at
  const problemShown = useRef<string | number | undefined>(undefined)
  useEffect(() => { if (problemAt && !guideOff && !azure.isSample && !tour && problemShown.current !== problemAt) { problemShown.current = problemAt; setGuideOpen(true) } }, [problemAt, guideOff, azure.isSample, tour])
  const dismissGuide = () => { try { localStorage.setItem(guideKey, 'dismissed') } catch { /* this visit only */ } setGuideOpen(false) }
  const pageProps = { store, month, setMonth }
  // PIR-13, PIR-17, PIR-18: what posting a PI review needs (PI Review, My PI Review, the Close pop-up).
  // CON-114, PIR-31: who may change the PI Review form setup, and why not.
  const piFormBlock = formSetupBlock({ viewingAs: access.viewingAs ? viewAsLabel(access.viewingAs) : '', readOnly: access.readOnly, can: access.can }, git, piForm)
  // CON-115, LST-12: who may change the built-in lists (the right, or a page co-owner) and the setup the panel needs.
  const listsViewer = { email: viewedEmail, viewingAs: access.viewingAs ? viewAsLabel(access.viewingAs) : '', readOnly: access.readOnly, can: access.can }
  const timeWritingServer = azure.config ? collectionUrl(azure.config) : ''
  const listsEnv: SharedListsEnv = {
    store: sharedLists, block: listsBlock(listsViewer, ownsAPage(menu.layout, viewedEmail), git, sharedLists), removeBlock: (usedBy) => removeListBlock(listsViewer, git, sharedLists, usedBy, { loaded: onDemand.loaded, unread: onDemand.errors.length }),
    by: my.self.me.name?.trim() || 'someone', // LST-04: a display name only, never the work email
    connection: azure.config ? { server: timeWritingServer, project: azure.config.project, team: azure.config.team } : null,
    patFor: (server) => serverPatKey(server) === serverPatKey(timeWritingServer) && azure.pat.trim() ? azure.pat.trim() : loadServerPat(serverPatKey(server)),
    usage: (ref) => listUsage(onDemand.pages, ref),
    rowsWith: (ref, names) => onDemand.pages.reduce((sum, page) => sum + page.rows.filter((row) => page.columns.some((column) => column.list === ref && valuesOf(row.cells[column.id]).some((value) => names.includes(value)))).length, 0),
  }
  // PIR-70: the in-app write guard learns the Product Owner of each fetched work item's Epic (the shared Epic setup in Git).
  useEffect(() => { const byId = new Map(azure.items.map((item) => [item.id, item])); guardEpicOwners((id) => featureOwner(epicSetup.file, azure.items, byId.get(id), byId)?.email ?? '') }, [azure.items, epicSetup.file])
  // DSC-01…DSC-09: the PI review store's Git storage — writable only with a token that can write, not with the sample, not
  // in View as (DSC-06).
  const reviewGit: PiReviewGit | undefined = git.connected && git.config ? { ...git.piReviewGit, scope: `${git.config.owner}/${git.config.repo}@${git.config.branch}:${git.config.path}`, writeBlock: access.viewingAs ? `Viewing as ${viewAsLabel(access.viewingAs)}: nothing is saved to Git.` : gitReasonOf(git).replace(' to change the pages and the menu; they are shared through Git', '') } : undefined
  const reviewEnv: ReviewEnv = { email: access.email, name: my.self.me.name ?? '', viewingAs: access.viewingAs ? viewAsLabel(access.viewingAs) : '', isSample: azure.isSample, config: azure.config, pat: azure.pat, items: azure.items, addAudit: store.addAudit, formSetup: piForm.setup, formWait: formWaitOf(piForm), openFormSetup: () => openSettings('pireview', 'form'), reviewGit }
  // DSC-10: the weekly check of the PI reviews — at app start, on any page, once per page load, after the fetched data and
  // Git storage were read, only when the app can read the Time Writing connection and write Git; in the background
  // (Background jobs), loaded on demand (NFR-08).
  const weeklyStarted = useRef(false)
  const weeklyEnv = useRef(reviewEnv)
  useEffect(() => { weeklyEnv.current = reviewEnv })
  const weeklyReady = store.ready && !azure.busy && azure.items.length > 0 && !azure.isSample && Boolean(azure.config && azure.pat.trim()) && !access.viewingAs && Boolean(reviewGit && !reviewGit.writeBlock) && git.status !== 'loading'
  useEffect(() => {
    if (!weeklyReady || weeklyStarted.current) return
    weeklyStarted.current = true
    const env = weeklyEnv.current, absenceEpicId = capacityContext(store.state).absenceEpicId
    void Promise.all([import('./piReviewStore'), import('./azureDevOps')]).then(([storeModule, ado]) => storeModule.startWeeklyCheck(env, { absenceEpicId, iterations: () => env.config ? ado.readAzureIterations(env.config, env.pat) : Promise.resolve(null), read: (id) => ado.readDiscussion(env.config!, env.pat, id), rateWait: ado.rateLimitWait, run: runInBackground })).catch(() => { /* the next start tries again */ })
  }, [weeklyReady]) // eslint-disable-line react-hooks/exhaustive-deps
  const storageLabel = store.cache.status === 'error' ? '⚠ Not saved locally' : store.cache.status === 'saving' ? '◌ Saving locally' : '○ Local IndexedDB'
  const buildStatus = <Suspense fallback={null}><BuildStatus pending={store.hasPendingSave} failed={store.ready && store.cache.status === 'error'} busy={azure.busy} preview={Boolean(azure.preview)} details={<p className="storage-line" title="Where app data is saved"><strong>Data saved:</strong> {storageLabel}</p>} onBackup={store.ready ? () => exportStateJson({ ...store.state, azureWorkItems: mergeAzureWorkItems(store.state.azureWorkItems ?? [], azure.preview?.items ?? []), ...(azure.preview ? { azureBacklogScope: azure.preview.scope } : {}) }) : undefined} /></Suspense>

  // NAV-43, NAV-53, NAV-55, PGB-04: the Home tiles (appHomeTiles.ts).
  // NAV-108, MYD-08: a pinned page, for the menu and the Home cards (pinnedEntries.ts).
  const pinnedEntry = pinnedEntriesOf({ windchillViews, profiles: azure.connectionProfiles, views, others, sees: access.sees, allowed, onDemand, menu, groupNameOf, setPage, openView, openWindchill, openOnDemand })
  // NAV-114: the items the search may find — all for who sees the backlogs, their own for who sees My Tasks only (as MYD-16).
  const searchableItems = !searchOpen ? [] : access.sees('board') ? azure.items : access.sees('mywork') ? ownItems(azure.items, my.me) : []
  const { homeTiles, homePageButtons, homeCards } = homeTilesOf({ pinnedEntry, ownPins: personalViews.ownPins, ownCards: personalViews.ownCards, roleHome: personalViews.roleHome, allowed, setPage, access, azure, my, onDemand, menu, windchillViews, views, timeWriting, customGroups, openView, openConnection, openWindchill, openSettings, addedLinks, openPageTab, tabAllowed })

  // ACT-22, NAV-49: the top bar's and the footer's real heights (useBarHeights.ts).
  const { topbarRef, footerRef } = useBarHeights(store.ready)
  // NAV-47: the person picker in the top bar, on the person-based pages only (My dashboard always shows you).
  // ACT-48: Time Writing starts empty for every month and person — the month, the name chosen in the Person picker
  // and the person viewed as (what the person chose, never a value derived from loaded data, so nothing typed is
  // dropped by a fetch). The page is mounted anew for each, and a running save holds its rows only in its own.
  const timeWritingScope = `${page === 'actuals' ? actualsMonth : month}|${my.chosenName}|${viewAs?.kind === 'person' ? viewAs.email || viewAs.name : ''}`
  // ACT-58: from the page itself, unsaved hours are asked about first, and Time Writing opens instead.
  const actualsAreDone = () => { const mark = () => { markActualsDone(actualsPerson, actualsMonth); setActualsMarks((count) => count + 1) }; if (page === 'actuals') guarded(() => { mark(); setPageNow('activities') }, 'page'); else mark() }
  // The question shows the count as it is now (a running save may write a row meanwhile), else as it was when asked.
  const leaveNow = leaveGuard && leaveAsks(leaveGuard) ? leaveGuard : leaveAsk ?? { count: 0, saving: false, monthLabel: '', where: undefined }
  const personPage = page === 'activities' || page === 'actuals' || page === 'mywork' || page === 'bulk'
  // NAV-48: the profile menu (top right).
  // RSK-01: Record Risk — on Home, and in the profile menu in the classic view, which has no Home.
  const [riskOpen, setRiskOpen] = useState(false)
  // PIR-214: the start pop-ups wait for each other — the risk question (RSK-10) and the PI review reminder.
  const [riskAsking, setRiskAsking] = useState(false)
  const [reminderShown, setReminderShown] = useState(false)
  const [broadcastShown, setBroadcastShown] = useState(false)
  // PIR-221: the move pop-up after the PI Review meeting — a start pop-up too (the risk question waits for it).
  const [moveShown, setMoveShown] = useState(false)
  // PIR-214, PIR-215: Open My PI Review of the reminder — the page opened afresh (on the closing PI the reminder set).
  const [myPirVisit, setMyPirVisit] = useState(0)
  const openMyPiReview = () => guarded(() => { setMyPirVisit((visit) => visit + 1); setPageNow('mypireview') }, 'page')
  // PIR-230…PIR-233: the Scrum Master completion pop-up — a start pop-up too (the risk question waits for it); its Open PI
  // Review opens PI Review afresh (on the PI and the Summary tab the pop-up set).
  const [completionShown, setCompletionShown] = useState(false)
  const openPiReviewSummary = () => guarded(() => { setPageVisit((visit) => visit + 1); setPageNow('pireview') }, 'page')
  // RSK-10, PIR-214: the guided tour, Get started, the Streams update prompt or the start-up read of Git is open or about
  // to open: the start pop-ups wait.
  const startPopupsWait = !store.ready || Boolean(tour) || tourPending || guideOpen || (guideAuto && !guideOff && openSteps > 0) || loadRunning || (!streamsSkipped && (streamsDue || Boolean(streamsRun.failed))) || !setupSynced || git.status === 'loading'
  const popupsWait = startPopupsWait || riskAsking || riskOpen
  // PIR-214, PIR-221, PIR-233: the PI review pop-ups need the board's items and a known person.
  const reviewPopups = Boolean(store.ready && !access.viewingAs && !azure.isSample && azure.config && azure.pat.trim() && azure.items.length > 0 && my.self.known)
  // IMP-01, AII-01: Record Improvement and Record AI Initiative, right after it; each opens the pop-up of its kind.
  const [recordAsked, setRecordOpen] = useState<'' | 'improvements' | 'initiatives'>('')
  // REC-06: only the kinds turned on (everyone records: no menu area is needed, REC-04).
  const recordsOn = recordsSetup.setup
  // REC-06: a kind turned off while its pop-up is open closes it.
  // PSN-01: the monthly snapshot of Pulse Check — once per page load, by someone who may save it, after the fetched data, the
  // Historical hours, the On-Demand pages and Git storage were read; in the background, loaded on demand (NFR-08).
  const snapshotStarted = useRef(false)
  // PSN-10: the group and the name a page has in the menu.
  const snapshotPlace: SnapshotBase['place'] = (key) => {
    const added = key.startsWith('page:') ? onDemand.pages.find((entry) => `page:${entry.id}` === key) : undefined
    if (added) return { group: groupNameOf(placementOf(menu.layout, added.id).group), page: added.name }
    const own = pages.find((entry) => entry.id === key)
    return own && { group: editableBuiltIn(own.id) ? groupNameOf(builtInGroupOfPage(menu.layout, own)) : own.group, page: builtInMenuLabel(own.id) }
  }
  const snapshotBase: SnapshotBase = { state: store.state, items: reportAzure.items, profiles: azure.connectionProfiles, windchill, people: azure.isSample ? undefined : teamPeople.map((person) => person.name), onDemand: onDemand.pages.filter((entry) => !isDashboard(menu.layout, entry.id)), records: recordsSetup.setup, by: saverName || saverEmail, place: snapshotPlace }
  const snapshotReady = store.ready && !azure.busy && azure.items.length > 0 && !azure.isSample && !git.isSample && !access.viewingAs && !access.readOnly && access.can('pulse.snapshot') && git.connected && !git.readOnly && git.status !== 'loading' && setupSynced && history.loaded && onDemand.loaded && recordsSetup.loaded
  const snapshotNow = useRef({ base: snapshotBase, git })
  useEffect(() => { snapshotNow.current = { base: snapshotBase, git } })
  useEffect(() => {
    if (!snapshotReady || snapshotStarted.current) return
    snapshotStarted.current = true
    const { base, git: storage } = snapshotNow.current
    void import('./pulseSnapshotSave').then((saver) => saver.startMonthlySnapshot(storage, base)).catch(() => { /* the next start tries again */ })
  }, [snapshotReady])
  const recordOpen = recordAsked && recordsOn[recordAsked].on ? recordAsked : ''
  const recordActions = [
    ...(recordsOn.risks.on ? [{ key: 'risk', label: 'Record Risk', icon: '＋', detail: 'Record a risk you see in the projects you work on; the team sees all risks', onClick: () => setRiskOpen(true) }] : []),
    ...(recordsOn.improvements.on ? [{ key: 'improvement', label: 'Record Improvement', icon: '＋', detail: 'Record where you see scope for improvement; the team sees all improvements', onClick: () => setRecordOpen('improvements') }] : []),
    ...(recordsOn.initiatives.on ? [{ key: 'initiative', label: 'Record AI Initiative', icon: '＋', detail: 'Record an AI initiative — the tool, how far it is and what it brings; the team sees all AI initiatives', onClick: () => setRecordOpen('initiatives') }] : []),
  ]
  // REC-01: a save from a Record pop-up makes the page of its kind read its file again.
  const [recordsVersion, setRecordsVersion] = useState(0)
  const recorded = () => setRecordsVersion((version) => version + 1)
  // REC-03: "See all …" for the people who may open the kind's page.
  const seeAll = (kind: 'risks' | 'improvements' | 'initiatives') => allowed(kind) ? () => setPage(kind) : undefined
  // REC-05: the manage permission of each kind (the viewed rights in View as).
  const manageOf = { risks: access.can('risks.manage'), improvements: access.can('improvements.manage'), initiatives: access.can('initiatives.manage') }
  const recordsEnv: RecordsSetupEnv = {
    store: recordsSetup, by: saverName,
    blocked: access.viewingAs ? 'Viewing as someone else: read only — nothing is saved.' : azure.isSample || git.isSample ? 'Synthetic sample data is loaded. Saving to Git is disabled.' : !git.connected ? 'Connect Git storage (My settings → Connections) to change the setup: it is shared with the team through Git.' : git.readOnly ? 'View only: your Git token can read but not save.' : writeBlockedReason(access.readOnly, access.can('storage.shared') ? [] : ['storage.shared'], 'in Git'),
    addAudit: (detail) => store.addAudit({ actor: auditActor(), action: 'Records setup', entity: 'Records setup', entityId: 'records-setup.json', detail }),
    // RCF-06: the fields of each kind — changed by the holders of its manage permission, in its own data file.
    git, viewingAs: Boolean(access.viewingAs), isSample: azure.isSample || git.isSample, manage: manageOf, people: my.people,
    manageBlocked: (kind) => writeBlockedReason(access.readOnly, manageOf[kind] ? [] : [`${kind}.manage` as const], 'in Git'),
    addFieldsAudit: (kind, detail) => store.addAudit({ actor: auditActor(), action: 'Record fields', entity: 'Record fields', entityId: kind, detail }),
  }
  // HLP-05, HLP-06: where Ask the app's answers may send the person — only the pages and Settings sections they can open.
  const canSeeSetting = (action: Parameters<typeof access.can>[0]) => access.can(action) || (action === 'lists.manage' && ownsAPage(menu.layout, viewedEmail))
  const canUseAdminAction = (action: Parameters<typeof access.can>[0]) => action === 'streams.manage' ? access.canManageStreams : canSeeSetting(action)
  const canAddPage = allowed('ondemand') && !access.viewingAs && !access.readOnly && (groupsForAdding(viewer, menu.layout).length > 0 || viewer.manager)
  const askNav = {
    can: canUseAdminAction,
    edit: (setting: SettingId, stream?: string) => setSettingsAt({ key: 'ask-admin', list: false, setting, stream }),
    launch: {
      broadcastDraft: () => openSettings('pages', 'broadcasts', undefined, 'broadcastDraft'),
      listDraft: () => openSettings('epics', 'lists', undefined, 'listDraft'),
    },
    context: { page, viewingAs: Boolean(access.viewingAs), readOnly: access.readOnly, sample: azure.isSample, hasItems: azure.items.length > 0, gitReadOnly: git.readOnly, gitConnected: git.connected, scopeHidden: azure.needsScopedRefresh },
    canOpen: (target: AskTarget) => target.kind === 'page' ? allowed(target.page) : settingsPageAllowed(target.tab) && Boolean(settingsDestination(target.tab, target.section, canSeeSetting)),
    open: (target: AskTarget) => {
      if (target.kind === 'page') return target.tab ? openPageTab(target.page, target.tab) : setPage(target.page)
      const destination = settingsDestination(target.tab, target.section, canSeeSetting)
      if (destination) openSettings(target.tab, destination.section, destination.child)
    },
    ...(allowed('docs') ? { openDoc: openDocAt } : {}),
  }
  const profileActions: ProfileAction[] = [
    { key: 'my', label: mySettingsLabel, icon: '⚙', onClick: () => openSettings('my') },
    { key: 'look', label: lookLabel, icon: '◧', detail: 'Page margins and border, theme, start view and menu', onClick: () => openSettings('look') },
    { key: 'view', label: startView === 'tiles' ? 'Classic view' : 'Tile view', icon: startView === 'tiles' ? '☰' : '⌂', detail: startView === 'tiles' ? 'Open on My dashboard, without Home (the classic view)' : 'Open on Home, the tiles of every area', onClick: () => switchView(startView === 'tiles' ? 'classic' : 'tiles') },
    ...(startView === 'classic' ? recordActions : []),
    ...(access.canViewAs ? [{ key: 'viewas', label: 'View as…', icon: '👁', onClick: () => setViewAsOpen(true) }] : []),
    { key: 'search', label: 'Search the app', icon: '⌕', detail: 'Ctrl K', onClick: () => setSearchOpen(true) },
    { key: 'menu', label: 'Customize menu', icon: '☰', onClick: () => setMenuEditor(true) },
    { key: 'tour', label: 'Take the tour', icon: '▸', detail: 'A short tour of the app on its real pages; it changes nothing', onClick: startTour },
    ...(allowed('docs') ? [{ key: 'guide', label: 'User guide', icon: '?', detail: 'How to use the app, with screenshots and short clips', onClick: openUserGuide }, { key: 'faq', label: 'Troubleshooting', icon: '!', detail: 'Common problems and what to do', onClick: () => openDocAt('USER-GUIDE.md', troubleshootingAnchor) }] : []),
  ]
  // GIT-18: newer data in Git, shown on the page in use only when that page's data changed (the others keep theirs for
  // when they are opened); the menu layout and the views are loaded quietly. A page key: the page's id, 'admin:<tab>',
  // or 'ondemand:<page id>' for an added page.
  const privateOpen = page === 'ondemand' && Boolean(privatePage)
  const pageKey = page === 'ondemand' && onDemandPage ? `ondemand:${onDemandPage.id}` : page === 'admin' ? `admin:${settingsTab}` : page
  // BRD-21: the pages a broadcast's link can open — every page of the menu: the built-in pages, the Release Details and
  // Other views entries (by the menu's pin keys, MYD-36) and the added pages (ondemand:<id>), with their menu groups.
  // Each person's link opens it as their menu does; a page they cannot open, or no longer in the app, says why.
  const releaseLinks = releasePins({ windchillViews, profiles: azure.connectionProfiles, views, others, sees: () => true })
  // BRD-37: and the Admin pages (admin:<tab>, as the menu's Admin group lists them), every entry in the menu's order — the
  // groups as the Tool Owner ordered them (PGB-44), a group's built-in pages in its page order (PGB-45), its added pages
  // as pagesOfGroup orders them (less those hidden for everyone, PGB-19, as the menu), Admin last.
  const linkPages: LinkPage[] = inMenuOrder([
    ...pages.filter((item) => !item.hidden && item.id !== 'admin' && item.id !== 'ondemand' && item.id !== 'board').map((item) => ({ id: item.id as string, key: item.id as string, label: item.label, group: item.group as string })),
    ...releaseLinks.map((pin) => ({ id: pin.id, key: pin.id, label: pin.label, group: pin.group as string })),
    ...menuGroups(menu.layout).flatMap((group) => pagesOfGroup(menu.layout, onDemand.pages, group.id)).filter((entry) => !isHidden(menu.layout, entry.id)).map((entry) => ({ id: `ondemand:${entry.id}`, key: `ondemand:${entry.id}`, label: addedLabel(entry), group: groupNameOf(placementOf(menu.layout, entry.id).group) || 'On-Demand' })),
    ...settingsPages.map((item) => ({ id: `admin:${item.key}`, key: `admin:${item.key}`, label: item.label, group: 'Admin' })),
  ]).map(({ key, label, group }) => ({ key, label, group }))
  // NAV-109: the pages an Admin can give a role on Home and as pins, and whether the role's rights allow each.
  const roleHome = {
    pages: [{ key: 'board', label: timeWriting.name, group: 'My Work' }, ...linkPages.filter((entry) => entry.key !== 'home' && !entry.key.startsWith('admin:')), { key: 'admin', label: 'Admin', group: 'Admin' }],
    opens: (role: Role, key: string) => {
      const rights = (access.policy ?? defaultPolicy()).roles[role]
      if (key === 'people') return Boolean(rights?.actions.includes('people.edit'))
      const area = key.startsWith('ondemand:') ? 'ondemand' : key.startsWith('view:') ? null : isReleasePinId(key) ? 'release' : areaOf(key as Page)
      return area == null || Boolean(rights?.areas.includes(area))
    },
  }
  const [pageRequest, setPageRequest] = useState<PageRequest | null>(null)
  const openActionPage = (target: Page, command?: PageCommand) => {
    const request = command ? { page: target, command, consume: () => setPageRequest(null) } : null
    if (target === page && command) { setPageRequest(request); return }
    guarded(() => { setPageRequest(request); setPageNow(target) }, 'page')
  }
  useEffect(() => { if (pageRequest && pageRequest.page !== page) setPageRequest(null) }, [page, pageRequest])
  // OV-17: a link to a page retired since opens the page that took its place.
  const linkKey = (key: string) => retiredPages[key] ?? key
  const linkNav = {
    known: (asked: string, key = linkKey(asked)) => linkPages.some((entry) => entry.key === key) || key === `admin:${piSetupTab}`,
    canOpen: (asked: string, key = linkKey(asked)) => key.startsWith('ondemand:') ? allowed('ondemand') : key.startsWith('admin:') ? settingsPageAllowed(key.slice('admin:'.length)) : isReleasePinId(key) ? Boolean(releasePins({ windchillViews, profiles: azure.connectionProfiles, views, others, sees: access.sees }).find((pin) => pin.id === key)?.target) : allowed(key as Page),
    why: (key: string) => isReleasePinId(key) && access.sees('release') && !releaseLinks.find((pin) => pin.id === key)?.target ? 'not set up on this computer (its connection or export is missing — Admin → Streams)' : '',
    open: (asked: string) => {
      const key = linkKey(asked)
      if (key.startsWith('ondemand:')) { openOnDemand(key.slice('ondemand:'.length)); return }
      if (key.startsWith('admin:')) { openSettings(key.slice('admin:'.length) as SettingsTab); return }
      const target = isReleasePinId(key) ? releaseLinks.find((pin) => pin.id === key)?.target : undefined
      if (target) { if (target.page === 'board') openView(target.viewId); else openWindchill(target.viewId); return }
      openActionPage(key as Page)
    },
  }
  // Resolve the same live page, menu and row permissions as the shell. No work items enter help.
  const askSources = (): import('./askActions').AskSources => ({
    allowed, can: canUseAdminAction, edit: askNav.edit, profile: profileActions, records: recordActions,
    viewingAs: Boolean(access.viewingAs), writableBacklog: !view.readOnly && !view.onPrem,
    open: (id, command) => {
      if (command) openActionPage(id, command)
      else if (id === 'windchill') openWindchill('')
      else setPage(id)
    },
    addPage: canAddPage ? () => addPageOn('') : undefined,
    custom: menuGroups(menu.layout).flatMap(group => addedPages(group.id).map(entry => ({
      id: entry.id, label: addedLabel(entry), ...pageRights(viewer, menu.layout, entry.id),
      kind: isDashboard(menu.layout, entry.id) ? 'dashboard' as const : entry.source ? 'query' as const : 'table' as const,
      build: canBuildDashboard(viewer, menu.layout, entry.id),
      open: () => openOnDemand(entry.id), add: () => setAskedRow(entry.id),
    }))),
    views: releasePins({ windchillViews, profiles: azure.connectionProfiles, views, others, sees: access.sees })
      .filter(pin => pin.target && !personalViews.menu.hidden.includes(pin.id))
      .map(pin => {
        const stream = pin.group !== 'Release Details' ? undefined : pin.target?.page === 'board'
          ? allStreams().find(item => profileForStream(item, azure.connectionProfiles)?.id === pin.target?.viewId)?.name
          : windchillStreamExports(windchillViews).find(entry => entry.view?.id === pin.target?.viewId)?.stream.name
        return { id: pin.id, label: pin.label, stream, open: () => linkNav.open(pin.id) }
      }),
  })
  // SPD-34: the key a page's draw time is kept under — the page's ID, with the view's ID for a view and the export's ID
  // for a Windchill export (the On-Demand page's ID and the Settings tab are in pageKey already). The render in which
  // it changes starts the draw; PageDrawMark, inside the pages' Suspense, ends it. Not while the guided tour runs
  // (TOUR-09). IDs only, never the name as shown — but an On-Demand page's ID is made from its name (SPD-35).
  const drawKey = page === 'board' ? `board:${view.id}` : page === 'windchill' && windchillView ? `windchill:${windchillView.id}` : pageKey
  if (store.ready) pageDraws().begin(drawKey, Boolean(tour))
  // SPD-36: the name a measured page has now, or null when it does not exist any more (its row is not shown).
  const pageNameOf = (key: string): string | null => {
    const at = key.indexOf(':'), id = at < 0 ? key : key.slice(0, at), part = at < 0 ? '' : key.slice(at + 1)
    if (id === 'board') return (part ? [...views, timeWriting].find((entry) => entry.id === part)?.name : undefined) ?? null
    if (id === 'windchill' && part) { const found = windchillViews.find((entry) => entry.id === part); return found ? labelForView(found.name, 'windchill') : null }
    if (id === 'ondemand' && part) return onDemand.pages.find((entry) => entry.id === part)?.name ?? null
    if (id === 'admin') return part === 'my' || part === 'look' || settingsAreas.some((entry) => entry.key === part) ? settingsLabel(part as SettingsTab) : null
    return part ? null : pages.find((entry) => entry.id === id)?.label ?? null
  }
  // GIT-62: opening a stream's page (a Release page, a Windchill export) or Admin → Streams checks Git at once (at most
  // once a minute); what is newer there is loaded by itself (GIT-60, GIT-61).
  const streamPage = page === 'board' || page === 'windchill' || (page === 'admin' && settingsTab === 'connections') ? `${page}:${page === 'board' ? view.id : page === 'windchill' ? windchillId : settingsTab}` : ''
  useEffect(() => { if (streamPage) git.checkSoon() }, [streamPage])
  const pageName = page === 'board' ? labelForView(view.name) : page === 'windchill' && windchillView ? labelForView(windchillView.name, 'windchill') : page === 'admin' ? settingsLabel(settingsTab) : page === 'ondemand' && onDemandPage ? onDemandPage.name : builtInMenuLabel(meta.id)
  // SET-32…SET-35, SET-46, SET-48…SET-53, PUB-01, PUB-02, PUB-19: the page's ⚙ settings, its Publish button and the ⚙ pop-up shown (appPageSettings.tsx).
  const { settingsPage, pageSettings, settingsGears, publishButton, publishNotice, settingsOpen, settingsStream, settingShown, settingsMonth, settingsValueContext } = pageSettingsOf({ page, view, windchillView, windchillViews, azure, access, store, recordsSetup, meta, pageKey, pageName, month, publisherName, repo: git.accessScope, dataLoading, settingsAt, setSettingsAt })
  // GIT-18, GIT-21, GIT-23, SET-19, CON-118: newer data in Git for the page in use and the notes on it (usePageGitChanges.ts).
  const { pageChanges, unsavedHere, fullReload, loadNewer, pageReads, accessNote, setAccessNote, goneNote, setGoneNote } = usePageGitChanges({ pageKey, dash, git, azure, access, onDemand, menu, personalViews, featureSetup, epicSetup, customStreams, toolValidations, piForm, sharedLists, tableFormulas, monthlyPack, history, recordsSetup })
  const otherView = { other: isOther, viewingAs: Boolean(access.viewingAs), isSample: azure.isSample, canImportWindchill: access.can('windchill.import'), onGone: (text: string) => {
    const start = startPageOf(startView), target = allowed(start) ? start : pages.find((entry) => allowed(entry.id))?.id ?? 'admin'
    setGoneNote({ page: target, text }); setPage(target)
  } }
  if (!store.ready) return <main className="content"><h1>I&amp;D Quality Demand Planning</h1>{store.loadError ? <Notice tone="error"><p>{store.loadError}</p><p>Do not clear browser data. If you still have an older tab open with unsaved changes, export its JSON backup first.</p>{store.damaged ? <><p>The saved data is damaged. Download it first. Then start with empty data: the damaged data is kept in this browser. Git storage loads the team data again.</p><div className="button-row"><button className="primary" onClick={() => downloadJsonText(store.damaged!.text(), `demand-planning-damaged-${new Date().toISOString().slice(0, 10)}.json`)}>Download the damaged data</button><button className="ghost" onClick={() => void store.startEmpty()}>Start with empty data</button><button className="ghost" onClick={store.retryLoad}>Retry loading saved data</button></div></> : <button className="primary" onClick={store.retryLoad}>Retry loading saved data</button>}</Notice> : <p role="status">Loading saved browser data…</p>}{buildStatus}</main>

  // CHT-17…CHT-20: chart sizes — each viewer's own in their personal views; a Tool Owner (Table, chart and page defaults)
  // saves a built-in chart's size for everyone with Git connected (not with the synthetic sample); View as saves nothing.
  const chartSizeEnv = { views: personalViews, viewOnly: Boolean(access.viewingAs), canSetDefault: access.can('layout.defaults') && git.connected && !git.readOnly && !git.isSample }
  // UI-12: every table follows the shared design default.
  return <AppLocationContext.Provider value={appLocationValue}><StoryHoursContext.Provider value={storyHours}><RecordsSetupContext.Provider value={recordsEnv}><ListCatalogContext.Provider value={listCatalogEntries}><PageNamesContext.Provider value={menuNames}><OwnerPeopleContext.Provider value={ownerPeople}><TableDefaultsContext.Provider value={tableDesign}><CustomStreamsContext.Provider value={customStreams}><ReleaseSettingsContext.Provider value={store.state.releaseSourceSettings}><DpMilestoneContext.Provider value={dpMilestoneViews}><ReviewEnvContext.Provider value={reviewEnv}><CanContext.Provider value={access.can}><ReadOnlyContext.Provider value={access.readOnly}><EpicSetupContext.Provider value={epicSetup.file}><OnPremContext.Provider value={onPremSources}><ToolValidationsContext.Provider value={toolEnv}><HeaderSlot.Provider value={headerSlot}><ChartSizeEnvContext.Provider value={chartSizeEnv}><TableFormulasContext.Provider value={tableFormulasEnv}><div className={`app-shell${navOpen ? ' nav-open' : ''}${menuMini ? ' nav-mini' : ''}`}>
    {dpCopyNames().map((name) => <DpCopyMilestones key={name} stream={name} store={store} azure={azure} git={git} access={access} my={my} releaseSources={releaseSources} onView={onCopyMilestoneView} />)}
    {navOpen && <div className="nav-backdrop" onClick={() => setNavOpen(false)} aria-hidden="true" />}
    <AppSidebar pinnedEntry={pinnedEntry} page={page} meta={meta} startView={startView} setPage={setPage} allowed={allowed} menuMini={menuMini} toggleMenuMini={toggleMenuMini} collapsed={collapsed} setCollapsed={setCollapsed} saveCollapsed={saveCollapsed} toggleNav={toggleNav} personalViews={personalViews} onDemand={onDemand} menu={menu} onDemandPage={onDemandPage} openOnDemand={openOnDemand} customGroups={customGroups} groupNameOf={groupNameOf} addedPages={addedPages} addedLabel={addedLabel} my={my} access={access} azure={azure} git={git} viewer={viewer} menuGitReason={menuGitReason} views={views} view={view} openView={openView} openConnection={openConnection} windchillViews={windchillViews} windchillView={windchillView} openWindchill={openWindchill} others={others} isOther={isOther} settingsTab={settingsTab} openSettings={openSettings} setAddPageFor={addPageOn} playground={playground} />
    {/* SET-27, SET-28: only the pages and sections the viewer may open; My settings and Look & feel for everyone. */}
    {searchOpen && <Suspense fallback={null}><SettingsSearch places={[...pages.filter((entry) => !entry.hidden && entry.id !== 'admin' && allowed(entry.id)).map((entry) => ({ page: entry.id, label: builtInMenuLabel(entry.id), words: entry.detail })), ...pageTabList.filter(tabAllowed).map((entry) => ({ ...entry, words: entry.words ?? '' }))]} pageName={builtInMenuLabel} onOpenPlace={(target, tab) => tab ? openPageTab(target, tab) : setPage(target)} allowed={(entry) => (entry.tab === 'my' || entry.tab === 'look' || settingsPageAllowed(entry.tab)) && sectionAllowed(entry.tab, entry.section, (action) => access.can(action) || (action === 'lists.manage' && ownsAPage(menu.layout, viewedEmail)))} onOpen={openSettings} added={extraPlaces(homeTiles)} workItems={searchableItems} {...(allowed('docs') ? { help: { ask: (question: string) => { setAskFirst(question); setAskOpen(true) }, openGuide: (anchor: string) => openDocAt('USER-GUIDE.md', anchor) } } : {})} onClose={() => setSearchOpen(false)} /></Suspense>}
    {menuEditor && <Suspense fallback={null}><MenuCustomizer pages={inMenuOrder([...pages.filter((item) => !item.hidden && item.id !== 'admin' && allowed(item.id)).map((item) => ({ id: item.id, label: builtInMenuLabel(item.id), group: editableBuiltIn(item.id) ? groupNameOf(builtInGroupOfPage(menu.layout, item)) : item.group as string })), ...releasePins({ windchillViews, profiles: azure.connectionProfiles, views, others, sees: access.sees }).map((entry) => ({ id: entry.id, label: entry.label, group: entry.group, pinOnly: true, notSetUp: !entry.target })), ...(allowed('ondemand') ? onDemand.pages.filter((entry) => !isHidden(menu.layout, entry.id)).map((entry) => ({ id: `ondemand:${entry.id}`, label: entry.name, group: groupNameOf(placementOf(menu.layout, entry.id).group) })) : [])])} menu={personalViews.menu} onChange={personalViews.setMenu} onClose={() => setMenuEditor(false)} /></Suspense>}
    <main>
      <header className="topbar" ref={topbarRef}><button ref={menuButton} type="button" className="menu-button" aria-label={navOpen ? 'Close menu' : 'Open menu'} aria-expanded={navOpen} aria-controls="primary-navigation" onClick={() => setNavOpen((open) => !open)}>{navOpen ? '✕' : '☰'}</button><h1 title={page === 'ondemand' && onDemandPage ? onDemandPage.description || `${onDemandPage.name}, in ${groupNameOf((privatePage ? playgroundGroup : placementOf(menu.layout, onDemandPage.id).group))}` : meta.detail}>{page === 'board' ? labelForView(view.name) : page === 'windchill' && windchillView ? labelForView(windchillView.name, 'windchill') : page === 'admin' ? settingsLabel(settingsTab) : page === 'ondemand' && onDemandPage ? onDemandPage.name : builtInMenuLabel(meta.id)}</h1><button type="button" className="topbar-search" aria-label="Search the app (Ctrl K)" onClick={() => setSearchOpen(true)}><span>Search the app…</span><kbd>Ctrl K</kbd></button><div className="topbar-slot" ref={setHeaderSlot} /><div className="topbar-actions">{openSteps > 0 && <button type="button" className="ghost setup-button" title="What to configure and how" onClick={() => setGuideOpen(true)}>Setup · {steps.filter((step) => step.required && step.state === 'done').length}/{steps.filter((step) => step.required).length}</button>}{allowed('docs') && <button type="button" className="ghost ask-button" onClick={() => { setAskFirst(''); setAskOpen(true) }}>Ask the app</button>}<JobsIndicator />{meta.usesMonth && !ownMonth.has(page) && <label className="month-picker"><span className="sr-only">Month</span><input type="month" aria-label="Month" value={month} onChange={(event) => /^\d{4}-(0[1-9]|1[0-2])$/.test(event.target.value) && setMonth(event.target.value)} onBlur={(event) => { event.target.value = month }} /></label>}{personPage && <label className="topbar-person">Person<PersonPicker label="Person" value={my.chosenName} people={my.people} onChange={(name) => { if (name !== my.chosenName) guarded(() => my.setName(name), 'person') }} meLabel={azure.creatorEmail.trim() ? 'Me' : 'Choose a person…'} /></label>}</div><TopbarMore><DataStatus azure={azure} /><ThemeToggle /><ProfileMenu name={my.self.me.name ?? ''} email={azure.creatorEmail.trim()} actions={profileActions} /></TopbarMore></header>
      {access.viewingAs && <div className="view-as-banner" role="status"><span>👁 Viewing as <strong>{viewAsLabel(access.viewingAs)}</strong>{access.viewingAs.kind === 'role' ? '' : access.rights.roles.length ? ` (${access.rights.roles.join(', ')})` : ' (default role)'} — read only: nothing is saved to Azure DevOps or Git.</span><button type="button" className="ghost" onClick={() => setViewAsOpen(true)}>Change</button><button type="button" className="primary" onClick={() => viewAs?.kind === 'person' ? guarded(() => setViewAs(null), 'person') : setViewAs(null)}>Exit View as</button></div>}
      {askOpen && <Suspense fallback={null}><AskTheApp nav={askNav} first={askFirst} sources={askSources} currentKey={pageKey} onClose={() => setAskOpen(false)} /></Suspense>}
      {viewAsOpen && <Suspense fallback={null}><ViewAsDialog current={access.viewingAs} people={viewAsPeople(azure.items, access.policy)} onStart={(next) => guarded(() => { setViewAs(next); setViewAsOpen(false); setPageNow(startPageOf(startView)) }, 'page')} onClose={() => setViewAsOpen(false)} /></Suspense>}
      <AppMovedNotice />
      {git.connected && <Suspense fallback={null}><StartNotices actuals={actualsMonth && !access.viewingAs && !azure.isSample && allowed('actuals') ? { month: actualsMonth, until: actualsLockDate(locks, actualsMonth), onOpen: page === 'actuals' ? undefined : () => setPage('actuals'), onDone: actualsAreDone } : undefined} reminder={{ git, windchill, me: my.self.me.name ?? '', exports: access.viewingAs || !access.can('windchill.import') ? [] : windchillViews }} git={git} roles={access.rights.roles} person={access.email} me={access.viewingAs ? '' : my.self.me.name ?? ''} waiting={popupsWait} onShown={setBroadcastShown} nav={linkNav} /></Suspense>}
      {/* GIT-60: the load starts by itself (useLoadJobs); the pop-up shows only after it failed (GIT-31). */}{!streamsSkipped && !loadRunning && streamsRun.failed && <StreamsUpdatePrompt git={git} failed={streamsRun.failed} onRun={() => { void startJob('mapping') }} onContinue={() => { setStreamsSkipped(true); setStreamsRun({}) }} />}
      <DataNotices azure={azure} onOpenConnection={openConnection} />
      {/* CON-101 (fail closed): until the roles file is loaded the app is read-only; say why and what to do. */}
      {movedGit && git.config && <Notice tone="warning" className="git-moved"><strong>The team data has moved</strong> to {movedGit.owner}/{movedGit.repo}. This app is still connected to {git.config.owner}/{git.config.repo}, which is no longer updated.{' '}{git.connected ? <button type="button" className="primary" disabled={git.status === 'loading' || git.status === 'saving'} onClick={() => void confirmReplace(git.dirty, git.status === 'conflict').then((yes) => { if (yes) void git.connect(movedGit, '') })}>Switch to {movedGit.owner}/{movedGit.repo}</button> : <button type="button" className="text-button" onClick={() => openSettings('my', 'servers')}>Open Git storage →</button>}</Notice>}
      {access.readOnly && <Notice tone="warning" className="access-read-only"><strong>Read-only:</strong> {access.bootstrap ? <>there are no access roles yet (no {access.path || 'access.json'} in Git storage), so no changes can be made. <button type="button" className="text-button" onClick={() => openSettings('resources', 'rights')}>Set up roles →</button></> : access.error && isRepositoryUnreadable(access.error) ? <>the data repository cannot be read, so the access roles ({access.path || 'access.json'}) cannot be loaded and no changes can be made: {access.error} Nothing in this browser was cleared. <button type="button" className="text-button" onClick={() => openSettings('my', 'servers')}>Open Git storage →</button></>: access.error ? <>the access roles ({access.path || 'access.json'}) could not be read, so no changes can be made: {access.error} <button type="button" className="text-button" onClick={() => openSettings('my', 'servers')}>Open Git storage →</button></> : git.accessScope && !access.loaded ? <>loading the access roles ({access.path || 'access.json'}) from Git storage; no changes can be made until they are loaded.</> : <>the access roles (access.json) are not loaded, so no changes can be made. <button type="button" className="text-button" onClick={() => openSettings('my', 'servers')}>Connect Git storage →</button></>}</Notice>}
      {(git.connected || riskOpen) && <Suspense fallback={null}><RiskCenter git={git} open={riskOpen} onOpen={() => setRiskOpen(true)} onClose={() => setRiskOpen(false)} name={saverName} email={saverEmail} viewingAs={Boolean(access.viewingAs)} isSample={azure.isSample || git.isSample} on={recordsOn.risks.on} fields={recordsOn.risks.fields} people={my.people} onSeeAll={seeAll('risks')} onMySettings={access.viewingAs ? undefined : () => openSettings('my', 'email')} onRecorded={recorded} items={azure.items}
        waiting={startPopupsWait || reminderShown || moveShown || completionShown || broadcastShown} onAsking={setRiskAsking} /></Suspense>}
      {reviewPopups && <Suspense fallback={null}><PiReviewReminder email={my.self.me.email} name={my.self.me.name} absenceEpicId={my.absenceEpicId} waiting={popupsWait} onOpen={openMyPiReview} onShown={setReminderShown} /></Suspense>}
      {reviewPopups && <Suspense fallback={null}><PiReviewMove email={my.self.me.email} name={my.self.me.name} absenceEpicId={my.absenceEpicId} waiting={popupsWait} onShown={setMoveShown} onMoved={(moved, detail) => azure.applyWorkItems(moved, 'PI Review move', detail)} onFailed={() => azure.refresh()} /></Suspense>}
      {reviewPopups && <Suspense fallback={null}><PiReviewCompletion email={my.self.me.email || access.email} name={my.self.me.name} roles={access.rights.roles} seesPiReview={allowed('pireview')} absenceEpicId={capacityContext(store.state).absenceEpicId} waiting={popupsWait} onOpen={openPiReviewSummary} onShown={setCompletionShown} /></Suspense>}
      {recordOpen && <Suspense fallback={null}><RecordCenter kind={recordOpen} git={git} onClose={() => setRecordOpen('')} name={saverName} email={saverEmail} viewingAs={Boolean(access.viewingAs)} isSample={azure.isSample || git.isSample} fields={recordsOn[recordOpen].fields} people={my.people} onSeeAll={seeAll(recordOpen)} onMySettings={access.viewingAs ? undefined : () => openSettings('my', 'email')} onSaved={recorded} items={azure.items} /></Suspense>}
      {tour && <Suspense fallback={null}><GuidedTour steps={tourSteps} canOpen={allowed} onOpen={openTourPage} onMenu={tourMenu} onEnd={endTour} /></Suspense>}
      {guideOpen && <Suspense fallback={null}><SetupGuide steps={steps} busy={azure.busy} problem={azure.fetchProblem} email={azure.creatorEmail} onEditList={access.can('layout.defaults') ? () => { openSettings('my', 'servers'); setGuideOpen(false) } : undefined} inputs={{ connectGit: (token) => git.connect({ ...defaultGitRepository, ...git.config }, token, true), saveToken: azure.saveToken, detectEmail: azure.detectEmail, gitMessage: git.status === 'error' ? git.message : undefined }} onClose={() => setGuideOpen(false)} onDismiss={dismissGuide} onOpenTab={(tab, section) => { openSettings(tab, section); setGuideOpen(false) }} onFetch={() => void azure.refresh()} /></Suspense>}
      {store.cache.status === 'error' && <Notice tone="error"><p>{store.cache.message}</p><div className="button-row"><button className="ghost" onClick={() => exportStateJson(store.state)}>Export JSON backup now</button><button className="primary" onClick={store.retrySave}>Retry browser save</button></div></Notice>}
      <div className="data-notices"><PageGitNotice key={pageKey} page={pageName} changes={pageChanges} unsaved={unsavedHere} fullReload={fullReload} onLoad={loadNewer} />{git.viewsRemoved && <Notice tone="warning" className="views-removed-note">{git.viewsRemoved}{' '}<button type="button" className="text-button" onClick={git.dismissViewsRemoved}>Dismiss</button></Notice>}{goneNote?.page === pageKey && <Notice tone="success" className="view-gone-note">{goneNote.text}{' '}<button type="button" className="text-button" onClick={() => setGoneNote(null)}>Dismiss</button></Notice>}{accessNote?.page === pageKey && <Notice tone="info" className="access-changed-note">{accessNote.text}{' '}<button type="button" className="text-button" onClick={() => setAccessNote(null)}>Dismiss</button></Notice>}</div>
      <SettingsGearContext.Provider value={settingsGears}><PublishButtonContext.Provider value={publishButton}><PublishNoticeContext.Provider value={publishNotice}>
      <PageCommandContext.Provider value={pageRequest?.page === page ? pageRequest : null}>
      <ErrorBoundary page resetKey={pageKey} onExport={() => exportStateJson(store.state)} onHome={page === 'home' ? undefined : () => setPage('home')}>
      <AppPages snapshotBase={snapshotBase} homeCustomize={access.viewingAs ? undefined : { pages: roleHome.pages.filter((entry) => linkNav.canOpen(entry.key)), own: personalViews.ownCards, onSave: personalViews.setOwnCards }} linkPages={linkPages} roleHome={roleHome} page={page} pageReads={pageReads} drawKey={drawKey} homeTiles={homeTiles} homeCards={homeCards} homePageButtons={homePageButtons} askedRow={askedRow} closeAskedRow={() => setAskedRow(null)} onHomeAddPage={canAddPage ? () => { setAddFromHome(true); setAddPageFor('') } : undefined} recordActions={recordActions} store={store} pageProps={pageProps} month={month} setPage={setPage} azure={azure} reportAzure={reportAzure} git={git} access={access} my={my} windchill={windchill} history={history} personalViews={personalViews} onDemand={privateOpen ? playground.store : onDemand} menu={privateOpen ? playground.menu : menu} viewer={privateOpen ? privateViewer : viewer} viewedEmail={viewedEmail} dataMode={dataMode} dashboardHoursSettings={dashboardHoursSettings} monthlyPack={monthlyPack} saverName={saverName} saverEmail={saverEmail}
        recordsVersion={recordsVersion} recordsOn={recordsOn} manageOf={manageOf} setRiskOpen={setRiskOpen} setRecordOpen={setRecordOpen} onDemandPage={onDemandPage} openOnDemand={openOnDemand} setAddPageFor={addPageOn} publisherName={publisherName} toolDatasetList={toolDatasetList} dashboardAzure={dashboardAzure} startFile={startFile} startFileUsed={startFileUsed} assign={assign} featureSetup={featureSetup} teamPeople={teamPeople} timeWritingScope={timeWritingScope} actualsMonth={actualsMonth} myPirVisit={myPirVisit} pageVisit={pageVisit} docsVisit={docsVisit} docsAt={docsAt.visit === docsVisit ? docsAt.anchor : ''}
        windchillView={windchillView} windchillViews={windchillViews} windchillFor={windchillFor} openWindchill={openWindchill} otherView={otherView} view={view} openConnection={openConnection} openSettings={openSettings} pageNameOf={pageNameOf} duplicateNames={duplicateNames} piForm={piForm} piFormBlock={piFormBlock} startView={startView} switchView={switchView} setMenuEditor={setMenuEditor} settingsTab={settingsTab} settingsVisit={settingsVisit} adminDraft={adminDraft} clearAdminDraft={() => setAdminDraft(undefined)} epicSetup={epicSetup} listsEnv={listsEnv} steps={steps} setSearchOpen={setSearchOpen} startJob={startJob} />
      </ErrorBoundary>
      </PageCommandContext.Provider>
      </PublishNoticeContext.Provider></PublishButtonContext.Provider></SettingsGearContext.Provider>
      <AppPageDialogs settingsOpen={settingsOpen} settingsPage={settingsPage} settingShown={settingShown} pageSettings={pageSettings} settingsValueContext={settingsValueContext} settingsStream={settingsStream} settingsMonth={settingsMonth} pageName={pageName} settingSaves={settingSaves} setSettingsAt={setSettingsAt} pageProps={pageProps} azure={azure} git={git} access={access} featureSetup={featureSetup} epicSetup={epicSetup} listsEnv={listsEnv} monthlyPack={monthlyPack} history={history}
        startJob={startJob} setPage={setPage} openSettings={openSettings} addPageFor={addPageFor} setAddPageFor={addPageOn} homeDefault={addFromHome} viewer={viewer} menu={menu} onDemand={onDemand} playground={playground} dashboardAzure={dashboardAzure} setStartFile={setStartFile} openOnDemand={openOnDemand} />
      {/* ACT-46: the one question before unsaved Time Writing changes are left. Keep editing, ×, Escape and a click beside
          the pop-up change nothing; Discard changes clears what was typed and then does what was asked for. */}
      {leaveAsk && <Modal eyebrow={leaveEyebrow(leaveNow.monthLabel, leaveNow.where)} title={leaveTitle(leaveNow.where)} form={false} onClose={() => setLeaveAsk(null)}>
        <p>{leaveQuestion(leaveNow.count, leaveNow.monthLabel, leaveAsk.why, leaveNow.where)}</p>
        {leaveNow.saving && <p>{leaveSavingNote}</p>}
        <div className="modal-actions">
          <button type="button" className="ghost" autoFocus onClick={() => setLeaveAsk(null)}>{leaveKeep}</button>
          <button type="button" className="danger-button" onClick={() => { const { go } = leaveAsk; setLeaveAsk(null); leaveGuardSnapshot()?.discard(); go() }}>{leaveDiscard}</button>
        </div>
      </Modal>}
      <footer className="app-footer" aria-label="Version" ref={footerRef}><ZoomControl /><DesktopDownload />{buildStatus}</footer>
    </main>
  </div><ConfirmHost /></TableFormulasContext.Provider></ChartSizeEnvContext.Provider></HeaderSlot.Provider></ToolValidationsContext.Provider></OnPremContext.Provider></EpicSetupContext.Provider></ReadOnlyContext.Provider></CanContext.Provider></ReviewEnvContext.Provider></DpMilestoneContext.Provider></ReleaseSettingsContext.Provider></CustomStreamsContext.Provider></TableDefaultsContext.Provider></OwnerPeopleContext.Provider></PageNamesContext.Provider></ListCatalogContext.Provider></RecordsSetupContext.Provider></StoryHoursContext.Provider></AppLocationContext.Provider>
}
