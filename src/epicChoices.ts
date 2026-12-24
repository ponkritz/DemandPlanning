import type { AzureWorkItem } from './domain.ts'

// UI-85 (UI-STANDARDS §3): what the one Epic picker (components/EpicPicker.tsx) lists. Every option reads "#id title"; a
// chosen Epic that is not in the loaded data stays in the list and is never dropped.
export interface EpicChoice { id: number; title: string; note?: string }
export const epicLabel = (epic: EpicChoice) => `#${epic.id} ${epic.title}${epic.note ? ` · ${epic.note}` : ''}`
export const missingEpic = (id: number) => `#${id} (not on the loaded board)`
/** The Epics of the loaded data, not Removed, by title. */
export const boardEpics = (items: readonly AzureWorkItem[]): EpicChoice[] => items.filter((item) => item.workItemType === 'Epic' && item.state.trim().toLowerCase() !== 'removed').map((item) => ({ id: item.id, title: item.title })).sort((a, b) => a.title.localeCompare(b.title))
/** [value, label] of each Epic; the chosen ones that are not in the list come last. */
export function epicOptions(epics: readonly EpicChoice[], chosen: readonly number[] = []): [string, string][] {
  const known = new Set(epics.map((epic) => epic.id))
  return [...epics.map((epic): [string, string] => [String(epic.id), epicLabel(epic)]), ...chosen.filter((id) => !known.has(id)).map((id): [string, string] => [String(id), missingEpic(id)])]
}

/** An Epic ID typed that is not in the list, as an option; anything else is none. */
export function typedEpic(typed: string, options: readonly (readonly [string, string])[]): [string, string] | undefined {
  const id = /^#?([1-9]\d{0,8})$/.exec(typed.trim())?.[1]
  return id && !options.some(([key]) => key === id) ? [id, missingEpic(Number(id))] : undefined
}
