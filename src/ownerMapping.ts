// SET-38: Admin → PO & Team mapping → Product Owners — one row per Epic with its Product Owner (EPS-11: the shared Epic
// setup in Git, epic-setup.json, `productOwner`), and why the Edit of a row is blocked. Pure; the panel is
// components/ProductOwnersPanel.tsx. The data, the file and the right are those of EPS-11 (only where it is set moved).
import { emptyEpicSetup, productOwnerOf, serializeEpicSetup, type EpicSetupFile, type ProductOwner } from './epicSetup.ts'
import type { AzureWorkItem } from './domain'

export interface OwnerRow { epicId: number; epic: string; owner?: ProductOwner }
// Every Epic of the fetched data (not Removed) and every Epic of the Epic setup (with its saved title), by Epic ID.
export function ownerRows(items: readonly Pick<AzureWorkItem, 'id' | 'title' | 'workItemType' | 'state'>[], file: EpicSetupFile | null | undefined): OwnerRow[] {
  const titles = new Map<number, string>()
  for (const item of items) if (item.workItemType === 'Epic' && item.state.toLowerCase() !== 'removed') titles.set(item.id, item.title)
  for (const entry of file?.epics ?? []) if (!titles.has(entry.epicId)) titles.set(entry.epicId, entry.epicTitle)
  return [...titles.entries()].sort((a, b) => a[0] - b[0]).map(([epicId, epic]) => { const owner = productOwnerOf(file, epicId); return { epicId, epic, ...(owner ? { owner } : {}) } })
}

// Why Edit is blocked ('' when allowed) — the reasons of the Product Owner field of Setup per Epic (EPS-11), plus the
// sample and an unsaved Setup per Epic draft (one Epic setup file: saving here would drop that draft).
export function ownerEditBlock(state: { connected: boolean; readOnly: boolean; isSample: boolean; canEdit: boolean; draft?: EpicSetupFile | null; file?: EpicSetupFile | null }): string {
  if (!state.connected) return 'Connect Git storage to set the Product Owner.'
  if (state.isSample) return 'Synthetic sample data: the Product Owner is not saved.'
  if (state.readOnly) return 'View only: your Git token can read but not save.'
  if (!state.canEdit) return 'View only: your role is not allowed “Edit the Epic setup”.'
  if (state.draft && serializeEpicSetup(state.draft) !== serializeEpicSetup(state.file ?? emptyEpicSetup())) return 'Save or discard the unsaved changes of Setup per Epic first.'
  return ''
}
