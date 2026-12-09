import { defineRecords, type RecordCreatedFeature, type RecordFeature, type RecordSpec, type RemovedRecord } from './records.ts'

// AII-01…AII-07 AI Initiatives: every person records the AI initiatives the team has or tries — a title, the tool, how
// far it is, its benefit in one line, a paragraph and the Features it applies to — in a file of its own in the Git data
// repository (ai-initiatives/ai-initiatives.json), with the recorder's display name. The mechanics are the shared
// records' (src/records.ts); this is the kind's descriptor. The tool is a name only: nothing is sent to any AI tool.
export const initiativesFile = 'ai-initiatives/ai-initiatives.json'
export const initiativesKind = 'ai-initiatives'
// AII-02: the statuses, in the order of the drop-down; a new initiative starts at Idea, Stopped ends it.
export const initiativeStatuses = [['idea', 'Idea'], ['trial', 'Trial'], ['in-use', 'In use'], ['stopped', 'Stopped']] as const
export type InitiativeStatus = typeof initiativeStatuses[number][0]
// AII-03: the tools offered before any is recorded.
export const toolStarters = ['ChatGPT', 'Claude', 'In-house tool'] as const
export interface Initiative {
  id: string; title: string; description: string; features: RecordFeature[]; tool: string; status: InitiativeStatus; benefit: string; by: string; at: string
  changedAt?: string; changedBy?: string
  // RFE-05: the Feature created from it in Azure DevOps.
  feature?: RecordCreatedFeature
}
export interface InitiativesFile { schema: 1; kind: typeof initiativesKind; initiatives: (Initiative | RemovedRecord)[] }
export const initiativeSpec: RecordSpec = { key: 'initiatives', file: initiativesFile, kind: initiativesKind, list: 'initiatives', prefix: 'a', one: 'AI initiative', many: 'AI initiatives', a: 'an AI initiative', One: 'AI initiative', Many: 'AI initiatives', short: ['initiative', 'initiatives'], field: 'Initiative', record: 'Record AI initiative', button: 'Record AI Initiative', statuses: initiativeStatuses, starters: toolStarters, featureMail: true, createFeature: true }
export const initiativeRecords = defineRecords<Initiative, InitiativesFile>(initiativeSpec)
// AII-05 (GIT-17): the merge of two saves, loaded by the save queue.
export const mergeInitiativesText = initiativeRecords.mergeText
