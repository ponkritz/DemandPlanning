import type { KeyboardEvent } from 'react'

// UI-STANDARDS §7: the keyboard of a tab row — one tab in the Tab order; the arrow keys, Home and End open the tab
// reached and move the focus to it. `idOf` gives the element id of a tab's button.
export function moveTab<K extends string>(event: KeyboardEvent<HTMLElement>, keys: K[], current: K, idOf: (key: K) => string, choose: (key: K) => void) {
  const at = keys.indexOf(current), last = keys.length - 1
  const to = event.key === 'ArrowRight' ? (at === last ? 0 : at + 1) : event.key === 'ArrowLeft' ? (at === 0 ? last : at - 1) : event.key === 'Home' ? 0 : event.key === 'End' ? last : -1
  if (at < 0 || to < 0) return
  event.preventDefault()
  choose(keys[to])
  document.getElementById(idOf(keys[to]))?.focus()
}
