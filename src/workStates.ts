// Owner decision 10: a work item is **finished** when its State is Closed, Resolved, Completed or Done — one list for
// every page (Pulse Check, the Monthly pack, Insights, My Tasks, query views). Removed and Cut are
// not finished: they are gone, and pages that list pending work leave them out separately.
export const finishedStates = ['closed', 'resolved', 'completed', 'done'] as const
const finished = new Set<string>(finishedStates)
// Gone: Removed or Cut (one list for every page and every write).
export const goneStates = ['removed', 'cut'] as const
export const isGoneState = (state: string | undefined) => (goneStates as readonly string[]).includes((state ?? '').trim().toLowerCase())
const notOpen = new Set<string>([...finishedStates, ...goneStates])
// Open: neither finished nor gone.
export const isOpenState = (state: string | undefined) => !notOpen.has((state ?? '').trim().toLowerCase())
export const isFinishedState = (state: string | undefined) => finished.has((state ?? '').trim().toLowerCase())
