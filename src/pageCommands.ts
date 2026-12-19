import { createContext, useContext, useEffect } from 'react'
import type { Page } from './pages/registry'

// A one-visit request to open an existing control. The page still owns all decisions and saves.
export type PageCommand = 'activity' | 'dashboardBlock' | 'monthlyPack'
export interface PageRequest { page: Page; command: PageCommand; consume: () => void }
export const PageCommandContext = createContext<PageRequest | null>(null)

export function usePageCommand(command: PageCommand, enabled: boolean, open: () => void) {
  const request = useContext(PageCommandContext)
  useEffect(() => {
    if (request?.command !== command) return
    request.consume()
    if (enabled) open()
  }, [command, request, enabled, open])
}
