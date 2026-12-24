import { BrandMark } from './components/BrandMark'
import { menuLabel, navKeyOf, pages, pageGroups, pageMeta, type Page } from './pages/registry'
import { settingsPagesFor, type SettingsTab } from './settingsTabs'
import { labelOf, releaseMenuEntries } from './streams'
import { isReleasePinId, releaseEntryTarget, releasePins } from './releasePins'
import { addPageReason, builtInGroupOfPage, builtInHidden, builtInPagesOf, editableBuiltIn, isHidden, menuGroups, placementOf, playgroundGroup, type Viewer } from './menuLayout'
import type { StartView } from './homeTiles'
import type { BacklogView, otherMenuViews } from './backlogViews'
import type { GitStorage } from './useGitStorage'
import type { AzureWorkspace } from './useAzureWorkspace'
import type { WindchillWorkspace } from './useWindchill'
import type { Access } from './useAccess'
import type { MyWork } from './useMyWork'
import type { OnDemandStore } from './useOnDemand'
import type { MenuLayoutStore } from './useMenuLayout'
import type { PersonalViewsStore } from './usePersonalViews'
import type { PlaygroundStore } from './usePlayground'

type WindchillView = WindchillWorkspace['views'][number]
type OnDemandPage = OnDemandStore['pages'][number]

// The side menu of the app shell (split from App.tsx): the brand, Expand all / Collapse all and every menu group.
// Sidebar group headings in sentence case, each with the dot of its area (the colour of its Home tile).
const builtInHeadings: Record<string, string> = { 'Data Insights': 'Data insights', 'My Work': 'My work', 'I&D Board': 'I&D board', 'Release Details': 'Release details', 'Other views': 'Other views', 'On-Demand': 'On-demand', 'Data & governance': 'Data & governance', 'My Playground': 'My playground' }
// A built-in group in sentence case; a group of the page builder as its owner named it.
const sentenceCase = (group: string) => builtInHeadings[group] ?? group
const groupTone = (group: string) => ({ 'Data Insights': 'insights', 'My Work': 'work', 'Release Details': 'release', Settings: 'admin' } as Record<string, string>)[group] ?? 'other'

export interface AppSidebarProps {
  page: Page; meta: ReturnType<typeof pageMeta>; startView: StartView; setPage: (next: Page) => void; allowed: (id: Page) => boolean
  menuMini: boolean; toggleMenuMini: () => void; collapsed: string[]; setCollapsed: (next: string[]) => void; saveCollapsed: (next: string[]) => string[]; toggleNav: (key: string) => void
  personalViews: PersonalViewsStore; onDemand: OnDemandStore; menu: MenuLayoutStore; onDemandPage: OnDemandPage | undefined; openOnDemand: (id: string) => void
  customGroups: ReturnType<typeof menuGroups>; groupNameOf: (id: string) => string; addedPages: (groupId: string) => OnDemandPage[]; addedLabel: (entry: { id: string; name: string }) => string
  my: MyWork; access: Access; azure: AzureWorkspace; git: GitStorage; viewer: Viewer; menuGitReason: string
  views: BacklogView[]; view: BacklogView; openView: (id: string) => void; openConnection: () => void
  windchillViews: WindchillView[]; windchillView: WindchillView | undefined; openWindchill: (id: string, stream?: string) => void
  others: ReturnType<typeof otherMenuViews<WindchillView>>; isOther: boolean; settingsTab: SettingsTab; openSettings: (asked: SettingsTab, askedSection?: string) => void
  setAddPageFor: (group: string | null) => void
  playground: PlaygroundStore
}

export function AppSidebar({ page, meta, startView, setPage, allowed, menuMini, toggleMenuMini, collapsed, setCollapsed, saveCollapsed, toggleNav, personalViews, onDemand, menu, onDemandPage, openOnDemand, customGroups, groupNameOf, addedPages, addedLabel, my, access, azure, git, viewer, menuGitReason, views, view, openView, openConnection, windchillViews, windchillView, openWindchill, others, isOther, settingsTab, openSettings, setAddPageFor, playground }: AppSidebarProps) {
  // PGB-04, PGB-44: the menu groups in the menu layout's order (by default the built-in ones, with the custom groups
  // after On-Demand); Admin (Settings) is always last.
  const navGroups: string[] = [...menuGroups(menu.layout).map((entry) => entry.name), ...pageGroups.filter((group) => group === 'Settings')]
  // PGB-93: by the name shown (My Playground may be renamed).
  const groupIdOf = (name: string) => menuGroups(menu.layout).find((entry) => entry.name === name)?.id || customGroups.find((entry) => entry.name === name)?.id || ''
  // Expand all / Collapse all (NAV-37): every heading at once.
  const navKeys = navGroups.map(navKeyOf)
  const allCollapsed = navKeys.every((key) => collapsed.includes(key))
  const navButton = (key: string, icon: string, label: string, active: boolean, onClick: () => void) => <button key={key} title={menuMini ? label : undefined} className={active ? 'nav-active' : ''} aria-current={active ? 'page' : undefined} onClick={onClick}><span className="nav-icon">{icon}</span>{label}</button>
  const addedButtons = (groupId: string) => addedPages(groupId).map((entry) => navButton(`ondemand:${entry.id}`, placementOf(menu.layout, entry.id).icon, addedLabel(entry), page === 'ondemand' && onDemandPage?.id === entry.id, () => openOnDemand(entry.id)))
  return (
    <aside className="sidebar" id="primary-navigation">
      <div className="brand" title="I&amp;D Quality Demand Planning"><div className="brand-mark"><BrandMark /></div><div><strong>I&amp;D Quality</strong><span>Demand Planning</span></div><button type="button" className="nav-mini-toggle" aria-pressed={menuMini} aria-label={menuMini ? 'Expand the menu' : 'Collapse the menu'} title={menuMini ? 'Show the menu with names' : 'Fold the menu to icons'} onClick={toggleMenuMini}>{menuMini ? '»' : '«'}</button></div>
      <div className="nav-fold" role="group" aria-label="Menu headings"><button type="button" className="text-button" disabled={!collapsed.length} onClick={() => setCollapsed(saveCollapsed([]))}>Expand all</button><button type="button" className="text-button" disabled={allCollapsed} onClick={() => setCollapsed(saveCollapsed(navKeys))}>Collapse all</button></div>
      <nav aria-label="Primary navigation"><div className="nav-section nav-home"><div className="nav-items">{startView === 'tiles' && navButton('home', pageMeta('home').icon, 'Home', page === 'home', () => setPage('home'))}{access.sees('board') && !personalViews.menu.hidden.includes('board') ? views.filter((entry) => !entry.readOnly).map((entry) => navButton(`view:${entry.id}`, pageMeta('board').icon, entry.name, page === 'board' && view.id === entry.id, () => openView(entry.id))) : null}</div></div>{(() => {
        // MYD-08, PGB-04: pinned pages — built-in ones by their id, added pages as ondemand:<page id>.
        // MYD-36: a pinned Release Details entry (release:<stream>, view:<id>, windchill:<id>) opens its view; one not set up or not allowed is shown nowhere.
        const releaseEntries = releasePins({ windchillViews, profiles: azure.connectionProfiles, views, others, sees: access.sees })
        const pinned = personalViews.menu.pinned.flatMap((id) => {
          if (isReleasePinId(id)) {
            const entry = releaseEntries.find((item) => item.id === id), target = entry?.target
            if (!entry || !target) return []
            return target.page === 'board' ? [{ key: id, icon: pageMeta('board').icon, label: entry.label, active: page === 'board' && view.id === target.viewId, open: () => openView(target.viewId) }]
              : [{ key: id, icon: pageMeta('windchill').icon, label: entry.label, active: page === 'windchill' && windchillView?.id === target.viewId, open: () => openWindchill(target.viewId) }]
          }
          const added = id.startsWith('ondemand:') ? onDemand.pages.find((entry) => `ondemand:${entry.id}` === id) : undefined
          if (added) return allowed('ondemand') && !isHidden(menu.layout, added.id) ? [{ key: id, icon: placementOf(menu.layout, added.id).icon, label: added.name, active: page === 'ondemand' && onDemandPage?.id === added.id, open: () => openOnDemand(added.id) }] : []
          const item = pages.find((entry) => entry.id === id)
          return item && !item.hidden && allowed(item.id) ? [{ key: id, icon: item.icon, label: menuLabel(item.id), active: page === item.id, open: () => setPage(item.id) }] : []
        })
        return pinned.length ? <div className="nav-section nav-pinned"><span className="nav-group"><span className="nav-group-dot nav-group-dot-other" aria-hidden="true" />Pinned</span><div className="nav-items">{pinned.map((item) => <button key={`pin:${item.key}`} className={item.active ? 'nav-active' : ''} aria-current={item.active ? 'page' : undefined} onClick={item.open}><span className="nav-icon">{item.icon}</span>{item.label}</button>)}</div></div> : null
      })()}{navGroups.map((group) => {
        const pageButton = (item: typeof pages[number]) => !allowed(item.id) ? [] : [<button key={item.id} title={menuMini ? menuLabel(item.id) : undefined} className={page === item.id ? 'nav-active' : ''} aria-current={page === item.id ? 'page' : undefined} onClick={() => setPage(item.id)}><span className="nav-icon">{item.icon}</span>{menuLabel(item.id)}{item.id === 'mywork' && my.pending.length > 0 && <span className="nav-badge" aria-label={`${my.pending.length} pending`}>{my.pending.length}</span>}</button>]
        const windchillMeta = pageMeta('windchill')
        // NAV-52: Release Details is one list — BRITE at its root (CON-84), then every stream's entry (Azure DevOps and
        // Windchill exports, built-in and custom) A–Z, then "＋ ECP export" (CON-87) and Import Windchill export. A stream
        // without a connection (shown in the menu) leads to Settings to set it up; one not imported yet to its import.
        // Other connections and exports go under "Other views".
        const sections: { key: string; entries: React.ReactNode[] }[] = group === 'Release Details' ? [
          { key: 'release:root', entries: access.sees('release') ? [navButton('brite', pageMeta('brite').icon, 'BRITE', page === 'brite', () => setPage('brite'))] : [] },
          { key: 'release:streams', entries: access.sees('release') ? [...releaseMenuEntries(windchillViews).flatMap((entry) => {
            // NAV-63: the views that are sources of Tool Validations follow its entry (not under Other views).
            const sources = entry.kind === 'azure' && entry.stream.rule === 'tool' && !entry.stream.custom ? toolSourceButtons() : []
            return [streamButton(entry), ...sources]
          }), ...(access.can('windchill.import') ? [navButton('windchill', '＋', windchillMeta.label, page === 'windchill' && !windchillView, () => openWindchill(''))] : [])] : [] },
        ] : groupIdOf(group) === playgroundGroup ? [{ key: 'playground', entries: allowed('ondemand') ? [
          // PGB-90: only the signed-in person's own pages, then ＋ Add page for everyone (not in View as).
          ...playground.pages.map((entry) => navButton(`playground:${entry.id}`, playground.menu.layout.pages[entry.id]?.icon ?? '▦', entry.name, page === 'ondemand' && onDemandPage?.id === entry.id, () => openOnDemand(entry.id))),
          ...(!playground.reason ? [<button key="playground:add" type="button" className="nav-missing nav-playground-add" title="Add a page of your own: only you see it" onClick={() => setAddPageFor(playgroundGroup)}><span className="nav-icon">＋</span>Add page</button>] : []),
        ] : [] }] : group === 'Other views' ? [{ key: group, entries: [
          ...others.azure.filter((entry) => access.sees(entry.onPrem ? 'release' : 'board')).map((entry) => navButton(`view:${entry.id}`, pageMeta('board').icon, entry.name, page === 'board' && view.id === entry.id, () => openView(entry.id))),
          ...(access.sees('release') ? others.windchill.map((entry) => navButton(entry.id, pageMeta('windchill').icon, entry.name, page === 'windchill' && windchillView?.id === entry.id, () => openWindchill(entry.id))) : []),
        ] }] : group === 'On-Demand' ? [{ key: group, entries: addedButtons('on-demand') }] : group === 'Settings' ? [{ key: group, entries: settingsPagesFor(access.can).map((entry) => navButton(`settings:${entry.key}`, pageMeta('admin').icon, entry.label, page === 'admin' && settingsTab === entry.key, () => openSettings(entry.key))) }] : [{ key: group, entries: (groupIdOf(group) ? builtInPagesOf(menu.layout, groupIdOf(group)) : []).filter((item) => !personalViews.menu.hidden.includes(item.id) && !builtInHidden(menu.layout, item.id)).flatMap((item) => item.id === 'board' ? (access.sees('board') ? views.filter((entry) => !entry.readOnly).map((entry) => navButton(`view:${entry.id}`, item.icon, entry.name, page === 'board' && view.id === entry.id, () => openView(entry.id))) : []) : pageButton(item)) }]
        function toolSourceButtons(): React.ReactNode[] {
          return [
            ...(others.tool?.azure ?? []).filter((entry) => access.sees(entry.onPrem ? 'release' : 'board')).map((entry) => navButton(`view:${entry.id}`, pageMeta('board').icon, entry.name, page === 'board' && view.id === entry.id, () => openView(entry.id))),
            ...(others.tool?.windchill ?? []).map((entry) => navButton(entry.id, windchillMeta.icon, entry.name, page === 'windchill' && windchillView?.id === entry.id, () => openWindchill(entry.id))),
          ]
        }
        function streamButton(entry: ReturnType<typeof releaseMenuEntries>[number]): React.ReactNode {
            if (entry.kind === 'azure') { const found = releaseEntryTarget(entry, azure.connectionProfiles, views); return found ? navButton(`view:${found.viewId}`, pageMeta('board').icon, entry.label, page === 'board' && view.id === found.viewId, () => openView(found.viewId)) : <button key={`stream:${entry.stream.name}`} className="nav-missing" title={`Not set up: add a connection named “${entry.stream.name}”`} onClick={openConnection}><span className="nav-icon">＋</span>{entry.label}</button> }
            if (entry.kind === 'windchill') { const shown = releaseEntryTarget(entry, azure.connectionProfiles, views); return shown ? navButton(shown.viewId, windchillMeta.icon, entry.label, page === 'windchill' && windchillView?.id === shown.viewId, () => openWindchill(shown.viewId)) : <button key={`stream:${entry.stream.name}`} className="nav-missing" title={`Not imported yet: import the ${labelOf(entry.stream)} export`} onClick={() => openWindchill('', entry.stream.name)}><span className="nav-icon">＋</span>{entry.label}</button> }
            // Several ECP exports (CON-87): "＋ ECP export" adds another with its own name and setup.
            return <button key={`stream:${entry.stream.name}:add`} className="nav-missing" title={`Import another ${labelOf(entry.stream)} export (its own name and project folder)`} onClick={() => openWindchill('', entry.stream.name)}><span className="nav-icon">＋</span>{entry.label}</button>
        }
        // PGB-04: the pages added to a built-in group follow its own entries (On-Demand and the custom groups hold only those).
        const groupId = groupIdOf(group)
        if (group !== 'On-Demand' && group !== 'Settings' && groupId && groupId !== playgroundGroup) sections.push({ key: `${group}:added`, entries: addedButtons(groupId) })
        const shown = sections.filter((section) => section.entries.length)
        if (!shown.length) return null
        const open = !collapsed.includes(navKeyOf(group))
        const holdsActive = group === (isOther ? 'Other views' : page === 'board' ? (view.readOnly ? 'Release Details' : meta.group) : page === 'ondemand' && onDemandPage ? groupNameOf(playground.has(onDemandPage.id) ? playgroundGroup : placementOf(menu.layout, onDemandPage.id).group) : editableBuiltIn(meta.id) ? groupNameOf(builtInGroupOfPage(menu.layout, meta)) : meta.group)
        // PGB-05: ⋯ on a group the viewer may add a page to opens ＋ Add page for it.
        const canAdd = groupId === playgroundGroup ? allowed('ondemand') && !playground.reason : Boolean(groupId) && !menuGitReason && !addPageReason(viewer, menu.layout, groupId)
        return <div key={group} className="nav-section">
          <div className="nav-group-row"><button type="button" className={`nav-group${holdsActive && !open ? ' nav-group-active' : ''}`} aria-expanded={open} onClick={() => toggleNav(navKeyOf(group))}><span aria-hidden="true">{open ? '▾' : '▸'}</span><span className={`nav-group-dot nav-group-dot-${groupTone(group)}`} aria-hidden="true" />{group === 'Settings' ? <>Admin{git.dirty && <span className="nav-badge" title="Shared changes not yet saved to Git" aria-label="1 unsaved shared change">1</span>}</> : sentenceCase(group)}</button>
          {canAdd && <button type="button" className="nav-group-more" aria-label={`Add a page to ${group}`} title={`Add a page to ${group}`} onClick={() => setAddPageFor(groupId)}>⋯</button>}</div>
          {/* Collapsed lists stay in the page but are hidden on wide screens only: the narrow sidebar has no headings. */}
          <div className={`nav-items${open ? '' : ' nav-collapsed'}`}>{shown.map((section) => <div key={section.key} className="nav-items">{section.entries}</div>)}</div>
        </div>
      })}</nav>
    </aside>
  )
}
