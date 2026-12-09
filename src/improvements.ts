import { defineRecords, type RecordCreatedFeature, type RecordFeature, type RecordSpec, type RemovedRecord } from './records.ts'

// IMP-01…IMP-06 Scope for Improvements: every person records where they see scope for improvement — a title, a
// paragraph and the Features it applies to, as a risk — in a file of its own in the Git data repository
// (improvements/improvements.json), with the recorder's display name. The mechanics are the shared records'
// (src/records.ts); this is the kind's descriptor. risks/risks.json is never read or written for it (IMP-03).
export const improvementsFile = 'improvements/improvements.json'
export const improvementsKind = 'scope-for-improvements'
export interface Improvement {
  id: string; title: string; description: string; features: RecordFeature[]; by: string; at: string; status: 'open' | 'closed'
  changedAt?: string; changedBy?: string; closedAt?: string; closedBy?: string
  // RFE-05: the Feature created from it in Azure DevOps.
  feature?: RecordCreatedFeature
}
export interface ImprovementsFile { schema: 1; kind: typeof improvementsKind; improvements: (Improvement | RemovedRecord)[] }
export const improvementSpec: RecordSpec = { key: 'improvements', file: improvementsFile, kind: improvementsKind, list: 'improvements', prefix: 'i', one: 'improvement', many: 'improvements', a: 'an improvement', One: 'Improvement', Many: 'Improvements', short: ['improvement', 'improvements'], field: 'Improvement', record: 'Record scope for improvement', button: 'Record Improvement', featureMail: true, createFeature: true }
export const improvementRecords = defineRecords<Improvement, ImprovementsFile>(improvementSpec)
// IMP-04 (GIT-17): the merge of two saves, loaded by the save queue.
export const mergeImprovementsText = improvementRecords.mergeText
