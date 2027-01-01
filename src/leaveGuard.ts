// Time Writing: what would be lost by leaving the page, the month or the person, and the question asked first
// (ACT-45…ACT-51). Pure — no React, no Azure DevOps — so the app shell, the page and the tests share one rule and
// the exact texts. Not pageEdits.ts: that one feeds the Load the newer data notice (GIT-18), another question.

// What Time Writing holds while it is shown. count: the value of its Unsaved changes tile (ACT-45: one rule);
// saving: a running save still has rows that count (ACT-50); monthLabel: the month shown, e.g. "December 2026";
// discard: clears everything typed and ticked on the page (Discard changes).
export type LeaveGuard = { readonly count: number; readonly saving: boolean; readonly monthLabel: string; readonly where?: string; readonly discard: () => void }
// What the person asked for: another page, another month, another person, or the guided tour.
export type LeaveCause = 'page' | 'tab' | 'month' | 'person' | 'tour'

let guard: LeaveGuard | null = null
const listeners = new Set<() => void>()

// Set by Time Writing while it is mounted; null when it is not shown (nothing to ask for).
export function setLeaveGuard(next: LeaveGuard | null) {
  if (next === guard) return
  guard = next
  for (const listener of listeners) listener()
}
// The snapshot for useSyncExternalStore: the same object until Time Writing sets another.
export const leaveGuardSnapshot = () => guard
export function subscribeLeaveGuard(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } }
// ACT-45: asked exactly when the tile is shown — a count above zero — and never otherwise.
export const leaveAsks = (current: LeaveGuard | null = guard) => Boolean(current && current.count > 0)

// ACT-46: the pop-up's eyebrow, title and text.
// where: the page the changes are on (CAP-152: also Leave Calendar).
export const leaveEyebrow = (monthLabel: string, where = 'Time Writing') => `${where} · ${monthLabel}`.toUpperCase()
export const leaveTitle = (where = 'Time Writing') => `Discard the unsaved ${where} changes?`
const causeText: Record<LeaveCause, string> = { page: 'Opening another page', tab: 'Opening another tab', month: 'Changing the month', person: 'Changing the person', tour: 'Starting the tour' }
// ACT-46, ACT-47, ACT-51: "Opening another page discards it." / "Changing the month discards them." …
export const leaveReason = (cause: LeaveCause, count: number) => `${causeText[cause]} discards ${count === 1 ? 'it' : 'them'}.`
export const leaveQuestion = (count: number, monthLabel: string, cause: LeaveCause, where = 'Time Writing') =>
  `${count} unsaved change${count === 1 ? '' : 's'} on ${where} for ${monthLabel} ${count === 1 ? 'is' : 'are'} not saved to Azure DevOps. ${leaveReason(cause, count)}`
// ACT-50: added to the question while rows of a running save still count as unsaved.
export const leaveSavingNote = 'A save is still running and goes on in the background. If one of its rows fails after you leave, the hours typed for it are not kept; Background jobs names the row.'
export const leaveKeep = 'Keep editing', leaveDiscard = 'Discard changes'
