import { readOwnView, writeOwnView, type TableView } from './tableViews.ts'

// PIR-408: the columns of the Features table of My PI Review — every column of PI Review's Features table (the same
// ids, labels, order and cells: src/pages/piReviewColumns.tsx builds both), with My PI Review's own review columns
// ("My review" / "Their review" and its date) in place of PI Review's Date and Time of Comment. The columns My PI Review
// showed before stay the ones shown by default; the others are offered in Column options, hidden until ticked.

// PI Review's order (PIR-04, PIR-69, PIR-296); a field added in the PI Review form setup ("field-<id>", PIR-20) comes
// after Reviewed PI. Product Owner and Old format exist only while Product Owners are set up and the old-format search is on.
export const piReviewColumnOrder = ['id', 'title', 'epic', 'epic-id', 'product-owner', 'state', 'assigned', 'target', 'iteration', 'comments', 'latest-date', 'latest-comment', 'struggles', 'learnings', 'move', 'review-mode', 'remarks', 'old-format', 'reviewed-pi', 'split-from', 'actions'] as const
// My PI Review's own review columns, at the place of Date and Time of Comment.
export const myReviewColumns = ['status', 'date'] as const
export const myPiReviewColumnOrder: readonly string[] = piReviewColumnOrder.flatMap((id) => id === 'latest-date' ? [...myReviewColumns] : [id])
// The columns My PI Review showed before PIR-408 — its default columns; Epic and Assigned to only in My Epics (as
// Product Owner), as before.
export const myPiReviewDefaultColumns = ['id', 'title', 'state', 'status', 'date', 'move', 'review-mode', 'actions'] as const
export const myPiReviewOwnerColumns = ['epic', 'assigned'] as const
export function myPiReviewHidden(id: string, asOwner: boolean): boolean {
  if ((myPiReviewDefaultColumns as readonly string[]).includes(id)) return false
  if ((myPiReviewOwnerColumns as readonly string[]).includes(id)) return !asOwner
  return true
}

// PIR-408: a saved own view of the table (this browser) that hides columns names only the columns that existed when it was
// saved, so DataTable would show every new column (UI-22). Once, the new columns are added to its hidden list: the
// columns shown stay those the person chose. Epic and Assigned to are new only to a person who was not in My Epics (as
// Product Owner) when this runs; in that view they existed and were shown.
export const myPiReviewTable = 'mypireview:features'
export const myPiReviewColumnsMark = 'demand-planning-mypireview-columns-v2'
const knownBefore = [...myPiReviewDefaultColumns, ...myPiReviewOwnerColumns] as readonly string[]
export function withNewColumnsHidden(view: TableView | undefined, columnIds: readonly string[], asOwner: boolean): TableView | undefined {
  if (!view?.hidden) return view
  const added = columnIds.filter((id) => !knownBefore.includes(id) || (!asOwner && (myPiReviewOwnerColumns as readonly string[]).includes(id)))
  return { ...view, hidden: [...new Set([...view.hidden, ...added])] }
}
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const browser = (): Store | undefined => { try { return globalThis.localStorage } catch { return undefined } }
// Run before the table first shows (DataTable reads the own view when it mounts); does nothing after the first time.
export function migrateMyPiReviewView(columnIds: readonly string[], asOwner: boolean, storage: Store | undefined = browser()): void {
  try {
    if (!storage || storage.getItem(myPiReviewColumnsMark)) return
    const view = readOwnView(myPiReviewTable, storage)
    const next = withNewColumnsHidden(view, columnIds, asOwner)
    if (next !== view) writeOwnView(myPiReviewTable, next, storage)
    storage.setItem(myPiReviewColumnsMark, '1')
  } catch { /* this visit only */ }
}
