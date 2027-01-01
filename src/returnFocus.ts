// UI-93: where the keyboard goes when a pop-up or drawer closes. What opened it may be gone by then: an entry of a ⋯
// menu that closed, a removed row, a button that is disabled now. The app remembers the last controls used, each with
// the button of the menu it was in and the elements around it, so there is always a place next to it to go back to.
export interface UsedControl { element: HTMLElement; around: HTMLElement[] }

const kept = 6
const used: UsedControl[] = []
const controls = 'a[href],button,input:not([type="hidden"]),select,textarea,[tabindex]:not([tabindex="-1"])'

export function rememberControl(element: HTMLElement) {
  if (used[used.length - 1]?.element === element) return
  const around: HTMLElement[] = []
  for (let node = element.parentElement; node && node !== document.body; node = node.parentElement) around.push(node)
  used.push({ element, around })
  if (used.length > kept) used.shift()
}

export const usableControl = (element: HTMLElement | null | undefined): element is HTMLElement =>
  Boolean(element?.isConnected && element !== document.body && !(element as HTMLButtonElement).disabled && element.getClientRects().length)

// The control to go back to: the first usable of `first` (what had the focus, the caller's own place), else the last
// control used outside the pop-up, else the nearest usable control around it that is still on the page.
export function controlToReturnTo(box: HTMLElement | null, first: (HTMLElement | null | undefined)[]): HTMLElement | null {
  const known = first.find(usableControl)
  if (known) return known
  const last = [...used].reverse().find((entry) => entry.element !== box && !box?.contains(entry.element) && !entry.around.includes(box as HTMLElement))
  if (!last) return null
  if (usableControl(last.element)) return last.element
  for (const node of last.around) {
    if (!node.isConnected) continue
    const found = [...node.querySelectorAll<HTMLElement>(controls)].find(usableControl)
    if (found) return found
  }
  return null
}

// Gives the focus back when it was lost with the pop-up; a control that took it on purpose keeps it.
export function returnFocus(box: HTMLElement | null, first: (HTMLElement | null | undefined)[]) {
  const lost = () => { const now = document.activeElement; return !now || now === document.body || !now.isConnected || Boolean(box?.contains(now)) }
  const go = () => { if (lost()) controlToReturnTo(box, first)?.focus() }
  go()
  // The page may still be drawing (a list read again, a button enabled again): one more look when it is done.
  setTimeout(go, 0)
}

if (typeof document !== 'undefined') {
  const note = (event: Event) => { const control = event.target instanceof Element ? event.target.closest<HTMLElement>(controls) : null; if (control) rememberControl(control) }
  document.addEventListener('focusin', note, true)
  document.addEventListener('click', note, true)
}
