import { normalEmail } from './access.ts'
import type { Viewer } from './menuLayout.ts'
import type { MasterTool } from './toolQueries.ts'
import type { ToolMapping, ToolSource, ToolValidationsFile } from './toolValidations.ts'

// NFR-08: the names, limits and small rules of the Tool Validations list that the main script needs, kept apart from
// toolValidations.ts (which re-exports them) so that module loads only when the list is used.
export const toolValidationsFile = 'tool-validations.json'
export const toolValidationsKind = 'tool-validations'
export const defaultExpiryDays = 60
export const maxExpiryDays = 730
export const streamSourceId = 'stream'
export const emptyMapping = (): ToolMapping => ({ periodUnit: 'months', confirmed: false })
export const streamSourceName = 'Tool Validations'
export const streamSource = (): ToolSource => ({ id: streamSourceId, kind: 'stream', name: streamSourceName, mapping: emptyMapping() })
// TVL-57: the built-in source (id "stream") is shown as "Tool List [TFS]" — the name of its tab — wherever a source's name
// is shown; the file keeps the stored name ("Tool Validations", never rewritten) and a name stored differently is shown
// as stored. Display only: the source id, the stream "Tool Validations" and the connection matching are unchanged.
export const toolListTabLabel = 'Tool List [TFS]'
export const sourceLabel = (source: { id: string; name: string }) => source.id === streamSourceId && source.name === streamSourceName ? toolListTabLabel : source.name
export const emptyFile = (): ToolValidationsFile => ({ schema: 2, kind: toolValidationsKind, defaultDays: defaultExpiryDays, owners: [], sources: [streamSource()], tools: [], tabs: [] })
// TVL-09: the number of days a viewer looks ahead — their own (personal views), else the team default from the file.
export function cleanDays(value: unknown): number | undefined {
  const number = typeof value === 'string' && value.trim() ? Number(value) : value
  return typeof number === 'number' && Number.isInteger(number) && number >= 1 && number <= maxExpiryDays ? number : undefined
}
export const readOnlyListReason = 'Read only: the access roles are not loaded yet, so the master list cannot be changed.'
export function listReason(viewer: Pick<Viewer, 'email' | 'readOnly' | 'manager'>, file: Pick<ToolValidationsFile, 'owners'>) {
  if (viewer.readOnly) return readOnlyListReason
  if (viewer.manager || (viewer.email && file.owners.includes(normalEmail(viewer.email)))) return ''
  return 'Only a Tool Owner (“Manage pages and menu groups”) or a co-owner of the Tool Validations list can change it. A Tool Owner names the co-owners in Team settings.'
}
// TVL-46 (DF-1272): a column set that was not used as a whole (a required column missing, not a list) is shown as the starting
// set; a save would write that set over the team's columns in Git, so nobody changes the list until the file is fixed there.
// (A single bad column is refused with its reason and left out; the others are kept.)
export const columnsReason = (refused: readonly { name: string }[]) => refused.some((entry) => entry.name === 'Columns') ? `The columns in ${toolValidationsFile} in Git are not usable (see “Not used” on the page), so the list cannot be changed here: a save would replace the team's columns with the starting set. Correct the file in Git first.` : ''
export const ownersReason = (viewer: Pick<Viewer, 'readOnly' | 'manager'>) => viewer.readOnly ? readOnlyListReason : viewer.manager ? '' : 'Only a Tool Owner (“Manage pages and menu groups”) can name the co-owners of the Tool Validations list.'

// TVL-18: the master list in use, for the Tool Validations data sources (set by the app, read by toolQueries.ts).
let masterTools: readonly MasterTool[] | undefined
let masterVersion = 0
export const toolMasterList = () => masterTools
export const toolMasterVersion = () => masterVersion
export function setToolMasterList(tools: readonly MasterTool[] | undefined) {
  if (tools === masterTools) return
  masterTools = tools
  masterVersion += 1
}
