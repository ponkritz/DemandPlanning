// NAV-45 My page usage: a count of the pages this person opens, per day, kept only in this browser's local storage —
// never sent, shared through Git, or put in a backup. On by default; the last 45 days are kept. Turning it off deletes
// the counts and stays off. It shows which pages are used, to decide what to improve or retire.
import { pages, type Page } from './pages/registry.ts'

export const usageKey = 'demand-planning-usage-v1'
type Counts = Partial<Record<Page, number>>
export interface UsageCounts { enabled: boolean; days: Record<string, Counts>; counts: Counts }
type Store = Pick<Storage, 'getItem' | 'setItem'>
const utcDay = (time = Date.now()) => new Date(time).toISOString().slice(0, 10)

export function loadUsage(storage: Pick<Storage, 'getItem'>, today = utcDay()): UsageCounts {
  let raw: { enabled?: unknown; days?: Record<string, Counts>; counts?: Counts } | null = null
  try { raw = JSON.parse(storage.getItem(usageKey) ?? 'null') } catch { /* nothing readable: counting starts anew */ }
  const usage: UsageCounts = { enabled: raw?.enabled !== false, days: {}, counts: {} }
  // 45 days: today and the 44 before it (usageDays in usageView.ts).
  const first = utcDay(Date.parse(today) - 44 * 864e5)
  // Counts of an earlier version have no day: they count as today's, so they too are gone after 45 days.
  for (const [day, list] of Object.entries(raw?.days ?? { [today]: raw?.counts })) if (day >= first && day <= today) {
    for (const { id } of pages) { const count = list?.[id]! | 0; if (count > 0) { (usage.days[day] ??= {})[id] = count; usage.counts[id] = (usage.counts[id] ?? 0) + count } }
  }
  return usage
}

export const saveUsage = (usage: UsageCounts, storage: Pick<Storage, 'setItem'>) => { try { storage.setItem(usageKey, JSON.stringify(usage)) } catch { /* this visit only */ } }

// One more opening of a page; nothing happens while counting is off.
export function recordVisit(page: Page, storage: Store = localStorage, today = utcDay()) {
  const usage = loadUsage(storage, today)
  if (!usage.enabled) return
  const list = usage.days[today] ??= {}
  list[page] = (list[page] ?? 0) + 1
  saveUsage(usage, storage)
}
