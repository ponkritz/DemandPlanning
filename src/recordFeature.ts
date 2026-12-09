import { withFeatureDoD, missingDoDMessage } from './azureDevOps.ts'
import type { FeatureInput, StoryInput } from './azureDevOps.ts'
import type { AzureWorkItem } from './domain'
import { secretIn } from './myStoryTemplates.ts'
import { fieldOf, type FieldSetup } from './recordFields.ts'
import type { RecordItem, RecordSpec } from './records.ts'
import { isFinishedState } from './workStates.ts'

// RFE-01…RFE-08 Create Feature from an improvement or an AI initiative: the entry is turned into work in Azure DevOps — a
// Feature under the kind's Epic (RFE-02) and one User Story per action typed in the pop-up (RFE-03) — by the app's one
// write path (createAzureFeature, createUserStory: validated first, read back, dev.azure.com only), and the page tracks
// it (RFE-06): the Feature's ID and State, how many of its User Stories are closed, and — once the Feature is Closed or
// Done — the offer to end the entry (RFE-07). Everything here is pure; the pop-up and the column are in the lazy Records
// chunk (src/components/RecordFeatures.tsx).

// At most 30 action items (each one User Story) per Feature, each title at most 255 characters (Azure DevOps' title limit).
export const maxFeatureStories = 30
export const maxWorkItemTitle = 255
export type FeatureKind = 'improvements' | 'initiatives'
// The kind as the back-reference and the pop-up's eyebrow name it.
const kindName: Record<FeatureKind, string> = { improvements: 'Improvement', initiatives: 'AI Initiative' }
export const createFeatureEyebrow = (kind: FeatureKind) => `${kind === 'improvements' ? 'IMPROVEMENTS' : 'AI INITIATIVES'} · CREATE FEATURE`
// RFE-02: a saved Epic is announced (as the theme is, NAV-50), so an open page of the kind reads its file again and
// Create Feature… follows at once.
export const featureEpicEvent = 'demand-planning-feature-epic'
export function announceFeatureEpic(kind: FeatureKind) {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(featureEpicEvent, { detail: kind }))
}
// RFE-04: the line under the entry's description in the Feature's Description — no e-mail address, no PAT.
export const featureBackReference = (kind: FeatureKind, id: string) => `Created from ${kindName[kind]} ${id} in the Demand Planning app`

// RFE-03: the action items typed in the pop-up — one per line that is not empty, spaces folded; each becomes a User Story.
export const storyTitles = (text: string) => text.split(/\r?\n/).map((line) => line.replace(/\s+/g, ' ').trim()).filter(Boolean)
// The created work items in Azure DevOps: "3 User Stories" (the job's result).
export const storiesCountText = (count: number) => `${count} User ${count === 1 ? 'Story' : 'Stories'}`
// What the person types and counts in the pop-up: "3 action items".
export const actionItemsText = (count: number) => `${count} action item${count === 1 ? '' : 's'}`
// The primary button of the pop-up: "Create Feature and 3 action items" (none: "Create Feature").
export const createButtonText = (count: number) => count ? `Create Feature and ${actionItemsText(count)}` : 'Create Feature'
// RFE-01: Create Feature… is offered on an open entry without a Feature to the holders of the kind's manage permission
// — not on an ended one (an improvement Closed, an AI initiative Stopped, by any label): the person reopens it first.
export const offersCreateFeature = (input: { manage: boolean; hasFeature: boolean; ended: boolean }) => input.manage && !input.hasFeature && !input.ended

export interface FeatureForm { title: string; dod: string; assignedTo: string; piPath: string; sprintPath: string; stories: string }
// RFE-03, RFE-04: why the pop-up cannot create yet ('' = it can), in the order of its fields. A text that looks like a
// secret is refused without being shown (STT-06).
export function formProblem(form: FeatureForm): string {
  const title = form.title.trim()
  if (!title) return 'Enter the Feature title.'
  if (title.length > maxWorkItemTitle) return `The Feature title may be up to ${maxWorkItemTitle} characters (it has ${title.length}).`
  if (!form.assignedTo.trim()) return 'Choose who the Feature and its User Stories are assigned to.'
  if (!form.dod.trim().replace(/^feature\s+dod\s*:\s*/i, '').trim()) return missingDoDMessage
  if (!form.piPath || !form.sprintPath) return 'Choose the PI / Sprint.'
  const lines = storyTitles(form.stories)
  if (lines.length > maxFeatureStories) return `At most ${maxFeatureStories} action items (there are ${lines.length}): one per line.`
  const long = lines.findIndex((line) => line.length > maxWorkItemTitle)
  if (long >= 0) return `Action item ${long + 1} may be up to ${maxWorkItemTitle} characters (it has ${lines[long].length}).`
  const found = secretIn([title, form.dod, ...lines].join('\n'))
  if (found) return `The Feature holds what looks like ${found}: never put a PAT or a token in a work item.`
  return ''
}

export interface FeaturePlan { feature: FeatureInput; stories: Omit<StoryInput, 'parentId'>[] }
// RFE-02…RFE-04: what is created — the Feature under the Epic, titled as typed, its Description the Feature DoD, the
// entry's description and the back-reference, in the Epic's Area Path (createAzureFeature) and the PI chosen, assigned
// to the person chosen; then one User Story per line, titled by the line, assigned like the Feature, in the Sprint
// chosen. Throws with the reason when the form is not complete.
export function featurePlan(kind: FeatureKind, entry: Pick<RecordItem, 'id' | 'description'>, epicId: number, form: FeatureForm): FeaturePlan {
  const problem = formProblem(form)
  if (problem) throw new Error(problem)
  if (!Number.isSafeInteger(epicId) || epicId < 1) throw new Error('No Epic for created Features is set.')
  const assignedTo = form.assignedTo.trim().toLowerCase()
  const description = withFeatureDoD(form.dod, [entry.description.trim(), featureBackReference(kind, entry.id)].filter(Boolean).join('\n\n'))
  return {
    feature: { parentId: epicId, title: form.title.trim(), description, acceptanceCriteria: '', iterationPath: form.piPath, assignedTo },
    stories: storyTitles(form.stories).map((title) => ({ title, description: '', acceptanceCriteria: '', iterationPath: form.sprintPath, assignedTo })),
  }
}

// RFE-04: who the pop-up starts with — the person of the kind's first shown Assigned To field, by the display name the
// board knows with an e-mail; else nobody ('': the person chooses).
export function assigneeOf(entry: Pick<RecordItem, 'values'>, setup: FieldSetup, people: readonly { name: string; email: string }[]): string {
  const field = setup.fields.find((item) => item.type === 'person' && item.mode !== 'hidden')
  const name = field ? String(entry.values?.[field.key] ?? '').trim().toLowerCase() : ''
  return name ? people.find((person) => person.name.trim().toLowerCase() === name)?.name ?? '' : ''
}

// RFE-06: the progress of the created Feature — its User Stories that are finished (Closed, Resolved, Completed, Done),
// of those not Removed: "3 of 5 closed"; none: "No User Stories".
export function storyProgress(children: readonly Pick<AzureWorkItem, 'workItemType' | 'state' | 'parentId'>[], featureId: number): { closed: number; total: number; text: string } {
  const stories = children.filter((item) => item.workItemType === 'User Story' && item.parentId === featureId && item.state.trim().toLowerCase() !== 'removed')
  const closed = stories.filter((item) => isFinishedState(item.state)).length
  return { closed, total: stories.length, text: stories.length ? `${closed} of ${stories.length} closed` : 'No User Stories' }
}

// RFE-07: the offer to end an entry whose Feature is finished — Close (an improvement), or the status that ends it (an AI
// initiative: Stopped, by its label in the setup) — while the entry is not ended yet. null: nothing to offer.
export interface CloseOffer { button: string; title: string; text: string; action: string }
export function closeOffer(spec: Pick<RecordSpec, 'one' | 'statuses'>, entry: Pick<RecordItem, 'status' | 'title'>, featureState: string | undefined, setup: FieldSetup): CloseOffer | null {
  if (!isFinishedState(featureState)) return null
  const ended = spec.statuses ? spec.statuses.at(-1)![0] : 'closed'
  if (entry.status === ended) return null
  if (!spec.statuses) return { button: 'Close…', title: `Close “${entry.title.slice(0, 60)}”?`, text: `Close this ${spec.one} for everyone`, action: `Close ${spec.one}` }
  const label = fieldOf(setup, 'status')?.values?.find((value) => value.key === ended)?.label || spec.statuses.at(-1)![1]
  return { button: `Set to ${label}…`, title: `Set “${entry.title.slice(0, 60)}” to ${label}?`, text: `Set this ${spec.one} to ${label} for everyone`, action: `Set to ${label}` }
}

// RFE-02: why Create Feature cannot be used on a page ('' = it can), in order: the right, the kind's file, Azure DevOps, the Epic.
export function createBlocked(input: { rightReason: string; fileReason: string; isSample: boolean; connected: boolean; epicId: number | null; kind: FeatureKind }): string {
  if (input.rightReason) return input.rightReason
  if (input.fileReason) return input.fileReason
  if (input.isSample) return 'Synthetic sample data is loaded: creating in Azure DevOps is disabled.'
  if (!input.connected) return 'Connect the Time Writing connection with a PAT first (My settings → Servers and PATs).'
  if (!input.epicId) return `No Epic for created Features is set for ${input.kind === 'improvements' ? 'improvements' : 'AI initiatives'}: set it with ⚙ or in Admin → Pages & reports → Risks, improvements, AI initiatives → ${input.kind === 'improvements' ? 'Improvements' : 'AI initiatives'}.`
  return ''
}
