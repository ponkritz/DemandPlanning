import type { AzureWorkItem } from './domain'
import { readFormerTitles, renameAtCurrentRevision, syncTimeWritingTitles, timeWritingStoryParts, timeWritingTitlePlan, timeWritingTitlesSuspect, type TimeWritingRename, type TitleStory } from './azureDevOps.ts'
import { requestAzure, type AzureConfig, type AzureTransport } from './azureClient.ts'

// CON-144 and BKL-54: the Time Writing titles of the loaded Time Writing backlog (QMS-0025) checked against their
// Features' titles — for Features renamed directly in Azure DevOps, where no save in the app runs BKL-36. The loaded
// data picks the Features worth a look without any read; Azure DevOps is read only for those, one request at a time,
// and at most a fixed number of Features per run (the title history of each), so a scan cannot hammer Azure DevOps.
export const scanHistoryLimit = 50
export const loadCheckLimit = 10

const live = (item: { state: string }) => item.state.trim().toLowerCase() !== 'removed'
function underEpic(items: AzureWorkItem[], epicId?: number) {
  const byId = new Map(items.map((item) => [item.id, item]))
  return (item: AzureWorkItem) => {
    if (epicId == null) return false
    const seen = new Set<number>()
    for (let at: AzureWorkItem | undefined = item; at && !seen.has(at.id); at = at.parentId == null ? undefined : byId.get(at.parentId)) { if (at.id === epicId) return true; seen.add(at.id) }
    return false
  }
}

// Each Feature of the loaded data with its Time Writing stories and their Tasks (from the data at hand).
export function timeWritingFeatures(items: AzureWorkItem[], absenceEpicId?: number) {
  const absence = underEpic(items, absenceEpicId)
  const children = new Map<number, AzureWorkItem[]>()
  for (const item of items) if (item.parentId != null) children.set(item.parentId, [...(children.get(item.parentId) ?? []), item])
  return items.filter((item) => item.workItemType === 'Feature' && live(item) && !absence(item)).map((feature) => ({
    feature,
    stories: (children.get(feature.id) ?? []).filter((story) => story.workItemType === 'User Story' && live(story) && timeWritingStoryParts(story.title)).map((story): TitleStory => ({ story, tasks: children.get(story.id) ?? [] })),
  })).sort((a, b) => (b.feature.changedDate ?? '').localeCompare(a.feature.changedDate ?? '') || a.feature.id - b.feature.id)
}

// The Features whose Time Writing titles look out of line in the loaded data (no read).
export function suspectFeatures(items: AzureWorkItem[], absenceEpicId?: number) {
  return timeWritingFeatures(items, absenceEpicId).filter((entry) => timeWritingTitlesSuspect(entry.feature.title, entry.stories))
}

export type TitleScanRow = TimeWritingRename & { featureId: number; featureTitle: string }
export type TitleScan = { rows: TitleScanRow[]; checked: number; historyRead: number; notChecked: number }
// The preview of Fix Time Writing titles (CON-144): every rename the rules prove (ticked) and every Time Writing story
// named otherwise that they do not (unticked). The title history is read for at most `limit` Features, one at a time.
export async function scanTimeWritingTitles(input: { config: AzureConfig; pat: string; items: AzureWorkItem[]; absenceEpicId?: number; limit?: number; transport?: AzureTransport; progress?: (text: string) => void }): Promise<TitleScan> {
  const { config, pat, transport = requestAzure, limit = scanHistoryLimit } = input
  const suspects = suspectFeatures(input.items, input.absenceEpicId)
  const rows: TitleScanRow[] = []
  let historyRead = 0, notChecked = 0
  for (const { feature, stories } of suspects) {
    let former: string[] = []
    if (timeWritingTitlesSuspect(feature.title, stories, true)) {
      if (historyRead < limit) {
        historyRead += 1
        input.progress?.(`Reading the title history of Feature #${feature.id} (${historyRead} of at most ${limit})…`)
        try { former = await readFormerTitles(config, pat, feature.id, feature.title, transport) } catch { former = [] }
      } else notChecked += 1
    }
    for (const rename of timeWritingTitlePlan(feature.title, stories, former)) rows.push({ ...rename, featureId: feature.id, featureTitle: feature.title })
  }
  return { rows, checked: suspects.length, historyRead, notChecked }
}

// Renames the ticked rows one at a time, each at the revision just read and only while it still has the title shown;
// a failure is reported and the next row goes on.
export async function renameTimeWritingTitles(config: AzureConfig, pat: string, rows: TitleScanRow[], transport: AzureTransport = requestAzure, progress?: (text: string) => void) {
  const renamed: AzureWorkItem[] = [], failed: string[] = []
  for (const [index, row] of rows.entries()) {
    progress?.(`Renaming ${index + 1} of ${rows.length}…`)
    try { renamed.push(await renameAtCurrentRevision(config, pat, row.id, row.from, row.title, transport)) } catch (failure) { failed.push(`#${row.id}: ${failure instanceof Error ? failure.message : 'failed'}`) }
  }
  return { renamed, failed }
}

// BKL-54: when the Time Writing page loads, the person's own Features whose titles look out of line in the loaded data
// are checked as on a save (BKL-36, silently), at most `limit` Features per page load and each Feature (at its last
// change) once while the app is open. Returns what was renamed; a failure is skipped silently.
const checkedThisSession = new Set<string>()
export function resetLoadChecks() { checkedThisSession.clear() }
export async function checkOwnFeatureTitles(input: { config: AzureConfig; pat: string; items: AzureWorkItem[]; featureIds: ReadonlySet<number>; absenceEpicId?: number; limit?: number; transport?: AzureTransport }) {
  const { limit = loadCheckLimit, transport = requestAzure } = input
  const due = suspectFeatures(input.items, input.absenceEpicId).filter((entry) => input.featureIds.has(entry.feature.id) && !checkedThisSession.has(`${entry.feature.id}@${entry.feature.changedDate ?? ''}`)).slice(0, limit)
  const renamed: AzureWorkItem[] = []
  for (const { feature } of due) {
    const mark = `${feature.id}@${feature.changedDate ?? ''}`
    checkedThisSession.add(mark)
    try { renamed.push(...await syncTimeWritingTitles(input.config, input.pat, feature.id, transport)) } catch { checkedThisSession.delete(mark) /* silent (BKL-36): the next save or page load tries again */ }
  }
  return renamed
}
