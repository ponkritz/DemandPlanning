import { returnFocus } from '../returnFocus'
import { useContext, useEffect, useId, useRef, useState, type CSSProperties, type RefObject, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { PublishButtonContext, PublishNoticeContext } from '../usePublishButton'
import type { PageFilter } from '../publishReport'
import { useTableDefaults } from './tableDesign'
import { confirmParagraphs, watchConfirm, type PendingConfirm } from '../confirm'
import { VisualSlotContext } from '../visualSlot'
import { deltaText, deltaTone, type MetricDelta } from '../metricDelta'
export { deltaText, deltaTone, type MetricDelta }

export type Tone = 'neutral' | 'open' | 'locked' | 'warning' | 'danger' | 'info'

export function Pill({ children, tone = 'neutral' }: { children: ReactNode; tone?: Tone }) {
  return <span className={`pill pill-${tone}`}>{children}</span>
}

// Every page renders inside Page: the header lives in the top bar, so a page starts with its toolbar (intro + actions) and then its panels.
// TVL-15: embedded — the page shown as a tab of another page (an owners' tab of Tool Validations): the same toolbar and
// content inside the tab panel, without a page frame of its own.
// UI-33: bar — the page's own controls row (a Release page's source bar, a period or filter bar, whose work this is): it
// shares the row of the page actions (⚙ last, at the right) instead of a row of its own under a near-empty one.
// PUB-01: the report page's Publish interactive HTML… (from App) comes first in the page actions; publishFilters (PUB-11)
// names the page's filters as set, for the published file's "Data published:" line.
// UI-42: alternatePanels — every second panel of the page (Panel / TablePanel, counted in document order, a panel inside
// another not counted, so panels wrapped in divs or in another tab count right) gets data-section-alt, which the one rule
// `.panel[data-section-alt]` in fresh.css tints with --section-alt. A page with one panel has none. Pop-ups and drawers
// are portals outside the page and never counted. Used by the Admin menu pages only (AdminPage).
function useAlternatePanels(root: RefObject<HTMLElement | null>, on: boolean) {
  useEffect(() => {
    const element = root.current
    if (!on || !element) return
    let frame = 0
    const mark = () => {
      frame = 0
      const panels = [...element.querySelectorAll<HTMLElement>('article.panel')].filter((panel) => !panel.parentElement?.closest('article.panel'))
      panels.forEach((panel, index) => { const alt = index % 2 === 1; if (alt !== panel.hasAttribute('data-section-alt')) panel.toggleAttribute('data-section-alt', alt) })
    }
    mark()
    const observer = new MutationObserver(() => { if (!frame) frame = requestAnimationFrame(mark) })
    observer.observe(element, { childList: true, subtree: true })
    return () => { observer.disconnect(); if (frame) cancelAnimationFrame(frame) }
  }, [root, on])
}

export function Page({ children, className = '', intro, bar, actions, embedded = false, publishFilters, alternatePanels = false }: { children: ReactNode; className?: string; intro?: ReactNode; bar?: ReactNode; actions?: ReactNode; embedded?: boolean; publishFilters?: PageFilter[]; alternatePanels?: boolean }) {
  const publish = useContext(PublishButtonContext), publishNotice = useContext(PublishNoticeContext)
  const root = useRef<HTMLElement>(null)
  useAlternatePanels(root, alternatePanels && !embedded)
  const ownActions = !embedded && publish ? <>{publish}{actions}</> : actions
  const toolbar = (intro || bar || ownActions) && <div className={`page-toolbar${bar ? ' page-toolbar-bar' : ''}`}>{intro ? <p className="muted">{intro}</p> : !bar && <span />}{bar && <div className="page-bar">{bar}</div>}{ownActions && <div className="button-row page-actions">{ownActions}</div>}</div>
  const inner = <PublishButtonContext.Provider value={null}><PublishNoticeContext.Provider value={null}>{children}</PublishNoticeContext.Provider></PublishButtonContext.Provider>
  if (embedded) return <div className={`embedded-page ${className}`} data-publish-filters={publishFilters ? JSON.stringify(publishFilters) : undefined}>{toolbar}{inner}</div>
  return <section ref={root} className={`content ${className}`} data-publish-filters={publishFilters ? JSON.stringify(publishFilters) : undefined}>
    {toolbar}
    {publishNotice}
    {inner}
  </section>
}

// "ⓘ Info": explanations and rules of a view, shown on hover or keyboard focus (and on tap) instead of on the page.
// Rendered in a portal so a scrolling table panel cannot clip it; it stays open while the pointer is on it, so links work.
// iconOnly: just ⓘ, the label as its accessible name (UI-STANDARDS §6), e.g. next to a table heading.
export function Info({ children, label = 'Info', iconOnly = false }: { children: ReactNode; label?: string; iconOnly?: boolean }) {
  const id = useId()
  const anchor = useRef<HTMLButtonElement>(null)
  const timer = useRef<number | undefined>(undefined)
  const [at, setAt] = useState<{ top: number; left: number } | null>(null)
  const open = () => { window.clearTimeout(timer.current); const box = anchor.current?.getBoundingClientRect(); if (box) setAt({ top: box.bottom + 6, left: Math.max(8, Math.min(box.left, window.innerWidth - 428)) }) }
  const close = () => { window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setAt(null), 150) }
  useEffect(() => {
    if (!at) return
    const hide = () => setAt(null)
    // On a scroll the tip follows its ⓘ (focusing an ⓘ near the edge scrolls it into view); it closes once the ⓘ is
    // off screen.
    const follow = () => {
      const box = anchor.current?.getBoundingClientRect()
      if (!box || box.bottom < 0 || box.top > window.innerHeight) { hide(); return }
      const next = { top: box.bottom + 6, left: Math.max(8, Math.min(box.left, window.innerWidth - 428)) }
      setAt((current) => current && current.top === next.top && current.left === next.left ? current : next)
    }
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') hide() }
    window.addEventListener('scroll', follow, true); window.addEventListener('keydown', key)
    return () => { window.removeEventListener('scroll', follow, true); window.removeEventListener('keydown', key) }
  }, [at])
  useEffect(() => () => window.clearTimeout(timer.current), [])
  return <>
    <button type="button" ref={anchor} className="info-button" aria-label={iconOnly ? label : undefined} aria-describedby={at ? id : undefined} aria-expanded={Boolean(at)} onMouseEnter={open} onMouseLeave={close} onFocus={open} onBlur={close} onClick={(event) => { event.preventDefault(); if (at) setAt(null); else open() }}>{iconOnly ? 'ⓘ' : `ⓘ ${label}`}</button>
    {at && createPortal(<div id={id} role="tooltip" className="info-pop" style={{ top: at.top, left: at.left }} onMouseEnter={open} onMouseLeave={close}>{children}</div>, document.body)}
  </>
}

// titleHidden (CHT-26, a chart's Chart heading element off): the title is read by screen readers but not shown.
// setting (SET-46): the item ⚙ "Change <setting>" of a panel whose content depends on a shared setting — right after the
// title (UI-STANDARDS §6), never in `action`.
export function Panel({ children, className = '', eyebrow, title: ownTitle, detail, info, action: ownAction, titleHidden = false, style, setting }: { children: ReactNode; className?: string; eyebrow?: string; title?: string; detail?: ReactNode; info?: ReactNode; action?: ReactNode; titleHidden?: boolean; style?: CSSProperties; setting?: ReactNode }) {
  // CAP-127: a visual of Team Capacity gives its first panel the Tool Owner's title and the ⋯ menu.
  const slot = useContext(VisualSlotContext)
  const title = slot?.title ?? ownTitle, action = slot?.menu ? <span className="visual-actions">{ownAction}{slot.menu}</span> : ownAction
  return <article className={`panel ${className}`} style={style}>
    {(title || action || info) && <div className="panel-heading"><div>{eyebrow && <p className="eyebrow">{eyebrow}</p>}{title ? <h2>{titleHidden ? <span className="chart-title-hidden">{title}</span> : title}{setting}{info && <> <Info>{info}</Info></>}</h2> : info && <Info>{info}</Info>}{detail && <p className="muted">{detail}</p>}</div>{action}</div>}
    {slot ? <VisualSlotContext.Provider value={null}>{children}</VisualSlotContext.Provider> : children}
  </article>
}

// A table inside a panel: optional heading, record count, search box and empty state so every list looks the same.
export function TablePanel({ children, className = '', eyebrow, title, detail, info, count, action, empty, setting }: { children: ReactNode; className?: string; eyebrow?: string; title?: string; detail?: ReactNode; info?: ReactNode; count?: string; action?: ReactNode; empty?: string; setting?: ReactNode }) {
  return <Panel className={`table-panel ${className}`} eyebrow={eyebrow} title={title} detail={detail} info={info} setting={setting} action={(count || action) && <div className="button-row">{count && <span className="record-count">{count}</span>}{action}</div>}>
    {children}
    {empty && <EmptyState title={empty} />}
  </Panel>
}

// PUB-07: people — the tiles are per-person figures from this many distinct people (Team Capacity).
// UI-55: tiles per row (Auto: the count rule of UI-STANDARDS §9) and the room inside a tile come from Design defaults.
export function Metrics({ children, compact = true, people }: { children: ReactNode; compact?: boolean; people?: number }) {
  const { kpiPerRow, kpiSize } = useTableDefaults()
  return <div className={`metric-grid ${compact ? 'compact' : ''}`} data-people={people} data-per-row={kpiPerRow === 'auto' ? undefined : kpiPerRow} data-size={kpiSize === 'roomy' ? 'roomy' : undefined}>{children}</div>
}

// setting (SET-46): the item ⚙ "Change <setting>" of a tile whose number depends on a shared setting, after its label.
// band (UI-36, UI-STANDARDS §9): the whole tile tinted by the state of its figure — 'warning' (data not updated, amber),
// or the Utilization band of the figure ('over' red, 'balanced' green, 'spare' blue); a utilization inside keeps its
// arrow in the band's text colour, readable on the tint (AA). No band: the plain tile.
export type BandTint = 'warning' | 'over' | 'balanced' | 'spare'
// UI-82 (UI-STANDARDS §9): the one change (delta) format of a tile — src/metricDelta.ts.
// The difference alone (a tile's number, or inline in a hint); DeltaLine the difference and "against …" under a value.
export const DeltaValue = ({ delta }: { delta: MetricDelta }) => <span className={`metric-delta ${deltaTone(delta)}`}>{deltaText(delta)}</span>
export const DeltaLine = ({ delta }: { delta: MetricDelta }) => <small className="metric-delta-line"><DeltaValue delta={delta} /> against {delta.against}</small>
// onPress: the tile is a toggle over the whole tile (e.g. a Release page's Completed filters its Releases table), pressed while on.
// delta (UI-82): the change of the tile's figure, drawn in the shared format — under the value, or, without a value, as
// the tile's number with "against …" under it (a Change tile). Never build a delta by hand in value or hint.
export function Metric({ label, value, hint, tone, setting, band, onPress, pressed = false, pressLabel, delta }: { label: string; value?: ReactNode; hint?: ReactNode; tone?: 'positive' | 'negative'; setting?: ReactNode; band?: BandTint; onPress?: () => void; pressed?: boolean; pressLabel?: string; delta?: MetricDelta }) {
  const classes = [band ? `band-tint band-tint-${band}` : '', onPress ? 'metric-pressable' : '', pressed ? 'metric-pressed' : ''].filter(Boolean).join(' ')
  const own = value !== undefined || !delta
  return <article className={classes || undefined} data-band={band}>{onPress && <button type="button" className="metric-press" aria-pressed={pressed} aria-label={pressLabel ?? label} title={pressLabel ?? label} onClick={onPress} />}<span>{label}{setting}</span><strong className={tone ?? ''}>{own ? value : <DeltaValue delta={delta} />}</strong>{delta && (own ? <DeltaLine delta={delta} /> : <small className="metric-delta-line">against {delta.against}</small>)}{hint && <small>{hint}</small>}</article>
}
// UI-36 (UI-STANDARDS §9): one tile holding two counts side by side (e.g. Not completed: Planning | Actuals) — the same
// width and height as the other tiles of its row: the shared title, then each half its number and a short label, a
// thin divider between them. Each half is a group named "{title}: {label}" with its value and its note (title), so a
// screen reader and a tooltip give the full sentence the short label leaves out.
export function MetricPair({ label, parts }: { label: string; parts: [MetricPart, MetricPart] }) {
  return <article className="metric-pair"><span>{label}</span><div className="metric-pair-parts">{parts.map((part) => <div key={part.label} className={`metric-pair-part${part.band ? ` band-tint band-tint-${part.band}` : ''}`} role="group" aria-label={`${label}: ${part.label}, ${part.value}${part.note ? ` (${part.note})` : ''}`} title={part.note}>
    <strong>{part.value}</strong><small>{part.label}</small>
  </div>)}</div></article>
}
export interface MetricPart { label: string; value: string; note?: string; band?: BandTint }

// CON-102, UI-STANDARDS §3: the visible line next to (or above) buttons disabled because the viewer lacks a permission
// — one line for a toolbar or a table of row buttons; nothing when reason is empty.
// A file chosen from this computer (Upload template…, Replace template…): a real button — reachable and used with the
// keyboard — that opens the browser’s file picker of a hidden file input (KB-220: a label around
// a hidden input could not be reached with Tab). name is the button's own name when label is only a symbol; inputLabel names the input for assistive technology and tests.
export function FileButton({ label, accept, onFile, inputLabel, disabled = false, title, name, className = 'ghost' }: { label: string; accept: string; name?: string; onFile: (file: File | undefined) => void; inputLabel?: string; disabled?: boolean; title?: string; className?: string }) {
  const input = useRef<HTMLInputElement>(null)
  return <><button type="button" className={className} disabled={disabled} title={title} aria-label={name} onClick={() => input.current?.click()}>{label}</button><input ref={input} type="file" hidden tabIndex={-1} aria-label={inputLabel ?? label} accept={accept} disabled={disabled} onChange={(event) => { onFile(event.target.files?.[0]); event.target.value = '' }} /></>
}

// A segmented control of two to four exclusive options (UI-STANDARDS §7): a radio group with one Tab stop (the chosen
// option) and the arrow keys (and Home / End) moving and choosing among the options that are not disabled — the keyboard of
// a radio group (KB-225). A disabled option keeps its reason as its title; the visible reason goes next to the control.
export interface SegmentedOption<T extends string> { key: T; label: string; disabled?: boolean; title?: string }
export function Segmented<T extends string>({ label, options, value, onChange }: { label: string; options: SegmentedOption<T>[]; value: T; onChange: (key: T) => void }) {
  const usable = options.filter((option) => !option.disabled)
  const stop = usable.some((option) => option.key === value) ? value : usable[0]?.key
  const keys = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const at = usable.findIndex((option) => option.key === stop), last = usable.length - 1
    const to = event.key === 'Home' ? 0 : event.key === 'End' ? last : event.key === 'ArrowRight' || event.key === 'ArrowDown' ? (at >= last ? 0 : at + 1) : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? (at <= 0 ? last : at - 1) : -1
    if (to < 0 || !usable.length) return
    event.preventDefault()
    const next = usable[to]
    onChange(next.key)
    event.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="radio"]')[options.indexOf(next)]?.focus()
  }
  return <div className="segmented" role="radiogroup" aria-label={label} onKeyDown={keys}>
    {options.map((option) => <button key={option.key} type="button" role="radio" aria-checked={option.key === value} tabIndex={option.key === stop ? 0 : -1} className={option.key === value ? 'active' : ''} disabled={option.disabled} title={option.title} onClick={() => onChange(option.key)}>{option.label}</button>)}
  </div>
}

export function WriteBlocked({ reason }: { reason: string }) {
  return reason ? <small className="muted write-blocked" role="note">{reason}</small> : null
}

// UIS §3 Required fields (approved 2026-12-12): the red * at the end of a required field's label. The * is CSS
// generated content (.required-mark::before, with an empty alternative text) and the span is aria-hidden, so the field's
// name stays its label ("Title", not "Title *"); the control itself carries `required` (or `aria-required="true"`) so a
// screen reader announces it. In a label put it with the label's text in a `field-label` span — labels are grid boxes,
// and a box of its own would put the * on a line of its own: <label><span className="field-label">Title<RequiredMark /></span><input required /></label>.
export function RequiredMark() {
  return <span className="required-mark" aria-hidden="true" />
}

// UIS §3: the legend "* Required", once at the top of a form that has at least one required field.
export function RequiredLegend() {
  return <p className="required-legend"><span className="required-legend-mark" aria-hidden="true">*</span> Required</p>
}

export function Notice({ children, tone = 'info', className = '' }: { children: ReactNode; tone?: 'info' | 'success' | 'warning' | 'error'; className?: string }) {
  return <div className={`notice ${tone === 'info' ? '' : tone} ${className}`} role={tone === 'error' ? 'alert' : 'status'}>{children}</div>
}

// GIT-17: the save queue of a shared Git file, shown where the save happens: how many saves are waiting, or the changes
// kept after a failed save, with Retry. Nothing when the queue is empty.
export function SaveQueueStatus({ state, onRetry }: { state: { waiting: number; failed: number }; onRetry: () => void }) {
  if (state.failed) return <Notice tone="warning">Not saved to Git: {state.failed} change{state.failed === 1 ? '' : 's'} kept in the queue. <button type="button" className="ghost" onClick={onRetry}>Retry</button></Notice>
  return state.waiting > 1 ? <p className="muted" role="status">Waiting to save ({state.waiting} in queue).</p> : null
}

export function EmptyState({ title, detail }: { title: string; detail?: string }) {
  return <div className="empty-state"><strong>{title}</strong>{detail && <p>{detail}</p>}</div>
}

// Every dialog is rendered into <body> above all page layers (sticky sidebar, top bar, cards), so nothing behind it
// can draw over it, wherever in the page the dialog is opened from.
// A pop-up window. Forms pass wide (settings editors). A click beside a pop-up does not close it, so what was typed is
// not lost (UI-19); pop-ups without input pass form={false} to close on that click too. × and Cancel close it.
// Keyboard (UI-18): the first field (else the pop-up) takes the focus, Tab and Shift+Tab stay inside, Escape closes the
// topmost pop-up as × does (not while a list inside it is open), and on close the focus goes back to what opened it.
const openDialogs: object[] = []
// UI-48 (UI-STANDARDS §4, §4a): the unsaved-changes guard built into every Modal and Drawer. A field typed in, ticked or
// chosen inside it marks it changed — not a search or filter (input type=search, a table's toolbar, its group / filter
// bar, or anything inside [data-guard="off"]). Changed, ×, Escape and (a drawer) a click beside it ask first
// "Discard your changes?" — Keep editing (first) / Discard changes. Cancel and the main action are the person's own choice
// and close at once. dirty (when given) is the pop-up's own answer instead of the detection; guard={false} leaves it to
// onClose (a pop-up that asks with its own words).
const notTracked = (target: EventTarget | null) => !(target instanceof HTMLElement) || (target instanceof HTMLInputElement && target.type === 'search') || Boolean(target.closest('[data-guard="off"], .data-table-toolbar, .data-table-group-bar, .data-table-filters, .column-options'))
export function useUnsavedGuard(box: RefObject<HTMLElement | null>, on: boolean, dirty: boolean | undefined) {
  const changed = useRef(false)
  const [asking, setAsking] = useState<(() => void) | null>(null)
  useEffect(() => {
    const element = box.current
    if (!on || dirty !== undefined || !element) return
    const mark = (event: Event) => { if (event.isTrusted && !notTracked(event.target)) changed.current = true }
    element.addEventListener('input', mark, true); element.addEventListener('change', mark, true)
    return () => { element.removeEventListener('input', mark, true); element.removeEventListener('change', mark, true) }
  }, [box, on, dirty])
  const unsaved = () => on && (dirty ?? changed.current)
  const leave = (go: () => void) => { if (unsaved()) setAsking(() => go); else go() }
  return { leave, asking, keep: () => setAsking(null), discard: () => { const go = asking; setAsking(null); changed.current = false; go?.() } }
}
function DiscardQuestion({ eyebrow, title, onKeep, onDiscard }: { eyebrow: string; title: string; onKeep: () => void; onDiscard: () => void }) {
  return <Modal eyebrow={eyebrow} title="Discard your changes?" form={false} guard={false} onClose={onKeep}>
    <p>What you changed in <strong>{title}</strong> is not saved. Discard it and close?</p>
    <div className="modal-actions"><button type="button" className="ghost" autoFocus onClick={onKeep}>Keep editing</button><button type="button" className="danger-button" onClick={onDiscard}>Discard changes</button></div>
  </Modal>
}
const focusable = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'
const fieldSelector = 'input:not([disabled]):not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([role="combobox"]),select:not([disabled]),textarea:not([disabled])'
// full (UI-30): nearly the whole window — a small margin with the page dimmed behind, rounded corners — for long lists and
// bulk actions; its header and actions stay put and only the part marked .modal-scroll scrolls (the whole screen on a phone).
// blocking (GIT-30, a deliberate exception to UI-19): a pop-up that must be answered — no ×, Escape and a click beside it
// do nothing; only its own buttons close it (the forced Load everything from Git).
// restoreFocus (as Drawer; KB-224): where the focus goes on close when what opened the pop-up is gone or disabled — e.g.
// Open PI Meeting, disabled while a background job prepares the meeting, so the focus was on no button when it opened.
export function Modal({ title, eyebrow, onClose, children, wide = false, full = false, form = true, blocking = false, restoreFocus, guard = true, dirty, action }: { action?: ReactNode; title: string; eyebrow: string; onClose: () => void; children: ReactNode; wide?: boolean; full?: boolean; form?: boolean; blocking?: boolean; restoreFocus?: () => HTMLElement | null | undefined; guard?: boolean; dirty?: boolean }) {
  const dialog = useRef<HTMLDivElement>(null)
  const unsaved = useUnsavedGuard(dialog, guard && !blocking && (form || dirty !== undefined), dirty)
  const attempt = () => unsaved.leave(onClose)
  const close = useRef(attempt)
  const restore = useRef(restoreFocus)
  useEffect(() => { close.current = blocking ? () => undefined : attempt; restore.current = restoreFocus })
  useEffect(() => {
    const me = {}
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    openDialogs.push(me)
    const box = dialog.current
    if (box && !box.contains(document.activeElement)) {
      const body = box.querySelector('.modal-heading')?.nextElementSibling ?? box
      const first = body.querySelector<HTMLElement>('[autofocus]') ?? body.querySelector<HTMLElement>(fieldSelector)
      ;(first ?? box).focus()
    }
    const key = (event: KeyboardEvent) => {
      if (openDialogs[openDialogs.length - 1] !== me || !box) return
      const target = event.target instanceof HTMLElement ? event.target : null
      if (event.key === 'Escape') {
        // A list open inside the pop-up (person picker, search select, multi-select) closes first.
        if (event.defaultPrevented || target?.getAttribute('aria-expanded') === 'true' || target?.closest('.multi-select, .person-picker')?.querySelector('[aria-expanded="true"]')) return
        event.preventDefault(); close.current()
      } else if (event.key === 'Tab') {
        const items = [...box.querySelectorAll<HTMLElement>(focusable)].filter((item) => item.offsetParent !== null || item === document.activeElement)
        if (!items.length) { event.preventDefault(); box.focus(); return }
        const at = items.indexOf(document.activeElement as HTMLElement)
        if (event.shiftKey && at <= 0) { event.preventDefault(); items[items.length - 1].focus() }
        else if (!event.shiftKey && (at === -1 || at === items.length - 1)) { event.preventDefault(); items[0].focus() }
      }
    }
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('keydown', key)
      openDialogs.splice(openDialogs.indexOf(me), 1)
      returnFocus(box, [restore.current?.(), opener])
    }
  }, [])
  // The question is outside the backdrop, so a click in it never reaches the backdrop's own handler.
  return <>{createPortal(<div className="modal-backdrop" role="presentation" onMouseDown={form || blocking ? undefined : onClose}><div ref={dialog} tabIndex={-1} className={full ? 'modal modal-full' : wide ? 'modal modal-wide' : 'modal'} role="dialog" aria-modal="true" aria-label={title} onMouseDown={(event) => event.stopPropagation()}><div className="modal-heading"><div><p className="eyebrow">{eyebrow}</p><h2>{title}</h2></div>{action}{!blocking && <button type="button" className="icon-button" onClick={attempt} aria-label="Close">×</button>}</div>{children}</div></div>, document.body)}{unsaved.asking && <DiscardQuestion eyebrow={eyebrow} title={title} onKeep={unsaved.keep} onDiscard={unsaved.discard} />}</>
}
// UI-84: the app's own confirmation pop-up (askConfirm in src/confirm.ts), mounted once in App — never the browser's box.
// A Modal: eyebrow, the question as title, the body (what will happen), Cancel first and the action last (danger-button
// for a removal). The focus lands on the pop-up itself; Enter there is the action, Enter on Cancel is Cancel. Cancel, ×
// and Escape answer no; a click beside it does nothing (UI-19). One question at a time, the next one after it; above
// every other pop-up, also the blocking Load latest Release Details (z-index in fresh.css).
export function ConfirmHost() {
  const [question, setQuestion] = useState<PendingConfirm | null>(null)
  const action = useRef<HTMLButtonElement>(null)
  useEffect(() => watchConfirm(setQuestion), [])
  useEffect(() => {
    if (!question) return
    const enter = (event: KeyboardEvent) => {
      const box = action.current?.closest('.modal')
      if (event.key === 'Enter' && box && event.target === box) { event.preventDefault(); question.answer(true) }
    }
    document.addEventListener('keydown', enter)
    return () => document.removeEventListener('keydown', enter)
  }, [question])
  if (!question) return null
  return <Modal key={question.id} eyebrow={question.eyebrow} title={question.title} guard={false} onClose={() => question.answer(false)}>
    <div className="confirm-body">{confirmParagraphs(question.body).map((text, index) => <p key={index}>{text.split('\n').map((line, at) => <span key={at}>{at > 0 && <br />}{line}</span>)}</p>)}</div>
    <div className="modal-actions"><button type="button" className="ghost" onClick={() => question.answer(false)}>Cancel</button>{question.other && <button type="button" className="danger-button" onClick={() => question.answer('other')}>{question.other}</button>}<button ref={action} type="button" className={question.danger ? 'danger-button' : 'primary'} onClick={() => question.answer(true)}>{question.action}</button></div>
  </Modal>
}
// OND-27: a drawer — one record beside the page it belongs to, sliding in from the right (about 520 px; the full width
// on a phone). Rendered into <body> like a pop-up and sharing its keyboard rules (UI-18): the focus moves into it (the
// first field, else the drawer), Tab and Shift+Tab stay inside, Escape closes the topmost drawer or pop-up, and on close
// the focus goes back to what opened it (or to restoreFocus()). A click on the overlay beside it closes it as × does —
// onClose decides whether to ask first (unsaved edits). Header: eyebrow, title (the dialog's accessible name), optional
// actions (‹ ›) and ×; the body scrolls; the footer (the actions) stays at the bottom.
export function Drawer({ title, eyebrow, onClose, children, footer, headerActions, restoreFocus, className = '', guard = true, dirty }: { title: string; eyebrow?: string; onClose: () => void; children: ReactNode; footer?: ReactNode; headerActions?: ReactNode; restoreFocus?: () => HTMLElement | null | undefined; className?: string; guard?: boolean; dirty?: boolean }) {
  const panel = useRef<HTMLElement>(null)
  const titleId = useId()
  const unsaved = useUnsavedGuard(panel, guard, dirty)
  const attempt = () => unsaved.leave(onClose)
  const close = useRef(attempt)
  const restore = useRef(restoreFocus)
  useEffect(() => { close.current = attempt; restore.current = restoreFocus })
  useEffect(() => {
    const me = {}
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    openDialogs.push(me)
    const box = panel.current
    if (box && !box.contains(document.activeElement)) (box.querySelector<HTMLElement>('.drawer-body [autofocus]') ?? box).focus()
    const key = (event: KeyboardEvent) => {
      if (openDialogs[openDialogs.length - 1] !== me || !box) return
      const target = event.target instanceof HTMLElement ? event.target : null
      if (event.key === 'Escape') {
        // A list open inside the drawer (multi-select, person picker) closes first, as in a pop-up.
        if (event.defaultPrevented || target?.getAttribute('aria-expanded') === 'true' || target?.closest('.multi-select, .person-picker')?.querySelector('[aria-expanded="true"]')) return
        event.preventDefault(); close.current()
      } else if (event.key === 'Tab') {
        const items = [...box.querySelectorAll<HTMLElement>(focusable)].filter((item) => item.offsetParent !== null || item === document.activeElement)
        if (!items.length) { event.preventDefault(); box.focus(); return }
        const at = items.indexOf(document.activeElement as HTMLElement)
        if (event.shiftKey && at <= 0) { event.preventDefault(); items[items.length - 1].focus() }
        else if (!event.shiftKey && (at === -1 || at === items.length - 1)) { event.preventDefault(); items[0].focus() }
      }
    }
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('keydown', key)
      openDialogs.splice(openDialogs.indexOf(me), 1)
      returnFocus(box, [restore.current?.(), opener])
    }
  }, [])
  return <>{createPortal(<div className="drawer-backdrop" role="presentation" onMouseDown={() => close.current()}>
    <aside ref={panel} tabIndex={-1} className={`drawer ${className}`.trim()} role="dialog" aria-modal="true" aria-labelledby={titleId} onMouseDown={(event) => event.stopPropagation()}>
      <div className="drawer-heading">
        <div>{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h2 id={titleId}>{title}</h2></div>
        <div className="drawer-heading-actions">{headerActions}<button type="button" className="icon-button" onClick={() => close.current()} aria-label="Close">×</button></div>
      </div>
      <div className="drawer-body">{children}</div>
      {footer && <div className="drawer-footer">{footer}</div>}
    </aside>
  </div>, document.body)}{unsaved.asking && <DiscardQuestion eyebrow={eyebrow ?? 'UNSAVED CHANGES'} title={title} onKeep={unsaved.keep} onDiscard={unsaved.discard} />}</>
}
// The saved values of a setting, shown on the page while its editor is a pop-up.
// UI-90: a list, one line per setting. A row may carry its own action (SET-47: the Edit… of one shared setting), at its right end.
export function SettingsSummary({ rows }: { rows: ([string, ReactNode] | [string, ReactNode, ReactNode])[] }) {
  return <dl className="settings-summary">{rows.map(([term, value, action]) => <div key={term}><dt>{term}</dt><dd><span className="summary-value">{value || '—'}</span>{action}</dd></div>)}</dl>
}
