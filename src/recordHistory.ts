import { cannotMerge } from './gitSaveQueue.ts'
import { capLog, maxLog, newId, parseLog, type LogEntry, type RowChange } from './onDemand.ts'
import { entryValue, fieldOf, valueText, type FieldSetup } from './recordFields.ts'

// REC-33…REC-35 The History of each entry of the shared records (risks, improvements, AI initiatives), as an On-Demand row
// has its History (OND-21): per saved change who (display name), when (UTC) and what changed per field (old → new as
// text), the first entry the entry being recorded. Kept in a file of its own next to the kind's data file —
// risks/risks-history.json, improvements/improvements-history.json, ai-initiatives/ai-initiatives-history.json — so the
// data file, its schema, its ids and its size stay as they are (an older app version reads and writes it as before) and
// a History that cannot be read or saved never stops a record from being saved:
//   { "schema": 1, "kind": "records-history", "of": "risks", "entries": { "<entry id>": [ <log entry>, … ] } }
// Each entry's last 100 changes are kept, each value up to 500 characters (the On-Demand reader's rules, parseLog). Display
// names only, never an e-mail address: a "by" that holds one is kept as "someone". Pure: no DOM, Git or network.
export const historyKind = 'records-history'
export type HistoryOf = 'risks' | 'improvements' | 'initiatives'
// The data file of each kind (src/useGitRecords.ts) and its History beside it.
export const historyPaths: Record<HistoryOf, string> = { risks: 'risks/risks-history.json', improvements: 'improvements/improvements-history.json', initiatives: 'ai-initiatives/ai-initiatives-history.json' }
export const maxHistoryBytes = 4_000_000
export interface RecordHistoryFile { schema: 1; kind: typeof historyKind; of: HistoryOf; entries: Record<string, LogEntry[]> }
export const emptyHistory = (of: HistoryOf): RecordHistoryFile => ({ schema: 1, kind: historyKind, of, entries: {} })

const entryIdPattern = /^[a-z0-9][a-z0-9-]{0,63}$/
const emailPattern = /[^\s@]+@[^\s@]+\.[^\s@]+/
const record = (value: unknown): Record<string, unknown> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
const noMail = (log: LogEntry[]) => log.map((entry) => emailPattern.test(entry.by) ? { ...entry, by: 'someone' } : entry)

// The strict reader: anything that is not a History of this kind throws why (the page then shows no History and says so);
// an entry id that is not usable is left out; each log is read as an On-Demand row's (bad, repeated entries dropped).
export function parseRecordHistory(text: string, of: HistoryOf): RecordHistoryFile {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { throw new Error('it is not JSON') }
  const input = record(raw), list = record(input?.entries)
  if (!input || input.schema !== 1 || input.kind !== historyKind || !list) throw new Error(`it is not a records history (schema 1, kind “${historyKind}”, entries)`)
  if (input.of !== of) throw new Error(`it is the History of ${String(input.of)}, not of ${of}`)
  const entries: Record<string, LogEntry[]> = {}
  for (const [id, value] of Object.entries(list)) {
    if (!entryIdPattern.test(id)) continue
    const log = noMail(parseLog(value))
    if (log.length) entries[id] = log
  }
  return { schema: 1, kind: historyKind, of, entries }
}
const logOut = ({ id, at, by, added, comment, changes }: LogEntry) => ({ id, at, by, ...(added ? { added } : {}), ...(comment ? { comment } : {}), changes })
// One order (entries by id, each log oldest first); a file over 4 MB loses the oldest changes first until it fits.
export function serializeRecordHistory(file: RecordHistoryFile): string {
  const all = Object.entries(file.entries).flatMap(([id, log]) => capLog(log).map((entry) => ({ id, entry }))).sort((a, b) => a.entry.at.localeCompare(b.entry.at) || a.entry.id.localeCompare(b.entry.id))
  const write = (kept: typeof all) => {
    const entries: Record<string, ReturnType<typeof logOut>[]> = {}
    for (const id of [...new Set(kept.map((item) => item.id))].sort()) entries[id] = kept.filter((item) => item.id === id).map((item) => logOut(item.entry))
    return `${JSON.stringify({ schema: 1, kind: historyKind, of: file.of, entries }, null, 1)}\n`
  }
  let kept = all, text = write(kept)
  while (new TextEncoder().encode(text).length > maxHistoryBytes && kept.length) { kept = kept.slice(Math.ceil(kept.length / 10)); text = write(kept) }
  return text
}
// GIT-17: two saves meanwhile — the logs of both, by the log entry's id (a change is never lost by a save made at the same
// time), each entry's last 100. A log here that cannot be used: the one in Git; one in Git that cannot be used is never written over (GIT-70).
export function mergeRecordHistoryText(of: HistoryOf) {
  return (_base: string | null, mineText: string, theirsText: string): string => {
    const read = (text: string) => { try { return parseRecordHistory(text, of) } catch { return null } }
    const mine = read(mineText), theirs = read(theirsText)
    if (!mine) return theirsText
    if (!theirs) return cannotMerge(mineText, theirsText)
    const ids = [...new Set([...Object.keys(theirs.entries), ...Object.keys(mine.entries)])]
    const entries = Object.fromEntries(ids.map((id) => { const byId = new Map([...(theirs.entries[id] ?? []), ...(mine.entries[id] ?? [])].map((entry) => [entry.id, entry])); return [id, capLog([...byId.values()])] }))
    return serializeRecordHistory({ schema: 1, kind: historyKind, of, entries })
  }
}

// What a History entry compares: each field of the kind's setup as the table shows it (the status by its label, the
// Features by their titles), keyed by the field's key.
export interface Snapshot { [field: string]: string }
export interface SnapshotEntry { id: string; title: string; features: { id: number; title: string }[]; status: string; closedAt?: string; closedBy?: string }
export function snapshotOf(entry: SnapshotEntry, setup: FieldSetup, statusLabel: (status: string) => string): Snapshot {
  const out: Snapshot = {}
  for (const field of setup.fields) {
    out[field.key] = field.key === 'title' ? entry.title
      : field.key === 'features' ? [...entry.features].sort((a, b) => a.id - b.id).map((feature) => feature.title || `#${feature.id}`).join('; ')
        : field.key === 'status' ? statusLabel(entry.status)
          : valueText(fieldOf(setup, field.key), entryValue(entry as never, field.key))
  }
  return out
}
// REC-33: the History entries of one save — per entry the save added (all its fields that have a value) or changed (the
// fields whose text differs); an entry removed has none (it leaves the list with its History). `before` / `after`: the
// entries not removed, as snapshots, by id.
export function historyEntries(before: Record<string, Snapshot>, after: Record<string, Snapshot>, by: string, at: string, random: () => number = Math.random, now: () => number = Date.now): Record<string, LogEntry> {
  const who = emailPattern.test(by) ? 'someone' : by.replace(/\s+/g, ' ').trim().slice(0, 200) || 'unknown'
  const out: Record<string, LogEntry> = {}
  for (const [id, next] of Object.entries(after)) {
    const old = before[id]
    const changes: RowChange[] = old
      ? Object.keys({ ...old, ...next }).filter((key) => (old[key] ?? '') !== (next[key] ?? '')).map((key) => ({ column: key, from: cut(old[key] ?? ''), to: cut(next[key] ?? '') }))
      : Object.entries(next).filter(([, value]) => value !== '').map(([key, value]) => ({ column: key, from: '', to: cut(value) }))
    if (old && !changes.length) continue
    out[id] = { id: newId('l', random, now), at, by: who, ...(old ? {} : { added: true as const }), changes }
  }
  return out
}
const cut = (text: string) => text.length > 500 ? `${text.slice(0, 499)}…` : text
// The file with the entries of one save added to each entry's log (its last 100 kept).
export function withHistory(file: RecordHistoryFile, added: Record<string, LogEntry>): RecordHistoryFile {
  const entries = { ...file.entries }
  for (const [id, entry] of Object.entries(added)) entries[id] = capLog([...(entries[id] ?? []), entry])
  return { ...file, entries }
}
export { maxLog }
