import type { AzureConnectionProfileSummary } from './azureCredentials.ts'
import { allStreams, labelOf, noToolDocumentsQuery, profileForStream, profilesForStream, sameStream, toolQueries, toolRoleLabel, type StreamDef } from './streams.ts'

// CON-153…CON-155: the role of every connection of an Azure DevOps stream, worked out with the rules the app reads the
// streams with (profilesForStream, profileForStream, toolQueries) — one function for Stream mapping's rows, the question
// the connection editor asks before a save takes a connection out of its stream or changes a role, and the consequence
// named when a stream's connection is removed for everyone. Pure: no storage, no React (tests/stream-roles.test.mjs).
// Kept out of streams.ts so that the first script does not carry it (NFR-08).
type Profile = AzureConnectionProfileSummary
// tools / documents / unused: Tool Validations (TVL-19, as Tool Validations queries names them); tree / names: CP (the
// release-folder tree the stream reads; the other CP connection its release names are read from, QV-44); query: the
// connection any other stream reads; other: a further connection of a stream, not read by it.
export type StreamRoleKey = 'tools' | 'documents' | 'unused' | 'tree' | 'names' | 'query' | 'other'
export const streamRoleLabel: Record<StreamRoleKey, string> = { tools: toolRoleLabel.tools, documents: toolRoleLabel.documents, unused: 'Not used', tree: 'Release tree', names: 'Names', query: 'Stream query', other: 'Other — not used by the stream' }
// What a role that is not the stream's query is used for (the Rule cell of its Stream mapping row).
export const streamRoleUse: Partial<Record<StreamRoleKey, string>> = {
  documents: 'Tool Validations Validation Documents (the Signed documents query): one row per document, Parent = the tool’s work item ID, with the approver slots; Supported = a tool with a document signed by a Quality role in the month (as CP)',
  unused: 'Not read: the stream has its Tool List and its Validation Documents query (Tool Validations queries below)',
  names: 'Release names: read from this connection’s rows (the one that carries Content, else a Release field)',
  other: 'Not read by the stream: it reads the connection above',
}
const reads = (role: StreamRoleKey) => role !== 'unused' && role !== 'other'
export interface StreamRole<P extends Profile = Profile> { stream: StreamDef; profile: P; role: StreamRoleKey }
// setting: the Validation Documents query setting (default: the one the app reads with); cpNames: the id of the CP
// connection the release names are read from now (known only once its data is fetched — cpReportFor).
export interface RoleOptions { setting?: string; cpNames?: string; streams?: StreamDef[] }
export function streamRoles<P extends Profile>(profiles: P[], options: RoleOptions = {}): StreamRole<P>[] {
  return (options.streams ?? allStreams()).filter((stream) => stream.source === 'azure').flatMap((stream) => {
    const all = profilesForStream(stream, profiles)
    let roleOf: (profile: P) => StreamRoleKey
    if (stream.rule === 'tool' && !stream.custom) {
      const queries = toolQueries(stream, profiles, options.setting)
      roleOf = (profile) => profile === queries.tools ? 'tools' : profile === queries.documents ? 'documents' : 'unused'
    } else {
      const main = profileForStream(stream, profiles)
      roleOf = (profile) => profile === main ? (stream.rule === 'cp' ? 'tree' : 'query') : stream.rule === 'cp' && profile.id === options.cpNames ? 'names' : 'other'
    }
    const rank: StreamRoleKey[] = ['tools', 'tree', 'query', 'documents', 'names', 'unused', 'other']
    return all.map((profile) => ({ stream, profile, role: roleOf(profile) })).sort((a, b) => rank.indexOf(a.role) - rank.indexOf(b.role))
  })
}

// What an edit (or a removal) changes: `before` and `after` are the connections of this computer before and after it.
// changes: every connection whose stream or role differs (also one that is only in `before`: removed); streams: every
// stream one of them belongs to before or after, with what it reads afterwards; toolList: the Tool Validations Tool List
// connection is another one afterwards (TVL-55: the automatic merge of the master list then stops until it is
// confirmed); orphaned: the Validation Documents query setting named a connection of the stream before and names none after.
export interface RolePlace { stream: StreamDef; role: StreamRoleKey }
export interface RoleChange { id: string; name: string; nameAfter?: string; before?: RolePlace; after?: RolePlace }
export interface StreamRoleDiff { changes: RoleChange[]; streams: { stream: StreamDef; reads: { name: string; role: StreamRoleKey }[] }[]; toolList: boolean; orphaned?: string }
const nameOf = (profile: Pick<Profile, 'viewName' | 'reason'>) => profile.viewName?.trim() || profile.reason
export function streamRoleDiff(before: Profile[], after: Profile[], options: RoleOptions = {}): StreamRoleDiff {
  const was = streamRoles(before, options), is = streamRoles(after, options)
  const placeOf = (roles: StreamRole[], id: string): RolePlace | undefined => { const found = roles.find((entry) => entry.profile.id === id); return found && { stream: found.stream, role: found.role } }
  const same = (a?: RolePlace, b?: RolePlace) => a?.stream.name === b?.stream.name && a?.role === b?.role
  const ids = [...new Set([...before, ...after].map((profile) => profile.id))]
  const changes = ids.flatMap((id): RoleChange[] => {
    const a = placeOf(was, id), b = placeOf(is, id)
    if (same(a, b)) return []
    const old = before.find((profile) => profile.id === id), next = after.find((profile) => profile.id === id)
    return [{ id, name: nameOf(old ?? next!), ...(next ? { nameAfter: nameOf(next) } : {}), ...(a ? { before: a } : {}), ...(b ? { after: b } : {}) }]
  })
  const touched = [...new Map(changes.flatMap((change) => [change.before?.stream, change.after?.stream]).flatMap((stream) => stream ? [[stream.name, stream] as const] : [])).values()]
  const streams = touched.map((stream) => ({ stream, reads: is.filter((entry) => entry.stream.name === stream.name).map((entry) => ({ name: nameOf(entry.profile), role: entry.role })) }))
  const toolsOf = (roles: StreamRole[]) => roles.find((entry) => entry.role === 'tools')?.profile.id
  const setting = options.setting && options.setting !== noToolDocumentsQuery ? options.setting : undefined
  const names = (roles: StreamRole[]) => roles.some((entry) => entry.stream.rule === 'tool' && !entry.stream.custom && [entry.profile.viewName, entry.profile.reason].some((name) => sameStream(name, setting)))
  const orphaned = setting && names(was) && !names(is) ? setting : undefined
  return { changes, streams, toolList: Boolean(toolsOf(was)) && toolsOf(was) !== toolsOf(is), ...(orphaned ? { orphaned } : {}) }
}
export const rolesChanged = (diff: StreamRoleDiff) => diff.changes.length > 0 || Boolean(diff.orphaned)

// The words of the question (CON-153) and of the removal's consequence (CON-155), for the connection `id`.
export const placeText = (place: RolePlace | undefined) => place ? `${labelOf(place.stream)} · ${streamRoleLabel[place.role]}` : 'In no stream'
export interface RoleQuestion { name: string; now: string; after: string; action: string; consequences: string[] }
export function roleQuestion(diff: StreamRoleDiff, id: string, removed = false): RoleQuestion {
  const own = diff.changes.find((change) => change.id === id)
  const left = own?.before && own.before.stream.name !== own.after?.stream.name ? own.before.stream : undefined
  const joined = own?.after && own.after.stream.name !== own.before?.stream.name ? own.after.stream : undefined
  const consequences = diff.streams.map(({ stream, reads: found }) => {
    const used = found.filter((entry) => reads(entry.role)), rest = found.filter((entry) => !reads(entry.role))
    if (!found.length) return `${labelOf(stream)} is then Not mapped: its Release page, Pulse Check line and counts show no data.`
    return `${labelOf(stream)} then reads ${used.map((entry) => `“${entry.name}” as its ${streamRoleLabel[entry.role]}`).join(' and ') || 'no connection'}${rest.length ? `; not used: ${rest.map((entry) => `“${entry.name}”`).join(', ')}` : ''}.`
  })
  for (const change of diff.changes) {
    if (change.id !== id && change.before && change.after) consequences.push(`“${change.name}” changes its role in ${labelOf(change.after.stream)}: ${streamRoleLabel[change.before.role]} → ${streamRoleLabel[change.after.role]}.`)
    if (change.before && change.before.stream.name !== change.after?.stream.name) consequences.push(`“${change.name}” is no longer part of the Release page, the Pulse Check line and the counts of ${labelOf(change.before.stream)}.`)
  }
  if (diff.toolList) consequences.push('The Tool List connection of the Tool Validations master list changes: the automatic merge of the master list stops until a Tool Owner or co-owner confirms the Tool List connection (Tool Validations → Master list, Use this connection as the Tool List…). No tool is marked or removed by this change.')
  if (diff.orphaned) consequences.push(`The Validation Documents query setting (“${diff.orphaned}”) then names no connection: the roles are found by name or columns until it is chosen again in Tool Validations queries.`)
  const action = removed ? '' : left && joined ? `Save and move to ${labelOf(joined)}` : left ? `Save and leave ${labelOf(left)}` : joined ? `Save and add to ${labelOf(joined)}` : 'Save and change roles'
  return { name: own?.name ?? '', now: placeText(own?.before), after: removed ? 'Removed' : placeText(own?.after), action, consequences }
}
