// DSC-01…DSC-14 The PI review store: the PI reviews (the Discussion comments headed "Feature Review for PI …", PIR-49)
// kept in the Git data repository as one JSON file per person and reviewed PI, pi-review/discussions/PI-{n}/{name}.json,
// with display names only, plus the shared check record pi-review/discussions/checked.json. This module holds the file
// rules (the safe file name, the strict read with its limits, e-mail masking and the secret refusal), the merges (by
// Feature ID + comment ID: a removal marker wins, else the later "updated" / "written" date, at the same date the entry
// being saved), the in-memory copy the pages read (PI Review, My PI Review, the Meeting), the check against Azure DevOps
// (the plan by comment count and changed date, batches of 50 Features as one commit each, stop and resume) and the save
// after a post. Loaded on demand (DSC-14, NFR-08): only the pages of PI Review, the queued save's merge and the weekly
// start import it. Nothing here writes to Azure DevOps: the check only reads (DSC-09).
import { useContext, useEffect, useSyncExternalStore } from 'react'
import { commentsFrom, discussionOf, piFeatures, piOptions, readDiscussions, reviewHeadingIn, reviewSplit, samePiNumber, type BulkReadResult, type Discussion } from './piReview.ts'
import { piCutoff, piOptionsFrom, reviewStartOf } from './piReviewStart.ts'
import { commentText } from './workItemEdit.ts'
import { secretIn } from './myStoryTemplates.ts'
import { formatDate } from './format.ts'
import { ReviewEnvContext, type PiReviewGit, type ReviewEnv } from './reviewEnv.ts'
import type { Merge } from './gitSaveQueue.ts'
import type { WorkItemComment } from './azureDevOps.ts'
import type { AzureIteration } from './azureRead.ts'
import type { AzureWorkItem } from './domain'
import type { MoveValue } from './piReview.ts'
import type { PiFormSetup } from './piReviewSetup.ts'

// ---- File rules (DSC-01…DSC-04, DSC-07) ------------------------------------------------------------------------------
export const storeRoot = 'pi-review/discussions'
export const checkedPath = `${storeRoot}/checked.json`
export const personKind = 'pi-review-discussions'
export const checkedKind = 'pi-review-checked'
export const maxEntries = 500
export const maxFileBytes = 900_000
export const maxText = 20_000
export const maxFolderFiles = 1000
export const maxCheckedFeatures = 10_000
export const maxFeatureTitle = 300
export const maxName = 256
export const maxSlug = 80
export const batchSize = 50
export const weekMs = 7 * 24 * 3600 * 1000
export const cutNote = '(cut — the whole comment is in Azure DevOps)'
export const emailMask = '[e-mail address]'

const emailPattern = /[^\s@]+@[^\s@]+\.[^\s@]+/
const emailsPattern = /[^\s@]+@[^\s@]+\.[^\s@]+/g
const bytesOf = (text: string) => new TextEncoder().encode(text).length
const plural = (count: number, word: string, many = `${word}s`) => `${count.toLocaleString('en-US')} ${count === 1 ? word : many}`
// DSC-02, DSC-03: a text cut to at most `max` UTF-16 units — the measure of the strict read (`.length`) — never between
// the two halves of a surrogate pair (an emoji): a cut that would split one ends before it (KB-288).
export function capUnits(text: string, max: number): string {
  if (text.length <= max) return text
  const code = text.charCodeAt(max - 1)
  return text.slice(0, code >= 0xd800 && code <= 0xdbff ? max - 1 : max)
}

// DSC-01: the person's display name as a file name — Unicode NFC, lower case, every run of characters other than letters
// and digits (any script; a letter's combining marks count with it) replaced by one "-", "-" removed at both ends, cut to
// 80 characters (and "-" removed again at the end of the cut); a Windows device name gets "-person"; '' when nothing is left
// (the review is then not stored, DSC-04).
const deviceNames = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/
export function personFileName(name: string): string {
  const slug = name.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '')
  const cut = Array.from(slug).slice(0, maxSlug).join('').replace(/-+$/, '')
  return !cut ? '' : deviceNames.test(cut) ? `${cut}-person` : cut
}
// DSC-01: the folder of a reviewed PI — the PI number of the heading as two-digit year and the rest ("PI 2026.4" and
// "PI 26.4" → "PI-26.4"); '' without a PI number.
export function piFolderOf(pi: string): string {
  const match = /(?:^|[^\p{L}\p{N}])pi[ \t]*[._:-]?[ \t]*(\d+(?:\.\d+)*)/iu.exec(` ${pi.normalize('NFKC')}`)
  if (!match) return ''
  const parts = match[1].split('.').map(Number)
  if (parts.length < 2 || parts.some((part) => !Number.isSafeInteger(part))) return ''
  if (parts[0] >= 2000 && parts[0] < 2100) parts[0] -= 2000
  return `PI-${parts.join('.')}`
}
// The PI of a folder as written in the files ("PI-26.4" → "PI 26.4").
export const piOfFolder = (folder: string) => `PI ${folder.replace(/^PI-/, '')}`
export const folderPath = (folder: string) => `${storeRoot}/${folder}`
export const personPath = (folder: string, name: string) => { const slug = personFileName(name); return slug && folder ? `${folderPath(folder)}/${slug}.json` : '' }

// DSC-04: an e-mail address in a text is stored as "[e-mail address]".
const tightEmails = /[^\s@<>()[\]{}"',;:]+@[^\s@<>()[\]{}"',;:]+\.[^\s@<>()[\]{}"',;:]*[^\s@<>()[\]{}"',;:.]/g
// (the tight form first, so the brackets and punctuation around an address stay; then anything still shaped like one)
export const maskEmails = (text: string) => text.replace(tightEmails, emailMask).replace(emailsPattern, emailMask)
// DSC-03: a display name — 1 to 256 characters, trimmed, never an e-mail address.
export const isStoreName = (value: unknown): value is string => typeof value === 'string' && value.trim() === value && value.length >= 1 && value.length <= maxName && !emailPattern.test(value)
// DSC-05: the names a comment never carries into the store — none, the app's fallbacks "You" and "Unknown".
const usableAuthor = (name: string) => Boolean(name) && name !== 'You' && name !== 'Unknown'
const isDate = (value: unknown): value is string => typeof value === 'string' && value.length <= 40 && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(value) && Number.isFinite(Date.parse(value))
const isId = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0

export interface StoredReview {
  featureId: number; commentId: number; featureTitle: string; pi: string; by: string; written: string; updated?: string; text: string
  learnings?: string; struggles?: string; move?: string; moveValue?: MoveValue; movePi?: string; reviewMode?: string; remarks?: string; extra?: Record<string, string>; cut?: true
}
export interface RemovedReview { featureId: number; commentId: number; removedAt: string }
export type StoreEntry = StoredReview | RemovedReview
export interface PersonFile { schema: 1; kind: typeof personKind; person: string; pi: string; reviews: StoreEntry[] }
export const isMarker = (entry: StoreEntry): entry is RemovedReview => 'removedAt' in entry
export const pairKey = (entry: Pick<StoreEntry, 'featureId' | 'commentId'>) => `${entry.featureId}:${entry.commentId}`

const reviewKeys = ['featureId', 'commentId', 'featureTitle', 'pi', 'by', 'written', 'updated', 'text', 'learnings', 'struggles', 'move', 'moveValue', 'movePi', 'reviewMode', 'remarks', 'extra', 'cut']
const textKeys = ['learnings', 'struggles', 'move', 'movePi', 'reviewMode', 'remarks'] as const
const onlyKeys = (value: Record<string, unknown>, keys: readonly string[]) => Object.keys(value).every((key) => keys.includes(key))
const where = (entry: Record<string, unknown>) => `the review of #${String(entry.featureId)} (comment ${String(entry.commentId)})`
function entryProblem(value: unknown, folderPi: string): string {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return 'an entry is not a review'
  const entry = value as Record<string, unknown>
  if (!isId(entry.featureId) || !isId(entry.commentId)) return 'an entry has no usable Feature ID or comment ID'
  if ('removedAt' in entry) return onlyKeys(entry, ['featureId', 'commentId', 'removedAt']) && isDate(entry.removedAt) ? '' : `the removal of ${where(entry)} is not usable`
  if (!onlyKeys(entry, reviewKeys)) return `${where(entry)} holds a field the file does not have`
  if (typeof entry.pi !== 'string' || !samePiNumber(entry.pi, folderPi)) return `${where(entry)} is headed for another PI than the folder`
  if (typeof entry.featureTitle !== 'string' || entry.featureTitle.length > maxFeatureTitle) return `${where(entry)} has a Feature title of more than ${maxFeatureTitle} characters`
  if (!isStoreName(entry.by)) return `${where(entry)} does not name its author by a display name`
  if (!isDate(entry.written) || (entry.updated !== undefined && !isDate(entry.updated))) return `${where(entry)} has a date that is not valid`
  if (typeof entry.text !== 'string' || entry.text.length > maxText) return `${where(entry)} has a text of more than ${maxText.toLocaleString('en-US')} characters`
  for (const key of textKeys) if (entry[key] !== undefined && (typeof entry[key] !== 'string' || (entry[key] as string).length > maxText)) return `${where(entry)} has a field that is not usable`
  if (entry.moveValue !== undefined && entry.moveValue !== 'Yes' && entry.moveValue !== 'No' && entry.moveValue !== 'Partly') return `${where(entry)} has a Move value that is not usable`
  if (entry.extra !== undefined && (!entry.extra || typeof entry.extra !== 'object' || Array.isArray(entry.extra) || Object.entries(entry.extra).some(([key, text]) => key.length > 100 || typeof text !== 'string' || text.length > maxText))) return `${where(entry)} has fields of the form setup that are not usable`
  if (entry.cut !== undefined && entry.cut !== true) return `${where(entry)} has a cut mark that is not usable`
  const texts = [entry.featureTitle, entry.text, ...textKeys.map((key) => entry[key] as string | undefined), ...Object.values((entry.extra as Record<string, string> | undefined) ?? {})].filter((text): text is string => typeof text === 'string')
  if (texts.some((text) => emailPattern.test(text))) return `${where(entry)} holds an e-mail address`
  if (texts.some((text) => secretIn(text))) return `${where(entry)} holds text that looks like a secret`
  return ''
}
// DSC-03: a person's file read strictly — any problem throws with the reason (the file is then not used and never
// written over). folder: the folder it is in ("PI-26.4"), whose PI every entry must be headed for.
export function parsePersonFile(text: string, folder: string): PersonFile {
  if (bytesOf(text) > maxFileBytes) throw new Error(`it is larger than ${maxFileBytes.toLocaleString('en-US')} bytes`)
  let value: unknown
  try { value = JSON.parse(text) } catch { throw new Error('it is not valid JSON') }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('it is not a PI review file')
  const file = value as Record<string, unknown>
  if (file.schema !== 1 || file.kind !== personKind) throw new Error(`it is not a PI review file (schema 1, kind ${personKind})`)
  if (!onlyKeys(file, ['schema', 'kind', 'person', 'pi', 'reviews'])) throw new Error('it holds a field the file does not have')
  if (!isStoreName(file.person)) throw new Error('it does not name its person by a display name')
  const folderPi = piOfFolder(folder)
  if (typeof file.pi !== 'string' || !samePiNumber(file.pi, folderPi)) throw new Error(`it is for another PI than its folder (${folderPi})`)
  if (!Array.isArray(file.reviews)) throw new Error('it has no list of reviews')
  if (file.reviews.length > maxEntries) throw new Error(`it holds more than ${maxEntries} entries`)
  const seen = new Set<string>()
  for (const entry of file.reviews as unknown[]) {
    const problem = entryProblem(entry, folderPi)
    if (problem) throw new Error(problem)
    const key = pairKey(entry as StoreEntry)
    if (seen.has(key)) throw new Error(`it holds the review of #${(entry as StoreEntry).featureId} (comment ${(entry as StoreEntry).commentId}) twice`)
    seen.add(key)
  }
  return { schema: 1, kind: personKind, person: file.person, pi: file.pi, reviews: file.reviews as StoreEntry[] }
}
const ordered = (entry: StoreEntry): StoreEntry => isMarker(entry) ? { featureId: entry.featureId, commentId: entry.commentId, removedAt: entry.removedAt }
  : Object.fromEntries(reviewKeys.filter((key) => (entry as unknown as Record<string, unknown>)[key] !== undefined).map((key) => [key, (entry as unknown as Record<string, unknown>)[key]])) as unknown as StoredReview
const byPair = (a: StoreEntry, b: StoreEntry) => a.featureId - b.featureId || a.commentId - b.commentId
export const serializePersonFile = (file: PersonFile) => `${JSON.stringify({ schema: 1, kind: personKind, person: file.person, pi: file.pi, reviews: [...file.reviews].sort(byPair).map(ordered) }, null, 1)}\n`
// DSC-03: the limits of a file about to be saved — throws with the reason (the save is refused for that file).
export function checkLimits(file: PersonFile, path = 'The file'): string {
  const text = serializePersonFile(file)
  if (file.reviews.length > maxEntries || bytesOf(text) > maxFileBytes) throw new Error(`${path} would pass its limits (${maxEntries} entries, ${maxFileBytes.toLocaleString('en-US')} bytes): nothing was written to it.`)
  return text
}

// ---- Entries from comments (DSC-02, DSC-04) --------------------------------------------------------------------------
export type NotStored = 'no-name' | 'email-name' | 'secret' | 'no-date' | 'no-pi'
export const notStoredText: Record<NotStored, string> = { 'no-name': 'its author has no display name', 'email-name': 'its author’s name is an e-mail address', secret: 'its text looks like a secret', 'no-date': 'it has no valid date', 'no-pi': 'its heading names no PI number' }
// DSC-02, DSC-04: the entry of one headed review comment (null: not a PI review), or why it is not stored. The text is
// stored with its e-mail addresses masked, cut at 20,000 characters (cut: true), split with the form setup in use.
export function entryFromComment(comment: Pick<WorkItemComment, 'id' | 'text' | 'author' | 'date' | 'updated'>, feature: { id: number; title: string }, setup?: PiFormSetup): { entry: StoredReview } | { notStored: NotStored } | null {
  const heading = reviewHeadingIn(comment.text)
  if (!heading) return null
  const folder = piFolderOf(heading.pi)
  if (!folder) return { notStored: 'no-pi' }
  const by = (comment.author ?? '').trim()
  if (!usableAuthor(by) || by.length > maxName) return { notStored: 'no-name' }
  if (emailPattern.test(by)) return { notStored: 'email-name' }
  if (secretIn(comment.text) || secretIn(feature.title)) return { notStored: 'secret' }
  if (!isDate(comment.date) || (comment.updated && !isDate(comment.updated))) return { notStored: 'no-date' }
  const masked = maskEmails(comment.text)
  const split = reviewSplit(masked, setup)
  const cap = (text: string | undefined) => text === undefined ? undefined : capUnits(text, maxText)
  const extra = split.extra && Object.keys(split.extra).length ? Object.fromEntries(Object.entries(split.extra).map(([key, text]) => [capUnits(key, 100), capUnits(text, maxText)])) : undefined
  const review = split.reviewMode ?? split.review
  const entry: StoredReview = {
    featureId: feature.id, commentId: comment.id, featureTitle: capUnits(maskEmails(feature.title), maxFeatureTitle), pi: piOfFolder(folder), by, written: comment.date,
    ...(comment.updated ? { updated: comment.updated } : {}), text: capUnits(masked, maxText),
    ...(split.learnings ? { learnings: cap(split.learnings) } : {}), ...(split.struggles ? { struggles: cap(split.struggles) } : {}), ...(split.move ? { move: cap(split.move) } : {}),
    ...(split.moveValue ? { moveValue: split.moveValue } : {}), ...(split.movePi ? { movePi: split.movePi } : {}), ...(review ? { reviewMode: cap(review) } : {}), ...(split.remarks ? { remarks: cap(split.remarks) } : {}),
    ...(extra ? { extra } : {}), ...(masked.length > maxText ? { cut: true as const } : {}),
  }
  return { entry }
}

// ---- Merges (DSC-05, DSC-07, DSC-08) ---------------------------------------------------------------------------------
const stampOf = (entry: StoredReview) => { const time = Date.parse(entry.updated ?? entry.written); return Number.isFinite(time) ? time : -Infinity }
// One pair on both sides: a removal marker wins over an entry; otherwise the later "updated" (else "written") date; at
// the same date `mine` (the entry being saved).
export function pickEntry(theirs: StoreEntry | undefined, mine: StoreEntry): StoreEntry {
  if (!theirs) return mine
  if (isMarker(theirs)) return theirs
  if (isMarker(mine)) return mine
  return stampOf(mine) >= stampOf(theirs) ? mine : theirs
}
// DSC-05: entries merged by Feature ID + comment ID — every entry of either side kept; sorted by Feature and comment.
export function mergeEntries(theirs: readonly StoreEntry[], mine: readonly StoreEntry[]): StoreEntry[] {
  const out = new Map(theirs.map((entry) => [pairKey(entry), entry]))
  for (const entry of mine) out.set(pairKey(entry), pickEntry(out.get(pairKey(entry)), entry))
  return [...out.values()].sort(byPair)
}
// DSC-05: the queued save's merge (GIT-17) of a person's file — theirs read strictly (a file that cannot be used is never
// written over: the save is refused with the reason), both sides' entries kept, the limits checked. The base is not
// needed: entries are only added or replaced, and a removal is itself an entry (the marker).
const folderOfText = (text: string) => { try { const value = JSON.parse(text) as { pi?: unknown }; return typeof value.pi === 'string' ? piFolderOf(value.pi) : '' } catch { return '' } }
export const mergeStoreText: Merge = (_base, mineText, theirsText) => {
  if (/"kind"\s*:\s*"pi-review-checked"/.test(mineText)) return mergeCheckedText(_base, mineText, theirsText, true)
  const folder = folderOfText(mineText)
  const mine = parsePersonFile(mineText, folder)
  let theirs: PersonFile
  try { theirs = parsePersonFile(theirsText, folder) } catch (failure) { throw new Error(`The file in Git is not used (${failure instanceof Error ? failure.message : String(failure)}): nothing was written to it.`) }
  return checkLimits({ ...theirs, reviews: mergeEntries(theirs.reviews, mine.reviews) })
}

// ---- The check record (DSC-07) ---------------------------------------------------------------------------------------
export interface CheckedRecord { count?: number; changed: string; at: string; notStored?: number }
export interface CheckedFile { schema: 1; kind: typeof checkedKind; lastCheck?: { at: string; by?: string }; features: Record<string, CheckedRecord> }
export const emptyChecked = (): CheckedFile => ({ schema: 1, kind: checkedKind, features: {} })
export function parseChecked(text: string): CheckedFile {
  if (bytesOf(text) > maxFileBytes) throw new Error(`it is larger than ${maxFileBytes.toLocaleString('en-US')} bytes`)
  let value: unknown
  try { value = JSON.parse(text) } catch { throw new Error('it is not valid JSON') }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('it is not a check record')
  const file = value as Record<string, unknown>
  if (file.schema !== 1 || file.kind !== checkedKind || !onlyKeys(file, ['schema', 'kind', 'lastCheck', 'features'])) throw new Error(`it is not a check record (schema 1, kind ${checkedKind})`)
  const last = file.lastCheck as Record<string, unknown> | undefined
  if (last !== undefined && (!last || typeof last !== 'object' || Array.isArray(last) || !onlyKeys(last, ['at', 'by']) || !isDate(last.at) || (last.by !== undefined && !isStoreName(last.by)))) throw new Error('its last check is not usable')
  const features = file.features
  if (!features || typeof features !== 'object' || Array.isArray(features)) throw new Error('it has no Features')
  const entries = Object.entries(features as Record<string, unknown>)
  if (entries.length > maxCheckedFeatures) throw new Error(`it holds more than ${maxCheckedFeatures.toLocaleString('en-US')} Features`)
  for (const [id, record] of entries) {
    const entry = record as Record<string, unknown> | null
    if (!/^[1-9]\d{0,14}$/.test(id) || !entry || typeof entry !== 'object' || Array.isArray(entry) || !onlyKeys(entry, ['count', 'changed', 'at', 'notStored'])
      || (entry.count !== undefined && !(Number.isSafeInteger(entry.count) && (entry.count as number) >= 0)) || typeof entry.changed !== 'string' || entry.changed.length > 40 || !isDate(entry.at)
      || (entry.notStored !== undefined && !(Number.isSafeInteger(entry.notStored) && (entry.notStored as number) >= 0))) throw new Error(`the record of Feature ${id.slice(0, 20)} is not usable`)
  }
  return { schema: 1, kind: checkedKind, ...(last ? { lastCheck: { at: last.at as string, ...(last.by !== undefined ? { by: last.by as string } : {}) } } : {}), features: features as Record<string, CheckedRecord> }
}
export const serializeChecked = (file: CheckedFile) => `${JSON.stringify({ schema: 1, kind: checkedKind, ...(file.lastCheck ? { lastCheck: file.lastCheck } : {}), features: Object.fromEntries(Object.entries(file.features).sort(([a], [b]) => Number(a) - Number(b))) })}\n`
const later = (a: string | undefined, b: string | undefined) => (Date.parse(a ?? '') || 0) >= (Date.parse(b ?? '') || 0)
// DSC-07: merged per Feature (the later `at` wins; at the same time mine), the last check the later one.
export function mergeChecked(theirs: CheckedFile, mine: CheckedFile): CheckedFile {
  const features = { ...theirs.features }
  for (const [id, record] of Object.entries(mine.features)) if (!features[id] || later(record.at, features[id].at)) features[id] = record
  const lastCheck = !mine.lastCheck ? theirs.lastCheck : !theirs.lastCheck || later(mine.lastCheck.at, theirs.lastCheck.at) ? mine.lastCheck : theirs.lastCheck
  const merged: CheckedFile = { schema: 1, kind: checkedKind, ...(lastCheck ? { lastCheck } : {}), features }
  if (Object.keys(features).length > maxCheckedFeatures || bytesOf(serializeChecked(merged)) > maxFileBytes) throw new Error(`The check record would pass its limits (${maxCheckedFeatures.toLocaleString('en-US')} Features, ${maxFileBytes.toLocaleString('en-US')} bytes): nothing was written to it.`)
  return merged
}
export const mergeCheckedText: Merge = (_base, mineText, theirsText) => {
  let theirs: CheckedFile
  try { theirs = parseChecked(theirsText) } catch (failure) { throw new Error(`The check record in Git is not used (${failure instanceof Error ? failure.message : String(failure)}): nothing was written to it.`) }
  return serializeChecked(mergeChecked(theirs, parseChecked(mineText)))
}

// ---- The check plan (DSC-09, DSC-12) ---------------------------------------------------------------------------------
// Per Feature: 'read' — no record, or its fetched comment count or changed date differs from the record (a Feature
// without a count, from an older server, by its changed date only); 'empty' — fetched with a count of 0 and not recorded
// as such: recorded without a request (PIR-205); 'same' — nothing to do.
export type PlanStep = 'read' | 'empty' | 'same'
type PlanItem = Pick<AzureWorkItem, 'id'> & Partial<Pick<AzureWorkItem, 'commentCount' | 'changedDate'>>
export const changedSince = (item: PlanItem, record: CheckedRecord | undefined) => !record || (item.commentCount !== undefined && record.count !== item.commentCount) || (record.changed !== (item.changedDate ?? ''))
export function planStep(item: PlanItem, record: CheckedRecord | undefined): PlanStep {
  if (!changedSince(item, record)) return 'same'
  return item.commentCount === 0 ? 'empty' : 'read'
}
export function checkPlan<T extends PlanItem>(items: readonly T[], record: CheckedFile | null): { read: T[]; empty: T[]; same: T[] } {
  const plan = { read: [] as T[], empty: [] as T[], same: [] as T[] }
  for (const item of items) plan[planStep(item, record?.features[String(item.id)])].push(item)
  return plan
}
export const batchesOf = <T>(items: readonly T[], size = batchSize): T[][] => Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, (index + 1) * size))
// DSC-10: the weekly check is due when the last check is 7 days or more ago, or there is none.
export const weeklyDue = (record: CheckedFile | null, now: Date = new Date()) => !record?.lastCheck || now.getTime() - Date.parse(record.lastCheck.at) >= weekMs
// DSC-09: the Features the weekly check takes — those of the PIs PI Review offers (PIR-02, PIR-33) by PIR-03's rule.
export function weeklyFeatures(items: AzureWorkItem[], iterations: AzureIteration[] | null, start: string, absenceEpicId?: number): AzureWorkItem[] {
  const all = piOptions(iterations ?? [], items)
  const shown = piOptionsFrom(all, piCutoff(start, iterations, all)).shown
  return [...new Map(shown.flatMap((pi) => piFeatures(items, pi, { absenceEpicId })).map((item) => [item.id, item])).values()].sort((a, b) => a.id - b.id)
}

// ---- The store in memory (DSC-08) ------------------------------------------------------------------------------------
export interface StoredComment extends WorkItemComment { cut?: boolean; stored: true }
export interface FolderState { status: 'loading' | 'ready' | 'error'; error: string; problems: string[]; files: Map<string, PersonFile>; byFeature: Map<number, StoredReview[]>; unusable: number; tooMany: boolean }
interface CheckedState { status: 'loading' | 'ready' | 'error'; record: CheckedFile | null; problem: string }
export interface CheckProgress { done: number; total: number; firstTime: boolean }
let scope = ''
let folders = new Map<string, FolderState>()
let checked: CheckedState | null = null
let progressNow: CheckProgress | null = null
let version = 0
const listeners = new Set<() => void>()
const emit = () => { version += 1; for (const listener of listeners) listener() }
export const subscribeStore = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
export const storeVersion = () => version
const switchScope = (next: string) => { if (next !== scope) { scope = next; folders = new Map(); checked = null; progressNow = null } }
export const folderState = (folder: string) => folders.get(folder)
export const checkedState = () => checked
export const checkProgress = () => progressNow
// For tests: start from nothing.
export function resetStore() { scope = ''; folders = new Map(); checked = null; progressNow = null; emit() }

// DSC-08: the entries of the usable files combined — the same pair in two files counts once (pickEntry), a marker in any
// file removes it — and each Feature's reviews, newest first.
export function combineFiles(files: Iterable<PersonFile>): Map<number, StoredReview[]> {
  const pairs = new Map<string, StoreEntry>()
  for (const file of files) for (const entry of file.reviews) pairs.set(pairKey(entry), pickEntry(pairs.get(pairKey(entry)), entry))
  const out = new Map<number, StoredReview[]>()
  for (const entry of pairs.values()) if (!isMarker(entry)) out.set(entry.featureId, [...(out.get(entry.featureId) ?? []), entry])
  for (const list of out.values()) list.sort((a, b) => b.written.localeCompare(a.written) || b.commentId - a.commentId)
  return out
}
const withFiles = (files: Map<string, PersonFile>, problems: string[], tooMany = false): FolderState => ({ status: 'ready', error: '', problems, files, byFeature: combineFiles(files.values()), unusable: problems.length, tooMany })
// DSC-08: list the PI's folder and read its files (one listing, the files in a few batched reads); a file that breaks a
// rule is named with the reason and not used; more than 1,000 files: the PI's store is not used.
const loadingFolders = new Map<string, Promise<FolderState>>()
export function loadFolder(git: PiReviewGit, folder: string, { fresh = false } = {}): Promise<FolderState> {
  switchScope(git.scope)
  const key = `${scope}|${folder}`, running = loadingFolders.get(key)
  if (running && !fresh) return running
  const known = folders.get(folder)
  if (known && !fresh && known.status === 'ready') return Promise.resolve(known)
  const load = readFolder(git, folder, known).finally(() => { if (loadingFolders.get(key) === load) loadingFolders.delete(key) })
  loadingFolders.set(key, load)
  return load
}
async function readFolder(git: PiReviewGit, folder: string, known: FolderState | undefined): Promise<FolderState> {
  const at = scope
  if (!known || known.status === 'error') { folders.set(folder, { status: 'loading', error: '', problems: [], files: new Map(), byFeature: new Map(), unusable: 0, tooMany: false }); emit() }
  let state: FolderState
  try {
    const entries = (await git.list(folderPath(folder))).filter((entry) => entry.type === 'file' && /\.json$/.test(entry.name))
    if (entries.length > maxFolderFiles) state = { ...withFiles(new Map(), [`${folderPath(folder)} holds more than ${maxFolderFiles.toLocaleString('en-US')} files: the PI review store of ${piOfFolder(folder)} is not used.`], true) }
    else {
      const texts = await git.readBlobs(entries.map((entry) => entry.sha))
      const files = new Map<string, PersonFile>(), problems: string[] = []
      for (const entry of entries) {
        const path = `${folderPath(folder)}/${entry.name}`, text = texts.get(entry.sha)
        if (text == null) { problems.push(`${path} is not used: it could not be read.`); continue }
        try { files.set(path, parsePersonFile(text, folder)) } catch (failure) { problems.push(`${path} is not used: ${failure instanceof Error ? failure.message : String(failure)}.`) }
      }
      state = withFiles(files, problems)
    }
  } catch (failure) {
    state = { status: 'error', error: failure instanceof Error ? failure.message : String(failure), problems: [], files: new Map(), byFeature: new Map(), unusable: 0, tooMany: false }
  }
  if (at === scope) { folders.set(folder, state); emit() }
  return state
}
// DSC-07: the check record, read strictly (an unusable record counts as none and is reported; it is not written over).
let loadingChecked: { scope: string; load: Promise<CheckedState> } | null = null
export function loadChecked(git: PiReviewGit, { fresh = false } = {}): Promise<CheckedState> {
  switchScope(git.scope)
  if (loadingChecked?.scope === scope && !fresh) return loadingChecked.load
  if (checked && !fresh && checked.status === 'ready') return Promise.resolve(checked)
  const load = readChecked(git).finally(() => { if (loadingChecked?.load === load) loadingChecked = null })
  loadingChecked = { scope, load }
  return load
}
async function readChecked(git: PiReviewGit): Promise<CheckedState> {
  const at = scope
  if (!checked) { checked = { status: 'loading', record: null, problem: '' }; emit() }
  let next: CheckedState
  try {
    const { text } = await git.read(checkedPath)
    try { next = { status: 'ready', record: text ? parseChecked(text) : null, problem: '' } }
    catch (failure) { next = { status: 'ready', record: null, problem: `${checkedPath} is not used: ${failure instanceof Error ? failure.message : String(failure)}. The weekly check does not start until it is repaired; Check now still works.` } }
  } catch (failure) { next = { status: 'error', record: null, problem: `${checkedPath} could not be read: ${failure instanceof Error ? failure.message : String(failure)}` } }
  if (at === scope) { checked = next; emit() }
  return next
}
// A file written here (a post's save, a batch of the check) taken into the copy in memory; false when its folder is not
// in memory ready to take it (not read yet, or its read failed) — the caller then reads the folder again.
function takeWritten(path: string, text: string): boolean {
  const match = /^pi-review\/discussions\/(PI-[\d.]+)\/[^/]+\.json$/.exec(path)
  if (!match) { if (path === checkedPath) { try { checked = { status: 'ready', record: parseChecked(text), problem: '' } } catch { /* kept as it was */ } } return true }
  const state = folders.get(match[1])
  if (!state || state.status !== 'ready' || state.tooMany) return false
  try { const files = new Map(state.files); files.set(path, parsePersonFile(text, match[1])); folders.set(match[1], { ...state, files, byFeature: combineFiles(files.values()) }) } catch { /* kept as it was */ }
  return true
}

// DSC-08: a stored review as a comment of the pages (author = the display name, the dates as stored).
const asComments = new WeakMap<StoredReview, StoredComment>()
export function asComment(entry: StoredReview): StoredComment {
  const known = asComments.get(entry)
  if (known) return known
  const made: StoredComment = { id: entry.commentId, text: entry.text, author: entry.by, date: entry.written, ...(entry.updated ? { edited: true, updated: entry.updated } : {}), ...(entry.cut ? { cut: true } : {}), stored: true }
  asComments.set(entry, made)
  return made
}
// DSC-08: a Feature's review comments in the store, on or after "PI Review starts from"; undefined when the store does
// not cover it — not ready, not used (more than 1,000 files), a file of the PI that is not used (its reviews of this
// Feature may be in it: the stored list would be short, KB-279), or neither a stored review nor a check record for it (a
// Feature never checked) — such a Feature is read from Azure DevOps as before.
export function storedFor(folder: string, featureId: number, start: string): StoredComment[] | undefined {
  const state = folders.get(folder)
  if (!state || state.status !== 'ready' || state.tooMany || state.unusable > 0) return undefined
  const list = state.byFeature.get(featureId)
  if (!list && !checked?.record?.features[String(featureId)]) return undefined
  return commentsFrom((list ?? []).map(asComment), start).comments as StoredComment[]
}
// DSC-08: the comments a page uses for a Feature — the Discussion read in this page load when there is one (it is newer
// than the store; with a Discussion cut at 1,000 comments the stored reviews it does not hold are added, the later
// "updated" date winning), else the stored reviews; undefined: neither (not read, as before).
export function combinedComments(entry: Discussion | undefined, stored: StoredComment[] | undefined): WorkItemComment[] | undefined {
  if (entry?.state === 'done') {
    if (!entry.capped || !stored?.length) return entry.comments
    const byId = new Map(entry.comments.map((comment) => [comment.id, comment]))
    for (const comment of stored) { const read = byId.get(comment.id); if (!read || (comment.updated ?? comment.date) > (read.updated ?? read.date)) byId.set(comment.id, comment) }
    return [...byId.values()].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
  }
  return stored
}
// DSC-08: the hint of a Feature changed in Azure DevOps since its check, or never checked ('' when none).
export function changeHint(item: PlanItem, record: CheckedFile | null): string {
  const entry = record?.features[String(item.id)]
  if (!entry) return 'Not checked yet: a review written in Azure DevOps shows after the next check.'
  return changedSince(item, entry) ? `Changed in Azure DevOps since the check on ${formatDate(entry.at)}: a review written there shows after the next check.` : ''
}
// DSC-08: the table's status line.
export function storeStatusLine(items: readonly PlanItem[], record: CheckedFile | null): string {
  const changed = items.filter((item) => record?.features[String(item.id)] && changedSince(item, record.features[String(item.id)])).length
  const never = items.filter((item) => !record?.features[String(item.id)]).length
  return `Reviews from Git storage · ${record?.lastCheck ? `checked against Azure DevOps on ${formatDate(record.lastCheck.at)}` : 'not checked against Azure DevOps yet'} · ${plural(changed, 'Feature')} changed since${never ? ` · ${never.toLocaleString('en-US')} not checked yet` : ''}`
}
// DSC-11: "Last checked against Azure DevOps on {date} by {name}".
export const lastCheckedText = (record: CheckedFile | null) => record?.lastCheck ? `Last checked against Azure DevOps on ${formatDate(record.lastCheck.at)}${record.lastCheck.by ? ` by ${record.lastCheck.by}` : ''}` : 'Not checked against Azure DevOps yet'
// DSC-12: the line while the first check (the backfill) runs.
export const backfillText = (progress: CheckProgress) => `PI reviews are being stored in Git for the first time: ${progress.done.toLocaleString('en-US')} of ${progress.total.toLocaleString('en-US')} Features checked.`

// DSC-06, DSC-09: why the store is not used here ('' when it is), and why it cannot be written or checked.
export function storeOffReason(env: Pick<ReviewEnv, 'isSample' | 'reviewGit'> | null | undefined): string {
  if (!env) return 'The PI review store is not available here.'
  if (env.isSample) return 'Synthetic sample data is loaded: the PI reviews are not read from Git storage.'
  if (!env.reviewGit?.scope) return 'Git storage is not connected: the PI reviews are read from Azure DevOps.'
  return ''
}
export function checkBlock(env: Pick<ReviewEnv, 'isSample' | 'reviewGit' | 'viewingAs' | 'config' | 'pat'> | null | undefined): string {
  if (!env) return 'The PI review store is not available here.'
  if (env.isSample) return 'Synthetic sample data is loaded: the PI reviews are not checked.'
  if (env.viewingAs) return `Viewing as ${env.viewingAs}: the PI reviews are not checked.`
  if (!env.config || !env.pat.trim()) return 'Connect the Time Writing connection (with its PAT) to check the PI reviews.'
  if (!env.reviewGit?.scope) return 'Connect Git storage to check the PI reviews.'
  if (env.reviewGit.writeBlock) return env.reviewGit.writeBlock
  return ''
}

// DSC-08: the store for a page — loads the PI's folder and the check record when the page shows a PI.
export function usePiReviewStore(pi: string) {
  const env = useContext(ReviewEnvContext)
  useSyncExternalStore(subscribeStore, storeVersion)
  const git = env?.reviewGit, off = storeOffReason(env), folder = piFolderOf(pi.split('\\').pop() ?? pi)
  const key = !off && git ? `${git.scope}|${folder}` : ''
  useEffect(() => {
    if (!key || !git) return
    void loadChecked(git)
    if (folder) void loadFolder(git, folder)
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  const current = Boolean(key) && git?.scope === scope
  const state = current && folder ? folders.get(folder) : undefined
  const record = current ? checked?.record ?? null : null
  const ready = state?.status === 'ready' && !state.tooMany && checked?.status === 'ready'
  const problems = [...(state?.problems ?? []), ...(current && checked?.problem ? [checked.problem] : []), ...(state?.status === 'error' ? [`The PI reviews could not be read from Git storage (${state.error.replace(/\.$/, '')}): they are read from Azure DevOps as before.`] : [])]
  // PIR-232: settled — the store has said what it covers (ready, not used here, or its read failed / not usable): the
  // Features it does not cover can then be read from Azure DevOps; false while it is still loading.
  const settled = Boolean(off) || (Boolean(folder) && current && (ready || state?.status === 'error' || Boolean(state?.tooMany) || checked?.status === 'error'))
  return {
    off, ready, settled, folder, record, problems, progress: current ? progressNow : null,
    stored: (item: Pick<AzureWorkItem, 'id'>, start: string) => ready ? storedFor(folder, item.id, start) : undefined,
    hint: (item: PlanItem) => ready ? changeHint(item, record) : '',
  }
}

// ---- The check (DSC-09…DSC-13) ---------------------------------------------------------------------------------------
type ReadOne = (id: number) => Promise<{ comments: WorkItemComment[]; capped: boolean }>
export interface CheckInput {
  git: PiReviewGit; features: readonly AzureWorkItem[]; by: string; setup?: PiFormSetup; start: string
  read: ReadOne; rateWait: (failure: unknown) => number | null
  // weekly: sets lastCheck when it ends without a stop (DSC-10); a Check now or the Meeting's check never does (DSC-11).
  weekly?: boolean
  progress?: (text: string) => void; now?: () => Date; sleep?: (ms: number) => Promise<void>; concurrency?: number
}
export interface CheckResult { planned: number; read: number; empty: number; stored: number; markers: number; failed: number; notStored: { id: number; why: string }[]; stopped: '' | 'rate-limit' | 'access' | 'git'; error: string; commits: number; lastCheck: boolean; text: string; isFailed: boolean }
// DSC-09: an entry the check made from a comment of a Discussion read in full, over a marker of the same comment: the
// comment is in Azure DevOps, so the marker was written by mistake (e.g. from an out-of-date count of 0).
const revives = (current: StoreEntry | undefined, entry: StoreEntry) => Boolean(current) && isMarker(current!) && !isMarker(entry)
// The store holds a review (not a marker) of this Feature in a PI folder in memory.
const hasStoredReview = (id: number) => [...folders.values()].some((state) => state.status === 'ready' && state.byFeature.has(id))
const sameEntry = (a: StoreEntry | undefined, b: StoreEntry) => Boolean(a) && JSON.stringify(ordered(a!)) === JSON.stringify(ordered(b))
// DSC-09: one check — the plan against the record, then per batch of at most 50 Features: their Discussions read (6 at a
// time, the wait and stop of PIR-06), each headed review on or after the start filed under its author's file of its
// heading's PI, a stored entry whose comment is no longer in a Discussion read in full turned into a marker, and the
// files and the record written as ONE commit, each file merged against the branch at that commit. A stop or a failure
// keeps the batches written; the next check goes on from there (the record says what was checked).
export async function runCheck(input: CheckInput): Promise<CheckResult> {
  const { git, by, setup, start, read, rateWait, weekly = false, progress = () => undefined, now = () => new Date() } = input
  switchScope(git.scope)
  const recordState = await loadChecked(git, { fresh: true })
  if (recordState.status === 'error') throw new Error(recordState.problem)
  const recordUsable = !recordState.problem
  const plan = checkPlan(input.features, recordState.record)
  const todo = [...plan.read, ...plan.empty].sort((a, b) => a.id - b.id)
  const firstTime = !recordState.record?.lastCheck
  const result: CheckResult = { planned: todo.length, read: 0, empty: plan.empty.length, stored: 0, markers: 0, failed: 0, notStored: [], stopped: '', error: '', commits: 0, lastCheck: false, text: '', isFailed: false }
  // The stored entries of the Features to check, wherever they are filed (every PI folder of the store).
  const folderNames = todo.length ? (await git.list(storeRoot)).filter((entry) => entry.type === 'dir' && /^PI-\d+(?:\.\d+)*$/.test(entry.name)).map((entry) => entry.name) : []
  // DSC-09: read fresh (never the copy in memory, which may miss entries stored since by others); a folder that cannot
  // be compared — its read failed, more than 1,000 files, or a file not used — may hold entries of any Feature, so a
  // Feature whose stored entries would be compared is not recorded as checked while one exists (KB-287).
  const stores = new Map<string, FolderState>()
  for (const folder of folderNames) stores.set(folder, await loadFolder(git, folder, { fresh: true }))
  const notCompared = [...stores].flatMap(([folder, state]) => state.status !== 'ready' ? [`${folderPath(folder)} could not be read`] : state.tooMany ? [`${folderPath(folder)} holds more than ${maxFolderFiles.toLocaleString('en-US')} files`] : state.unusable ? [`${plural(state.unusable, 'file')} of ${folderPath(folder)} not used`] : [])
  const notComparedWhy = notCompared.length ? `not recorded as checked: ${notCompared.join(', ')}` : ''
  progressNow = { done: 0, total: todo.length, firstTime }
  emit()
  const total = todo.length, touched = new Set<string>()
  let done = 0
  try {
    const batches = batchesOf(todo)
    for (let index = 0; index < batches.length || (index === 0 && weekly); index++) {
      const batch = batches[index] ?? []
      const comments = new Map<number, { comments: WorkItemComment[]; capped: boolean }>()
      // DSC-09: a Feature fetched with a count of 0 is not read — unless the store holds reviews of it: then the count
      // of the last fetch is out of date (a review posted since), and only a read may say they were removed.
      const toRead = batch.filter((item) => item.commentCount !== 0 || hasStoredReview(item.id))
      result.empty -= toRead.filter((item) => item.commentCount === 0).length
      let bulk: BulkReadResult = { read: 0, failed: 0, unread: [], stopped: '' }
      if (toRead.length) {
        progress(`Checking PI reviews · ${done} of ${total}`)
        bulk = await readDiscussions(toRead.map((item) => item.id), read, { rateWait, concurrency: input.concurrency, sleep: input.sleep, onResult: (id, value) => { comments.set(id, value) }, onError: () => { result.failed += 1 }, onProgress: (count) => progress(`Checking PI reviews · ${done + count} of ${total}`), onWait: (seconds) => progress(`Checking PI reviews · ${done} of ${total} · Azure DevOps asked to wait ${seconds} s`) })
      }
      result.read += comments.size
      // The entries per file, the markers and the records of this batch.
      const writes = new Map<string, { folder: string; person: string; entries: StoreEntry[]; features: Set<number> }>()
      const add = (path: string, folder: string, person: string, entry: StoreEntry) => { const target = writes.get(path) ?? { folder, person, entries: [], features: new Set<number>() }; target.entries.push(entry); target.features.add(entry.featureId); writes.set(path, target) }
      const records: Record<string, CheckedRecord> = {}, stamp = now().toISOString()
      const checkedItems = batch.filter((item) => comments.has(item.id) || (item.commentCount === 0 && !toRead.includes(item)))
      for (const item of checkedItems) {
        const discussion = comments.get(item.id) ?? { comments: [], capped: false }
        let skipped = 0
        const kept = commentsFrom(discussion.comments, start).comments
        for (const comment of kept) {
          const made = entryFromComment(comment, item, setup)
          if (!made) continue
          if ('notStored' in made) { skipped += 1; result.notStored.push({ id: item.id, why: notStoredText[made.notStored] }); continue }
          const folder = piFolderOf(made.entry.pi), path = personPath(folder, made.entry.by)
          if (!path) { skipped += 1; result.notStored.push({ id: item.id, why: notStoredText['no-name'] }); continue }
          add(path, folder, made.entry.by, made.entry)
        }
        // Markers: a stored entry of this Feature (on or after the start) whose comment is no longer in the Discussion —
        // only from a Discussion read here in full, never from a count of 0 (a marker is permanent, DSC-05).
        if (comments.has(item.id) && !discussion.capped) {
          const present = new Set(discussion.comments.map((comment) => comment.id))
          for (const [folder, state] of stores) {
            if (state.status !== 'ready' || state.tooMany) continue
            for (const [path, file] of state.files) for (const entry of file.reviews) {
              if (entry.featureId !== item.id || isMarker(entry) || present.has(entry.commentId) || (start && entry.written.slice(0, 10) < start)) continue
              add(path, folder, file.person, { featureId: entry.featureId, commentId: entry.commentId, removedAt: stamp })
            }
          }
        }
        // DSC-09: compared against the store (a Discussion read in full, or a count of 0 not read) while a folder or file
        // of the store cannot be used: named, and left unchecked so the next check tries again (KB-287).
        if (notComparedWhy && !discussion.capped) { result.notStored.push({ id: item.id, why: notComparedWhy }); continue }
        records[String(item.id)] = { ...(item.commentCount !== undefined ? { count: item.commentCount } : {}), changed: item.changedDate ?? '', at: stamp, ...(skipped ? { notStored: skipped } : {}) }
      }
      const last = index >= batches.length - 1
      const setLast = weekly && last && !bulk.stopped
      if (writes.size || (recordUsable && (Object.keys(records).length || setLast))) {
        const message = `PI reviews: ${plural(checkedItems.length, 'Feature')} checked against Azure DevOps by ${messageName(by) || 'someone'}`
        let written: Record<string, string> = {}, counted = { stored: 0, markers: 0 }
        // DSC-09: the Features whose reviews could not be written at this commit (their file not used, or past its limits)
        // are not recorded as checked, so the next check reads them again (KB-280); kept per attempt, as a retry runs again.
        let lost: { id: number; why: string }[] = []
        await git.commit(async (commit) => {
          written = {}; counted = { stored: 0, markers: 0 }; lost = []
          for (const [path, target] of writes) {
            const before = await git.readAt(path, commit)
            let file: PersonFile
            try { file = before ? parsePersonFile(before, target.folder) : { schema: 1, kind: personKind, person: target.person, pi: piOfFolder(target.folder), reviews: [] } }
            catch (failure) { for (const id of target.features) lost.push({ id, why: `${path} is not used (${failure instanceof Error ? failure.message : String(failure)})` }); continue }
            const current = new Map(file.reviews.map((entry) => [pairKey(entry), entry]))
            const changes = target.entries.filter((entry) => { const now = current.get(pairKey(entry)); const merged = revives(now, entry) ? entry : pickEntry(now, entry); return merged === entry && !sameEntry(now, entry) })
            if (!changes.length) continue
            // DSC-09: the comment of a marker is in the Discussion just read — the marker was wrong and the entry replaces it.
            const revived = new Set(changes.filter((entry) => revives(current.get(pairKey(entry)), entry)).map(pairKey))
            let text: string
            try { text = checkLimits({ ...file, reviews: mergeEntries(file.reviews.filter((entry) => !revived.has(pairKey(entry))), changes) }, path) } catch (failure) { for (const id of target.features) lost.push({ id, why: failure instanceof Error ? failure.message : String(failure) }); continue }
            // DSC-03: read back as the pages read it — a file the strict read would refuse is not written (KB-288).
            try { parsePersonFile(text, target.folder) } catch (failure) { for (const id of target.features) lost.push({ id, why: `${path} would not be usable (${failure instanceof Error ? failure.message : String(failure)}): nothing was written to it` }); continue }
            written[path] = text
            for (const entry of changes) counted[isMarker(entry) ? 'markers' : 'stored'] += 1
          }
          if (recordUsable) {
            const before = await git.readAt(checkedPath, commit)
            let theirs = emptyChecked()
            if (before) { try { theirs = parseChecked(before) } catch (failure) { throw new Error(`${checkedPath} is not used (${failure instanceof Error ? failure.message : String(failure)}): nothing was written to it.`) } }
            const notWritten = new Set(lost.map((entry) => String(entry.id)))
            const mine: CheckedFile = { schema: 1, kind: checkedKind, features: Object.fromEntries(Object.entries(records).filter(([id]) => !notWritten.has(id))), ...(setLast ? { lastCheck: { at: stamp, ...(isStoreName(by) ? { by } : {}) } } : {}) }
            written[checkedPath] = serializeChecked(mergeChecked(theirs, mine))
          }
          return { files: written, message }
        })
        result.commits += 1
        result.notStored.push(...lost)
        result.stored += counted.stored; result.markers += counted.markers
        for (const [path, text] of Object.entries(written)) { const folder = /^pi-review\/discussions\/(PI-[\d.]+)\//.exec(path)?.[1]; if (!takeWritten(path, text) && folder) touched.add(folder) }
        if (setLast) result.lastCheck = true
      }
      done += batch.length
      progressNow = { done, total, firstTime }
      emit()
      if (bulk.stopped) { result.stopped = bulk.stopped; break }
      if (index >= batches.length - 1) break
    }
  } catch (failure) {
    result.stopped = 'git'
    result.error = failure instanceof Error ? failure.message : String(failure)
  } finally {
    progressNow = null
    emit()
  }
  // A folder the check wrote to that was not in memory ready to take it: read in, so the pages show what it wrote.
  await Promise.all([...touched].map((folder) => loadFolder(git, folder, { fresh: true }).catch(() => undefined)))
  result.text = checkResultText(result, recordState.problem)
  result.isFailed = Boolean(result.stopped) || result.failed > 0
  return result
}
// DSC-09: the result line — the Features read, the reviews stored, the markers written, the Features not stored and why
// (never the text of a review).
export function checkResultText(result: Omit<CheckResult, 'text' | 'isFailed'>, recordProblem = ''): string {
  const parts = [`${plural(result.planned, 'Feature')} changed since the last check`, `${plural(result.read, 'Discussion')} read`, `${plural(result.stored, 'review')} stored`, `${plural(result.markers, 'removal')} marked`]
  if (result.empty) parts.push(`${plural(result.empty, 'Feature')} without comments recorded`)
  const notStored = [...new Map(result.notStored.map((entry) => [`${entry.id}|${entry.why}`, entry])).values()]
  const tail = [
    notStored.length ? `Not stored: ${notStored.slice(0, 10).map((entry) => `#${entry.id} (${entry.why})`).join(', ')}${notStored.length > 10 ? ` and ${notStored.length - 10} more` : ''}.` : '',
    result.failed ? `${plural(result.failed, 'Discussion')} could not be read: checked again next time.` : '',
    result.stopped === 'rate-limit' ? 'Stopped: Azure DevOps kept limiting requests. The next check goes on from here.' : '',
    result.stopped === 'access' ? 'Stopped: Azure DevOps refused the read. Check the PAT (Work Items, Read).' : '',
    result.stopped === 'git' ? `Stopped: the PI reviews could not be saved to Git (${result.error.replace(/\.$/, '')}). The batches saved before are kept; the next check goes on from there.` : '',
    recordProblem ? `${recordProblem} The check record was not written.` : '',
  ].filter(Boolean)
  return `${parts.join(' · ')}.${tail.length ? ` ${tail.join(' ')}` : ''}`
}

// A display name in a commit message: brackets and angle brackets taken out, so it cannot stop or mimic the saver tag
// of GIT-22 ("[by {name} <{e-mail}>]").
const messageName = (name: string) => name.replace(/[[\]<>]/g, '').replace(/\s+/g, ' ').trim()

// ---- The save after a post (DSC-05, DSC-06) --------------------------------------------------------------------------
export interface PostedReview { item: Pick<AzureWorkItem, 'id' | 'key' | 'title'>; commentId: number; text: string }
// DSC-05: the entries of the reviews just posted or edited, written into the poster's own file of the review's PI —
// the comment as read back from Azure DevOps (its author's display name and dates), else built from the text posted
// with the app's known display name of the person; never "You" or an e-mail address. One queued, merged save per file
// ("PI review: #{id} by {name}", bulk "PI reviews: {n} by {name}"). Returns the sentence for the job; never throws.
export async function saveAfterPost(env: ReviewEnv, posted: readonly PostedReview[], { readBack }: { readBack?: (item: PostedReview['item']) => Promise<void> } = {}): Promise<{ text: string; failed: boolean }> {
  const git = env.reviewGit
  if (!git?.scope || env.isSample) return { text: '', failed: false }
  if (env.viewingAs) return { text: '', failed: false }
  if (git.writeBlock) return { text: ` Not stored in Git (${git.writeBlock.replace(/\.$/, '')}): the review is in Azure DevOps and the next check stores it.`, failed: false }
  const files = new Map<string, { folder: string; entries: StoredReview[]; ids: number[]; person: string }>()
  const skipped: string[] = []
  for (const one of posted) {
    let comment = commentIn(one)
    if (!comment && readBack) { try { await readBack(one.item) } catch { /* built from the text below */ } comment = commentIn(one) }
    const name = (comment?.author && usableAuthor(comment.author) ? comment.author : env.name ?? '').trim()
    // DSC-05 (KB-285): a comment read back without a usable author name is stored under the poster's known display name.
    const made = entryFromComment(comment ? { ...comment, author: name } : { id: one.commentId, text: commentText(one.text), author: name, date: new Date().toISOString() }, { id: one.item.id, title: one.item.title }, env.formSetup)
    if (!made) { skipped.push(`#${one.item.id}: the review has no heading`); continue }
    if ('notStored' in made) { skipped.push(`#${one.item.id}: ${notStoredText[made.notStored]}`); continue }
    const entry = comment ? made.entry : { ...made.entry, by: name }
    const folder = piFolderOf(entry.pi), path = personPath(folder, entry.by)
    if (!path) { skipped.push(`#${one.item.id}: ${notStoredText['no-name']}`); continue }
    const target = files.get(path) ?? { folder, entries: [], ids: [], person: entry.by }
    target.entries.push(entry); target.ids.push(one.item.id); files.set(path, target)
  }
  const saved: string[] = [], failed: string[] = []
  for (const [path, target] of files) {
    try {
      // DSC-06: nothing is written before the store's files of the PI were read (a file that cannot be used is not
      // written over: the queued save's merge reads it again strictly).
      const state = await loadFolder(git, target.folder)
      if (state.status !== 'ready') throw new Error(`the PI review store of ${piOfFolder(target.folder)} could not be read (${state.error.replace(/\.$/, '')})`)
      if (state.tooMany) throw new Error(state.problems[0] ?? 'the folder holds too many files')
      const own = state.files.get(path)
      const text = checkLimits({ schema: 1, kind: personKind, person: own?.person ?? target.person, pi: piOfFolder(target.folder), reviews: mergeEntries(own?.reviews ?? [], target.entries) }, path)
      const message = target.entries.length === 1 ? `PI review: #${target.ids[0]} by ${messageName(target.person)}` : `PI reviews: ${target.entries.length} by ${messageName(target.person)}`
      const result = await git.queue(path, text, message)
      takeWritten(path, result.text)
      emit()
      saved.push(path)
    } catch (failure) { failed.push(`${path}: ${(failure instanceof Error ? failure.message : String(failure)).replace(/\.$/, '')}`) }
  }
  const parts = [
    saved.length ? ` Stored in Git (${saved.join(', ')}).` : '',
    failed.length ? ` Not stored in Git (${failed.join('; ')}): the review is in Azure DevOps and the next check stores it.` : '',
    skipped.length ? ` Not stored in Git (${skipped.join('; ')}).` : '',
  ]
  return { text: parts.join(''), failed: failed.length > 0 }
}
function commentIn(one: PostedReview): WorkItemComment | undefined {
  const entry = discussionOf(one.item.key)
  return entry?.state === 'done' ? entry.comments.find((comment) => comment.id === one.commentId) : undefined
}

// ---- The weekly start, Check now and the Meeting (DSC-10, DSC-11, DSC-13) --------------------------------------------
export const checkJobKey = 'pireview:store-check'
export const checkJobLabel = 'Checking PI reviews'
// DSC-10: started by the app, once per page load, on any page — reads the record and starts the check in the background
// when the last one is 7 days old or more (or there is none). Not while the record cannot be used: a check could never
// write its lastCheck, so every start would read every Discussion again (KB-281); the pages name the file and why.
// Returns whether it started.
export async function startWeeklyCheck(env: ReviewEnv, deps: { absenceEpicId?: number; iterations: () => Promise<AzureIteration[] | null>; read: ReadOne; rateWait: (failure: unknown) => number | null; run: (key: string, label: string, work: (progress: (text: string) => void) => Promise<{ text: string; failed?: boolean }>) => boolean; now?: () => Date }): Promise<boolean> {
  if (checkBlock(env) || !env.reviewGit) return false
  const git = env.reviewGit
  const state = await loadChecked(git, { fresh: true })
  if (state.status !== 'ready' || state.problem || !weeklyDue(state.record, deps.now?.() ?? new Date())) return false
  return deps.run(checkJobKey, checkJobLabel, async (progress) => {
    progress('Checking PI reviews · reading the PIs…')
    const iterations = await deps.iterations().catch(() => null)
    const start = reviewStartOf(env.formSetup)
    const features = weeklyFeatures(env.items, iterations, start, deps.absenceEpicId)
    const result = await runCheck({ git, features, by: env.name ?? '', setup: env.formSetup, start, read: deps.read, rateWait: deps.rateWait, weekly: true, progress, now: deps.now })
    return { text: `Weekly check: ${result.text}`, failed: result.isFailed }
  })
}
// DSC-11: Check now — the same check for the given Features (the person's own), never changing lastCheck.at.
export async function checkFeatures(env: ReviewEnv, features: readonly AzureWorkItem[], deps: { read: ReadOne; rateWait: (failure: unknown) => number | null; progress?: (text: string) => void; now?: () => Date }): Promise<CheckResult> {
  const block = checkBlock(env)
  if (block || !env.reviewGit) throw new Error(block || 'Connect Git storage to check the PI reviews.')
  return runCheck({ git: env.reviewGit, features, by: env.name ?? '', setup: env.formSetup, start: reviewStartOf(env.formSetup), read: deps.read, rateWait: deps.rateWait, progress: deps.progress, now: deps.now })
}
// DSC-13: the Meeting's hooks — check its own Features first (when the check can run), then take each Feature's reviews
// from the store combined with the Discussions read in this page load.
export interface MeetingStore { check: (items: readonly AzureWorkItem[], progress: (text: string) => void) => Promise<string>; discussionOf: (key: string) => Discussion | undefined; covers: (item: AzureWorkItem) => boolean }
export function meetingStore(env: ReviewEnv, pi: string, start: string, deps: { read: ReadOne; rateWait: (failure: unknown) => number | null }): MeetingStore | undefined {
  if (storeOffReason(env) || !env.reviewGit) return undefined
  const git = env.reviewGit, folder = piFolderOf(pi.split('\\').pop() ?? pi), byKey = new Map(env.items.map((item) => [item.key, item]))
  const stored = (key: string) => { const item = byKey.get(key); return item && folders.get(folder)?.status === 'ready' ? storedFor(folder, item.id, start) : undefined }
  return {
    async check(items, progress) {
      await Promise.all([loadChecked(git), loadFolder(git, folder)])
      const block = checkBlock(env)
      const changed = () => items.filter((item) => changeHint(item, checked?.record ?? null)).length
      if (block) { const count = changed(); return count ? ` ${plural(count, 'Feature')} changed since their check (${block.replace(/\.$/, '')}): their reviews are from the store.` : '' }
      try {
        const result = await runCheck({ git, features: items, by: env.name ?? '', setup: env.formSetup, start, read: deps.read, rateWait: deps.rateWait, progress })
        if (!result.stopped) return result.planned ? ` Checked ${plural(result.planned, 'Feature')} changed since their check (${plural(result.stored, 'review')} stored).` : ''
        return ` The check stopped (${result.text}) ${plural(changed(), 'Feature')} changed since their check.`
      } catch (failure) { return ` The check could not run (${failure instanceof Error ? failure.message : String(failure)}): ${plural(changed(), 'Feature')} changed since their check.` }
    },
    discussionOf(key) {
      const real = discussionOf(key), comments = combinedComments(real, stored(key))
      if (!comments) return real
      return real?.state === 'done' && comments === real.comments ? real : { state: 'done', comments, capped: false, readAt: checked?.record?.lastCheck?.at ?? new Date().toISOString(), from: start, ignored: 0 }
    },
    covers: (item) => discussionOf(item.key)?.state === 'done' || Boolean(stored(item.key)),
  }
}
