import { pageMeta, type Page } from './pages/registry'
import { resourceMappingPage } from './qePage'
import { visibleTiles, type HomeLink, type HomeTile } from './homeTiles'
import { settingsPagesFor, mySettingsLabel, type SettingsTab } from './settingsTabs'
import { profileForStream, releaseMenuEntries } from './streams'
import { homeButtons, placementOf, type menuGroups } from './menuLayout'
import type { BacklogView } from './backlogViews'
import type { AzureWorkspace } from './useAzureWorkspace'
import type { WindchillWorkspace } from './useWindchill'
import type { Access } from './useAccess'
import type { MyWork } from './useMyWork'
import type { OnDemandStore } from './useOnDemand'
import type { MenuLayoutStore } from './useMenuLayout'

// The Home tiles of the app shell (split from App.tsx): what the viewer may open, with the shell's own ways of opening it.
export interface HomeTilesInput {
  allowed: (id: Page) => boolean; setPage: (next: Page) => void; access: Access; azure: AzureWorkspace; my: MyWork; onDemand: OnDemandStore; menu: MenuLayoutStore
  windchillViews: WindchillWorkspace['views']; views: BacklogView[]; timeWriting: BacklogView; customGroups: ReturnType<typeof menuGroups>
  openView: (id: string) => void; openConnection: () => void; openWindchill: (id: string, stream?: string) => void; openSettings: (asked: SettingsTab, askedSection?: string) => void
  addedLinks: (groupId: string) => HomeLink[]
}

export function homeTilesOf({ allowed, setPage, access, azure, my, onDemand, menu, windchillViews, views, timeWriting, customGroups, openView, openConnection, openWindchill, openSettings, addedLinks }: HomeTilesInput) {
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
  // NAV-60: Quick links — a button for each page with Show a button on Home (PGB-40) that the viewer sees in the menu, in its order.
  const quickLinks = homeButtons(menu.layout, (groupId) => addedLinks(groupId).map((link) => ({ id: link.key.slice('ondemand:'.length), name: link.label, link }))).map(({ page, label }): HomeLink => ({ ...page.link, key: `home:${page.id}`, label }))
  const homeTiles = visibleTiles([
    tileOf({ key: 'quick-links', title: 'Quick links', detail: 'Pages put on Home with Show a button on Home.', tone: 'rose', links: quickLinks }),
    // NAV-53: My Work ends with the Time Writing backlog (QMS-0025), as in the menu.
    tileOf({ key: 'mywork', title: 'My Work', detail: `Your dashboard, Time Writing, your tasks, the Sprint check and your PI reviews.`, tone: 'sky', open: firstAllowed('activities', 'mywork'), links: [...pageLink('mydash'), ...pageLink('activities'), ...pageLink('mywork'), ...pageLink('bulk'), ...pageLink('mypireview'), ...addedLinks('my-work')], ...(my.known && azure.items.length ? { badge: `${my.pending.length} open` } : {}) }),
    tileOf({ key: 'qms', title: timeWriting.name, detail: 'The Time Writing backlog: Epics, Features, User Stories and Tasks.', tone: 'peach', open: access.sees('board') ? () => openView(timeWriting.id) : undefined, links: [] }),
    tileOf({ key: 'insights', title: 'Team Insights', detail: 'Team overview, Pulse Check and PI Review; the risks, improvements and AI initiatives recorded.', tone: 'lilac', links: [...pageLink('teamcapacity'), ...pageLink('overview'), ...pageLink('pulse'), ...pageLink('pireview'), ...pageLink('risks'), ...pageLink('improvements'), ...pageLink('initiatives'), ...pageLink('kpitracker'), ...addedLinks('data-insights')] }),
    // NAV-53: I&D Board has no page of its own: its tile is shown only while it (or Other views) holds added pages.
    tileOf({ key: 'board', title: 'I&D Board', detail: 'Pages added to I&D Board and Other views.', tone: 'mint', links: [...addedLinks('i-d-board'), ...addedLinks('other-views')] }),
    tileOf({ key: 'release', title: 'Release Details', detail: 'The releases of each stream: Digital Platform, Clinical Platform, Interoperability, Content, Tool Validations and the Windchill exports.', tone: 'lemon', links: [...streamLinks, ...addedLinks('release-details')] }),
    tileOf({ key: 'planning', title: 'Planning & Baselines', detail: 'Release baselines against booked hours.', tone: 'teal', links: [...pageLink('baselines')] }),
    ...(resourceMappingLink ? [tileOf({ key: 'resource-mapping', title: 'Resource Mapping', detail: 'Who is the QE of each platform and product — the source of the QE in Digital Platform Create Features.', tone: 'mint', open: resourceMappingLink.open, links: [] })] : []),
    tileOf({ key: 'ondemand', title: 'On-Demand', detail: 'Tables the team sets up itself: CoNQ (Cost of Non-Quality) and more.', tone: 'peach', links: addedLinks('on-demand') }),
    // PGB-04: a tile for each group of your own, with its pages.
    ...customGroups.map((group) => tileOf({ key: `group:${group.id}`, title: group.name, detail: `Pages added to ${group.name}.`, tone: 'lilac', links: addedLinks(group.id) })),
    // NAV-53: Backlog Health is linked here, after Snapshots and before Documentation (its menu group is Data & governance).
    tileOf({ key: 'records', title: 'Snapshots & Documents', detail: 'Point-in-time snapshots, Backlog Health and the project documents of this build.', tone: 'sand', links: [...pageLink('snapshots'), ...pageLink('health'), ...pageLink('docs'), ...addedLinks('data-governance')] }),
    tileOf({ key: 'admin', title: 'Admin', detail: 'Streams, Feature setup, PO and team mapping, PI Review setup, people and roles, capacity, pages and reports, data and history.', tone: 'sky', open: () => openSettings('home'), links: settingsLinks }),
    tileOf({ key: 'my', title: mySettingsLabel, detail: 'Your work email, servers and tokens, your views, bulk creation Epics and naming patterns.', tone: 'mint', open: () => openSettings('my'), links: [] }),
  ])
  return homeTiles
}
