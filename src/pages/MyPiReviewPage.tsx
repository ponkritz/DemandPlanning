import { OwnerPeopleContext } from '../usePageNames'
import { useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { DataTable, type DataColumn } from '../components/DataTable'
import { myPiReviewReadWhere, reviewColumns, type Latest, type Row } from './piReviewColumns'
import { migrateMyPiReviewView, myPiReviewHidden, myPiReviewTable } from '../piReviewColumnSet'
import { myPresentationLabel, presentationBlock } from '../piMyPresentation'
import { ownerName } from '../epicOwners'
import { productOwnerOf } from '../epicSetup'
import { EmptyState, Notice, Page, Pill, TablePanel, WriteBlocked } from '../components/ui'
import { formatDateTime } from '../format'
import { isMine, type Me } from '../myWork'
import { PersonPicker } from '../components/PersonPicker'
import { MultiSelect } from '../components/MultiSelect'
import { discussionOf, discussionStuck, discussionStuckAfterMs, discussionsVersion, piFeatures, piLabel, inStates, inReviews, reviewOptionsOf, stateOptionsOf, reviewHeadingNote, samePi, subscribeDiscussions } from '../piReview'
import { myPiReviewPiKey, myPiReviewShowKey, myReviewFeatures, reviewStatusOf, type ReviewStatus } from '../piReviewReminder'
import { discussionReadBlock, readDiscussionInto, otherPersonBlock, otherPersonShort, otherPiHint, personOf, reviewPageBlock, reviewPeriodOf, reviewPostBlock, type ReviewPeriod } from '../piReviewPost'
import { ReviewAction, ReviewDialog } from './PiReviewForm'
import { BulkReviewDialog } from './BulkReviewDialog'
import { PiSetupGear } from '../components/PiFormSetupPanel'
import { formSetupOf, useBulkReview, useDiscussionsReadState, useOwnReview, useReviewViewer, useReviewWriter } from '../piReviewWriter'
import { bulkActionsOf, bulkBlock, inBulkJob } from '../piReviewBulk'
import { listJobs, subscribeJobs } from '../backgroundJobs'
import type { PiFormSetup } from '../piReviewSetup'
import { usePiChoice } from './usePiChoice'
import { cutoffNote, reviewStartOf, shownFrom } from '../piReviewStart'
import { MeetingOpenButton } from './PiMeeting'
import { usePiMeeting, type MeetingContext, type MeetingGit } from '../usePiMeeting'
import { capacityContext } from '../capacity'
import { teamPeople } from '../people'
import type { HistoryFile } from '../history'
import type { PageProps } from './types'
import { shownDateOf } from '../azureDevOps'
import type { AzureWorkItem } from '../domain'
import type { AzureWorkspace } from '../useAzureWorkspace'
import type { MyWork } from '../useMyWork'
import { useEpicSetupFile } from '../useEpicSetup'
import { ownedEpics, ownedFeatures } from '../epicOwners'
import { epicOf } from '../piReview'
import { convertBlock, convertTargetOf, oldFormatComments, oldFormatSearch } from '../piReviewOldFormat'
import { ConvertButton, OldFormatFlag } from './OldFormatParts'
import { backfillText, checkBlock, checkFeatures, checkJobKey, checkJobLabel, lastCheckedText, cutNote, storeStatusLine, usePiReviewStore, type StoredComment } from '../piReviewStore'
import { rateLimitWait } from '../azureDevOps'
import { isRunning, runInBackground } from '../backgroundJobs'
import { pageMemory } from '../pageMemory'

// My PI Review (PIR-17, My Work group): the Features assigned to me in a PI (the current PI first, a PI picker), each
// with my review status — my latest review comment (a comment I wrote with the review headings) and its date, its Move
// to next PI and Review mode — and Write review… (the PI Review form, PIR-13). My Features' Discussions are read when the
// page opens (only mine, 3 at a time) and kept for this page load, shared with PI Review.
// PIR-24: the filter row — PI (default the current PI) and Person (default me; another person only for a lead with
// "PI Review: post the review of a Feature", everyone else sees the control disabled with the reason) — and Reset
// filters. Another person's Features are their Assigned To, matched by work email where known; their review status is
// the review comment they wrote. Write review… keeps its own rights (CON-113).
// PIR-49: a review counts for the PI chosen in the PI filter only when it is headed "Feature Review for <that PI>";
// otherwise the Feature is Not reviewed (other: my latest review, headed for another PI, with its hint). A comment
// without the heading is no review (PIR-50: older reviews included).
const piKey = myPiReviewPiKey
// PIR-71: which Features — assigned to me, or those of the Epics I am the Product Owner of; remembered in this browser.
type Show = 'assigned' | 'epics'
const showKey = myPiReviewShowKey
const readShow = (): Show => { try { return pageMemory.getItem(showKey) === 'epics' ? 'epics' : 'assigned' } catch { return 'assigned' } }
const writeShow = (value: Show) => { try { pageMemory.setItem(showKey, value) } catch { /* this visit only */ } }
// PIR-216: the status of a Feature — the one function the PI review reminder counts with (piReviewReminder.ts).
type Status = ReviewStatus
const statusOf = (item: AzureWorkItem, name: string | undefined, period: ReviewPeriod, setup?: PiFormSetup, now = Date.now(), stored?: StoredComment[]): Status => reviewStatusOf(discussionOf(item.key), name, period, setup, now, stored)
const statusLabel: Record<Status['state'], string> = { unread: 'Not read', loading: 'Reading…', error: 'Not read', none: 'Not reviewed', reviewed: 'Reviewed', other: 'Not reviewed' }
const statusText = (status: Status) => status.state === 'other' && status.comment && status.count ? `${statusLabel.other} — ${otherPiHint(status.comment.date, status.count)}` : statusLabel[status.state]

// PIR-180, PIR-181, PIR-409: store, git and history — for Preview My PI Presentation (the list's slides of the PI's meeting).
export function MyPiReviewPage({ azure, my, store, git, history }: { azure: AzureWorkspace; my: MyWork; store?: PageProps['store']; git?: MeetingGit; history?: HistoryFile | null }) {
  const { config, pat, items, isSample } = azure
  const poster = useReviewViewer()
  // PIR-19: my review is found by the headings of the form setup in use (and the built-in ones).
  const setup = formSetupOf(poster.env)
  const version = useSyncExternalStore(subscribeDiscussions, discussionsVersion)
  // PIR-33: only the PIs that did not end before "PI Review starts from" (the form setup's date).
  const { options, current, pi, choose, fallback, remembered, iterations, cutoff } = usePiChoice(azure, piKey, reviewStartOf(setup))
  // PIR-24: whose Features — me (my own work email, else my name; not the top bar's Person of other pages) or, for a
  // lead, the person chosen. The person list: the assignees of the PI's Features.
  const [person, setPerson] = useState('')
  const personBlock = otherPersonBlock(poster)
  const who = personBlock ? '' : person
  const self = my.self
  const shownMe: Me | undefined = useMemo(() => who ? personOf(items, who) : self.known ? self.me : undefined, [who, items, self.known, self.me])
  const name = shownMe?.name
  const piRows = useMemo(() => piFeatures(items, pi), [items, pi])
  // NAV-57: without the people marked Not part of the team (CAP-33).
  const state = store?.state
  const people = useMemo(() => teamPeople([...new Set(piRows.filter((item) => !(self.known && isMine(item, self.me))).map((item) => item.assignedTo.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)), state ? capacityContext(state) : {}), [piRows, self.known, self.me, state])
  // PIR-71: My Epics (as Product Owner) — the PI's Features under the Epics whose Product Owner (Setup per Epic) is the
  // person shown, matched by work email; offered once any Epic has a Product Owner.
  const epicFile = useEpicSetupFile()
  // PIR-198: the known people resolve the Scrum Master assignments of the meeting's title slide.
  const knownPeople = useContext(OwnerPeopleContext)
  const [show, setShowState] = useState<Show>(readShow)
  const setShow = (value: Show) => { setShowState(value); writeShow(value) }
  const ownerEmail = shownMe?.email || (who ? '' : poster.email)
  const owns = ownedEpics(epicFile, ownerEmail)
  const offersEpics = (epicFile?.epics ?? []).some((entry) => entry.productOwner)
  const asOwner = offersEpics && show === 'epics'
  const rows = useMemo(() => !shownMe ? [] : asOwner ? ownedFeatures(epicFile, items, piRows, ownerEmail) : myReviewFeatures(items, pi, shownMe), [piRows, shownMe, asOwner, epicFile, items, ownerEmail, pi])
  // PIR-77: the filter Old format (n) — part of the filter row, cleared by Reset filters.
  const [oldOnly, setOldOnly] = useState(false)
  // PIR-211: the filter State — the distinct States of the Features listed (PI Review's rule); nothing ticked = all States.
  // Not remembered (as Old format); a State ticked stays ticked when the PI or person changes, as on PI Review.
  const [states, setStates] = useState<string[]>([])
  const stateOptions = useMemo(() => stateOptionsOf(rows), [rows])
  // PIR-212: the filter on the review column ("My review" / "Their review") — the review statuses of the Features listed,
  // in a fixed order; nothing ticked = all. Not remembered; a status ticked stays ticked when the PI or person changes
  // (as State, PIR-211).
  const [reviews, setReviews] = useState<string[]>([])
  const filtered = Boolean(who) || asOwner || Boolean(remembered && !samePi(remembered, fallback.pi)) || oldOnly || states.length > 0 || reviews.length > 0
  const resetFilters = () => { setPerson(''); choose(''); setShow('assigned'); setOldOnly(false); setStates([]); setReviews([]) }
  const byId = useMemo(() => new Map(items.map((item) => [item.id, item])), [items])
  const readBlocked = discussionReadBlock({ isSample, config, pat })
  // PIR-17, PIR-24: read the shown Features' Discussions not read yet (3 at a time), once per Feature list — and again
  // when "PI Review starts from" changed (PIR-33: the Discussions read before are forgotten). PIR-35: the same read as PI
  // Review's automatic read of my own Features (useDiscussionsRead).
  const reading = useDiscussionsReadState(config, pat, rows, readBlocked)
  // KB-140: a read that does not answer turns into Not read with Retry after discussionStuckAfterMs (re-rendered then).
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const since = rows.map((item) => discussionOf(item.key)).flatMap((entry) => entry?.state === 'loading' && entry.since != null && !discussionStuck(entry) ? [entry.since] : [])
    if (!since.length) return
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, Math.min(...since) + discussionStuckAfterMs - Date.now()) + 50)
    return () => clearTimeout(timer)
  }, [rows, version, now])
  // KB-140: Retry — a Discussion not read (an error, a read that did not answer, or left unread when the read stopped).
  const retryOf = (item: AzureWorkItem, shown: Status) => !readBlocked && config && (shown.state === 'error' || (shown.state === 'unread' && reading.settled)) ? () => { void readDiscussionInto(config, pat, item, { fresh: true }).catch(() => { /* shown in the row */ }) } : undefined
  const writer = useReviewWriter(pi, { list: iterations.list, reading: !iterations.done })
  // PIR-49: the chosen PI — a review counts when its heading names it.
  const period = useMemo(() => reviewPeriodOf(pi), [pi])
  // DSC-08: the PI review store of the chosen PI — the review status is filled from it at once.
  const reviewStore = usePiReviewStore(pi)
  const start = reviewStartOf(setup)
  const status = (item: AzureWorkItem) => statusOf(item, name, period, setup, now, reviewStore.stored(item, start))
  // DSC-11: Check now — the same check (DSC-09) for the Features shown only (the person's own), at once, in the background;
  // it never changes the date of the weekly check. Its reads refresh the Discussions of this page load too.
  const checking = isRunning(checkJobKey)
  const checkWhy = checkBlock(poster.env) || (checking ? 'A check of the PI reviews is running — see Background jobs.' : !rows.length ? 'No Features shown.' : '')
  function checkNow() {
    const env = poster.env
    if (checkWhy || !env?.config) return
    const config = env.config, byId = new Map(rows.map((item) => [item.id, item]))
    runInBackground(checkJobKey, `${checkJobLabel} · ${rows.length === 1 ? '1 Feature' : `${rows.length} Features`} of My PI Review`, async (progress) => {
      const result = await checkFeatures(env, rows, { progress, rateWait: rateLimitWait, read: async (id) => {
        const item = byId.get(id)!
        await readDiscussionInto(config, env.pat, item, { fresh: true })
        const entry = discussionOf(item.key)
        if (entry?.state !== 'done') throw new Error('The Discussion was not read.')
        return { comments: entry.comments, capped: entry.capped }
      } })
      return { text: `Check now: ${result.text}`, failed: result.isFailed }
    })
  }
  // PIR-34: Edit review… — my own review comment that counts for the chosen PI (useOwnReview, shared with PI Review);
  // never when a lead shows another person (their comments are theirs to edit).
  const ownOptions = { others: Boolean(who) || !self.known, me: { email: poster.email || self.me.email, name: self.me.name } }
  const reviewIterations = { list: iterations.list, reading: !iterations.done, problem: iterations.problem }
  const editTarget = useOwnReview(pi, ownOptions)
  const pageBlock = reviewPageBlock(poster)
  // PIR-36, PIR-37: tick several Features and write one review for them all — a row that cannot take it is not tickable,
  // with the reason (bulkBlock); a Feature in the running job waits for it. The table re-renders as the job moves on.
  useSyncExternalStore(subscribeJobs, listJobs)
  const bulk = useBulkReview(pi, reviewIterations, ownOptions)
  const [selected, setSelected] = useState<string[]>([])
  const busyOf = (item: AzureWorkItem) => inBulkJob(item.key) ? `Feature #${item.id} is in the running “PI review for …” job: wait for it.` : ''
  const actionBlock = (item: AzureWorkItem) => reviewPostBlock(poster, item) || busyOf(item)
  // PIR-77 (temporary, LIM-235): the old-format comments of each Feature (read Discussions only); PIR-211: the States
  // ticked; PIR-212: the review statuses ticked. The rows shown — the count, Export and the ticked Features of Update
  // review follow them.
  const oldOf = (item: AzureWorkItem) => { const entry = discussionOf(item.key); return oldFormatComments(entry?.state === 'done' ? entry.comments : undefined) }
  const reviewOptions = reviewOptionsOf(rows.map((item) => status(item).state))
  const shownRows = inReviews(inStates(oldFormatSearch && oldOnly ? rows.filter((item) => oldOf(item).length > 0) : rows, states), (item) => status(item).state, reviews)
  const tickBlock = (item: AzureWorkItem) => bulkBlock(reviewPostBlock(poster, item), { discussion: discussionOf(item.key), busy: busyOf(item) })
  const picked = shownRows.filter((item) => selected.includes(item.key) && !tickBlock(item))
  // PIR-134: with 2 or more ticked, the row actions give way to the one "Update review for {n}…" in the Actions heading
  // (a deliberate UI-STANDARDS §5 exception: the bulk action is not in the bar); KB-155, PIR-80: it reads the ticked
  // Features' Discussions again before the pop-up opens ("Reading {n} Discussions…").
  const actions = bulkActionsOf((bulk.opening ?? picked).length)
  const updateButton = <button type="button" className="ghost pir-bulk-update" disabled={Boolean(bulk.opening)} onClick={() => void bulk.start(picked)}>{bulk.opening ? `Reading ${bulk.opening.length} Discussion${bulk.opening.length === 1 ? '' : 's'}…` : `Update review for ${picked.length}…`}</button>
  // PIR-77 (temporary, LIM-235): Convert… for the author of an old-format comment, and the filter "Old format (n)".
  const oldCount = rows.filter((item) => oldOf(item).length > 0).length
  const convertMe = ownOptions.me
  const convertOf = (item: AzureWorkItem) => { const entry = discussionOf(item.key); return convertTargetOf(entry?.state === 'done' ? entry.comments : undefined, convertMe) }

  // PIR-180, PIR-181: the meeting's rows — Review of my own slides (the Features assigned to me and those of the Epics I am
  // the Product Owner of), whatever my role, in this PI's arrangement; the whole deck and Conduct are on PI Review.
  const absenceEpicId = store ? capacityContext(store.state).absenceEpicId : undefined
  const meetingRows = useMemo(() => piFeatures(items, pi, { absenceEpicId }).map((item) => ({ item, epic: epicOf(items, item, byId) })), [items, pi, absenceEpicId, byId])
  const myEmail = poster.email || (self.known ? self.me.email ?? '' : '')
  const context: MeetingContext | undefined = store ? { items, iterations: iterations.list, capacity: capacityContext(store.state), absenceEpicId, withStories: false, history: history ?? null, releaseState: store.state, profiles: azure.connectionProfiles, epicFile, team: config?.project ?? '', people: knownPeople } : undefined
  // PIR-409, PIR-410: Preview My PI Presentation — the list's slides: one's own (as Open PI Meeting did), or, for the Product
  // Owner of the Epics of all the Features listed, the person shown's. The viewer's Epics by their own work email (never
  // those of the person shown); without it they are the Product Owner of none.
  const viewerEpics = myEmail ? ownedEpics(epicFile, myEmail) : []
  const presentWhy = presentationBlock({ other: who, viewerEpics, epicIds: rows.map((item) => epicOf(items, item, byId)?.id) })
  const scope = who ? { full: false, email: shownMe?.email ?? '', name: shownMe?.name ?? who, epics: asOwner ? owns : [] } : { full: false, email: myEmail, name: self.known ? self.me.name ?? '' : '', epics: ownedEpics(epicFile, myEmail) }
  const meeting = usePiMeeting({ pi, rows: meetingRows, setup, start: reviewStartOf(setup), inRange: !pi || shownFrom(pi, cutoff), config, pat, readBlocked, viewer: poster, git, context, scope, lists: false, preview: { whose: who || 'you', person: who || (self.known ? self.me.name ?? self.me.email ?? '' : ''), block: presentWhy } })

  // PIR-408: every column of PI Review's Features table (src/pages/piReviewColumns.tsx: the same ids, labels, order and cells),
  // with this page's own review columns in place of Date and Time of Comment; the review columns show the review that
  // counts here — the shown person's own (as My review). The columns shown before stay the default ones (piReviewColumnSet.ts).
  const latestOf = (item: AzureWorkItem): Latest | undefined => { const shown = status(item); if (shown.state === 'unread' || shown.state === 'loading' || shown.state === 'error') return undefined; return shown.comment && shown.split ? { comment: shown.comment, split: { ...shown.split, from: shown.split.from ?? 'Headings' } } : { split: { from: 'None' } } }
  const storeHint = (item: AzureWorkItem) => discussionOf(item.key)?.state === 'done' ? '' : reviewStore.hint(item)
  const ownerOf = (epicFile?.epics ?? []).some((entry) => entry.productOwner) ? (epicId: number | undefined) => ownerName(productOwnerOf(epicFile, epicId)) : undefined
  const columns: DataColumn<Row>[] = reviewColumns({ cutNote, pi, setup, latestOf, storeHint, ownerOf, readWhere: myPiReviewReadWhere, filters: false, hidden: (id) => myPiReviewHidden(id, asOwner),
    reviewColumns: [
    { id: 'status', label: who ? 'Their review' : 'My review', hint: `Reviewed: ${who ? `${who} wrote` : 'you wrote'} a review comment for the chosen PI — a comment headed “Feature Review for PI 26.4” counts for PI 26.4 only. Not reviewed: none yet, or only a review for another PI (its date and PI shown)${who ? '; a review posted by someone else does not count' : ''}. ${reviewHeadingNote} Read from Azure DevOps when the page opens.`,
      value: ({ item }: Row) => statusText(status(item)), title: ({ item }: Row) => status(item).error || (discussionOf(item.key)?.state === 'done' ? undefined : reviewStore.hint(item) || undefined),
      render: ({ item }: Row) => { const shown = status(item); return <span className="pir-status"><Pill tone={shown.state === 'reviewed' ? 'open' : shown.state === 'none' || shown.state === 'other' ? 'warning' : shown.state === 'error' ? 'danger' : 'neutral'}>{statusLabel[shown.state]}</Pill>{retryOf(item, shown) && <button type="button" className="ghost" aria-label={`Read the Discussion of Feature ${item.id} again`} title={shown.error ? `${shown.error} Read it again.` : 'Read the Discussion again.'} onClick={retryOf(item, shown)}>Retry</button>}{shown.state === 'other' && shown.comment && shown.count && <small className="muted">{otherPiHint(shown.comment.date, shown.count)}</small>}<OldFormatFlag comments={oldOf(item)} /></span> } },
    { id: 'date', label: who ? 'Date of their review' : 'Date of my review', firstSortDesc: true, value: ({ item }: Row) => { const comment = status(item).comment; return comment ? shownDateOf(comment) : '' }, render: ({ item }: Row) => { const shown = status(item); return shown.comment ? <span title={shown.comment.updated ? `Written ${formatDateTime(shown.comment.date)}, updated ${formatDateTime(shown.comment.updated)}` : undefined}>{formatDateTime(shownDateOf(shown.comment))}</span> : <span className="muted">—</span> } },
    ],
    actions: { id: 'actions', label: 'Actions', export: false, sortable: false,
      ...(actions.update ? { heading: updateButton, hint: 'With 2 or more Features ticked, Update review for … writes the review of each ticked Feature; the row actions (Review…, Edit review…, Convert…) come back when you clear the selection or tick only one.' } : {}),
      // PIR-34: one action per row — Edit review… in place of Write review… when my own review counts for the PI.
      // PIR-77: Convert… beside it when the Feature has an old-format comment (only its author can convert it).
      // PIR-134: none while 2 or more Features are ticked.
      render: ({ item }: Row) => { if (!actions.rowActions) return null; const own = editTarget(item), old = convertOf(item); return <span className="button-row"><ReviewAction item={item} own={own} why={actionBlock(item)} onWrite={() => void writer.start(item)} onEdit={() => { if (own) writer.startEdit(item, own.comment) }} />{old && <ConvertButton itemId={item.id} why={convertBlock(poster, item, old, convertMe) || busyOf(item)} onConvert={() => writer.startConvert(item, old, options)} />}</span> } } })
  // PIR-408: a view saved in this browser before keeps the columns it shows (once, before the table first shows).
  migrateMyPiReviewView(columns.map((column) => column.id), asOwner)
  const tableRows = shownRows.map((item): Row => ({ item, epic: epicOf(items, item, byId) }))
  const reviewed = rows.filter((item) => status(item).state === 'reviewed').length
  const notice = !iterations.done ? '' : fallback.why === 'overlap' || ((fallback.why === 'fallback' || fallback.why === 'none') && !remembered) ? fallback.note : ''
  const toolbar = <span className="people-filters pir-filters">
    <label className="inline-select">PI<select aria-label="PI" value={pi} onChange={(event) => choose(event.target.value)}>
      {!pi && <option value="">Choose a PI…</option>}
      {options.map((entry) => <option key={entry} value={entry}>{piLabel(entry)}{samePi(entry, current) ? ' (current)' : ''}</option>)}
    </select></label>
    {pi && samePi(pi, current) && <Pill tone="info">Current PI</Pill>}
    <label className="inline-select pir-person">Person<PersonPicker label="Person" value={who} people={people} onChange={setPerson} meLabel={self.known ? `Me (${self.me.name ?? self.me.email})` : 'Choose a person…'} disabled={Boolean(personBlock)} title={personBlock || undefined} /></label>
    <MultiSelect label="State" options={stateOptions} value={states} onChange={setStates} />
    <MultiSelect label={who ? 'Their review' : 'My review'} options={reviewOptions} value={reviews} onChange={setReviews} />
    {oldFormatSearch && (oldCount > 0 || oldOnly) && <span className="segmented" role="group" aria-label="Show Features">
      <button type="button" aria-pressed={!oldOnly} onClick={() => setOldOnly(false)}>All</button>
      <button type="button" aria-pressed={oldOnly} title="Features with a comment in the old format (Struggles / Learnings / Moving to next PI, without the heading “Feature Review for PI …”): it does not count as a review until its author converts it." onClick={() => setOldOnly(true)}>Old format ({oldCount})</button>
    </span>}
    <button type="button" className="ghost" disabled={!filtered} onClick={resetFilters}>Reset filters</button>
    <WriteBlocked reason={personBlock ? otherPersonShort : ''} />
  </span>
  // PIR-71, PIR-213: Show — Features assigned to me | My Epics (as Product Owner) — chooses what the whole page lists, so it
  // is the page's own controls row (Page bar, UI-STANDARDS §1), on the row of the page actions, not in the table's filters.
  const showSwitch = offersEpics && shownMe ? <div className="segmented" role="radiogroup" aria-label="Show">{([['assigned', who ? `Features assigned to ${who}` : 'Features assigned to me'], ['epics', who ? `Epics of ${who} (as Product Owner)` : 'My Epics (as Product Owner)']] as [Show, string][]).map(([key, label]) => <button key={key} type="button" role="radio" aria-checked={show === key} className={show === key ? 'active' : ''} onClick={() => setShow(key)}>{label}</button>)}</div> : undefined
  // PIR-30: ⚙ PI Review Setup in the page actions, when the page is in the viewer's menu (UI-STANDARDS §6).
  return <Page className="my-pir-page" intro="Your Features of a PI and whether their PI review is written." bar={showSwitch} actions={<>{!reviewStore.off && <><small className="muted pir-last-check">{lastCheckedText(reviewStore.record)}</small><button type="button" className="ghost" disabled={Boolean(checkWhy)} title={checkWhy || 'Read from Azure DevOps the Discussions of the Features shown that changed since their last check, and store their reviews in Git'} onClick={checkNow}>Check now</button></>}{!presentWhy && <MeetingOpenButton meeting={meeting} reviewOnly label={myPresentationLabel} />}<PiSetupGear /></>}>
    {notice && <Notice tone="warning">{notice}</Notice>}
    {!shownMe ? <EmptyState title="Who are you in Azure DevOps?" detail="Read your work email from your token (My settings), or choose your name in My Tasks [Board]." />
      : <TablePanel title={asOwner ? who ? `Features of the Epics of ${who} (Product Owner)` : 'Features of my Epics (as Product Owner)' : who ? `Features of ${who}` : 'My Features'} info={<>
        <p>The Features of the chosen PI assigned to you — or, for a lead, to the person chosen in Person (Assigned To, matched by work email where known) — not Removed, not under the absence Epic. {offersEpics ? 'As an Epic’s Product Owner, choose My Epics (as Product Owner) at the top to list the Features of your Epics, whoever they are assigned to. ' : ''}Choosing another person needs “PI Review: post the review of a Feature” (a lead); without it you see your own Features — an Admin can change this in Admin → People & access → Role rights.</p>
        <p>Their Discussions are read from Azure DevOps when the page opens and kept for this page load; the review column says whether that person wrote a review comment for the chosen PI, and when, and its filter shows only the Features with the review statuses ticked. A review counts for the chosen PI only when it is headed “Feature Review for” that PI (e.g. “Feature Review for PI 26.4” counts for PI 26.4, not for PI 26.5) — whatever its date. A review for another PI shows as Not reviewed with its date and PI; choosing another PI recomputes the column. {reviewHeadingNote} {cutoffNote(cutoff)}</p>
        <p>Review… posts the review as a new comment in the Feature’s Discussion in Azure DevOps; Edit review… changes your own review of the chosen PI in place. Tick two or more Features and use Update review for … in the Actions heading to review them all in one table.</p>
      </>}>
        <WriteBlocked reason={readBlocked || pageBlock} />
        {/* PIR-411: someone else's list — no Preview My PI Presentation, no download and no Export (hidden, as Export without its right), with the reason. */}
        <WriteBlocked reason={rows.length ? presentWhy : ''} />
        {/* DSC-11: why Check now cannot run, as visible text; DSC-03, DSC-08: a store file not used; DSC-12: the backfill. */}
        {!reviewStore.off && !checking && rows.length > 0 && <WriteBlocked reason={checkBlock(poster.env)} />}
        {reviewStore.problems.map((problem) => <Notice key={problem} tone="warning">{problem}</Notice>)}
        {reviewStore.progress?.firstTime && <p className="muted" role="status">{backfillText(reviewStore.progress)}</p>}
        {/* PIR-134: the bar counts the ticked Features; Update review for N… is in the Actions heading (2 or more). */}
        {(picked.length > 0 || bulk.opening) && <div className="bulk-bar" role="region" aria-label="Selected Features">
          <strong>{(bulk.opening ?? picked).length} selected</strong>
          <button type="button" className="text-button" disabled={Boolean(bulk.opening)} onClick={() => setSelected([])}>Clear selection</button>
        </div>}
        <DataTable id={myPiReviewTable} className="pir-table" columns={columns} rows={tableRows} rowKey={(row) => row.item.key}
          selection={{ selected, onChange: setSelected, label: (row) => `Feature ${row.item.id}`, blocked: (row) => tickBlock(row.item) }} exportName={presentWhy ? undefined : `My PI Review ${pi ? piLabel(pi) : ''}${who ? ` ${who}` : ''}${asOwner ? ' Product Owner' : ''}`.trim()} toolbar={toolbar}
          status={`${reviewed} of ${rows.length} reviewed${shownRows.length !== rows.length ? ` · ${shownRows.length} shown` : ''}${reviewStore.ready && rows.length ? ` · ${storeStatusLine(rows, reviewStore.record)}` : ''}`} defaultSort={{ id: 'id' }}
          empty={<EmptyState title={!pi ? 'Choose a PI.' : rows.length ? 'No Feature matches the filters.' : asOwner ? owns.length ? `No Features of ${who ? `${who}’s` : 'your'} Epics in ${piLabel(pi)}.` : `${who || 'You'} ${who ? 'is' : 'are'} not the Product Owner of any Epic${ownerEmail ? '' : ' (no work email known)'}.` : `No Features assigned to ${who || 'you'} in ${piLabel(pi)}.`} detail={!pi ? 'Pick the PI in the PI list.' : rows.length ? 'Change the filters, or Reset filters.' : asOwner && !owns.length ? 'The Product Owner of an Epic is set in Admin → PO & Team mapping → Product Owners (matched by work email).' : who ? 'Choose another PI or person, or Reset filters.' : 'Choose another PI, or fetch the data again.'} />} />
      </TablePanel>}
    {bulk.writing && <BulkReviewDialog key={`bulk:${bulk.writing.targets.map((target) => target.item.key).join(',')}`} writing={bulk.writing} blocked={pageBlock} blockOf={tickBlock} onPost={(jobs, skipped) => { setSelected([]); bulk.post(jobs, skipped) }} onClose={bulk.cancel} />}
    {writer.writing && <ReviewDialog key={`review:${writer.writing.item.key}`} writing={writer.writing} blocked={reviewPostBlock(poster, writer.writing.item)} onPost={writer.post} onPostNew={writer.postNew} onClose={writer.cancel} />}
  </Page>
}
