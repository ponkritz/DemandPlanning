import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from 'react'
import { listJobs, recordJob, runInBackground, subscribeJobs } from './backgroundJobs'
import { rateLimitWait, type AzureConfig } from './azureDevOps'
import { commentsFrom, discussionOf, epicOf, latestComment, moveLabel, piFeatures, piOptions, readDiscussions, reviewComments, reviewSplit } from './piReview'
import { meetingExec, piMonths, piSpanOf, teamInputs, type ExecFeature } from './piMeetingData'
import { featureTeams, storiesToRead, storyReadNote, storyReviews } from './piMeetingTeam'
import { defaultMeetingSettings } from './piMeetingSettings'
import { meetingReleaseInputs, meetingStreamEpics, monthsTouching } from './piMeetingSources'
import { longRunning } from './piMeetingData'
import { piName } from './myWork'
import type { AzureIteration } from './azureRead'
import type { CapacitySettings } from './capacity'
import type { AppState } from './domain'
import type { AzureConnectionProfileSummary } from './azureCredentials'
import type { EpicSetupFile } from './epicSetup'
import { meetingOwners, streamOwners } from './epicOwners'
import { readDiscussionInto, type ReviewViewer } from './piReviewPost'
import { requestAzure } from './azureClient'
import { historyOf, movedCandidates, movedFeatures, movedReadNote, readHistories, type HistoryRead } from './piMeetingMoved'
import { exportStamp } from './printExport'
import { downloadHtml } from './publishTarget'
import { downloadPptx } from './download'
import { buildMeetingPptx, meetingPptxName } from './piMeetingPptx'
import { meetingLook } from './piMeetingHtmlTemplate'
import { buildMeetingHtml, canConductMeeting, isMeetingHtml, maxMeetingBytes, meetingBytes, meetingFeatures, meetingFileName, meetingFolder, meetingName, meetingPath, meetingPi, meetingSaveBlock, meetingSlides, meetingTitle, savedMeetingsKey, type Meeting } from './piMeeting'
import { arrangementSaveBlock, deckFor, gitCopyNotTicked, inScope, readSavedArrangement, saveDeckArrangementTo, scopedKinds, type ArrangementSaveState, type MeetingArrangement, type MeetingScope } from './piMeetingArrange'
import { reviewStartLabel } from './piReviewStart'
import type { PiFormSetup } from './piReviewSetup'
import type { AzureWorkItem } from './domain'
import type { HistoryFile } from './history'

// PIR-40…PIR-47 Conduct PI Meeting on PI Review: who may build it and why not, the build as one Background jobs entry
// (read the Discussions not read yet, build the slides, download the file, then keep a copy in the Git data repository
// when that is possible), and the PI's saved meetings with Open and Download. The presentation itself: src/piMeeting.ts;
// the page parts: src/pages/PiMeeting.tsx.
const meetingJobKey = 'pireview:meeting'
// What the page's Git storage offers for the meetings (useGitStorage).
export interface MeetingGit {
  connected: boolean; readOnly: boolean; isSample: boolean
  // PM-23: the repository and branch the meetings are read from (the list is read again when they change).
  config?: { owner: string; repo: string; branch: string } | null
  listMeetings: (folder: string) => Promise<string[]>; readMeeting: (path: string) => Promise<string>; writeMeeting: (path: string, html: string, commitMessage: string) => Promise<{ sha: string; commitUrl: string }>
  // PIR-110: the PowerPoint template kept in Storage (null: none).
  readMeetingTemplate?: () => Promise<Uint8Array | null>
  // PIR-183, PIR-187: this PI's slide arrangement (arrangement.json next to its meetings; null: none saved).
  readMeetingArrangement?: (pi: string) => Promise<string | null>; writeMeetingArrangement?: (pi: string, text: string, commitMessage: string, base?: string | null) => Promise<{ text: string }>
}
// PIR-180…PIR-189: the meeting on screen — the snapshot built (scoped or the whole deck: full), its file name and time,
// what was not read, and this PI's arrangement in Git (who saved it, why none could be read).
// PIR-172: template — the team's PowerPoint template from Storage (null: none), so the slides on screen have its look.
// PIR-187 (changed 30 Nov 2026; KB-179…KB-181): pi — the PI the deck was built for, which Save and Download use whatever
// PI is chosen on the page now; base — the arrangement text read when it was built (null: none saved), what a save is
// compared with; blocked — why this deck must not save (the arrangement could not be read or used); newer — an
// arrangement someone else saved since, kept in Git, until the person reloads it.
export interface MeetingDeck { pi: string; meeting: Meeting; at: Date; file: string; readNote: string; full: boolean; arrangement: MeetingArrangement; savedBy: string; note: string; template: Uint8Array | null; base: string | null; blocked: string; newer: { arrangement: MeetingArrangement; savedBy: string; text: string } | null }
type Row = { item: AzureWorkItem; epic?: AzureWorkItem; movedTo?: string; wasIn?: string[] }
// PIR-51…PIR-57: what the executive slides are worked out from — every fetched item (hours, utilization, the previous PI,
// long-running Features), the iteration tree (the PI's dates), the capacity settings, the Release Details data and the
// Epic setup (releases and their Release Classification). PIR-150: history — the imported Historical hours (Admin → Data
// & history; null without Git storage or an import): the hours of the PI's months before its cut-off come from it.
export interface MeetingContext {
  items: AzureWorkItem[]; iterations: AzureIteration[] | null; capacity: CapacitySettings; absenceEpicId?: number; withStories: boolean; history?: HistoryFile | null
  releaseState: Pick<AppState, 'azureSources' | 'releaseSource'> & Partial<Pick<AppState, 'releaseSourceSettings'>>; profiles: AzureConnectionProfileSummary[]; epicFile: EpicSetupFile | null; team: string
}
export interface MeetingInput { pi: string; rows: Row[]; setup: PiFormSetup; start: string; inRange: boolean; config: AzureConfig | null; pat: string; readBlocked: string; viewer: ReviewViewer & { env: { name?: string } | null }; git?: MeetingGit; context?: MeetingContext; scope: MeetingScope; lists?: boolean }
type Saved = { state: 'idle' | 'loading' | 'done' | 'error'; paths: string[]; error: string }
const fileOf = (path: string) => path.slice(path.lastIndexOf('/') + 1)
const sizeText = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`

const utcDay = (at: Date) => at.toISOString().slice(0, 10)
// PIR-57: the Move to next PI of a Feature's latest headed review (any PI), else why there is none.
function latestMove(item: AzureWorkItem, setup: PiFormSetup, start: string) {
  const entry = discussionOf(item.key)
  if (entry?.state !== 'done') return 'Discussion not read'
  const comment = latestComment(reviewComments(commentsFrom(entry.comments, start).comments))
  return comment ? moveLabel(reviewSplit(comment.text, setup)) || 'Not given' : 'No headed review'
}

// PIR-181 (changed 30 Nov 2026, PM-60): scope — whose slides Review shows; required, so a new caller that forgets it
// cannot show the whole deck to anyone (no fail-open default).
export function usePiMeeting({ pi, rows, setup, start, inRange, config, pat, readBlocked, viewer, git, context, scope, lists = true }: MeetingInput) {
  const jobs = useSyncExternalStore(subscribeJobs, listJobs)
  const building = jobs.some((job) => job.key === meetingJobKey && job.state === 'running')
  const shown = canConductMeeting(viewer.can)
  const name = meetingPi(pi)
  // PIR-40: why the button is disabled ('' when it is not).
  const why = !pi ? 'Choose a PI first.' : !inRange ? `${name} is before PI Review starts (${reviewStartLabel(start)}).` : !rows.length ? 'No Features in this PI.' : building ? 'Building the PI Review Meeting — see Background jobs.' : ''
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

  // PIR-42…PIR-47: one build — a snapshot of the Features shown and their Discussions at the click. PIR-181: scoped — a
  // Review of the person's own slides: only the Features in their scope are read and built, without the previous PI, the
  // long-running Features and the executive figures (the overview slides are for the full scope only).
  function prepareAt(scoped: boolean) {
    const at = new Date(), snapshot = scoped ? rows.filter((row) => inScope(scope, row.item, row.epic?.id)) : [...rows], builtBy = viewer.env?.name?.trim() || 'Unknown'
    // PIR-51…PIR-57: the executive inputs at the click — the previous PI's Features, the long-running candidates (PIR-85:
    // by months, so also without the PI's dates).
    const settings = setup.meeting ?? defaultMeetingSettings(), today = utcDay(at), ctx = context
    const pis = ctx ? piOptions(ctx.iterations ?? [], ctx.items) : []
    const here = pis.findIndex((entry) => piName(entry).toLowerCase() === name.toLowerCase())
    const previousPath = !scoped && here >= 0 ? pis[here + 1] : undefined
    const byId = ctx ? new Map(ctx.items.map((item) => [item.id, item])) : new Map<number, AzureWorkItem>()
    const previousRows: Row[] = ctx && previousPath ? piFeatures(ctx.items, previousPath, { absenceEpicId: ctx.absenceEpicId, withStories: ctx.withStories }).map((item) => ({ item, epic: epicOf(ctx.items, item, byId) })) : []
    const { span } = piSpanOf(ctx?.iterations, name)
    const streamEpics = meetingStreamEpics(settings.streams, ctx?.releaseState.releaseSourceSettings)
    // PIR-91, PIR-93: the Features now in a later PI — of this PI and of the previous one (trend) — whose history tells
    // whether they were in it.
    const movedOf = { here: ctx ? movedCandidates(ctx.items, pi, { absenceEpicId: ctx.absenceEpicId, known: rows.map((row) => row.item.id) }).filter((item) => !scoped || inScope(scope, item, epicOf(ctx.items, item, byId)?.id)) : [], before: ctx && previousPath ? movedCandidates(ctx.items, previousPath, { absenceEpicId: ctx.absenceEpicId, known: previousRows.map((row) => row.item.id) }) : [] }
    const historyRead: HistoryRead | null = config ? (operation, extra) => requestAzure({ ...config, pat, operation, ...extra }) : null
    const candidates = ctx && !scoped ? longRunning({ items: ctx.items, streamEpics, streams: settings.streams, settings, span, spanWhy: '', today, moveOf: () => '' }).rows.map((row) => byId.get(row.id)).filter((item): item is AzureWorkItem => Boolean(item)) : []
    return { at, file: meetingFileName(name, at), prepare: async (progress: (text: string) => void): Promise<{ meeting: Meeting; readNote: string }> => {
      // PIR-93: the histories first (GETs only, a few at a time, once per page load); a candidate not read is left out.
      const toCheck = [...new Map([...movedOf.here, ...movedOf.before].map((item) => [item.id, item])).values()]
      let historyWhy = readBlocked || (historyRead ? '' : 'Connect the Time Writing connection (with its PAT) to read the history')
      if (toCheck.length && !historyWhy && historyRead) {
        progress(`Reading history · 0 of ${toCheck.length}`)
        const result = await readHistories(toCheck, historyRead, { rateWait: rateLimitWait, onProgress: (done, total) => progress(`Reading history · ${done} of ${total}`) })
        historyWhy = result.stopped === 'access' ? 'access to the history was refused' : result.stopped === 'rate-limit' ? 'Azure DevOps asked to slow down' : 'the history could not be read'
      }
      const here = movedFeatures(movedOf.here, pi), before = previousPath ? movedFeatures(movedOf.before, previousPath) : { moved: [], unread: 0 }
      const historyNote = movedReadNote(toCheck.filter((item) => !historyOf(item)).length, historyWhy)
      const withMoved = (base: Row[], moved: typeof here.moved) => [...base, ...moved.map(({ item, movedTo, pis: wasIn }) => ({ item, epic: ctx ? epicOf(ctx.items, item, byId) : undefined, movedTo, wasIn }))].sort((a, b) => a.item.id - b.item.id)
      const own = withMoved(snapshot, here.moved), earlier = withMoved(previousRows, before.moved)
      // PIR-103: the User Stories under the PI's Features (at most maxStoryDiscussions) — their Discussions are read in the
      // same step, for the members' Story reviews.
      const { stories, over } = ctx ? storiesToRead(ctx.items, own.map((row) => row.item.id)) : { stories: [], over: 0 }
      const storyKeys = new Set(stories.map((entry) => entry.story.key)), ownKeys = new Set(own.map((row) => row.item.key))
      const toRead = new Map([...own.map((row) => row.item), ...earlier.map((row) => row.item), ...candidates, ...stories.map((entry) => entry.story)].map((item) => [item.key, item]))
      const isRead = (key: string) => discussionOf(key)?.state === 'done'
      const unread = [...toRead.values()].filter((item) => !isRead(item.key))
      let readNote = '', storyNote = ''
      if (unread.length && !readBlocked && config) {
        const byId = new Map(unread.map((item) => [item.id, item]))
        progress(`Reading Discussions · 0 of ${unread.length}`)
        const result = await readDiscussions(unread.map((item) => item.id), (id) => readDiscussionInto(config, pat, byId.get(id)!), { rateWait: rateLimitWait, onProgress: (done, total) => progress(`Reading Discussions · ${done} of ${total}`) })
        // The PI's own Features whose Discussion is still not read (the earlier PI's, the long-running ones and the Stories
        // count apart).
        const missing = own.filter((row) => !isRead(row.item.key)).length
        const others = unread.filter((item) => !ownKeys.has(item.key) && !storyKeys.has(item.key) && !isRead(item.key)).length
        if (missing) readNote = ` ${missing} Discussion${missing === 1 ? '' : 's'} could not be read: listed as not reviewed.`
        else if (others) readNote = ` ${others} Discussion${others === 1 ? '' : 's'} of the previous PI or of long-running Features could not be read.`
        storyNote = storyReadNote(stories.filter((entry) => !isRead(entry.story.key)).length, over, result.stopped === 'access' ? 'access was refused' : result.stopped === 'rate-limit' ? 'Azure DevOps asked to slow down' : 'the read failed')
      } else if (unread.length) {
        const missing = own.filter((row) => !isRead(row.item.key)).length, why = readBlocked || 'Connect the Time Writing connection (with its PAT) to read them'
        if (missing) readNote = ` ${missing} Discussion${missing === 1 ? ' was' : 's were'} not read (${why.replace(/\.$/, '')}): listed as not reviewed.`
        storyNote = storyReadNote(stories.filter((entry) => !isRead(entry.story.key)).length, over, why)
      } else storyNote = storyReadNote(0, over)
      readNote += historyNote + storyNote
      progress('Building the slides…')
      // PIR-102, PIR-103: each Feature's Team (its hours in the PI's months) and its members' Story reviews for the PI.
      // PIR-152, PIR-157: the Team hours — before the cut-off of the Historical hours only their rows mapped to the Feature,
      // from the cut-off on Azure DevOps.
      const teamSpan = ctx && span ? teamInputs(ctx.items, piMonths(span), ctx.history) : undefined
      const teams = ctx ? featureTeams(teamSpan?.items ?? ctx.items, own.map((row) => ({ id: row.item.id, assignedTo: row.item.assignedTo })), teamSpan?.months ?? null) : new Map()
      const reviews = storyReviews(stories, discussionOf, setup, start, name)
      const features = meetingFeatures(own, discussionOf, setup, start, name).map((feature) => ({ ...feature, ...(teams.get(feature.id) ? { team: teams.get(feature.id), ...(teamSpan?.from ? { teamFrom: teamSpan.from } : {}) } : {}), ...(reviews.get(feature.id) ? { storyReviews: reviews.get(feature.id) } : {}) }))
      const keyOf = new Map(own.map((row) => [row.item.id, row.item.key]))
      const exec = ctx && !scoped ? meetingExec({
        pi: name, features, iterations: ctx.iterations, items: ctx.items, capacity: ctx.capacity, today, start, setup, settings, pis,
        previousFeatures: previousPath ? meetingFeatures(earlier, discussionOf, setup, start, piName(previousPath)) : [],
        discussionOf: (feature: ExecFeature) => discussionOf(keyOf.get(feature.id) ?? ''),
        releases: span && settings.streams.length ? meetingReleaseInputs(settings.streams, monthsTouching(span.start, span.end), ctx.releaseState, ctx.profiles, ctx.epicFile) : [],
        streamEpics, moveOf: (item) => latestMove(item, setup, start), history: ctx.history ?? null,
      }) : undefined
      // PIR-68: the Epics' Product Owners (display names) from the Epic setup in use.
      const owners = meetingOwners(ctx?.epicFile), byStream = streamOwners(ctx?.epicFile, streamEpics)
      const meeting: Meeting = { pi: name, builtAt: exportStamp(at), builtBy, start, features, settings, ...(exec ? { exec } : {}), ...(ctx?.team ? { team: ctx.team } : {}), ...(Object.keys(owners).length ? { owners } : {}), ...(Object.keys(byStream).length ? { streamOwners: byStream } : {}), ...(scoped ? { only: scopedKinds } : {}) }
      return { meeting, readNote }
    } }
  }
  // PIR-183: a PI's saved slide arrangement (none without Git storage, with sample data or when it cannot be read —
  // the setup order is then used, with the reason; PM-46: on the deck also when none is read at all).
  const readsArrangement = Boolean(git?.readMeetingArrangement && git.connected && !git.isSample && !viewer.isSample)
  const unreadWhy = viewer.isSample || git?.isSample ? 'Synthetic sample data is loaded: the setup order is used; a saved slide arrangement is not read.' : 'Git storage is not connected (Admin → Data & history): the setup order is used; a saved slide arrangement is not read.'
  const readSaved = (at: string, onDeck = false) => readSavedArrangement(readsArrangement && git?.readMeetingArrangement ? git.readMeetingArrangement : null, at, onDeck ? unreadWhy : '')
  // PIR-112, PIR-118, PIR-172: the team template from Storage when there is one (else the built-in layout / look).
  async function readTemplate(target: MeetingGit | undefined, format: 'html' | 'pptx') {
    let template: Uint8Array | null = null, templateNote = ''
    if (target?.readMeetingTemplate && target.connected && !target.isSample && !viewer.isSample) {
      try { template = await target.readMeetingTemplate() } catch (failure) { templateNote = ` The template could not be read from Storage (${failure instanceof Error ? failure.message : String(failure)}): the built-in ${format === 'pptx' ? 'layout' : 'look'} is used.` }
    }
    return { template, templateNote }
  }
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
      const text = `Downloaded ${pptxFile} (${deck.slides} slides, ${deck.builtIn ? 'the built-in layout' : 'the team template'}).${deck.charts ? ` The charts of ${deck.charts} slide${deck.charts === 1 ? '' : 's'} are shown as their tables.` : ''}${templateNote}${readNote}`
      setNote({ tone: templateNote || readNote ? 'warning' : 'success', text }, meetingFolder(pi))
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
      return deliver(format, { ...meeting, arrangement: saved.arrangement }, at, file, readNote + (saved.note ? ` ${saved.note}` : ''), progress, target, pi)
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
  const reviewWhy = why || (scoped && !rows.some((row) => inScope(scope, row.item, row.epic?.id)) ? `None of the Features of ${name} is assigned to you or under an Epic you are the Product Owner of.` : '')
  function openDeck() {
    if (reviewWhy) return
    const { at, file, prepare } = prepareAt(scoped), pi = name
    runInBackground(meetingJobKey, `${meetingName} · ${pi} · on screen`, async (progress) => {
      const { meeting, readNote } = await prepare(progress)
      progress('Reading the slide arrangement…')
      const saved = await readSaved(pi, true), { template } = await readTemplate(git, 'html')
      if (!deckFor({ pi }, chosen.current)) return { text: `${meetingTitle(pi)} was built but not opened: ${chosen.current || 'another PI'} is chosen on the page now. Choose ${pi} and open the meeting again.`, failed: true }
      setDeck({ pi, meeting, at, file, readNote, full: !scoped, arrangement: saved.arrangement, savedBy: saved.savedBy, note: saved.note, template, base: saved.base, blocked: saved.blocked, newer: null })
      return { text: `Opened ${meetingTitle(pi)} on screen (${meetingSlides({ ...meeting, arrangement: saved.arrangement }).length} slides${scoped ? ', your slides only' : ''}).${readNote}${saved.note ? ` ${saved.note}` : ''}` }
    })
  }
  // PIR-187: the save state of the arrangement (the rights are checked again in saveArrangement itself).
  const arrangeState: ArrangementSaveState = { canConduct: shown, viewingAs: viewer.viewingAs, rolesMissing: viewer.readOnly, isSample: viewer.isSample || Boolean(git?.isSample), connected: Boolean(git?.connected && git.writeMeetingArrangement), readOnly: Boolean(git?.readOnly) }
  const arrangeWhy = arrangementSaveBlock(arrangeState)
  // PIR-187 (changed 30 Nov 2026, decision D1): for the PI the deck was built for (KB-179), from the arrangement it read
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
  function deckDownload(format: 'html' | 'pptx', value: MeetingArrangement, copy = false) {
    if (!deck || !deck.full || !shown) return
    const target = git, current = deck
    runInBackground(meetingJobKey, `${meetingName} · ${current.pi}${format === 'pptx' ? ' · .pptx' : ''}`, async (progress) => deliver(format, { ...current.meeting, arrangement: value }, current.at, current.file, current.readNote, progress, target, current.pi, copy))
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
  const build = () => run('html'), buildPptx = () => run('pptx')
  return { shown, why, saveWhy, building, build, buildPptx, saved, refresh, listable, note, open, download, name, deck, openDeck, closeDeck: () => setDeck(null), reviewWhy, scope, arrangeWhy, saveDeckArrangement, reloadNewer, deckDownload }
}
export type PiMeeting = ReturnType<typeof usePiMeeting>

