import type { AzureConnectionProfileSummary } from './azureCredentials.ts'
import type { ModelFolderFilter } from './releaseSettings.ts'

// The release streams the team works with, in this order. DP, CP, IOCC, Content and Tool Validations come from an
// Azure DevOps connection with a query (connection named like the stream); S&S IT and ECP from a Windchill export. Release Details and Pulse Check show exactly these. Each stream reads its releases
// with its own rule (see releasePath): DP — release name from the Area Path, number from the Iteration Path; IOCC —
// grouped by the Area Path segment after "IOCC", release name from the document Title; Tool Validations — one entry
// per tool (the tool's Area Path folder, else the Title before its version or document word), whatever the number of
// its documents; CP — Release containers of the release-folder tree query, Supported / Completed from QA/QE signatures
// (cpReporting); the others keep the general path rule. DP and IOCC releases are matched to QMS-0025 Features by a
// fuzzy match with a percentage.
// title (QV-52): every document is a release named by its Title (Content); no name and number from the paths.
export type ReleaseRule = 'path' | 'dp' | 'iocc' | 'tool' | 'cp' | 'title'
// aliases: earlier names of the stream; an export or connection named after one still belongs to it (QRE → ECP).
// custom (STR-01): a stream a Tool Owner added in the shared setup (custom-streams.json), not built in; epics: the
// QMS-0025 Epics its releases are matched in (STR-04; [] or none = the whole board).
// label (CMR-01): the name the app shows, where it differs from the stored key `name` — every saved setting, Git file and
// stored value stays keyed by `name` (CMR-02: "Content"), so earlier app versions reading the same setup still find it.
// STR-11: DP, CP and IOCC are shown as Digital Platform, Clinical Platform and Interoperability by their label; the key
// `name` stays what is stored and compared (STR-12). labelClaims (CMR-02, STR-13): only a label with it is also a name
// a connection, view or export may carry to belong to the stream ("Content / Model Releases [Approved]") and a name a
// custom stream can never have; the three labels of STR-11 claim nothing — membership stays by key and earlier names.
// STR-15: S&S IT is shown as Service Platform the same way (its label claims nothing; "S&S IT" stays the key and the
// name its Windchill export is matched by).
// models (CMR-03…CMR-07): the stream also counts the model releases of the S&S IT Windchill export (Content / Model
// Releases), by the folder filter of the shared settings.
// copyOf (STR-21): an added stream duplicated from this stream (its key); shown only.
export interface StreamDef { name: string; source: 'azure' | 'windchill'; rule: ReleaseRule; fuzzy: boolean; project?: boolean; aliases?: string[]; custom?: boolean; epics?: number[]; label?: string; labelClaims?: boolean; models?: boolean; copyOf?: string }
export const defaultStreams: StreamDef[] = [
  { name: 'DP', label: 'Digital Platform', source: 'azure', rule: 'dp', fuzzy: true },
  { name: 'CP', label: 'Clinical Platform', source: 'azure', rule: 'cp', fuzzy: true },
  { name: 'IOCC', label: 'Interoperability', source: 'azure', rule: 'iocc', fuzzy: true },
  // CMR-01, CMR-02: shown as "Content / Model Releases"; "Content" stays the stored key and its earlier name.
  { name: 'Content', label: 'Content / Model Releases', labelClaims: true, source: 'azure', rule: 'title', fuzzy: false, models: true },
  { name: 'Tool Validations', source: 'azure', rule: 'tool', fuzzy: false },
  { name: 'S&S IT', label: 'Service Platform', source: 'windchill', rule: 'path', fuzzy: false },
  // ECP: projects "<number> <name>" from the Location's second folder (CON-83). STR-19: shown as IEN (Capabilities);
  // "ECP" stays the key and the name its Windchill exports are matched by (the label claims nothing, as STR-15).
  { name: 'ECP', label: 'IEN (Capabilities)', source: 'windchill', rule: 'path', fuzzy: false, project: true, aliases: ['QRE'] },
]
export const defaultMatchThreshold = 80
// STR-22: a stream that reads and counts as Digital Platform does — DP itself, or a duplicate of it (Duplicate stream…):
// its own Release query, counted by its milestone dates (DDT Date Completed, a milestone Done Supported, QV-24…QV-26,
// QV-53…QV-56), its own Epics and settings. Any other added stream "Like DP" keeps the path rule (STR-03).
export const readsLikeDp = (stream: Pick<StreamDef, 'rule' | 'custom' | 'copyOf'> | undefined) => stream?.rule === 'dp' && (!stream.custom || stream.copyOf === defaultStreams.find((entry) => entry.rule === 'dp')?.name)

// STR-02: the streams of the app — the built-in ones above, then the custom ones from the shared setup in Git
// (custom-streams.json, read by useCustomStreams), in the order they were added. Everything that lists or looks up
// streams goes through allStreams(), so a custom stream gets its menu entry, Release page, Pulse Check line, counts and
// mapping row without a code change. The custom list is kept here (one per app) so that plain functions see it too;
// streamsVersion() changes with it, for caches and React (subscribeStreams).
let customList: StreamDef[] = []
let version = 0
const listeners = new Set<() => void>()
export const customStreams = () => customList
export const allStreams = (custom: StreamDef[] = customList): StreamDef[] => custom.length ? [...defaultStreams, ...custom] : defaultStreams
export const streamsVersion = () => version
export function subscribeStreams(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } }
export function setCustomStreams(list: StreamDef[]) {
  if (JSON.stringify(list) === JSON.stringify(customList)) return
  customList = list.map((stream) => ({ ...stream, custom: true }))
  version += 1
  for (const listener of [...listeners]) listener()
}

const key = (text: string | undefined) => (text ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '')
const tokens = (text: string | undefined) => (text ?? '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
export const sameStream = (a: string | undefined, b: string | undefined) => Boolean(key(a)) && key(a) === key(b)
// A connection or export belongs to a stream when its name is the stream's name, or starts with it as whole words —
// e.g. "DP [Completed Releases]", "DP_Completed" or "S&S IT export" — ignoring case and punctuation.
export function namesStream(name: string | undefined, stream: string) {
  if (sameStream(name, stream)) return true
  const words = tokens(name), wanted = tokens(stream)
  return wanted.length > 0 && words.length > wanted.length && wanted.every((word, index) => words[index] === word)
}
// STR-03: the Area Path names a custom stream "Like IOCC" groups after (its own name and earlier names); built-in
// streams keep their own rule (IOCC: the "IOCC" segment).
// The same list for the same stream, so that tables keyed on it are not worked out again on every render.
const areas = new WeakMap<StreamDef, string[]>()
export function streamArea(stream: StreamDef | undefined) {
  if (!stream?.custom || stream.rule !== 'iocc') return undefined
  let area = areas.get(stream)
  if (!area) { area = [stream.name, ...(stream.aliases ?? [])]; areas.set(stream, area) }
  return area
}
export const streamNamed = (name: string | undefined) => allStreams().find((stream) => sameStream(stream.name, name)) ?? allStreams().find((stream) => stream.labelClaims && sameStream(stream.label, name))
// STR-06: a setting kept by a stream's name (naming patterns, Monthly pack lines, the streams of a PI meeting) follows the
// stream after a rename: its present name, found by the name or an earlier one; any other text as it is.
export const currentStreamName = (name: string) => (allStreams().find((stream) => sameStream(stream.name, name)) ?? allStreams().find((stream) => (stream.aliases ?? []).some((alias) => sameStream(alias, name))))?.name ?? name
// CMR-01: the name shown for a stream (its label, else its name); any other text is returned as it is.
export const streamLabel = (name: string) => { const stream = allStreams().find((entry) => sameStream(entry.name, name)); return stream?.label ?? name }
export const labelOf = (stream: Pick<StreamDef, 'name' | 'label'>) => stream.label ?? stream.name
// CMR-01: a connection's view name as the page title shows it — a view named after a stream with a label shows the label
// in place of the stored name ("Content [Completed Releases]" → "Content / Model Releases [Completed Releases]").
// STR-15: the same for a Windchill export (source 'windchill'): "S&S IT" → "Service Platform", "S&S IT export" →
// "Service Platform export"; the export's stored name is unchanged.
export function labelForView(name: string, source: StreamDef['source'] = 'azure') {
  const stream = streamNamedBy([name], source)
  if (!stream?.label || (stream.labelClaims && namesStream(name, stream.label))) return name
  if (sameStream(name, stream.name)) return stream.label
  return name.trim().toLowerCase().startsWith(stream.name.toLowerCase()) ? `${stream.label}${name.trim().slice(stream.name.length)}` : name
}
// CMR-03…CMR-07: the stream with the Windchill model releases (Content / Model Releases).
export const modelStream = () => defaultStreams.find((stream) => stream.models)!
// The stream a name (a connection's view name or name, an export's name) belongs to: the stream whose name — or an
// earlier name (alias) — it is or starts with as whole words; where several fit, the longest name wins, so a custom
// stream "DP Labels" keeps its connection "DP Labels" from DP (STR-02). STR-13: a label counts only with labelClaims
// (Content / Model Releases) — a view named "Digital Platform …" is not DP's.
export function streamNamedBy(names: (string | undefined)[], source?: StreamDef['source'], streams: StreamDef[] = allStreams()): StreamDef | undefined {
  let best: StreamDef | undefined, bestLength = 0
  for (const stream of streams) {
    if (source && stream.source !== source) continue
    for (const known of [stream.name, ...(stream.label && stream.labelClaims ? [stream.label] : []), ...(stream.aliases ?? [])]) {
      const length = tokens(known).length
      if (length > bestLength && names.some((name) => namesStream(name, known))) { best = stream; bestLength = length }
    }
  }
  return best
}

// The connection of an Azure stream: a non-Time-Writing connection whose view name (or name) is the stream's name.
// CP's is its release-folder tree: the CP connection with a tree / links query (FROM WorkItemLinks), else the first one.
// Tool Validations' is its Tools query (TVL-19): never the Signed documents query.
export function profileForStream<P extends AzureConnectionProfileSummary>(stream: StreamDef, profiles: P[]): P | undefined {
  if (stream.rule === 'tool' && !stream.custom) return toolQueries(stream, profiles).tools
  const all = sharedFirst(profilesForStream(stream, profiles))
  return stream.rule === 'cp' ? all.find((profile) => /\bFROM\s+WorkItemLinks\b/i.test(profile.query ?? '')) ?? all[0] : all[0]
}
// The shared setup's connection (from Git) comes before one set up only here, so the admin's mapping is used.
const sharedFirst = <P extends Pick<AzureConnectionProfileSummary, 'shared'>>(found: P[]) => [...found.filter((profile) => profile.shared), ...found.filter((profile) => !profile.shared)]

// TVL-19: Tool Validations reads two queries, two connections of its stream: the **Tools** query (one row per tool:
// the master list and Completed) and the **Signed documents** query (one row per document, its Parent the tool's work
// item ID, with approver slots: Supported). Which connection is the Signed documents query:
// 1. the one the Tool Owner chose in Stream mapping → Tool Validations queries (releaseSourceSettings.toolValidations.
//    documentsQuery: the connection's view name or name; "@none" = no Signed documents query, one query);
// 2. else, automatically, a connection whose view name (or name) carries "documents", "docs", "signed" or "signatures"
//    after the stream's name — "Tool Validations Signed documents", as Stream mapping's Add query names it;
// 3. else a connection whose query selects [System.Parent] and an ApproverName<n> column.
// The Tools query is the first other connection. With one connection (or none found) the stream counts from one query
// (QV-64). The choice is set by the app (setToolDocumentsQuery, from the shared settings) for the plain
// functions that look streams up; tests pass it.
export const noToolDocumentsQuery = '@none'
let toolDocumentsSetting: string | undefined
// Changes the version (caches) but tells no listener: it is called while the app renders, before its pages read it.
export function setToolDocumentsQuery(name: string | undefined) {
  const next = name?.trim() || undefined
  if (next === toolDocumentsSetting) return
  toolDocumentsSetting = next
  version += 1
}
// CMR-03, CMR-11: the folder filter of Content / Model Releases from the shared settings, set by the app (as the
// Tool Validations documents query above) so that the plain functions reading S&S IT's export leave its rows out.
let modelFilterSetting: ModelFolderFilter | undefined
export const modelReleaseFilter = () => modelFilterSetting
export function setModelReleaseFilter(filter: ModelFolderFilter | undefined) {
  const next = filter?.folders.length ? filter : undefined
  if (JSON.stringify(next ?? null) === JSON.stringify(modelFilterSetting ?? null)) return
  modelFilterSetting = next
  version += 1
}
const documentWords = new Set(['document', 'documents', 'docs', 'doc', 'signed', 'signature', 'signatures'])
export type ToolQueryHow = 'single' | 'setting' | 'name' | 'columns' | 'none' | 'off'
export const toolQueryHowLabel: Record<ToolQueryHow, string> = {
  single: 'one query: the stream counts as before',
  setting: 'chosen in Stream mapping → Tool Validations queries',
  name: 'found by its name (documents, signed)',
  columns: 'found by its columns (Parent and approver slots)',
  none: 'no Validation Documents query found: one query, counted as before',
  off: 'set to none: one query, counted as before',
}
const documentsByName = (stream: Pick<StreamDef, 'name'>, names: (string | undefined)[]) => { const own = new Set(tokens(stream.name)); return names.some((name) => tokens(name).some((word) => !own.has(word) && documentWords.has(word))) }
const documentsByColumns = (query: string | undefined) => /\bSystem\.Parent\b/i.test(query ?? '') && /approver\s*_?name\s*_?\d+/i.test(query ?? '')
// TVL-33: the roles of the two queries as the UI names them — the Tools query is the **Tool List**, the Signed documents
// query the **Validation Documents** (the internal keys stay tools / documents).
export type ToolQueryRole = 'tools' | 'documents'
export const toolRoleLabel: Record<ToolQueryRole, string> = { tools: 'Tool List', documents: 'Validation Documents' }
// TVL-33: the category Add query pre-selects for a new Tool Validations connection — the automatic identification of
// toolQueries (a name with documents / signed …, else a query selecting [System.Parent] and an ApproverName column);
// the person confirms or changes it before saving.
export function toolCategoryGuess(stream: Pick<StreamDef, 'name'>, input: { name?: string; viewName?: string; query?: string }): { role: ToolQueryRole; how: 'name' | 'columns' | 'default' } {
  if (documentsByName(stream, [input.viewName, input.name])) return { role: 'documents', how: 'name' }
  if (documentsByColumns(input.query)) return { role: 'documents', how: 'columns' }
  return { role: 'tools', how: 'default' }
}
// TVL-33: the Validation Documents setting (releaseSourceSettings.toolValidations.documentsQuery) after a connection of
// the stream was added with its category confirmed. Validation Documents: that connection, by its view name. Tool List:
// unchanged, unless the automatic identification could take it for the Validation Documents query (its name or columns
// say documents, now or once a second connection is added) — then the other one it would find, else none ("@none": one
// query), so that a Tool List query never becomes the Validation Documents query.
export function toolDocumentsSettingFor<P extends AzureConnectionProfileSummary>(stream: StreamDef, profiles: P[], setting: string | undefined, addedId: string, role: ToolQueryRole): string | undefined {
  const added = profiles.find((profile) => profile.id === addedId)
  if (!added) return setting
  if (role === 'documents') return added.viewName?.trim() || added.reason
  // Unchanged when the setting names another connection, or when Automatic would never take this one for documents.
  const chosen = setting && setting !== noToolDocumentsQuery ? profiles.find((profile) => profile.id !== addedId && [profile.viewName, profile.reason].some((name) => sameStream(name, setting))) : undefined
  if (chosen || toolCategoryGuess(stream, { name: added.reason, viewName: added.viewName, query: added.query }).role === 'tools') return setting
  const others = profilesForStream(stream, profiles).filter((profile) => profile.id !== addedId)
  const other = others.find((profile) => documentsByName(stream, [profile.viewName, profile.reason])) ?? others.find((profile) => documentsByColumns(profile.query))
  return other ? other.viewName?.trim() || other.reason : noToolDocumentsQuery
}
export function toolQueries<P extends AzureConnectionProfileSummary>(stream: StreamDef, profiles: P[], setting: string | undefined = toolDocumentsSetting): { tools?: P; documents?: P; how: ToolQueryHow; all: P[] } {
  const all = sharedFirst(profilesForStream(stream, profiles))
  if (all.length < 2) return { tools: all[0], how: 'single', all }
  if (setting === noToolDocumentsQuery) return { tools: all[0], how: 'off', all }
  const names = (profile: P) => [profile.viewName, profile.reason]
  const chosen = setting ? all.find((profile) => names(profile).some((name) => sameStream(name, setting))) : undefined
  const byName = chosen ? undefined : all.find((profile) => documentsByName(stream, names(profile)))
  const byColumns = chosen || byName ? undefined : all.find((profile) => documentsByColumns(profile.query))
  const documents = chosen ?? byName ?? byColumns
  if (!documents) return { tools: all[0], how: 'none', all }
  return { tools: all.find((profile) => profile !== documents), documents, how: chosen ? 'setting' : byName ? 'name' : 'columns', all }
}
// Every connection of an Azure stream, in the connections' order; CP's others (e.g. "CP Releases") can enrich the
// release names (cpReporting).
export function profilesForStream<P extends AzureConnectionProfileSummary>(stream: StreamDef, profiles: P[]): P[] {
  if (stream.source !== 'azure') return []
  return profiles.filter((profile) => streamOfProfile(profile)?.name === stream.name)
}
// The stream a connection belongs to, if any.
export const streamOfProfile = (profile: Pick<AzureConnectionProfileSummary, 'viewName' | 'reason' | 'role' | 'mine'>) => profile.role === 'time-tracking' || profile.mine ? undefined : streamNamedBy([profile.viewName, profile.reason], 'azure')

// STR-24: the retired data sets Pedestal and DHFI (NAV-25) are gone: a connection named after one is an ordinary
// connection (an Other view); Digital Platform counts from its own Release query (QV-22, QV-24…QV-26).

// How a Windchill export is read (CON-83, CON-87): an export set up with the ECP logic (or, without a setup, one named
// ECP / QRE) by project at its project folder (2nd by default); the others by release (S&S IT's rules).
type SetupView = { name: string; exportFile?: string; logic?: 'standard' | 'ecp'; projectLevel?: number }
// STR-03: a custom stream "Like ECP" reads its exports by project too, like ECP.
export const isEcpExport = (view: SetupView) => view.logic === 'ecp' || (view.logic === undefined && Boolean(streamNamedBy([view.name], 'windchill')?.project))
// CMR-04, CMR-11: S&S IT's export (the built-in Windchill stream read by release) is the one Content / Model Releases
// reads; its rows counted there are left out of S&S IT (excludeModels) while a folder filter is set.
export const sitStream = () => defaultStreams.find((stream) => stream.source === 'windchill' && !stream.project)!
export const isSitExport = (view: SetupView) => !isEcpExport(view) && streamNamedBy([view.name], 'windchill')?.name === sitStream().name
export const windchillOptionsForView = (view: SetupView): { project?: boolean; projectLevel?: number; excludeModels?: ModelFolderFilter } => isEcpExport(view) ? { project: true, projectLevel: view.projectLevel ?? 2 } : modelFilterSetting && isSitExport(view) ? { excludeModels: modelFilterSetting } : {}
// The S&S IT export among the Windchill data (the export the S&S IT stream reads, never an ECP one): an imported file
// (query "file:<name>") first, else one fetched from Windchill; the one named exactly after the stream first.
export function sitExportSource<T extends { viewId: string; name: string; query?: string }>(sources: readonly T[] | undefined): T | undefined {
  const own = (sources ?? []).filter((source) => isSitExport({ name: source.name }))
  const rank = (source: T) => ((source.query ?? '').startsWith('file:') ? 0 : 2) + (namesStream(source.name, sitStream().name) ? 0 : 1)
  return [...own].sort((a, b) => rank(a) - rank(b))[0]
}
// CMR-18: Content / Model Releases reads S&S IT's export as the S&S IT page does — the export of S&S IT's menu entry
// (windchillStreamExports over the Windchill views set up in this browser, set by the app on each render like the
// folder filter above), its columns (the imported columns, else the view's) and the Location column chosen on that page
// ("Location column", kept for the session as there). Without the views (a plain function, a test) the export is found
// by its name (sitExportSource).
type ExportView = SetupView & { id: string; columns: string[]; exportFile?: string }
let setupViews: ExportView[] = []
let setupViewsKey = '[]'
export function setWindchillSetupViews(views: ExportView[]) {
  const next = JSON.stringify(views.map((view) => [view.id, view.name, view.exportFile ?? '', view.logic ?? '', view.columns]))
  if (next === setupViewsKey) return
  setupViews = views; setupViewsKey = next
  version += 1
}
const locationChoices = new Map<string, string>()
export const windchillLocationChoice = (viewId: string | undefined) => (viewId && locationChoices.get(viewId)) || ''
export function setWindchillLocationChoice(viewId: string, column: string) {
  if ((locationChoices.get(viewId) ?? '') === column) return
  if (column) locationChoices.set(viewId, column); else locationChoices.delete(viewId)
  version += 1
  for (const listener of [...listeners]) listener()
}
export function sitExportRead<T extends { viewId: string; name: string; query?: string; columns: string[] }>(sources: readonly T[] | undefined, views: readonly ExportView[] = setupViews): { source: T; columns: string[]; locationColumn?: string } | undefined {
  const view = windchillStreamExports([...views]).find((entry) => entry.stream === sitStream())?.view
  const source = view ? (sources ?? []).find((entry) => entry.viewId === view.id) : sitExportSource(sources)
  if (!source) return undefined
  const columns = source.columns.length ? source.columns : view?.columns ?? []
  const chosen = windchillLocationChoice(source.viewId)
  return { source, columns, ...(chosen && columns.includes(chosen) ? { locationColumn: chosen } : {}) }
}
// STR-43: a further source of a stream (releaseSourceSettings.streamSources) — a Windchill export by its name, read as
// its own setup reads it (its columns, its logic: by release or by project, S&S IT without its model rows while the
// folder filter is set, windchillOptionsForView), from the Windchill views set up in this browser, else from the
// imported data by its name (a plain function, a test); an imported file first. undefined while it is not imported.
// fileOnly (STR-45): only data imported from a file (a manual upload, query "file:<file name>").
export function windchillExportNamed<T extends { viewId: string; name: string; query?: string; columns: string[] }>(name: string, sources: readonly T[] | undefined, views: readonly ExportView[] = setupViews, fileOnly = false): { source: T; columns: string[]; options: ReturnType<typeof windchillOptionsForView>; view?: ExportView } | undefined {
  const view = views.find((entry) => entry.exportFile && sameStream(entry.name, name))
  const own = (sources ?? []).filter((entry) => (view ? entry.viewId === view.id : sameStream(entry.name, name)) && (!fileOnly || (entry.query ?? '').startsWith('file:')))
  const source = [...own].sort((a, b) => ((a.query ?? '').startsWith('file:') ? 0 : 1) - ((b.query ?? '').startsWith('file:') ? 0 : 1))[0]
  if (!source) return undefined
  return { source, columns: source.columns.length ? source.columns : view?.columns ?? [], options: windchillOptionsForView(view ?? { name: source.name }), ...(view ? { view } : {}) }
}
// STR-45: what a Windchill data set is, for the Source type of a counted row — a file uploaded by hand (Import Windchill
// export, query "file:<file name>") or data fetched from Windchill.
export const windchillKindOf = (source: { query?: string } | undefined): 'Windchill' | 'Manual upload' => (source?.query ?? '').startsWith('file:') ? 'Manual upload' : 'Windchill'
// STR-43: a further source of a stream — an Azure DevOps connection by its view name or name (letter case and
// punctuation ignored), never the Time Writing connection or one of a person's own views; the shared one first.
export const profileNamed = <P extends AzureConnectionProfileSummary>(name: string, profiles: readonly P[]): P | undefined => sharedFirst(profiles.filter((profile) => profile.role !== 'time-tracking' && !profile.mine && [profile.viewName, profile.reason].some((entry) => sameStream(entry, name))))[0]

// The Windchill exports of the streams, each on its own (CON-87): S&S IT's one export, then every ECP export under its
// own name ("ECP - Type 1", "ECP - Type 2"), or one empty ECP entry while there is none; then the custom Windchill
// streams the same way (STR-03): a stream "Like S&S IT" has its one export, a stream "Like ECP" every export named after
// it. stream is the stream ("ECP"), name the label of the entry. An export named after a custom stream is that
// stream's, even when it is read with the ECP logic.
export function windchillStreamExports<T extends SetupView & { id: string }>(views: T[]): { stream: StreamDef; name: string; view?: T }[] {
  const streams = allStreams().filter((stream) => stream.source === 'windchill')
  const ownerOf = (view: T) => streamNamedBy([view.name], 'windchill', streams)
  const ecpBuiltIn = defaultStreams.find((stream) => stream.source === 'windchill' && stream.project)
  return streams.flatMap((stream) => {
    // ECP (built in): every export read with the ECP logic that no custom stream names.
    const mine = stream === ecpBuiltIn ? views.filter((entry) => entry.exportFile && isEcpExport(entry) && !ownerOf(entry)?.custom)
      : views.filter((entry) => entry.exportFile && ownerOf(entry) === stream && (stream.custom || !isEcpExport(entry)))
    if (!stream.project) { const view = mine.find((entry) => namesStream(entry.name, stream.name)) ?? mine[0]; return [{ stream, name: stream.name, view }] }
    return mine.length ? mine.map((view) => ({ stream, name: view.name, view })) : [{ stream, name: stream.name }]
  })
}

// NAV-52: Release Details in the menu is one list — every stream's entry (the Azure DevOps streams and the Windchill
// exports, built-in and custom; a stream not set up yet with its ＋) sorted A–Z by its label, ignoring case — followed by
// the "＋ <stream> export" entries of the streams read by project (another ECP export, CON-87). BRITE stays above it and
// "Import Windchill export" below it (App). Pure, so the order is tested (tests/streams.test.mjs).
export type ReleaseMenuEntry<T> = { kind: 'azure'; stream: StreamDef; label: string } | { kind: 'windchill'; stream: StreamDef; label: string; view?: T } | { kind: 'add-export'; stream: StreamDef; label: string }
export const byLabel = (a: string, b: string) => a.localeCompare(b, 'en', { sensitivity: 'base' }) || a.localeCompare(b, 'en')
export function releaseMenuEntries<T extends SetupView & { id: string }>(views: T[]): ReleaseMenuEntry<T>[] {
  const azure: ReleaseMenuEntry<T>[] = allStreams().filter((stream) => stream.source === 'azure').map((stream) => ({ kind: 'azure', stream, label: labelOf(stream) }))
  const exports = windchillStreamExports(views)
  // STR-15: a stream's one export is listed under the stream's label (S&S IT → Service Platform); an ECP export by its name.
  // STR-19: an export of a stream read by project shows the stream's label in place of its key ("ECP - Type 1" →
  // "IEN (Capabilities) - Type 1"); one not imported yet is the stream's label.
  const windchill: ReleaseMenuEntry<T>[] = exports.map(({ stream, name, view }) => ({ kind: 'windchill', stream, label: stream.project ? view ? labelForView(name, 'windchill') : labelOf(stream) : labelOf(stream), view }))
  // After the last export of a stream read by project, one entry adds another (only once it has an export).
  const adds: ReleaseMenuEntry<T>[] = exports.filter(({ stream, view }, index) => view && stream.project && exports[index + 1]?.stream !== stream).map(({ stream }) => ({ kind: 'add-export', stream, label: `${labelOf(stream)} export` }))
  return [...[...azure, ...windchill].sort((a, b) => byLabel(a.label, b.label)), ...adds]
}
