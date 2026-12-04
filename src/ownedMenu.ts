import { placementOf, type MenuLayout, type PageKind } from './menuLayout'
import type { MenuLayoutStore } from './useMenuLayout'

// TVL-15, PGB-35: a page shown embedded as a tab of another page (Tool Validations, or an added page's own tabs) gets
// the rights of where it is shown: the viewer counted as a co-owner of the page when they may change the list;
// a save of the layout from the page keeps the page's own co-owners as they were.
export function ownedMenu(menu: MenuLayoutStore, pageId: string, email: string, fallback: PageKind): MenuLayoutStore {
  if (!email) return menu
  const current = placementOf(menu.layout, pageId)
  const owners = menu.layout.pages[pageId]?.owners ?? []
  // TVL-25: the placement's other fields (the owners written from the list among them) are kept as they are.
  const layout: MenuLayout = { ...menu.layout, pages: { ...menu.layout.pages, [pageId]: { ...menu.layout.pages[pageId], type: menu.layout.pages[pageId]?.type ?? fallback, group: current.group, order: current.order, icon: current.icon, owners: owners.includes(email) ? owners : [...owners, email], ...(current.hidden ? { hidden: true } : {}) } } }
  const save = (next: MenuLayout, message: string) => {
    const entry = next.pages[pageId]
    if (!entry) return menu.save(next, message)
    const kept = entry.owners.filter((owner) => owners.includes(owner))
    const out = { ...entry, owners: kept }
    if (entry.ownersFromList) { const listed = entry.ownersFromList.filter((owner) => kept.includes(owner)); if (listed.length) out.ownersFromList = listed; else delete out.ownersFromList }
    return menu.save({ ...next, pages: { ...next.pages, [pageId]: out } }, message)
  }
  return { ...menu, layout, save }
}
