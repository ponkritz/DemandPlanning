import type { Action } from './access.ts'
import { docEntries } from './docs/list.ts'
import type { Page } from './pages/registry.ts'

// UI-63, NAV-105: the tabs of the built-in pages, by name, so that Search (Ctrl K), Ask the app and Home's search find each.
// The pages draw their own tab rows; tests/page-tab-list.test.mjs compares the names. A view of the same content (Data ·
// Insights, Releases · Source data) is a switch, not a tab. The Admin sections are in adminSections (settingsTabs.ts).
export interface PageTabEntry { page: Page; tab: string; label: string; words?: string; needs?: Action[] }
export const pageTabList: PageTabEntry[] = [
  { page: 'teamcapacity', tab: '@main', label: 'Team members' },
  { page: 'teamcapacity', tab: 'capacity', label: 'Workload', words: 'capacity and workload' },
  { page: 'teamcapacity', tab: 'streams', label: 'Streams' },
  { page: 'teamcapacity', tab: 'quality', label: 'Plan quality' },
  { page: 'teamcapacity', tab: 'old', label: 'Old Calculation' },
  { page: 'teamcapacity', tab: 'definitions', label: 'Definitions', words: 'terms glossary' },
  // OV-17: the other tabs of Team overview are on Team Capacity (above).
  { page: 'overview', tab: 'overview', label: 'Overview', words: 'headline tiles demand chart' },
  { page: 'overview', tab: 'utilization', label: 'Utilization', words: 'lock figures' },
  { page: 'pulse', tab: 'releases', label: 'Releases' },
  { page: 'pulse', tab: 'last', label: 'Last month' },
  { page: 'pulse', tab: 'ongoing', label: 'Ongoing activities' },
  { page: 'pulse', tab: 'current', label: 'Current month releases' },
  { page: 'pulse', tab: 'pack', label: 'Monthly pack', words: 'pptx slides powerpoint' },
  { page: 'pireview', tab: 'features', label: 'Features', words: 'reviews discussions' },
  { page: 'pireview', tab: 'summary', label: 'Summary', words: 'pending reviews per person' },
  { page: 'pireview', tab: 'setup', label: 'Setup', words: 'pi review setup admin', needs: ['pireview.setup'] },
  { page: 'health', tab: 'sprints', label: 'In older Sprints' },
  { page: 'health', tab: 'dod', label: 'Features without DoD' },
  { page: 'health', tab: 'unassigned', label: 'Unassigned' },
  ...docEntries.map((entry): PageTabEntry => ({ page: 'docs', tab: entry.file, label: entry.label, words: `document ${entry.phase.replace(/^\d /, '')}` })),
]
