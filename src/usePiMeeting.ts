import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from 'react'
import { listJobs, recordJob, runInBackground, subscribeJobs } from './backgroundJobs'
import type { AzureConfig } from './azureDevOps'
import type { ReviewViewer } from './piReviewPost'
import { downloadHtml } from './publishTarget'
import { downloadPptx } from './download'
import { buildMeetingPptx, meetingPptxName } from './piMeetingPptx'
import { meetingLook } from './piMeetingHtmlTemplate'
import type { Risk } from './risks'
import { buildMeetingHtml, canConductMeeting, maxRiskSlideFields, isMeetingHtml, maxMeetingBytes, meetingBytes, meetingFolder, meetingName, meetingPath, meetingPi, meetingSaveBlock, meetingSlides, meetingTitle, risksNotRead, savedMeetingsKey, type Meeting } from './piMeeting'
import { arrangementSaveBlock, deckFor, gitCopyNotTicked, inScope, readSavedArrangement, saveDeckArrangementTo, type ArrangementSaveState, type MeetingArrangement, type MeetingScope } from './piMeetingArrange'
import { reviewStartLabel } from './piReviewStart'
import { exportStamp } from './printExport'
import { formatShortDate } from './format'
import { prepareMeeting, type MeetingContext, type MeetingRow, type RisksRead } from './piMeetingPrepare'
import { toolsReader } from './piMeetingTools'
import { countInsightSlides, insightsReader } from './piMeetingInsightsRead'
import type { PiFormSetup } from './piReviewSetup'
import type { ReviewEnv } from './reviewEnv'
import { rateLimitWait } from './azureClient'
import { readDiscussionInto } from './piReviewPost'
import { discussionOf, piLabel } from './piReview'
import { GitConflictError } from './gitStorage'
import { slideKindLabel } from './piMeetingSlides'
import { recordReason, recordStamp, type AnyRecords, type RecordFields } from './records'
import { actionsNotRead, emptyNotes, kindList, notReadLine, notesPath, notesSaveBlock, parseNotes, saveNotes, withActions, type KindList, type PiNotes } from './piMeetingActions'
import type { ConfirmSource } from './piMeetingConfirm'
import { myPresentation, myPresentationFile } from './piMyPresentation'
import { emptyArrangement } from './piMeetingArrange'

// PIR-40…PIR-47 Conduct PI Meeting on PI Review: who may build it and why not, the build as one Background jobs entry
// (read the Discussions not read yet, build the slides, download the file, then keep a copy in the Git data repository
// when that is possible), and the PI's saved meetings with Open and Download. The presentation itself: src/piMeeting.ts;
// the page parts: src/pages/PiMeeting.tsx.
const meetingJobKey = 'pireview:meeting'
// REC-07: the risk fields set up as hidden (none when the setup is missing, cannot be read or cannot be used).
async function hiddenRiskFields(read?: () => Promise<{ text: string | null }>): Promise<('description' | 'features')[]> {
  if (!read) return []
  try {
    const { text } = await read()
    if (!text?.trim()) return []
    const { parseRecordsSetup, setupOf } = await import('./recordsSetup')
    const fields = setupOf(parseRecordsSetup(text)).risks.fields
    return (['description', 'features'] as const).filter((field) => fields[field] === 'hidden')
  } catch { return [] }
}
// What the page's Git storage offers for the meetings (useGitStorage).
export interface MeetingGit {
  connected: boolean; readOnly: boolean; isSample: boolean
  // PM-23: the repository and branch the meetings are read from (the list is read again when they change).
  config?: { owner: string; repo: string; branch: string } | null
  listMeetings: (folder: string) => Promise<string[]>; readMeeting: (path: string) => Promise<string>; writeMeeting: (path: string, html: string, commitMessage: string) => Promise<{ sha: string; commitUrl: string }>
  // PIR-204: the project risks file (risks/risks.json) for the Risks slide.
  readRisks?: () => Promise<{ text: string | null }>
  // REC-07: the setup of the records (records-setup.json): a risk field set up as hidden is left out of the slide.
  readRecordSetup?: () => Promise<{ text: string | null }>
  // PIR-228: the Tool Validations master list (tool-validations.json) for the Tools slide — read only.
  readToolValidations?: () => Promise<{ text: string | null }>
  // PIS-07: the PI Review Insights file (dashboards/builtin-pireviewsummary.json) — read only, for the Insight slides.
  readDashboard?: (id: string) => Promise<{ text: string | null }>
  // PIR-110: the PowerPoint template kept in Storage (null: none).
  readMeetingTemplate?: () => Promise<Uint8Array | null>
  // PIR-183, PIR-187: this PI's slide arrangement (arrangement.json next to its meetings; null: none saved).
  readMeetingArrangement?: (pi: string) => Promise<string | null>; writeMeetingArrangement?: (pi: string, text: string, commitMessage: string, base?: string | null) => Promise<{ text: string }>
  // PIR-257, PIR-259: the team's actions of a PI (pi-review-testing/PI-<pi>.json) — read for the whole deck, written from Conduct.
  readMeetingActions?: (pi: string) => Promise<{ text: string | null; sha: string | null }>; writeMeetingActions?: (pi: string, text: string, sha: string | null, commitMessage: string) => Promise<unknown>
  // PIR-262: the improvements and AI initiatives files (read only) for the Improvements question slide.
  readRecords?: (kind: 'improvements' | 'initiatives') => Promise<{ text: string | null }>
}
// PIR-262: the kinds of records on the Improvements question slide — each only while it is switched on (REC-06).
export type MeetingKinds = Partial<Record<'improvements' | 'initiatives', { on: boolean; fields: RecordFields }>>
export type MeetingLists = { improvements?: KindList; initiatives?: KindList }
// PIR-255…PIR-259: the team's actions of the whole deck — pi: the PI as the file names it; base: the file as read;
// notRead: why it was not read (a fixed reason, PIR-257; null: read); note: what is said on screen about it; fileError:
// why nothing may be saved over it (it could not be read or used).
export interface DeckActions { pi: string; base: PiNotes; notRead: string | null; note: string; fileError: string }
// PIR-180…PIR-189: the meeting on screen — the snapshot built (scoped or the whole deck: full), its file name and time,
// what was not read, and this PI's arrangement in Git (who saved it, why none could be read).
// PIR-172: template — the team's PowerPoint template from Storage (null: none), so the slides on screen have its look.
// PIR-187 (KB-179…KB-181): pi — the PI the deck was built for, which Save and Download use whatever
// PI is chosen on the page now; base — the arrangement text read when it was built (null: none saved), what a save is
// compared with; blocked — why this deck must not save (the arrangement could not be read or used); newer — an
// arrangement someone else saved since, kept in Git, until the person reloads it.
export interface MeetingDeck { pi: string; meeting: Meeting; at: Date; file: string; readNote: string; full: boolean; arrangement: MeetingArrangement; savedBy: string; note: string; template: Uint8Array | null; base: string | null; blocked: string; newer: { arrangement: MeetingArrangement; savedBy: string; text: string } | null; actions: DeckActions | null }
// PIR-51…PIR-57, PIR-150: the executive context and a row of the PI (src/piMeetingPrepare.ts).
export type { MeetingContext } from './piMeetingPrepare'
type Row = MeetingRow
// PIR-409, PIR-410: preview — My PI Review's Preview My PI Presentation: whose (the person whose list it is, "you" for
// one's own) and block (why the viewer may not preview or download it, '' when they may: presentationBlock).
export interface MeetingPreview { whose: string; person: string; block: string }
export interface MeetingInput { preview?: MeetingPreview; pi: string; rows: Row[]; setup: PiFormSetup; start: string; inRange: boolean; config: AzureConfig | null; pat: string; readBlocked: string; viewer: ReviewViewer & { env: { name?: string } | null }; git?: MeetingGit; context?: MeetingContext; scope: MeetingScope; lists?: boolean; kinds?: MeetingKinds }
type Saved = { state: 'idle' | 'loading' | 'done' | 'error'; paths: string[]; error: string }
const fileOf = (path: string) => path.slice(path.lastIndexOf('/') + 1)
const sizeText = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`

// PIR-181 (PM-60): scope — whose slides Review shows; required, so a new caller that forgets it
// cannot show the whole deck to anyone (no fail-open default).
export function usePiMeeting({ pi, rows, setup, start, inRange, config, pat, readBlocked, viewer, git, context, scope, lists = true, kinds, preview }: MeetingInput) {
  const jobs = useSyncExternalStore(subscribeJobs, listJobs)
  const building = jobs.some((job) => job.key === meetingJobKey && job.state === 'running')
  const shown = canConductMeeting(viewer.can)
  const name = meetingPi(pi)
  // PIR-40: why the button is disabled ('' when it is not).
  const why = !pi ? 'Choose a PI first.' : !inRange ? `${name} is before PI Review starts (${reviewStartLabel(start)}).` : !rows.length ? 'No Features in this PI.' : context?.historyLoading ? 'The Historical hours are still being read from Git: wait a moment.' : building ? 'Building the PI Review Meeting — see Background jobs.' : ''
  // PIR-47: why the copy cannot be kept in Git; the download is never blocked by it.
  const saveWhy = meetingSaveBlock({ viewingAs: viewer.viewingAs, rolesMissing: viewer.readOnly, isSample: viewer.isSample || Boolean(git?.isSample), connected: Boolean(git?.connected), readOnly: Boolean(git?.readOnly) })
  const listable = Boolean(lists && pi && git?.connected && !git.isSample && !viewer.isSample)
  const folder = meetingFolder(name)
  // The saved meetings of the PI: listed when the PI (or Git) changes and on ↻ Refresh or after a save (round).
  const [round, setRound] = useState(0)
  const [listing, setListing] = useState<{ key: string; paths: string[]; error: string } | null>(null)
  // PM-23: the key names the repository and branch too, so another repository or branch with the same PI reads again.
  const prefix = savedMeetingsKey(folder, git?.config), key = listable ? `${prefix}${round}` : ''
  const listMeetings = useEffectEvent((at: string) => git ? git.listMeetings(at) : Promise.resolve([]))
  useEffect(() => {
    if (!key) return
    let alive = true
    listMeetings(folder).then((paths) => { if (alive) setListing({ key, paths: [...paths].sort((a, b) => b.localeCompare(a)), error: '' }) }, (failure: unknown) => { if (alive) setListing({ key, paths: [], error: failure instanceof Error ? failure.message : String(failure) }) })
    return () => { alive = false }
  }, [key, folder])
  const saved: Saved = !key ? { state: 'idle', paths: [], error: '' } : listing?.key === key ? { state: listing.error ? 'error' : 'done', paths: listing.paths, error: listing.error } : { state: 'loading', paths: listing?.key.startsWith(prefix) ? listing.paths : [], error: '' }
  const refresh = () => setRound((value) => value + 1)
  // The last result on this page, for the PI it was for.
  const [noted, setNoted] = useState<{ folder: string; tone: 'success' | 'warning' | 'error'; text: string } | null>(null)
  const note = noted?.folder === folder ? noted : null
  const setNote = (value: { tone: 'success' | 'warning' | 'error'; text: string } | null, at = folder) => setNoted(value && { ...value, folder: at })

  // PIR-42…PIR-47, PIR-181: one build — a snapshot of the Features shown and their Discussions at the click; scoped: a
  // Review of the person's own slides (PM-57: the pure step in src/piMeetingPrepare.ts).
  // PIR-204: the open risks for the Risks slide, read at the click; not read with sample data or without Git storage,
  // and a file that cannot be read or used is named on the slide instead of shown as "no risks".
  const readRisks: RisksRead = async () => {
    if (viewer.isSample || git?.isSample) return { risks: 'not-read', note: risksNotRead.sample }
    if (!git?.readRisks || !git.connected) return { risks: 'not-read', note: risksNotRead.noGit }
    try {
      const { parseRisks, liveRisks } = await import('./risks')
      // The reason on the slide is a fixed text: a Git error can name the repository, which the deck never holds (PIR-43).
      let text: string | null
      try { text = (await git.readRisks()).text } catch { return { risks: 'not-read', note: risksNotRead.failed('the read failed') } }
      const file = parseRisks(text)
      // REC-06, REC-07: the slide is built whether Risks are on or off; a hidden field is not on it (a hidden description is not in the snapshot either; the Features still decide which PI's slide a risk is on).
      // The setup read fails safe: missing, unreadable or unusable is the built-in setup (every field shown).
      const hidden = await hiddenRiskFields(git.readRecordSetup)
      // RCF-13: the fields of risks as risks/risks.json sets them up (else as released, with the modes above): the shown
      // ones after the title, in their order — the Status only when it has values besides Open and Closed.
      const { riskRecords } = await import('./risks')
      const { valueText, entryValue, modeIn, fieldOf } = await import('./recordFields')
      const setup = riskRecords.setupOf(file, Object.fromEntries(hidden.map((field) => [field, 'hidden'])))
      const shown = setup.fields.filter((field) => field.mode !== 'hidden' && field.key !== 'title' && (field.key !== 'status' || (field.values?.length ?? 0) > 2))
      const others = shown.filter((field) => field.key !== 'description' && field.key !== 'features')
      // A date as on the page ("18 Dec 2026"), so the slide column stays narrow.
      const textOf = (risk: Risk, key: string) => { const field = setup.fields.find((entry) => entry.key === key); return key === 'status' ? riskRecords.statusLabel(risk.status, file) : field?.type === 'date' ? formatShortDate(String(entryValue(risk, key) ?? ''), '') : valueText(field, entryValue(risk, key)) }
      return {
        // REC-16: in the order the managers set on the page Risks, when they set one.
        risks: (riskRecords.orderOf(file) ? riskRecords.inOrder(file) : liveRisks(file)).filter((risk) => risk.status !== 'closed').map((risk) => ({ id: risk.id, title: risk.title, description: modeIn(setup, 'description') === 'hidden' ? '' : risk.description, features: risk.features.map((feature) => ({ ...feature })), by: risk.by, at: risk.at,
          ...(others.length ? { values: Object.fromEntries(others.slice(0, maxRiskSlideFields).map((field) => [field.key, textOf(risk, field.key)]).filter(([, value]) => value)) } : {}) })),
        ...(hidden.length ? { hidden } : {}), ...(riskRecords.orderOf(file) ? { ordered: true } : {}),
        fields: shown.map((field) => ({ key: field.key, label: field.label, type: field.type })), title: fieldOf(setup, 'title')?.label ?? 'Risk',
      }
    } catch { return { risks: 'not-read', note: risksNotRead.failed('the risks file cannot be used') } }
  }
  // DSC-13: the PI review store's hooks (loaded on demand): the meeting's Features checked first, then read from the store.
  // The check's reads refresh the Discussions of this page load (readDiscussionInto).
  const storeOf = async () => {
    const env = viewer.env as ReviewEnv | null
    if (!env?.reviewGit) return undefined
    const { meetingStore } = await import('./piReviewStore')
    return meetingStore(env, pi, start, { rateWait: rateLimitWait, read: async (id) => {
      const item = rows.find((row) => row.item.id === id)?.item
      if (!item || !env.config) throw new Error('The Discussion was not read.')
      await readDiscussionInto(env.config, env.pat, item, { fresh: true })
      const entry = discussionOf(item.key)
      if (entry?.state !== 'done') throw new Error('The Discussion was not read.')
      return { comments: entry.comments, capped: entry.capped }
    } })
  }
  const prepareAt = (scoped: boolean) => prepareMeeting({ pi, rows, setup, start, config, pat, readBlocked, viewer, context, scope, risks: readRisks, tools: toolsReader(git, Boolean(viewer.isSample)), insights: insightsReader(git, Boolean(viewer.isSample), context?.sees), store: storeOf }, scoped)
  // PIR-183: a PI's saved slide arrangement (none without Git storage, with sample data or when it cannot be read —
  // the setup order is then used, with the reason; PM-46: on the deck also when none is read at all).
  const readsArrangement = Boolean(git?.readMeetingArrangement && git.connected && !git.isSample && !viewer.isSample)
  const unreadWhy = viewer.isSample || git?.isSample ? 'Synthetic sample data is loaded: the setup order is used; a saved slide arrangement is not read.' : 'Git storage is not connected (My settings → Connections): the setup order is used; a saved slide arrangement is not read.'
  const readSaved = (at: string, onDeck = false) => readSavedArrangement(readsArrangement && git?.readMeetingArrangement ? git.readMeetingArrangement : null, at, onDeck ? unreadWhy : '')
  // PIR-112, PIR-118, PIR-172: the team template from Storage when there is one (else the built-in layout / look).
  async function readTemplate(target: MeetingGit | undefined, format: 'html' | 'pptx') {
    let template: Uint8Array | null = null, templateNote = ''
    if (target?.readMeetingTemplate && target.connected && !target.isSample && !viewer.isSample) {
      try { template = await target.readMeetingTemplate() } catch (failure) { templateNote = ` The template could not be read from Storage (${failure instanceof Error ? failure.message : String(failure)}): the built-in ${format === 'pptx' ? 'layout' : 'look'} is used.` }
    }
    return { template, templateNote }
  }
  // PIR-257: the team's actions of the PI, read in the build's job (whole deck only). The reason on a slide is a fixed
  // text; the Git error is said on screen only (PIR-43).
  const filePi = piLabel(pi)
  async function readActions(at: string): Promise<DeckActions> {
    const none = (notRead: string, note = '', fileError = ''): DeckActions => ({ pi: at, base: emptyNotes(at), notRead, note, fileError })
    if (viewer.isSample || git?.isSample) return none(actionsNotRead.sample)
    if (!git?.readMeetingActions || !git.connected) return none(actionsNotRead.noGit)
    let text: string | null
    try { text = (await git.readMeetingActions(at)).text }
    catch (failure) { return none(actionsNotRead.failed, `The team’s actions of ${at} could not be read from Git (${failure instanceof Error ? failure.message : String(failure)}): the action slides say so.`, 'it could not be read, so saving would replace it unseen. Close the meeting and open it again.') }
    try { return { pi: at, base: text ? parseNotes(text, at) : emptyNotes(at), notRead: null, note: '', fileError: '' } }
    catch (failure) { const why = failure instanceof Error ? failure.message : String(failure); return none(actionsNotRead.unusable, `The actions file of ${at} (${notesPath(at)}) cannot be used, so nothing is saved over it: ${why}`, why) }
  }
  // PIR-262: the open improvements and AI initiatives for the page actions' build (read only, in the job).
  async function readLists(): Promise<MeetingLists> {
    const lists: MeetingLists = {}
    for (const key of ['improvements', 'initiatives'] as const) {
      const fields = kinds?.[key]
      if (!fields?.on) continue
      const kind: AnyRecords = key === 'improvements' ? (await import('./improvements')).improvementRecords.any : (await import('./aiInitiatives')).initiativeRecords.any
      const isSample = Boolean(viewer.isSample || git?.isSample), connected = Boolean(git?.connected && git.readRecords)
      const note = (fileError: string) => kind.listNote({ isSample, connected, loaded: true, fileError })
      if (isSample || !connected || !git?.readRecords) { lists[key] = kindList(kind, { file: kind.empty(), ready: false, note: note('') }, fields.fields); continue }
      // A file that cannot be read or used is named with a fixed reason (never a Git error on a slide, PIR-43).
      try { lists[key] = kindList(kind, { file: kind.parse((await git.readRecords(key)).text), ready: true, note: '' }, fields.fields) }
      catch { lists[key] = kindList(kind, { file: kind.empty(), ready: false, note: note('it could not be read or used') }, fields.fields) }
    }
    return lists
  }
  // PIR-255, PIR-257, PIR-260: the meeting with the action slides (whole deck), from the notes given and the lists.
  const actionsOn = (meeting: Meeting, actions: DeckActions, notes: PiNotes, lists: MeetingLists) => withActions(meeting, { full: true }, notes, { labels: slideKindLabel, ...lists, ...(actions.notRead ? { notRead: { pi: actions.pi, reason: actions.notRead } } : {}) })
  const notReadText = (actions: DeckActions) => actions.notRead === actionsNotRead.failed || actions.notRead === actionsNotRead.unusable ? ` ${notReadLine(actions.pi, actions.notRead)}` : ''
  // PIR-47, PIR-112, PIR-185: deliver a built meeting — the PowerPoint deck (downloaded only, in the template of Storage)
  // or the HTML file (downloaded, then a copy kept in Git) — in the meeting's arrangement.
  // pi: the PI the meeting was built for (PM-01, KB-179) — its folder in Git, never the PI chosen on the page now.
  // copy (CON-151, D5): whether the HTML copy is saved to Git — Conduct's "Also save a copy to Git" tick box; Conduct PI
  // Meeting on the page always saves it (PIR-47).
  async function deliver(format: 'html' | 'pptx', meeting: Meeting, at: Date, file: string, readNote: string, progress: (text: string) => void, target: MeetingGit | undefined, pi: string, copy = true) {
    const read = await readTemplate(target, format), template = read.template
    let templateNote = read.templateNote
    if (format === 'pptx') {
      // A template that cannot be used fails the .pptx job with the reason.
      progress('Building the PowerPoint deck…')
      const deck = await buildMeetingPptx(meeting, template, at), pptxFile = meetingPptxName(file)
      downloadPptx(deck.bytes, pptxFile)
      const text = `Downloaded ${pptxFile} (${deck.slides} slides, ${deck.builtIn ? 'the built-in layout' : 'the team template'}).${deck.charts ? ` The charts of ${deck.charts} slide${deck.charts === 1 ? '' : 's'} are shown as their tables.` : ''}${deck.warnings.length ? ` ${deck.warnings.join(' ')}` : ''}${templateNote}${readNote}`
      setNote({ tone: deck.warnings.length || templateNote || readNote ? 'warning' : 'success', text }, meetingFolder(pi))
      return { text }
    }
    // PIR-167…PIR-173: the HTML deck in the template's look (its Title, dividers, Feature slides, closing slide and
    // footer); a template that cannot be used gives the deck's own look and a note. PIR-185: in the arrangement (deckPlan).
    const drawn = template ? await meetingLook(meeting, template) : { notes: [] as string[] }
    if (drawn.notes.length) templateNote += ` ${drawn.notes.join(' ')}`
    const html = await buildMeetingHtml(meeting, drawn.look), slides = drawn.look?.pages.length ?? meetingSlides(meeting).length
    downloadHtml(html, file.replace(/\.html$/, ''))
    const done = `Downloaded ${file} (${slides} slides${drawn.look ? ', in the team template' : ''}).${templateNote}${readNote}`
    const finish = (tone: 'success' | 'warning' | 'error', text: string, failed = false) => { setNote({ tone, text }, meetingFolder(pi)); return { text, failed } }
    if (saveWhy || !target) return finish('warning', `${done} ${saveWhy}`)
    if (!copy) return finish(readNote || templateNote ? 'warning' : 'success', `${done} ${gitCopyNotTicked}`)
    const bytes = meetingBytes(html)
    if (bytes > maxMeetingBytes) return finish('error', `${done} Not saved to Git: the file is ${sizeText(bytes)}, more than the ${sizeText(maxMeetingBytes)} kept in Git.`, true)
    progress('Saving a copy to Git…')
    try {
      const taken = (await target.listMeetings(meetingFolder(pi)).catch(() => [] as string[])).map(fileOf)
      const path = meetingPath(pi, at, taken)
      await target.writeMeeting(path, html, `${meetingTitle(pi)} (built ${exportStamp(at)})`)
      refresh()
      return finish(readNote || templateNote ? 'warning' : 'success', `${done} Saved to Git as ${path}.`)
    } catch (failure) {
      return finish('error', `${done} Not saved to Git: ${failure instanceof Error ? failure.message : String(failure)}`, true)
    }
  }
  // PIR-40, PIR-112: Conduct PI Meeting and Download .pptx — the whole deck, in this PI's arrangement (PIR-185).
  function run(format: 'html' | 'pptx') {
    if (why || !shown) return
    const { at, file, prepare } = prepareAt(false), target = git, pi = name
    setNote(null)
    runInBackground(meetingJobKey, `${meetingName} · ${name}${format === 'pptx' ? ' · .pptx' : ''}`, async (progress) => {
      const { meeting, readNote } = await prepare(progress)
      const saved = await readSaved(pi)
      // PIR-260: the team's actions as saved in Git at the click, and the open improvements and AI initiatives.
      progress('Reading the team’s actions…')
      const actions = await readActions(filePi), lists = await readLists()
      // PIS-12: the person who clicked Conduct PI Meeting or Download .pptx is named on the first slide (not Open PI Meeting).
      return deliver(format, actionsOn({ ...meeting, ...(meeting.builtBy && meeting.builtBy !== 'Unknown' ? { conductedBy: meeting.builtBy } : {}), arrangement: saved.arrangement }, actions, actions.base, lists), at, file, readNote + (saved.note ? ` ${saved.note}` : '') + notReadText(actions), progress, target, pi)
    })
  }

  // PIR-180…PIR-189: the meeting on screen — Review (everyone: look only, the slides in the person's scope) and Conduct
  // (pireview.conduct: the whole deck, arranged and hidden for this PI's meeting, saved in Git, downloaded as HTML or .pptx).
  const [deck, setDeck] = useState<MeetingDeck | null>(null)
  // PM-01 (KB-179): the PI chosen now — a deck built for another PI is not opened, and an open one is closed when the PI
  // changes, so nothing of one PI is shown, saved or downloaded on another PI's page.
  const chosen = useRef(name)
  useEffect(() => { chosen.current = name }, [name])
  if (deck && !deckFor(deck, name)) setDeck(null)
  const scoped = !scope.full
  // PIR-411: the preview of someone else's list only for its Product Owner (preview.block).
  const whose = preview?.whose ?? 'you'
  const reviewWhy = preview?.block || why || (scoped && !rows.some((row) => inScope(scope, row.item, row.epic?.id)) ? `None of the Features of ${name} is assigned to ${whose} or under an Epic ${whose === 'you' ? 'you are' : `${whose} is`} the Product Owner of.` : '')
  function openDeck() {
    if (reviewWhy) return
    const { at, file, prepare } = prepareAt(scoped), pi = name
    runInBackground(meetingJobKey, `${meetingName} · ${pi} · on screen`, async (progress) => {
      const prepared = await prepare(progress)
      // PIR-409: the preview — a slide per reviewed Feature and the Learnings and Struggles, without this PI's arrangement.
      const meeting = preview ? myPresentation(prepared.meeting) : prepared.meeting
      if (!preview) progress('Reading the slide arrangement…')
      const saved = preview ? { arrangement: emptyArrangement(), savedBy: '', note: '', base: null, blocked: '' } : await readSaved(pi, true), { template, templateNote } = await readTemplate(git, 'html')
      const readNote = prepared.readNote + templateNote
      // PIR-255, PIR-257: the whole deck reads the team's actions; a scoped deck has none (LIM-576).
      const actions = scoped ? null : await readActions(filePi)
      if (!deckFor({ pi }, chosen.current)) return { text: `${meetingTitle(pi)} was built but not opened: ${chosen.current || 'another PI'} is chosen on the page now. Choose ${pi} and open the meeting again.`, failed: true }
      setDeck({ pi, meeting, at, file, readNote, full: !scoped, arrangement: saved.arrangement, savedBy: saved.savedBy, note: saved.note, template, base: saved.base, blocked: saved.blocked, newer: null, actions })
      return { text: `Opened ${meetingTitle(pi)} on screen (${meetingSlides({ ...meeting, arrangement: saved.arrangement }).length} slides${scoped ? ', your slides only' : ''}).${readNote}${saved.note ? ` ${saved.note}` : ''}` }
    })
  }
  // PIR-187: the save state of the arrangement (the rights are checked again in saveArrangement itself).
  const arrangeState: ArrangementSaveState = { canConduct: shown, viewingAs: viewer.viewingAs, rolesMissing: viewer.readOnly, isSample: viewer.isSample || Boolean(git?.isSample), connected: Boolean(git?.connected && git.writeMeetingArrangement), readOnly: Boolean(git?.readOnly) }
  const arrangeWhy = arrangementSaveBlock(arrangeState)
  // PIR-187 (decision D1): for the PI the deck was built for (KB-179), from the arrangement it read
  // (KB-180, KB-181): when someone else saved one since, theirs is kept, the person is told and may reload it; the
  // person's changes stay on screen (they are not replaced unasked, PM-64).
  async function saveDeckArrangement(value: MeetingArrangement) {
    if (!deck) return false
    const current = deck
    const target = git?.writeMeetingArrangement ? { writeMeetingArrangement: git.writeMeetingArrangement } : undefined
    const same = (now: MeetingDeck | null): now is MeetingDeck => Boolean(now && now.pi === current.pi && now.at === current.at)
    const result = await saveDeckArrangementTo(target, arrangeState, current, value, viewer.env?.name?.trim() || 'Unknown')
    if (result.outcome === 'kept') setDeck((now) => same(now) ? { ...now, newer: { arrangement: result.arrangement, savedBy: result.savedBy, text: result.base } } : now)
    if (result.outcome === 'saved') setDeck((now) => same(now) ? { ...now, arrangement: result.arrangement, savedBy: result.savedBy, note: '', base: result.base, newer: null } : now)
    recordJob('pireview:arrangement', `${meetingName} · ${current.pi} · slide arrangement`, { text: result.text, failed: result.outcome !== 'saved' })
    return result.outcome === 'saved'
  }
  // D1: show the newer arrangement kept in Git (it replaces the person's changes on screen, at their choice).
  const reloadNewer = () => setDeck((now) => now?.newer ? { ...now, arrangement: now.newer.arrangement, savedBy: now.newer.savedBy, base: now.newer.text, newer: null, note: '' } : now)
  // PIR-188: Download HTML / .pptx in Conduct — the same snapshot, in the arrangement shown, for the PI it was built for.
  // CON-151 (D5): copy — the HTML copy goes to Git only when "Also save a copy to Git" is ticked.
  // PIR-260: with the actions shown (typed, saved or not) and the lists on the slide.
  function deckDownload(format: 'html' | 'pptx', value: MeetingArrangement, copy = false, shownActions?: { notes: PiNotes; lists: MeetingLists }) {
    if (!deck || !deck.full || !shown) return
    const target = git, current = deck, arranged = { ...current.meeting, arrangement: value }
    const meeting = current.actions ? actionsOn(arranged, current.actions, shownActions?.notes ?? current.actions.base, shownActions?.lists ?? {}) : arranged
    runInBackground(meetingJobKey, `${meetingName} · ${current.pi}${format === 'pptx' ? ' · .pptx' : ''}`, async (progress) => deliver(format, meeting, current.at, current.file, current.readNote, progress, target, current.pi, copy))
  }
  // PIR-259: why the deck's actions cannot be saved ('' when they can); checked again in the save itself.
  const actionsSaveWhy = (now: MeetingDeck | null) => !now?.actions ? 'This deck holds your slides only: the actions are in the whole deck.' : notesSaveBlock({ isSample: Boolean(viewer.isSample || git?.isSample), viewingAs: Boolean(viewer.viewingAs), connected: Boolean(git?.connected && git.readMeetingActions && git.writeMeetingActions), readOnly: Boolean(git?.readOnly),
    rightWhy: viewer.readOnly ? 'The roles file is not loaded yet: the actions cannot be saved.' : !shown ? 'Only people with the “PI Review Meeting: conduct” right (by default Scrum Master, Admin, Tool Owner and People Manager) can write the actions. An Admin can change this in Admin → People & access → Role rights.' : '',
    fileError: now.actions.fileError, loaded: true })
  const actionsJob = (at: string) => `pireview:actions:${at}`
  // PIR-259: Save actions to Git — the actions typed (mine) on the file as the deck read it, merged with what someone
  // else saved since (saveNotes), for the PI the deck was built for (PM-01).
  function saveDeckActions(mine: PiNotes) {
    if (!deck?.actions || actionsSaveWhy(deck)) return
    const current = deck, from = deck.actions.base, at = deck.actions.pi, by = viewer.env?.name?.trim() || '', target = git
    const same = (now: MeetingDeck | null): now is MeetingDeck => Boolean(now && now.pi === current.pi && now.at === current.at)
    runInBackground(actionsJob(current.pi), `${meetingName} · ${current.pi} · actions`, async (progress) => {
      progress('Saving to Git…')
      try {
        // The right and the refusals are checked again before the write.
        const why = actionsSaveWhy(current)
        if (why || !target?.readMeetingActions || !target.writeMeetingActions) throw new Error(why || 'Git storage is not connected.')
        const { readMeetingActions, writeMeetingActions } = target
        const saved = await saveNotes({ read: () => readMeetingActions(at), write: (text, sha, message) => writeMeetingActions(at, text, sha, message), isConflict: (failure) => failure instanceof GitConflictError }, from, mine, by, recordStamp())
        setDeck((now) => same(now) && now.actions ? { ...now, actions: { ...now.actions, base: saved } } : now)
        return { text: `Saved to Git (${notesPath(at)}): the Actions, focus areas and action list of ${current.pi}, for everyone.` }
      } catch (failure) { return { text: recordReason(failure), failed: true } }
    })
  }
  // PIR-47: a saved meeting — Open in a new tab (only a file of this app version, isMeetingHtml), or Download.
  async function download(path: string) {
    if (!git) return
    try { downloadHtml(await git.readMeeting(path), fileOf(path).replace(/\.html$/, '')); setNote({ tone: 'success', text: `Downloaded ${fileOf(path)}.` }) }
    catch (failure) { setNote({ tone: 'error', text: `${fileOf(path)} could not be read from Git: ${failure instanceof Error ? failure.message : String(failure)}` }) }
  }
  async function open(path: string) {
    if (!git) return
    // The tab is opened at the click (a pop-up blocker allows it then), and filled once the file is read.
    let tab: Window | null = null
    try { tab = window.open('', '_blank') } catch { tab = null }
    try {
      const html = await git.readMeeting(path)
      if (!(await isMeetingHtml(html))) { tab?.close(); setNote({ tone: 'warning', text: `${fileOf(path)} was not built by this version of the app (or was changed in Git), so it is not opened here: Download it and open it from your computer.` }); return }
      if (!tab) { downloadHtml(html, fileOf(path).replace(/\.html$/, '')); setNote({ tone: 'warning', text: `A new tab cannot be opened here (the desktop app or a pop-up blocker): downloaded ${fileOf(path)} instead.` }); return }
      const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }))
      tab.opener = null
      tab.location.href = url
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
      setNote(null)
    } catch (failure) {
      tab?.close()
      setNote({ tone: 'error', text: `${fileOf(path)} could not be read from Git: ${failure instanceof Error ? failure.message : String(failure)}` })
    }
  }
  // PIR-410: Download .pptx / HTML of the preview — the slides shown, for the person's own use: downloaded only, never
  // saved to Git (it is not the PI's meeting); refused when the viewer may not preview the list (checked again here).
  function previewDownload(format: 'html' | 'pptx') {
    if (!deck || deck.full || !preview || preview.block) return
    const current = deck, meeting = { ...current.meeting, arrangement: current.arrangement }, file = myPresentationFile(current.pi, preview.person, current.at, format)
    runInBackground(meetingJobKey, `My PI Presentation · ${current.pi}${format === 'pptx' ? ' · .pptx' : ' · HTML'}`, async (progress) => {
      if (format === 'pptx') {
        progress('Building the PowerPoint deck…')
        const built = await buildMeetingPptx(meeting, current.template, current.at)
        downloadPptx(built.bytes, file)
        return { text: `Downloaded ${file} (${built.slides} slides, ${built.builtIn ? 'the built-in layout' : 'the team template'}): your copy, not saved to Git.` }
      }
      progress('Building the HTML file…')
      const drawn = current.template ? await meetingLook(meeting, current.template) : { notes: [] as string[] }
      const html = await buildMeetingHtml(meeting, drawn.look), slides = drawn.look?.pages.length ?? meetingSlides(meeting).length
      downloadHtml(html, file.replace(/\.html$/, ''))
      return { text: `Downloaded ${file} (${slides} slides): your copy, not saved to Git.${drawn.notes.length ? ` ${drawn.notes.join(' ')}` : ''}` }
    })
  }
  const build = () => run('html'), buildPptx = () => run('pptx')
  // PIR-234…PIR-238: what the confirmation before the full deck counts from — the build's own inputs (the moved Features
  // read with the build's step, which the build then does not repeat).
  const source: ConfirmSource = { pi, rows, settings: setup.meeting, context, config, pat, readBlocked, builtBy: viewer.env?.name?.trim() || 'Unknown', team: context?.team ?? '', insightSlides: () => countInsightSlides(git, Boolean(viewer.isSample)) }
  return { source, shown, why, saveWhy, building, build, buildPptx, saved, refresh, listable, note, open, download, name, deck, openDeck, closeDeck: () => setDeck(null), reviewWhy, scope, arrangeWhy, saveDeckArrangement, reloadNewer, deckDownload, previewDownload, preview, saveDeckActions, actionsSaveWhy, actionsJob }
}
export type PiMeeting = ReturnType<typeof usePiMeeting>

