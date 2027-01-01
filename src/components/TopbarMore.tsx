import { useEffect, useRef, useState, type ReactNode } from 'react'

// UI-95: the data status with ↻, the theme and the profile of the top bar. On a wide screen they stand in the row; on a
// phone they are behind one ⋯ button beside the page name, so nothing of the top bar is off the screen.
export function TopbarMore({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    const outside = (event: MouseEvent) => { if (box.current && !box.current.contains(event.target as Node)) setOpen(false) }
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); button.current?.focus() } }
    document.addEventListener('mousedown', outside); document.addEventListener('keydown', key)
    return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', key) }
  }, [open])
  // A choice of the profile menu opens a page or a pop-up: the list closes with it.
  const chosen = (event: { target: EventTarget | null }) => { if (event.target instanceof Element && event.target.closest('[role="menuitem"]')) setOpen(false) }
  return <div className={`topbar-more${open ? ' topbar-more-open' : ''}`} ref={box}>
    <button ref={button} type="button" className="ghost topbar-more-button" aria-expanded={open} aria-controls="topbar-more-items" aria-label="Data, theme and profile" onClick={() => setOpen(!open)}>⋯</button>
    <div className="topbar-more-items" id="topbar-more-items" onClick={chosen}>{children}</div>
  </div>
}
