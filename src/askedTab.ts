import { useEffect, useState } from 'react'
import type { Page } from './pages/registry'

// NAV-105: a tab of a page asked for by name (Search, Ask the app, Home) or by an older link: kept until the page shows.
// The page reads it once as the tab to open first; without one it opens on the tab remembered or its first.
let asked: { page: Page; tab: string } | null = null
export const askTab = (page: Page, tab: string) => { asked = { page, tab } }
export const askedTabOf = (page: Page) => asked?.page === page ? asked.tab : undefined
export function useAskedTab(page: Page): string | undefined {
  const [tab] = useState(() => askedTabOf(page))
  useEffect(() => { if (asked?.page === page) asked = null }, [page])
  return tab
}
