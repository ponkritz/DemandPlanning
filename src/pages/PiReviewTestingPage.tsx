import { Suspense, lazy, useContext, useDeferredValue, useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react'
import { EmptyState, Modal, Notice, Page, Panel, Pill, RequiredLegend, RequiredMark, Segmented, WriteBlocked } from '../components/ui'
import { useArrowRefocus } from '../components/useArrowRefocus'
import { PersonPicker } from '../components/PersonPicker'
import { useRecordFeatures, type RecordsAzure } from '../components/RecordFeatures'
import { isRunning, runInBackground, subscribeJobs } from '../backgroundJobs'
import { projectApiBase, rateLimitWait } from '../azureClient'
import { capacityContext } from '../capacity'
import { formatDate, formatShortDate } from '../format'
import { GitConflictError, loadGitToken, readTextFile, siblingConfig, writeTextFile } from '../gitStorage'
import { discussionOf, discussionsVersion, epicOf, piFeatures, piLabel, samePi, subscribeDiscussions } from '../piReview'
import { discussionReadBlock, readDiscussionInto } from '../piReviewPost'
import { reviewStartLabel, reviewStartOf, shownFrom } from '../piReviewStart'
import { formSetupOf, useReviewViewer } from '../piReviewWriter'
import { prepareMeeting, type MeetingContext, type MeetingRow, type RisksRead } from '../piMeetingPrepare'
import { buildMeetingHtml, canConductMeeting, deckSlides, maxRiskSlideFields, meetingSlides, meetingStageStyle, meetingTitle, risksNotRead, setupHiddenKinds, type Meeting } from '../piMeeting'
import { arrangeRows, deckModel, emptyArrangement, hasFullScope, inScope, isEmptyArrangement, moveItem, moveSection, scopeText, showItem, showSection, unitOf, type ArrangeRow, type MeetingArrangement, type MeetingScope, type Unit } from '../piMeetingArrange'
import { arrangedPlan, buildMeetingPptx } from '../piMeetingPptx'
import { meetingLook } from '../piMeetingHtmlTemplate'
import { slideKindLabel } from '../piMeetingSlides'
import { downloadHtml } from '../publishTarget'
import { downloadPptx } from '../download'
import { ownedEpics } from '../epicOwners'
import type { ReviewEnv } from '../reviewEnv'
import type { Risk } from '../risks'
import { actionKeys, arrangementOf, emptyNotes, notesReadNote, isTestingSection, itemLink, maxActionText, maxEntries, maxFocus, maxFocusText, maxItemText, maxItems, newItemId, noActionYet, notInGit, notesPath, notesProblem, notesSaveBlock, parseNotes, sameNotes, draftNotes, type NotesDraft, saveNotes, slideTitles, testingFileName, testingKeyOf, testingSlides, type ActionItem, type ActionKey, type KindList, type PiNotes, type SlideKey } from '../piReviewTesting'
import { recordStamp, recordReason, type AnyRecords, type RecordItem, type RecordFields } from '../records'
import { riskRecords } from '../risks'
import { improvementRecords } from '../improvements'
import { initiativeRecords } from '../aiInitiatives'
import { useRecords } from '../useRecords'
import { useEpicSetupFile } from '../useEpicSetup'
import { OwnerPeopleContext } from '../usePageNames'
import { useWriteBlock } from '../useCan'
import { usePiChoice } from './usePiChoice'
import type { AzureWorkspace } from '../useAzureWorkspace'
import type { GitStorage } from '../useGitStorage'
import type { HistoryFile } from '../history'
import type { WindchillInput } from '../cumulativeReleases'
import type { PageProps } from './types'
import { toolsReader } from '../piMeetingTools'
import { showSlide } from '../slideHtml'
import '../piReviewTesting.css'
import { asksFirst, type ConfirmSource } from '../piMeetingConfirm'
import type { PiFormStore } from '../usePiFormSetup'

// PIR-234: the PI Review Meeting's confirmation (its own chunk, loaded at the click).
const PiMeetingConfirm = lazy(() => import('../components/PiMeetingConfirm'))

// PRT-01…PRT-21 PI Review Testing (preview): the FULL PI Review Meeting of the chosen PI — built as PI Review → Open PI
// Meeting / Conduct PI Meeting builds it (prepareMeeting: the same Features, Discussions, PI review store, executive
// figures, risks, the Tool Validations master list (PIR-228), team template, groups, Slides order and hidden kinds) — plus the team's question → action slides,
// added through the meeting's one extension point (Meeting.extra, PRT-15). Review / Conduct, Download HTML and Download
// .pptx as in the meeting, in this page's OWN arrangement (kept in pi-review-testing/PI-<pi>.json with the Actions, focus
// areas and action list — never the real meeting's arrangement.json, PRT-17); the downloads are not saved to Git
// (PRT-19). Record risk / Record improvement open the app's existing pop-ups; Create Feature… is the Improvements page's
// own (RFE-01…RFE-08); they are on screen only. Loaded on demand (its own chunk).
const piKey = 'demand-planning-pi-review-testing-pi-v1'
const jobKey = 'pitesting:meeting'
type Kinds = 'risks' | 'improvements' | 'initiatives'
export interface PiReviewTestingProps {
  azure: AzureWorkspace; store: PageProps['store']; git: GitStorage; history?: HistoryFile | null; windchill?: WindchillInput
  name: string; viewingAs: boolean; isSample: boolean; people: string[]; version: number
  records: Record<Kinds, { on: boolean; fields: RecordFields }>; manage: Record<Kinds, boolean>
  onRecordRisk: () => void; onRecordImprovement: () => void
  // PIR-237: the PI Review form setup for the confirmation's editors; piFormBlock (formSetupBlock) is required: fail closed.
  piForm: PiFormStore; piFormBlock: string; by: string
}
interface FileState { key: string; loaded: boolean; base: PiNotes; error: string }
// PRT-15: the meeting as built (a snapshot at the click, PIR-42), for the PI it was built for.
interface TestingDeck { pi: string; meeting: Meeting; at: Date; readNote: string; full: boolean; template: Uint8Array | null }
type RecordStore = ReturnType<typeof useRecords>

// REC-07, PIR-204, RCF-13: the risks of the Risks slide, read at the click exactly as the PI Review Meeting reads them
// (the meeting hook's own read of the risks): none with sample data or without Git storage, a file that cannot be used named.
async function hiddenRiskFields(read?: () => Promise<{ text: string | null }>): Promise<('description' | 'features')[]> {
  if (!read) return []
  try {
    const { text } = await read()
    if (!text?.trim()) return []
    const { parseRecordsSetup, setupOf } = await import('../recordsSetup')
    const fields = setupOf(parseRecordsSetup(text)).risks.fields
    return (['description', 'features'] as const).filter((field) => fields[field] === 'hidden')
  } catch { return [] }
}
function risksReader(git: GitStorage, isSample: boolean): RisksRead {
  return async () => {
    if (isSample || git.isSample) return { risks: 'not-read', note: risksNotRead.sample }
    if (!git.readRisks || !git.connected) return { risks: 'not-read', note: risksNotRead.noGit }
    try {
      const { parseRisks, liveRisks } = await import('../risks')
      let text: string | null
      try { text = (await git.readRisks()).text } catch { return { risks: 'not-read', note: risksNotRead.failed('the read failed') } }
      const file = parseRisks(text)
      const hidden = await hiddenRiskFields(git.readRecordSetup)
      const { valueText, entryValue, modeIn, fieldOf } = await import('../recordFields')
      const setup = riskRecords.setupOf(file, Object.fromEntries(hidden.map((field) => [field, 'hidden'])))
      const shown = setup.fields.filter((field) => field.mode !== 'hidden' && field.key !== 'title' && (field.key !== 'status' || (field.values?.length ?? 0) > 2))
      const others = shown.filter((field) => field.key !== 'description' && field.key !== 'features')
      const textOf = (risk: Risk, key: string) => { const field = setup.fields.find((entry) => entry.key === key); return key === 'status' ? riskRecords.statusLabel(risk.status, file) : field?.type === 'date' ? formatShortDate(String(entryValue(risk, key) ?? ''), '') : valueText(field, entryValue(risk, key)) }
      return {
        risks: (riskRecords.orderOf(file) ? riskRecords.inOrder(file) : liveRisks(file)).filter((risk) => risk.status !== 'closed').map((risk) => ({ id: risk.id, title: risk.title, description: modeIn(setup, 'description') === 'hidden' ? '' : risk.description, features: risk.features.map((feature) => ({ ...feature })), by: risk.by, at: risk.at,
          ...(others.length ? { values: Object.fromEntries(others.slice(0, maxRiskSlideFields).map((field) => [field.key, textOf(risk, field.key)]).filter(([, value]) => value)) } : {}) })),
        ...(hidden.length ? { hidden } : {}), ...(riskRecords.orderOf(file) ? { ordered: true } : {}),
        fields: shown.map((field) => ({ key: field.key, label: field.label, type: field.type })), title: fieldOf(setup, 'title')?.label ?? 'Risk',
      }
    } catch { return { risks: 'not-read', note: risksNotRead.failed('the risks file cannot be used') } }
  }
}

// PRT-18: the open improvements / AI initiatives for the Improvements slide (only a kind switched on, REC-06).
function kindList(kind: AnyRecords, store: Pick<RecordStore, 'file' | 'ready' | 'listNote'>, fields: RecordFields): KindList {
  const { spec } = kind
  if (store.listNote) return { label: spec.Many, one: spec.One, note: store.listNote, rows: [], total: 0 }
  if (!store.ready) return { label: spec.Many, one: spec.One, note: `The ${spec.many} were not read yet.`, rows: [], total: 0 }
  const setup = kind.setupOf(store.file, fields)
  const open = kind.inOrder(store.file).filter((entry) => !kind.isEnded(entry))
  return { label: spec.Many, one: spec.One, rows: open.slice(0, maxEntries).map((entry) => ({ title: entry.title, status: kind.statusLabel(entry.status, store.file, setup), ...(entry.feature ? { feature: entry.feature.id } : {}) })), total: open.length }
}

export function PiReviewTestingPage(props: PiReviewTestingProps) {
  const { azure, store, git, history, windchill, name, viewingAs, isSample, records, piForm, piFormBlock, by } = props
  const { config, pat, items } = azure
  const poster = useReviewViewer()
  const setup = formSetupOf(poster.env)
  const start = reviewStartOf(setup)
  useSyncExternalStore(subscribeDiscussions, discussionsVersion)
  const { iterations, options, cutoff, current, pi, choose } = usePiChoice(azure, piKey, start)
  const capacity = capacityContext(store.state)
  const absenceEpicId = capacity.absenceEpicId
  const epicFile = useEpicSetupFile()
  const people = useContext(OwnerPeopleContext)
  const readBlocked = discussionReadBlock({ isSample: azure.isSample, config, pat })
  const block = useWriteBlock()
  const label = piLabel(pi)

  // PRT-15: the meeting's own build of the PI (all its Features; PIR-42 snapshot at the click), its rules kept: the PI
  // from "PI Review starts from" on (PIR-33), the Review scope (PIR-181), the reads GETs only (PIR-43).
  const rows: MeetingRow[] = useMemo(() => { const byId = new Map(items.map((item) => [item.id, item])); return pi ? piFeatures(items, pi, { absenceEpicId, withStories: false }).map((item) => ({ item, epic: epicOf(items, item, byId) })) : [] }, [items, pi, absenceEpicId])
  const context: MeetingContext = { items, iterations: iterations.list, capacity, absenceEpicId, withStories: false, history: history ?? null, releaseState: store.state, profiles: azure.connectionProfiles, epicFile, team: config?.project ?? '', people, ...(windchill ? { windchill } : {}) }
  const ownEmail = poster.email || ''
  const scope: MeetingScope = hasFullScope(poster.can) ? { full: true } : { full: false, email: ownEmail, name: poster.env?.name ?? name, epics: ownedEpics(epicFile, ownEmail) }
  const conductor = canConductMeeting(poster.can)
  // M10-011 (KB-283): only whether this page's own job runs — a progress line of any other job does not re-render the page.
  const building = useSyncExternalStore(subscribeJobs, () => isRunning(jobKey))
  const inRange = !pi || shownFrom(pi, cutoff)
  const openWhy = !pi ? 'Choose a PI first.' : !inRange ? `${label} is before PI Review starts (${reviewStartLabel(start)}).` : !rows.length ? 'No Features in this PI.' : building ? 'Building the PI Review Meeting — see Background jobs.'
    : !scope.full && !rows.some((row) => inScope(scope, row.item, row.epic?.id)) ? `None of the Features of ${label} is assigned to you or under an Epic you are the Product Owner of.` : ''
  // DSC-13: the PI review store, as the meeting's build uses it.
  const storeOf = async () => {
    const env = poster.env as ReviewEnv | null
    if (!env?.reviewGit) return undefined
    const { meetingStore } = await import('../piReviewStore')
    return meetingStore(env, pi, start, { rateWait: rateLimitWait, read: async (id) => {
      const item = rows.find((row) => row.item.id === id)?.item
      if (!item || !env.config) throw new Error('The Discussion was not read.')
      await readDiscussionInto(env.config, env.pat, item, { fresh: true })
      const entry = discussionOf(item.key)
      if (entry?.state !== 'done') throw new Error('The Discussion was not read.')
      return { comments: entry.comments, capped: entry.capped }
    } })
  }
  const [deck, setDeck] = useState<TestingDeck | null>(null)
  const chosen = useRef(label)
  useEffect(() => { chosen.current = label }, [label])
  // PM-01: a deck built for another PI is never shown, saved or downloaded on this PI's page.
  if (deck && deck.pi !== label) setDeck(null)
  const opener = useRef<HTMLButtonElement>(null)
  // PIR-234, PIR-238: with the whole deck Open PI Meeting first opens the PI Review Meeting's confirmation (the build's own
  // inputs; a scoped deck is built at the click).
  const [asking, setAsking] = useState(false)
  const confirmSource: ConfirmSource = { pi, rows, settings: setup.meeting, context, config, pat, readBlocked, builtBy: poster.env?.name?.trim() || 'Unknown', team: context.team }
  const openDeck = () => {
    if (openWhy) return
    const scoped = !scope.full, at = new Date(), forPi = label
    const { prepare } = prepareMeeting({ pi, rows, setup, start, config, pat, readBlocked, viewer: poster, context, scope, risks: risksReader(git, isSample || azure.isSample), tools: toolsReader(git, isSample || azure.isSample), store: storeOf }, scoped, at)
    runInBackground(jobKey, `PI Review Testing · ${forPi} · on screen`, async (progress) => {
      try {
        const { meeting, readNote } = await prepare(progress)
        let template: Uint8Array | null = null, templateNote = ''
        if (git.readMeetingTemplate && git.connected && !git.isSample && !isSample) {
          try { template = await git.readMeetingTemplate() } catch (failure) { templateNote = ` The template could not be read from Storage (${failure instanceof Error ? failure.message : String(failure)}): the built-in look is used.` }
        }
        if (chosen.current !== forPi) return { text: `${meetingTitle(forPi)} was built but not opened: ${chosen.current || 'another PI'} is chosen on the page now.`, failed: true }
        setDeck({ pi: forPi, meeting, at, readNote: readNote + templateNote, full: !scoped, template })
        return { text: `Opened ${meetingTitle(forPi)} with the question → action slides on screen (PI Review Testing${scoped ? ', your slides only' : ''}).${readNote}${templateNote}` }
      } catch (failure) { return { text: `Not opened: ${failure instanceof Error ? failure.message : String(failure)}`, failed: true } }
    })
  }

  // PRT-10…PRT-12, PRT-17: the notes of the PI (and this page's arrangement) — read from its own file in Git, held as a
  // draft until Save to Git.
  const token = git.connected ? loadGitToken() : ''
  const target = git.config && !isSample && !git.isSample && pi ? siblingConfig(git.config, notesPath(label)) : null
  const fileKey = target && token ? `${target.owner}/${target.repo}@${target.branch}:${target.path}` : ''
  const [file, setFile] = useState<FileState | null>(null)
  const [draft, setDraft] = useState<NotesDraft | null>(null)
  const readFile = useEffectEvent((key: string, active: () => boolean) => {
    if (!target || !token) return
    void readTextFile(target, token).then((read) => {
      if (!active()) return
      try { setFile({ key, loaded: true, base: read.text ? parseNotes(read.text, label) : emptyNotes(label), error: '' }) }
      catch (failure) { setFile({ key, loaded: true, base: emptyNotes(label), error: failure instanceof Error ? failure.message : String(failure) }) }
    }).catch((failure: unknown) => { if (active()) setFile({ key, loaded: true, base: emptyNotes(label), error: `it could not be read: ${failure instanceof Error ? failure.message : String(failure)}` }) })
  })
  useEffect(() => { let on = true; if (fileKey) readFile(fileKey, () => on); return () => { on = false } }, [fileKey])
  const current_ = file?.key === fileKey && fileKey ? file : null
  const base = current_?.base ?? emptyNotes(label)
  // PRT-12: the draft is always merged onto the file as read (draftNotes) — typing before the file was read never
  // saves empty notes over the team's Actions, focus areas, action list or arrangement.
  const mine = draft && draft.notes.pi === label ? draft : null
  const notes = mine ? draftNotes(mine, base) : base
  const dirty = Boolean(mine && !sameNotes(notes, base))
  const change = (next: (value: PiNotes) => PiNotes) => setDraft({ notes: next(notes), from: base })
  const rightWhy = block.noteFor('on this page', 'pireview.conduct')
  const saveBlock = notesSaveBlock({ isSample: isSample || git.isSample, viewingAs, connected: git.connected && Boolean(token), readOnly: git.readOnly, rightWhy, fileError: current_?.error ?? '', loaded: Boolean(current_?.loaded) })
  const problem = dirty ? notesProblem(notes) : ''
  // PRT-20 (KB-284): loading, or why the file is not read — the overview never says "No action written yet." for it.
  const readNote = notesReadNote({ isSample: isSample || git.isSample, connected: Boolean(git.config && git.connected && token), loaded: Boolean(current_?.loaded) })
  const saveJob = `pitesting:save:${pi}`
  const saving = useSyncExternalStore(subscribeJobs, () => isRunning(saveJob))
  const save = () => {
    if (!target || saveBlock || problem || !dirty) return
    const sent = notes, from = base, at = recordStamp(), key = fileKey, where = target
    runInBackground(saveJob, `PI Review Testing · save · ${label}`, async (progress) => {
      progress('Saving to Git…')
      try {
        // PRT-12: the right is checked again before the write.
        if (saveBlock) throw new Error(saveBlock)
        const saved = await saveNotes({ read: () => readTextFile(where, loadGitToken()), write: (text, sha, message) => writeTextFile(where, loadGitToken(), text, sha, message), isConflict: (failure) => failure instanceof GitConflictError }, from, sent, name, at)
        setFile((value) => value && value.key === key ? { ...value, base: saved, error: '' } : value)
        setDraft((value) => value && sameNotes(draftNotes(value, saved), saved) ? null : value)
        return { text: `Saved to Git (${notesPath(sent.pi)}): the Actions, focus areas, action list and slide arrangement of ${sent.pi} for PI Review Testing, for everyone.` }
      } catch (failure) { return { text: recordReason(failure), failed: true } }
    })
  }
  const saveWhy = !dirty ? 'Nothing changed yet' : saveBlock || problem || (saving ? 'Saving — see Background jobs.' : '')

  // PRT-18: the improvements and AI initiatives (read once here, for the slide and its on-screen table).
  const improvementStore = useRecords(git, { name, viewingAs, isSample }, improvementRecords.any)
  const initiativeStore = useRecords(git, { name, viewingAs, isSample }, initiativeRecords.any)
  const { reload: reloadImprovements } = improvementStore, { reload: reloadInitiatives } = initiativeStore
  useEffect(() => { if (props.version) { void reloadImprovements(); void reloadInitiatives() } }, [props.version, reloadImprovements, reloadInitiatives])
  // M10-011 (KB-283): the same object until a list really changes — the deck's slides (DeckView) are rebuilt from it.
  const { on: improvementsOn, fields: improvementFields } = records.improvements, { on: initiativesOn, fields: initiativeFields } = records.initiatives
  // The file counts only once read: before that useRecords hands a new empty file on every render, which kindList does not use.
  const { ready: improvementsReady, listNote: improvementNote } = improvementStore, improvementFile = improvementsReady ? improvementStore.file : undefined
  const { ready: initiativesReady, listNote: initiativeNote } = initiativeStore, initiativeFile = initiativesReady ? initiativeStore.file : undefined
  const lists = useMemo(() => ({
    ...(improvementsOn ? { improvements: kindList(improvementRecords.any, { file: improvementFile ?? improvementRecords.any.empty(), ready: improvementsReady, listNote: improvementNote }, improvementFields) } : {}),
    ...(initiativesOn ? { initiatives: kindList(initiativeRecords.any, { file: initiativeFile ?? initiativeRecords.any.empty(), ready: initiativesReady, listNote: initiativeNote }, initiativeFields) } : {}),
  }), [improvementsOn, improvementFields, improvementFile, improvementsReady, improvementNote, initiativesOn, initiativeFields, initiativeFile, initiativesReady, initiativeNote])

  // PRT-09: a change of PI with unsaved changes asks first.
  const [askPi, setAskPi] = useState('')
  const pick = (value: string) => { if (dirty) setAskPi(value); else choose(value) }
  const blockedNote = dirty && (saveBlock || problem)
  const saveButton = <button type="button" className="primary" disabled={Boolean(saveWhy)} title={saveWhy || undefined} onClick={save}>{saving ? 'Saving…' : 'Save to Git'}</button>
  return <Page className="prt-page" intro={<><strong>Preview.</strong> A trial of the PI Review Meeting with the team’s questions and actions: the whole PI Review Meeting of the PI, as PI Review builds it (which stays as it is), plus a question → action slide per topic, the focus areas and the action list — saved to Git in a file of their own, with this page’s own slide arrangement.</>}
    bar={<label className="inline-select">PI<select aria-label="PI" value={pi} onChange={(event) => pick(event.target.value)}>
      {!options.length && <option value="">No PI</option>}
      {options.map((entry) => <option key={entry} value={entry}>{piLabel(entry)}{samePi(entry, current) ? ' (current)' : ''}</option>)}
    </select></label>}
    actions={<>
      <button ref={opener} type="button" className="ghost" disabled={Boolean(openWhy)} title={openWhy || 'Build the PI Review Meeting of this PI with the question → action slides and show it: Review (look only) or Conduct (arrange, hide, download).'} onClick={() => { if (asksFirst(scope)) setAsking(true); else openDeck() }}>Open PI Meeting</button>
      {openWhy && !building && openWhy !== 'Choose a PI first.' && <WriteBlocked reason={openWhy} />}
      {dirty && <small className="muted" role="status">Changes not saved yet</small>}
      {blockedNote && <WriteBlocked reason={saveBlock || problem} />}
      {saveButton}
    </>}>
    {!pi ? <EmptyState title="No PI to show" detail={iterations.done ? 'Load the Time Writing data (or the synthetic sample) to list the PIs.' : 'Reading the PIs…'} />
      : <Panel title={`The team’s actions of ${label}`} info="The question → action slides added to the PI Review Meeting on this page, with what is typed in them. Open PI Meeting shows them among the meeting’s slides, where the Actions, focus areas and action list are written; Save to Git keeps them, with this page’s slide arrangement, in pi-review-testing/ in the Git data repository (never in the real meeting’s files).">
        {current_?.error && <Notice tone="warning">The file of this PI ({notesPath(label)}) cannot be used, so nothing is saved over it: {current_.error}</Notice>}
        {readNote?.loading ? <p className="muted" role="status">{readNote.text}</p> : <>{readNote && <p className="muted">{readNote.text}</p>}<ActionsOverview notes={notes} /></>}
      </Panel>}
    {deck && <DeckView key={deck.at.getTime()} deck={deck} notes={notes} change={change} lists={lists} canConduct={Boolean(deck.full && conductor)} conductWhy={!conductor ? 'Conduct is for people with the “PI Review Meeting: conduct” right (by default Scrum Master, Admin, Tool Owner and People Manager).' : !deck.full ? 'This deck holds your slides only: Conduct needs the whole deck.' : ''}
      scope={scope} saveButton={saveButton} saveWhy={dirty ? saveBlock || problem : ''} dirty={dirty} onClose={() => setDeck(null)} restoreFocus={() => opener.current}
      editors={{ ...props, base: config ? projectApiBase(config) : '', improvementStore, initiativeStore }} />}
    {asking && asksFirst(scope) && <Suspense fallback={null}><PiMeetingConfirm source={confirmSource} editors={{ store: piForm, block: piFormBlock, by }} actionWhy={openWhy} onContinue={() => { setAsking(false); if (!openWhy) openDeck() }} onClose={() => setAsking(false)} /></Suspense>}
    {askPi && <Modal eyebrow="PI REVIEW TESTING" title="Discard the changes not saved?" form={false} onClose={() => setAskPi('')}>
      <p>The Actions, focus areas, action list or slide arrangement of {label} have changes not saved to Git yet.</p>
      <div className="modal-actions"><button type="button" className="ghost" onClick={() => setAskPi('')}>Keep editing</button><button type="button" className="danger-button" onClick={() => { const next = askPi; setAskPi(''); setDraft(null); choose(next) }}>Discard changes</button></div>
    </Modal>}
  </Page>
}

// PRT-20: what is typed, at a glance — each question with its Action, the focus areas, the size of the action list.
function ActionsOverview({ notes }: { notes: PiNotes }) {
  const focus = notes.focus.filter((entry) => entry.trim())
  return <dl className="prt-overview">
    {actionKeys.map((key) => <div key={key}><dt>{slideTitles[key].question}</dt><dd className={notes.actions[key]?.trim() ? undefined : 'muted'}>{notes.actions[key]?.trim() || noActionYet}</dd></div>)}
    <div><dt>{slideTitles.focus.question}</dt><dd className={focus.length ? undefined : 'muted'}>{focus.length ? focus.join(' · ') : 'None written yet.'}</dd></div>
    <div><dt>{slideTitles.actions.question}</dt><dd className={notes.items.length ? undefined : 'muted'}>{notes.items.length ? `${notes.items.length} ${notes.items.length === 1 ? 'action' : 'actions'}` : 'No actions yet.'}</dd></div>
    {notes.arrangement && <div><dt>Slide arrangement</dt><dd>This page’s own (not the real meeting’s)</dd></div>}
  </dl>
}

// ---- the deck on screen (UI-STANDARDS §4b; the parts of MeetingDeck, PIR-180…PIR-189) ----
type Mode = 'review' | 'conduct'
type Size = 'fit' | 'actual'
interface Shown { style: string; slides: { html: string; label: string }[]; units: (Unit | undefined)[] }
// PIR-189: the slides on screen are the slides of the HTML file itself, each in a shadow root with the file's own styles,
// each slide through the one slide sanitiser first (src/slideHtml.ts, M10-036; KB-294).
async function shownOf(meeting: Meeting, template: Uint8Array | null): Promise<Shown> {
  const look = template ? (await meetingLook(meeting, template)).look : undefined
  const html = await buildMeetingHtml(meeting, look), doc = new DOMParser().parseFromString(html, 'text/html')
  const units: (Unit | undefined)[] = look ? arrangedPlan(meeting).map((entry) => entry.unit) : meetingSlides(meeting).map(unitOf)
  return { units, style: meetingStageStyle(doc.querySelector('style')?.textContent ?? ''), slides: [...doc.querySelectorAll('section.slide')].map((section) => ({ html: section.outerHTML, label: section.getAttribute('aria-label') ?? '' })) }
}
const frameStyle = ':host{display:block}.stage{position:absolute;left:0;top:0;transform-origin:0 0;transform:scale(var(--deck-scale,.5))}.stage .slide{margin:0}'
function SlideFrame({ style, html, label, actual }: { style: string; html: string; label: string; actual: boolean }) {
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = host.current
    if (!element) return
    const root = element.shadowRoot ?? element.attachShadow({ mode: 'open' })
    // M10-036 (KB-294): through the one slide sanitiser (src/slideHtml.ts), never set as HTML.
    showSlide(root, `${style}${frameStyle}`, html)
  }, [style, html])
  useEffect(() => {
    const element = host.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const fit = () => element.style.setProperty('--deck-scale', String(element.clientWidth / 1280))
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return <div ref={host} className={`pir-deck-slide${actual ? ' actual' : ''}`} role="group" aria-roledescription="slide" aria-label={label} />
}

// PRT-15…PRT-19: the meeting with the question → action slides (from the typed notes) in this page's arrangement.
const withActions = (meeting: Meeting, notes: PiNotes, lists: { improvements?: KindList; initiatives?: KindList }, arrangement: MeetingArrangement): Meeting =>
  ({ ...meeting, arrangement, extra: testingSlides(notes, { labels: slideKindLabel, ...lists }) })
interface Editors extends PiReviewTestingProps { base: string; improvementStore: RecordStore; initiativeStore: RecordStore }
function DeckView({ deck, notes, change, lists, canConduct, conductWhy, scope, saveButton, saveWhy, dirty, onClose, restoreFocus, editors }: { deck: TestingDeck; notes: PiNotes; change: (next: (value: PiNotes) => PiNotes) => void; lists: { improvements?: KindList; initiatives?: KindList }; canConduct: boolean; conductWhy: string; scope: MeetingScope; saveButton: ReactNode; saveWhy: string; dirty: boolean; onClose: () => void; restoreFocus: () => HTMLElement | null; editors: Editors }) {
  const [mode, setMode] = useState<Mode>('review')
  const [size, setSize] = useState<Size>('fit')
  const [at, setAt] = useState(0)
  const [open, setOpen] = useState<string[]>([])
  const conducting = mode === 'conduct' && canConduct
  const arrangement = arrangementOf(notes)
  const setArrangement = (value: MeetingArrangement) => change((before) => { const next = { ...before }; if (isEmptyArrangement(value)) delete next.arrangement; else next.arrangement = value; return next })
  // The slides follow what is typed (rebuilt when the typing pauses for React: a deferred value, never a timer).
  const typed = useDeferredValue(notes)
  const arranged = useMemo(() => withActions(deck.meeting, typed, lists, arrangementOf(typed)), [deck.meeting, typed, lists])
  const [shown, setShown] = useState<Shown | null>(null)
  const [failed, setFailed] = useState('')
  useEffect(() => {
    let alive = true
    void shownOf(arranged, deck.template).then((value) => { if (alive) { setFailed(''); setShown(value); setAt((now) => Math.min(now, Math.max(0, value.slides.length - 1))) } }, (failure: unknown) => { if (alive) setFailed(failure instanceof Error ? failure.message : String(failure)) })
    return () => { alive = false }
  }, [arranged, deck.template])
  const model = useMemo(() => deckModel(deckSlides(withActions(deck.meeting, notes, lists, emptyArrangement())), unitOf, (slide) => slide.title), [deck.meeting, notes, lists])
  const rows = arrangeRows(model, arrangement, setupHiddenKinds(deck.meeting))
  const total = shown?.slides.length ?? 0, current = shown?.slides[at], unit = shown?.units[at]
  const key = unit && isTestingSection(unit.section) ? testingKeyOf(unit.section) : undefined
  const go = (index: number) => setAt(Math.max(0, Math.min(total - 1, index)))
  const goTo = (section: string, item?: string) => { const index = (shown?.units ?? []).findIndex((entry) => entry?.section === section && (!item || entry.item === item)); if (index >= 0) setAt(index) }
  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return
    if (event.key === 'ArrowRight' || event.key === 'PageDown') go(at + 1)
    else if (event.key === 'ArrowLeft' || event.key === 'PageUp') go(at - 1)
    else if (event.key === 'Home') go(0)
    else if (event.key === 'End') go(total - 1)
    else return
    event.preventDefault()
  }
  const toggle = (section: string) => setOpen((list) => list.includes(section) ? list.filter((entry) => entry !== section) : [...list, section])
  // M10-035 (KB-292): ↑ / ↓ keep the keyboard focus at the top and bottom, as in the PI Review Meeting (KB-223).
  const { box: arrangeBox, refocus } = useArrowRefocus(arrangement)
  const rowLabel = (row: ArrangeRow) => { const testing = testingKeyOf(row.section); return testing ? slideTitles[testing].question : row.label }
  // PRT-19: Download HTML / .pptx in Conduct — the same snapshot with the typed text, in this page's arrangement; never
  // saved to Git (neither the real meeting's folder nor pi-review-testing/).
  const downloading = useSyncExternalStore(subscribeJobs, () => isRunning('pitesting:download'))
  const download = (format: 'html' | 'pptx') => {
    const meeting = withActions(deck.meeting, notes, lists, arrangement), file = testingFileName(deck.pi, deck.at), template = deck.template
    runInBackground('pitesting:download', `PI Review Testing · ${deck.pi}${format === 'pptx' ? ' · .pptx' : ''}`, async (progress) => {
      try {
        if (format === 'pptx') {
          progress('Building the PowerPoint deck…')
          const built = await buildMeetingPptx(meeting, template, deck.at)
          downloadPptx(built.bytes, `${file}.pptx`)
          return { text: `Downloaded ${file}.pptx (${built.slides} slides, ${built.builtIn ? 'the built-in layout' : 'the team template'}). ${notInGit}${deck.readNote}` }
        }
        const drawn = template ? await meetingLook(meeting, template) : { notes: [] as string[] }
        const html = await buildMeetingHtml(meeting, drawn.look)
        downloadHtml(html, file)
        return { text: `Downloaded ${file}.html (${drawn.look?.pages.length ?? meetingSlides(meeting).length} slides${drawn.look ? ', in the team template' : ''}).${drawn.notes.length ? ` ${drawn.notes.join(' ')}` : ''} ${notInGit}${deck.readNote}` }
      } catch (failure) { return { text: `Not downloaded: ${failure instanceof Error ? failure.message : String(failure)}`, failed: true } }
    })
  }
  const rowControls = (row: ArrangeRow, index: number) => row.fixed ? <small className="muted">always first and shown</small> : <span className="button-row">
    <button type="button" className="text-button" aria-label={`Move ${rowLabel(row)} up`} disabled={index <= 1} onClick={() => { setArrangement(moveSection(model, arrangement, row.section, -1)); refocus([`Move ${rowLabel(row)} up`, `Move ${rowLabel(row)} down`]) }}>↑</button>
    <button type="button" className="text-button" aria-label={`Move ${rowLabel(row)} down`} disabled={index === rows.length - 1} onClick={() => { setArrangement(moveSection(model, arrangement, row.section, 1)); refocus([`Move ${rowLabel(row)} down`, `Move ${rowLabel(row)} up`]) }}>↓</button>
    <label className="check"><input type="checkbox" aria-label={`Show ${rowLabel(row)}`} checked={!row.hidden} onChange={(event) => setArrangement(showSection(arrangement, row.section, event.target.checked, row.bySetup))} />Show</label>
  </span>
  const sum = (row: ArrangeRow) => row.items.reduce((count, item) => count + item.slides, 0)
  return <Modal eyebrow={`PI REVIEW TESTING · ${conducting ? 'CONDUCT' : 'REVIEW'}`} title={`${meetingTitle(deck.meeting.pi)} · ${deck.meeting.builtAt}`} full onClose={onClose} restoreFocus={restoreFocus}>
    <div className="pir-deck-body prt-deck">
      <div className="pir-deck-mode" role="group" aria-label="Meeting mode">
        <Segmented label="Mode" value={mode} onChange={setMode} options={[{ key: 'review', label: 'Review' }, { key: 'conduct', label: 'Conduct', disabled: !canConduct, title: conductWhy || undefined }]} />
        <small className="muted">{conducting ? 'Conduct: move and hide the meeting’s sections, single slides and the question → action slides for this page; Save to Git keeps this arrangement in PI Review Testing only — the real meeting’s arrangement is not changed.' : `Review: the slides, and the Action of each question → action slide written under it. ${deck.full ? 'The whole deck, in this page’s arrangement.' : scopeText(scope)}`}</small>
        <WriteBlocked reason={conductWhy} />
      </div>
      {deck.readNote && <Notice tone="warning">{deck.readNote.trim()}</Notice>}
      <div className={`pir-deck${conducting ? ' conducting' : ''}`}>
        {conducting && <section ref={arrangeBox} className="pir-deck-arrange" aria-label="Arrange slides">
          <h3>Arrange slides</h3>
          <small className="muted">{isEmptyArrangement(arrangement) ? 'The setup order, with the question → action slides near their topic.' : 'This page’s arrangement (not the real meeting’s).'}{dirty ? ' Changes not saved yet: shown here and used by Download.' : ''}</small>
          <ol className="pir-deck-list">
            {rows.map((row, index) => <li key={row.section} className={row.hidden ? 'hidden' : undefined}>
              <div className="pir-deck-row">
                {row.items.length > 1 ? <button type="button" className="text-button" aria-expanded={open.includes(row.section)} aria-label={`${open.includes(row.section) ? 'Collapse' : 'Expand'} ${rowLabel(row)}`} onClick={() => toggle(row.section)}>{open.includes(row.section) ? '▾' : '▸'}</button> : <span className="pir-deck-pad" />}
                <button type="button" className="text-button pir-deck-name" title={rowLabel(row)} disabled={row.hidden} onClick={() => goTo(row.section)}>{rowLabel(row)}</button>
                {isTestingSection(row.section) && <Pill tone="info">Action</Pill>}
                <small className="muted">{sum(row) === 1 ? '1 slide' : `${sum(row)} slides`}</small>
                {row.hidden && <Pill tone="neutral">Hidden</Pill>}
                {rowControls(row, index)}
              </div>
              {open.includes(row.section) && <ol className="pir-deck-items" aria-label={`Slides of ${rowLabel(row)}`}>
                {row.items.map((item, place) => <li key={item.item} className={item.hidden ? 'hidden' : undefined}><div className="pir-deck-row">
                  <button type="button" className="text-button pir-deck-name" disabled={row.hidden || item.hidden} onClick={() => goTo(row.section, item.item)}>{item.label}</button>
                  {item.hidden && <Pill tone="neutral">Hidden</Pill>}
                  <span className="button-row">
                    <button type="button" className="text-button" aria-label={`Move ${item.label} up`} disabled={place === 0} onClick={() => { setArrangement(moveItem(model, arrangement, row.section, item.item, -1)); refocus([`Move ${item.label} up`, `Move ${item.label} down`]) }}>↑</button>
                    <button type="button" className="text-button" aria-label={`Move ${item.label} down`} disabled={place === row.items.length - 1} onClick={() => { setArrangement(moveItem(model, arrangement, row.section, item.item, 1)); refocus([`Move ${item.label} down`, `Move ${item.label} up`]) }}>↓</button>
                    <label className="check"><input type="checkbox" aria-label={`Show ${item.label}`} checked={!item.hidden} onChange={(event) => setArrangement(showItem(arrangement, row.section, item.item, event.target.checked))} />Show</label>
                  </span>
                </div></li>)}
              </ol>}
            </li>)}
          </ol>
          <div className="button-row"><button type="button" className="ghost" disabled={isEmptyArrangement(arrangement)} title={isEmptyArrangement(arrangement) ? 'Already the setup order.' : undefined} onClick={() => setArrangement(emptyArrangement())}>Reset to setup order</button></div>
        </section>}
        <div className="pir-deck-stage" tabIndex={0} role="region" aria-label="Slides" onKeyDown={keys}>
          {failed ? <Notice tone="error">The slides could not be built: {failed} Close and open the meeting again; if it fails again, check the team template in Storage (Admin → PI Review setup → PowerPoint template).</Notice> : !shown ? <p className="muted" role="status">Building the slides…</p> : current ? <SlideFrame key={at} style={shown.style} html={current.html} label={current.label} actual={size === 'actual'} /> : <p className="muted">Every slide is hidden.</p>}
          <div className="button-row pir-deck-nav">
            <button type="button" className="ghost" disabled={at <= 0} onClick={() => go(at - 1)}>Previous</button>
            <span className="pir-deck-counter">{total ? `${at + 1} / ${total}` : '0 / 0'}</span>
            <button type="button" className="ghost" disabled={at >= total - 1} onClick={() => go(at + 1)}>Next</button>
            <span className="sr-only" aria-live="polite">{current ? `Slide ${current.label}` : ''}</span>
            <Segmented label="Slide size" value={size} onChange={setSize} options={[{ key: 'fit', label: 'Fit to window' }, { key: 'actual', label: 'Actual size' }]} />
            <small className="muted">← → Home End move between slides while the slides have the focus. Actual size: browser zoom enlarges the slide.</small>
          </div>
          {key && <ActionEditor slide={key} notes={notes} change={change} editors={editors} />}
        </div>
      </div>
      <div className="modal-actions">
        <button type="button" className="ghost" onClick={onClose}>Close</button>
        {conducting && <>
          <button type="button" className="ghost" disabled={downloading} onClick={() => download('pptx')}>Download .pptx</button>
          <button type="button" className="ghost" disabled={downloading} onClick={() => download('html')}>Download HTML</button>
          <small className="muted">{notInGit}</small>
        </>}
        <WriteBlocked reason={saveWhy} />
        {saveButton}
      </div>
    </div>
  </Modal>
}

// PRT-16…PRT-18: under a question → action slide, what is written into it (on screen only: the slide shows the text).
function ActionEditor({ slide, notes, change, editors }: { slide: SlideKey; notes: PiNotes; change: (next: (value: PiNotes) => PiNotes) => void; editors: Editors }) {
  const { records, onRecordRisk, onRecordImprovement } = editors
  return <section className="prt-editor" aria-label={`Write into ${slideTitles[slide].question}`}>
    <h3>{slideTitles[slide].question}</h3>
    {slide === 'focus' ? <FocusEditor notes={notes} change={change} />
      : slide === 'actions' ? <ActionsEditor notes={notes} change={change} people={editors.people} name={editors.name} items={editors.azure.items} base={editors.base} />
        : <>
          {slide === 'improvements' && <>
            {records.improvements.on && <KindTable {...editors} kindStore={editors.improvementStore} kindKey="improvements" kind={improvementRecords.any} />}
            {records.initiatives.on && <KindTable {...editors} kindStore={editors.initiativeStore} kindKey="initiatives" kind={initiativeRecords.any} />}
          </>}
          <label className="prt-action"><span>Action</span>
            <textarea aria-label={`Action of ${slideTitles[slide].eyebrow.toLowerCase()}`} maxLength={maxActionText} value={notes.actions[slide as ActionKey] ?? ''} placeholder="What do we do about it — who, by when?" onChange={(event) => { const text = event.target.value; change((value) => ({ ...value, actions: { ...value.actions, [slide]: text } })) }} />
          </label>
          {slide === 'risks' && records.risks.on && <div className="button-row"><button type="button" className="ghost" onClick={onRecordRisk}>Record risk…</button></div>}
          {slide === 'improvements' && records.improvements.on && <div className="button-row"><button type="button" className="ghost" onClick={onRecordImprovement}>Record improvement…</button></div>}
        </>}
  </section>
}

// PRT-18: the open improvements and AI initiatives, with the Improvements page's own Create Feature… and its column
// Feature (ID, State, User Stories progress) — on screen only.
function KindTable({ name, records, manage, azure, kindKey, kind, kindStore: store }: Editors & { kindKey: 'improvements' | 'initiatives'; kind: AnyRecords; kindStore: RecordStore }) {
  const setup = useMemo(() => kind.setupOf(store.ready ? store.file : null, records[kindKey].fields), [kind, store.ready, store.file, records, kindKey])
  const features = useRecordFeatures({ kindKey, kind, store, name, manage: manage[kindKey], setup, azure: azure as RecordsAzure })
  const open: RecordItem[] = kind.inOrder(store.file).filter((entry) => !kind.isEnded(entry))
  const { spec } = kind
  return <div>
    <h3 className="prt-subhead">{spec.Many}</h3>
    {features?.note}
    {store.listNote ? <Notice tone="info">{store.listNote}</Notice> : store.reading ? <p className="muted" role="status">Reading the {spec.many}…</p>
      : !open.length ? <p className="muted">No open {spec.many}.</p>
      : <div className="prt-table-wrap"><table className="prt-table">
        <thead><tr><th scope="col">{spec.One}</th><th scope="col">Status</th><th scope="col">Feature</th><th scope="col">Recorded by</th><th scope="col">Actions</th></tr></thead>
        <tbody>{open.slice(0, maxEntries).map((entry) => <tr key={entry.id}>
          <td>{entry.title}</td><td>{kind.statusLabel(entry.status, store.file, setup)}</td>
          <td>{features?.column?.render?.(entry) ?? (entry.feature ? `#${entry.feature.id}` : '—')}</td>
          <td>{entry.by}</td>
          <td className="prt-row-actions">{features?.action(entry)}</td>
        </tr>)}</tbody>
      </table></div>}
    {open.length > maxEntries && <p className="muted">The first {maxEntries} of {open.length} open {spec.many}, in the order on the {spec.Many} page.</p>}
    {features?.dialogs}
  </div>
}

// PRT-09: up to three focus areas for the next PI.
function FocusEditor({ notes, change }: { notes: PiNotes; change: (next: (value: PiNotes) => PiNotes) => void }) {
  const set = (at: number, text: string) => change((value) => { const focus = [...value.focus]; while (focus.length <= at) focus.push(''); focus[at] = text; while (focus.length && !focus[focus.length - 1]) focus.pop(); return { ...value, focus } })
  return <div className="prt-focus">{Array.from({ length: maxFocus }, (_, at) => <label key={at}>Focus area {at + 1}
    <input type="text" maxLength={maxFocusText} value={notes.focus[at] ?? ''} onChange={(event) => set(at, event.target.value)} />
  </label>)}</div>
}

// PRT-09: the action list — action, owner (a display name), due date and the QMS-0025 item (a link).
function ActionsEditor({ notes, change, people, name, items, base }: { notes: PiNotes; change: (next: (value: PiNotes) => PiNotes) => void; people: string[]; name: string; items: readonly { id: number; url?: string }[]; base: string }) {
  const [editing, setEditing] = useState<ActionItem | 'new' | null>(null)
  const [removing, setRemoving] = useState<ActionItem | null>(null)
  const full = notes.items.length >= maxItems
  return <>
    {!notes.items.length ? <p className="muted">No actions yet.</p> : <div className="prt-table-wrap"><table className="prt-table">
      <thead><tr><th scope="col">Action</th><th scope="col">Owner</th><th scope="col">Due</th><th scope="col">QMS-0025 item</th><th scope="col">Actions</th></tr></thead>
      <tbody>{notes.items.map((item) => { const link = item.feature ? itemLink(item.feature, items, base) : ''; return <tr key={item.id}>
        <td>{item.action}</td><td>{item.owner}</td><td>{item.due ? formatDate(item.due) : '—'}</td>
        <td>{item.feature ? link ? <a href={link} target="_blank" rel="noreferrer" aria-label={`Open #${item.feature} in Azure DevOps`}>#{item.feature}</a> : `#${item.feature}` : '—'}</td>
        <td className="prt-row-actions"><div className="button-row"><button type="button" className="text-button" aria-label={`Change ${item.action}…`} onClick={() => setEditing(item)}>Change…</button><button type="button" className="text-button" aria-label={`Remove ${item.action}…`} onClick={() => setRemoving(item)}>Remove…</button></div></td>
      </tr> })}</tbody>
    </table></div>}
    <div className="button-row"><button type="button" className="ghost" disabled={full} title={full ? `At most ${maxItems} actions.` : undefined} onClick={() => setEditing('new')}>＋ Add action…</button>{full && <WriteBlocked reason={`At most ${maxItems} actions.`} />}</div>
    {editing && <ItemDialog item={editing === 'new' ? null : editing} people={people} name={name} onClose={() => setEditing(null)}
      onDone={(item) => { change((value) => ({ ...value, items: value.items.some((entry) => entry.id === item.id) ? value.items.map((entry) => entry.id === item.id ? item : entry) : [...value.items, item] })); setEditing(null) }} />}
    {removing && <Modal eyebrow="PI REVIEW TESTING · ACTION LIST" title="Remove this action?" form={false} onClose={() => setRemoving(null)}>
      <p>“{removing.action}” is taken out of the action list when you save to Git.</p>
      <div className="modal-actions"><button type="button" className="ghost" onClick={() => setRemoving(null)}>Cancel</button><button type="button" className="danger-button" onClick={() => { const id = removing.id; change((value) => ({ ...value, items: value.items.filter((entry) => entry.id !== id) })); setRemoving(null) }}>Remove</button></div>
    </Modal>}
  </>
}

function ItemDialog({ item, people, name, onClose, onDone }: { item: ActionItem | null; people: string[]; name: string; onClose: () => void; onDone: (item: ActionItem) => void }) {
  const [action, setAction] = useState(item?.action ?? '')
  const [owner, setOwner] = useState(item?.owner ?? '')
  const [due, setDue] = useState(item?.due ?? '')
  const [feature, setFeature] = useState(item?.feature ? String(item.feature) : '')
  const who = owner || name
  const next: ActionItem = { id: item?.id ?? '', action: action.trim(), owner: who.trim(), ...(due ? { due } : {}), ...(feature.trim() ? { feature: Number(feature.trim()) } : {}) }
  const why = !action.trim() ? 'Write the action.' : !who.trim() ? 'Choose the owner.' : feature.trim() && !/^\d{1,9}$/.test(feature.trim()) ? 'The QMS-0025 item is its ID (a number).' : notesProblem({ ...emptyNotes('PI'), items: [{ ...next, id: 't-000000000000' }] }).replace(/^Action 1:? ?/, '')
  return <Modal eyebrow="PI REVIEW TESTING · ACTION LIST" title={item ? 'Change action' : 'Add action'} onClose={onClose}>
    <RequiredLegend />
    <label><span className="field-label">Action<RequiredMark /></span><textarea required maxLength={maxItemText} value={action} onChange={(event) => setAction(event.target.value)} /></label>
    <label><span className="field-label">Owner<RequiredMark /></span><PersonPicker label="Owner" required value={owner} people={people} onChange={setOwner} meLabel={name || 'Choose a person…'} /></label>
    <label>Due date<input type="date" value={due} onChange={(event) => setDue(event.target.value)} /></label>
    <label>QMS-0025 item ID<input type="text" inputMode="numeric" value={feature} placeholder="e.g. a Feature created with Create Feature…" onChange={(event) => setFeature(event.target.value)} /></label>
    <div className="modal-actions">
      {why && <WriteBlocked reason={why} />}
      <button type="button" className="ghost" onClick={onClose}>Cancel</button>
      <button type="button" className="primary" disabled={Boolean(why)} onClick={() => onDone({ ...next, id: item?.id ?? newItemId() })}>{item ? 'Change' : 'Add'}</button>
    </div>
  </Modal>
}
