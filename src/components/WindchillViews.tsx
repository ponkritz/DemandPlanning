import { replaceExport } from '../windchillReplace'
import { useReminder, WindchillGuideDialog } from './WindchillGuide'
import { useRef, useState, useSyncExternalStore } from 'react'
import { useExportActions, type OtherViewEnv } from './OtherViewActions'
import { isRunning, recordJob, runInBackground, subscribeJobs } from '../backgroundJobs'
import { projectLevels, windchillCell, windchillNextLink, type WindchillLogic, type WindchillView } from '../windchillViews'
import { labelForView, labelOf, modelStream, streamLabel, streamNamed, windchillOptionsForView } from '../streams'
import { ResultTabs } from './ResultTabs'
import { DataTable, type DataColumn } from './DataTable'
import { exportNameNote, releasesInMonth, windchillDateValue } from '../windchillReleases'
import { ReleaseCounts, ReleaseSourceBar } from './ReleasePage'
import { MonthField, useReleasePeriod } from './PeriodPickers'
import { releasesInRange } from '../releasePeriod'
import { formatDateTime, monthName } from '../format'
import { readExportFile } from '../windchillExport'
import type { WindchillWorkspace } from '../useWindchill'
import type { GitStorage } from '../useGitStorage'
import { EmptyState, FileButton, Notice, Page, Panel, Pill, TablePanel, WriteBlocked } from './ui'
import { WindchillReleasesPanel, type ReleaseBoard } from './WindchillReleasesPanel'
import { useWindchillReading } from '../useWindchillReading'
import { usePageSettingsGear } from '../usePageSettingsGear'
import { askConfirm } from '../confirm'
import { useWriteBlock } from '../useCan'
import { viewAsBlocked } from '../viewAs'

// Opens the view's search in the browser, where the company sign-in works, and imports the results saved (Ctrl+S) or
// copied from there; a next page from Windchill is added the same way. QV-63: a file or clipboard that cannot be read
// is a Background jobs entry, like the import's result.
function WindchillImport({ view, windchill, blocked }: { view: WindchillView; windchill: WindchillWorkspace; blocked: string }) {
  const source = windchill.sources.find((entry) => entry.viewId === view.id), url = windchill.searchUrl(view.id)
  const setError = (text: string) => { recordJob(`windchill:${view.id}`, `Import Windchill results · ${labelForView(view.name, 'windchill')}`, { text, failed: true }) }
  const take = (text: string, nextPage: boolean) => windchill.importView(view.id, text, nextPage)
  const file = (nextPage: boolean) => (chosen: File | undefined) => {
    if (chosen) void chosen.text().then((text) => take(text, nextPage), () => setError('The file could not be read.'))
  }
  const paste = (nextPage: boolean) => {
    if (!navigator.clipboard?.readText) { setError('Pasting is not available here; save the page and import the file.'); return }
    void navigator.clipboard.readText().then((text) => take(text, nextPage), () => setError('The clipboard could not be read; allow it, or save the page and import the file.'))
  }
  const steps = (nextPage: boolean, href: string) => <>
    {href ? <a className="ghost" href={href} target="_blank" rel="noreferrer">{nextPage ? 'Open next page' : 'Open in browser'}</a> : <button type="button" className="ghost" disabled title="No Windchill host is set in this browser: import an export file instead">Open in browser</button>}
    <FileButton label={nextPage ? 'Import next page' : 'Import file'} accept=".json,.txt,application/json,text/plain" disabled={Boolean(blocked)} title={blocked || undefined} onFile={file(nextPage)} />
    <button type="button" className="ghost" disabled={Boolean(blocked)} title={blocked || undefined} onClick={() => paste(nextPage)}>{nextPage ? 'Paste next page' : 'Paste results'}</button>
  </>
  return <div className="windchill-import">{!window.windchill && <button type="button" className="ghost" disabled={!url} title={url ? undefined : 'No Windchill host is set in this browser: import an export file instead'} onClick={() => windchill.fetchViaTab([view.id])}>Fetch via Windchill tab</button>}{steps(false, url)}{windchillNextLink(source?.next) && steps(true, windchillNextLink(source?.next))}</div>
}

// A Windchill view page (S&S IT, ECP and every other export or search): its Release page with the parts of
// UI-STANDARDS §10 (QV-62) — the source bar (Show: {month} / All months, ↻ and ⋯; QV-70: the export file or object
// type and when imported or fetched as the first line of ⋯), the counts (QV-64: Releases in the month and Supported, as Pulse Check counts the
// Windchill streams; no Completed), the Releases | Source data tabs and the Releases table. QV-63: the results of ↻,
// Import, Load from Git and Save to Git are Background jobs entries; the page keeps only warnings about its data.
export function WindchillPage({ view, windchill, git, gitNote, month, setMonth, board, otherView }: { otherView?: OtherViewEnv; view: WindchillView; windchill: WindchillWorkspace; git?: GitStorage; gitNote?: { tone: string; text: string }; month?: string; setMonth: (month: string) => void; board?: ReleaseBoard }) {
  // SET-32: ⚙ Settings for this page (page actions, last), for the people who may change one of its settings.
  const settingsGear = usePageSettingsGear()
  // CON-267: who may import an export and change how it is read; the reason is shown under the source bar.
  const { why } = useWriteBlock()
  const blocked = otherView?.viewingAs ? viewAsBlocked : why('windchill.import')
  // STR-15: the export's name as shown (S&S IT → Service Platform); view.name stays the stored name and file name.
  const shown = labelForView(view.name, 'windchill')
  const [search, setSearch] = useState('')
  // QV-84: Show: Selected month | PI | Date range | All months, remembered per person and page (the PIs read with the
  // Time Writing connection of the QMS-0025 board, only while PI is chosen).
  const monthField = <MonthField month={month ?? ''} setMonth={setMonth} />
  const period = useReleasePeriod(`wc:${view.id}`, month ?? '', board?.azure, { monthField })
  const span = period.shown.range
  const gitKey = `windchill-git:${view.id}`
  const loading = useSyncExternalStore(subscribeJobs, () => isRunning(gitKey))
  // Load from Git: the results saved to Git (from this or another computer), like the on-prem views.
  function loadFromGit() {
    if (!git) return
    runInBackground(gitKey, `Load from Git · ${shown}`, async (progress) => {
      progress('Loading from Git…')
      try {
        const result = await git.pullWindchillOne(view.id)
        windchill.reload()
        return !result ? { text: 'Git has no saved results for this export yet (they are saved at each import with Git storage connected).', failed: true } : { text: result.applied ? `Loaded the results saved to Git (${formatDateTime(result.fetchedAt)}).` : `The results here are already the latest in Git (${formatDateTime(result.fetchedAt)}).` }
      } catch (failure) { return { text: `Load from Git failed: ${failure instanceof Error ? failure.message : String(failure)}`, failed: true } }
    })
  }
  const source = windchill.sources.find((entry) => entry.viewId === view.id), status = windchill.status[view.id]
  const columns = source?.columns.length ? source.columns : view.columns
  const reading = useWindchillReading(view, source?.rows ?? noRows, columns)
  const rows = (source?.rows ?? []).filter((row) => !search.trim() || columns.some((column) => windchillCell(row, column).toLowerCase().includes(search.trim().toLowerCase())))
  // UI-07…12: the raw rows follow the table default; a date written by Windchill ("27-Oct-2026 09:15") is exported as a date-time.
  const rawColumns: DataColumn<Record<string, unknown>>[] = columns.map((column) => ({ id: column, label: column, value: (row) => windchillDateValue(windchillCell(row, column)), render: (row) => windchillCell(row, column) }))
  // QV-48: a small main action (↻ import a newer file, or refresh a search) and the rest in a ⋯ menu.
  const importError = (text: string) => { if (text) recordJob(`windchill:${view.id}`, `Import Windchill export · ${shown}`, { text, failed: true }) }
  async function replaceWith(text: string, fileName: string) {
    await replaceExport(windchill, view, { text, name: fileName }, git?.connected ? () => git.pullWindchillOne(view.id) : undefined)
  }
  const primary = view.exportFile ? <ExportFileButton label="↻" title="Import newer export" blocked={blocked} className="primary" onFile={replaceWith} onError={importError} />
    : <button type="button" className="primary" aria-label={source ? 'Refresh from Windchill' : 'Fetch from Windchill'} title={source ? 'Refresh from Windchill' : 'Fetch from Windchill'} disabled={status?.state === 'busy'} onClick={() => void windchill.fetchView(view.id)}>↻{status?.state === 'busy' ? <small>Searching…</small> : null}</button>
  // CON-108: ⋯ → Upload latest export… replaces this page's results with a newer export file (the same as ↻), named so
  // it is found; the page, its name and its setup (Standard / ECP) stay.
  const uploadInput = useRef<HTMLInputElement>(null)
  const [guide, setGuide] = useState(false)
  const upload = view.exportFile ? <input ref={uploadInput} type="file" hidden aria-label={`Upload latest export: ${shown}`} accept=".csv,.txt,text/csv,text/plain" onChange={(event) => {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    void readExportFile(file).then((text) => replaceWith(text, file.name)).catch((failure: unknown) => importError(failure instanceof Error ? failure.message : 'The file could not be read.'))
  }} /> : null
  const menu = [...(view.exportFile ? [{ key: 'upload', label: 'Upload latest export…', disabled: Boolean(blocked), title: blocked || undefined, onClick: () => uploadInput.current?.click() }] : []), ...(view.exportFile && git?.connected ? [{ key: 'guide', label: 'How to export…', onClick: () => setGuide(true) }] : []), ...(git?.connected ? [{ key: 'git', label: 'Load from Git', disabled: loading, onClick: loadFromGit }] : []), ...(view.exportFile && !otherView?.other ? [{ key: 'remove', label: 'Remove this export…', danger: true, onClick: async () => { if (await askConfirm({ eyebrow: 'WINDCHILL · EXPORTS', title: 'Remove this Windchill export?', body: `The Windchill export “${shown}” is removed here and not loaded from Git again. Its copy in Git stays: other computers keep it. To get it back, import the file again.`, action: 'Remove export', danger: true })) windchill.removeView(view.id) } }] : [])]
  // CON-118: an export under Other views has Delete this export… (its files in Git too) in place of Remove this export….
  const exportActions = useExportActions(view, windchill, git, otherView)
  // (2) QV-64: the releases (ECP: projects) with a document dated in the header month, as the Releases table lists
  // them; Supported counts the same releases, as Pulse Check's Supported line does for a Windchill stream. Completed is
  // left out: an export has no completion event (no signature, milestone or Release Notes rule), only document dates.
  const { result } = reading, project = Boolean(windchillOptionsForView(view).project), noun = project ? 'project' : 'release'
  // CMR-11: S&S IT leaves out the documents counted for Content / Model Releases; ⓘ says how many.
  const excludeModels = windchillOptionsForView(view).excludeModels
  const inMonth = !month || !source ? 0 : span ? releasesInRange(result.releases, result.dateColumn, span).length : releasesInMonth(result.releases, month).length
  const label = span ? period.shown.label : monthName(month ?? '')
  const dated = Boolean(result.dateColumn), automatic = reading.source === 'auto' && !reading.nameColumn && !reading.locationColumn
  const counted = (hint: string) => dated ? { value: inMonth, hint } : { value: '—', hint: 'No date column in the export' }
  const counts = source && month ? <ReleaseCounts month={month} {...(span ? { period: label, about: period.about } : {})}
    releases={counted(`The ${noun}s the Releases table lists for the month`)}
    supported={counted(`Each ${noun} with a document dated in the month, ${automatic ? 'as Pulse Check counts it' : 'with the Read from and column chosen below; Pulse Check reads the export on Automatic'}`)}
    counted={<ul><li><strong>Releases in {label}</strong>: each {noun} with a document whose {result.dateColumn ? `“${result.dateColumn}”` : 'date'} is in the month (UTC), read from the {result.source === 'location' ? 'Location' : 'document names'}.</li><li><strong>Supported</strong>: the same {noun}s — Pulse Check and the Monthly pack count every {noun} of a Windchill stream with a document dated in the month as supported (with Read from on Automatic).</li><li><strong>Completed</strong> is not counted: the export has no completion event (no signature, milestone or Release Notes rule), only the documents' dates.</li>{!dated && <li>The export has no date column (a column named like Last Modified, Modified, Released or Date), so nothing can be counted for a month.</li>}{excludeModels && <li>{result.excluded} document{result.excluded === 1 ? '' : 's'} in the folder {excludeModels.folders.join(', ')} at level {excludeModels.level} count for {labelOf(modelStream())}, not here (CMR-11): each document is counted in one stream.</li>}</ul>} /> : null
  // ⋯ → About this source… (QV-70): the Git copy of the results (saved, unchanged); a failed save to Git stays on the page as a warning.
  const about = gitNote && gitNote.tone !== 'error' ? <p>{gitNote.text}</p> : undefined
  // QV-73: the source bar on the row of the page actions (⚙ last); the import form and the warnings under that row.
  return <Page className="release-page" actions={settingsGear ?? undefined} bar={<ReleaseSourceBar name={shown} source={view.exportFile ? `Windchill export ${view.exportFile}` : view.entitySet}
      fetched={source ? `${source.rows.length} results · ${view.exportFile ? 'imported' : 'fetched'} ${formatDateTime(source.fetchedAt)}${source.fromGit ? ' (desktop app, via Git)' : ''}` : undefined}
      about={about} period={source && month ? period.bar : monthField} primary={primary} menu={menu} last={exportActions.items} />}>
      {upload}
      <WriteBlocked reason={blocked} />
      {source && month && period.notice}
      {!view.exportFile && <WindchillImport view={view} windchill={windchill} blocked={blocked} />}
      {/* Warnings about the data shown (§8): the last fetch failed, so the results are older; the Git copy is not saved. */}
      {source && status?.state === 'error' && <Notice tone="warning">Not refreshed: {status.message} The results shown are from {formatDateTime(source.fetchedAt)}.</Notice>}
      {gitNote?.tone === 'error' && <Notice tone="warning">{gitNote.text}</Notice>}
    {counts}
    {!source ? <Panel><EmptyState title={`“${shown}” has not been fetched yet.`} detail="Fetch it from Windchill, or Open in browser, save the results (Ctrl+S) or copy them, then Import file or Paste results. Results saved to Git from another computer also appear here." /></Panel>
      // QV-47: the consolidation (the releases; ECP's projects) and the source data (the imported rows) are two tabs of the page.
      : <ResultTabs id={`wc:${view.id}`} rawCount={source.rows.length} main={<WindchillReleasesPanel view={view} rows={source.rows} columns={columns} git={git} month={month} scope={period.shown.kind === 'all' ? 'all' : 'month'} range={span} periodName={label} board={board} reading={reading} blocked={blocked} onSetup={view.exportFile ? (setup) => windchill.setSetup(view.id, setup) : undefined} />} raw={<TablePanel><DataTable id={`wc:${view.id}`} columns={rawColumns} rows={rows} rowKey={(_, index) => String(index)} exportName={view.name}
        toolbar={<>{!view.exportFile && <Pill tone="info">{view.filters.length} filter{view.filters.length === 1 ? '' : 's'}</Pill>}<input className="search" aria-label={`Search ${shown}`} placeholder="Search all columns" value={search} onChange={(event) => setSearch(event.target.value)} /></>}
        status={`${rows.length} of ${source.rows.length}`} /></TablePanel>} />}
    {exportActions.dialog}
    {guide && git && <ExportGuideDialog view={view} windchill={windchill} git={git} onClose={() => setGuide(false)} />}
  </Page>
}
const noRows: Record<string, unknown>[] = []

// CON-275: ⋯ → How to export…: the guide of this export as saved in Git.
function ExportGuideDialog({ view, windchill, git, onClose }: { view: WindchillView; windchill: WindchillWorkspace; git: GitStorage; onClose: () => void }) {
  const setup = useReminder(git)
  return <WindchillGuideDialog view={view} guide={setup?.file.exports[view.id]} windchill={windchill} git={git} onClose={onClose} />
}

// Chooses an export file and hands its text on; a file that is not an export is reported.
function ExportFileButton({ label, onFile, onError, title, className = 'primary', blocked = '' }: { blocked?: string; label: string; onFile: (text: string, fileName: string) => void | Promise<void>; onError: (message: string) => void; title?: string; className?: string }) {
  return <FileButton label={label} name={title} inputLabel={title} title={blocked || title} disabled={Boolean(blocked)} className={className} accept=".csv,.txt,text/csv,text/plain" onFile={(file) => {
    if (!file) return
    onError('')
    void readExportFile(file).then((text) => onFile(text, file.name)).catch((failure: unknown) => onError(failure instanceof Error ? failure.message : 'The file could not be read.'))
  }} />
}

// Release Details → Import Windchill export: a search run in Windchill and exported as CSV becomes a page here.
// Opened from a stream not imported yet ("＋ ECP"), the Name is that stream's, so the export becomes its page (CON-85).
// The Logic dropdown (CON-87): Standard reads releases (S&S IT's rules); ECP reads projects "<number> <name>" from the
// Location folder chosen under "Project details at" (2nd, 3rd…); several ECP exports each get their own name.
export function WindchillExportImport({ windchill, git, onImported, stream = '' }: { windchill: WindchillWorkspace; git?: GitStorage; onImported: (id: string) => void; stream?: string }) {
  // ECP and a custom stream "Like ECP" (STR-03) start on the ECP logic.
  const [name, setName] = useState(stream)
  const [logic, setLogic] = useState<WindchillLogic>(streamNamed(stream)?.project ? 'ecp' : 'standard')
  const [projectLevel, setProjectLevel] = useState(2)
  const [error, setErrorText] = useState('')
  // An import that fails stays in the form above its button until fixed (§8) and is a Background jobs entry too.
  const setError = (text: string) => { setErrorText(text); if (text) recordJob('windchill-import', `Import Windchill export · ${labelForView(name.trim() || stream, 'windchill') || 'new export'}`, { text, failed: true }) }
  const loading = useSyncExternalStore(subscribeJobs, () => isRunning('windchill-git:all'))
  // Restore every export saved to Git (e.g. on a new computer): missing ones are added, newer results replace older.
  // QV-63: a Background job; its result names what was loaded.
  function loadAll() {
    if (!git) return
    runInBackground('windchill-git:all', 'Load all Windchill exports from Git', async (progress) => {
      progress('Loading from Git…')
      try {
        const result = await git.pullWindchill()
        windchill.reload()
        return { failed: result.failed.length > 0, text: result.files ? `${result.files} export${result.files === 1 ? '' : 's'} in Git; ${result.applied.length ? `newer results loaded for ${result.applied.join(', ')}` : 'the results here are already up to date'}.${result.added ? ` ${result.added} added to Release Details.` : ''}${result.failed.length ? ` Not readable: ${result.failed.join(', ')}.` : ''}` : 'No Windchill exports saved in Git yet.' }
      } catch (failure) { return { text: `Load from Git failed: ${failure instanceof Error ? failure.message : String(failure)}`, failed: true } }
    })
  }
  return <Panel className="connection-panel" eyebrow="RELEASE DETAILS" title={stream ? `Import the ${streamLabel(stream)} export` : 'Import a Windchill export'} info="Export a Windchill search to CSV, then import it here. With Git storage it is saved for everyone.">
    <div className="connection-form">
      <label>Logic<select value={logic} onChange={(event) => setLogic(event.target.value as WindchillLogic)}><option value="standard">Standard (releases, e.g. {streamLabel('S&S IT')})</option><option value="ecp">{streamLabel('ECP')} setup (projects)</option></select></label>
      {logic === 'ecp' && <label>Project details at<select value={projectLevel} onChange={(event) => setProjectLevel(Number(event.target.value))}>{projectLevels.map((level) => <option key={level} value={level}>{level}{level === 2 ? 'nd' : level === 3 ? 'rd' : 'th'} folder of the Location</option>)}</select></label>}
      <label>Name<input value={name} onChange={(event) => setName(event.target.value)} placeholder={logic === 'ecp' ? 'e.g. ECP - Type 1' : 'e.g. GSS_BST released documents (default: the file name)'} /></label>
      <div className="connection-actions"><ExportFileButton label="Choose CSV export…" onFile={(text, file) => { onImported(windchill.importExport(text, file, exportNameNote, name, undefined, { logic, ...(logic === 'ecp' ? { projectLevel } : {}) })); setName(stream) }} onError={setError} />{git?.connected && <button type="button" className="ghost" disabled={loading} onClick={loadAll}>Load all exports from Git</button>}{loading && <small className="muted" role="status">Loading from Git… (Background jobs)</small>}</div>
    </div>
    {error && <Notice tone="error">{error}</Notice>}
    {logic === 'ecp' ? <p className="muted">{streamLabel('ECP')}: each project is the Location’s {projectLevel}{projectLevel === 2 ? 'nd' : projectLevel === 3 ? 'rd' : 'th'} folder, "Project number Project name". Start the export’s name with “ECP”, e.g. "ECP - Type 1" (shown as “{streamLabel('ECP')} - Type 1”).</p>
      : stream && <p className="muted">Saved as <strong>{name.trim() || stream}</strong>: keep the name starting with “{stream}” so that the export is the {streamLabel(stream)} page, Pulse Check and Monthly pack use it.</p>}
    <p className="muted">CSV or tab-separated text. Excel files: open them and save as CSV first.</p>
  </Panel>
}
