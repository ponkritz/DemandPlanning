// Time Writing: which rows count as unsaved, what stays typed after a save, and which rows a running save holds
// (ACT-39…ACT-44). Pure — no React, no Azure DevOps — so the page and the tests share one rule.

// What is typed in a row and not saved yet: the text of its Planned and Actual fields (absent: not touched).
export type HoursDraft = { planned?: string; actual?: string }
export type HoursDrafts = Record<string, HoursDraft>
// The saved hours of a month Task (Original Estimate, Completed Work).
export type SavedHours = { originalEstimate?: number | null; completedWork?: number | null }

// The text an hour field shows for a saved value (nothing saved: empty).
export const hoursText = (value?: number | null) => value == null ? '' : String(value)

// MON-25 (12 Dec 2026, M05-004): the hours a Save sends, checked against the month's locks before the
// save starts — present (not undefined) means changed. Any change of a locked field is refused, also an emptied one (it
// would be saved as 0 h); the writer checks the locks again at the moment of each write. '' when allowed.
// MON-26 (Changed 12 Dec 2026, product owner): adding — a row whose Task is not made yet (a row to add, Add a new
// activity without a Task of the month): after the planning lock its Planned hours are allowed, the new Task is tagged
// ad-hoc and created with them; a month Task that exists keeps its Planned hours locked.
const validHoursText = (text: string) => text.trim() === '' || (Number.isFinite(Number(text)) && Number(text) >= 0 && Number(text) <= 1000)
export function hoursProblem(entries: readonly (HoursDraft & { adding?: boolean })[], locks: { planLocked: boolean; actualLocked: boolean; label: string }) {
  for (const entry of entries) {
    if (!validHoursText(entry.planned ?? '') || !validHoursText(entry.actual ?? '')) return 'Hours must be numbers from 0 to 1,000.'
    if (locks.planLocked && entry.planned != null && !entry.adding) return `Planning for ${locks.label} is locked: only actual hours can be entered.`
    if (locks.actualLocked && entry.actual != null) return `Actuals for ${locks.label} are locked.`
  }
  return ''
}

// ACT-39: a month Task's row counts as unsaved when a typed Planned or Actual text differs from the saved value's text
// (typed back to the saved value: not changed any more, ACT-40). The comparison of the Save count, unchanged.
export const isChanged = (draft: HoursDraft | undefined, saved: SavedHours) =>
  (['planned', 'actual'] as const).some((field) => draft?.[field] != null && draft[field] !== hoursText(field === 'planned' ? saved.originalEstimate : saved.completedWork))

// The keys of the rows (month Tasks) with unsaved hours, in the order given.
export const changedRowKeys = (rows: readonly { key: string; task: SavedHours }[], drafts: HoursDrafts) =>
  rows.filter((row) => isChanged(drafts[row.key], row.task)).map((row) => row.key)

const sameDraft = (a: HoursDraft | undefined, b: HoursDraft | undefined) => a?.planned === b?.planned && a?.actual === b?.actual

// What a save did with its rows, by row key. saved: written and read back (or the Task added with its hours);
// failed: not written — the row keeps what was typed (ACT-43); moved: the Task of a row to add was created but its
// hours were not written — old key → the key of the new Task's row ("task:<id>"), where the typed hours go.
export type SaveOutcome = { saved?: Iterable<string>; failed?: Iterable<string>; moved?: Readonly<Record<string, string>> }

// The drafts after a save ends (ACT-42, ACT-43). current: the drafts now (rows may have been edited while the save
// ran); sent: the drafts of the moment Save was pressed. Only a saved row whose draft still is what was sent is
// dropped; a failed row, a row the save did not write and a row edited meanwhile keep theirs. A moved row's draft goes
// to the new Task's row. Returns `current` itself when nothing changes.
export function draftsAfterSave(current: HoursDrafts, sent: HoursDrafts, outcome: SaveOutcome): HoursDrafts {
  const failed = new Set(outcome.failed ?? [])
  const next: HoursDrafts = { ...current }
  let touched = false
  for (const key of outcome.saved ?? []) {
    if (failed.has(key) || !(key in next) || !sameDraft(next[key], sent[key])) continue
    delete next[key]; touched = true
  }
  for (const [from, to] of Object.entries(outcome.moved ?? {})) {
    if (from === to || !(from in next)) continue
    next[to] = { ...next[to], ...next[from] }
    delete next[from]; touched = true
  }
  return touched ? next : current
}

// The ticks after a save: only the rows whose Task was created lose theirs (their row is a month Task now); a row that
// could not be added and a row ticked while the save ran stay ticked (ACT-42, ACT-43).
export function tickedAfterSave(current: Record<string, boolean>, createdKeys: Iterable<string>): Record<string, boolean> {
  const next = { ...current }
  let touched = false
  for (const key of createdKeys) if (key in next) { delete next[key]; touched = true }
  return touched ? next : current
}

// ACT-41: the rows the running save writes — read-only until it ends. keys: the locked rows; marked: those that keep
// the unsaved tint until the save ends (the rows Save counted when pressed), also once their value was read back.
// scope: the month and person the save was started for (ACT-48) — its rows are held only there.
// Module-level, not page state: the save is a background job and goes on when the page is left and opened again.
export type RowSave = { readonly keys: ReadonlySet<string>; readonly marked: ReadonlySet<string>; readonly scope: string }
const idle: RowSave = { keys: new Set<string>(), marked: new Set<string>(), scope: '' }
let rowSave: RowSave = idle
const listeners = new Set<() => void>()
const emit = () => { for (const listener of listeners) listener() }

// One save runs at a time (ACT-44), so a new save replaces the set.
export function beginRowSave(keys: Iterable<string>, marked: Iterable<string> = [], scope = '') { rowSave = { keys: new Set(keys), marked: new Set(marked), scope }; emit() }
// ACT-48: what a page showing `scope` (a month and a person) holds of the running save — its rows when the save was
// started for that month and person, nothing otherwise (the same Feature's row in another month is not locked or
// marked by it). The same object for the same input, so it can be a useSyncExternalStore result.
export const rowSaveFor = (save: RowSave, scope: string): RowSave => save.scope === scope ? save : idle
// Always called when the save ends — also after a failure or an error (try / finally).
export function endRowSave() { if (rowSave === idle) return; rowSave = idle; emit() }
export function subscribeRowSave(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } }
// The snapshot for useSyncExternalStore: the same object until the set changes.
export const rowSaveSnapshot = () => rowSave
