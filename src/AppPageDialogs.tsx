import { Suspense } from 'react'
import type { Page } from './pages/registry'
import { saveSettingsSection as rememberSubSection, type SettingsTab } from './settingsTabs'
import { alsoUsedBy, pageSettingRows, settingTitle } from './pageSettings'
import { viewAsLabel } from './viewAs'
import { createPage } from './useMenuLayout'
import { playgroundGroup } from './menuLayout'
import type { PlaygroundStore } from './usePlayground'
import type { Viewer } from './menuLayout'
import type { DashboardAzure } from './pages/CustomDashboardPage'
import type { StartFile } from './components/StartFromFileDialog'
import type { SharedListsEnv } from './components/SharedListsPanel'
import type { PageProps } from './pages/types'
import type { GitStorage } from './useGitStorage'
import type { AzureWorkspace } from './useAzureWorkspace'
import type { Access } from './useAccess'
import type { OnDemandStore } from './useOnDemand'
import type { MenuLayoutStore } from './useMenuLayout'
import type { FeatureSetup } from './useFeatureSetup'
import type { EpicSetupStore } from './useEpicSetup'
import type { MonthlyPackStore } from './useMonthlyPack'
import type { HistoryStore } from './useHistory'
import type { useLoadJobs } from './useLoadJobs'
import type { pageSettingsOf, SettingsAt } from './appPageSettings'
import { AddPageDialog, AdminPage, SettingsDialog, type settingSavesModule } from './appModules'

// The pop-ups of the page in use (split from App.tsx): its ⚙ settings pop-up and ＋ Add page.
export type AppPageDialogsProps = Pick<ReturnType<typeof pageSettingsOf>, 'settingsOpen' | 'settingsPage' | 'settingShown' | 'pageSettings' | 'settingsValueContext' | 'settingsStream' | 'settingsMonth'> & {
  pageName: string; settingSaves: Awaited<ReturnType<typeof settingSavesModule>> | undefined; setSettingsAt: (next: SettingsAt) => void
  pageProps: { store: PageProps['store']; month: string; setMonth: (value: string | ((current: string) => string)) => void }
  azure: AzureWorkspace; git: GitStorage; access: Access; featureSetup: FeatureSetup; epicSetup: EpicSetupStore; listsEnv: SharedListsEnv; monthlyPack: MonthlyPackStore; history: HistoryStore
  startJob: ReturnType<typeof useLoadJobs>['startJob']; setPage: (next: Page) => void; openSettings: (asked: SettingsTab, askedSection?: string) => void
  addPageFor: string | null; setAddPageFor: (group: string | null) => void; homeDefault: boolean; viewer: Viewer; menu: MenuLayoutStore; onDemand: OnDemandStore; playground: PlaygroundStore; dashboardAzure: DashboardAzure
  setStartFile: (start: { pageId: string; file: StartFile } | null) => void; openOnDemand: (id: string) => void
}

export function AppPageDialogs({ settingsOpen, settingsPage, settingShown, pageSettings, settingsValueContext, settingsStream, settingsMonth, pageName, settingSaves, setSettingsAt, pageProps, azure, git, access, featureSetup, epicSetup, listsEnv, monthlyPack, history, startJob, setPage, openSettings, addPageFor, setAddPageFor, homeDefault, viewer, menu, onDemand, playground, dashboardAzure, setStartFile, openOnDemand }: AppPageDialogsProps) {
  return <>
    {/* SET-46, SET-52: a ⚙ pop-up — the list of the page's settings (page ⚙) or one setting (item ⚙); its editor is the
        Admin one (AdminPage only), saved the same way. SET-53: in View as it says that nothing is saved. */}
    {settingsOpen && ((settingsPage && settingsOpen.list) || settingShown) && <Suspense fallback={null}><SettingsDialog pageName={settingsOpen.key === 'ask-admin' ? 'Admin' : pageName}
      list={settingsOpen.list && settingsPage ? pageSettings.map((setting) => ({ setting, title: settingTitle(setting.id), value: settingSaves ? settingSaves.settingValueText(setting.id, settingsValueContext) : '', where: pageSettingRows[settingsPage].find((entry) => entry.id === setting.id)?.where ?? '' })) : undefined}
      shown={settingShown} title={settingShown ? settingTitle(settingShown.id, settingsOpen.stream) : ''} alsoUsed={settingShown ? alsoUsedBy(settingShown.id, settingsPage) : ''}
      readOnly={access.viewingAs ? `Viewing as ${viewAsLabel(access.viewingAs)}: read only — nothing is saved to Git.` : ''}
      ownActions={Boolean(settingShown && settingSaves?.capacityParts.some((part) => part === settingShown.id))}
      onChoose={(id) => setSettingsAt({ ...settingsOpen, setting: id })} onClose={() => setSettingsAt(null)}
      onOpenAdmin={() => { if (!settingShown) return; setSettingsAt(null); if (settingShown.sub) rememberSubSection(`${settingShown.tab}:${settingShown.section}`, settingShown.sub); openSettings(settingShown.tab, settingShown.section) }}>
      {settingShown && <AdminPage key={`${settingShown.id}|${settingsStream ?? ''}|${settingsMonth}`} tab="home" onOpenTab={openSettings} {...pageProps} azure={azure} git={git} access={access} featureSetup={featureSetup} epicSetup={epicSetup} sharedLists={listsEnv} monthlyPack={monthlyPack} history={history} loadEverything={() => startJob('everything')} onOpenBoard={() => setPage('board')}
        only={{ setting: settingShown.id, stream: settingsStream, blocked: access.viewingAs ? 'Viewing as someone else: read only, nothing is saved.' : '', onCancel: () => setSettingsAt(settingsOpen.list ? { ...settingsOpen, setting: null } : null) }} />}
    </SettingsDialog></Suspense>}
    {addPageFor != null && <Suspense fallback={null}><AddPageDialog viewer={viewer} layout={menu.layout} group={addPageFor || undefined} homeDefault={homeDefault} azure={{ connections: dashboardAzure.queryConnections, servers: dashboardAzure.servers, profiles: dashboardAzure.profiles, viewingAs: dashboardAzure.viewingAs }} onCancel={() => setAddPageFor(null)} onCreate={(input) => input.group === playgroundGroup ? playground.create(input) : createPage(onDemand, menu, input)} onCreated={(id, start) => { if (start) setStartFile({ pageId: id, file: start }); setAddPageFor(null); openOnDemand(id) }} /></Suspense>}
  </>
}
