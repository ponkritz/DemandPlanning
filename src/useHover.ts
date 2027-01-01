import { useState, type Dispatch, type SetStateAction } from 'react'

// The bar or point the mouse or the keyboard is on. null when the chart was redrawn with fewer of them (KB-416): the
// mouse may still rest where a bar used to be.
export function useHover(count: number): [number | null, Dispatch<SetStateAction<number | null>>] {
  const [hover, setHover] = useState<number | null>(null)
  return [hover != null && hover < count ? hover : null, setHover]
}
