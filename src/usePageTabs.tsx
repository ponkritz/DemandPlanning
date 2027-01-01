import { useContext, useState, type ReactNode } from 'react'
import { SectionTabs } from './components/SectionTabs'
import { AddInsightsDialog, AddTabDialog, pageHost, TabsDialog, TabView } from './components/PageTabs'
import type { ViewAction } from './components/ViewActions'
import { Notice, WriteBlocked } from './components/ui'
import { recordJob } from './backgroundJobs'
import { outcomeText } from './gitSaveQueue'
import { gitReasonOf } from './menuLayout'
import type { OnDemandPage } from './onDemand'
import { addTabReason, maxPageTabs, insightTargets, orphanTabs, restoreTabs, tabsReason, type TabsHost } from './pageTabs'
import { ToolValidationsContext } from './useToolValidations'

// PGB-33…PGB-38: the tabs and insights of an existing added page, for the page components (OnDemandPage, QueryTablePage,
// CustomDashboardPage). usePageTabs gives the page its ⋯ items (＋ Add insights…, ＋ Add tab…, Tabs…), wraps its main
// content in SectionTabs when it has tabs (UI-STANDARDS §7: the main tab named after the page, then its own tabs, the
// choice remembered per page in this browser), the notice of tabs an older app version dropped (PGB-38) and the pop-ups
// (src/components/PageTabs.tsx). A tab page itself, and an embedded page, have none of this. PGB-41: useTabsUi is the same
// for a built-in page (useBuiltinPageTabs).
const chosenKey = (id: string) => `demand-planning-page-tab-v1:${id}`
const mainKey = '@main'
function readChosen(id: string) { try { return localStorage.getItem(chosenKey(id)) ?? mainKey } catch { return mainKey } }
function saveChosen(id: string, key: string) { try { localStorage.setItem(chosenKey(id), key) } catch { /* this visit only */ } }
const message = (failure: unknown) => failure instanceof Error ? failure.message : String(failure)

type Dialog = 'add-tab' | 'tabs' | 'insights' | null
// CAP-87: a page with tabs of its own (Team Capacity) puts the added tabs after its built-in tabs in one row: `sections`
// are the added tabs, `chosen` the added tab shown ('@main' when none) and `choose` opens one ('@main': back to the page's own).
export interface PageTabsUi { items: ViewAction[]; wrap: (main: ReactNode) => ReactNode; notice: ReactNode; dialogs: ReactNode; sections?: { key: string; label: string; node: ReactNode }[]; chosen?: string; choose?: (key: string) => void }
const none: PageTabsUi = { items: [], wrap: (main) => main, notice: null, dialogs: null }

// PGB-41: the tabs of any host (an added page, or a built-in page such as Team Capacity): ＋ Add tab…, Tabs…, the tab row
// and the notice of tabs whose list was lost (PGB-38). `extra` adds the host's own items and pop-ups (＋ Add insights… of
// an added page), with the tab chooser and a way to read the tabs again.
type Extra = (tools: { choose: (key: string) => void; reread: () => void; dialog: Dialog; setDialog: (dialog: Dialog) => void }) => { items: ViewAction[]; dialogs: ReactNode }
export function useTabsUi(host: TabsHost | null, extra?: Extra): PageTabsUi {
  const tool = useContext(ToolValidationsContext)
  const env = tool?.pages
  const [dialog, setDialog] = useState<Dialog>(null)
  const [chosen, setChosen] = useState(() => host ? readChosen(host.id) : mainKey)
  const [restoring, setRestoring] = useState(false)
  const [restoreError, setRestoreError] = useState('')
  // A tab shown again after ＋ Add insights changed its dashboard reads it again.
  const [rev, setRev] = useState(0)
  if (!env || !host) return none
  const store = env.onDemand
  const tabs = host.tabs
  const reason = host.reason
  const full = addTabReason(tabs)
  const choose = (key: string) => { setChosen(key); saveChosen(host.id, key) }
  const more = extra?.({ choose, reread: () => setRev((value) => value + 1), dialog, setDialog })
  const items: ViewAction[] = [
    ...(more?.items ?? []),
    { key: 'add-tab', label: '＋ Add tab…', disabled: Boolean(reason || full), title: reason || full || `Add a tab to ${host.name}: a table, Insights or a dashboard`, onClick: () => setDialog('add-tab') },
    ...(tabs.length ? [{ key: 'tabs', label: 'Tabs…', disabled: Boolean(reason), title: reason || `Rename, reorder or remove the tabs of ${host.name}`, onClick: () => setDialog('tabs') }] : []),
  ]
  const orphans = host.loaded && store.loaded ? orphanTabs(store.pages, host.id, tabs, host.name) : []
  // A page has room for a number of tabs: more lost tabs than that are put back after others are removed.
  const room = Math.max(0, maxPageTabs - tabs.length), back = orphans.slice(0, room)
  const restore = () => {
    setRestoring(true); setRestoreError('')
    void host.saveTabs((base) => restoreTabs(base, back, host.name), `Pages & menu: put the tabs ${back.map((tab) => tab.name).join(', ')} back on ${host.name}`)
      .then((saved) => recordJob(`pages:${host.id}`, `Put tabs back · ${host.name}`, { text: `${outcomeText(saved)} ${host.where}` }), (failure: unknown) => setRestoreError(message(failure)))
      .finally(() => setRestoring(false))
  }
  const notice = orphans.length ? <Notice tone="warning" className="pgb-tabs-dropped">{orphans.length === 1 ? 'The tab' : 'The tabs'} {orphans.map((tab) => `“${tab.name}”`).join(', ')} {orphans.length === 1 ? 'is' : 'are'} no longer on {host.name}: an older version of the app saved the page without its list of tabs. {orphans.length === 1 ? 'Its page is' : 'Their pages are'} kept in Git.{' '}
    {!reason && room > 0 && room < orphans.length && <>Only {room} fit{room === 1 ? 's' : ''}: a page has at most {maxPageTabs} tabs of its own. </>}
    {reason || !room ? <WriteBlocked reason={reason || full} /> : <button type="button" className="ghost" disabled={restoring} onClick={restore}>{restoring ? 'Saving to Git…' : 'Put the tabs back'}</button>}
    {restoreError && <> {restoreError}</>}</Notice> : null
  const shown = tabs.some((tab) => tab.id === chosen) ? chosen : mainKey
  const wrap = (main: ReactNode) => tabs.length ? <SectionTabs page="pages:page-tabs" remember={false} label={`Tabs of ${host.name}`} chosen={shown} onChoose={choose}
    sections={[{ key: mainKey, label: host.name, node: main }, ...tabs.map((tab) => ({ key: tab.id, label: tab.name, node: <TabView key={`${tab.id}:${rev}`} env={env} tools={tool?.datasets ?? []} host={host} tab={tab} /> }))]} /> : main
  const dialogs = <>
    {dialog === 'add-tab' && <AddTabDialog env={env} host={host} onClose={(added) => { setDialog(null); if (added) choose(added) }} />}
    {dialog === 'tabs' && <TabsDialog env={env} host={host} onClose={() => setDialog(null)} />}
    {more?.dialogs}
  </>
  const sections = tabs.map((tab) => ({ key: tab.id, label: tab.name, node: <TabView key={`${tab.id}:${rev}`} env={env} tools={tool?.datasets ?? []} host={host} tab={tab} /> }))
  return { items, wrap, notice, dialogs, sections, chosen: shown, choose }
}

// onInsightsAdded: the page's own dashboard got a block from ＋ Add insights (it reads its file again).
export function usePageTabs({ page, embedded, onOpen, onInsightsAdded }: { page: OnDemandPage | undefined; embedded: boolean; onOpen: (id: string) => void; onInsightsAdded?: () => void }): PageTabsUi {
  const tool = useContext(ToolValidationsContext)
  const env = tool?.pages
  const host = env && page && !embedded && !page.tabOf ? pageHost(env, page) : null
  return useTabsUi(host, ({ choose, reread, dialog, setDialog }) => {
    if (!env || !page) return { items: [], dialogs: null }
    const { menu, viewer, git, onDemand: store } = env
    const layout = menu.layout
    const targets = insightTargets(store.pages, layout, (entry) => !tabsReason(viewer, layout, git, entry))
    const insightsReason = gitReasonOf(git) || (targets.length ? '' : 'You may not change any added page: the Tool Owner and the co-owners of a page (or of its group) add insights to it.')
    return {
      items: [{ key: 'add-insights', label: '＋ Add insights…', disabled: Boolean(insightsReason), title: insightsReason || 'Add a KPI tile, chart, table or narrative to a page you choose', onClick: () => setDialog('insights') }],
      dialogs: dialog === 'insights' && <AddInsightsDialog env={env} tools={tool?.datasets ?? []} targets={targets} current={page.id} onClose={(target, tab) => {
        setDialog(null)
        if (!target) return
        const shown = tab ?? mainKey
        saveChosen(target, shown)
        reread()
        if (target === page.id) { choose(shown); if (shown === mainKey) onInsightsAdded?.() } else onOpen(target)
      }} />,
    }
  })
}
