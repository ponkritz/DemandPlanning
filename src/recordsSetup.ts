// REC-06…REC-08 The setup of the shared records, per kind (risks, scopes for improvement, AI initiatives): whether the
// kind is turned on, and which optional fields its form shows and requires. One shared file of the Git data repository,
// records-setup.json next to the planning data:
//   { "schema": 1, "kind": "records-setup",
//     "risks": { "on": true, "fields": { "description": "optional", "features": "required" } },
//     "improvements": { … }, "initiatives": { "on": false, "fields": { "benefit": "hidden", … } },
//     "changedAt": "2026-12-08T09:00:00Z", "changedBy": "Ada Admin" }
// Read strictly: anything that is not the file throws why, and the caller uses the built-in setup — every kind on, every
// field optional, as released (a missing file and a file not read yet are the built-in setup too). Written in one order,
// saved queued and merged per kind (GIT-17). Only on / off, the field modes, a display name and a time are kept.
// Pure and small: the shell reads it at start to decide which Home buttons and pages to show (REC-09).
import { cannotMerge, mergeKeyed, type Merge } from './gitSaveQueue.ts'

export const recordsSetupFile = 'records-setup.json'
export const recordsSetupKind = 'records-setup'
export type RecordKindKey = 'risks' | 'improvements' | 'initiatives'
export type SetupField = 'description' | 'features' | 'benefit'
export type SetupMode = 'optional' | 'required' | 'hidden'
export interface KindSetup { on: boolean; fields: Partial<Record<SetupField, SetupMode>> }
export interface RecordsSetupFile { schema: 1; kind: typeof recordsSetupKind; risks?: KindSetup; improvements?: KindSetup; initiatives?: KindSetup; changedAt?: string; changedBy?: string }
export type RecordsSetup = Record<RecordKindKey, { on: boolean; fields: Record<SetupField, SetupMode> }>

export const recordKinds: readonly RecordKindKey[] = ['risks', 'improvements', 'initiatives']
export const setupModes: readonly SetupMode[] = ['optional', 'required', 'hidden']
// REC-07: the fields each kind's setup covers, in the order of its form.
export const kindFields: Record<RecordKindKey, readonly SetupField[]> = { risks: ['description', 'features'], improvements: ['description', 'features'], initiatives: ['benefit', 'description', 'features'] }
// The names people know them by: the page (REC-01), the sub-section (REC-08) and the field labels.
export const kindPage: Record<RecordKindKey, string> = { risks: 'Risks', improvements: 'Improvements', initiatives: 'AI Initiatives' }
export const kindSection: Record<RecordKindKey, string> = { risks: 'Risks', improvements: 'Improvements', initiatives: 'AI initiatives' }
export const kindMany: Record<RecordKindKey, string> = { risks: 'risks', improvements: 'improvements', initiatives: 'AI initiatives' }
export const fieldLabel: Record<SetupField, string> = { description: 'Description', features: 'Features', benefit: 'Benefit' }
export const modeLabel: Record<SetupMode, string> = { optional: 'Optional', required: 'Required', hidden: 'Hidden' }

// The built-in setup: every kind on, every field optional — the app as released.
export function builtInSetup(): RecordsSetup {
  return Object.fromEntries(recordKinds.map((kind) => [kind, { on: true, fields: Object.fromEntries(kindFields[kind].map((field) => [field, 'optional'])) }])) as RecordsSetup
}
const record = (value: unknown): Record<string, unknown> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
const timePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/
const emailPattern = /[^\s@]+@[^\s@]+\.[^\s@]+/
const isName = (value: unknown): value is string => typeof value === 'string' && value.trim() === value && value.length >= 1 && value.length <= 256 && !emailPattern.test(value)

// The file read strictly; throws an Error saying why it cannot be used (the caller then uses the built-in setup).
export function parseRecordsSetup(text: string): RecordsSetupFile {
  if (text.length > 20000) throw new Error('it is larger than 20,000 characters')
  let raw: unknown
  try { raw = JSON.parse(text) } catch { throw new Error('it is not JSON') }
  const input = record(raw)
  if (!input) throw new Error('it is not a records setup file')
  if (input.schema !== 1) throw new Error('it has another schema (this app reads schema 1)')
  if (input.kind !== recordsSetupKind) throw new Error(`it is not of the kind "${recordsSetupKind}"`)
  const extra = Object.keys(input).find((key) => !['schema', 'kind', 'changedAt', 'changedBy', ...recordKinds].includes(key))
  if (extra) throw new Error(`it holds "${extra}", which the file does not have`)
  if ((input.changedAt === undefined) !== (input.changedBy === undefined) || (input.changedAt !== undefined && (typeof input.changedAt !== 'string' || !timePattern.test(input.changedAt) || Number.isNaN(Date.parse(input.changedAt)) || !isName(input.changedBy)))) throw new Error('it does not say who changed it and when (a display name, never an e-mail address)')
  const out: RecordsSetupFile = { schema: 1, kind: recordsSetupKind }
  for (const kind of recordKinds) {
    if (input[kind] === undefined) continue
    const entry = record(input[kind]), fields = record(entry?.fields)
    if (!entry || typeof entry.on !== 'boolean' || !fields || Object.keys(entry).some((key) => key !== 'on' && key !== 'fields')) throw new Error(`the setup of ${kindMany[kind]} is not { on, fields }`)
    const read: Partial<Record<SetupField, SetupMode>> = {}
    for (const [field, mode] of Object.entries(fields)) {
      if (!(kindFields[kind] as readonly string[]).includes(field)) throw new Error(`the ${kindMany[kind]} have no field "${field}" to set up`)
      if (!(setupModes as readonly unknown[]).includes(mode)) throw new Error(`the field "${field}" of the ${kindMany[kind]} is not "optional", "required" or "hidden"`)
      read[field as SetupField] = mode as SetupMode
    }
    out[kind] = { on: entry.on, fields: read }
  }
  if (input.changedAt !== undefined) { out.changedAt = input.changedAt as string; out.changedBy = input.changedBy as string }
  return out
}
// The file's text, in one order (every kind with all its fields).
export function serializeRecordsSetup(file: RecordsSetupFile): string {
  const setup = setupOf(file)
  const out = { schema: 1, kind: recordsSetupKind, ...Object.fromEntries(recordKinds.map((kind) => [kind, { on: setup[kind].on, fields: Object.fromEntries(kindFields[kind].map((field) => [field, setup[kind].fields[field]])) }])), ...(file.changedAt ? { changedAt: file.changedAt, changedBy: file.changedBy } : {}) }
  const text = `${JSON.stringify(out, null, 2)}\n`
  parseRecordsSetup(text)
  return text
}
// The setup in force: the file's, each kind or field it does not set as built in. null (missing, not read, unusable):
// the built-in setup.
export function setupOf(file: RecordsSetupFile | null): RecordsSetup {
  const setup = builtInSetup()
  if (!file) return setup
  for (const kind of recordKinds) {
    const entry = file[kind]
    if (!entry) continue
    setup[kind] = { on: entry.on, fields: { ...setup[kind].fields, ...Object.fromEntries(kindFields[kind].flatMap((field) => entry.fields[field] ? [[field, entry.fields[field]]] : [])) } }
  }
  return setup
}
// The file with one kind's setup replaced, stamped with who and when.
export function withKindSetup(file: RecordsSetupFile | null, kind: RecordKindKey, next: { on: boolean; fields: Record<SetupField, SetupMode> }, by: string, at: string): RecordsSetupFile {
  const name = by.replace(/\s+/g, ' ').trim()
  if (!isName(name)) throw new Error('Not saved: your name is not known yet, and the setup is always stored with who changed it.')
  const setup = setupOf(file)
  setup[kind] = { on: next.on, fields: Object.fromEntries(kindFields[kind].map((field) => [field, next.fields[field] ?? 'optional'])) as Record<SetupField, SetupMode> }
  return { schema: 1, kind: recordsSetupKind, ...setup, changedAt: at, changedBy: name }
}
// The recorded change of a save (Admin → Overview → Latest changes): the kind and its setup in words.
export function setupChangeText(kind: RecordKindKey, entry: { on: boolean; fields: Record<SetupField, SetupMode> }): string {
  return `${kindSection[kind]}: ${entry.on ? 'On' : 'Off'}; ${kindFields[kind].map((field) => `${fieldLabel[field]} ${modeLabel[entry.fields[field]].toLowerCase()}`).join(', ')}`
}
// REC-06: what turning a kind off hides for everyone (the question before the save).
export function offText(kind: RecordKindKey): string {
  const button = { risks: 'Record Risk', improvements: 'Record Improvement', initiatives: 'Record AI Initiative' }[kind]
  return `For everyone: the Home button and profile-menu entry ${button} and the page ${kindPage[kind]} under Data Insights${kind === 'risks' ? ', and the monthly risks question' : ''}. Nothing is removed: the ${kindMany[kind]} recorded stay in Git and come back when ${kindPage[kind]} are turned on again.${kind === 'risks' ? ' The PI Review Meeting keeps its Risks slide of the risks recorded before.' : ''}`
}
const safeParse = (text: string | null) => { if (!text) return null; try { return parseRecordsSetup(text) } catch { return null } }
// GIT-17: two saves meanwhile — per kind: a kind only one save changed takes that change; one both changed takes the
// later save's. Who and when: the later save's. A file in Git that cannot be used is never written over (GIT-70).
export const mergeRecordsSetupText: Merge = (baseText, mineText, theirsText, mineLater) => {
  const base = safeParse(baseText), mine = safeParse(mineText), theirs = safeParse(theirsText)
  if (!mine || !theirs) return cannotMerge(mineText, theirsText)
  const pick = (file: RecordsSetupFile | null) => file ? Object.fromEntries(recordKinds.map((kind) => [kind, JSON.stringify(setupOf(file)[kind])])) : null
  const merged = mergeKeyed<string>(pick(base), pick(mine)!, pick(theirs)!, mineLater)
  const later = mineLater ? mine : theirs
  const file: RecordsSetupFile = { schema: 1, kind: recordsSetupKind, ...Object.fromEntries(Object.entries(merged).map(([kind, text]) => [kind, JSON.parse(text) as KindSetup])), ...(later.changedAt ? { changedAt: later.changedAt, changedBy: later.changedBy } : {}) }
  return serializeRecordsSetup(file)
}
