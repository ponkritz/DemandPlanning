import { useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Modal } from './ui'
import { ReviewEnvContext } from '../reviewEnv'
import { useNow } from '../useNow'
import { discussionOf, piFeatures, piOptions } from '../piReview'
import { discussionReadBlock } from '../piReviewPost'
import { reviewStartOf } from '../piReviewStart'
import { formSetupOf, useDiscussionsReadState } from '../piReviewWriter'
import { usePiReviewStore } from '../piReviewStore'
import { localDay } from '../piReviewReminder'
import { freeStartSlot, startSlotHolder, subscribeStartSlot, takeStartSlot } from '../piReviewMove'
import { completionAllReviewed, completionAudience, completionDue, completionLine, completionMeeting, completionOf, completionPersonLine, completionPiOf, completionSlotId, completionTitle, everyFeatureReviewed, notReviewedHeading, readDoneMarks, readShownDays, rememberDone, rememberShownDay, shownOn, uncoveredFeatures } from '../piReviewCompletion'
import type { AzureWorkItem } from '../domain'
import { pageMemory } from '../pageMemory'

// PIR-230…PIR-233: the Scrum Master's review completion pop-up — loaded on demand by the app (NFR-08) with the gate of
// the other start pop-ups (the fetched data read, who the person is known, not in View as nor with the sample, the Time
// Writing connection and its PAT). Before anything is read it decides who (the Scrum Master role and the right to open
// PI Review), when (the last 3 working days before a PI's meeting date) and whether it opened today already for this
// person and PI (local storage); a PI before "PI Review starts from" (PIR-33) is never one; only then the PI review
// store of that PI is loaded and the Discussions it does not cover are read from Azure DevOps (PIR-232, in the
// background, read only). Once every status is known it opens, once per
// opening of the tool, after the other start pop-ups (waiting) and never with the reminder or the move pop-up (the start
// slot, PIR-233). The day is kept as soon as it opens. At 100% it opens once per person and PI (the done mark, kept when
// it opens at 100% and cleared when it opens below 100%; PIR-230 changed 13 Dec 2026). It writes nothing else.
// onOpen(pi): Open PI Review — the page on that PI with the Summary tab; onShown: whether it is open (others wait for it).
type Phase = 'waiting' | 'open' | 'closed'
let phase: Phase = 'waiting'
const listeners = new Set<() => void>()
const subscribePhase = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
const setPhase = (next: Phase) => { if (phase === next || phase === 'closed') return; phase = next; for (const listener of listeners) listener() }
// PI Review's remembered PI and tab (PIR-02, PIR-223): Open PI Review sets them to the PI and the Summary.
const piReviewPiKey = 'demand-planning-pi-review-pi-v1'
const piReviewTabKey = 'demand-planning-pi-review-tab-v1'
const rememberSummary = (pi: string) => { try { pageMemory.setItem(piReviewPiKey, pi); pageMemory.setItem(piReviewTabKey, 'summary') } catch { /* the page then opens on its default PI and tab */ } }
export function PiReviewCompletion({ email, name, roles, seesPiReview, absenceEpicId, waiting, onOpen, onShown }: { email?: string; name?: string; roles: readonly string[]; seesPiReview: boolean; absenceEpicId?: number; waiting: boolean; onOpen: () => void; onShown?: (open: boolean) => void }) {
  const env = useContext(ReviewEnvContext)
  const config = env?.config ?? null, pat = env?.pat ?? '', isSample = env?.isSample ?? true
  const items = useMemo(() => env?.items ?? [], [env?.items])
  const now = useNow(60_000)
  const today = localDay(now)
  const setup = formSetupOf(env)
  const start = reviewStartOf(setup)
  const person = (email || name || '').trim()
  const shown = useSyncExternalStore(subscribePhase, () => phase)
  // PIR-230: who and when, from what is in memory already (no read). The PIs of the fetched items: a PI without fetched
  // Features has nothing to show; a PI before "PI Review starts from" is left out by completionPiOf (by its number: no
  // second read of the iteration tree on app start).
  const audience = completionAudience({ roles, seesPiReview, viewingAs: Boolean(env?.viewingAs), isSample, connected: Boolean(config && pat.trim()) })
  const options = useMemo(() => audience ? piOptions([], items) : [], [audience, items])
  const target = audience && person ? completionPiOf(options, setup, today) : undefined
  // Once a day per person and PI: read when the page load's pop-up has not opened yet; after it opened (open or closed)
  // the stored day does not close it again.
  const [days] = useState(readShownDays)
  // At 100% once per person and PI: the done marks, read once per page load like the days. A PI with its mark is still
  // read on a later window day, so a drop below 100% shows the pop-up again.
  const [done] = useState(readDoneMarks)
  const usedUp = Boolean(target) && shown === 'waiting' && shownOn(days, person, target!.pi, today)
  const pi = target && !usedUp ? target.pi : ''
  // PIR-232: PI Review's Features of that PI (the toggle off), the store first, then the Discussions it does not cover.
  const features = pi ? piFeatures(items, pi, { absenceEpicId, withStories: false }) : []
  const store = usePiReviewStore(pi)
  const storedOf = (item: AzureWorkItem) => store.stored(item, start)
  const entryOf = (item: AzureWorkItem) => discussionOf(item.key)
  const toRead = pi && store.settled ? uncoveredFeatures(features, storedOf, entryOf) : []
  const readBlocked = discussionReadBlock({ isSample, config, pat })
  // The hook reads a list once (by its Features' keys), so a new array of the same Features reads nothing again.
  useDiscussionsReadState(config, pat, toRead, readBlocked)
  const completion = pi && store.settled && !readBlocked ? completionOf({ features, pi, setup, now: now.getTime(), entryOf, storedOf }) : null
  const isDue = completionDue(completion, done, person, pi)
  // PIR-233: the start slot shared with the reminder and the move pop-up — taken to open, given back once closed.
  const slot = useSyncExternalStore(subscribeStartSlot, startSlotHolder)
  useEffect(() => { if (isDue && !waiting && shown !== 'closed' && takeStartSlot(completionSlotId)) setPhase('open') }, [isDue, waiting, shown, slot])
  useEffect(() => { if (shown === 'closed' || (shown === 'open' && !isDue)) freeStartSlot(completionSlotId) }, [shown, isDue])
  const open = isDue && shown === 'open' && slot === completionSlotId
  // PIR-230: the day is used up as soon as the pop-up opens, whichever way it is closed.
  // The done mark: kept when it opens at 100%, cleared when it opens below 100%.
  useEffect(() => { if (open && target) { rememberShownDay(person, target.pi, today); rememberDone(person, target.pi, today, everyFeatureReviewed(completion)) } }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { onShown?.(open) }, [open, onShown])
  if (!open || !target || !completion?.known) return null
  const close = () => setPhase('closed')
  const go = () => { rememberSummary(target.pi); close(); onOpen() }
  return <Modal eyebrow="PI REVIEW" title={completionTitle(target.pi, completion.percent)} form={false} onClose={close}>
    <p>{completionLine(completion.reviewed, completion.features, completion.percent)}</p>
    <p>{completionMeeting(target.meeting, target.daysToMeeting)}</p>
    {completion.people.length
      ? <section className="pir-completion-people" aria-label={notReviewedHeading}>
        <p><strong>{notReviewedHeading}</strong></p>
        <ul className="pir-completion-list">{completion.people.map((entry) => <li key={`${entry.unassigned ? '' : 'p:'}${entry.person}`}>{completionPersonLine(entry)}</li>)}</ul>
      </section>
      : <p>{completionAllReviewed(target.pi)}</p>}
    <div className="modal-actions">
      <button type="button" className="ghost" onClick={close}>Close</button>
      <button type="button" className="primary" autoFocus onClick={go}>Open PI Review</button>
    </div>
  </Modal>
}
