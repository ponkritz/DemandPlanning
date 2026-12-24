import { pageTabList, type PageTabEntry } from './pageTabList'
import { menuLabel, pageMeta, type Page } from './pages/registry'
import { resourceMappingPage } from './qePage'
import { visibleTiles, type HomeLink, type HomeTile } from './homeTiles'
import { settingsPagesFor, mySettingsLabel, type SettingsTab } from './settingsTabs'
import { profileForStream, releaseMenuEntries } from './streams'
import { builtInHidden, builtInPagesOf, hasGroupOrder, homeButtons, menuGroups, placementOf } from './menuLayout'
import type { BacklogView } from './backlogViews'
import type { AzureWorkspace } from './useAzureWorkspace'
import type { WindchillWorkspace } from './useWindchill'
import type { Access } from './useAccess'
import type { MyWork } from './useMyWork'
import type { OnDemandStore } from './useOnDemand'
import type { MenuLayoutStore } from './useMenuLayout'

// The Home tiles of the app shell (split from App.tsx): what the viewer may open, with the shell's own ways of opening it.
export interface HomeTilesInput {
  openPageTab: (page: Page, tab: string) => void; tabAllowed: (entry: PageTabEntry) => boolean
  allowed: (id: Page) => boolean; setPage: (next: Page) => void; access: Access; azure: AzureWorkspace; my: MyWork; onDemand: OnDemandStore; menu: MenuLayoutStore
  windchillViews: WindchillWorkspace['views']; views: BacklogView[]; timeWriting: BacklogView; customGroups: ReturnType<typeof menuGroups>
  openView: (id: string) => void; openConnection: () => void; openWindchill: (id: string, stream?: string) => void; openSettings: (asked: SettingsTab, askedSection?: string) => void
  addedLinks: (groupId: string) => HomeLink[]
}

export function homeTilesOf({ allowed, setPage, access, azure, my, onDemand, menu, windchillViews, views, timeWriting, customGroups, openView, openConnection, openWindchill, openSettings, addedLinks, openPageTab, tabAllowed }: HomeTilesInput) {
  // NAV-43: the Home tiles — one per area, each with links to its pages; only what the viewer may open.
  const pageLink = (id: Page, note?: string): HomeLink[] => allowed(id) && !pageMeta(id).hidden ? [{ key: id, label: menuLabel(id), icon: pageMeta(id).icon, open: () => setPage(id), ...(note ? { note } : {}), tabs: pageTabList.filter((entry) => entry.page === id && tabAllowed(entry)).map((entry) => ({ key: `${id}:${entry.tab}`, label: `${menuLabel(id)} → ${entry.label}`, icon: '→', open: () => openPageTab(id, entry.tab) })) }] : []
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
  // NAV-62 (NAV-60 changed): the pages with Show a button on Home (PGB-40) that the viewer sees in the menu, in its order —
  // buttons in Home's head next to Record Risk (each adds a row to its page, AppPages), no longer a Quick links tile.
  const homePageButtons = homeButtons(menu.layout, (groupId) => addedLinks(groupId).map((link) => ({ id: link.key.slice('ondemand:'.length), name: link.label, link }))).map(({ page, label }) => ({ id: page.id, label, open: page.link.open }))
  // PGB-45: a tile's links to the built-in pages of its menu group follow the group's page order.
  const groupLinks = (groupId: string, except: Page[] = []) => builtInPagesOf(menu.layout, groupId).filter((item) => !except.includes(item.id) && !builtInHidden(menu.layout, item.id)).flatMap((item) => pageLink(item.id))
  const tiles = [
    // NAV-53: My Work ends with the Time Writing backlog (QMS-0025), as in the menu.
    tileOf({ key: 'mywork', title: 'My Work', detail: `Your dashboard, Time Writing, your tasks, the Sprint check and your PI reviews.`, tone: 'sky', open: firstAllowed('activities', 'mywork'), links: [...groupLinks('my-work'), ...addedLinks('my-work')], ...(my.known && azure.items.length ? { badge: `${my.pending.length} open` } : {}) }),
    tileOf({ key: 'qms', title: timeWriting.name, detail: 'The Time Writing backlog: Epics, Features, User Stories and Tasks.', tone: 'peach', open: access.sees('board') ? () => openView(timeWriting.id) : undefined, links: [] }),
    tileOf({ key: 'insights', title: 'Team Insights', detail: 'Team overview, Pulse Check and PI Review; the risks, improvements and AI initiatives recorded.', tone: 'lilac', links: [...groupLinks('data-insights'), ...addedLinks('data-insights')] }),
    // NAV-53: I&D Board has no page of its own: its tile is shown only while it (or Other views) holds added pages.
    tileOf({ key: 'board', title: 'I&D Board', detail: 'Pages added to I&D Board and Other views.', tone: 'mint', links: [...addedLinks('i-d-board'), ...addedLinks('other-views')] }),
    tileOf({ key: 'release', title: 'Release Details', detail: 'The releases of each stream: Digital Platform, Clinical Platform, Interoperability, Content, Tool Validations and the Windchill exports.', tone: 'lemon', links: [...streamLinks, ...addedLinks('release-details')] }),
    // NAV-65: the Planning & Baselines tile went with the Baselines page, its only link.
    ...(resourceMappingLink ? [tileOf({ key: 'resource-mapping', title: 'Resource Mapping', detail: 'Who is the QE of each platform and product — the source of the QE in Digital Platform Create Features.', tone: 'mint', open: resourceMappingLink.open, links: [] })] : []),
    tileOf({ key: 'ondemand', title: 'On-Demand', detail: 'Tables the team sets up itself: CoNQ (Cost of Non-Quality) and more.', tone: 'peach', links: addedLinks('on-demand') }),
    // PGB-04: a tile for each group of your own, with its pages.
    ...customGroups.map((group) => tileOf({ key: `group:${group.id}`, title: group.name, detail: `Pages added to ${group.name}.`, tone: 'lilac', links: [...groupLinks(group.id), ...addedLinks(group.id)] })),
    // NAV-53: Backlog Health is linked here, before Documentation (its menu group is Data & governance).
    tileOf({ key: 'records', title: 'Data & Documents', detail: 'Backlog Health and the project documents of this build.', tone: 'sand', links: [...groupLinks('data-governance'), ...addedLinks('data-governance')] }),
    tileOf({ key: 'admin', title: 'Admin', detail: 'Streams, Feature setup, PO and team mapping, people and roles, capacity, pages and reports, data and history.', tone: 'sky', open: () => openSettings('home'), links: settingsLinks }),
    tileOf({ key: 'my', title: mySettingsLabel, detail: 'Your work email, servers and tokens, your views, bulk creation Epics and naming patterns.', tone: 'mint', open: () => openSettings('my'), links: [] }),
  ]
  // PGB-44: once the Tool Owner has set the order of the menu groups, the area tiles follow it (each tile by its menu
  // group; Admin and My settings stay last); until then Home keeps its own order (My Work first).
  const groupOfTile: Record<string, string> = { mywork: 'my-work', qms: 'my-work', insights: 'data-insights', board: 'i-d-board', release: 'release-details', planning: 'data-governance', 'resource-mapping': 'on-demand', ondemand: 'on-demand', records: 'data-governance' }
  const order = menuGroups(menu.layout).map((group) => group.id)
  const rank = (key: string) => { const at = order.indexOf(key.startsWith('group:') ? key.slice('group:'.length) : groupOfTile[key] ?? ''); return at < 0 ? order.length : at }
  const ordered = hasGroupOrder(menu.layout) ? tiles.map((tile, index) => ({ tile, index })).sort((a, b) => (a.tile ? rank(a.tile.key) : 0) - (b.tile ? rank(b.tile.key) : 0) || a.index - b.index).map(({ tile }) => tile) : tiles
  const homeTiles = visibleTiles(ordered)
  return { homeTiles, homePageButtons }
}
