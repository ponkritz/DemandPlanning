// PIR-106, PIR-107 The slide kinds of the PI Review Meeting, their default order and how the Meeting presentation setup
// rearranges and hides them. One row per slide KIND
// (the sections per person are one kind, so they move as one block); the Title is always first and always shown. Kept with
// the PI Review form setup in Git (pi-review-form.json, meeting.slideOrder and meeting.hiddenSlides, written only when
// they differ from the default) and read tolerantly: an unknown kind is left out, a missing one — e.g. a kind added by a
// later version — takes its default place, a repeated one counts once, the Title is put first. Pure: no DOM, Git or
// network.

export type SlideKind = 'title' | 'agenda' | 'groups' | 'summary' | 'summary-epics' | 'executive' | 'completion' | 'pi-trend' | 'repeat' | 'topics' | 'releases' | 'hours' | 'utilization' | 'trends' | 'long-running' | 'team' | 'discuss' | 'reviewed' | 'epic-releases' | 'not-reviewed' | 'learnings' | 'struggles' | 'person-themes' | 'tools' | 'insights' | 'risks' | 'group-flow' | 'closure' | 'improvements' | 'ai-initiatives' | 'epic-pages' | 'questions' | 'actions'
// PIR-41: the default order — one list (Summary first, then the Features to discuss in the
// meeting, then all other Features, then the Themes). PIR-51…PIR-57: the executive slides after the Summary
// and before Discuss during Meeting. PIR-86…PIR-89: the Agenda after the Title, the group sections ('team')
// after the executive slides, in place of the PI-wide Discuss and reviewed slides. PIR-98: the Features per
// group slide right after the Agenda ('groups'). PIR-158, PIR-163: the group sections are sections per
// person ('team'); Releases per Epic ('epic-releases') right after the Feature slides. PIR-166: the
// sections per person with or without groups — 'discuss' and 'reviewed' are not kinds of the list (they stay the
// kind of each Feature slide inside the sections); a saved order or hidden list naming them is read without them.
// PIR-203, PIR-204: Learnings and Struggles per person ('person-themes') right after the sections per person — which are
// hidden by default, so the deck has one or two slides per person where the Feature slides were — and Risks last.
// PIR-227: the Tools slide (the Tool Validations master list) right before the Risks. PIS-04: the Insights slides (the
// Insights of PI Review → Summary ticked as slides) after Tools and before the Risks.
// PIR-281: the default flow — Title, Agenda, the teams' blocks ('group-flow': each team's divider and Releases slide),
// Closure, then the kinds hidden by default, then Topics, Tools, Risks, Improvements, AI initiatives, the Per-Epic slides,
// the question slides with Focus areas (hidden by default) and the Action list last. The hidden block stands between
// Closure and Topics so that a SAVED order, completed by the rule below, gets the kinds new in this version after its
// last kind (Risks) — the Action list stays at the end.
export const defaultSlideOrder: readonly SlideKind[] = ['title', 'agenda', 'group-flow', 'closure', 'groups', 'summary', 'summary-epics', 'executive', 'completion', 'pi-trend', 'repeat', 'releases', 'hours', 'utilization', 'trends', 'long-running', 'team', 'person-themes', 'epic-releases', 'not-reviewed', 'learnings', 'struggles', 'insights', 'topics', 'tools', 'risks', 'improvements', 'ai-initiatives', 'epic-pages', 'questions', 'actions']
// PIR-281 (PIR-107): the default order of the version before PIR-281 — the order of a file that holds meeting settings
// but no stored slide order (saved before PIR-200); the kinds new since take their default place (completeOrder).
export const legacySlideOrder: readonly SlideKind[] = ['title', 'agenda', 'groups', 'summary', 'summary-epics', 'executive', 'completion', 'pi-trend', 'repeat', 'topics', 'releases', 'hours', 'utilization', 'trends', 'long-running', 'team', 'person-themes', 'epic-releases', 'not-reviewed', 'learnings', 'struggles', 'tools', 'insights', 'risks']
// PIR-203, PIR-281: the kinds hidden by default — only for a setup whose Meeting presentation was never saved (a saved
// setup keeps its own list, PIR-200; a file saved before PIR-200 that names no hidden kinds hides none).
export const defaultHiddenSlides: readonly SlideKind[] = ['groups', 'summary', 'summary-epics', 'executive', 'completion', 'pi-trend', 'repeat', 'releases', 'hours', 'utilization', 'trends', 'long-running', 'team', 'person-themes', 'epic-releases', 'not-reviewed', 'learnings', 'struggles', 'insights', 'improvements', 'ai-initiatives', 'questions']
// The deck's own names for each kind (the Slides list of the setup; discuss and reviewed: the Feature slides' kinds).
export const slideKindLabel: Record<SlideKind, string> = {
  title: 'Title', agenda: 'Agenda', groups: 'Features per team', summary: 'Summary', 'summary-epics': 'Summary by Epic',
  executive: 'Executive summary', completion: 'Review completion per Epic', 'pi-trend': 'PI-over-PI trend', repeat: 'Repeat carry-overs',
  topics: 'Topics for discussion', releases: 'Releases in the PI', hours: 'Hours per Epic', utilization: 'Utilization',
  trends: 'Trends, peaks and spikes', 'long-running': 'Long-running Features', team: 'Sections per person', discuss: 'Discuss during Meeting',
  reviewed: 'Reviewed Features', 'epic-releases': 'Releases per Epic', 'not-reviewed': 'Features not reviewed', learnings: 'Learnings', struggles: 'Struggles',
  'person-themes': 'Learnings and Struggles per person', tools: 'Tools', insights: 'Insights', risks: 'Risks',
  // PIR-282, PIR-286…PIR-288, PIR-290: the kinds of the default flow.
  'group-flow': 'Team dividers and Releases per team', closure: 'Closure', improvements: 'Improvements', 'ai-initiatives': 'AI initiatives',
  'epic-pages': 'Per-Epic slides', questions: 'Question slides and Focus areas', actions: 'Action list',
}
// When a kind gives slides at all (shown in the Slides list under its name).
export const slideKindNote: Partial<Record<SlideKind, string>> = {
  title: 'always first and shown', agenda: 'with teams only', groups: 'with teams only — hidden by default', 'summary-epics': 'with two or more Epics',
  team: 'one divider per Assigned To and their Features, as one block (with teams, a divider before each team’s people while Team dividers and Releases per team is hidden) — hidden by default', 'epic-releases': 'one slide per Epic of the PI (with release-based streams)',
  'person-themes': 'one table per person with Learnings or Struggles (at most 2 slides), the same and similar points grouped',
  tools: 'the Tool Validations master list: total, tools per source, completed in the PI and at most 8 tools that are overdue or due soon — at most 2 slides, as one block',
  insights: 'one slide for each slide topic and page of the Insights ticked as slides in PI Review → Summary, at most 10; shown only when an Insight is ticked and not in a person’s own Review',
  risks: 'the open risks recorded for the Features of the PI',
  'group-flow': 'with teams only: for each team its divider, then its Releases slide (the streams ticked under Releases per team)',
  closure: 'per team and for all teams: Closed in the PI and Carried forward',
  improvements: 'the open improvements (at most 6), while improvements are switched on',
  'ai-initiatives': 'the open AI initiatives (at most 6), while AI initiatives are switched on',
  'epic-pages': 'one slide per entry set up here',
  questions: 'the six question → action slides (each after its topic’s slides while those are shown, else here) and Focus areas for the next PI — hidden by default',
  actions: 'the team’s action list',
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
  if (order !== undefined && !Array.isArray(order)) notes.push('The slide order is not a list — the earlier default order is used.')
  if (hidden !== undefined && !Array.isArray(hidden)) notes.push('The hidden slides are not a list — every slide is shown.')
  // PIR-281: no stored order (a file saved before PIR-200, or a value that cannot be used) — the order of the version before.
  return { slideOrder: completeOrder(Array.isArray(order) ? order : legacySlideOrder), hiddenSlides: completeHidden(Array.isArray(hidden) ? hidden : []), notes }
}
// PIR-203: the hidden kinds of a setup — its own list; none when it names none; the default without any settings.
export const hiddenKindsOf = (settings: { hiddenSlides?: readonly SlideKind[] } | undefined): SlideKind[] => completeHidden(settings ? settings.hiddenSlides ?? [] : defaultHiddenSlides)
// PIR-106: the kinds the deck shows, in the setup's order (Title first; hidden ones left out).
export function shownKinds(settings: { slideOrder?: readonly SlideKind[]; hiddenSlides?: readonly SlideKind[] } | undefined): SlideKind[] {
  const hidden = new Set(hiddenKindsOf(settings))
  return completeOrder(settings?.slideOrder ?? defaultSlideOrder).filter((kind) => !hidden.has(kind))
}
// PIR-106: move a kind one place up (-1) or down (+1); the Title stays first (nothing moves above it).
export function moveKind(order: readonly SlideKind[], kind: SlideKind, step: -1 | 1): SlideKind[] {
  const next = completeOrder(order), at = next.indexOf(kind), to = at + step
  if (kind === 'title' || at < 0 || to < 1 || to >= next.length) return next
  ;[next[at], next[to]] = [next[to], next[at]]
  return next
}
