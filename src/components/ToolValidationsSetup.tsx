import { useState, type FormEvent } from 'react'
import { utcToday } from '../businessTime'
import { formatDateTime } from '../format'
import { readSource } from '../toolSources'
import { sourceLabel, toolListTabLabel, columnsOf, categoryLabel, categoryOf, feedsMasterList, cleanDays, kindLabel, mappingFor, maxExpiryDays, setTeam, mapped, toolValidationsFile, bandCounts, bandLabel, bandsOf, colourLabel, defaultHighlights, highlightColours, highlightsProblem, maxHighlightDays, maxHighlights, setHighlights, sortBands, type CustomTab, type ToolSource, type HighlightBand, type HighlightColour } from '../toolValidations'
import { useToolValidationsEnv, type ToolValidationsEnv } from '../useToolValidations'
import { OwnersField } from './PageDialogs'
import { Actions, useSaving } from './toolSaving'
import { ColumnDialog, ColumnsPanel, RemoveValueListsDialog, RemoveColumnDialog, type ColumnDialogState } from './ToolColumns'
import { EmptyState, Modal, Notice, Panel, Pill, RequiredLegend, RequiredMark, SettingsSummary, WriteBlocked } from './ui'
import { Missing, StoreNotices, Swatch, ToolListNotice, bandClass, fieldsOf, mergeState, optionLabel, savedFile, writeTabOwners } from './ToolValidationsShared'
import { AddSourceDialog, MappingDialog, MergeDialog, RemoveSourceDialog } from './ToolValidationsSourceDialogs'
import { AddExistingTabDialog, AddTabDialog, RemoveTabDialog, RenameTabDialog, TabsPanel, tabsReason } from './ToolValidationsTabs'

// TVL-01, TVL-07, TVL-09, TVL-11, TVL-14: the Setup tab of Tool Validations — the sources and the team settings.

// ---- TVL-01, TVL-07, TVL-09, TVL-11, TVL-14: the Setup tab — the sources and the team settings ----
export type Dialog = ColumnDialogState | { kind: 'team' } | { kind: 'highlights' } | { kind: 'add-source' } | { kind: 'mapping'; source: ToolSource } | { kind: 'merge'; source: ToolSource } | { kind: 'remove-source'; source: ToolSource } | { kind: 'add-tab' } | { kind: 'add-existing-tab' } | { kind: 'rename-tab'; tab: CustomTab } | { kind: 'remove-tab'; tab: CustomTab }
export function ToolSetup() {
  const env = useToolValidationsEnv()
  const [dialog, setDialog] = useState<Dialog | null>(null)
  if (!env) return <Missing />
  const file = env.store.shown, why = env.store.reason
  const close = () => setDialog(null)
  return <>
    <StoreNotices env={env} />
    <ColumnsPanel env={env} why={why} open={setDialog} />
    <SourcesPanel env={env} why={why} open={setDialog} />
    <TabsPanel env={env} why={why} open={setDialog} />
    <Panel title="Team settings" info="The team default of the expiry window and the co-owners of the list, kept in the master list's file in Git. Each person may look at their own window on the Expiry list tab, where the owners may also set the team default."
      action={<button type="button" className="ghost" disabled={Boolean(why)} title={why || 'Change the team default and the co-owners'} onClick={() => setDialog({ kind: 'team' })}>Edit…</button>}>
      <SettingsSummary rows={[['Expiry window (team default)', `${file.defaultDays} days`], ['Co-owners', file.owners.length ? file.owners.join(', ') : 'Nobody yet — only Tool Owners change the list']]} />
      <WriteBlocked reason={why} />
    </Panel>
    <HighlightsPanel env={env} why={why} open={setDialog} />
    {dialog?.kind === 'column' && <ColumnDialog env={env} column={dialog.column} onClose={close} />}
    {dialog?.kind === 'remove-column' && <RemoveColumnDialog env={env} column={dialog.column} onClose={close} />}
    {dialog?.kind === 'remove-value-lists' && <RemoveValueListsDialog env={env} onClose={close} />}
    {dialog?.kind === 'team' && <TeamDialog env={env} onClose={close} />}
    {dialog?.kind === 'highlights' && <HighlightsDialog env={env} onClose={close} />}
    {dialog?.kind === 'add-source' && <AddSourceDialog env={env} onClose={close} />}
    {dialog?.kind === 'mapping' && <MappingDialog env={env} source={dialog.source} onClose={close} />}
    {dialog?.kind === 'merge' && <MergeDialog env={env} source={dialog.source} onClose={close} />}
    {dialog?.kind === 'remove-source' && <RemoveSourceDialog env={env} source={dialog.source} onClose={close} />}
    {dialog?.kind === 'add-tab' && env.pages && <AddTabDialog env={env} pages={env.pages} onClose={close} />}
    {dialog?.kind === 'add-existing-tab' && env.pages && <AddExistingTabDialog env={env} pages={env.pages} onClose={close} />}
    {dialog?.kind === 'rename-tab' && env.pages && <RenameTabDialog env={env} pages={env.pages} tab={dialog.tab} onClose={close} />}
    {dialog?.kind === 'remove-tab' && env.pages && <RemoveTabDialog env={env} pages={env.pages} tab={dialog.tab} onClose={close} />}
  </>
}
function SourcesPanel({ env, why, open }: { env: ToolValidationsEnv; why: string; open: (dialog: Dialog) => void }) {
  const file = env.store.shown
  return <Panel title="Sources" info={<ul><li><strong>{toolListTabLabel}</strong>: the connection named “Tool Validations”; its tools are added to the master list whenever its data is fetched.</li><li><strong>Another Azure DevOps query</strong>, a <strong>Windchill export</strong> or a <strong>manual list</strong> (a Table page of the app, e.g. one added under On-Demand): read on its own page, shown on a tab of its own named after the source (Preview before merge: its rows as mapped, Merged or Not merged yet, and Merge into master list…; Source Mapping: its details — a Validation Documents source: Table · Source), a manual list's table page on the view <strong>Working Page</strong> of the same tab, and merged into the master list <strong>by themselves</strong> once the field mapping is saved and whenever the data changes (new tools added, known ones updated; a tool gone from the source stays); <strong>Merge into master list…</strong> merges on demand, shows what changes before it saves, and also marks tools gone from the source.</li><li>Each source is read with its <strong>field mapping</strong> — which field or column gives the tool name, version, validation date, validity period and due date. Until the mapping is saved, the app's guesses are used (marked “Guessed”).</li><li><strong>Category</strong>, asked when a source is added and changed in its Edit mapping…: only a <strong>Tool List</strong> feeds the master list. A <strong>Validation Documents</strong> source keeps its own tab with every column of its rows and never adds to or changes the master list; changed to Validation Documents, the tools it fed stay, marked “Not in source now” for it.</li></ul>}
    action={<button type="button" className="ghost" disabled={Boolean(why)} title={why || 'Add another source'} onClick={() => open({ kind: 'add-source' })}>＋ Add source…</button>}>
    <WriteBlocked reason={why} />
    <ToolListNotice env={env} />
    <div className="azure-table tool-sources"><table><thead><tr><th>Source</th><th>Category</th><th>Reads</th><th>Field mapping</th><th className="num">Tools</th><th>Last merged</th><th>Actions</th></tr></thead><tbody>
      {file.sources.map((source) => {
        const read = readSource(source, env.sources)
        const mapping = mappingFor(source, read.options, columnsOf(file))
        const tools = file.tools.filter((entry) => entry.sources[source.id]?.inSource).length
        const feeds = feedsMasterList(source)
        return <tr key={source.id}>
          <td><strong>{sourceLabel(source)}</strong><small>{kindLabel(source.kind)}</small></td>
          <td><Pill tone={feeds ? 'info' : 'neutral'}>{categoryLabel(categoryOf(source))}</Pill></td>
          <td><small className="plain">{read.target || '—'}{read.missing ? ` — ${read.missing}` : ` · ${read.rows} row${read.rows === 1 ? '' : 's'}`}</small></td>
          <td><small className="plain">{!feeds ? 'Not needed — every column is listed on its tab' : <>{source.mapping.confirmed ? 'Saved' : <Pill tone="warning">Guessed</Pill>} {fieldsOf(source).filter((field) => mapped(mapping, field.key)).map((field) => `${field.label}: ${optionLabel(read.options, mapping[field.key]!)}`).join(' · ') || 'Nothing mapped'}</>}</small></td>
          <td className="num">{feeds ? tools : '—'}</td>
          <td><small className="plain">{!feeds ? 'Never (Validation Documents)' : source.kind !== 'stream' ? (mergeState(env, source, read).text || 'Not yet') : source.mergedAt ? `${formatDateTime(source.mergedAt)}${source.mergedBy ? ` · ${source.mergedBy}` : ''}` : 'At each fetch'}</small></td>
          <td><div className="button-row nowrap">
            <button type="button" className="ghost" disabled={Boolean(why)} title={why || `Set which fields of ${sourceLabel(source)} are read`} onClick={() => open({ kind: 'mapping', source })}>Edit mapping…</button>
            {source.kind !== 'stream' && feeds && <button type="button" className="ghost" disabled={Boolean(why || read.missing)} title={why || read.missing || `Merge the tools of ${sourceLabel(source)} into the master list`} onClick={() => open({ kind: 'merge', source })}>Merge into master list…</button>}
            {source.kind !== 'stream' && <button type="button" className="text-button danger-text" disabled={Boolean(why)} title={why || `Remove the source ${sourceLabel(source)}`} onClick={() => open({ kind: 'remove-source', source })}>Remove</button>}
          </div></td>
        </tr>
      })}
    </tbody></table></div>
  </Panel>
}
function TeamDialog({ env, onClose }: { env: ToolValidationsEnv; onClose: () => void }) {
  const file = env.store.file
  const [days, setDays] = useState(String(file.defaultDays))
  const [owners, setOwners] = useState(file.owners)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // TVL-25: the co-owners are also written to the pages of the tabs — fail closed: a change of the co-owners is not saved
  // while those pages cannot be changed (the list and its pages would disagree on who may edit them).
  const chosen = env.ownersReason ? file.owners : owners
  const ownersChanged = JSON.stringify([...chosen].sort()) !== JSON.stringify([...file.owners].sort())
  const pagesWhy = ownersChanged && file.tabs.length ? tabsReason(env) : ''
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const value = cleanDays(days)
    if (!value) { setError(`The team default is a whole number of days from 1 to ${maxExpiryDays}.`); return }
    if (pagesWhy) { setError(`The co-owners are also written to the pages of the ${file.tabs.length} tab${file.tabs.length === 1 ? '' : 's'}, which cannot be changed now: ${pagesWhy}`); return }
    setBusy(true); setError('')
    let saved = false
    try {
      const next = setTeam(file, value, chosen)
      const result = await env.store.save(next, `Tool Validations: team default ${value} days, ${chosen.length} co-owner${chosen.length === 1 ? '' : 's'}`, 'Tool Validations · team settings')
      saved = true
      if (env.pages && file.tabs.length && !tabsReason(env)) await writeTabOwners(env.pages, savedFile(result, next))
      onClose()
    } catch (failure) {
      const reason = failure instanceof Error ? failure.message : String(failure)
      setError(saved ? `The team settings are saved, but the co-owners could not be written to the tab pages: ${reason} Write them again with “Write the co-owners to the tab pages” on Setup → Tabs.` : reason)
      setBusy(false)
    }
  }
  return <Modal title="Team settings" eyebrow="TOOL VALIDATIONS · SETTINGS" onClose={() => { if (!busy) onClose() }}>
    <form onSubmit={submit}>
      <RequiredLegend />
      <label><span className="field-label">Expiry window, team default (days)<RequiredMark /></span><input type="number" required min={1} max={maxExpiryDays} step={1} value={days} onChange={(event) => setDays(event.target.value)} /><small>What everyone sees on the Expiry list until they choose their own window. 60 days unless changed.</small></label>
      <OwnersField label="Co-owners of the list" value={owners} onChange={setOwners} disabled={env.ownersReason} help={`They may merge sources into the list, correct and remove tools, set the team default and the sources and their mapping — as the Tool Owner does.${file.tabs.length ? ` They are also written as co-owners of the pages of the ${file.tabs.length} tab${file.tabs.length === 1 ? '' : 's'} (menu-layout.json), so they hold the page rights wherever a page is opened; co-owners added to a page by hand stay.` : ''}`} />
      {error && <Notice tone="error">{error}</Notice>}
      <Actions busy={busy} onCancel={onClose} label="Save to Git" why={env.store.reason || pagesWhy} />
    </form>
  </Modal>
}
// ---- TVL-27: Setup → Due date highlights — the team's bands (days and colour), shown to everyone, changed by those who
// may change the list (TVL-11) in a pop-up and saved to Git ----
const bandsText = (bands: HighlightBand[]) => bands.length ? bands.map((band) => `${band.days} days ${band.colour}`).join(', ') : 'none'
function HighlightsPanel({ env, why, open }: { env: ToolValidationsEnv; why: string; open: (dialog: Dialog) => void }) {
  const file = env.store.shown
  const counts = bandCounts(bandsOf(file), file.tools, utcToday())
  return <Panel title="Due date highlights" info={<ul><li>The <strong>Master list</strong> and the <strong>Expiry list</strong> tint each tool's row in the colour of its band and name the band in the Due date cell: a tool is in a band when it is due within that many days from today (0: overdue or due today). An <strong>overdue</strong> tool is in the first band (the fewest days); when a tool fits several bands, the one with the fewest days wins. A tool without a due date is not highlighted.</li><li>The bands are the same for everyone, kept in {toolValidationsFile} in Git; the Tool Owner and the list's co-owners change them with <strong>Edit…</strong>.</li><li>Until they are saved the default bands are used: overdue or due today red, within 30 days amber, within 90 days yellow. Removing every band turns the highlighting off.</li></ul>}
    action={<button type="button" className="ghost" disabled={Boolean(why)} title={why || 'Change the due date highlights'} onClick={() => open({ kind: 'highlights' })}>Edit…</button>}>
    <WriteBlocked reason={why} />
    {counts.length ? <div className="azure-table tool-highlights"><table><thead><tr><th>Band</th><th>Colour</th><th className="num">Tools now</th></tr></thead><tbody>
      {counts.map(({ band, count }) => <tr key={band.days} className={bandClass(band)}><td>{bandLabel(band)}</td><td><span className="tvl-colour"><Swatch colour={band.colour} />{colourLabel(band.colour)}</span></td><td className="num">{count}</td></tr>)}
    </tbody></table></div> : <EmptyState title="No highlighting: every band was removed." detail={why ? undefined : 'Edit… adds bands again.'} />}
    <p className="muted tvl-highlights-note">{file.highlights ? `The team's bands, saved in ${toolValidationsFile}.` : 'The default bands — not saved in Git yet; Edit… saves the team’s own.'}</p>
  </Panel>
}
interface BandDraft { id: number; days: string; colour: HighlightColour }
let nextBandId = 1
const draftOf = (band: HighlightBand): BandDraft => ({ id: nextBandId++, days: String(band.days), colour: band.colour })
function HighlightsDialog({ env, onClose }: { env: ToolValidationsEnv; onClose: () => void }) {
  const file = env.store.file
  const [bands, setBands] = useState<BandDraft[]>(() => bandsOf(file).map(draftOf))
  const { busy, error, setError, run } = useSaving(env, onClose)
  const problem = highlightsProblem(bands)
  const clean: HighlightBand[] = problem ? [] : bands.map((band) => ({ days: Number(band.days), colour: band.colour }))
  const counts = problem ? [] : bandCounts(clean, file.tools, utcToday())
  const change = (id: number, patch: Partial<BandDraft>) => { setError(''); setBands((current) => current.map((band) => band.id === id ? { ...band, ...patch } : band)) }
  const add = () => {
    setError('')
    setBands((current) => {
      const used = current.map((band) => Number(band.days)).filter((days) => Number.isInteger(days))
      const days = Math.min(maxHighlightDays, used.length ? Math.max(...used) + 30 : 0)
      const colour = highlightColours.find((entry) => !current.some((band) => band.colour === entry.key))?.key ?? 'grey'
      return [...current, { id: nextBandId++, days: String(days), colour }]
    })
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (problem) { setError(problem); return }
    void run(setHighlights(file, clean), `Tool Validations: due date highlights — ${bandsText(sortBands(clean))}`, 'Tool Validations · due date highlights')
  }
  return <Modal title="Due date highlights" eyebrow="TOOL VALIDATIONS · SETTINGS" onClose={() => { if (!busy) onClose() }}>
    <form onSubmit={submit}>
      <p className="muted">A tool due within a band's days from today (0: overdue or due today) is tinted in its colour on the Master list and the Expiry list, with the band named in its Due date cell. An overdue tool is in the band with the fewest days, and when a tool fits several bands the one with the fewest days wins. Up to {maxHighlights} bands; with none, nothing is highlighted.</p>
      {bands.length > 0 && <RequiredLegend />}
      {bands.length ? <div className="azure-table tool-highlights-edit"><table><thead><tr><th>Due within (days)<RequiredMark /></th><th>Colour</th><th>Actions</th></tr></thead><tbody>
        {bands.map((band, index) => <tr key={band.id}>
          <td><input type="number" required min={0} max={maxHighlightDays} step={1} inputMode="numeric" aria-label={`Days of band ${index + 1}`} value={band.days} onChange={(event) => change(band.id, { days: event.target.value })} /></td>
          <td><span className="tvl-colour"><Swatch colour={band.colour} /><select aria-label={`Colour of band ${index + 1}`} value={band.colour} onChange={(event) => change(band.id, { colour: event.target.value as HighlightColour })}>{highlightColours.map((entry) => <option key={entry.key} value={entry.key}>{entry.label}</option>)}</select></span></td>
          <td><button type="button" className="text-button danger-text" aria-label={`Remove band ${index + 1}`} onClick={() => { setError(''); setBands((current) => current.filter((entry) => entry.id !== band.id)) }}>Remove</button></td>
        </tr>)}
      </tbody></table></div> : <EmptyState title="No bands: nothing is highlighted." detail="＋ Add band adds one." />}
      <div className="button-row">
        <button type="button" className="ghost" disabled={bands.length >= maxHighlights} title={bands.length >= maxHighlights ? `At most ${maxHighlights} bands` : 'Add a band'} onClick={add}>＋ Add band</button>
        <button type="button" className="text-button" onClick={() => { setError(''); setBands(defaultHighlights.map(draftOf)) }}>Use the default bands</button>
      </div>
      <p className="muted" role="status">{problem || (counts.length ? `Now: ${counts.map(({ band, count }) => `${bandLabel(band)} — ${count} tool${count === 1 ? '' : 's'}`).join(' · ')}.` : 'No highlighting.')}</p>
      {error && <Notice tone="error">{error}</Notice>}
      <Actions busy={busy} onCancel={onClose} label="Save to Git" why={env.store.reason} />
    </form>
  </Modal>
}
