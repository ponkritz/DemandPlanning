import type { AzureWorkItem } from './domain'
import { utcMonthLabel, utcToday } from './businessTime.ts'
import { featureDoD, fillTitle, missingValues, reviewStoryTitle, titleValues, fieldPlaceholders, type TitleField } from './featureSetup.ts'
import { isTimeWritingStory, planMonthStory, timeWritingMonth } from './azureInsights.ts'
import { actualsLockedMessage, commentText, editLocks, editProblem, editableText, isAdhocTask, monthHoursLock, withAdhocTag, type EditLockRules, type WorkItemEdit } from './workItemEdit.ts'
import { appLockRules } from './planningLock.ts'
export type { EditLockRules } from './workItemEdit.ts'

export * from './azureClient.ts'
export * from './azureRead.ts'
import { conflictMessage, featureFieldsProblem, isAssignee, requestAzure, storyFieldsProblem, validHours, type AzureConfig, type AzureRequest, type AzureTransport, type FeatureInput, type StoryFields } from './azureClient.ts'
import { todaysIterationPairs, writableSprint, betweenSuffix, identityName, literal, mapAzureWorkItem, mergeAzureWorkItems, readAzureIterations, type AzureIteration, type RawItem } from './azureRead.ts'
import { dayText } from './dpMilestoneSprints.ts'
// The Feature DoD (Definition of Done) is mandatory. It opens the Feature's Description as "Feature DoD: …", where
// Backlog Health looks for it; these are the defaults per release classification.
export { featureDoD }
export const featureDescription = (kind: 'PU' | 'Release') => `Feature DoD: ${featureDoD(kind)}`
// BKL-51: the field is labelled "Acceptance Criteria (Feature DoD)"; the Description keeps "Feature DoD: …" (read back by
// splitDoD, hasFeatureDoD and Backlog Health), so Features written before and after the rename read the same.
export const missingDoDMessage = 'Enter the Acceptance Criteria (Feature DoD): a Feature is not created without it.'
// The Description sent for a new Feature: the DoD first ("Feature DoD: " added unless typed), then any other text.
export const releaseClassifications = ['Major', 'Minor', 'MLD', 'Platform Update', 'Service Pack'] as const
// The New Feature form passes the optional Release Classification ('' when left blank): the line is always written
// below the Feature DoD, so a blank choice still shows in the Description.
// lines: the Epic setup's title fields ("Platform : …"), below it.
export function withFeatureDoD(dod: string, description = '', releaseClassification?: string, lines: string[] = []) {
  const value = dod.trim().replace(/^feature\s+dod\s*:\s*/i, '').trim()
  if (!value) throw new Error(missingDoDMessage)
  const classification = releaseClassification === undefined ? '' : `Release Classification : ${releaseClassification.trim()}`.trimEnd()
  return [`Feature DoD: ${value}`, classification, ...lines.map((line) => line.trim()), description.trim()].filter(Boolean).join('\n\n')
}
const hasFeatureDoD = (description: string) => /\bDoD\b\s*:?\s*[^\s:]/i.test(description.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' '))

export async function createAzureFeature(config: AzureConfig, pat: string, feature: FeatureInput, transport: AzureTransport = requestAzure): Promise<AzureWorkItem> {
  if (!pat.trim()) throw new Error('Enter a Work Items (Read & Write) PAT.')
  if (!Number.isSafeInteger(feature.parentId) || feature.parentId < 1 || !feature.title.trim() || feature.title.trim().length > 255) throw new Error('Choose a parent Epic and enter a title of 1–255 characters.')
  if (feature.assignToCreator) throw new Error('Configure a Feature creator email in the ADS configuration. Azure DevOps does not accept the PAT identity GUID as Assigned To.')
  if (!feature.assignedTo?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(feature.assignedTo.trim())) throw new Error('A valid Feature creator email is required for Assigned To.')
  if (!hasFeatureDoD(feature.description)) throw new Error(missingDoDMessage)
  if (feature.startDate && !/^\d{4}-\d{2}-\d{2}$/.test(feature.startDate)) throw new Error('Invalid start date.')
  const fieldsProblem = featureFieldsProblem(feature)
  if (fieldsProblem) throw new Error(`${fieldsProblem} Nothing was created.`)
  const parentResponse = await transport({ ...config, pat, operation: 'items', ids: [feature.parentId] }) as { value: RawItem[] }
  const parent = parentResponse.value?.find((item) => item.id === feature.parentId)
  if (!parent || parent.fields['System.WorkItemType'] !== 'Epic') throw new Error('The selected parent is not an accessible Epic. Refresh and select an Epic.')
  const parentProject = parent.fields['System.TeamProject']
  if (typeof parentProject === 'string' && parentProject.toLowerCase() !== config.project.toLowerCase()) throw new Error('The parent Epic belongs to a different project.')
  const areaPath = feature.areaPath?.trim() || parent.fields['System.AreaPath']
  if (typeof areaPath !== 'string' || !areaPath) throw new Error('The parent Epic has no area path. Check it in Azure DevOps.')
  let iterationPath = feature.iterationPath?.trim()
  if (iterationPath && !iterationPath.includes('\\')) {
    const iterations = await readAzureIterations(config, pat, transport)
    const matches = iterations.filter((iteration) => iteration.name.toLowerCase() === iterationPath!.toLowerCase())
    if (matches.length !== 1) throw new Error(`Iteration "${iterationPath}" ${matches.length ? 'is ambiguous' : 'was not found in team or project iterations'}. Use Load iteration paths and select its actual full path. Available paths: ${iterations.slice(0, 8).map((iteration) => iteration.path).join('; ')}`)
    iterationPath = matches[0].path
  }
  const request: AzureRequest = { ...config, pat, operation: 'create-feature', feature: { ...feature, title: feature.title.trim(), areaPath, iterationPath } }
  // Ask Azure DevOps to validate project-specific required fields before persisting anything.
  await transport({ ...request, validateOnly: true })
  const created = await transport({ ...request, validateOnly: false }) as RawItem
  if (!Number.isSafeInteger(created.id) || created.id < 1) throw new Error('Creation returned an unexpected response. Check the backlog before retrying to avoid duplicates.')
  try {
    const checked = await transport({ ...config, pat, operation: 'items', ids: [created.id] }) as { value: RawItem[] }
    const item = checked.value?.find((entry) => entry.id === created.id)
    if (!item) throw new Error('Verification response did not include the created Feature.')
    const assigned = item.fields['System.AssignedTo']
    const assignedName = typeof assigned === 'string' ? assigned : assigned && typeof assigned === 'object' && 'uniqueName' in assigned ? String(assigned.uniqueName) : assigned && typeof assigned === 'object' && 'mailAddress' in assigned ? String(assigned.mailAddress) : assigned && typeof assigned === 'object' && 'id' in assigned ? String(assigned.id) : ''
    if (assignedName && assignedName.toLowerCase() !== feature.assignedTo.trim().toLowerCase()) throw new Error('Configured creator email assignment verification failed.')
    const mapped = mapAzureWorkItem(item, config)
    if (mapped.parentId !== feature.parentId || mapped.workItemType !== 'Feature') throw new Error('Parent/type verification failed.')
    if (mapped.areaPath.toLowerCase() !== areaPath.toLowerCase() || (iterationPath && mapped.iterationPath.toLowerCase() !== iterationPath.toLowerCase())) throw new Error('Area/iteration verification failed.')
    // BKL-52: the Priority chosen in the New Feature form is read back as it was sent.
    if (feature.priority != null && item.fields['Microsoft.VSTS.Common.Priority'] !== feature.priority) throw new Error('Priority verification failed.')
    return mapped
  } catch {
    throw new Error(`Feature #${created.id} was created, but its parent, area, iteration, assignee or priority could not be verified. Check it in Azure DevOps before creating another.`)
  }
}

const hasAdhocTag = (tags: string) => tags.split(';').some((tag) => tag.trim().toLowerCase() === 'ad-hoc')

/** Updates only the two Azure scheduling fields on a selected-month Task. */
// MON-25 (Changed 12 Dec 2026): the month locks are checked here, on the Task as it is now, by the Edit form's check
// (monthHoursLock) with the app's lock settings at the moment of the write — every caller (Time Writing, Close, the
// Task creation paths) is refused alike; rules other than the app's only in tests.
export async function updateAzureTimeWritingEffort(config: AzureConfig, pat: string, workItemId: number, planHours: number | undefined, actualHours: number | undefined, markAdhoc = false, transport: AzureTransport = requestAzure, rules: EditLockRules = appLockRules): Promise<AzureWorkItem> {
  if (!pat.trim()) throw new Error('Select a PAT profile with Work Items (Read & Write) before saving Plan or Actual.')
  if (!Number.isSafeInteger(workItemId) || workItemId < 1 || (planHours == null && actualHours == null) || (planHours != null && !validHours(planHours)) || (actualHours != null && !validHours(actualHours))) throw new Error('Original Estimate and Completed Work must be numbers from 0 to 1,000,000 hours.')
  const source = await transport({ ...config, pat, operation: 'items', ids: [workItemId] }) as { value?: RawItem[] }
  const raw = source.value?.find((item) => item.id === workItemId)
  // Only a Task whose title starts or ends with a month and year (any delimiter, any parent story name) can be edited here.
  if (!raw || raw.fields['System.WorkItemType'] !== 'Task' || !timeWritingMonth(String(raw.fields['System.Title'] ?? ''))) throw new Error('Only a month-named Time Writing Task can be updated from Monthly effort.')
  const existingTags = typeof raw.fields['System.Tags'] === 'string' ? raw.fields['System.Tags'] : ''
  const lock = monthHoursLock(mapAzureWorkItem(raw, config), timeWritingMonth(String(raw.fields['System.Title'] ?? ''))!, { originalEstimate: planHours, completedWork: actualHours }, rules)
  if (lock.problem) throw new Error(lock.problem)
  const tags = lock.tags ?? (markAdhoc && !isAdhocTask(existingTags) ? withAdhocTag(existingTags) : undefined)
  const response = await transport({ ...config, pat, operation: 'update-time-writing-effort', workItemId, planHours, actualHours, tags }) as RawItem
  if (response.id !== workItemId) throw new Error('Azure DevOps returned an unexpected work item after saving effort.')
  const updated = mapAzureWorkItem(response, config)
  if ((planHours != null && updated.originalEstimate !== planHours) || (actualHours != null && updated.completedWork !== actualHours) || (tags && !updated.tags.split(';').some(tag => tag.trim().toLowerCase() === 'ad-hoc'))) throw new Error('Azure DevOps did not confirm the saved fields. Refresh before retrying.')
  return updated
}


export function releaseHierarchyTitles(title: string, kind: 'PU' | 'Release', monthLabel: string) {
  // BKL-04: the title is free text; a "Program | Service | Release" title names the milestone stories by its service and
  // release, any other title by the whole title.
  const clean = title.trim(), parts = clean.split('|').map((part) => part.trim())
  if (!clean) throw new Error('Enter the Feature title.')
  const identifier = parts.length === 3 && parts.every(Boolean) ? `${parts[1]} ${parts[2].replace(/^v/i, '')}` : clean
  return {
    reviews: (kind === 'PU' ? ['SFV', 'DT', 'IQOQ'] : ['PRD', 'SFV', 'DT', 'IQOQ']).map((milestone) => ({ milestone, title: `${milestone} : Review of Deliverables (${identifier})` })),
    review: reviewStoryTitle(title),
    timeWriting: `${title.trim()} - Time Writing`,
    task: `${monthLabel} | ${title.trim()}`,
  }
}

// The month of new month Time Writing Tasks ("November 2026"): the current UTC month (NAV-51).
export { utcMonthLabel }

export class HierarchyCreationError extends Error {
  createdItems: AzureWorkItem[]
  constructor(message: string, createdItems: AzureWorkItem[]) { super(message); this.name = 'HierarchyCreationError'; this.createdItems = createdItems }
}

// DMS-09, DMS-11: the direct children of one work item as they are now (a query on [System.Parent], then a batch read).
export const readChildItems = (config: AzureConfig, pat: string, parentId: number, transport: AzureTransport = requestAzure) => directChildren(config, pat, parentId, transport)
async function directChildren(config: AzureConfig, pat: string, parentId: number, transport: AzureTransport) {
  if (!Number.isSafeInteger(parentId) || parentId < 1) throw new Error('Invalid work item.')
  const page = await transport({ ...config, pat, operation: 'query', query: `SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = ${literal(config.project)} AND [System.Parent] = ${parentId} ORDER BY [System.Id] ASC` }) as { workItems?: { id: number }[] }
  if (!Array.isArray(page.workItems)) throw new Error('Could not check existing children. No child creation was attempted.')
  if (page.workItems.length >= 1000) throw new Error('This parent has too many children to verify safely. Review it in Azure DevOps.')
  const items: AzureWorkItem[] = []
  for (let index = 0; index < page.workItems.length; index += 200) {
    const ids = page.workItems.slice(index, index + 200).map((item) => item.id)
    const batch = await transport({ ...config, pat, operation: 'items', ids }) as { value?: RawItem[] }
    if (batch.value?.length !== ids.length) throw new Error('Could not read all existing children. Refresh before retrying.')
    items.push(...batch.value.map((item) => mapAzureWorkItem(item, config)))
  }
  return items
}

// options: a Description, and an Area Path other than the parent's (both from the per-Epic Feature setup).
async function ensureChild(config: AzureConfig, pat: string, parent: AzureWorkItem, type: 'User Story' | 'Task', title: string, existing: AzureWorkItem[], assignedTo: string, transport: AzureTransport, iterationPath = parent.iterationPath, taskOriginalEstimate?: number, taskCompletedWork?: number, options: { anyPlace?: boolean; description?: string; areaPath?: string; adhoc?: boolean } = {}) {
  const areaPath = options.areaPath?.trim() || parent.areaPath
  const matches = existing.filter((item) => item.parentId === parent.id && item.workItemType === type && item.title.trim() === title)
  if (matches.length > 1) throw new Error(`Multiple matching ${type} items already exist under #${parent.id}. Review duplicates before continuing.`)
  if (matches.length === 1) {
    // anyPlace (the built-in Review of Deliverables story): an existing one is used wherever it is.
    if (options.anyPlace) return matches[0]
    if (matches[0].areaPath !== areaPath || matches[0].iterationPath !== iterationPath) throw new Error(`Existing ${type} #${matches[0].id} has a different area or iteration. Review it before continuing.`)
    return matches[0]
  }
  if (title.length > 255) throw new Error('An automatic child title exceeds 255 characters. Shorten the Feature title.')
  if (!isAssignee(assignedTo)) throw new Error(`Choose who the ${type} is assigned to (an email). Nothing was created.`)
  const request: AzureRequest = { ...config, pat, operation: 'create-child', workItemType: type,
    feature: { parentId: parent.id, title, description: options.description ?? '', acceptanceCriteria: '', areaPath, iterationPath, assignedTo: assignedTo.trim(), ...(type === 'Task' && taskOriginalEstimate != null ? { taskOriginalEstimate } : {}), ...(type === 'Task' && taskCompletedWork != null ? { taskCompletedWork } : {}), ...(type === 'Task' && options.adhoc ? { adhoc: true } : {}) } }
  await transport({ ...request, validateOnly: true })
  const response = await transport({ ...request, validateOnly: false }) as RawItem
  if (!Number.isSafeInteger(response.id) || response.id < 1) throw new Error(`${type} creation could not be confirmed. Check children under #${parent.id} before retrying.`)
  try {
    const read = await transport({ ...config, pat, operation: 'items', ids: [response.id] }) as { value: RawItem[] }
    const raw = read.value?.find((item) => item.id === response.id)
    if (!raw) throw new Error('Missing work item.')
    const item = mapAzureWorkItem(raw, config)
    if (item.parentId !== parent.id || item.workItemType !== type || item.areaPath !== areaPath || item.iterationPath !== iterationPath || (taskOriginalEstimate != null && item.originalEstimate !== taskOriginalEstimate) || (taskCompletedWork != null && item.completedWork !== taskCompletedWork) || (type === 'Task' && options.adhoc && !hasAdhocTag(item.tags))) throw new Error('Child verification failed.')
    return item
  } catch { throw new Error(`${type} #${response.id} was created but could not be verified. Check the source before using Complete children.`) }
}

// A User Story under a Feature, or a Task under a User Story, from the Backlogs: assigned to the chosen person, in the
// iteration given (default: the parent's); the parent is re-read first.
export async function addChildWorkItem(config: AzureConfig, pat: string, parentId: number, type: 'User Story' | 'Task', title: string, assignedTo: string, iterationPath?: string, transport: AzureTransport = requestAzure): Promise<AzureWorkItem> {
  if (!pat.trim()) throw new Error('Enter a Work Items (Read & Write) PAT.')
  const clean = title.trim()
  if (!clean || clean.length > 255) throw new Error('Enter a title of 1–255 characters.')
  if (!isAssignee(assignedTo)) throw new Error(`Choose who the ${type} is assigned to (an email). Nothing was created.`)
  const source = await transport({ ...config, pat, operation: 'items', ids: [parentId] }) as { value?: RawItem[] }
  const raw = source.value?.find((item) => item.id === parentId)
  const expected = type === 'User Story' ? 'Feature' : 'User Story'
  if (!raw || raw.fields['System.WorkItemType'] !== expected) throw new Error(`#${parentId} is not an accessible ${expected}; a ${type} goes under a ${expected}.`)
  const parent = mapAzureWorkItem(raw, config)
  return createChildItem(config, pat, parent, type, clean, iterationPath?.trim() || parent.iterationPath, assignedTo.trim().toLowerCase(), transport)
}

// ＋ User Story under a Feature (Backlogs, My Tasks [Board]), the New Feature form's counterpart: title, Description,
// Acceptance criteria, the Sprint chosen and optional Story Points; the Feature is re-read first and the story takes its
// Area Path. Assigned to the person chosen (an email), never blank; read back and verified.
export interface StoryInput extends StoryFields { parentId: number; title: string; description: string; acceptanceCriteria: string; iterationPath: string; assignedTo: string }
export async function createUserStory(config: AzureConfig, pat: string, input: StoryInput, transport: AzureTransport = requestAzure): Promise<AzureWorkItem> {
  if (!pat.trim()) throw new Error('Enter a Work Items (Read & Write) PAT.')
  const title = input.title.trim()
  if (!title || title.length > 255) throw new Error('Enter a title of 1–255 characters.')
  if (!isAssignee(input.assignedTo)) throw new Error('Choose who the User Story is assigned to (an email). Nothing was created.')
  const problem = storyFieldsProblem(input, true)
  if (problem) throw new Error(problem)
  if (!input.iterationPath.trim()) throw new Error('Select a PI → Sprint for the User Story.')
  const source = await transport({ ...config, pat, operation: 'items', ids: [input.parentId] }) as { value?: RawItem[] }
  const raw = source.value?.find((item) => item.id === input.parentId)
  if (!raw || raw.fields['System.WorkItemType'] !== 'Feature') throw new Error(`#${input.parentId} is not an accessible Feature; a User Story goes under a Feature.`)
  const project = raw.fields['System.TeamProject']
  if (typeof project === 'string' && project.toLowerCase() !== config.project.toLowerCase()) throw new Error('The Feature belongs to a different project.')
  const parent = mapAzureWorkItem(raw, config)
  const iterationPath = input.iterationPath.trim(), assignedTo = input.assignedTo.trim().toLowerCase()
  const request: AzureRequest = { ...config, pat, operation: 'create-child', workItemType: 'User Story', feature: { parentId: parent.id, title, description: input.description, acceptanceCriteria: input.acceptanceCriteria, areaPath: parent.areaPath, iterationPath, assignedTo, ...(input.storyPoints != null ? { storyPoints: input.storyPoints } : {}), ...(input.priority != null ? { priority: input.priority } : {}), ...(input.risk != null ? { risk: input.risk } : {}), ...(input.valueArea != null ? { valueArea: input.valueArea } : {}) } }
  await transport({ ...request, validateOnly: true })
  const response = await transport({ ...request, validateOnly: false }) as RawItem
  if (!Number.isSafeInteger(response.id) || response.id < 1) throw new Error(`User Story creation under #${parent.id} could not be confirmed. Check it in Azure DevOps before retrying.`)
  const read = await transport({ ...config, pat, operation: 'items', ids: [response.id] }) as { value?: RawItem[] }
  const created = read.value?.find((item) => item.id === response.id)
  if (!created) throw new Error(`User Story #${response.id} was created but could not be read back.`)
  const item = mapAzureWorkItem(created, config)
  if (item.parentId !== parent.id || item.workItemType !== 'User Story' || item.title.trim() !== title || item.iterationPath !== iterationPath || (input.storyPoints != null && item.storyPoints !== input.storyPoints) || (input.priority != null && created.fields['Microsoft.VSTS.Common.Priority'] !== input.priority) || (input.risk != null && created.fields['Microsoft.VSTS.Common.Risk'] !== input.risk) || (input.valueArea != null && created.fields['Microsoft.VSTS.Common.ValueArea'] !== input.valueArea)) throw new Error(`User Story #${response.id} was created but does not match what was requested. Check it in Azure DevOps.`)
  return item
}

// BKL-27: the one way the app adds a User Story (New User Story form, Time Writing, Your own User Story on New Feature):
// the Sprint must be a current or future one of the team's schedule (checked fresh, nothing written otherwise), the
// story is created under the Feature in the Feature's Area Path (createUserStory) and the optional comment is added to
// its Discussion; a comment that fails is reported in commentError without undoing the story.
export async function addUserStory(config: AzureConfig, pat: string, input: StoryInput & { comment?: string }, transport: AzureTransport = requestAzure): Promise<{ story: AzureWorkItem; commentError?: string }> {
  const iterations = await readAzureIterations(config, pat, transport)
  if (!writableSprint(iterations, input.iterationPath).ok) throw new Error('The selected PI/Sprint is no longer current. Reload the schedule and review it before creating. No write was attempted.')
  const { comment, ...fields } = input
  const story = await createUserStory(config, pat, fields, transport)
  if (!comment?.trim()) return { story }
  try { await addComment(config, pat, story.id, comment.trim(), transport); return { story } }
  catch (failure) { return { story, commentError: failure instanceof Error ? failure.message : 'the comment was not added' } }
}

// ACT-17: a work Task (not a month Time Writing Task) under a User Story, by the same rules as addUserStory (BKL-27):
// a current or future Sprint (checked fresh), the parent story's Area Path, the person, the title and description,
// read back and verified, then the optional comment. Time Writing stories and month titles are refused, so it never
// becomes a Time Writing Task.
export async function addTask(config: AzureConfig, pat: string, input: { storyId: number; title: string; description: string; iterationPath: string; assignedTo: string; comment?: string }, transport: AzureTransport = requestAzure): Promise<{ task: AzureWorkItem; commentError?: string }> {
  if (!pat.trim()) throw new Error('Enter a Work Items (Read & Write) PAT.')
  const title = input.title.trim(), assignedTo = input.assignedTo.trim().toLowerCase(), iterationPath = input.iterationPath.trim()
  if (!title || title.length > 255) throw new Error('Enter a title of 1–255 characters.')
  if (timeWritingMonth(title)) throw new Error('A title with a month (e.g. "November 2026 | …") is a Time Writing Task: use Time Writing task instead.')
  if (!isAssignee(assignedTo)) throw new Error('Choose who the Task is assigned to (an email). Nothing was created.')
  if (!iterationPath) throw new Error('Select a Sprint for the Task.')
  const iterations = await readAzureIterations(config, pat, transport)
  if (!writableSprint(iterations, iterationPath).ok) throw new Error('The selected PI/Sprint is no longer current. Reload the schedule and review it before creating. No write was attempted.')
  const source = await transport({ ...config, pat, operation: 'items', ids: [input.storyId] }) as { value?: RawItem[] }
  const raw = source.value?.find((item) => item.id === input.storyId)
  if (!raw || raw.fields['System.WorkItemType'] !== 'User Story') throw new Error(`#${input.storyId} is not an accessible User Story; a Task goes under a User Story.`)
  const story = mapAzureWorkItem(raw, config)
  if (isTimeWritingStory(story)) throw new Error('This is a Time Writing story: use Time Writing task for month Tasks.')
  const request: AzureRequest = { ...config, pat, operation: 'create-child', workItemType: 'Task', feature: { parentId: story.id, title, description: input.description, acceptanceCriteria: '', areaPath: story.areaPath, iterationPath, assignedTo } }
  await transport({ ...request, validateOnly: true })
  const response = await transport({ ...request, validateOnly: false }) as RawItem
  if (!Number.isSafeInteger(response.id) || response.id < 1) throw new Error(`Task creation under #${story.id} could not be confirmed. Check it in Azure DevOps before retrying.`)
  const read = await transport({ ...config, pat, operation: 'items', ids: [response.id] }) as { value?: RawItem[] }
  const created = read.value?.find((item) => item.id === response.id)
  if (!created) throw new Error(`Task #${response.id} was created but could not be read back.`)
  const task = mapAzureWorkItem(created, config)
  if (task.parentId !== story.id || task.workItemType !== 'Task' || task.title.trim() !== title || task.iterationPath !== iterationPath) throw new Error(`Task #${response.id} was created but does not match what was requested. Check it in Azure DevOps.`)
  if (!input.comment?.trim()) return { task }
  try { await addComment(config, pat, task.id, input.comment.trim(), transport); return { task } }
  catch (failure) { return { task, commentError: failure instanceof Error ? failure.message : 'the comment was not added' } }
}

// NAV-39: the work email of the PAT's owner, read from work items rather than from an identity service (the
// connectionData lookup did not work in this setup, CON-41). WIQL's @Me is the token's owner: the most recent item
// assigned to them, else created by them, else changed by them, gives their identity as Azure DevOps stores it
// ("Name <email>" / uniqueName). Read-only (query + items); null when the person has no work item yet.
export async function detectWorkEmail(config: AzureConfig, pat: string, transport: AzureTransport = requestAzure): Promise<{ email: string; name: string; via: 'Assigned To' | 'Created By' | 'Changed By' } | null> {
  if (!pat.trim()) throw new Error('Enter your Azure DevOps token (PAT) first.')
  const fields = [['System.AssignedTo', 'Assigned To'], ['System.CreatedBy', 'Created By'], ['System.ChangedBy', 'Changed By']] as const
  for (const [field, via] of fields) {
    const page = await transport({ ...config, pat, operation: 'query', query: `SELECT [System.Id] FROM WorkItems WHERE [${field}] = @Me ORDER BY [System.ChangedDate] DESC` }) as { workItems?: { id: number }[] }
    const ids = [...new Set((page.workItems ?? []).map((entry) => entry.id).filter((id) => Number.isSafeInteger(id) && id > 0))].slice(0, 10)
    if (!ids.length) continue
    const read = await transport({ ...config, pat, operation: 'items', ids }) as { value?: RawItem[] }
    for (const id of ids) {
      const value = read.value?.find((item) => item.id === id)?.fields[field]
      const identity = typeof value === 'string' ? { uniqueName: /<([^>]+)>/.exec(value)?.[1] ?? value, displayName: value.replace(/\s*<[^>]*>\s*$/, '') } : value && typeof value === 'object' ? value as { uniqueName?: unknown; mailAddress?: unknown; displayName?: unknown } : null
      const candidates = [identity?.uniqueName, 'mailAddress' in (identity ?? {}) ? (identity as { mailAddress?: unknown }).mailAddress : undefined, typeof identity?.displayName === 'string' ? /<([^>]+)>/.exec(identity.displayName)?.[1] : undefined]
      const email = candidates.filter((candidate): candidate is string => typeof candidate === 'string').map((candidate) => candidate.trim().toLowerCase()).find((candidate) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidate))
      if (email) return { email, name: typeof identity?.displayName === 'string' ? identity.displayName.replace(/\s*<[^>]*>\s*$/, '').trim() : '', via }
    }
  }
  return null
}

// BKL-60: where
// a new Time Writing story or month Task goes — the Sprint whose dates hold today (UTC, NAV-51) under its PI, the first of
// todaysIterationPairs as Sprint check's Move finds it; it is not moved later. Between Sprints the last ended Sprint, with
// a note saying so (NAV-59). Without either (iterations unreadable, no dated Sprint has ended) the project root, with a
// note saying so; the creation never fails for it.
export type TimeWritingPlace = { path: string; note?: string }
export function timeWritingPlaceOf(iterations: AzureIteration[], project: string, date = new Date()): TimeWritingPlace {
  const pair = todaysIterationPairs(iterations, date)[0]
  if (pair?.between) return { path: pair.sprint.path, note: `Today is between Sprints: the new Time Writing item is in ${pair.pi.name} › ${pair.sprint.name}, the last Sprint that ended (${dayText(pair.sprint.attributes!.finishDate!.slice(0, 10))}).` }
  return pair ? { path: pair.sprint.path } : { path: project, note: 'No current Sprint was found in the team’s iterations: the new Time Writing item is at the project root.' }
}
// NAV-59 (product owner, 14 Dec 2026): the Sprint check moves, Move Time Writing items and the bulk / Record Feature
// pop-ups read the iterations again right before their job writes; '' when the Sprint chosen is still today's or a
// future one, else why nothing is written, naming the Sprint now in use.
export async function sprintRecheck(config: AzureConfig, pat: string, sprintPath: string, transport: AzureTransport = requestAzure, date = new Date()): Promise<string> {
  const { ok, now } = writableSprint(await readAzureIterations(config, pat, transport), sprintPath, undefined, date)
  return ok ? '' : `Nothing was written: ${sprintPath} is no longer today’s or a future Sprint (${now ? `the Sprint now in use is ${now.pi.name} › ${now.sprint.name}${betweenSuffix(now)}` : 'no Sprint is in use now'}). Open it again and review it.`
}
// A Sprint found is kept for 10 minutes per connection and day (a month Task per month reads the iterations once), the
// last ended Sprint with its note (NAV-59); the project root is not kept.
const placeCache = new WeakMap<AzureTransport, Map<string, TimeWritingPlace & { at: number }>>()
export async function timeWritingPlace(config: AzureConfig, pat: string, transport: AzureTransport = requestAzure, date = new Date()): Promise<TimeWritingPlace> {
  const key = `${config.organization}/${config.project}/${utcToday(date)}`.toLowerCase()
  const cached = placeCache.get(transport)?.get(key)
  if (cached && Date.now() - cached.at < 10 * 60_000) return { path: cached.path, ...(cached.note ? { note: cached.note } : {}) }
  try {
    const place = timeWritingPlaceOf(await readAzureIterations(config, pat, transport), config.project, date)
    if (place.path !== config.project) { const entries = placeCache.get(transport) ?? new Map(); entries.set(key, { ...place, at: Date.now() }); placeCache.set(transport, entries) }
    return place
  } catch (failure) {
    return { path: config.project, note: `The team’s iterations could not be read (${failure instanceof Error ? failure.message.replace(/\.$/, '') : 'unknown error'}): the new Time Writing item is at the project root.` }
  }
}

// Month Time Writing task for one person on one Feature: "<Feature> - Time Writing" story (created if missing) and
// "<Month YYYY> | <Feature>" Task assigned to that person. Children are re-read from Azure first, so an existing task
// for the same person is reused rather than duplicated; another person's task with the same title is left alone.
// storyAssigned: an existing Time Writing story with no Assigned To was given the person (BKL-35).
// iterationNote (BKL-60): set when something was created at the project root because no current Sprint was found.
export type MonthTaskResult = { status: 'exists' | 'created'; task: AzureWorkItem; story: AzureWorkItem; storyCreated: boolean; storyAssigned?: boolean; iterationNote?: string }
// adhoc: the month's planning has locked, so a newly created Task is tagged 'ad-hoc' (an existing one is left as it is).
// BKL-28: the one Time Writing Task rule of every page — "<Month> | <Feature>" under "<Feature> - Time Writing" (the
// person's own story first), assigned to the person, in the Feature's Area Path and the current PI + Sprint (BKL-60;
// the project root when none is found); any month Task of theirs is reused. defaultHours: the Original Estimate of a newly
// created Task (the hours typed, else the Epic setup's default); completedWork: its typed Completed Work. An existing
// Task is returned as it is (status 'exists'): the caller writes typed hours to it through the writer, which checks the locks.
// MON-25 (Changed 12 Dec 2026): the planning lock is asked here, at the moment of the write (rules): a Task created for a
// month whose planning has locked is tagged ad-hoc. MON-26 (12 Dec 2026, product owner): that new ad-hoc Task gets its
// Original Estimate (and typed Completed Work, when the month's actuals are open) in the create request itself — one
// write, read back and verified (newMonthTask); after it is created its Original Estimate is locked like every Task's.
export async function ensureMonthTask(config: AzureConfig, pat: string, featureId: number, assignee: string, monthLabel = utcMonthLabel(), transport: AzureTransport = requestAzure, adhoc = false, defaultHours?: number, rules: EditLockRules = appLockRules, completedWork?: number): Promise<MonthTaskResult> {
  if (!pat.trim()) throw new Error('Enter a Work Items (Read & Write) PAT.')
  const email = assignee.trim().toLowerCase()
  if (!isAssignee(email)) throw new Error('Choose who the month Task is assigned to (an email), or set your Azure DevOps email (Feature creator email on the Time Writing connection).')
  const source = await transport({ ...config, pat, operation: 'items', ids: [featureId] }) as { value?: RawItem[] }
  const raw = source.value?.find((item) => item.id === featureId)
  if (!raw || raw.fields['System.WorkItemType'] !== 'Feature') throw new Error(`#${featureId} is not an accessible Feature.`)
  const feature = mapAzureWorkItem(raw, config)
  const storyTitle = `${feature.title.trim()} - Time Writing`, taskTitle = `${monthLabel} | ${feature.title.trim()}`
  if (taskTitle.length > 255 || storyTitle.length > 255) throw new Error(`#${feature.id}: the Feature title is too long for an automatic child title.`)
  // Every story under the Feature and its Tasks are re-read now, so a month Task of mine with any title or delimiter,
  // under any story, is found and reused rather than duplicated.
  const children = await directChildren(config, pat, feature.id, transport)
  const stories = []
  for (const story of children.filter((item) => item.workItemType === 'User Story' && item.state.toLowerCase() !== 'removed')) stories.push({ story, tasks: await directChildren(config, pat, story.id, transport) })
  const plan = planMonthStory(stories, children.filter((item) => item.workItemType === 'Task'), timeWritingMonth(monthLabel) ?? '', storyTitle, (item) => item.assignedToEmail === email)
  if (plan.status === 'exists') return { status: 'exists', task: plan.task, story: plan.story ?? feature, storyCreated: false }
  if (plan.status === 'conflict') throw new Error(`#${feature.id} has ${plan.stories.length} possible Time Writing stories (${plan.stories.map((item) => `#${item.id}`).join(', ')}). Add your month Task under the right one in Azure DevOps.`)
  let story: AzureWorkItem, storyCreated = false, storyAssigned = false
  const place = await timeWritingPlace(config, pat, transport)
  if (plan.status === 'use') {
    story = plan.story
    // BKL-35: the story holding the person's Task is assigned to them too — a new one is created so; an existing one with
    // no Assigned To is given the person. Another person's story is never reassigned (ATM-23).
    if (!story.assignedToEmail) { story = await assignStory(config, pat, story.id, email, transport); storyAssigned = true }
  } else { story = await createChildItem(config, pat, feature, 'User Story', storyTitle, place.path, email, transport); storyCreated = true }
  const task = await newMonthTask(config, pat, story, taskTitle, place.path, email, transport, adhoc || planLockedFor(monthLabel, rules), { originalEstimate: defaultHours, completedWork }, monthLabel, rules)
  return { status: 'created', task, story, storyCreated, storyAssigned, ...(place.note ? { iterationNote: place.note } : {}) }
}

// BKL-36: a Feature renamed after its Time Writing story and month Tasks were made leaves them with
// the old name. A Time Writing story "<Old><separator>Time Writing" — any separator a person types (" - ", " | ", " _ ",
// "-", " – ", …), any casing of "Time Writing" (the glossary: space, _ or - between the words) — becomes
// "<New><the same separator><the same Time Writing>", and its month Tasks "<Month YYYY> | <Old>" become
// "<Month YYYY> | <New>" — everyone's. Only when <Old> is proven to be the Feature's former name: its live month Tasks
// are all "<Month YYYY> | <Old>" (at least one; Tasks already on the new name may be among them), or <Old> is one of
// the Feature's earlier titles in its Azure DevOps history. Anything else is left alone: stories titled after something
// else (leave kinds such as "Ana Costa | PTO", holidays, people's own titles), Tasks with another name after the month,
// removed items, titles too long for Azure DevOps and Tasks directly under the Feature.
const monthTaskTitle = /^([A-Z][a-z]+ \d{4}) \| (.+)$/
const storyTitleParts = /^(.*?\S)(\s*[-–—|_:/·]+\s*|\s+)(time[\s_-]*writ(?:ing|ting))$/i
const sameName = (a: string, b: string) => a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase()
// The parts of a Time Writing story title: the name before the separator, the separator and "Time Writing" as typed.
export function timeWritingStoryParts(title: string) {
  const match = storyTitleParts.exec(title.trim())
  return match ? { name: match[1].trim(), separator: match[2], suffix: match[3] } : null
}
// The Feature's earlier titles from its updates (System.Title old and new values), the current title left out.
export function formerTitlesFromUpdates(updates: readonly { fields?: Record<string, { oldValue?: unknown; newValue?: unknown }> }[], current: string) {
  const titles = new Set<string>()
  for (const update of updates) {
    const title = update.fields?.['System.Title']
    for (const value of [title?.oldValue, title?.newValue]) if (typeof value === 'string' && value.trim() && !sameName(value, current)) titles.add(value.trim())
  }
  return [...titles]
}
export type TitleStory = { story: Pick<AzureWorkItem, 'id' | 'title' | 'state'>; tasks: Pick<AzureWorkItem, 'id' | 'title' | 'state' | 'workItemType'>[] }
// proven: the rules above prove the old name (renamed automatically, ticked in the Backlog health preview); a story
// whose old name is not proven is listed unticked for a person to decide (CON-144), never renamed by itself.
export type TimeWritingRename = { id: number; type: 'User Story' | 'Task'; storyId: number; from: string; title: string; proven: boolean; why: string }
const live = (item: { state: string }) => item.state.trim().toLowerCase() !== 'removed'
type MonthEntry = { task: TitleStory['tasks'][number]; month: string; name: string }
function monthsOf(tasks: TitleStory['tasks']): MonthEntry[] {
  const found: MonthEntry[] = []
  for (const task of tasks) {
    if (!live(task) || task.workItemType !== 'Task') continue
    const match = monthTaskTitle.exec(task.title.trim())
    if (match && timeWritingMonth(match[1])) found.push({ task, month: match[1], name: match[2] })
  }
  return found
}
export function timeWritingTitlePlan(featureTitle: string, stories: TitleStory[], formerTitles: readonly string[] = []): TimeWritingRename[] {
  const name = featureTitle.trim()
  const renames: TimeWritingRename[] = []
  if (!name) return renames
  const former = (old: string) => formerTitles.some((title) => sameName(title, old))
  const taskTitle = (entry: MonthEntry) => `${entry.month} | ${name}`
  for (const { story, tasks } of stories) {
    const parts = live(story) ? timeWritingStoryParts(story.title) : null
    if (!parts) continue
    const months = monthsOf(tasks)
    const taskRename = (entry: MonthEntry, proven: boolean, why: string): TimeWritingRename => ({ id: entry.task.id, type: 'Task', storyId: story.id, from: entry.task.title, title: taskTitle(entry), proven, why })
    if (sameName(parts.name, name)) {
      // The story already has the Feature's name: only its month Tasks named after an earlier title of the Feature.
      for (const entry of months) if (!sameName(entry.name, name) && former(entry.name) && taskTitle(entry).length <= 255) renames.push(taskRename(entry, true, 'Named after an earlier title of the Feature'))
      continue
    }
    const old = parts.name
    if (months.some((entry) => !sameName(entry.name, old) && !sameName(entry.name, name))) continue
    const newTitle = `${name}${parts.separator}${parts.suffix}`
    if (newTitle.length > 255 || months.some((entry) => taskTitle(entry).length > 255)) continue
    const byTasks = months.some((entry) => sameName(entry.name, old))
    const proven = byTasks || former(old)
    const why = former(old) ? 'Named after an earlier title of the Feature' : byTasks ? 'Its month Tasks carry the same old name' : `“${old}” is not an earlier title of the Feature: rename only if it is`
    renames.push({ id: story.id, type: 'User Story', storyId: story.id, from: story.title, title: newTitle, proven, why })
    for (const entry of months) if (sameName(entry.name, old)) renames.push(taskRename(entry, proven, why))
  }
  return renames
}
// What the rules prove (the automatic rename of BKL-36 and BKL-54).
export function staleTimeWritingTitles(featureTitle: string, stories: TitleStory[], formerTitles: readonly string[] = []) {
  return timeWritingTitlePlan(featureTitle, stories, formerTitles).filter((entry) => entry.proven)
}
// Whether the history of the Feature's title is needed: a Time Writing story or a month Task under one carries another
// name that the stories' own Tasks do not prove. Without a read, from the data at hand — it also picks the Features
// worth checking at all (BKL-54, CON-144).
export function timeWritingTitlesSuspect(featureTitle: string, stories: TitleStory[], provenOnly = false) {
  const proven = new Set(staleTimeWritingTitles(featureTitle, stories).map((entry) => entry.id))
  return stories.some(({ story, tasks }) => {
    const parts = live(story) ? timeWritingStoryParts(story.title) : null
    if (!parts) return false
    if (!sameName(parts.name, featureTitle)) return !(provenOnly && proven.has(story.id))
    return monthsOf(tasks).some((entry) => !sameName(entry.name, featureTitle) && !(provenOnly && proven.has(entry.task.id)))
  })
}

// The Feature's earlier titles, read from its Azure DevOps updates (one read: the first 200 updates).
export async function readFormerTitles(config: AzureConfig, pat: string, featureId: number, current: string, transport: AzureTransport = requestAzure) {
  const page = await transport({ ...config, pat, operation: 'updates', workItemId: featureId }) as { value?: { fields?: Record<string, { oldValue?: unknown; newValue?: unknown }> }[] }
  return formerTitlesFromUpdates(Array.isArray(page?.value) ? page.value : [], current)
}

// BKL-36: checks a Feature's Time Writing stories and month Tasks against its title now (re-read from Azure DevOps) and
// renames the proven stale ones, each at the revision just read. The Feature's title history is read only when a name
// is left that the stories' own Tasks do not prove. Returns what was renamed; stops at the first failure.
export async function syncTimeWritingTitles(config: AzureConfig, pat: string, featureId: number, transport: AzureTransport = requestAzure) {
  const source = await transport({ ...config, pat, operation: 'items', ids: [featureId] }) as { value?: RawItem[] }
  const raw = source.value?.find((item) => item.id === featureId)
  if (!raw || raw.fields['System.WorkItemType'] !== 'Feature') return []
  const feature = mapAzureWorkItem(raw, config)
  const children = await directChildren(config, pat, feature.id, transport)
  const stories: TitleStory[] = []
  for (const story of children.filter((item) => item.workItemType === 'User Story' && live(item) && timeWritingStoryParts(item.title))) stories.push({ story, tasks: await directChildren(config, pat, story.id, transport) })
  const former = timeWritingTitlesSuspect(feature.title, stories, true) ? await readFormerTitles(config, pat, feature.id, feature.title, transport) : []
  const renamed: AzureWorkItem[] = []
  for (const rename of staleTimeWritingTitles(feature.title, stories, former)) renamed.push(await renameAtCurrentRevision(config, pat, rename.id, rename.from, rename.title, transport))
  return renamed
}

// A title change by the app itself, at the work item's current revision, only while the item still has the title the
// change was planned from and is not removed (otherwise nothing is sent).
export async function renameAtCurrentRevision(config: AzureConfig, pat: string, workItemId: number, from: string, title: string, transport: AzureTransport = requestAzure) {
  const read = await transport({ ...config, pat, operation: 'items', ids: [workItemId] }) as { value?: RawItem[] }
  const raw = read.value?.find((item) => item.id === workItemId)
  if (!raw || typeof raw.rev !== 'number') throw new Error(`#${workItemId} could not be read to update it.`)
  if (String(raw.fields['System.Title'] ?? '').trim() !== from.trim()) throw new Error(`#${workItemId} was renamed meanwhile; not changed.`)
  if (!live({ state: String(raw.fields['System.State'] ?? '') })) throw new Error(`#${workItemId} is removed; not changed.`)
  return editWorkItem(config, pat, workItemId, raw.rev, { title }, { planningLocked: () => false, actualsLocked: () => false }, transport)
}

// A change by the app itself (not a person's edit form), at the work item's current revision.
async function editAtCurrentRevision(config: AzureConfig, pat: string, workItemId: number, change: WorkItemEdit, transport: AzureTransport) {
  const read = await transport({ ...config, pat, operation: 'items', ids: [workItemId] }) as { value?: RawItem[] }
  const rev = read.value?.find((item) => item.id === workItemId)?.rev
  if (typeof rev !== 'number') throw new Error(`#${workItemId} could not be read to update it.`)
  return editWorkItem(config, pat, workItemId, rev, change, { planningLocked: () => false, actualsLocked: () => false }, transport)
}

// Assigned To of an unassigned Time Writing story, at its current revision (a change in between is refused).
function assignStory(config: AzureConfig, pat: string, storyId: number, email: string, transport: AzureTransport) {
  return editAtCurrentRevision(config, pat, storyId, { assignedTo: email }, transport)
}

// BKL-32: the month Tasks of a new Feature after its first month, one per month up to the Target date, each by the one
// rule of every page (ensureMonthTask: reused when it exists) with the hours typed for that month, else the Epic setup's
// default; Completed Work only where typed. Stops at the first failure with what was made so far.
export interface MonthHours { month: string; originalEstimate?: number; completedWork?: number; adhoc?: boolean }
// MON-25: the month label's planning lock now ("October 2026").
const planLockedFor = (monthLabel: string, rules: EditLockRules) => { const month = timeWritingMonth(monthLabel); return Boolean(month && rules.planningLocked(month)) }
// MON-25: hours typed for a month Task not made yet, by the one month-lock check (a new Task holds no hours). '' when allowed.
// MON-26 (Changed 12 Dec 2026, product owner): an Original Estimate typed for a month whose planning has locked is no
// longer refused — that month's new Task is tagged ad-hoc and created with it; Completed Work typed for a month whose
// actuals have locked still is. A month Task that already exists keeps its Original Estimate locked: the writer
// (updateAzureTimeWritingEffort) refuses the change when the hours are then written to it.
export function typedHoursProblem(monthLabel: string, hours: { originalEstimate?: number; completedWork?: number }, rules: EditLockRules = appLockRules) {
  const month = timeWritingMonth(monthLabel)
  if (!month) return ''
  return monthHoursLock({ tags: '' }, month, { completedWork: hours.completedWork }, { planningLocked: () => false, actualsLocked: rules.actualsLocked }).problem
}
// BKL-56: storyId — on a Feature that tracks hours per User Story, each month's Task goes under that User Story
// (ensureStoryMonthTask: "<Month> | <Story>", the person's Task of the month under the story reused).
// MON-25 (Changed 12 Dec 2026): Completed Work typed for a month whose actuals have locked is refused before that month's
// Task is made, with the Edit form's reason (monthHoursLock). MON-26: a new Task of a planning-locked month is tagged
// ad-hoc and created with the typed Original Estimate, else the setup's default; an existing Task takes typed hours
// through the writer (a changed Original Estimate in a planning-locked month is refused there).
export async function addMonthTasks(config: AzureConfig, pat: string, featureId: number, assignee: string, months: MonthHours[], defaultHours?: number, transport: AzureTransport = requestAzure, progress?: (text: string) => void, storyId?: number, rules: EditLockRules = appLockRules) {
  const items: AzureWorkItem[] = []
  try {
    for (const entry of months) {
      progress?.(`Adding the ${entry.month} Task…`)
      const typed = typedHoursProblem(entry.month, { originalEstimate: entry.originalEstimate, completedWork: entry.completedWork }, rules)
      if (typed) throw new Error(`${entry.month}: ${typed}`)
      const result = storyId != null
        ? await ensureStoryMonthTask(config, pat, storyId, assignee, entry.month, transport, entry.adhoc === true, entry.originalEstimate ?? defaultHours, rules, entry.completedWork)
        : await ensureMonthTask(config, pat, featureId, assignee, entry.month, transport, entry.adhoc === true, entry.originalEstimate ?? defaultHours, rules, entry.completedWork)
      let task = result.task
      // An existing Task keeps its hours unless new ones were typed (written by the writer, which checks the locks); a
      // new one was created with its hours (MON-26).
      if (result.status === 'exists' && (entry.originalEstimate != null || entry.completedWork != null)) task = await updateAzureTimeWritingEffort(config, pat, task.id, entry.originalEstimate, entry.completedWork, false, transport, rules)
      if (result.storyCreated || result.storyAssigned) items.push(result.story)
      items.push(task)
    }
    return items
  } catch (failure) {
    // A Task created whose hours then failed (before the planning lock) is among what was made.
    throw new HierarchyCreationError(failure instanceof Error ? failure.message : 'A month Task could not be added.', failure instanceof HierarchyCreationError ? mergeAzureWorkItems(items, failure.createdItems) : items)
  }
}

// This month's Task for the person under one given User Story (ATM-26): a leave story ("PTO", "Sick Leave") of a
// person's own leave Feature, or a story chosen on its row. The story's children are re-read now: a month Task of theirs
// for the month (any title or delimiter) is reused, else "<Month> | <story title>" is created and assigned to them.
export async function ensureStoryMonthTask(config: AzureConfig, pat: string, storyId: number, assignee: string, monthLabel = utcMonthLabel(), transport: AzureTransport = requestAzure, adhoc = false, defaultHours?: number, rules: EditLockRules = appLockRules, completedWork?: number): Promise<MonthTaskResult> {
  if (!pat.trim()) throw new Error('Enter a Work Items (Read & Write) PAT.')
  const email = assignee.trim().toLowerCase()
  if (!isAssignee(email)) throw new Error('Choose who the month Task is assigned to (an email), or set your work email (Admin → Streams → Your work email).')
  const source = await transport({ ...config, pat, operation: 'items', ids: [storyId] }) as { value?: RawItem[] }
  const raw = source.value?.find((item) => item.id === storyId)
  if (!raw || raw.fields['System.WorkItemType'] !== 'User Story') throw new Error(`#${storyId} is not an accessible User Story.`)
  const story = mapAzureWorkItem(raw, config)
  const taskTitle = `${monthLabel} | ${story.title.trim()}`
  if (taskTitle.length > 255) throw new Error(`#${story.id}: the story title is too long for an automatic Task title.`)
  const month = timeWritingMonth(monthLabel) ?? ''
  const existing = (await directChildren(config, pat, story.id, transport)).find((item) => item.workItemType === 'Task' && item.state.toLowerCase() !== 'removed' && item.assignedToEmail === email && timeWritingMonth(item.title) === month)
  if (existing) return { status: 'exists', task: existing, story, storyCreated: false }
  const place = await timeWritingPlace(config, pat, transport)
  // MON-25, MON-26: as ensureMonthTask — tagged ad-hoc once planning has locked, created with its hours.
  const task = await newMonthTask(config, pat, story, taskTitle, place.path, email, transport, adhoc || planLockedFor(monthLabel, rules), { originalEstimate: defaultHours, completedWork }, monthLabel, rules)
  return { status: 'created', task, story, storyCreated: false, ...(place.note ? { iterationNote: place.note } : {}) }
}

// A person's leave or training story of one type under their own Feature of the absence Epic (ATM-27): the Feature's
// stories are re-read now; a story of theirs of that type (typeOf) is used, else "<Name> | <Type> | Time Writing" is
// created and assigned to them; then that month's Task goes under it, never duplicated.
// hours (MON-26): the typed Planned (Original Estimate) and Actual (Completed Work) of the new Task, written when it is created.
export async function ensureAbsenceStoryMonthTask(config: AzureConfig, pat: string, featureId: number, kind: string, storyTitle: string, typeOf: (story: AzureWorkItem) => string | undefined, assignee: string, monthLabel = utcMonthLabel(), transport: AzureTransport = requestAzure, adhoc = false, rules: EditLockRules = appLockRules, hours: { originalEstimate?: number; completedWork?: number } = {}): Promise<MonthTaskResult> {
  if (!pat.trim()) throw new Error('Enter a Work Items (Read & Write) PAT.')
  const email = assignee.trim().toLowerCase()
  if (!isAssignee(email)) throw new Error('Choose who the month Task is assigned to (an email), or set your work email (Admin → Streams → Your work email).')
  if (!storyTitle.trim() || storyTitle.length > 200) throw new Error(`#${featureId}: the story title is empty or too long.`)
  const source = await transport({ ...config, pat, operation: 'items', ids: [featureId] }) as { value?: RawItem[] }
  const raw = source.value?.find((item) => item.id === featureId)
  if (!raw || raw.fields['System.WorkItemType'] !== 'Feature') throw new Error(`#${featureId} is not an accessible Feature.`)
  const feature = mapAzureWorkItem(raw, config)
  const own = (await directChildren(config, pat, feature.id, transport)).filter((item) => item.workItemType === 'User Story' && item.state.toLowerCase() !== 'removed' && item.assignedToEmail === email && typeOf(item) === kind)
  if (own.length) return ensureStoryMonthTask(config, pat, own[0].id, assignee, monthLabel, transport, adhoc, hours.originalEstimate, rules, hours.completedWork)
  // Checked before anything is created (a new story must not be left without its Task).
  const refused = newTaskHoursProblem(monthLabel, hours, rules)
  if (refused) throw new Error(refused)
  const place = await timeWritingPlace(config, pat, transport)
  const story = await createChildItem(config, pat, feature, 'User Story', storyTitle.trim(), place.path, email, transport)
  const task = await newMonthTask(config, pat, story, `${monthLabel} | ${storyTitle.trim()}`, place.path, email, transport, adhoc || planLockedFor(monthLabel, rules), hours, monthLabel, rules)
  return { status: 'created', task, story, storyCreated: true, ...(place.note ? { iterationNote: place.note } : {}) }
}

// MON-26: the Completed Work typed for a new month Task, refused when the month's actuals have locked (the Edit form's
// reason); its Original Estimate is never refused — a new Task holds none, and one created after the planning lock is
// tagged ad-hoc. '' when allowed.
function newTaskHoursProblem(monthLabel: string, hours: { completedWork?: number }, rules: EditLockRules) {
  const month = timeWritingMonth(monthLabel)
  return month && hours.completedWork != null && rules.actualsLocked(month) ? actualsLockedMessage : ''
}
// BKL-28, MON-25, MON-26: a new month Time Writing Task with its hours. After the planning lock (adhoc) it is tagged
// ad-hoc and its Original Estimate and Completed Work go in the create request itself (one write, read back and
// verified): the writer refuses any later change of its Original Estimate (monthHoursLock, the ad-hoc tag). Before the
// lock it is created and its hours are then written by the writer, as before.
async function newMonthTask(config: AzureConfig, pat: string, story: AzureWorkItem, title: string, iterationPath: string, email: string, transport: AzureTransport, adhoc: boolean, hours: { originalEstimate?: number; completedWork?: number }, monthLabel: string, rules: EditLockRules) {
  const refused = newTaskHoursProblem(monthLabel, hours, rules)
  if (refused) throw new Error(refused)
  if (adhoc) return createChildItem(config, pat, story, 'Task', title, iterationPath, email, transport, true, hours)
  const task = await createChildItem(config, pat, story, 'Task', title, iterationPath, email, transport)
  if (hours.originalEstimate == null && hours.completedWork == null) return task
  // ACT-43: the Task exists even when its hours then fail — the error carries it, so a page can keep the typed hours on its row.
  try { return await updateAzureTimeWritingEffort(config, pat, task.id, hours.originalEstimate, hours.completedWork, false, transport, rules) }
  catch (failure) { throw new HierarchyCreationError(failure instanceof Error ? failure.message : 'The hours could not be saved.', [task]) }
}

// hours (MON-26, Tasks only): Original Estimate and Completed Work written in the create request and verified on the read-back.
async function createChildItem(config: AzureConfig, pat: string, parent: AzureWorkItem, type: 'User Story' | 'Task', title: string, iterationPath: string, assignedTo: string, transport: AzureTransport, adhoc = false, hours: { originalEstimate?: number; completedWork?: number } = {}) {
  if (!isAssignee(assignedTo)) throw new Error(`Choose who the ${type} is assigned to (an email). Nothing was created.`)
  const task = type === 'Task'
  if ((hours.originalEstimate != null && !validHours(hours.originalEstimate)) || (hours.completedWork != null && !validHours(hours.completedWork))) throw new Error('Original Estimate and Completed Work must be numbers from 0 to 1,000,000 hours. Nothing was created.')
  const request: AzureRequest = { ...config, pat, operation: 'create-child', workItemType: type, feature: { parentId: parent.id, title, description: '', acceptanceCriteria: '', areaPath: parent.areaPath, iterationPath, assignedTo: assignedTo.trim(), ...(task && adhoc ? { adhoc: true } : {}), ...(task && hours.originalEstimate != null ? { taskOriginalEstimate: hours.originalEstimate } : {}), ...(task && hours.completedWork != null ? { taskCompletedWork: hours.completedWork } : {}) } }
  await transport({ ...request, validateOnly: true })
  const response = await transport({ ...request, validateOnly: false }) as RawItem
  if (!Number.isSafeInteger(response.id) || response.id < 1) throw new Error(`${type} creation under #${parent.id} could not be confirmed. Check it in Azure DevOps before retrying.`)
  const read = await transport({ ...config, pat, operation: 'items', ids: [response.id] }) as { value?: RawItem[] }
  const raw = read.value?.find((item) => item.id === response.id)
  if (!raw) throw new Error(`${type} #${response.id} was created but could not be read back.`)
  const item = mapAzureWorkItem(raw, config)
  if (item.parentId !== parent.id || item.workItemType !== type || item.title.trim() !== title || (task && adhoc && !hasAdhocTag(item.tags)) || (task && hours.originalEstimate != null && item.originalEstimate !== hours.originalEstimate) || (task && hours.completedWork != null && item.completedWork !== hours.completedWork)) throw new Error(`${type} #${response.id} was created but does not match what was requested (title, parent, ad-hoc tag or hours). Check it in Azure DevOps before retrying.`)
  return item
}

// The children are assigned to `assignee`, else to whoever the Feature is assigned to; never left blank.
// hours: the month Task's typed Original Estimate and Completed Work, given to a newly created Task (MON-26: in its create
// request after the planning lock); an existing month Task takes them through the writer.
export async function completeReleaseHierarchy(config: AzureConfig, pat: string, featureId: number, kind: 'PU' | 'Release', milestones?: string[], monthLabel = utcMonthLabel(), transport: AzureTransport = requestAzure, storyIterationPath?: string, assignee?: string, reviewStory = true, adhoc = false, hours: { originalEstimate?: number; completedWork?: number } = {}) {
  const items: AzureWorkItem[] = []
  try {
    if (!pat.trim()) throw new Error('Enter a Work Items (Read & Write) PAT.')
    const source = await transport({ ...config, pat, operation: 'items', ids: [featureId] }) as { value: RawItem[] }
    const raw = source.value?.find((item) => item.id === featureId)
    if (!raw || raw.fields['System.WorkItemType'] !== 'Feature') throw new Error('The selected item is not an accessible Feature.')
    const feature = mapAzureWorkItem(raw, config)
    items.push(feature)
    const owner = assignee?.trim() || feature.assignedToEmail || ''
    if (!isAssignee(owner)) throw new Error('Choose who the User Stories and Task are assigned to (an email); the Feature has no assignee with an email.')
    const titles = releaseHierarchyTitles(feature.title, kind, monthLabel)
    const selected = milestones ?? titles.reviews.map((review) => review.milestone)
    if (selected.some((milestone) => !titles.reviews.some((review) => review.milestone === milestone))) throw new Error('Unsupported milestone selection for this release classification.')
    const children = await directChildren(config, pat, feature.id, transport)
    for (const review of titles.reviews.filter((review) => selected.includes(review.milestone))) items.push(await ensureChild(config, pat, feature, 'User Story', review.title, children, owner, transport, storyIterationPath || feature.iterationPath))
    // The built-in "Review of Deliverables - <Feature>" story (optional, ticked by default): in the Sprint chosen (else the Feature's iteration); an existing one is reused wherever it sits.
    if (reviewStory) items.push(await ensureChild(config, pat, feature, 'User Story', titles.review, children, owner, transport, storyIterationPath || feature.iterationPath, undefined, undefined, { anyPlace: true }))
    // BKL-28: the Time Writing story and the month Task by the one rule of every page.
    const month = await ensureMonthTask(config, pat, feature.id, owner, monthLabel, transport, adhoc, hours.originalEstimate, appLockRules, hours.completedWork)
    const task = month.status === 'exists' && (hours.originalEstimate != null || hours.completedWork != null) ? await updateAzureTimeWritingEffort(config, pat, month.task.id, hours.originalEstimate, hours.completedWork, false, transport) : month.task
    items.push(month.story, task)
    return { feature, items, ...(month.iterationNote ? { iterationNote: month.iterationNote } : {}) }
  } catch (failure) {
    throw new HierarchyCreationError(failure instanceof Error ? failure.message : 'Unable to complete the release hierarchy.', items)
  }
}

export async function createAzureReleaseHierarchy(config: AzureConfig, pat: string, input: FeatureInput, kind: 'PU' | 'Release', milestones?: string[], monthLabel = utcMonthLabel(), transport: AzureTransport = requestAzure, reviewStory = true, adhoc = false) {
  const titles = releaseHierarchyTitles(input.title.trim(), kind, monthLabel)
  if ([...titles.reviews.map((review) => review.title), titles.review, titles.timeWriting, titles.task].some((title) => title.length > 255)) throw new Error('An automatic child title exceeds 255 characters. Shorten the Feature title.')
  if (milestones?.some((milestone) => !titles.reviews.some((review) => review.milestone === milestone))) throw new Error('Unsupported milestone selection for this release classification.')
  // MON-25: Completed Work typed for an actuals-locked month is refused before anything is created; MON-26: an Original
  // Estimate for a planning-locked month is not — the new Task is tagged ad-hoc and created with it.
  const locked = typedHoursProblem(monthLabel, { originalEstimate: input.taskOriginalEstimate, completedWork: input.taskCompletedWork }, appLockRules)
  if (locked) throw new Error(locked)
  const feature = await createAzureFeature(config, pat, input, transport)
  try {
    // Initial effort is deliberately saved on the month-named Task, not the User Story.
    return await completeReleaseHierarchy(config, pat, feature.id, kind, milestones, monthLabel, transport, input.storyIterationPath, input.assignedTo, reviewStory, adhoc, { originalEstimate: input.taskOriginalEstimate, completedWork: input.taskCompletedWork })
  }
  catch (failure) {
    const partial = failure instanceof HierarchyCreationError ? failure.createdItems : []
    const items = mergeAzureWorkItems([feature], partial)
    throw new HierarchyCreationError(`Feature #${feature.id} exists. ${failure instanceof Error ? failure.message : 'Child creation stopped.'} Use Complete children on that Feature after checking the source; do not recreate the Feature.`, items)
  }
}

// Area Path (BKL-26, BKL-28): User Stories, the Time Writing story and the Task take the Feature's.
// A Feature's children from the per-Epic setup: the selected optional User Stories, the Time Writing story (default
// "<Feature> - Time Writing"; its Iteration Path, when set, wins over the Sprint chosen in the dialog)
// and the month Task with the setup's defaults. Titles may carry placeholders ({feature}, {program}, {service},
// {version}, {month}). Existing children with the same title are reused, so it can also complete a Feature.
// EPS-10: a story's iterationPath — the Sprint of its milestone date — wins over the Sprint chosen.
export interface SetupChildren { stories: { title: string; description: string; iterationPath?: string }[]; reviewStory?: boolean; titleFields?: TitleField[]; fieldValues?: string[]; timeWritingStory?: { title: string; description: string; assignedTo: string; areaPath: string; iterationPath: string }; task: { title: string; description: string; originalEstimate?: number; assignedTo: string; areaPath: string; iterationPath: string } }
// monthTask (BKL-66): false on New Feature — the Time Writing story is made (or found) without a month Task; the months
// with hours get theirs afterwards (createFeatureWithMonthHours). Complete children and bulk keep the month's Task.
export async function completeFeatureFromSetup(config: AzureConfig, pat: string, featureId: number, setup: SetupChildren, monthLabel = utcMonthLabel(), transport: AzureTransport = requestAzure, storyIterationPath?: string, assignee?: string, adhoc = false, monthTask = true) {
  const items: AzureWorkItem[] = []
  try {
    if (!pat.trim()) throw new Error('Enter a Work Items (Read & Write) PAT.')
    const source = await transport({ ...config, pat, operation: 'items', ids: [featureId] }) as { value: RawItem[] }
    const raw = source.value?.find((item) => item.id === featureId)
    if (!raw || raw.fields['System.WorkItemType'] !== 'Feature') throw new Error('The selected item is not an accessible Feature.')
    const feature = mapAzureWorkItem(raw, config)
    items.push(feature)
    const owner = assignee?.trim() || feature.assignedToEmail || ''
    if (!isAssignee(owner)) throw new Error('Choose who the User Stories and Task are assigned to (an email); the Feature has no assignee with an email.')
    // The values typed in the form win; else a title of as many "|" parts as the setup's title fields fills them.
    const values = { ...titleValues(feature.title, monthLabel, setup.titleFields), ...(setup.titleFields?.length && setup.fieldValues?.length === setup.titleFields.length ? fieldPlaceholders(setup.titleFields, setup.fieldValues) : {}) }
    const shape = setup.titleFields?.length ? setup.titleFields.map((field) => field.label).join(' | ') : 'Program | Service | Release'
    const fill = (template: string, what: string) => {
      const missing = missingValues(template, values)
      if (missing.length) throw new Error(`${what} uses {${missing.join('}, {')}}, which this Feature title does not provide (use "${shape}"). Nothing more was created.`)
      const title = fillTitle(template, values)
      if (!title || title.length > 255) throw new Error(`${what} is empty or longer than 255 characters after filling in the placeholders.`)
      return title
    }
    const stories = setup.stories.map((story) => ({ ...story, title: fill(story.title, `User Story "${story.title}"`) }))
    const children = await directChildren(config, pat, feature.id, transport)
    for (const story of stories) items.push(await ensureChild(config, pat, feature, 'User Story', story.title, children, owner, transport, story.iterationPath || storyIterationPath || feature.iterationPath, undefined, undefined, { description: story.description }))
    // The built-in "Review of Deliverables - <Feature>" story (optional, ticked by default; reviewStory false skips it): in the Sprint chosen (else the Feature's iteration); an existing one is reused wherever it sits.
    const reviewTitle = reviewStoryTitle(feature.title)
    if (setup.reviewStory !== false && reviewTitle.length > 255) throw new Error('The Review of Deliverables title exceeds 255 characters. Shorten the Feature title.')
    if (setup.reviewStory !== false && !stories.some((story) => story.title === reviewTitle)) items.push(await ensureChild(config, pat, feature, 'User Story', reviewTitle, children, owner, transport, storyIterationPath || feature.iterationPath, undefined, undefined, { anyPlace: true }))
    // BKL-66: New Feature — the Time Writing story always, its month Tasks only for the months with hours (added after).
    if (!monthTask) {
      const timeWriting = await ensureTimeWritingStory(config, pat, feature.id, owner, transport)
      items.push(timeWriting.story)
      return { feature, items, ...(timeWriting.iterationNote ? { iterationNote: timeWriting.iterationNote } : {}) }
    }
    // BKL-28: the Time Writing story and the month Task by the one rule of every page; only the setup's default hours.
    const month = await ensureMonthTask(config, pat, feature.id, owner, monthLabel, transport, adhoc, setup.task.originalEstimate)
    items.push(month.story)
    const task = month.task
    items.push(task)
    return { feature, items, ...(month.iterationNote ? { iterationNote: month.iterationNote } : {}) }
  } catch (failure) {
    throw new HierarchyCreationError(failure instanceof Error ? failure.message : 'Unable to complete the Feature children.', items)
  }
}

export async function createFeatureFromSetup(config: AzureConfig, pat: string, input: FeatureInput, setup: SetupChildren, monthLabel = utcMonthLabel(), transport: AzureTransport = requestAzure, adhoc = false, monthTask = true) {
  const feature = await createAzureFeature(config, pat, input, transport)
  try { return await completeFeatureFromSetup(config, pat, feature.id, setup, monthLabel, transport, input.storyIterationPath, input.assignedTo, adhoc, monthTask) }
  catch (failure) {
    const partial = failure instanceof HierarchyCreationError ? failure.createdItems : []
    throw new HierarchyCreationError(`Feature #${feature.id} exists. ${failure instanceof Error ? failure.message : 'Child creation stopped.'} Use Complete children on that Feature after checking the source; do not recreate the Feature.`, mergeAzureWorkItems([feature], partial))
  }
}

// BKL-66: a month of the New Feature form gets its Time Writing Task only when it has hours — an Original Estimate above
// 0, or Completed Work above 0 (the form sends none for a future month).
export const monthHasHours = (entry: Pick<MonthHours, 'originalEstimate' | 'completedWork'>) => (entry.originalEstimate ?? 0) > 0 || (entry.completedWork ?? 0) > 0
// BKL-66 (BKL-14, BKL-28, BKL-32, MON-26): New Feature — the Feature and its children, the Time Writing story always
// (also when no month has hours), and a month Task only for each month with hours, created with the hours typed for it
// (the form pre-fills the Epic setup's default; an emptied month is skipped — no default is applied to it here). A Task of
// a month whose planning has locked is tagged ad-hoc and gets its hours in the create request (newMonthTask). Hours
// refused by the month locks are refused before anything is created. A failure part-way keeps what was made.
export async function createFeatureWithMonthHours(config: AzureConfig, pat: string, input: FeatureInput, setup: SetupChildren, months: MonthHours[], transport: AzureTransport = requestAzure, progress?: (text: string) => void, rules: EditLockRules = appLockRules) {
  if (!months.length) throw new Error('No Time Writing month to create a Task for.')
  const refused = months.map((entry) => { const problem = typedHoursProblem(entry.month, entry, rules); return problem ? `${entry.month}: ${problem}` : '' }).find(Boolean)
  if (refused) throw new Error(refused)
  const withHours = months.filter(monthHasHours)
  const bundle = await createFeatureFromSetup(config, pat, input, setup, months[0].month, transport, false, false)
  if (!withHours.length) return { ...bundle, tasks: 0 }
  try {
    const added = await addMonthTasks(config, pat, bundle.feature.id, input.assignedTo ?? '', withHours, undefined, transport, progress, undefined, rules)
    return { ...bundle, items: mergeAzureWorkItems(bundle.items, added), tasks: withHours.length }
  } catch (failure) {
    const made = failure instanceof HierarchyCreationError ? failure.createdItems : []
    throw new HierarchyCreationError(`Feature #${bundle.feature.id} and its Time Writing story exist. ${failure instanceof Error ? failure.message : 'A month Task failed.'} Add the missing months with ＋ Time Writing Task.`, mergeAzureWorkItems(bundle.items, made))
  }
}

// BKL-66: the Time Writing story "<Feature> - Time Writing" of the person under a Feature, without a month Task — found
// by the one rule of BKL-28 (planMonthStory: the person's own story first, an unassigned one is given the person) or
// created in the current PI + Sprint (BKL-60; the project root when none is found).
export async function ensureTimeWritingStory(config: AzureConfig, pat: string, featureId: number, assignee: string, transport: AzureTransport = requestAzure): Promise<{ story: AzureWorkItem; storyCreated: boolean; iterationNote?: string }> {
  const email = assignee.trim().toLowerCase()
  if (!isAssignee(email)) throw new Error('Choose who the Time Writing story is assigned to (an email).')
  const source = await transport({ ...config, pat, operation: 'items', ids: [featureId] }) as { value?: RawItem[] }
  const raw = source.value?.find((item) => item.id === featureId)
  if (!raw || raw.fields['System.WorkItemType'] !== 'Feature') throw new Error(`#${featureId} is not an accessible Feature.`)
  const feature = mapAzureWorkItem(raw, config)
  const storyTitle = `${feature.title.trim()} - Time Writing`
  if (storyTitle.length > 255) throw new Error(`#${feature.id}: the Feature title is too long for an automatic child title.`)
  const children = await directChildren(config, pat, feature.id, transport)
  const stories = []
  for (const story of children.filter((item) => item.workItemType === 'User Story' && item.state.toLowerCase() !== 'removed')) stories.push({ story, tasks: await directChildren(config, pat, story.id, transport) })
  const plan = planMonthStory(stories, children.filter((item) => item.workItemType === 'Task'), '', storyTitle, (item) => item.assignedToEmail === email)
  if (plan.status === 'conflict') throw new Error(`#${feature.id} has ${plan.stories.length} possible Time Writing stories (${plan.stories.map((item) => `#${item.id}`).join(', ')}).`)
  if (plan.status === 'use') return { story: plan.story.assignedToEmail ? plan.story : await assignStory(config, pat, plan.story.id, email, transport), storyCreated: false }
  if (plan.status === 'exists' && plan.story) return { story: plan.story, storyCreated: false }
  const place = await timeWritingPlace(config, pat, transport)
  const story = await createChildItem(config, pat, feature, 'User Story', storyTitle, place.path, email, transport)
  return { story, storyCreated: true, ...(place.note ? { iterationNote: place.note } : {}) }
}

// DPF-16: a Feature with its children and a Time Writing Task for each of several months, by New Feature's path
// (BKL-32): createFeatureFromSetup makes the Feature, its stories and the first month's Task; addMonthTasks adds one
// Task for every later month. adhocOf tells, per month, whether its new Task is tagged ad-hoc (planning locked). A
// failure part-way keeps what was made (HierarchyCreationError with the items) and says how to add the missing months.
export async function createFeatureWithMonthTasks(config: AzureConfig, pat: string, input: FeatureInput, setup: SetupChildren, months: string[], adhocOf: (month: string) => boolean, transport: AzureTransport = requestAzure) {
  if (!months.length) throw new Error('No Time Writing month to create a Task for.')
  const [first, ...later] = months
  const bundle = await createFeatureFromSetup(config, pat, input, setup, first, transport, adhocOf(first))
  if (!later.length) return bundle
  try {
    const added = await addMonthTasks(config, pat, bundle.feature.id, input.assignedTo ?? '', later.map((month) => ({ month, adhoc: adhocOf(month) })), setup.task.originalEstimate, transport)
    return { ...bundle, items: [...bundle.items, ...added] }
  } catch (failure) {
    const made = failure instanceof HierarchyCreationError ? failure.createdItems : []
    throw new HierarchyCreationError(`Feature #${bundle.feature.id} and its ${first} Task exist. ${failure instanceof Error ? failure.message : 'A later month Task failed.'} Add the missing months with ＋ Time Writing Task.`, mergeAzureWorkItems(bundle.items, made))
  }
}

// ACT-26: the current version of some work items (in batches of 200), e.g. to check their State again before writing.
export async function readAzureWorkItems(config: AzureConfig, pat: string, ids: number[], transport: AzureTransport = requestAzure): Promise<AzureWorkItem[]> {
  const items: AzureWorkItem[] = []
  const wanted = [...new Set(ids)].filter((id) => Number.isSafeInteger(id) && id > 0)
  for (let index = 0; index < wanted.length; index += 200) {
    const batch = await transport({ ...config, pat, operation: 'items', ids: wanted.slice(index, index + 200) }) as { value?: RawItem[] }
    items.push(...(batch.value ?? []).map((item) => mapAzureWorkItem(item, config)))
  }
  return items
}

// Changes a work item's state and/or iteration path, then reads it back and checks the change landed.
export async function updateAzureWorkItem(config: AzureConfig, pat: string, workItemId: number, update: { state?: string; iterationPath?: string }, transport: AzureTransport = requestAzure): Promise<AzureWorkItem> {
  if (!pat.trim()) throw new Error('Enter a Work Items (Read & Write) PAT.')
  if (!Number.isSafeInteger(workItemId) || workItemId < 1) throw new Error('Invalid work item.')
  const state = update.state?.trim(), iterationPath = update.iterationPath?.trim()
  if (!state && !iterationPath) throw new Error('Nothing to change.')
  if (state != null && (state.length > 64 || !/^[\p{L}\p{N} _-]+$/u.test(state))) throw new Error('Invalid state.')
  if (iterationPath != null && (iterationPath.length > 4096 || /\p{Cc}/u.test(iterationPath))) throw new Error('Invalid iteration path.')
  await transport({ ...config, pat, operation: 'update-work-item', workItemId, ...(state ? { state } : {}), ...(iterationPath ? { iterationPath } : {}) })
  const read = await transport({ ...config, pat, operation: 'items', ids: [workItemId] }) as { value?: RawItem[] }
  const raw = read.value?.find((item) => item.id === workItemId)
  if (!raw) throw new Error(`#${workItemId} was updated but could not be read back. Check it in Azure DevOps.`)
  const item = mapAzureWorkItem(raw, config)
  if ((state && item.state.toLowerCase() !== state.toLowerCase()) || (iterationPath && item.iterationPath.toLowerCase() !== iterationPath.toLowerCase())) throw new Error(`#${workItemId} was saved but Azure DevOps reports ${item.state} · ${item.iterationPath}. Check its rules in Azure DevOps.`)
  return item
}

// Edit an existing Feature, User Story or Task (the Edit form). The item is re-read first: a revision other than the
// one the form was opened at means it changed in Azure DevOps meanwhile, and nothing is sent. Locks: Type, Parent and
// Area Path are never written; the Time Writing story and a month Task keep their iteration; a month Task keeps the
// month in its title; a Feature keeps its DoD; Story fields only on a User Story, Target date only on a Feature,
// hours only on a Task. A month Task's hours follow Monthly Time Writing: Original Estimate is locked once planning
// has locked (or when tagged ad-hoc), Completed Work once actuals have locked, and Completed Work entered after the
// planning lock on a Task without an estimate tags it ad-hoc. The patch tests the revision, then the item is read back.
export async function editWorkItem(config: AzureConfig, pat: string, workItemId: number, rev: number, change: WorkItemEdit, rules: EditLockRules, transport: AzureTransport = requestAzure): Promise<AzureWorkItem> {
  if (!pat.trim()) throw new Error('Enter a Work Items (Read & Write) PAT.')
  const problem = editProblem(change)
  if (problem) throw new Error(problem)
  if (change.tags != null) throw new Error('Tags are not edited here.')
  const source = await transport({ ...config, pat, operation: 'items', ids: [workItemId] }) as { value?: RawItem[] }
  const raw = source.value?.find((item) => item.id === workItemId)
  const type = String(raw?.fields['System.WorkItemType'] ?? '')
  if (!raw || !['Feature', 'User Story', 'Task'].includes(type)) throw new Error(`#${workItemId} is not an accessible Feature, User Story or Task.`)
  if (raw.rev !== rev) throw new Error(conflictMessage(workItemId))
  const item = mapAzureWorkItem(raw, config)
  const locks = editLocks(item)
  if (change.iterationPath != null && locks.iterationLocked && change.iterationPath.trim() !== item.iterationPath) throw new Error(`The ${locks.monthTask ? 'month Task' : 'Time Writing story'} stays at ${item.iterationPath}; its iteration is not changed.`)
  if (change.title != null && locks.monthTask && timeWritingMonth(change.title) !== locks.monthTask) throw new Error('A month Task keeps its month in the title (e.g. “October 2026 | …”).')
  if (change.description != null && type === 'Feature' && !hasFeatureDoD(change.description)) throw new Error(missingDoDMessage)
  if ((change.storyPoints != null || change.priority != null || change.risk != null || change.valueArea != null) && type !== 'User Story') throw new Error('Story Points, Priority, Risk and Value area are edited on a User Story only.')
  if (change.targetDate != null && type !== 'Feature') throw new Error('Target date is edited on a Feature only.')
  if ((change.originalEstimate != null || change.completedWork != null) && type !== 'Task') throw new Error('Original Estimate and Completed Work are edited on a Task only.')
  let tags: string | undefined
  if (locks.monthTask) {
    // MON-25: the one month-lock check, shared with every other writer of a month Task's hours.
    const lock = monthHoursLock(item, locks.monthTask, change, rules)
    if (lock.problem) throw new Error(lock.problem)
    tags = lock.tags
  }
  await transport({ ...config, pat, operation: 'edit-work-item', workItemId, rev, edit: { ...change, ...(tags ? { tags } : {}) } })
  const read = await transport({ ...config, pat, operation: 'items', ids: [workItemId] }) as { value?: RawItem[] }
  const after = read.value?.find((entry) => entry.id === workItemId)
  if (!after) throw new Error(`#${workItemId} was saved but could not be read back. Check it in Azure DevOps.`)
  const updated = mapAzureWorkItem(after, config)
  const same = (a: string | undefined, b: string | undefined) => (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase()
  const mismatch = (change.title != null && updated.title.trim() !== change.title.trim()) || (change.iterationPath != null && !same(updated.iterationPath, change.iterationPath)) || (change.state != null && !same(updated.state, change.state))
    || (change.assignedTo != null && !same(updated.assignedToEmail, change.assignedTo)) || (change.storyPoints != null && updated.storyPoints !== change.storyPoints)
    || (change.originalEstimate != null && updated.originalEstimate !== change.originalEstimate) || (change.completedWork != null && updated.completedWork !== change.completedWork)
    || updated.areaPath !== item.areaPath || updated.parentId !== item.parentId || updated.workItemType !== item.workItemType
  if (mismatch) throw new Error(`#${workItemId} was saved but Azure DevOps reports other values. Check it in Azure DevOps.`)
  return updated
}
// The work item as the Edit form opens it: its fields now, with the revision to send back.
export async function readWorkItemForEdit(config: AzureConfig, pat: string, workItemId: number, transport: AzureTransport = requestAzure) {
  const source = await transport({ ...config, pat, operation: 'items', ids: [workItemId] }) as { value?: RawItem[] }
  const raw = source.value?.find((item) => item.id === workItemId)
  if (!raw || !Number.isSafeInteger(raw.rev)) throw new Error(`#${workItemId} could not be read from Azure DevOps.`)
  const text = (name: string) => typeof raw.fields[name] === 'string' ? raw.fields[name] as string : ''
  const number = (name: string) => typeof raw.fields[name] === 'number' ? raw.fields[name] as number : undefined
  return { item: mapAzureWorkItem(raw, config), rev: raw.rev!, description: editableText(text('System.Description')), acceptanceCriteria: editableText(text('Microsoft.VSTS.Common.AcceptanceCriteria')),
    priority: number('Microsoft.VSTS.Common.Priority'), risk: text('Microsoft.VSTS.Common.Risk'), valueArea: text('Microsoft.VSTS.Common.ValueArea') }
}
// PIR-34: authorEmail — the author's unique name when it is an email (to match the viewer for Edit review…); date is the
// comment's createdDate (an edit in Azure DevOps keeps it), edited — the comment was changed after it was written;
// updated (PIR-38) — its modifiedDate when it was edited.
export interface WorkItemComment { id: number; text: string; author: string; date: string; authorEmail?: string; edited?: boolean; updated?: string }
// PIR-38: the date a review shows — when it was last updated (its
// modifiedDate after an edit, Edit review… or a bulk replace), else when it was written. Which review counts for a PI
// still goes by the date it was written.
export const shownDateOf = (comment: Pick<WorkItemComment, 'date' | 'updated'>) => comment.updated || comment.date
const emailOf = (value: unknown) => { const name = value && typeof value === 'object' && 'uniqueName' in value ? String((value as { uniqueName: unknown }).uniqueName ?? '').trim().toLowerCase() : ''; return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(name) ? name : '' }
// BKL-20, PIR-05: the whole Discussion, newest first, as plain text (commentText): every page, following the
// continuationToken Azure DevOps returns (DSK-11), up to `limit` comments (1,000); deleted comments are left out.
// capped: more comments were there than the limit.
export const maxDiscussionComments = 1000
type RawComment = { id?: unknown; text?: unknown; createdBy?: unknown; createdDate?: unknown; modifiedDate?: unknown; isDeleted?: unknown }
export async function readDiscussion(config: AzureConfig, pat: string, workItemId: number, transport: AzureTransport = requestAzure, limit = maxDiscussionComments): Promise<{ comments: WorkItemComment[]; capped: boolean }> {
  const comments: WorkItemComment[] = [], seen = new Set<string>()
  let token = '', read = 0
  for (;;) {
    const page = await transport({ ...config, pat, operation: 'comments', workItemId, ...(token ? { continuationToken: token } : {}) }) as { comments?: RawComment[]; continuationToken?: unknown }
    if (!Array.isArray(page.comments)) throw new Error('Azure DevOps did not return the Discussion.')
    for (const comment of page.comments) {
      if (read >= limit) break
      read += 1
      if (comment.isDeleted === true || typeof comment.id !== 'number') continue
      const date = typeof comment.createdDate === 'string' ? comment.createdDate : '', authorEmail = emailOf(comment.createdBy)
      const edited = typeof comment.modifiedDate === 'string' && Boolean(date) && Date.parse(comment.modifiedDate) > Date.parse(date) + 1000
      comments.push({ id: comment.id, text: commentText(typeof comment.text === 'string' ? comment.text : ''), author: identityName(comment.createdBy) || 'Unknown', date, ...(authorEmail ? { authorEmail } : {}), ...(edited ? { edited, updated: comment.modifiedDate as string } : {}) })
    }
    const next = typeof page.continuationToken === 'string' ? page.continuationToken : ''
    // A token seen before would read the same pages again: stop there.
    if (!next || seen.has(next) || !page.comments.length) return { comments: newestFirst(comments), capped: false }
    if (read >= limit) return { comments: newestFirst(comments), capped: true }
    seen.add(next); token = next
  }
}
const newestFirst = (comments: WorkItemComment[]) => [...new Map(comments.map((comment) => [comment.id, comment])).values()].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
export async function readComments(config: AzureConfig, pat: string, workItemId: number, transport: AzureTransport = requestAzure): Promise<WorkItemComment[]> {
  return (await readDiscussion(config, pat, workItemId, transport)).comments
}
export async function addComment(config: AzureConfig, pat: string, workItemId: number, text: string, transport: AzureTransport = requestAzure): Promise<WorkItemComment> {
  if (!pat.trim()) throw new Error('Enter a Work Items (Read & Write) PAT.')
  const comment = text.trim()
  if (!comment || comment.length > 100_000) throw new Error('Enter a comment (at most 100,000 characters).')
  const response = await transport({ ...config, pat, operation: 'add-comment', workItemId, comment }) as { id?: unknown; text?: unknown; createdBy?: unknown; createdDate?: unknown }
  if (typeof response.id !== 'number') throw new Error(`The comment on #${workItemId} could not be confirmed. Check the Discussion in Azure DevOps before retrying.`)
  return { id: response.id, text: editableText(typeof response.text === 'string' ? response.text : ''), author: identityName(response.createdBy) || 'You', date: typeof response.createdDate === 'string' ? response.createdDate : new Date().toISOString() }
}
