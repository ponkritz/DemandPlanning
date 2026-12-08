import { useEffect, useState } from 'react'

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

// The module, or undefined until it is loaded (a failed load is tried again at the next mount).
export function useModule<T>(load: () => Promise<T>): T | undefined {
  const [module, setModule] = useState<T | undefined>(() => loaded.get(load) as T | undefined)
  useEffect(() => {
    if (module) return
    let active = true
    loadModule(load).then((value) => { if (active) setModule(value) }, () => undefined)
    return () => { active = false }
  }, [load, module])
  return module
}
