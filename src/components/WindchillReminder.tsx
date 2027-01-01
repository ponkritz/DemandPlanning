import { useEffect, useState, useSyncExternalStore } from 'react'
import { utcToday } from '../businessTime'
import { formatDate, monthName, pad2 } from '../format'
import { freeStartSlot, startSlotHolder, subscribeStartSlot, takeStartSlot } from '../piReviewMove'
import { labelForView, streamNamedBy } from '../streams'
import { useNow } from '../useNow'
import type { WindchillWorkspace } from '../useWindchill'
import { isReminded, remindsFor, uploadState } from '../windchillReminder'
import type { WindchillView } from '../windchillViews'
import { useReminder, WindchillGuideDialog, type GuideGit } from './WindchillGuide'
import { Modal, Notice } from './ui'

// The pop-up of this page load: once per opening of the app, kept outside the component as the broadcast tasks do.
type Phase = 'waiting' | 'open' | 'closed'
let phase: Phase = 'waiting'
const listeners = new Set<() => void>()
const subscribePhase = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
const setPhase = (next: Phase) => { if (phase === next || phase === 'closed') return; phase = next; for (const listener of listeners) listener() }

// CON-273, CON-274: each month, from day 1 until the file is uploaded: a notice at the top of every page and one pop-up
// per opening of the app, for the people who may import (or those chosen in Admin). After the last day it is overdue.
// exports: the Windchill exports in this person's menu; empty when they may not import, and in View as.
export function WindchillReminder({ git, exports, windchill, me, waiting, onShown }: { git: GuideGit; exports: WindchillView[]; windchill: WindchillWorkspace; me: string; waiting: boolean; onShown: (open: boolean) => void }) {
  const setup = useReminder(git), today = utcToday(useNow(60000))
  const shownPhase = useSyncExternalStore(subscribePhase, () => phase), slot = useSyncExternalStore(subscribeStartSlot, startSlotHolder)
  // The uploads of other people are known only after the exports were read from Git at start (waiting).
  const [ready, setReady] = useState(!waiting)
  if (!ready && !waiting) setReady(true)
  const [guideOf, setGuideOf] = useState('')
  const open = !ready || !setup || git.isSample || !isReminded(setup.file.people, me) ? [] : exports.map((view) => ({ view, state: uploadState(remindsFor(setup.file.exports[view.id], Boolean(streamNamedBy([view.name], 'windchill'))), windchill.sources.find((entry) => entry.viewId === view.id)?.fetchedAt, today, setup.file.lastDay) })).filter((entry) => entry.state === 'due' || entry.state === 'late')
  const due = open.length > 0, guided = exports.find((view) => view.id === guideOf)
  useEffect(() => { if (due && !waiting && shownPhase !== 'closed' && takeStartSlot('windchill')) setPhase('open') }, [due, waiting, shownPhase, slot])
  useEffect(() => { if (shownPhase === 'closed' || (shownPhase === 'open' && !due)) freeStartSlot('windchill') }, [shownPhase, due])
  const asking = due && shownPhase === 'open' && slot === 'windchill'
  useEffect(() => { onShown(asking) }, [asking]) // eslint-disable-line react-hooks/exhaustive-deps
  const dialog = guided && <WindchillGuideDialog view={guided} guide={setup?.file.exports[guided.id]} windchill={windchill} git={git} onClose={() => setGuideOf('')} />
  if (!due) return <>{dialog}</>
  const late = open.some((entry) => entry.state === 'late'), month = monthName(today.slice(0, 7)), by = formatDate(`${today.slice(0, 8)}${pad2(setup!.file.lastDay)}`)
  const names = open.map(({ view }) => labelForView(view.name, 'windchill'))
  const start = (id: string) => { setPhase('closed'); setGuideOf(id) }
  const buttons = open.map(({ view }, index) => <button key={view.id} type="button" className="text-button" onClick={() => start(view.id)}>Upload {names[index]} →</button>)
  return <section className="data-notices" aria-label="Windchill reminder">
    <Notice tone={late ? 'warning' : 'info'}><strong>{late ? 'Windchill export overdue' : 'Windchill export due'}:</strong> {names.join(', ')} not uploaded in {month}. {late ? `It was due by ${by}.` : `Upload by ${by}.`} <span className="button-row">{buttons}</span></Notice>
    {asking && !guided && <Modal eyebrow="WINDCHILL · EXPORTS" title={late ? 'Windchill export overdue' : 'Upload the Windchill export'} form={false} onClose={() => setPhase('closed')}>
      <p>Not uploaded yet in {month}. {late ? `It was due by ${by}.` : `Upload by ${by}.`}</p>
      <ul>{open.map(({ view }, index) => <li key={view.id}>{names[index]} <button type="button" className="text-button" onClick={() => start(view.id)}>How to export and upload →</button></li>)}</ul>
      <div className="modal-actions"><button type="button" className="ghost" onClick={() => setPhase('closed')}>Later</button></div>
    </Modal>}
    {dialog}
  </section>
}
