import { useAskedTab } from '../askedTab'
import type { DeckTemplateGit } from '../components/PiDeckTemplatePanel'
import { OwnerPeopleContext } from '../usePageNames'
import type { WindchillInput } from '../cumulativeReleases'
import type { HistoryFile } from '../history'
import { lazy, Suspense, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { DataTable } from '../components/DataTable'
import { MultiSelect } from '../components/MultiSelect'
import { SectionTabs } from '../components/SectionTabs'
import { Drawer, EmptyState, Notice, Page, Pill, TablePanel, WriteBlocked } from '../components/ui'
import { listJobs, recordJob, runInBackground, subscribeJobs } from '../backgroundJobs'
import { rateLimitWait, shownDateOf, type AzureConfig } from '../azureDevOps'
import { capacityContext } from '../capacity'
import { formatDate, formatDateTime, formatInteger } from '../format'
import type { Area } from '../access'
import { discussionOf, discussionsVersion, epicOf, latestReviewFor, moveLabel, piFeatures, piLabel, stateOptionsOf, readDiscussions, waitingText, reviewHeadingNote, reviewHeadingOf, reviewModeLabel, reviewModes, reviewSplit, samePi, subscribeDiscussions } from '../piReview'
import { discussionReadBlock, isReviewLead, ownFeatures, ownReadBlock, readDiscussionInto as readInto, reviewPageBlock, reviewPostBlock } from '../piReviewPost'
import { ReviewAction, ReviewDialog } from './PiReviewForm'
import { PiSetupGear } from '../components/PiFormSetupPanel'
import { formSetupOf, useDiscussionsRead, useOwnReview, useReviewViewer, useReviewWriter } from '../piReviewWriter'
import { customFields, type PiFormSetup } from '../piReviewSetup'
import { usePiChoice } from './usePiChoice'
import { cutoffNote, reviewStartLabel, reviewStartOf, shownFrom } from '../piReviewStart'
import { MeetingButton, MeetingOpenButton, SavedMeetings } from './PiMeeting'
import { hasFullScope, type MeetingScope } from '../piMeetingArrange'
import { usePiMeeting, type MeetingContext, type MeetingGit } from '../usePiMeeting'
import { usePiSummarySite, type SummarySiteEnv } from '../usePiSummarySite'
import type { MeetingActionsEnv } from '../components/PiMeetingActions'
import type { PiFormStore } from '../usePiFormSetup'
import { useEpicSetupFile } from '../useEpicSetup'
import { ProductOwnerFilter } from '../components/ProductOwnerFilter'
import { useOwnerFilter } from '../useOwnerFilter'
import { ownedEpics, ownerName } from '../epicOwners'
import type { WorkItemComment } from '../azureDevOps'
import type { AzureWorkItem } from '../domain'
import type { AzureWorkspace } from '../useAzureWorkspace'
import type { PageProps } from './types'
import type { Me } from '../myWork'
import { featureClassOf } from '../piReviewSummary'
import { convertBlock, isOldFormat, oldFormatComments, oldFormatNote, oldFormatSearch } from '../piReviewOldFormat'
import { ConvertButton, OldFormatFlag } from './OldFormatParts'
import { DiscussionSearch } from './DiscussionSearch'
import { oldsOf, piReviewReadWhere, reviewColumns, suggestedHint, type Latest, type Row, type Split } from './piReviewColumns'
import { backfillText, combinedComments, cutNote, storeStatusLine, usePiReviewStore, type StoredComment } from '../piReviewStore'
import { pageMemory } from '../pageMemory'

// PI Review (PIR-01…PIR-16): choose a PI, see its Features, and read each Feature's Discussion (all pages, newest
// first, as plain text) in a drawer, or every Discussion at once as a background job; the latest review of each read
// Discussion for the chosen PI (PIR-49: the newest comment headed "Feature Review for <that PI>") fills the columns, split by its Struggles / Learnings / Move to next PI / Review meeting / Additional
// Remarks headings (or their synonyms), or — without any heading — suggested from keywords. The one write: **Write
// review…** (PIR-13) posts a Feature's review as a new comment in its Discussion (the Feature's assignee or a lead,
// CON-113). The Discussions stay in memory for this page load. PIR-40…PIR-47: Conduct PI Meeting builds the PI Review
// Meeting presentation (./PiMeeting) — downloaded, and a copy kept in the Git data repository (git).
const piKey = 'demand-planning-pi-review-pi-v1'
// PIR-223, SET-80: the page's tabs — Features (the page as it was, the first and default tab) and Summary (PiReviewSummary,
// loaded when first opened); the tab chosen last is remembered in this browser.
// SET-80: the last tab, Setup.
const PiReviewSetup = lazy(() => import('./PiReviewSetupPage').then((module) => ({ default: module.PiReviewSetup })))
const PiReviewSummary = lazy(() => import('./PiReviewSummary').then((module) => ({ default: module.PiReviewSummary })))
const tabKey = 'demand-planning-pi-review-tab-v1'
const readTab = () => { try { return pageMemory.getItem(tabKey) !== null && ['summary', 'setup'].includes(pageMemory.getItem(tabKey)!) ? pageMemory.getItem(tabKey)! : 'features' } catch { return 'features' } }
const saveTab = (tab: string) => { try { pageMemory.setItem(tabKey, tab) } catch { /* this visit only */ } }
const jobKey = 'pireview:read-all'
const plural = (count: number, word: string, many = `${word}s`) => `${formatInteger(count)} ${count === 1 ? word : many}`
// PIR-77: olds — the Old format filter (temporary, LIM-235).
// PIR-249: reviews — the Review filter (the Summary's classes, featureClassOf).
interface Filters { epics: string[]; states: string[]; people: string[]; moves: string[]; modes: string[]; reviews: string[]; text: string; olds: string[] }
const noFilters: Filters = { epics: [], states: [], people: [], moves: [], modes: [], reviews: [], text: '', olds: [] }
const reviewOptions: [string, string][] = [['reviewed', 'Reviewed'], ['pending', 'Not reviewed'], ['notRead', 'Not read']]
// PIR-77: the Old format filter — a Feature with an old-format comment, without one, its Discussion not read.
const oldOptions: [string, string][] = [['old', 'Old format — convert'], ['none', 'No old-format comment'], ['unread', 'Discussion not read']]
const oldKey = (item: AzureWorkItem) => { const olds = oldsOf(item); return !olds ? 'unread' : olds.length ? 'old' : 'none' }

// PIR-07, PIR-08, PIR-11, PIR-49: the latest review for the chosen PI (the newest comment headed "Feature Review for
// <that PI>"; none: Not reviewed) of a Feature whose Discussion was read in this page load, split by its
// headings or suggested from keywords (cached per comment, so sorting and filtering do not parse again). undefined: not
// read (yet).
// PIR-19: split with the headings of the form setup in use (cached per comment and setup).
const splits = new WeakMap<WorkItemComment, { setup: PiFormSetup; split: Split }>()
// DSC-08: the comments come from the Discussion read in this page load, else from the PI review store (stored).
type Stored = (item: AzureWorkItem) => StoredComment[] | undefined
function latestFor(item: AzureWorkItem, setup: PiFormSetup, pi: string, stored?: Stored): Latest | undefined {
  const comments = combinedComments(discussionOf(item.key), stored?.(item))
  if (!comments) return undefined
  const comment = latestReviewFor(comments, pi)
  if (!comment) return { split: { from: 'None' } }
  let cached = splits.get(comment)
  if (!cached || cached.setup !== setup) { cached = { setup, split: reviewSplit(comment.text, setup) }; splits.set(comment, cached) }
  return { comment, split: cached.split }
}
// PIR-09: the Move to next PI filter — the normalized value, Other (text without one), Not given, Not read.
const moveOptions: [string, string][] = [['Yes', 'Yes'], ['No', 'No'], ['Partly', 'Partly'], ['other', 'Other text'], ['none', 'Not given'], ['unread', 'Discussion not read']]
const moveKey = (latest: Latest | undefined) => !latest ? 'unread' : latest.split.moveValue ?? (latest.split.move ? 'other' : 'none')
// PIR-15: the Review mode filter — the normalized advice, Other (text without one), Not given, Not read.
const modeOptions: [string, string][] = [...reviewModes.map((mode): [string, string] => [mode, mode]), ['other', 'Other text'], ['none', 'Not given'], ['unread', 'Discussion not read']]
const modeKey = (latest: Latest | undefined) => !latest ? 'unread' : latest.split.reviewMode ?? (latest.split.review ? 'other' : 'none')

// PIR-35: self — who I am (my work email, else my name: My PI Review's "me"), for reading my own Features' Discussions.
// PIR-150: history — the imported Historical hours, read only by the meeting build (the page's Features and reviews are
// Azure DevOps only, HIS-05).
// PIR-208: windchill — the Windchill exports (App's useWindchill: the views and the imported exports), for the meeting's
// Windchill streams.
// PIR-237: piForm, piFormBlock (formSetupBlock: required, so the confirmation's editors fail closed) and by — the PI Review
// form setup the confirmation's Edit groups… and Edit meeting presentation… save, as PI Review → Setup does.
// PIR-255…PIR-262: actions — what the meeting's whole deck needs for the team's actions (the records setup, the record
// pop-ups, Create Feature…), passed by AppPages.
export function PiReviewPage({ sees, azure, store, self, git, history, windchill, piForm, piFormBlock, by, actions, site: siteEnv }: { site?: SummarySiteEnv; sees?: (area: Area) => boolean; azure: AzureWorkspace; store: PageProps['store']; self?: { me: Me; known: boolean }; git?: MeetingGit; history?: HistoryFile | null; windchill?: WindchillInput; piForm: PiFormStore; piFormBlock: string; by: string; actions?: MeetingActionsEnv }) {
  const { config, pat, items, isSample } = azure
  const poster = useReviewViewer()
  // PIR-19, PIR-20: the form setup in use — its headings split the comments, its added fields are columns of their own.
  const setup = formSetupOf(poster.env)
  useSyncExternalStore(subscribeDiscussions, discussionsVersion)
  const jobs = useSyncExternalStore(subscribeJobs, listJobs)
  const reading = jobs.some((job) => job.key === jobKey && job.state === 'running')
  const absenceEpicId = capacityContext(store.state).absenceEpicId
  // PIR-02: the PIs, the default (current) PI and the remembered choice.
  // PIR-33: only the PIs that did not end before "PI Review starts from" (the form setup's date).
  const start = reviewStartOf(setup)
  const { iterations, options, cutoff, fallback, current, remembered, pi, choose } = usePiChoice(azure, piKey, start)
  // DSC-08: the PI review store of the chosen PI (the PI's folder in Git and the check record), loaded on demand.
  const reviewStore = usePiReviewStore(pi)
  const stored = (item: AzureWorkItem) => reviewStore.stored(item, start)
  const latestOf = (item: AzureWorkItem) => latestFor(item, setup, pi, stored)
  // DSC-08: a Feature whose review is from the store, changed in Azure DevOps since its check (or never checked).
  const storeHint = (item: AzureWorkItem) => discussionOf(item.key)?.state === 'done' ? '' : reviewStore.hint(item)
  const [withStories, setWithStories] = useState(false)
  const [filters, setFilters] = useState<Filters>(noFilters)
  const [open, setOpen] = useState<{ key: string; order: string[] } | null>(null)
  // PIR-69: the Product Owner filter (the Product Owner of the Feature's Epic), remembered in this browser.
  const owners = useOwnerFilter('pireview')
  // PIR-78: the Search Discussions… pop-up.
  const [searching, setSearching] = useState(false)
  // PIR-223: the tab shown (Features by default).
  // NAV-105: the tab asked for — 'setup:<part>' opens that part of Setup (SET-80).
  const [askedTab, askedPart] = (useAskedTab('pireview') ?? '').split(':')
  const [tab, setTab] = useState(() => askedTab || readTab())
  const maySetUp = poster.can('pireview.setup')

  // PIR-03: the PI's Features, with their Epic.
  const rows: Row[] = useMemo(() => { const byId = new Map(items.map((item) => [item.id, item])); return piFeatures(items, pi, { absenceEpicId, withStories }).map((item) => ({ item, epic: epicOf(items, item, byId) })) }, [items, pi, absenceEpicId, withStories])
  const epicOptions: [string, string][] = [...new Map(rows.map((row) => [row.epic ? String(row.epic.id) : '', row.epic ? `#${row.epic.id} ${row.epic.title}`.trim() : 'No Epic'])).entries()].sort((a, b) => a[1].localeCompare(b[1]))
  const stateOptions = stateOptionsOf(rows.map((row) => row.item))
  // PIR-16: the Assigned to filter, from the Features' Assigned To ('' for nobody).
  const personOptions: [string, string][] = [...new Set(rows.map((row) => row.item.assignedTo.trim()))].sort((a, b) => a.localeCompare(b)).map((name) => [name, name || 'Unassigned'])

  const readBlocked = discussionReadBlock({ isSample, config, pat })
  // PIR-35: my own Features of the chosen PI (Assigned To by my work email, else my name — as My PI Review) have their
  // Discussions read when the page opens or the PI changes, so Edit review… shows without opening them; nobody else's.
  // Not with sample data, without a PAT, in View as or when who I am is not known. A Discussion read already (or being
  // read) is not read again, here or by the drawer, Read all Discussions and Write review… (readDiscussionInto).
  const me = self?.known ? self.me : undefined
  const ownBlock = ownReadBlock({ isSample, config, pat, viewingAs: poster.viewingAs }, me)
  const own = useMemo(() => ownFeatures(rows.map((row) => row.item), me), [rows, me])
  const ownReading = useDiscussionsRead(config, pat, own, ownBlock, (result, count) => {
    if (!result.stopped) return
    const done = result.read + result.failed
    recordJob('pireview:read-own', `Reading your Discussions · ${piLabel(pi)}`, { text: result.stopped === 'rate-limit' ? `${done} of ${count} read: Azure DevOps kept limiting requests. Open the Feature, or ↻ Read all Discussions later.` : `${done} of ${count} read: Azure DevOps refused the read. Check the PAT (Work Items, Read).`, failed: true })
  })
  const unread = rows.filter((row) => discussionOf(row.item.key)?.state !== 'done')
  const readAllWhy = readBlocked || (reading ? 'Reading the Discussions — see Background jobs.' : !rows.length ? 'No Features in this PI.' : '')
  // PIR-06: every Discussion not read yet (all again when all are read), 3 at a time, as a background job.
  function readAll() {
    if (readAllWhy || !config) return
    const targets = (unread.length ? unread : rows).map((row) => row.item), byId = new Map(targets.map((item) => [item.id, item]))
    const label = `Reading Discussions · ${piLabel(pi)}`
    runInBackground(jobKey, label, async (progress) => {
      progress(`Reading Discussions · 0 of ${targets.length}`)
      let so = 0
      const result = await readDiscussions(targets.map((item) => item.id), (id) => readInto(config, pat, byId.get(id)!), { rateWait: rateLimitWait, onProgress: (done, total) => { so = done; progress(`Reading Discussions · ${done} of ${total}`) }, onWait: (seconds) => progress(waitingText(so, targets.length, seconds)) })
      const done = result.read + result.failed
      if (result.stopped === 'rate-limit') return { text: `${done} of ${targets.length} read: Azure DevOps kept limiting requests. ↻ Read all Discussions again later reads the other ${plural(result.unread.length, 'Feature')}.`, failed: true }
      if (result.stopped === 'access') return { text: `${done} of ${targets.length} read: Azure DevOps refused the read. Check the PAT (Work Items, Read).`, failed: true }
      return { text: `${done} of ${targets.length} read${result.failed ? `; ${plural(result.failed, 'Discussion')} could not be read (see the Comments column)` : ''}.`, failed: result.failed > 0 }
    })
  }

  // PIR-04…PIR-20: the columns — the one list PI Review and My PI Review share (PIR-408, src/pages/piReviewColumns.tsx).
  const columns = reviewColumns({ cutNote, pi, setup, latestOf, storeHint, ownerOf: owners.options.length ? (epicId) => ownerName(owners.ofEpic(epicId)) : undefined, readWhere: piReviewReadWhere, filters: true,
    // PIR-13: the row action — Write review…, disabled with the reason (the page's, or the Feature's right) as its tooltip;
    // PIR-34: Edit review… in its place when my own review of the Feature counts for the chosen PI.
    actions: { id: 'actions', label: 'Actions', export: false, sortable: false,
      render: ({ item }) => { const own = ownReview(item); return <ReviewAction item={item} own={own} why={reviewPostBlock(poster, item)} onWrite={() => void writer.start(item)} onEdit={() => { if (own) writer.startEdit(item, own.comment) }} /> } } })

  // PIR-16: the search covers every column shown (as the cells show it, and the whole latest review).
  const text = filters.text.trim().toLowerCase()
  const searched = columns.filter((column) => column.id !== 'actions' && column.id !== 'split-from')
  const searchText = (row: Row) => [...searched.map((column) => { const value = column.value?.(row); return value == null ? '' : String(value) }), latestOf(row.item)?.comment?.text ?? ''].join('\n').toLowerCase()
  const shown = rows.filter((row) => { const { item, epic } = row; return (!filters.epics.length || filters.epics.includes(epic ? String(epic.id) : ''))
    && (!filters.states.length || filters.states.includes(item.state))
    && (!filters.people.length || filters.people.includes(item.assignedTo.trim()))
    && (!filters.moves.length || filters.moves.includes(moveKey(latestOf(item))))
    && (!filters.modes.length || filters.modes.includes(modeKey(latestOf(item))))
    && (!filters.reviews.length || filters.reviews.includes(featureClassOf(item, { pi, setup, entryOf: (feature) => discussionOf(feature.key), storedOf: stored })))
    && owners.keeps([owners.ofEpic(epic?.id)])
    && (!filters.olds.length || filters.olds.includes(oldKey(item)))
    && (!text || searchText(row).includes(text)) })
  const filtered = owners.active || filters.epics.length > 0 || filters.states.length > 0 || filters.people.length > 0 || filters.moves.length > 0 || filters.modes.length > 0 || filters.reviews.length > 0 || Boolean(filters.text) || filters.olds.length > 0

  // PIR-02: the page's PI picker — in the Features table's filter row and, for the same PI, in the Summary's (PIR-223).
  const piPicker = <>
    <label className="inline-select"><span className="multi-label">PI</span><select aria-label="PI" value={pi} onChange={(event) => choose(event.target.value)}>
      {!pi && <option value="">Choose a PI…</option>}
      {options.map((entry) => <option key={entry} value={entry}>{piLabel(entry)}{samePi(entry, current) ? ' (current)' : ''}</option>)}
    </select></label>
    {pi && samePi(pi, current) && <Pill tone="info">Current PI</Pill>}
  </>
  const toolbar = <span className="people-filters pir-filters">
    {piPicker}
    <MultiSelect label="Epic" search options={epicOptions} value={filters.epics} onChange={(value) => setFilters({ ...filters, epics: value })} />
    <ProductOwnerFilter filter={owners} />
    <MultiSelect label="State" options={stateOptions} value={filters.states} onChange={(value) => setFilters({ ...filters, states: value })} />
    <MultiSelect label="Assigned to" options={personOptions} value={filters.people} onChange={(value) => setFilters({ ...filters, people: value })} />
    <MultiSelect label="Move to next PI" options={moveOptions} value={filters.moves} onChange={(value) => setFilters({ ...filters, moves: value })} />
    <MultiSelect label="Review mode" options={modeOptions} value={filters.modes} onChange={(value) => setFilters({ ...filters, modes: value })} />
    <MultiSelect label="Review" options={reviewOptions} value={filters.reviews} onChange={(value) => setFilters({ ...filters, reviews: value })} />
    {oldFormatSearch && <MultiSelect label="Old format" options={oldOptions} value={filters.olds} onChange={(value) => setFilters({ ...filters, olds: value })} />}
    <label className="check"><input type="checkbox" checked={withStories} onChange={(event) => setWithStories(event.target.checked)} />Also Features with User Stories in this PI</label>
    <input type="search" className="search" aria-label="Search Features" placeholder="Search Features, comments" title="Searches every column shown and the whole latest review" value={filters.text} onChange={(event) => setFilters({ ...filters, text: event.target.value })} />
    <button type="button" className="ghost" disabled={!filtered} onClick={() => { setFilters(noFilters); owners.change([]) }}>Reset filters</button>
  </span>

  const byKey = new Map(rows.map((row) => [row.item.key, row]))
  const openRow = open ? byKey.get(open.key) : undefined
  const step = (by: number) => { if (!open) return; const key = open.order[open.order.indexOf(open.key) + by]; if (key && byKey.has(key)) setOpen({ ...open, key }) }
  // PIR-13: Write review… (the drawer and the row action) — the shared form and post (useReviewWriter).
  const writer = useReviewWriter(pi, { list: iterations.list, reading: !iterations.done })
  // PIR-34: my own review of a Feature that counts for the chosen PI (the rule of My PI Review), for Edit review….
  const ownReview = useOwnReview(pi)
  // PIR-77: Convert… of an old-format comment, by its author only (the drawer).
  const convertMe = { email: poster.env?.email || me?.email, name: poster.env?.name || me?.name }
  const pageBlock = reviewPageBlock(poster)
  const postNote = pageBlock || (rows.length && !isReviewLead(poster) ? `You can post the review of the Features assigned to you${poster.email ? ` (${poster.email})` : ''}${ownedEpics(owners.file, poster.email).length ? ' and of the Features of the Epics you are the Product Owner of' : ''}; a lead with “PI Review: post the review of a Feature” can post on every Feature.` : '')

  // PIR-40…PIR-47: Conduct PI Meeting — the Features of the PI (all of them, whatever the filters), the start date in use.
  // PIR-51…PIR-57: the data of the executive slides (all fetched items, the iterations, capacity, Release Details, Epic setup).
  const epicFile = useEpicSetupFile()
  // PIR-198: the known people resolve the Scrum Master assignments of the meeting's title slide.
  const people = useContext(OwnerPeopleContext)
  const capacity = capacityContext(store.state)
  // PIS-14, PIS-17: the other data sources of the Summary dashboard — for its blocks and for those marked as slides.
  const summarySite = usePiSummarySite(siteEnv, { sees, me: self?.me, state: store.state, profiles: azure.connectionProfiles, windchill, gitConnected: Boolean(git?.connected), fetchAzure: azure.fetchCloud })
  const context: MeetingContext = { items, iterations: iterations.list, capacity, absenceEpicId, withStories, history: history ?? null, releaseState: store.state, profiles: azure.connectionProfiles, epicFile, team: config?.project ?? '', people, ...(sees ? { sees } : {}), ...(windchill ? { windchill } : {}), ...(summarySite.site ? { site: summarySite.site } : {}) }
  // PIR-181: whose slides Review shows — the whole deck for the holders of pireview.conduct or pireview.post, else the
  // Features assigned to me and those of the Epics I am the Product Owner of.
  const ownEmail = poster.email || me?.email || ''
  const scope: MeetingScope = hasFullScope(poster.can) ? { full: true } : { full: false, email: ownEmail, name: me?.name ?? '', epics: ownedEpics(epicFile, ownEmail) }
  const meeting = usePiMeeting({ pi, rows, setup, start, inRange: !pi || shownFrom(pi, cutoff), config, pat, readBlocked, viewer: poster, git, context, scope, ...(actions ? { kinds: { improvements: actions.records.improvements, initiatives: actions.records.initiatives } } : {}) })
  const editors = { store: piForm, block: piFormBlock, by }
  const notice = !iterations.done ? null : fallback.why === 'overlap' || ((fallback.why === 'fallback' || fallback.why === 'none') && !remembered) ? fallback.note : ''

  return <Page alternatePanels={maySetUp && tab === 'setup'} intro="The Features of a PI and their reviews — stored in Git storage, one file per person, and read from Azure DevOps with your PAT for the Discussions you open. Review… posts a Feature’s review to its Discussion as a new comment; Edit review… changes your own review in place."
    actions={<><MeetingButton meeting={meeting} editors={editors} /><MeetingOpenButton meeting={meeting} editors={editors} actions={actions} /><button type="button" className="ghost" disabled={Boolean(readAllWhy)} title={readAllWhy || undefined} onClick={readAll}>↻ Read all Discussions</button>{readAllWhy && rows.length > 0 && !reading && <WriteBlocked reason={readAllWhy} />}{oldFormatSearch && <button type="button" className="ghost" disabled={!rows.length} title={rows.length ? 'Search the comments of the Discussions read (temporary: finds the reviews written in the old format)' : 'No Features in this PI.'} onClick={() => setSearching(true)}>Search Discussions…</button>}{/* PIR-30: ⚙ PI Review Setup, last (UI-STANDARDS §6), when the page is in the viewer's menu. */}<PiSetupGear /></>}>
    {!items.length && !(maySetUp && tab === 'setup') && <EmptyState title="No QMS-0025 data yet." detail="Fetch the Time Writing connection (↻ in the top bar) or load the synthetic sample; the PIs and Features come from that data." />}
    {notice && <Notice tone="warning">{notice}</Notice>}
    {/* PIR-223: Features (the page as it was), Summary and — for who may set it up (SET-80), also without data — Setup, as SectionTabs (UI-STANDARDS §7: sections of a page). */}
    {(items.length > 0 || maySetUp) && <SectionTabs page="pages:pireview-tabs" remember={false} label="PI Review sections" chosen={tab} onChoose={(key) => { setTab(key); saveTab(key) }} sections={[
      { key: 'features', label: 'Features', node: items.length > 0 && <>
      <TablePanel title="Features" info={`The Features whose Iteration Path is in the chosen PI (with the toggle also those with a User Story in the PI), without Removed Features and those under the absence Epic. The PIs come from the Time Writing connection’s iterations and the fetched data; the current PI (by the Sprint dates, UTC) is chosen first, and your last choice is remembered in this browser. ${cutoffNote(cutoff)} Click a Feature to read its Discussion; Review… posts the Feature’s review as a new comment in its Discussion, headed “Feature Review for ${pi ? piLabel(pi) : 'PI …'}”. The review columns show each Feature’s latest review for the chosen PI — the newest comment headed “Feature Review for” that PI (one headed for PI 26.4 counts for PI 26.4 only); without one the Feature is Not reviewed. ${reviewHeadingNote} The Review filter uses the Summary’s rule: only the Assigned To’s own review for the PI counts as Reviewed (a review by someone else, or a Feature nobody is assigned to, is Not reviewed); Not read — the Discussion is not read yet.`}>
        {rows.length > 0 && <WriteBlocked reason={postNote} />}
        {/* DSC-03, DSC-07, DSC-08: a store file that is not used, named with its reason; DSC-12: the first check under way. */}
        {reviewStore.problems.map((problem) => <Notice key={problem} tone="warning">{problem}</Notice>)}
        {reviewStore.progress?.firstTime && <p className="muted" role="status">{backfillText(reviewStore.progress)}</p>}
        <DataTable id="pireview:features" className="pir-table" columns={columns} rows={shown} rowKey={(row) => row.item.key} exportName={`PI Review ${pi ? piLabel(pi) : ''}`.trim()} toolbar={toolbar}
          status={<>{`${shown.length} of ${plural(rows.length, 'Feature')}`}{reviewStore.ready && rows.length > 0 && <span> · {storeStatusLine(rows.map((row) => row.item), reviewStore.record)}</span>}{ownReading > 0 && <span role="status"> · {ownReading === 1 ? 'Reading your Feature’s Discussion…' : `Reading your ${formatInteger(ownReading)} Features’ Discussions…`}</span>}</>} defaultSort={{ id: 'id' }}
          onRowOpen={(row, order) => setOpen({ key: row.item.key, order: order.map((entry) => entry.item.key) })} rowLabel={(row) => `Feature ${row.item.id}: open`}
          empty={<EmptyState title={!pi ? 'Choose a PI.' : rows.length ? 'No Feature matches the filters.' : `No Features in ${piLabel(pi)}.`} detail={!pi ? 'Pick the PI to review in the PI list.' : rows.length ? 'Change the filters, or Reset filters.' : 'Tick “Also Features with User Stories in this PI”, choose another PI, or fetch the data again.'} />} />
      </TablePanel>
      {pi && <SavedMeetings meeting={meeting} git={git} />}
      </> },
      { key: 'summary', label: 'Summary', node: items.length > 0 && <Suspense fallback={<p className="muted" role="status">Loading the summary…</p>}>
        <PiReviewSummary pi={pi} iterations={iterations.list} sees={sees} insightSources={{ iterations: iterations.list, state: store.state, profiles: azure.connectionProfiles, items: azure.items, ...(windchill ? { windchill } : {}), ...summarySite }} features={rows.map((row) => row.item)} setup={setup} picker={piPicker} storedOf={stored} reading={reading} problems={reviewStore.problems}
          readingNote={[reviewStore.progress?.firstTime ? backfillText(reviewStore.progress) : '', ownReading > 0 ? (ownReading === 1 ? 'Reading your Feature’s Discussion…' : `Reading your ${formatInteger(ownReading)} Features’ Discussions…`) : ''].filter(Boolean).join(' · ')} />
      </Suspense> },
      ...(maySetUp ? [{ key: 'setup', label: 'Setup', node: <Suspense fallback={<p className="muted" role="status">Loading the setup…</p>}><PiReviewSetup store={piForm} block={piFormBlock} by={by} items={items} template={git as DeckTemplateGit | undefined} at={askedPart} /></Suspense> }] : []),
    ]} />}
    {/* PIR-78 (temporary): Search Discussions… — the comments of the Discussions read. */}
    {searching && <DiscussionSearch items={rows.map((row) => row.item)} onClose={() => setSearching(false)} onOpen={(item) => { setSearching(false); setOpen({ key: item.key, order: shown.some((row) => row.item.key === item.key) ? shown.map((row) => row.item.key) : [item.key] }) }} />}
    {open && openRow && <FeatureDrawer key={openRow.item.key} row={openRow} setup={setup} pi={pi} position={{ at: open.order.indexOf(open.key), of: open.order.length }} onStep={step} onClose={() => setOpen(null)} config={config} pat={pat} blocked={readBlocked} postBlocked={reviewPostBlock(poster, openRow.item)} own={ownReview(openRow.item)} stored={stored(openRow.item)} onWrite={() => void writer.start(openRow.item)} onEdit={(comment) => writer.startEdit(openRow.item, comment)}
      oldFormat={oldFormatSearch ? <OldFormatComments item={openRow.item} why={(comment) => convertBlock(poster, openRow.item, comment, convertMe)} onConvert={(comment) => writer.startConvert(openRow.item, comment, options)} /> : null} />}
    {writer.writing && byKey.get(writer.writing.item.key) && <ReviewDialog key={`review:${writer.writing.item.key}`} writing={writer.writing} blocked={reviewPostBlock(poster, writer.writing.item)} onPost={writer.post} onPostNew={writer.postNew} onClose={writer.cancel} />}
  </Page>
}


// PIR-05: one Feature in a drawer (UI-STANDARDS §4a), read only: its details, then its Discussion, newest first, as
// plain text (mentions as @Name, images as [image]); read when the drawer opens unless read before, ↻ Read again.
// DSC-08: stored — the Feature's reviews in the PI review store, shown as its Latest review until the Discussion is read.
function FeatureDrawer({ row, position, onStep, onClose, config, pat, blocked, postBlocked, onWrite, setup, own, onEdit, pi, oldFormat, stored }: { stored?: WorkItemComment[]; setup: PiFormSetup; pi: string; row: Row; position: { at: number; of: number }; onStep: (by: number) => void; onClose: () => void; config: AzureConfig | null; pat: string; blocked: string; postBlocked: string; onWrite: () => void; own?: { comment: WorkItemComment }; onEdit: (comment: WorkItemComment) => void; oldFormat?: ReactNode }) {
  const { item, epic } = row
  const entry = discussionOf(item.key)
  const read = () => { if (!blocked && config) readInto(config, pat, item).catch(() => { /* shown from the entry */ }) }
  useEffect(() => { if (!discussionOf(item.key)) read() }, [item.key]) // eslint-disable-line react-hooks/exhaustive-deps
  return <Drawer eyebrow="PI REVIEW · FEATURE" title={`Feature #${item.id}`} className="pir-drawer" onClose={onClose}
    restoreFocus={() => document.querySelector<HTMLElement>(`tr[data-row-key="${CSS.escape(item.key)}"]`)}
    headerActions={position.of > 1 && <span className="button-row drawer-steps">
      <button type="button" className="ghost" aria-label="Previous Feature" disabled={position.at <= 0} onClick={() => onStep(-1)}>‹</button>
      <small className="muted">{position.at + 1} of {position.of}</small>
      <button type="button" className="ghost" aria-label="Next Feature" disabled={position.at < 0 || position.at >= position.of - 1} onClick={() => onStep(1)}>›</button>
    </span>}
    footer={<><WriteBlocked reason={postBlocked} /><div className="drawer-actions">{item.url && <a className="text-button" href={item.url} target="_blank" rel="noreferrer">Open in Azure DevOps →</a>}<ReviewAction item={item} own={own} why={postBlocked} primary onWrite={onWrite} onEdit={() => { if (own) onEdit(own.comment) }} /></div></>}>
    <p className="pir-title"><strong>{item.title}</strong></p>
    <dl className="od-row-facts">
      <div><dt>State</dt><dd>{item.state || '—'}</dd></div>
      <div><dt>Assigned to</dt><dd>{item.assignedTo || '—'}</dd></div>
    </dl>
    <dl className="od-row-values">
      <div><dt>Epic</dt><dd>{epic ? `#${epic.id} ${epic.title}` : '—'}</dd></div>
      <div><dt>Iteration</dt><dd>{item.iterationPath || '—'}</dd></div>
      <div><dt>Target date</dt><dd>{formatDate(item.targetDate)}</dd></div>
    </dl>
    {entry?.state === 'done' ? <LatestComment comments={entry.comments} setup={setup} pi={pi} /> : stored && <LatestComment comments={stored} setup={setup} pi={pi} />}
    {entry?.state === 'done' && oldFormat}
    <section aria-label="Discussion" className="pir-discussion">
      <div className="pir-discussion-head"><h3>Discussion{entry?.state === 'done' ? ` (${formatInteger(entry.comments.length)}${entry.capped ? '+' : ''})` : ''}</h3>
        <button type="button" className="ghost" disabled={Boolean(blocked) || entry?.state === 'loading'} title={blocked || undefined} onClick={read}>↻ Read again</button></div>
      {blocked && <WriteBlocked reason={blocked} />}
      {entry?.state === 'loading' && <p className="muted" role="status">Loading the Discussion…</p>}
      {entry?.state === 'error' && <Notice tone="error">The Discussion was not read: {entry.error} Use ↻ Read again.</Notice>}
      {entry?.state === 'done' && !entry.comments.length && <EmptyState title={entry.ignored ? `No comments since ${reviewStartLabel(entry.from ?? '')}.` : 'No comments in the Discussion.'} />}
      {entry?.state === 'done' && Boolean(entry.ignored) && <p className="muted">{entry.ignored === 1 ? '1 older comment' : `${formatInteger(entry.ignored ?? 0)} older comments`} (before {reviewStartLabel(entry.from ?? '')}, when PI Review starts) {entry.ignored === 1 ? 'is' : 'are'} ignored.</p>}
      {entry?.state === 'done' && entry.capped && <p className="muted">Showing the newest 1,000 comments; older ones are not read.</p>}
      {entry?.state === 'done' && entry.comments.length > 0 && <ol className="pir-comments">
        {entry.comments.map((comment) => <li key={comment.id}>
          <p className="pir-comment-head"><strong>{comment.author}</strong> <small className="muted">{formatDateTime(shownDateOf(comment))}{comment.updated ? ' (updated)' : ''}</small>{oldFormatSearch && isOldFormat(comment) && <OldFormatFlag comments={[comment]} />}</p>
          <p className="pir-comment-text">{comment.text || <span className="muted">(no text)</span>}</p>
        </li>)}
      </ol>}
      {entry?.state === 'done' && <small className="muted">Read {formatDateTime(entry.readAt)} as plain text: formatting is not kept, mentions show as @Name and images as [image].</small>}
    </section>
  </Drawer>
}

// PIR-10, PIR-49: the latest review's split in the drawer (the newest comment headed "Feature Review for <the chosen
// PI>"; without one, Not reviewed and why), above the Discussion: when and by whom, then Struggles, Learnings
// and Move to next PI (or that the comment has none of the headings; the whole comment is the first of the Discussion).
// PIR-11: without a heading, the texts suggested from keywords, in italics after "Suggested from keywords".
// PIR-20: then the fields added in the PI Review form setup.
function LatestComment({ comments, setup, pi }: { comments: WorkItemComment[]; setup: PiFormSetup; pi: string }) {
  const comment = latestReviewFor(comments, pi)
  if (!comment) return <section aria-label="Latest review" className="pir-latest">
    <h3>Latest review</h3>
    <p className="muted">Not reviewed for {piLabel(pi)}: no comment in the Discussion is headed “{reviewHeadingOf(piLabel(pi))}”. {reviewHeadingNote}</p>
  </section>
  const split = reviewSplit(comment.text, setup)
  const any = Boolean(split.struggles || split.learnings || split.move || split.review || split.remarks || Object.keys(split.extra ?? {}).length)
  const suggested = split.from === 'Keywords'
  return <section aria-label="Latest review" className="pir-latest">
    <h3>Latest review</h3>
    <p className="pir-comment-head"><strong>{comment.author}</strong> <small className="muted">{formatDateTime(shownDateOf(comment))}{comment.updated ? ' (updated)' : ''}</small></p>
    {suggested && <p className="muted pir-suggested-note" title={`${suggestedHint}: the review has no Struggles, Learnings or Move to next PI heading, so its sentences with their keywords are shown.`}>Suggested from keywords — the review has no field heading: check them against the whole comment in the Discussion below.</p>}
    {any ? <dl className={`od-row-values pir-split${suggested ? ' pir-suggested' : ''}`}>
      <div><dt>Struggles</dt><dd>{split.struggles || '—'}</dd></div>
      <div><dt>Learnings</dt><dd>{split.learnings || '—'}</dd></div>
      <div><dt>Move to Next PI</dt><dd>{moveLabel(split) || '—'}</dd></div>
      {split.from === 'Headings' && <div><dt>Review mode</dt><dd>{reviewModeLabel(split) || '—'}</dd></div>}
      {split.from === 'Headings' && <div><dt>Additional Remarks</dt><dd>{split.remarks || '—'}</dd></div>}
      {split.from === 'Headings' && customFields(setup).map((field) => <div key={field.id}><dt>{field.label}</dt><dd>{split.extra?.[field.id] || '—'}</dd></div>)}
    </dl> : <p className="muted">No Struggles, Learnings or Move to next PI heading or keyword in this review: see the whole comment in the Discussion below.</p>}
  </section>
}

// PIR-77 (temporary, LIM-235): the Feature's old-format comments in the drawer — each flagged, with its author and date,
// and Convert… for its author (anyone else sees the reason: only the author can convert their comment).
function OldFormatComments({ item, why, onConvert }: { item: AzureWorkItem; why: (comment: WorkItemComment) => string; onConvert: (comment: WorkItemComment) => void }) {
  const entry = discussionOf(item.key)
  const olds = entry?.state === 'done' ? oldFormatComments(entry.comments) : []
  if (!olds.length) return null
  return <section aria-label="Old-format comments" className="pir-latest pir-old-formats">
    <h3>Old-format comments</h3>
    <p className="muted">{oldFormatNote}</p>
    <ul className="plain-list">{olds.map((comment) => { const reason = why(comment); return <li key={comment.id}>
      <OldFormatFlag comments={[comment]} /> <strong>{comment.author}</strong> <small className="muted">{formatDateTime(shownDateOf(comment))}</small>{' '}
      <ConvertButton itemId={item.id} why={reason} onConvert={() => onConvert(comment)} />{reason && <small className="muted pir-convert-why">{reason}</small>}
    </li> })}</ul>
  </section>
}
