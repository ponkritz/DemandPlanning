import { useState, type FormEvent } from 'react'
import { recordJob } from '../backgroundJobs'
import { outcomeText } from '../gitSaveQueue'
import { serializeMenuLayout } from '../menuLayout'
import { formatDate, formatDateTime } from '../format'
import type { SourceRead } from '../toolSources'
import { sourceLabel, columnsOf, mergeStateOf, completionDated, completionNote, isAzureKind, mappingFields, mappingFor, markMerged, mergeSource, mergeSummary, toolValidationsFile, parseToolValidations, tabOwnersBehind, tabOwnersLayout, validityOf, bandLabel, bandShort, streamSourceId, type EntryState, type ExpiryStatus, type ToolEntry, type ToolSource, type ToolSourceKind, type ToolValidationsFile, type HighlightBand, type HighlightColour, confirmedToolList, rememberToolList } from '../toolValidations'
import { streamLabel } from '../streams'
import type { CustomTabsEnv, SourceData, ToolValidationsEnv } from '../useToolValidations'
import { Actions, stampNow, useSaving } from './toolSaving'
import { EmptyState, Modal, Notice, Panel, SaveQueueStatus, WriteBlocked } from './ui'

// The small parts the Tool Validations files share: the period and due date cells, the due date highlights (TVL-28), the
// message without a master list and the names of a source's choices.

export const pillTone: Record<ExpiryStatus, 'danger' | 'warning' | 'neutral' | 'info'> = { overdue: 'danger', due: 'warning', none: 'neutral', later: 'info' }
export const stateTone: Record<EntryState, 'open' | 'warning' | 'neutral'> = { 'in-source': 'open', gone: 'warning', manual: 'neutral' }
export const sourceNames = (file: ToolValidationsFile, entry: ToolEntry) => Object.entries(entry.sources).map(([id, link]) => `${((source) => source ? sourceLabel(source) : id)(file.sources.find((source) => source.id === id))}${link.inSource ? '' : ' (not in it now)'}`).join(', ')
// TVL-06: the validity period shown — the entry's own; "24 (default)" when the default gives its due date; else —.
type PeriodOf = Parameters<typeof validityOf>[0]
export const periodCell = (entry: PeriodOf) => { const period = validityOf(entry); return period.defaulted ? <>{period.months} <small>(default)</small></> : period.months ? `${period.months}` : '—' }
export const periodExport = (entry: PeriodOf) => { const period = validityOf(entry); return period.defaulted ? `${period.months} (default)` : period.months ?? '' }
// ---- TVL-28: the due date highlights on the Expiry list and the Master list — the row tinted in its band's colour, a
// marker with the band's text in the Due date cell (not colour alone) and a legend of the bands above the table ----
export const bandClass = (band?: HighlightBand) => band ? `tvl-hl tvl-hl-${band.colour}` : undefined
export const BandPill = ({ band }: { band?: HighlightBand }) => band ? <span className={`pill tvl-band tvl-band-${band.colour}`} title={bandLabel(band)}>{bandShort(band)}</span> : null
export const Swatch = ({ colour }: { colour: HighlightColour }) => <span className={`tvl-swatch tvl-band-${colour}`} aria-hidden="true" />
// TVL-64: shown in the ⓘ of the Master list and the Validation expiry table (until TVL-64 a line above the table).
export function BandLegend({ bands }: { bands: HighlightBand[] }) {
  if (!bands.length) return null
  return <p className="tvl-legend" aria-label="Due date highlights"><span className="muted">Highlighted:</span>{bands.map((band) => <span key={band.days} className="tvl-legend-item"><Swatch colour={band.colour} />{bandLabel(band)}</span>)}<span className="muted">(an overdue tool is in the first band; set on Setup)</span></p>
}
// TVL-06, TVL-29: the validation date with where it comes from — "(entered)" by hand, "(completion date)" when it is the
// completion date of Azure DevOps (Stream mapping → Tool Validations queries → Completion date).
export function ValidationDate({ file, entry }: { file: ToolValidationsFile; entry: ToolEntry }) {
  return <>{formatDate(entry.validationDate, '—')}{entry.manual.includes('validationDate') ? <small> (entered)</small> : completionDated(file, entry) ? <small> {completionNote}</small> : null}</>
}
// Without the app's provider (never in the app itself) the tabs say so instead of failing.
export function Missing() { return <Panel><EmptyState title="The Tool Validations master list is not available here." /></Panel> }
export const choicesFor = (kind: Exclude<ToolSourceKind, 'stream'>, data: SourceData): [string, string][] => kind === 'azure' ? data.azure.map((entry) => [entry.id, entry.name]) : kind === 'windchill' ? data.windchill.map((entry) => [entry.id, entry.name]) : data.pages.map((entry) => [entry.id, entry.name])
// The notices about the list's file in Git, on the Master list and on Setup: not connected, not readable, its save queue.
export function StoreNotices({ env }: { env: ToolValidationsEnv }) {
  const { store } = env
  return <>
    {!store.connected && <Notice tone="info">Connect Git storage (My settings → Connections) to keep the master list for the team. Until then the tools of the Tool Validations query fetched here are shown, not kept.</Notice>}
    {store.reading && <p className="muted" role="status">Reading the master list from Git…{store.file.tools.length ? ' The list last read here is shown meanwhile.' : ''}</p>}
    {store.error && <Notice tone="warning">{toolValidationsFile} could not be read from Git: {store.error} The master list last read here is shown and cannot be changed.</Notice>}
    {store.refused.length > 0 && <Notice tone="warning">Not used — {toolValidationsFile} in Git: {store.refused.map((entry) => `${entry.name}: ${entry.reason}`).join(' · ')}</Notice>}
    <SaveQueueStatus state={store.queue} onRetry={() => void store.retry()} />
  </>
}
// TVL-55, TVL-56: the automatic append was skipped as a whole — the Tool Validations query is read from another
// connection than the one the master list remembers (or none is remembered and tools would be marked or removed). Says
// why and how to resolve it; a Tool Owner or co-owner confirms the connection after the preview of its merge.
export function ToolListNotice({ env }: { env: ToolValidationsEnv }) {
  const [open, setOpen] = useState(false)
  const blocked = env.store.blocked
  // KB-362: the save shows the confirmed list at once (blocked is null from then on), so the pop-up stays open by
  // itself until the write to Git has finished — with Saving to Git… and, when it fails, the error (UI-STANDARDS §3).
  const dialog = open ? <ToolListDialog env={env} onClose={() => setOpen(false)} /> : null
  if (!blocked) return dialog
  const stream = streamLabel('Tool Validations'), now = blocked.now || 'no connection'
  const tools = `${blocked.count} of its tools`
  const why = env.store.reason || (!blocked.connection ? `No ${stream} connection is set up here.` : !blocked.result ? `Fetch “${now}” first: the preview needs its data.` : '')
  return <>
    <Notice tone="warning" className="tool-list-guard">
      {blocked.why === 'unconfirmed' ? <>The master list does not say yet which connection its Tool List is, and “{now}” no longer holds {tools}. Nothing was merged. A Tool Owner or co-owner checks it with <strong>Use this connection as the Tool List…</strong></>
        : blocked.why === 'unknown' ? <>The connection the {stream} query is read from cannot be told, so nothing was merged and no tool is marked or removed. Check the {stream} connections in Admin → Streams → Stream mapping.</>
        : <>The {stream} query is now read from “{now}”{blocked.why === 'local' ? ' (a connection set up on this computer only)' : ''}; the master list was last merged from {blocked.remembered}{blocked.why === 'local' ? `, and “${now}” no longer holds ${tools}` : ''}. Nothing was merged, so no tool is marked or removed. If the name of the Tool List connection was changed, give it a name that starts with {stream} again (Admin → Streams → Stream mapping), or check the roles in {stream} queries. If “{now}” is the new Tool List, a Tool Owner or co-owner confirms it with <strong>Use this connection as the Tool List…</strong></>}
      {blocked.why !== 'unknown' && <> <button type="button" className="ghost" disabled={Boolean(why)} onClick={() => setOpen(true)}>Use this connection as the Tool List…</button></>}
    </Notice>
    {blocked.why !== 'unknown' && <WriteBlocked reason={why && `Use this connection as the Tool List…: ${why}`} />}
    {dialog}
  </>
}
// The preview of that merge (as Merge into master list…, TVL-05) and, on its main action only, one save: the merge and
// the remembered connection.
function ToolListDialog({ env, onClose }: { env: ToolValidationsEnv; onClose: () => void }) {
  const { busy, error, run } = useSaving(env, onClose)
  // The preview shown is the one saved: kept as it was when the pop-up opened.
  const [blocked] = useState(env.store.blocked)
  const result = blocked?.result, connection = blocked?.connection
  if (!blocked || !result || !connection) return null
  const list = (names: string[]) => names.length > 8 ? `${names.slice(0, 8).join(', ')} and ${names.length - 8} more` : names.join(', ')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (env.store.reason) return
    const id = confirmedToolList(blocked.ref, connection, blocked.nameOf)
    const name = connection.name.replace(/\s+/g, ' ').trim().slice(0, 80)
    void run(rememberToolList(markMerged(result.file, streamSourceId, stampNow(), env.who || undefined), id), `Tool Validations: ${name} confirmed as the Tool List — ${mergeSummary(result)}`, `Tool Validations · use ${name} as the Tool List`)
  }
  const nothing = !result.added.length && !result.updated.length && !result.gone.length && !result.removed.length
  return <Modal title={`Use “${connection.name}” as the Tool List?`} eyebrow="TOOL VALIDATIONS · MASTER LIST" onClose={() => { if (!busy) onClose() }}>
    <form onSubmit={submit}>
      <p>The master list is merged with the rows of <strong>{connection.name}</strong> and remembers it as its Tool List connection, in one save to Git: <strong>{mergeSummary(result)}</strong>.{blocked.remembered && <> It was last merged from {blocked.remembered}.</>}</p>
      {nothing ? <p className="muted">No tool is added, updated, marked or removed.</p> : <ul>
        {result.added.length > 0 && <li>New: {list(result.added)}</li>}
        {result.updated.length > 0 && <li>Linked or updated (a date changed by hand stays): {list(result.updated)}</li>}
        {result.removed.length > 0 && <li>Removed from the master list — in no source any more, with their dates and notes: {list(result.removed)}</li>}
        {result.gone.length > result.removed.length && <li>Marked Not in source now, kept — another source still holds them: {list(result.gone.filter((name) => !result.removed.includes(name)))}</li>}
      </ul>}
      {(result.gone.length > 0 || result.removed.length > 0) && <Notice tone="warning">Check that “{connection.name}” is the query with one row per tool. If it is the Validation Documents query, choose Cancel and give the Tool List connection its name back.</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      <Actions busy={busy} onCancel={onClose} label="Use as the Tool List" why={env.store.reason} />
    </form>
  </Modal>
}
// TVL-34: ID, Used by, Validated and Type are mapped for an Azure DevOps source only.
export const fieldsOf = (source: Pick<ToolSource, 'kind'>) => mappingFields.filter((field) => !field.azureOnly || isAzureKind(source.kind))
export const optionLabel = (options: [string, string][], key: string) => options.find(([value]) => value === key)?.[1].replace(/ \(.*\)$/, '') ?? key
export const howToLoad = (source: ToolSource) => source.kind === 'azure' ? 'Open its page (Release Details or the menu group it is in) and fetch it there with ↻ — read only, nothing is written to Azure DevOps — then come back to this tab.'
  : source.kind === 'windchill' ? 'Import the Windchill export (Import Windchill export), or load it from Git on its page, then come back to this tab.'
  : 'Open its table page and add its rows (or wait until it is read from Git), then come back to this tab.'
export const mergeState = (env: ToolValidationsEnv, source: ToolSource, read: SourceRead) => {
  const file = env.store.file
  return mergeStateOf(source, !read.missing && source.mapping.confirmed && mergeSource(file, source.id, read.read(mappingFor(source, read.options, columnsOf(file))), stampNow(), undefined, true).file !== file, env.store.reason, !read.missing, formatDateTime)
}
// TVL-25: the list as saved (merged with saves by others meanwhile, GIT-17), else the list sent.
export function savedFile(result: { text?: string } | undefined, sent: ToolValidationsFile): ToolValidationsFile {
  try { return result?.text ? parseToolValidations(result.text).file : sent } catch { return sent }
}
// TVL-25: the list's co-owners written as co-owners of the tab pages (all, or `only` these page ids) in menu-layout.json —
// one queued, merged save (GIT-17) when anything changes, its result under Background jobs; an error is thrown.
export async function writeTabOwners(pages: CustomTabsEnv, file: ToolValidationsFile, only?: string[]) {
  const layout = pages.menu.layout
  const next = tabOwnersLayout(layout, file, only)
  if (serializeMenuLayout(next) === serializeMenuLayout(layout)) return
  const changed = tabOwnersBehind(layout, file).filter((tab) => !only || only.includes(tab.pageId))
  const label = 'Tool Validations · co-owners of the tab pages'
  try {
    const result = await pages.menu.save(next, `Pages & menu: the co-owners of the Tool Validations list written to the page${changed.length === 1 ? '' : 's'} of ${changed.map((tab) => tab.name).join(', ') || 'its tabs'}`)
    recordJob('tool-validations', label, { text: `${outcomeText(result)} ${pages.menu.path}` })
  } catch (failure) {
    recordJob('tool-validations', label, { text: failure instanceof Error ? failure.message : String(failure), failed: true })
    throw failure
  }
}
