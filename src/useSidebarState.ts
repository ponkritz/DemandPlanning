import { useState } from 'react'
import { readCollapsedNav } from './pages/registry'

const menuMiniKey = 'demand-planning-menu-mini-v1'

// The side menu's own state, kept in this browser (split from App.tsx): folded to icons, the collapsed headings.
export function useSidebarState() {
  // UI-16: the side menu folded to icons on wide screens (« / »), kept per computer.
  const [menuMini, setMenuMini] = useState(() => { try { return localStorage.getItem(menuMiniKey) === '1' } catch { return false } })
  const toggleMenuMini = () => setMenuMini((current) => { const next = !current; try { localStorage.setItem(menuMiniKey, next ? '1' : '0') } catch { /* this visit only */ } return next })
  // NAV-52, NAV-53: the Release Details sub-lists of earlier versions (release:ads, release:windchill) and the I&D Board
  // heading that held QMS-0025 and Backlog Health are gone; their stored keys are dropped.
  const [collapsed, setCollapsed] = useState<string[]>(() => { try { return readCollapsedNav(localStorage.getItem('demand-planning-nav-collapsed-v1')) } catch { return [] } })
  const saveCollapsed = (next: string[]) => { try { localStorage.setItem('demand-planning-nav-collapsed-v1', JSON.stringify(next)) } catch { /* this visit only */ } return next }
  const toggleNav = (key: string) => setCollapsed((now) => saveCollapsed(now.includes(key) ? now.filter((entry) => entry !== key) : [...now, key]))
  return { menuMini, toggleMenuMini, collapsed, setCollapsed, saveCollapsed, toggleNav }
}
