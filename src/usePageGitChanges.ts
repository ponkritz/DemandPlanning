import { useEffect, useRef, useState } from 'react'
import { changesForPage, pagesOfFile, type FilePages } from './gitWatch'
import { pageIdOfPath } from './pageFiles'
import { useUnsavedEdits } from './pageEdits'
import { accessChangedText, rightsChanges, rightsFor } from './access'
import type { dashboardAppCore } from './appModules'
import type { GitStorage } from './useGitStorage'
import type { AzureWorkspace } from './useAzureWorkspace'
import type { Access } from './useAccess'
import type { OnDemandStore } from './useOnDemand'
import type { MenuLayoutStore } from './useMenuLayout'
import type { PersonalViewsStore } from './usePersonalViews'
import type { FeatureSetup } from './useFeatureSetup'
import type { EpicSetupStore } from './useEpicSetup'
import type { CustomStreamsStore } from './useCustomStreams'
import type { PiFormStore } from './usePiFormSetup'
import type { SharedListsStore } from './useSharedLists'
import type { TableFormulasStore } from './useTableFormulas'
import type { MonthlyPackStore } from './useMonthlyPack'
import type { HistoryStore } from './useHistory'
import type { RecordsSetupStore } from './useRecordsSetup'
import type { useToolValidations } from './useToolValidations'

// Newer data in Git for the page in use (GIT-18, GIT-21, GIT-23) and the notes shown on it (split from App.tsx).
export interface PageGitChangesInput {
  pageKey: string; dash: Awaited<ReturnType<typeof dashboardAppCore>> | undefined; git: GitStorage; azure: AzureWorkspace; access: Access
  onDemand: OnDemandStore; menu: MenuLayoutStore; personalViews: PersonalViewsStore; featureSetup: FeatureSetup; epicSetup: EpicSetupStore
  customStreams: CustomStreamsStore; toolValidations: ReturnType<typeof useToolValidations>; piForm: PiFormStore; sharedLists: SharedListsStore; tableFormulas: TableFormulasStore
  monthlyPack: MonthlyPackStore; history: HistoryStore; recordsSetup: RecordsSetupStore
}

export function usePageGitChanges({ pageKey, dash, git, azure, access, onDemand, menu, personalViews, featureSetup, epicSetup, customStreams, toolValidations, piForm, sharedLists, tableFormulas, monthlyPack, history, recordsSetup }: PageGitChangesInput) {
  // The dashboards whose blocks or filters read an On-Demand page (from the definitions last read in this browser).
  const dashboardsReading = (pageId: string) => !dash ? [] : Object.entries(menu.layout.pages).filter(([, entry]) => entry.type === 'dashboard').map(([id]) => id).filter((id) => { const dashboard = dash.cachedDashboard(id); return Boolean(dashboard && [...dashboard.blocks, ...dashboard.filters].some((entry) => dash.pageOfSource(entry.source) === pageId)) })
  const targetOf = (path: string): FilePages => pagesOfFile(path, git.config?.path ?? '', dashboardsReading)
  // GIT-23: the access roles are loaded quietly too, except on Admin → People & access (someone may be editing them there).
  const rolesPage = pageKey === 'admin:resources' || pageKey === 'people'
  // PIR-19, PIR-29: the PI Review form and (LST-02) the built-in lists too, except on PI Review for who may set it up (SET-80:
  // someone may be editing the form or its groups there) and Feature setup (someone may be refreshing a list there).
  const quietTarget = (target: FilePages) => target.quiet === 'menu' || target.quiet === 'views' || (target.quiet === 'access' && !rolesPage) || (target.quiet === 'piForm' && !(pageKey === 'pireview' && access.can('pireview.setup'))) || (target.quiet === 'lists' && pageKey !== 'admin:epics') || (target.quiet === 'recordsSetup' && pageKey !== 'admin:pages')
  // An added page's file is named by the page's name ("CoNQ"; its blocks for a dashboard).
  const pageChanges = changesForPage(git.remoteChanges, pageKey, targetOf, quietTarget).map((change) => {
    // OND-122: a page's file is found by its id in either form ("<id>" or "<name>--<id>").
    const blocks = pageIdOfPath(change.path, 'dashboards'), file = blocks ? null : pageIdOfPath(change.path)
    const name = onDemand.pages.find((entry) => entry.id === (blocks ? blocks.id : file?.id))?.name
    return name ? { ...change, label: blocks ? `the blocks of ${name}` : name } : change
  })
  const editsHere = useUnsavedEdits()
  const planningChanged = pageChanges.some((change) => change.planning)
  const unsavedHere = [...editsHere, ...(planningChanged && git.dirty ? ['the planning changes not saved to Git (the region / role mapping, the capacity settings, table defaults)'] : [])]
  const fullReload = pageChanges.some((change) => targetOf(change.path).loader === 'reload')
  // Load the newer data: each file read again by the area that holds it.
  const [pageReads, setPageReads] = useState(0)
  async function loadNewer() {
    if (fullReload) { window.location.reload(); return }
    const loaders = [...new Set(pageChanges.map((change) => targetOf(change.path).loader))]
    // Every loader runs; one that fails does not stop the others and is named at the end.
    const failed: string[] = []
    for (const loader of loaders) try {
      if (loader === 'planning') await git.load()
      else if (loader.startsWith('ondemand:')) await onDemand.reloadPage(loader.slice('ondemand:'.length))
      else if (loader === 'access') await access.reload()
      else if (loader === 'featureSetup') await featureSetup.reload()
      else if (loader === 'epicSetup') await epicSetup.reload()
      else if (loader === 'customStreams') await customStreams.reload()
      else if (loader === 'toolValidations') await toolValidations.reload()
      else if (loader === 'piForm') await piForm.reload()
      else if (loader === 'sharedLists') await sharedLists.reload()
      else if (loader === 'tableFormulas') await tableFormulas.reload()
      else if (loader === 'connections') { await git.syncViews(azure.creatorEmail); azure.reloadConnectionProfiles() }
      else if (loader === 'monthlyPack') { await monthlyPack.reloadSetup(); await monthlyPack.reloadNotes() }
      else if (loader === 'history') await history.reload()
      else if (loader === 'menu') await menu.reload()
      else if (loader === 'views') personalViews.reload()
      else if (loader === 'rowLocks') await onDemand.reloadLockSettings()
      else if (loader === 'recordsSetup') await recordsSetup.reload()
    } catch (failure) { failed.push(`${pageChanges.find((change) => targetOf(change.path).loader === loader)?.label ?? loader} (${failure instanceof Error ? failure.message : String(failure)})`) }
    // Pages that hold the data they show (an added page's drawer and pop-ups, a dashboard's blocks, the KPI
    // tracker copy) open afresh; the others show the data just loaded and keep their open forms.
    if (pageKey.startsWith('ondemand:') || loaders.includes('remount')) setPageReads((count) => count + 1)
    if (failed.length) throw new Error(`${failed.join('; ')}.${loaders.length > failed.length ? ' The rest was loaded.' : ''}`)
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
  // PGB-47 (KB-348): a page file changed in Git (a page renamed, added or deleted by someone else without a change of the
  // menu layout): the On-Demand folder is listed again quietly, so the menu and Admin → Menu groups & pages show the
  // page's new name — the changed data of a page stays a notice on that page (GIT-18).
  const pagePaths = git.remoteChanges.filter((change) => /(^|\/)on-demand\/[^/]+\.json$/.test(change.path)).map((change) => `${change.path}@${change.sha}`).join('|')
  useEffect(() => { if (pagePaths) void quietLoad.current.pages().catch(() => undefined) }, [pagePaths])
  useEffect(() => { setAccessNote((note) => note && note.page !== pageKey ? null : note) }, [pageKey])
  // SET-19, CON-118: after an Other view or Windchill export is deleted from its own page, the app opens the start page (Home, or the first
  // page the viewer may open) — never a page for a view that is gone — with a confirmation line there (it goes with the
  // page or when dismissed).
  const [goneNote, setGoneNote] = useState<{ page: string; text: string } | null>(null)
  useEffect(() => { setGoneNote((note) => note && note.page !== pageKey ? null : note) }, [pageKey])
  return { pageChanges, unsavedHere, fullReload, loadNewer, pageReads, accessNote, setAccessNote, goneNote, setGoneNote }
}
