import type { ReactNode } from 'react'
import type { DataColumn } from '../components/DataTable'
import { shownDateOf, type WorkItemComment } from '../azureDevOps'
import { formatDate, formatDateTime, formatInteger } from '../format'
import { discussionOf, moveLabel, oneLine, piLabel, reviewHeadingNote, reviewHeadingOf, reviewModeLabel, type ReviewSplit, type SplitFrom } from '../piReview'
import { customFields, type PiFormSetup } from '../piReviewSetup'
import { oldFormatComments, oldFormatNote, oldFormatSearch } from '../piReviewOldFormat'
import { OldFormatFlag } from './OldFormatParts'
import type { AzureWorkItem } from '../domain'

// PIR-04…PIR-20, PIR-408: the columns of the PI Review Features table — one list for PI Review and My PI Review, so both
// offer the same columns (ids, labels, order, cells). The order and the defaults per page: src/piReviewColumnSet.ts.
// latestOf — the review the columns show (PI Review: the Feature's latest review for the chosen PI, whoever wrote it; My PI
// Review: the shown person's own review, as its review column); undefined: the Discussion is not read yet.
export type Row = { item: AzureWorkItem; epic?: AzureWorkItem }
export type Split = ReviewSplit & { from: SplitFrom }
export type Latest = { comment?: WorkItemComment; split: Split }
export const oldsOf = (item: AzureWorkItem) => { const entry = discussionOf(item.key); return entry?.state === 'done' ? oldFormatComments(entry.comments) : undefined }
// PIR-11: a text suggested from keywords (the review has no field heading) — marked "(suggested)", in italics, with the tooltip.
export const suggestedHint = 'Suggested from keywords, not headings'
export const suggestedTitle = (text: string) => `${suggestedHint}:\n${text}`
const keywordNote = 'Suggested texts are a guess: check them against the whole Comment.'
const suggestedCell = (text: string) => <span className="pir-clip pir-suggested"><span className="pir-suggested-mark">(suggested)</span> {oneLine(text)}</span>
// Where a Discussion is read on each page (the hints and the tooltip of a cell not read yet).
export const piReviewReadWhere = 'open the Feature, or ↻ Read all Discussions'
export const myPiReviewReadWhere = 'it is read when the page opens (Retry in the review column)'
export interface ReviewColumnsInput {
  pi: string
  setup: PiFormSetup
  latestOf: (item: AzureWorkItem) => Latest | undefined
  // DSC-08: a Feature whose review is from the store, changed in Azure DevOps since its check ('' when none).
  storeHint: (item: AzureWorkItem) => string
  // PIR-69: the Product Owner of an Epic, by name — the column only when Product Owners are set up.
  ownerOf?: (epicId: number | undefined) => string
  readWhere: string
  // Whether the page has the filters Move to next PI, Review mode and Old format (the hints name them).
  filters: boolean
  // PIR-408: My PI Review's own review columns ("My review" and its date) in place of Date and Time of Comment.
  reviewColumns?: DataColumn<Row>[]
  // The page's Actions column, last.
  actions: DataColumn<Row>
  // DSC-03: the note after a review stored cut at 20,000 characters (cutNote of the store, passed so the store stays loaded on demand, DSC-14).
  cutNote: string
  // PIR-408: the columns hidden until ticked in Column options (none: as each column says).
  hidden?: (id: string) => boolean
}
export function reviewColumns({ cutNote, pi, setup, latestOf, storeHint, ownerOf, readWhere, filters, reviewColumns: own, actions, hidden }: ReviewColumnsInput): DataColumn<Row>[] {
  const unreadHint = `The Discussion is not read yet: ${readWhere}.`
  const filterNote = (name: string) => filters ? ` Filter it with ${name}.` : ''
  const text = (id: string, label: string, hint: string, pick: (latest: Latest) => string | undefined) => textColumnOf(id, label, hint, pick, latestOf, readWhere)
  const commentsCell = (item: AzureWorkItem) => { const entry = discussionOf(item.key); return entry?.state === 'done' ? entry.comments.length : item.commentCount ?? null }
  const columns: DataColumn<Row>[] = [
    { id: 'id', label: 'Feature ID', value: ({ item }) => item.id, align: 'right', render: ({ item }) => item.url ? <a href={item.url} target="_blank" rel="noreferrer" title={`Open Feature #${item.id} in Azure DevOps`}>{item.id}</a> : item.id },
    { id: 'title', label: 'Title', value: ({ item }) => item.title },
    { id: 'epic', label: 'Epic', value: ({ epic }) => epic?.title ?? '' },
    // PIR-296: the Epic's ID beside its name (a link to the Epic in Azure DevOps).
    { id: 'epic-id', label: 'Epic ID', align: 'right', groupable: false, emptyLast: true, value: ({ epic }) => epic?.id ?? '', render: ({ epic }) => epic ? epic.url ? <a href={epic.url} target="_blank" rel="noreferrer" title={`Open Epic #${epic.id} in Azure DevOps`}>{epic.id}</a> : epic.id : '' },
    // PIR-69: the Product Owner of the Feature's Epic (Setup per Epic), by name.
    ...(ownerOf ? [{ id: 'product-owner', label: 'Product Owner', value: ({ epic }: Row) => ownerOf(epic?.id) }] : []),
    { id: 'state', label: 'State', value: ({ item }) => item.state },
    { id: 'assigned', label: 'Assigned to', value: ({ item }) => item.assignedTo },
    { id: 'target', label: 'Target date', value: ({ item }) => item.targetDate?.slice(0, 10) ?? '', render: ({ item }) => formatDate(item.targetDate), firstSortDesc: true },
    { id: 'iteration', label: 'Iteration', value: ({ item }) => item.iterationPath.split('\\').slice(1).join(' › ') || item.iterationPath },
    { id: 'comments', label: 'Comments', align: 'right', hint: `The number of comments in the Feature’s Discussion, once read (${readWhere}) — until then, in grey, the count of the last fetch (DSC-08). Read from Azure DevOps and kept for this page load only.`, firstSortDesc: true,
      value: ({ item }) => commentsCell(item), render: ({ item }) => { const entry = discussionOf(item.key); return entry?.state === 'done' ? `${formatInteger(entry.comments.length)}${entry.capped ? '+' : ''}` : entry?.state === 'loading' ? <span className="muted">…</span> : entry?.state === 'error' ? <span className="negative" title={entry.error}>Not read</span> : item.commentCount != null ? <span className="muted" title="The comment count of the last fetch: the Discussion is not read yet.">{formatInteger(item.commentCount)}</span> : <span className="muted">—</span> } },
    // PIR-09, PIR-49: the latest review for the chosen PI and its split; "—" with the hint until the Discussion is read,
    // "Not reviewed" when it has no comment headed "Feature Review for <the chosen PI>".
    ...(own ?? [
      { id: 'latest-date', label: 'Date and Time of Comment', firstSortDesc: true, hint: `When the Feature’s latest review for the chosen PI was written (the newest comment headed “Feature Review for ${pi ? piLabel(pi) : 'PI …'}”, whoever wrote it), in your time zone; Not reviewed when there is none. ${reviewHeadingNote} Filled once the Discussion is read: ${readWhere}.`,
        value: ({ item }) => { const comment = latestOf(item)?.comment; return comment ? shownDateOf(comment) : '' }, title: ({ item }) => { const latest = latestOf(item), hint = latest ? storeHint(item) : ''; return !latest ? unreadHint : `${latest.comment ? `By ${latest.comment.author}` : `Not reviewed: no comment headed “${reviewHeadingOf(piLabel(pi))}”. ${reviewHeadingNote}`}${hint ? `\n${hint}` : ''}` },
        render: ({ item }) => { const latest = latestOf(item), hint = latest ? storeHint(item) : ''; const shown = latest?.comment ? formatDateTime(shownDateOf(latest.comment)) : latest ? <span className="muted">Not reviewed</span> : <span className="muted">—</span>; return hint ? <span className="pir-store-hint">{shown} <small className="muted">{hint.startsWith('Not checked') ? '(not checked yet)' : '(changed since the check)'}</small></span> : shown } },
    ]),
    text('latest-comment', 'Comment', 'The whole latest review for the chosen PI, as plain text; the full text is in the tooltip and in the Feature’s drawer. A review stored cut at 20,000 characters says so (DSC-03).', (latest) => latest.comment ? `${latest.comment.text}${(latest.comment as WorkItemComment & { cut?: boolean }).cut ? ` ${cutNote}` : ''}` : undefined),
    text('struggles', 'Struggles', `The text after the heading “Struggles:” (or Challenges, Issues, Problems, Blockers, Impediments, Risks, Pain points, What went wrong, What didn’t go well) in the latest review. Without any heading in the comment, the sentences with words such as blocked, delayed, issue or risk, marked “(suggested)”. ${keywordNote}`, (latest) => latest.split.struggles),
    text('learnings', 'Learnings', `The text after the heading “Learnings:” (or Lessons, Lessons learnt, Takeaways, What went well, Improvements, Next time) in the latest review. Without any heading in the comment, the sentences with words such as learned, lesson, next time or went well, marked “(suggested)”. ${keywordNote}`, (latest) => latest.split.learnings),
    { id: 'move', label: 'Move to Next PI', hint: `The text after the heading “Move to next PI:” (or Next PI, Spill over, Carry over, Moving to next PI, Continue in next PI) in the latest review; when it starts with Yes, No or Partly (or Y / N) that value comes first, e.g. “Yes — waiting for vendor”. Without any heading in the comment, the sentences with carry over, next PI, spill over or move to, marked “(suggested)”.${filterNote('Move to next PI')} ${keywordNote} Filled once the Discussion is read: ${readWhere}.`,
      value: ({ item }) => { const latest = latestOf(item); return latest ? moveLabel(latest.split) : '' },
      title: ({ item }) => { const latest = latestOf(item); if (!latest) return unreadHint; const label = moveLabel(latest.split); return label && latest.split.from === 'Keywords' ? suggestedTitle(label) : label || undefined },
      render: ({ item }) => { const latest = latestOf(item); if (!latest) return <span className="muted">—</span>; const label = moveLabel(latest.split); return !label ? '' : latest.split.from === 'Keywords' ? suggestedCell(label) : <span className="pir-clip">{oneLine(label)}</span> } },
    // PIR-15: the Review meeting advice and the Additional Remarks of the latest comment.
    { id: 'review-mode', label: 'Review mode', hint: `The answer after the heading “Advise to discuss the Feature during the Review meeting:” (or Review meeting, Discuss in meeting, Review mode) in the latest review: Review Offline, Discuss Learnings in Review Meeting, Discuss Struggles in Review Meeting or Discuss during Meeting (also from offline / no — an earlier “Offline Review” — and discuss / meeting / yes), otherwise the text as written.${filterNote('Review mode')} Filled once the Discussion is read: ${readWhere}.`,
      value: ({ item }) => { const latest = latestOf(item); return latest ? reviewModeLabel(latest.split) : '' },
      title: ({ item }) => { const latest = latestOf(item); return !latest ? unreadHint : reviewModeLabel(latest.split) || undefined },
      render: ({ item }) => { const latest = latestOf(item); return !latest ? <span className="muted">—</span> : <span className="pir-clip">{oneLine(reviewModeLabel(latest.split))}</span> } },
    text('remarks', 'Additional Remarks', 'The text after the heading “Additional Remarks:” (or Remarks, Additional comments) in the latest review.', (latest) => latest.split.remarks),
    // PIR-28, PIR-49: the reviewed PI the latest review's heading names ("Feature Review for PI 26.4"), also in the export.
    // PIR-77 (temporary): the Feature’s old-format comments and who wrote them — leads see who still has to convert (not
    // exported: the export keeps its columns while the mechanism is temporary).
    ...(oldFormatSearch ? [{ id: 'old-format', label: 'Old format', export: false, hint: `${oldFormatNote} The authors are named.${filterNote('Old format')}`,
      value: ({ item }: Row) => { const olds = oldsOf(item); return olds?.length ? `Old format — ${[...new Set(olds.map((comment) => comment.author))].join(', ')}` : '' },
      render: ({ item }: Row) => { const olds = oldsOf(item); return !olds ? <span className="muted">—</span> : <OldFormatFlag comments={olds} withAuthor /> } } satisfies DataColumn<Row>] : []),
    text('reviewed-pi', 'Reviewed PI', 'The PI the latest review is headed for (“Feature Review for PI 26.4”) — the chosen PI; empty when the Feature is Not reviewed.', (latest) => latest.split.reviewedPi),
    // PIR-20: a column for each field added in the PI Review form setup, by its label.
    ...customFields(setup).map((field) => text(`field-${field.id}`, field.label, `The text after the heading “${field.heading}:” in the latest review (a field added in the PI Review form setup, Admin → PI Review setup → Review form).`, (latest) => latest.split.extra?.[field.id])),
    { id: 'split-from', label: 'Split from', defaultHidden: true, export: 'always', hint: 'How Struggles, Learnings and Move to Next PI were filled from the latest review: Headings, Keywords (suggested: the comment has no heading) or None. Exported even while hidden.',
      value: ({ item }) => latestOf(item)?.split.from ?? '', title: ({ item }) => latestOf(item) ? undefined : unreadHint,
      render: ({ item }) => latestOf(item)?.split.from ?? <span className="muted">—</span> },
  ]
  return [...columns.map((column) => hidden ? { ...column, defaultHidden: hidden(column.id) } : column), actions]
}

// PIR-09: a text column of the latest review — one line in the cell (line breaks as " · ", cut with …), the whole
// text in the tooltip and in the export (line breaks kept); "—" with the hint until the Discussion is read. PIR-11: a
// split text suggested from keywords is marked in the cell and the tooltip (the export has Split from).
function textColumnOf(id: string, label: string, hint: string, pick: (latest: Latest) => string | undefined, latestOf: (item: AzureWorkItem) => Latest | undefined, readWhere: string): DataColumn<Row> {
  const unreadHint = `The Discussion is not read yet: ${readWhere}.`
  const of = (row: Row) => { const latest = latestOf(row.item); return latest ? pick(latest) ?? '' : '' }
  // PIR-49: the Reviewed PI comes from the review heading, never suggested.
  const suggested = (row: Row) => id !== 'latest-comment' && id !== 'reviewed-pi' && latestOf(row.item)?.split.from === 'Keywords'
  return { id, label, hint: `${hint} Filled once the Discussion is read: ${readWhere}.`, value: of,
    title: (row) => !latestOf(row.item) ? unreadHint : !of(row) ? undefined : suggested(row) ? suggestedTitle(of(row)) : of(row),
    render: (row): ReactNode => !latestOf(row.item) ? <span className="muted">—</span> : of(row) && suggested(row) ? suggestedCell(of(row)) : <span className="pir-clip">{oneLine(of(row))}</span> }
}
