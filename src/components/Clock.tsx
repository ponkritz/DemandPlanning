import { useEffect, useState } from 'react'
import { applyTheme, chooseTheme, nextThemePreference, readThemePreference, themeEvent, type ThemePreference } from '../theme'

const labels: Record<ThemePreference, string> = { system: 'Auto', light: 'Light', dark: 'Dark' }
const icons: Record<ThemePreference, string> = { system: '◐', light: '☀', dark: '☾' }

export function ThemeToggle() {
  const [preference, setPreference] = useState<ThemePreference>(() => readThemePreference())
  useEffect(() => { applyTheme(preference) }, [preference])
  useEffect(() => { const follow = (event: Event) => setPreference((event as CustomEvent<ThemePreference>).detail); window.addEventListener(themeEvent, follow); return () => window.removeEventListener(themeEvent, follow) }, [])
  const next = nextThemePreference(preference)
  return <button type="button" className="theme-toggle" onClick={() => chooseTheme(next)} aria-label={`Theme: ${labels[preference]}. Switch to ${labels[next]}.`} title={`Theme: ${labels[preference]} (click for ${labels[next]})`}>
    <span aria-hidden="true">{icons[preference]}</span>{labels[preference]}
  </button>
}
