import { useEffect, useRef } from 'react'

// The top bar's and the footer's real heights as CSS variables (split from App.tsx).
export function useBarHeights(ready: boolean) {
  // ACT-22: the top bar's real height, so sticky page headers (the Time Writing cards) sit right under it.
  const topbarRef = useRef<HTMLElement | null>(null)
  useEffect(() => {
    const bar = topbarRef.current
    if (!bar || typeof ResizeObserver === 'undefined') return
    const apply = () => document.documentElement.style.setProperty('--topbar-h', `${Math.ceil(bar.getBoundingClientRect().height)}px`)
    apply()
    const observer = new ResizeObserver(apply)
    observer.observe(bar)
    return () => observer.disconnect()
  }, [ready])
  // NAV-49: the footer's real height (it wraps on narrow screens) keeps the bars fixed at the bottom above it.
  const footerRef = useRef<HTMLElement | null>(null)
  useEffect(() => {
    const footer = footerRef.current
    if (!footer || typeof ResizeObserver === 'undefined') return
    const apply = () => document.documentElement.style.setProperty('--app-footer-h', `${Math.ceil(footer.getBoundingClientRect().height)}px`)
    apply()
    const observer = new ResizeObserver(apply)
    observer.observe(footer)
    return () => observer.disconnect()
  }, [ready])
  return { topbarRef, footerRef }
}
