import { useContext, useState, type ReactNode } from 'react'
import { SectionTabs } from './components/SectionTabs'
import { AddInsightsDialog, AddTabDialog, TabsDialog, TabView } from './components/PageTabs'
import type { ViewAction } from './components/ViewActions'
import { Notice, WriteBlocked } from './components/ui'
import { recordJob } from './backgroundJobs'
import { outcomeText } from './gitSaveQueue'
import { gitReasonOf } from './menuLayout'
import type { OnDemandPage } from './onDemand'
import { addTabReason, insightTargets, orphanTabs, restoreTabs, tabsReason } from './pageTabs'
import { ToolValidationsContext } from './useToolValidations'

// PGB-33…PGB-38: the tabs and insights of an existing added page, for the page components (OnDemandPage, QueryTablePage,
// CustomDashboardPage). usePageTabs gives the page its ⋯ items (＋ Add insights…, ＋ Add tab…, Tabs…), wraps its main
// content in SectionTabs when it has tabs (UI-STANDARDS §7: the main tab named after the page, then its own tabs, the
// choice remembered per page in this browser), the notice of tabs an older app version dropped (PGB-38) and the pop-ups
// (src/components/PageTabs.tsx). A tab page itself, and an embedded page, have none of this.
const chosenKey = (id: string) => `demand-planning-page-tab-v1:${id}`
const mainKey = '@main'
function readChosen(id: string) { try { return localStorage.getItem(chosenKey(id)) ?? mainKey } catch { return mainKey } }
function saveChosen(id: string, key: string) { try { localStorage.setItem(chosenKey(id), key) } catch { /* this visit only */ } }
const message = (failure: unknown) => failure instanceof Error ? failure.message : String(failure)

type Dialog = 'add-tab' | 'tabs' | 'insights' | null
export interface PageTabsUi { items: ViewAction[]; wrap: (main: ReactNode) => ReactNode; notice: ReactNode; dialogs: ReactNode }

// onInsightsAdded: the page's own dashboard got a block from ＋ Add insights (it reads its file again).
export function usePageTabs({ page, embedded, onOpen, onInsightsAdded }: { page: OnDemandPage | undefined; embedded: boolean; onOpen: (id: string) => void; onInsightsAdded?: () => void }): PageTabsUi {
  const tool = useContext(ToolValidationsContext)
  const env = tool?.pages
  const [dialog, setDialog] = useState<Dialog>(null)
  const [chosen, setChosen] = useState(() => page ? readChosen(page.id) : mainKey)
  const [restoring, setRestoring] = useState(false)
  const [restoreError, setRestoreError] = useState('')
  // A tab shown again after ＋ Add insights changed its dashboard reads it again.
  const [rev, setRev] = useState(0)
  const none: PageTabsUi = { items: [], wrap: (main) => main, notice: null, dialogs: null }
  if (!env || !page || embedded || page.tabOf) return none
  const { menu, viewer, git, onDemand: store } = env
  const layout = menu.layout
  const tabs = page.tabs ?? []
  const reason = tabsReason(viewer, layout, git, page)
  const full = addTabReason(tabs)
  const targets = insightTargets(store.pages, layout, (entry) => !tabsReason(viewer, layout, git, entry))
  const insightsReason = gitReasonOf(git) || (targets.length ? '' : 'You may not change any added page: the Tool Owner and the co-owners of a page (or of its group) add insights to it.')
  const choose = (key: string) => { setChosen(key); saveChosen(page.id, key) }
  const items: ViewAction[] = [
    { key: 'add-insights', label: '＋ Add insights…', disabled: Boolean(insightsReason), title: insightsReason || 'Add a KPI tile, chart, table or narrative to a page you choose', onClick: () => setDialog('insights') },
    { key: 'add-tab', label: '＋ Add tab…', disabled: Boolean(reason || full), title: reason || full || `Add a tab to ${page.name}: a table, Insights or a dashboard`, onClick: () => setDialog('add-tab') },
    ...(tabs.length ? [{ key: 'tabs', label: 'Tabs…', disabled: Boolean(reason), title: reason || `Rename, reorder or remove the tabs of ${page.name}`, onClick: () => setDialog('tabs') }] : []),
  ]
  const orphans = orphanTabs(store.pages, page.id, tabs, page.name)
  const restore = () => {
    setRestoring(true); setRestoreError('')
    void store.update(page.id, (base) => ({ ...base, tabs: restoreTabs(base.tabs ?? [], orphans, base.name) }), `Pages & menu: put the tabs ${orphans.map((tab) => tab.name).join(', ')} back on ${page.name}`)
      .then((saved) => recordJob(`pages:${page.id}`, `Put tabs back · ${page.name}`, { text: `${outcomeText(saved)} ${store.filePath(page.id)}` }), (failure: unknown) => setRestoreError(message(failure)))
      .finally(() => setRestoring(false))
  }
  const notice = orphans.length ? <Notice tone="warning" className="pgb-tabs-dropped">{orphans.length === 1 ? 'The tab' : 'The tabs'} {orphans.map((tab) => `“${tab.name}”`).join(', ')} {orphans.length === 1 ? 'is' : 'are'} no longer on {page.name}: an older version of the app saved the page without its list of tabs. {orphans.length === 1 ? 'Its page is' : 'Their pages are'} kept in Git.{' '}
    {reason ? <WriteBlocked reason={reason} /> : <button type="button" className="ghost" disabled={restoring} onClick={restore}>{restoring ? 'Saving to Git…' : 'Put the tabs back'}</button>}
    {restoreError && <> {restoreError}</>}</Notice> : null
  const wrap = (main: ReactNode) => tabs.length ? <SectionTabs page="pages:page-tabs" remember={false} label={`Tabs of ${page.name}`} chosen={chosen} onChoose={choose}
    sections={[{ key: mainKey, label: page.name, node: main }, ...tabs.map((tab) => ({ key: tab.id, label: tab.name, node: <TabView key={`${tab.id}:${rev}`} env={env} tools={tool?.datasets ?? []} host={page} tab={tab} /> }))]} /> : main
  const dialogs = <>
    {dialog === 'add-tab' && <AddTabDialog env={env} host={page} onClose={(added) => { setDialog(null); if (added) choose(added) }} />}
    {dialog === 'tabs' && <TabsDialog env={env} host={page} onClose={() => setDialog(null)} />}
    {dialog === 'insights' && <AddInsightsDialog env={env} tools={tool?.datasets ?? []} targets={targets} current={page.id} onClose={(target, tab) => {
      setDialog(null)
      if (!target) return
      const shown = tab ?? mainKey
      saveChosen(target, shown)
      setRev((value) => value + 1)
      if (target === page.id) { setChosen(shown); if (shown === mainKey) onInsightsAdded?.() } else onOpen(target)
    }} />}
  </>
  return { items, wrap, notice, dialogs }
}
