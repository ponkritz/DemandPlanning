import { useEffect, useState, useSyncExternalStore } from 'react'
import type { Role } from '../access'
import { broadcastsNow, dismissedFor, dismissFor, emptyBroadcasts, maxShown, parseBroadcasts, setBroadcasts, shownBroadcasts, subscribeBroadcasts, type Broadcast } from '../broadcasts'
import { utcToday } from '../businessTime'
import { useNow } from '../useNow'
import type { GitStorage } from '../useGitStorage'
import { Modal, Notice } from './ui'

// BRD-06…BRD-09: the broadcasts this person sees today, at the top of every page — newest first, at most three, the
// rest behind "＋n more"; each with Dismiss (remembered for this person in this browser until it ends). The message is
// shown as text only (BRD-10): never HTML, never a link. Read from Git (broadcasts.json) when Git storage is connected and
// at every Load from Git; the last file read is kept in this browser. Expired ones go by themselves (checked each minute).
export function BroadcastBanner({ git, roles, person }: { git: Pick<GitStorage, 'accessScope' | 'status' | 'readBroadcasts'>; roles: readonly Role[]; person: string }) {
  const file = useSyncExternalStore(subscribeBroadcasts, broadcastsNow)
  const today = utcToday(useNow(60000))
  const [own, setOwn] = useState(() => ({ person, ids: dismissedFor(person) }))
  const dismissed = own.person === person ? own.ids : dismissedFor(person)
  const [all, setAll] = useState(false)
  const { accessScope: scope, readBroadcasts } = git, gitLoading = git.status === 'loading'
  useEffect(() => {
    if (!scope || gitLoading) return
    let live = true
    // A file that cannot be read keeps the broadcasts last read (Admin → Broadcasts names the reason).
    readBroadcasts().then((read) => { if (live) setBroadcasts(read.text == null ? emptyBroadcasts() : parseBroadcasts(read.text)) }, () => undefined)
    return () => { live = false }
  }, [scope, gitLoading, readBroadcasts])
  const shown = shownBroadcasts(file, today, roles, dismissed)
  if (!shown.length) return null
  const dismiss = (id: string) => { setOwn({ person, ids: dismissFor(person, id, Object.keys(file.broadcasts)) }); if (shown.length < 2) setAll(false) }
  const item = (entry: { id: string } & Broadcast) => <Notice key={entry.id} tone={entry.severity} className="broadcast"><span className="broadcast-text">{entry.message}</span> <button type="button" className="text-button" aria-label={`Dismiss the broadcast “${entry.message.slice(0, 60)}”`} onClick={() => dismiss(entry.id)}>Dismiss</button></Notice>
  return <section className="data-notices broadcasts" aria-label="Broadcasts">
    {shown.slice(0, maxShown).map(item)}
    {shown.length > maxShown && <button type="button" className="text-button" onClick={() => setAll(true)}>＋{shown.length - maxShown} more</button>}
    {all && <Modal eyebrow="BROADCASTS" title={`${shown.length} broadcasts`} form={false} onClose={() => setAll(false)}>
      {shown.map(item)}
      <div className="modal-actions"><button type="button" className="ghost" onClick={() => setAll(false)}>Close</button></div>
    </Modal>}
  </section>
}
