// PIR-42…PIR-57, PIR-181 (PM-57): one build of the PI Review Meeting — the snapshot of the Features shown and their
// Discussions at the click, as a pure step (no React, no DOM, no Git): what is read (the Discussions not read yet, the
// histories of moved Features, the Stories' Discussions), then the Meeting the slides are drawn from. Moved here from the
// hook usePiMeeting (src/usePiMeeting.ts), unchanged, so the scoped Review build and the full build can be unit-tested
// (tests/pi-meeting-prepare.test.mjs). The reads go to Azure DevOps only through the config given (none: nothing is read).
import { rateLimitWait } from './azureDevOps.ts'
import { requestAzure, type AzureConfig } from './azureClient.ts'
import { type Discussion, commentsFrom, discussionOf, epicOf, latestComment, moveLabel, piFeatures, piOptions, readDiscussions, reviewComments, waitingText, reviewSplit } from './piReview.ts'
import { longRunning, meetingExec, releaseStreamsOf, piMonths, piSpanOf, scrumMastersForMeeting, teamInputs, type ExecFeature } from './piMeetingData.ts'
import { spanMonths } from './piSpan.ts'
import { featureTeams, storiesToRead, storyReadNote, storyReviews } from './piMeetingTeam.ts'
import { defaultMeetingSettings, leaveOutGeneral, withCurrentStreams } from './piMeetingSettings.ts'
import { meetingReleaseInputs, meetingStreamEpics } from './piMeetingSources.ts'
import { piName } from './myWork.ts'
import { meetingOwners, streamOwners } from './epicOwners.ts'
import { readDiscussionInto } from './piReviewPost.ts'
import { historyOf, movedCandidates, movedEarlyNote, movedFeatures, movedReadNote, readHistories, type HistoryRead, type MovedFeature, type MovedResult } from './piMeetingMoved.ts'
import { exportStamp } from './printExport.ts'
import { hasThemes, maxRiskSlideFields, meetingFeatures, meetingFileName, meetingPi, type Meeting, type MeetingRisk, type MeetingRiskField } from './piMeeting.ts'
import { inScope, scopedKinds, type MeetingScope } from './piMeetingArrange.ts'
import type { ToolsRead } from './piMeetingTools.ts'
import type { InsightsRead } from './piMeetingInsightsRead.ts'
import type { SiteInput } from './piSummarySources.ts'
import { piReviewSummaryOf } from './piReviewSummary.ts'
import { samePiName } from './piNumber.ts'
import type { AzureIteration } from './azureRead.ts'
import type { Area } from './access.ts'
import type { CapacitySettings } from './capacity.ts'
import type { AppState, AzureWorkItem } from './domain'
import type { AzureConnectionProfileSummary } from './azureCredentials.ts'
import type { EpicSetupFile } from './epicSetup.ts'
import type { WindchillInput } from './cumulativeReleases.ts'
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
  // PIR-150: the Historical hours are still being read (the build waits), or why they could not be read (said on the slides).
  historyLoading?: boolean; historyWhy?: string
  releaseState: Pick<AppState, 'azureSources' | 'releaseSource'> & Partial<Pick<AppState, 'releaseSourceSettings' | 'windchillSources'>>; profiles: AzureConnectionProfileSummary[]; epicFile: EpicSetupFile | null; team: string; people?: readonly KnownPerson[]
  // PIR-208: the Windchill exports as the Monthly pack reads them (packInputs.ts WindchillData: the views and the imported
  // exports), for the Windchill streams' releases.
  windchill?: WindchillInput
  // PIS-07: the menu areas of the person who builds the meeting (the registry's rights, fail closed without it).
  sees?: (area: Area) => boolean
  // PIS-17: the other sources of the Summary dashboard's blocks (PIS-14), for its blocks marked as slides.
  site?: SiteInput
}
// What one build needs: the PI (its path or name), the PI's rows on the page, the form setup and PI Review's start, the
// Azure DevOps connection (null: nothing is read) and why reads are blocked, who builds it, the executive context and
// whose slides a scoped Review shows.
// PIR-204: the open project risks for the Risks slide, read by the caller (this step reads no Git): the risks, or
// 'not-read' with the reason shown on the slide. Not given: the deck has no Risks to show.
// RCF-13: fields — the fields of risks after the title, in their order (the slide shows at most five); title — its label.
export type RisksRead = () => Promise<{ risks: MeetingRisk[] | 'not-read'; note?: string; hidden?: ('description' | 'features')[]; fields?: MeetingRiskField[]; title?: string; ordered?: boolean }>
// DSC-13: store — the PI review store's hooks (src/piReviewStore.ts, meetingStore), given when Git storage is in use:
// the meeting's own Features are checked against Azure DevOps first (those changed since their check), then their
// reviews are taken from the store combined with the Discussions read in this page load instead of reading them all.
export interface MeetingStoreHooks { check: (items: readonly AzureWorkItem[], progress: (text: string) => void) => Promise<string>; discussionOf: (key: string) => Discussion | undefined; covers: (item: AzureWorkItem) => boolean }
// PIS-07: insights — the read of the Insights ticked as slides (full deck only).
export interface PrepareInput { insights?: InsightsRead; pi: string; rows: MeetingRow[]; setup: PiFormSetup; start: string; config: AzureConfig | null; pat: string; readBlocked: string; viewer: { env: { name?: string } | null; isSample?: boolean }; context?: MeetingContext; scope: MeetingScope; risks?: RisksRead; tools?: ToolsRead; store?: () => Promise<MeetingStoreHooks | undefined> }

const utcDay = (at: Date) => at.toISOString().slice(0, 10)
// PIR-57: the Move to next PI of a Feature's latest headed review (any PI), else why there is none.
function latestMove(item: AzureWorkItem, setup: PiFormSetup, start: string) {
  const entry = discussionOf(item.key)
  if (entry?.state !== 'done') return 'Discussion not read'
  const comment = latestComment(reviewComments(commentsFrom(entry.comments, start).comments))
  return comment ? moveLabel(reviewSplit(comment.text, setup)) || 'Not given' : 'No headed review'
}

// ---- PIR-91, PIR-93, PIR-238: the moved Features — one step for the build and for the confirmation before it ----
// The candidates of the PI: the Features now in a later PI (movedCandidates) without the PI's own rows.
export function movedHere({ pi, rows, context }: { pi: string; rows: readonly MeetingRow[]; context?: MeetingContext }): AzureWorkItem[] {
  return context ? movedCandidates(context.items, pi, { absenceEpicId: context.absenceEpicId, known: rows.map((row) => row.item.id) }) : []
}
// Why the history cannot be read now ('' when it can): the reads blocked (e.g. the sample), else no connection with its PAT.
export const movedReadBlock = ({ config, readBlocked }: { config: AzureConfig | null; readBlocked: string }) => readBlocked || (config ? '' : 'Connect the Time Writing connection (with its PAT) to read the history')
// The candidates of the lists whose history is not in this page load's memory yet (what a read would request).
export const movedUnread = (lists: readonly { candidates: readonly AzureWorkItem[] }[]) => [...new Map(lists.flatMap((list) => list.candidates).map((item) => [item.id, item])).values()].filter((item) => !historyOf(item))
// PIR-93: read the histories of the candidates (GETs only, a few at a time, once per page load: readHistories skips the
// ones in memory) and find the moved Features of each PI; note: the job result's sentence on the candidates not checked
// (how many and one of the fixed reasons — never the error's own text). onProgress: (done, total) of the reads.
export async function readMovedFeatures(lists: readonly { pi: string; candidates: readonly AzureWorkItem[] }[], { config, pat, readBlocked, iterations, read }: { config: AzureConfig | null; pat: string; readBlocked: string; iterations?: readonly AzureIteration[] | null; read?: HistoryRead }, onProgress?: (done: number, total: number) => void): Promise<{ moved: { moved: MovedFeature[]; unread: number }[]; note: string }> {
  const toCheck = [...new Map(lists.flatMap((list) => list.candidates).map((item) => [item.id, item])).values()]
  // read: only the unit tests give one (a fake of the GET); the app always reads through requestAzure with the config.
  const historyRead: HistoryRead | null = config ? read ?? ((operation, extra) => requestAzure({ ...config, pat, operation, ...extra })) : null
  let historyWhy = movedReadBlock({ config, readBlocked })
  if (toCheck.length && !historyWhy && historyRead) {
    onProgress?.(0, toCheck.filter((item) => !historyOf(item)).length)
    const result = await readHistories(toCheck, historyRead, { rateWait: rateLimitWait, onProgress })
    historyWhy = result.stopped === 'access' ? 'access to the history was refused' : result.stopped === 'rate-limit' ? 'Azure DevOps asked to slow down' : 'the history could not be read'
  }
  return movedResult(lists, historyWhy, iterations)
}
// The moved Features of each PI from the histories in memory, and the sentence on the candidates not known (why: the reason).
// iterations: the PIs' dates — a Feature that left a PI before it started is not counted in it, and the sentence says how many.
export function movedResult(lists: readonly { pi: string; candidates: readonly AzureWorkItem[] }[], why: string, iterations?: readonly AzureIteration[] | null): { moved: MovedResult[]; note: string } {
  const moved = lists.map((list) => movedFeatures(list.candidates, list.pi, { iterations }))
  return { moved, note: movedReadNote(movedUnread(lists).length, why) + movedEarlyNote(new Set(moved.flatMap((entry) => entry.early)).size) }
}
// PIR-91: the rows with the moved Features added (their Epic as the page finds it), by ID — the rows the deck counts.
export function withMoved(base: readonly MeetingRow[], moved: readonly MovedFeature[], context?: MeetingContext): MeetingRow[] {
  const byId = context ? new Map(context.items.map((item) => [item.id, item])) : undefined
  return [...base, ...moved.map(({ item, movedTo, pis: wasIn }) => ({ item, epic: context ? epicOf(context.items, item, byId) : undefined, movedTo, wasIn }))].sort((a, b) => a.item.id - b.item.id)
}

// PIR-42…PIR-47: one build — a snapshot of the Features shown and their Discussions at the click. PIR-181: scoped — a
// Review of the person's own slides: only the Features in their scope are read and built, without the previous PI, the
// long-running Features and the executive figures (the overview slides are for the full scope only).
export function prepareMeeting({ pi, rows, setup, start, config, pat, readBlocked, viewer, context, scope, risks, tools, insights, store: storeOf }: PrepareInput, scoped: boolean, at: Date = new Date()) {
  const name = meetingPi(pi)
  const snapshot = scoped ? rows.filter((row) => inScope(scope, row.item, row.epic?.id)) : [...rows], builtBy = viewer.env?.name?.trim() || 'Unknown'
  // PIR-51…PIR-57: the executive inputs at the click — the previous PI's Features, the long-running candidates (PIR-85:
  // by months, so also without the PI's dates).
  const settings = withCurrentStreams(setup.meeting ?? defaultMeetingSettings()), today = utcDay(at), ctx = context
  const pis = ctx ? piOptions(ctx.iterations ?? [], ctx.items) : []
  const here = pis.findIndex((entry) => samePiName(entry, name))
  const previousPath = !scoped && here >= 0 ? pis[here + 1] : undefined
  const byId = ctx ? new Map(ctx.items.map((item) => [item.id, item])) : new Map<number, AzureWorkItem>()
  const previousRows: MeetingRow[] = ctx && previousPath ? piFeatures(ctx.items, previousPath, { absenceEpicId: ctx.absenceEpicId, withStories: ctx.withStories }).map((item) => ({ item, epic: epicOf(ctx.items, item, byId) })) : []
  const { span } = piSpanOf(ctx?.iterations, name)
  const streamEpics = meetingStreamEpics(settings.streams, ctx?.releaseState.releaseSourceSettings)
  // PIR-91, PIR-93: the Features now in a later PI — of this PI and of the previous one (trend) — whose history tells
  // whether they were in it.
  const movedOf = { here: movedHere({ pi, rows, context: ctx }).filter((item) => !scoped || inScope(scope, item, ctx ? epicOf(ctx.items, item, byId)?.id : undefined)), before: ctx && previousPath ? movedCandidates(ctx.items, previousPath, { absenceEpicId: ctx.absenceEpicId, known: previousRows.map((row) => row.item.id) }) : [] }
  const candidates = ctx && !scoped ? longRunning({ items: ctx.items, streamEpics, streams: settings.streams, settings, span, spanWhy: '', today, moveOf: () => '' }).rows.map((row) => byId.get(row.id)).filter((item): item is AzureWorkItem => Boolean(item)) : []
  return { at, file: meetingFileName(name, at), prepare: async (progress: (text: string) => void): Promise<{ meeting: Meeting; readNote: string }> => {
    // PIR-93: the histories first (GETs only, a few at a time, once per page load); a candidate not read is left out.
    // PIR-238: the same step as the confirmation before the build — what it read is not read again.
    const read = await readMovedFeatures([{ pi, candidates: movedOf.here }, ...(previousPath ? [{ pi: previousPath, candidates: movedOf.before }] : [])], { config, pat, readBlocked, iterations: ctx?.iterations }, (done, total) => progress(`Reading history · ${done} of ${total}`))
    const [here, before = { moved: [], unread: 0, early: [] }] = read.moved, historyNote = read.note
    const own = withMoved(snapshot, here.moved, ctx), earlier = withMoved(previousRows, before.moved, ctx)
    // DSC-13: the meeting's own Features checked first, then taken from the store (a Feature it covers is not read again).
    const store = storeOf ? await storeOf().catch(() => undefined) : undefined
    const storeNote = store ? await store.check(own.map((row) => row.item), progress) : ''
    const ownDiscussion = store?.discussionOf ?? discussionOf
    const fromStore = (item: AzureWorkItem) => Boolean(store && own.some((row) => row.item.key === item.key) && store.covers(item))
    // PIR-103: the User Stories under the PI's Features (at most maxStoryDiscussions) — their Discussions are read in the
    // same step, for the members' Story reviews.
    const { stories, over } = ctx ? storiesToRead(ctx.items, own.map((row) => row.item.id)) : { stories: [], over: 0 }
    const storyKeys = new Set(stories.map((entry) => entry.story.key)), ownKeys = new Set(own.map((row) => row.item.key))
    const toRead = new Map([...own.map((row) => row.item), ...earlier.map((row) => row.item), ...candidates, ...stories.map((entry) => entry.story)].map((item) => [item.key, item]))
    const isRead = (key: string) => discussionOf(key)?.state === 'done'
    const unread = [...toRead.values()].filter((item) => !isRead(item.key) && !fromStore(item))
    let readNote = '', storyNote = ''
    if (unread.length && !readBlocked && config) {
      const byId = new Map(unread.map((item) => [item.id, item]))
      progress(`Reading Discussions · 0 of ${unread.length}`)
      let so = 0
      const result = await readDiscussions(unread.map((item) => item.id), (id) => readDiscussionInto(config, pat, byId.get(id)!), { rateWait: rateLimitWait, onProgress: (done, total) => { so = done; progress(`Reading Discussions · ${done} of ${total}`) }, onWait: (seconds) => progress(waitingText(so, unread.length, seconds)) })
      // The PI's own Features whose Discussion is still not read (the earlier PI's, the long-running ones and the Stories
      // count apart).
      const missing = own.filter((row) => !isRead(row.item.key) && !fromStore(row.item)).length
      const others = unread.filter((item) => !ownKeys.has(item.key) && !storyKeys.has(item.key) && !isRead(item.key)).length
      if (missing) readNote = ` ${missing} Discussion${missing === 1 ? '' : 's'} could not be read: listed as not reviewed.`
      else if (others) readNote = ` ${others} Discussion${others === 1 ? '' : 's'} of the previous PI or of long-running Features could not be read.`
      storyNote = storyReadNote(stories.filter((entry) => !isRead(entry.story.key)).length, over, result.stopped === 'access' ? 'access was refused' : result.stopped === 'rate-limit' ? 'Azure DevOps asked to slow down' : 'the read failed')
    } else if (unread.length) {
      const missing = own.filter((row) => !isRead(row.item.key) && !fromStore(row.item)).length, why = readBlocked || 'Connect the Time Writing connection (with its PAT) to read them'
      if (missing) readNote = ` ${missing} Discussion${missing === 1 ? ' was' : 's were'} not read (${why.replace(/\.$/, '')}): listed as not reviewed.`
      storyNote = storyReadNote(stories.filter((entry) => !isRead(entry.story.key)).length, over, why)
    } else storyNote = storyReadNote(0, over)
    readNote += storeNote + historyNote + storyNote
    progress('Building the slides…')
    // PIR-102, PIR-103: each Feature's Team (its hours in the PI's months) and its members' Story reviews for the PI.
    // PIR-152, PIR-157: the Team hours — before the cut-off of the Historical hours only their rows mapped to the Feature,
    // from the cut-off on Azure DevOps.
    const teamSpan = ctx && span ? teamInputs(ctx.items, piMonths(span), ctx.history) : undefined
    const teams = ctx ? featureTeams(teamSpan?.items ?? ctx.items, own.map((row) => ({ id: row.item.id, assignedTo: row.item.assignedTo, assignedToEmail: row.item.assignedToEmail })), teamSpan?.months ?? null) : new Map()
    const reviews = storyReviews(stories, discussionOf, setup, start, name)
    // PIR-276: with groups and General / Misc not included (PIR-275) its Features leave the deck here, once: every count and
    // list of the deck follows; the Summary, Review and My PI Review read their own data and keep counting them.
    // PIR-297: the reviewed Features left out here whose review has a Learning or a Struggle are kept apart (themeOnly) for
    // the Learnings and Struggles slides only — those are not limited to the Epics of the teams.
    const split = leaveOutGeneral(settings, meetingFeatures(own, ownDiscussion, setup, start, name), (feature) => feature.epicId)
    const themeOnly = split.left.filter(hasThemes)
    const features = split.kept.map((feature) => ({ ...feature, ...(teams.get(feature.id) ? { team: teams.get(feature.id), ...(teamSpan?.from ? { teamFrom: teamSpan.from } : {}) } : {}), ...(reviews.get(feature.id) ? { storyReviews: reviews.get(feature.id) } : {}) }))
    const keyOf = new Map(own.map((row) => [row.item.id, row.item.key]))
    const exec = ctx && !scoped ? meetingExec({
      pi: name, features, iterations: ctx.iterations, items: ctx.items, capacity: ctx.capacity, today, start, setup, settings, pis,
      previousFeatures: previousPath ? meetingFeatures(earlier, discussionOf, setup, start, piName(previousPath)) : [],
      discussionOf: (feature: ExecFeature) => ownDiscussion(keyOf.get(feature.id) ?? ''),
      // PIR-285: the streams ticked for a team are read with those ticked under "Release-based streams" (the same read).
      releases: span && releaseStreamsOf(settings).length ? meetingReleaseInputs(releaseStreamsOf(settings), piMonths(span), ctx.releaseState, ctx.profiles, ctx.epicFile, ctx.windchill, ctx.items) : [],
      streamEpics, moveOf: (item) => latestMove(item, setup, start), history: ctx.history ?? null,
    }) : undefined
    // PIR-150: without the Historical hours the hours are not complete: said on every slide that shows them.
    if (exec && ctx?.historyWhy) for (const figures of [exec.hours, exec.utilization]) figures.missingWhy = [figures.missingWhy, ctx.historyWhy].filter(Boolean).join(' ')
    // PIR-68: the Epics' Product Owners (display names) from the Epic setup in use.
    const owners = meetingOwners(ctx?.epicFile), byStream = streamOwners(ctx?.epicFile, streamEpics)
    // PIR-198: the Scrum Masters of the title slide (none with sample data).
    const scrumMasters = ctx && !viewer.isSample ? scrumMastersForMeeting(ctx.capacity.accessRoles, ctx.people ?? [], ctx.capacity.profiles, today) : []
    const meeting: Meeting = { pi: name, builtAt: exportStamp(at), builtBy, start, features, settings, ...(exec ? { exec } : {}), ...(ctx?.team ? { team: ctx.team } : {}), ...(Object.keys(owners).length ? { owners } : {}), ...(Object.keys(byStream).length ? { streamOwners: byStream } : {}), ...(scoped ? { only: scopedKinds } : {}), ...(scrumMasters.length ? { scrumMasters } : {}), ...(themeOnly.length ? { themeOnly } : {}), ...(here.unread ? { uncheckedMoves: here.unread } : {}) }
    // PIR-204: the open risks as read now (the slide keeps those of this PI's Features and those without a Feature).
    if (risks) { progress('Reading the risks…'); const read = await risks(); meeting.risks = read.risks; if (read.note) meeting.risksNote = read.note; if (read.hidden?.length) meeting.risksHidden = read.hidden; if (read.ordered) meeting.risksOrdered = true; if (read.fields) { meeting.risksFields = read.fields.slice(0, maxRiskSlideFields); meeting.risksTitle = read.title; const more = read.fields.slice(maxRiskSlideFields).map((field) => field.label); if (more.length) meeting.risksMore = more } }
    // PIR-228: the Tool Validations master list as read now, for the Tools slide (the full deck only: a scoped Review
    // has no Tools slide, PIR-181); the counts on the build's UTC day with the team default window; PIR-229: the validations
    // completed in the PI's dates (span: piSpanOf, the same dates as the executive figures), none when it has no dates.
    if (tools && !scoped) { progress('Reading the Tool Validations master list…'); const read = await tools(today, span ? { start: span.start, end: span.end } : undefined); meeting.tools = read.tools; if (read.note) meeting.toolsNote = read.note }
    // PIS-03…PIS-07: the Insights ticked as slides (PIS-13: the release sources over every month the PI's dates touch, counted
    // on the PI's days only), worked out now with the builder's rights (the full deck only: a scoped
    // Review has no Insight slides, PIR-181); the people rows are the Summary tab's, from the Discussions read above.
    if (insights && !scoped) {
      progress('Reading the Insights…')
      const summary = piReviewSummaryOf({ features: rows.map((row) => row.item), pi, setup, entryOf: (item) => ownDiscussion(item.key), ...(span ? { span } : {}) }).rows
      const read = await insights({ pi, piText: name, today, ...(span ? { period: { start: span.start, end: span.end }, months: spanMonths(span) } : { months: [] }), summaryRows: summary.map((row) => ({ person: row.person, features: row.features, reviewed: row.reviewed, pending: row.pending, notRead: row.notRead, percent: row.percent, moves: row.moves, lastReview: row.lastReview, closed: row.closed })),
        ...(ctx ? { releases: { state: ctx.releaseState, profiles: ctx.profiles, items: ctx.items, ...(ctx.windchill ? { windchill: ctx.windchill } : {}) } } : {}), ...(ctx?.site ? { site: ctx.site } : {}) })
      if (read.insights?.items.length) meeting.insights = read.insights
      if (read.note) readNote += ` ${read.note}`
    }
    return { meeting, readNote }
  } }
}
