import { merge3, mergeKeyed, type Merge } from './gitSaveQueue.ts'
import { insightOut, mergeInsightParts, parseColors, parseInsightFilterSetup, parseInsights, type ColorPins, type Insight, type InsightFilterSetup } from './onDemand.ts'
import { secretIn } from './myStoryTemplates.ts'
import { adaptiveSuggestions, applySetup, builtInField, builtInFieldSetup, cleanEntry, draftValue, endStatus, entryValue, fieldOf, isBuiltIn, mergeSetups, modeIn, parseFieldSetup, requiredGaps, setupForFile, setupProblem, startStatus, typedValue, valueLabel, valuesProblem, type EntryValues, type FieldDef, type FieldSetup, type SetupReport } from './recordFields.ts'
import { formatInteger } from './format.ts'

// RSK-05…RSK-09, IMP-02…IMP-05, AII-02…AII-06 Shared records: what every person records for everyone — project risks,
// scopes for improvement, AI initiatives — is one mechanism with a descriptor per kind (RecordSpec): one file of the Git
// data repository per kind, its strict read, the merge of two saves by id (a removal always wins), the limits, the
// rights, the suggested titles (and tools) and why nothing can be saved. Everything here is pure, and loaded on demand
// (NFR-08). A file never holds an e-mail address, an identity id, a PAT or a token: display names only.
export const maxRecords = 1000
export const maxRecordsBytes = 900_000
export const maxRecordTitle = 120
export const maxRecordDescription = 2000
export const maxRecordFeatures = 20
export const maxRecordFeatureTitle = 300
export const maxRecordName = 256
export const maxRecordSuggestions = 50
// AII-03, AII-02: the tool of an AI initiative (a name) and its benefit (one line).
export const maxRecordTool = 80
export const maxRecordBenefit = 200

// One kind of record. key: the kind as useGitStorage knows it (its fixed path and merge). The words build every text:
// one / many ("risk" / "risks"), a ("a risk"), One / Many ("Risk" as the name of a block, "Risks" as the commit's and
// the pop-up's area), short (the hint of a suggestion: "3 risks"), field (the title's label), record (the pop-up's
// title) and button (the name of the button that opens it).
export interface RecordSpec {
  key: 'risks' | 'improvements' | 'initiatives'
  file: string; kind: string; list: string; prefix: string
  one: string; many: string; a: string; One: string; Many: string; short: readonly [string, string]; field: string; record: string; button: string
  // Absent: open / closed, with Close and Reopen. Else the statuses as [value, label] — a new record starts at the
  // first, the last is the one that ends it — changed with Change… only (AII-02, AII-06).
  statuses?: readonly (readonly [string, string])[]
  // AII-03: the kind has a Tool (required) and a Benefit (optional); the tools offered before any is recorded.
  starters?: readonly string[]
  // PIR-204: the open records are a slide of the PI Review Meeting (risks only).
  meeting?: boolean
  // A Feature title that holds an e-mail address is refused, at the save and at the read. Not for risks/risks.json:
  // its read is released as it is (RSK-05), so this version must not refuse a file a released version wrote.
  featureMail?: boolean
  // RFE-01: an entry can be turned into work — Create Feature under the kind's Epic (improvements, AI initiatives).
  createFeature?: boolean
}

export interface RecordFeature { id: number; title: string }
export interface RecordItem {
  id: string; title: string; description: string; features: RecordFeature[]; by: string; at: string; status: string
  tool?: string; benefit?: string; changedAt?: string; changedBy?: string; closedAt?: string; closedBy?: string
  // RCF-01: the values of the custom fields, by the field's key (a Fixed dropdown value by its value's key).
  values?: EntryValues
  // RFE-05: the Feature created from the entry in Azure DevOps (its ID, when and by whom; display name only).
  feature?: RecordCreatedFeature
}
export interface RecordCreatedFeature { id: number; at: string; by: string }
export interface RemovedRecord { id: string; removedAt: string; removedBy: string }
// RCF-04: values — the custom fields as typed, by the field's key (a Fixed dropdown value by its value's key).
export interface RecordDraft { title: string; description: string; features: RecordFeature[]; tool?: string; status?: string; benefit?: string; values?: Record<string, string> }
export type RecordSave = 'recorded' | 'changed' | 'closed' | 'reopened' | 'removed' | 'ordered' | 'charts'
// REC-11…REC-16 (schema 3): the order of the entries set by the holders of the kind's manage permission — the ids of
// entries that are not removed, in the order shown by default; an entry not in it (recorded later) follows, oldest
// first — and the charts and tables of the page's Insights tab (the On-Demand insights, their colour pins and filter
// row), both with who changed them last and when.
export interface RecordOrder { ids: string[]; changedAt: string; changedBy: string }
export interface RecordInsights { charts: Insight[]; colors?: ColorPins; filters?: InsightFilterSetup; changedAt: string; changedBy: string }
// RFE-02 (schema 4): the Epic the kind's Create Feature creates its Features under, set by the holders of the kind's
// manage permission, with who set it and when.
export interface RecordFeatureEpic { id: number; changedAt: string; changedBy: string }
export interface RecordViewParts { order?: RecordOrder; insights?: RecordInsights; featureEpic?: RecordFeatureEpic }
// REC-13: the charts and tables of a kind's Insights tab, at most as many as an On-Demand page has (40).
export const maxRecordCharts = 40
export interface RecordSuggestion { title: string; count: number }
// REC-07: the optional fields of a kind's form and how each is set up — shown and optional (as released), shown and
// required, or hidden. The title (and an AI initiative's Tool and Status) is not set up: it is always shown.
export type RecordField = 'description' | 'features' | 'benefit'
export type FieldMode = 'optional' | 'required' | 'hidden'
export type RecordFields = Partial<Record<RecordField, FieldMode>>
export const modeOf = (fields: RecordFields | undefined, field: RecordField): FieldMode => fields?.[field] ?? 'optional'
// RCF-02: what a caller gives as the fields of a kind — the modes of records-setup.json (schema 1, REC-07) or a whole
// field setup (RCF-01).
export type Fields = RecordFields | FieldSetup
export const isFieldSetup = (fields: Fields | undefined | null): fields is FieldSetup => Boolean(fields && Array.isArray((fields as FieldSetup).fields))
export interface RecordEnv { viewingAs: boolean; isSample: boolean; connected: boolean; readOnly: boolean; loaded: boolean; fileError: string; name: string }

const timePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/
const emailPattern = /[^\s@]+@[^\s@]+\.[^\s@]+/
const bytesOf = (text: string) => new TextEncoder().encode(text).length
const isTime = (value: unknown): value is string => typeof value === 'string' && timePattern.test(value) && !Number.isNaN(Date.parse(value))
const isWorkItemId = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0
// RFE-05: a created Feature as stored — { id, at, by } and nothing else.
const isCreatedFeature = (value: unknown): value is RecordCreatedFeature => {
  const feature = value as Record<string, unknown> | null
  return Boolean(feature && typeof feature === 'object' && !Array.isArray(feature) && onlyKeys(feature, ['id', 'at', 'by']) && isWorkItemId(feature.id) && isTime(feature.at) && isRecordName(feature.by))
}
const onlyKeys = (value: Record<string, unknown>, keys: string[]) => Object.keys(value).every((key) => keys.includes(key))
const line = (text: string | undefined) => (text ?? '').replace(/\s+/g, ' ').trim()
const person = (name: string) => line(name).toLowerCase()
const thousands = (value: number) => formatInteger(value)
// A value as JSON with the keys of every object sorted: two values that differ only in the order of keys are one.
const canonical = (value: unknown): string => JSON.stringify(value, (_key, item: unknown) => item && typeof item === 'object' && !Array.isArray(item) ? Object.fromEntries(Object.entries(item as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b))) : item)
const stringsIn = (value: unknown): string[] => typeof value === 'string' ? [value] : Array.isArray(value) ? value.flatMap(stringsIn) : value && typeof value === 'object' ? Object.values(value).flatMap(stringsIn) : []
// REC-13, REC-14: the charts and tables of a kind's Insights tab as written — every chart as the On-Demand reader keeps
// it (an unknown type, option, filter or a repeated id is not dropped silently here: the file is refused), at most 40,
// no e-mail address and nothing that looks like a secret in any text. Throws an Error saying why.
function chartsProblem(value: { charts: unknown; colors?: unknown; filters?: unknown }): string {
  if (!Array.isArray(value.charts) || value.charts.length > maxRecordCharts) return `its Insights hold more than ${maxRecordCharts} charts and tables`
  if (canonical(parseInsights(value.charts).map(insightOut)) !== canonical(value.charts)) return 'a chart or table of its Insights is not usable'
  if (value.colors !== undefined && canonical(parseColors(value.colors)) !== canonical(value.colors)) return 'the colours of its Insights are not usable'
  if (value.filters !== undefined && canonical(parseInsightFilterSetup(value.filters)) !== canonical(value.filters)) return 'the filter row of its Insights is not usable'
  const texts = stringsIn([value.charts, value.colors, value.filters])
  if (texts.some((text) => emailPattern.test(text))) return 'its Insights hold an e-mail address'
  const found = secretIn(texts.join('\n'))
  return found ? `its Insights hold what looks like ${found}` : ''
}
// REC-11: an entry moved in a list of ids — before (or after) another one; ids not in the list are left as they are.
export function movedIds(ids: readonly string[], id: string, to: string, after = false): string[] {
  if (id === to || !ids.includes(id) || !ids.includes(to)) return [...ids]
  const rest = ids.filter((entry) => entry !== id)
  const at = rest.indexOf(to) + (after ? 1 : 0)
  return [...rest.slice(0, at), id, ...rest.slice(at)]
}
// A display name: 1 to 256 characters and never an e-mail address.
export const isRecordName = (value: unknown): value is string => typeof value === 'string' && value.trim() === value && value.length >= 1 && value.length <= maxRecordName && !emailPattern.test(value)
// The time of a save, UTC to the second.
// The text of a save that failed, starting with "Not saved" (the Record pop-up and the kind's page).
export const recordReason = (failure: unknown) => { const text = failure instanceof Error ? failure.message : String(failure); return /^Not saved/.test(text) ? text : `Not saved: ${text}` }
export const recordStamp = (date: Date = new Date()) => `${date.toISOString().slice(0, 19)}Z`
export const isRemovedRecord = (entry: object): entry is RemovedRecord => 'removedAt' in entry
// The prefix, "-" and 12 random lower-case letters and digits.
export function newRecordId(prefix: string, random: (count: number) => ArrayLike<number> = (count) => crypto.getRandomValues(new Uint8Array(count))): string {
  const letters = 'abcdefghijklmnopqrstuvwxyz0123456789', length = prefix.length + 13
  let id = `${prefix}-`
  // Values of 252 and more are drawn again, so every character is as likely as another.
  while (id.length < length) for (const value of Array.from(random(16))) if (value < 252 && id.length < length) id += letters[value % 36]
  return id
}
export const recordedBy = (entry: { by: string }, name: string) => Boolean(person(name)) && person(entry.by) === person(name)
export const featureTitles = (entry: { features: RecordFeature[] }) => [...entry.features].sort((a, b) => a.id - b.id).map((feature) => feature.title || `#${feature.id}`).join(', ')
// Texts that differ only in letter case, spaces or a final full stop, colon, semicolon or exclamation mark are one
// (the rule of PIR-199, themeKey of the PI Review Meeting).
export const recordTitleKey = (title: string) => line(title).replace(/[.;:!]+$/, '').trim().toLowerCase()
// One suggestion per key, in the spelling recorded first, with how many records use it; most used first, then by text
// (letter case ignored).
function folded(entries: readonly RecordItem[], text: (entry: RecordItem) => string | undefined): RecordSuggestion[] {
  const byKey = new Map<string, RecordSuggestion>()
  for (const entry of [...entries].sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id))) {
    const value = line(text(entry)), key = recordTitleKey(value)
    if (!key) continue
    const found = byKey.get(key)
    if (found) found.count += 1; else byKey.set(key, { title: value, count: 1 })
  }
  return [...byKey.values()].sort((a, b) => b.count - a.count || a.title.toLowerCase().localeCompare(b.title.toLowerCase()) || a.title.localeCompare(b.title))
}

// ---- the Features a record can name (RSK-04) ----
export interface FeatureItem { id: number; title: string; workItemType: string; state: string; assignedTo?: string; assignedToEmail?: string }
// The Features (not Removed) of the loaded data, once per ID: those assigned to the person first, then the others, by ID.
export function featureChoices(items: readonly FeatureItem[], me: { email?: string; name?: string }): RecordFeature[] {
  const email = (me.email ?? '').trim().toLowerCase(), name = person(me.name ?? '')
  const mine = (item: FeatureItem) => Boolean((email && (item.assignedToEmail ?? '').trim().toLowerCase() === email) || (name && person(item.assignedTo ?? '') === name))
  const features = [...new Map(items.filter((item) => item.workItemType === 'Feature' && item.state !== 'Removed' && Number.isSafeInteger(item.id) && item.id > 0).map((item) => [item.id, item])).values()]
  return features.sort((a, b) => Number(mine(b)) - Number(mine(a)) || a.id - b.id).map((item) => ({ id: item.id, title: line(item.title).slice(0, maxRecordFeatureTitle) }))
}
export const featureLabel = (feature: RecordFeature) => `#${feature.id} ${feature.title}`.trim()

// Everything of one kind: E is its record, F its file ({ schema: 1, kind, [spec.list]: (E | RemovedRecord)[] }, or
// RCF-01 schema 2 with the kind's field setup: { schema: 2, kind, setup: { fields, changedAt, changedBy }, [spec.list] }).
function build<E extends RecordItem, F extends object>(spec: RecordSpec) {
  type Entry = E | RemovedRecord
  const { one, many, a, statuses } = spec
  const A = `${a[0].toUpperCase()}${a.slice(1)}`, aFile = `${a.split(' ')[0]} ${many} file`
  const withTool = Boolean(spec.starters)
  const ended = endStatus(spec)
  const idPattern = new RegExp(`^${spec.prefix}-[a-z0-9]{12}$`)
  const baseKeys = ['id', 'title', 'description', 'features', ...(withTool ? ['tool', 'benefit'] : []), 'by', 'at', 'status', 'changedAt', 'changedBy', ...(statuses ? [] : ['closedAt', 'closedBy'])]
  // M10-040, LIM-445: a removed entry leaves a marker that still counts, so removing entries is no advice — the Tool Owner decides.
  const full = `The ${many} file is full (${thousands(maxRecords)} entries, removed ones included, or ${thousands(maxRecordsBytes)} bytes): ask the Tool Owner.`
  const entriesOf = (file: F) => (file as Record<string, unknown>)[spec.list] as Entry[]
  // RCF-01: the field setup the file holds (null: none — schema 1, the fields as released).
  const fileSetup = (file: F | null | undefined): FieldSetup | null => (file as { setup?: FieldSetup } | null | undefined)?.setup ?? null
  // REC-11, REC-13: the order and the charts the file holds (none: absent).
  const partsOf = (file: F | null | undefined): RecordViewParts => { const parts = file as RecordViewParts | null | undefined; return { ...(parts?.order ? { order: parts.order } : {}), ...(parts?.insights ? { insights: parts.insights } : {}), ...(parts?.featureEpic ? { featureEpic: parts.featureEpic } : {}) } }
  // The file as written. REC-11: the order keeps only the ids of entries that are not removed (a removal takes its
  // entry out of the order), once each; an empty order and Insights without charts, colours and filter row are left
  // out. Schema 3 only with an order or charts — else schema 2 with a setup, else schema 1 (as released).
  const fileOf = (entries: Entry[], setup: FieldSetup | null = null, parts: RecordViewParts = {}) => {
    const live = new Set(entries.filter((entry) => !isRemovedRecord(entry)).map((entry) => entry.id))
    const ids = [...new Set(parts.order?.ids ?? [])].filter((id) => live.has(id))
    const order = parts.order && ids.length ? { ids, changedAt: parts.order.changedAt, changedBy: parts.order.changedBy } : undefined
    const view = parts.insights
    const insights = view && (view.charts.length || view.colors || view.filters) ? { charts: view.charts, ...(view.colors ? { colors: view.colors } : {}), ...(view.filters ? { filters: view.filters } : {}), changedAt: view.changedAt, changedBy: view.changedBy } : undefined
    // RFE-02, RFE-05: schema 4 only with an Epic for created Features or an entry with a created Feature.
    const featureEpic = parts.featureEpic
    if (featureEpic || entries.some((entry) => !isRemovedRecord(entry) && entry.feature)) return { schema: 4, kind: spec.kind, ...(setup ? { setup: setupForFile(setup) } : {}), ...(order ? { order } : {}), ...(insights ? { insights } : {}), ...(featureEpic ? { featureEpic: { id: featureEpic.id, changedAt: featureEpic.changedAt, changedBy: featureEpic.changedBy } } : {}), [spec.list]: entries } as unknown as F
    if (order || insights) return { schema: 3, kind: spec.kind, ...(setup ? { setup: setupForFile(setup) } : {}), ...(order ? { order } : {}), ...(insights ? { insights } : {}), [spec.list]: entries } as unknown as F
    return (setup ? { schema: 2, kind: spec.kind, setup: setupForFile(setup), [spec.list]: entries } : { schema: 1, kind: spec.kind, [spec.list]: entries }) as unknown as F
  }
  const empty = (): F => fileOf([])
  // RCF-02: the setup in force — a setup given, else the file's, else the built-in fields with the modes of
  // records-setup.json (schema 1, REC-07) taken over.
  const setupOf = (file: F | null | undefined, fields?: Fields): FieldSetup => isFieldSetup(fields) ? fields : fileSetup(file) ?? builtInFieldSetup(spec, fields)
  const first = (setup: FieldSetup) => startStatus(spec, setup)
  // The records that are not removed, in the file's order.
  const live = (file: F): E[] => entriesOf(file).filter((entry): entry is E => !isRemovedRecord(entry))
  const newId = (random?: (count: number) => ArrayLike<number>) => newRecordId(spec.prefix, random)

  function entryProblem(value: unknown, setup: FieldSetup | null, withFeature = false): string {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return `an entry is not ${a}`
    const entry = value as Record<string, unknown>
    if (typeof entry.id !== 'string' || !idPattern.test(entry.id)) return `${a} has no usable id`
    if ('removedAt' in entry || 'removedBy' in entry) return onlyKeys(entry, ['id', 'removedAt', 'removedBy']) && isTime(entry.removedAt) && isRecordName(entry.removedBy) ? '' : `the removed ${one} ${entry.id} is not usable`
    const where = `${one} ${entry.id}`
    if (!onlyKeys(entry, [...baseKeys, ...(setup ? ['values'] : []), ...(withFeature ? ['feature'] : [])])) return `${where} holds a field the file does not have`
    // RFE-05: the created Feature — its ID, when and by whom (a display name).
    if (entry.feature !== undefined && !isCreatedFeature(entry.feature)) return `${where} names a created Feature that is not usable`
    if (typeof entry.title !== 'string' || !entry.title.trim() || entry.title.length > maxRecordTitle) return `${where} needs a title of 1 to ${maxRecordTitle} characters`
    if ([entry.title, entry.description, entry.tool, entry.benefit].some((text) => typeof text === 'string' && emailPattern.test(text))) return `${where} holds an e-mail address`
    if (typeof entry.description !== 'string' || entry.description.length > maxRecordDescription) return `${where} has a description of more than ${thousands(maxRecordDescription)} characters`
    if (!Array.isArray(entry.features) || entry.features.length > maxRecordFeatures) return `${where} names more than ${maxRecordFeatures} Features`
    const seen = new Set<number>()
    for (const item of entry.features as unknown[]) {
      const feature = item as Record<string, unknown> | null
      if (!feature || typeof feature !== 'object' || Array.isArray(feature) || !onlyKeys(feature, ['id', 'title']) || typeof feature.id !== 'number' || !Number.isSafeInteger(feature.id) || feature.id < 1 || seen.has(feature.id)
        || typeof feature.title !== 'string' || feature.title.length > maxRecordFeatureTitle) return `${where} names a Feature that is not usable`
      if (spec.featureMail && emailPattern.test(feature.title)) return `${where} holds an e-mail address`
      seen.add(feature.id)
    }
    // RCF-05: with a setup the Tool may be empty (a field that is optional, hidden or removed); as released it is required.
    if (withTool && (typeof entry.tool !== 'string' || (!setup && !entry.tool.trim()) || entry.tool.length > maxRecordTool)) return `${where} needs a tool of 1 to ${maxRecordTool} characters`
    if (withTool && (typeof entry.benefit !== 'string' || entry.benefit.length > maxRecordBenefit)) return `${where} has a benefit of more than ${maxRecordBenefit} characters`
    if (!isRecordName(entry.by) || !isTime(entry.at)) return `${where} does not say who recorded it and when`
    const statusKeys = setup ? (fieldOf(setup, 'status')?.values ?? []).map((status) => status.key) : statuses ? statuses.map(([status]) => status) : ['open', 'closed']
    if (!statusKeys.includes(entry.status as string)) return statuses || setup ? `${where} has a status that is not ${statusKeys.map((status) => `"${status}"`).join(', ')}` : `${where} is neither open nor closed`
    if ((entry.changedAt === undefined) !== (entry.changedBy === undefined) || (entry.changedAt !== undefined && (!isTime(entry.changedAt) || !isRecordName(entry.changedBy)))) return `${where} does not say who changed it and when`
    if (setup && entry.values !== undefined) { const problem = valuesProblem(entry.values, setup); if (problem) return `${where} ${problem}` }
    if (statuses) return ''
    const closed = entry.status === 'closed'
    if (closed ? !isTime(entry.closedAt) || !isRecordName(entry.closedBy) : entry.closedAt !== undefined || entry.closedBy !== undefined) return `${where} does not say who closed it and when`
    return ''
  }
  // An entry with its fields in the file's order (RCF-01: the custom values last, by key).
  const ordered = (entry: Entry): Entry => isRemovedRecord(entry) ? { id: entry.id, removedAt: entry.removedAt, removedBy: entry.removedBy } : {
    id: entry.id, title: entry.title, description: entry.description, features: entry.features.map((feature) => ({ id: feature.id, title: feature.title })),
    ...(withTool ? { tool: entry.tool, status: entry.status, benefit: entry.benefit } : {}), by: entry.by, at: entry.at, ...(withTool ? {} : { status: entry.status }),
    ...(entry.changedAt ? { changedAt: entry.changedAt, changedBy: entry.changedBy } : {}), ...(!statuses && entry.status === 'closed' ? { closedAt: entry.closedAt, closedBy: entry.closedBy } : {}),
    ...(entry.values && Object.keys(entry.values).length ? { values: Object.fromEntries(Object.entries(entry.values).sort(([x], [y]) => x.localeCompare(y))) } : {}),
    ...(entry.feature ? { feature: { id: entry.feature.id, at: entry.feature.at, by: entry.feature.by } } : {}),
  } as E
  const timeOf = (entry: Entry) => isRemovedRecord(entry) ? entry.removedAt : entry.at

  // The file read strictly. A missing or empty file is an empty list; anything else that is not the file — not JSON,
  // another schema or kind, too many entries, too large, an entry that breaks a rule, an id twice — throws an Error
  // saying why, and the caller uses nothing of it and saves nothing over it. RCF-01: schema 2 holds the field setup, and
  // every entry is checked against it.
  function parse(text: string | null | undefined): F {
    if (text == null || !text.trim()) return empty()
    if (bytesOf(text) > maxRecordsBytes) throw new Error(`it is larger than ${thousands(maxRecordsBytes)} bytes`)
    let value: unknown
    try { value = JSON.parse(text) } catch { throw new Error('it is not JSON') }
    const file = value as Record<string, unknown> | null
    if (!file || typeof file !== 'object' || Array.isArray(file)) throw new Error(`it is not ${aFile}`)
    if (file.schema !== 1 && file.schema !== 2 && file.schema !== 3 && !(file.schema === 4 && spec.createFeature)) throw new Error(`it has another schema (this app reads schema 1, 2${spec.createFeature ? ', 3 and 4' : ' and 3'})`)
    if (file.schema === 2 && file.setup === undefined) throw new Error('it has another schema (schema 2 without its setup of the fields)')
    if (file.schema === 3 && file.order === undefined && file.insights === undefined) throw new Error('it has another schema (schema 3 without its order or charts)')
    if (file.kind !== spec.kind) throw new Error(`it is not of the kind "${spec.kind}"`)
    const list = file[spec.list]
    if (!onlyKeys(file, file.schema === 4 ? ['schema', 'kind', 'setup', 'order', 'insights', 'featureEpic', spec.list] : file.schema === 3 ? ['schema', 'kind', 'setup', 'order', 'insights', spec.list] : file.schema === 2 ? ['schema', 'kind', 'setup', spec.list] : ['schema', 'kind', spec.list]) || !Array.isArray(list)) throw new Error(`it has no list of ${many}`)
    if (file.schema === 4 && file.featureEpic === undefined && !(list as unknown[]).some((entry) => entry && typeof entry === 'object' && 'feature' in entry)) throw new Error('it has another schema (schema 4 without an Epic or a created Feature)')
    if (list.length > maxRecords) throw new Error(`it holds more than ${thousands(maxRecords)} entries`)
    const setup = file.schema !== 1 && file.setup !== undefined ? parseFieldSetup(file.setup, spec) : null
    const ids = new Set<string>()
    for (const entry of list as unknown[]) {
      const problem = entryProblem(entry, setup, file.schema === 4)
      if (problem) throw new Error(problem)
      const id = (entry as Entry).id
      if (ids.has(id)) throw new Error(`the id ${id} is there twice`)
      ids.add(id)
    }
    const liveIds = new Set((list as Entry[]).filter((entry) => !isRemovedRecord(entry)).map((entry) => entry.id))
    return fileOf((list as Entry[]).map(ordered), setup, { ...(file.order !== undefined ? { order: parseOrder(file.order, liveIds) } : {}), ...(file.insights !== undefined ? { insights: parseCharts(file.insights) } : {}), ...(file.featureEpic !== undefined ? { featureEpic: parseFeatureEpic(file.featureEpic) } : {}) })
  }
  // RFE-02: the Epic for created Features read strictly — an Epic ID with who set it and when.
  function parseFeatureEpic(raw: unknown): RecordFeatureEpic {
    const epic = raw as Record<string, unknown> | null
    if (!epic || typeof epic !== 'object' || Array.isArray(epic) || !onlyKeys(epic, ['id', 'changedAt', 'changedBy']) || !isWorkItemId(epic.id)) throw new Error('its Epic for created Features is not { id, changedAt, changedBy }')
    if (!isTime(epic.changedAt) || !isRecordName(epic.changedBy)) throw new Error('its Epic for created Features does not say who set it and when')
    return { id: epic.id, changedAt: epic.changedAt, changedBy: epic.changedBy }
  }
  // REC-11: the order read strictly — the ids of entries of the file that are not removed, each once, with who set it.
  function parseOrder(raw: unknown, live: Set<string>): RecordOrder {
    const order = raw as Record<string, unknown> | null
    if (!order || typeof order !== 'object' || Array.isArray(order) || !onlyKeys(order, ['ids', 'changedAt', 'changedBy']) || !Array.isArray(order.ids) || !order.ids.length || order.ids.length > maxRecords) throw new Error(`its order of the ${many} is not { ids, changedAt, changedBy }`)
    const seen = new Set<string>()
    for (const id of order.ids as unknown[]) {
      if (typeof id !== 'string' || !live.has(id) || seen.has(id)) throw new Error(`its order of the ${many} names ${typeof id === 'string' && seen.has(id) ? `${id} twice` : `an id that is not ${a} of the file`}`)
      seen.add(id)
    }
    if (!isTime(order.changedAt) || !isRecordName(order.changedBy)) throw new Error(`its order of the ${many} does not say who set it and when`)
    return { ids: order.ids as string[], changedAt: order.changedAt, changedBy: order.changedBy }
  }
  // REC-13, REC-14: the charts read strictly (chartsProblem), with who changed them last.
  function parseCharts(raw: unknown): RecordInsights {
    const view = raw as Record<string, unknown> | null
    if (!view || typeof view !== 'object' || Array.isArray(view) || !onlyKeys(view, ['charts', 'colors', 'filters', 'changedAt', 'changedBy'])) throw new Error('its Insights are not { charts, colors, filters, changedAt, changedBy }')
    const problem = chartsProblem(view as { charts: unknown })
    if (problem) throw new Error(problem)
    if (!(view.charts as unknown[]).length && view.colors === undefined && view.filters === undefined) throw new Error('its Insights are empty')
    if (!isTime(view.changedAt) || !isRecordName(view.changedBy)) throw new Error('its Insights do not say who changed them and when')
    const colors = parseColors(view.colors), filters = parseInsightFilterSetup(view.filters)
    return { charts: parseInsights(view.charts), ...(colors ? { colors } : {}), ...(filters ? { filters } : {}), changedAt: view.changedAt, changedBy: view.changedBy }
  }
  // The file's text: the entries by their time, then id (so two computers write the same text for the same records).
  // Refused (an Error with the reason) when it is not a usable file or passes a limit.
  function serialize(file: F): string {
    if (entriesOf(file).length > maxRecords) throw new Error(full)
    const entries = entriesOf(file).map(ordered).sort((x, y) => timeOf(x).localeCompare(timeOf(y)) || x.id.localeCompare(y.id))
    // REC-13: the charts as the On-Demand writer writes them (the file holds them as read).
    const out = fileOf(entries, fileSetup(file), partsOf(file)) as RecordViewParts
    const text = `${JSON.stringify(out.insights ? { ...out, insights: { ...out.insights, charts: out.insights.charts.map(insightOut) } } : out, null, 1)}\n`
    if (bytesOf(text) > maxRecordsBytes) throw new Error(full)
    parse(text)
    return text
  }
  // GIT-17: two saves meanwhile, merged by the records' id — a record only one side added or changed is kept, where
  // both changed the same one the later save wins, and a removal always wins (a save made meanwhile cannot bring a
  // removed record back). Never a save over a file that cannot be used, and never one that passes the limits: both
  // throw, so nothing is written. RCF-10: the field setups merge field by field (a field both changed differently refuses
  // the save with the reason), and every entry is then made to agree with the merged setup — a value of a field or a
  // Fixed dropdown value removed meanwhile does not come back with a save made before the removal.
  const mergeText: Merge = (baseText, mineText, theirsText, mineLater) => {
    let theirs: F
    try { theirs = parse(theirsText) } catch (failure) { throw new Error(`Not saved: the ${many} file in Git storage cannot be used (${failure instanceof Error ? failure.message : String(failure)}). Nothing was saved over it.`) }
    const mine = parse(mineText)
    let base: F | null = null
    try { base = baseText ? parse(baseText) : null } catch { base = null }
    const setup = mergeSetups(fileSetup(base), fileSetup(mine), fileSetup(theirs), many)
    const byId = (file: F | null) => file ? Object.fromEntries(entriesOf(file).map((entry) => [entry.id, entry])) : null
    const mineById = byId(mine)!, theirsById = byId(theirs)!
    const merged = mergeKeyed<Entry>(byId(base), mineById, theirsById, mineLater)
    for (const id of Object.keys(merged)) {
      const gone = [theirsById[id], mineById[id]].find((entry) => entry && isRemovedRecord(entry))
      if (gone) merged[id] = gone
    }
    // RFE-06: a created Feature, once linked, is never lost by a save made meanwhile — where the side the merge keeps has
    // none, the other side's link is kept (the entry not removed); where both sides linked one, the kept side's stays.
    for (const [id, entry] of Object.entries(merged)) {
      if (isRemovedRecord(entry) || entry.feature) continue
      const linked = [mineById[id], theirsById[id]].find((side) => side && !isRemovedRecord(side) && side.feature) as E | undefined
      if (linked?.feature) merged[id] = { ...entry, feature: linked.feature }
    }
    const entries = Object.values(merged).map((entry) => setup && !isRemovedRecord(entry) ? cleanEntry(entry as E, setup, spec, withTool) : entry)
    return serialize(fileOf(entries, setup, mergeParts(base ? partsOf(base) : null, partsOf(mine), partsOf(theirs), mineLater)))
  }
  // REC-15 (GIT-17): the order is one entry — the side that changed it, the later save's where both did (an order set
  // meanwhile is never mixed with another); the removals of both sides then take their entries out of it, and entries
  // added meanwhile follow it. The charts: the side that changed them, else merged as an On-Demand page's (by id, the
  // later save's where both changed the same chart; the order, colours and filter row the later save's).
  function mergeParts(base: RecordViewParts | null, mine: RecordViewParts, theirs: RecordViewParts, mineLater: boolean): RecordViewParts {
    const order = merge3(base?.order, mine.order, theirs.order, mineLater)
    const same = (x: RecordInsights | undefined, y: RecordInsights | undefined) => canonical(x) === canonical(y)
    let insights: RecordInsights | undefined
    if (base && same(mine.insights, base.insights)) insights = theirs.insights
    else if ((base && same(theirs.insights, base.insights)) || same(mine.insights, theirs.insights)) insights = mine.insights
    else if (!mine.insights || !theirs.insights) insights = mine.insights ?? theirs.insights
    else {
      const asParts = (view: RecordInsights | undefined) => ({ insights: view?.charts ?? [], ...(view?.colors ? { colors: view.colors } : {}), ...(view?.filters ? { insightFilters: view.filters } : {}) })
      const merged = mergeInsightParts(base?.insights ? asParts(base.insights) : null, asParts(mine.insights), asParts(theirs.insights), mineLater)
      const later = mine.insights.changedAt >= theirs.insights.changedAt ? mine.insights : theirs.insights
      insights = { charts: merged.insights, ...(merged.colors ? { colors: merged.colors } : {}), ...(merged.insightFilters ? { filters: merged.insightFilters } : {}), changedAt: later.changedAt, changedBy: later.changedBy }
    }
    // RFE-06: the Epic for created Features is one entry, as the order: the side that changed it, the later save's where both did.
    const featureEpic = merge3(base?.featureEpic, mine.featureEpic, theirs.featureEpic, mineLater)
    return { ...(order ? { order } : {}), ...(insights ? { insights } : {}), ...(featureEpic ? { featureEpic } : {}) }
  }

  // ---- recording and changing ----
  const emptyDraft = (fields?: Fields): RecordDraft => ({ title: '', description: '', features: [], ...(withTool ? { tool: '', status: first(setupOf(null, fields)), benefit: '' } : {}) })
  // Whether a block holds something the person typed or chose (the status is not text: it has a start value).
  const draftHasText = (draft: RecordDraft) => Boolean(draft.title.trim() || draft.description.trim() || draft.features.length || (draft.tool ?? '').trim() || (draft.benefit ?? '').trim() || Object.values(draft.values ?? {}).some((value) => value.trim()))
  // The word a message names a built-in field by while it has its built-in name ("has no description.").
  const word = (field: FieldDef) => isBuiltIn(field.key) && field.label === builtInField(spec, field.key).label ? ({ description: 'description', features: 'Features', benefit: 'benefit', tool: 'tool' } as Record<string, string>)[field.key] ?? field.label : field.label
  // REC-07, RCF-04: the setup's required fields count for a save only (never for the read); a hidden field never.
  function problemOf(drafts: readonly RecordDraft[], name: (index: number) => string, setup: FieldSetup): string {
    const required = (key: string) => modeIn(setup, key) === 'required'
    const statusField = fieldOf(setup, 'status')
    for (const [index, draft] of drafts.entries()) {
      const title = draft.title.trim().length, description = draft.description.trim().length, tool = (draft.tool ?? '').trim().length, benefit = (draft.benefit ?? '').trim().length
      if (!title) return `${name(index)} has no title.`
      if (title > maxRecordTitle) return `${name(index)}: the title may be up to ${maxRecordTitle} characters (it has ${title}).`
      if (withTool && required('tool') && !tool) return `${name(index)} has no ${word(fieldOf(setup, 'tool')!)}.`
      if (withTool && tool > maxRecordTool) return `${name(index)}: the tool may be up to ${maxRecordTool} characters (it has ${tool}).`
      if (statuses && !statusField?.values?.some((status) => status.key === draft.status)) return `${name(index)} has no status.`
      if (withTool && benefit > maxRecordBenefit) return `${name(index)}: the benefit may be up to ${maxRecordBenefit} characters (it has ${benefit}).`
      if (description > maxRecordDescription) return `${name(index)}: the description may be up to ${thousands(maxRecordDescription)} characters (it has ${thousands(description)}).`
      if (draft.features.length > maxRecordFeatures) return `${name(index)}: at most ${maxRecordFeatures} Features can be chosen.`
      if (withTool && required('benefit') && !benefit) return `${name(index)} has no ${word(fieldOf(setup, 'benefit')!)}.`
      if (required('description') && !description) return `${name(index)} has no ${word(fieldOf(setup, 'description')!)}.`
      if (required('features') && !draft.features.length) return `${name(index)} has no ${word(fieldOf(setup, 'features')!)}.`
      // RCF-04: the custom fields, in their order.
      for (const field of setup.fields) {
        if (isBuiltIn(field.key) || field.mode === 'hidden') continue
        const typed = draft.values?.[field.key] ?? ''
        if (!typed.trim()) { if (field.mode === 'required') return `${name(index)} has no ${field.label}.`; continue }
        try { draftValue(field, typed) } catch (failure) { return `${name(index)}: ${failure instanceof Error ? failure.message : String(failure)}.` }
      }
    }
    return ''
  }
  const blockName = (count: number, index: number) => count > 1 ? `${spec.One} ${index + 1}` : `The ${one}`
  // Why the drafts cannot be saved yet, as the visible text next to Save to Git ('' = they can).
  const draftsProblem = (drafts: readonly RecordDraft[], fields?: Fields) => problemOf(drafts, (index) => blockName(drafts.length, index), setupOf(null, fields))
  // REC-07: a required Features field while no Features are loaded — nothing could be chosen ('' = not the case).
  const featuresMissing = (fields: Fields | undefined, choices: number) => modeIn(setupOf(null, fields), 'features') === 'required' && !choices ? `No Features are loaded: ${fieldOf(setupOf(null, fields), 'features')?.label ?? 'Features'} are required for ${many}.` : ''
  // REC-07: a hidden field — a new record stores it empty ("", [], no value) so the file keeps its format; a change keeps
  // the value the record already has (kept). RCF-07: a removed built-in field is stored empty.
  const withHidden = (draft: RecordDraft, fields: Fields | undefined, kept?: RecordItem): RecordDraft => {
    const setup = setupOf(null, fields)
    const hidden = (key: string) => modeIn(setup, key) === 'hidden'
    const gone = (key: string) => !fieldOf(setup, key)
    const values = Object.fromEntries(setup.fields.filter((field) => !isBuiltIn(field.key)).flatMap((field) => {
      if (field.mode !== 'hidden') return draft.values?.[field.key] !== undefined ? [[field.key, draft.values[field.key]]] : []
      const before = kept?.values?.[field.key]
      return before !== undefined ? [[field.key, typedValue(before)]] : []
    }))
    return {
      ...draft,
      ...(hidden('description') ? { description: gone('description') ? '' : kept?.description ?? '' } : {}),
      ...(hidden('features') ? { features: gone('features') ? [] : kept?.features ?? [] } : {}),
      ...(withTool && hidden('benefit') ? { benefit: gone('benefit') ? '' : kept?.benefit ?? '' } : {}),
      ...(withTool && hidden('tool') ? { tool: gone('tool') ? '' : kept?.tool ?? '' } : {}),
      ...(Object.keys(values).length || draft.values ? { values } : {}),
    }
  }
  // A draft as it is stored: trimmed, the Features by ID once, each with a title of at most 300 characters, the custom
  // values by their field's key (RCF-04). Refused with the reason when a limit is passed, a text holds an e-mail address
  // or looks like a secret (STT-06) — in the title, the description, the tool, the benefit, the Features' titles and every
  // text, adaptive and person value; the text itself is never in the message.
  function cleanDraft(draft: RecordDraft, label: string, setup: FieldSetup): Omit<RecordDraft, 'values'> & { values?: EntryValues } {
    const clean: RecordDraft = { title: line(draft.title), description: draft.description.trim(), features: draft.features, ...(withTool ? { tool: line(draft.tool), status: draft.status ?? first(setup), benefit: line(draft.benefit) } : {}) }
    const problem = problemOf([{ ...clean, values: draft.values }], () => label, setup)
    if (problem) throw new Error(`Not saved: ${problem}`)
    const values: EntryValues = {}
    for (const field of setup.fields) {
      if (isBuiltIn(field.key)) continue
      const typed = draft.values?.[field.key]
      if (typed === undefined) continue
      const value = draftValue(field, typed)
      if (value !== '') values[field.key] = value
    }
    const texts = [clean.title, clean.description, clean.tool ?? '', clean.benefit ?? '', ...setup.fields.filter((field) => typeof values[field.key] === 'string' && field.type !== 'fixed' && field.type !== 'date').map((field) => String(values[field.key]))]
    if (texts.some((text) => emailPattern.test(text))) throw new Error(`Not saved: ${label} holds an e-mail address. Name people by their name only.`)
    if (spec.featureMail && draft.features.some((feature) => emailPattern.test(feature.title))) throw new Error(`Not saved: ${label} names a Feature whose title holds an e-mail address. Leave that Feature out.`)
    const found = secretIn([...texts, ...draft.features.map((feature) => feature.title)].join('\n'))
    if (found) throw new Error(`Not saved: ${label} holds what looks like ${found}. Never put a PAT or a token in ${a}.`)
    const features = [...new Map(draft.features.map((feature) => [feature.id, { id: feature.id, title: line(feature.title).slice(0, maxRecordFeatureTitle) }])).values()].sort((x, y) => x.id - y.id)
    if (features.some((feature) => !Number.isSafeInteger(feature.id) || feature.id < 1)) throw new Error(`Not saved: ${label} names a Feature without a usable ID.`)
    return { ...clean, features, ...(Object.keys(values).length ? { values } : {}) }
  }
  // The status a save may set on a kind without statuses of its own (RCF-05: a risk's or an improvement's added values):
  // a value of the setup other than Closed — closing is Close, which stores who closed it and when.
  const openStatus = (setup: FieldSetup, status: string | undefined, fallback: string) => status && status !== 'closed' && fieldOf(setup, 'status')?.values?.some((value) => value.key === status) ? status : fallback
  const nameOf = (name: string) => { const clean = line(name); if (!isRecordName(clean)) throw new Error(`Not saved: your name is not known yet, and ${a} is always stored with who recorded it.`); return clean }
  const checked = (file: F): F => { serialize(file); return file }
  const withEntry = (file: F, id: string, change: (entry: E) => Entry): F => {
    const found = entriesOf(file).find((entry) => entry.id === id)
    if (!found || isRemovedRecord(found)) throw new Error(`Not saved: this ${one} is no longer in the list (someone removed it).`)
    return checked({ ...file, [spec.list]: entriesOf(file).map((entry) => entry === found ? change(found) : entry) })
  }
  // The file with the drafts added as records of `by`, each at the first status. ids: the new ids (tests); else random.
  // fields (REC-07, RCF-02): the setup of the kind — a required field must be filled, a hidden one is stored empty.
  function add(file: F, drafts: readonly RecordDraft[], by: string, at: string, ids: string[] = [], fields?: Fields): F {
    const who = nameOf(by)
    const setup = setupOf(file, fields)
    if (!drafts.length) throw new Error(`Not saved: there is no ${one} to save.`)
    if (entriesOf(file).length + drafts.length > maxRecords) throw new Error(full)
    const taken = new Set(entriesOf(file).map((entry) => entry.id))
    const added = drafts.map((draft, index) => {
      let id = ids[index] ?? newId()
      while (taken.has(id)) id = newId()
      taken.add(id)
      const clean = cleanDraft(withHidden(draft, setup), blockName(drafts.length, index), setup)
      return { id, ...clean, ...(withTool ? {} : { status: openStatus(setup, draft.status, 'open') }), by: who, at } as unknown as E
    })
    return checked({ ...file, [spec.list]: [...entriesOf(file), ...added] })
  }
  // REC-02: a change by anyone keeps who recorded it (by, at) and stores who changed it and when.
  const change = (file: F, id: string, draft: RecordDraft, by: string, at: string, fields?: Fields) => withEntry(file, id, (entry) => {
    const setup = setupOf(file, fields)
    const { values: _before, ...rest } = entry as E & { values?: EntryValues }
    const clean = cleanDraft(withHidden({ status: entry.status, ...draft, values: draft.values ?? Object.fromEntries(Object.entries(entry.values ?? {}).map(([key, value]) => [key, typedValue(value)])) }, setup, entry), `The ${one}`, setup)
    return { ...rest, ...clean, ...(withTool ? {} : { status: entry.status === 'closed' ? 'closed' : openStatus(setup, draft.status, entry.status) }), changedAt: at, changedBy: nameOf(by) } as unknown as E
  })
  const close = (file: F, id: string, by: string, at: string) => withEntry(file, id, (entry) => ({ ...entry, status: 'closed', closedAt: at, closedBy: nameOf(by) }))
  // Reopen keeps every field (RCF-01: the custom values too) and drops who closed it.
  const reopen = (file: F, id: string, by: string, at: string) => withEntry(file, id, (entry) => { const { closedAt: _at, closedBy: _by, ...rest } = entry; return { ...rest, status: 'open', changedAt: at, changedBy: nameOf(by) } as E })
  // A removed record keeps only its id, when and by whom.
  const remove = (file: F, id: string, by: string, at: string) => withEntry(file, id, (entry) => ({ id: entry.id, removedAt: at, removedBy: nameOf(by) }))
  // The commit message of a save; the name without [ ] < >, so it cannot pose as the "[by …]" suffix of a save.
  const cleanName = (name: string) => name.replace(/[[\]<>]/g, ' ').replace(/\s+/g, ' ').trim()
  const commitMessage = (kind: RecordSave, count: number, name: string) => `${spec.Many}: ${count} ${kind} by ${cleanName(name)}`

  // ---- the fields (RCF-05…RCF-08) ----
  // The file with a new field setup, by the holder of the kind's manage permission: what the setup no longer has is
  // removed from the entries (removed ones untouched), an Adaptive dropdown value renamed is renamed in the entries,
  // and what changed is reported, counted. Refused with the reason when the setup breaks a rule or a lock (RCF-05).
  function setFields(file: F, next: FieldSetup, by: string, at: string, fields?: RecordFields): { file: F; report: SetupReport } {
    const who = nameOf(by)
    const current = setupOf(file, fields)
    const problem = setupProblem(spec, current, next)
    if (problem) throw new Error(`Not saved: ${problem}`)
    const all = entriesOf(file)
    const { entries, report } = applySetup(all.filter((entry): entry is E => !isRemovedRecord(entry)), current, next, spec, withTool)
    const byId = new Map(entries.map((entry) => [entry.id, entry]))
    return { file: checked(fileOf(all.map((entry) => byId.get(entry.id) ?? entry), { ...setupForFile(next), changedAt: at, changedBy: who }, partsOf(file))), report }
  }
  // RCF-07: the commit message of a field setup save — what was removed, with how many entries lost a value.
  const fieldsMessage = (report: SetupReport, name: string) => {
    const removed = [...report.removedFields.map((field) => `field “${field.label}” (${field.count})`), ...report.removedValues.map((value) => `value “${value.value}” of “${value.field}” (${value.count})`)]
    return `${spec.Many}: fields changed${removed.length ? `, removed ${removed.join(', ')}` : ''} by ${cleanName(name)}`.slice(0, 400)
  }
  // RCF-08: the entries that miss a value in a required field.
  const gapsOf = (file: F, fields?: Fields) => requiredGaps(live(file), setupOf(file, fields))

  // ---- rights (REC-02, REC-05) ----
  // The recorder (their display name, letter case and outer spaces ignored) and the holders of the kind's manage
  // permission (risks.manage, improvements.manage, initiatives.manage): Change, Close / Reopen and Remove on every one —
  // the recorder on their own, a holder on everyone's. PI Review Meeting: conduct gives nothing here any more. A kind
  // with statuses of its own has no Close / Reopen.
  function rights(entry: { by: string }, viewer: { name: string; manage: boolean }) {
    const may = recordedBy(entry, viewer.name) || viewer.manage
    return { change: may, close: !statuses && may, remove: may }
  }

  // ---- the list everyone sees ----
  const isEnded = (entry: { status: string }) => entry.status === ended
  // Every record that is not removed: those not closed (not Stopped) first, newest first.
  const listed = (file: F): E[] => live(file).sort((x, y) => Number(isEnded(x)) - Number(isEnded(y)) || y.at.localeCompare(x.at) || x.id.localeCompare(y.id))
  // REC-12: the entries in the order shown by default — the order set by the managers, the entries not in it (recorded
  // since) after it, oldest first; without an order as listed (not closed first, newest first).
  const inOrder = (file: F): E[] => {
    const order = partsOf(file).order
    if (!order) return listed(file)
    const all = live(file), byId = new Map(all.map((entry) => [entry.id, entry]))
    const first = order.ids.flatMap((id) => byId.get(id) ?? [])
    const set = new Set(order.ids)
    return [...first, ...all.filter((entry) => !set.has(entry.id)).sort((x, y) => x.at.localeCompare(y.at) || x.id.localeCompare(y.id))]
  }
  const orderOf = (file: F) => partsOf(file).order ?? null
  const chartsOf = (file: F) => partsOf(file).insights ?? null
  // REC-11: the file with the order set by a holder of the manage permission (the ids of every entry, as shown).
  const setOrder = (file: F, ids: readonly string[], by: string, at: string): F => checked(fileOf(entriesOf(file), fileSetup(file), { ...partsOf(file), order: { ids: [...ids], changedAt: at, changedBy: nameOf(by) } }))
  // REC-13: the file with the charts and tables of the Insights tab, normalised as the On-Demand reader keeps them;
  // refused with the reason when they pass the limit or hold an e-mail address or what looks like a secret.
  function setCharts(file: F, view: { charts: Insight[]; colors?: ColorPins; filters?: InsightFilterSetup }, by: string, at: string): F {
    const who = nameOf(by)
    if (view.charts.length > maxRecordCharts) throw new Error(`Not saved: the Insights may hold up to ${maxRecordCharts} charts and tables.`)
    const charts = parseInsights(view.charts.map(insightOut)), colors = parseColors(view.colors), filters = parseInsightFilterSetup(view.filters)
    const problem = chartsProblem({ charts: charts.map(insightOut), colors, filters })
    if (problem) throw new Error(`Not saved: ${problem.replace(/^its Insights/, 'the Insights')}.`)
    return checked(fileOf(entriesOf(file), fileSetup(file), { ...partsOf(file), insights: { charts, ...(colors ? { colors } : {}), ...(filters ? { filters } : {}), changedAt: at, changedBy: who } }))
  }
  // ---- Create Feature (RFE-02…RFE-07) ----
  const featureOnly = () => { if (!spec.createFeature) throw new Error(`Not saved: ${many} have no Create Feature.`) }
  const featureEpicOf = (file: F | null | undefined) => partsOf(file).featureEpic ?? null
  // RFE-02: the file with the Epic for created Features set (an Epic ID) or cleared (null), by a holder of the manage permission.
  function setFeatureEpic(file: F, epicId: number | null, by: string, at: string): F {
    featureOnly()
    const who = nameOf(by)
    if (epicId !== null && !isWorkItemId(epicId)) throw new Error('Not saved: choose an Epic.')
    const { featureEpic: _before, ...rest } = partsOf(file)
    return checked(fileOf(entriesOf(file), fileSetup(file), epicId === null ? rest : { ...rest, featureEpic: { id: epicId, changedAt: at, changedBy: who } }))
  }
  // RFE-05: the entry with the Feature created from it (its ID, when, by whom). The same Feature again changes nothing; an
  // entry that already names another Feature is refused, so one entry never has two.
  const linkFeature = (file: F, id: string, featureId: number, by: string, at: string): F => {
    featureOnly()
    if (!isWorkItemId(featureId)) throw new Error('Not saved: the Feature has no usable ID.')
    const who = nameOf(by)
    const found = live(file).find((entry) => entry.id === id)
    if (found?.feature?.id === featureId) return file
    if (found?.feature) throw new Error(`Not saved: this ${one} already has Feature #${found.feature.id}.`)
    return withEntry(file, id, (entry) => ({ ...entry, feature: { id: featureId, at, by: who } }))
  }
  // RFE-07: the entry ended once its Feature is Closed or Done — Close (with who and when), or for a kind with statuses
  // of its own the status that ends it (Stopped), with who changed it and when.
  const endFromFeature = (file: F, id: string, by: string, at: string): F => statuses ? withEntry(file, id, (entry) => ({ ...entry, status: ended, changedAt: at, changedBy: nameOf(by) })) : close(file, id, by, at)
  const openCount = (file: F) => live(file).filter((entry) => !isEnded(entry)).length
  // The label of a status in the setup in force (RCF-05: a renamed status keeps its key and its meaning).
  const statusLabel = (status: string, file?: F | null, fields?: Fields) => valueLabel(fieldOf(setupOf(file, fields), 'status'), status) || statuses?.find(([value]) => value === status)?.[1] || (status === 'closed' ? 'Closed' : 'Open')
  // REC-01, REC-03: the count of the page's panel — {all} counts every record that is not removed, wherever it is shown.
  const countText = (shown: number, file: F) => `${shown} of ${live(file).length} ${many} · ${openCount(file)} ${statuses ? `not ${statusLabel(ended, file).toLowerCase()}` : 'open'}`

  // ---- suggestions (RSK-03, AII-03, RCF-03) ----
  // The titles of the records that are not removed: 50 at most.
  const titleSuggestions = (file: F, limit = maxRecordSuggestions): RecordSuggestion[] => folded(live(file), (entry) => entry.title).slice(0, limit)
  // AII-03, RCF-03: an adaptive field's values — those recorded, then its defined values no record uses yet (count 0), 50
  // at most. null: the file was not read (the defined values only). The Tool's defined values are its starters.
  function adaptiveOf(file: F | null, key: string, fields?: Fields, limit = maxRecordSuggestions): RecordSuggestion[] {
    const field = fieldOf(setupOf(file, fields), key)
    return adaptiveSuggestions(file ? live(file) : [], (entry: E) => typeValue(entryValue(entry, key)), field?.values ?? [], limit)
  }
  const toolSuggestions = (file: F | null, limit = maxRecordSuggestions): RecordSuggestion[] => adaptiveOf(file, 'tool', undefined, limit)
  const suggestionHint = (count: number) => `${count} ${spec.short[count === 1 ? 0 : 1]}`

  // ---- when nothing can be saved (RSK-07) ----
  // Why Save to Git (and Change, Close, Reopen, Remove) is disabled, as visible text ('' = a record can be saved).
  function blocked(env: RecordEnv): string {
    if (env.viewingAs) return `Viewing as someone else: read only — no ${one} is recorded or changed. Exit View as to record your own.`
    if (env.isSample) return `Synthetic sample data is loaded: ${many} are not saved to Git.`
    if (!env.connected) return `Connect Git storage (My settings → Servers and PATs) to record ${many}: they are kept in Git storage for everyone.`
    if (env.readOnly) return `View only: your Git token can read but not save, so ${many} cannot be recorded with it.`
    if (env.fileError) return `The ${many} file in Git storage cannot be used (${env.fileError}): nothing is saved over it. Ask a Tool Owner to repair ${spec.file}.`
    if (!env.loaded) return `Reading the ${many} from Git storage…`
    if (!isRecordName(line(env.name))) return `Your name is not known yet: set your work email (My settings) and fetch the Time Writing data, so the app knows the name Azure DevOps has for you. ${A} is always stored with who recorded it, and an e-mail address is never used in its place.`
    return ''
  }
  // Why the list cannot be shown ('' = it can).
  function listNote(env: Pick<RecordEnv, 'isSample' | 'connected' | 'loaded' | 'fileError'>): string {
    if (env.isSample) return `Synthetic sample data is loaded: the ${many} in Git storage are not read.`
    if (!env.connected) return `The ${many} are kept in Git storage, which is not connected (My settings → Servers and PATs).`
    if (env.fileError) return `The ${many} file in Git storage cannot be used (${env.fileError}).`
    return env.loaded ? '' : `Reading the ${many} from Git storage…`
  }
  return { featureEpicOf, setFeatureEpic, linkFeature, endFromFeature, inOrder, orderOf, chartsOf, setOrder, setCharts, spec, withTool, empty, live, newId, parse, serialize, mergeText, setupOf, fileSetup, emptyDraft, draftHasText, draftsProblem, featuresMissing, withHidden, countText, add, change, close, reopen, remove, commitMessage, setFields, fieldsMessage, gapsOf, rights, isEnded, listed, openCount, statusLabel, titleSuggestions, toolSuggestions, adaptiveOf, suggestionHint, blocked, listNote, startStatus: (file: F | null, fields?: Fields) => first(setupOf(file, fields)) }
}
const typeValue = (value: unknown) => value === undefined || value === null ? undefined : String(value)
// A kind with its own types erased: what the shared hook and pop-up work with, whatever the kind.
export type AnyRecords = ReturnType<typeof build<RecordItem, object>>
export function defineRecords<E extends RecordItem, F extends object>(spec: RecordSpec) {
  const kind = build<E, F>(spec)
  return { ...kind, any: kind as unknown as AnyRecords }
}
