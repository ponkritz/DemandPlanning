import { useState, type ReactNode } from 'react'
import { DataTable, type DataColumn } from '../components/DataTable'
import { EmptyState, Metric, Metrics, Notice, TablePanel } from '../components/ui'
import { BuiltinInsights } from '../components/BuiltinInsights'
import { piReviewSummaryDataset } from '../builtinInsights'
import { discussionOf, piLabel, reviewHeadingNote, reviewHeadingOf } from '../piReview'
import { localDay, meetingDateOf } from '../piReviewReminder'
import { daysToMeeting, meetingText, piReviewSummaryOf, unassignedLabel, type SummaryRow } from '../piReviewSummary'
import { formatDate, formatDateTime } from '../format'
import type { PiFormSetup } from '../piReviewSetup'
import type { StoredComment } from '../piReviewStore'
import type { AzureWorkItem } from '../domain'

// PI Review → Summary (PIR-223…PIR-226): the review completion of the chosen PI — KPI tiles, one row per person (the
// Features' Assigned To) and the Insights charts over those rows (PGB-39's mechanism, PIR-225). Read only: the Features
// are the PI Review page's (PIR-03), each Feature's status the one shared rule (reviewStatusOf: the assignee's own review
// headed "Feature Review for <the PI>", from the Discussions read in this page load or the PI review store, DSC-08).
// Nothing is guessed: a Feature not read yet is counted as Not read and a share that depends on it is "—".
const plural = (count: number, word: string, many = `${word}s`) => `${count.toLocaleString()} ${count === 1 ? word : many}`
const percentCell = (value: number | null) => value == null ? '—' : String(value)

export interface PiReviewSummaryProps {
  pi: string; features: AzureWorkItem[]; setup: PiFormSetup; picker: ReactNode
  storedOf: (item: AzureWorkItem) => StoredComment[] | undefined
  // The page's read state (PIR-06, PIR-35, DSC-12): a read under way, the store's first check, its problems.
  reading: boolean; readingNote: string; problems: string[]
}

export function PiReviewSummary({ pi, features, setup, picker, storedOf, reading, readingNote, problems }: PiReviewSummaryProps) {
  const { rows, totals } = piReviewSummaryOf({ features, pi, setup, entryOf: (item) => discussionOf(item.key), storedOf })
  const shownPi = pi ? piLabel(pi) : ''
  // PIR-224: the PI Review meeting date of the PI (PIR-218), in days from today (the viewer's calendar day).
  const meeting = pi ? meetingDateOf(setup, pi) : undefined
  // Today as the viewer's calendar day, taken when the tab opens.
  const [today] = useState(() => localDay(new Date()))
  const days = daysToMeeting(today, meeting)
  const notReadHint = totals.notRead ? `${plural(totals.notRead, 'Feature')} not read yet` : undefined
  const columns: DataColumn<SummaryRow>[] = [
    { id: 'person', label: 'Person', value: (row) => row.person, render: (row) => row.key ? row.person : <span className="muted">{unassignedLabel}</span>, hint: `The Features’ Assigned To, by display name (letter case ignored). ${unassignedLabel}: the Features nobody is assigned to — their review is no one’s own, so they stay Pending.` },
    { id: 'features', label: 'Features', align: 'right', firstSortDesc: true, value: (row) => row.features, hint: 'The person’s own Features in the chosen PI — those the Features tab lists (with its “Also Features with User Stories in this PI” toggle), whatever its filters.' },
    { id: 'reviewed', label: 'Reviewed', align: 'right', firstSortDesc: true, value: (row) => row.reviewed, hint: `Features whose Assigned To wrote a review headed “${reviewHeadingOf(shownPi || 'PI …')}” — the rule of My PI Review and the PI review reminder. ${reviewHeadingNote}` },
    { id: 'pending', label: 'Pending', align: 'right', firstSortDesc: true, value: (row) => row.pending, hint: 'Features without the person’s review for the chosen PI (none yet, or only a review for another PI) — the count of the PI review reminder.' },
    { id: 'not-read', label: 'Not read', align: 'right', firstSortDesc: true, value: (row) => row.notRead, render: (row) => row.notRead ? row.notRead.toLocaleString() : <span className="muted">0</span>, hint: 'Features whose Discussion is not read yet (and not in the PI review store), being read, or could not be read: their status is not known. ↻ Read all Discussions reads them.' },
    { id: 'percent', label: 'Complete (%)', align: 'right', firstSortDesc: true, value: (row) => row.percent, render: (row) => percentCell(row.percent), title: (row) => row.percent == null && row.notRead ? `${plural(row.notRead, 'Feature')} not read yet: not worked out.` : undefined, hint: 'Reviewed ÷ Features, in whole per cent; “—” while a Feature is Not read.' },
    { id: 'moves', label: 'Moves to next PI (Yes)', align: 'right', firstSortDesc: true, value: (row) => row.moves, hint: 'Reviewed Features whose review answers Move to next PI with Yes (not Partly or No) — those PIR-220 offers to move after the meeting.' },
    { id: 'last-review', label: 'Last review', firstSortDesc: true, value: (row) => row.lastReview, render: (row) => row.lastReview ? formatDateTime(row.lastReview) : <span className="muted">—</span>, hint: 'When the person’s newest counted review was written or last updated, in your time zone.' },
  ]
  const moves = rows.reduce((sum, row) => sum + row.moves, 0)
  const totalsRow = { label: 'Total', values: { features: totals.features.toLocaleString(), reviewed: totals.reviewed.toLocaleString(), pending: totals.pending.toLocaleString(), 'not-read': totals.notRead.toLocaleString(), percent: percentCell(totals.percent), moves: moves.toLocaleString() },
    exportValues: { features: totals.features, reviewed: totals.reviewed, pending: totals.pending, 'not-read': totals.notRead, percent: totals.percent, moves } }
  const toolbar = <div className="button-row" role="group" aria-label="Summary filters">{picker}</div>
  return <>
    {pi && features.length > 0 && <Metrics>
      <Metric label="Review completion (%)" value={percentCell(totals.percent)} hint={notReadHint ?? `${plural(totals.features, 'Feature')} of ${shownPi}`} />
      <Metric label="Features reviewed" value={`${totals.reviewed.toLocaleString()} of ${totals.features.toLocaleString()}`} hint={notReadHint ?? `${plural(totals.pending, 'Feature')} pending`} />
      <Metric label="People with pending reviews" value={totals.peoplePending.toLocaleString()} hint={`of ${plural(totals.people, 'person', 'people')}${totals.notRead ? ' · some not read yet' : ''}`} />
      <Metric label="Days to the PI Review meeting" value={meetingText(days)} hint={meeting ? formatDate(meeting) : 'Admin → PI Review setup → Review start'} />
    </Metrics>}
    <TablePanel title="Review completion by person" info={`One row per person for ${shownPi || 'the chosen PI'}: their own Features (Assigned To) and how many have their review for the PI — Reviewed, Pending (none yet, or only a review for another PI) and Not read (the Discussion is not read yet, nor in the PI review store). The same rule as My PI Review and the PI review reminder: a review counts when the Feature’s Assigned To wrote it headed “${reviewHeadingOf(shownPi || 'PI …')}”. ${reviewHeadingNote} The reviews come from the Discussions read in this page load and the PI review store in Git; ↻ Read all Discussions reads the others. Nothing is saved.`}>
      {problems.map((problem) => <Notice key={problem} tone="warning">{problem}</Notice>)}
      {readingNote && <p className="muted" role="status">{readingNote}</p>}
      {pi && totals.notRead > 0 && !reading && <Notice tone="warning">{plural(totals.notRead, 'Feature')} of {shownPi} {totals.notRead === 1 ? 'is' : 'are'} not read yet: {totals.notRead === 1 ? 'its' : 'their'} review status is not known, so the shares are not worked out. Use ↻ Read all Discussions.</Notice>}
      {reading && <p className="muted" role="status">Reading the Discussions — see Background jobs.</p>}
      <DataTable id="pireview:summary" columns={columns} rows={pi ? rows : []} rowKey={(row) => row.key || '@unassigned'} exportName={`PI Review summary ${shownPi}`.trim()} toolbar={toolbar} defaultSort={{ id: 'person' }}
        status={`${rows.length} of ${plural(rows.length, 'person', 'people')} · ${plural(totals.features, 'Feature')}`} totals={rows.length ? totalsRow : undefined}
        empty={<EmptyState title={!pi ? 'Choose a PI.' : `No Features in ${shownPi}.`} detail={!pi ? 'Pick the PI in the PI list.' : 'Choose another PI, or fetch the data again.'} />} />
    </TablePanel>
    {pi && <BuiltinInsights page="pireviewsummary" dataset={piReviewSummaryDataset(rows, shownPi)} />}
  </>
}
