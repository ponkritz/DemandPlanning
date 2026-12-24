// PI Review (PIR-01…PIR-15): the PIs to choose from and the default one, the Features of a PI, the Discussions of
// those Features read from Azure DevOps and their latest comment split by its headings (or, without one, suggested by
// keywords) — kept in this page load's memory only (nothing is written to Git or IndexedDB; the only write to Azure
// DevOps is a review posted as a new comment, piReviewPost.ts, PIR-13).
import { currentIterationPairs, type AzureIteration } from './azureRead.ts'
import { laterPi, piName, piPathOf } from './myWork.ts'
import type { AzureWorkItem } from './domain'
import type { WorkItemComment } from './azureDevOps.ts'
import type { PiFormSetup } from './piReviewSetup.ts'
import { commentText } from './workItemEdit.ts'

const lower = (value: string) => value.toLowerCase()
const isRemoved = (item: Pick<AzureWorkItem, 'state'>) => item.state.trim().toLowerCase() === 'removed'
// PIR-253 (LIM-574): a Feature in the State New (trimmed, letter case ignored) is not due a PI review — left out of PI Review.
export const isNew = (item: Pick<AzureWorkItem, 'state'>) => item.state.trim().toLowerCase() === 'new'
export const samePi = (a: string | undefined, b: string | undefined) => Boolean(a && b && lower(a) === lower(b))
export const piLabel = (path: string) => piName(path)

// PIR-02: the PIs of the Time Writing connection's iteration tree and of the fetched QMS-0025 items (so the list works
// offline), merged ignoring letter case (the iteration tree's spelling first) and sorted newest first.
export function piOptions(iterations: AzureIteration[], items: Pick<AzureWorkItem, 'iterationPath'>[]): string[] {
  const found = new Map<string, string>()
  for (const path of [...iterations.map((iteration) => iteration.path), ...items.map((item) => item.iterationPath)]) {
    const pi = piPathOf(path)
    if (pi && !found.has(lower(pi))) found.set(lower(pi), pi)
  }
  return [...found.values()].sort((a, b) => laterPi(a, b) ? -1 : laterPi(b, a) ? 1 : a.localeCompare(b))
}

// PIR-02: the PI chosen when the page opens. The current PI by the Sprint dates (UTC, currentIterationPairs); two
// current PIs (overlapping) choose nothing; without the iterations (not read, or no dates covering today) the latest PI
// with Features (PIR-253: not Removed, not New), saying so.
export type PiDefault = { pi: string; why: 'current' | 'fallback'; note: string } | { pi: ''; why: 'overlap' | 'none'; note: string }
export function defaultPi(iterations: AzureIteration[] | null, items: Pick<AzureWorkItem, 'iterationPath' | 'workItemType' | 'state'>[], now = new Date(), readProblem = ''): PiDefault {
  if (iterations) {
    const current = new Map<string, string>()
    for (const pair of currentIterationPairs(iterations, now)) { const pi = piPathOf(pair.sprint.path) ?? piPathOf(pair.pi.path) ?? pair.pi.path; current.set(lower(pi), pi) }
    if (current.size === 1) return { pi: [...current.values()][0], why: 'current', note: '' }
    if (current.size > 1) return { pi: '', why: 'overlap', note: `${current.size} PIs are current at the same time (${[...current.values()].map(piLabel).join(', ')}): choose the PI to review.` }
  }
  const withFeatures = piOptions([], items.filter((item) => item.workItemType === 'Feature' && !isRemoved(item) && !isNew(item)))
  const reason = iterations ? 'No PI has Sprint dates covering today' : `The PIs could not be read from Azure DevOps${readProblem ? ` (${readProblem.replace(/\.$/, '')})` : ''}`
  if (!withFeatures.length) return { pi: '', why: 'none', note: `${reason}, and no fetched Feature is in a PI: choose a PI.` }
  return { pi: withFeatures[0], why: 'fallback', note: `${reason}: showing the latest PI with Features, ${piLabel(withFeatures[0])}.` }
}

// The Feature's Epic: the nearest Epic above it in the fetched data.
export function epicOf(items: AzureWorkItem[], item: AzureWorkItem, byId = new Map(items.map((entry) => [entry.id, entry]))) {
  const seen = new Set<number>()
  for (let current = item.parentId == null ? undefined : byId.get(item.parentId); current && !seen.has(current.id); current = current.parentId == null ? undefined : byId.get(current.parentId)) {
    if (current.workItemType === 'Epic') return current
    seen.add(current.id)
  }
  return undefined
}

// PIR-03: the Features of a PI — a Feature whose Iteration Path is in the PI (ignoring letter case); with
// withStories also a Feature with a User Story (not Removed) in the PI. Removed Features, New Features (PIR-253) and
// those under the absence Epic are left out (reviewableFeature). Sorted by ID.
export function piFeatures(items: AzureWorkItem[], pi: string, { absenceEpicId, withStories = false }: { absenceEpicId?: number; withStories?: boolean } = {}): AzureWorkItem[] {
  if (!pi) return []
  const counted = reviewableFeature(items, absenceEpicId)
  const inPi = (item: AzureWorkItem) => samePi(piPathOf(item.iterationPath), pi)
  const storyFeatures = new Set(withStories ? items.filter((item) => item.workItemType === 'User Story' && !isRemoved(item) && item.parentId != null && inPi(item)).map((item) => item.parentId!) : [])
  return items.filter((item) => counted(item) && (inPi(item) || storyFeatures.has(item.id))).sort((a, b) => a.id - b.id)
}
// PIR-211: the State filter of PI Review and My PI Review — the options are the distinct Azure DevOps States of the
// Features listed, sorted; nothing chosen keeps every Feature, otherwise only those in a chosen State.
export const stateOptionsOf = (items: readonly AzureWorkItem[]): [string, string][] => [...new Set(items.map((item) => item.state))].sort().map((state) => [state, state])
export const inStates = <T extends AzureWorkItem>(items: readonly T[], states: readonly string[]): T[] => states.length ? items.filter((item) => states.includes(item.state)) : [...items]
// PIR-212: My PI Review's review filter ("My review" / "Their review") — the review status of each Feature listed, as the
// column shows it, in a fixed order (Reviewed first, then what still needs a review, then the Discussions not read):
// "Not reviewed" is none yet; a review for another PI only is its own option (its Pill reads Not reviewed, its hint the
// PI); a Discussion not read (an error, or not read yet) is "Not read"; a read still running "Reading…". The options are
// the statuses present; nothing chosen keeps every Feature, otherwise only those with a chosen status.
export type ReviewStatusState = 'unread' | 'loading' | 'error' | 'none' | 'reviewed' | 'other'
const reviewFilterOrder = ['reviewed', 'none', 'other', 'unread', 'loading'] as const
export type ReviewFilterKey = typeof reviewFilterOrder[number]
export const reviewFilterLabels: Record<ReviewFilterKey, string> = { reviewed: 'Reviewed', none: 'Not reviewed', other: 'Not reviewed — review for another PI', unread: 'Not read', loading: 'Reading…' }
export const reviewFilterKeyOf = (state: ReviewStatusState): ReviewFilterKey => state === 'error' ? 'unread' : state
export const reviewOptionsOf = (states: readonly ReviewStatusState[]): [string, string][] => { const present = new Set(states.map(reviewFilterKeyOf)); return reviewFilterOrder.filter((key) => present.has(key)).map((key) => [key, reviewFilterLabels[key]]) }
export const inReviews = <T>(items: readonly T[], stateOf: (item: T) => ReviewStatusState, chosen: readonly string[]): T[] => chosen.length ? items.filter((item) => chosen.includes(reviewFilterKeyOf(stateOf(item)))) : [...items]
// PIR-03 (PIR-91 uses it too): a Feature that can be counted in a PI at all — a Feature, not Removed, not New
// (PIR-253), not under the absence Epic.
export function reviewableFeature(items: AzureWorkItem[], absenceEpicId?: number): (item: AzureWorkItem) => boolean {
  const byId = new Map(items.map((item) => [item.id, item]))
  const underAbsence = (item: AzureWorkItem) => { if (absenceEpicId == null) return false; const seen = new Set<number>(); for (let current: AzureWorkItem | undefined = item; current && !seen.has(current.id); current = current.parentId == null ? undefined : byId.get(current.parentId)) { if (current.id === absenceEpicId) return true; seen.add(current.id) } return false }
  return (item) => item.workItemType === 'Feature' && !isRemoved(item) && !isNew(item) && !underAbsence(item)
}

// PIR-33: the comments on or after "PI Review starts from" (its UTC day compared with the date, YYYY-MM-DD) — a comment
// written before it, or with an unreadable date, is ignored; ignored counts them. No date: every comment.
export function commentsFrom(comments: readonly WorkItemComment[], start: string): { comments: WorkItemComment[]; ignored: number } {
  if (!start) return { comments: [...comments], ignored: 0 }
  const kept = comments.filter((comment) => { const time = Date.parse(comment.date); return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) >= start })
  return { comments: kept, ignored: comments.length - kept.length }
}

// The Discussions read so far, by work item key, for this page load only (PIR-05, PIR-06): never stored.
// PIR-33: comments — only those on or after the start date in use when they were read (from); ignored — how many before it.
// KB-140: since — when the read started (ms), so a read that never answers shows Not read with Retry (discussionStuck).
export type Discussion = { state: 'loading'; since?: number } | { state: 'done'; comments: WorkItemComment[]; capped: boolean; readAt: string; from?: string; ignored?: number } | { state: 'error'; error: string }
const discussions = new Map<string, Discussion>()
const listeners = new Set<() => void>()
let version = 0
// PIR-33: the start date the Discussions are read with (set from the form setup in use, App); a change forgets those read
// before, so every page reads them again with the new date.
// PIR-33: the default start date, PI 26.4 the first PI shown.
export const defaultReviewStart = '2026-09-21'
let discussionStart = defaultReviewStart
export const discussionsFrom = () => discussionStart
export function setDiscussionsFrom(start: string) { if (start === discussionStart) return; discussionStart = start; clearDiscussions() }
export const discussionOf = (key: string) => discussions.get(key)
export const discussionsVersion = () => version
export function subscribeDiscussions(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } }
export function setDiscussion(key: string, value: Discussion | undefined) { if (value) discussions.set(key, value); else discussions.delete(key); version += 1; for (const listener of listeners) listener() }
export function clearDiscussions() { discussions.clear(); version += 1; for (const listener of listeners) listener() }
// KB-140 (PIR-17): a read still 'loading' after this long (two request timeouts of 45 s) is shown as Not read with Retry.
export const discussionStuckAfterMs = 90_000
export const discussionStuck = (entry: Discussion | undefined, now: number = Date.now()) => entry?.state === 'loading' && entry.since != null && now - entry.since >= discussionStuckAfterMs

// PIR-06: read the Discussions of several Features, `concurrency` (3) at a time. When Azure DevOps asks to slow down
// (429, rateWait gives the Retry-After seconds) the read waits (at most 60 s) and tries that Feature once more; a second
// 429 stops the whole read, the rest left unread for the next run. A rejected PAT or refused access stops it too; any
// other error is kept for that Feature and the read goes on. Each result is handed over as it comes (kept by the caller).
export interface BulkReadResult { read: number; failed: number; unread: number[]; stopped: '' | 'rate-limit' | 'access' }
// PIR-06: the progress line while Azure DevOps has asked to slow down (429) and the read waits.
export const waitingText = (done: number, total: number, seconds: number) => `Reading Discussions · ${done} of ${total} · Azure DevOps asked to wait ${seconds} s`
// PIR-06: how many Discussions are read at the same time (writes stay 3 at a time, PIR-80).
export const discussionReadsAtOnce = 6
export async function readDiscussions<T>(ids: number[], read: (id: number) => Promise<T>, { concurrency = discussionReadsAtOnce, rateWait, sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)), onResult, onError, onProgress, onWait, maxWaitSeconds = 60 }: {
  concurrency?: number; rateWait: (failure: unknown) => number | null; sleep?: (ms: number) => Promise<void>
  onResult?: (id: number, value: T) => void; onError?: (id: number, failure: unknown) => void; onProgress?: (done: number, total: number) => void; maxWaitSeconds?: number
  // PIR-06: Azure DevOps asked to slow down — the seconds waited, so the progress line can say so.
  onWait?: (seconds: number) => void
}): Promise<BulkReadResult> {
  const queue = [...ids], unread: number[] = []
  let done = 0, failed = 0, stopped: BulkReadResult['stopped'] = ''
  const accessProblem = (failure: unknown) => /PAT (was )?rejected|Access denied/i.test(failure instanceof Error ? failure.message : String(failure))
  async function worker() {
    while (queue.length && !stopped) {
      const id = queue.shift()!
      for (let attempt = 0; ; attempt += 1) {
        try { const value = await read(id); done += 1; onResult?.(id, value); break }
        catch (failure) {
          const wait = rateWait(failure)
          if (wait != null && attempt === 0 && !stopped) { const seconds = Math.min(Math.max(wait, 1), maxWaitSeconds); onWait?.(seconds); await sleep(seconds * 1000); if (!stopped) continue }
          if (wait != null || stopped) { stopped ||= 'rate-limit'; unread.push(id); break }
          if (accessProblem(failure)) { stopped = 'access'; unread.push(id); onError?.(id, failure); break }
          done += 1; failed += 1; onError?.(id, failure); break
        }
      }
      onProgress?.(done, ids.length)
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, ids.length)) }, worker))
  return { read: done - failed, failed, unread: [...unread, ...queue].sort((a, b) => a - b), stopped }
}

// PIR-48: every PI review comment the app posts starts with the heading "Feature Review for
// PI 26.4" — the reviewed PI written as the field headings write it ("Learnings of PI 26.4:"). PIR-49: a Discussion
// comment is a PI review ONLY when it starts with that heading, and it counts for the PI the heading names only. The
// heading is matched tolerantly: the first non-empty line of the comment (as plain text: Azure DevOps' <div>, <p>, <b>,
// <br> and entities taken out), letter case and spaces ignored, an optional bullet, "#" or bold (** __) before it, the
// PI written "PI 26.4", "PI26.4", "PI-26.4" or "PI 2026.4", an optional colon after it (text after the colon belongs to
// the review). The words and a PI number are required: "Feature Review" alone, or "Feature Review for PI 26.4 was
// postponed", is no heading. PIR-50: a comment without it does not count, whatever its date (old reviews included).
export const reviewHeadingWords = 'Feature Review for'
// PIR-50: the sentence where "Not reviewed" and the review columns are explained (the pages' Info and column hints).
export const reviewHeadingNote = 'Only comments headed “Feature Review for PI …” count as a PI review: a comment without that heading — older reviews included, whatever their date — does not, so its Feature shows as Not reviewed until it is reviewed again.'
export const reviewHeadingOf = (pi: string) => pi.trim() ? `${reviewHeadingWords} ${pi.trim()}` : ''
// PIR-101: the same heading with the word Story ("Story Review for PI 26.4", on a User Story) — one pattern for both.
const headingLineFor = (word: 'feature' | 'story') => new RegExp(String.raw`^[ \t]*(?:[-*•+]|#{1,6})?[ \t]*(?:\*\*|__)?[ \t]*${word}[ \t]+review[ \t]+for[ \t]+(?:the[ \t]+)?pi[ \t]*[._:-]?[ \t]*(\d+(?:\.\d+)*)(?![\p{L}\p{N}]|\.\d)[ \t]*(?:\*\*|__)?[ \t]*(?::[ \t]*(?:\*\*|__)?(.*))?$`, 'iu')
const reviewHeadingLine = headingLineFor('feature'), storyHeadingLine = headingLineFor('story')
// The comment as lines: Azure DevOps HTML (a block tag: div, p, br, li …) read as plain text first (commentText); the
// first line is matched without inline tags (b, strong, span …), entities for spaces and Unicode spaces / zero-width marks,
// its runs of spaces collapsed and trimmed (so the pattern never backtracks over a long run of spaces, SM-305).
const looksHtml = (text: string) => /<\/?(?:div|p|br|li|ul|ol|h[1-6]|table|tr|td)\b[^<>]*>/i.test(text)
const headingLineOf = (line: string) => line.replace(/<\/?(?:b|strong|i|em|u|span|font)\b[^<>]*>/gi, '').replace(/&nbsp;|&#160;|&#xa0;/gi, ' ').normalize('NFKC').replace(/[\u200B-\u200D\u2060\uFEFF\u00AD]/g, '').replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, ' ').replace(/[ \t]+/g, ' ').trim()
export type ReviewHeading = { pi: string; body: string }
const headingCache = new Map<string, ReviewHeading | null>(), storyHeadingCache = new Map<string, ReviewHeading | null>()
// PIR-49: the review heading of a comment — the PI it names ("PI 26.4") and the comment's text after it (plain text) —
// or undefined when the comment does not start with one.
export const reviewHeadingIn = (text: string | undefined): ReviewHeading | undefined => headingIn(text, reviewHeadingLine, headingCache)
// PIR-101: the Story review heading ("Story Review for PI 26.4"), by the same heading-strict rule.
export const storyReviewHeadingIn = (text: string | undefined): ReviewHeading | undefined => headingIn(text, storyHeadingLine, storyHeadingCache)
function headingIn(text: string | undefined, pattern: RegExp, headingCache: Map<string, ReviewHeading | null>): ReviewHeading | undefined {
  if (!text) return undefined
  const known = headingCache.get(text)
  if (known !== undefined) return known ?? undefined
  const lines = (looksHtml(text) ? commentText(text) : text).split(/\r?\n/), first = lines.findIndex((line) => headingLineOf(line).trim())
  const match = first < 0 ? null : pattern.exec(headingLineOf(lines[first]))
  const found = match ? { pi: `PI ${match[1]}`, body: [match[2] ?? '', ...lines.slice(first + 1)].join('\n').replace(/^\s*\n/, '') } : null
  if (headingCache.size > 2000) headingCache.clear()
  headingCache.set(text, found)
  return found ?? undefined
}
// PIR-49: two PIs are the same by their numbers ("PI 26.4", "Q\\PI 2026.4", "pi-26.4": a two-digit year read as 20xx).
const piNumbers = (pi: string) => { const match = /(?:^|[^\p{L}\p{N}])pi[ \t]*[._:-]?[ \t]*(\d+(?:\.\d+)*)/iu.exec(piName(pi).normalize('NFKC')); if (!match) return null; const parts = match[1].split('.').map(Number); return parts.length >= 2 && parts[0] < 100 ? [parts[0] + 2000, ...parts.slice(1)] : parts }
export function samePiNumber(a: string | undefined, b: string | undefined): boolean {
  const x = a ? piNumbers(a) : null, y = b ? piNumbers(b) : null
  return Boolean(x && y && x.length === y.length && x.every((part, index) => part === y[index]))
}
// PIR-49: whether a comment is a PI review for the PI (a path, "PI 26.4"): its heading names that PI.
export function isReviewFor(comment: Pick<WorkItemComment, 'text'>, pi: string): boolean {
  const heading = reviewHeadingIn(comment.text)
  return Boolean(heading && pi && samePiNumber(heading.pi, pi))
}
// PIR-49: the review comments of a Discussion (with the heading, any PI), and those for one PI.
export const reviewComments = <T extends Pick<WorkItemComment, 'text'>>(comments: readonly T[]) => comments.filter((comment) => reviewHeadingIn(comment.text))
export const reviewsFor = <T extends Pick<WorkItemComment, 'text'>>(comments: readonly T[], pi: string) => comments.filter((comment) => isReviewFor(comment, pi))
// PIR-49: the latest review of a Discussion for the PI — the newest comment headed "Feature Review for <that PI>".
export const latestReviewFor = (comments: WorkItemComment[], pi: string) => latestComment(reviewsFor(comments, pi))
export const isStoryReviewFor = (comment: Pick<WorkItemComment, 'text'>, pi: string) => { const heading = storyReviewHeadingIn(comment.text); return Boolean(heading && pi && samePiNumber(heading.pi, pi)) }
export const latestStoryReviewFor = (comments: WorkItemComment[], pi: string) => latestComment(comments.filter((comment) => isStoryReviewFor(comment, pi)))

// PIR-07: the latest comment of a Discussion — the newest by its date and time (an unreadable date counts as oldest; at
// the same time the higher comment ID), whoever wrote it.
export function latestComment(comments: WorkItemComment[]): WorkItemComment | undefined {
  const time = (comment: WorkItemComment) => { const value = Date.parse(comment.date); return Number.isFinite(value) ? value : -Infinity }
  let newest: WorkItemComment | undefined
  for (const comment of comments) if (!newest || time(comment) > time(newest) || (time(comment) === time(newest) && comment.id > newest.id)) newest = comment
  return newest
}

// PIR-08: a review comment split by its headings — Struggles, Learnings and Move to next PI, or one of their synonyms
// (headingWords). A heading counts only
//  (a) at the start of a line, after an optional bullet (- * • +), number (1. or 1)) or #, and optional bold (** __),
//      followed by a colon, a dash (- – —) and a space, or the end of the line; or
//  (b) anywhere in a line, not inside a word, when a colon follows it directly ("Struggles: … Learnings: … Move to next
//      PI: Yes"), or — for Struggle(s), Learning(s), Lesson(s) and Lessons learnt / learned only — a dash and a space
//      ("… a learning – book the rig early"); the line-start-only words (Next PI, Next time, Improve, Went well) never
//      count inside a line, so "planned for next PI: …" is no heading.
// Letter case is ignored; a "?" after the heading is allowed. A heading word in a sentence without a colon or a dash is
// not taken. Each section runs to the next heading or the end of the comment, its lines trimmed, a leading bullet
// (- * •) and empty lines dropped (line breaks kept); text before the first heading belongs to no section; a heading
// given twice (or two synonyms of one) has its texts joined. No heading: an empty result (see reviewSplit for the
// keyword fallback, PIR-11).
export type MoveValue = 'Yes' | 'No' | 'Partly'
// PIR-15: the advice whether to discuss the Feature during the Review meeting, normalized. PIR-194:
// the four default values — Review Offline ("Offline Review" is still read as it), Discuss Learnings in
// Review Meeting, Discuss Struggles in Review Meeting and Discuss during Meeting (both).
export const reviewModes = ['Review Offline', 'Discuss Learnings in Review Meeting', 'Discuss Struggles in Review Meeting', 'Discuss during Meeting'] as const
export type ReviewMode = typeof reviewModes[number]
// PIR-194: what a value of the advice means for the PI Review Meeting — the Feature slide shows the Learnings and the
// Struggles ('both'), only the Learnings, only the Struggles, or there is no Feature slide ('none': reviewed offline).
export type ReviewShow = 'both' | 'learnings' | 'struggles' | 'none'
export const reviewShows: readonly ReviewShow[] = ['both', 'learnings', 'struggles', 'none']
export const isReviewShow = (value: unknown): value is ReviewShow => typeof value === 'string' && (reviewShows as readonly string[]).includes(value)
export const modeShow: Record<ReviewMode, ReviewShow> = { 'Review Offline': 'none', 'Discuss Learnings in Review Meeting': 'learnings', 'Discuss Struggles in Review Meeting': 'struggles', 'Discuss during Meeting': 'both' }
// PIR-194: a value of the advice as the form setup gives it — its meaning set in the setup (`shows`, by the value; letter
// case and spaces ignored), else read from its words (reviewModeOf); undefined when neither says (not given, or a text
// that names none: the Feature keeps its slide with both parts and is not counted as discussed).
const optionKey = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase()
export interface ReviewOptionField { options: readonly string[]; shows?: Readonly<Record<string, ReviewShow>> }
export function configuredOption(field: ReviewOptionField | undefined, written: string | undefined): string | undefined {
  const key = optionKey(written ?? '')
  return key ? field?.options.find((option) => optionKey(option) === key) : undefined
}
export function showOfValue(field: ReviewOptionField | undefined, written: string | undefined): ReviewShow | undefined {
  const option = configuredOption(field, written)
  const set = option ? field?.shows?.[option] : undefined
  if (set) return set
  const mode = reviewModeOf(written)
  return mode ? modeShow[mode] : undefined
}
// PIR-11: where the columns come from — the headings, the keywords (suggested) or nothing.
export type SplitFrom = 'Headings' | 'Keywords' | 'None'
// PIR-194: what a review's advice means for its Feature slide in the meeting — set when the meeting is built (the form
// setup's meaning), else read from the advice's words; undefined: not given (the slide shows both parts; counted
// neither as discussed nor as offline).
export interface ShownReview { show?: ReviewShow; reviewMode?: string; mode?: string }
export function showOf(review: ShownReview | undefined): ReviewShow | undefined {
  if (!review) return undefined
  if (review.show) return review.show
  const mode = reviewModeOf(review.reviewMode ?? review.mode)
  return mode ? modeShow[mode] : undefined
}
// PIR-194: a review that puts its Feature into the meeting (Learnings, Struggles or both) / one reviewed offline.
export const discussed = (review: ShownReview | undefined) => { const show = showOf(review); return show === 'both' || show === 'learnings' || show === 'struggles' }
export const offline = (review: ShownReview | undefined) => showOf(review) === 'none'
// PIR-194: the parts the Feature slide shows (both when the advice is not given).
export const showsLearnings = (review: ShownReview | undefined) => { const show = showOf(review); return show !== 'none' && show !== 'struggles' }
export const showsStruggles = (review: ShownReview | undefined) => { const show = showOf(review); return show !== 'none' && show !== 'learnings' }
// PIR-15: review (the Review meeting advice as written) with reviewMode (normalized), remarks (Additional Remarks).
// PIR-194: reviewShow — what the advice means for the meeting (showOfValue).
// PIR-20: extra — the texts of the fields added in the PI Review form setup (by field id), read by their configured headings.
// PIR-28: reviewedPi — the reviewed PI a heading names ("Learnings of PI 26.4:"), as "PI 26.4".
export interface ReviewSplit { struggles?: string; learnings?: string; move?: string; moveValue?: MoveValue; moveRest?: string; movePi?: string; review?: string; reviewMode?: ReviewMode; reviewShow?: ReviewShow; remarks?: string; extra?: Record<string, string>; reviewedPi?: string; from?: SplitFrom }
export type BuiltInSection = 'struggles' | 'learnings' | 'move' | 'review' | 'remarks'
const builtInSections: readonly string[] = ['struggles', 'learnings', 'move', 'review', 'remarks']
// A section is a built-in one or the id of a field added in the form setup (PIR-20).
type Section = string
// PIR-11: the sections the keyword fallback suggests.
type KeywordSection = 'struggles' | 'learnings' | 'move'
const gap = String.raw`[ \t]+`
// PIR-12: the PI named in a Move heading ("… shifted to PI 26.4"), any number, so every review's next PI is read;
// written "PI 26.4", "PI26.4", "PI-26.4" or "PI.26.4" (PIR-25's spellings).
const piSeparator = String.raw`[ \t]*[._-]?[ \t]*`
const piNumber = String.raw`pi(?:${piSeparator}\d+(?:\.\d+)*)?`
// PIR-28: the reviewed PI named in a heading — "PI" and its number ("PI 26.4", "PI 2026.4", "PI.26.4").
const reviewedPiNumber = String.raw`pi${piSeparator}\d+(?:\.\d+)*`
const piNumberIn = /(?<![\p{L}\p{N}])pi[ \t]*[._-]?[ \t]*(\d+(?:\.\d+)*)/iu
// PIR-12: "of the Feature" after a heading word ("Learnings of the Feature", "Struggles of this feature"); PIR-28: or the
// reviewed PI ("Learnings of PI 26.4", "Struggles for PI 26.4", "… for the PI 26.4").
const of = String.raw`(?:[ \t]+(?:of|for)[ \t]+(?:(?:the|this)[ \t]+feature|(?:the[ \t]+)?${reviewedPiNumber}))?`
// The heading words of each section, as regular expressions (longer forms first). `inline`: also counts inside a line
// with a colon; `dash`: also inside a line with a dash and a space.
const headingWords: { section: Section; pattern: string; inline: boolean; dash?: boolean }[] = [
  { section: 'struggles', pattern: `struggles?${of}`, inline: true, dash: true },
  { section: 'struggles', pattern: `what${gap}(?:didn['’]?t|did${gap}not)${gap}go${gap}well`, inline: true },
  { section: 'struggles', pattern: `what${gap}went${gap}wrong`, inline: true },
  { section: 'struggles', pattern: 'challenges?|issues?|problems?|blockers?|impediments?|risks?', inline: true },
  { section: 'struggles', pattern: `pain${gap}points?`, inline: true },
  { section: 'learnings', pattern: `(?:lessons?${gap}learn(?:t|ed)|lessons?|learnings?)${of}`, inline: true, dash: true },
  { section: 'learnings', pattern: String.raw`take[ \t-]?aways?|what${gap}went${gap}well|improvements?`, inline: true },
  { section: 'learnings', pattern: `went${gap}well|improve|next${gap}time`, inline: false },
  { section: 'move', pattern: `move[sd]?${gap}to${gap}(?:the${gap})?next${gap}pi|moving${gap}to${gap}(?:the${gap})?next${gap}pi|continue[sd]?${gap}in${gap}(?:the${gap})?next${gap}pi`, inline: true },
  { section: 'move', pattern: String.raw`spill[ \t-]?overs?|carry[ \t-]?overs?`, inline: true },
  // PIR-12: "Whether the feature needs to be (be) shifted to PI 26.4" (moved / carried over / pushed; "does the feature
  // need to be …"), the PI any number.
  { section: 'move', pattern: `(?:whether${gap}|does${gap})?(?:the${gap}|this${gap})?feature${gap}needs?${gap}to${gap}(?:be${gap})+(?:shifted|moved|carried(?:${gap}over)?|pushed|spilled(?:${gap}over)?)${gap}(?:to|into)${gap}(?:the${gap}next${gap})?${piNumber}`, inline: true },
  { section: 'move', pattern: `next${gap}pi`, inline: false },
  // PIR-15: "Advise to discuss the Feature during the Review meeting" (Advice / Advised; "in the Review meeting"), and
  // at a line start only the short forms "Review meeting", "Discuss in (the) meeting", "Review mode".
  { section: 'review', pattern: `advi[sc]e[sd]?${gap}to${gap}discuss(?:${gap}(?:the|this)${gap}feature)?(?:${gap}(?:during|in|at)${gap}(?:the${gap})?review${gap}meeting)?`, inline: true },
  { section: 'review', pattern: `review${gap}meeting|discuss(?:ed)?${gap}(?:in|during)${gap}(?:the${gap})?(?:review${gap})?meeting|review${gap}mode`, inline: false },
  // PIR-15: "Additional Remarks (If Any)", "Additional comments"; at a line start also "Remarks".
  { section: 'remarks', pattern: String.raw`additional${gap}(?:remarks?|comments?)(?:${gap}\(if${gap}any\))?`, inline: true },
  { section: 'remarks', pattern: String.raw`remarks?(?:${gap}\(if${gap}any\))?`, inline: false },
]
type HeadingWord = { section: Section; pattern: string; inline: boolean; dash?: boolean }
const bold = String.raw`(?:\*\*|__)?`
// PIR-12: the Move question at the start of a line answered on the same line after a space ("… shifted to PI 26.4 Yes,
// docs pending") — only when the answer starts with yes / no / partly / partially.
const moveQuestion = headingWords.find((word) => word.pattern.includes('whether'))!.pattern
const moveQuestionLine = new RegExp(String.raw`^[ \t]*(?:[-*•+]|\d{1,2}[.)]|#{1,6})?[ \t]*${bold}(${moveQuestion})[ \t]*\??[ \t]*${bold}[ \t]+(?=(?:yes|no|partly|partially)(?![\p{L}\p{N}]))`, 'gimu')
// PIR-19, PIR-20: the patterns of one list of heading words — the built-in ones (PIR-08, PIR-12, PIR-15), after the
// headings of the PI Review form setup when one is in use (so a configured heading wins where both would match).
// PIR-12: tight — "Learning-good exposure, Struggle-long list CRs": Learning(s), Struggle(s), Lesson(s) learnt directly
// followed by a dash and text, at the start of a line or after a comma, semicolon or full stop.
interface HeadingPatterns { line: RegExp; inline: RegExp; dash: RegExp; tight: RegExp; tests: { section: Section; test: RegExp }[] }
function patternsOf(words: HeadingWord[]): HeadingPatterns {
  const names = (pick: (word: HeadingWord) => boolean | undefined) => `(${words.filter(pick).map((word) => word.pattern).join('|')})`
  return {
    line: new RegExp(String.raw`^[ \t]*(?:[-*•+]|\d{1,2}[.)]|#{1,6})?[ \t]*${bold}${names(() => true)}[ \t]*\??[ \t]*${bold}[ \t]*(?:(?::|[\-–—](?=[ \t]|\r?\n|$))[ \t]*${bold}|(?=\r?\n|$))`, 'gimu'),
    inline: new RegExp(String.raw`(?<![\p{L}\p{N}])${bold}${names((word) => word.inline)}[ \t]*\??[ \t]*${bold}[ \t]*:[ \t]*${bold}`, 'giu'),
    dash: new RegExp(String.raw`(?<![\p{L}\p{N}])${bold}${names((word) => word.dash)}[ \t]*\??[ \t]*${bold}[ \t]*[\-–—][ \t]+${bold}`, 'giu'),
    tight: new RegExp(String.raw`(?<=^[ \t]*(?:[-*•+][ \t]*)?|[,;.][ \t]*)${bold}${names((word) => word.dash)}${bold}[ \t]*[\-–—](?=[ \t]*[\p{L}\p{N}])[ \t]*`, 'gimu'),
    tests: words.map((word) => ({ section: word.section, test: new RegExp(`^(?:${word.pattern})$`, 'iu') })),
  }
}
const builtInPatterns = patternsOf(headingWords)
// PIR-21: the built-in section a heading text is read as on its own ("Issues" → struggles), or undefined — the form
// setup refuses a heading that older reviews already use for another field.
export function builtInSectionOf(heading: string): BuiltInSection | undefined {
  const name = heading.trim().replace(/[ \t]*\?$/, '')
  return builtInPatterns.tests.find((entry) => entry.test.test(name))?.section as BuiltInSection | undefined
}
// PIR-19: a configured heading as a pattern — its words matched as written (letter case ignored, any spaces between
// them); "{PI}" in the Move heading stands for the PI ("PI 26.5", "the next PI").
// PIR-28: "{REVIEWED PI}" stands for the reviewed PI ("PI 26.4"); after "of", "for" or "in" that part is optional, as
// the heading is written without it when no reviewed PI is known ("Learnings").
export const piPlaceholder = '{PI}'
export const reviewedPiPlaceholder = '{REVIEWED PI}'
export function headingPattern(heading: string): string {
  const words = (text: string) => text.trim().split(/\s+/).filter(Boolean).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/['’]/g, `['’]`))
  const withPi = (text: string) => { const parts = text.trim().split(piPlaceholder); return parts.flatMap((part, index) => [...words(part), ...(index < parts.length - 1 ? [`(?:the${gap}next${gap})?${piNumber}`] : [])]).join(gap) }
  const at = heading.indexOf(reviewedPiPlaceholder)
  if (at < 0) return withPi(heading)
  const before = heading.slice(0, at).trimEnd(), after = heading.slice(at + reviewedPiPlaceholder.length).trim()
  const connective = /\s+(?:of|for|in)$/i.exec(before)
  const head = connective ? before.slice(0, connective.index) : before
  const tail = after ? `${gap}${withPi(after)}` : ''
  if (!head.trim()) return `${reviewedPiNumber}${tail}`
  return `${withPi(head)}(?:${gap}${connective ? `(?:of|for|in)${gap}(?:the${gap})?` : ''}${reviewedPiNumber})?${tail}`
}
// PIR-28: a heading as written in the comment — {REVIEWED PI} replaced by the reviewed PI ("PI 26.4"); without one, the
// placeholder (and an "of", "for" or "in" before it) left out: "Learnings".
export function headingText(heading: string, reviewedPi: string) {
  return reviewedPi ? heading.replace(reviewedPiPlaceholder, reviewedPi) : heading.replace(/(?:\s+(?:of|for|in))?\s*\{REVIEWED PI\}/i, '').replace(/\s{2,}/g, ' ').trim()
}
// The patterns for a form setup, made once per set of headings.
const setupPatterns = new Map<string, HeadingPatterns>()
function patternsFor(setup: PiFormSetup | undefined): HeadingPatterns {
  if (!setup) return builtInPatterns
  const configured: HeadingWord[] = setup.fields.filter((field) => field.heading.trim()).map((field) => ({ section: field.id, pattern: headingPattern(field.heading), inline: true }))
  const key = JSON.stringify(configured)
  let found = setupPatterns.get(key)
  if (!found) { found = patternsOf([...configured, ...headingWords]); if (setupPatterns.size > 20) setupPatterns.clear(); setupPatterns.set(key, found) }
  return found
}
// PIR-12: "None", "Nil" (also "Nill", "N/A", "NA") alone is read as none — the same as "None" written by the form.
export const isNoneText = (text: string | undefined) => /^(?:none|nil+|n\/?a)[ \t]*\.?$/i.test((text ?? '').trim())
const tidy = (text: string) => text.split(/\r?\n/).map((line) => line.trim().replace(/^(?:[-*•]|\d{1,2}[.)])\s+/, '')).filter(Boolean).join('\n')
// The Move value: the text starts with yes / y, no / n or partly / partially / partial (any case), followed by the end,
// a space or punctuation (so "N/A", "Not decided" and "Nothing" give no value).
const moveStart = /^(yes|y|no|n|partly|partially|partial)(?=$|[\s.,;:!)—–-])[\s.,;:!)—–-]*/i
const moveValueOf = (word: string): MoveValue => word.toLowerCase().startsWith('y') ? 'Yes' : word.toLowerCase().startsWith('p') ? 'Partly' : 'No'
// PIR-15: the Review meeting advice normalized — "Discuss during Meeting" (also "discuss …", "in the meeting", "meeting",
// "yes") or "Review Offline" (also "offline …", "review offline", "reviewed offline", "no"; PIR-194: until then "Offline
// Review"); otherwise none (shown as written). PIR-194: "Discuss Learnings …" naming only the Learnings is "Discuss
// Learnings in Review Meeting", "Discuss Struggles …" naming only the Struggles "Discuss Struggles in Review Meeting".
export function reviewModeOf(text: string | undefined): ReviewMode | undefined {
  const value = (text ?? '').trim().toLowerCase()
  if (/^(?:offline|no|review(?:ed)?\s+offline)(?![\p{L}\p{N}])/u.test(value)) return 'Review Offline'
  if (/^discuss(?![\p{L}\p{N}])/u.test(value)) {
    const learnings = /(?<![\p{L}])learnings?(?![\p{L}])/u.test(value), struggles = /(?<![\p{L}])struggles?(?![\p{L}])/u.test(value)
    if (learnings && !struggles) return 'Discuss Learnings in Review Meeting'
    if (struggles && !learnings) return 'Discuss Struggles in Review Meeting'
  }
  if (/^(?:discuss|(?:in|during)\s+(?:the\s+)?(?:review\s+)?meeting|meeting|yes)(?![\p{L}\p{N}])/u.test(value)) return 'Discuss during Meeting'
  return undefined
}
// PIR-14: the footer line of a review posted from this app ("— posted from Demand Planning (PI Review)"); dropped before
// the comment is split, so it never lands in a section.
export const reviewFooter = '— posted from Demand Planning (PI Review)'
const footerLine = /^[ \t]*[—–-]+[ \t]*posted[ \t]+from[ \t]+demand[ \t]+planning\b[^\n]*$/gimu
export const withoutFooter = (text: string) => text.replace(footerLine, '')
// PIR-14: a section's lines as the split gives them back (trimmed, a leading bullet or number dropped, no empty lines).
export const tidyReviewText = (text: string) => tidy(text)
function byHeadings(text: string, setup?: PiFormSetup): { split: ReviewSplit; found: boolean } {
  // PIR-49: the review heading ("Feature Review for PI 26.4") names the reviewed PI; the split reads the text below it.
  const heading = reviewHeadingIn(text)
  text = withoutFooter(heading ? heading.body : text)
  const patterns = patternsFor(setup)
  const sectionOf = (name: string): Section => patterns.tests.find((entry) => entry.test.test(name))?.section ?? 'struggles'
  const found = new Map<number, { section: Section; start: number; end: number; pi?: string; tight?: boolean }>()
  for (const pattern of [patterns.line, moveQuestionLine, patterns.inline, patterns.dash]) {
    pattern.lastIndex = 0
    for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
      const at = match.index + match[0].toLowerCase().indexOf(match[1].toLowerCase())
      if (!found.has(at)) found.set(at, { section: sectionOf(match[1]), start: match.index, end: match.index + match[0].length, pi: piNumberIn.exec(match[1])?.[1] })
    }
  }
  // PIR-12: the tight form ("Learning-good exposure, Struggle-long list CRs") only when it gives both Learnings and
  // Struggles — alone, "Learning-curve was steep" or "the lesson-plan" are words, not headings.
  const tight: { at: number; section: Section; start: number; end: number }[] = []
  patterns.tight.lastIndex = 0
  for (let match = patterns.tight.exec(text); match; match = patterns.tight.exec(text)) tight.push({ at: match.index + match[0].toLowerCase().indexOf(match[1].toLowerCase()), section: sectionOf(match[1]), start: match.index, end: match.index + match[0].length })
  if (new Set(tight.map((entry) => entry.section)).size >= 2) for (const { at, ...entry } of tight) found.set(at, { ...(found.get(at) ?? entry), tight: true })
  // A heading inside another (e.g. "went well" in "What went well:") is dropped: the first, longest one counts.
  const headings: { section: Section; start: number; end: number; pi?: string; tight?: boolean }[] = []
  for (const heading of [...found.values()].sort((a, b) => a.start - b.start || b.end - a.end)) if (!headings.length || heading.start >= headings[headings.length - 1].end) headings.push(heading)
  const split: ReviewSplit = {}
  headings.forEach((heading, index) => {
    // Before a tight heading on the same line ("Learning-good exposure, Struggle-…"), the comma or semicolon is dropped.
    const raw = text.slice(heading.end, headings[index + 1]?.start ?? text.length)
    const body = tidy(headings[index + 1]?.tight && !/\n/.test(raw) ? raw.replace(/[ \t]*[,;][ \t]*$/, '') : raw)
    // PIR-20: a field added in the form setup has its text under extra, by its id.
    if (body && builtInSections.includes(heading.section)) { const section = heading.section as BuiltInSection; split[section] = split[section] ? `${split[section]}\n${body}` : body }
    else if (body) { const extra = split.extra ??= {}; extra[heading.section] = extra[heading.section] ? `${extra[heading.section]}\n${body}` : body }
    if (heading.section === 'move' && heading.pi) split.movePi = `PI ${heading.pi}`
    // PIR-28: the reviewed PI from the first other heading naming one ("Learnings of PI 26.4:").
    else if (heading.pi && !split.reviewedPi) split.reviewedPi = `PI ${heading.pi}`
  })
  if (split.move) {
    const match = moveStart.exec(split.move)
    if (match) { split.moveValue = moveValueOf(match[1]); split.moveRest = split.move.slice(match[0].length).trim() }
  }
  // PIR-194: a value of the setup whose meaning differs from what its words say keeps its own text (a team's "Discuss with
  // the PO" set to Review Offline is not shown as "Discuss during Meeting").
  const field = setup?.fields.find((entry) => entry.id === 'review')
  const mode = reviewModeOf(split.review), show = showOfValue(field, split.review)
  if (mode && (!show || modeShow[mode] === show)) split.reviewMode = mode
  if (show) split.reviewShow = show
  if (heading) split.reviewedPi = heading.pi
  return { split, found: headings.length > 0 }
}
// setup (PIR-19): the PI Review form setup in use — its headings are read besides the built-in ones.
export function splitReviewComment(text: string | undefined, setup?: PiFormSetup): ReviewSplit {
  return text ? byHeadings(text, setup).split : {}
}

// PIR-11: the keywords that suggest a column when the comment has no heading at all — built in, one list to change
// later. Matched case-insensitively as whole words (a single word also with a plural "s" / "es"); a trailing * matches
// any ending ("escalat*": escalate, escalated, escalation); a space matches any spaces; ' matches ' and ’.
export const reviewKeywords: Record<KeywordSection, readonly string[]> = {
  struggles: ['blocked', 'blocker', 'delay', 'delayed', 'issue', 'problem', 'risk', 'escalat*', 'dependency', 'dependencies', 'waiting', 'rework', 'missed', 'slipped', 'could not', "couldn't", 'unable', 'late', 'impediment', 'struggle*', 'challeng*'],
  learnings: ['learned', 'learnt', 'lesson', 'next time', 'improve*', 'went well', 'worked well', 'better to', 'recommend', 'should have', 'takeaway', 'learning'],
  move: ['carry over', 'carryover', 'next PI', 'spill*', 'move to', 'moving to', 'continue in'],
}
const keywordSource = (keyword: string) => {
  const wild = keyword.endsWith('*'), word = (wild ? keyword.slice(0, -1) : keyword).trim()
  const body = word.split(/\s+/).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, `['’]`)).join(String.raw`[ \t]+`)
  return `${body}${wild ? String.raw`[\p{L}\p{N}]*` : /\s/.test(word) ? '' : '(?:s|es)?'}`
}
const sections: KeywordSection[] = ['struggles', 'learnings', 'move']
const keywordPatterns = new Map(sections.map((section) => [section, new RegExp(String.raw`(?<![\p{L}\p{N}])(?:${reviewKeywords[section].map(keywordSource).join('|')})(?![\p{L}\p{N}])`, 'giu')]))
// A negation just before the keyword (at most two words between): "no blocker", "no major issues", "not blocked",
// "wasn't late" are not taken.
const negated = /(?:^|[^\p{L}\p{N}'’])(?:no|not|never|without|none|nor|\p{L}+n['’]t)(?:[ \t]+[\p{L}\p{N}'’-]+){0,2}[ \t]+$/iu
// The sentences of a comment: by line, then after ". ! ?" and a space; a leading bullet dropped.
export const reviewSentences = (text: string) => text.split(/\r?\n/).flatMap((line) => line.trim().replace(/^[-*•]\s+/, '').split(/(?<=[.!?])[ \t]+(?=\S)/)).map((sentence) => sentence.trim()).filter(Boolean)
// The Move value of a suggested Move sentence: only when, after the move phrase (and "over", "to", "the", "next PI"),
// it says yes, no, partly or partially followed by punctuation or the end ("Spill over to next PI — partly, the docs").
const keywordMoveValue = /^(?:[ \t]+(?:over|to|into|in|the|next|pi))*[ \t]*[:,\-–—]?[ \t]*(yes|no|partly|partially)[ \t]*(?:$|[.,;:!—–-])[ \t.,;:!—–-]*/i
function keywordIn(section: KeywordSection, sentence: string) {
  const pattern = keywordPatterns.get(section)!
  pattern.lastIndex = 0
  for (let match = pattern.exec(sentence); match; match = pattern.exec(sentence)) if (!negated.test(sentence.slice(0, match.index))) return match
  return null
}
// PIR-11: the keyword fallback — each sentence goes to every column whose keyword it holds (not negated), its sentences
// joined with line breaks. The Move value only when there is one Move sentence and it says so right after the phrase.
export function splitByKeywords(text: string | undefined): ReviewSplit {
  if (!text) return {}
  const split: ReviewSplit = {}
  const moves: { sentence: string; end: number }[] = []
  for (const sentence of reviewSentences(text)) {
    for (const section of sections) {
      const match = keywordIn(section, sentence)
      if (!match) continue
      split[section] = split[section] ? `${split[section]}\n${sentence}` : sentence
      if (section === 'move') moves.push({ sentence, end: match.index + match[0].length })
    }
  }
  if (moves.length === 1) {
    const { sentence, end } = moves[0]
    const value = keywordMoveValue.exec(sentence.slice(end))
    if (value) { split.moveValue = moveValueOf(value[1]); split.moveRest = sentence.slice(end + value[0].length).trim() }
  }
  return split
}
// PIR-08, PIR-11: the split shown — by the headings when the comment has at least one; otherwise suggested from the
// keywords; "None" when neither fills a column.
export function reviewSplit(text: string | undefined, setup?: PiFormSetup): ReviewSplit & { from: SplitFrom } {
  if (!text) return { from: 'None' }
  const headings = byHeadings(text, setup)
  if (headings.found) return { ...headings.split, from: 'Headings' }
  const heading = reviewHeadingIn(text)
  const suggested = splitByKeywords(heading ? withoutFooter(heading.body) : text)
  if (heading) suggested.reviewedPi = heading.pi
  return { ...suggested, from: suggested.struggles || suggested.learnings || suggested.move ? 'Keywords' : 'None' }
}
// PIR-08: Move to next PI as shown — "Yes — waiting for vendor" with a value, otherwise the text as written.
// PIR-12: the PI the comment names ("… shifted to PI 26.4") follows as " · to PI 26.4".
export const moveLabel = (split: ReviewSplit) => { const base = split.moveValue ? `${split.moveValue}${split.moveRest ? ` — ${split.moveRest}` : ''}` : split.move ?? ''; return base && split.movePi ? `${base} · to ${split.movePi}` : base }
// PIR-15: the Review meeting advice as shown — the normalized value, otherwise the text as written.
export const reviewModeLabel = (split: ReviewSplit) => split.reviewMode ?? split.review ?? ''
// PIR-09: one line for a table cell — the line breaks as " · ".
export const oneLine = (text: string | undefined) => (text ?? '').split(/\n+/).map((line) => line.trim()).filter(Boolean).join(' · ')
