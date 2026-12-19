// NAV-50: every page fills the width beside the menu (also when the menu is folded), inside a thin border with a
// margin on each side — top, right, bottom and left set separately (built in 10 / 20 / 10 / 20 px). Applied as CSS
// variables on the document root. UI-58: the team default is set in Admin → Design defaults → Page layout; a person's own
// layout (My settings → Look & feel → Page layout, kept per computer) wins — UI-STANDARDS §12: own → Admin → built-in.
export interface PageLayout { top: number; right: number; bottom: number; left: number; border: boolean }
export const defaultPageLayout: PageLayout = { top: 10, right: 20, bottom: 10, left: 20, border: true }
export const pageMarginLimits = { min: 0, max: 64 } as const
export const pageLayoutKey = 'demand-planning-page-layout-v1'
const sides = ['top', 'right', 'bottom', 'left'] as const

export const clampMargin = (value: unknown, fallback: number) => {
  const number = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN
  return Number.isFinite(number) ? Math.round(Math.min(pageMarginLimits.max, Math.max(pageMarginLimits.min, number))) : fallback
}
export function normalizePageLayout(value: unknown): PageLayout {
  const raw = value && typeof value === 'object' ? value as Partial<Record<keyof PageLayout, unknown>> : {}
  const layout = { ...defaultPageLayout }
  for (const side of sides) layout[side] = clampMargin(raw[side], defaultPageLayout[side])
  layout.border = raw.border !== false
  return layout
}
export function loadPageLayout(storage: Pick<Storage, 'getItem'> = localStorage): PageLayout {
  try { return normalizePageLayout(JSON.parse(storage.getItem(pageLayoutKey) ?? 'null')) } catch { return { ...defaultPageLayout } }
}
// UI-58: the person's own layout, or null when they have not set one (the team default then applies).
export function loadOwnPageLayout(storage: Pick<Storage, 'getItem'> = localStorage): PageLayout | null {
  try { const raw = storage.getItem(pageLayoutKey); return raw == null ? null : normalizePageLayout(JSON.parse(raw)) } catch { return null }
}
export function clearOwnPageLayout(storage: Pick<Storage, 'removeItem'> = localStorage) { try { storage.removeItem(pageLayoutKey) } catch { /* nothing kept */ } }
// UI-58: the layout that applies — the person's own, else the team default, else the built-in one.
export const effectivePageLayout = (own: PageLayout | null, team: PageLayout | undefined): PageLayout => own ?? (team ? normalizePageLayout(team) : { ...defaultPageLayout })
export function savePageLayout(layout: PageLayout, storage: Pick<Storage, 'setItem'> = localStorage) {
  const clean = normalizePageLayout(layout)
  try { storage.setItem(pageLayoutKey, JSON.stringify(clean)) } catch { /* this visit only */ }
  return clean
}
export function applyPageLayout(layout: PageLayout, root: HTMLElement = document.documentElement) {
  for (const side of sides) root.style.setProperty(`--page-m-${side}`, `${layout[side]}px`)
  if (layout.border) root.removeAttribute('data-page-border'); else root.setAttribute('data-page-border', 'off')
}
