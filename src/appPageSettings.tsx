import { Suspense } from 'react'
import type { Page, pageMeta } from './pages/registry'
import { allStreams, profileForStream, windchillStreamExports } from './streams'
import { writeBlockedReason, type Action, type Area } from './access'
import { settingsDestination } from './settingsTabs'
import { PageSettingsButton, SettingGear } from './components/PageSettings'
import { canChangeSetting, changeSettingLabel, itemSettingFor, settingOf, settingsFor, settingsPageOf, type SettingId } from './pageSettings'
import { capacityContext } from './capacity'
import { exportStamp } from './printExport'
import { PublishPageButton, ReportScheduleNotice, RetiredScheduleNotice } from './appModules'
import type { BacklogView } from './backlogViews'
import type { PageProps } from './pages/types'
import type { AzureWorkspace } from './useAzureWorkspace'
import type { WindchillWorkspace } from './useWindchill'
import type { Access } from './useAccess'
import type { RecordsSetupStore } from './useRecordsSetup'

// The ⚙ pop-up that is open (SET-46, SET-52), as App keeps it.
export type SettingsAt = { key: string; list: boolean; setting: SettingId | null; stream?: string; month?: string } | null

// The page's ⚙ settings, its Publish button and notice, and the ⚙ pop-up shown (split from App.tsx; no hooks).
export interface PageSettingsInput {
  page: Page; view: BacklogView; windchillView: WindchillWorkspace['views'][number] | undefined; windchillViews: WindchillWorkspace['views']
  azure: AzureWorkspace; access: Access; store: PageProps['store']; recordsSetup: RecordsSetupStore; meta: ReturnType<typeof pageMeta>
  pageKey: string; pageName: string; month: string; publisherName: string; repo: string; dataLoading: boolean; settingsAt: SettingsAt; setSettingsAt: (next: SettingsAt) => void
}

export function pageSettingsOf({ page, view, windchillView, windchillViews, azure, access, store, recordsSetup, meta, pageKey, pageName, month, publisherName, repo, dataLoading, settingsAt, setSettingsAt }: PageSettingsInput) {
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
  // PUB-01, PUB-02: Publish interactive HTML… on the report pages — Team Capacity, each
  // stream's Release page (a read-only stream view, a stream's Windchill export, BRITE) and Backlog Health —
  // for a person with "Publish report pages as interactive HTML" who sees the page's area. Not on Pulse Check or PI Review.
  const reportArea: Area | null = releaseStream || page === 'brite' ? 'release' : page === 'teamcapacity' ? 'insights' : page === 'health' ? page : null
  const publishReason = !reportArea ? '' : access.readOnly ? 'Read only: the access roles are not loaded yet, so this page cannot be published.' : !access.can('pages.publish') ? writeBlockedReason(false, ['pages.publish']) : !access.sees(reportArea) ? `Your role does not see ${pageName}, so it cannot publish it.` : ''
  // PUB-11: when the page's data was fetched, for the file's header (never the server or the error text).
  const stream = releaseStream && page === 'board' ? store.state.azureSources?.find((source) => source.connectionId === view.id) : undefined
  const fetchedAt = page === 'windchill' ? store.state.windchillSources?.find((source) => source.viewId === windchillView?.id)?.fetchedAt : stream?.fetchedAt ?? store.state.releaseSource?.fetchedAt
  const dataNote = !fetchedAt ? '' : `Data fetched ${exportStamp(new Date(fetchedAt))}.${azure.fetchProblem && page !== 'windchill' ? ' The last fetch did not succeed, so newer changes can be missing.' : ''}`
  const publishButton = reportArea ? <Suspense fallback={null}><PublishPageButton key={`${page}:${releaseStream ?? ''}`} page={{ key: releaseStream ? `${page}:${releaseStream}` : page, name: releaseStream ?? pageName, group: releaseStream ? 'Release Details' : meta.group, month: meta.usesMonth ? month : undefined, publishedBy: publisherName, reason: publishReason, sample: azure.isSample && page !== 'windchill', viewingAs: Boolean(access.viewingAs), loading: dataLoading || !access.loaded, repo, data: dataNote }} /></Suspense> : null
  // PUB-19: a failed scheduled publish of this report page, under the page's toolbar.
  const publishNotice = reportArea ? <Suspense fallback={null}>{page === 'teamcapacity' && <RetiredScheduleNotice />}<ReportScheduleNotice pageKey={releaseStream ? `${page}:${releaseStream}` : page} name={releaseStream ?? pageName} /></Suspense> : null
  // The pop-up of this page, while the person may still change what it shows (a role change closes it).
  const adminSetting = settingsAt?.key === 'ask-admin' && !settingsAt.list && settingsAt.setting ? settingOf(settingsAt.setting) : null
  const fromAdmin = adminSetting && settingsDestination(adminSetting.tab, adminSetting.sub ?? adminSetting.section, access.can)
  const settingsOpen = fromAdmin ? settingsAt : settingsAt?.key === pageSettingsKey && settingsPage && (settingsAt.list ? pageSettings.length > 0 : Boolean(settingsAt.setting)) ? settingsAt : null
  const settingsStream = fromAdmin ? settingsOpen?.stream : settingsOpen?.stream ?? releaseStream
  const settingShown = settingsOpen?.setting && canChangeSetting(settingsOpen.setting, canChange, fromAdmin ? undefined : settingsPage ?? undefined, settingsStream) ? settingOf(settingsOpen.setting) : null
  const settingsMonth = settingsOpen?.month ?? month
  const settingsValueContext = { settings: capacityContext(store.state), month: settingsMonth, stream: settingsStream, records: recordsSetup.setup }
  return { releaseStream, settingsPage, pageSettings, settingsGears, publishButton, publishNotice, settingsOpen, settingsStream, settingShown, settingsMonth, settingsValueContext }
}
