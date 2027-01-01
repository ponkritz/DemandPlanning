import type { AppState } from './domain'

// NFR-12 (KB-361): a change to the app data works on a copy (the draft), as before — except for the large parts: the
// saved board (azureWorkItems and its scope), the fetched views and release sources (azureSources, releaseSource) and the Windchill
// exports (windchillSources). Those are copied only when the change reads or writes them, and then only their outer
// layer — the list and each source entry — while the work items and export rows themselves stay the same objects. Every
// change replaces work items and rows (a fetch, a merge, a snapshot) and never edits one in place, so nothing worked out
// from them (the QMS-0025 match, the releases of an export) is worked out again after an audit entry or after another
// view was fetched, and a 40,000-row export is not copied for every change.
type Large = 'azureWorkItems' | 'azureBacklogScope' | 'azureSources' | 'releaseSource' | 'windchillSources'
const outer: Record<Large, (value: never) => unknown> = {
  azureWorkItems: (items: unknown[]) => [...items],
  // The saved board's scope: its list of item keys is replaced, never edited, by every change.
  azureBacklogScope: (scope: object) => ({ ...scope }),
  azureSources: (sources: object[]) => sources.map((source) => ({ ...source })),
  windchillSources: (sources: object[]) => sources.map((source) => ({ ...source })),
  releaseSource: (source: object) => ({ ...source }),
}
const isLarge = (key: string): key is Large => Object.hasOwn(outer, key)
const own = (target: object, key: string, value: unknown) => Object.defineProperty(target, key, { value, writable: true, enumerable: true, configurable: true })
export function applyUpdate(current: AppState, mutator: (draft: AppState) => AppState): AppState {
  const draft = {} as AppState
  for (const key of Object.keys(current) as (keyof AppState)[]) {
    const value = current[key]
    if (!isLarge(key) || value == null || typeof value !== 'object') { own(draft, key, structuredClone(value)); continue }
    // Copied at the first read (or replaced at the first write), then an ordinary property of the draft.
    Object.defineProperty(draft, key, { enumerable: true, configurable: true, get() { const copy = outer[key](value as never); own(draft, key, copy); return copy }, set(next: unknown) { own(draft, key, next) } })
  }
  const next = mutator(draft)
  // A large part the change never touched is the one it had (a part deleted stays deleted).
  for (const key of Object.keys(outer)) if (Object.getOwnPropertyDescriptor(next, key)?.get) own(next, key, current[key as Large])
  return next
}

// CON-265: the parts Save to Git writes (planningData in gitStorage.ts); true when a change altered one of them.
const planningKeys = ['baselineRules', 'releaseScopes', 'resourceProfiles', 'capacitySettings', 'setupLinks', 'tableDefaults', 'releaseSourceSettings'] as const satisfies readonly (keyof AppState)[]
export const changesPlanning = (before: AppState, after: AppState) => planningKeys.some((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]))
