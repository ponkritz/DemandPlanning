import { useContext, useEffect, useState } from 'react'
import { ReviewEnvContext } from '../reviewEnv'

// NAV-111: whether a PI review is near, for the cards of Home (piReviewNear.ts, loaded after Home is drawn). The last answer is
// kept, so the cards do not jump when Home is opened again.
let last = false
export function usePiReviewNear(): boolean {
  const env = useContext(ReviewEnvContext)
  const [near, setNear] = useState(last)
  const config = env?.config, pat = env?.pat, isSample = env?.isSample, formSetup = env?.formSetup
  useEffect(() => {
    let current = true
    void import('../piReviewNear').then(({ piReviewNear }) => piReviewNear({ config: config ?? null, pat: pat ?? '', isSample: isSample ?? true, formSetup })).catch(() => false).then((value) => { if (current) { last = value; setNear(value) } })
    return () => { current = false }
  }, [config, pat, isSample, formSetup])
  return near
}
