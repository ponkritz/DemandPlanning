import { useEffect, useRef } from 'react'
import { recordJob } from './backgroundJobs'
import type { SchedulerInput } from './publishRun'

// OND-78, OND-79, OND-96: the scheduler — at the start and every minute while the app is open, each due page of this
// computer is published (publishDue in publishRun.ts). NFR-08: publishRun.ts loads once the pages are loaded, not with
// the first screen.
export function usePublishScheduler(input: SchedulerInput) {
  const latest = useRef(input)
  useEffect(() => { latest.current = input })
  // ready: false while what the input needs is still loading (the scheduler starts after it).
  const loaded = input.store.loaded && input.ready
  useEffect(() => {
    if (!loaded) return
    let live = true, timer = 0
    import('./publishRun').then((run) => {
      if (!live) return
      // A fetch may have started since: the run waits, uncounted, until it has ended.
      const tick = () => { if (latest.current.ready) run.publishDue(latest.current) }
      tick()
      timer = window.setInterval(tick, 60_000)
    }, (failure: unknown) => recordJob('publish:scheduler', 'Scheduled publish', { text: `The scheduler could not start: ${failure instanceof Error ? failure.message : String(failure)}`, failed: true }))
    return () => { live = false; window.clearInterval(timer) }
  }, [loaded])
}
