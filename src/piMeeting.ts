// PIR-40…PIR-47 The PI Review Meeting presentation: "Conduct PI Meeting" on PI Review builds ONE self-contained, offline
// HTML file of slides for the chosen PI — a frozen snapshot of the reviews (the latest review of each Feature's
// Discussion for the PI — PIR-49: the newest comment headed "Feature Review for <the PI>" — on or after "PI Review starts
// from", PIR-33) at the moment it is built. Pure: the Features, their
// Discussions, the form setup, the start date, who built it and when are passed in; nothing here touches the DOM, Git or
// the network.
//
// Safe content (PIR-43): every value goes through `text()` — e-mail addresses and identity ids are taken out and the
// rest HTML-escaped — so comment text from Azure DevOps can never become markup or script. The file holds display
// names only (no e-mails, identity ids or PATs: the builder is never given a connection or a token). Its
// Content-Security-Policy is the one of the interactive HTML file (OND-94, `publishCsp`): only its own script and its
// own styles, by their SHA-256 hashes, and no request of any kind.
//
// Easy to change (PIR-41): each slide type is one small function (`slideMakers`) and the order is one list
// (`slideOrder`), so the product owner's later wishes change slides and order cheaply.
import { inlineScript, inlineStyle, publishCsp, sha256Base64 } from './standaloneHtml.ts'
import { commentsFrom, discussed, isNoneText, latestReviewFor, moveLabel, offline, reviewModeLabel, reviewSplit, showOf, showsLearnings, showsStruggles, type Discussion, type MoveValue, type ReviewMode, type ReviewShow, type SplitFrom } from './piReview.ts'
import { customFields, type PiFormSetup } from './piReviewSetup.ts'
import { piText } from './piReviewPost.ts'
import { piName } from './myWork.ts'
import { formatDate, formatDateTime, formatShortDate, formatInteger, formatNumber } from './format.ts'
import { shownDateOf } from './azureDevOps.ts'
import { closedOn } from './closedOn.ts'
import type { AzureWorkItem } from './domain'
import { assigneeOf, comparePeople, displayName, epicWithId, hasTag, lines, plural, text, unassigned, unknown as unknownName } from './piMeetingText.ts'
import { cellOf, clampClass, columnGap, columns, columnWidth, contentWidth, fixed, flowSlides, gap, headLine, maxClamp, padBottom, padTop, padX, paragraph, pointList, pointsOf, rowLine, section, sectionOf, slideHeight, slideWidth, table, tileHeight, tiles, titleAttr, titleCut, titleFont, titleLineHeight, titleLines, widthStyle, wrapLines, type Block, type Cell } from './piMeetingLayout.ts'
import { epicRank, monthLabel, ownerOfEpic, showsOwners } from './piMeetingData.ts'
import { editableText, isAdhocTask, splitDoD } from './workItemEdit.ts'
import { defaultLearningsColour, defaultMeetingSettings, defaultStrugglesColour, fillPlaceholders, groupedBy, groupLabel, leaveOutGeneral, safeDiscussionColour, usesTitlePage, type GeneralGroup, type MeetingGroup, type MeetingSettings } from './piMeetingSettings.ts'
import { completeOrder, defaultSlideOrder, hiddenKindsOf, shownKinds, type SlideKind } from './piMeetingSlides.ts'
import { similarity } from './releaseSource.ts'
import { arrangeEntries, personKey, teamFlowPrefix, unitOf, type MeetingArrangement } from './piMeetingArrange.ts'
import { closureSlides, epicPageSlides, teamDividerSlides, teamReleaseSlides } from './piMeetingFlow.ts'
import type { StoryReview, TeamMember } from './piMeetingTeam.ts'
import { movedLabel } from './piMeetingMoved.ts'
import { accentOf, completionSlides, execStyle, executiveSlides, featuresPerGroupSlides, featureTitleCell, groupTiles, hoursSlides, longRunningSlides, piTrendSlides, releaseSlides, repeatSlides, trendSlides, utilizationSlides } from './piMeetingExec.ts'
import type { MeetingExec } from './piMeetingData.ts'
import { epicReleaseSlides } from './piMeetingEpicReleases.ts'
import { toolSlides, type MeetingTools } from './piMeetingTools.ts'
import { insightSlides, type MeetingInsights } from './piMeetingInsights.ts'
export { maxToolRows, moreToolsText, noToolsText, nothingExpiringText, toolSlides, toolsNotRead, type MeetingCompleted, type MeetingTool, type MeetingTools } from './piMeetingTools.ts'
export { displayName, scrub, text } from './piMeetingText.ts'
export { isMeetingPath, maxMeetingBytes, meetingBuiltOf, meetingBytes, meetingFileName, meetingFolder, meetingPath, meetingsFolder, meetingStamp, piSlug, savedMeetingsKey } from './piMeetingFile.ts'

// ---- the snapshot ----
// PIR-42: a Feature as the meeting shows it. status — reviewed: its Discussion was read and has a review for the PI
// (PIR-49: a comment headed "Feature Review for <the PI>") on or after the start date (the latest one is the review);
// none: read, no such comment (a comment without the heading is no review, PIR-50); unread: not read (e.g. sample data, no
// PAT); error: the read failed (error says why).
export type MeetingStatus = 'reviewed' | 'none' | 'unread' | 'error'
export interface MeetingReview {
  author: string; date: string; from: SplitFrom; learnings: string; struggles: string; move: string; moveValue?: MoveValue; movePi: string
  // PIR-197: moveReason — the optional reason given with Move to next PI = Yes in this review.
  moveReason?: string
  mode: string; reviewMode?: ReviewMode; remarks: string; fields: { label: string; text: string }[]; text: string
  // PIR-195: show — what the advice means for the meeting (showOf reads it from the mode when not set). PIR-197:
  // formValues — every field of the form in use with its answer (id, label, text), for {Field:Name}.
  show?: ReviewShow; formValues?: { id: string; label: string; text: string }[]
}
export { discussed, offline, showOf, showsLearnings, showsStruggles } from './piReview.ts'
// PIR-51: closedDate, createdDate and adhoc (tagged ad-hoc) for the executive slides. PIR-91, PIR-92: movedTo — a Feature
// moved to a later PI in Azure DevOps ("PI 27.1": its history shows it in this PI), wasIn — the PIs its Iteration Path
// was in. PIR-102: team — the Team of the Feature (the owner first) with their hours in the PI; PIR-103: storyReviews —
// the members' Story reviews for the PI (piMeetingTeam.ts; both set when the meeting is built from the fetched data).
// PIR-152, PIR-157: teamFrom — the cut-off month of the Historical hours when the PI starts before it: before it the Team's
// hours are the historical rows mapped to the Feature (Feature ID), from it on Azure DevOps.
// PIR-196: description and dod — the Feature's Description and its Acceptance Criteria (Feature DoD) from Azure DevOps as
// plain text (featureTexts), for {FeatureDescription} and {DefinitionOfDone}. PIR-197: onHold — a
// whole tag "On Hold" (any letter case), for {ExpectedStatusAtPIClosure}.
export interface MeetingFeature { description?: string; dod?: string; onHold?: boolean; id: number; title: string; epic: string; epicId?: number; assignedTo: string; state: string; closedDate?: string; createdDate?: string; adhoc?: boolean; status: MeetingStatus; error?: string; review?: MeetingReview; movedTo?: string; wasIn?: string[]; team?: TeamMember[]; teamFrom?: string; storyReviews?: StoryReview[] }
// pi: "PI 26.4"; builtAt: the build's date and time as shown (the builder's clock and time zone); builtBy: a display name;
// start: "PI Review starts from" (YYYY-MM-DD).
// PIR-51…PIR-62: exec — the executive figures worked out at build time (piMeetingData.ts); settings — the Meeting
// presentation settings (title slide, footer, colours, Epic order; the defaults without them); team — {team} when the
// settings name no team.
// PIR-68: owners — the display name of each Epic's Product Owner (Setup per Epic, EPS-11) by Epic ID, never an email;
// streamOwners — per release stream, the Product Owners of its Epics. Without them (none set) no Product Owner column.
// PIR-183, PIR-185: arrangement — this PI's slide arrangement (Conduct), applied to the HTML deck and the .pptx; only — the
// kinds a scoped Review shows (PIR-181; every kind without it). PIR-198: scrumMasters — the active people with the Scrum
// Master role, by display name (piMeetingData.ts scrumMastersForMeeting), for {ScrumMaster}.
// PIR-204: risks — the open risks recorded in the Git data repository (RSK-05) as read when the meeting was built: title,
// description, the Features named (ID and the title stored with the risk), who recorded it (display name) and when (an
// ISO date-time, UTC); id — the risk's id, the last sort key. 'not-read': the risks were not read — risksNote says why
// (risksNotRead); undefined: none recorded.
// RCF-13: values — the text of each further field of the risk shown on the slide (risksFields), by the field's key.
export interface MeetingRisk { id?: string; title: string; description: string; features: { id: number; title: string }[]; by: string; at: string; values?: Record<string, string> }
// RCF-13: the fields of the Risks slide after the title, in the order set up (at most maxRiskSlideFields), and risksMore —
// the names of the shown fields left out because the slide has no room for them.
export interface MeetingRiskField { key: string; label: string; type: string }
export const maxRiskSlideFields = 5
export const risksNotRead = { sample: 'The risks are not read with sample data.', noGit: 'The risks are read from Git storage, which is not connected.', failed: (reason: string) => `The risks could not be read from Git storage (${reason}).` } as const
// PIR-255: extra — slides added to this deck (the team's question → action slides of the whole deck), each placed
// right after the slides of a kind (after: a kind of the deck), or after the last slide ('end', also when the kind is
// not in this deck); each slide names its own section (and item) for the arrangement. None by default: without it every
// deck, file and .pptx is exactly as before.
export interface ExtraSlide { after: SlideKind | 'end'; slide: Slide }
// REC-07: risksHidden — the risk fields set up as hidden when the meeting was built: left out of the Risks slide.
// REC-16: risksOrdered — the risks are in the order the managers set on the page Risks: the slide keeps it.
// PIR-228: tools — the Tool Validations master list as read when the meeting was built (piMeetingTools.ts): its counts
// with the team default window and the expiring tools; 'not-read': not read — toolsNote says why; undefined: no read.
// PIS-05, PIS-07: insights — the Insights ticked as slides, as figures worked out when the meeting was built (piMeetingInsights.ts).
// PIS-12: conductedBy — the display name of the person who clicked Conduct PI Meeting or Download .pptx; set only by those
// builds (never by Open PI Meeting, a scoped Review or an unknown name).
// PIR-297: themeOnly — the reviewed Features left out of the deck because their Epic is in no team (General / Misc not
// included, PIR-276) whose review has a Learning or a Struggle: read only by the Learnings, the Struggles and the Learnings
// and Struggles per person (themeFeaturesOf); every other slide, count and list stays without them.
// PIR-409: everyFeature — Preview My PI Presentation (piMyPresentation.ts): every reviewed Feature gets its slide (also one
// reviewed offline), each showing its Learnings and its Struggles; never set by the meeting builds.
// PIR-93: uncheckedMoves — how many Features now in a later PI were not checked for a move out of this one (left out).
export interface Meeting { extra?: readonly ExtraSlide[]; everyFeature?: boolean; uncheckedMoves?: number; insights?: MeetingInsights; conductedBy?: string; tools?: MeetingTools | 'not-read'; toolsNote?: string; risks?: MeetingRisk[] | 'not-read'; risksNote?: string; risksOrdered?: boolean; risksHidden?: ('description' | 'features')[]; risksFields?: MeetingRiskField[]; risksTitle?: string; risksMore?: string[]; pi: string; builtAt: string; builtBy: string; start: string; features: MeetingFeature[]; themeOnly?: MeetingFeature[]; exec?: MeetingExec; settings?: MeetingSettings; team?: string; owners?: Record<string, string>; streamOwners?: Record<string, string>; arrangement?: MeetingArrangement; only?: readonly SlideKind[]; scrumMasters?: string[] }


export const meetingName = 'PI Review Meeting'
export const meetingPi = (path: string) => piText(piName(path)) || piName(path).trim() || 'PI'
export const meetingTitle = (pi: string) => `${meetingName} — ${pi}`

// PIR-42: the Features of the PI with their review, taken from the Discussions read (only the comments on or after the
// start date count — applied here again, whatever the Discussion was read with). PIR-49: pi — the PI of the meeting
// ("PI 26.4"); only a review headed for it counts.
// PIR-91: a row may be a Feature moved to a later PI (movedTo, wasIn from its history).
// PIR-196: a rich-text field of Azure DevOps as plain text — the tags removed, the entities decoded, line breaks kept
// (one per paragraph), at most 3,000 characters; never HTML.
export const maxFeatureText = 3000
const capped = (plain: string) => { const value = plain.replace(/\n{2,}/g, '\n').trim(); return value.length > maxFeatureText ? `${value.slice(0, maxFeatureText - 1).trimEnd()}…` : value }
export const plainFieldText = (html: string | undefined) => capped(editableText(html))
// PIR-196: the Description and the Definition of Done of a Feature — the DoD from the Acceptance Criteria field, else from
// "Feature DoD: …" at the start of the Description (BKL-51: where this app writes it), which the Description then leaves out.
export function featureTexts(item: Pick<AzureWorkItem, 'description' | 'acceptanceCriteria'>): { description: string; dod: string } {
  const criteria = plainFieldText(item.acceptanceCriteria)
  const parts = splitDoD(editableText(item.description))
  return { description: capped(criteria || !parts.dod ? editableText(item.description) : parts.rest), dod: criteria || capped(parts.dod) }
}
export function meetingFeatures(rows: readonly { item: AzureWorkItem; epic?: AzureWorkItem; movedTo?: string; wasIn?: string[] }[], discussionOf: (key: string) => Discussion | undefined, setup: PiFormSetup, start: string, pi: string): MeetingFeature[] {
  return rows.map(({ item, epic, movedTo, wasIn }) => {
    const texts = featureTexts(item)
    const onHold = hasTag(item.tags, 'on hold')
    const base = { ...(texts.description ? { description: texts.description } : {}), ...(texts.dod ? { dod: texts.dod } : {}), ...(onHold ? { onHold } : {}), id: item.id, title: item.title, epic: epic ? epic.title || `#${epic.id}` : '', ...(epic ? { epicId: epic.id } : {}), assignedTo: item.assignedTo, state: item.state, ...(closedOn(item) ? { closedDate: closedOn(item) } : {}), ...(item.createdDate ? { createdDate: item.createdDate } : {}), ...(isAdhocTask(item.tags ?? '') ? { adhoc: true } : {}), ...(movedTo ? { movedTo, wasIn: [...(wasIn ?? [])] } : {}) }
    const entry = discussionOf(item.key)
    if (entry?.state === 'error') return { ...base, status: 'error', error: entry.error }
    if (entry?.state !== 'done') return { ...base, status: 'unread' }
    const comment = latestReviewFor(commentsFrom(entry.comments, start).comments, pi)
    if (!comment) return { ...base, status: 'none' }
    const split = reviewSplit(comment.text, setup)
    const review: MeetingReview = {
      author: comment.author, date: formatDateTime(shownDateOf(comment)), from: split.from,
      learnings: split.learnings ?? '', struggles: split.struggles ?? '', move: moveLabel(split), ...(split.moveValue ? { moveValue: split.moveValue } : {}), movePi: split.movePi ?? '',
      ...(split.from === 'Headings' && split.moveValue === 'Yes' && split.moveRest ? { moveReason: split.moveRest } : {}),
      mode: reviewModeLabel(split), ...(split.reviewMode ? { reviewMode: split.reviewMode } : {}), remarks: split.remarks ?? '',
      fields: customFields(setup).map((field) => ({ label: field.label, text: split.extra?.[field.id] ?? '' })).filter((field) => field.text), text: comment.text,
      ...(split.reviewShow ? { show: split.reviewShow } : {}),
      formValues: setup.fields.map((field) => ({ id: field.id, label: field.label, text: field.id === 'move' ? moveLabel(split) : field.id === 'review' ? reviewModeLabel(split) : field.id === 'learnings' || field.id === 'struggles' || field.id === 'remarks' ? split[field.id] ?? '' : split.extra?.[field.id] ?? '' })),
    }
    return { ...base, status: 'reviewed', review }
  })
}

// ---- the slides ----
export type { SlideKind } from './piMeetingSlides.ts'
// PIR-104: titlePage — the title slide of the title-page fields: the Org name above the PI name (each left out when empty;
// title is then what the overview and the slide's label name it).
// PIR-112: parts — the blocks of the body with their heights in px (flowSlides), for the PowerPoint deck.
// PIR-182: section and item — the slide's identity for the arrangement (piMeetingArrange.ts; derived from kind and title
// when not set).
export interface Slide { kind: SlideKind; eyebrow: string; title: string; body: string; titlePage?: { org: string; name: string }; parts?: { html: string; height: number }[]; section?: string; item?: string }
// PIR-41: the order of the slides — one list (Summary first, then the Features to discuss in
// the meeting, then all other Features, then the Themes). PIR-51…PIR-57: the executive slides
// after the Summary and before Discuss during Meeting. PIR-86…PIR-89: with presenting teams,
// the Agenda after the Title, and the team sections ('team': each team's divider, then its Discuss during Meeting and
// reviewed Features; then Other Features) after the executive slides, in place of the PI-wide Discuss and reviewed
// slides. Without teams both are empty. PIR-96…PIR-98: the teams are
// Groups; with groups the Features per group slide right after the Agenda ('groups'). PIR-106: this is the
// default order — the Meeting presentation setup may rearrange and hide the kinds (piMeetingSlides.ts).
export const slideOrder: readonly SlideKind[] = defaultSlideOrder
// PIR-195: a Feature to discuss in the meeting — its advice shows the Learnings, the Struggles or both.
const isDiscuss = (feature: MeetingFeature) => discussed(feature.review)
const reviewed = (meeting: Meeting) => meeting.features.filter((feature) => feature.status === 'reviewed')
const notReviewed = (meeting: Meeting) => meeting.features.filter((feature) => feature.status !== 'reviewed')
const noEpic = 'No Epic'
const epicName = (feature: MeetingFeature) => feature.epic || noEpic
const epicKey = (feature: MeetingFeature) => feature.epicId != null ? `#${feature.epicId}` : feature.epic ? `name:${feature.epic}` : ''
// PIR-62: by Epic in the chosen order (Epic ID ascending by default, or most Features first; "No Epic" last), then by ID.
const epicOrderOf = (meeting: Meeting) => { const rank = epicRank(meeting.features, (meeting.settings ?? defaultMeetingSettings()).epicOrder); return (a: MeetingFeature, b: MeetingFeature) => rank(a) - rank(b) || a.id - b.id }

interface Counts { features: number; reviewed: number; none: number; unread: number; yes: number; no: number; partly: number; noMove: number; discuss: number; offline: number; noMode: number; nextPis: Map<string, number> }
export function meetingCounts(features: readonly MeetingFeature[]): Counts {
  const counts: Counts = { features: features.length, reviewed: 0, none: 0, unread: 0, yes: 0, no: 0, partly: 0, noMove: 0, discuss: 0, offline: 0, noMode: 0, nextPis: new Map() }
  for (const feature of features) {
    const review = feature.review
    if (feature.status !== 'reviewed' || !review) { if (feature.status === 'none') counts.none += 1; else counts.unread += 1; continue }
    counts.reviewed += 1
    if (review.moveValue === 'Yes') { counts.yes += 1; const next = review.movePi || 'the next PI (not named)'; counts.nextPis.set(next, (counts.nextPis.get(next) ?? 0) + 1) } else if (review.moveValue === 'No') counts.no += 1; else if (review.moveValue === 'Partly') counts.partly += 1; else counts.noMove += 1
    // PIR-195: discussed — a value that shows the Learnings or the Struggles; offline — Review Offline (no Feature slide).
    if (discussed(review)) counts.discuss += 1; else if (offline(review)) counts.offline += 1; else counts.noMode += 1
  }
  return counts
}

// PIR-195: the detail of the Review Offline tile — that its Features are listed without a slide, and how many gave no advice.
const offlineDetail = (counts: Counts, listed: string) => [counts.offline ? listed : '', counts.noMode ? `${counts.noMode} not given` : ''].filter(Boolean).join('; ')
// PIR-58: the values of the placeholders {PI} {date} {time} {builtBy} {team} — the date and time as built (builtAt is
// "26 Nov 2026, 14:30 CET"), the builder's display name, the team of the settings (else the meeting's).
export function meetingValues(meeting: Pick<Meeting, 'pi' | 'builtAt' | 'builtBy' | 'settings' | 'team'>) {
  const at = meeting.builtAt.indexOf(', ')
  return { pi: meeting.pi, date: at < 0 ? meeting.builtAt : meeting.builtAt.slice(0, at), time: at < 0 ? '' : meeting.builtAt.slice(at + 2), builtBy: displayName(meeting.builtBy), team: (meeting.settings?.team || meeting.team || '').trim() }
}
const settingsOf = (meeting: Meeting) => meeting.settings ?? defaultMeetingSettings()
// PIR-104: a title-page field with the placeholders filled (plain text — escaped where it is written).
export const titleField = (meeting: Meeting, key: 'orgName' | 'piTitle' | 'qms' | 'author' | 'dept' | 'titleDate') => fillPlaceholders(settingsOf(meeting)[key] ?? '', meetingValues(meeting))
// PIR-58: the title slide from the template — Title and Subtitle with the placeholders filled (then escaped). PIR-104:
// with the title page in use, the PI name and number (else the Org name, else the built-in title).
export const meetingSlideTitle = (meeting: Meeting) => usesTitlePage(settingsOf(meeting)) ? titleField(meeting, 'piTitle') || titleField(meeting, 'orgName') || meetingTitle(meeting.pi) : fillPlaceholders(settingsOf(meeting).title, meetingValues(meeting)) || meetingTitle(meeting.pi)
// PIR-105: the centre text of the footer (optional) and its right corner, the Org name (empty: nothing there).
export const meetingFooter = (meeting: Meeting) => fillPlaceholders(settingsOf(meeting).footer, meetingValues(meeting))
export const meetingFooterOrg = (meeting: Meeting) => titleField(meeting, 'orgName')
// PIR-64: the title slide fits its canvas — the title at most 3 lines, the subtitle 2, each paragraph clamped (the full
// text in a title). PIR-104: with the title page, the Org name (1 line) and the PI name (2 lines) in the header, then QMS
// (2 lines), Author, Dept and Date (1 line each), each left out when empty.
// PIS-12: "Conducted by {name}" on the first slide of the full deck — only for a deck built by Conduct PI Meeting or Download
// .pptx (meeting.conductedBy is set by those builds alone), never for an unknown name or a scoped Review, and not when the
// title slide already shows the name through a field of the template (a Subtitle, Author, Dept … holding {builtBy}).
export function conductedLine(meeting: Meeting): string {
  const name = meeting.conductedBy?.trim() ? displayName(meeting.conductedBy) : '' // PIR-43: display name only, no e-mail address or id, also in the template path
  if (!name || name === unknownName || meeting.only) return ''
  const page = usesTitlePage(settingsOf(meeting))
  const shown = [page ? '' : fillPlaceholders(settingsOf(meeting).subtitle, meetingValues(meeting)), ...(page ? (['qms', 'author', 'dept', 'titleDate'] as const).map((key) => titleField(meeting, key)) : [])]
  return shown.some((value) => value.toLowerCase().includes(name.toLowerCase())) ? '' : `Conducted by ${name}`
}
// PIR-93: said on the first slide and on the Summary: the counts may be too low.
const uncheckedText = (count: number) => `Not complete: ${plural(count, 'Feature', 'Features')} now in a later PI ${count === 1 ? 'was' : 'were'} not checked for a move out of this PI and ${count === 1 ? 'is' : 'are'} left out of every count.`
const titleSlide = (meeting: Meeting): Slide[] => {
  const unread = meeting.features.filter((feature) => feature.status === 'unread' || feature.status === 'error').length
  const page = usesTitlePage(settingsOf(meeting))
  const subtitle = page ? '' : fillPlaceholders(settingsOf(meeting).subtitle, meetingValues(meeting))
  const clamped = (className: string, value: string, max: number, font: number) => { const need = wrapLines(value, contentWidth, font), shown = Math.min(max, need); return `<p class="${className}${className ? ' ' : ''}${clampClass(shown)}"${titleAttr(value, need > shown)}>${text(value)}</p>` }
  const qms = page ? titleField(meeting, 'qms') : '', conducted = conductedLine(meeting)
  const meta = page ? ([['Author', titleField(meeting, 'author')], ['Dept', titleField(meeting, 'dept')], ['Date', titleField(meeting, 'titleDate')]] as const).filter(([, value]) => value) : []
  const metaHtml = meta.length ? `<dl class="title-meta">${meta.map(([label, value]) => `<div><dt>${label}</dt><dd class="${clampClass(1)}"${titleAttr(value, wrapLines(value, contentWidth - 120, 18) > 1)}>${text(value)}</dd></div>`).join('')}</dl>\n` : ''
  return [{ kind: 'title', eyebrow: 'PI REVIEW', title: meetingSlideTitle(meeting), ...(page ? { titlePage: { org: titleField(meeting, 'orgName'), name: titleField(meeting, 'piTitle') } } : {}), body: `${subtitle ? clamped('lead subtitle', subtitle, 2, 20) : ''}${qms ? clamped('lead qms', qms, 2, 20) : ''}${metaHtml}${conducted ? clamped('lead conducted-by', conducted, 1, 20) : ''}
${clamped('', `A snapshot of the PI reviews at that moment: it does not update. Only the comments headed “Feature Review for ${meeting.pi}” and written on or after ${formatDate(meeting.start)} (when PI Review starts) count.`, 3, 15)}${meeting.uncheckedMoves ? clamped('warning', uncheckedText(meeting.uncheckedMoves), 2, 15) : ''}${unread ? clamped('warning', `${plural(unread, 'Discussion was', 'Discussions were')} not read when it was built: ${unread === 1 ? 'that Feature is' : 'those Features are'} listed as not reviewed.`, 2, 15) : ''}
${clamped('muted keys', 'Keys: → or Space next, ← back, Home first, End last, O the slide overview. Print: one 16:9 slide a page.', 2, 15)}` }]
}
// PIR-203: whether a kind is in this deck — in its kinds (a scoped Review only its own), not hidden in the setup unless
// shown again for this PI in Conduct (a person's section for the sections per person), and not hidden there as a whole.
// PIR-282: Team dividers and Releases per team has a section per team ("teamflow:<name>") — it is shown while one of them is.
export function kindShown(meeting: Meeting, kind: SlideKind): boolean {
  if (!deckKinds(meeting).includes(kind)) return false
  const arrangement = meeting.arrangement, section = `kind:${kind}`
  if (kind === 'group-flow') {
    const bySetup = setupHiddenKinds(meeting).includes(kind)
    return groupSections(meeting).some((group) => { const id = teamFlowSection(group); return !arrangement?.hidden.includes(id) && (!bySetup || Boolean(arrangement?.shown.includes(id))) })
  }
  if (arrangement?.hidden.includes(section)) return false
  return !setupHiddenKinds(meeting).includes(kind) || Boolean(arrangement?.shown.some((id) => id === section || (kind === 'team' && id.startsWith('person:'))))
}
const summarySlide = (meeting: Meeting): Slide[] => {
  const counts = meetingCounts(meeting.features)
  const next = [...counts.nextPis].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([pi, count]) => `${count} to ${pi}`).join(', ')
  return flowSlides('summary', 'SUMMARY', 'Summary', [tiles([
    { label: 'Features in the PI', value: String(counts.features) },
    { label: 'Reviewed', value: String(counts.reviewed), detail: `${counts.none + counts.unread} not reviewed${counts.unread ? ` (${counts.unread} Discussion${counts.unread === 1 ? '' : 's'} not read)` : ''}` },
    { label: 'Move to next PI: Yes', value: String(counts.yes), detail: next || 'none moves' },
    { label: 'Move to next PI: No', value: String(counts.no), detail: `${counts.partly ? `${counts.partly} partly` : ''}${counts.partly && counts.noMove ? ', ' : ''}${counts.noMove ? `${counts.noMove} not given` : ''}` },
    // PIR-203: the texts name the Feature slides only while the sections per person are shown.
    { label: 'Discuss during Meeting', value: String(counts.discuss), detail: kindShown(meeting, 'team') ? 'one slide each, next' : '' },
    { label: 'Review Offline', value: String(counts.offline), detail: offlineDetail(counts, kindShown(meeting, 'team') ? 'listed, no Feature slide' : 'no Feature slide') },
  ]), ...(meeting.uncheckedMoves ? [paragraph('warning', uncheckedText(meeting.uncheckedMoves))] : []), ...(counts.reviewed ? [] : [paragraph('muted', `No Feature has a review on or after ${formatDate(meeting.start)}.`)])])
}
const epicSlides = (meeting: Meeting): Slide[] => {
  // PM-21: a row per Epic by its ID (the executive slides' key, piMeetingData.ts), its title as the label — two Epics with
  // the same title stay two rows, each with its own Product Owner.
  const groups = new Map<string, MeetingFeature[]>()
  for (const feature of [...meeting.features].sort(epicOrderOf(meeting))) { const key = epicKey(feature); groups.set(key, [...(groups.get(key) ?? []), feature]) }
  if (groups.size < 2) return []
  const rows = [...groups.values()].map((features) => ({ epic: epicName(features[0]), owner: ownerOfEpic(meeting, features[0].epicId), counts: meetingCounts(features) }))
  // PIR-68: with Product Owners set, their column after the Epic (the widths still add up to the slide's).
  const po = showsOwners(meeting)
  const heads = [{ label: 'Epic', width: po ? 22 : 30 }, ...(po ? [{ label: 'Product Owner', width: 15 }] : []), ...['Features', 'Reviewed', 'Not reviewed', 'Move: Yes', 'Move: No', 'Discuss', 'Offline'].map((label) => ({ label, width: po ? 9 : 10, num: true }))]
  return flowSlides('summary-epics', 'SUMMARY', 'Summary by Epic', [table({ label: 'Summary by Epic', columns: heads, rows: rows.map(({ epic, owner, counts }) => [cellOf(epic), ...(po ? [cellOf(owner || '—')] : []), ...[counts.features, counts.reviewed, counts.none + counts.unread, counts.yes, counts.no, counts.discuss, counts.offline].map((value) => cellOf(value))]) })])
}
// PIR-44: one Feature's review — ID, Title, Epic, Assigned to, State; Learnings and Struggles; Move to next PI with the
// reason; the Review meeting advice, Additional Remarks and the fields added in PI Review Setup; when and by whom.
// PIR-65: as blocks — a long review runs on to "(n of N)" slides, Learnings and Struggles side by side on each.
// PIR-100: the Learnings on their light green and the Struggles on their light red background (the settings' colours).
// PIR-102: the Team (the owner first, each with the hours booked in the PI) after the facts; PIR-103: the members' Story
// reviews after the owner's review, each under the member's name. PIR-99: person — the heading of a person's run of
// Feature slides (group sections only), on its first slide.
const factWidth = (count: number) => (contentWidth - 32 * (count - 1)) / count
function facts(list: { label: string; value: string }[], className: string, max: number): Block {
  const width = factWidth(list.length)
  let most = 1
  const html = list.map(({ label, value }) => { const shown = value || '—', need = wrapLines(shown, width, 15), use = Math.min(max, need); most = Math.max(most, use); return `<div><dt>${text(label)}</dt><dd class="${clampClass(use)}"${titleAttr(shown, need > use)}>${text(shown)}</dd></div>` }).join('')
  // PM-14: four facts (with a Product Owner) on four columns — the width each was measured at — not wrapped to a row the
  // layout never counted.
  return fixed(`<dl class="${className}${list.length === 4 ? ' n4' : ''}">${html}</dl>`, 16 + 20 * most)
}
const hoursText = (hours: number | null) => hours == null ? '— h' : `${formatNumber(hours, { maxDecimals: 1 })} h`
// PIR-102: "Team · hours in the PI  Rita Gomez (owner) 40 h · Ken Ito 12 h", at most two lines (the whole list in a title).
// PIR-112: the Team as one line of text (also the {Team} of the PowerPoint deck).
export const teamText = (team: readonly TeamMember[]) => team.map((member) => `${member.name}${member.owner ? ' (owner)' : ''} ${hoursText(member.hours)}`).join(' · ')
// PIR-152, PIR-157: when the PI starts before the cut-off of the Historical hours, the Team line says which earlier hours
// are in it: "Team · hours in the PI (before Nov 2026: only Historical hours mapped to this Feature)".
export const teamNote = (from: string) => `before ${monthLabel(from)}: only Historical hours mapped to this Feature`
export const teamLabel = (from?: string) => from ? `Team · hours in the PI (${teamNote(from)})` : 'Team · hours in the PI'
export function teamBlock(team: readonly TeamMember[], from?: string): Block {
  const label = teamLabel(from), plain = `${label} ${teamText(team)}`
  return paragraph('team', plain, { font: 14, lineHeight: 20, max: 2, html: `<strong>${text(label)}</strong> ${team.map((member) => `<span class="member">${text(member.name)}${member.owner ? ' <small>(owner)</small>' : ''} <span class="num">${text(hoursText(member.hours))}</span></span>`).join(' · ')}` })
}
// PIR-195: show — the parts the advice shows: both side by side, else only the Learnings or only the Struggles across.
const reviewColumns = (learnings: string, struggles: string, className: string, show: ReviewShow | undefined = 'both') =>
  show === 'learnings' ? section(sectionOf('Learnings', lines(learnings), contentWidth, '—', 'learnings'))
    : show === 'struggles' ? section(sectionOf('Struggles', lines(struggles), contentWidth, '—', 'struggles'))
      : columns(sectionOf('Learnings', lines(learnings), columnWidth, '—', 'learnings'), sectionOf('Struggles', lines(struggles), columnWidth, '—', 'struggles'), className)
function storyBlocks(review: StoryReview, show?: ReviewShow): Block[] {
  const suggested = review.from === 'Keywords'
  return [
    paragraph('story-head', `Story review · ${review.author} · #${review.storyId} ${review.storyTitle} · ${review.date}`, { font: 14, lineHeight: 20, max: 1, padding: 6 }),
    reviewColumns(review.learnings, review.struggles, suggested ? 'suggested' : '', show),
    ...(review.remarks ? [section(sectionOf('Additional Remarks', lines(review.remarks), contentWidth))] : []),
  ]
}
function featureBlocks(feature: MeetingFeature, owner = '', person = '', every = false): Block[] {
  const review = feature.review!
  // PIR-409: the preview shows both parts whatever the advice.
  const show = every ? 'both' : showOf(review)
  const suggested = review.from === 'Keywords'
  const full = (label: string, value: string) => section(sectionOf(label, lines(value), contentWidth))
  return [
    ...(person ? [paragraph('person', person, { font: 14, lineHeight: 20, max: 1, padding: 8 })] : []),
    // PIR-92: a Feature moved to a later PI says so first.
    ...(feature.movedTo ? [paragraph('moved', movedLabel(feature.movedTo), { font: 14, lineHeight: 20, max: 1, padding: 6 })] : []),
    facts([{ label: 'Epic', value: epicWithId(feature.epicId, feature.epic, noEpic) }, ...(owner ? [{ label: 'Product Owner', value: owner }] : []), { label: 'Assigned to', value: assigneeOf(feature.assignedTo) }, { label: 'State', value: feature.state }], 'facts', 1),
    ...(feature.team?.length ? [teamBlock(feature.team, feature.teamFrom)] : []),
    ...(suggested ? [paragraph('muted', 'Suggested from keywords: the comment has no headings.')] : []),
    ...(review.from === 'None' ? [full('Comment', review.text)] : [
      reviewColumns(review.learnings, review.struggles, suggested ? 'suggested' : '', show),
      facts([{ label: 'Move to next PI', value: review.move }, { label: 'Review meeting', value: review.mode }], 'facts wide', 2),
      ...(review.remarks ? [full('Additional Remarks', review.remarks)] : []),
      ...review.fields.map((field) => full(field.label, field.text)),
    ]),
    paragraph('byline', `Review by ${displayName(review.author)}, ${review.date}`, { font: 14, lineHeight: 20, max: 1 }),
    ...(feature.storyReviews ?? []).flatMap((story) => storyBlocks(story, show)),
  ]
}
const featureSlides = (kind: SlideKind, eyebrow: string, owner = '', person = '', every = false) => (feature: MeetingFeature): Slide[] => flowSlides(kind, eyebrow, `#${feature.id} ${feature.title}`, featureBlocks(feature, owner, person, every)).map((slide) => ({ ...slide, item: `feature:${feature.id}` }))
// PIR-99: a group's Feature slides by Assigned To — people in name order ("Unassigned" last), within a person today's
// order (Discuss during Meeting first, then the other reviewed Features by Epic); each person's run starts with a small
// heading on its first slide ("Rita Gomez · 2 Features"). The eyebrows count within the group.
// PIR-195: the line of a person's divider listing their Features reviewed offline, by ID ('' without any).
export function reviewedOfflineText(features: readonly MeetingFeature[]): string {
  const list = features.filter((feature) => feature.status === 'reviewed' && offline(feature.review)).sort((a, b) => a.id - b.id)
  return list.length ? `Reviewed offline (no Feature slide): ${list.map((feature) => `#${feature.id} ${feature.title}`).join(' · ')}` : ''
}
// PIR-195: a Feature reviewed offline (Review Offline) has no Feature slide: it is listed on its person's divider.
export function byPersonOrder(meeting: Meeting): MeetingFeature[] {
  const order = epicOrderOf(meeting)
  // PIR-409: in the preview a Feature reviewed offline keeps its slide.
  return reviewed(meeting).filter((feature) => meeting.everyFeature || !offline(feature.review)).sort((a, b) => comparePeople(assigneeOf(a.assignedTo), assigneeOf(b.assignedTo)) || Number(!isDiscuss(a)) - Number(!isDiscuss(b)) || order(a, b))
}
// PIR-158: heading — the small person heading on a person's first slide (PIR-99; not in the sections per person, whose
// divider names the person); prefix — the start of each Feature slide's eyebrow.
function byPersonSlides(meeting: Meeting, opts: { heading?: boolean; prefix?: (feature: MeetingFeature) => string } = {}): Slide[] {
  const sorted = byPersonOrder(meeting), heading = opts.heading ?? true
  const discuss = sorted.filter(isDiscuss).length, perEpic = new Map<string, number>(), perPerson = new Map<string, number>()
  for (const feature of sorted) { if (!isDiscuss(feature)) perEpic.set(epicName(feature), (perEpic.get(epicName(feature)) ?? 0) + 1); perPerson.set(assigneeOf(feature.assignedTo), (perPerson.get(assigneeOf(feature.assignedTo)) ?? 0) + 1) }
  const seen = new Map<string, number>()
  let discussAt = 0, last: string | undefined
  return sorted.flatMap((feature) => {
    const name = assigneeOf(feature.assignedTo), person = heading && name !== last ? `${name} · ${plural(perPerson.get(name) ?? 0, 'Feature')}` : ''
    last = name
    const owner = ownerOfEpic(meeting, feature.epicId), start = opts.prefix?.(feature) ?? '', prefix = start ? `${start} · ` : ''
    if (isDiscuss(feature)) { discussAt += 1; return featureSlides('discuss', `${prefix}DISCUSS DURING MEETING · ${discussAt} OF ${discuss}`, owner, person, meeting.everyFeature)(feature) }
    const epic = epicName(feature), at = (seen.get(epic) ?? 0) + 1
    seen.set(epic, at)
    return featureSlides('reviewed', `${prefix}REVIEWED · ${epic.toUpperCase()}${owner ? ` · PO ${owner.toUpperCase()}` : ''} · ${at} OF ${perEpic.get(epic)}`, owner, person, meeting.everyFeature)(feature)
  })
}
// ---- PIR-86…PIR-89, PIR-96, PIR-97: the groups ----
// A group section: a group (general: General / Misc instead) and its Features of the PI; label: as the Agenda names it.
export interface GroupSection { team?: MeetingGroup; general?: GeneralGroup; label: string; features: MeetingFeature[] }
// PIR-86, PIR-88, PIR-97: the sections in the groups' order — a Feature belongs to the group of its Epic (an Epic is in
// one group only); the Features of the Epics ticked for General / Misc, of the Epics in no group and those without an
// Epic are in General / Misc, always last and only when it has Features. No groups: no sections (General / Misc alone
// makes none).
export function groupSections(meeting: Meeting): GroupSection[] {
  const settings = settingsOf(meeting), groups = settings.teams
  if (!groups.length) return []
  const general = settings.general ?? defaultMeetingSettings().general
  const split = groupedBy(groups, meeting.features, (feature) => feature.epicId), rest = general.include === true ? split.rest : []
  const sections: GroupSection[] = groups.map((team, at) => ({ team, label: groupLabel(team), features: split.groups[at] }))
  return rest.length ? [...sections, { general, label: general.name, features: rest }] : sections
}
// PIR-276, PIR-278: the Features the meeting's sections are made of — all of them, but with groups and General / Misc not
// included (PIR-275) without the Features that fall in General / Misc. The build already leaves them out of the deck's
// Features (piMeetingPrepare.ts, the same leaveOutGeneral), so this only matters for a Meeting made another way.
export const deckFeaturesOf = (meeting: Meeting): MeetingFeature[] => leaveOutGeneral(settingsOf(meeting), meeting.features, (feature) => feature.epicId).kept
// PIR-87: the Agenda slide — the sentence of the template (placeholders filled, then escaped) and the groups as a
// bulleted list in their order, "Name (SHORT)" with a short name, General / Misc last when it has Features. Many groups
// run on to "Agenda (n of N)".
const agendaSlides = (meeting: Meeting): Slide[] => {
  const settings = settingsOf(meeting)
  if (!settings.teams.length) return []
  const sentence = fillPlaceholders(settings.agenda, meetingValues(meeting))
  return flowSlides('agenda', 'AGENDA', 'Agenda', [...(sentence ? [paragraph('big', sentence, { font: 20, lineHeight: 28, max: 3 })] : []), pointList(pointsOf(groupSections(meeting).map((section) => ({ text: section.label })), contentWidth - 28), 'agenda')])
}
// PIR-98, PIR-279: the Features per group slide (In the PI as a pie and a table), right after the Agenda (with groups only).
const groupCountSlides = (meeting: Meeting): Slide[] => featuresPerGroupSlides(meeting, groupSections(meeting))
// ---- PIR-158…PIR-160: the sections ----
// A section per person: the Assigned To (display name, "Unassigned" for none) and their Features of the PI (every
// status — the divider counts them all; only the reviewed ones get Feature slides, PIR-112).
// PM-19: key — the section's identity in the arrangement (personKey of the name, PIR-182): the same rule that groups.
export interface PersonSection { name: string; key: string; features: MeetingFeature[] }
// PM-19: the section of an Assigned To — by personKey (letter case and spaces ignored); no Assigned To keeps
// "person:unassigned", a person whose name is "Unassigned" gets a key of their own.
export function personSectionKey(assignedTo: string | undefined): string {
  if (!assignedTo?.trim()) return personKey(unassigned)
  const key = personKey(assigneeOf(assignedTo))
  return key === personKey(unassigned) ? `${key} (named)` : key
}
// PIR-158: one section per person who is the Assigned To of a Feature of the PI — people in name order (letter case
// ignored), "Unassigned" last (PIR-99). PIR-166: with or without groups.
// PIR-297: features — the Features to take (by default the deck's, deckFeaturesOf); the Learnings and Struggles per person
// give every Feature of themeFeaturesOf, so a person whose Features are all in no team's Epic gets a section there too.
export function personSections(meeting: Meeting, features: readonly MeetingFeature[] = deckFeaturesOf(meeting)): PersonSection[] {
  const byKey = new Map<string, PersonSection>()
  for (const feature of features) { const key = personSectionKey(feature.assignedTo), section = byKey.get(key) ?? { name: assigneeOf(feature.assignedTo), key, features: [] }; section.features.push(feature); byKey.set(key, section) }
  return [...byKey.values()].sort((a, b) => comparePeople(a.name, b.name) || a.key.localeCompare(b.key))
}
// PIR-158: the group of each Feature of the PI (its section, General / Misc for the rest), for the eyebrows and {GroupName}.
export function groupOfFeature(meeting: Meeting): Map<number, GroupSection> {
  const out = new Map<number, GroupSection>()
  for (const section of groupSections(meeting)) for (const feature of section.features) out.set(feature.id, section)
  return out
}
const groupPrefix = (section: GroupSection | undefined) => (section ? section.team ? section.team.short || section.team.name : section.label : '').toUpperCase()
// PIR-158: a person's divider — eyebrow "Assigned To · n of N", the person's name as title, the four numbers of their
// Features as KPI cards (In the PI, Created during the PI, Closed, Carried forward — PIR-98's rules), then Reviewed with
// the number not reviewed, Discuss during Meeting and Review Offline (PIR-195: its Features listed, without a Feature slide), and the groups of their Features; then their
// Feature slides (Discuss during Meeting first, then the reviewed ones by Epic, PIR-99), each eyebrow starting with the
// Feature's group (its short name, else its name). Their Features not reviewed stay in the one "Features not reviewed"
// list (PIR-60 links to it).
function personSlides(meeting: Meeting, section: PersonSection, at: number, total: number, groups: Map<number, GroupSection>): Slide[] {
  const { name, features } = section, counts = meetingCounts(features)
  const notReviewed = counts.none + counts.unread, moved = features.filter((feature) => feature.movedTo).length
  // PIR-409: in the preview the Features reviewed offline have their slides, so they are not listed as without one.
  const offlineLine = meeting.everyFeature ? '' : reviewedOfflineText(features)
  // PIR-166: without groups the divider names the person's Epics (in the chosen Epic order) instead of their groups.
  const sections = groupSections(meeting)
  const labels = sections.length ? sections.filter((group) => features.some((feature) => group.features.includes(feature))).map((group) => group.label) : [...new Set([...features].sort(epicOrderOf(meeting)).map(epicName))]
  const divider = flowSlides('team', `ASSIGNED TO · ${at + 1} OF ${total}`, name, [
    tiles(groupTiles(meeting, features, moved, 'the person')),
    tiles([
      { label: 'Reviewed', value: String(counts.reviewed), detail: notReviewed ? `${notReviewed} not reviewed${shownKinds(meeting.settings).includes('not-reviewed') ? ' — in “Features not reviewed”' : ''}` : 'every Feature' },
      { label: 'Discuss during Meeting', value: String(counts.discuss), detail: counts.discuss ? 'one slide each, next' : '' },
      { label: 'Review Offline', value: String(counts.offline), detail: offlineDetail(counts, meeting.everyFeature ? 'a slide each in this preview' : 'listed below, no Feature slide') },
    ]),
    paragraph('muted', `${sections.length ? 'Teams' : 'Epics'}: ${labels.join(', ')}`, { max: 3 }),
    // PIR-195: the person's Features reviewed offline — listed here, without a Feature slide.
    ...(offlineLine ? [paragraph('offline', offlineLine, { max: 3 })] : []),
  ])
  // PIR-182: the person's section moves and hides as one; the divider and each Feature slide are its items.
  const key = section.key
  return [...divider.map((slide) => ({ ...slide, section: key, item: 'divider' })), ...byPersonSlides({ ...meeting, features }, { heading: false, prefix: (feature) => groupPrefix(groups.get(feature.id)) }).map((slide) => ({ ...slide, section: key }))]
}
// PIR-270: the person sections in the deck's order — without groups by name (personSections); with groups by the first of
// their groups in the groups' order (General / Misc last), then by name. first: the index of that group, by person key.
export function teamSectionOrder(meeting: Meeting): { sections: PersonSection[]; first: Map<string, number> } {
  const first = new Map<string, number>()
  groupSections(meeting).forEach((group, at) => { for (const feature of group.features) { const key = personSectionKey(feature.assignedTo); if (!first.has(key)) first.set(key, at) } })
  const sections = personSections(meeting)
  if (!first.size) return { sections, first }
  return { sections: [...sections].sort((a, b) => (first.get(a.key) ?? Infinity) - (first.get(b.key) ?? Infinity) || comparePeople(a.name, b.name) || a.key.localeCompare(b.key)), first }
}
// PIR-274: the arrangement item of a group divider (the group's name, lower-cased; a group name is at most 60 characters by its setup, PIR-86, so the id stays far under KB-231's 400).
export const groupItem = (group: GroupSection) => `group:${(group.team?.name ?? group.label).trim().toLowerCase()}`
// PIR-271: a group divider — eyebrow "GROUP · n OF N", the group's name, its short name, its Epics (a group's as set up,
// General / Misc those of its Features, "No Epic" last; in the chosen Epic order), its people (name order, "Unassigned"
// last), the people whose section is under an earlier group, and the four counts of PIR-98 only when the setting is on
// (PIR-272). Every value goes through text() (paragraph, tiles).
// PIR-271, PIR-283: the Epics a divider names — a team's as set up (in the chosen Epic order), General / Misc those of its Features, "No Epic" last.
export function groupEpicNames(meeting: Meeting, group: GroupSection): string[] {
  const order = epicOrderOf(meeting)
  const named = (id: number) => meeting.features.find((feature) => feature.epicId === id)?.epic || `#${id}`
  const rank = epicRank(meeting.features, settingsOf(meeting).epicOrder)
  return group.team
    ? [...group.team.epics].sort((a, b) => rank({ epicId: a, epic: '' }) - rank({ epicId: b, epic: '' }) || a - b).map(named)
    : [...new Set([...group.features].sort(order).map(epicName))].sort((a, b) => Number(a === noEpic) - Number(b === noEpic))
}
// PIR-296: the Epics of a team divider of the default flow (PIR-283) with their IDs — "#110 Audits": a team's as set up (in
// the chosen Epic order), General / Misc those of its Features by Epic ID (two Epics of one name are two lines), "No Epic" last.
export function groupEpicLabels(meeting: Meeting, group: GroupSection): string[] {
  const order = epicOrderOf(meeting)
  const named = (id: number) => epicWithId(id, meeting.features.find((feature) => feature.epicId === id)?.epic, noEpic)
  const rank = epicRank(meeting.features, settingsOf(meeting).epicOrder)
  return group.team
    ? [...group.team.epics].sort((a, b) => rank({ epicId: a, epic: '' }) - rank({ epicId: b, epic: '' }) || a - b).map(named)
    : [...new Set([...group.features].sort(order).map((feature) => epicWithId(feature.epicId, feature.epic, noEpic)))].sort((a, b) => Number(a === noEpic) - Number(b === noEpic))
}
export function groupDividerSlides(meeting: Meeting, group: GroupSection, at: number, total: number, earlier: readonly string[]): Slide[] {
  const epics = groupEpicNames(meeting, group)
  const people = [...new Set(group.features.map((feature) => assigneeOf(feature.assignedTo)))].sort(comparePeople)
  return flowSlides('team', `TEAM · ${at + 1} OF ${total}`, group.team?.name ?? group.label, [
    ...(group.team?.short ? [paragraph('big', group.team.short, { font: 20, lineHeight: 28, max: 1 })] : []),
    ...(settingsOf(meeting).groupDividerCounts ? [tiles(groupTiles(meeting, group.features))] : []),
    paragraph('', `Epics: ${epics.join(', ') || 'none'}`, { max: 4 }),
    paragraph('', `People: ${people.join(', ') || 'none'}`, { max: 4 }),
    ...(earlier.length ? [paragraph('muted', `Their section is under an earlier team: ${earlier.join(', ')}`, { max: 3 })] : []),
  ])
}
// PIR-270, PIR-274: the sections per person in their order, each group divider in front of the first person section of its
// group as that section's first item(s); a divider with no person section after it is the last item of the section
// before it. No dividers without groups or in a scoped Review (PIR-181). The HTML deck and the .pptx both use this.
// PIR-282: who draws the team dividers is the setup's choice — with Team dividers and Releases per team shown in the setup,
// the Sections per person draw none, also when a person hides every team's block for one PI in Conduct (hidden stays hidden).
const flowOwnsDividers = (meeting: Meeting): boolean => deckKinds(meeting).includes('group-flow') && !setupHiddenKinds(meeting).includes('group-flow')
export type TeamPart = { divider: Slide[] } | { person: PersonSection; at: number; total: number }
export function teamParts(meeting: Meeting): TeamPart[] {
  const { sections, first } = teamSectionOrder(meeting), groups = meeting.only || !first.size || kindShown(meeting, 'group-flow') || flowOwnsDividers(meeting) ? [] : groupSections(meeting)
  const parts: TeamPart[] = [], waiting: { group: GroupSection; at: number }[] = []
  const dividers = (key: string) => waiting.splice(0).map(({ group, at }) => {
    const earlier = [...new Set(group.features.map((feature) => personSectionKey(feature.assignedTo)).filter((person) => (first.get(person) ?? at) < at))].flatMap((person) => sections.find((section) => section.key === person)?.name ?? []).sort(comparePeople)
    return { divider: groupDividerSlides(meeting, group, at, groups.length, earlier).map((slide) => ({ ...slide, section: key, item: groupItem(group) })) }
  })
  let next = 0
  groups.forEach((group, at) => {
    waiting.push({ group, at })
    for (; next < sections.length && first.get(sections[next].key) === at; next += 1) parts.push(...dividers(sections[next].key), { person: sections[next], at: next, total: sections.length })
  })
  for (; next < sections.length; next += 1) parts.push(...dividers(sections[next].key), { person: sections[next], at: next, total: sections.length })
  if (sections.length) parts.push(...dividers(sections.at(-1)!.key))
  return parts
}
// PIR-282: the kind Team dividers and Releases per team — for each team in the teams' order (General / Misc last) its
// divider and then its Releases slide, the team a section of its own in Conduct ("teamflow:<name>", items "divider" and
// "releases"). Independent of the Sections per person; none without teams (a scoped Review never has the kind).
export const teamFlowSection = (group: GroupSection) => `${teamFlowPrefix}${(group.team?.name ?? group.label).trim().toLowerCase()}`
const teamFlowSlides = (meeting: Meeting): Slide[] => {
  const groups = groupSections(meeting)
  return groups.flatMap((group, at) => { const section = teamFlowSection(group); return [
    ...teamDividerSlides(meeting, group, at, groups.length, groupEpicLabels(meeting, group)).map((slide) => ({ ...slide, section, item: 'divider' })),
    ...teamReleaseSlides(meeting, group, at, groups.length).map((slide) => ({ ...slide, section, item: 'releases' })),
  ] })
}
const teamSlides = (meeting: Meeting): Slide[] => { const groups = groupOfFeature(meeting); return teamParts(meeting).flatMap((part) => 'divider' in part ? part.divider : personSlides(meeting, part.person, part.at, part.total, groups)) }
// PIR-163: Releases per Epic, by group (General / Misc last) then Epic.
const epicReleasesOf = (meeting: Meeting): Slide[] => epicReleaseSlides(meeting, groupSections(meeting))
const why = (feature: MeetingFeature, start: string) => feature.status === 'none' ? `No review headed for this PI since ${formatDate(start)}` : feature.status === 'error' ? 'The Discussion could not be read' : 'The Discussion was not read'
const notReviewedSlides = (meeting: Meeting): Slide[] => {
  const features = notReviewed(meeting).sort(epicOrderOf(meeting)), po = showsOwners(meeting)
  if (!features.length) return [{ kind: 'not-reviewed', eyebrow: 'NOT REVIEWED', title: 'Features not reviewed', body: '<p>None: every Feature of the PI has a review.</p>' }]
  return flowSlides('not-reviewed', `NOT REVIEWED · ${plural(features.length, 'FEATURE')}`, 'Features not reviewed', [table({ label: 'Features not reviewed',
    columns: po ? [{ label: 'ID', width: 8, num: true }, { label: 'Title', width: 28 }, { label: 'Epic', width: 16 }, { label: 'Product Owner', width: 14 }, { label: 'Assigned to', width: 14 }, { label: 'Why', width: 20 }] : [{ label: 'ID', width: 8, num: true }, { label: 'Title', width: 34 }, { label: 'Epic', width: 20 }, { label: 'Assigned to', width: 16 }, { label: 'Why', width: 22 }],
    rows: features.map((feature) => [cellOf(feature.id), featureTitleCell(feature.title, feature.movedTo), cellOf(epicName(feature)), ...(po ? [cellOf(ownerOfEpic(meeting, feature.epicId) || '—')] : []), cellOf(assigneeOf(feature.assignedTo)), cellOf(why(feature, meeting.start))]) })])
}
// PIR-45: the Themes — every Learning, then every Struggle, each with its Feature ID; a "None" answer is left out.
// PIR-247: also the Additional Remarks ('remarks'), for Topics for discussion.
type ThemeKind = 'learnings' | 'struggles' | 'remarks'
export function themeItems(meeting: Meeting, which: ThemeKind): { id: number; text: string; suggested: boolean }[] {
  return reviewed(meeting).sort((a, b) => a.id - b.id).flatMap((feature) => lines(feature.review![which]).filter((line) => !isNoneText(line)).map((line) => ({ id: feature.id, text: line, suggested: feature.review!.from === 'Keywords' })))
}
// PIR-297 (product owner, 17 Dec 2026: "Learnings and Struggles should not be limited to the EPICs tagged to the team"):
// the Features the Learnings and Struggles slides take — every Feature of the meeting and those left out only because their
// Epic is in no team (themeOnly), each once. In a scoped Review both are already only the Features in scope (PIR-181).
export const hasThemes = (feature: MeetingFeature) => feature.status === 'reviewed' && Boolean(feature.review) && (['learnings', 'struggles'] as const).some((which) => lines(feature.review![which]).some((line) => !isNoneText(line)))
export function themeFeaturesOf(meeting: Meeting): MeetingFeature[] {
  const ids = new Set(meeting.features.map((feature) => feature.id))
  return [...meeting.features, ...(meeting.themeOnly ?? []).filter((feature) => !ids.has(feature.id))]
}
const themeSlides = (which: 'learnings' | 'struggles', label: string) => (meeting: Meeting): Slide[] => {
  const items = themeItems({ ...meeting, features: themeFeaturesOf(meeting) }, which)
  if (!items.length) return [{ kind: which, eyebrow: 'THEMES', title: label, body: `<p class="muted">${text(`No ${label.toLowerCase()} were written.`)}</p>` }]
  // PIR-65: each point a row; a long point runs on (its next lines without the Feature ID), the list over "(n of N)".
  // PIR-100: each point on the background colour of its kind (Learnings light green, Struggles light red).
  return flowSlides(which, `THEMES · ${plural(items.length, label.slice(0, -1).toUpperCase(), label.toUpperCase())}`, label, [pointList(pointsOf(items.map((item) => ({ text: item.text, prefix: `<span class="fid">#${item.id}</span>`, ...(item.suggested ? { suffix: '<small class="muted">(suggested)</small>', suffixText: '(suggested)' } : {}) })), contentWidth - 88), `themes tone tone-${which}`)])
}
// PIR-199: Learnings and Struggles per person — one or two slides per Assigned To (the sections of PIR-158) whose reviewed
// Features have a Learning or a Struggle. PIR-201: one table per slide — columns Point and Features, a heading row
// Learnings, a row per Learning on its colour, a heading row Struggles, a row per Struggle on its colour (PIR-100); the
// Features cell holds the titles of the person's Features in which the point is written, by Feature ID, joined with ", ".
// At most two slides per person: what does not fit is cut from the end of the longer list and named in its last row.
export const themeKey = (line: string) => line.replace(/\s+/g, ' ').trim().replace(/[.;:!]+$/, '').trim().toLowerCase()
// PIR-202: points of similar wording are one point. A point joins the first earlier point of its list when it is the same
// point (themeKey), or when all hold: both have at least 12 letters and digits; their similarity (QV-29: the share of
// letter pairs both have) is 80 % or more against the first spelling of the earlier point; the same numbers in the same
// order; the same number of negation words. The 80 % is fixed.
export const themeSimilarity = 0.8, themeMinLetters = 12
const lettersOf = (key: string) => key.replace(/[^\p{L}\p{N}]+/gu, '').length
const numbersOf = (key: string) => (key.match(/\d+/g) ?? []).join(' ')
const negations = new Set(['no', 'not', 'never', 'none', 'without', 'cannot'])
const negationsOf = (key: string) => key.split(/[^\p{L}\p{N}'’]+/u).filter((word) => negations.has(word) || /n['’]t$/.test(word)).length
export function similarThemes(a: string, b: string): boolean {
  const x = themeKey(a), y = themeKey(b)
  if (x === y) return true
  return lettersOf(x) >= themeMinLetters && lettersOf(y) >= themeMinLetters && numbersOf(x) === numbersOf(y) && negationsOf(x) === negationsOf(y) && similarity(x, y) >= themeSimilarity
}
// text — the first spelling; ids — the Features of the point, by ID; titles — their titles in that order; suggested —
// every copy is a keyword guess.
export interface GroupedTheme { text: string; ids: number[]; titles: string[]; suggested: boolean }
export function groupedThemes(features: readonly MeetingFeature[], which: ThemeKind): GroupedTheme[] {
  const groups: { first: string; keys: Set<string>; text: string; ids: number[]; suggested: boolean }[] = []
  for (const item of themeItems({ features: [...features] } as Meeting, which)) {
    const key = themeKey(item.text)
    // The same point first (also the spelling of a point that joined), then the first earlier point of similar wording.
    const found = groups.find((group) => group.keys.has(key)) ?? groups.find((group) => similarThemes(group.first, key))
    if (!found) groups.push({ first: key, keys: new Set([key]), text: item.text.trim(), ids: [item.id], suggested: item.suggested })
    else { found.keys.add(key); if (!found.ids.includes(item.id)) found.ids.push(item.id); found.suggested &&= item.suggested }
  }
  const titleOf = new Map(features.map((feature) => [feature.id, feature.title.trim() || `#${feature.id}`]))
  return groups.map(({ text: first, ids, suggested }) => { const sorted = [...ids].sort((a, b) => a - b); return { text: first, ids: sorted, titles: sorted.map((id) => titleOf.get(id) ?? `#${id}`), suggested } })
}
export const personThemeMax = 2
// PIR-201: where the points cut from a list are — the Feature slides while the sections per person are shown, else the
// Learnings (Struggles) slides while that kind is shown, else nowhere named.
export function moreThemesText(meeting: Meeting, which: 'learnings' | 'struggles', more: number): string {
  return `+ ${more} more${kindShown(meeting, 'team') ? ' — on the Feature slides' : kindShown(meeting, which) ? ` — on the ${which === 'learnings' ? 'Learnings' : 'Struggles'} slides` : ''}`
}
const themeColumns = [{ label: 'Point', width: 58, lines: 4 }, { label: 'Features', width: 42, lines: 4 }]
const spanCell = (label: string): Cell => ({ html: text(label), plain: label, span: true })
// PIR-247: label — the table's name (Topics for discussion); the Additional Remarks on white.
// PIR-296: withIds — the Features cell names each Feature by its ID and title ("#204 Title, #210 Title"; Topics for discussion).
const featuresText = (item: GroupedTheme, withIds: boolean) => withIds ? item.ids.map((id, at) => { const title = item.titles[at]; return title === `#${id}` ? title : `#${id} ${title}` }).join(', ') : item.titles.join(', ')
function themeTable(meeting: Meeting, name: string, lists: { which: ThemeKind; label: string; items: readonly GroupedTheme[]; more: number }[], label = 'Learnings and Struggles of', withIds = false): Block {
  const rows: Cell[][] = [], rowClass: string[] = []
  for (const { which, label, items, more } of lists) {
    if (!items.length && !more) continue
    rows.push([spanCell(label)]); rowClass.push('')
    for (const item of items) {
      rows.push([{ html: `${text(item.text)}${item.suggested ? ' <small class="muted">(suggested)</small>' : ''}`, plain: `${item.text}${item.suggested ? ' (suggested)' : ''}` }, cellOf(featuresText(item, withIds))])
      rowClass.push(which === 'remarks' ? '' : `tone-${which}`)
    }
    if (more && which !== 'remarks') { rows.push([cellOf(moreThemesText(meeting, which, more)), cellOf('')]); rowClass.push(`tone-${which} more`) }
  }
  return table({ label: `${label} ${name}`, className: 'person-themes', columns: themeColumns, rows, rowClass })
}
export function personThemeSlides(meeting: Meeting): Slide[] {
  const sections = personSections(meeting, themeFeaturesOf(meeting)).map((section) => ({ section, learnings: groupedThemes(section.features, 'learnings'), struggles: groupedThemes(section.features, 'struggles') })).filter((entry) => entry.learnings.length || entry.struggles.length)
  if (!sections.length) return [{ kind: 'person-themes', eyebrow: 'LEARNINGS AND STRUGGLES', title: 'Learnings and Struggles per person', body: '<p class="muted">No learnings or struggles were written.</p>' }]
  return sections.flatMap(({ section, learnings, struggles }, at) => {
    let shownL = learnings.length, shownS = struggles.length, slides: Slide[] = []
    for (;;) {
      slides = flowSlides('person-themes', `LEARNINGS AND STRUGGLES · ${at + 1} OF ${sections.length}`, section.name, [themeTable(meeting, section.name, [
        { which: 'learnings', label: 'Learnings', items: learnings.slice(0, shownL), more: learnings.length - shownL },
        { which: 'struggles', label: 'Struggles', items: struggles.slice(0, shownS), more: struggles.length - shownS },
      ])])
      if (slides.length <= personThemeMax || (shownL <= 1 && shownS <= 1)) break
      if (shownL >= shownS) shownL -= 1; else shownS -= 1
    }
    return slides.slice(0, personThemeMax).map((slide) => ({ ...slide, item: section.key }))
  })
}
// PIR-246, PIR-247: Topics for discussion — the reviewed Features whose advice means Discuss during Meeting (show 'both',
// PIR-194; never a label match), one table per Assigned To (personSections), each person from a new slide: Learnings,
// Struggles and Additional Remarks grouped as on Learnings and Struggles per person (groupedThemes, themeTable), nothing
// cut — a long table runs on to "(n of N)". One item in Conduct's arrangement (PIR-183), as before.
export const noTopicsText = 'No point was raised in a review whose advice shows Learnings or Struggles.'
export function topicSlides(meeting: Meeting): Slide[] {
  // PIR-246 (changed by PIR-281): the Features whose advice shows the Learnings, the Struggles or both; a Feature's Learnings
  // count only when its advice shows them, its Struggles likewise; no Additional Remarks.
  // PIR-297: every reviewed Feature, also one left out of the deck only because its Epic is in no team (themeFeaturesOf).
  const features = themeFeaturesOf(meeting).filter((feature) => feature.status === 'reviewed' && discussed(feature.review))
  const shows = { learnings: showsLearnings, struggles: showsStruggles }
  const sections = personSections(meeting, features).map((section) => ({ section, lists: ([['learnings', 'Learnings'], ['struggles', 'Struggles']] as const).map(([which, label]) => ({ which, label, items: groupedThemes(section.features.filter((feature) => shows[which](feature.review)), which), more: 0 })) })).filter((entry) => entry.lists.some((list) => list.items.length))
  const item = 'slide:topics for discussion'
  if (!sections.length) return [{ kind: 'topics', eyebrow: 'TOPICS FOR DISCUSSION', title: 'Topics for discussion', body: `<p class="muted">${text(noTopicsText)}</p>`, item }]
  return sections.flatMap(({ section, lists }, at) => flowSlides('topics', `TOPICS FOR DISCUSSION · ${at + 1} OF ${sections.length}`, section.name, [themeTable(meeting, section.name, lists, 'Topics for discussion of', true)]).map((slide) => ({ ...slide, item })))
}
// PIR-204: the Risks slide — one table of the open risks that name a Feature of this PI or no Feature (a risk that names
// only Features of other PIs is left out): Risk, Description, Features (their titles by Feature ID — the title in this
// PI's data, else the one stored with the risk), Recorded by (display name) and Recorded (the day). Rows by the recorder
// in the people order of PIR-158, then the day (oldest first), then the risk's id — REC-16: in the order the managers set
// on the page Risks when they set one; the table runs on without a limit.
export const noRisksText = 'No open risks were recorded for the Features of this PI.'
export function meetingRisks(meeting: Meeting): { title: string; description: string; features: string; by: string; day: string; values: Record<string, string> }[] {
  if (!Array.isArray(meeting.risks)) return []
  const titleOf = new Map(meeting.features.map((feature) => [feature.id, feature.title]))
  const dayOf = (risk: MeetingRisk) => String(risk.at ?? '').slice(0, 10)
  return meeting.risks.filter((risk) => !risk.features.length || risk.features.some((feature) => titleOf.has(feature.id)))
    .map((risk) => ({ risk, by: displayName(risk.by) }))
    .sort((a, b) => meeting.risksOrdered ? 0 : comparePeople(a.by, b.by) || dayOf(a.risk).localeCompare(dayOf(b.risk)) || (a.risk.id ?? '').localeCompare(b.risk.id ?? ''))
    .map(({ risk, by }) => {
      const named = [...new Map(risk.features.map((feature) => [feature.id, feature])).values()].sort((a, b) => a.id - b.id)
      return { title: risk.title.trim(), description: risk.description.trim(), features: named.map((feature) => (titleOf.get(feature.id) ?? feature.title).trim() || `#${feature.id}`).join(', ') || '—', by, day: formatShortDate(dayOf(risk)), values: { ...risk.values } }
    })
}
const riskSlides = (meeting: Meeting): Slide[] => {
  const one = (eyebrow: string, sentence: string): Slide[] => [{ kind: 'risks', eyebrow, title: 'Risks', body: `<p class="muted">${text(sentence)}</p>` }]
  if (meeting.risks === 'not-read') return one('RISKS', meeting.risksNote?.trim() || risksNotRead.noGit)
  const risks = meetingRisks(meeting)
  if (!risks.length) return one('RISKS · 0 OPEN', noRisksText)
  type Row = typeof risks[number]
  // RCF-13: the fields set up for risks, in their order — the title first, then at most five fields (the Description
  // and the Features where they are shown, then the further fields), then Recorded by and Recorded; the fields beyond
  // five are named under the table. Each column's width follows its type; a cell wraps to its full text, up to maxClamp (12) lines (product owner, 14 Dec 2026: "It's getting cut.. Do a proper text wrapping"; until then four lines).
  if (meeting.risksFields) {
    const widthOf: Record<string, number> = { longtext: 30, features: 20, text: 16, adaptive: 12, fixed: 10, person: 12, date: 9, number: 8 }
    const columnsOf = [
      { column: { label: meeting.risksTitle || 'Risk', width: 20, lines: 2 }, cell: (risk: Row) => cellOf(risk.title) },
      ...meeting.risksFields.slice(0, maxRiskSlideFields).map((field) => ({ column: { label: field.label, width: widthOf[field.type] ?? 12, lines: maxClamp, ...(field.type === 'number' ? { num: true } : {}) },
        cell: (risk: Row) => cellOf(field.key === 'description' ? risk.description : field.key === 'features' ? risk.features : risk.values[field.key] || '—') })),
      { column: { label: 'Recorded by', width: 11 }, cell: (risk: Row) => cellOf(risk.by) },
      { column: { label: 'Recorded', width: 9 }, cell: (risk: Row) => cellOf(risk.day) },
    ]
    const sum = columnsOf.reduce((total, entry) => total + entry.column.width, 0)
    const more = meeting.risksMore ?? []
    return flowSlides('risks', `RISKS · ${formatInteger(risks.length)} OPEN`, 'Risks', [table({ label: 'Risks',
      columns: columnsOf.map((entry) => ({ ...entry.column, width: Math.max(1, Math.round(entry.column.width * 100 / sum)) })),
      rows: risks.map((risk) => columnsOf.map((entry) => entry.cell(risk))) }),
    ...(more.length ? [paragraph('muted', `Not on the slide (at most ${maxRiskSlideFields} fields fit): ${more.join(', ')} — see the page Risks.`, { font: 12, lineHeight: 16, max: 2 })] : [])])
  }
  // REC-07: a field set up as hidden is not a column; the other columns share its width.
  const hidden = new Set(meeting.risksHidden ?? [])
  const all = [
    { key: 'title', column: { label: 'Risk', width: 22, lines: 2 }, cell: (risk: typeof risks[number]) => cellOf(risk.title) },
    { key: 'description', column: { label: 'Description', width: 34, lines: maxClamp }, cell: (risk: typeof risks[number]) => cellOf(risk.description) },
    { key: 'features', column: { label: 'Features', width: 22, lines: maxClamp }, cell: (risk: typeof risks[number]) => cellOf(risk.features) },
    { key: 'by', column: { label: 'Recorded by', width: 12 }, cell: (risk: typeof risks[number]) => cellOf(risk.by) },
    { key: 'day', column: { label: 'Recorded', width: 10 }, cell: (risk: typeof risks[number]) => cellOf(risk.day) },
  ].filter((entry) => !hidden.has(entry.key as 'description' | 'features'))
  const total = all.reduce((sum, entry) => sum + entry.column.width, 0)
  return flowSlides('risks', `RISKS · ${formatInteger(risks.length)} OPEN`, 'Risks', [table({ label: 'Risks',
    columns: all.map((entry) => ({ ...entry.column, width: Math.round(entry.column.width * 100 / total) })),
    rows: risks.map((risk) => all.map((entry) => entry.cell(risk))) })])
}
export const slideMakers: Record<SlideKind, (meeting: Meeting) => Slide[]> = {
  title: titleSlide, agenda: agendaSlides, groups: groupCountSlides, summary: summarySlide, 'summary-epics': epicSlides,
  executive: executiveSlides, completion: completionSlides, 'pi-trend': piTrendSlides, repeat: repeatSlides, topics: topicSlides,
  releases: releaseSlides, hours: hoursSlides, utilization: utilizationSlides, trends: trendSlides, 'long-running': longRunningSlides,
  // PIR-88, PIR-158, PIR-166: Discuss during Meeting and the reviewed Features are shown in the sections per person, with
  // or without groups; 'discuss' and 'reviewed' are not kinds of the list (each Feature slide once).
  team: teamSlides, discuss: () => [], reviewed: () => [], 'epic-releases': epicReleasesOf,
  'not-reviewed': notReviewedSlides, learnings: themeSlides('learnings', 'Learnings'), struggles: themeSlides('struggles', 'Struggles'),
  'person-themes': personThemeSlides, tools: toolSlides, insights: insightSlides, risks: riskSlides,
  // PIR-281…PIR-286: the teams' blocks and the Closure slide; PIR-291: the Per-Epic slides.
  'group-flow': teamFlowSlides, closure: (meeting) => closureSlides(meeting, groupSections(meeting), deckFeaturesOf(meeting)), 'epic-pages': (meeting) => epicPageSlides(meeting, meeting.features),
  // PIR-287, PIR-288: the two list slides, the question slides with Focus areas and the Action list come with the
  // meeting's actions (withActions, piMeetingActions.ts) as slides of these kinds — nothing without them.
  improvements: () => [], 'ai-initiatives': () => [], questions: () => [], actions: () => [],
}
// PIR-106: the kinds in the setup's order (the Title always first); PIR-181: a scoped Review only its kinds.
export const deckKinds = (meeting: Meeting): SlideKind[] => completeOrder(meeting.settings?.slideOrder ?? defaultSlideOrder).filter((kind) => !meeting.only || meeting.only.includes(kind))
// PIR-106: the kinds hidden in the setup.
// PIR-203: a meeting without settings follows the default (Sections per person hidden).
export const setupHiddenKinds = (meeting: Meeting): SlideKind[] => hiddenKindsOf(meeting.settings)
// PIR-183: every slide of every kind in the setup's order, the hidden kinds too (what Conduct arranges).
// PIR-255: and the extra slides of the meeting (none by default), each after its kind's slides or at the end.
export const deckSlides = (meeting: Meeting): Slide[] => [...deckKinds(meeting).flatMap((kind) => [...slideMakers[kind](meeting), ...extraAfter(meeting, kind)]), ...extraAtEnd(meeting)]
// PIR-255: the extra slides placed after a kind's slides; those for the end or for a kind not in this deck.
export const extraAfter = (meeting: Meeting, kind: SlideKind): Slide[] => (meeting.extra ?? []).filter((entry) => entry.after === kind).map((entry) => entry.slide)
export const extraAtEnd = (meeting: Meeting): Slide[] => { if (!meeting.extra?.length) return []; const kinds = deckKinds(meeting); return meeting.extra.filter((entry) => entry.after === 'end' || !kinds.includes(entry.after)).map((entry) => entry.slide) }
// PIR-106, PIR-185: the slides shown — in this PI's arrangement (sections and single slides moved and hidden), else in
// the setup's order with the kinds hidden there left out.
export const meetingSlides = (meeting: Meeting): Slide[] => arrangeEntries(deckSlides(meeting), unitOf, meeting.arrangement, setupHiddenKinds(meeting))

// ---- the file ----
// PIR-46: the navigation — ← / →, Space, Page Up / Down, Home / End, O (or the button) for the slide overview, Escape
// closes it; printing shows every slide, one a page. Without JavaScript every slide shows, one after another.
// PIR-64: the slide is a 1280 × 720 canvas; the script only scales it to the window (--scale, letterboxed and centred,
// set through the CSS object model, which the file's policy allows) — nothing reflows when the window changes.
export const meetingScript = `(function () {
  var doc = document, root = doc.documentElement
  var slides = Array.prototype.slice.call(doc.querySelectorAll('.slide'))
  var overview = doc.getElementById('overview'), counter = doc.getElementById('counter')
  var prev = doc.getElementById('prev'), next = doc.getElementById('next'), toggle = doc.getElementById('toggle'), print = doc.getElementById('print')
  var main = doc.querySelector('main'), controls = doc.querySelector('.controls')
  var at = 0
  function fit() { root.style.setProperty('--scale', String(Math.min(window.innerWidth / ${slideWidth}, window.innerHeight / ${slideHeight}))) }
  fit()
  window.addEventListener('resize', fit)
  root.classList.add('js')
  function show(index) {
    at = Math.max(0, Math.min(slides.length - 1, index))
    for (var i = 0; i < slides.length; i++) { slides[i].classList.toggle('current', i === at); if (i === at) slides[i].removeAttribute('aria-hidden'); else slides[i].setAttribute('aria-hidden', 'true') }
    counter.textContent = (at + 1) + ' / ' + slides.length
    prev.disabled = at === 0
    next.disabled = at === slides.length - 1
    try { history.replaceState(null, '', '#' + (at + 1)) } catch (error) { /* file: without history */ }
  }
  // KB-229: while the overview is open the slides and the controls under it are inert — Tab never reaches them.
  function open(on) {
    if (main) main.inert = on
    if (controls) controls.inert = on
    overview.hidden = !on
    toggle.setAttribute('aria-expanded', on ? 'true' : 'false')
    var items = overview.querySelectorAll('button[data-slide]')
    for (var k = 0; k < items.length; k++) { if (k === at) items[k].setAttribute('aria-current', 'true'); else items[k].removeAttribute('aria-current') }
    if (on && items[at]) items[at].focus()
    if (!on) toggle.focus()
  }
  prev.addEventListener('click', function () { show(at - 1) })
  next.addEventListener('click', function () { show(at + 1) })
  toggle.addEventListener('click', function () { open(overview.hidden) })
  print.addEventListener('click', function () { window.print() })
  overview.addEventListener('click', function (event) { var target = event.target.closest('button[data-slide]'); if (target) { show(Number(target.getAttribute('data-slide'))); open(false) } })
  // PIR-60: a number that opens another slide (the first slide of that kind).
  doc.addEventListener('click', function (event) {
    var go = event.target.closest && event.target.closest('button[data-goto]')
    if (go) { for (var j = 0; j < slides.length; j++) if (slides[j].classList.contains('slide-' + go.getAttribute('data-goto'))) { show(j); break } return }
    // PIR-62: a sortable table — its header buttons sort it (ascending, then descending), aria-sort on the header.
    var button = event.target.closest && event.target.closest('table.sortable th button.sort')
    if (!button) return
    var th = button.parentNode, table = th.closest('table'), body = table.tBodies[0], col = Number(button.getAttribute('data-col'))
    var order = th.getAttribute('aria-sort') === 'ascending' ? 'descending' : 'ascending'
    var heads = table.querySelectorAll('thead th')
    for (var h = 0; h < heads.length; h++) heads[h].setAttribute('aria-sort', 'none')
    th.setAttribute('aria-sort', order)
    var rows = Array.prototype.slice.call(body.rows)
    function key(row) { var cell = row.cells[col]; if (!cell) return ''; var value = cell.getAttribute('data-value'); if (value !== null && value !== '' && !isNaN(Number(value))) return Number(value); return value !== null ? value : cell.textContent.trim() }
    rows.sort(function (a, b) { var x = key(a), y = key(b), result = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: 'base' }); return order === 'ascending' ? result : -result })
    for (var r = 0; r < rows.length; r++) body.appendChild(rows[r])
  })
  doc.addEventListener('keydown', function (event) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    var key = event.key, onButton = event.target && event.target.tagName === 'BUTTON'
    if (key === 'Escape' && !overview.hidden) { event.preventDefault(); open(false); return }
    if (key === 'o' || key === 'O') { event.preventDefault(); open(overview.hidden); return }
    if (!overview.hidden || (onButton && (key === ' ' || key === 'Enter'))) return
    if (key === 'ArrowRight' || key === 'PageDown' || key === ' ') show(at + 1)
    else if (key === 'ArrowLeft' || key === 'PageUp') show(at - 1)
    else if (key === 'Home') show(0)
    else if (key === 'End') show(slides.length - 1)
    else return
    event.preventDefault()
  })
  var first = Number((location.hash || '').slice(1))
  show(first >= 1 ? first - 1 : 0)
})()
`
// PIR-64…PIR-67: the styles. Every size is fixed in px on the 1280 × 720 canvas (piMeetingLayout.ts counts with the same
// numbers); a clamped text (class "c lN") shows at most N lines of its line height (--lh). Print: one 16:9 page a slide,
// the colours kept.
export const meetingStyle = `*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
html{color-scheme:light}
body{margin:0;font:15px/21px system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;--lh:21px;color:#1b2430;background:#e9edf2}
.slide{position:relative;display:flex;flex-direction:column;width:${slideWidth}px;height:${slideHeight}px;margin:0 auto 16px;padding:${padTop}px ${padX}px ${padBottom}px;overflow:hidden;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.18)}
.js body{overflow:hidden;background:#2f3640}
.js main{position:fixed;inset:0;overflow:hidden}
.js .slide{display:none;margin:0}
.js .slide.current{display:flex;position:absolute;left:50%;top:50%;transform:translate(-50%,calc(-50% - 4vh)) scale(calc(var(--scale,1) * .92));box-shadow:none}
.slide header{flex:none;margin:0 0 14px}
.eyebrow{margin:0 0 4px;font-size:12px;line-height:16px;letter-spacing:.08em;font-weight:600;color:#56657a;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
h1,h2{display:-webkit-box;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
h1{margin:96px 0 18px;font-size:44px;line-height:52px;max-height:156px;-webkit-line-clamp:3;color:#0b5394}
h2{margin:0;font-size:${titleFont}px;line-height:${titleLineHeight}px;color:#0b5394}
.t1 h2{-webkit-line-clamp:1;max-height:${titleLineHeight}px}
.t2 h2{-webkit-line-clamp:2;max-height:${2 * titleLineHeight}px}
h3{margin:0 0 4px;font-size:13px;line-height:18px;text-transform:uppercase;letter-spacing:.05em;color:#56657a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
h3 small{font-size:11px;text-transform:none;letter-spacing:0}
.slide .body{flex:1 1 0;min-height:0;display:flex;flex-direction:column;gap:${gap}px;overflow:hidden}
.body>*{flex:none;margin:0}
.slide footer{flex:none;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr) minmax(0,1fr);gap:24px;height:32px;margin-top:8px;padding-top:8px;border-top:1px solid #e3e7ec;font-size:12px;line-height:16px;color:#6b778a;white-space:nowrap;overflow:hidden}
.slide footer>span{min-width:0;overflow:hidden;text-overflow:ellipsis}
.slide-number{text-align:left;font-variant-numeric:tabular-nums}
.footer-text{text-align:center}
.footer-org{text-align:right}
.title-page h1{margin:12px 0 18px;max-height:104px;-webkit-line-clamp:2}
.org{margin:72px 0 0;font-size:24px;line-height:32px;--lh:32px;font-weight:600;color:#3b4757}
.qms{font-size:20px;--lh:28px;color:#3b4757}
.title-meta{display:grid;gap:4px;margin:0}
.title-meta div{display:grid;grid-template-columns:96px minmax(0,1fr);gap:16px;align-items:baseline}
.title-meta dt{font-size:12px;line-height:16px;text-transform:uppercase;letter-spacing:.06em;color:#56657a}
.title-meta dd{margin:0;font-size:18px;--lh:24px;color:#1b2430}
.c{display:-webkit-box;-webkit-box-orient:vertical;box-sizing:content-box;overflow:hidden;overflow-wrap:anywhere;line-height:var(--lh);max-height:calc(var(--lh) * var(--n))}
${Array.from({ length: maxClamp }, (_, at) => `.l${at + 1}{--n:${at + 1};-webkit-line-clamp:${at + 1}}`).join('')}
p{margin:0}
.lead{font-size:20px}
.subtitle{font-size:20px;--lh:28px}
.muted{color:#6b778a}
.warning{padding:8px 12px;border-left:4px solid #c27c0e;background:#fff6e5}
.missing{padding:8px 12px;border-left:4px solid #8a96a8;background:#f2f5f8}
.missing strong{font-size:20px;vertical-align:top;margin-right:6px}
.note,.rule{font-size:13px;--lh:18px;color:#56657a}
.rule{font-weight:600}
.byline{font-size:14px;--lh:20px;color:#56657a}
.moved{align-self:flex-start;padding:2px 10px;border:1px solid #c27c0e;border-radius:12px;background:#fff6e5;font-size:14px;--lh:20px;font-weight:600;color:#7a4b00}
.pill{display:inline-block;padding:0 8px;border:1px solid #8a96a8;border-radius:8px;font-size:12px;line-height:18px;font-weight:600;white-space:nowrap}
.pill.overdue{border-color:#b3261e;background:#fdecea;color:#8c1d18}
.pill.due{border-color:#c27c0e;background:#fff6e5;color:#7a4b00}
td .moved,p .moved{display:inline-block;margin-left:6px;padding:0 6px;border-radius:8px;font-size:12px;--lh:16px;line-height:16px;vertical-align:baseline}
.tiles{display:grid;grid-auto-rows:${tileHeight}px;gap:${gap}px;margin:0}
.tiles.n1{grid-template-columns:minmax(0,1fr)}.tiles.n2{grid-template-columns:repeat(2,minmax(0,1fr))}.tiles.n3{grid-template-columns:repeat(3,minmax(0,1fr))}.tiles.n4{grid-template-columns:repeat(4,minmax(0,1fr))}
.tile{height:${tileHeight}px;overflow:hidden;padding:10px 16px;border:1px solid #d5dbe3;border-radius:8px;background:#f7f9fb}
.tile dt{font-size:13px;--lh:18px;color:#56657a}
.tile dd{margin:2px 0 0}
.tile strong{display:block;font-size:30px;line-height:36px;color:#1b2430;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tile small{font-size:12px;--lh:16px;color:#56657a}
table.t{width:100%;table-layout:fixed;border-collapse:collapse;font-size:14px;line-height:${rowLine}px}
table.t th,table.t td{padding:5px 8px;border-bottom:1px solid #e3e7ec;text-align:left;vertical-align:top;--lh:${rowLine}px}
table.t thead th{padding:6px 8px;font-size:12px;line-height:${headLine}px;--lh:${headLine}px;font-weight:600;color:#56657a;background:#f2f5f8}
table.t tbody th{font-weight:600}
table.t .num{text-align:right}
.num{font-variant-numeric:tabular-nums}
${widthStyle()}
.facts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0 32px;margin:0}
.facts.wide{grid-template-columns:repeat(2,minmax(0,1fr))}
.facts.n4{grid-template-columns:repeat(4,minmax(0,1fr))}
.facts dt{margin:0 0 2px;font-size:11px;line-height:14px;text-transform:uppercase;letter-spacing:.05em;color:#56657a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.facts dd{margin:0;font-weight:600;--lh:20px}
.columns{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 ${columnGap}px;align-items:start}
.suggested p,.suggested li{font-style:italic}
.part{margin:0}
.part p{margin:0 0 3px}
.part ul{margin:0;padding-left:20px}
.part li{margin:0 0 3px}
.part li.more,.themes li.more{list-style:none}
.themes{margin:0;padding:0;list-style:none}
.epics{margin:0;padding:0 0 0 22px;list-style:disc}
.epics li{padding:2px 0}
.epics-head{font-weight:700;margin-bottom:4px}
.themes li{padding:5px 0;border-bottom:1px solid #e3e7ec}
.fid{display:inline-block;min-width:64px;font-weight:700;color:#0b5394}
.big{font-size:20px;--lh:28px}
.agenda{margin:0;padding:0 0 0 28px;list-style:disc}
.agenda li{padding:5px 0;font-size:15px}
.agenda li.more{list-style:none}
.person{align-self:flex-start;padding:4px 12px;border-left:4px solid #0b5394;background:#f2f5f8;font-size:14px;--lh:20px;font-weight:600}
.team{font-size:14px;--lh:20px}
.team small{font-size:12px;color:#56657a}
.story-head{padding:3px 0;border-top:1px solid #e3e7ec;font-size:14px;--lh:20px;font-weight:600;color:#3b4757}
table.t tr.group th{padding:6px 8px;background:#eef2f6;font-size:14px;font-weight:700;color:#1b2430;text-align:left}
table.t tr.group th small{font-weight:400;color:#56657a}
.controls{display:none}
.js .controls{display:flex;position:fixed;right:12px;bottom:12px;z-index:2;gap:6px;align-items:center;padding:4px;border:1px solid #d5dbe3;border-radius:8px;background:rgba(255,255,255,.94);box-shadow:0 2px 8px rgba(0,0,0,.18)}
.controls button,#overview button{font:inherit;padding:6px 12px;border:1px solid #c4ccd6;border-radius:6px;background:#fff;color:#1b2430;cursor:pointer}
.controls button:disabled{opacity:.45;cursor:default}
.controls button:focus-visible,#overview button:focus-visible{outline:2px solid #0b5394;outline-offset:2px}
#counter{min-width:64px;text-align:center;font-variant-numeric:tabular-nums}
#overview{position:fixed;inset:0;z-index:3;overflow:auto;padding:24px 32px;background:rgba(233,237,242,.98)}
#overview[hidden]{display:none}
#overview h2{margin-bottom:16px;display:block}
#overview ol{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:16px;margin:0;padding:0;list-style:none}
#overview button{display:flex;flex-direction:column;gap:6px;width:100%;aspect-ratio:16/9;padding:10px 12px;overflow:hidden;text-align:left;border-top:4px solid #0b5394;box-shadow:0 1px 3px rgba(0,0,0,.12)}
#overview button[aria-current="true"]{outline:2px solid #0b5394}
#overview .n{display:block;font-size:12px;color:#56657a}
#overview .t{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:4;overflow:hidden;font-weight:600;color:#0b5394}
@page{size:${slideWidth}px ${slideHeight}px;margin:0}
@media print{html,body,.js body{margin:0;background:#fff;overflow:visible}.js main{position:static;overflow:visible}.slide,.js .slide,.js .slide.current{display:flex;position:relative;left:auto;top:auto;transform:none;margin:0;box-shadow:none;break-inside:avoid;break-after:page;page-break-after:always}.slide:last-of-type{break-after:auto;page-break-after:auto}.controls,.js .controls,#overview{display:none}}
`
// PIR-100: the backgrounds of the Learnings and the Struggles (sections, Themes rows, Topics rows), each colour validated
// again here (#rrggbb and 4.5:1 with the slide text, else the default) — the text on them in the slide text colour.
export function toneStyle(settings: Pick<MeetingSettings, 'learningsColour' | 'strugglesColour'>): string {
  const learnings = safeDiscussionColour(settings.learningsColour, defaultLearningsColour), struggles = safeDiscussionColour(settings.strugglesColour, defaultStrugglesColour)
  return `.tone-learnings,.themes.tone-learnings li,tr.tone-learnings td{background:${learnings}}
.tone-struggles,.themes.tone-struggles li,tr.tone-struggles td{background:${struggles}}
section.tone{padding:8px 12px;border-radius:6px}
.themes.tone li{padding:5px 8px;border-bottom-color:#fff}
.tone h3,.tone .muted,.tone .fid,tr.tone-learnings .fid,tr.tone-struggles .fid{color:#1b2430}
`
}
// PIR-43: the whole file. One self-contained HTML file: the slides (every value through text()), the navigation script
// and the styles inline, the Content-Security-Policy of the interactive HTML file (no request of any kind).
// PIR-167…PIR-173: look — the team's PowerPoint template drawn into the deck (piMeetingHtmlTemplate.ts): its slides (the
// Title, the person dividers, the Feature slides and the closing slide as template pages, every other slide the deck's
// own), its style sheet (classes only) and the footer where the template puts it. Without it the deck keeps its own look.
export interface TemplatePage { template: 'title' | 'divider' | 'feature' | 'closing'; kind: SlideKind | 'closing'; label: string; html: string; footer: boolean }
export interface MeetingLook { style: string; pages: (Slide | TemplatePage)[]; footer: (slideNo: number) => string }
const isTemplatePage = (page: Slide | TemplatePage): page is TemplatePage => 'template' in page
export async function buildMeetingHtml(meeting: Meeting, look?: MeetingLook): Promise<string> {
  const pages = look?.pages ?? meetingSlides(meeting), title = meetingTitle(meeting.pi), total = pages.length
  // PIR-59: the accent colour (validated) in place of the built-in blue; a dark title slide when chosen.
  const accent = accentOf(meeting.settings), dark = settingsOf(meeting).titleTheme === 'dark'
  // PIR-100: the discussion colours — only validated #rrggbb values reach the styles (never the text of the file).
  const tones = toneStyle(settingsOf(meeting))
  const script = inlineScript(meetingScript), style = inlineStyle(`${meetingStyle.replaceAll('#0b5394', accent)}${execStyle(accent)}${tones}${look?.style ?? ''}`)
  // PIR-58: the footer text of the template on every slide, with the slide number n / N.
  const footer = meetingFooter(meeting)
  const [scriptHash, styleHash] = await Promise.all([sha256Base64(script), sha256Base64(style)])
  // PIR-64: the title clamped to the lines it was counted with (the full title in the header's title when cut).
  // PIR-104: the title page — the Org name above the PI name (2 lines), each left out when empty.
  const headOf = (slide: Slide) => slide.titlePage ? `<p class="eyebrow">${text(slide.eyebrow)}</p>${slide.titlePage.org ? `<p class="org ${clampClass(1)}"${titleAttr(slide.titlePage.org, wrapLines(slide.titlePage.org, contentWidth, 24) > 1)}>${text(slide.titlePage.org)}</p>` : ''}${slide.titlePage.name ? `<h1>${text(slide.titlePage.name)}</h1>` : ''}`
    : `<p class="eyebrow">${text(slide.eyebrow)}</p>${slide.kind === 'title' ? `<h1>${text(slide.title)}</h1>` : `<h2>${text(slide.title)}</h2>`}`
  const cutOf = (slide: Slide) => slide.titlePage ? wrapLines(slide.titlePage.name, contentWidth, 44) > 2 : slide.kind === 'title' ? wrapLines(slide.title, contentWidth, 44) > 3 : titleCut(slide.title)
  // PIR-105: no footer on the title slide; on every other slide the slide number n / N at the left corner, the optional
  // centre text and the Org name at the right corner (empty: nothing there).
  const org = meetingFooterOrg(meeting)
  const footerOf = (at: number) => look ? look.footer(at + 1) : `<footer><span class="slide-number">${at + 1} / ${total}</span><span class="footer-text">${text(footer)}</span><span class="footer-org">${text(org)}</span></footer>`
  const labelOf = (page: Slide | TemplatePage) => isTemplatePage(page) ? page.label : page.title
  // PIR-167: a template page — its parts built from the template's parsed values (never its markup), the footer where
  // the template has none of its own.
  const templateSection = (page: TemplatePage, at: number) => `<section class="slide slide-${page.kind} tpl tpl-${page.template}" id="slide-${at + 1}" aria-roledescription="slide" aria-label="${at + 1} of ${total}: ${text(page.label)}">
${page.html}
${page.footer ? `${footerOf(at)}\n` : ''}</section>`
  const slideSection = (slide: Slide, at: number) => `<section class="slide slide-${slide.kind}${slide.titlePage ? ' title-page' : ''}${slide.kind === 'title' && dark ? ' dark' : ''}" id="slide-${at + 1}" aria-roledescription="slide" aria-label="${at + 1} of ${total}: ${text(slide.title)}">
<header class="t${slide.kind === 'title' ? 3 : titleLines(slide.title)}"${titleAttr(slide.titlePage?.name ?? slide.title, cutOf(slide))}>${headOf(slide)}</header>
<div class="body">${slide.body}</div>
${slide.kind === 'title' ? '' : `${footerOf(at)}\n`}</section>`
  const sections = pages.map((page, at) => isTemplatePage(page) ? templateSection(page, at) : slideSection(page, at)).join('\n')
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${publishCsp(scriptHash, styleHash)}">
${meetingMetas}<title>${text(title)} · ${text(meeting.builtAt)}</title>
<style>${style}</style>
</head>
<body>
<main>
${sections}
</main>
<nav id="overview" hidden aria-label="Slide overview"><h2>Slides</h2><ol>${pages.map((page, at) => `<li><button type="button" data-slide="${at}"><span class="n">${at + 1}</span><span class="t">${text(labelOf(page))}</span></button></li>`).join('')}</ol></nav>
<div class="controls" role="toolbar" aria-label="Slides"><button type="button" id="prev" aria-label="Previous slide">‹</button><span id="counter" aria-live="polite">1 / ${total}</span><button type="button" id="next" aria-label="Next slide">›</button><button type="button" id="toggle" aria-expanded="false" aria-controls="overview">Overview</button><button type="button" id="print">Print</button></div>
<script>${script}</script>
</body>
</html>
`
}

// PIR-189 (KB-173): the file's style sheet for one slide shown in the app (a shadow root, src/components/PiMeetingDeck.tsx):
// the page rules (html, body: the file's font, text colour and light colour scheme) apply to the stage that holds the
// slide. A rule is matched at the start of the sheet, after a rule or after a line break — the sheet has one rule per
// line (before, a rule after a line break was missed, so the slide's text took the app's text colour: light on the white
// slide in the dark theme). The stage first drops every value it would inherit from the app (all: initial), so nothing
// of the page around reaches a slide.
export const meetingStageStyle = (fileStyle: string) => `.stage{all:initial;display:block}\n${fileStyle.replace(/(^|[{}\s])(?:html|body)\{/g, '$1.stage{')}`

// PIR-47: a file of this app version — it starts with exactly the head written above, and its policy allows only this
// version's navigation script (by its hash) or that of an earlier released version (earlierMeetingScriptHashes, PIR-47)
// — so a file changed in Git cannot run code of its own when it is opened from the app. Anything else is only downloaded.
// PM-61 (KB-198; SM-272, SM-431): and it holds no markup that navigates or loads anything, which the policy does not stop
// (a meta refresh, a link): no element of navigatingTags, no attribute of navigatingAttributes, no meta element but the
// five of the head. The app writes none of them (every text is escaped, pictures are data: URIs in the style sheet).
const navigatingTags = /^<(?:a|area|base|link|iframe|frame|frameset|object|embed|form|img|image|picture|video|audio|source|track|portal|use|applet)\b/i
const navigatingAttributes = /[\s"'/](?:href|xlink:href|src|srcset|srcdoc|action|formaction|data|ping|poster|background)\s*=/i
// PIR-47: the navigation script of earlier released versions, by the exact hash of its inline script, so meetings saved by
// them still open from the app after the script changed. Only known-good scripts of this app are listed (each computed
// from the meetingScript of its release, never taken from a file); a file with any other hash is still only downloaded.
export const earlierMeetingScriptHashes: readonly string[] = [
  // v14.25.0 … v14.30.1 (the same script at each of those release tags): before the overview made the slides inert (KB-229).
  '4saxr07XuBR7TtP1dns47VFKKXtLEdlAR+I7Ypvs1QI=',
]
const meetingMetas = `<meta name="viewport" content="width=device-width, initial-scale=1">\n<meta name="referrer" content="no-referrer">\n<meta name="generator" content="Demand Planning Hub — PI Review Meeting">\n`
export async function isMeetingHtml(html: string): Promise<boolean> {
  const hashes = [await sha256Base64(inlineScript(meetingScript)), ...earlierMeetingScriptHashes]
  const head = hashes.map((hash) => `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${hash}'; style-src 'sha256-`).find((entry) => html.startsWith(entry))
  if (!head || !/^[A-Za-z0-9+/]{43}='; img-src data:; base-uri 'none'; form-action 'none'">\n/.test(html.slice(head.length))) return false
  // PT-21: the other three meta elements exactly as the app writes them, so none can be a refresh in disguise (an entity
  // in http-equiv, a ">" inside quotes).
  if (!html.slice(html.indexOf('\n', head.length) + 1).startsWith(meetingMetas)) return false
  // The tags with their quoted values emptied (an escaped text in an aria-label is not an attribute).
  const tags = (html.match(/<[A-Za-z][^>]*>/g) ?? []).map((tag) => ({ tag, bare: tag.replace(/"[^"]*"|'[^']*'/g, '""') }))
  const metas = tags.filter(({ bare }) => /^<meta\b/i.test(bare))
  if (metas.length !== 5 || metas.some(({ tag }) => /http-equiv\s*=\s*["']?\s*refresh/i.test(tag))) return false
  return !tags.some(({ bare }) => navigatingTags.test(bare) || (!/^<meta\b/i.test(bare) && navigatingAttributes.test(bare)))
}

// PIR-47: why the copy cannot be saved to Git ('' when it can): View as, the roles not loaded, sample data, no Git
// storage, a read-only token. The download is never blocked by any of these.
export interface MeetingSaveState { viewingAs: string; rolesMissing: boolean; isSample: boolean; connected: boolean; readOnly: boolean }
export function meetingSaveBlock(state: MeetingSaveState): string {
  if (state.viewingAs) return `Viewing as ${state.viewingAs}: the meeting is downloaded only, not saved to Git.`
  if (state.rolesMissing) return 'The roles file is not loaded yet: the meeting is downloaded only, not saved to Git.'
  if (state.isSample) return 'Synthetic sample data is loaded: the meeting is downloaded only, not saved to Git.'
  if (!state.connected) return 'Git storage is not connected (My settings → Connections): the meeting is downloaded only.'
  if (state.readOnly) return 'Your Git token can read but not save: the meeting is downloaded only.'
  return ''
}
// PIR-40, PIR-180: who sees Conduct PI Meeting — the holders of "PI Review Meeting: conduct" (piMeetingArrange.ts).
export { canConductMeeting } from './piMeetingArrange.ts'
