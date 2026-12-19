import { allStreams, readsLikeDp, streamLabel } from './streams.ts'
// QV-59: the Epic each stream's bulk Feature creation works under — chosen per user (this browser) over a shared
// default (the shared settings in Git). No Epic is built in; a stream without either has none, and its Create
// Features is disabled until one is mapped. The Feature setup of that Epic (personal or shared, CON-63) gives the DoD,
// release type sets, User Stories and the QE page (DPF-02).
export const bulkStreams = ['DP', 'IOCC', 'Content'] as const
// STR-25: a copy of Digital Platform (Duplicate stream…) has a bulk creation Epic of its own, kept under its name.
export type BulkStream = string
export const dpCopyNames = () => allStreams().filter((stream) => stream.custom && readsLikeDp(stream)).map((stream) => stream.name)
export const bulkStreamNames = (): string[] => [...bulkStreams, ...dpCopyNames()]
const notKeys = new Set(['__proto__', 'constructor', 'prototype'])
export function normalizeBulkEpics(value: unknown): Partial<Record<BulkStream, number>> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const result: Partial<Record<BulkStream, number>> = {}
  for (const [stream, raw] of Object.entries(value as Record<string, unknown>)) {
    // A built-in stream by its key in any case; any other name (a copy of DP, STR-25) as written — the copy may not be
    // loaded yet when the settings are read, and a name no stream has any more is simply never asked for.
    const key = stream.trim()
    const name = bulkStreams.find((entry) => entry.toLowerCase() === key.toLowerCase()) ?? (key.length >= 2 && key.length <= 40 && !notKeys.has(key) ? key : undefined)
    const id = Number(raw)
    if (name && Number.isSafeInteger(id) && id > 0) result[name] = id
  }
  return Object.keys(result).length ? result : undefined
}
export type BulkEpicSource = 'mine' | 'shared' | 'none'
export function bulkEpicFor(stream: BulkStream, shared: Partial<Record<BulkStream, number>> | undefined, mine: Partial<Record<BulkStream, number>> | undefined): { epicId?: number; source: BulkEpicSource } {
  if (notKeys.has(stream)) return { source: 'none' }
  if (mine?.[stream]) return { epicId: mine[stream], source: 'mine' }
  if (shared?.[stream]) return { epicId: shared[stream], source: 'shared' }
  return { source: 'none' }
}
// QV-59: why a stream's Create Features is disabled while it has no bulk creation Epic, and where to map it.
// SET-29: the shared Epics are in Admin → Streams → Bulk creation, each person's own in My settings → My bulk creation Epics.
export const bulkEpicsPlace = 'Admin → Streams → Bulk creation'
export const bulkEpicMissing = (stream: BulkStream) => `No ${streamLabel(stream)} bulk creation Epic is set: map it in ${bulkEpicsPlace}, or your own in My settings → My bulk creation Epics.`
const mineKey = 'demand-planning-bulk-epics-v1'
export function loadMyBulkEpics(storage: Pick<Storage, 'getItem'> = localStorage) { try { return normalizeBulkEpics(JSON.parse(storage.getItem(mineKey) ?? 'null')) ?? {} } catch { return {} } }
export function saveMyBulkEpics(value: Partial<Record<BulkStream, number>>, storage: Pick<Storage, 'setItem' | 'removeItem'> = localStorage) {
  try { const clean = normalizeBulkEpics(value); if (clean) storage.setItem(mineKey, JSON.stringify(clean)); else storage.removeItem(mineKey) } catch { /* this visit only */ }
}

// QV-59: a shared bulk creation Epic is committed to Git straight away (no separate Save to Git); without a writable Git
// connection the shared Save is disabled with this reason ('' = allowed).
export function bulkSharedBlocked(git?: { connected: boolean; readOnly: boolean; isSample: boolean }) {
  if (!git?.connected) return 'Connect Git storage first: the shared Epic is saved straight to Git.'
  if (git.isSample) return 'Synthetic sample data is loaded: saving to Git is disabled.'
  if (git.readOnly) return 'Your Git token can only read the data repository: the shared Epic cannot be saved.'
  return ''
}
