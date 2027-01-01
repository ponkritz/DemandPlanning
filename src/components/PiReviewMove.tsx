import { useContext, useEffect, useMemo, useSyncExternalStore } from 'react'
import { Modal, WriteBlocked } from './ui'
import { DataTable, type DataColumn } from './DataTable'
import { ReviewEnvContext } from '../reviewEnv'
import { usePiIterations } from '../pages/usePiChoice'
import { useNow } from '../useNow'
import { ReadOnlyContext, useWriteBlock } from '../useCan'
import { listJobs, runInBackground, subscribeJobs } from '../backgroundJobs'
import { collectionUrl, isCloudBase } from '../azureClient'
import { discussionOf, piOptions } from '../piReview'
import { discussionReadBlock } from '../piReviewPost'
import { piCutoff, reviewStartOf } from '../piReviewStart'
import { formSetupOf, useDiscussionsReadState } from '../piReviewWriter'
import { usePiReviewStore } from '../piReviewStore'
import { localDay, myReviewFeatures } from '../piReviewReminder'
import { freeStartSlot, moveButton, moveCandidatesOf, movePiOf, moveResultText, moveReviewedFeatures, moveTitle, startSlotHolder, subscribeStartSlot, takeStartSlot, type MoveRow } from '../piReviewMove'
import { piName, type Me } from '../myWork'
import type { AzureWorkItem } from '../domain'

// PIR-220…PIR-222: the move after the PI Review meeting — loaded on demand by the app (NFR-08) for a person with the Time
// Writing connection and its PAT, who they are known, not with the sample nor in View as. From the day after the
// meeting date of a PI (PIR-218), their Features of that PI whose own latest review for the PI says Move to next PI = Yes
// (piReviewMove.ts) are listed in a pop-up once per opening of the tool, after the other start pop-ups (waiting) and
// never with the PI review reminder (the start slot): Later closes it until the next opening; Move N Features moves each
// Feature and its open User Stories to the PI the review names, as a background job — never without that click. Nothing
// on-premises (read only) and nothing while a Discussion is still being read; without "Move items to another Sprint or PI"
// (work.move, CON-102) the button is disabled with the reason. onShown: whether the pop-up is open (others wait for it).
// onMoved: the items read back, merged into the app's data (SPD-09); onFailed: a failed write fetches again (SPD-10).
type Phase = 'waiting' | 'open' | 'closed'
let phase: Phase = 'waiting'
const listeners = new Set<() => void>()
const subscribePhase = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
const setPhase = (next: Phase) => { if (phase === next || phase === 'closed') return; phase = next; for (const listener of listeners) listener() }
const jobKey = 'pir:move-after-meeting'
const rowKey = (row: MoveRow) => String(row.feature.id)
export function PiReviewMove({ email, name: myName, absenceEpicId, waiting, onShown, onMoved, onFailed }: { email?: string; name?: string; absenceEpicId: number | undefined; waiting: boolean; onShown?: (open: boolean) => void; onMoved: (items: AzureWorkItem[], detail: string) => void; onFailed: () => Promise<void> | void }) {
  const me = useMemo((): Me | undefined => email || myName ? { ...(email ? { email } : {}), ...(myName ? { name: myName } : {}) } : undefined, [email, myName])
  const env = useContext(ReviewEnvContext)
  const config = env?.config ?? null, pat = env?.pat ?? '', isSample = env?.isSample ?? true
  const items = useMemo(() => env?.items ?? [], [env?.items])
  const iterations = usePiIterations({ config, pat, isSample })
  const now = useNow(60_000)
  const today = localDay(now)
  const setup = formSetupOf(env)
  const start = reviewStartOf(setup)
  const options = useMemo(() => piOptions(iterations.list ?? [], items), [iterations.list, items])
  const cutoff = piCutoff(start, iterations.list, options)
  // PIR-220: the PI with the latest meeting already held that holds Features assigned to me; only once the iteration tree
  // is read (or cannot be), so the PI it moves to is looked up in the whole tree.
  const target = iterations.done ? movePiOf(options, cutoff, setup, today, (pi) => myReviewFeatures(items, pi, me, absenceEpicId).length > 0) : undefined
  const features = target ? myReviewFeatures(items, target.pi, me, absenceEpicId) : []
  const name = myName?.trim()
  // On-premises servers are read only (writes go to dev.azure.com only): nothing is offered there.
  const onPremises = config && !isCloudBase(collectionUrl(config)) ? 'on-premises' : ''
  const readBlocked = discussionReadBlock({ isSample, config, pat }) || (name ? '' : 'Your name in Azure DevOps is not known.') || onPremises
  useDiscussionsReadState(config, pat, features, readBlocked)
  const store = usePiReviewStore(target?.pi ?? '')
  const found = target && !readBlocked ? moveCandidatesOf({ items, pi: target.pi, me, absenceEpicId, name, setup, options, entryOf: (item) => discussionOf(item.key), storedOf: (item) => store.stored(item, start) }) : null
  const rows = found?.known ? found.rows : []
  // CON-102: the right of Sprint check's Move; while the roles are not loaded yet the pop-up waits (not a refusal).
  const readOnly = useContext(ReadOnlyContext)
  const jobs = useSyncExternalStore(subscribeJobs, listJobs)
  const running = jobs.some((job) => job.key === jobKey && job.state === 'running')
  const why = useWriteBlock().why('work.move') || (running ? 'Features are being moved already: see Background jobs.' : '')
  const shown = useSyncExternalStore(subscribePhase, () => phase)
  const slot = useSyncExternalStore(subscribeStartSlot, startSlotHolder)
  const isDue = rows.length > 0 && !readOnly
  useEffect(() => { if (isDue && !waiting && shown !== 'closed' && takeStartSlot('move')) setPhase('open') }, [isDue, waiting, shown, slot])
  useEffect(() => { if (shown === 'closed' || (shown === 'open' && !isDue)) freeStartSlot('move') }, [shown, isDue])
  const open = isDue && shown === 'open' && slot === 'move'
  const close = () => setPhase('closed')
  useEffect(() => { onShown?.(open) }, [open, onShown])
  if (!open || !target || !config) return null
  const title = moveTitle(rows)
  const reviewed = piName(target.pi)
  const columns: DataColumn<MoveRow>[] = [
    { id: 'id', label: 'ID', value: (row) => row.feature.id, render: (row) => row.feature.url ? <a href={row.feature.url} target="_blank" rel="noreferrer" title={`Open Feature #${row.feature.id} in Azure DevOps`}>#{row.feature.id}</a> : `#${row.feature.id}`, align: 'right', groupable: false },
    { id: 'title', label: 'Title', value: (row) => row.feature.title },
    { id: 'from', label: 'From', value: (row) => row.fromPi },
    { id: 'to', label: 'To', value: (row) => row.toPi },
    { id: 'stories', label: 'Open User Stories', value: (row) => row.stories.length, align: 'right' },
  ]
  function move() {
    if (why || !config) return
    const chosen = [...rows]
    const started = runInBackground(jobKey, title, async (progress) => {
      const result = await moveReviewedFeatures(config, pat, chosen, target!.pi, { progress })
      const text = moveResultText(result, chosen)
      if (result.moved.length) onMoved(result.moved, `PI Review meeting of ${reviewed} (PIR-222): ${text}`)
      // SPD-10: a failed write may still have reached Azure DevOps: fetch again.
      if (result.failed.length) { progress('Refreshing the backlog…'); await onFailed() }
      return { text, failed: result.failed.length > 0 || result.skipped.length > 0 }
    })
    if (started) close()
  }
  return <Modal eyebrow="PI REVIEW" title={title} wide form={false} onClose={close}>
    <DataTable id="pir-move-after-meeting" groupFilter={false} rows={rows} rowKey={rowKey} columns={columns} defaultSort={{ id: 'id', desc: false }} status={`${rows.length} of ${rows.length} Features`} empty="No Feature to move." />
    <div className="modal-actions">
      <WriteBlocked reason={why} />
      <button type="button" className="ghost" onClick={close}>Later</button>
      <button type="button" className="primary" autoFocus disabled={Boolean(why)} title={why || undefined} onClick={move}>{moveButton(rows)}</button>
    </div>
  </Modal>
}
