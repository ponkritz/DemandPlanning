import { createContext, useContext } from 'react'
import type { VisualChange, VisualId } from './capacityVisuals'
import type { Dataset } from './dashboardPages'

// CAP-127…CAP-130: what the visuals of Team Capacity share — the Tool Owner's changes, how they are saved, and the tables and
// tile rows each visual registers so that its pop-up can list their columns and tiles.
export interface VisualPart { name: string; kind: 'Columns' | 'Tiles'; items: { key: string; text: string }[] }
export interface VisualStore {
  editable: boolean
  change: (id: VisualId) => VisualChange
  order: (group: string) => unknown
  save: (id: VisualId, change: VisualChange, label: string) => Promise<void>
  saveOrder: (group: string, order: string[]) => Promise<void>
  datasets: () => Dataset[]
  parts: Map<VisualId, Map<string, VisualPart>>
}
export const VisualStoreContext = createContext<VisualStore | null>(null)
export const VisualContext = createContext<VisualId | null>(null)
// What the Tool Owner changed on the visual around this component; nothing outside Team Capacity's tabs.
export function useOwnVisual() {
  const store = useContext(VisualStoreContext), id = useContext(VisualContext)
  return { store, id, change: store && id ? store.change(id) : undefined }
}
// How many lines a list of the visual shows before "Show all".
export const useVisualRows = (standard: number) => useOwnVisual().change?.rows ?? standard
