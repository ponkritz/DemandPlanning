// CAP-146…CAP-149: the leave days of one type and month written to Azure DevOps: the hours and the list of days of the
// Task in one write over the version just read, or a new Task (and User Story) first. dev.azure.com only.
import type { AzureWorkItem } from './domain.ts'
import { editWorkItem, ensureAbsenceStoryMonthTask, ensureStoryMonthTask, hoursChangedSince, readWorkItemForEdit, type AzureConfig } from './azureDevOps.ts'
import { activateAfterHours } from './closeChain.ts'
import { monthName } from './format.ts'
import { leaveDaysOf, sameDays, withLeaveDays, type LeaveDay, type LeaveRow } from './leaveCalendar.ts'
import { actualsLockedNow, appLockRules, planningLockedNow } from './planningLock.ts'
import { editableText } from './workItemEdit.ts'

type Effort = { plan?: number; actual?: number }
async function writeDays(config: AzureConfig, pat: string, seen: AzureWorkItem, row: LeaveRow, days: readonly LeaveDay[], effort: Effort) {
  const now = await readWorkItemForEdit(config, pat, seen.id), newer = hoursChangedSince(seen, now.item, effort)
  if (newer) throw new Error(`the hours changed in Azure DevOps since they were read (${newer}). Refresh, then try again.`)
  if (!sameDays(leaveDaysOf(editableText(seen.description), row.month) ?? [], leaveDaysOf(now.description, row.month) ?? [])) throw new Error('the leave days changed in Azure DevOps since they were read. Refresh, then try again.')
  if (now.formatted) throw new Error('the description has formatting, which saving the days would remove.')
  const { plan, actual } = effort, text = withLeaveDays(now.description, row.month, row.kind, days)
  const change = { ...(plan != null && plan !== now.item.originalEstimate ? { originalEstimate: plan } : {}), ...(actual != null && actual !== now.item.completedWork ? { completedWork: actual } : {}), ...(text != null ? { description: text } : {}) }
  return Object.keys(change).length ? editWorkItem(config, pat, seen.id, now.rev, change, { ...appLockRules, leave: !actualsLockedNow(row.month) }) : now.item
}
export async function saveLeaveTask(config: AzureConfig, pat: string, items: AzureWorkItem[], row: LeaveRow, days: readonly LeaveDay[], effort: Effort) {
  const task = await writeDays(config, pat, row.task!, row, days, effort)
  // BKL-41: hours make the Task and its Time Writing story Active.
  const active = days.length ? await activateAfterHours(config, pat, items, task) : { activated: [], notes: [], failed: [] }
  return { items: [task, ...active.activated.filter((item) => item.id !== task.id), ...active.activated.filter((item) => item.id === task.id)], notes: [...active.notes, ...active.failed] }
}
// CAP-149: no Task yet — the User Story when it is missing too, the Task with its hours, then the list of days.
export async function createFeatureLeaveTask(config: AzureConfig, pat: string, row: LeaveRow, days: readonly LeaveDay[], effort: Effort, email: string, typeOf: (story: AzureWorkItem) => string | undefined) {
  const { story, feature, storyTitle } = row.candidate!, label = monthName(row.month), adhoc = planningLockedNow(row.month)
  const made = story ? await ensureStoryMonthTask(config, pat, story.id, email, label, undefined, adhoc, effort.plan, undefined, effort.actual)
    : await ensureAbsenceStoryMonthTask(config, pat, feature.id, row.kind, storyTitle, typeOf, email, label, undefined, adhoc, undefined, { originalEstimate: effort.plan, completedWork: effort.actual })
  if (made.status === 'exists') throw new Error(`Task #${made.task.id} exists already. Refresh, then try again.`)
  await activateAfterHours(config, pat, [made.story], await writeDays(config, pat, made.task, row, days, {}))
}
