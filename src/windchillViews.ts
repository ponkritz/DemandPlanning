// Windchill exports: the view of an imported file — its name, columns and how it is read. Saved in this browser; the
// results are stored with the app data. entitySet and filters are
// empty: they belong to the saved file format (an earlier version also saved searches, CON-280).
// exportFile: the imported file; the columns are the file's.
// logic / projectLevel (CON-87): how an export is read — 'ecp' reads projects "<number> <name>" from the Location folder at
// projectLevel (2 = second, 3 = third…); 'standard' the S&S IT release rules. Unset: from the export's name (ECP / QRE).
export type WindchillLogic = 'standard' | 'ecp'
export const projectLevels = [2, 3, 4, 5, 6] as const
export interface WindchillView { id: string; name: string; entitySet: string; filters: unknown[]; columns: string[]; showInMenu: boolean; exportFile?: string; logic?: WindchillLogic; projectLevel?: number }
// Only the known values are kept: a setup read from this browser or from Git that is anything else is dropped.
export function cleanSetup<T extends { logic?: unknown; projectLevel?: unknown }>(view: T): T {
  const { logic, projectLevel, ...rest } = view
  return { ...rest, ...(logic === 'ecp' || logic === 'standard' ? { logic } : {}), ...(typeof projectLevel === 'number' && (projectLevels as readonly number[]).includes(projectLevel) ? { projectLevel } : {}) } as T
}
const storageKey = 'demand-planning-windchill-views-v1'

// A cell: a column of an export by its name, else a path such as State/Value; objects show their Display or Value.
export function windchillCell(row: Record<string, unknown>, column: string): string {
  if (Object.hasOwn(row, column) && typeof row[column] !== 'object') return String(row[column] ?? '')
  let value: unknown = row
  for (const part of column.split('/')) value = value && typeof value === 'object' ? (value as Record<string, unknown>)[part] : undefined
  if (value == null) return ''
  if (typeof value === 'object') { const entry = value as Record<string, unknown>; return String(entry.Display ?? entry.Value ?? JSON.stringify(value)) }
  return String(value)
}

const validStored = (value: unknown): value is WindchillView => Boolean(value && typeof value === 'object' && typeof (value as WindchillView).id === 'string' && /^[\w-]{1,80}$/.test((value as WindchillView).id) && typeof (value as WindchillView).name === 'string' && typeof (value as WindchillView).entitySet === 'string' && Array.isArray((value as WindchillView).filters) && Array.isArray((value as WindchillView).columns))
export function loadWindchillViews(storage: Pick<Storage, 'getItem'> = localStorage): WindchillView[] {
  try { const raw = JSON.parse(storage.getItem(storageKey) ?? '[]'); return Array.isArray(raw) ? raw.filter(validStored).map((view) => cleanSetup({ ...view, showInMenu: view.showInMenu !== false })) : [] } catch { return [] }
}
export function saveWindchillViews(views: WindchillView[], storage: Pick<Storage, 'setItem'> = localStorage) { storage.setItem(storageKey, JSON.stringify(views)) }
export const isWindchillView = validStored

// GIT-63: the Windchill exports this person removed here. The read from Git (GIT-61) never adds one of them back or
// applies its results, so a removal holds; importing the export again here takes it off the list.
const removedKey = 'demand-planning-windchill-removed-v1'
export function loadRemovedWindchill(storage: Pick<Storage, 'getItem'> = localStorage): Set<string> {
  try { const raw = JSON.parse(storage.getItem(removedKey) ?? '[]'); return new Set(Array.isArray(raw) ? raw.filter((id): id is string => typeof id === 'string' && /^[\w-]{1,80}$/.test(id)) : []) } catch { return new Set() }
}
export function setWindchillRemoved(id: string, removed: boolean, storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage) {
  const ids = loadRemovedWindchill(storage)
  if (removed) ids.add(id); else ids.delete(id)
  try { storage.setItem(removedKey, JSON.stringify([...ids])) } catch { /* kept for this session only */ }
}
// The export files of a Git folder listing that this person has not removed here (the file name is the export's ID).
export const notRemovedHere = <T extends { name: string }>(entries: T[], removed: Set<string>) => entries.filter((entry) => !removed.has(entry.name.replace(/\.json$/, '')))
