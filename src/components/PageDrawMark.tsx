import { useLayoutEffect } from 'react'
import { pageDraws } from '../pageSpeed'

// SPD-34: the end mark of a page's draw. It is rendered inside the Suspense of the pages, so its effect runs only once
// the page's content, with its code loaded, is on screen (not while "Loading the page…" is shown); the draw then ends
// at the first paint after that (pageSpeed.ts). It draws nothing itself.
export function PageDrawMark({ pageKey }: { pageKey: string }) {
  useLayoutEffect(() => { pageDraws().painted(pageKey) }, [pageKey])
  return null
}
