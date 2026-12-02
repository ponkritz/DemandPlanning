// PIR-42…PIR-57, PIR-181 (PM-57): one build of the PI Review Meeting — the snapshot of the Features shown and their
// Discussions at the click, as a pure step (no React, no DOM, no Git): what is read (the Discussions not read yet, the
// histories of moved Features, the Stories' Discussions), then the Meeting the slides are drawn from. Moved here from the
// hook usePiMeeting (src/usePiMeeting.ts), unchanged, so the scoped Review build and the full build can be unit-tested
// (tests/pi-meeting-prepare.test.mjs). The reads go to Azure DevOps only through the config given (none: nothing is read).
import { rateLimitWait } from './azureDevOps.ts'
import { requestAzure, type AzureConfig } from './azureClient.ts'
import { commentsFrom, discussionOf, epicOf, latestComment, moveLabel, piFeatures, piOptions, readDiscussions, reviewComments, reviewSplit } from './piReview.ts'
import { longRunning, meetingExec, piMonths, piSpanOf, scrumMastersForMeeting, teamInputs, type ExecFeature } from './piMeetingData.ts'
import { featureTeams, storiesToRead, storyReadNote, storyReviews } from './piMeetingTeam.ts'
import { defaultMeetingSettings } from './piMeetingSettings.ts'
import { meetingReleaseInputs, meetingStreamEpics, monthsTouching } from './piMeetingSources.ts'
import { piName } from './myWork.ts'
import { meetingOwners, streamOwners } from './epicOwners.ts'
import { readDiscussionInto } from './piReviewPost.ts'
import { historyOf, movedCandidates, movedFeatures, movedReadNote, readHistories, type HistoryRead } from './piMeetingMoved.ts'
import { exportStamp } from './printExport.ts'
import { meetingFeatures, meetingFileName, meetingPi, type Meeting } from './piMeeting.ts'
import { inScope, scopedKinds, type MeetingScope } from './piMeetingArrange.ts'
import type { AzureIteration } from './azureRead.ts'
import type { CapacitySettings } from './capacity.ts'
import type { AppState, AzureWorkItem } from './domain'
import type { AzureConnectionProfileSummary } from './azureCredentials.ts'
import type { EpicSetupFile } from './epicSetup.ts'
import type { PiFormSetup } from './piReviewSetup.ts'
import type { HistoryFile } from './history.ts'
import type { KnownPerson } from './ownerPeople.ts'

export type MeetingRow = { item: AzureWorkItem; epic?: AzureWorkItem; movedTo?: string; wasIn?: string[] }
// PIR-51…PIR-57: what the executive slides are worked out from — every fetched item (hours, utilization, the previous PI,
// long-running Features), the iteration tree (the PI's dates), the capacity settings, the Release Details data and the
// Epic setup (releases and their Release Classification). PIR-150: history — the imported Historical hours (Admin → Data
// & history; null without Git storage or an import): the hours of the PI's months before its cut-off come from it.
// PIR-198: people — the known people (name and work e-mail) that resolve the Scrum Master assignments for {ScrumMaster}.
export interface MeetingContext {
  items: AzureWorkItem[]; iterations: AzureIteration[] | null; capacity: CapacitySettings; absenceEpicId?: number; withStories: boolean; history?: HistoryFile | null
  releaseState: Pick<AppState, 'azureSources' | 'releaseSource'> & Partial<Pick<AppState, 'releaseSourceSettings'>>; profiles: AzureConnectionProfileSummary[]; epicFile: EpicSetupFile | null; team: string; people?: readonly KnownPerson[]
}
// What one build needs: the PI (its path or name), the PI's rows on the page, the form setup and PI Review's start, the
// Azure DevOps connection (null: nothing is read) and why reads are blocked, who builds it, the executive context and
// whose slides a scoped Review shows.
export interface PrepareInput { pi: string; rows: MeetingRow[]; setup: PiFormSetup; start: string; config: AzureConfig | null; pat: string; readBlocked: string; viewer: { env: { name?: string } | null; isSample?: boolean }; context?: MeetingContext; scope: MeetingScope }

const utcDay = (at: Date) => at.toISOString().slice(0, 10)
// PIR-57: the Move to next PI of a Feature's latest headed review (any PI), else why there is none.
function latestMove(item: AzureWorkItem, setup: PiFormSetup, start: string) {
  const entry = discussionOf(item.key)
  if (entry?.state !== 'done') return 'Discussion not read'
  const comment = latestComment(reviewComments(commentsFrom(entry.comments, start).comments))
  return comment ? moveLabel(reviewSplit(comment.text, setup)) || 'Not given' : 'No headed review'
}

// PIR-42…PIR-47: one build — a snapshot of the Features shown and their Discussions at the click. PIR-181: scoped — a
// Review of the person's own slides: only the Features in their scope are read and built, without the previous PI, the
// long-running Features and the executive figures (the overview slides are for the full scope only).
export function prepareMeeting({ pi, rows, setup, start, config, pat, readBlocked, viewer, context, scope }: PrepareInput, scoped: boolean, at: Date = new Date()) {
  const name = meetingPi(pi)
  const snapshot = scoped ? rows.filter((row) => inScope(scope, row.item, row.epic?.id)) : [...rows], builtBy = viewer.env?.name?.trim() || 'Unknown'
  // PIR-51…PIR-57: the executive inputs at the click — the previous PI's Features, the long-running candidates (PIR-85:
  // by months, so also without the PI's dates).
  const settings = setup.meeting ?? defaultMeetingSettings(), today = utcDay(at), ctx = context
  const pis = ctx ? piOptions(ctx.iterations ?? [], ctx.items) : []
  const here = pis.findIndex((entry) => piName(entry).toLowerCase() === name.toLowerCase())
  const previousPath = !scoped && here >= 0 ? pis[here + 1] : undefined
  const byId = ctx ? new Map(ctx.items.map((item) => [item.id, item])) : new Map<number, AzureWorkItem>()
  const previousRows: MeetingRow[] = ctx && previousPath ? piFeatures(ctx.items, previousPath, { absenceEpicId: ctx.absenceEpicId, withStories: ctx.withStories }).map((item) => ({ item, epic: epicOf(ctx.items, item, byId) })) : []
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
    const withMoved = (base: MeetingRow[], moved: typeof here.moved) => [...base, ...moved.map(({ item, movedTo, pis: wasIn }) => ({ item, epic: ctx ? epicOf(ctx.items, item, byId) : undefined, movedTo, wasIn }))].sort((a, b) => a.item.id - b.item.id)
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
    // PIR-198: the Scrum Masters of the title slide (none with sample data).
    const scrumMasters = ctx && !viewer.isSample ? scrumMastersForMeeting(ctx.capacity.accessRoles, ctx.people ?? [], ctx.capacity.profiles, today) : []
    const meeting: Meeting = { pi: name, builtAt: exportStamp(at), builtBy, start, features, settings, ...(exec ? { exec } : {}), ...(ctx?.team ? { team: ctx.team } : {}), ...(Object.keys(owners).length ? { owners } : {}), ...(Object.keys(byStream).length ? { streamOwners: byStream } : {}), ...(scoped ? { only: scopedKinds } : {}), ...(scrumMasters.length ? { scrumMasters } : {}) }
    return { meeting, readNote }
  } }
}
