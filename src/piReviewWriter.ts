import { auditActor } from './auditActor'
import { useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { isRunning, runInBackground, recordJob } from './backgroundJobs'
import { commentText } from './workItemEdit'
import { discussionReading, isOwnComment, ownReviewOf, piText, postReview, prefilledOtherPi, readDiscussionInto, reviewPeriodOf, updateReview, reviewFormFrom, reviewSummary, type NextPi, type ReviewFeature, type ReviewForm, type ReviewViewer } from './piReviewPost'
import { featureOwner } from './epicOwners'
import { useEpicSetupFile } from './useEpicSetup'
import { discussionOf, discussionsFrom, discussionsVersion, latestComment, piLabel, readDiscussions, reviewComments, reviewSplit, setDiscussion, subscribeDiscussions, type BulkReadResult } from './piReview'
import { rateLimitWait, shownDateOf, type AzureConfig } from './azureDevOps'
import { ReviewEnvContext, type ReviewEnv } from './reviewEnv'
import { ReadOnlyContext, useCan } from './useCan'
import type { WorkItemComment } from './azureDevOps'
import type { AzureWorkItem } from './domain'
import { builtInFormSetup, builtInSetup, type PiFormSetup } from './piReviewSetup'
import { bulkSummary, failedJobs, markBulk, nextPiFor, ownReviewIn, reviewedPiOf, rowStartOf, runBulkReview, startBulkForm, type BulkJob, type BulkOutcome, type BulkWriting, type PiIterations } from './piReviewBulk'
export type { BulkWriting, PiIterations } from './piReviewBulk'
import { oldFormatForm, oldFormatOf } from './piReviewOldFormat'

// PIR-13, PIR-17, PIR-18: writing a PI review from any page — the viewer's rights, the form a Feature starts from, the
// post with its audit, and the Write review… state with its Background jobs entry. The form itself: pages/PiReviewForm.
// CON-113, PIR-13: the viewer as the review rights see them (useCan, the roles file, View as, the connection).
// PIR-70: epicOwnerOf — the Product Owner of a Feature's Epic, from the fetched items and the shared Epic setup (EPS-11).
export function useReviewViewer(): ReviewViewer & { env: ReviewEnv | null } {
  const env = useContext(ReviewEnvContext), can = useCan(), readOnly = useContext(ReadOnlyContext), epicFile = useEpicSetupFile()
  const items = env?.items
  const epicOwnerOf = useMemo(() => { const list = items ?? [], byId = new Map(list.map((item) => [item.id, item])); return (feature: ReviewFeature) => featureOwner(epicFile, list, feature.id != null ? byId.get(feature.id) ?? (feature.workItemType ? feature as AzureWorkItem : undefined) : undefined, byId) }, [items, epicFile])
  return { env, can, readOnly, viewingAs: env?.viewingAs ?? '', email: env?.email ?? '', isSample: env?.isSample ?? false, config: env?.config ?? null, pat: env?.pat ?? '', formWait: env?.formWait ?? '', epicOwnerOf }
}

// PIR-13: the review being written — the Feature, its PI, the form it starts from, the comment it was prefilled from.
// PIR-19: setup — the form setup it is written with (kept while the pop-up is open).
// PIR-25: next — the next PI (by today's PI, PIR-25) and where it came from (the Azure DevOps iteration dates or a
// fallback); moveNote — the full source note (the ⓘ of Moves to); moveShort — the one line under Moves to; moveWarn —
// a fallback was used (the line is a warning).
// PIR-26: prefilledOther — the PI the prefilled review was written for when it does not count for the reviewed PI
// ("PI 2026.3", "another PI"); '' otherwise.
// PIR-34: editing — Edit review…: the viewer's own review comment the save replaces (its ID and date); failed — why the
// last save did not go through (the pop-up then offers "Post as a new review instead").
// PIR-76 (temporary, LIM-235): converting — Convert… of an old-format comment: the PIs the reviewed PI is chosen from;
// saving is the edit of that comment (editing), audited as converted.
// PIR-13: failed — why the last post did not go through (the form is open again with what was typed).
export type Writing = { failed?: string; item: AzureWorkItem; pi: string; initial: ReviewForm; prefilledFrom?: WorkItemComment; prefilledOther?: string; partly: boolean; setup: PiFormSetup; next: NextPi; moveNote: string; moveShort: string; moveWarn: boolean; known?: number; editing?: { commentId: number; date: string; text?: string; failed?: string; unsure?: boolean }; converting?: { options: string[] } }
// PIR-25: PiIterations — the Azure DevOps iterations the next PI is worked out from (piReviewBulk).
// PIR-19: the form setup in use (the built-in form without a provider or a file).
export const formSetupOf = (env: ReviewEnv | null | undefined) => env?.formSetup ?? builtInSetup

// PIR-13: the form as it starts for a Feature — prefilled from its latest review comment (PIR-49: the newest comment
// headed "Feature Review for PI …", any PI; split by headings) when its
// Discussion was read; the reviewed PI is pi, else the Feature's own PI. Moves to — PIR-25: the PI after today's PI by the
// Azure DevOps iteration dates (not after the reviewed PI) when they give one, else a fallback said so; a Moves to taken from the latest
// review says so. today: the date the next PI is worked out for (the caller's clock; nextPiOf has none).
// PIR-34: from — the comment to start from (Edit review…: the viewer's own review) instead of the latest one.
export function startForm(item: AzureWorkItem, pi: string, items: AzureWorkItem[], setup: PiFormSetup = builtInFormSetup(), iterations: PiIterations = { list: null }, today: Date = new Date(), from?: WorkItemComment): Writing {
  const reviewed = reviewedPiOf(item, pi)
  const entry = discussionOf(item.key)
  const comment = from ?? (entry?.state === 'done' ? latestComment(reviewComments(entry.comments)) : undefined)
  const split = comment ? reviewSplit(comment.text, setup) : undefined
  const headings = split?.from === 'Headings'
  const next = nextPiFor(reviewed, items, setup, iterations, today)
  // PIR-28: the headings name the reviewed PI ("Learnings of PI 26.4:").
  const initial = { ...reviewFormFrom(split, next.pi, setup), reviewedPi: piText(piLabel(reviewed)) }
  // PIR-26, PIR-49: the latest review is still the prefill; when its heading names another PI, the form says so.
  const prefilledOther = headings && comment ? prefilledOtherPi(split, reviewed) : ''
  const fromComment = headings && Boolean(split?.movePi) && initial.movePi !== next.pi
  const moveNote = fromComment ? `As in the latest review comment; the next PI ${next.source === 'dates' ? 'by the Azure DevOps iteration dates' : 'by a fallback'} is ${next.pi || 'not known'}. ${next.note}`.trim() : next.note
  const moveShort = fromComment ? `As in the latest review comment (the next PI is ${next.pi || 'not known'}).` : next.short
  return { item, pi: reviewed, initial, ...(headings && comment ? { prefilledFrom: comment } : {}), ...(prefilledOther ? { prefilledOther } : {}), partly: headings && split?.moveValue === 'Partly', setup, next, moveNote, moveShort, moveWarn: !fromComment && next.missing }
}

// PIR-13, PIR-14: post the review and record it — the audit entry (as other Azure DevOps writes) and, for the Discussion
// in PI Review's memory, a fresh read later. Returns the new comment's ID.
// PIR-34: Edit review… — replace the viewer's own review comment and record it (the audit entry "Edit PI review").
// PIR-76: converted — an old-format comment replaced in the review format ("Convert PI review (old format)").
// A write without a clear answer: the Discussion is read again. The write counts when the comment is there with this
// text; an UnsureWrite says that it could not be checked, so nobody posts the review a second time.
export class UnsureWrite extends Error {}
const sameText = (a: string, b: string) => a.replace(/\s+/g, ' ').trim() === b.replace(/\s+/g, ' ').trim()
async function confirmedWrite(env: ReviewEnv, item: AzureWorkItem, text: string, write: () => Promise<number>, commentId?: number): Promise<number> {
  const entry = discussionOf(item.key), before = new Set(entry?.state === 'done' ? entry.comments.map((comment) => comment.id) : [])
  try { return await write() } catch (failure) {
    const message = failure instanceof Error ? failure.message : 'unknown error'
    if (rateLimitWait(failure) != null || /PAT (was )?rejected|Access denied|Nothing was (posted|changed)/i.test(message)) throw failure
    try { await readDiscussionInto(env.config!, env.pat, item, { fresh: true }) }
    catch { throw new UnsureWrite(`${message} The Discussion could not be read again, so it is not known whether the review was saved: look in Azure DevOps before you post again.`) }
    const now = discussionOf(item.key), wanted = commentText(text), me = { email: env.email, name: env.name }
    const found = now?.state === 'done' ? now.comments.find((comment) => (commentId ? comment.id === commentId : !before.has(comment.id) && isOwnComment(comment, me)) && sameText(comment.text, wanted)) : undefined
    if (found) return found.id
    throw failure
  }
}
export async function editAndAudit(env: ReviewEnv, item: AzureWorkItem, commentId: number, form: ReviewForm, text: string, pi: string, converted = false) {
  if (!env.config) throw new Error('Connect the Time Writing connection (with its PAT) to edit a review.')
  const id = await confirmedWrite(env, item, text, () => updateReview(env.config!, env.pat, item, commentId, text), commentId)
  env.addAudit({ actor: auditActor(), action: converted ? 'Convert PI review (old format)' : 'Edit PI review', entity: 'AzureDevOps Feature', entityId: String(item.id), detail: `${converted ? 'Old-format comment' : 'PI review comment'} ${id} in the Discussion of Feature #${item.id} ${converted ? 'converted to the review format' : 'edited'}${pi ? ` (${piLabel(pi)})` : ''}: ${reviewSummary(form)}.` })
  return id
}
export async function postAndAudit(env: ReviewEnv, item: AzureWorkItem, form: ReviewForm, text: string, pi: string) {
  if (!env.config) throw new Error('Connect the Time Writing connection (with its PAT) to post a review.')
  const id = await confirmedWrite(env, item, text, () => postReview(env.config!, env.pat, item, text))
  env.addAudit({ actor: auditActor(), action: 'Post PI review', entity: 'AzureDevOps Feature', entityId: String(item.id), detail: `PI review comment ${id} added to the Discussion of Feature #${item.id}${pi ? ` (${piLabel(pi)})` : ''}: ${reviewSummary(form)}.` })
  return id
}

// DSC-05: after a post or an edit confirmed by Azure DevOps, the review is written to the poster's own file of the PI
// review store (src/piReviewStore.ts, loaded on demand). Never undoes or blocks the post: returns the sentence for the
// review's Background jobs entry ('' when the store is not used here) and whether the Git save failed.
export type PostedReview = { item: AzureWorkItem; commentId: number; text: string }
export async function storeReviews(env: ReviewEnv, posted: readonly PostedReview[]): Promise<{ text: string; failed: boolean }> {
  if (!posted.length || !env.reviewGit) return { text: '', failed: false }
  try {
    const { saveAfterPost } = await import('./piReviewStore')
    const config = env.config
    return await saveAfterPost(env, posted, { readBack: config ? (item) => readDiscussionInto(config, env.pat, item as AzureWorkItem, { fresh: true }) : undefined })
  } catch (failure) { return { text: ` Not stored in Git (${failure instanceof Error ? failure.message : String(failure)}): the review is in Azure DevOps and the next check stores it.`, failed: true } }
}

// PIR-13: Write review… — start (reads the Discussion first when not read in this page load, to prefill), post (a
// Background jobs entry "Post review · #id": post, audit, read the Discussion again so the tables show the new values),
// cancel.
// PIR-25: iterations — the page's Azure DevOps iterations (usePiChoice), for the next PI by its dates.
// A review that was not saved is kept in this page load per Feature and PI: Review… and Edit review… open it again.
const drafts = new Map<string, Writing>()
const draftKey = (item: Pick<AzureWorkItem, 'key'>, reviewed: string) => `${item.key}|${reviewed.toLowerCase()}`
export function useReviewWriter(pi: string, iterations: PiIterations = { list: null }, { others = false }: { others?: boolean } = {}) {
  const env = useContext(ReviewEnvContext)
  const [writing, setWriting] = useState<Writing | null>(null)
  const ownNow = (item: AzureWorkItem, reviewed: string) => ownReviewIn(discussionOf(item.key), reviewed, { email: env?.email, name: env?.name }, formSetupOf(env))?.comment
  const draftOf = (item: AzureWorkItem) => drafts.get(draftKey(item, reviewedPiOf(item, pi)))
  const keepDraft = (draft: Writing) => { drafts.set(draftKey(draft.item, draft.pi), draft); setWriting((open) => open ?? draft) }
  async function start(item: AzureWorkItem) {
    if (!env?.config) return
    const draft = draftOf(item)
    if (draft) { setWriting(draft); return }
    if (discussionOf(item.key)?.state !== 'done') {
      // Without the Discussion it is not known whether I reviewed this PI already: no empty form that posts a second review.
      try { await readDiscussionInto(env.config, env.pat, item) }
      catch (failure) { recordJob(`pireview:post:${item.key}:read`, `Post review · #${item.id}`, { text: `The Discussion of #${item.id} could not be read: ${failure instanceof Error ? failure.message : 'unknown error'} The form was not opened, because your review may be there already. Use Review… again.`, failed: true }); return }
      const mine = others ? undefined : ownNow(item, reviewedPiOf(item, pi))
      if (mine) { startEdit(item, mine); return }
    }
    const known = ownNow(item, reviewedPiOf(item, pi))?.id
    setWriting({ ...startForm(item, pi, env.items, formSetupOf(env), iterations), ...(known ? { known } : {}) })
  }
  // PIR-34: Edit review… — the form prefilled from the viewer's own review comment; saving replaces that comment.
  function startEdit(item: AzureWorkItem, comment: WorkItemComment) {
    if (!env?.config) return
    const draft = draftOf(item)
    if (draft) { setWriting(draft); return }
    setWriting({ ...startForm(item, pi, env.items, formSetupOf(env), iterations, new Date(), comment), editing: { commentId: comment.id, date: shownDateOf(comment), text: comment.text } })
  }
  // PIR-76 (temporary, LIM-235): Convert… — the form prefilled from an old-format comment of mine (oldFormatForm), the
  // reviewed PI chosen in the form (default the page's PI); saving replaces that comment (the edit of Edit review…).
  function startConvert(item: AzureWorkItem, comment: WorkItemComment, options: string[]) {
    if (!env?.config) return
    const old = oldFormatOf(comment.text)
    if (!old) return
    const base = startForm(item, pi, env.items, formSetupOf(env), iterations, new Date(), comment)
    setWriting({ ...base, initial: oldFormatForm(old, base.initial, base.setup), partly: old.moveValue === 'Partly', editing: { commentId: comment.id, date: shownDateOf(comment), text: comment.text }, converting: { options } })
  }
  // PIR-34: save an edit — a Background jobs entry "Edit review · #id": update the comment, audit, read the Discussion
  // again; a failed edit opens the pop-up again with what was typed, the error and "Post as a new review instead".
  // PIR-76: a conversion is saved the same way, for the reviewed PI chosen in the form.
  function saveEdit(current: Writing, form: ReviewForm, text: string) {
    if (!env?.config || !current.editing) return
    const { item } = current, commentId = current.editing.commentId, config = env.config, converted = Boolean(current.converting)
    const reviewed = converted ? form.reviewedPi || current.pi : current.pi
    setWriting(null)
    const started = runInBackground(`pireview:edit:${item.key}`, converted ? `Convert review · #${item.id}` : `Edit review · #${item.id}`, async (progress) => {
      progress(`Saving the ${converted ? 'converted' : 'edited'} review of #${item.id}…`)
      let id = commentId
      try {
        // The comment as Azure DevOps holds it now: an edit made elsewhere since the form opened is never overwritten.
        await readDiscussionInto(config, env.pat, item, { fresh: true })
        const entry = discussionOf(item.key), now = entry?.state === 'done' ? entry.comments.find((comment) => comment.id === commentId) : undefined
        if (entry?.state === 'done' && !now) throw new Error('This review was deleted in Azure DevOps after you opened it. Nothing was changed.')
        if (now && current.editing!.text != null && now.text !== current.editing!.text) throw new Error('This review was edited in Azure DevOps after you opened it. Nothing was changed: copy what you need, close this form and use Edit review… again.')
        id = await editAndAudit(env, item, commentId, form, text, reviewed, converted)
      }
      catch (failure) {
        const message = failure instanceof Error ? failure.message : 'unknown error', unsure = failure instanceof UnsureWrite
        const back: Writing = { ...current, initial: form, editing: { ...current.editing!, failed: message, unsure } }
        keepDraft(back)
        return { text: `${unsure ? `The edit of the review of #${item.id} is not confirmed` : `The review of #${item.id} was not edited`}: ${message} Your text is kept: open the review of this Feature again.`, failed: true, action: { label: 'Open the review again', run: () => setWriting(back) } }
      }
      drafts.delete(draftKey(item, current.pi))
      progress(`Reading the Discussion of #${item.id} again…`)
      let readError = ''
      try { await readDiscussionInto(config, env.pat, item, { fresh: true }) } catch (failure) { readError = failure instanceof Error ? failure.message : 'unknown error' }
      const stored = await storeReviews(env, [{ item, commentId: id, text }])
      if (readError) return { text: `Edited the review of #${item.id}, but the Discussion could not be read again: ${readError}${stored.text}`, failed: true }
      return { text: `${converted ? 'Converted the old-format comment' : 'Edited the review'} of #${item.id} and read back: ${reviewSummary(form)}.${stored.text}`, failed: stored.failed }
    })
    if (!started) recordJob(`pireview:edit:${item.key}:busy`, `Edit review · #${item.id}`, { text: `The review of #${item.id} is being saved already: wait for it. Nothing else was changed.`, failed: true })
  }
  // PIR-13: post (a new comment) — or, for Edit review… (PIR-34), save the edit.
  function post(form: ReviewForm, text: string) {
    if (!writing) return
    if (writing.editing) saveEdit(writing, form, text)
    else postNew(form, text)
  }
  // PIR-34: "Post as a new review instead" after a failed edit — the same form posted as a new comment.
  function postNew(form: ReviewForm, text: string) {
    if (!env?.config || !writing) return
    const current = writing, { item, pi: reviewed } = current, config = env.config
    setWriting(null)
    const started = runInBackground(`pireview:post:${item.key}`, `Post review · #${item.id}`, async (progress) => {
      progress(`Posting the review of #${item.id}…`)
      let id: number
      try {
        // As the bulk post: read again first, so a review of mine posted elsewhere meanwhile gets no second one.
        await readDiscussionInto(config, env.pat, item, { fresh: true }).catch((failure: unknown) => { throw new Error(`Its Discussion could not be read: ${failure instanceof Error ? failure.message : 'unknown error'} Nothing was posted.`) })
        const mine = ownNow(item, reviewed), known = current.editing?.commentId ?? current.known
        if (mine && mine.id !== known) throw new Error('Your review of this PI is in the Discussion already. Nothing was posted: close this form and use Edit review….')
        id = await postAndAudit(env, item, form, text, reviewed)
      }
      catch (failure) {
        // PIR-13: nothing typed is lost — the form opens again, unless another one is open: then from Background jobs.
        const message = failure instanceof Error ? failure.message : 'unknown error', unsure = failure instanceof UnsureWrite
        const known = current.editing?.commentId ?? current.known
        const back: Writing = { ...current, initial: form, editing: undefined, ...(known ? { known } : {}), failed: message }
        keepDraft(back)
        return { text: `${unsure ? `The review of #${item.id} is not confirmed` : `The review of #${item.id} was not posted`}: ${message} Your text is kept: open the review of this Feature again.`, failed: true, action: { label: 'Open the review again', run: () => setWriting(back) } }
      }
      drafts.delete(draftKey(item, reviewed))
      progress(`Reading the Discussion of #${item.id} again…`)
      let readError = ''
      try { await readDiscussionInto(config, env.pat, item, { fresh: true }) } catch (failure) { readError = failure instanceof Error ? failure.message : 'unknown error' }
      progress(`Storing the review of #${item.id} in Git…`)
      const stored = await storeReviews(env, [{ item, commentId: id, text }])
      if (readError) return { text: `Posted to the Discussion of #${item.id}, but it could not be read again: ${readError} Use ↻ Read again in the Feature.${stored.text}`, failed: true }
      return { text: `Posted to the Discussion of #${item.id} and read back: ${reviewSummary(form)}.${stored.text}`, failed: stored.failed }
    })
    if (!started) recordJob(`pireview:post:${item.key}:busy`, `Post review · #${item.id}`, { text: `A review of #${item.id} is being posted already: wait for it, then write again if needed. Nothing else was posted.`, failed: true })
  }
  return { writing, start, startEdit, startConvert, post, postNew, cancel: () => { if (writing) drafts.delete(draftKey(writing.item, writing.pi)); setWriting(null) } }
}

// PIR-34: Edit review… on PI Review and My PI Review — the viewer's own review of a Feature for the chosen PI
// (ownReviewOf; PIR-49: headed "Feature Review for <the chosen PI>"), by the viewer's work email, else their display
// name; none when `others` (a lead showing another person's Features in My PI Review).
export function useOwnReview(pi: string, { others = false, me }: { others?: boolean; me?: { email?: string; name?: string } } = {}) {
  const env = useContext(ReviewEnvContext)
  const viewer = { email: me?.email || env?.email || '', name: me?.name || env?.name || '' }
  const period = reviewPeriodOf(pi)
  return (item: AzureWorkItem) => {
    if (others) return undefined
    const entry = discussionOf(item.key)
    return ownReviewOf(entry?.state === 'done' ? entry.comments : undefined, period, viewer, formSetupOf(env))
  }
}

// PIR-18: forget a Feature's Discussion read in this page load after a review was posted from elsewhere (the Close
// pop-up), so PI Review reads it again.
export const forgetDiscussion = (item: Pick<AzureWorkItem, 'key'>) => { if (discussionOf(item.key)) setDiscussion(item.key, undefined) }

// PIR-17, PIR-35: read the Discussions of the given Features (My PI Review: the Features shown; PI Review: my own Features
// of the chosen PI) that are not read yet in this page load — 3 at a time, waiting when Azure DevOps asks to slow down
// (readDiscussions, PIR-06), only the comments on or after "PI Review starts from" (PIR-33) — once per Feature list, and
// again when that date changed. Nothing is read while blocked. Returns how many of them are still to be read while that
// read runs (0: none), for the page's status line.
const running = new Set<string>(), runningListeners = new Set<() => void>()
let runningVersion = 0
const setRunning = (key: string, on: boolean) => { if (on) running.add(key); else running.delete(key); runningVersion += 1; for (const listener of runningListeners) listener() }
const subscribeRunning = (listener: () => void) => { runningListeners.add(listener); return () => { runningListeners.delete(listener) } }
// KB-140: the Feature lists whose automatic read has finished (in this page load), so a page can offer Retry for a
// Discussion it left unread (a read stopped by a second 429 or a refused PAT).
const settled = new Set<string>()
export function useDiscussionsRead(config: AzureConfig | null, pat: string, features: readonly AzureWorkItem[], blocked: string, onDone?: (result: BulkReadResult, count: number) => void) {
  return useDiscussionsReadState(config, pat, features, blocked, onDone).pending
}
// pending: as useDiscussionsRead; settled — the read of this list has finished (nothing is read for it now).
export function useDiscussionsReadState(config: AzureConfig | null, pat: string, features: readonly AzureWorkItem[], blocked: string, onDone?: (result: BulkReadResult, count: number) => void) {
  useSyncExternalStore(subscribeDiscussions, discussionsVersion)
  useSyncExternalStore(subscribeRunning, () => runningVersion)
  const readKey = useRef('')
  const listKey = features.length ? `${discussionsFrom()}|${features.map((item) => item.key).join(',')}` : ''
  useEffect(() => {
    if (blocked || !config || !listKey || readKey.current === listKey) return
    readKey.current = listKey
    // KB-140: a Discussion shown as being read while no read of it is under way (its read was dropped) is read again.
    const targets = features.filter((item) => { const entry = discussionOf(item.key); return !entry || (entry.state === 'loading' && !discussionReading(item)) })
    if (!targets.length) return
    const byId = new Map(targets.map((item) => [item.id, item]))
    setRunning(listKey, true)
    void readDiscussions(targets.map((item) => item.id), (id) => readDiscussionInto(config, pat, byId.get(id)!), { rateWait: rateLimitWait }).then((result) => { settled.add(listKey); setRunning(listKey, false); onDone?.(result, targets.length) })
  }, [listKey, blocked, config, pat, features]) // eslint-disable-line react-hooks/exhaustive-deps
  const done = !blocked && Boolean(listKey) && settled.has(listKey) && !running.has(listKey)
  if (blocked || !running.has(listKey)) return { pending: 0, settled: done }
  return { pending: features.filter((item) => { const state = discussionOf(item.key)?.state; return state !== 'done' && state !== 'error' }).length, settled: false }
}

// PIR-37: Post for several Features — ONE Background jobs entry "PI review for {n} Features": per Feature the Discussion
// read again, then a new comment (postAndAudit, as Write review…) or my review replaced (editAndAudit, as Edit review…),
// then read again so the table shows it; a failure on one never stops the others; the job ends with what was posted,
// replaced and failed, with the reasons. One bulk job at a time (no double post); a Feature whose single post or edit is
// running fails with that reason. me / others / iterations: as useOwnReview.
// KB-155, PIR-80: start — the pop-up reads the ticked Features' Discussions again first (3 at a time, waiting when
// Azure DevOps asks to slow down, as the page's read) and decides which get my review replaced from what Azure DevOps
// holds then — not from the Discussions as read when the page opened, which may be older than a review written or
// deleted since (in Azure DevOps, another tab): those made the job refuse the Feature. opening: the Features being
// read for the pop-up (null when none).
// PIR-83: each row starts from that Feature's review (rowStartOf: mine, else the latest of the PI, else my old-format
// comment, else the defaults). PIR-84: post — the rows to write (each its own review) 3 at a time with the rate-limit
// handling of the reads; skipped: the rows not written (Unchanged, Blocked), named in the result; Retry failed in the
// finished entry runs the failed rows again with the same values, as a new job.
export function useBulkReview(pi: string, iterations: PiIterations & { problem?: string }, { others = false, me }: { others?: boolean; me?: { email?: string; name?: string } } = {}) {
  const env = useContext(ReviewEnvContext)
  // Retry failed runs later: it takes the connection and the PAT of that moment.
  const latest = useRef(env)
  useEffect(() => { latest.current = env }, [env])
  const [writing, setWriting] = useState<BulkWriting | null>(null)
  const [opening, setOpening] = useState<AzureWorkItem[] | null>(null)
  const viewerOf = (current: ReviewEnv) => ({ email: me?.email || current.email || '', name: me?.name || current.name || '' })
  async function start(items: AzureWorkItem[]) {
    if (!env?.config || !items.length || opening) return
    const config = env.config, byId = new Map(items.map((item) => [item.id, item]))
    setOpening(items)
    try { await readDiscussions(items.map((item) => item.id), (id) => readDiscussionInto(config, env.pat, byId.get(id)!, { fresh: true }), { rateWait: rateLimitWait }) } finally { setOpening(null) }
    const setup = formSetupOf(env), viewer = viewerOf(env)
    setWriting(startBulkForm(items.map((item) => ({ item })), pi, env.items, setup, iterations, new Date(), (item, movePi) => rowStartOf(discussionOf(item.key), reviewedPiOf(item, pi), viewer, setup, movePi, others)))
  }
  function run(jobs: readonly BulkJob[], skipped: readonly BulkOutcome[], reviewed: string) {
    const env = latest.current
    if (!env?.config || !jobs.length) return
    const config = env.config, setup = formSetupOf(env), viewer = viewerOf(env)
    const label = `PI review for ${jobs.length} Feature${jobs.length === 1 ? '' : 's'}`
    const keys = jobs.map(({ target }) => target.item.key)
    const started = runInBackground('pireview:bulk', label, async (progress) => {
      const written: PostedReview[] = []
      markBulk(keys, true)
      try {
        const outcomes = await runBulkReview(jobs, {
          busy: (item) => isRunning(`pireview:post:${item.key}`) || isRunning(`pireview:edit:${item.key}`) ? `A review of #${item.id} is being written already (see the top bar). Nothing was posted to it here.` : '',
          ownNow: async (item) => {
            await readDiscussionInto(config, env.pat, item, { fresh: true })
            // PIR-376: also for a lead showing another person — my newest review there, so Retry never posts a second one.
            return ownReviewIn(discussionOf(item.key), reviewed, viewer, setup)?.comment
          },
          post: async (item, form, text) => { const id = await postAndAudit(env, item, form, text, reviewed); written.push({ item, commentId: id, text }); return id },
          edit: async (item, commentId, form, text) => { const id = await editAndAudit(env, item, commentId, form, text, reviewed); written.push({ item, commentId: id, text }); return id },
          reread: (item) => readDiscussionInto(config, env.pat, item, { fresh: true }),
        }, progress, { rateWait: rateLimitWait })
        const again = failedJobs(jobs, outcomes)
        // DSC-05: the reviews written, into the poster's own file ("PI reviews: {n} by {name}").
        if (written.length) progress('Storing the reviews in Git…')
        const stored = await storeReviews(env, written)
        const summary = bulkSummary([...outcomes, ...skipped])
        return { text: `${summary.text}${stored.text}`, failed: summary.failed || stored.failed, ...(again.length ? { action: { label: `Retry failed (${again.length})`, run: () => run(again, [], reviewed) } } : {}) }
      } finally { markBulk(keys, false) }
    })
    if (!started) recordJob('pireview:bulk:busy', label, { text: 'A PI review for several Features is being posted already: wait for it to finish, then write again. Nothing was posted.', failed: true })
  }
  function post(jobs: readonly BulkJob[], skipped: readonly BulkOutcome[] = []) {
    if (!writing || writing.problem) return false
    // PIR-37: while another bulk post runs the pop-up stays open with everything typed.
    if (isRunning('pireview:bulk')) { setWriting({ ...writing, waiting: 'A PI review for several Features is being posted already. Your text is kept here: post it when that job has finished.' }); return false }
    const reviewed = writing.pi
    setWriting(null)
    run(jobs, skipped, reviewed)
    return true
  }
  return { writing, opening, start, post, cancel: () => setWriting(null) }
}
