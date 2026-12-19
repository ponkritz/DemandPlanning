import { useState, type ReactNode } from 'react'
import { MultiSelect } from '../components/MultiSelect'
import { DataTable, type DataColumn } from '../components/DataTable'
import { EmptyState, Metric, Metrics, Modal, Notice, TablePanel } from '../components/ui'
import { BuiltinInsights, type InsightSources } from '../components/BuiltinInsights'
import type { Area } from '../access'
import { piReviewSummaryDataset } from '../builtinInsights'
import { discussionOf, piLabel, reviewHeadingNote, reviewHeadingOf } from '../piReview'
import { localDay, meetingDateOf } from '../piReviewReminder'
import { daysToMeeting, filterSummaryRows, meetingText, piReviewSummaryOf, summaryTotalsOf, unassignedLabel, type SummaryReview, type SummaryRow } from '../piReviewSummary'
import { formatDate, formatDateTime } from '../format'
import type { PiFormSetup } from '../piReviewSetup'
import type { StoredComment } from '../piReviewStore'
import type { AzureWorkItem } from '../domain'
import type { AzureIteration } from '../azureRead'
import { piSpanOf } from '../piSpan'

// PI Review → Summary (PIR-223…PIR-226): the review completion of the chosen PI — KPI tiles, one row per person (the
// Features' Assigned To) and the Insights charts over those rows (PGB-39's mechanism, PIR-225). Read only: the Features
// are the PI Review page's (PIR-03), each Feature's status the one shared rule (reviewStatusOf: the assignee's own review
// headed "Feature Review for <the PI>", from the Discussions read in this page load or the PI review store, DSC-08).
// Nothing is guessed: a Feature not read yet is counted as Not read and a share that depends on it is "—".
const plural = (count: number, word: string, many = `${word}s`) => `${count.toLocaleString()} ${count === 1 ? word : many}`
const percentCell = (value: number | null) => value == null ? '—' : String(value)
// PIR-250: the Review filter of the Summary (a person with every Feature reviewed, or with one Pending or Not read).
const reviewOptions: [SummaryReview, string][] = [['reviewed', 'Reviewed'], ['notReviewed', 'Not reviewed']]

export interface PiReviewSummaryProps {
  // PIS-01: what the Insights' other four sources are worked out from (the viewer's areas; the iterations for the PI's months; the loaded release data).
  sees?: (area: Area) => boolean; insightSources?: InsightSources
  pi: string; features: AzureWorkItem[]; setup: PiFormSetup; picker: ReactNode
  storedOf: (item: AzureWorkItem) => StoredComment[] | undefined
  // The page's read state (PIR-06, PIR-35, DSC-12): a read under way, the store's first check, its problems.
  reading: boolean; readingNote: string; problems: string[]
  // PIS-19: the iterations read, for the PI's start and finish dates (the Features closed in the PI).
  iterations?: AzureIteration[] | null
}

export function PiReviewSummary({ sees, insightSources, pi, features, setup, picker, storedOf, reading, readingNote, problems, iterations }: PiReviewSummaryProps) {
  // PIS-19: the PI's dates (the iteration's own start and finish, else its Sprints'), as the meeting's figures (piSpanOf).
  const { span, why: spanWhy } = pi ? piSpanOf(iterations, pi) : { span: undefined, why: '' }
  const { rows, totals } = piReviewSummaryOf({ features, pi, setup, entryOf: (item) => discussionOf(item.key), storedOf, ...(span ? { span } : {}) })
  // PIS-19: the person whose Features closed in the PI are listed in the pop-up.
  const [closedOf, setClosedOf] = useState<SummaryRow | null>(null)
  // PIR-250: the Person and Review filters (not remembered); the table, its Total row, status, Export, the first three
  // tiles and the Insights follow the rows shown. Days to the meeting and the not-read warning stay for the whole PI.
  const [people, setPeople] = useState<string[]>([])
  const [review, setReview] = useState<SummaryReview[]>([])
  const filtered = people.length > 0 || review.length > 0
  const shownRows = filtered ? filterSummaryRows(rows, { people, review }) : rows
  const shown = filtered ? summaryTotalsOf(shownRows) : totals
  const shownPi = pi ? piLabel(pi) : ''
  // PIR-224: the PI Review meeting date of the PI (PIR-218), in days from today (the viewer's calendar day).
  const meeting = pi ? meetingDateOf(setup, pi) : undefined
  // Today as the viewer's calendar day, taken when the tab opens.
  const [today] = useState(() => localDay(new Date()))
  const days = daysToMeeting(today, meeting)
  const notReadHint = shown.notRead ? `${plural(shown.notRead, 'Feature')} not read yet` : undefined
  const columns: DataColumn<SummaryRow>[] = [
    { id: 'person', label: 'Person', value: (row) => row.person, render: (row) => row.key ? row.person : <span className="muted">{unassignedLabel}</span>, hint: `The Features’ Assigned To, by display name (letter case ignored). ${unassignedLabel}: the Features nobody is assigned to — their review is no one’s own, so they stay Pending.` },
    { id: 'features', label: 'Features', align: 'right', firstSortDesc: true, value: (row) => row.features, hint: 'The person’s own Features in the chosen PI — those the Features tab lists (with its “Also Features with User Stories in this PI” toggle), whatever its filters.' },
    { id: 'reviewed', label: 'Reviewed', align: 'right', firstSortDesc: true, value: (row) => row.reviewed, hint: `Features whose Assigned To wrote a review headed “${reviewHeadingOf(shownPi || 'PI …')}” — the rule of My PI Review and the PI review reminder. ${reviewHeadingNote}` },
    { id: 'pending', label: 'Pending', align: 'right', firstSortDesc: true, value: (row) => row.pending, hint: 'Features without the person’s review for the chosen PI (none yet, or only a review for another PI) — the count of the PI review reminder.' },
    { id: 'not-read', label: 'Not read', align: 'right', firstSortDesc: true, value: (row) => row.notRead, render: (row) => row.notRead ? row.notRead.toLocaleString() : <span className="muted">0</span>, hint: 'Features whose Discussion is not read yet (and not in the PI review store), being read, or could not be read: their status is not known. ↻ Read all Discussions reads them.' },
    { id: 'percent', label: 'Complete (%)', align: 'right', firstSortDesc: true, value: (row) => row.percent, render: (row) => percentCell(row.percent), title: (row) => row.percent == null && row.notRead ? `${plural(row.notRead, 'Feature')} not read yet: not worked out.` : undefined, hint: 'Reviewed ÷ Features, in whole per cent; “—” while a Feature is Not read.' },
    { id: 'moves', label: 'Moves to next PI (Yes)', align: 'right', firstSortDesc: true, value: (row) => row.moves, hint: 'Reviewed Features whose review answers Move to next PI with Yes (not Partly or No) — those PIR-220 offers to move after the meeting.' },
    { id: 'last-review', label: 'Last review', firstSortDesc: true, value: (row) => row.lastReview, render: (row) => row.lastReview ? formatDateTime(row.lastReview) : <span className="muted">—</span>, hint: 'When the person’s newest counted review was written or last updated, in your time zone.' },
    // PIS-19: the person's Features closed in the PI; the count opens the list of those Features.
    { id: 'closed', label: 'Features closed in the PI', align: 'right', firstSortDesc: true, value: (row) => row.closed, exportValue: (row) => row.closed ?? '',
      render: (row) => row.closed == null ? <span className="muted" title={spanWhy}>—</span> : row.closed ? <button type="button" className="text-button" aria-label={`List the ${plural(row.closed, 'Feature')} ${row.person} closed in ${shownPi}`} onClick={() => setClosedOf(row)}>{row.closed.toLocaleString()}</button> : <span className="muted">0</span>,
      hint: `The person’s Features (work item type Feature, from those the Features tab lists) whose Closed Date falls on a day from the PI’s start to its finish (${span ? `${formatDate(span.start)} – ${formatDate(span.end)}` : 'not known'}, UTC days), counted for the Feature’s Assigned To — its owner, not who closed it (Closed By). A Feature without a Closed Date is not counted; “—” while the PI’s dates are not known. Click a count to list the Features.` },
  ]
  const moves = shownRows.reduce((sum, row) => sum + row.moves, 0)
  const closed = span ? shownRows.reduce((sum, row) => sum + (row.closed ?? 0), 0) : null
  const totalsRow = { label: filtered ? 'Total of the people shown' : 'Total', values: { features: shown.features.toLocaleString(), reviewed: shown.reviewed.toLocaleString(), pending: shown.pending.toLocaleString(), 'not-read': shown.notRead.toLocaleString(), percent: percentCell(shown.percent), moves: moves.toLocaleString(), closed: percentCell(closed) },
    exportValues: { features: shown.features, reviewed: shown.reviewed, pending: shown.pending, 'not-read': shown.notRead, percent: shown.percent, moves, closed } }
  const personOptions = rows.map((row): [string, string] => [row.key, row.person])
  const toolbar = <div className="button-row pir-filters" role="group" aria-label="Summary filters">{picker}
    <MultiSelect label="Person" options={personOptions} value={people} onChange={setPeople} />
    <MultiSelect label="Review" options={reviewOptions} value={review} onChange={(value) => setReview(value as SummaryReview[])} />
    <button type="button" className="ghost" disabled={!filtered} onClick={() => { setPeople([]); setReview([]) }}>Reset filters</button>
  </div>
  return <>
    {pi && features.length > 0 && <Metrics>
      <Metric label="Review completion (%)" value={percentCell(shown.percent)} hint={notReadHint ?? `${plural(shown.features, 'Feature')} ${filtered ? 'of the people shown' : `of ${shownPi}`}`} />
      <Metric label="Features reviewed" value={`${shown.reviewed.toLocaleString()} of ${shown.features.toLocaleString()}`} hint={notReadHint ?? `${plural(shown.pending, 'Feature')} pending`} />
      <Metric label="People with pending reviews" value={shown.peoplePending.toLocaleString()} hint={`of ${plural(shown.people, 'person', 'people')}${shown.notRead ? ' · some not read yet' : ''}`} />
      <Metric label="Days to the PI Review meeting" value={meetingText(days)} hint={meeting ? formatDate(meeting) : 'Admin → PI Review setup → Review start'} />
    </Metrics>}
    <TablePanel title="Review completion by person" info={`One row per person for ${shownPi || 'the chosen PI'}: their own Features (Assigned To) and how many have their review for the PI — Reviewed, Pending (none yet, or only a review for another PI) and Not read (the Discussion is not read yet, nor in the PI review store). The same rule as My PI Review and the PI review reminder: a review counts when the Feature’s Assigned To wrote it headed “${reviewHeadingOf(shownPi || 'PI …')}”. ${reviewHeadingNote} The reviews come from the Discussions read in this page load and the PI review store in Git; ↻ Read all Discussions reads the others. Nothing is saved.`}>
      {problems.map((problem) => <Notice key={problem} tone="warning">{problem}</Notice>)}
      {readingNote && <p className="muted" role="status">{readingNote}</p>}
      {pi && totals.notRead > 0 && !reading && <Notice tone="warning">{plural(totals.notRead, 'Feature')} of {shownPi} {totals.notRead === 1 ? 'is' : 'are'} not read yet: {totals.notRead === 1 ? 'its' : 'their'} review status is not known, so the shares are not worked out. Use ↻ Read all Discussions.</Notice>}
      {reading && <p className="muted" role="status">Reading the Discussions — see Background jobs.</p>}
      <DataTable id="pireview:summary" columns={columns} rows={pi ? shownRows : []} rowKey={(row) => row.key || '@unassigned'} exportName={`PI Review summary ${shownPi}`.trim()} toolbar={toolbar} defaultSort={{ id: 'person' }}
        status={`${shownRows.length} of ${plural(rows.length, 'person', 'people')} · ${plural(shown.features, 'Feature')}`} totals={shownRows.length ? totalsRow : undefined}
        empty={pi && rows.length ? <EmptyState title="No person matches the filters." detail="Change the filters, or Reset filters." /> : <EmptyState title={!pi ? 'Choose a PI.' : `No Features in ${shownPi}.`} detail={!pi ? 'Pick the PI in the PI list.' : 'Choose another PI, or fetch the data again.'} />} />
    </TablePanel>
    {closedOf && <Modal eyebrow="PI REVIEW · SUMMARY" title={`Features ${closedOf.person} closed in ${shownPi}`} onClose={() => setClosedOf(null)} wide form={false}>
      <DataTable id="pireview:summary-closed" groupFilter={false} rows={closedOf.closedItems} rowKey={(item) => item.key} exportName={`Features closed ${closedOf.person} ${shownPi}`} defaultSort={{ id: 'closed', desc: true }} status={plural(closedOf.closedItems.length, 'Feature')}
        columns={[
          { id: 'id', label: 'ID', align: 'right', value: (item) => item.id, render: (item) => <a href={item.url} target="_blank" rel="noreferrer">{item.id}</a> },
          { id: 'title', label: 'Title', value: (item) => item.title },
          { id: 'closed', label: 'Closed Date', firstSortDesc: true, value: (item) => item.closedDate ?? '', render: (item) => formatDate(item.closedDate ?? '') },
        ]} empty={<EmptyState title="No Features closed in the PI." />} />
      <div className="modal-actions"><button type="button" className="ghost" onClick={() => setClosedOf(null)}>Close</button></div>
    </Modal>}
    {pi && <BuiltinInsights page="pireviewsummary" dataset={piReviewSummaryDataset(shownRows, shownPi)} sources={sees && insightSources ? { sees, ...insightSources, pi } : undefined} />}
  </>
}
