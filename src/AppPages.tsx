import type { LinkPage } from './broadcasts'
import { Fragment, Suspense, useState } from 'react'
import { Notice } from './components/ui'
import { HomePage } from './pages/HomePage'
import { PageDrawMark } from './components/PageDrawMark'
import type { Page } from './pages/registry'
import { defaultMatchThreshold, sitStream, windchillStreamExports } from './streams'
import { normalizeReleaseSourceSettings } from './releaseSettings'
import { addPageReason, isDashboard, kindOf, placementOf, type Viewer } from './menuLayout'
import { ownsAPage } from './sharedLists'
import type { StartView, HomeTile } from './homeTiles'
import type { SettingsTab } from './settingsTabs'
import type { BacklogView } from './backlogViews'
import type { DashboardAzure } from './pages/CustomDashboardPage'
import type { StartFile } from './components/StartFromFileDialog'
import type { SharedListsEnv } from './components/SharedListsPanel'
import type { KnownPerson } from './ownerPeople'
import type { duplicatePageNames } from './pageNames'
import type { formSetupBlock } from './piFormBlock'
import type { setupSteps } from './setupGuide'
import type { capacityContext } from './capacity'
import type { PageProps } from './pages/types'
import type { GitStorage } from './useGitStorage'
import type { AzureWorkspace } from './useAzureWorkspace'
import type { WindchillWorkspace } from './useWindchill'
import type { Access } from './useAccess'
import type { MyWork } from './useMyWork'
import type { OnDemandStore } from './useOnDemand'
import type { MenuLayoutStore } from './useMenuLayout'
import type { PersonalViewsStore } from './usePersonalViews'
import type { DataModeStore } from './useDataMode'
import type { FeatureSetup } from './useFeatureSetup'
import type { EpicSetupStore } from './useEpicSetup'
import type { PiFormStore } from './usePiFormSetup'
import type { MonthlyPackStore } from './useMonthlyPack'
import type { HistoryStore } from './useHistory'
import type { RecordsSetupStore } from './useRecordsSetup'
import type { useLoadJobs } from './useLoadJobs'
import type { useToolValidationsEnv } from './useToolValidationsEnv'
import { AdminPage, BacklogHealthPage, BoardPage, BritePage, CustomDashboardPage, DashboardPage, HomeAddRow, DocsPage, KpiTrackerPage, MyActivitiesPage, MyDashboardPage, MyPiReviewPage, MyWorkPage, OnDemandPage, PagesMenuPage, PiGroupsSection, PiReviewPage, PiReviewSetupSection, PulseCheckPage, QueryTablePage, RecordsPage, SnapshotsPage, SprintCheckPage, TeamCapacityPage, WindchillExportImport, WindchillPage, isRecordsPage } from './appModules'

type WindchillView = WindchillWorkspace['views'][number]
type RecordKind = 'risks' | 'improvements' | 'initiatives'

// The page shown for the menu entry in use (split from App.tsx): one page at a time, each loaded on demand, inside
// the loading note; read again (pageReads) when newer data in Git asks for it.
export interface AppPagesProps {
  askedRow: string | null; closeAskedRow: () => void
  page: Page; pageReads: number; drawKey: string; homeTiles: HomeTile[]; homePageButtons: { id: string; label: string; open: () => void }[]; onHomeAddPage?: () => void; recordActions: { key: string; label: string; icon: string; detail: string; onClick: () => void }[]
  store: PageProps['store']; pageProps: { store: PageProps['store']; month: string; setMonth: (value: string | ((current: string) => string)) => void }
  month: string; setMonth: (value: string | ((current: string) => string)) => void; setPage: (next: Page) => void
  azure: AzureWorkspace; reportAzure: AzureWorkspace; git: GitStorage; access: Access; my: MyWork; windchill: WindchillWorkspace; history: HistoryStore
  personalViews: PersonalViewsStore; onDemand: OnDemandStore; menu: MenuLayoutStore; viewer: Viewer; viewedEmail: string; dataMode: DataModeStore
  dashboardHoursSettings: ReturnType<typeof capacityContext>; monthlyPack: MonthlyPackStore; saverName: string; saverEmail: string
  recordsVersion: number; recordsOn: RecordsSetupStore['setup']; manageOf: Record<RecordKind, boolean>; setRiskOpen: (open: boolean) => void; setRecordOpen: (kind: '' | 'improvements' | 'initiatives') => void
  onDemandPage: OnDemandStore['pages'][number] | undefined; openOnDemand: (id: string) => void; setAddPageFor: (group: string | null) => void; publisherName: string
  toolDatasetList: ReturnType<typeof useToolValidationsEnv>['toolDatasetList']; dashboardAzure: DashboardAzure
  startFile: { pageId: string; file: StartFile } | null; startFileUsed: () => void; assign: { me: string; canChoose: boolean }; featureSetup: FeatureSetup
  teamPeople: KnownPerson[]; timeWritingScope: string; myPirVisit: number; piReviewVisit: number; docsVisit: number; docsAt: string
  windchillView: WindchillView | undefined; windchillViews: WindchillView[]; windchillFor: string; openWindchill: (id: string, stream?: string) => void
  otherView: { other: boolean; viewingAs: boolean; isSample: boolean; canImportWindchill: boolean; onGone: (text: string) => void }
  view: BacklogView; openConnection: () => void; openSettings: (asked: SettingsTab, askedSection?: string) => void
  pageNameOf: (key: string) => string | null; linkPages?: LinkPage[]; duplicateNames: ReturnType<typeof duplicatePageNames>; piForm: PiFormStore; piFormBlock: ReturnType<typeof formSetupBlock>
  startView: StartView; switchView: (next: StartView) => void; setMenuEditor: (open: boolean) => void; settingsTab: SettingsTab; settingsVisit: number; adminDraft?: import('./settingsTabs').AdminDraft; clearAdminDraft: () => void
  epicSetup: EpicSetupStore; listsEnv: SharedListsEnv; steps: ReturnType<typeof setupSteps>; setSearchOpen: (open: boolean) => void; startJob: ReturnType<typeof useLoadJobs>['startJob']
}

export function AppPages({ askedRow, closeAskedRow, linkPages, page, pageReads, drawKey, homeTiles, homePageButtons, onHomeAddPage, recordActions, store, pageProps, month, setMonth, setPage, azure, reportAzure, git, access, my, windchill, history, personalViews, onDemand, menu, viewer, viewedEmail, dataMode, dashboardHoursSettings, monthlyPack, saverName, saverEmail, recordsVersion, recordsOn, manageOf, setRiskOpen, setRecordOpen, onDemandPage, openOnDemand, setAddPageFor, publisherName, toolDatasetList, dashboardAzure, startFile, startFileUsed, assign, featureSetup, teamPeople, timeWritingScope, myPirVisit, piReviewVisit, docsVisit, docsAt, windchillView, windchillViews, windchillFor, openWindchill, otherView, view, openConnection, openSettings, pageNameOf, duplicateNames, piForm, piFormBlock, startView, switchView, setMenuEditor, settingsTab, settingsVisit, adminDraft, clearAdminDraft, epicSetup, listsEnv, steps, setSearchOpen, startJob }: AppPagesProps) {
  const [homeAdding, setHomeAdding] = useState<string | null>(null)
  const rowPage = askedRow ?? (page === 'home' ? homeAdding : null)
  return (
    <Suspense fallback={<p className="muted page-loading" role="status">Loading the page…</p>}><Fragment key={pageReads}>
    {/* NAV-62: a table page's Home button adds a row to it in its own row form, on Home (HomeAddRow, loaded with the click);
        a Dashboard or a query page opens instead. */}
    {page === 'home' && <HomePage tiles={homeTiles} name={my.me.name} records={recordActions} onAddPage={onHomeAddPage}
      pageButtons={homePageButtons.map((entry) => { const stored = onDemand.pages.find((item) => item.id === entry.id); const addsRow = Boolean(stored) && !stored!.source && kindOf(menu.layout, entry.id) !== 'dashboard'; return { key: entry.id, label: entry.label, detail: addsRow ? `Add a row to ${stored!.name}` : `Open ${entry.label}`, onClick: addsRow ? () => setHomeAdding(entry.id) : entry.open } })} />}
    {rowPage && <HomeAddRow key={rowPage} git={git} store={onDemand} pageId={rowPage} menu={menu} viewer={viewer} me={azure.isSample ? '' : azure.creatorEmail.trim().toLowerCase() || my.self.me.name?.trim() || ''} onClose={askedRow ? closeAskedRow : () => setHomeAdding(null)} />}
    {/* MYD-15: My dashboard's blocks read what the app has loaded, each source as the viewer's areas allow; View as: read only, the default layout. */}
    {page === 'mydash' && <MyDashboardPage month={month} azure={reportAzure} store={store} my={{ ...my, ...my.self }} navigate={setPage} views={personalViews} canSetDefault={access.can('layout.defaults')} windchill={windchill}
      sources={{ sees: access.sees, viewingAs: Boolean(access.viewingAs), git, onDemand, isDashboard: (id) => isDashboard(menu.layout, id), history, settings: dashboardHoursSettings, items: reportAzure.items }} />}
    {page === 'overview' && <DashboardPage month={month} azure={reportAzure} navigate={setPage} store={store} setMonth={setMonth} my={my} views={personalViews} canSetDefault={access.can('layout.defaults')} canLock={access.can('capacity.periods')} />}
    {page === 'pulse' && <PulseCheckPage month={month} azure={reportAzure} store={store} my={my} navigate={setPage} windchill={windchill} openWindchill={openWindchill} git={git} pack={monthlyPack} views={personalViews} canPickProfile={access.rights.roles.includes('Admin')} />}
    {page === 'pireview' && <PiReviewPage key={piReviewVisit} sees={access.sees} azure={azure} store={store} self={my.self} git={git} history={history.file} windchill={windchill} piForm={piForm} piFormBlock={piFormBlock} by={my.self.me.name?.trim() || azure.creatorEmail.trim()}
      actions={{ git, azure, name: saverName, viewingAs: Boolean(access.viewingAs), isSample: azure.isSample || git.isSample, people: my.people, version: recordsVersion, records: recordsOn, manage: manageOf, onRecordRisk: () => setRiskOpen(true), onRecordImprovement: () => setRecordOpen('improvements') }}
      site={{ onDemand, isDashboard: (id) => isDashboard(menu.layout, id), settings: dashboardHoursSettings, history, items: reportAzure.items, viewingAs: Boolean(access.viewingAs) }} />}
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
    {/* CAP-87, CAP-90: Team Capacity with Team overview's tabs, each drawn by Team overview's page with the same rights as there. */}
    {page === 'teamcapacity' && <TeamCapacityPage azure={reportAzure} store={store} month={month} git={git} team={azure.isSample ? undefined : teamPeople} historyCutoff={history.file?.cutoff}
      overviewTab={(tab) => <DashboardPage only={tab} month={month} azure={reportAzure} navigate={setPage} store={store} setMonth={setMonth} my={my} views={personalViews} canSetDefault={access.can('layout.defaults')} canLock={access.can('capacity.periods')} />} />}
    {page === 'activities' && <MyActivitiesPage key={timeWritingScope} scope={timeWritingScope} azure={azure} store={store} my={my} month={month} assign={assign} featureSetup={featureSetup.setups} onOpen={setPage} />}
    {page === 'windchill' && (windchillView ? <WindchillPage key={windchillView.id} otherView={otherView} view={windchillView} windchill={windchill} git={git} gitNote={git.snapshotNotes[`wc:${windchillView.id}`]} month={month} board={{ azure, stream: windchillStreamExports(windchillViews).find((entry) => entry.view?.id === windchillView.id)?.stream.name ?? windchillView.name, threshold: normalizeReleaseSourceSettings(store.state.releaseSourceSettings).matchThreshold ?? defaultMatchThreshold, assign, featureSetup: featureSetup.setups }} /> : access.can('windchill.import') ? <WindchillExportImport key={windchillFor} stream={windchillFor} windchill={windchill} git={git} onImported={(id) => openWindchill(id)} /> : <Notice tone="info">Your role does not include importing Windchill exports. Open an export from the menu; an Admin can change this in Admin → People & access → Role rights.</Notice>)}
    {page === 'health' && <BacklogHealthPage azure={azure} store={store} />}
    {page === 'board' && <BoardPage otherView={otherView} views={personalViews} canSetDefault={access.can('layout.defaults') && git.connected && !git.readOnly && !git.isSample} azure={azure} store={store} current={view} month={month} git={git} onOpenConnection={openConnection} onOpenSettings={openSettings} onOpenImport={() => openWindchill('', sitStream().name)} assign={assign} featureSetup={featureSetup.setups} />}
    {page === 'snapshots' && <SnapshotsPage {...pageProps} git={git} who={my.me.email || my.me.name || 'unknown'} />}
    {/* SET-26: Pages & reports → Menu groups & pages (PGB-12) and (SET-42) the tabs of PI Review setup (PIR-29) are sections of the Admin pages. */}
    {page === 'admin' && <AdminPage adminDraft={adminDraft} clearAdminDraft={clearAdminDraft} linkPages={linkPages} pageNameOf={pageNameOf} listsOwner={ownsAPage(menu.layout, viewedEmail)} pagesMenu={<PagesMenuPage duplicates={duplicateNames} git={git} store={onDemand} menu={menu} viewer={viewer} onOpen={openOnDemand} onAddPage={(group) => setAddPageFor(group ?? '')} />} piReview={(part) => <PiReviewSetupSection part={part} store={piForm} block={piFormBlock} by={my.self.me.name?.trim() || azure.creatorEmail.trim()} items={azure.items} onOpenGroups={() => openSettings('pireview', 'groups')} template={git} />} piGroups={<PiGroupsSection store={piForm} block={piFormBlock} by={my.self.me.name?.trim() || azure.creatorEmail.trim()} items={azure.items} />} look={{ startView, onStartView: switchView, onCustomizeMenu: () => setMenuEditor(true) }} key={`${settingsTab}:${settingsVisit}`} tab={settingsTab} onOpenTab={openSettings} {...pageProps} azure={azure} git={git} access={access} featureSetup={featureSetup} epicSetup={epicSetup} sharedLists={listsEnv} setupSteps={steps} onSearch={() => setSearchOpen(true)} monthlyPack={monthlyPack} history={history} loadEverything={() => startJob('everything')} onOpenBoard={() => setPage('board')} />}
    {page === 'docs' && <DocsPage key={docsVisit} git={git} onConfigure={() => openSettings('my', 'servers')} at={docsAt} />}
    <PageDrawMark key={drawKey} pageKey={drawKey} />
    </Fragment></Suspense>
  )
}
