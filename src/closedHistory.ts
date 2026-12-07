import type { AzureWorkItem } from './domain'
import type { AzureRequest } from './azureClient.ts'
import { isFinishedState } from './workStates.ts'

// Owner decision 10: when a finished item has no Closed Date (Resolved, or a process that does not set it), its close
// date comes from the item itself — State Change Date, else Resolved Date — and, when neither is there, from its
// history: the change that moved it into a finished state. History is read at most `limit` items per fetch and kept per
// item and revision (changed date), so it is read once. The last-changed date is used only when nothing else tells.
export interface HistoryUpdate { revisedDate?: string; fields?: Record<string, { oldValue?: unknown; newValue?: unknown }> }

export function closedDateFromUpdates(updates: HistoryUpdate[]): string | undefined {
  let found: string | undefined
  for (const update of updates) {
    const state = update.fields?.['System.State']
    if (!state || !isFinishedState(String(state.newValue ?? '')) || isFinishedState(String(state.oldValue ?? ''))) continue
    const when = update.fields?.['System.ChangedDate']?.newValue ?? update.fields?.['Microsoft.VSTS.Common.StateChangeDate']?.newValue
    if (typeof when === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(when)) found = when
  }
  return found
}

const cacheKey = 'demand-planning-closed-history-v1'
// FET-24: a history that was read and holds no move into a finished state is remembered too — the item's key with the
// version (changed date) it was read for — so it is read once per item version and not again at every fetch. Kept
// apart from the dates, so an entry of the date cache always is a date; one entry per item, replaced by its next version.
const noDateKey = 'demand-planning-closed-history-none-v1'
type Cache = Record<string, string>
// FET-24: neither record grows without end — each holds at most this many entries, the ones added longest ago dropped
// first (they are read again when still needed: one GET each, within the limit per fetch). A fetch reads at most 200
// histories, so this is 25 full fetches' worth; about half a megabyte of local storage per record at most.
export const maxHistoryEntries = 5000
// A whole ISO date and time as Azure DevOps gives it (seconds, fraction and zone optional) — nothing before or after it.
export const isDate = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:?\d{2})?$/.test(value)
// The last `max` entries in the order they were added (the order of the stored record); the same object when it fits.
export function boundedHistory(cache: Cache, max = maxHistoryEntries): Cache {
  const entries = Object.entries(cache)
  return entries.length > max ? Object.fromEntries(entries.slice(entries.length - Math.max(0, max))) : cache
}
// Only text values are taken over (dates only for the date cache); anything else in the stored record is ignored, and
// of a record longer than the bound only the newest entries.
function readCache(name: string, storage: Pick<Storage, 'getItem'> | undefined, valid: (value: unknown) => value is string): Cache {
  const cache: Cache = {}
  try {
    const raw = JSON.parse(storage?.getItem(name) ?? '{}') as unknown
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) for (const [key, value] of Object.entries(raw)) if (key !== '__proto__' && valid(value)) cache[key] = value
  } catch { /* read again */ }
  return boundedHistory(cache)
}
function writeCache(name: string, cache: Cache, storage?: Pick<Storage, 'setItem'>) { try { storage?.setItem(name, JSON.stringify(boundedHistory(cache))) } catch { /* read again next time */ } }
const defaultStorage = () => (typeof localStorage === 'undefined' ? undefined : localStorage)
const own = (cache: Cache, key: string) => Object.hasOwn(cache, key) ? cache[key] : undefined

export async function fillClosedDates(items: AzureWorkItem[], read: (operation: AzureRequest['operation'], extra: Partial<AzureRequest>) => Promise<unknown>, { limit = 200, storage = defaultStorage() }: { limit?: number; storage?: Storage } = {}): Promise<AzureWorkItem[]> {
  const cache = readCache(cacheKey, storage, isDate), none = readCache(noDateKey, storage, (value): value is string => typeof value === 'string' && value.length > 0 && value.length <= 40)
  let reads = 0, changed = false, noneChanged = false
  const out: AzureWorkItem[] = []
  for (const item of items) {
    if (item.closedDate || !isFinishedState(item.state)) { out.push(item); continue }
    const version = item.changedDate ?? '', key = `${item.key}@${version}`
    let date = own(cache, key)
    // Read for this version already, nothing found: not read again until the item changes.
    const known = Boolean(version) && own(none, item.key) === version
    if (!date && !known && reads < limit) {
      reads += 1
      try {
        const page = await read('updates', { workItemId: item.id }) as { value?: HistoryUpdate[] }
        const found = Array.isArray(page?.value)
        date = found ? closedDateFromUpdates(page.value!) ?? '' : ''
        // Kept only when it is a whole date; added last, so it is the newest entry of its record.
        if (date) { if (isDate(date)) { delete cache[key]; cache[key] = date; changed = true } }
        // Only a read that succeeded is remembered; a failed or unreadable answer is tried again at the next fetch.
        else if (found && version && item.key !== '__proto__') { delete none[item.key]; none[item.key] = version; noneChanged = true }
      } catch { date = '' }
    }
    out.push(date ? { ...item, closedDate: date, closedDateFrom: 'history' } : item)
  }
  if (changed) writeCache(cacheKey, cache, storage)
  if (noneChanged) writeCache(noDateKey, none, storage)
  return out
}
