import { useEffect, useState, useSyncExternalStore } from 'react'
import { listJobs, runInBackground, subscribeJobs } from './backgroundJobs'
import { rateLimitWait, type AzureConfig } from './azureDevOps'
import { commentsFrom, discussionOf, epicOf, latestComment, moveLabel, piFeatures, piOptions, readDiscussions, reviewComments, reviewSplit } from './piReview'
import { meetingExec, piMonths, piSpanOf, scrumMastersForMeeting, teamInputs, type ExecFeature } from './piMeetingData'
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
import { buildMeetingHtml, canConductMeeting, isMeetingHtml, maxMeetingBytes, meetingBytes, meetingFeatures, meetingFileName, meetingFolder, meetingName, meetingPath, meetingPi, meetingSaveBlock, meetingSlides, meetingTitle } from './piMeeting'
import { reviewStartLabel } from './piReviewStart'
import type { PiFormSetup } from './piReviewSetup'
import type { AzureWorkItem } from './domain'
import type { HistoryFile } from './history'
import type { KnownPerson } from './ownerPeople'

// PIR-40…PIR-47 Conduct PI Meeting on PI Review: who may build it and why not, the build as one Background jobs entry
// (read the Discussions not read yet, build the slides, download the file, then keep a copy in the Git data repository
// when that is possible), and the PI's saved meetings with Open and Download. The presentation itself: src/piMeeting.ts;
// the page parts: src/pages/PiMeeting.tsx.
const meetingJobKey = 'pireview:meeting'
// What the page's Git storage offers for the meetings (useGitStorage).
export interface MeetingGit {
  connected: boolean; readOnly: boolean; isSample: boolean
  listMeetings: (folder: string) => Promise<string[]>; readMeeting: (path: string) => Promise<string>; writeMeeting: (path: string, html: string, commitMessage: string) => Promise<{ sha: string; commitUrl: string }>
  // PIR-110: the PowerPoint template kept in Storage (null: none).
  readMeetingTemplate?: () => Promise<Uint8Array | null>
}
type Row = { item: AzureWorkItem; epic?: AzureWorkItem; movedTo?: string; wasIn?: string[] }
// PIR-51…PIR-57: what the executive slides are worked out from — every fetched item (hours, utilization, the previous PI,
// long-running Features), the iteration tree (the PI's dates), the capacity settings, the Release Details data and the
// Epic setup (releases and their Release Classification). PIR-150: history — the imported Historical hours (Admin → Data
// & history; null without Git storage or an import): the hours of the PI's months before its cut-off come from it.
export interface MeetingContext {
  items: AzureWorkItem[]; iterations: AzureIteration[] | null; capacity: CapacitySettings; absenceEpicId?: number; withStories: boolean; history?: HistoryFile | null
  releaseState: Pick<AppState, 'azureSources' | 'releaseSource'> & Partial<Pick<AppState, 'releaseSourceSettings'>>; profiles: AzureConnectionProfileSummary[]; epicFile: EpicSetupFile | null; team: string; people?: readonly KnownPerson[]
}
export interface MeetingInput { pi: string; rows: Row[]; setup: PiFormSetup; start: string; inRange: boolean; config: AzureConfig | null; pat: string; readBlocked: string; viewer: ReviewViewer & { env: { name?: string } | null }; git?: MeetingGit; context?: MeetingContext }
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

export function usePiMeeting({ pi, rows, setup, start, inRange, config, pat, readBlocked, viewer, git, context }: MeetingInput) {
  const jobs = useSyncExternalStore(subscribeJobs, listJobs)
  const building = jobs.some((job) => job.key === meetingJobKey && job.state === 'running')
  const shown = canConductMeeting(viewer.can)
  const name = meetingPi(pi)
  // PIR-40: why the button is disabled ('' when it is not).
  const why = !pi ? 'Choose a PI first.' : !inRange ? `${name} is before PI Review starts (${reviewStartLabel(start)}).` : !rows.length ? 'No Features in this PI.' : building ? 'Building the PI Review Meeting — see Background jobs.' : ''
  // PIR-47: why the copy cannot be kept in Git; the download is never blocked by it.
  const saveWhy = meetingSaveBlock({ viewingAs: viewer.viewingAs, rolesMissing: viewer.readOnly, isSample: viewer.isSample || Boolean(git?.isSample), connected: Boolean(git?.connected), readOnly: Boolean(git?.readOnly) })
  const listable = Boolean(pi && git?.connected && !git.isSample && !viewer.isSample)
  const folder = meetingFolder(name)
  // The saved meetings of the PI: listed when the PI (or Git) changes and on ↻ Refresh or after a save (round).
  const [round, setRound] = useState(0)
  const [listing, setListing] = useState<{ key: string; paths: string[]; error: string } | null>(null)
  const key = listable ? `${folder}#${round}` : ''
  useEffect(() => {
    if (!key || !git) return
    let alive = true
    git.listMeetings(folder).then((paths) => { if (alive) setListing({ key, paths: [...paths].sort((a, b) => b.localeCompare(a)), error: '' }) }, (failure: unknown) => { if (alive) setListing({ key, paths: [], error: failure instanceof Error ? failure.message : String(failure) }) })
    return () => { alive = false }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  const saved: Saved = !key ? { state: 'idle', paths: [], error: '' } : listing?.key === key ? { state: listing.error ? 'error' : 'done', paths: listing.paths, error: listing.error } : { state: 'loading', paths: listing?.key.startsWith(`${folder}#`) ? listing.paths : [], error: '' }
  const refresh = () => setRound((value) => value + 1)
  // The last result on this page, for the PI it was for.
  const [noted, setNoted] = useState<{ folder: string; tone: 'success' | 'warning' | 'error'; text: string } | null>(null)
  const note = noted?.folder === folder ? noted : null
  const setNote = (value: { tone: 'success' | 'warning' | 'error'; text: string } | null, at = folder) => setNoted(value && { ...value, folder: at })

  // PIR-42…PIR-47: one build — a snapshot of the Features shown and their Discussions at the click. PIR-112: format —
  // the HTML file (downloaded and kept in Git) or the PowerPoint deck (downloaded only, in the template of Storage).
  function run(format: 'html' | 'pptx') {
    if (why || !shown) return
    const at = new Date(), snapshot = [...rows], builtBy = viewer.env?.name?.trim() || 'Unknown'
    // PIR-51…PIR-57: the executive inputs at the click — the previous PI's Features, the long-running candidates (PIR-85:
    // by months, so also without the PI's dates).
    const settings = setup.meeting ?? defaultMeetingSettings(), today = utcDay(at), ctx = context
    const pis = ctx ? piOptions(ctx.iterations ?? [], ctx.items) : []
    const here = pis.findIndex((entry) => piName(entry).toLowerCase() === name.toLowerCase())
    const previousPath = here >= 0 ? pis[here + 1] : undefined
    const byId = ctx ? new Map(ctx.items.map((item) => [item.id, item])) : new Map<number, AzureWorkItem>()
    const previousRows: Row[] = ctx && previousPath ? piFeatures(ctx.items, previousPath, { absenceEpicId: ctx.absenceEpicId, withStories: ctx.withStories }).map((item) => ({ item, epic: epicOf(ctx.items, item, byId) })) : []
    const { span } = piSpanOf(ctx?.iterations, name)
    const streamEpics = meetingStreamEpics(settings.streams, ctx?.releaseState.releaseSourceSettings)
    // PIR-91, PIR-93: the Features now in a later PI — of this PI and of the previous one (trend) — whose history tells
    // whether they were in it.
    const movedOf = { here: ctx ? movedCandidates(ctx.items, pi, { absenceEpicId: ctx.absenceEpicId, known: snapshot.map((row) => row.item.id) }) : [], before: ctx && previousPath ? movedCandidates(ctx.items, previousPath, { absenceEpicId: ctx.absenceEpicId, known: previousRows.map((row) => row.item.id) }) : [] }
    const historyRead: HistoryRead | null = config ? (operation, extra) => requestAzure({ ...config, pat, operation, ...extra }) : null
    const candidates = ctx ? longRunning({ items: ctx.items, streamEpics, streams: settings.streams, settings, span, spanWhy: '', today, moveOf: () => '' }).rows.map((row) => byId.get(row.id)).filter((item): item is AzureWorkItem => Boolean(item)) : []
    const file = meetingFileName(name, at), target = git
    setNote(null)
    runInBackground(meetingJobKey, `${meetingName} · ${name}${format === 'pptx' ? ' · .pptx' : ''}`, async (progress) => {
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
      const exec = ctx ? meetingExec({
        pi: name, features, iterations: ctx.iterations, items: ctx.items, capacity: ctx.capacity, today, start, setup, settings, pis,
        previousFeatures: previousPath ? meetingFeatures(earlier, discussionOf, setup, start, piName(previousPath)) : [],
        discussionOf: (feature: ExecFeature) => discussionOf(keyOf.get(feature.id) ?? ''),
        releases: span && settings.streams.length ? meetingReleaseInputs(settings.streams, monthsTouching(span.start, span.end), ctx.releaseState, ctx.profiles, ctx.epicFile) : [],
        streamEpics, moveOf: (item) => latestMove(item, setup, start), history: ctx.history ?? null,
      }) : undefined
      // PIR-68: the Epics' Product Owners (display names) from the Epic setup in use.
      const owners = meetingOwners(ctx?.epicFile), byStream = streamOwners(ctx?.epicFile, streamEpics)
      const meeting = { pi: name, builtAt: exportStamp(at), builtBy, start, features, settings, ...(exec ? { exec } : {}), ...(ctx?.team ? { team: ctx.team } : {}), ...(Object.keys(owners).length ? { owners } : {}), ...(Object.keys(byStream).length ? { streamOwners: byStream } : {}) }
      if (format === 'pptx') {
        // PIR-112, PIR-118: the team template from Storage when there is one (else the built-in layout); a template that
        // cannot be used fails the job with the reason.
        progress('Building the PowerPoint deck…')
        let template: Uint8Array | null = null, templateNote = ''
        if (target?.readMeetingTemplate && target.connected && !target.isSample && !viewer.isSample) {
          try { template = await target.readMeetingTemplate() } catch (failure) { templateNote = ` The template could not be read from Storage (${failure instanceof Error ? failure.message : String(failure)}): the built-in layout is used.` }
        }
        const scrumMasters = ctx && !viewer.isSample ? scrumMastersForMeeting(ctx.capacity.accessRoles, ctx.people ?? [], ctx.capacity.profiles, today) : []
        const deck = await buildMeetingPptx({ ...meeting, scrumMasters }, template, at), pptxFile = meetingPptxName(file)
        downloadPptx(deck.bytes, pptxFile)
        const text = `Downloaded ${pptxFile} (${deck.slides} slides, ${deck.builtIn ? 'the built-in layout' : 'the team template'}).${deck.charts ? ` The charts of ${deck.charts} slide${deck.charts === 1 ? '' : 's'} are shown as their tables.` : ''}${templateNote}${readNote}`
        setNote({ tone: templateNote || readNote ? 'warning' : 'success', text }, meetingFolder(name))
        return { text }
      }
      const html = await buildMeetingHtml(meeting), slides = meetingSlides(meeting).length
      downloadHtml(html, file.replace(/\.html$/, ''))
      const done = `Downloaded ${file} (${slides} slides).${readNote}`
      const finish = (tone: 'success' | 'warning' | 'error', text: string, failed = false) => { setNote({ tone, text }, meetingFolder(name)); return { text, failed } }
      if (saveWhy || !target) return finish('warning', `${done} ${saveWhy}`)
      const bytes = meetingBytes(html)
      if (bytes > maxMeetingBytes) return finish('error', `${done} Not saved to Git: the file is ${sizeText(bytes)}, more than the ${sizeText(maxMeetingBytes)} kept in Git.`, true)
      progress('Saving a copy to Git…')
      try {
        const taken = (await target.listMeetings(meetingFolder(name)).catch(() => [] as string[])).map(fileOf)
        const path = meetingPath(name, at, taken)
        await target.writeMeeting(path, html, `${meetingTitle(name)} (built ${exportStamp(at)})`)
        refresh()
        return finish(readNote ? 'warning' : 'success', `${done} Saved to Git as ${path}.`)
      } catch (failure) {
        return finish('error', `${done} Not saved to Git: ${failure instanceof Error ? failure.message : String(failure)}`, true)
      }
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
  const build = () => run('html'), buildPptx = () => run('pptx')
  return { shown, why, saveWhy, building, build, buildPptx, saved, refresh, listable, note, open, download, name }
}
export type PiMeeting = ReturnType<typeof usePiMeeting>
