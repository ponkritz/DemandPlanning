import type { AzureWorkItem } from './domain.ts'
import { utcMonthLabel, updateAzureTimeWritingEffort, updateAzureWorkItem, type AzureConfig } from './azureDevOps.ts'
import type { StateWrite } from './closeChain.ts'
import { isTimeWritingStory, timeWritingMonth } from './azureInsights.ts'
import { closeStates, isMine, isPending, type Me } from './myWork.ts'

// BKL-39: the pop-up of what Close Feature / Close User Story closes — each open item listed with a tick box, the
// person's own ticked, other people's not (named, to tick on purpose). A parent closes only with everything open
// below it: ticking it ticks what is below; unticking an item unticks what is above it.
// BKL-43: remove — a month Time Writing Task of a later month (than the current month, UTC: NAV-51) under a Feature being
// closed early: it is not closed but set to 0 h Original Estimate and Removed (everyone's, ticked by default); one with
// Completed Work is left as an ordinary row.
export interface CloseRow { item: AzureWorkItem; depth: number; parentId?: number; mine: boolean; timeWriting: boolean; monthTask: boolean; remove?: boolean }

export const monthKeyNow = (now = new Date()) => timeWritingMonth(utcMonthLabel(now))!
// A later month's Time Writing Task with no Completed Work: removed (0 h) when its Feature closes early.
export function futureMonthTask(item: AzureWorkItem, now = new Date()) {
  const month = item.workItemType === 'Task' ? timeWritingMonth(item.title) : undefined
  return month != null && month > monthKeyNow(now) && !((item.completedWork ?? 0) > 0)
}

const same = (a: AzureWorkItem, b: AzureWorkItem) => a.organization === b.organization && a.project === b.project
const open = isPending

// The item and every open item below it, parents before children, by ID. An item below a closed (or removed) one is
// listed under the nearest open item above it (KB-407), so nothing open is left behind.
// now: under a Feature, the later months' Time Writing Tasks are marked remove (BKL-43); null for none (Close Tasks).
export function closeTree(items: AzureWorkItem[], root: AzureWorkItem, me: Me, depth = 0, parentId?: number, now: Date | null = depth === 0 && root.workItemType !== 'Feature' ? null : new Date()): CloseRow[] {
  const below = items.filter((item) => item.parentId === root.id && same(item, root)).sort((a, b) => a.id - b.id)
  const remove = now != null && futureMonthTask(root, now)
  const row: CloseRow[] = open(root) ? [{ item: root, depth, ...(parentId != null ? { parentId } : {}), mine: isMine(root, me), timeWriting: isTimeWritingStory(root), monthTask: root.workItemType === 'Task' && timeWritingMonth(root.title) != null, ...(remove ? { remove } : {}) }] : []
  return [...row, ...below.flatMap((child) => open(root) ? closeTree(items, child, me, depth + 1, root.id, now) : closeTree(items, child, me, depth, parentId, now))]
}

// Close User Story: the story alone; when it is the last open User Story of its Feature (Time Writing stories not
// counted), the Feature with its Time Writing story and Tasks too.
// ATM-34: storyOnly — a User Story under the Team Holidays and Training Epic closes alone, always: the other stories
// of its Feature are the person's leave, so the Feature is never brought along.
export function storyCloseRows(items: AzureWorkItem[], story: AzureWorkItem, me: Me, now = new Date(), storyOnly = false): CloseRow[] {
  const alone = closeTree(items, story, me, 0, undefined, null).slice(0, 1)
  if (storyOnly) return alone
  const feature = story.parentId == null ? undefined : items.find((item) => item.id === story.parentId && item.workItemType === 'Feature' && same(item, story))
  if (!feature || !open(feature)) return alone
  const others = items.filter((item) => item.parentId === feature.id && same(item, feature) && item.workItemType === 'User Story' && item.id !== story.id && !isTimeWritingStory(item) && open(item))
  if (others.length) return alone
  // The last one: everything still open under the Feature — this story with its Tasks, the Time Writing story with its
  // month Tasks, and the Feature.
  return closeTree(items, feature, me, 0, undefined, now)
}

// The ticks to start with: the person's own items (and the item asked about).
// M04-006: an item whose State has no way to Closed from here (Committed, On Hold, …) cannot be ticked, and nothing above
// it can: a parent never closes over an open item. Item ID → why.
export function closeBlocks(rows: CloseRow[]) {
  const why = new Map<number, string>()
  const parentOf = new Map(rows.flatMap((row) => row.parentId != null ? [[row.item.id, row.parentId] as [number, number]] : []))
  for (const { item, remove } of rows) if (!remove && !closeStates(item).length) {
    why.set(item.id, `cannot be closed from here (${item.state})`)
    for (let up = parentOf.get(item.id); up != null && !why.has(up); up = parentOf.get(up)) why.set(up, `stays open: #${item.id} below it cannot be closed from here (${item.state})`)
  }
  return why
}
export function defaultTicks(rows: CloseRow[], asked?: number) {
  const blocked = closeBlocks(rows)
  // BKL-43: the later months' Tasks to remove are ticked whoever they belong to.
  const ticked = new Set(rows.filter((row) => !blocked.has(row.item.id) && (row.mine || row.remove || row.item.id === asked)).map((row) => row.item.id))
  // A parent stays unticked while something open below it is not ticked (another person's item).
  for (const row of [...rows].sort((a, b) => b.depth - a.depth)) if (ticked.has(row.item.id) && rows.some((child) => child.parentId === row.item.id && !ticked.has(child.item.id))) ticked.delete(row.item.id)
  return ticked
}

// Ticking an item ticks every item below it in the list; unticking one unticks every item above it.
export function toggleTick(rows: CloseRow[], ticked: Set<number>, id: number, on: boolean) {
  const next = new Set(ticked), blocked = closeBlocks(rows)
  const parentOf = new Map(rows.flatMap((row) => row.parentId != null ? [[row.item.id, row.parentId] as [number, number]] : []))
  if (on) {
    const add = (target: number) => { if (blocked.has(target)) return; next.add(target); for (const row of rows) if (row.parentId === target) add(row.item.id) }
    add(id)
  } else {
    next.delete(id)
    for (let up = parentOf.get(id); up != null; up = parentOf.get(up)) next.delete(up)
  }
  return next
}

// What the ticks close, deepest first so children close before parents; and whether hours must be confirmed (a month
// Time Writing Task is among them).
// BKL-58: hours — the Original Estimate and Completed Work typed in the pop-up for a month Time Writing Task being closed
// (only what differs from the Task's hours), written before it closes.
export interface HoursChange { plan?: number; actual?: number }
export function closeSelection(rows: CloseRow[], ticked: Set<number>, hours: ReadonlyMap<number, HoursChange> = new Map()) {
  const blocked = closeBlocks(rows)
  const removals = rows.filter((row) => ticked.has(row.item.id) && row.remove).map((row) => row.item)
  const chosen = rows.filter((row) => ticked.has(row.item.id) && !row.remove && !blocked.has(row.item.id))
  return { items: [...chosen].sort((a, b) => b.depth - a.depth || a.item.id - b.item.id).map((row) => row.item), removals, needsHours: chosen.some((row) => row.monthTask), hours: new Map([...hours].filter(([id, change]) => chosen.some((row) => row.monthTask && row.item.id === id) && (change.plan != null || change.actual != null))), parentOf: new Map(rows.flatMap((row) => row.parentId != null ? [[row.item.id, row.parentId] as [number, number]] : [])) }
}

// Closes the chosen items in order; an item whose child failed is left open.
// BKL-43: the later months' Tasks are removed first (Original Estimate 0, then State Removed); one that fails keeps its
// parents open.
export async function closeChosen(config: AzureConfig, pat: string, selection: ReturnType<typeof closeSelection>, write: StateWrite = updateAzureWorkItem, progress?: (text: string) => void, zero: (config: AzureConfig, pat: string, id: number, seen: AzureWorkItem) => Promise<AzureWorkItem> = (c, p, id, seen) => updateAzureTimeWritingEffort(c, p, id, 0, undefined, false, undefined, undefined, seen), setHours: (config: AzureConfig, pat: string, id: number, change: HoursChange, seen?: AzureWorkItem) => Promise<AzureWorkItem> = (c, p, id, change, seen) => updateAzureTimeWritingEffort(c, p, id, change.plan, change.actual, false, undefined, undefined, seen)) {
  const closed: AzureWorkItem[] = [], removed: AzureWorkItem[] = [], failed: string[] = [], skipped: string[] = []
  const bad = new Set<number>()
  const markUp = (id: number) => { for (let parent = selection.parentOf.get(id); parent != null && !bad.has(parent); parent = selection.parentOf.get(parent)) bad.add(parent) }
  for (const [index, item] of selection.removals.entries()) {
    progress?.(`Removing later month ${index + 1} of ${selection.removals.length}…`)
    let zeroed: AzureWorkItem | undefined
    try { zeroed = await zero(config, pat, item.id, item); removed.push(await write(config, pat, item.id, { state: 'Removed' }, undefined, zeroed)) }
    catch (failure) {
      const why = failure instanceof Error ? failure.message : 'update failed'
      // Two writes: the message says what the first one already changed.
      failed.push(zeroed ? `#${item.id}: its Original Estimate is now 0 h${item.originalEstimate ? ` (${item.originalEstimate} h before)` : ''}, but it is still open and not Removed: ${why}` : `#${item.id}: ${why}`)
      markUp(item.id)
    }
  }
  // BKL-58: the hours typed in the pop-up first; a Task whose hours could not be saved stays open (and its parents).
  const items = new Map(selection.items.map((item) => [item.id, item]))
  for (const [id, change] of selection.hours ?? []) {
    progress?.(`Saving the hours of #${id}…`)
    try { const updated = await setHours(config, pat, id, change, items.get(id)); items.set(id, updated) }
    catch (failure) { failed.push(`#${id}: the hours were not saved (${failure instanceof Error ? failure.message : 'update failed'}), so it was left open`); bad.add(id); markUp(id) }
  }
  for (const [index, item] of selection.items.entries()) {
    progress?.(`Closing ${index + 1} of ${selection.items.length}…`)
    if (bad.has(item.id)) { if (!(selection.hours ?? new Map()).has(item.id)) skipped.push(`#${item.id} left open: an item below it could not be closed`); markUp(item.id); continue }
    try { let updated = items.get(item.id) ?? item; for (const state of closeStates(item)) updated = await write(config, pat, item.id, { state }, undefined, updated); closed.push(updated) }
    catch (failure) { failed.push(`#${item.id}: ${failure instanceof Error ? failure.message : 'update failed'}`); markUp(item.id) }
  }
  return { closed, removed, failed, skipped }
}
