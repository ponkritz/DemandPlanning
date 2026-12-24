import { setupOf } from '../piReviewSetup'
import { useContext, useMemo, useState } from 'react'
import { Modal, Notice, Panel, RequiredLegend, RequiredMark, SettingsSummary, WriteBlocked } from './ui'
import { ReleaseSettingsContext } from '../useStreamEpics'
import { allStreams, labelOf, sameStream, streamLabel } from '../streams'
import { meetingStreamEpics } from '../piMeetingSources'
import { MultiSelect } from './MultiSelect'
import { SearchSelect } from './SearchSelect'
import { colourNotesNote, defaultRepeatCarryPis, maxRepeatSkipTag, fieldNotesNote, maxRepeatCarryPis, minRepeatCarryPis, repeatCarryPisOf, tickStream, defaultAccent, defaultLearningsColour, defaultStrugglesColour, colourProblem, contrastRatio, deckText, defaultGeneralName, defaultLongRunning, defaultMeetingSettings, defaultPiTitle, defaultTitleDate, discussionColourProblem, epicOrderLabel, fillPlaceholders, generalProblem, groupLabel, groupStreamsFor, epicPageProblem, maxEpicPages, maxEpicPageTitle, type EpicPage, streamsOfGroup, withGroupStreams, groupNotesNote, groupProblem, isHexColour, maxAgenda, maxFooter, maxGroupName, maxGroups, maxLongRunning, maxShortName, maxSubtitle, maxTeam, maxTitle, meetingPlaceholders, meetingDraftOf, groupDividerCountsHelp, groupDividerCountsLabel, meetingSettingsChanges, meetingSettingsProblems, withGroupDividerCounts, monthsLabel, oldPiLimitsNote, slideNotesNote, titlePageFields, usesTitlePage, type EpicOrder, type GeneralGroup, type MeetingGroup, type MeetingSettings, type TitlePageKey, type TitleTheme, withDefaultFlow } from '../piMeetingSettings'
import { completeHidden, completeOrder, defaultSlideOrder, moveKind, sameOrder, slideKindLabel, slideKindNote, type SlideKind } from '../piMeetingSlides'
import type { PiFormStore } from '../usePiFormSetup'
import type { AzureWorkItem } from '../domain'

// PIR-58…PIR-62: PI Review → Setup → Meeting presentation — the settings of the PI Review
// Meeting file (piMeetingSettings.ts), saved with the PI Review form setup in Git (pi-review-form.json, schema 2). A
// summary of the saved values (UI-STANDARDS §3) and Edit meeting presentation… opening the form in a pop-up, disabled
// with the reason for everyone without "PI Review: set up the review form" and in View as, with the sample, without Git
// (the reasons of the PI Review form, PIR-31) — they read it only. PIR-85: the long-running limits are months; a file
// still holding the PI-based ones of PIR-57 shows a one-line note (they are not used) until saved again.
// PIR-86…PIR-90, PIR-96, PIR-97, SET-39, SET-42: the groups are set in Admin → PI Review
// setup → Teams (PiGroupsPanel below: a summary and Edit teams…, the same rights and reasons, the same file and save): a pop-up
// with a small table of the groups (order ↑ ↓, Edit…, Remove), the built-in General / Misc row last (Edit… only: its
// name and the Epics ticked for it) and ＋ Add team… (a pop-up: name, short name, Epics — an Epic of another group
// cannot be ticked, with why). Entries of the file left out show a note there. The Meeting presentation keeps a one-line
// link to it and the Agenda sentence (in Edit meeting presentation…).
// PIR-125: the colours are chosen with the browser's colour picker (an <input type="color">, always #rrggbb);
// a colour from the file that is not #rrggbb opens the picker on the default.
const pickable = (value: string, fallback: string) => /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : fallback
// PIR-100: the discussion colours (Learnings, Struggles) in Edit meeting presentation…, refused below 4.5:1 with the
// slide text, with the reason.
// PIR-104…PIR-107: the title page (Org name, PI name and number, QMS, Author, Dept, Date — the Title and Subtitle while
// they are empty), the footer (n / N left, the optional centre text, the Org name right) and the Slides list (↑ ↓
// to reorder a slide kind, named "Move {kind} up / down" (UI-STANDARDS §6) — as the Arrange slides list —, a Show tick box
// per kind; the Title fixed with the reason).
const example = { pi: 'PI 26.4', date: '26 Nov 2026', time: '14:30 CET', builtBy: 'Rita Gomez', team: '' }

// PIR-104: the help under each title-page field.
const titleHelp: Partial<Record<TitlePageKey, string>> = {
  orgName: 'Above the PI name; also at the right corner of every footer. E.g. “Quality Engineering Org”.',
  piTitle: `The title of the slide; default “${defaultPiTitle}”.`,
  qms: 'One line, e.g. a document number of the quality system.',
  titleDate: `Default “${defaultTitleDate}” (the build’s date).`,
}

const useKnownEpics = (items: AzureWorkItem[]) => useMemo(() => items.filter((item) => item.workItemType === 'Epic').map((item) => item.id), [items])
// PIR-239, PIR-240: the scope of Repeat carry-overs as the summary names it.
const repeatScope = (settings: MeetingSettings, epicTitle: (id: number) => string) => { const epics = settings.repeatEpics ?? [], tag = settings.repeatSkipTag ?? ''; return `${epics.length ? `${epics.length} Epic${epics.length === 1 ? '' : 's'}: ${epics.map(epicTitle).join(', ')}` : 'all Epics'}${tag ? `; Features tagged “${tag}” left out` : ''}` }
const useEpicTitle = (items: AzureWorkItem[]) => useMemo(() => { const titles = new Map(items.filter((item) => item.workItemType === 'Epic').map((item) => [item.id, item.title])); return (id: number) => titles.get(id) ? `${titles.get(id)} (#${id})` : `Epic #${id}` }, [items])
const saver = (store: PiFormStore, by: string) => async (next: MeetingSettings, changes: string[]) => { await store.save({ ...setupOf(store), meeting: next, changedAt: `${new Date().toISOString().slice(0, 19)}Z`, ...(by ? { changedBy: by } : {}) }, `PI Review Meeting presentation: ${changes.join(', ')}`) }

// PIR-280: the Conduct PI Meeting pop-up saves its one tick with this — the editor's own saver (same store, same commit by
// name, same merge with a save made meanwhile, GIT-17) and the editor's change-log rule; no second save path.
export async function saveGroupDividerCounts(store: PiFormStore, by: string, value: boolean) {
  const { next, changes } = withGroupDividerCounts(setupOf(store).meeting ?? defaultMeetingSettings(), value)
  if (!changes.length) return false
  await saver(store, by)(next, changes)
  return true
}

// PIR-104: the title slide as the summary and the preview name it — the title-page fields filled (empty ones left out),
// else the Title and Subtitle.
const titlePageText = (settings: Pick<MeetingSettings, TitlePageKey>, values: typeof example) => titlePageFields.map((field) => fillPlaceholders(settings[field.key] ?? '', values)).filter(Boolean).join(' · ')
const titleSummary = (settings: MeetingSettings) => usesTitlePage(settings) ? titlePageText(settings, example) : `${fillPlaceholders(settings.title, example)}${settings.subtitle ? ` · ${fillPlaceholders(settings.subtitle, example)}` : ''}`
// PIR-106: the slides as the summary names them.
function slidesSummary(settings: MeetingSettings) {
  const order = completeOrder(settings.slideOrder ?? defaultSlideOrder), hidden = completeHidden(settings.hiddenSlides ?? [])
  const shape = sameOrder(order, defaultSlideOrder) ? 'The default order' : `Own order: ${order.filter((kind) => !hidden.includes(kind)).map((kind) => slideKindLabel[kind]).join(', ')}`
  return `${shape}${hidden.length ? `; hidden: ${hidden.map((kind) => slideKindLabel[kind]).join(', ')}` : '; every slide shown'}`
}

// SET-39, SET-42: onOpenGroups — the link "Groups: Groups tab →" (PI Review → Setup → Groups).
export function PiMeetingSettingsPanel({ store, block, by, items = [], onOpenGroups }: { store: PiFormStore; block: string; by: string; items?: AzureWorkItem[]; onOpenGroups?: () => void }) {
  const [editing, setEditing] = useState(false)
  const settings = setupOf(store).meeting ?? defaultMeetingSettings()
  const releaseSettings = useContext(ReleaseSettingsContext)
  const epicTitle = useEpicTitle(items)
  const knownEpics = useKnownEpics(items)
  const own = Object.entries(settings.longRunningMonths).sort((a, b) => Number(a[0]) - Number(b[0]))
  const save = saver(store, by)
  return <Panel className="admin-section pir-meeting-setup" eyebrow="PI REVIEW" title="Meeting presentation" info={<>
    <p>How the PI Review Meeting is built — <strong>Conduct PI Meeting</strong>, <strong>Open PI Meeting</strong> and <strong>Download .pptx</strong> (PI Review): the release-based streams whose releases and long-running Features it shows, when a Feature of those streams counts as long-running (a number of months since the Created Date, per Epic), the title slide and the footer of every slide, the colours (the accent and the backgrounds of the Learnings and Struggles), the order of the Epics on every per-Epic slide, the streams whose releases each team’s Releases slide counts, and the Agenda sentence above the teams (the teams themselves are set in PI Review → Setup → Teams).</p>
    <p>Placeholders in the title, subtitle and footer: {meetingPlaceholders.join(' ')} — {'{PI}'} is the PI’s number (“26.4”), {'{team}'} the team name below (else the Azure DevOps project). Saved with the PI Review form in Git; a meeting built after saving uses it.</p>
  </>}
    action={<button type="button" className="ghost" disabled={Boolean(block)} title={block || undefined} onClick={() => setEditing(true)}>Edit meeting presentation…</button>}>
    <WriteBlocked reason={block} />
    {settings.oldPiLimits && <Notice tone="warning">{oldPiLimitsNote}</Notice>}
    {settings.colourNotes?.length ? <Notice tone="warning">{colourNotesNote(settings.colourNotes)}</Notice> : null}
    {settings.slideNotes?.length ? <Notice tone="warning">{slideNotesNote(settings.slideNotes)}</Notice> : null}
    {settings.fieldNotes?.length ? <Notice tone="warning">{fieldNotesNote(settings.fieldNotes)}</Notice> : null}
    <SettingsSummary rows={[
      ['Release-based streams', settings.streams.length ? settings.streams.map(streamLabel).join(', ') : 'None ticked (the Releases slide says “No release-based streams chosen”)'],
      ['Long-running after (months)', `${monthsLabel(settings.longRunningMonthsDefault)} by default${own.length ? `; ${own.map(([epic, count]) => `${epicTitle(Number(epic))}: ${monthsLabel(count)}`).join('; ')}` : ''}`],
      ['Repeat carry-overs', `Carried forward in at least ${repeatCarryPisOf(settings)} PIs in a row, or long-running; ${repeatScope(settings, epicTitle)}`],
      ['Order Epics by', epicOrderLabel[settings.epicOrder]],
      ['Title slide', `${titleSummary(settings)} (${settings.titleTheme})`],
      ['Footer', `n / N (left) · ${fillPlaceholders(settings.footer, example) || 'no centre text'} · ${fillPlaceholders(settings.orgName ?? '', example) || 'no Org name'} (right); not on the title slide`],
      ['Slides', slidesSummary(settings)],
      ['Counts on team dividers', settings.groupDividerCounts ? 'Shown (In the PI, Created during the PI, Closed, Carried forward)' : 'Not shown'],
      ['Accent colour', <span key="accent" className="pir-accent"><span className="pir-swatch" aria-hidden="true" style={{ background: settings.accent }} />{settings.accent}</span>],
      ['Discussion colours', <span key="tones" className="pir-accent"><span className="pir-swatch" aria-hidden="true" style={{ background: settings.learningsColour }} />Learnings {settings.learningsColour} · <span className="pir-swatch" aria-hidden="true" style={{ background: settings.strugglesColour }} />Struggles {settings.strugglesColour}</span>],
      ['Team name', settings.team || '(the Azure DevOps project)'],
      ['Agenda sentence', `${fillPlaceholders(settings.agenda, example) || '(none)'}${settings.teams.length ? '' : ' (shown with teams only)'}`],
      ['Teams', onOpenGroups ? <button key="groups" type="button" className="text-button" onClick={onOpenGroups}>Teams →</button> : 'PI Review → Setup → Teams'],
      // PIR-290: the Per-Epic slides set up.
      ['Per-Epic slides', settings.epicPages?.length ? settings.epicPages.map((entry) => `${entry.title} (${epicOption(entry.epic, epicTitle)})`).join('; ') : 'None'],
      // PIR-284: each team's streams (the Releases slide of the team).
      ['Releases per team', settings.teams.length ? settings.teams.map((team) => { const streams = streamsOfGroup(settings, team.name); return `${team.name}: ${streams.length ? streams.map(streamLabel).join(', ') : 'no stream (no Releases slide)'}` }).join(' · ') : 'No teams (PI Review → Setup → Teams)'],
    ]} />
    {editing && <MeetingSettingsEditor settings={settings} blocked={block} streamEpics={(streams) => meetingStreamEpics(streams, releaseSettings)} epicTitle={epicTitle} knownEpics={knownEpics}
      onSave={async (next, changes) => { await save(next, changes); setEditing(false) }}
      onClose={() => setEditing(false)} />}
  </Panel>
}

// SET-39 (PIR-86, PIR-89, PIR-90, PIR-96, PIR-97): PI Review → Setup → Groups — Epic → Group: the groups in their
// order with their Epics (General / Misc last), the note of the entries left out, and Edit teams… (pireview.setup;
// disabled with the reason of the PI Review form otherwise, PIR-31). Saved in pi-review-form.json (meeting.teams,
// meeting.general).
export function PiGroupsPanel({ store, block, by, items = [] }: { store: PiFormStore; block: string; by: string; items?: AzureWorkItem[] }) {
  const [editing, setEditing] = useState(false)
  const settings = setupOf(store).meeting ?? defaultMeetingSettings()
  const general = settings.general ?? defaultMeetingSettings().general
  const epicTitle = useEpicTitle(items)
  const knownEpics = useKnownEpics(items)
  const save = saver(store, by)
  return <Panel className="admin-section pir-groups-setup" title="Teams" info="The teams of the PI Review Meeting in the order they present. A Feature belongs to the team of its Epic; General / Misc is last."
    action={<button type="button" className="ghost" disabled={Boolean(block)} title={block || undefined} onClick={() => setEditing(true)}>Edit teams…</button>}>
    <WriteBlocked reason={block} />
    {settings.teamNotes?.length ? <Notice tone="warning">{groupNotesNote(settings.teamNotes)}</Notice> : null}
    <SettingsSummary rows={[
      ['Teams', settings.teams.length ? [...settings.teams.map((team, at) => `${at + 1}. ${groupLabel(team)} (${team.epics.length} Epic${team.epics.length === 1 ? '' : 's'})`), `${settings.teams.length + 1}. ${generalSummary(general)}`].join(' · ') : 'None (no Agenda slide and no team dividers; the sections per person without team names)'],
      ...settings.teams.map((team): [string, string] => [groupLabel(team), team.epics.map(epicTitle).join(', ')]),
      ...(settings.teams.length ? [[general.name, general.include === true ? [...general.epics.map(epicTitle), 'every Epic in no team'].join(', ') : `Not included in the meeting (its Features are left out of the deck)`] as [string, string]] : []),
    ]} />
    {editing && <GroupsEditor settings={settings} blocked={block} knownEpics={knownEpics} epicTitle={epicTitle}
      onSave={async (next, changes) => { await save(next, changes); setEditing(false) }}
      onClose={() => setEditing(false)} />}
  </Panel>
}
// PIR-237: the same two editors opened from the confirmation before the PI Review Meeting is built (src/components/
// PiMeetingConfirm.tsx) — the same right and reason (block), the same Save to Git of pi-review-form.json and the same
// commit messages as PI Review → Setup; the pop-up stays open underneath and shows the values written.
export function PiGroupsEditorFor({ store, block, by, items = [], onClose }: { store: PiFormStore; block: string; by: string; items?: AzureWorkItem[]; onClose: () => void }) {
  const settings = setupOf(store).meeting ?? defaultMeetingSettings()
  const epicTitle = useEpicTitle(items)
  const knownEpics = useKnownEpics(items)
  const save = saver(store, by)
  return <GroupsEditor settings={settings} blocked={block} knownEpics={knownEpics} epicTitle={epicTitle} onSave={async (next, changes) => { await save(next, changes); onClose() }} onClose={onClose} />
}
export function PiMeetingSettingsEditorFor({ store, block, by, items = [], onClose }: { store: PiFormStore; block: string; by: string; items?: AzureWorkItem[]; onClose: () => void }) {
  const settings = setupOf(store).meeting ?? defaultMeetingSettings()
  const releaseSettings = useContext(ReleaseSettingsContext)
  const epicTitle = useEpicTitle(items)
  const knownEpics = useKnownEpics(items)
  const save = saver(store, by)
  return <MeetingSettingsEditor settings={settings} blocked={block} streamEpics={(streams) => meetingStreamEpics(streams, releaseSettings)} epicTitle={epicTitle} knownEpics={knownEpics} onSave={async (next, changes) => { await save(next, changes); onClose() }} onClose={onClose} />
}

// PIR-97: General / Misc as the summary names it.
const generalSummary = (general: GeneralGroup) => general.include !== true ? `${general.name} (not included in the meeting)` : `${general.name} (${general.epics.length ? `${general.epics.length} Epic${general.epics.length === 1 ? '' : 's'} and ` : ''}the Features of no team, last)`

function MeetingSettingsEditor({ settings, blocked, streamEpics, epicTitle, knownEpics, onSave, onClose }: { settings: MeetingSettings; blocked: string; streamEpics: (streams: string[]) => Record<string, number[]>; epicTitle: (id: number) => string; knownEpics: number[]; onSave: (next: MeetingSettings, changes: string[]) => Promise<void>; onClose: () => void }) {
  // PIR-85: the PI-based limits of an older file are dropped at this save (the note says so), so it can be saved as is.
  // PIR-90: so are the groups that could not be used; PIR-100: and the colours of the file that could not be used.
  // PIR-107: so are the slide order and the hidden slides of the file that could not be used (the default is shown).
  const [draft, setDraft] = useState<MeetingSettings>(() => meetingDraftOf(settings))
  const [busy, setBusy] = useState(false)
  const [tried, setTried] = useState(false)
  const [failure, setFailure] = useState('')
  const set = (change: Partial<MeetingSettings>) => { setDraft((current) => ({ ...current, ...change })); setFailure('') }
  const problems = meetingSettingsProblems(draft)
  // The groups' notes are not a change of this pop-up.
  const changes = meetingSettingsChanges({ ...settings, teamNotes: undefined }, draft)
  const epics = [...new Set(Object.values(streamEpics(draft.streams)).flat())].sort((a, b) => a - b)
  const streams = allStreams().map((stream) => stream.name)
  const colour = colourProblem(draft.accent, draft.titleTheme)
  const toneProblems = [discussionColourProblem('Learnings colour', draft.learningsColour), discussionColourProblem('Struggles colour', draft.strugglesColour)].filter(Boolean)
  const values = { ...example, team: draft.team || 'Project' }
  // PIR-290: the Per-Epic slides of the draft; page: the row being edited (-1: a new one).
  const pages = draft.epicPages ?? []
  const [pageAt, setPageAt] = useState<number | null>(null)
  const movePage = (at: number, step: number) => { const next = [...pages]; [next[at], next[at + step]] = [next[at + step], next[at]]; set({ epicPages: next }) }
  const pagesFull = pages.length >= maxEpicPages ? `At most ${maxEpicPages} Per-Epic slides.` : ''
  async function save() {
    setTried(true); setFailure('')
    if (blocked || problems.length || !changes.length) return
    setBusy(true)
    try { await onSave({ ...draft, repeatSkipTag: (draft.repeatSkipTag ?? '').trim() }, changes) } catch (error) { setFailure(error instanceof Error ? error.message : String(error)) } finally { setBusy(false) }
  }
  const why = blocked || (busy ? 'Saving to Git…' : !changes.length ? 'Nothing changed yet.' : tried && problems.length ? 'Fix the problems above first.' : '')
  const setLong = (epic: number, value: string) => { const next = { ...draft.longRunningMonths }; if (value === '') delete next[String(epic)]; else next[String(epic)] = Number(value); set({ longRunningMonths: next }) }
  const contrastHint = (value: string) => isHexColour(value) ? `Contrast with the slide text ${contrastRatio(value, deckText).toFixed(2)}:1 (at least 4.5:1).` : ''
  const page = usesTitlePage(draft), fill = (key: TitlePageKey) => fillPlaceholders(draft[key] ?? '', values)
  const meta = ([['Author', fill('author')], ['Dept', fill('dept')], ['Date', fill('titleDate')]] as const).filter(([, value]) => value)
  const order = draft.slideOrder, hidden = draft.hiddenSlides
  const setShown = (kind: SlideKind, shown: boolean) => set({ hiddenSlides: completeHidden(shown ? hidden.filter((entry) => entry !== kind) : [...hidden, kind]) })
  return <Modal title="Edit the meeting presentation" eyebrow="SETTINGS · PI REVIEW MEETING" wide onClose={() => { if (!busy) onClose() }}>
    <RequiredLegend />
    <div className="pir-meeting-editor">
      <section aria-label="Title slide and footer">
        <h3>Title page</h3>
        {titlePageFields.map((field) => <label key={field.key}>{field.label}<input aria-label={field.label} maxLength={field.max} value={draft[field.key] ?? ''} onChange={(event) => set({ [field.key]: event.target.value })} />{titleHelp[field.key] && <small>{titleHelp[field.key]}</small>}</label>)}
        <small>On the title slide in this order, each left out when empty; placeholders {meetingPlaceholders.join(' ')}. {page ? 'In use: the Title and Subtitle below are not shown.' : `While Org name, QMS, Author and Dept are empty and PI name and Date are “${defaultPiTitle}” and “${defaultTitleDate}” (or empty), the title slide shows the Title and Subtitle below.`}</small>
        <h3>Title and Subtitle (while the title page is not used)</h3>
        <label><span className="field-label">Title<RequiredMark /></span><input aria-label="Title" required maxLength={maxTitle} value={draft.title} onChange={(event) => set({ title: event.target.value })} /><small>Placeholders: {meetingPlaceholders.join(' ')}.</small></label>
        <label>Subtitle<input aria-label="Subtitle" maxLength={maxSubtitle} value={draft.subtitle} onChange={(event) => set({ subtitle: event.target.value })} /><small>For example “Built {'{date}'}, {'{time}'} by {'{builtBy}'}”.</small></label>
        <h3>Footer</h3>
        <label>Footer text<input aria-label="Footer text" maxLength={maxFooter} value={draft.footer} onChange={(event) => set({ footer: event.target.value })} /><small>In the middle of the footer of every slide but the title slide; the slide number “n / N” is at the left corner, the Org name at the right corner. E.g. “Confidential · {'{team}'} · PI {'{PI}'}”.</small></label>
        <label>Team name<input aria-label="Team name" maxLength={maxTeam} value={draft.team} onChange={(event) => set({ team: event.target.value })} /><small>{'{team}'}; without it the Azure DevOps project of the Time Writing connection.</small></label>
        <div className="form-row">
          <label>Accent colour<input type="color" className="pir-colour" aria-label="Accent colour" value={pickable(draft.accent, defaultAccent)} onChange={(event) => set({ accent: event.target.value.toLowerCase() })} /><small>Headings, the title and links. {isHexColour(draft.accent) ? `Contrast with white ${contrastRatio(draft.accent, '#ffffff').toFixed(2)}:1 (at least 4.5:1).` : ''}</small></label>
          <label>Title slide<select aria-label="Title slide" value={draft.titleTheme} onChange={(event) => set({ titleTheme: event.target.value as TitleTheme })}><option value="light">Light (white, the title in the accent colour)</option><option value="dark">Dark (the accent colour, white text)</option></select><small>Kept dark in print and PDF.</small></label>
        </div>
        {colour && <Notice tone="error">{colour}</Notice>}
        <h3>Discussion points</h3>
        <div className="form-row">
          <label>Learnings colour<input type="color" className="pir-colour" aria-label="Learnings colour" value={pickable(draft.learningsColour, defaultLearningsColour)} onChange={(event) => set({ learningsColour: event.target.value.toLowerCase() })} /><small>The background of the Learnings. {contrastHint(draft.learningsColour)}</small></label>
          <label>Struggles colour<input type="color" className="pir-colour" aria-label="Struggles colour" value={pickable(draft.strugglesColour, defaultStrugglesColour)} onChange={(event) => set({ strugglesColour: event.target.value.toLowerCase() })} /><small>The background of the Struggles. {contrastHint(draft.strugglesColour)}</small></label>
        </div>
        {toneProblems.length > 0 && <Notice tone="error">{toneProblems.join(' ')}</Notice>}
        <div className="pir-tone-preview" role="img" aria-label="Discussion colours preview">
          <span style={isHexColour(draft.learningsColour) ? { background: draft.learningsColour } : undefined}><strong>Learnings</strong> Book the rig early</span>
          <span style={isHexColour(draft.strugglesColour) ? { background: draft.strugglesColour } : undefined}><strong>Struggles</strong> The vendor was late</span>
        </div>
        <small>On the Feature slides, the Story reviews, Topics for discussion and the Learnings and Struggles slides; Additional Remarks stay white.</small>
        <h3>Preview</h3>
        <div className={`pir-meeting-preview${draft.titleTheme === 'dark' ? ' dark' : ''}`} aria-label="Title slide preview" role="img" style={isHexColour(draft.accent) ? (draft.titleTheme === 'dark' ? { background: draft.accent } : { color: draft.accent }) : undefined}>
          <span className="pir-preview-eyebrow">PI REVIEW</span>
          {page ? <>
            {fill('orgName') && <span className="pir-preview-org">{fill('orgName')}</span>}
            {fill('piTitle') && <strong className="pir-preview-title">{fill('piTitle')}</strong>}
            {fill('qms') && <span className="pir-preview-subtitle">{fill('qms')}</span>}
            {meta.map(([label, value]) => <span key={label} className="pir-preview-subtitle">{label}: {value}</span>)}
          </> : <>
            <strong className="pir-preview-title">{fillPlaceholders(draft.title, values) || '—'}</strong>
            {draft.subtitle && <span className="pir-preview-subtitle">{fillPlaceholders(draft.subtitle, values)}</span>}
          </>}
        </div>
        <div className="pir-meeting-preview pir-footer-preview" aria-label="Footer preview" role="img"><span className="pir-preview-footer"><span>2 / 24</span><span>{fillPlaceholders(draft.footer, values)}</span><span>{fill('orgName')}</span></span></div>
        <small>The footer of every slide but the title slide.</small>
      </section>
      <section aria-label="Content">
        <h3>Agenda</h3>
        <label>Agenda sentence<input aria-label="Agenda sentence" maxLength={maxAgenda} value={draft.agenda} onChange={(event) => set({ agenda: event.target.value })} /><small>Above the teams on the Agenda slide (teams: PI Review → Setup → Teams). Placeholders: {meetingPlaceholders.join(' ')} — e.g. “{fillPlaceholders(draft.agenda, example) || '—'}”.</small></label>
        <h3>Slides</h3>
        {/* PIR-281: the default flow for a setup saved earlier — changes the draft only; Save to Git writes it, Cancel discards it. */}
        <div className="button-row"><button type="button" className="ghost" disabled={Boolean(blocked)} title={blocked || undefined} onClick={() => set(withDefaultFlow(draft))}>Use the default flow</button></div>
        <small>Puts the slides in the default order and hides the others; saved for everyone when you save.</small>
        <div className="azure-table pir-slides"><table aria-label="Slides"><thead><tr><th className="num">Order</th><th>Slide</th><th>Show</th></tr></thead><tbody>
          {order.map((kind, at) => { const label = slideKindLabel[kind], fixedTitle = kind === 'title'; return <tr key={kind}>
            <td className="num nowrap">{at + 1} <button type="button" className="text-button" aria-label={`Move ${label} up`} disabled={fixedTitle || at <= 1} onClick={() => set({ slideOrder: moveKind(order, kind, -1) })}>↑</button><button type="button" className="text-button" aria-label={`Move ${label} down`} disabled={fixedTitle || at === order.length - 1} onClick={() => set({ slideOrder: moveKind(order, kind, 1) })}>↓</button></td>
            <td>{label}{slideKindNote[kind] && <small> · {slideKindNote[kind]}</small>}</td>
            <td><label className="check"><input type="checkbox" aria-label={`Show ${label}`} checked={fixedTitle || !hidden.includes(kind)} disabled={fixedTitle} onChange={(event) => setShown(kind, event.target.checked)} />Show</label></td>
          </tr> })}
        </tbody></table></div>
        <small>One row per kind of slide, in the order the deck shows them; a hidden kind is left out of the deck. The Title is always first and shown; the sections per person (a divider and the Feature slides of each Assigned To) move as one block. The default deck: Title, Agenda, each team’s divider and Releases slide, Closure, Topics for discussion, Tools, Risks, Improvements, AI initiatives, the Per-Epic slides and the Action list; every other kind is hidden by default and shown with its Show tick box. With teams (PI Review → Setup → Teams) the kind Team dividers and Releases per team gives each team’s divider; while it is hidden, the sections per person start with a divider per team instead, in the teams’ order, each person after the first of their teams.</small>
        <label className="check"><input type="checkbox" checked={Boolean(draft.groupDividerCounts)} onChange={(event) => set({ groupDividerCounts: event.target.checked })} />{groupDividerCountsLabel}</label>
        <small>{groupDividerCountsHelp}</small>
        <h3>Order and streams</h3>
        <label>Order Epics by<select aria-label="Order Epics by" value={draft.epicOrder} onChange={(event) => set({ epicOrder: event.target.value as EpicOrder })}>{(Object.keys(epicOrderLabel) as EpicOrder[]).map((key) => <option key={key} value={key}>{epicOrderLabel[key]}</option>)}</select><small>Every per-Epic slide and chart; the tables of the file can be re-sorted while presenting.</small></label>
        <fieldset className="pir-streams"><legend>Release-based streams</legend>
          {streams.map((name) => <label key={name} className="check"><input type="checkbox" checked={draft.streams.some((entry) => sameStream(entry, name))} onChange={(event) => set({ streams: tickStream(draft.streams, name, event.target.checked) })} />{streamLabel(name)}</label>)}
          <small>Their releases (Releases in the PI) and their long-running Features are shown; none ticked: “No release-based streams chosen”.</small>
        </fieldset>
        {/* PIR-284: the streams of each team — its Releases slide, right after its divider. */}
        <h3>Releases per team</h3>
        {draft.teams.length ? draft.teams.map((team) => <MultiSelect key={team.name} label={`Streams of ${team.name}`} options={allStreams().map((stream) => [stream.name, labelOf(stream)])}
          value={allStreams().filter((stream) => streamsOfGroup(draft, team.name).some((entry) => sameStream(entry, stream.name))).map((stream) => stream.name)}
          onChange={(value) => set({ groupStreams: withGroupStreams(draft, team.name, value) })} emptyLabel="None" selectAll={false} />)
          : <p className="muted">No teams are set up: the teams are set in PI Review → Setup → Teams.</p>}
        <small>A team’s Releases slide follows its divider and counts the completed and supported releases of these streams as Releases in the PI counts them. None: the team has no Releases slide. {defaultGeneralName} has no streams.</small>
        {/* PIR-290: the Per-Epic slides — an Epic and a Slide title each, in the order of the deck. */}
        <h3>Per-Epic slides</h3>
        <div className="azure-table pir-epic-pages"><table aria-label="Per-Epic slides"><thead><tr><th className="num">Order</th><th>Epic</th><th>Slide title</th><th>Actions</th></tr></thead><tbody>
          {pages.length ? pages.map((entry, at) => <tr key={entry.epic}>
            <td className="num nowrap">{at + 1} <button type="button" className="text-button" aria-label={`Move ${entry.title} up`} disabled={at === 0} onClick={() => movePage(at, -1)}>↑</button><button type="button" className="text-button" aria-label={`Move ${entry.title} down`} disabled={at === pages.length - 1} onClick={() => movePage(at, 1)}>↓</button></td>
            <td>{epicOption(entry.epic, epicTitle)}</td>
            <td>{entry.title}</td>
            <td className="nowrap"><button type="button" className="ghost" aria-label={`Edit ${entry.title}`} onClick={() => setPageAt(at)}>Edit…</button> <button type="button" className="text-button danger-text" aria-label={`Remove ${entry.title}`} onClick={() => set({ epicPages: pages.filter((_, index) => index !== at) })}>Remove</button></td>
          </tr>) : <tr><td colSpan={4} className="muted">No Per-Epic slides: the deck has none.</td></tr>}
        </tbody></table></div>
        <div className="button-row"><button type="button" className="ghost" disabled={Boolean(pagesFull)} title={pagesFull || undefined} onClick={() => setPageAt(-1)}>＋ Add Per-Epic slide…</button><WriteBlocked reason={pagesFull} /></div>
        <small>One slide per entry, in this order: every Feature of the Epic in the meeting with its State, Assigned To and Moved to. An Epic at most once; at most {maxEpicPages}.</small>
        <h3>Long-running after (months)</h3>
        {settings.oldPiLimits && <Notice tone="warning">{oldPiLimitsNote}</Notice>}
        {settings.colourNotes?.length ? <Notice tone="warning">{colourNotesNote(settings.colourNotes)}</Notice> : null}
        <div className="azure-table pir-long-running"><table aria-label="Long-running after (months) per Epic"><thead><tr><th>Epic</th><th>Months</th></tr></thead><tbody>
          <tr><td>Default (every other Epic)<RequiredMark /></td><td><input type="number" aria-label="Long-running after, default" required min={1} max={maxLongRunning} step={1} value={draft.longRunningMonthsDefault} onChange={(event) => set({ longRunningMonthsDefault: event.target.value === '' ? defaultLongRunning : Number(event.target.value) })} /></td></tr>
          {epics.map((epic) => <tr key={epic}><td>{epicTitle(epic)}</td><td><input type="number" aria-label={`Long-running after, ${epicTitle(epic)}`} min={1} max={maxLongRunning} step={1} placeholder={`${draft.longRunningMonthsDefault} (default)`} value={draft.longRunningMonths[String(epic)] ?? ''} onChange={(event) => setLong(epic, event.target.value)} /></td></tr>)}
        </tbody></table></div>
        <small className="muted">A Feature not Closed / Done whose Created Date is more than this many calendar months before the build is long-running (created 20 May, 6 months: from 21 Nov). {epics.length ? 'Empty: the default.' : draft.streams.length ? 'No Epics are mapped to the ticked streams (Admin → Streams → Stream mapping).' : 'Tick a stream to set a number per Epic.'}</small>
        <h3>Repeat carry-overs</h3>
        <label><span className="field-label">Carried forward in at least (PIs in a row)<RequiredMark /></span><input type="number" aria-label="Repeat carry-overs, at least PIs in a row" required min={minRepeatCarryPis} max={maxRepeatCarryPis} step={1} value={draft.repeatCarryPis ?? defaultRepeatCarryPis} onChange={(event) => set({ repeatCarryPis: event.target.value === '' ? defaultRepeatCarryPis : Number(event.target.value) })} /><small>The Repeat carry-overs slide lists a Feature of the PI carried forward in at least this many PIs in a row ({minRepeatCarryPis} to {maxRepeatCarryPis}; default {defaultRepeatCarryPis}), and every long-running Feature of the PI (the months above, whatever its stream).</small></label>
        <MultiSelect label="Epics that count for Repeat carry-overs" options={[...new Set([...knownEpics, ...(draft.repeatEpics ?? [])])].sort((a, b) => a - b).map((epic) => [String(epic), epicOption(epic, epicTitle)])} value={(draft.repeatEpics ?? []).map(String)} onChange={(value) => set({ repeatEpics: value.map(Number).sort((a, b) => a - b) })} emptyLabel="All Epics" search selectAll={false} />
        <small>None ticked: every Epic counts. With Epics ticked, a Feature of another Epic, or without an Epic, is not listed on Repeat carry-overs.{knownEpics.length ? '' : ' No Epics are loaded yet: fetch the data (PI Review) to choose them by name.'}</small>
        <label>Leave out of Repeat carry-overs: Features tagged<input aria-label="Leave out of Repeat carry-overs: Features tagged" maxLength={maxRepeatSkipTag} placeholder="e.g. Not a carry-over" value={draft.repeatSkipTag ?? ''} onChange={(event) => set({ repeatSkipTag: event.target.value })} /><small>One Azure DevOps tag (letter case ignored), read from the last fetch; empty: none is left out. The slide says how many Features were left out.</small></label>
      </section>
    </div>
    {tried && problems.length > 0 && <Notice tone="error">{problems.join(' ')}</Notice>}
    {failure && <Notice tone="error">Not saved: {failure}</Notice>}
    <div className="modal-actions"><WriteBlocked reason={why} /><button type="button" className="ghost" disabled={busy} onClick={onClose}>Cancel</button><button type="button" className="primary" disabled={Boolean(blocked) || busy} onClick={() => void save()}>Save to Git</button></div>
    {pageAt != null && <EpicPageEditor page={pageAt >= 0 ? pages[pageAt] : undefined} taken={pages.filter((_, index) => index !== pageAt).map((entry) => entry.epic)} knownEpics={knownEpics} epicTitle={epicTitle}
      onDone={(entry) => { set({ epicPages: pageAt >= 0 ? pages.map((current, index) => index === pageAt ? entry : current) : [...pages, entry] }); setPageAt(null) }} onClose={() => setPageAt(null)} />}
  </Modal>
}

// PIR-290: an Epic as the Epic picker names it (UI-STANDARDS §3: "#id title").
const epicOption = (id: number, epicTitle: (id: number) => string) => { const named = epicTitle(id), tail = ` (#${id})`; return named.endsWith(tail) ? `#${id} ${named.slice(0, -tail.length)}` : `#${id}` }
// PIR-290: one Per-Epic slide — its Epic (one of the Epics of the loaded data, or the one already chosen; an Epic that
// has a slide is not offered) and its Slide title. Add / Update changes the list of the pop-up, which Save to Git saves.
function EpicPageEditor({ page, taken, knownEpics, epicTitle, onDone, onClose }: { page?: EpicPage; taken: number[]; knownEpics: number[]; epicTitle: (id: number) => string; onDone: (page: EpicPage) => void; onClose: () => void }) {
  const [epic, setEpic] = useState(page ? String(page.epic) : '')
  const [title, setTitle] = useState(page?.title ?? '')
  const [tried, setTried] = useState(false)
  const options = [...new Set([...knownEpics, ...(page ? [page.epic] : [])])].filter((id) => !taken.includes(id)).sort((a, b) => a - b).map((id) => ({ value: String(id), label: epicOption(id, epicTitle) }))
  const next: EpicPage = { epic: Number(epic) || 0, title: title.trim() }
  const problem = epicPageProblem(next, new Set(taken))
  const done = () => { setTried(true); if (!problem) onDone(next) }
  return <Modal title={page ? `Edit ${page.title}` : 'Add a Per-Epic slide'} eyebrow="SETTINGS · PER-EPIC SLIDE" onClose={onClose}>
    <div className="pir-teams-editor">
      <RequiredLegend />
      <label><span className="field-label">Epic<RequiredMark /></span><SearchSelect label="Epic" required value={epic} options={options} onChange={setEpic} placeholder="Choose an Epic…" empty="No Epic matches" /></label>
      <label><span className="field-label">Slide title<RequiredMark /></span><input aria-label="Slide title" required maxLength={maxEpicPageTitle} value={title} onChange={(event) => setTitle(event.target.value)} /><small>The title of the slide, one line, e.g. “Audit readiness”.</small></label>
      <small>The slide lists every Feature of the Epic in the meeting.{knownEpics.length ? '' : ' No Epics are loaded yet: fetch the data (PI Review) to choose one.'}</small>
    </div>
    {tried && problem && <Notice tone="error">{problem}</Notice>}
    <div className="modal-actions"><WriteBlocked reason={tried && problem ? 'Fix the problem above first.' : ''} /><button type="button" className="ghost" onClick={onClose}>Cancel</button><button type="button" className="primary" onClick={done}>{page ? 'Update Per-Epic slide' : 'Add Per-Epic slide'}</button></div>
  </Modal>
}

// PIR-86, PIR-89, PIR-96, PIR-97: the groups — a small table (at most 20 groups) in their
// order, ↑ ↓ to move one, Edit… and Remove per row, General / Misc last (Edit… only), ＋ Add team… (a pop-up), then
// Save to Git (one commit, nothing on a click). The one-group pop-up's main action is Update group / Add group: it
// changes this pop-up's list only, which Save to Git then saves (PM-87, KB-228).
function GroupsEditor({ settings, blocked, knownEpics, epicTitle, onSave, onClose }: { settings: MeetingSettings; blocked: string; knownEpics: number[]; epicTitle: (id: number) => string; onSave: (next: MeetingSettings, changes: string[]) => Promise<void>; onClose: () => void }) {
  // PIR-90: the entries of the file that could not be used are dropped at this save (the note says so).
  const [draft, setDraft] = useState<MeetingSettings>(() => { const { oldPiLimits: _old, teamNotes: _notes, ...rest } = settings; return { ...rest, general: rest.general ?? defaultMeetingSettings().general } })
  const [busy, setBusy] = useState(false)
  const [tried, setTried] = useState(false)
  const [failure, setFailure] = useState('')
  const [team, setTeam] = useState<{ at: number } | { general: true } | null>(null)
  const set = (change: Partial<MeetingSettings>) => { setDraft((current) => ({ ...current, ...change })); setFailure('') }
  const teams = draft.teams, general = draft.general
  const problems = meetingSettingsProblems(draft)
  // The PI-based limits and the colour notes of the other editor are not a change of this pop-up.
  const changes = meetingSettingsChanges({ ...settings, oldPiLimits: undefined, colourNotes: undefined }, { ...draft, colourNotes: undefined })
  async function save() {
    setTried(true); setFailure('')
    if (blocked || problems.length || !changes.length) return
    setBusy(true)
    try { await onSave(draft, changes) } catch (error) { setFailure(error instanceof Error ? error.message : String(error)) } finally { setBusy(false) }
  }
  const why = blocked || (busy ? 'Saving to Git…' : !changes.length ? 'Nothing changed yet.' : tried && problems.length ? 'Fix the problems above first.' : '')
  // PIR-284: the streams of the teams follow them — moved, renamed (the entry renamed) and removed with their team.
  const setTeams = (next: MeetingGroup[], renamed?: { from: string; to: string }) => set({ teams: next, groupStreams: groupStreamsFor(draft, next, renamed) })
  const move = (at: number, step: number) => { const next = [...teams]; [next[at], next[at + step]] = [next[at + step], next[at]]; setTeams(next) }
  const full = teams.length >= maxGroups ? `At most ${maxGroups} teams.` : ''
  const editing = team && 'at' in team ? team.at : -2
  return <Modal title="Edit the teams" eyebrow="SETTINGS · PI REVIEW MEETING" wide onClose={() => { if (!busy) onClose() }}>
    <div className="pir-teams-editor">
      {settings.teamNotes?.length ? <Notice tone="warning">{groupNotesNote(settings.teamNotes)}</Notice> : null}
      <div className="azure-table pir-teams"><table aria-label="Teams"><thead><tr><th className="num">Order</th><th>Name</th><th>Short name</th><th>Epics</th><th>Actions</th></tr></thead><tbody>
        {teams.length ? teams.map((entry, at) => <tr key={`${at}:${entry.name}`}>
          <td className="num nowrap">{at + 1} <button type="button" className="text-button" aria-label={`Move ${entry.name} up`} disabled={at === 0} onClick={() => move(at, -1)}>↑</button><button type="button" className="text-button" aria-label={`Move ${entry.name} down`} disabled={at === teams.length - 1} onClick={() => move(at, 1)}>↓</button></td>
          <td>{entry.name}</td>
          <td>{entry.short || '—'}</td>
          <td>{entry.epics.map(epicTitle).join(', ')}</td>
          <td className="nowrap"><button type="button" className="ghost" aria-label={`Edit ${entry.name}`} onClick={() => setTeam({ at })}>Edit…</button> <button type="button" className="text-button danger-text" aria-label={`Remove ${entry.name}`} onClick={() => setTeams(teams.filter((_, index) => index !== at))}>Remove</button></td>
        </tr>) : <tr><td colSpan={5} className="muted">No teams: the meeting has no Agenda slide and no team dividers; the sections per person stay, without team names.</td></tr>}
        <tr className="pir-general-row">
          <td className="num nowrap">Last</td>
          <td>{general.name}</td>
          <td>—</td>
          <td>{[...general.epics.map(epicTitle), 'every Epic in no team, and Features without an Epic'].join(', ')}</td>
          <td className="nowrap"><button type="button" className="ghost" aria-label={`Edit ${general.name}`} onClick={() => setTeam({ general: true })}>Edit…</button></td>
        </tr>
      </tbody></table></div>
      <small>The teams present in this order: the Agenda slide lists them, each team has its divider and its Releases slide, the Features per team slide counts their Features, and each Feature slide's eyebrow and the template's {'{GroupName}'} name its team. The sections are per person, not per team: a divider for each Assigned To, then their reviewed Features. A Feature belongs to the team of its Epic; {general.name} is built in and always last: the Epics ticked for it and every Feature whose Epic is in no team (shown only when it has Features).</small>
      <div className="button-row"><button type="button" className="ghost" disabled={Boolean(full)} title={full || undefined} onClick={() => setTeam({ at: -1 })}>＋ Add team…</button><WriteBlocked reason={full} /></div>
    </div>
    {tried && problems.length > 0 && <Notice tone="error">{problems.join(' ')}</Notice>}
    {failure && <Notice tone="error">Not saved: {failure}</Notice>}
    <div className="modal-actions"><WriteBlocked reason={why} /><button type="button" className="ghost" disabled={busy} onClick={onClose}>Cancel</button><button type="button" className="primary" disabled={Boolean(blocked) || busy} onClick={() => void save()}>Save to Git</button></div>
    {team && 'general' in team && <GroupEditor general={general} others={teams} knownEpics={knownEpics} epicTitle={epicTitle}
      onDone={(entry, include) => { set({ general: { name: entry.name, epics: entry.epics, ...(include ? { include: true } : {}) } }); setTeam(null) }} onClose={() => setTeam(null)} />}
    {team && 'at' in team && <GroupEditor team={editing >= 0 ? teams[editing] : undefined} others={teams.filter((_, index) => index !== editing)} generalOf={general} knownEpics={knownEpics} epicTitle={epicTitle}
      onDone={(entry) => { setTeams(editing >= 0 ? teams.map((current, index) => index === editing ? entry : current) : [...teams, entry], editing >= 0 ? { from: teams[editing].name, to: entry.name } : undefined); setTeam(null) }} onClose={() => setTeam(null)} />}
  </Modal>
}

// PIR-86, PIR-89, PIR-97: one group — Name, Short name (optional) and its Epics (the Epics of the fetched data and the ones
// already chosen; an Epic of another group, or of General / Misc, cannot be ticked, the list says which has it). For
// General / Misc (general): its Name and the Epics ticked for it (optional), no short name.
function GroupEditor({ team, general, generalOf, others, knownEpics, epicTitle, onDone, onClose }: { team?: MeetingGroup; general?: GeneralGroup; generalOf?: GeneralGroup; others: MeetingGroup[]; knownEpics: number[]; epicTitle: (id: number) => string; onDone: (team: MeetingGroup, include?: boolean) => void; onClose: () => void }) {
  const [draft, setDraft] = useState<MeetingGroup>(() => general ? { name: general.name, short: '', epics: [...general.epics] } : team ? { ...team, epics: [...team.epics] } : { name: '', short: '', epics: [] })
  const [include, setInclude] = useState(general?.include === true)
  const [tried, setTried] = useState(false)
  const owner = useMemo(() => new Map<number, string>([...others.flatMap((entry) => entry.epics.map((epic) => [epic, groupLabel(entry)] as const)), ...(generalOf ? generalOf.epics.map((epic) => [epic, generalOf.name] as const) : [])]), [others, generalOf])
  const epics = [...new Set([...knownEpics, ...draft.epics, ...owner.keys()])].sort((a, b) => a - b)
  const clean = { ...draft, name: draft.name.trim(), short: draft.short.trim() }
  const names = new Set([...others.map((entry) => entry.name.trim().toLowerCase()), ...(generalOf ? [generalOf.name.trim().toLowerCase()] : [])])
  const problem = general ? generalProblem({ name: clean.name, epics: clean.epics }, new Set(owner.keys()), names) : groupProblem(clean, new Set(owner.keys()), names)
  const done = () => { setTried(true); if (!problem) onDone(clean, include) }
  const title = general ? `Edit ${general.name}` : team ? `Edit ${team.name}` : 'Add a team'
  return <Modal title={title} eyebrow="SETTINGS · TEAM" onClose={onClose}>
    <div className="pir-teams-editor">
      <RequiredLegend />
      <label><span className="field-label">Name<RequiredMark /></span><input aria-label="Name" required maxLength={maxGroupName} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /><small>{general ? `Default “${defaultGeneralName}”; always the last team.` : 'For example “Platform Services”.'}</small></label>
      {!general && <label>Short name<input aria-label="Short name" maxLength={maxShortName} value={draft.short} onChange={(event) => setDraft({ ...draft, short: event.target.value })} /><small>Shown in brackets after the name, e.g. “Platform Services (PLS)”.</small></label>}
      <MultiSelect label="Epics" required={!general} options={epics.map((epic) => [String(epic), epicOption(epic, epicTitle)])} value={draft.epics.map(String)} onChange={(value) => setDraft({ ...draft, epics: value.map(Number).sort((a, b) => a - b) })} emptyLabel="None" search selectAll={false} disabledReason={(key) => { const other = owner.get(Number(key)); return other ? `in ${other} (an Epic belongs to one team only)` : '' }} />
      {general && <><label className="check"><input type="checkbox" checked={include} onChange={(event) => setInclude(event.target.checked)} />Include General / Misc in the PI Review Meeting</label>
      <small>Off by default: its Features are then left out of the meeting’s Agenda, team dividers, Closure, Features per team, sections per person and Releases per Epic. The PI Review Summary, Review and My PI Review still count them.</small></>}
      <small>{general ? 'Its Epics (e.g. Business Management) and every Feature whose Epic is in no team.' : 'A Feature of the PI belongs to the team of its Epic.'}{knownEpics.length ? '' : ' No Epics are loaded yet: fetch the data (PI Review) to choose them by name.'}</small>
    </div>
    {tried && problem && <Notice tone="error">{problem}</Notice>}
    <div className="modal-actions"><WriteBlocked reason={tried && problem ? 'Fix the problem above first.' : ''} /><button type="button" className="ghost" onClick={onClose}>Cancel</button><button type="button" className="primary" onClick={done}>{general || team ? 'Update team' : 'Add team'}</button></div>
  </Modal>
}
