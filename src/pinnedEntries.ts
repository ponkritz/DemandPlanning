import { isReleasePinId, releasePins, type ReleasePinInput } from './releasePins'
import { menuLabel, pageMeta, pages, type Page } from './pages/registry'
import { isHidden, placementOf } from './menuLayout'
import type { WindchillWorkspace } from './useWindchill'
import type { OnDemandStore } from './useOnDemand'
import type { MenuLayoutStore } from './useMenuLayout'

// A pinned page as the menu (MYD-08, PGB-04, MYD-36) and Home (NAV-108) show it: a page of the app by its id, an added page
// as ondemand:<page id>, a Release Details entry as release:<stream>, view:<id> or windchill:<id>. Nothing for a page the person may not
// open, one that is hidden or gone, or a stream that is not set up here.
export interface PinnedEntry { key: string; icon: string; label: string; group: string; opens: { page: Page; view?: string }; open: () => void }
export interface PinnedInput extends ReleasePinInput<WindchillWorkspace['views'][number]> {
  allowed: (id: Page) => boolean; onDemand: OnDemandStore; menu: MenuLayoutStore; groupNameOf: (id: string) => string
  setPage: (id: Page) => void; openView: (id: string) => void; openWindchill: (id: string) => void; openOnDemand: (id: string) => void
}
export function pinnedEntriesOf({ allowed, onDemand, menu, groupNameOf, setPage, openView, openWindchill, openOnDemand, ...release }: PinnedInput) {
  let releaseEntries: ReturnType<typeof releasePins> | undefined
  return (id: string): PinnedEntry | undefined => {
    if (isReleasePinId(id)) {
      const entry = (releaseEntries ??= releasePins(release)).find((item) => item.id === id), target = entry?.target
      if (!entry || !target) return undefined
      return { key: id, icon: pageMeta(target.page).icon, label: entry.label, group: entry.group, opens: { page: target.page, view: target.viewId }, open: () => target.page === 'board' ? openView(target.viewId) : openWindchill(target.viewId) }
    }
    if (id.startsWith('ondemand:')) {
      const added = onDemand.pages.find((entry) => `ondemand:${entry.id}` === id)
      if (!added || !allowed('ondemand') || isHidden(menu.layout, added.id)) return undefined
      const placed = placementOf(menu.layout, added.id)
      return { key: id, icon: placed.icon, label: added.name, group: groupNameOf(placed.group), opens: { page: 'ondemand', view: added.id }, open: () => openOnDemand(added.id) }
    }
    const item = pages.find((entry) => entry.id === id)
    return item && !item.hidden && allowed(item.id) ? { key: id, icon: item.icon, label: menuLabel(item.id), group: item.group, opens: { page: item.id }, open: () => setPage(item.id) } : undefined
  }
}
