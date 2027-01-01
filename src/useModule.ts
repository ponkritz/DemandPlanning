import { useEffect, useState } from 'react'
import { recordJob } from './backgroundJobs.ts'

// NFR-08: a module loaded on demand by a hook — loaded once for the whole app at the first use, then given at once.
// load must be a constant of the calling module (it is the key of the cache), e.g. const core = () => import('./x').
const loaded = new WeakMap<() => Promise<unknown>, unknown>()
const loading = new WeakMap<() => Promise<unknown>, Promise<unknown>>()

export function loadModule<T>(load: () => Promise<T>): Promise<T> {
  if (loaded.has(load)) return Promise.resolve(loaded.get(load) as T)
  let pending = loading.get(load) as Promise<T> | undefined
  if (!pending) {
    pending = load().then((module) => { loaded.set(load, module); return module })
    pending.catch(() => loading.delete(load))
    loading.set(load, pending)
  }
  return pending
}

// A failed load is tried again after 2, 10 and 30 seconds; then Background jobs says that a part of the app is missing.
const retryAfter = [2_000, 10_000, 30_000]
export async function loadWithRetry<T>(load: () => Promise<T>, active: () => boolean = () => true, wait: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms))): Promise<T | undefined> {
  for (let turn = 0; ; turn += 1) {
    try { return await loadModule(load) } catch {
      if (turn >= retryAfter.length) break
      await wait(retryAfter[turn])
      if (!active()) return undefined
    }
  }
  recordJob('module-load', 'A part of the app did not load', { text: 'Some data or buttons may be missing. Check your connection, then reload the page.', failed: true })
  return undefined
}

// The module, or undefined until it is loaded.
export function useModule<T>(load: () => Promise<T>): T | undefined {
  const [module, setModule] = useState<T | undefined>(() => loaded.get(load) as T | undefined)
  useEffect(() => {
    if (module) return
    let active = true
    void loadWithRetry(load, () => active).then((value) => { if (active && value) setModule(value) })
    return () => { active = false }
  }, [load, module])
  return module
}
