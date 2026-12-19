import { Suspense, lazy, useRef, useState } from 'react'
import { DataTable, type DataColumn } from '../components/DataTable'
import { EmptyState, Notice, TablePanel, WriteBlocked } from '../components/ui'
import { meetingBuiltOf } from '../piMeeting'
import type { MeetingGit, PiMeeting } from '../usePiMeeting'
import { MeetingDeck } from '../components/PiMeetingDeck'
import { asksFirst } from '../piMeetingConfirm'
import type { ConfirmEditors } from '../components/PiMeetingConfirm'
import type { MeetingActionsEnv } from '../components/PiMeetingActions'

// PIR-234…PIR-238: the confirmation of the Agenda and the groups before the full deck (its own chunk, loaded at the click).
const PiMeetingConfirm = lazy(() => import('../components/PiMeetingConfirm'))

// PIR-40, PIR-47 The parts of Conduct PI Meeting on PI Review: the page action and the PI Review Meetings panel. The
// logic: src/usePiMeeting.ts.
const fileOf = (path: string) => path.slice(path.lastIndexOf('/') + 1)
// PIR-40: the page action — shown to the PI Review leads and PI Review Setup holders only (like ⚙, UI-STANDARDS §6),
// disabled with the reason next to it. PIR-112: Download .pptx next to it — the same meeting as a PowerPoint deck in the
// team's template (Admin → PI Review setup → PowerPoint template), disabled for the same reason.
// PIR-234, PIR-237: both first open the confirmation (always the whole deck); Continue runs the clicked one.
export function MeetingButton({ meeting, editors }: { meeting: PiMeeting; editors: ConfirmEditors }) {
  const [asking, setAsking] = useState<'html' | 'pptx' | null>(null)
  if (!meeting.shown) return null
  const go = () => { const format = asking; setAsking(null); if (meeting.why) return; if (format === 'pptx') meeting.buildPptx(); else meeting.build() }
  return <><button type="button" className="primary" disabled={Boolean(meeting.why)} title={meeting.why || 'Build the PI Review Meeting presentation of this PI: one HTML file, downloaded and kept in Git.'} onClick={() => setAsking('html')}>Conduct PI Meeting</button><button type="button" className="ghost" disabled={Boolean(meeting.why)} title={meeting.why || 'Build the PI Review Meeting of this PI as a PowerPoint deck (.pptx) in the team template, and download it.'} onClick={() => setAsking('pptx')}>Download .pptx</button>{meeting.why && !meeting.building && meeting.why !== 'Choose a PI first.' && <WriteBlocked reason={meeting.why} />}
    {asking && <Suspense fallback={null}><PiMeetingConfirm source={meeting.source} editors={editors} actionWhy={meeting.why} onContinue={go} onClose={() => setAsking(null)} /></Suspense>}</>
}

// PIR-180, PIR-181: Open PI Meeting — the meeting on screen for everyone who sees the page (Review: their slides, look
// only; Conduct for the holders of "PI Review Meeting: conduct"), disabled with the reason next to it.
// reviewOnly (KB-175): My PI Review — the meeting in Review only (Conduct is on PI Review).
// KB-226 (PM-27): the reason is shown whenever no other line next to it shows it — only on PI Review, for a conductor,
// does Conduct PI Meeting's line already say the same. KB-224: the focus comes back to the button when the meeting closes.
// PIR-234: with the whole deck (meeting.scope.full) it first opens the confirmation; a scoped deck (My PI Review always)
// is built at the click. editors: the PI Review form setup and its reason (PIR-237; none: the editors are disabled).
// PIR-409: label — the button's name (My PI Review: Preview My PI Presentation, with meeting.preview).
export function MeetingOpenButton({ meeting, reviewOnly = false, editors, actions, label = 'Open PI Meeting' }: { meeting: PiMeeting; reviewOnly?: boolean; editors?: ConfirmEditors; actions?: MeetingActionsEnv; label?: string }) {
  const why = meeting.reviewWhy
  const button = useRef<HTMLButtonElement>(null)
  const [asking, setAsking] = useState(false)
  const shownBeside = !reviewOnly && meeting.shown && why === meeting.why
  const asks = !reviewOnly && asksFirst(meeting.scope)
  const go = () => { setAsking(false); if (!meeting.reviewWhy) meeting.openDeck() }
  return <><button ref={button} type="button" className="ghost" disabled={Boolean(why)} title={why || (meeting.preview ? 'Show your PI presentation on screen — a slide for each reviewed Feature, with the Learnings and Struggles — and download a copy for your own use.' : meeting.scope.full ? 'Show the PI Review Meeting of this PI on screen: Review (look only) or Conduct (arrange and hide slides).' : 'Show your slides of the PI Review Meeting of this PI on screen (look only).')} onClick={() => { if (asks) setAsking(true); else meeting.openDeck() }}>{label}</button>{asking && asks && <Suspense fallback={null}><PiMeetingConfirm source={meeting.source} editors={editors ?? { block: 'The PI Review form setup is not available on this page.', by: '' }} actionWhy={why} onContinue={go} onClose={() => setAsking(false)} /></Suspense>}{why && !meeting.building && why !== 'Choose a PI first.' && !shownBeside && <WriteBlocked reason={why} />}{meeting.deck && <MeetingDeck key={meeting.deck.at.getTime()} meeting={meeting} reviewOnly={reviewOnly} restoreFocus={() => button.current} actions={actions} />}</>
}

// PIR-47: the PI's saved meetings (Git), newest first, with Open and Download.
export function SavedMeetings({ meeting, git }: { meeting: PiMeeting; git?: MeetingGit }) {
  const { saved, listable } = meeting
  const columns: DataColumn<string>[] = [
    { id: 'built', label: 'Built', value: (path) => meetingBuiltOf(path), firstSortDesc: true },
    { id: 'file', label: 'File', value: (path) => fileOf(path) },
    { id: 'actions', label: 'Actions', export: false, sortable: false, render: (path) => <span className="button-row"><button type="button" className="text-button" aria-label={`Open ${fileOf(path)}`} onClick={() => void meeting.open(path)}>Open</button><button type="button" className="text-button" aria-label={`Download ${fileOf(path)}`} onClick={() => void meeting.download(path)}>Download</button></span> },
  ]
  const unavailable = !git?.connected ? 'Git storage is not connected: saved meetings are listed here once it is (My settings → Servers and PATs).' : git.isSample || !listable ? 'Synthetic sample data is loaded: saved meetings are not read from Git.' : ''
  return <TablePanel title="PI Review Meetings" count={saved.state === 'done' ? `${saved.paths.length}` : undefined}
    info={`The PI Review Meeting presentations of ${meeting.name} kept in the Git data repository (pi-review/meetings/), newest first. Each is a snapshot taken when it was built — it does not update. Conduct PI Meeting builds a new one: it is downloaded, and a copy is saved here unless you view as someone else, sample data is loaded, Git storage is not connected or your Git token is read-only. Open shows a file of this app version in a new tab, every slide one after another (to read or print); to present it with the keyboard, Download it and open the file — it opens in any browser, without the app or a login.`}
    action={listable ? <button type="button" className="ghost" disabled={saved.state === 'loading'} onClick={meeting.refresh}>↻ Refresh</button> : undefined}>
    {meeting.shown && <WriteBlocked reason={meeting.saveWhy} />}
    {meeting.note && <Notice tone={meeting.note.tone}>{meeting.note.text}</Notice>}
    {unavailable ? <EmptyState title={unavailable} /> : saved.state === 'error' ? <Notice tone="error">The saved meetings could not be listed: {saved.error}</Notice>
      : saved.state === 'loading' && !saved.paths.length ? <p className="muted" role="status">Reading the saved meetings…</p>
      : <DataTable id="pireview:meetings" columns={columns} rows={saved.paths} rowKey={(path) => path} defaultSort={{ id: 'built', desc: true }} empty={<EmptyState title={`No saved PI Review Meeting of ${meeting.name} yet.`} detail={meeting.shown ? 'Conduct PI Meeting builds one.' : 'A PI Review lead builds one with Conduct PI Meeting.'} />} />}
  </TablePanel>
}
