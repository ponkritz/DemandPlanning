// SPD Connection speed: every successful fetch of a saved Azure DevOps connection, and every load of its copy from
// Git (SPD-29), is measured on this computer (duration, items, HTTP requests, longest freeze); the last five
// measurements and the class (Normal / Heavy) of each source, the override of each connection and the time of its last
// failed fetch live in this browser's or desktop installation's local storage only (SPD-03) — numbers
// and connection IDs, never work-item content, a server address, an email or a PAT, and never in the app state, a
// backup or Git. The thresholds are the only shared part (capacitySettings.connectionSpeed, SPD-05).
// SPD-07: the class and the override are shown only; nothing here changes how a connection is fetched.

// One fetch (SPD-01): at — when it started (ISO); durationMs — start until its result was saved; longestFreezeMs —
// SPD-02, null when the browser has no Long Tasks API (not measured).
// source (SPD-29): where the data came from — a fetch from Azure DevOps (absent means this) or a load of the
// connection's copy from Git.
export type MeasurementSource = 'azure' | 'git'
export interface Measurement { at: string; durationMs: number; items: number; requests: number; longestFreezeMs: number | null; source?: MeasurementSource }
export type SpeedClass = 'normal' | 'heavy'
// SPD-06: Automatic (the default), Always cache, Never cache — per computer.
export type Override = 'auto' | 'always' | 'never'
export const overrides: readonly Override[] = ['auto', 'always', 'never']
// The last five measurements of one source and the class set from them (SPD-31). class: null without a measurement.
export interface SourceSpeed { measurements: Measurement[]; class: SpeedClass | null }
// What is kept per connection: measurements and class — of its fetches from Azure DevOps; git — of the loads of its
// copy from Git (SPD-31); override — one per connection (SPD-06); failedAt — when its last fetch failed, a time only,
// gone at the next fetch that succeeds (SPD-32).
export interface ConnectionSpeed extends SourceSpeed { override: Override; git?: SourceSpeed; failedAt?: string }
// Keyed by connection ID.
export type SpeedStore = Record<string, ConnectionSpeed>
// SPD-05: duration and longest freeze in seconds, items as a whole number.
export interface SpeedThresholds { durationSeconds: number; items: number; freezeSeconds: number }
export type SpeedThresholdKey = keyof SpeedThresholds

export const connectionSpeedKey = 'demand-planning-connection-speed-v1'
export const keptMeasurements = 5
export const defaultSpeedThresholds: SpeedThresholds = { durationSeconds: 5, items: 2000, freezeSeconds: 0.5 }
// Label, unit and allowed range of each threshold, in the order shown in Settings (SPD-05).
export const speedThresholdFields: { key: SpeedThresholdKey; label: string; unit: 's' | 'items'; min: number; max: number; whole?: boolean }[] = [
  { key: 'durationSeconds', label: 'Duration over', unit: 's', min: 1, max: 120 },
  { key: 'items', label: 'Items over', unit: 'items', min: 100, max: 100_000, whole: true },
  { key: 'freezeSeconds', label: 'Longest freeze over', unit: 's', min: 0.1, max: 10 },
]
const fieldOf = Object.fromEntries(speedThresholdFields.map((field) => [field.key, field])) as Record<SpeedThresholdKey, typeof speedThresholdFields[number]>
export const validSpeedThreshold = (key: SpeedThresholdKey, value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= fieldOf[key].min && value <= fieldOf[key].max && (!fieldOf[key].whole || Number.isInteger(value))
// SPD-05: read from the shared planning data — a value that is not a number in its range is dropped (the built-in value
// applies); a missing part or no object at all means the built-in values. Always a full set.
export function normaliseSpeedThresholds(value: unknown): SpeedThresholds {
  const input = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
  return Object.fromEntries(speedThresholdFields.map(({ key }) => [key, validSpeedThreshold(key, input[key]) ? input[key] : defaultSpeedThresholds[key]])) as unknown as SpeedThresholds
}
// As stored with the capacity settings: undefined when every value is the built-in one (nothing is stored then).
export function storedSpeedThresholds(value: unknown): SpeedThresholds | undefined {
  const result = normaliseSpeedThresholds(value)
  return speedThresholdFields.every(({ key }) => result[key] === defaultSpeedThresholds[key]) ? undefined : result
}
// The thresholds in use, from the capacity settings as they are in the app state (not normalised there).
export const speedThresholdsOf = (settings: unknown) => normaliseSpeedThresholds((settings as { connectionSpeed?: unknown } | null | undefined)?.connectionSpeed)

const median = (values: number[]) => { const sorted = [...values].sort((a, b) => a - b), mid = sorted.length >> 1; return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2 }
// SPD-04: the median duration of the last three measurements (of the one or two there are when fewer; of two, their mean).
export const medianDurationMs = (measurements: Measurement[]) => median(measurements.slice(-3).map((entry) => entry.durationMs))

// SPD-08: why a connection is Heavy. signals — each value over its threshold now (value and threshold in the unit
// shown: s or items; count — the fetches the median is of); kept — Heavy without a signal now: it stays Heavy until
// three fetches in a row are under every threshold.
export type SpeedSignal = { kind: 'duration'; value: number; threshold: number; count: number } | { kind: 'items'; value: number; threshold: number } | { kind: 'freeze'; value: number; threshold: number }
export interface SpeedReason { signals: SpeedSignal[]; kept: boolean }
// The signals of SPD-04 over their threshold (a value equal to it is not over; a freeze not measured never counts).
export function heavySignals(measurements: Measurement[], thresholds: SpeedThresholds): SpeedSignal[] {
  const latest = measurements.at(-1)
  if (!latest) return []
  const signals: SpeedSignal[] = [], duration = medianDurationMs(measurements)
  if (duration > thresholds.durationSeconds * 1000) signals.push({ kind: 'duration', value: duration / 1000, threshold: thresholds.durationSeconds, count: Math.min(3, measurements.length) })
  if (latest.items > thresholds.items) signals.push({ kind: 'items', value: latest.items, threshold: thresholds.items })
  if (latest.longestFreezeMs != null && latest.longestFreezeMs > thresholds.freezeSeconds * 1000) signals.push({ kind: 'freeze', value: latest.longestFreezeMs / 1000, threshold: thresholds.freezeSeconds })
  return signals
}
const under = (entry: Measurement, thresholds: SpeedThresholds) => entry.durationMs <= thresholds.durationSeconds * 1000 && entry.items <= thresholds.items && (entry.longestFreezeMs == null || entry.longestFreezeMs <= thresholds.freezeSeconds * 1000)
// SPD-04: null without a measurement. Heavy on any signal; a Heavy connection is Normal again only when each of its
// last three measurements is at or under every threshold (with fewer than three it stays Heavy).
export function classify(measurements: Measurement[], thresholds: SpeedThresholds, previousClass: SpeedClass | null = null): SpeedClass | null {
  if (!measurements.length) return null
  if (heavySignals(measurements, thresholds).length) return 'heavy'
  if (previousClass !== 'heavy') return 'normal'
  const last = measurements.slice(-3)
  return last.length === 3 && last.every((entry) => under(entry, thresholds)) ? 'normal' : 'heavy'
}
// The reason of a record's class as it is stored (SPD-08); nothing for Normal or without a measurement.
export function reasonOf(record: Pick<ConnectionSpeed, 'measurements' | 'class'> | undefined, thresholds: SpeedThresholds): SpeedReason {
  if (!record || record.class !== 'heavy') return { signals: [], kept: false }
  const signals = heavySignals(record.measurements, thresholds)
  return { signals, kept: !signals.length }
}

// --- Storage (SPD-03) ---
type Reader = Pick<Storage, 'getItem'>
type Writer = Pick<Storage, 'getItem' | 'setItem'>
// The browser's local storage, or null where there is none (tests, a blocked storage).
function localStore(): Storage | null { try { return typeof localStorage === 'undefined' ? null : localStorage } catch { return null } }
const count = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
// The form of a saved connection's ID (as azureCredentials accepts it).
const connectionId = (value: string) => /^[a-zA-Z0-9_-]{1,80}$/.test(value) && value !== '__proto__'
const isoTime = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(value) && !Number.isNaN(Date.parse(value))
// A measurement as stored: exactly the five known parts, each a number of its kind, and its source when it is a Git
// copy (a fetch from Azure DevOps is stored without one) — anything else is no measurement.
export function validMeasurement(value: unknown): Measurement | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const { at, durationMs, items, requests, longestFreezeMs, source } = value as Record<string, unknown>
  if (!isoTime(at) || !count(durationMs) || !count(items) || !count(requests) || !(longestFreezeMs === null || count(longestFreezeMs))) return null
  if (!(source === undefined || source === 'azure' || source === 'git')) return null
  return { at, durationMs, items, requests, longestFreezeMs, ...(source === 'git' ? { source } : {}) }
}
export const sourceOf = (measurement: Pick<Measurement, 'source'>): MeasurementSource => measurement.source === 'git' ? 'git' : 'azure'
// The last five valid measurements of one source in a stored list, and the class stored with them.
function storedSource(list: unknown, storedClass: unknown, source: MeasurementSource): SourceSpeed {
  const measurements = (Array.isArray(list) ? list : []).map(validMeasurement).filter((item): item is Measurement => item != null && sourceOf(item) === source).slice(-keptMeasurements)
  return { measurements, class: !measurements.length ? null : storedClass === 'heavy' ? 'heavy' : 'normal' }
}
// Reads the stored records: malformed JSON, unknown keys, a wrong ID and malformed measurements are ignored; only the
// known parts are taken over (so nothing else ever passes through), at most the last five measurements per connection
// and source. A record written before SPD-31 (no source, no git part) reads as measurements of Azure DevOps.
export function parseSpeedStore(text: string | null | undefined): SpeedStore {
  let raw: unknown
  try { raw = text ? JSON.parse(text) : null } catch { return {} }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const result: SpeedStore = {}
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!connectionId(id) || !value || typeof value !== 'object' || Array.isArray(value)) continue
    const entry = value as Record<string, unknown>
    const azure = storedSource(entry.measurements, entry.class, 'azure')
    const stored = entry.git && typeof entry.git === 'object' && !Array.isArray(entry.git) ? entry.git as Record<string, unknown> : {}
    const git = storedSource(stored.measurements, stored.class, 'git')
    const override = overrides.includes(entry.override as Override) ? entry.override as Override : 'auto'
    const failedAt = isoTime(entry.failedAt) ? entry.failedAt : undefined
    if (!azure.measurements.length && !git.measurements.length && override === 'auto' && !failedAt) continue
    result[id] = { ...azure, override, ...(git.measurements.length ? { git } : {}), ...(failedAt ? { failedAt } : {}) }
  }
  return result
}
let cachedText: string | null | undefined, cachedStore: SpeedStore = {}
// The records of this computer. The same object is returned while the stored text is unchanged (useSyncExternalStore).
export function readSpeedStore(storage: Reader | null = localStore()): SpeedStore {
  let text: string | null = null
  try { text = storage?.getItem(connectionSpeedKey) ?? null } catch { text = null }
  if (text !== cachedText) { cachedText = text; cachedStore = parseSpeedStore(text) }
  return cachedStore
}
// Writes the records and tells the subscribers; false when this browser could not store them (nothing else changes).
export function writeSpeedStore(store: SpeedStore, storage: Writer | null = localStore()): boolean {
  try { if (!storage) return false; storage.setItem(connectionSpeedKey, JSON.stringify(parseSpeedStore(JSON.stringify(store)))) } catch { return false }
  notifySpeed()
  return true
}

// --- Changes to the records (pure: each returns a new store) ---
// A connection's record; an ID that is a name every object has ("constructor", "toString") finds nothing (SM-479).
export const recordOf = (store: SpeedStore, id: string): ConnectionSpeed | undefined => Object.hasOwn(store, id) ? store[id] : undefined
const emptyRecord: ConnectionSpeed = { measurements: [], class: null, override: 'auto' }
// SPD-01, SPD-03, SPD-04, SPD-31: adds one measurement to those of its own source, keeps the last five of that source
// and sets that source's class from them; the other source, the override and — for a load from Git — the time of the
// last failed fetch are kept. A fetch from Azure DevOps that succeeded deletes that time (SPD-32).
export function recordMeasurement(store: SpeedStore, id: string, measurement: Measurement, thresholds: SpeedThresholds): SpeedStore {
  const valid = validMeasurement(measurement)
  if (!valid || !connectionId(id)) return store
  const previous = recordOf(store, id) ?? emptyRecord, git = sourceOf(valid) === 'git'
  const before: SourceSpeed = git ? previous.git ?? { measurements: [], class: null } : previous
  const measurements = [...before.measurements, valid].slice(-keptMeasurements)
  const part: SourceSpeed = { measurements, class: classify(measurements, thresholds, before.class) }
  if (git) return { ...store, [id]: { ...previous, git: part } }
  return { ...store, [id]: { ...part, override: previous.override, ...(previous.git ? { git: previous.git } : {}) } }
}
// SPD-32: when the last fetch of a connection failed — the time only, never the error text. No measurement is added.
export function setFailure(store: SpeedStore, id: string, at: string): SpeedStore {
  if (!connectionId(id) || !isoTime(at)) return store
  return { ...store, [id]: { ...(recordOf(store, id) ?? emptyRecord), failedAt: at } }
}
// SPD-31: the source measured last, with its latest measurement, its measurements and its class; null without one.
export function latestOf(record: ConnectionSpeed | undefined): (SourceSpeed & { source: MeasurementSource; latest: Measurement }) | null {
  const azure = record?.measurements.at(-1), git = record?.git?.measurements.at(-1)
  if (record?.git && git && (!azure || Date.parse(git.at) > Date.parse(azure.at))) return { source: 'git', latest: git, measurements: record.git.measurements, class: record.git.class }
  return record && azure ? { source: 'azure', latest: azure, measurements: record.measurements, class: record.class } : null
}
// SPD-06: the override of one connection on this computer.
export function setOverride(store: SpeedStore, id: string, override: Override): SpeedStore {
  if (!connectionId(id) || !overrides.includes(override)) return store
  const previous = recordOf(store, id)
  if (!previous && override === 'auto') return store
  return { ...store, [id]: { ...(previous ?? emptyRecord), override } }
}
// SPD-03: the records of connections that are not on this computer any more are deleted.
export function keepConnections(store: SpeedStore, ids: readonly string[]): SpeedStore {
  const kept = Object.entries(store).filter(([id]) => ids.includes(id))
  return kept.length === Object.keys(store).length ? store : Object.fromEntries(kept)
}
export function removeConnections(store: SpeedStore, ids: readonly string[]): SpeedStore { return keepConnections(store, Object.keys(store).filter((id) => !ids.includes(id))) }

// The same on this computer's storage (read, change, write when something changed).
function change(next: (store: SpeedStore) => SpeedStore, storage: Writer | null) { const store = readSpeedStore(storage), changed = next(store); return changed === store ? true : writeSpeedStore(changed, storage) }
export const saveMeasurement = (id: string, measurement: Measurement, thresholds: SpeedThresholds, storage: Writer | null = localStore()) => change((store) => recordMeasurement(store, id, measurement, thresholds), storage)
// SPD-32: the time of a failed fetch (now, unless given).
export const saveFailure = (id: string, at: string = new Date().toISOString(), storage: Writer | null = localStore()) => change((store) => setFailure(store, id, at), storage)
export const saveOverride = (id: string, override: Override, storage: Writer | null = localStore()) => change((store) => setOverride(store, id, override), storage)
export const forgetSpeedOf = (ids: readonly string[], storage: Writer | null = localStore()) => change((store) => removeConnections(store, ids), storage)
export const keepSpeedOf = (ids: readonly string[], storage: Writer | null = localStore()) => change((store) => keepConnections(store, ids), storage)

// --- Re-render after a change (useConnectionSpeed) ---
const listeners = new Set<() => void>()
export function subscribeSpeed(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } }
export function notifySpeed() { for (const listener of listeners) listener() }

// --- Measuring one fetch (SPD-01, SPD-02) ---
// Counts the HTTP requests of one fetch: each fetch has its own counter, handed to its transport (countedTransport in
// azureClient), so fetches of different connections that overlap never count each other's requests.
export interface RequestCounter { count: number }
// SPD-02: the longest long task (PerformanceObserver, entry type longtask) that started between start and end; null
// when the browser has no Long Tasks API. end() waits one turn of the event loop, so the task that saved the result is
// reported too, then stops observing.
export interface FreezeWatch { end: () => Promise<number | null> }
interface LongTask { startTime: number; duration: number }
interface ObserverLike { observe: (options: { entryTypes: string[] }) => void; disconnect: () => void; takeRecords?: () => { getEntries?: () => LongTask[] } | LongTask[] }
export interface FreezeApi { PerformanceObserver?: { new (callback: (list: { getEntries: () => LongTask[] }) => void): ObserverLike; supportedEntryTypes?: readonly string[] }; performance?: { now: () => number }; setTimeout?: (run: () => void, ms: number) => unknown }
export function watchFreezes(api: FreezeApi = globalThis as unknown as FreezeApi): FreezeWatch {
  const Observer = api.PerformanceObserver, clock = api.performance
  if (!Observer || !clock || !Observer.supportedEntryTypes?.includes('longtask')) return { end: async () => null }
  const tasks: LongTask[] = [], started = clock.now()
  let observer: ObserverLike
  try { observer = new Observer((list) => { tasks.push(...list.getEntries()) }); observer.observe({ entryTypes: ['longtask'] }) } catch { return { end: async () => null } }
  return {
    end: async () => {
      const ended = clock.now()
      await new Promise<void>((resolve) => { if (api.setTimeout) api.setTimeout(resolve, 0); else resolve() })
      try { const rest = observer.takeRecords?.(); if (rest) tasks.push(...(Array.isArray(rest) ? rest : rest.getEntries?.() ?? [])) } catch { /* the entries delivered so far count */ }
      try { observer.disconnect() } catch { /* already stopped */ }
      return Math.round(tasks.filter((task) => task.startTime + task.duration >= started && task.startTime <= ended).reduce((longest, task) => Math.max(longest, task.duration), 0))
    },
  }
}
// One fetch being measured: start it when the fetch starts, call saved(items) right after its result was saved (or
// held as a preview, items 0). A fetch that fails just never calls saved: nothing is recorded (SPD-01).
export function startMeasurement(now: () => number = Date.now, api?: FreezeApi) {
  const startedAt = now(), counter: RequestCounter = { count: 0 }, freezes = api ? watchFreezes(api) : watchFreezes()
  return {
    counter,
    saved: async (items: number): Promise<Measurement> => {
      const durationMs = Math.max(0, Math.round(now() - startedAt))
      return { at: new Date(startedAt).toISOString(), durationMs, items, requests: counter.count, longestFreezeMs: await freezes.end() }
    },
    // Stops observing without a measurement (the fetch failed).
    cancel: () => { void freezes.end() },
  }
}
// One read from Git being measured (SPD-30, SPD-33): requestCount — the tally of the requests sent to Git
// (gitRequestCount); the requests of the measurement are those sent between the start and read(). read(items) is
// called when the file is read and checked (or put into the app's data); cancel() when nothing is to be recorded.
export function startGitMeasurement(requestCount: () => number, now: () => number = Date.now, api?: FreezeApi) {
  const speed = startMeasurement(now, api), before = requestCount()
  return {
    read: async (items: number): Promise<Measurement> => {
      speed.counter.count = Math.max(0, requestCount() - before)
      return { ...(await speed.saved(items)), source: 'git' }
    },
    cancel: speed.cancel,
  }
}

// --- After a save: merge only, or fetch again (SPD-09, SPD-10) ---
// What a save did besides writing the items it names (each read back and merged by ID): failed — writes that failed or
// could not be confirmed; others — other items it changed (a Feature or story set to Active, related items closed,
// User Stories moved, Time Writing titles renamed, later months' Tasks removed); created — items it created.
export interface SaveOutcome { failed?: number; others?: number; created?: number }
// SPD-09: false — only the named items were written and every write was confirmed, so the Time Writing connection is
// not fetched again. SPD-10: true — the full refresh stays.
export const fetchAfterSave = (outcome: SaveOutcome) => (outcome.failed ?? 0) > 0 || (outcome.others ?? 0) > 0 || (outcome.created ?? 0) > 0
