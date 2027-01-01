import { useEffect, useState, useSyncExternalStore } from 'react'
import type { Role } from '../access'
import { recordJob } from '../backgroundJobs'
import { broadcastsNow, dismissedFor, dismissId, dismissFor, emptyBroadcasts, isTask, maxShown, occurrence, parseBroadcasts, setBroadcasts, shownBroadcasts, subscribeBroadcasts, type Broadcast, type BroadcastLink } from '../broadcasts'
import { utcToday } from '../businessTime'
import { freeStartSlot, startSlotHolder, subscribeStartSlot, takeStartSlot } from '../piReviewMove'
import { useNow } from '../useNow'
import type { GitStorage } from '../useGitStorage'
import { ReminderGuideDialog, type GuideGit } from './WindchillGuide'
import { Modal, Notice, WriteBlocked } from './ui'

type Shown = { id: string } & Broadcast
// BRD-14: a link of a broadcast — a page of the app opens it here (disabled with why when the person cannot open it or it
// no longer exists); a web link opens in a new tab, without this app's address (noopener, noreferrer).
// BRD-21: known — the page is in the app's menu (a built-in page, an added page, a Release Details or Other views entry).
// why: the reason a known page cannot be opened by this person ('' when it can), e.g. a stream not set up on this computer.
export interface PageLinks { known: (page: string) => boolean; canOpen: (page: string) => boolean; open: (page: string) => void; why?: (page: string) => string }
function Links({ links, nav, onOpen }: { links?: BroadcastLink[]; nav: PageLinks; onOpen?: () => void }) {
  if (!links?.length) return null
  return <span className="button-row broadcast-links">{links.map((link, index) => link.url
    ? <a key={index} className="text-button" href={link.url} target="_blank" rel="noopener noreferrer" title={link.url}>{link.label} →</a>
    : !nav.known(link.page!) || !nav.canOpen(link.page!) ? <span key={index} className="muted">{link.label}: {!nav.known(link.page!) ? 'this page is no longer in the app' : nav.why?.(link.page!) || 'your role cannot open this page'}</span>
    : <button key={index} type="button" className="text-button" onClick={() => { onOpen?.(); nav.open(link.page!) }}>{link.label} →</button>)}</span>
}

// The task pop-up of this page load (BRD-16): not asked yet, open, or closed (Later, ×, Escape, the last task done) — kept
// outside the component, so it never opens twice in one page load; a reload starts again, as the PI review reminder.
type Phase = 'waiting' | 'open' | 'closed'
let phase: Phase = 'waiting'
const listeners = new Set<() => void>()
const subscribePhase = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
const setPhase = (next: Phase) => { if (phase === next || phase === 'closed') return; phase = next; for (const listener of listeners) listener() }

// BRD-06…BRD-09: the broadcasts this person sees today, at the top of every page — newest first, at most three, the
// rest behind "＋n more"; each with Dismiss (remembered for this person in this browser until it ends). The message is
// shown as text only (BRD-10): never HTML; its links are separate buttons (BRD-14). Read from Git (broadcasts.json) when
// Git storage is connected and at every Load from Git; the last file read is kept in this browser. Expired ones go by
// themselves (checked each minute).
// BRD-16, BRD-17: a task assigned to me (by my name) pops up once per opening of the app, after the other start pop-ups
// (waiting) and never together with the PI review pop-ups (the shared start slot), as the PI review reminder; its notice
// has Mark as done instead of Dismiss; Mark as done saves my name and the time to Git and it is gone for me.
export function BroadcastBanner({ git, roles, person, me, nav, waiting, onShown }: { git: GuideGit & Pick<GitStorage, 'readBroadcasts' | 'markBroadcastDone'>; roles: readonly Role[]; person: string; me: string; nav: PageLinks; waiting: boolean; onShown?: (open: boolean) => void }) {
  const file = useSyncExternalStore(subscribeBroadcasts, broadcastsNow)
  const today = utcToday(useNow(60000))
  const [own, setOwn] = useState(() => ({ person, ids: dismissedFor(person) }))
  const dismissed = own.person === person ? own.ids : dismissedFor(person)
  const [all, setAll] = useState(false)
  const [saving, setSaving] = useState('')
  const [failure, setFailure] = useState('')
  const [guideOf, setGuideOf] = useState<Broadcast | null>(null)
  const { accessScope: scope, readBroadcasts } = git, gitLoading = git.status === 'loading'
  useEffect(() => {
    if (!scope || gitLoading) return
    let live = true
    // A file that cannot be read keeps the broadcasts last read (Admin → Broadcasts names the reason).
    readBroadcasts().then((read) => { if (live) setBroadcasts(read.text == null ? emptyBroadcasts() : parseBroadcasts(read.text)) }, () => undefined)
    return () => { live = false }
  }, [scope, gitLoading, readBroadcasts])
  const shown = shownBroadcasts(file, today, roles, dismissed, me)
  const tasks = shown.filter(isTask)
  const shownPhase = useSyncExternalStore(subscribePhase, () => phase)
  const slot = useSyncExternalStore(subscribeStartSlot, startSlotHolder)
  const due = tasks.length > 0
  useEffect(() => { if (due && !waiting && shownPhase !== 'closed' && takeStartSlot('broadcast')) setPhase('open') }, [due, waiting, shownPhase, slot])
  useEffect(() => { if (shownPhase === 'closed' || (shownPhase === 'open' && !due)) freeStartSlot('broadcast') }, [shownPhase, due])
  const open = due && shownPhase === 'open' && slot === 'broadcast'
  useEffect(() => { onShown?.(open) }, [open, onShown])
  const guide = guideOf?.guide && <ReminderGuideDialog message={guideOf.message} steps={guideOf.guide} git={git} onClose={() => setGuideOf(null)} />
  if (!shown.length) return guide || null
  const blocked = git.isSample ? 'Synthetic sample data is loaded: nothing is saved to Git.' : git.readOnly ? 'Your Git storage token can only read: ask for one that can write.' : !me.trim() ? 'Your name in Azure DevOps is not known.' : ''
  // BRD-40: a repeating broadcast is dismissed for this occurrence only.
  const dismiss = (entry: Shown) => { setOwn({ person, ids: dismissFor(person, dismissId(entry.id, entry), Object.entries(file.broadcasts).map(([id, other]) => dismissId(id, occurrence(other, today)))) }); if (shown.length < 2) setAll(false) }
  async function done(entry: Shown) {
    if (blocked || saving) return
    setSaving(entry.id); setFailure('')
    try {
      const result = await git.markBroadcastDone(entry.id, me, new Date().toISOString())
      setBroadcasts(parseBroadcasts(result.text))
      recordJob(`broadcasts:${Date.now()}`, 'Reminders', { text: `Saved to Git: you marked “${entry.message.slice(0, 60)}” as done.` })
      if (tasks.length < 2) setPhase('closed')
    } catch (error) { setFailure(`Not saved: ${error instanceof Error ? error.message : String(error)}`) } finally { setSaving('') }
  }
  const doneButton = (entry: Shown) => <button type="button" className="ghost" disabled={Boolean(blocked) || Boolean(saving)} title={blocked || undefined} aria-label={`Mark “${entry.message.slice(0, 60)}” as done`} onClick={() => void done(entry)}>{saving === entry.id ? 'Saving…' : 'Mark as done'}</button>
  const guideButton = (entry: Shown) => entry.guide && <button type="button" className="text-button" aria-label={`How to do “${entry.message.slice(0, 60)}”`} onClick={() => setGuideOf(entry)}>How to do it →</button>
  const item = (entry: Shown) => <Notice key={entry.id} tone={entry.severity} className="broadcast"><span className="broadcast-text">{entry.message}</span> <Links links={entry.links} nav={nav} onOpen={() => setAll(false)} /> {guideButton(entry)}{' '}
    {isTask(entry) ? <>{doneButton(entry)}{blocked && <small className="muted"> {blocked}</small>}</> : <button type="button" className="text-button" aria-label={`Dismiss the reminder “${entry.message.slice(0, 60)}”`} onClick={() => dismiss(entry)}>Dismiss</button>}</Notice>
  return <section className="data-notices broadcasts" aria-label="Reminders">
    {shown.slice(0, maxShown).map(item)}
    {shown.length > maxShown && <button type="button" className="text-button" onClick={() => setAll(true)}>＋{shown.length - maxShown} more</button>}
    {failure && !open && <Notice tone="error">{failure}</Notice>}
    {guide}
    {all && !guide && <Modal eyebrow="REMINDERS" title={`${shown.length} reminders`} form={false} onClose={() => setAll(false)}>
      {shown.map(item)}
      <div className="modal-actions"><button type="button" className="ghost" onClick={() => setAll(false)}>Close</button></div>
    </Modal>}
    {open && !all && !guide && <Modal eyebrow="REMINDER" title={tasks.length === 1 ? 'A task for you' : `${tasks.length} tasks for you`} form={false} onClose={() => setPhase('closed')}>
      {tasks.map((entry) => <div key={entry.id} className="broadcast-task">
        <p><strong>{entry.message}</strong></p>
        <p className="muted">From {entry.by}. It stays at the top of every page until you mark it as done.</p>
        <div className="button-row"><Links links={entry.links} nav={nav} onOpen={() => setPhase('closed')} />{guideButton(entry)}{tasks.length > 1 && doneButton(entry)}</div>
      </div>)}
      {failure && <Notice tone="error">{failure}</Notice>}
      <div className="modal-actions"><WriteBlocked reason={blocked} /><button type="button" className="ghost" onClick={() => setPhase('closed')}>Later</button>{tasks.length === 1 && <button type="button" className="primary" autoFocus disabled={Boolean(blocked) || Boolean(saving)} aria-label={`Mark “${tasks[0].message.slice(0, 60)}” as done`} onClick={() => void done(tasks[0])}>{saving ? 'Saving…' : 'Mark as done'}</button>}</div>
    </Modal>}
  </section>
}
