import { useEffect, useMemo, useState } from 'react'
import { FileButton, Modal, Notice, Panel, SaveQueueStatus, SettingsSummary, TablePanel, WriteBlocked } from './ui'
import { DataTable, type DataColumn } from './DataTable'
import { recordJob } from '../backgroundJobs'
import { downloadPptx } from '../download'
import { builtInDeckTemplate, checkDeckTemplate, deckPlaceholders, maxDeckTemplateBytes, meetingTemplateFile, type DeckPlaceholder, type SlideReport } from '../piMeetingPptx'

// PIR-110, PIR-111, PIR-118, PIR-159, PIR-160: Admin → Feature & PI setup → PI Review form → Meeting presentation → the PowerPoint template of
// Download .pptx (PI Review). Like the Monthly pack's template (PCK-08): a .pptx uploaded here is checked, then kept only in
// the private Storage repository (pi-meeting-template.pptx), never in the app; Replace template… and Remove template (a
// confirmation naming what changes); History in GitHub. Only the holders of "PI Review: set up the review form" with a Git
// token that can save change it (block: the PI Review form's reason, PIR-31) — the rest read the summary. The results go
// to Background jobs; a warning about the stored template (unknown placeholders) stays on the panel. The placeholders are
// listed in a table below (the one list, deckPlaceholders). PIR-110 (changed 30 Nov 2026, KB-220, KB-221, KB-227): Upload / Replace
// template… is the panel's action (a real button, FileButton), the reason line under it says why it is disabled (also
// while saving), and the texts name every use of the template — Download .pptx, Conduct PI Meeting (with its Git copy)
// and Open PI Meeting (PIR-167…PIR-173).
export interface DeckTemplateGit {
  connected: boolean; isSample: boolean; config: { owner: string; repo: string } | null
  readMeetingTemplate: () => Promise<Uint8Array | null>
  writeMeetingTemplate: (bytes: Uint8Array | null, commitMessage: string) => Promise<{ commitUrl?: string; keptNewer?: boolean }>
  meetingTemplateHistory: string
  queueState: (file: string) => { waiting: number; failed: number }
  retryQueued: (file: string) => Promise<unknown> | void
}
type Stored = { state: 'unknown' | 'loading' | 'none' | 'present' | 'error'; size?: number; warnings?: string[]; error?: string; report?: SlideReport[] }
const jobKey = 'pireview:meeting-template', jobLabel = 'PI Review Meeting template'
const kb = (bytes = 0) => `${Math.max(1, Math.round(bytes / 1024))} KB`
// PM-12 (KB-221): every place the template's look is used — not the .pptx only (PIR-167…PIR-173).
const builtInUse = 'Download .pptx, Conduct PI Meeting (and its copy in Git) and Open PI Meeting use the built-in look'

// PIR-197: fields — the PI Review form's fields, so a {Field:Name} naming none of them is warned about.
export function PiDeckTemplatePanel({ git, block, accent, fields }: { git?: DeckTemplateGit; block: string; accent?: string; fields?: readonly { id: string; label: string }[] }) {
  // The fields as one key: the stored template is checked again when the form's labels change, not on every render.
  const fieldKey = JSON.stringify(fields?.map((field) => [field.id, field.label]) ?? null)
  const formFields = useMemo(() => (JSON.parse(fieldKey) as [string, string][] | null)?.map(([id, label]) => ({ id, label })), [fieldKey])
  // The template as last read or saved, for the read round it belongs to (a new round: loading).
  const [result, setResult] = useState<Stored & { round: number }>({ state: 'unknown', round: -1 })
  const [busy, setBusy] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [round, setRound] = useState(0)
  const connected = Boolean(git?.connected && !git.isSample), read = git?.readMeetingTemplate
  const stored: Stored = !connected ? { state: 'unknown' } : result.round === round ? result : { state: 'loading' }
  const setStored = (value: Stored) => setResult({ ...value, round })
  useEffect(() => {
    if (!connected || !read) return
    let live = true
    read().then(async (bytes) => {
      if (!live) return
      if (!bytes) { setResult({ state: 'none', round }); return }
      const check = await checkDeckTemplate(bytes, undefined, formFields)
      if (live) setResult({ state: 'present', size: bytes.length, warnings: [...check.problems, ...check.warnings], report: check.report, round })
    }, (failure: unknown) => { if (live) setResult({ state: 'error', error: failure instanceof Error ? failure.message : String(failure), round }) })
    return () => { live = false }
  }, [connected, read, round, formFields])
  // PIR-110: upload (or replace) — checked first (.pptx only, size cap, the safety checks, three slides); refused with the
  // reason, else saved to Storage; the warnings stay on the panel.
  async function upload(file: File | undefined) {
    if (!file || !git || block) return
    setBusy(true)
    try {
      if (file.size > maxDeckTemplateBytes) throw new Error(`${file.name} is larger than ${maxDeckTemplateBytes / 1024 / 1024} MB.`)
      const bytes = new Uint8Array(await file.arrayBuffer())
      const check = await checkDeckTemplate(bytes, file.name, formFields)
      if (check.problems.length) throw new Error(`${file.name} is not saved: ${check.problems.join(' ')}`)
      const result = await git.writeMeetingTemplate(bytes, stored.state === 'present' ? 'Replace PI Review Meeting template' : 'PI Review Meeting template')
      if (result.keptNewer) { recordJob(jobKey, jobLabel, { text: 'Not replaced: a newer template saved by someone else is in Storage and is kept.', failed: true }); setRound((value) => value + 1); return }
      setStored({ state: 'present', size: bytes.length, warnings: check.warnings, report: check.report })
      recordJob(jobKey, jobLabel, { text: `${file.name} saved to Storage as ${meetingTemplateFile}.${check.warnings.length ? ` ${check.warnings.join(' ')}` : ''}` })
    } catch (failure) { recordJob(jobKey, jobLabel, { text: failure instanceof Error ? failure.message : String(failure), failed: true }) }
    finally { setBusy(false) }
  }
  async function remove() {
    if (!git || block) return
    setBusy(true)
    try {
      const result = await git.writeMeetingTemplate(null, 'Remove PI Review Meeting template')
      if (result.keptNewer) recordJob(jobKey, jobLabel, { text: 'Not removed: a newer template saved by someone else is in Storage and is kept.', failed: true })
      else { setStored({ state: 'none' }); recordJob(jobKey, jobLabel, { text: `Template removed from Storage: ${builtInUse}.` }) }
    } catch (failure) { recordJob(jobKey, jobLabel, { text: failure instanceof Error ? failure.message : String(failure), failed: true }) }
    finally { setBusy(false); setRemoving(false) }
  }
  const where = git?.config ? `${git.config.owner}/${git.config.repo}` : 'the data repository'
  const templateText = !connected ? `Not read: Git storage is not connected (or sample data is loaded) — ${builtInUse}.`
    : stored.state === 'present' ? `In Storage (${kb(stored.size)}), ${meetingTemplateFile} in ${where}` : stored.state === 'none' ? `None: ${builtInUse}` : stored.state === 'error' ? `Could not be read: ${stored.error}` : <span role="status">Loading the template…</span>
  // PM-85: the visible reason says why the button is disabled — the missing right, or a save running.
  const why = block || (busy ? 'Saving the template to Git — see Background jobs.' : '')
  const uploadLabel = stored.state === 'present' ? 'Replace template…' : 'Upload template…'
  return <>
    <Panel className="admin-section pir-deck-template" eyebrow="PI REVIEW" title="Meeting template (PowerPoint)"
      action={<FileButton label={uploadLabel} inputLabel="Upload a PI Review Meeting template (.pptx)" accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation" disabled={Boolean(why)} title={why || undefined} onFile={(file) => void upload(file)} />}
      info={<>
      <p><strong>Download .pptx</strong> on PI Review builds the PI Review Meeting as a PowerPoint deck from this template; <strong>Conduct PI Meeting</strong> (and its copy in Git) and <strong>Open PI Meeting</strong> take the template’s look for the HTML deck too. Meetings already saved in Git keep the look they were built with. The first three slides of the .pptx are the layouts: <strong>slide 1 the Title</strong>, <strong>slide 2 the person divider</strong> (one per Assigned To), <strong>slide 3 the Feature slide</strong> (one per Feature). A template of more than three slides gives its <strong>last slide</strong> as the deck’s closing slide (copied as it is, its placeholders filled); the slides between are ignored. Type the placeholders of the table below into their text boxes; long text shrinks to fit its box; a box holding {'{Learnings}'} or {'{Struggles}'} without a fill of its own gets the Learnings or Struggles colour.</p>
      <p>Every other slide (Agenda, Summary, the analytics slides, Themes …) is written as PowerPoint text and tables on the Feature slide’s layout (its background and title). Charts are not drawn in PowerPoint: their table carries the figures. Every slide but the title gets the slide number and the Org name — from {'{SlideNo}'} and {'{OrgName}'} on the slide, else the layout’s footer, else the corners.</p>
      <p>The file is kept only in Storage, never in the app; a .pptm (macros), a file over {maxDeckTemplateBytes / 1024 / 1024} MB and one that is not safe to read are refused. Pictures, objects, video and audio linked from outside the file are removed from every deck (the panel names them after the upload), so opening a deck fetches nothing; hyperlinks in the text are kept. Without a template the built-in layout is used — Download built-in template gives it as a starting point.</p>
    </>}>
      <WriteBlocked reason={why} />
      {stored.state === 'present' && stored.warnings?.length ? <Notice tone="warning">{stored.warnings.join(' ')}</Notice> : null}
      <SettingsSummary rows={[
        ['Template', templateText],
        ['Layouts', 'Slide 1: Title · slide 2: person divider · slide 3: Feature slide · last slide (of more than three): closing slide'],
      ]} />
      {git && <SaveQueueStatus state={git.queueState(meetingTemplateFile)} onRetry={() => void git.retryQueued(meetingTemplateFile)} />}
      <div className="button-row">
        {stored.state === 'present' && <button type="button" className="text-button danger-text" disabled={Boolean(why)} title={why || undefined} onClick={() => setRemoving(true)}>Remove template</button>}
        <button type="button" className="text-button" onClick={() => downloadPptx(builtInDeckTemplate({ accent }), 'pi-meeting-built-in-template.pptx')}>Download built-in template</button>
        {git?.meetingTemplateHistory && stored.state === 'present' && <a className="text-button" href={git.meetingTemplateHistory} target="_blank" rel="noreferrer">History in GitHub</a>}
      </div>
      {removing && <Modal eyebrow="PI REVIEW · TEMPLATE" title="Remove the meeting template?" onClose={() => setRemoving(false)} form={false} restoreFocus={() => document.querySelector<HTMLElement>('.pir-deck-template .panel-heading > button')}>
        <p>This removes {meetingTemplateFile} from Storage ({where}) for everyone. Then {builtInUse}; meetings already saved in Git keep the look they were built with, and the file stays in the repository’s history.</p>
        <div className="modal-actions">
          <button type="button" className="ghost" onClick={() => setRemoving(false)}>Cancel</button>
          <button type="button" className="danger-button" disabled={busy} onClick={() => void remove()}>Remove template</button>
        </div>
      </Modal>}
    </Panel>
    {stored.state === 'present' && stored.report && <TemplateCheckTable report={stored.report} />}
    <PlaceholderTable />
  </>
}

// PIR-190: the Template check — what the app read on each template slide it uses (after the upload and for the template
// in Storage): counts, the placeholders recognised and unknown (by name) and structure notes, never the slide's own text,
// so a screenshot of it can be shared. A slide where no text was found is named in a warning above the table.
const checkColumns: DataColumn<SlideReport>[] = [
  { id: 'role', label: 'Template slide', value: (row) => row.role },
  { id: 'slide', label: 'Slide in the file', value: (row) => row.slide, align: 'right' },
  { id: 'shapes', label: 'Shapes', value: (row) => row.shapes, align: 'right' },
  { id: 'textBoxes', label: 'Text boxes', value: (row) => row.textBoxes, align: 'right' },
  { id: 'tableCells', label: 'Table cells', value: (row) => row.tableCells, align: 'right' },
  { id: 'paragraphs', label: 'Paragraphs with text', value: (row) => row.paragraphs, align: 'right' },
  { id: 'known', label: 'Placeholders recognised', value: (row) => row.known.map((name) => `{${name}}`).join(' ') || '—' },
  { id: 'unknown', label: 'Unknown placeholders', value: (row) => row.unknown.map((name) => `{${name}}`).join(' ') || '—' },
  { id: 'notes', label: 'Structure notes', value: (row) => row.notes.join(' · ') },
]
export function TemplateCheckTable({ report }: { report: SlideReport[] }) {
  const empty = report.filter((row) => !row.paragraphs)
  return <TablePanel title="Template check" count={`${report.length} template slides`} info="What the app read on each slide of the template it uses — the Title, the person divider, the Feature slide and the closing slide, numbered in the file's slide order: shapes, text boxes, table cells, paragraphs with text, the placeholders recognised and the unknown ones, and how the file is written (namespace prefixes, Strict Open XML, groups, AlternateContent, placeholders placed by the layout). It never shows the slides' own text, so a screenshot of it can be shared.">
    {empty.length ? <Notice tone="warning">No text was found on {empty.map((row) => `the ${row.role} slide (slide ${row.slide})`).join(', ')}: it is drawn without text. Check that its text is typed into text boxes, tables or placeholders of that slide, save it as a PowerPoint Presentation (.pptx) and upload it again.</Notice> : null}
    <DataTable id="pireview:deck-template-check" columns={checkColumns} rows={report} rowKey={(row) => `${row.role}-${row.slide}`} exportName="PI Review Meeting template check" empty="No template slides checked." />
  </TablePanel>
}

// PIR-111: the placeholders as a reference table.
const placeholderColumns: DataColumn<DeckPlaceholder>[] = [
  { id: 'name', label: 'Placeholder', value: (row) => `{${row.name}}` },
  { id: 'layout', label: 'Slide', value: (row) => row.layout },
  { id: 'filled', label: 'Filled with', value: (row) => row.filled },
]
export function PlaceholderTable() {
  return <TablePanel title="Template placeholders" count={`${deckPlaceholders.length} placeholders`} info="The placeholders of the PI Review Meeting template, typed into the text of its first three slides (and of its closing slide). The ones of “Every slide” work on all of them; an unknown placeholder is left as written and named after the upload.">
    <DataTable id="pireview:deck-placeholders" columns={placeholderColumns} rows={[...deckPlaceholders]} rowKey={(row) => row.name} exportName="PI Review Meeting template placeholders" empty="No placeholders." />
  </TablePanel>
}
