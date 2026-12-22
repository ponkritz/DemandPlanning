import { useEffect, useState } from 'react'
import { useNow } from '../useNow'
import { formatDateTime, formatTime, formatWeekday, localTimeZone, timeZoneLabel } from '../format'
import { applyTheme, chooseTheme, nextThemePreference, readThemePreference, themeEvent, type ThemePreference } from '../theme'

// System clock in the viewer's own time zone; every freshness label in the app is relative to this.
export function Clock() {
  const now = useNow(1000)
  const zone = localTimeZone()
  return <div className="clock" title={`${formatDateTime(now.toISOString())} · ${zone}`} aria-live="off">
    <strong>{formatTime(now, true)}</strong>
    <small>{formatWeekday(now)} · {timeZoneLabel(now)}</small>
  </div>
}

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
