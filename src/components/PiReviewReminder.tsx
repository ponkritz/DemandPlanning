import { useContext, useEffect, useMemo, useSyncExternalStore } from 'react'
import { Modal, Notice } from './ui'
import { ReviewEnvContext } from '../reviewEnv'
import { usePiIterations } from '../pages/usePiChoice'
import { useNow } from '../useNow'
import { discussionOf, piOptions } from '../piReview'
import { discussionReadBlock, reviewPeriodOf } from '../piReviewPost'
import { piCutoff, reviewStartOf } from '../piReviewStart'
import { reminderDaysOf } from '../piReviewSetup'
import { formSetupOf, useDiscussionsReadState } from '../piReviewWriter'
import { usePiReviewStore } from '../piReviewStore'
import { closingPisOf, localDay, meetingDateOf, myReviewFeatures, pendingReviewsOf, rememberReminderPi, reminderMeeting, reminderTitle, reminderWhen, reviewStatusOf } from '../piReviewReminder'
import { freeStartSlot, startSlotHolder, subscribeStartSlot, takeStartSlot } from '../piReviewMove'
import type { Me } from '../myWork'

// PIR-214…PIR-217: the PI review reminder — loaded on demand by the app (NFR-08) for a person with the Time Writing
// connection and its PAT, who they are known, not with the sample nor in View as. When today is within the reminder days
// (PI Review → Setup → Dates and reminders, 10 by default) before the end date of a PI that holds Features assigned to
// them, their Discussions are read as My PI Review reads them (PIR-17, PIR-35; kept for this page load) and, once every
// status is known and at least one is Not reviewed:
//  - PIR-214: a pop-up, once per opening of the tool (each start or reload of the app, not each page change), after the
//    other start pop-ups (waiting) — Later closes it, Open My PI Review opens My PI Review on that PI;
//  - PIR-215: a notice at the top of every page, not dismissible, while reviews remain.
// Nothing while the count is not known (Discussions still being read), when a read failed, once every review is written,
// or after the PI's end date. onShown: whether the pop-up is open (other start pop-ups wait for it).
// PIR-219: a PI with a PI Review meeting date (PIR-218) is reminded until the day before the meeting, and the pop-up and
// the notice add the line "PI Review meeting on {date} — in {D} days."; the pop-up never shows together with the move
// pop-up of PIR-221 (one start slot for both, piReviewMove.ts).
// The pop-up of this page load: not asked yet, open, or closed (Later, ×, Escape, a click beside it, Open My PI Review) —
// kept outside the component, so it never opens twice in one page load; a reload starts again.
type Phase = 'waiting' | 'open' | 'closed'
let phase: Phase = 'waiting'
const listeners = new Set<() => void>()
const subscribePhase = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
const setPhase = (next: Phase) => { if (phase === next || phase === 'closed') return; phase = next; for (const listener of listeners) listener() }
export function PiReviewReminder({ email, name: myName, absenceEpicId, waiting, onOpen, onShown }: { email?: string; name?: string; absenceEpicId: number | undefined; waiting: boolean; onOpen: () => void; onShown?: (open: boolean) => void }) {
  // Me as My PI Review has it (my.self: the work email, else my name).
  const me = useMemo((): Me | undefined => email || myName ? { ...(email ? { email } : {}), ...(myName ? { name: myName } : {}) } : undefined, [email, myName])
  const env = useContext(ReviewEnvContext)
  const config = env?.config ?? null, pat = env?.pat ?? '', isSample = env?.isSample ?? true
  const items = useMemo(() => env?.items ?? [], [env?.items])
  const iterations = usePiIterations({ config, pat, isSample })
  const now = useNow(60_000)
  const today = localDay(now)
  const setup = formSetupOf(env)
  const start = reviewStartOf(setup), days = reminderDaysOf(setup)
  const options = useMemo(() => piOptions(iterations.list ?? [], items), [iterations.list, items])
  const cutoff = piCutoff(start, iterations.list, options)
  // PIR-216: the closing PI that holds Features assigned to me (soonest end first).
  const closing = closingPisOf(options, cutoff, today, days, (pi) => meetingDateOf(setup, pi)).find((entry) => myReviewFeatures(items, entry.pi, me, absenceEpicId).length > 0)
  const rows = closing ? myReviewFeatures(items, closing.pi, me, absenceEpicId) : []
  const name = myName?.trim()
  // The read of My PI Review (the same rules: nothing with the sample or without a PAT); without my name my reviews cannot
  // be known, so nothing is read and no reminder is shown.
  const readBlocked = discussionReadBlock({ isSample, config, pat }) || (name ? '' : 'Your name in Azure DevOps is not known.')
  useDiscussionsReadState(config, pat, rows, readBlocked)
  const store = usePiReviewStore(closing?.pi ?? '')
  const period = reviewPeriodOf(closing?.pi ?? '')
  const pending = closing && !readBlocked ? pendingReviewsOf(rows.map((item) => reviewStatusOf(discussionOf(item.key), { email, name }, period, setup, now.getTime(), store.stored(item, start)).state)) : null
  const due = closing && pending?.known && pending.pending > 0 ? { ...closing, pending: pending.pending } : null
  // PIR-214: asked once per opening of the tool, when due and no other start pop-up is open.
  const shown = useSyncExternalStore(subscribePhase, () => phase)
  const slot = useSyncExternalStore(subscribeStartSlot, startSlotHolder)
  const isDue = Boolean(due)
  // PIR-219: the start slot shared with the move pop-up (PIR-221) — taken to open, given back once closed (or while the
  // count is not known again), so the two never show together.
  useEffect(() => { if (isDue && !waiting && shown !== 'closed' && takeStartSlot('reminder')) setPhase('open') }, [isDue, waiting, shown, slot])
  useEffect(() => { if (shown === 'closed' || (shown === 'open' && !isDue)) freeStartSlot('reminder') }, [shown, isDue])
  const open = isDue && shown === 'open' && slot === 'reminder'
  const close = () => setPhase('closed')
  useEffect(() => { onShown?.(open) }, [open, onShown])
  if (!due) return null
  const title = reminderTitle(due.pending, due.pi), when = reminderWhen(due.pi, due.end, due.daysLeft)
  const meeting = due.meeting && due.daysToMeeting !== undefined ? reminderMeeting(due.meeting, due.daysToMeeting) : ''
  const go = () => { rememberReminderPi(due.pi); close(); onOpen() }
  return <>
    <Notice tone="warning" className="pir-reminder"><strong>{title}.</strong> {when}{meeting ? ` ${meeting}` : ''}{' '}<button type="button" className="text-button" onClick={go}>Open My PI Review →</button></Notice>
    {open && <Modal eyebrow="PI REVIEW" title={title} form={false} onClose={close}>
      <p>{when}</p>
      {meeting && <p>{meeting}</p>}
      <div className="modal-actions">
        <button type="button" className="ghost" onClick={close}>Later</button>
        <button type="button" className="primary" autoFocus onClick={go}>Open My PI Review</button>
      </div>
    </Modal>}
  </>
}
