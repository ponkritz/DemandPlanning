// PIR-101…PIR-103: the Team of a Feature and the members' Story reviews in the PI Review
// Meeting. The Feature's Assigned To stays accountable and writes the review (PIR-49); its Team is everyone Assigned To
// a User Story or a Task under the Feature in the fetched data (not Removed), the owner first, each with the hours booked
// in the PI — the Completed Work of the Time Writing month Tasks of the PI's months (the month rule of the Hours per Epic
// slide, PIR-55: a month belongs to the PI that holds its 15th day). A member may add their own points on THEIR User
// Story as a comment headed "Story Review for PI <PI>" (the review format of the Feature, read by the same parser and the
// same heading-strict rule as PIR-49 with the word Story); those points are shown on the Feature slide under the
// member's name, after the owner's. Story reviews never count toward Review completion. Pure: no DOM, Git or network
// (the Discussions are read by usePiMeeting with readDiscussions and passed in).
import { isMonthTask, timeWritingMonth } from './azureInsights.ts'
import { personKey } from './capacity.ts'
import { shownDateOf } from './azureDevOps.ts'
import { formatDateTime } from './format.ts'
import { commentsFrom, latestStoryReviewFor, reviewSplit, storyReviewHeadingIn, type Discussion, type SplitFrom } from './piReview.ts'
import type { PiFormSetup } from './piReviewSetup.ts'
import { assigneeOf, displayName, unassigned, unknown } from './piMeetingText.ts'
import type { AzureWorkItem } from './domain'

// PIR-103: at most this many User Stories have their Discussion read for Story reviews in one build (the rest are left
// out and the job result says how many).
export const maxStoryDiscussions = 200
// A Team member: the display name, the hours booked in the PI (null: the PI's months are not known), the owner flag.
export interface TeamMember { name: string; hours: number | null; owner?: boolean }
// A member's Story review (PIR-103): the Story, who wrote it (display name) and when, its points.
export interface StoryReview { storyId: number; storyTitle: string; author: string; date: string; from: SplitFrom; learnings: string; struggles: string; remarks: string }

const removed = (item: Pick<AzureWorkItem, 'state'>) => item.state.trim().toLowerCase() === 'removed'
// PM-20: the meeting's one rule for a person (assigneeOf): no Assigned To, or no readable name, names nobody.
const person = (value: string | undefined) => { const name = assigneeOf(value); return name !== unassigned && name !== unknown ? name : '' }
const round = (value: number) => Math.round(value * 100) / 100
const byName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base' }) || a.localeCompare(b)

// The work items under each Feature (any depth), from the fetched data.
function underFeatures(items: readonly AzureWorkItem[]) {
  const children = new Map<number, AzureWorkItem[]>()
  for (const item of items) if (item.parentId != null) children.set(item.parentId, [...(children.get(item.parentId) ?? []), item])
  return (id: number) => {
    const found: AzureWorkItem[] = [], seen = new Set<number>([id]), queue = [...(children.get(id) ?? [])]
    while (queue.length) { const item = queue.shift()!; if (seen.has(item.id)) continue; seen.add(item.id); found.push(item); queue.push(...(children.get(item.id) ?? [])) }
    return found
  }
}

// PIR-102: the Team of each Feature — the owner (its Assigned To) first, then everyone Assigned To a User Story or Task
// under it (not Removed), by name; hours: the Completed Work of the month Tasks of `months` they are assigned to (null
// for everyone when the PI's months are not known). Unassigned items name nobody.
// A person is their work email, else their name (letter case and spaces ignored); a name without an email is the one email
// known for that name, so two people of one name stay apart and two spellings of one person count once.
export function featureTeams(items: readonly AzureWorkItem[], features: readonly { id: number; assignedTo: string; assignedToEmail?: string }[], months: readonly string[] | null): Map<number, TeamMember[]> {
  const under = underFeatures(items), teams = new Map<number, TeamMember[]>(), emailsOf = new Map<string, Set<string>>()
  for (const item of items) if (item.assignedToEmail?.trim()) { const key = personKey(person(item.assignedTo)); emailsOf.set(key, (emailsOf.get(key) ?? new Set()).add(item.assignedToEmail.trim().toLowerCase())) }
  const keyOf = (name: string, email: string | undefined) => { const known = emailsOf.get(personKey(name)); return email?.trim().toLowerCase() || (known?.size === 1 ? [...known][0] : personKey(name)) }
  for (const feature of features) {
    const members = new Map<string, { name: string; hours: number }>()
    for (const item of under(feature.id)) {
      if (removed(item) || (item.workItemType !== 'User Story' && item.workItemType !== 'Task')) continue
      const name = person(item.assignedTo)
      if (!name) continue
      const month = isMonthTask(item) ? timeWritingMonth(item.title) : undefined, key = keyOf(name, item.assignedToEmail)
      const member = members.get(key) ?? { name, hours: 0 }
      member.hours += month && months?.includes(month) ? item.completedWork ?? 0 : 0
      members.set(key, member)
    }
    const owner = person(feature.assignedTo), ownerKey = owner ? keyOf(owner, feature.assignedToEmail) : ''
    const of = (hours: number): number | null => months ? round(hours) : null
    const others = [...members].filter(([key]) => key !== ownerKey).map(([, member]) => member).sort((a, b) => byName(a.name, b.name))
    const team: TeamMember[] = [...(owner ? [{ name: owner, hours: of(members.get(ownerKey)?.hours ?? 0), owner: true }] : []), ...others.map(({ name, hours }) => ({ name, hours: of(hours) }))]
    if (team.length) teams.set(feature.id, team)
  }
  return teams
}

// PIR-103: the User Stories under the PI's Features whose Discussion is read for Story reviews (not Removed; directly or
// deeper under the Feature), in the Features' order then by ID — at most maxStoryDiscussions; over: how many were left out.
export function storiesToRead(items: readonly AzureWorkItem[], featureIds: readonly number[], max = maxStoryDiscussions): { stories: { story: AzureWorkItem; featureId: number }[]; over: number } {
  const under = underFeatures(items), seen = new Set<number>(), all: { story: AzureWorkItem; featureId: number }[] = []
  for (const featureId of featureIds) for (const item of under(featureId).filter((entry) => entry.workItemType === 'User Story' && !removed(entry)).sort((a, b) => a.id - b.id)) if (!seen.has(item.id)) { seen.add(item.id); all.push({ story: item, featureId }) }
  return { stories: all.slice(0, max), over: Math.max(0, all.length - max) }
}

// PIR-103: the Story reviews of each Feature — for each Story read, the newest comment headed "Story Review for <PI>" on
// or after the start date (PIR-33), split like a Feature review (Learnings, Struggles, Additional Remarks); a Story not
// read, read with an error or without such a comment gives none. By Feature; per Feature by the author's name, then the
// Story's ID.
export function storyReviews(stories: readonly { story: AzureWorkItem; featureId: number }[], discussionOf: (key: string) => Discussion | undefined, setup: PiFormSetup, start: string, pi: string): Map<number, StoryReview[]> {
  const byFeature = new Map<number, StoryReview[]>()
  for (const { story, featureId } of stories) {
    const entry = discussionOf(story.key)
    if (entry?.state !== 'done') continue
    const comment = latestStoryReviewFor(commentsFrom(entry.comments, start).comments, pi)
    if (!comment) continue
    const split = reviewSplit(storyBody(comment.text), setup)
    const review: StoryReview = { storyId: story.id, storyTitle: story.title, author: displayName(comment.author), date: formatDateTime(shownDateOf(comment)), from: split.from, learnings: split.learnings ?? '', struggles: split.struggles ?? '', remarks: split.remarks ?? '' }
    byFeature.set(featureId, [...(byFeature.get(featureId) ?? []), review])
  }
  for (const list of byFeature.values()) list.sort((a, b) => byName(a.author, b.author) || a.storyId - b.storyId)
  return byFeature
}
// The text below the Story review heading (the heading itself is not a section).
const storyBody = (text: string) => storyReviewHeadingIn(text)?.body ?? ''

// PIR-103: the sentence of the job result about the Story reviews left out ('' when none).
export function storyReadNote(missing: number, over: number, why = ''): string {
  const parts: string[] = []
  if (missing) parts.push(` ${missing} Story Discussion${missing === 1 ? '' : 's'} ${missing === 1 ? 'was' : 'were'} not read${why ? ` (${why.replace(/\.$/, '')})` : ''}: ${missing === 1 ? 'its' : 'their'} Story reviews are left out.`)
  if (over) parts.push(` ${over} User Stor${over === 1 ? 'y' : 'ies'} over the limit of ${maxStoryDiscussions} ${over === 1 ? 'was' : 'were'} not read for Story reviews.`)
  return parts.join('')
}
