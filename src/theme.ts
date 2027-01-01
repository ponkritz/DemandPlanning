// Theme preference: 'system' follows prefers-color-scheme; 'light' / 'dark' pin it. Stored per browser only.
export type ThemePreference = 'system' | 'light' | 'dark'
export const themeStorageKey = 'demand-planning-theme'
const preferences: ThemePreference[] = ['system', 'light', 'dark']

export function parseThemePreference(value: unknown): ThemePreference {
  return typeof value === 'string' && preferences.includes(value as ThemePreference) ? (value as ThemePreference) : 'system'
}

export function nextThemePreference(current: ThemePreference): ThemePreference {
  return preferences[(preferences.indexOf(current) + 1) % preferences.length]
}

export function readThemePreference(search = window.location.search, storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage): ThemePreference {
  // ?theme=dark|light|system applies once and is remembered, so a link can open the app in a given theme.
  const fromUrl = new URLSearchParams(search).get('theme')
  if (fromUrl) { const parsed = parseThemePreference(fromUrl); try { storage.setItem(themeStorageKey, parsed) } catch { /* theme is a convenience; storage may be unavailable */ } return parsed }
  try { return parseThemePreference(storage.getItem(themeStorageKey)) } catch { return 'system' }
}

// data-theme always names the theme shown, so “Follow the computer” and Dark take the same rules; a change of the
// computer's own theme is followed at once.
let chosen: ThemePreference = 'system', followed = false
const darkComputer = () => typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null
export function applyTheme(preference: ThemePreference, root: HTMLElement = document.documentElement) {
  chosen = preference
  root.setAttribute('data-theme', preference === 'system' ? (darkComputer()?.matches ? 'dark' : 'light') : preference)
  if (!followed) { followed = true; darkComputer()?.addEventListener?.('change', () => { if (chosen === 'system') applyTheme('system', root) }) }
}

export function storeThemePreference(preference: ThemePreference, storage: Pick<Storage, 'setItem'> = localStorage) {
  try { storage.setItem(themeStorageKey, preference) } catch { /* theme is a convenience; storage may be unavailable */ }
}

// NAV-50 / SET-18: the theme can be chosen in the top bar and on My settings → Look & feel; a change in one place is
// announced so the other follows.
export const themeEvent = 'demand-planning-theme'
export function chooseTheme(preference: ThemePreference) {
  storeThemePreference(preference); applyTheme(preference)
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(themeEvent, { detail: preference }))
}
