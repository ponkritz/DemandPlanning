import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Modal, Notice, Pill, WriteBlocked } from './ui'
import { buildMeetingHtml, deckSlides, meetingSlides, meetingStageStyle, meetingTitle, setupHiddenKinds } from '../piMeeting'
import { arrangeRows, deckModel, isEmptyArrangement, moveItem, moveSection, scopeText, showItem, showSection, unitOf, emptyArrangement, type ArrangeRow, type MeetingArrangement, type Unit } from '../piMeetingArrange'
import type { PiMeeting } from '../usePiMeeting'
import { arrangedPlan } from '../piMeetingPptx'
import { meetingLook } from '../piMeetingHtmlTemplate'

// PIR-180…PIR-189 The PI Review Meeting on screen, in two modes (product owner, 30 Nov 2026): Review — everyone, look only,
// the slides in the person's scope — and Conduct — the holders of "PI Review Meeting: conduct": the whole deck with the
// Arrange slides list (move and hide sections and single slides, Reset to setup order), Save arrangement to Git for this
// PI's meeting, and Download HTML / .pptx in the arrangement shown. The logic: src/usePiMeeting.ts, src/piMeetingArrange.ts.
type Mode = 'review' | 'conduct'
// PIR-189: the slides on screen are the slides of the HTML file itself (buildMeetingHtml), each shown alone in a shadow
// root with the file's own styles — the app's styles cannot reach them and theirs cannot reach the app. No script of
// the file runs here (markup set as HTML never runs scripts, and the app's policy allows only its own scripts).
interface Shown { style: string; slides: { html: string; label: string }[]; units: Unit[] }
// PIR-172, PIR-185: in the team template's look when there is one (its pages follow the arrangement too, deckPlan).
async function shownOf(meeting: Parameters<typeof buildMeetingHtml>[0], template: Uint8Array | null): Promise<Shown> {
  const look = template ? (await meetingLook(meeting, template)).look : undefined
  const html = await buildMeetingHtml(meeting, look), doc = new DOMParser().parseFromString(html, 'text/html')
  // PIR-182: the identity of each page shown (the template's closing slide has none), for a click in Arrange slides.
  const units = look ? arrangedPlan(meeting).map((entry) => entry.unit) : meetingSlides(meeting).map(unitOf)
  return { units, style: meetingStageStyle(doc.querySelector('style')?.textContent ?? ''), slides: [...doc.querySelectorAll('section.slide')].map((section) => ({ html: section.outerHTML, label: section.getAttribute('aria-label') ?? '' })) }
}
const frameStyle = ':host{display:block}.stage{position:absolute;left:0;top:0;transform-origin:0 0;transform:scale(var(--deck-scale,.5))}.stage .slide{margin:0}'
function SlideFrame({ style, html, label }: { style: string; html: string; label: string }) {
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = host.current
    if (!element) return
    const root = element.shadowRoot ?? element.attachShadow({ mode: 'open' })
    root.innerHTML = `<style>${style}${frameStyle}</style><div class="stage">${html}</div>`
  }, [style, html])
  // The 1280 × 720 slide scaled to the width shown (16:9 kept by the frame's class).
  useEffect(() => {
    const element = host.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const fit = () => element.style.setProperty('--deck-scale', String(element.clientWidth / 1280))
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return <div ref={host} className="pir-deck-slide" role="group" aria-roledescription="slide" aria-label={label} />
}

// reviewOnly (KB-175): My PI Review — the mode bar offers Review only (Conduct is on PI Review), and says where to conduct.
export function MeetingDeck({ meeting, reviewOnly = false }: { meeting: PiMeeting; reviewOnly?: boolean }) {
  const deck = meeting.deck
  const canConduct = Boolean(deck?.full && meeting.shown && !reviewOnly)
  const [mode, setMode] = useState<Mode>('review')
  const [draft, setDraft] = useState<MeetingArrangement>(() => deck?.arrangement ?? emptyArrangement())
  const [base, setBase] = useState(deck?.arrangement)
  // A newer arrangement read or saved (Save, or kept from someone else) replaces the draft.
  if (deck && base !== deck.arrangement) { setBase(deck.arrangement); setDraft(deck.arrangement) }
  const [at, setAt] = useState(0)
  const [open, setOpen] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const conducting = mode === 'conduct' && canConduct
  const arranged = useMemo(() => deck ? { ...deck.meeting, arrangement: draft } : null, [deck, draft])
  const [shown, setShown] = useState<Shown | null>(null)
  // CR-03: a build that fails says why instead of "Building the slides…" for ever.
  const [failed, setFailed] = useState('')
  const template = deck?.template ?? null
  useEffect(() => {
    if (!arranged) return
    let alive = true
    void shownOf(arranged, template).then((value) => { if (alive) { setFailed(''); setShown(value); setAt((current) => Math.min(current, Math.max(0, value.slides.length - 1))) } }, (failure: unknown) => { if (alive) setFailed(failure instanceof Error ? failure.message : String(failure)) })
    return () => { alive = false }
  }, [arranged, template])
  const model = useMemo(() => deck ? deckModel(deckSlides(deck.meeting), unitOf, (slide) => slide.title) : [], [deck])
  if (!deck || !arranged) return null
  const rows = arrangeRows(model, draft, setupHiddenKinds(deck.meeting))
  const dirty = JSON.stringify(draft) !== JSON.stringify(deck.arrangement)
  const total = shown?.slides.length ?? 0, current = shown?.slides[at]
  const go = (index: number) => setAt(Math.max(0, Math.min(total - 1, index)))
  const goTo = (section: string, item?: string) => { const index = (shown?.units ?? []).findIndex((unit) => unit.section === section && (!item || unit.item === item)); if (index >= 0) setAt(index) }
  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return
    if (event.key === 'ArrowRight' || event.key === 'PageDown') go(at + 1)
    else if (event.key === 'ArrowLeft' || event.key === 'PageUp') go(at - 1)
    else if (event.key === 'Home') go(0)
    else if (event.key === 'End') go(total - 1)
    else return
    event.preventDefault()
  }
  const conductWhy = reviewOnly ? '' : !meeting.shown ? 'Conduct is for people with the “PI Review Meeting: conduct” right (by default Scrum Master, Admin, Tool Owner and People Manager).' : !deck.full ? 'This deck holds your slides only: open the PI Review Meeting on PI Review to conduct it.' : ''
  const toggle = (section: string) => setOpen((list) => list.includes(section) ? list.filter((entry) => entry !== section) : [...list, section])
  const save = async () => { setSaving(true); await meeting.saveDeckArrangement(draft); setSaving(false) }
  const saveWhy = meeting.arrangeWhy || (saving ? 'Saving the slide arrangement — see Background jobs.' : !dirty ? 'No change to save.' : '')
  const rowControls = (row: ArrangeRow, index: number) => row.fixed ? <small className="muted">always first and shown</small> : <span className="button-row">
    <button type="button" className="text-button" aria-label={`Move ${row.label} up`} disabled={index <= 1} onClick={() => setDraft(moveSection(model, draft, row.section, -1))}>Up</button>
    <button type="button" className="text-button" aria-label={`Move ${row.label} down`} disabled={index === rows.length - 1} onClick={() => setDraft(moveSection(model, draft, row.section, 1))}>Down</button>
    <button type="button" className="text-button" aria-label={`${row.hidden ? 'Show' : 'Hide'} ${row.label}`} aria-pressed={row.hidden} onClick={() => setDraft(showSection(draft, row.section, row.hidden, row.bySetup))}>{row.hidden ? 'Show' : 'Hide'}</button>
  </span>

  return <Modal eyebrow={`PI REVIEW MEETING · ${conducting ? 'CONDUCT' : 'REVIEW'}`} title={`${meetingTitle(deck.meeting.pi)} · ${deck.meeting.builtAt}`} full onClose={meeting.closeDeck}>
    <div className="pir-deck-body">
      <div className="pir-deck-mode" role="group" aria-label="Meeting mode">
        <div className="segmented" role="radiogroup" aria-label="Mode">
          {(reviewOnly ? [['review', 'Review']] as [Mode, string][] : [['review', 'Review'], ['conduct', 'Conduct']] as [Mode, string][]).map(([key, label]) => <button key={key} type="button" role="radio" aria-checked={mode === key} className={mode === key ? 'active' : ''} disabled={key === 'conduct' && !canConduct} title={key === 'conduct' && conductWhy ? conductWhy : undefined} onClick={() => setMode(key)}>{label}</button>)}
        </div>
        <small className="muted">{conducting ? 'Conduct: move and hide sections and single slides for this PI’s meeting; Save arrangement to Git keeps it for everyone presenting or downloading this PI.' : `Review: look only. ${deck.full ? 'The whole deck' : scopeText(meeting.scope)}${deck.full ? ', in this PI’s arrangement.' : ''}`}</small>
        <WriteBlocked reason={conductWhy} />
        {reviewOnly && meeting.shown && <small className="muted">To arrange or download the meeting, open it on PI Review.</small>}
      </div>
      {deck.note && <Notice tone="warning">{deck.note}</Notice>}
      <div className={`pir-deck${conducting ? ' conducting' : ''}`}>
        {conducting && <section className="pir-deck-arrange" aria-label="Arrange slides">
          <h3>Arrange slides</h3>
          <small className="muted">{deck.savedBy ? `Saved arrangement of ${deck.meeting.pi} by ${deck.savedBy}.` : isEmptyArrangement(deck.arrangement) ? 'The setup order (Admin → Feature & PI setup → PI Review form → Meeting presentation).' : ''}{dirty ? ' Changes not saved yet: shown here and used by Download.' : ''}</small>
          <ol className="pir-deck-list">
            {rows.map((row, index) => <li key={row.section} className={row.hidden ? 'hidden' : undefined}>
              <div className="pir-deck-row">
                {row.items.length > 1 ? <button type="button" className="text-button" aria-expanded={open.includes(row.section)} aria-label={`${open.includes(row.section) ? 'Collapse' : 'Expand'} ${row.label}`} onClick={() => toggle(row.section)}>{open.includes(row.section) ? '▾' : '▸'}</button> : <span className="pir-deck-pad" />}
                <button type="button" className="text-button pir-deck-name" disabled={row.hidden} onClick={() => goTo(row.section)}>{row.label}</button>
                <small className="muted">{row.items.reduce((sum, item) => sum + item.slides, 0)}</small>
                {row.hidden && <Pill tone="neutral">Hidden</Pill>}
                {rowControls(row, index)}
              </div>
              {open.includes(row.section) && <ol className="pir-deck-items" aria-label={`Slides of ${row.label}`}>
                {row.items.map((item, at) => <li key={item.item} className={item.hidden ? 'hidden' : undefined}><div className="pir-deck-row">
                  <button type="button" className="text-button pir-deck-name" disabled={row.hidden || item.hidden} onClick={() => goTo(row.section, item.item)}>{item.label}</button>
                  {item.hidden && <Pill tone="neutral">Hidden</Pill>}
                  <span className="button-row">
                    <button type="button" className="text-button" aria-label={`Move ${item.label} up`} disabled={at === 0} onClick={() => setDraft(moveItem(model, draft, row.section, item.item, -1))}>Up</button>
                    <button type="button" className="text-button" aria-label={`Move ${item.label} down`} disabled={at === row.items.length - 1} onClick={() => setDraft(moveItem(model, draft, row.section, item.item, 1))}>Down</button>
                    <button type="button" className="text-button" aria-label={`${item.hidden ? 'Show' : 'Hide'} ${item.label}`} aria-pressed={item.hidden} onClick={() => setDraft(showItem(draft, row.section, item.item, item.hidden))}>{item.hidden ? 'Show' : 'Hide'}</button>
                  </span>
                </div></li>)}
              </ol>}
            </li>)}
          </ol>
          <div className="button-row"><button type="button" className="ghost" disabled={isEmptyArrangement(draft)} title={isEmptyArrangement(draft) ? 'Already the setup order.' : undefined} onClick={() => setDraft(emptyArrangement())}>Reset to setup order</button></div>
        </section>}
        <div className="pir-deck-stage" tabIndex={0} role="region" aria-label="Slides" onKeyDown={keys}>
          {failed ? <Notice tone="error">The slides could not be built: {failed} Close and open the meeting again; if it fails again, check the team template in Storage (Admin → Feature &amp; PI setup → PI Review form → Meeting template).</Notice> : !shown ? <p className="muted" role="status">Building the slides…</p> : current ? <SlideFrame key={at} style={shown.style} html={current.html} label={current.label} /> : <p className="muted">Every slide is hidden.</p>}
          <div className="button-row pir-deck-nav">
            <button type="button" className="ghost" disabled={at <= 0} onClick={() => go(at - 1)}>Previous</button>
            <span aria-live="polite" className="pir-deck-counter">{total ? `${at + 1} / ${total}` : '0 / 0'}</span>
            <button type="button" className="ghost" disabled={at >= total - 1} onClick={() => go(at + 1)}>Next</button>
            <small className="muted">← → Home End move between slides while the slides have the focus.</small>
          </div>
        </div>
      </div>
      <div className="modal-actions">
        <button type="button" className="ghost" onClick={meeting.closeDeck}>Close</button>
        {conducting && <>
          <button type="button" className="ghost" disabled={meeting.building} onClick={() => meeting.deckDownload('pptx', draft)}>Download .pptx</button>
          <button type="button" className="ghost" disabled={meeting.building} onClick={() => meeting.deckDownload('html', draft)}>Download HTML</button>
          <WriteBlocked reason={saveWhy} />
          <button type="button" className="primary" disabled={Boolean(saveWhy)} onClick={() => void save()}>Save arrangement to Git</button>
        </>}
      </div>
    </div>
  </Modal>
}
