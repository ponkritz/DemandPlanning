import { useEffect, useState } from 'react'
import { applyPageLayout, clearOwnPageLayout, effectivePageLayout, loadOwnPageLayout, pageMarginLimits, savePageLayout, type PageLayout } from '../pageLayout'
import { useTableDefaults } from './tableDesign'
import { chooseTheme, readThemePreference, themeEvent, type ThemePreference } from '../theme'
import type { StartView } from '../homeTiles'
import { remembersPages, setRemembersPages } from '../pageMemory'
import { Panel } from './ui'

// SET-18: My settings → Look & feel — the settings of how the app looks, one tab each (the team's shared design defaults
// are the Admin page Design defaults, UI-52).

// NAV-50, UI-58: the page margins (top, right, bottom, left) and the border around the page; applied at once, kept here.
// Until the person changes them, the team default of Admin → Design defaults → Page layout applies and is shown as
// "Team default"; their own layout wins (UI-STANDARDS §12). "Use the team default" forgets their own.
export function PageLayoutPanel() {
  const team = useTableDefaults().pageLayout
  const [own, setOwn] = useState<PageLayout | null>(() => loadOwnPageLayout())
  const layout = effectivePageLayout(own, team)
  const text = (value: PageLayout) => ({ top: String(value.top), right: String(value.right), bottom: String(value.bottom), left: String(value.left) })
  const [draft, setDraft] = useState<Record<'top' | 'right' | 'bottom' | 'left', string>>(() => text(layout))
  // The team default can arrive after the panel opened (loaded from Git): the fields follow it while there is no own layout.
  const teamKey = JSON.stringify(team)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- follows the team default
  useEffect(() => { if (!own) setDraft(text(effectivePageLayout(null, team))) }, [teamKey, own])
  const commit = (next: PageLayout) => { const saved = savePageLayout(next); setOwn(saved); applyPageLayout(saved); setDraft(text(saved)) }
  const useTeam = () => { clearOwnPageLayout(); setOwn(null); const applied = effectivePageLayout(null, team); applyPageLayout(applied); setDraft(text(applied)) }
  const side = (key: 'top' | 'right' | 'bottom' | 'left', label: string) => <label>{label} (px)<input type="number" min={pageMarginLimits.min} max={pageMarginLimits.max} step={1} inputMode="numeric" value={draft[key]}
    onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} onBlur={() => { if (Number(draft[key]) !== layout[key]) commit({ ...layout, [key]: Number(draft[key]) }) }} onKeyDown={(event) => { if (event.key === 'Enter') commit({ ...layout, [key]: Number(draft[key]) }) }} /></label>
  return <Panel className="connection-panel look-panel" eyebrow="LOOK & FEEL" title="Page layout" info="Every page fills the width beside the menu — also when you fold the menu — inside a thin border. Set the space between the page and the window on each side (0 to 64 px). Until you change it, the team default (Admin → Design defaults → Page layout) applies; your own layout applies at once, on this computer only."
    detail={<span className="page-layout-source" data-source={own ? 'own' : 'team'}>{own ? 'Your own layout' : 'Team default'}</span>}
    action={<button type="button" className="ghost" disabled={!own} onClick={useTeam}>Use the team default</button>}>
    <div className="look-margins" role="group" aria-label="Page margins">{side('top', 'Top')}{side('right', 'Right')}{side('bottom', 'Bottom')}{side('left', 'Left')}</div>
    <label className="checkbox-label"><input type="checkbox" checked={layout.border} onChange={(event) => commit({ ...layout, border: event.target.checked })} />Show a border around the page</label>
  </Panel>
}

const themeLabels: Record<ThemePreference, string> = { system: 'Follow the computer', light: 'Light', dark: 'Dark' }
export function ThemePanel({ desktop }: { desktop: boolean }) {
  const [theme, setTheme] = useState<ThemePreference>(() => readThemePreference(''))
  useEffect(() => { const follow = (event: Event) => setTheme((event as CustomEvent<ThemePreference>).detail); window.addEventListener(themeEvent, follow); return () => window.removeEventListener(themeEvent, follow) }, [])
  return <Panel className="connection-panel look-panel" eyebrow="LOOK & FEEL" title="Theme and zoom" info="The theme also switches with the button in the top bar. In the desktop app the zoom is set with − / + and Auto in the footer (also Ctrl − / Ctrl + / Ctrl 0).">
    <div className="segmented" role="radiogroup" aria-label="Theme">{(['system', 'light', 'dark'] as const).map((value) => <button key={value} type="button" role="radio" aria-checked={theme === value} className={theme === value ? 'active' : ''} onClick={() => { setTheme(value); chooseTheme(value) }}>{themeLabels[value]}</button>)}</div>
    {desktop ? <p className="muted">Zoom: use − / + and Auto in the footer of the window.</p> : <p className="muted">Zoom: use the browser's zoom (Ctrl − / Ctrl +). The desktop app has its own zoom in the footer.</p>}
  </Panel>
}

export function StartViewPanel({ startView, onStartView, onCustomizeMenu }: { startView: StartView; onStartView: (view: StartView) => void; onCustomizeMenu: () => void }) {
  return <Panel className="connection-panel look-panel" eyebrow="LOOK & FEEL" title="Start view and menu" info="Tiles open on Home with the menu hidden; Classic opens on My dashboard with the menu. Switching opens that start page. Customize menu pins, hides and orders the pages of your menu.">
    <div className="segmented" role="radiogroup" aria-label="Start view">{(['tiles', 'classic'] as const).map((value) => <button key={value} type="button" role="radio" aria-checked={startView === value} className={startView === value ? 'active' : ''} onClick={() => onStartView(value)}>{value === 'tiles' ? 'Tiles (Home)' : 'Classic (My dashboard)'}</button>)}</div>
    <div className="button-row"><button type="button" className="ghost" onClick={onCustomizeMenu}>Customize menu…</button></div>
  </Panel>
}

// UI-87: what a page shows when it is opened again. Applied at once, on this computer (SET-18).
export function RememberPanel() {
  const [on, setOn] = useState(() => remembersPages())
  return <Panel className="connection-panel look-panel" eyebrow="LOOK & FEEL" title="Tabs and filters" info="On: a page opens on the tab, period and filters you used last. Off: they last until you close the app or the browser tab, and every page then opens on its first tab with the team's filters. Your pinned pages, column choices and dashboards are always kept. Turned on again, the choices from before come back.">
    <label className="checkbox-label"><input type="checkbox" checked={on} onChange={(event) => { setRemembersPages(event.target.checked); setOn(event.target.checked) }} />Remember my tabs and filters</label>
  </Panel>
}
