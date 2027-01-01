// PI Review: move the Features the PI review said to move (PIR-220…PIR-222). From the day after a PI's PI Review meeting
// (PIR-218), a person who opens the tool is asked to move their own Features of that PI whose own latest review for the
// PI says "Move to next PI: Yes" to the PI the review names (Moves to), with their open User Stories; nothing moves
// until they confirm. Pure: the items, the Discussions as read, the setup and the day are passed in; the write is
// Sprint check's Move (updateAzureWorkItem: the Iteration Path only, read back, SPD-09), injected for the tests.
import { comparePiNumbers, myReviewOf, piParts, piText } from './piReviewPost.ts'
import { combinedComments, type StoredComment } from './piReviewStore.ts'
import { daysUntil, meetingDateOf, myReviewFeatures } from './piReviewReminder.ts'
import { shownFrom, type PiCutoff } from './piReviewStart.ts'
import { piName, piPathOf, type Me } from './myWork.ts'
import { plural } from './format.ts'
import { newestShown, updateAzureWorkItem, readAzureWorkItems, type AzureConfig, type AzureTransport, type SeenItem } from './azureDevOps.ts'
import type { Discussion } from './piReview.ts'
import type { PiFormSetup } from './piReviewSetup.ts'
import type { AzureWorkItem } from './domain'

// ---- the start slot (PIR-219, PIR-221) ----
// The PI review reminder (PIR-214) and the move pop-up are start pop-ups of the same page load: whichever is due first
// takes the slot and the other waits until it is closed, so the two never show at the same time.
let holder = ''
const slotListeners = new Set<() => void>()
export const startSlotHolder = () => holder
export function subscribeStartSlot(listener: () => void) { slotListeners.add(listener); return () => { slotListeners.delete(listener) } }
const notifySlot = () => { for (const listener of slotListeners) listener() }
export function takeStartSlot(id: string): boolean { if (holder && holder !== id) return false; if (holder !== id) { holder = id; notifySlot() } return true }
export function freeStartSlot(id: string) { if (holder !== id) return; holder = ''; notifySlot() }

// ---- which PI (PIR-220) ----
// A meeting is over from the day after its date (the viewer's local calendar day, as the reminder counts): on the
// meeting day itself nothing is offered.
export const meetingPassed = (today: string, meeting: string) => { const left = daysUntil(today, meeting); return Number.isFinite(left) && left < 0 }
// The PI whose Features are offered: of the PIs of the PI picker (PIR-02, not before "PI Review starts from", PIR-33)
// with a meeting date that has passed, the one with the latest meeting that holds Features assigned to me.
export type MovePi = { pi: string; meeting: string }
export function movePiOf(options: readonly string[], cutoff: PiCutoff, setup: Pick<PiFormSetup, 'meetingDates'> | null | undefined, today: string, hasFeatures: (pi: string) => boolean): MovePi | undefined {
  return options.flatMap((pi) => { const meeting = meetingDateOf(setup, pi); return meeting && shownFrom(pi, cutoff) && meetingPassed(today, meeting) ? [{ pi, meeting }] : [] })
    .sort((a, b) => b.meeting.localeCompare(a.meeting)).find((entry) => hasFeatures(entry.pi))
}

// ---- where a Feature moves (PIR-220) ----
const samePiNumber = (path: string, parts: readonly number[]) => { const own = piParts(path); return own !== null && own.length === parts.length && comparePiNumbers(own, parts) === 0 }
// The Iteration Path of the PI a Feature moves to — the PI node itself (the PI-level path, as Sprint check's "Move
// Feature to <PI>" writes it, ATM-30), never a Sprint: of the PIs known (the iteration tree and the fetched items,
// PIR-02) the one with the PI's number; with several (one per subtree), the one under the same parent as the Feature's
// own PI; undefined when there is none or it cannot be told which.
export function moveTargetPath(toPi: string, feature: Pick<AzureWorkItem, 'iterationPath'>, options: readonly string[]): string | undefined {
  const want = piParts(toPi)
  if (!want) return undefined
  const same = options.filter((path) => piPathOf(path)?.toLowerCase() === path.toLowerCase() && samePiNumber(path, want))
  if (same.length <= 1) return same[0]
  const own = piPathOf(feature.iterationPath) ?? ''
  const parent = own.includes('\\') ? own.slice(0, own.lastIndexOf('\\')).toLowerCase() : ''
  const near = same.filter((path) => path.slice(0, path.lastIndexOf('\\')).toLowerCase() === parent)
  return near.length === 1 ? near[0] : undefined
}
const closedOrRemoved = (item: Pick<AzureWorkItem, 'state'>) => { const state = item.state.trim().toLowerCase(); return state === 'closed' || state === 'removed' }
// The open User Stories of a Feature (not Closed, not Removed) that are not in the PI already.
export function openStoriesOf(items: readonly AzureWorkItem[], feature: Pick<AzureWorkItem, 'id'>, toPi: string): AzureWorkItem[] {
  const want = piParts(toPi) ?? []
  return items.filter((item) => item.workItemType === 'User Story' && item.parentId === feature.id && !closedOrRemoved(item) && !samePiNumber(piPathOf(item.iterationPath) ?? '', want)).sort((a, b) => a.id - b.id)
}

// ---- the Features to move (PIR-220) ----
// A Feature is offered when it is one of mine in the PI (My PI Review's "Features assigned to me", PIR-17, PIR-216), my
// own latest review for that PI (the newest comment of mine headed "Feature Review for <PI>", PIR-34, from the Discussion
// as read, DSC-08's stored reviews included) answers Move to next PI with **Yes** (not Partly, No or nothing), it names
// the PI it moves to (Moves to, the PI in its Move heading, PIR-12) and that PI is known in the iteration tree or the
// items (moveTargetPath), and the Feature is not in that PI already. known: false while a Discussion is still being read.
export type MoveRow = { feature: AzureWorkItem; fromPi: string; toPi: string; target: string; stories: AzureWorkItem[] }
export type MoveCandidates = { known: boolean; rows: MoveRow[] }
export function moveCandidatesOf({ items, pi, me, absenceEpicId, name, setup, options, entryOf, storedOf }: { items: AzureWorkItem[]; pi: string; me: Me | undefined; absenceEpicId: number | undefined; name: string | undefined; setup?: PiFormSetup; options: readonly string[]; entryOf: (item: AzureWorkItem) => Discussion | undefined; storedOf?: (item: AzureWorkItem) => StoredComment[] | undefined }): MoveCandidates {
  const rows: MoveRow[] = []
  let known = true
  if (!name?.trim()) return { known: false, rows }
  for (const feature of myReviewFeatures(items, pi, me, absenceEpicId)) {
    const entry = entryOf(feature)
    if (entry?.state === 'error') continue
    const comments = combinedComments(entry, storedOf?.(feature))
    if (!comments) { known = false; continue }
    const newest = newestShown(comments)
    const mine = myReviewOf(newest, { email: me?.email, name }, setup, pi)
    if (!mine || mine.split.moveValue !== 'Yes' || !mine.split.movePi) continue
    const toPi = piText(mine.split.movePi)
    const target = toPi ? moveTargetPath(toPi, feature, options) : undefined
    const now = piPathOf(feature.iterationPath) ?? ''
    if (!target || samePiNumber(now, piParts(toPi)!)) continue
    rows.push({ feature, fromPi: piText(piName(now)) || piName(now), toPi: piText(piName(target)) || piName(target), target, stories: openStoriesOf(items, feature, toPi) })
  }
  return { known, rows: rows.sort((a, b) => a.feature.id - b.feature.id) }
}

// ---- the wording (PIR-221) ----
const featureCount = (count: number) => plural(count, 'Feature')
// "Move 2 Features to PI 2027.1"; Features with different Moves to PIs: "… to their next PI".
export function moveTitle(rows: readonly MoveRow[]): string {
  const targets = new Set(rows.map((row) => row.toPi.toLowerCase()))
  return `Move ${featureCount(rows.length)} to ${targets.size === 1 ? rows[0].toPi : 'their next PI'}`
}
export const moveButton = (rows: readonly MoveRow[]) => `Move ${featureCount(rows.length)}`

// ---- the write (PIR-222) ----
// One background job: the Features (and their stories) read again first — a Feature no longer in the reviewed PI, or
// Closed / Removed meanwhile, is left alone; then per Feature its Iteration Path and after it each open User Story's
// (read again too, left alone when Closed / Removed or already in the PI) — each write read back (SPD-09). A Feature that
// fails is named and its User Stories are not moved (they stay with it); one failure never stops the others.
export type MoveWrite = (config: AzureConfig, pat: string, id: number, update: { iterationPath: string }, transport?: AzureTransport, seen?: SeenItem) => Promise<AzureWorkItem>
export type MoveRead = (config: AzureConfig, pat: string, ids: number[]) => Promise<AzureWorkItem[]>
export type MoveResult = { moved: AzureWorkItem[]; features: number; stories: number; skipped: string[]; failed: string[] }
export async function moveReviewedFeatures(config: AzureConfig, pat: string, rows: readonly MoveRow[], reviewedPi: string, { write = updateAzureWorkItem, read = readAzureWorkItems, progress }: { write?: MoveWrite; read?: MoveRead; progress?: (text: string) => void } = {}): Promise<MoveResult> {
  const result: MoveResult = { moved: [], features: 0, stories: 0, skipped: [], failed: [] }
  progress?.('Reading the Features again…')
  const fresh = new Map((await read(config, pat, rows.flatMap((row) => [row.feature.id, ...row.stories.map((story) => story.id)]))).map((item) => [item.id, item]))
  const was = piParts(reviewedPi) ?? []
  for (const [index, row] of rows.entries()) {
    progress?.(`Moving ${index + 1} of ${rows.length} · #${row.feature.id}`)
    const now = fresh.get(row.feature.id)
    if (!now || closedOrRemoved(now) || !samePiNumber(piPathOf(now.iterationPath) ?? '', was)) { result.skipped.push(`#${row.feature.id}`); continue }
    try { result.moved.push(await write(config, pat, row.feature.id, { iterationPath: row.target }, undefined, now)); result.features += 1 }
    catch (failure) { result.failed.push(`#${row.feature.id}: ${failure instanceof Error ? failure.message : 'not moved'} Its User Stories were not moved.`); continue }
    for (const story of row.stories) {
      const current = fresh.get(story.id)
      if (!current || closedOrRemoved(current) || samePiNumber(piPathOf(current.iterationPath) ?? '', piParts(row.toPi) ?? [])) continue
      try { result.moved.push(await write(config, pat, story.id, { iterationPath: row.target }, undefined, current)); result.stories += 1 }
      catch (failure) { result.failed.push(`#${story.id}: ${failure instanceof Error ? failure.message : 'not moved'}`) }
    }
  }
  return result
}
// The Background jobs text: what moved where, what was left alone and what failed (with the reasons).
export function moveResultText(result: MoveResult, rows: readonly MoveRow[]): string {
  const where = [...new Set(rows.filter((row) => result.moved.some((item) => item.id === row.feature.id)).map((row) => row.toPi))].join(', ')
  const moved = result.features ? `Moved ${featureCount(result.features)}${result.stories ? ` and ${plural(result.stories, 'User Story', 'User Stories')}` : ''} to ${where} (${result.moved.map((item) => `#${item.id}`).join(', ')}).` : 'No Feature was moved.'
  return `${moved}${result.skipped.length ? ` Left alone, moved, closed or removed meanwhile: ${result.skipped.join(', ')}.` : ''}${result.failed.length ? ` ${result.failed.length} failed — ${result.failed.join(' · ')}` : ''}`
}
