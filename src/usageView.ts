// NAV-45 My page usage: the list and the switch of My settings. Its own file, so the app's start does not load it (NFR-08).
import { pages, type Page } from './pages/registry.ts'
import { saveUsage, type UsageCounts } from './usageCounts.ts'

export const usageDays = 45

// On: counting starts from zero. Off: the counts are deleted, only the choice is kept.
export function setUsageEnabled(enabled: boolean, storage: Pick<Storage, 'setItem'> = localStorage): UsageCounts {
  const value: UsageCounts = { enabled, days: {}, counts: {} }
  saveUsage(value, storage)
  return value
}

// The counted pages, most used first, with their menu labels.
export const usageRows = (usage: Pick<UsageCounts, 'counts'>) => Object.entries(usage.counts).map(([id, count]) => ({ id: id as Page, label: pages.find((page) => page.id === id)?.label ?? id, count: count ?? 0 })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
