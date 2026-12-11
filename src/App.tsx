import { ChartSizeEnvContext } from './useChartSize'
import { recordJob, runInBackground, subscribeJobs } from './backgroundJobs'
import { fetchAllResult } from './fetchOrder'
import { applyStarters, parseStarters, startersBlocked } from './roleStarters'
import { BrandMark } from './components/BrandMark'
import { TableDefaultsContext } from './components/tableDesign'
import { ReleaseSettingsContext } from './useStreamEpics'
import { normalizeTableDefaults } from './tableDefaults'
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, lazy, Suspense } from 'react'
import { recordVisit } from './usageCounts'
import './App.css'
import './fresh.css'
import './exports.css'
import { useAppStore } from './store'
import { Modal, Notice, Pill } from './components/ui'
import { leaveAsks, leaveDiscard, leaveEyebrow, leaveGuardSnapshot, leaveKeep, leaveQuestion, leaveSavingNote, leaveTitle, subscribeLeaveGuard, type LeaveCause } from './leaveGuard'
import { StreamsUpdatePrompt } from './components/StreamsUpdatePrompt'
import { streamsUpdateDue } from './streamsUpdate'
import { loadJobRunning, startLoadJob, type LoadKind } from './loadEverythingJob'
import { usePersonalViews } from './usePersonalViews'
import { ThemeToggle } from './components/Clock'
import { DataNotices, DataStatus } from './components/DataStatus'
import { JobsIndicator } from './components/JobsIndicator'
import { navKeyOf, pages, pageGroups, pageMeta, readCollapsedNav, type Page } from './pages/registry'
import { HomePage } from './pages/HomePage'
import { resourceMappingPage } from './qePage'
import { loadStartView, saveStartView, startPageOf, visibleTiles, type HomeLink, type HomeTile, type StartView } from './homeTiles'
import { lookLabel, mySettingsLabel, readSettingsTab, sectionAllowed, settingsPages, resolveSettings, saveSettingsSection, saveSettingsTab, settingsLabel, settingsPagesFor, shownSettingsTab, type SettingsTab } from './settingsTabs'
import { modelFolderFilter, normalizeReleaseSourceSettings, streamEpics, streamPatterns } from './releaseSource'
import { viewSource } from './viewSources'
import { cleanDays, ownersReason as toolOwnersReason, setToolMasterList } from './toolValidationsBasics'
import { ToolValidationsContext, useToolValidations, type SourceData, type ToolValidationsEnv } from './useToolValidations'
import { allStreams, dataSets, defaultMatchThreshold, defaultStreams, profileForDataSet, profileForStream, labelForView, releaseMenuEntries, setModelReleaseFilter, setWindchillSetupViews, sitStream, setToolDocumentsQuery, streamNamedBy, windchillStreamExports } from './streams'
import { CustomStreamsContext, useCustomStreams, useStreamsVersion } from './useCustomStreams'
import { connectionPresets } from './connectionPresets'
import { gitSyncedIds, markViewsSynced, removeDuplicateConnections } from './viewDefinitions'
import { listAzureConnectionProfiles, listKnownServers, collectionUrlFrom, splitAzureUrl } from './azureCredentials'
import type { DashboardAzure } from './pages/CustomDashboardPage'
import { useAzureWorkspace, type FetchListener, type GitDataSource } from './useAzureWorkspace'
import { sharedThroughGit } from './gitSnapshots'
import { useGitStorage } from './useGitStorage'
import { changesForPage, pagesOfFile, type FilePages } from './gitWatch'
import { pageIdOfPath } from './pageFiles'
import { PageGitNotice } from './components/PageGitNotice'
import { useUnsavedEdits } from './pageEdits'
import { useWindchill } from './useWindchill'
import { viewAsLabel, viewAsPeople, type ViewAs } from './viewAs'
import { useHistory } from './useHistory'
import { withHistory } from './history'
import { CanContext, ReadOnlyContext } from './useCan'
import { ReviewEnvContext, type PiReviewGit, type ReviewEnv } from './reviewEnv'
import { featureOwner } from './epicOwners'
import { usePiFormSetup } from './usePiFormSetup'
import { formSetupBlock } from './piFormBlock'
import { EpicSetupContext, useEpicSetup } from './useEpicSetup'
import { OnPremContext } from './onPremValues'
import { myPatternsVersion, subscribeMyPatterns } from './myNamingPatterns'
import { useAccess } from './useAccess'
import { useFeatureSetup } from './useFeatureSetup'
import { useOnDemand } from './useOnDemand'
import { useDataMode } from './useDataMode'
import { createPage, useMenuLayout } from './useMenuLayout'
import { QePagesContext } from './useQeSource'
import { addPageReason, builtInGroupOf, findGroup, gitReasonOf, isDashboard, isHidden, kindOf, menuGroups, pageRights, pagesOfGroup, placementOf, type Viewer } from './menuLayout'
import { usePublishScheduler } from './usePublishScheduler'
import type { StartFile } from './components/StartFromFileDialog'
import { OwnerPeopleContext, PageNamesContext } from './usePageNames'
import { knownPeople, teamPeopleOnce, type KnownPerson } from './ownerPeople'
import { duplicatePageNames, menuLabel, type MenuPageName } from './pageNames'
import { useMonthlyPack } from './useMonthlyPack'
import { previousMonth } from './monthMath'
import { accessChangedText, canManagePages, rightsChanges, rightsFor, writeBlockedReason, type Action, type Area } from './access'
import { PublishButtonContext, PublishNoticeContext } from './usePublishButton'
import { useMyWork } from './useMyWork'
import { setLockSettings } from './planningLock'
import { DesktopDownload } from './components/DesktopDownload'
import { exportStateJson } from './download'
import { BuildStatus } from './components/BuildStatus'
import { ZoomControl } from './components/ZoomControl'
import { applyPageLayout, loadPageLayout } from './pageLayout'
import { PersonPicker } from './components/PersonPicker'
import { ProfileMenu, type ProfileAction } from './components/ProfileMenu'
import { backlogViews, loadBacklogTab, otherMenuViews, saveBacklogTab, timeWritingView } from './backlogViews'
import { fetchTeamMembers, mergeAzureWorkItems } from './azureRead'
import { formatDateTime, monthName } from './format'
import { utcMonthKey, utcToday } from './businessTime'
import { loadModule, useModule } from './useModule'
import { HeaderSlot } from './headerSlot'
import { GitSyncBar } from './components/GitStorage'
import { PageSettingsButton, SettingGear } from './components/PageSettings'
import { SettingsGearContext } from './usePageSettingsGear'
import { alsoUsedBy, canChangeSetting, changeSettingLabel, itemSettingFor, pageSettingRows, settingOf, settingsFor, settingsPageOf, settingTitle, type SettingId } from './pageSettings'
import { confirmReplace, defaultGitRepository, isRepositoryUnreadable, movedRepositoryTarget, normalizeSetupLinks, setCommitSaver, type SetupLinks } from './gitStorage'
import { guideKey, requiredOpen, setupSteps } from './setupGuide'
import { markTourSeen, readTourFlag, tourStartsByItself, tourSteps } from './guidedTour'
import { PageDrawMark } from './components/PageDrawMark'
import { pageDraws } from './pageSpeed'
import { capacityContext, setAccessRoles, setAzureEmails } from './capacity'
import { hasServerPat, loadServerPat, serverKey } from './azureCredentials'
import { ListCatalogContext, useSharedLists } from './useSharedLists'
import { StoryHoursContext, useStoryHours } from './useStoryHours'
import { RecordsSetupContext, useRecordsSetup, type RecordsSetupEnv } from './useRecordsSetup'
import { saveSettingsSection as rememberSubSection } from './settingsTabs'
import { listCatalog, listsBlock, listUsage, ownsAPage, removeListBlock, serverPatKey } from './sharedLists'
import { collectionUrl, guardEpicOwners, isCloudBase } from './azureClient'
import { useMonthTaskStates } from './useMonthTaskStates'
import { DpMilestoneContext, useDpMilestoneSprints } from './useDpMilestoneSprints'
import { dpMilestoneSprintsOf } from './dpMilestoneSprintSettings'
import { valuesOf } from './onDemand'
import type { SharedListsEnv } from './components/SharedListsPanel'

// Pages load on demand (their own chunk), so the first download is the shell and the start page only; the
// Documentation page brings the bundled documents with it.
// Dialogs open on a click (or once at the first start), so their code loads when first shown.
const MenuCustomizer = lazy(() => import('./components/PersonalLayout').then((module) => ({ default: module.MenuCustomizer })))
const PublishPageButton = lazy(() => import('./components/PublishPageButton').then((module) => ({ default: module.PublishPageButton })))
const ReportScheduleNotice = lazy(() => import('./components/PublishPageButton').then((module) => ({ default: module.ReportScheduleNotice })))
const GuidedTour = lazy(() => import('./components/GuidedTour').then((module) => ({ default: module.GuidedTour })))
// RSK-01…RSK-11: the project risks (the monthly question and the Record risk pop-up), loaded on demand (NFR-08).
const RiskCenter = lazy(() => import('./components/RiskCenter').then((module) => ({ default: module.RiskCenter })))
// PIR-214, PIR-215: the PI review reminder, loaded on demand (NFR-08).
const PiReviewReminder = lazy(() => import('./components/PiReviewReminder').then((module) => ({ default: module.PiReviewReminder })))
const PiReviewMove = lazy(() => import('./components/PiReviewMove').then((module) => ({ default: module.PiReviewMove })))
// IMP-01, AII-01: the Record scope for improvement and Record AI initiative pop-ups, loaded when one is opened (NFR-08).
const RecordCenter = lazy(() => import('./components/RecordCenter').then((module) => ({ default: module.RecordCenter })))
// REC-01, REC-09: the pages Risks, Improvements and AI Initiatives under Data Insights, loaded when first opened.
const RecordsPage = lazy(() => import('./pages/RecordsPage').then((module) => ({ default: module.RecordsPage })))
const ViewAsDialog = lazy(() => import('./components/ViewAsDialog').then((module) => ({ default: module.ViewAsDialog })))
const SettingsSearch = lazy(() => import('./components/SettingsSearch').then((module) => ({ default: module.SettingsSearch })))
const SetupGuide = lazy(() => import('./components/SetupGuide').then((module) => ({ default: module.SetupGuide })))
const AddPageDialog = lazy(() => import('./components/PageDialogs').then((module) => ({ default: module.AddPageDialog })))
const SettingsDialog = lazy(() => import('./components/PageSettings').then((module) => ({ default: module.SettingsDialog })))
const MyDashboardPage = lazy(() => import('./pages/MyDashboardPage').then((module) => ({ default: module.MyDashboardPage })))
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((module) => ({ default: module.DashboardPage })))
const MyActivitiesPage = lazy(() => import('./pages/MyActivitiesPage').then((module) => ({ default: module.MyActivitiesPage })))
const TeamCapacityPage = lazy(() => import('./pages/TeamCapacityPage').then((module) => ({ default: module.TeamCapacityPage })))
const BaselinesPage = lazy(() => import('./pages/BaselinesPage').then((module) => ({ default: module.BaselinesPage })))
const SnapshotsPage = lazy(() => import('./pages/SnapshotsPage').then((module) => ({ default: module.SnapshotsPage })))
const AdminPage = lazy(() => import('./pages/AdminPage').then((module) => ({ default: module.AdminPage })))
const DocsPage = lazy(() => import('./pages/DocsPage').then((module) => ({ default: module.DocsPage })))
const BoardPage = lazy(() => import('./pages/BoardPage').then((module) => ({ default: module.BoardPage })))
const BacklogHealthPage = lazy(() => import('./pages/BacklogHealthPage').then((module) => ({ default: module.BacklogHealthPage })))
const PulseCheckPage = lazy(() => import('./pages/PulseCheckPage').then((module) => ({ default: module.PulseCheckPage })))
const PiReviewPage = lazy(() => import('./pages/PiReviewPage').then((module) => ({ default: module.PiReviewPage })))
// PRT-01: the preview PI Review Testing, in a chunk of its own.
const PiReviewTestingPage = lazy(() => import('./pages/PiReviewTestingPage').then((module) => ({ default: module.PiReviewTestingPage })))
const MyPiReviewPage = lazy(() => import('./pages/MyPiReviewPage').then((module) => ({ default: module.MyPiReviewPage })))
const BritePage = lazy(() => import('./pages/BritePage').then((module) => ({ default: module.BritePage })))
const KpiTrackerPage = lazy(() => import('./pages/KpiTrackerPage').then((module) => ({ default: module.KpiTrackerPage })))
const OnDemandPage = lazy(() => import('./pages/OnDemandPage').then((module) => ({ default: module.OnDemandPage })))
const QueryTablePage = lazy(() => import('./pages/QueryTablePage').then((module) => ({ default: module.QueryTablePage })))
const CustomDashboardPage = lazy(() => import('./pages/CustomDashboardPage').then((module) => ({ default: module.CustomDashboardPage })))
const PiReviewSetupSection = lazy(() => import('./pages/PiReviewSetupPage').then((module) => ({ default: module.PiReviewSetupSection })))
const PiGroupsSection = lazy(() => import('./pages/PiReviewSetupPage').then((module) => ({ default: module.PiGroupsSection })))
const PagesMenuPage = lazy(() => import('./pages/PagesMenuPage').then((module) => ({ default: module.PagesMenuPage })))
const MyWorkPage = lazy(() => import('./pages/MyWorkPage').then((module) => ({ default: module.MyWorkPage })))
const WindchillPage = lazy(() => import('./components/WindchillViews').then((module) => ({ default: module.WindchillPage })))
const WindchillExportImport = lazy(() => import('./components/WindchillViews').then((module) => ({ default: module.WindchillExportImport })))
const SprintCheckPage = lazy(() => import('./pages/SprintCheckPage').then((module) => ({ default: module.SprintCheckPage })))
const menuMiniKey = 'demand-planning-menu-mini-v1'
// GIT-55: resolves when the browser is idle (at most 5 seconds later; at once where idle callbacks are missing).
const whenIdle = () => new Promise<void>((resolve) => { if ('requestIdleCallback' in window) window.requestIdleCallback(() => resolve(), { timeout: 5000 }); else setTimeout(resolve, 0) })


const dashboardSourcesModule = () => import('./dashboardSources')
const querySourcesModule = () => import('./azureQuerySources')
const dashboardAppCore = () => import('./dashboardAppCore')
const settingSavesModule = () => import('./settingSaves')
// REC-01: the pages of the shared records.
const isRecordsPage = (id: Page): id is 'risks' | 'improvements' | 'initiatives' => id === 'risks' || id === 'improvements' || id === 'initiatives'

export default function App() {
  const store = useAppStore()
  // The Task creation paths check the planning lock of Settings' periods (ad-hoc tag after the lock).
  // Month locks (MON-21): the lock dates kept with the capacity settings in Git apply on every page.
  setLockSettings(capacityContext(store.state))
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
  onFetched.current = (profile, source) => { if (git.connected && !git.readOnly && !azure.isSample && sharedThroughGit(profile)) void git.pushSnapshot(profile, source) }
  // At start with Git storage: the shared connection setup in Git is the default for every user (connections
  // changed here are kept); the Windchill exports saved to Git are loaded too, and in the web app the on-prem view data.
  const pulled = useRef(false)
  const [setupSynced, setSetupSynced] = useState(false)
  useEffect(() => {
    if (pulled.current || !store.ready || !git.connected || azure.isSample || git.status === 'loading') return
    pulled.current = true
    // The start-up fetch waits only for the connection setup (KB-38); the on-prem views' data is read from Git after
    // the start-up fetch (GIT-55, below).
    const setup = git.syncViews(azure.creatorEmail).catch(() => null)
      .finally(() => { azure.reloadConnectionProfiles(); setSetupSynced(true) })
    const exports = git.pullWindchill().then(() => windchill.reload()).catch(() => { /* shown when loading from Git on the import page */ })
    // SPD-33: the read of Git storage at start ends when both chains have ended — loaded or failed.
    void Promise.allSettled([setup, exports]).then(() => git.startReadEnded())
  }, [store.ready, git, azure, windchill])
  // Duplicate connections (same server, project, role and query — e.g. one from the shared setup and one set up again)
  // are removed once the setup is in place: the copy with the shared ID stays, the other goes with its data here and,
  // with a Git token that can save, in Git too, so nothing is listed, fetched or matched twice.
  const deduped = useRef(false)
  useEffect(() => {
    if (deduped.current || !store.ready || (git.connected && !setupSynced)) return
    deduped.current = true
    // The copy kept: the one from the shared setup in Git, else from a preset, else the first saved.
    const removed = removeDuplicateConnections([...gitSyncedIds(), ...connectionPresets.flatMap((preset) => preset.id ? [preset.id] : [])])
    if (!removed.length) return
    const ids = removed.map((profile) => profile.id)
    store.update((draft) => { draft.azureSources = (draft.azureSources ?? []).filter((source) => !ids.includes(source.connectionId)); return draft })
    azure.reloadConnectionProfiles()
    if (git.connected && !git.readOnly && !azure.isSample) {
      const names = removed.map((profile) => profile.viewName || profile.reason).join(', ')
      void git.removeSnapshots(ids, `Remove duplicate connections: ${names}`).catch(() => undefined)
      void git.shareViews(listAzureConnectionProfiles(), `Remove duplicate connections: ${names}`, ids).then(() => markViewsSynced(listAzureConnectionProfiles())).catch(() => undefined)
    }
  }, [store, git, azure, setupSynced])
  // Every start (opening the app, Force Update, reload) fetches the cloud connections once, after the shared
  // connection setup from Git is in place — or after 10 seconds when Git is slow or does not answer (KB-38). The fetch
  // runs as a background job, so the top bar shows it, its result, or why the Time Writing connection was not fetched.
  const [gitWaitOver, setGitWaitOver] = useState(false)
  useEffect(() => { const timer = window.setTimeout(() => setGitWaitOver(true), 10000); return () => window.clearTimeout(timer) }, [])
  const autoFetched = useRef(false)
  // GIT-55: the start-up fetch has ended (fetched, failed or nothing to fetch) — the on-prem views' data from Git waits for it.
  const [startFetchOver, setStartFetchOver] = useState(false)
  // PGB-21: the members of the Time Writing connection's team (CAP-30), read once after the start fetch and kept for the
  // session; offered as page and group co-owners with everyone Assigned To fetched work. Refused: nobody, silently.
  const [teamPeople, setTeamPeople] = useState<KnownPerson[]>([])
  const readTeam = useRef(() => {})
  useEffect(() => { readTeam.current = () => {
    const config = azure.config, pat = azure.pat.trim()
    if (!config || !pat || azure.isSample || !config.organization || !config.project || !config.team) return
    void teamPeopleOnce(`${config.organization}/${config.project}/${config.team}`, () => fetchTeamMembers(config, pat)).then(setTeamPeople)
  } })
  useEffect(() => {
    if (autoFetched.current || !store.ready || azure.isSample || (git.connected && !setupSynced && !gitWaitOver)) return
    autoFetched.current = true
    // Nothing is shown when no connection is set up here (first start, sample data only).
    if (!azure.connectionProfiles.length) return
    runInBackground('startup:fetch', 'Fetch Azure DevOps at start', async (progress) => {
      try {
        progress('Fetching the Time Writing connection…')
        const result = await azure.fetchCloud()
        // PGB-21: then the Time Writing team's members, once per session, for the co-owner list (quietly; no job text).
        readTeam.current()
        const text = result.skipped || (result.targets ? fetchAllResult(result.ok, result.targets).text : 'Nothing to fetch.')
        return { text, failed: Boolean(result.skipped) || result.ok < result.targets }
      } finally { setStartFetchOver(true) }
    })
  }, [store.ready, azure, git.connected, setupSynced, gitWaitOver])
  // GIT-55: in the web app the on-prem views' data saved to Git is read after start — once the shared connection setup
  // is in place and the start-up fetch has ended (or 60 seconds after the setup, if that fetch takes longer), when the
  // browser is idle; then file by file, each applied as soon as it is read, so the app stays usable meanwhile.
  const [snapshotWaitOver, setSnapshotWaitOver] = useState(false)
  useEffect(() => { if (!setupSynced) return; const timer = window.setTimeout(() => setSnapshotWaitOver(true), 60000); return () => window.clearTimeout(timer) }, [setupSynced])
  const snapshotsPulled = useRef(false)
  useEffect(() => {
    if (snapshotsPulled.current || window.azureDevOps || !git.connected || azure.isSample || !setupSynced || !(startFetchOver || snapshotWaitOver || (autoFetched.current && !azure.connectionProfiles.length))) return
    snapshotsPulled.current = true
    void whenIdle().then(() => git.pullSnapshots()).catch(() => { /* shown when loading from Settings */ })
  }, [git, azure.isSample, azure.connectionProfiles.length, setupSynced, startFetchOver, snapshotWaitOver])
  // View as (CON-89…CON-92): an Admin sees the app as a person or a role, read-only, for this page load only.
  const [viewAs, setViewAs] = useState<ViewAs | null>(null)
  // SET-46, SET-52: the ⚙ pop-up that is open — the page it belongs to (its page key and name), whether it is the page ⚙'s
  // list (list) or an item ⚙, the setting shown (null: the list) and the stream of a row's ⚙ — else null.
  const [settingsAt, setSettingsAt] = useState<{ key: string; list: boolean; setting: SettingId | null; stream?: string; month?: string } | null>(null)
  const [viewAsOpen, setViewAsOpen] = useState(false)
  const access = useAccess(git, azure, viewAs)
  // SET-23: the starter views of the person's own access roles (other-views/role-starters.json) copied once into their
  // My views on this computer — at start once the setup and the roles are loaded, and with every load from Git. Never in
  // View as, with the sample or without Git storage or a work email (startersBlocked); nothing is written to Git.
  const startersRef = useRef<() => Promise<string>>(async () => '')
  useEffect(() => { startersRef.current = async () => {
    if (startersBlocked({ email: azure.creatorEmail, connected: git.connected, isSample: azure.isSample || git.isSample, viewingAs: Boolean(access.viewingAs) }) || !access.policy) return 'starter views: none for now'
    const file = parseStarters((await git.readRoleStarters()).text)
    const result = applyStarters(file, access.ownRights.roles, git.streamsRepository, azure.creatorEmail)
    if (result.ids.length) {
      azure.reloadConnectionProfiles()
      recordJob('starter-views', 'Starter views for your role', { text: `Added to your My views: ${result.copied.join(', ')}. They are yours now: delete or keep them in My settings → My views.` })
      for (const id of result.ids) void azure.fetchConnection(id)
    }
    return `starter views (${result.copied.length} added)`
  } })
  const startersApplied = useRef(false)
  useEffect(() => {
    if (startersApplied.current || !setupSynced || !access.policy || !git.connected) return
    startersApplied.current = true
    void startersRef.current().catch(() => undefined)
  }, [setupSynced, access.policy, git.connected])
  // CAP-50: capacity counts people by their app access roles too; every render uses the loaded access.json.
  setAccessRoles(access.policy?.members)
  setAzureEmails(azure.items, azure.isSample ? [] : teamPeople)
  const viewedPerson = access.viewingAs?.kind === 'person' ? access.viewingAs : undefined
  const my = useMyWork(azure, store, viewedPerson)
  // GIT-22: the app user named in every commit the app writes — the display name Azure DevOps gives for the work email
  // and the work email itself (none while viewing as someone else: nothing is saved then).
  const saverName = my.self.me.email ? my.self.me.name ?? '' : '', saverEmail = azure.isSample ? '' : azure.creatorEmail
  useEffect(() => { setCommitSaver(access.viewingAs ? {} : { name: saverName, email: saverEmail }) }, [access.viewingAs, saverName, saverEmail])
  // Admin → Data & history: everything shared through Git, loaded now (as at start, plus the planning data, roles and
  // Feature setup); each part reports separately so one failure does not hide the rest.
  // GIT-33: the work of the background job (loadEverythingJob.ts); progress names the part being loaded.
  async function loadEverything(progress: (text: string) => void = () => undefined) {
    const loaded: string[] = [], failed: string[] = []
    const step = async (label: string, run: () => Promise<string>) => { progress(`Loading ${label.toLowerCase()}…`); try { loaded.push(await run()) } catch (failure) { failed.push(`${label}: ${failure instanceof Error ? failure.message : String(failure)}`) } }
    await step('Planning data', async () => { if (!confirmReplace(git.dirty, git.status === 'conflict')) return 'planning data skipped: your unsaved changes were kept'; await git.load(); return 'planning data (baselines, release scope, region / role mapping)' })
    await step('Starter views', () => startersRef.current())
    await step('Connection setup', loadConnectionSetup)
    await step('Custom streams', loadCustomStreams)
    await step('On-prem view data', async () => { const result = await git.pullSnapshots(); return `${result.files} on-prem view data file${result.files === 1 ? '' : 's'} (${result.applied.length} newer than here)` })
    await step('Windchill exports', async () => { const result = await git.pullWindchill(); await windchill.reload(); return `${result.files} Windchill export${result.files === 1 ? '' : 's'} (${result.applied.length} newer)` })
    await step('Access roles', async () => { await access.reload(); return 'access roles' })
    await step('Feature setup', async () => { await featureSetup.reload(); return 'Feature setup' })
    return { loaded, failed }
  }
  // The Stream mapping part of a load: the connection setup (azure-views.json with its markers, the person's Other views,
  // CON-120) merged as at start (syncViews), and the custom streams (custom-streams.json).
  async function loadConnectionSetup() { const result = await git.syncViews(azure.creatorEmail); azure.reloadConnectionProfiles(); return result ? `connection setup (${result.added.length} added, ${result.updated.length} updated, ${result.removed.length} removed, ${result.kept.length} kept as changed here)` : 'no connection setup in Git' }
  async function loadCustomStreams() { await customStreams.reload(true); return 'custom streams' }
  // GIT-36: Load latest Release Details — the Stream mapping only (the forced pop-up's job); the Release Details pages
  // then fetch their data as they always do.
  async function loadReleaseDetails(progress: (text: string) => void = () => undefined) {
    const loaded: string[] = [], failed: string[] = []
    const step = async (label: string, run: () => Promise<string>) => { progress(`Loading ${label.toLowerCase()}…`); try { loaded.push(await run()) } catch (failure) { failed.push(`${label}: ${failure instanceof Error ? failure.message : String(failure)}`) } }
    await step('Custom streams', loadCustomStreams)
    await step('Stream mapping', loadConnectionSetup)
    return { loaded, failed }
  }
  // GIT-29…GIT-31: the forced load, once per change of the shared Streams file (azure-views.json)
  // and once for everyone after this release; never in View as, with the sample, without Git or for this computer's own
  // save. It can never be skipped: after a failed load it shows the Git storage connection setup with Retry (GIT-31).
  // GIT-33…GIT-35: Load everything runs as a background job (Jobs done): the pop-up closes at once and stays closed while
  // the job runs — whatever the load does meanwhile (the planning data reloading, this computer's own save of the
  // Streams file) —; one job at a time; a failed job brings the pop-up back in its failed state.
  const [streamsRun, setStreamsRun] = useState<{ failed?: string[] }>({})
  const loadRunning = useSyncExternalStore(subscribeJobs, loadJobRunning)
  // GIT-36…GIT-38: the pop-up starts Load latest Release Details; My settings → Servers and PATs starts Load
  // everything. One at a time: while either runs, neither starts. A failure of either brings the pop-up back failed
  // while the Streams file is not loaded here.
  const startJob = (kind: LoadKind) => {
    const done = startLoadJob(kind, kind === 'mapping' ? loadReleaseDetails : loadEverything, git.streamsRepository, git.streamsVersionNow)
    if (!done) return null
    setStreamsRun({})
    return done.then((result) => { setStreamsRun(result.failed.length ? { failed: result.failed } : {}); return result })
  }
  // GIT-32: Continue without loading after a GitHub outage — for this session; the pop-up comes back at the next start.
  const [streamsSkipped, setStreamsSkipped] = useState(false)
  const streamsDue = streamsUpdateDue({ connected: git.connected, isSample: azure.isSample || git.isSample, viewingAs: Boolean(access.viewingAs), ready: setupSynced && git.status !== 'loading', repository: git.streamsRepository, version: git.streamsVersion, saving: git.streamsSaving })
  // MYD-06…MYD-09: each person's sections, menu and filters, in Git per person.
  const personalViews = usePersonalViews(git, viewedPerson?.email ?? azure.creatorEmail)
  // Historical hours (HIS-05): the report pages (and Team Capacity, CAP-79) read the Azure DevOps items with the history
  // merged in before its cut-off month; every other page (and every write) keeps the Azure DevOps items only.
  const history = useHistory(git)
  const reportAzure = useMemo(() => history.file ? { ...azure, items: withHistory(azure.items, history.file).items } : azure, [azure, history.file])
  const [menuEditor, setMenuEditor] = useState(false)
  // ADM-03: Search settings, from Ctrl K / ⌘ K anywhere.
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
  const listCatalogEntries = useMemo(() => listCatalog(sharedLists.file, epicSetup.file?.lists ?? []), [sharedLists.file, epicSetup.file])
  // EPS-06: the fetched on-prem data, for the drop-downs of Feature fields that name an on-prem field.
  // DSH-16: the Time Writing hours of the On-Demand Dashboards — Team overview's items (with the historical hours) and
  // capacity settings; viewing follows who may see Team overview ("Team insights").
  // (the access roles and Azure emails capacityContext reads are set from the policy and the items: renewed with them)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const dashboardHoursSettings = useMemo(() => capacityContext({ capacitySettings: store.state.capacitySettings, resourceProfiles: store.state.resourceProfiles }), [store.state.capacitySettings, store.state.resourceProfiles, access.policy, reportAzure.items])
  const onPremSources = useMemo(() => [...(store.state.releaseSource ? [store.state.releaseSource] : []), ...(store.state.azureSources ?? [])], [store.state.releaseSource, store.state.azureSources])
  // QV-60: my own naming patterns changing redraws the figures.
  useSyncExternalStore(subscribeMyPatterns, myPatternsVersion)
  // STR-01…06: the custom streams from Git; a change redraws the menu, Home and every stream list.
  const customStreams = useCustomStreams(git)
  useStreamsVersion()
  // OND-01…10: the On-Demand pages (CoNQ, and those added), each in the menu by its name.
  // OND-63: Live | Sample per table page and person; the store gives the pages in Sample with their sample rows.
  const dataMode = useDataMode(personalViews)
  const onDemand = useOnDemand(git, dataMode.isSample, listCatalogEntries)
  const [onDemandId, setOnDemandId] = useState(() => { try { return localStorage.getItem('demand-planning-on-demand-page-v1') ?? '' } catch { return '' } })
  const onDemandPage = onDemand.pages.find((entry) => entry.id === onDemandId) ?? onDemand.pages[0]
  // PGB-02…PGB-11: the menu layout (menu-layout.json): custom groups, group settings, each added page's place, type and
  // co-owners; and the viewer as its rights see them (the work email, the role rights, the Tool Owner right, CON-106).
  const menu = useMenuLayout(git)
  // BKL-55: the Features that track hours per User Story (story-hours.json), for every page.
  const storyHours = useStoryHours(git)
  const viewedEmail = access.viewingAs?.kind === 'person' ? (access.viewingAs.email ?? '').trim().toLowerCase() : access.viewingAs ? '' : access.email
  const viewer: Viewer = { email: viewedEmail, can: access.can, readOnly: access.readOnly, manager: canManagePages(access.policy, access.rights), viewingAs: Boolean(access.viewingAs) }
  const [addPageFor, setAddPageFor] = useState<string | null>(null)
  // OND-136: the file chosen in Add page → Start from a file, handed to the new page once.
  const [startFile, setStartFile] = useState<{ pageId: string; file: StartFile } | null>(null)
  const startFileUsed = useCallback(() => setStartFile(null), [])
  // TVL-01…TVL-12: the Tool Validations master list (tool-validations.json in Git), its sources and who may change it —
  // the Tool Owner and the list's co-owners, never while viewing as someone else, with the sample or without a token that
  // can write. The Tool Validations query's tools are appended whenever its data is fetched (TVL-04).
  const toolStream = defaultStreams.find((stream) => stream.rule === 'tool')!
  const toolProfile = profileForStream(toolStream, azure.connectionProfiles)
  const releaseSources = azure.connectionProfiles.filter((profile) => profile.role === 'release-source').length
  const toolData = toolProfile ? viewSource(store.state, toolProfile.id, toolProfile.role, toolProfile.query, releaseSources) : undefined
  const toolPatterns = useMemo(() => streamPatterns(store.state.releaseSourceSettings, toolStream.name), [store.state.releaseSourceSettings, toolStream.name])
  // TVL-29: the completion date chosen in Stream mapping (TVL-20) dates the tools of the Azure DevOps sources.
  const toolCompletionField = normalizeReleaseSourceSettings(store.state.releaseSourceSettings).toolValidations?.completionField
  const toolValidations = useToolValidations(git, { items: toolData?.items, fetchedAt: toolData?.fetchedAt, patterns: toolPatterns, completionField: toolCompletionField }, { viewer, blocked: access.viewingAs ? 'Viewing as someone else: read only, nothing is saved.' : gitReasonOf(git), by: my.self.me.name?.trim() || azure.creatorEmail.trim() })
  // TVL-36: Pulse Check, the Monthly pack and the cumulative chart count Tool Validations from this master list.
  setToolMasterList(toolValidations.shown.tools)
  const toolSources = useMemo((): SourceData => ({
    streamItems: toolData?.items, patterns: toolPatterns, completionField: toolCompletionField,
    azure: azure.connectionProfiles.filter((profile) => profile.role !== 'time-tracking' && profile.id !== toolProfile?.id).map((profile) => { const data = viewSource(store.state, profile.id, profile.role, profile.query, releaseSources); return { id: profile.id, name: profile.viewName || profile.reason, items: data?.items, fetchedAt: data?.fetchedAt } }),
    windchill: windchill.views.filter((view) => view.exportFile).map((view) => { const data = windchill.sources.find((entry) => entry.viewId === view.id); return { id: view.id, name: view.name, columns: data?.columns ?? view.columns, rows: data?.rows } }),
    pages: onDemand.pages.filter((entry) => kindOf(menu.layout, entry.id) !== 'dashboard' && !entry.sample).map((entry) => ({ id: entry.id, name: entry.name, columns: entry.columns.map((column) => ({ id: column.id, name: column.name })), rows: entry.rows })),
  }), [toolData?.items, toolPatterns, toolCompletionField, azure.connectionProfiles, toolProfile?.id, store.state, releaseSources, windchill.views, windchill.sources, onDemand.pages, menu.layout])
  const toolDaysKey = 'tool-validations:expiry-days'
  // TVL-18: the master list and the expiry list as data sources of the On-Demand Dashboards (the owners' dashboard tabs
  // and every other dashboard), for the roles that see Release Details.
  const toolsReadable = access.sees('release')
  // NFR-08: the data-set builder loads after the first screen.
  const sources = useModule(dashboardSourcesModule)
  const querySources = useModule(querySourcesModule)
  const toolDatasetList = useMemo(() => !sources ? [] : sources.toolDatasets({ file: toolValidations.shown, connected: toolValidations.connected, loaded: toolValidations.loaded }, toolsReadable, utcToday()), [sources, toolValidations.shown, toolValidations.connected, toolValidations.loaded, toolsReadable])
  // DSH-17…DSH-19: the Azure DevOps queries as data sources of the dashboards — the app's own queries with the viewer's
  // rights (the View as role; no My views while viewing as someone else), and the servers and projects of the connections
  // from which a builder adds a saved query (each read with the viewer's own PAT).
  const viewingAsSomeone = Boolean(access.viewingAs)
  const releaseSees = access.sees('release')
  const dashboardAzure = useMemo((): DashboardAzure => {
    const profiles = azure.connectionProfiles
    const connections = new Map<string, { server: string; project: string }>(), servers = new Map<string, string>()
    for (const profile of profiles) {
      let server = ''
      try { server = profile.baseUrl ? profile.baseUrl.replace(/\/+$/, '') : (() => { const url = new URL(profile.url); return `${url.origin}/${url.pathname.split('/').filter(Boolean)[0] ?? ''}` })() } catch { server = '' }
      const project = splitAzureUrl(profile.url, profile.baseUrl).project
      if (!server) continue
      servers.set(server.toLowerCase(), server)
      if (project) connections.set(`${server.toLowerCase()}|${project.toLowerCase()}`, { server, project })
    }
    for (const known of listKnownServers()) { try { const server = collectionUrlFrom(known.serverUrl, known.organization); servers.set(server.toLowerCase(), server) } catch { /* not a server */ } }
    return {
      connections: (wanted) => !querySources ? [] : querySources.connectionDatasets({ profiles, state: store.state, sees: (area) => area === 'release' ? releaseSees : access.sees(area), viewingAs: viewingAsSomeone }, wanted).map((found) => found.dataset),
      profiles, viewingAs: viewingAsSomeone, servers: [...servers.values()],
      queryConnections: [...connections.values()].sort((a, b) => `${a.server} ${a.project}`.localeCompare(`${b.server} ${b.project}`)),
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [querySources, azure.connectionProfiles, store.state.azureSources, store.state.releaseSource, releaseSees, viewingAsSomeone])
  const toolEnv: ToolValidationsEnv = { store: toolValidations, ownersReason: toolValidations.reason || toolOwnersReason(viewer), who: my.self.me.name?.trim() || azure.creatorEmail.trim(), personalDays: personalViews.filter(toolDaysKey, cleanDays), setPersonalDays: (days) => days === undefined ? personalViews.clearFilter(toolDaysKey) : personalViews.setFilter(toolDaysKey, days), sources: toolSources, datasets: toolDatasetList, pages: { git, onDemand, menu, viewer, me: azure.isSample ? '' : azure.creatorEmail.trim().toLowerCase() || my.self.me.name?.trim() || '', views: personalViews, dataMode, publisherName: my.self.me.name?.trim() || azure.creatorEmail.trim(), hours: { items: reportAzure.items, settings: dashboardHoursSettings, allowed: access.sees('insights') }, azure: dashboardAzure } }
  // OND-73, OND-78, OND-90: who an interactive HTML file is published by; the publish schedules of this computer run while the app
  // is open, each only while the person may still publish the page (the Tool Owner or its co-owners).
  const publisherName = my.self.me.name?.trim() || azure.creatorEmail.trim()
  // OND-96: a dashboard's scheduled run reads its definition from Git (else the one last read in this browser).
  const dash = useModule(dashboardAppCore)
  // NFR-08: the values shown in a ⚙ pop-up (settingSaves.ts) load after the first screen.
  const settingSaves = useModule(settingSavesModule)
  const dashboardOf = async (id: string) => { const core = await loadModule(dashboardAppCore); try { const read = await git.readDashboard(id); return read.text == null ? null : core.parseDashboard(read.text, id).dashboard } catch { return core.cachedDashboard(id) } }
  usePublishScheduler({ store: onDemand, views: personalViews, publishedBy: publisherName, kindOf: (id) => kindOf(menu.layout, id), dashboardOf, ready: Boolean(dash), hours: (months) => ({ ...dash!.hoursFor(access.sees('insights'), access.sees('insights') ? dash!.hoursLinesCached(reportAzure.items, months, utcToday(), dashboardHoursSettings) : [], dashboardHoursSettings), ...(reportAzure.isSample ? { sample: true } : {}) }), allowed: (id) => viewer.manager || pageRights(viewer, menu.layout, id).owner ? '' : 'You are no longer the Tool Owner or a co-owner of the page: the scheduled publish did not run.' })
  // Who creates new work items (the email on the Time Writing connection) and whether they may assign them to others.
  const assign = { me: azure.creatorEmail.trim().toLowerCase(), canChoose: access.can('azure.createForOthers') }
  // ACT-26, ACT-27: after the Time Writing fetch (and when the items change), the signed-in person's own Month Tasks
  // are brought to their State — Active with hours, Closed once the month's Actuals are locked or the Feature is
  // finished — as a background job in Jobs done. Never in View as, with the sample, without the right or on-premises.
  useMonthTaskStates({ config: azure.config, pat: azure.pat, items: azure.items, email: azure.creatorEmail, locks: dashboardHoursSettings, fetched: azure.lastRefreshed, busy: azure.busy, isSample: azure.isSample || git.isSample, viewingAs: Boolean(access.viewingAs), canWrite: !access.readOnly && access.can('work.state'), locksLoaded: !git.connected || ['synced', 'saving', 'empty'].includes(git.status), onChanged: (changed) => azure.applyWorkItems(changed, 'Month Task states', `Month Task states checked: ${changed.map((item) => `#${item.id} ${item.state}`).join(', ')}.`.slice(0, 300)) })
  // DMS-10…DMS-19: DP milestone Sprints — the milestone User Stories of the DP releases (PRD, SFV, DT, IQOQ) are moved
  // to the Sprint of the milestone's done date and PRD, SFV, DT closed, as a background job. The DP rows are plain data
  // already loaded (their server is only read); the job gets the Time Writing connection's config and PAT only.
  const dpStream = useMemo(() => streamNamedBy(['DP']), [])
  const dpProfile = dpStream && !dpStream.custom ? profileForStream(dpStream, azure.connectionProfiles) : undefined
  const dpData = dpProfile ? viewSource(store.state, dpProfile.id, dpProfile.role, dpProfile.query, releaseSources) : undefined
  const sharedReleaseSettings = useMemo(() => normalizeReleaseSourceSettings(store.state.releaseSourceSettings), [store.state.releaseSourceSettings])
  const dpEpics = useMemo(() => streamEpics(store.state.releaseSourceSettings, dpStream?.name ?? 'DP'), [store.state.releaseSourceSettings, dpStream])
  const timeWritingOnCloud = useMemo(() => { try { return Boolean(azure.config) && isCloudBase(collectionUrl(azure.config!)) } catch { return false } }, [azure.config])
  const dpMilestoneView = useDpMilestoneSprints({
    config: azure.config, pat: azure.pat, rows: dpData?.items, dpFetchedAt: dpData?.fetchedAt ?? '', board: azure.items, epicIds: dpEpics, threshold: sharedReleaseSettings.matchThreshold ?? defaultMatchThreshold,
    settings: dpMilestoneSprintsOf(sharedReleaseSettings.dpMilestoneSprints), by: my.self.me.name ?? '', timeWritingFetched: azure.lastRefreshed, busy: azure.busy, isSample: azure.isSample || git.isSample, viewingAs: Boolean(access.viewingAs), readOnly: access.readOnly,
    canState: access.can('work.state'), canMove: access.can('work.move'), canRun: access.can('work.milestoneSprints'), cloud: timeWritingOnCloud,
    // Fail closed: the switch counts only once the shared settings were read from Git (DMS-13); without Git storage it stays Off.
    // Nor while this browser's planning data differs from Git (a restored backup, a switch not yet committed).
    settingsLoaded: git.connected && ['synced', 'saving'].includes(git.status) && !git.dirty,
    // DMS-17: one audit entry per User Story as soon as it is changed (or may have been, unconfirmed).
    onStep: (audit) => store.addAudit({ actor: 'u-owner', action: 'DP milestone Sprints', entity: 'AzureDevOps work item', entityId: `#${audit.item.id}`, detail: audit.detail }),
    onDone: ({ changed, allConfirmed }) => {
      // DMS-19: the stories written are merged when every write was confirmed, else the connection is fetched once.
      if (changed.length) azure.applyWorkItems(changed, 'DP milestone Sprints', `DP milestone Sprints: ${changed.length} User Stor${changed.length === 1 ? 'y' : 'ies'} changed (${changed.map((item) => `#${item.id}`).join(', ')}).`.slice(0, 300))
      if (!allConfirmed) void azure.fetchTimeWriting()
    },
  })
  // NAV-42, NAV-46: the start page — Home (the tiles) in the tile view, My dashboard in the classic view.
  const [startView, setStartView] = useState<StartView>(() => loadStartView())
  // NAV-50: the page margins and border of My settings → Look & feel, applied once at start (and at once when changed there).
  useEffect(() => { applyPageLayout(loadPageLayout()) }, [])
  const [requested, setPageNow] = useState<Page>(() => startPageOf(loadStartView()))
  // ACT-46, ACT-47, ACT-51: with unsaved Time Writing changes (the page's own count, ACT-45) what the person asked for
  // waits for the answer to one question; without them it runs at once. go: what was asked for; why: the reason named.
  const [leaveAsk, setLeaveAsk] = useState<{ go: () => void; why: LeaveCause; count: number; saving: boolean; monthLabel: string } | null>(null)
  const leaveGuard = useSyncExternalStore(subscribeLeaveGuard, leaveGuardSnapshot)
  const guarded = (go: () => void, why: LeaveCause) => {
    const guard = leaveGuardSnapshot()
    if (guard && leaveAsks(guard)) setLeaveAsk({ go, why, count: guard.count, saving: guard.saving, monthLabel: guard.monthLabel }); else go()
  }
  // Every page change asked for by the person passes here (the page already shown: nothing to ask); the app's own
  // page changes use setPageNow (ACT-51).
  const setPage = (next: Page) => { if (next === requested) setPageNow(next); else guarded(() => setPageNow(next), 'page') }
  const switchView = (next: StartView) => guarded(() => { setStartView(saveStartView(next)); setPageNow(startPageOf(next)) }, 'page')
  const [headerSlot, setHeaderSlot] = useState<HTMLDivElement | null>(null)
  // The selected month starts on the current month in UTC (NAV-11, NAV-51), the same for every viewer.
  const [month, setMonthNow] = useState(() => utcMonthKey()!)
  // ACT-47: the header's Month asks first; the control shows the month in use until Discard changes.
  const setMonth = (value: string | ((current: string) => string)) => { const next = typeof value === 'function' ? value(month) : value; if (next !== month) guarded(() => setMonthNow(next), 'month') }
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
  // DOC-12: the profile menu's User guide opens the Documentation page on the user guide (a new mount picks the tab).
  const [docsVisit, setDocsVisit] = useState(0)
  const openUserGuide = () => guarded(() => { try { localStorage.setItem('demand-planning-docs-tab-v1', 'USER-GUIDE.md') } catch { /* the guide is the first tab anyway */ } setDocsVisit((visit) => visit + 1); setPageNow('docs') }, 'page')
  const openOnDemand = (id: string) => guarded(() => { setOnDemandId(id); try { localStorage.setItem('demand-planning-on-demand-page-v1', id) } catch { /* this visit only */ } setPageNow('ondemand') }, 'page')
  // Access roles: each menu entry belongs to an area; Settings is always there (each person's own connections and tokens).
  // A page the viewer's roles do not include falls back to the first one they do.
  const areaOf = (id: Page): Area | null => id === 'admin' || id === 'home' ? null : id === 'board' ? (view.onPrem ? 'release' : 'board') : id === 'windchill' || id === 'brite' ? 'release' : id === 'teamcapacity' || id === 'overview' || id === 'pulse' || id === 'pireview' || id === 'kpitracker' ? 'insights' : id === 'mydash' ? 'overview' : id === 'activities' ? 'monthly' : id === 'mypireview' ? 'mywork' : id
  // REC-06: a kind turned off has no page — not in the menu, not on Home, not opened by a link or a remembered choice.
  const allowed = (id: Page) => { if (id === 'home' && startView === 'classic') return false; if (isRecordsPage(id) && !recordsSetup.setup[id].on) return false; const area = areaOf(id); return area == null || access.sees(area) }
  const page = allowed(requested) ? requested : pages.find((entry) => allowed(entry.id))?.id ?? 'admin'
  // NAV-45: count the page opened, only when the person turned My page usage on (this browser only).
  // TOUR-08: the pages the guided tour opens are not counted as visits.
  const touring = useRef(false)
  useEffect(() => { if (!touring.current) recordVisit(page) }, [page])
  const meta = pageMeta(page)
  // Windchill exports, each in the sidebar under Release Details ('' = the import page).
  const windchillViews = windchill.views.filter((entry) => entry.exportFile && entry.showInMenu)
  const [windchillId, setWindchillId] = useState('')
  const windchillView = windchillViews.find((entry) => entry.id === windchillId)
  // "＋ ECP" / "＋ S&S IT" (not imported yet) open the import named after that stream, so the export lands on it (CON-85).
  const [windchillFor, setWindchillFor] = useState('')
  const tableDesign = useMemo(() => normalizeTableDefaults(store.state.tableDefaults), [store.state.tableDefaults])
  const openWindchill = (id: string, stream = '') => guarded(() => { setWindchillId(id); setWindchillFor(id ? '' : stream); setPageNow('windchill') }, 'page')
  // Views shown in the menu that are not the Time Writing backlog nor a default stream: listed under "Other views".
  const others = otherMenuViews(views, azure.connectionProfiles, windchillViews)
  const isOther = page === 'board' ? others.azure.some((entry) => entry.id === view.id) : page === 'windchill' && Boolean(windchillView) && others.windchill.some((entry) => entry.id === windchillView?.id)
  // Menu headings and sub-lists can be collapsed; which ones are closed is remembered in this browser.
  // Phones: the sidebar is an off-canvas menu opened from the top bar; it closes on a choice, on Escape or on the backdrop.
  const [navOpen, setNavOpen] = useState(false)
  // UI-16: the side menu folded to icons on wide screens (« / »), kept per computer.
  const [menuMini, setMenuMini] = useState(() => { try { return localStorage.getItem(menuMiniKey) === '1' } catch { return false } })
  const toggleMenuMini = () => setMenuMini((current) => { const next = !current; try { localStorage.setItem(menuMiniKey, next ? '1' : '0') } catch { /* this visit only */ } return next })
  useEffect(() => { setNavOpen(false) }, [page, viewId, windchillId, onDemandId])
  useEffect(() => { if (!navOpen) return; const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setNavOpen(false) }; window.addEventListener('keydown', close); return () => window.removeEventListener('keydown', close) }, [navOpen])
  // NAV-52, NAV-53: the Release Details sub-lists of earlier versions (release:ads, release:windchill) and the I&D Board
  // heading that held QMS-0025 and Backlog Health are gone; their stored keys are dropped.
  const [collapsed, setCollapsed] = useState<string[]>(() => { try { return readCollapsedNav(localStorage.getItem('demand-planning-nav-collapsed-v1')) } catch { return [] } })
  const saveCollapsed = (next: string[]) => { try { localStorage.setItem('demand-planning-nav-collapsed-v1', JSON.stringify(next)) } catch { /* this visit only */ } return next }
  const toggleNav = (key: string) => setCollapsed((now) => saveCollapsed(now.includes(key) ? now.filter((entry) => entry !== key) : [...now, key]))
  // Expand all / Collapse all (NAV-37): every heading at once.
  // PGB-04: the menu groups — the built-in ones, with the custom groups of the menu layout after On-Demand.
  const customGroups = menuGroups(menu.layout).filter((group) => !group.builtIn)
  const navGroups: string[] = pageGroups.flatMap((group): string[] => group === 'On-Demand' ? [group, ...customGroups.map((entry) => entry.name)] : [group])
  const groupIdOf = (name: string) => builtInGroupOf(name) || customGroups.find((entry) => entry.name === name)?.id || ''
  const groupNameOf = (id: string) => findGroup(menu.layout, id)?.name ?? 'On-Demand'
  const navKeys = navGroups.map(navKeyOf)
  const allCollapsed = navKeys.every((key) => collapsed.includes(key))
  const navButton = (key: string, icon: string, label: string, active: boolean, onClick: () => void) => <button key={key} title={menuMini ? label : undefined} className={active ? 'nav-active' : ''} aria-current={active ? 'page' : undefined} onClick={onClick}><span className="nav-icon">{icon}</span>{label}</button>
  // PGB-04: the added pages of a group that the viewer sees — the On-Demand area (all added pages share it, CON-103) —
  // less the ones hidden in their own menu (MYD-08: "On-Demand" hides them all).
  const addedPages = (groupId: string) => !allowed('ondemand') || personalViews.menu.hidden.includes('ondemand') ? [] : pagesOfGroup(menu.layout, onDemand.pages, groupId).filter((entry) => !personalViews.menu.hidden.includes(`ondemand:${entry.id}`) && !isHidden(menu.layout, entry.id))
  // PGB-15…PGB-17: every page name in the menu, for the unique-name check of the page dialogs; an added page whose name
  // another page also has (two saves at the same time, or older files in Git) shows its group in the menu.
  const menuNames: MenuPageName[] = [
    ...pages.filter((item) => !item.hidden && item.id !== 'ondemand' && item.id !== 'admin' && item.id !== 'board').map((item) => ({ key: `page:${item.id}`, name: item.label, group: item.group === 'Home' ? 'Home' : item.group })),
    ...settingsPages.map((item) => ({ key: `admin:${item.key}`, name: item.label, group: 'Admin' })),
    ...allStreams().map((stream) => ({ key: `stream:${stream.name}`, name: stream.name, group: 'Release Details' })),
    ...onDemand.pages.map((entry) => ({ key: `ondemand:${entry.id}`, name: entry.name, group: groupNameOf(placementOf(menu.layout, entry.id).group) })),
  ]
  const duplicateNames = duplicatePageNames(menuNames)
  // PGB-18: the people co-owners are picked from — everyone Assigned To fetched work (CAP-51), with their work email,
  // the members of the Time Writing team read at start (PGB-21) and the people given app roles by work email.
  const ownerPeople = knownPeople(azure.items, [...(azure.isSample ? [] : teamPeople), ...Object.keys(access.policy?.members ?? {}).map((email) => ({ name: email, email }))])
  const addedLabel = (entry: { id: string; name: string }) => menuLabel({ key: `ondemand:${entry.id}`, name: entry.name, group: groupNameOf(placementOf(menu.layout, entry.id).group) }, duplicateNames)
  const addedButtons = (groupId: string) => addedPages(groupId).map((entry) => navButton(`ondemand:${entry.id}`, placementOf(menu.layout, entry.id).icon, addedLabel(entry), page === 'ondemand' && onDemandPage?.id === entry.id, () => openOnDemand(entry.id)))
  const addedLinks = (groupId: string): HomeLink[] => addedPages(groupId).map((entry) => ({ key: `ondemand:${entry.id}`, label: addedLabel(entry), icon: placementOf(menu.layout, entry.id).icon, open: () => openOnDemand(entry.id) }))
  const menuGitReason = gitReasonOf(git)
  // Settings pages (SET-14): one menu entry each; opening one on a given section (e.g. Stream mapping) shows that
  // section. The page is remounted so it picks up the section asked for.
  const [settingsAsked, setSettingsTab] = useState<SettingsTab>(readSettingsTab)
  // CON-94, SET-27: a page the viewer may not see (Capacity & time without any of its rights) opens the Overview, header included.
  const settingsTab = shownSettingsTab(settingsAsked, access.can)
  const [settingsVisit, setSettingsVisit] = useState(0)
  // SET-15: an older page or section opens where it lives now.
  const openSettings = (asked: SettingsTab, askedSection?: string) => guarded(() => { const { tab, section } = resolveSettings(asked, askedSection); if (section) saveSettingsSection(tab, section); saveSettingsTab(tab); setSettingsTab(tab); setSettingsVisit((visit) => visit + 1); setPageNow('admin') }, 'page')
  // Azure DevOps connections: the Stream mapping section of Admin → Streams.
  const openConnection = () => openSettings('connections', 'mapping')
  // Get started: the setup steps with their live status; the pop-up opens by itself while a required step is open,
  // unless dismissed in this browser. The Setup button in the top bar reopens it.
  const steps = setupSteps({
    gitConnected: git.connected, gitReadOnly: git.readOnly,
    timeWriting: Boolean(azure.config), email: azure.creatorEmail.trim(), pat: Boolean(azure.pat.trim()),
    fetched: azure.items.length > 0 && !azure.isSample, sample: azure.isSample,
    region: my.me.name ? capacityContext(store.state).profiles?.[my.me.name]?.region : undefined, canManage: access.can('people.edit'),
    streams: defaultStreams.filter((stream) => stream.source === 'azure').map((stream) => { const profile = profileForStream(stream, azure.connectionProfiles); return { name: stream.name, connected: Boolean(profile && hasServerPat(serverKey(profile))) } }),
    // DP's data sets count too: without them the DP releases and dates are incomplete.
    fetchProblem: azure.fetchProblem?.kind,
    dataSets: dataSets.map((set) => { const profile = profileForDataSet(set.name, azure.connectionProfiles); return { name: set.name, connected: Boolean(profile && hasServerPat(serverKey(profile))) } }),
  })
  // NAV-40: where each token is created — the admin's links from Git, else the defaults (GitHub's and Azure DevOps' token pages).
  const linkDefaults: SetupLinks = { github: 'https://github.com/settings/personal-access-tokens/new', ...(azure.config?.organization ? { azure: `https://dev.azure.com/${encodeURIComponent(azure.config.organization)}/_usersSettings/tokens` } : {}) }
  const setupLinks: SetupLinks = { ...linkDefaults, ...normalizeSetupLinks(store.state.setupLinks) }
  const openSteps = requiredOpen(steps)
  const [guideOpen, setGuideOpen] = useState(false)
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
  useEffect(() => { if (store.ready && guideAuto && !tourPending && !tour && openSteps > 0 && git.status !== 'loading') { setGuideOpen(true); setGuideAuto(false) } }, [store.ready, guideAuto, tourPending, tour, openSteps, git.status])
  // NAV-41: when the Time Writing data cannot be fetched (token missing, wrong or expired, no connection), Get started
  // opens with the reason — also after "Don't show again automatically" — once per failure; after the tour (TOUR-02).
  const problemAt = azure.fetchProblem?.at
  const problemShown = useRef<string | number | undefined>(undefined)
  useEffect(() => { if (problemAt && !azure.isSample && !tour && problemShown.current !== problemAt) { problemShown.current = problemAt; setGuideOpen(true) } }, [problemAt, azure.isSample, tour])
  const dismissGuide = () => { try { localStorage.setItem(guideKey, 'dismissed') } catch { /* this visit only */ } setGuideOpen(false) }
  const pageProps = { store, month, setMonth }
  // PIR-13, PIR-17, PIR-18: what posting a PI review needs (PI Review, My PI Review, the Close pop-up).
  // CON-114, PIR-31: who may change the PI Review form setup, and why not.
  const piFormBlock = formSetupBlock({ viewingAs: access.viewingAs ? viewAsLabel(access.viewingAs) : '', readOnly: access.readOnly, can: access.can }, git, piForm)
  // CON-115, LST-12: who may change the built-in lists (the right, or a page co-owner) and the setup the panel needs.
  const listsViewer = { email: viewedEmail, viewingAs: access.viewingAs ? viewAsLabel(access.viewingAs) : '', readOnly: access.readOnly, can: access.can }
  const timeWritingServer = azure.config ? collectionUrl(azure.config) : ''
  const listsEnv: SharedListsEnv = {
    store: sharedLists, block: listsBlock(listsViewer, ownsAPage(menu.layout, viewedEmail), git, sharedLists), removeBlock: (usedBy) => removeListBlock(listsViewer, git, sharedLists, usedBy),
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
  const reviewEnv: ReviewEnv = { email: access.email, name: my.self.me.name ?? '', viewingAs: access.viewingAs ? viewAsLabel(access.viewingAs) : '', isSample: azure.isSample, config: azure.config, pat: azure.pat, items: azure.items, addAudit: store.addAudit, formSetup: piForm.setup, openFormSetup: () => openSettings('pireview', 'form'), reviewGit }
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
  const buildStatus = <BuildStatus pending={store.hasPendingSave} failed={store.ready && store.cache.status === 'error'} busy={azure.busy} preview={Boolean(azure.preview)} details={<p className="storage-line" title="Where app data is saved"><strong>Data saved:</strong> {storageLabel}</p>} onBackup={store.ready ? () => exportStateJson({ ...store.state, azureWorkItems: mergeAzureWorkItems(store.state.azureWorkItems ?? [], azure.preview?.items ?? []), ...(azure.preview ? { azureBacklogScope: azure.preview.scope } : {}) }) : undefined} />

  // NAV-43: the Home tiles — one per area, each with links to its pages; only what the viewer may open.
  const pageLink = (id: Page, note?: string): HomeLink[] => allowed(id) && !pageMeta(id).hidden ? [{ key: id, label: pageMeta(id).label, icon: pageMeta(id).icon, open: () => setPage(id), ...(note ? { note } : {}) }] : []
  const tileOf = (tile: Omit<HomeTile, 'open'> & { open?: () => void }): HomeTile | null => tile.open ? { ...tile, open: tile.open } : tile.links.length ? { ...tile, open: tile.links[0].open } : null
  const firstAllowed = (...ids: Page[]) => { const id = ids.find((entry) => allowed(entry)); return id ? () => setPage(id) : undefined }
  const streamLinks: HomeLink[] = access.sees('release') ? [
    // NAV-52: in the menu's order — the streams A–Z (not the "＋ … export" entries), then BRITE.
    ...releaseMenuEntries(windchillViews).flatMap((item): HomeLink[] => {
      if (item.kind === 'azure') { const profile = profileForStream(item.stream, azure.connectionProfiles), entry = profile && views.find((view) => view.id === profile.id); return [entry ? { key: `stream:${item.stream.name}`, label: item.label, icon: pageMeta('board').icon, open: () => openView(entry.id) } : { key: `stream:${item.stream.name}`, label: item.label, icon: '＋', note: 'not set up yet — opens Stream mapping', open: openConnection }] }
      if (item.kind === 'windchill') { const entry = item.view; return [{ key: `windchill:${entry?.id ?? item.stream.name}`, label: item.label, icon: entry ? pageMeta('windchill').icon : '＋', ...(entry ? {} : { note: 'not imported yet' }), open: () => entry ? openWindchill(entry.id) : openWindchill('', item.stream.name) }] }
      return []
    }),
    ...pageLink('brite'),
  ] : []
  const settingsLinks: HomeLink[] = settingsPagesFor(access.can).map((entry) => ({ key: `settings:${entry.key}`, label: entry.label, icon: pageMeta('admin').icon, open: () => openSettings(entry.key) }))
  // NAV-55: the On-Demand page named Resource Mapping (the
  // QE source of DP) gets a Home tile of its own, shown when the page exists and the viewer may open it.
  const resourceMapping = resourceMappingPage(onDemand.pages)
  // Its menu link (shown only when the viewer may open it, as in the menu) is what the tile opens.
  const resourceMappingLink = resourceMapping ? addedLinks(placementOf(menu.layout, resourceMapping.id).group).find((link) => link.key === `ondemand:${resourceMapping.id}`) : undefined
  const homeTiles = visibleTiles([
    // NAV-53: My Work ends with the Time Writing backlog (QMS-0025), as in the menu.
    tileOf({ key: 'mywork', title: 'My Work', detail: `Time Writing, your tasks, the Sprint check, your PI reviews and the ${timeWriting.name} backlog.`, tone: 'sky', open: firstAllowed('activities', 'mywork'), links: [...pageLink('activities'), ...pageLink('mywork'), ...pageLink('bulk'), ...pageLink('mypireview'), ...(access.sees('board') ? [{ key: 'board', label: timeWriting.name, icon: pageMeta('board').icon, open: () => openView(timeWriting.id) }] : []), ...addedLinks('my-work')], ...(my.known && azure.items.length ? { badge: `${my.pending.length} open` } : {}) }),
    tileOf({ key: 'mydash', title: 'My dashboard', detail: 'Your hours against your capacity, your open work and your streams.', tone: 'peach', open: firstAllowed('mydash'), links: [] }),
    tileOf({ key: 'insights', title: 'Team Insights', detail: 'Team overview, Pulse Check and PI Review; the risks, improvements and AI initiatives recorded.', tone: 'lilac', links: [...pageLink('teamcapacity'), ...pageLink('overview'), ...pageLink('pulse'), ...pageLink('pireview'), ...pageLink('risks'), ...pageLink('improvements'), ...pageLink('initiatives'), ...pageLink('kpitracker'), ...addedLinks('data-insights')] }),
    // NAV-53: I&D Board has no page of its own: its tile is shown only while it (or Other views) holds added pages.
    tileOf({ key: 'board', title: 'I&D Board', detail: 'Pages added to I&D Board and Other views.', tone: 'mint', links: [...addedLinks('i-d-board'), ...addedLinks('other-views')] }),
    tileOf({ key: 'release', title: 'Release Details', detail: 'The releases of each stream: DP, CP, IOCC, Content, Tool Validations and the Windchill exports.', tone: 'lemon', links: [...streamLinks, ...addedLinks('release-details')] }),
    tileOf({ key: 'planning', title: 'Planning & Baselines', detail: 'Release baselines against booked hours.', tone: 'teal', links: [...pageLink('baselines')] }),
    ...(resourceMappingLink ? [tileOf({ key: 'resource-mapping', title: 'Resource Mapping', detail: 'Who is the QE of each platform and product — the source of the QE in DP Create Features.', tone: 'mint', open: resourceMappingLink.open, links: [] })] : []),
    tileOf({ key: 'ondemand', title: 'On-Demand', detail: 'Tables the team sets up itself: CoNQ (Cost of Non-Quality) and more.', tone: 'peach', links: addedLinks('on-demand') }),
    // PGB-04: a tile for each group of your own, with its pages.
    ...customGroups.map((group) => tileOf({ key: `group:${group.id}`, title: group.name, detail: `Pages added to ${group.name}.`, tone: 'lilac', links: addedLinks(group.id) })),
    // NAV-53: Backlog Health is linked here, after Snapshots and before Documentation (its menu group is Data & governance).
    tileOf({ key: 'records', title: 'Snapshots & Documents', detail: 'Point-in-time snapshots, Backlog Health and the project documents of this build.', tone: 'sand', links: [...pageLink('snapshots'), ...pageLink('health'), ...pageLink('docs'), ...addedLinks('data-governance')] }),
    tileOf({ key: 'admin', title: 'Admin', detail: 'Streams, Feature setup, PO and team mapping, PI Review setup, people and roles, capacity, pages and reports, data and history.', tone: 'sky', open: () => openSettings('home'), links: settingsLinks }),
    tileOf({ key: 'my', title: mySettingsLabel, detail: 'Your work email, servers and tokens, your views, bulk creation Epics and naming patterns.', tone: 'mint', open: () => openSettings('my'), links: [] }),
  ])

  // ACT-22: the top bar's real height, so sticky page headers (the Time Writing cards) sit right under it.
  const topbarRef = useRef<HTMLElement | null>(null)
  useEffect(() => {
    const bar = topbarRef.current
    if (!bar || typeof ResizeObserver === 'undefined') return
    const apply = () => document.documentElement.style.setProperty('--topbar-h', `${Math.ceil(bar.getBoundingClientRect().height)}px`)
    apply()
    const observer = new ResizeObserver(apply)
    observer.observe(bar)
    return () => observer.disconnect()
  }, [store.ready])
  // NAV-49: the footer's real height (it wraps on narrow screens) keeps the bars fixed at the bottom above it.
  const footerRef = useRef<HTMLElement | null>(null)
  useEffect(() => {
    const footer = footerRef.current
    if (!footer || typeof ResizeObserver === 'undefined') return
    const apply = () => document.documentElement.style.setProperty('--app-footer-h', `${Math.ceil(footer.getBoundingClientRect().height)}px`)
    apply()
    const observer = new ResizeObserver(apply)
    observer.observe(footer)
    return () => observer.disconnect()
  }, [store.ready])
  // NAV-47: the person picker in the top bar, on the person-based pages only (My dashboard always shows you).
  // ACT-48: Time Writing starts empty for every month and person — the month, the name chosen in the Person picker
  // and the person viewed as (what the person chose, never a value derived from loaded data, so nothing typed is
  // dropped by a fetch). The page is mounted anew for each, and a running save holds its rows only in its own.
  const timeWritingScope = `${month}|${my.chosenName}|${viewAs?.kind === 'person' ? viewAs.email || viewAs.name : ''}`
  // The question shows the count as it is now (a running save may write a row meanwhile), else as it was when asked.
  const leaveNow = leaveGuard && leaveAsks(leaveGuard) ? leaveGuard : leaveAsk ?? { count: 0, saving: false, monthLabel: '' }
  const personPage = page === 'activities' || page === 'mywork' || page === 'bulk'
  // NAV-48: the profile menu (top right).
  // RSK-01: Record Risk — on Home, and in the profile menu in the classic view, which has no Home.
  const [riskOpen, setRiskOpen] = useState(false)
  // PIR-214: the start pop-ups wait for each other — the risk question (RSK-10) and the PI review reminder.
  const [riskAsking, setRiskAsking] = useState(false)
  const [reminderShown, setReminderShown] = useState(false)
  // PIR-221: the move pop-up after the PI Review meeting — a start pop-up too (the risk question waits for it).
  const [moveShown, setMoveShown] = useState(false)
  // PIR-214, PIR-215: Open My PI Review of the reminder — the page opened afresh (on the closing PI the reminder set).
  const [myPirVisit, setMyPirVisit] = useState(0)
  const openMyPiReview = () => guarded(() => { setMyPirVisit((visit) => visit + 1); setPageNow('mypireview') }, 'page')
  // RSK-10, PIR-214: the guided tour, Get started, the Streams update prompt or the start-up read of Git is open or about
  // to open: the start pop-ups wait.
  const startPopupsWait = !store.ready || Boolean(tour) || tourPending || guideOpen || (guideAuto && openSteps > 0) || loadRunning || (!streamsSkipped && (streamsDue || Boolean(streamsRun.failed))) || !setupSynced || git.status === 'loading'
  // IMP-01, AII-01: Record Improvement and Record AI Initiative, right after it; each opens the pop-up of its kind.
  const [recordAsked, setRecordOpen] = useState<'' | 'improvements' | 'initiatives'>('')
  // REC-06: only the kinds turned on (everyone records: no menu area is needed, REC-04).
  const recordsOn = recordsSetup.setup
  // REC-06: a kind turned off while its pop-up is open closes it.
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
    blocked: access.viewingAs ? 'Viewing as someone else: read only — nothing is saved.' : azure.isSample || git.isSample ? 'Synthetic sample data is loaded. Saving to Git is disabled.' : !git.connected ? 'Connect Git storage (My settings → Servers and PATs) to change the setup: it is shared with the team through Git.' : git.readOnly ? 'View only: your Git token can read but not save.' : writeBlockedReason(access.readOnly, access.can('storage.shared') ? [] : ['storage.shared'], 'in Git'),
    addAudit: (detail) => store.addAudit({ actor: 'u-owner', action: 'Records setup', entity: 'Records setup', entityId: 'records-setup.json', detail }),
    // RCF-06: the fields of each kind — changed by the holders of its manage permission, in its own data file.
    git, viewingAs: Boolean(access.viewingAs), isSample: azure.isSample || git.isSample, manage: manageOf, people: my.people,
    manageBlocked: (kind) => writeBlockedReason(access.readOnly, manageOf[kind] ? [] : [`${kind}.manage` as const], 'in Git'),
    addFieldsAudit: (kind, detail) => store.addAudit({ actor: 'u-owner', action: 'Record fields', entity: 'Record fields', entityId: kind, detail }),
  }
  const profileActions: ProfileAction[] = [
    { key: 'my', label: mySettingsLabel, icon: '⚙', onClick: () => openSettings('my') },
    { key: 'look', label: lookLabel, icon: '◧', detail: 'Page margins and border, theme, start view and menu', onClick: () => openSettings('look') },
    { key: 'view', label: startView === 'tiles' ? 'Classic view' : 'Tile view', icon: startView === 'tiles' ? '☰' : '⌂', detail: startView === 'tiles' ? 'Open on My dashboard, without Home (the classic view)' : 'Open on Home, the tiles of every area', onClick: () => switchView(startView === 'tiles' ? 'classic' : 'tiles') },
    ...(startView === 'classic' ? recordActions : []),
    ...(access.canViewAs ? [{ key: 'viewas', label: 'View as…', icon: '👁', onClick: () => setViewAsOpen(true) }] : []),
    { key: 'search', label: 'Search settings', icon: '⌕', detail: 'Ctrl K', onClick: () => setSearchOpen(true) },
    { key: 'menu', label: 'Customize menu', icon: '☰', onClick: () => setMenuEditor(true) },
    { key: 'tour', label: 'Take the tour', icon: '▸', detail: 'A short tour of the app on its real pages; it changes nothing', onClick: startTour },
    ...(allowed('docs') ? [{ key: 'guide', label: 'User guide', icon: '?', detail: 'How to use the app, with screenshots and short clips', onClick: openUserGuide }] : []),
  ]
  // GIT-18: newer data in Git, shown on the page in use only when that page's data changed (the others keep theirs for
  // when they are opened); the menu layout and the views are loaded quietly. A page key: the page's id, 'admin:<tab>',
  // or 'ondemand:<page id>' for an added page.
  const pageKey = page === 'ondemand' && onDemandPage ? `ondemand:${onDemandPage.id}` : page === 'admin' ? `admin:${settingsTab}` : page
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
    if (id === 'windchill' && part) return windchillViews.find((entry) => entry.id === part)?.name ?? null
    if (id === 'ondemand' && part) return onDemand.pages.find((entry) => entry.id === part)?.name ?? null
    if (id === 'admin') return part === 'my' || part === 'look' || settingsPages.some((entry) => entry.key === part) ? settingsLabel(part as SettingsTab) : null
    return part ? null : pages.find((entry) => entry.id === id)?.label ?? null
  }
  const pageName = page === 'board' ? view.name : page === 'windchill' && windchillView ? windchillView.name : page === 'admin' ? settingsLabel(settingsTab) : page === 'ondemand' && onDemandPage ? onDemandPage.name : meta.label
  // SET-32…SET-35: the page's ⚙ settings — the sections of this page the person may change (in View as: the viewed
  // rights, as the menu); a Release Details page is a stream's read-only view or its Windchill export.
  const releaseStream = page === 'board' && view.readOnly ? allStreams().find((stream) => profileForStream(stream, azure.connectionProfiles)?.id === view.id)?.name
    : page === 'windchill' && windchillView ? windchillStreamExports(windchillViews).find((entry) => entry.view?.id === windchillView.id)?.stream.name : undefined
  const settingsPage = settingsPageOf(page, releaseStream)
  // SET-53: the rights that count — the viewer's (View as: the viewed person's or role's); the stream mapping is the Tool Owner's.
  const canChange = (action: Action) => action === 'streams.manage' ? access.canManageStreams : access.can(action)
  const pageSettings = settingsPage ? settingsFor(settingsPage, canChange, releaseStream) : []
  const pageSettingsKey = `${pageKey}|${pageName}`
  const pageSettingsGear = pageSettings.length ? <PageSettingsButton pageName={pageName} onOpen={() => setSettingsAt({ key: pageSettingsKey, list: true, setting: null })} /> : null
  // SET-46, SET-48…SET-51: the item ⚙ of a tile / panel / figure of this page (null without a right that changes its setting).
  const itemGear = (item: string, options?: { stream?: string; month?: string }) => {
    const setting = itemSettingFor(settingsPage, item, canChange, options?.stream ?? releaseStream)
    return setting ? <SettingGear label={changeSettingLabel(setting.id, options?.stream)} onOpen={() => setSettingsAt({ key: pageSettingsKey, list: false, setting: setting.id, stream: options?.stream, month: options?.month })} /> : null
  }
  const settingsGears = { page: pageSettingsGear, item: itemGear }
  // PUB-01, PUB-02: Publish interactive HTML… on the report pages — Team Capacity, Team overview, the KPI tracker, each
  // stream's Release page (a read-only stream view, a stream's Windchill export, BRITE), Snapshots and Backlog Health —
  // for a person with "Publish report pages as interactive HTML" who sees the page's area. Not on Pulse Check, PI Review
  // or Baselines.
  const reportArea: Area | null = releaseStream || page === 'brite' ? 'release' : page === 'teamcapacity' || page === 'overview' || page === 'kpitracker' ? 'insights' : page === 'snapshots' || page === 'health' ? page : null
  const publishReason = !reportArea ? '' : access.readOnly ? 'Read only: the access roles are not loaded yet, so this page cannot be published.' : !access.can('pages.publish') ? writeBlockedReason(false, ['pages.publish']) : !access.sees(reportArea) ? `Your role does not see ${pageName}, so it cannot publish it.` : ''
  const publishButton = reportArea ? <Suspense fallback={null}><PublishPageButton key={`${page}:${releaseStream ?? ''}`} page={{ key: releaseStream ? `${page}:${releaseStream}` : page, name: releaseStream ?? pageName, group: releaseStream ? 'Release Details' : meta.group, month: meta.usesMonth ? monthName(month) : undefined, publishedBy: publisherName, reason: publishReason, sample: azure.isSample && page !== 'kpitracker' && page !== 'snapshots' && page !== 'windchill', viewingAs: Boolean(access.viewingAs) }} /></Suspense> : null
  // PUB-19: a failed scheduled publish of this report page, under the page's toolbar.
  const publishNotice = reportArea ? <Suspense fallback={null}><ReportScheduleNotice pageKey={releaseStream ? `${page}:${releaseStream}` : page} name={releaseStream ?? pageName} /></Suspense> : null
  // The pop-up of this page, while the person may still change what it shows (a role change closes it).
  const settingsOpen = settingsAt?.key === pageSettingsKey && settingsPage && (settingsAt.list ? pageSettings.length > 0 : Boolean(settingsAt.setting)) ? settingsAt : null
  const settingsStream = settingsOpen?.stream ?? releaseStream
  const settingShown = settingsOpen?.setting && canChangeSetting(settingsOpen.setting, canChange, settingsPage ?? undefined, settingsStream) ? settingOf(settingsOpen.setting) : null
  const settingsMonth = settingsOpen?.month ?? month
  const settingsValueContext = { settings: capacityContext(store.state), month: settingsMonth, stream: settingsStream, counts: normalizeReleaseSourceSettings(store.state.releaseSourceSettings).countOverrides, records: recordsSetup.setup }
  // The dashboards whose blocks or filters read an On-Demand page (from the definitions last read in this browser).
  const dashboardsReading = (pageId: string) => !dash ? [] : Object.entries(menu.layout.pages).filter(([, entry]) => entry.type === 'dashboard').map(([id]) => id).filter((id) => { const dashboard = dash.cachedDashboard(id); return Boolean(dashboard && [...dashboard.blocks, ...dashboard.filters].some((entry) => dash.pageOfSource(entry.source) === pageId)) })
  const targetOf = (path: string): FilePages => pagesOfFile(path, git.config?.path ?? '', dashboardsReading)
  // GIT-23: the access roles are loaded quietly too, except on Admin → People & access (someone may be editing them there).
  const rolesPage = pageKey === 'admin:resources'
  // PIR-19, PIR-29: the PI Review form and (LST-02) the built-in lists too, except on Admin → PI Review setup (SET-42:
  // someone may be editing the form or its groups there) and Feature setup (someone may be refreshing a list there).
  const quietTarget = (target: FilePages) => target.quiet === 'menu' || target.quiet === 'views' || (target.quiet === 'access' && !rolesPage) || (target.quiet === 'piForm' && pageKey !== 'admin:pireview') || (target.quiet === 'lists' && pageKey !== 'admin:epics') || (target.quiet === 'recordsSetup' && pageKey !== 'admin:pages')
  // An added page's file is named by the page's name ("CoNQ"; its blocks for a dashboard).
  const pageChanges = changesForPage(git.remoteChanges, pageKey, targetOf, quietTarget).map((change) => {
    // OND-122: a page's file is found by its id in either form ("<id>" or "<name>--<id>").
    const blocks = pageIdOfPath(change.path, 'dashboards'), file = blocks ? null : pageIdOfPath(change.path)
    const name = onDemand.pages.find((entry) => entry.id === (blocks ? blocks.id : file?.id))?.name
    return name ? { ...change, label: blocks ? `the blocks of ${name}` : name } : change
  })
  const editsHere = useUnsavedEdits()
  const planningChanged = pageChanges.some((change) => change.planning)
  const unsavedHere = [...editsHere, ...(planningChanged && git.dirty ? ['the planning changes not saved to Git (baselines, release scope, the region / role mapping, the capacity settings, table defaults)'] : [])]
  const fullReload = pageChanges.some((change) => targetOf(change.path).loader === 'reload')
  // Load the newer data: each file read again by the area that holds it.
  const [pageReads, setPageReads] = useState(0)
  async function loadNewer() {
    if (fullReload) { window.location.reload(); return }
    const loaders = [...new Set(pageChanges.map((change) => targetOf(change.path).loader))]
    for (const loader of loaders) {
      if (loader === 'planning') await git.load()
      else if (loader.startsWith('ondemand:')) await onDemand.reloadPage(loader.slice('ondemand:'.length))
      else if (loader === 'access') await access.reload()
      else if (loader === 'featureSetup') await featureSetup.reload()
      else if (loader === 'epicSetup') await epicSetup.reload()
      else if (loader === 'customStreams') await customStreams.reload()
      else if (loader === 'toolValidations') await toolValidations.reload()
      else if (loader === 'piForm') await piForm.reload()
      else if (loader === 'sharedLists') await sharedLists.reload()
      else if (loader === 'connections') { await git.syncViews(azure.creatorEmail); azure.reloadConnectionProfiles() }
      else if (loader === 'monthlyPack') { await monthlyPack.reloadSetup(); await monthlyPack.reloadNotes() }
      else if (loader === 'history') await history.reload()
      else if (loader === 'menu') await menu.reload()
      else if (loader === 'views') personalViews.reload()
      else if (loader === 'rowLocks') await onDemand.reloadLockSettings()
      else if (loader === 'recordsSetup') await recordsSetup.reload()
    }
    // Pages that hold the data they show (an added page's drawer and pop-ups, a dashboard's blocks, the KPI
    // tracker copy) open afresh; the others show the data just loaded and keep their open forms.
    if (pageKey.startsWith('ondemand:') || loaders.includes('remount')) setPageReads((count) => count + 1)
  }
  // The menu layout and the views: read again quietly as soon as a newer version is found.
  const quietPaths = git.remoteChanges.filter((change) => quietTarget(targetOf(change.path))).map((change) => `${change.path}@${change.sha}`).join('|')
  // GIT-21: with a newer menu layout the On-Demand folder is listed again: a page someone else added is read (only pages
  // not known here), one they deleted leaves the menu — unless it is the page in use with edits not saved here (it stays,
  // with its notice of GIT-18).
  const keepOpen = (id: string) => pageKey === `ondemand:${id}` && editsHere.length > 0
  // GIT-23: a newer access.json loaded quietly; when the viewer's own rights change, a short info line on the page in use
  // says who changed them and what (once: it goes with the page or when dismissed). Fail closed stays (CON-101): until
  // the file is read again the rights in force are the ones loaded before.
  const [accessNote, setAccessNote] = useState<{ page: string; text: string } | null>(null)
  const loadAccessQuietly = async () => {
    const change = git.remoteChanges.find((entry) => /(^|\/)access\.json$/.test(entry.path))
    const before = access.ownRights, at = pageKey
    const policy = await access.reload()
    if (policy === undefined) return
    const changes = rightsChanges(before, rightsFor(policy, access.email, false))
    if (changes.length) setAccessNote({ page: at, text: accessChangedText(change?.otherWindow ? 'you in another window of this browser' : change?.by ?? '', changes) })
  }
  const quietLoad = useRef({ menu: menu.reload, views: personalViews.reload, pages: () => onDemand.loadNew(keepOpen), access: loadAccessQuietly, piForm: piForm.reload, lists: sharedLists.reload, recordsSetup: recordsSetup.reload })
  useEffect(() => { quietLoad.current = { menu: menu.reload, views: personalViews.reload, pages: () => onDemand.loadNew(keepOpen), access: loadAccessQuietly, piForm: piForm.reload, lists: sharedLists.reload, recordsSetup: recordsSetup.reload } })
  useEffect(() => {
    if (!quietPaths) return
    if (quietPaths.includes('menu-layout.json@')) { void quietLoad.current.menu(); void quietLoad.current.pages().catch(() => undefined) }
    if (/personal-views/.test(quietPaths)) quietLoad.current.views()
    if (/(^|\/|\|)access\.json@/.test(quietPaths)) void quietLoad.current.access().catch(() => undefined)
    if (/(^|\/|\|)pi-review-form\.json@/.test(quietPaths)) void quietLoad.current.piForm()
    if (/(^|\/|\|)shared-lists\.json@/.test(quietPaths)) void quietLoad.current.lists()
    if (/(^|\/|\|)records-setup\.json@/.test(quietPaths)) void quietLoad.current.recordsSetup()
  }, [quietPaths])
  useEffect(() => { setAccessNote((note) => note && note.page !== pageKey ? null : note) }, [pageKey])
  // SET-19, CON-118: after an Other view or Windchill export is deleted from its own page, the app opens the start page (Home, or the first
  // page the viewer may open) — never a page for a view that is gone — with a confirmation line there (it goes with the
  // page or when dismissed).
  const [goneNote, setGoneNote] = useState<{ page: string; text: string } | null>(null)
  useEffect(() => { setGoneNote((note) => note && note.page !== pageKey ? null : note) }, [pageKey])
  const otherView = { other: isOther, viewingAs: Boolean(access.viewingAs), isSample: azure.isSample, canImportWindchill: access.can('windchill.import'), onGone: (text: string) => {
    const start = startPageOf(startView), target = allowed(start) ? start : pages.find((entry) => allowed(entry.id))?.id ?? 'admin'
    setGoneNote({ page: target, text }); setPage(target)
  } }
  if (!store.ready) return <main className="content"><h1>I&amp;D Quality Demand Planning</h1>{store.loadError ? <Notice tone="error"><p>{store.loadError}</p><p>Do not clear browser data. If you still have an older tab open with unsaved changes, export its JSON backup first.</p><button className="primary" onClick={store.retryLoad}>Retry loading saved data</button></Notice> : <p role="status">Loading saved browser data…</p>}{buildStatus}</main>

  // CHT-17…CHT-20: chart sizes — each viewer's own in their personal views; a Tool Owner (Table, chart and page defaults)
  // saves a built-in chart's size for everyone with Git connected (not with the synthetic sample); View as saves nothing.
  const chartSizeEnv = { views: personalViews, viewOnly: Boolean(access.viewingAs), canSetDefault: access.can('layout.defaults') && git.connected && !git.readOnly && !git.isSample }
  // UI-12: every table follows the shared design default.
  // DPF-02, EPS-09: the On-Demand Table pages a bulk Epic's QE page can be, and a page with its built-in lists.
  const qePages = { pages: onDemand.pages.filter((entry) => !isDashboard(menu.layout, entry.id)).map(({ id, name, columns }) => ({ id, name, columns })), page: onDemand.stored }
  return <QePagesContext.Provider value={qePages}><StoryHoursContext.Provider value={storyHours}><RecordsSetupContext.Provider value={recordsEnv}><ListCatalogContext.Provider value={listCatalogEntries}><PageNamesContext.Provider value={menuNames}><OwnerPeopleContext.Provider value={ownerPeople}><TableDefaultsContext.Provider value={tableDesign}><CustomStreamsContext.Provider value={customStreams}><ReleaseSettingsContext.Provider value={store.state.releaseSourceSettings}><DpMilestoneContext.Provider value={dpMilestoneView}><ReviewEnvContext.Provider value={reviewEnv}><CanContext.Provider value={access.can}><ReadOnlyContext.Provider value={access.readOnly}><EpicSetupContext.Provider value={epicSetup.file}><OnPremContext.Provider value={onPremSources}><ToolValidationsContext.Provider value={toolEnv}><HeaderSlot.Provider value={headerSlot}><ChartSizeEnvContext.Provider value={chartSizeEnv}><div className={`app-shell${navOpen ? ' nav-open' : ''}${menuMini ? ' nav-mini' : ''}`}>
    {navOpen && <div className="nav-backdrop" onClick={() => setNavOpen(false)} aria-hidden="true" />}
    <aside className="sidebar" id="primary-navigation">
      <div className="brand" title="I&amp;D Quality Demand Planning"><div className="brand-mark"><BrandMark /></div><div><strong>I&amp;D Quality</strong><span>Demand Planning</span></div><button type="button" className="nav-mini-toggle" aria-pressed={menuMini} aria-label={menuMini ? 'Expand the menu' : 'Collapse the menu'} title={menuMini ? 'Show the menu with names' : 'Fold the menu to icons'} onClick={toggleMenuMini}>{menuMini ? '»' : '«'}</button></div>
      <div className="nav-fold" role="group" aria-label="Menu headings"><button type="button" className="text-button" disabled={!collapsed.length} onClick={() => setCollapsed(saveCollapsed([]))}>Expand all</button><button type="button" className="text-button" disabled={allCollapsed} onClick={() => setCollapsed(saveCollapsed(navKeys))}>Collapse all</button></div>
      <nav aria-label="Primary navigation">{startView === 'tiles' && <div className="nav-section nav-home"><div className="nav-items">{navButton('home', pageMeta('home').icon, 'Home', page === 'home', () => setPage('home'))}</div></div>}{(() => {
        // MYD-08, PGB-04: pinned pages — built-in ones by their id, added pages as ondemand:<page id>.
        const pinned = personalViews.menu.pinned.flatMap((id) => {
          const added = id.startsWith('ondemand:') ? onDemand.pages.find((entry) => `ondemand:${entry.id}` === id) : undefined
          if (added) return allowed('ondemand') && !isHidden(menu.layout, added.id) ? [{ key: id, icon: placementOf(menu.layout, added.id).icon, label: added.name, active: page === 'ondemand' && onDemandPage?.id === added.id, open: () => openOnDemand(added.id) }] : []
          const item = pages.find((entry) => entry.id === id)
          return item && !item.hidden && allowed(item.id) ? [{ key: id, icon: item.icon, label: item.label, active: page === item.id, open: () => setPage(item.id) }] : []
        })
        return pinned.length ? <div className="nav-section nav-pinned"><span className="nav-group">PINNED</span><div className="nav-items">{pinned.map((item) => <button key={`pin:${item.key}`} className={item.active ? 'nav-active' : ''} aria-current={item.active ? 'page' : undefined} onClick={item.open}><span className="nav-icon">{item.icon}</span>{item.label}</button>)}</div></div> : null
      })()}{navGroups.map((group) => {
        const pageButton = (item: typeof pages[number]) => !allowed(item.id) ? [] : [<button key={item.id} title={menuMini ? item.label : undefined} className={page === item.id ? 'nav-active' : ''} aria-current={page === item.id ? 'page' : undefined} onClick={() => setPage(item.id)}><span className="nav-icon">{item.icon}</span>{item.label}{item.id === 'mywork' && my.pending.length > 0 && <span className="nav-badge" aria-label={`${my.pending.length} pending`}>{my.pending.length}</span>}</button>]
        const windchillMeta = pageMeta('windchill')
        // NAV-52: Release Details is one list — BRITE at its root (CON-84), then every stream's entry (Azure DevOps and
        // Windchill exports, built-in and custom) A–Z, then "＋ ECP export" (CON-87) and Import Windchill export. A stream
        // without a connection (shown in the menu) leads to Settings to set it up; one not imported yet to its import.
        // Other connections and exports go under "Other views".
        const sections: { key: string; entries: React.ReactNode[] }[] = group === 'Release Details' ? [
          { key: 'release:root', entries: access.sees('release') ? [navButton('brite', pageMeta('brite').icon, 'BRITE', page === 'brite', () => setPage('brite'))] : [] },
          { key: 'release:streams', entries: access.sees('release') ? [...releaseMenuEntries(windchillViews).map((entry) => {
            if (entry.kind === 'azure') { const profile = profileForStream(entry.stream, azure.connectionProfiles), found = profile && views.find((item) => item.id === profile.id); return found ? navButton(`view:${found.id}`, pageMeta('board').icon, entry.label, page === 'board' && view.id === found.id, () => openView(found.id)) : <button key={`stream:${entry.stream.name}`} className="nav-missing" title={`Not set up: add a connection named “${entry.stream.name}”`} onClick={openConnection}><span className="nav-icon">＋</span>{entry.label}</button> }
            if (entry.kind === 'windchill') { const shown = entry.view; return shown ? navButton(shown.id, windchillMeta.icon, entry.label, page === 'windchill' && windchillView?.id === shown.id, () => openWindchill(shown.id)) : <button key={`stream:${entry.stream.name}`} className="nav-missing" title={`Not imported yet: import the ${entry.stream.name} export`} onClick={() => openWindchill('', entry.stream.name)}><span className="nav-icon">＋</span>{entry.label}</button> }
            // Several ECP exports (CON-87): "＋ ECP export" adds another with its own name and setup.
            return <button key={`stream:${entry.stream.name}:add`} className="nav-missing" title={`Import another ${entry.stream.name} export (its own name and project folder)`} onClick={() => openWindchill('', entry.stream.name)}><span className="nav-icon">＋</span>{entry.label}</button>
          }), ...(access.can('windchill.import') ? [navButton('windchill', '＋', windchillMeta.label, page === 'windchill' && !windchillView, () => openWindchill(''))] : [])] : [] },
        ] : group === 'Other views' ? [{ key: group, entries: [
          ...others.azure.filter((entry) => access.sees(entry.onPrem ? 'release' : 'board')).map((entry) => navButton(`view:${entry.id}`, pageMeta('board').icon, entry.name, page === 'board' && view.id === entry.id, () => openView(entry.id))),
          ...(access.sees('release') ? others.windchill.map((entry) => navButton(entry.id, pageMeta('windchill').icon, entry.name, page === 'windchill' && windchillView?.id === entry.id, () => openWindchill(entry.id))) : []),
        ] }] : group === 'On-Demand' ? [{ key: group, entries: addedButtons('on-demand') }] : group === 'Settings' ? [{ key: group, entries: settingsPagesFor(access.can).map((entry) => navButton(`settings:${entry.key}`, pageMeta('admin').icon, entry.label, page === 'admin' && settingsTab === entry.key, () => openSettings(entry.key))) }] : [{ key: group, entries: pages.filter((item) => !personalViews.menu.hidden.includes(item.id) && item.group === group && !item.hidden).flatMap((item) => item.id === 'board' ? (access.sees('board') ? views.filter((entry) => !entry.readOnly).map((entry) => navButton(`view:${entry.id}`, item.icon, entry.name, page === 'board' && view.id === entry.id, () => openView(entry.id))) : []) : pageButton(item)) }]
        // PGB-04: the pages added to a built-in group follow its own entries (On-Demand and the custom groups hold only those).
        const groupId = groupIdOf(group)
        if (group !== 'On-Demand' && group !== 'Settings' && groupId) sections.push({ key: `${group}:added`, entries: addedButtons(groupId) })
        const shown = sections.filter((section) => section.entries.length)
        if (!shown.length) return null
        const open = !collapsed.includes(navKeyOf(group))
        const holdsActive = group === (isOther ? 'Other views' : page === 'board' ? (view.readOnly ? 'Release Details' : meta.group) : page === 'ondemand' && onDemandPage ? groupNameOf(placementOf(menu.layout, onDemandPage.id).group) : meta.group)
        // PGB-05: ⋯ on a group the viewer may add a page to opens ＋ Add page for it.
        const canAdd = Boolean(groupId) && !menuGitReason && !addPageReason(viewer, menu.layout, groupId)
        return <div key={group} className="nav-section">
          <div className="nav-group-row"><button type="button" className={`nav-group${holdsActive && !open ? ' nav-group-active' : ''}`} aria-expanded={open} onClick={() => toggleNav(navKeyOf(group))}><span aria-hidden="true">{open ? '▾' : '▸'}</span>{group === 'Settings' ? <>ADMIN{git.dirty && <span className="nav-badge" title="Shared changes not yet saved to Git" aria-label="1 unsaved shared change">1</span>}</> : group.toUpperCase()}</button>
          {canAdd && <button type="button" className="nav-group-more" aria-label={`Add a page to ${group}`} title={`Add a page to ${group}`} onClick={() => setAddPageFor(groupId)}>⋯</button>}</div>
          {/* Collapsed lists stay in the page but are hidden on wide screens only: the narrow sidebar has no headings. */}
          <div className={`nav-items${open ? '' : ' nav-collapsed'}`}>{shown.map((section) => <div key={section.key} className="nav-items">{section.entries}</div>)}</div>
        </div>
      })}</nav>
    </aside>
    {/* SET-27, SET-28: only the pages and sections the viewer may open; My settings and Look & feel for everyone. */}
    {searchOpen && <Suspense fallback={null}><SettingsSearch allowed={(entry) => (entry.tab === 'my' || entry.tab === 'look' || settingsPagesFor(access.can).some((item) => item.key === entry.tab)) && sectionAllowed(entry.tab, entry.section, (action) => access.can(action) || (action === 'lists.manage' && ownsAPage(menu.layout, viewedEmail)))} onOpen={openSettings} onClose={() => setSearchOpen(false)} /></Suspense>}
    {menuEditor && <Suspense fallback={null}><MenuCustomizer pages={[...pages.filter((item) => !item.hidden && item.id !== 'admin' && allowed(item.id)).map(({ id, label, group }) => ({ id, label, group: group as string })), ...(allowed('ondemand') ? onDemand.pages.filter((entry) => !isHidden(menu.layout, entry.id)).map((entry) => ({ id: `ondemand:${entry.id}`, label: entry.name, group: groupNameOf(placementOf(menu.layout, entry.id).group) })) : [])]} menu={personalViews.menu} onChange={personalViews.setMenu} onClose={() => setMenuEditor(false)} /></Suspense>}
    <main>
      <header className="topbar" ref={topbarRef}><button type="button" className="menu-button" aria-label={navOpen ? 'Close menu' : 'Open menu'} aria-expanded={navOpen} aria-controls="primary-navigation" onClick={() => setNavOpen((open) => !open)}>{navOpen ? '✕' : '☰'}</button><h1 title={page === 'ondemand' && onDemandPage ? onDemandPage.description || `${onDemandPage.name}, in ${groupNameOf(placementOf(menu.layout, onDemandPage.id).group)}` : meta.detail}>{page === 'board' ? labelForView(view.name) : page === 'windchill' && windchillView ? windchillView.name : page === 'admin' ? settingsLabel(settingsTab) : page === 'ondemand' && onDemandPage ? onDemandPage.name : meta.label}{page === 'pitesting' && <> <Pill tone="info">Preview</Pill></>}</h1><div className="topbar-slot" ref={setHeaderSlot} /><div className="topbar-actions">{openSteps > 0 && <button type="button" className="ghost setup-button" title="What to configure and how" onClick={() => setGuideOpen(true)}>Setup · {steps.filter((step) => step.required && step.state === 'done').length}/{steps.filter((step) => step.required).length}</button>}<JobsIndicator /><DataStatus azure={azure} />{(meta.usesMonth || (page === 'board' && view.readOnly)) && <label className="month-picker"><span className="sr-only">Month</span><input type="month" aria-label="Month" value={month} onChange={(event) => /^\d{4}-(0[1-9]|1[0-2])$/.test(event.target.value) && setMonth(event.target.value)} /></label>}{personPage && <label className="topbar-person">Person<PersonPicker label="Person" value={my.chosenName} people={my.people} onChange={(name) => { if (name !== my.chosenName) guarded(() => my.setName(name), 'person') }} meLabel={azure.creatorEmail.trim() ? 'Me' : 'Choose a person…'} /></label>}<ThemeToggle /><ProfileMenu name={my.self.me.name ?? ''} email={azure.creatorEmail.trim()} actions={profileActions} /></div></header>
      {access.viewingAs && <div className="view-as-banner" role="status"><span>👁 Viewing as <strong>{viewAsLabel(access.viewingAs)}</strong>{access.viewingAs.kind === 'role' ? '' : access.rights.roles.length ? ` (${access.rights.roles.join(', ')})` : ' (default role)'} — read only: nothing is saved to Azure DevOps or Git.</span><button type="button" className="ghost" onClick={() => setViewAsOpen(true)}>Change</button><button type="button" className="primary" onClick={() => viewAs?.kind === 'person' ? guarded(() => setViewAs(null), 'person') : setViewAs(null)}>Exit View as</button></div>}
      {viewAsOpen && <Suspense fallback={null}><ViewAsDialog current={access.viewingAs} people={viewAsPeople(azure.items, access.policy)} onStart={(next) => guarded(() => { setViewAs(next); setViewAsOpen(false); setPageNow(startPageOf(startView)) }, 'page')} onClose={() => setViewAsOpen(false)} /></Suspense>}
      {!streamsSkipped && !loadRunning && (streamsDue || streamsRun.failed) && <StreamsUpdatePrompt git={git} failed={streamsRun.failed} onRun={() => { void startJob('mapping') }} onContinue={() => { setStreamsSkipped(true); setStreamsRun({}) }} />}
      <DataNotices azure={azure} onOpenConnection={openConnection} />
      {/* CON-101 (fail closed): until the roles file is loaded the app is read-only; say why and what to do. */}
      {movedGit && git.config && <Notice tone="warning" className="git-moved"><strong>The team data has moved</strong> to {movedGit.owner}/{movedGit.repo}. This app is still connected to {git.config.owner}/{git.config.repo}, which is no longer updated.{' '}{git.connected ? <button type="button" className="primary" disabled={git.status === 'loading' || git.status === 'saving'} onClick={() => { if (confirmReplace(git.dirty, git.status === 'conflict')) void git.connect(movedGit, '', false) }}>Switch to {movedGit.owner}/{movedGit.repo}</button> : <button type="button" className="text-button" onClick={() => openSettings('my', 'servers')}>Open Git storage →</button>}</Notice>}
      {access.readOnly && <Notice tone="warning" className="access-read-only"><strong>Read-only:</strong> {access.bootstrap ? <>there are no access roles yet (no {access.path || 'access.json'} in Git storage), so no changes can be made. <button type="button" className="text-button" onClick={() => openSettings('resources', 'rights')}>Set up roles →</button></> : access.error && isRepositoryUnreadable(access.error) ? <>the data repository cannot be read, so the access roles ({access.path || 'access.json'}) cannot be loaded and no changes can be made: {access.error} Nothing in this browser was cleared. <button type="button" className="text-button" onClick={() => openSettings('my', 'servers')}>Open Git storage →</button></>: access.error ? <>the access roles ({access.path || 'access.json'}) could not be read, so no changes can be made: {access.error} <button type="button" className="text-button" onClick={() => openSettings('my', 'servers')}>Open Git storage →</button></> : git.accessScope && !access.loaded ? <>loading the access roles ({access.path || 'access.json'}) from Git storage; no changes can be made until they are loaded.</> : <>the access roles (access.json) are not loaded, so no changes can be made. <button type="button" className="text-button" onClick={() => openSettings('my', 'servers')}>Connect Git storage →</button></>}</Notice>}
      {(git.connected || riskOpen) && <Suspense fallback={null}><RiskCenter git={git} open={riskOpen} onOpen={() => setRiskOpen(true)} onClose={() => setRiskOpen(false)} name={saverName} email={saverEmail} viewingAs={Boolean(access.viewingAs)} isSample={azure.isSample || git.isSample} on={recordsOn.risks.on} fields={recordsOn.risks.fields} people={my.people} onSeeAll={seeAll('risks')} onRecorded={recorded} items={azure.items}
        waiting={startPopupsWait || reminderShown || moveShown} onAsking={setRiskAsking} /></Suspense>}
      {store.ready && !access.viewingAs && !azure.isSample && azure.config && azure.pat.trim() && azure.items.length > 0 && my.self.known && <Suspense fallback={null}><PiReviewReminder email={my.self.me.email} name={my.self.me.name} waiting={startPopupsWait || riskAsking || riskOpen} onOpen={openMyPiReview} onShown={setReminderShown} /></Suspense>}
      {store.ready && !access.viewingAs && !azure.isSample && azure.config && azure.pat.trim() && azure.items.length > 0 && my.self.known && <Suspense fallback={null}><PiReviewMove email={my.self.me.email} name={my.self.me.name} waiting={startPopupsWait || riskAsking || riskOpen} onShown={setMoveShown} onMoved={(moved, detail) => azure.applyWorkItems(moved, 'PI Review move', detail)} onFailed={() => azure.refresh()} /></Suspense>}
      {recordOpen && <Suspense fallback={null}><RecordCenter kind={recordOpen} git={git} onClose={() => setRecordOpen('')} name={saverName} email={saverEmail} viewingAs={Boolean(access.viewingAs)} isSample={azure.isSample || git.isSample} fields={recordsOn[recordOpen].fields} people={my.people} onSeeAll={seeAll(recordOpen)} onSaved={recorded} items={azure.items} /></Suspense>}
      {tour && <Suspense fallback={null}><GuidedTour steps={tourSteps} canOpen={allowed} onOpen={openTourPage} onMenu={tourMenu} onEnd={endTour} /></Suspense>}
      {guideOpen && <Suspense fallback={null}><SetupGuide steps={steps} busy={azure.busy} problem={azure.fetchProblem} links={setupLinks} linkDefaults={linkDefaults} editLinks={access.can('layout.defaults') && git.connected && !git.readOnly && !azure.isSample ? { links: store.state.setupLinks ?? {}, onChange: (links) => store.update((draft) => { draft.setupLinks = links; return draft }), saveBar: <GitSyncBar git={git} /> } : undefined} inputs={{ connectGit: (token) => git.connect({ ...defaultGitRepository, ...git.config }, token, true), saveEmail: (email) => { azure.setCreatorEmail(email) }, savePat: (token) => { azure.rememberPat(token); azure.reloadConnectionProfiles() }, detectEmail: () => azure.config ? import('./azureDevOps').then(({ detectWorkEmail }) => detectWorkEmail(azure.config!, azure.pat)) : Promise.reject(new Error('Set up the Time Writing connection first.')), gitMessage: git.status === 'error' ? git.message : undefined }} onClose={() => setGuideOpen(false)} onDismiss={dismissGuide} onOpenTab={(tab, section) => { openSettings(tab, section); setGuideOpen(false) }} onFetch={() => void azure.refresh()} /></Suspense>}
      {store.cache.status === 'error' && <Notice tone="error"><p>{store.cache.message}</p><div className="button-row"><button className="ghost" onClick={() => exportStateJson(store.state)}>Export JSON backup now</button><button className="primary" onClick={store.retrySave}>Retry browser save</button></div></Notice>}
      <div className="data-notices"><PageGitNotice key={pageKey} page={pageName} changes={pageChanges} unsaved={unsavedHere} fullReload={fullReload} onLoad={loadNewer} />{git.viewsRemoved && <Notice tone="warning" className="views-removed-note">{git.viewsRemoved}{' '}<button type="button" className="text-button" onClick={git.dismissViewsRemoved}>Dismiss</button></Notice>}{goneNote?.page === pageKey && <Notice tone="success" className="view-gone-note">{goneNote.text}{' '}<button type="button" className="text-button" onClick={() => setGoneNote(null)}>Dismiss</button></Notice>}{accessNote?.page === pageKey && <Notice tone="info" className="access-changed-note">{accessNote.text}{' '}<button type="button" className="text-button" onClick={() => setAccessNote(null)}>Dismiss</button></Notice>}</div>
      <SettingsGearContext.Provider value={settingsGears}><PublishButtonContext.Provider value={publishButton}><PublishNoticeContext.Provider value={publishNotice}>
      <Suspense fallback={<p className="muted page-loading" role="status">Loading the page…</p>}><Fragment key={pageReads}>
      {page === 'home' && <HomePage tiles={homeTiles} name={my.me.name} records={recordActions} />}
      {/* MYD-15: My dashboard's blocks read what the app has loaded, each source as the viewer's areas allow; View as: read only, the default layout. */}
      {page === 'mydash' && <MyDashboardPage month={month} azure={reportAzure} store={store} my={{ ...my, ...my.self }} navigate={setPage} views={personalViews} canSetDefault={access.can('layout.defaults')} windchill={windchill}
        sources={{ sees: access.sees, viewingAs: Boolean(access.viewingAs), git, onDemand, isDashboard: (id) => isDashboard(menu.layout, id), history, settings: dashboardHoursSettings, items: reportAzure.items }} />}
      {page === 'overview' && <DashboardPage month={month} azure={reportAzure} navigate={setPage} store={store} setMonth={setMonth} my={my} views={personalViews} canSetDefault={access.can('layout.defaults')} canLock={access.can('capacity.periods')} />}
      {page === 'pulse' && <PulseCheckPage month={month} azure={reportAzure} store={store} my={my} navigate={setPage} windchill={windchill} openWindchill={openWindchill} git={git} pack={monthlyPack} views={personalViews} canPickProfile={access.rights.roles.includes('Admin')} />}
      {page === 'pitesting' && <PiReviewTestingPage azure={azure} store={store} git={git} history={history.file} windchill={windchill} name={saverName} viewingAs={Boolean(access.viewingAs)} isSample={azure.isSample || git.isSample} people={my.people} version={recordsVersion} records={recordsOn} manage={manageOf} onRecordRisk={() => setRiskOpen(true)} onRecordImprovement={() => setRecordOpen('improvements')} />}
      {page === 'pireview' && <PiReviewPage azure={azure} store={store} self={my.self} git={git} history={history.file} windchill={windchill} />}
      {page === 'brite' && <BritePage />}
      {isRecordsPage(page) && <RecordsPage kind={page} git={git} name={saverName} email={saverEmail} viewingAs={Boolean(access.viewingAs)} isSample={azure.isSample || git.isSample} manage={manageOf[page]} fields={recordsOn[page].fields} people={my.people} items={azure.items} version={recordsVersion} views={personalViews} azure={azure}
        onRecord={() => page === 'risks' ? setRiskOpen(true) : setRecordOpen(page)} />}
      {page === 'kpitracker' && <KpiTrackerPage git={git} canManage={access.can('storage.shared')} who={my.me.name || 'Admin'} />}
      {page === 'ondemand' && onDemandPage && kindOf(menu.layout, onDemandPage.id) === 'dashboard' && <CustomDashboardPage key={onDemandPage.id} git={git} store={onDemand} pageId={onDemandPage.id} menu={menu} viewer={viewer} views={personalViews} onOpen={openOnDemand} addPageReason={addPageReason(viewer, menu.layout, placementOf(menu.layout, onDemandPage.id).group)} onAddPage={() => setAddPageFor(placementOf(menu.layout, onDemandPage.id).group)} hours={{ items: reportAzure.items, settings: dashboardHoursSettings, allowed: access.sees('insights'), sample: reportAzure.isSample }} publisherName={publisherName} tools={toolDatasetList} azure={dashboardAzure} />}
      {/* PGB-24: a Table (Query) page — its rows read from a saved Azure DevOps query with the viewer's own PAT, read only. */}
      {page === 'ondemand' && onDemandPage && kindOf(menu.layout, onDemandPage.id) !== 'dashboard' && onDemandPage.source && <QueryTablePage key={onDemandPage.id} git={git} store={onDemand} pageId={onDemandPage.id} onOpen={openOnDemand} kind={kindOf(menu.layout, onDemandPage.id)} menu={menu} viewer={viewer} addPageReason={addPageReason(viewer, menu.layout, placementOf(menu.layout, onDemandPage.id).group)} onAddPage={() => setAddPageFor(placementOf(menu.layout, onDemandPage.id).group)} views={personalViews} azure={dashboardAzure} />}
      {page === 'ondemand' && onDemandPage && kindOf(menu.layout, onDemandPage.id) !== 'dashboard' && !onDemandPage.source && <OnDemandPage key={onDemandPage.id} git={git} store={onDemand} pageId={onDemandPage.id} me={azure.isSample ? '' : azure.creatorEmail.trim().toLowerCase() || my.self.me.name?.trim() || ''} onOpen={openOnDemand} kind={kindOf(menu.layout, onDemandPage.id)} menu={menu} viewer={viewer} addPageReason={addPageReason(viewer, menu.layout, placementOf(menu.layout, onDemandPage.id).group)} onAddPage={() => setAddPageFor(placementOf(menu.layout, onDemandPage.id).group)} views={personalViews} dataMode={dataMode} publisherName={publisherName} startFile={startFile?.pageId === onDemandPage.id ? startFile.file : undefined} onStartFileUsed={startFileUsed} />}
      {page === 'mywork' && <MyWorkPage azure={azure} store={store} my={my} month={month} onOpenActivities={() => setPage('activities')} assign={assign} featureSetup={featureSetup.setups} />}
      {page === 'bulk' && <SprintCheckPage azure={azure} store={store} my={my} />}
      {page === 'mypireview' && <MyPiReviewPage key={myPirVisit} azure={azure} my={my} store={store} git={git} history={history.file} />}
      {page === 'teamcapacity' && <TeamCapacityPage azure={reportAzure} store={store} month={month} git={git} team={azure.isSample ? undefined : teamPeople} historyCutoff={history.file?.cutoff} />}
      {page === 'activities' && <MyActivitiesPage key={timeWritingScope} scope={timeWritingScope} azure={azure} store={store} my={my} month={month} assign={assign} featureSetup={featureSetup.setups} onOpen={setPage} />}
      {page === 'baselines' && <BaselinesPage azure={azure} month={month} store={store} git={git} onOpenSettings={() => openSettings('my', 'servers')} canEdit={access.can('baselines.edit')} />}
      {page === 'windchill' && (windchillView ? <WindchillPage otherView={otherView} view={windchillView} windchill={windchill} git={git} gitNote={git.snapshotNotes[`wc:${windchillView.id}`]} month={month} board={{ azure, stream: windchillStreamExports(windchillViews).find((entry) => entry.view?.id === windchillView.id)?.stream.name ?? windchillView.name, threshold: normalizeReleaseSourceSettings(store.state.releaseSourceSettings).matchThreshold ?? defaultMatchThreshold, assign, featureSetup: featureSetup.setups }} /> : access.can('windchill.import') ? <WindchillExportImport key={windchillFor} stream={windchillFor} windchill={windchill} git={git} onImported={(id) => openWindchill(id)} /> : <Notice tone="info">Your role does not include importing Windchill exports. Open an export from the menu; an Admin can change this in Admin → People & access → Role rights.</Notice>)}
      {page === 'health' && <BacklogHealthPage azure={azure} store={store} />}
      {page === 'board' && <BoardPage otherView={otherView} views={personalViews} canSetDefault={access.can('layout.defaults') && git.connected && !git.readOnly && !git.isSample} azure={azure} store={store} current={view} month={month} git={git} onOpenConnection={openConnection} onOpenSettings={openSettings} onOpenImport={() => openWindchill('', sitStream().name)} assign={assign} featureSetup={featureSetup.setups} />}
      {page === 'snapshots' && <SnapshotsPage {...pageProps} git={git} who={my.me.email || my.me.name || 'unknown'} />}
      {/* SET-26: Pages & reports → Menu groups & pages (PGB-12) and (SET-42) the tabs of PI Review setup (PIR-29) are sections of the Admin pages. */}
      {page === 'admin' && <AdminPage pageNameOf={pageNameOf} listsOwner={ownsAPage(menu.layout, viewedEmail)} pagesMenu={<PagesMenuPage duplicates={duplicateNames} git={git} store={onDemand} menu={menu} viewer={viewer} onOpen={openOnDemand} onAddPage={(group) => setAddPageFor(group ?? '')} />} piReview={(part) => <PiReviewSetupSection part={part} store={piForm} block={piFormBlock} by={my.self.me.name?.trim() || azure.creatorEmail.trim()} items={azure.items} onOpenGroups={() => openSettings('pireview', 'groups')} template={git} />} piGroups={<PiGroupsSection store={piForm} block={piFormBlock} by={my.self.me.name?.trim() || azure.creatorEmail.trim()} items={azure.items} />} look={{ startView, onStartView: switchView, onCustomizeMenu: () => setMenuEditor(true) }} key={`${settingsTab}:${settingsVisit}`} tab={settingsTab} onOpenTab={openSettings} {...pageProps} azure={azure} git={git} access={access} featureSetup={featureSetup} epicSetup={epicSetup} sharedLists={listsEnv} setupSteps={steps} onSearch={() => setSearchOpen(true)} monthlyPack={monthlyPack} history={history} loadEverything={() => startJob('everything')} onOpenBoard={() => setPage('board')} />}
      {page === 'docs' && <DocsPage key={docsVisit} git={git} onConfigure={() => openSettings('my', 'servers')} />}
      <PageDrawMark key={drawKey} pageKey={drawKey} />
      </Fragment></Suspense>
      </PublishNoticeContext.Provider></PublishButtonContext.Provider></SettingsGearContext.Provider>
      {/* SET-46, SET-52: a ⚙ pop-up — the list of the page's settings (page ⚙) or one setting (item ⚙); its editor is the
          Admin one (AdminPage only), saved the same way. SET-53: in View as it says that nothing is saved. */}
      {settingsOpen && settingsPage && (settingsOpen.list || settingShown) && <Suspense fallback={null}><SettingsDialog pageName={pageName}
        list={settingsOpen.list ? pageSettings.map((setting) => ({ setting, title: settingTitle(setting.id), value: settingSaves ? settingSaves.settingValueText(setting.id, settingsValueContext) : '', where: pageSettingRows[settingsPage].find((entry) => entry.id === setting.id)?.where ?? '' })) : undefined}
        shown={settingShown} title={settingShown ? settingTitle(settingShown.id, settingsOpen.stream) : ''} alsoUsed={settingShown ? alsoUsedBy(settingShown.id, settingsPage) : ''}
        readOnly={access.viewingAs ? `Viewing as ${viewAsLabel(access.viewingAs)}: read only — nothing is saved to Git.` : ''}
        ownActions={Boolean(settingShown && settingSaves?.capacityParts.some((part) => part === settingShown.id))}
        onChoose={(id) => setSettingsAt({ ...settingsOpen, setting: id })} onClose={() => setSettingsAt(null)}
        onOpenAdmin={() => { if (!settingShown) return; setSettingsAt(null); if (settingShown.sub) rememberSubSection(`${settingShown.tab}:${settingShown.section}`, settingShown.sub); openSettings(settingShown.tab, settingShown.section) }}>
        {settingShown && <AdminPage key={`${settingShown.id}|${settingsStream ?? ''}|${settingsMonth}`} tab="home" onOpenTab={openSettings} {...pageProps} azure={azure} git={git} access={access} featureSetup={featureSetup} epicSetup={epicSetup} sharedLists={listsEnv} monthlyPack={monthlyPack} history={history} loadEverything={() => startJob('everything')} onOpenBoard={() => setPage('board')}
          only={{ setting: settingShown.id, stream: settingsStream, countsMonth: settingsStream ? settingsMonth : undefined, blocked: access.viewingAs ? 'Viewing as someone else: read only, nothing is saved.' : '', onCancel: () => setSettingsAt(settingsOpen.list ? { ...settingsOpen, setting: null } : null) }} />}
      </SettingsDialog></Suspense>}
      {addPageFor != null && <Suspense fallback={null}><AddPageDialog viewer={viewer} layout={menu.layout} group={addPageFor || undefined} azure={{ connections: dashboardAzure.queryConnections, servers: dashboardAzure.servers, profiles: dashboardAzure.profiles, viewingAs: dashboardAzure.viewingAs }} onCancel={() => setAddPageFor(null)} onCreate={(input) => createPage(onDemand, menu, input)} onCreated={(id, start) => { if (start) setStartFile({ pageId: id, file: start }); setAddPageFor(null); openOnDemand(id) }} /></Suspense>}
      {/* ACT-46: the one question before unsaved Time Writing changes are left. Keep editing, ×, Escape and a click beside
          the pop-up change nothing; Discard changes clears what was typed and then does what was asked for. */}
      {leaveAsk && <Modal eyebrow={leaveEyebrow(leaveNow.monthLabel)} title={leaveTitle} form={false} onClose={() => setLeaveAsk(null)}>
        <p>{leaveQuestion(leaveNow.count, leaveNow.monthLabel, leaveAsk.why)}</p>
        {leaveNow.saving && <p>{leaveSavingNote}</p>}
        <div className="modal-actions">
          <button type="button" className="ghost" autoFocus onClick={() => setLeaveAsk(null)}>{leaveKeep}</button>
          <button type="button" className="danger-button" onClick={() => { const { go } = leaveAsk; setLeaveAsk(null); leaveGuardSnapshot()?.discard(); go() }}>{leaveDiscard}</button>
        </div>
      </Modal>}
      <footer className="app-footer" aria-label="Version" ref={footerRef}><ZoomControl /><DesktopDownload />{buildStatus}</footer>
    </main>
  </div></ChartSizeEnvContext.Provider></HeaderSlot.Provider></ToolValidationsContext.Provider></OnPremContext.Provider></EpicSetupContext.Provider></ReadOnlyContext.Provider></CanContext.Provider></ReviewEnvContext.Provider></DpMilestoneContext.Provider></ReleaseSettingsContext.Provider></CustomStreamsContext.Provider></TableDefaultsContext.Provider></OwnerPeopleContext.Provider></PageNamesContext.Provider></ListCatalogContext.Provider></RecordsSetupContext.Provider></StoryHoursContext.Provider></QePagesContext.Provider>
}
