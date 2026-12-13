import { useEffect, useRef } from 'react'

// KB-223, KB-292: after ↑ / ↓ of an arrangement list the focus stays on the pressed button (React may re-insert the row,
// which drops the focus), or on its other button when the pressed one is now disabled (first or last). The list's box
// takes `box`; a click calls refocus([pressed, other]) with the two buttons' aria-labels; `changed` is the arrangement.
export function useArrowRefocus<T extends HTMLElement = HTMLElement>(changed: unknown) {
  const box = useRef<T>(null)
  const names = useRef<[string, string] | null>(null)
  useEffect(() => {
    const wanted = names.current
    if (!wanted) return
    names.current = null
    const find = (name: string) => [...(box.current?.querySelectorAll<HTMLButtonElement>('button[aria-label]') ?? [])].find((button) => button.getAttribute('aria-label') === name && !button.disabled)
    ;(find(wanted[0]) ?? find(wanted[1]))?.focus()
  }, [changed])
  const refocus = (pair: [string, string]) => { names.current = pair }
  return { box, refocus }
}
