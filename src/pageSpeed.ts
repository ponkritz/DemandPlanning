// SPD-33…SPD-36 Page and Git storage speed: how long each page takes to draw and how long the read of Git storage at
// start takes, measured on this computer. The last five measurements of each page (at most 200 page keys) and the last
// five of Git storage live in this browser's or desktop installation's local storage only (SPD-35) — page keys, times
// and numbers. A page key is the page's ID as the app knows it: fixed for a built-in page and a Settings tab; for a
// view, an On-Demand (added) page and a Windchill export it holds that page's own ID, and the ID of an On-Demand page
// is made from its name (onDemand.ts pageIdFor), so the key repeats that name in lower case with hyphens. Never a
// page's title as shown, page content, a person, an email, a server address or a PAT, and never in the app state, a
// backup, a snapshot, Git or SharePoint. Nothing here sends a request.
// No class and no override (SPD-36): these numbers are shown only and change nothing (SPD-07).
import { watchFreezes, type FreezeApi, type FreezeWatch } from './connectionSpeed.ts'

// One draw of a page (SPD-34): at — when it started (ISO); durationMs — from the start of drawing until the browser
// painted it; longestFreezeMs — SPD-02, null when the browser has no Long Tasks API (not measured).
export interface PageDraw { at: string; durationMs: number; longestFreezeMs: number | null }
// One read of Git storage at start (SPD-33).
export interface GitRead { at: string; durationMs: number; requests: number; longestFreezeMs: number | null }
// pages — keyed by page key (the page's ID; with the view's, On-Demand page's or export's ID, or the Settings tab).
export interface PageSpeedStore { pages: Record<string, PageDraw[]>; git: GitRead[] }

export const pageSpeedKey = 'demand-planning-page-speed-v1'
export const keptPageMeasurements = 5
export const maxPageKeys = 200

// --- Storage (SPD-35) ---
type Reader = Pick<Storage, 'getItem'>
type Writer = Pick<Storage, 'getItem' | 'setItem'>
function localStore(): Storage | null { try { return typeof localStorage === 'undefined' ? null : localStorage } catch { return null } }
const count = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
const isoTime = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(value) && !Number.isNaN(Date.parse(value))
const freeze = (value: unknown): value is number | null => value === null || count(value)
// A page key: the page's ID (lower-case letters), alone or with one ID after a colon — the form of a connection's, an
// On-Demand page's and an export's ID and of a Settings tab. Free text (a name with spaces, an address) is no key —
// yet the ID after the colon may itself spell a name (an On-Demand page's ID is made from its name) — and neither is
// "__proto__" (no underscore-only name passes the first part), so a key is always safe as an own property.
export const validPageKey = (value: unknown): value is string => typeof value === 'string' && /^[a-z]{1,20}(:[A-Za-z0-9_-]{1,80})?$/.test(value)
export function validPageDraw(value: unknown): PageDraw | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const { at, durationMs, longestFreezeMs } = value as Record<string, unknown>
  return isoTime(at) && count(durationMs) && freeze(longestFreezeMs) ? { at, durationMs, longestFreezeMs } : null
}
export function validGitRead(value: unknown): GitRead | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const { at, durationMs, requests, longestFreezeMs } = value as Record<string, unknown>
  return isoTime(at) && count(durationMs) && count(requests) && freeze(longestFreezeMs) ? { at, durationMs, requests, longestFreezeMs } : null
}
const emptyStore = (): PageSpeedStore => ({ pages: {}, git: [] })
const lastOpened = (draws: PageDraw[]) => Date.parse(draws.at(-1)?.at ?? '') || 0
// At most 200 page keys: the pages opened longest ago are dropped.
function capped(pages: Record<string, PageDraw[]>): Record<string, PageDraw[]> {
  const entries = Object.entries(pages)
  return entries.length > maxPageKeys ? Object.fromEntries(entries.sort((a, b) => lastOpened(b[1]) - lastOpened(a[1])).slice(0, maxPageKeys)) : pages
}
// Reads the stored record: malformed JSON, unknown parts, a key that is no page key and malformed measurements are
// ignored; only the known parts are taken over, at most the last five per page and of Git storage.
export function parsePageSpeed(text: string | null | undefined): PageSpeedStore {
  let raw: unknown
  try { raw = text ? JSON.parse(text) : null } catch { return emptyStore() }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return emptyStore()
  const { pages, git } = raw as Record<string, unknown>, result = emptyStore()
  if (pages && typeof pages === 'object' && !Array.isArray(pages)) for (const [key, value] of Object.entries(pages)) {
    if (!validPageKey(key) || !Array.isArray(value)) continue
    const draws = value.map(validPageDraw).filter((item): item is PageDraw => item != null).slice(-keptPageMeasurements)
    if (draws.length) result.pages[key] = draws
  }
  result.pages = capped(result.pages)
  result.git = (Array.isArray(git) ? git : []).map(validGitRead).filter((item): item is GitRead => item != null).slice(-keptPageMeasurements)
  return result
}
let cachedText: string | null | undefined, cachedStore: PageSpeedStore = emptyStore()
// The record of this computer. The same object is returned while the stored text is unchanged (useSyncExternalStore).
export function readPageSpeed(storage: Reader | null = localStore()): PageSpeedStore {
  let text: string | null = null
  try { text = storage?.getItem(pageSpeedKey) ?? null } catch { text = null }
  if (text !== cachedText) { cachedText = text; cachedStore = parsePageSpeed(text) }
  return cachedStore
}
// Writes the record and tells the subscribers; false when this browser could not store it.
export function writePageSpeed(store: PageSpeedStore, storage: Writer | null = localStore()): boolean {
  try { if (!storage) return false; storage.setItem(pageSpeedKey, JSON.stringify(parsePageSpeed(JSON.stringify(store)))) } catch { return false }
  notifyPageSpeed()
  return true
}
// The measurements of one page; a key that is a name every object has finds nothing.
export const drawsOf = (store: PageSpeedStore, key: string): PageDraw[] => Object.hasOwn(store.pages, key) ? store.pages[key] : []

// --- Changes to the record (pure: each returns a new store) ---
// SPD-35: adds one draw of a page under its key (which may repeat an On-Demand page's name, see the top of this file),
// keeps its last five and at most 200 page keys.
export function recordPageDraw(store: PageSpeedStore, key: string, draw: PageDraw): PageSpeedStore {
  const valid = validPageDraw(draw)
  if (!valid || !validPageKey(key)) return store
  return { pages: capped({ ...store.pages, [key]: [...drawsOf(store, key), valid].slice(-keptPageMeasurements) }), git: store.git }
}
// SPD-33: adds one read of Git storage at start and keeps the last five.
export function recordGitRead(store: PageSpeedStore, read: GitRead): PageSpeedStore {
  const valid = validGitRead(read)
  return valid ? { pages: store.pages, git: [...store.git, valid].slice(-keptPageMeasurements) } : store
}
function change(next: (store: PageSpeedStore) => PageSpeedStore, storage: Writer | null) { const store = readPageSpeed(storage), changed = next(store); return changed === store ? true : writePageSpeed(changed, storage) }
export const savePageDraw = (key: string, draw: PageDraw, storage: Writer | null = localStore()) => change((store) => recordPageDraw(store, key, draw), storage)
export const saveGitRead = (read: GitRead, storage: Writer | null = localStore()) => change((store) => recordGitRead(store, read), storage)

// SPD-36: the median of the kept durations (of two, their mean); 0 without a value.
export function medianMs(values: number[]): number {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b), mid = sorted.length >> 1
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}
// SPD-36: the longest freeze of the kept measurements; null when none of them was measured.
export function longestFreezeOf(measurements: { longestFreezeMs: number | null }[]): number | null {
  const measured = measurements.map((entry) => entry.longestFreezeMs).filter((value): value is number => value != null)
  return measured.length ? Math.max(...measured) : null
}

// --- Re-render after a change (usePageSpeed) ---
const listeners = new Set<() => void>()
export function subscribePageSpeed(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } }
export function notifyPageSpeed() { for (const listener of listeners) listener() }

// --- Measuring one draw (SPD-34) ---
// What the measuring needs of the browser (given by a test): the clocks, the Long Tasks API, the next frame, a turn of
// the event loop and whether the window is hidden.
export interface DrawApi extends FreezeApi {
  now?: () => number
  requestAnimationFrame?: (run: () => void) => unknown
  cancelAnimationFrame?: (handle: never) => void
  clearTimeout?: (handle: never) => void
  document?: { hidden?: boolean; addEventListener?: (type: 'visibilitychange', listener: () => void) => void; removeEventListener?: (type: 'visibilitychange', listener: () => void) => void }
}
interface Draw { key: string; at: number; started: number; freezes: FreezeWatch | null; skipped: boolean; armed: boolean; done: boolean; stop: () => void }
// One tracker per window: at most one draw is being measured — the page open now.
export function pageDrawTracker(api: DrawApi = globalThis as unknown as DrawApi, save: (key: string, draw: PageDraw) => unknown = savePageDraw) {
  let current: Draw | null = null, listening = false, tourBefore = false
  const clock = () => api.performance?.now() ?? (api.now ?? Date.now)()
  const hidden = () => Boolean(api.document?.hidden)
  // Hidden at any time while a page is drawn: the browser paints nothing then, so that draw is not recorded.
  const onVisibility = () => { if (hidden() && current && !current.done) current.skipped = true }
  // Ends a draw: nothing more is waited for, and the long tasks are no longer observed.
  const end = (draw: Draw) => { draw.done = true; draw.stop(); const freezes = draw.freezes; draw.freezes = null; return freezes?.end() ?? Promise.resolve(null) }
  return {
    // Called in every render with the key of the page shown: the render in which the key changes starts a draw (a
    // page left before it was painted is given up, nothing recorded); the same key again changes nothing. skip — the
    // guided tour runs (TOUR-09): that page is not measured, and neither is the page the app shows again in the render
    // in which the tour ends — it is the tour's return to where it started, not a page the person opened.
    begin(key: string, skip = false) {
      const returning = tourBefore && !skip
      tourBefore = skip
      if (current?.key === key) return
      if (current && !current.done) void end(current)
      if (!listening && api.document?.addEventListener) { listening = true; api.document.addEventListener('visibilitychange', onVisibility) }
      const off = skip || returning || hidden() || !validPageKey(key)
      current = { key, at: (api.now ?? Date.now)(), started: clock(), freezes: off ? null : watchFreezes(api), skipped: off, armed: false, done: off, stop: () => undefined }
    },
    // Called by the mark inside the page's Suspense once the page's content, with its code loaded, is on screen (its
    // effect): the draw ends at the first paint after that — the next animation frame, then one turn of the event loop.
    painted(key: string) {
      const draw = current
      if (!draw || draw.key !== key || draw.done || draw.armed || !api.requestAnimationFrame || !api.setTimeout) return
      draw.armed = true
      let frame: unknown = null, turn: unknown = null
      draw.stop = () => { try { if (frame != null) api.cancelAnimationFrame?.(frame as never); if (turn != null) api.clearTimeout?.(turn as never) } catch { /* nothing to cancel */ } }
      frame = api.requestAnimationFrame(() => {
        frame = null
        turn = api.setTimeout?.(() => {
          turn = null
          if (draw.done) return
          const durationMs = Math.max(0, Math.round(clock() - draw.started)), skipped = draw.skipped || hidden()
          void end(draw).then((longestFreezeMs) => { if (!skipped) save(draw.key, { at: new Date(draw.at).toISOString(), durationMs, longestFreezeMs }) })
        }, 0)
      })
    },
    // Whether a draw is being measured now.
    pending: () => Boolean(current && !current.done),
  }
}
let tracker: ReturnType<typeof pageDrawTracker> | null = null
// The tracker of this window.
export function pageDraws() { return tracker ??= pageDrawTracker() }
