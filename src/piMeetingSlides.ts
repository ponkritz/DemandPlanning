// PIR-106, PIR-107 The slide kinds of the PI Review Meeting, their default order and how the Meeting presentation setup
// rearranges and hides them (product owner, 29 Nov 2026: "Rearrange slides and hide slides"). One row per slide KIND
// (the group sections are one kind, so they move as one block); the Title is always first and always shown. Kept with
// the PI Review form setup in Git (pi-review-form.json, meeting.slideOrder and meeting.hiddenSlides, written only when
// they differ from the default) and read tolerantly: an unknown kind is left out, a missing one — e.g. a kind added by a
// later version — takes its default place, a repeated one counts once, the Title is put first. Pure: no DOM, Git or
// network.

export type SlideKind = 'title' | 'agenda' | 'groups' | 'summary' | 'summary-epics' | 'executive' | 'completion' | 'pi-trend' | 'repeat' | 'topics' | 'releases' | 'hours' | 'utilization' | 'trends' | 'long-running' | 'team' | 'discuss' | 'reviewed' | 'epic-releases' | 'not-reviewed' | 'learnings' | 'struggles' | 'person-themes'
// PIR-41: the default order — one list (product owner, 25 Nov 2026: Summary first, then the Features to discuss in the
// meeting, then all other Features, then the Themes). PIR-51…PIR-57 (26 Nov 2026): the executive slides after the Summary
// and before Discuss during Meeting. PIR-86…PIR-89 (27 Nov 2026): the Agenda after the Title, the group sections ('team')
// after the executive slides, in place of the PI-wide Discuss and reviewed slides. PIR-98 (29 Nov 2026): the Features per
// group slide right after the Agenda ('groups'). PIR-158, PIR-163 (30 Nov 2026): the group sections are sections per
// person ('team'); Releases per Epic ('epic-releases') right after the Feature slides. PIR-166 (30 Nov 2026): the
// sections per person with or without groups — 'discuss' and 'reviewed' are no longer kinds of the list (they stay the
// kind of each Feature slide inside the sections); a saved order or hidden list naming them is read without them.
export const defaultSlideOrder: readonly SlideKind[] = ['title', 'agenda', 'groups', 'summary', 'summary-epics', 'executive', 'completion', 'pi-trend', 'repeat', 'topics', 'releases', 'hours', 'utilization', 'trends', 'long-running', 'team', 'epic-releases', 'not-reviewed', 'learnings', 'struggles', 'person-themes']
// PIR-166: the kinds that are only the kind of a Feature slide inside the sections per person (not in the Slides list).
export const retiredSlideKinds: readonly SlideKind[] = ['discuss', 'reviewed']
// The deck's own names for each kind (the Slides list of the setup; discuss and reviewed: the Feature slides' kinds).
export const slideKindLabel: Record<SlideKind, string> = {
  title: 'Title', agenda: 'Agenda', groups: 'Features per group', summary: 'Summary', 'summary-epics': 'Summary by Epic',
  executive: 'Executive summary', completion: 'Review completion per Epic', 'pi-trend': 'PI-over-PI trend', repeat: 'Repeat carry-overs',
  topics: 'Topics for discussion', releases: 'Releases in the PI', hours: 'Hours per Epic', utilization: 'Utilization',
  trends: 'Trends, peaks and spikes', 'long-running': 'Long-running Features', team: 'Sections per person', discuss: 'Discuss during Meeting',
  reviewed: 'Reviewed Features', 'epic-releases': 'Releases per Epic', 'not-reviewed': 'Features not reviewed', learnings: 'Learnings', struggles: 'Struggles',
  'person-themes': 'Learnings and Struggles per person',
}
// When a kind gives slides at all (shown in the Slides list under its name).
export const slideKindNote: Partial<Record<SlideKind, string>> = {
  title: 'always first and shown', agenda: 'with groups only', groups: 'with groups only', 'summary-epics': 'with two or more Epics',
  team: 'one divider per Assigned To and their Features, as one block', 'epic-releases': 'one slide per Epic of the PI (with release-based streams)',
  'person-themes': 'one slide per person with Learnings or Struggles (at most 2), the same point grouped',
}
export const isSlideKind = (value: unknown): value is SlideKind => typeof value === 'string' && (defaultSlideOrder as readonly string[]).includes(value)
export const sameOrder = (a: readonly SlideKind[], b: readonly SlideKind[]) => a.length === b.length && a.every((kind, at) => kind === b[at])

// PIR-107: an order from any list — the known kinds in the list's order (each once), the Title first, and every kind the
// list does not name at its default place: after the nearest kind before it in the default order that is placed.
export function completeOrder(value: readonly unknown[]): SlideKind[] {
  const order: SlideKind[] = []
  for (const entry of value) if (isSlideKind(entry) && entry !== 'title' && !order.includes(entry)) order.push(entry)
  order.unshift('title')
  defaultSlideOrder.forEach((kind, at) => {
    if (order.includes(kind)) return
    let after = -1
    for (let back = at - 1; back >= 0 && after < 0; back -= 1) after = order.indexOf(defaultSlideOrder[back])
    order.splice(after + 1, 0, kind)
  })
  return order
}
// PIR-107: the hidden kinds from any list — known kinds only, each once, never the Title, in the default order.
export const completeHidden = (value: readonly unknown[]): SlideKind[] => defaultSlideOrder.filter((kind) => kind !== 'title' && value.includes(kind))
// PIR-107: the tolerant reader of meeting.slideOrder and meeting.hiddenSlides — never throws; a value that is not a list
// is left out with a note (the default used).
export function readSlides(order: unknown, hidden: unknown): { slideOrder: SlideKind[]; hiddenSlides: SlideKind[]; notes: string[] } {
  const notes: string[] = []
  if (order !== undefined && !Array.isArray(order)) notes.push('The slide order is not a list — the default order is used.')
  if (hidden !== undefined && !Array.isArray(hidden)) notes.push('The hidden slides are not a list — every slide is shown.')
  return { slideOrder: completeOrder(Array.isArray(order) ? order : defaultSlideOrder), hiddenSlides: completeHidden(Array.isArray(hidden) ? hidden : []), notes }
}
// PIR-106: the kinds the deck shows, in the setup's order (Title first; hidden ones left out).
export function shownKinds(settings: { slideOrder?: readonly SlideKind[]; hiddenSlides?: readonly SlideKind[] } | undefined): SlideKind[] {
  const hidden = new Set(completeHidden(settings?.hiddenSlides ?? []))
  return completeOrder(settings?.slideOrder ?? defaultSlideOrder).filter((kind) => !hidden.has(kind))
}
// PIR-106: move a kind one place up (-1) or down (+1); the Title stays first (nothing moves above it).
export function moveKind(order: readonly SlideKind[], kind: SlideKind, step: -1 | 1): SlideKind[] {
  const next = completeOrder(order), at = next.indexOf(kind), to = at + step
  if (kind === 'title' || at < 0 || to < 1 || to >= next.length) return next
  ;[next[at], next[to]] = [next[to], next[at]]
  return next
}
