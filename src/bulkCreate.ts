import type { AzureWorkItem } from './domain.ts'
import { literal, mapAzureWorkItem, requestAzure, type AzureConfig, type AzureTransport, type IterationPair, type RawItem } from './azureDevOps.ts'
import { bulkEpicMissing } from './bulkEpics.ts'
import { isGoneState } from './workStates.ts'

// The guards every bulk Create Features pop-up shares (Digital Platform and its copies, Interoperability, Content and the
// streams like them; DPF-04, QV-59, CNB-01): the Epic, the PI / Sprint and no Feature made twice.

// The bulk creation Epic on the loaded board, and why nothing can be created under it ('' when it can).
export function bulkEpicOn(items: AzureWorkItem[], epicId: number, stream: string): { epic?: AzureWorkItem; problem: string } {
  if (!epicId) return { problem: bulkEpicMissing(stream) }
  const epic = items.find((item) => item.id === epicId && item.workItemType === 'Epic')
  if (!epic) return { problem: `Epic #${epicId} is not on the loaded QMS-0025 board: load the board first.` }
  return isGoneState(epic.state) ? { epic, problem: `Epic #${epicId} is ${epic.state}: choose another bulk creation Epic.` } : { epic, problem: '' }
}

// UI-STANDARDS §12: the PI / Sprint chosen for the person only when there is no doubt — the only pair, or between Sprints
// the one last ended Sprint (NAV-59). '' when several Sprints are open: the person chooses.
export function presetSprint(pairs: IterationPair[]): string {
  const between = pairs.filter((pair) => pair.between)
  return pairs.length === 1 ? pairs[0].sprint.path : between.length === 1 ? between[0].sprint.path : ''
}

// One bulk job per Epic at a time, so two overlapping selections never run next to each other.
export const bulkJobKey = (epicId: number) => `bulk-create:${epicId}`
export const bulkRunning = 'Features are already being created under this Epic (see the top bar). Try again when that job is done.'

// The Feature with this title under the Epic in Azure DevOps now (a retry, another person, another window); Removed and
// Cut ones do not count.
export async function existingFeature(config: AzureConfig, pat: string, epicId: number, title: string, transport: AzureTransport = requestAzure): Promise<AzureWorkItem | undefined> {
  const query = `SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = ${literal(config.project)} AND [System.Parent] = ${epicId} AND [System.WorkItemType] = 'Feature' AND [System.Title] = ${literal(title.trim())} ORDER BY [System.Id] ASC`
  const found = await transport({ ...config, pat, operation: 'query', query }) as { workItems?: { id: number }[] }
  if (!Array.isArray(found.workItems)) throw new Error('Could not check for an existing Feature. Nothing was created.')
  if (!found.workItems.length) return undefined
  const read = await transport({ ...config, pat, operation: 'items', ids: found.workItems.slice(0, 200).map((item) => item.id) }) as { value?: RawItem[] }
  return (read.value ?? []).map((item) => mapAzureWorkItem(item, config)).find((item) => !isGoneState(item.state) && item.title.trim().toLowerCase() === title.trim().toLowerCase())
}
export async function refuseExisting(config: AzureConfig, pat: string, epicId: number, title: string, transport: AzureTransport = requestAzure) {
  const there = await existingFeature(config, pat, epicId, title, transport)
  if (there) throw new Error(`Feature #${there.id} with this title is already under Epic #${epicId}. Not created again.`)
}
