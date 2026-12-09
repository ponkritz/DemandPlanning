import { defineRecords, featureChoices as choicesOf, featureLabel as labelOf, featureTitles as titlesOf, isRecordName, isRemovedRecord, maxRecordDescription, maxRecordFeatureTitle, maxRecordFeatures, maxRecordName, maxRecords, maxRecordsBytes, maxRecordSuggestions, maxRecordTitle, recordedBy as recordedByName, recordStamp, recordTitleKey, type FeatureItem as RecordFeatureItem, type RecordEnv, type RecordFeature, type RecordSave, type RecordSpec, type RecordSuggestion, type RemovedRecord } from './records.ts'

// RSK-01…RSK-11 Project risks: every person records the risks they see in the projects they work on — a title, a
// paragraph and the Features it applies to — in one shared file of the Git data repository (risks/risks.json), with
// the recorder's display name. Everything here is pure. The file's mechanics — its strict read, the merge of two saves,
// the limits, the rights, the suggested titles — are the shared records' (src/records.ts), with the descriptor of the
// risks below; this module keeps the names its callers use, when the monthly question is asked, and the risks of a PI
// for the meeting. The file never holds an e-mail address, an identity id, a PAT or a token: display names only (RSK-05).
export const risksFile = 'risks/risks.json'
export const risksKind = 'project-risks'
export const maxRisks = maxRecords
export const maxRisksBytes = maxRecordsBytes
export const maxRiskTitle = maxRecordTitle
export const maxRiskDescription = maxRecordDescription
export const maxRiskFeatures = maxRecordFeatures
export const maxRiskFeatureTitle = maxRecordFeatureTitle
export const maxRiskName = maxRecordName
export const maxRiskSuggestions = maxRecordSuggestions

export type RiskFeature = RecordFeature
export interface Risk {
  id: string; title: string; description: string; features: RiskFeature[]; by: string; at: string; status: 'open' | 'closed'
  changedAt?: string; changedBy?: string; closedAt?: string; closedBy?: string
}
export type RemovedRisk = RemovedRecord
export type RiskEntry = Risk | RemovedRisk
export interface RisksFile { schema: 1; kind: typeof risksKind; risks: RiskEntry[] }
// RSK-05: the risks as a kind of shared record. The path, the kind and the format are released: they never change.
export const riskSpec: RecordSpec = { key: 'risks', file: risksFile, kind: risksKind, list: 'risks', prefix: 'r', one: 'risk', many: 'risks', a: 'a risk', One: 'Risk', Many: 'Risks', short: ['risk', 'risks'], field: 'Risk category', record: 'Record risk', button: 'Record Risk', meeting: true }
export const riskRecords = defineRecords<Risk, RisksFile>(riskSpec)
export const emptyRisks = riskRecords.empty
export const isRemoved = (entry: RiskEntry): entry is RemovedRisk => isRemovedRecord(entry)
// The risks that are not removed (open and closed), in the file's order.
export const liveRisks = riskRecords.live
// A display name: 1 to 256 characters and never an e-mail address (RSK-05, RSK-07).
export const isRiskName = isRecordName
// The time of a save, UTC to the second.
export const riskStamp = recordStamp
// "r-" and 12 random lower-case letters and digits.
export const newRiskId = riskRecords.newId
// RSK-05: the file read strictly (a missing file is an empty list; anything else that is not the file throws why).
export const parseRisks = riskRecords.parse
export const serializeRisks = riskRecords.serialize
// RSK-06 (GIT-17): two saves meanwhile, merged by the risks' id; a removal always wins (RSK-09).
export const mergeRisksText = riskRecords.mergeText

// ---- recording and changing (RSK-02, RSK-06, RSK-09) ----
export interface RiskDraft { title: string; description: string; features: RiskFeature[] }
export const emptyDraft = (): RiskDraft => riskRecords.emptyDraft()
export const draftHasText: (draft: RiskDraft) => boolean = riskRecords.draftHasText
// RSK-02: why the drafts cannot be saved yet, as the visible text next to Save to Git ('' = they can).
export const draftsProblem: (drafts: readonly RiskDraft[]) => string = riskRecords.draftsProblem
// RSK-06: the file with the drafts added as open risks of `by`. ids: the new ids (tests); else random.
export const addRisks: (file: RisksFile, drafts: readonly RiskDraft[], by: string, at: string, ids?: string[]) => RisksFile = riskRecords.add
export const changeRisk: (file: RisksFile, id: string, draft: RiskDraft, by: string, at: string) => RisksFile = riskRecords.change
export const closeRisk = riskRecords.close
export const reopenRisk = riskRecords.reopen
// RSK-09: a removed risk keeps only its id, when and by whom.
export const removeRisk = riskRecords.remove
// RSK-06: the commit message of a save.
export type RiskSave = RecordSave
export const riskCommitMessage = riskRecords.commitMessage

// ---- rights (RSK-09) ----
const person = (name: string) => name.replace(/\s+/g, ' ').trim().toLowerCase()
export const recordedBy: (risk: Pick<Risk, 'by'>, name: string) => boolean = recordedByName
// REC-02, REC-05: the recorder (their display name, letter case and outer spaces ignored) on their own risks and the
// holders of risks.manage on every risk: Change, Close / Reopen and Remove.
export const riskRights: (risk: Pick<Risk, 'by'>, viewer: { name: string; manage: boolean }) => { change: boolean; close: boolean; remove: boolean } = riskRecords.rights

// ---- the list everyone sees (RSK-08) ----
// Every risk that is not removed: open first, newest first.
export const listedRisks = riskRecords.listed
export const openRiskCount = riskRecords.openCount
export const featureTitles: (risk: Pick<Risk, 'features'>) => string = titlesOf

// ---- suggested titles (RSK-03) ----
export const riskTitleKey = recordTitleKey
export type RiskSuggestion = RecordSuggestion
// The titles of the risks that are not removed (open and closed): one per key, in the spelling recorded first, with how
// many risks use it; most used first, then by title (letter case ignored); 50 at most.
export const titleSuggestions = riskRecords.titleSuggestions
export const suggestionHint = riskRecords.suggestionHint

// ---- the Features a risk can name (RSK-04) ----
export type FeatureItem = RecordFeatureItem
export const featureChoices = choicesOf
export const featureLabel = labelOf

// ---- when a risk cannot be saved (RSK-07) ----
export type RiskEnv = RecordEnv
// Why Save to Git (and Change, Close, Reopen, Remove) is disabled, as visible text ('' = a risk can be saved).
export const riskBlocked = riskRecords.blocked
// RSK-08: why the list cannot be shown ('' = it can).
export const risksListNote = riskRecords.listNote

// ---- the monthly question (RSK-10, RSK-11) ----
export const riskAskedKey = 'demand-planning-risk-asked-v1'
export const maxRiskAskedPeople = 20
// The calendar month of the computer's own date ("2026-12") and its name ("December 2026").
export const riskMonth = (date: Date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
export const riskMonthName = (month: string) => { const [year, number] = month.split('-').map(Number); return `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][number - 1] ?? ''} ${year}`.trim() }
const askedEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const askedMonth = /^\d{4}-(?:0[1-9]|1[0-2])$/
const ownerOf = (email: string) => email.trim().toLowerCase()
export interface RiskAsked { schema: 1; people: Record<string, string> }
// The marks of this browser, read strictly: anything unreadable counts as not answered.
export function parseRiskAsked(raw: string | null | undefined): RiskAsked {
  const empty: RiskAsked = { schema: 1, people: {} }
  if (!raw || raw.length > 10000) return empty
  let value: unknown
  try { value = JSON.parse(raw) } catch { return empty }
  const file = value as { schema?: unknown; people?: unknown } | null
  if (!file || typeof file !== 'object' || file.schema !== 1 || !file.people || typeof file.people !== 'object' || Array.isArray(file.people)) return empty
  const people: Record<string, string> = {}
  for (const [email, month] of Object.entries(file.people as Record<string, unknown>)) {
    const key = ownerOf(email)
    if (!askedEmail.test(key) || key.length > 254 || typeof month !== 'string' || !askedMonth.test(month)) continue
    people[key] = month
  }
  return { schema: 1, people: Object.fromEntries(Object.entries(people).slice(-maxRiskAskedPeople)) }
}
export const answeredMonth = (asked: RiskAsked, email: string) => asked.people[ownerOf(email)] ?? ''
// The marks with the person's month answered — theirs last, the oldest of more than 20 people dropped.
export function withAnswered(asked: RiskAsked, email: string, month: string): RiskAsked {
  const key = ownerOf(email)
  if (!askedEmail.test(key) || !askedMonth.test(month)) return asked
  const others = Object.entries(asked.people).filter(([person]) => person !== key)
  return { schema: 1, people: Object.fromEntries([...others, [key, month]].slice(-maxRiskAskedPeople)) }
}
// RSK-10: whether the question is asked now — only when a risk could be saved (RSK-07), the person is known by their
// work e-mail, the month is not answered, it was not asked in this page load, and nothing it waits for is open.
// REC-06: never while Risks are turned off (on: false) — nor is the month then marked as answered.
export function riskQuestionDue(input: { on?: boolean; blocked: string; email: string; month: string; answered: string; askedThisLoad: boolean; waiting: boolean }): boolean {
  return input.on !== false && !input.blocked && askedEmail.test(ownerOf(input.email)) && askedMonth.test(input.month) && input.answered !== input.month && !input.askedThisLoad && !input.waiting
}

// ---- the Risks slide of the PI Review Meeting (PIR-204) ----
export interface MeetingRisk { id: string; title: string; description: string; features: RiskFeature[]; by: string; at: string }
// The open risks that name at least one of these Features or no Feature — closed and removed risks, and risks that name
// only other Features, are left out — by the recorder's name, then the time recorded (oldest first), then the id.
export function risksForMeeting(file: RisksFile, featureIds: readonly number[]): MeetingRisk[] {
  const ids = new Set(featureIds)
  return liveRisks(file).filter((risk) => risk.status === 'open' && (!risk.features.length || risk.features.some((feature) => ids.has(feature.id))))
    .sort((a, b) => person(a.by).localeCompare(person(b.by)) || a.at.localeCompare(b.at) || a.id.localeCompare(b.id))
    .map((risk) => ({ id: risk.id, title: risk.title, description: risk.description, features: [...risk.features].sort((a, b) => a.id - b.id).map((feature) => ({ ...feature })), by: risk.by, at: risk.at }))
}
