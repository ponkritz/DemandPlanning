import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Page } from '../pages/registry'
import { findTourTarget, type TourStep } from '../guidedTour'

// TOUR-04…TOUR-07, UI-STANDARDS §4c: the guided tour — each step opens its page, highlights its element (the rest of the
// screen dimmed) and shows a small pop-up next to it. The layer under the pop-up takes every click, so the page behind
// cannot be used; Finish, Skip tour and Escape end the tour at once. When the element is not shown, the text is centred.
interface Box { top: number; left: number; width: number; height: number }
const margin = 8, gap = 12

const visible = (element: Element | null): element is HTMLElement => element instanceof HTMLElement && element.getClientRects().length > 0
const phoneWidth = () => { const button = document.querySelector('.menu-button'); return button instanceof HTMLElement && getComputedStyle(button).display !== 'none' }

export function GuidedTour({ steps, canOpen, onOpen, onMenu, onEnd }: {
  steps: TourStep[]
  // TOUR-07: a page the person may not open is not opened; the step stays on the page shown.
  canOpen: (page: Page) => boolean
  onOpen: (page: Page) => void
  onMenu: (open: boolean) => void
  onEnd: () => void
}) {
  const [at, setAt] = useState(0)
  const [box, setBox] = useState<Box | null>(null)
  const [popAt, setPopAt] = useState<{ top: number; left: number } | null>(null)
  const pop = useRef<HTMLDivElement>(null)
  const primary = useRef<HTMLButtonElement>(null)
  const opener = useRef<Element | null>(typeof document === 'undefined' ? null : document.activeElement)
  const step = steps[at]
  const last = at === steps.length - 1

  const end = useCallback(() => {
    onMenu(false)
    onEnd()
    // TOUR-06: the focus goes back to what had it before (the profile button after Take the tour).
    const back = opener.current
    requestAnimationFrame(() => {
      if (back instanceof HTMLElement && back.isConnected && back !== document.body) back.focus()
      else document.querySelector<HTMLElement>('.profile-button')?.focus()
    })
  }, [onEnd, onMenu])

  // Open the step's page (when the person may), and the menu at phone width on the menu step. The callbacks are read
  // through a ref, so a new render of the app does not open the page again.
  const actions = useRef({ canOpen, onOpen, onMenu })
  useEffect(() => { actions.current = { canOpen, onOpen, onMenu } })
  useEffect(() => {
    const { canOpen, onOpen, onMenu } = actions.current
    if (step.page && canOpen(step.page)) onOpen(step.page)
    const menu = Boolean(step.menu) && phoneWidth()
    // The page change closes the phone menu; open it after that.
    const timer = menu ? requestAnimationFrame(() => onMenu(true)) : 0
    return () => { if (timer) cancelAnimationFrame(timer); if (menu) actions.current.onMenu(false) }
  }, [step])

  // Find and measure the element; follow it on resize, scroll and changes to the page (a page that is still loading).
  useLayoutEffect(() => {
    let frame = 0
    const measure = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        // TOUR-07: a step whose page the person may not open is centred, not shown on the page behind.
        const element = step.page && !actions.current.canOpen(step.page) ? null : findTourTarget(step)
        if (!visible(element)) { setBox(null); return }
        const rect = element.getBoundingClientRect()
        setBox((now) => now && now.top === rect.top && now.left === rect.left && now.width === rect.width && now.height === rect.height ? now : { top: rect.top, left: rect.left, width: rect.width, height: rect.height })
      })
    }
    const element = step.page && !actions.current.canOpen(step.page) ? null : findTourTarget(step)
    if (visible(element)) element.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    measure()
    const observer = new MutationObserver(measure)
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] })
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    // The phone menu slides in: measure again when it has moved.
    document.addEventListener('transitionend', measure, true)
    return () => { cancelAnimationFrame(frame); observer.disconnect(); window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, true); document.removeEventListener('transitionend', measure, true) }
  }, [step])

  // The pop-up next to the element — below it, else above, else over it — kept inside the window; centred without one.
  useLayoutEffect(() => {
    const element = pop.current
    if (!element) return
    if (!box) { setPopAt(null); return }
    const width = element.offsetWidth, height = element.offsetHeight
    const roomBelow = window.innerHeight - (box.top + box.height) - gap - margin
    const top = roomBelow >= height ? box.top + box.height + gap
      : box.top - gap - height >= margin ? box.top - gap - height
        : Math.max(margin, Math.min(window.innerHeight - height - margin, box.top + margin))
    const left = Math.max(margin, Math.min(window.innerWidth - width - margin, box.left))
    setPopAt((now) => now && now.top === top && now.left === left ? now : { top, left })
  }, [box, at])

  // TOUR-06: focus moves into the pop-up on every step; Tab stays inside it; Escape ends the tour.
  useEffect(() => { primary.current?.focus() }, [at])
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); end(); return }
      if (event.key !== 'Tab' || !pop.current) return
      const items = [...pop.current.querySelectorAll<HTMLElement>('button')]
      const index = items.indexOf(document.activeElement as HTMLElement)
      if (event.shiftKey && index <= 0) { event.preventDefault(); items[items.length - 1]?.focus() }
      else if (!event.shiftKey && (index === -1 || index === items.length - 1)) { event.preventDefault(); items[0]?.focus() }
    }
    // Focus that reaches the page behind another way (the browser's own controls, a screen reader's cursor) is brought back.
    const back = (event: FocusEvent) => { if (pop.current && event.target instanceof Node && !pop.current.contains(event.target)) primary.current?.focus() }
    document.addEventListener('keydown', key, true)
    document.addEventListener('focusin', back, true)
    return () => { document.removeEventListener('keydown', key, true); document.removeEventListener('focusin', back, true) }
  }, [end])

  const titleId = `tour-title-${step.id}`, textId = `tour-text-${step.id}`
  // Drawn over the whole app (a portal to the body), so the dimming covers the menu and the top bar too.
  return createPortal(<div className="tour" data-step={step.id}>
    <div className={`tour-layer${box ? '' : ' tour-layer-dim'}`} aria-hidden="true" onMouseDown={(event) => event.preventDefault()} />
    {box && <div className="tour-spot" aria-hidden="true" style={{ top: box.top - 4, left: box.left - 4, width: box.width + 8, height: box.height + 8 }} />}
    <div ref={pop} className={`tour-pop${box ? '' : ' tour-pop-centred'}`} role="dialog" aria-modal="true"
      aria-label={`Guided tour, step ${at + 1} of ${steps.length}: ${step.title}`} aria-describedby={textId}
      style={box && popAt ? { top: popAt.top, left: popAt.left } : undefined}>
      <p className="eyebrow">Step {at + 1} of {steps.length}</p>
      <h2 id={titleId}>{step.title}</h2>
      <p id={textId}>{step.text}</p>
      <div className="tour-actions">
        <button type="button" className="text-button" onClick={end}>Skip tour</button>
        <span className="tour-step-buttons">
          {at > 0 && <button type="button" className="ghost" onClick={() => setAt(at - 1)}>Back</button>}
          <button ref={primary} type="button" className="primary" onClick={() => last ? end() : setAt(at + 1)}>{last ? 'Finish' : 'Next'}</button>
        </span>
      </div>
    </div>
  </div>, document.body)
}
