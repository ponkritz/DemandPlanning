// PIR-281…PIR-286, PIR-290, PIR-291 The slides of the default flow of the PI Review Meeting that are not the executive
// slides: a team's divider and its Releases slide (the kind "Team dividers and Releases per team"), the Closure slide and
// the Per-Epic slides. Each is one small slide maker used by the one list of piMeeting.ts (slideMakers); the teams, their
// Features and the Epics' names are passed in, so nothing here reads more than the meeting's snapshot. Pure: no DOM, Git
// or network; every value goes through text() (the layout's blocks).
import { groupCounts, groupTiles, missingBlock, noData } from './piMeetingExec.ts'
import { cellOf, contentWidth, flowSlides, paragraph, pointList, pointsOf, table, tiles, type Block, type Column } from './piMeetingLayout.ts'
import { streamsOfGroup } from './piMeetingSettings.ts'
import { sameStream, streamLabel } from './streams.ts'
import { assigneeOf } from './piMeetingText.ts'
import { formatShortDate, formatInteger } from './format.ts'
import { carriedForward, closedInPi, isClosedState, type StreamReleases } from './piMeetingData.ts'
import type { GroupSection, Meeting, MeetingFeature, Slide } from './piMeeting.ts'

const number = (value: number) => formatInteger(value)
// PIR-295: Still open — the Features in the PI whose state is not Closed / Done and that are not carried forward (moved to
// a later PI, or Move to next PI = Yes); closedOutside — Closed / Done, not carried forward, but without a Closed Date in
// the PI's dates (counted nowhere else, so named under the tile). Without the PI's dates closedOutside is 0.
export function stillOpenCounts(features: readonly MeetingFeature[], span: { start: string; end: string } | undefined) {
  const left = features.filter((feature) => !carriedForward(feature))
  return { open: left.filter((feature) => !isClosedState(feature.state)).length, closedOutside: span ? left.filter((feature) => isClosedState(feature.state) && !closedInPi(feature, span)).length : 0 }
}
const stillOpenTile = (meeting: Meeting, features: readonly MeetingFeature[]) => {
  const { open, closedOutside } = stillOpenCounts(features, meeting.exec?.span)
  return { label: 'Still open', value: number(open), detail: closedOutside ? `not Closed / Done, not carried forward; ${number(closedOutside)} closed outside the PI’s dates` : 'not Closed / Done, not carried forward' }
}
const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const note = (value: string) => paragraph('note', value, { font: 13, lineHeight: 18, max: 3 })
const nameOf = (group: GroupSection) => group.team?.name ?? group.label

// PIR-283: a team's divider of the kind Team dividers and Releases per team — eyebrow "TEAM · n OF N", the team's name,
// its short name, its Epics, and ONE count, In the PI (the first tile of groupTiles: the count of PIR-98, not a second
// one) — or the four counts of PIR-98 instead while "Show the counts on team dividers" is ticked (PIR-272). No People line.
export function teamDividerSlides(meeting: Meeting, group: GroupSection, at: number, total: number, epics: readonly string[]): Slide[] {
  const four = groupTiles(meeting, group.features)
  return flowSlides('group-flow', `TEAM · ${at + 1} OF ${total}`, nameOf(group), [
    ...(group.team?.short ? [paragraph('big', group.team.short, { font: 20, lineHeight: 28, max: 1 })] : []),
    tiles([...(meeting.settings?.groupDividerCounts ? four : four.slice(0, 1)), stillOpenTile(meeting, group.features)]),
    // The Epics as a bulleted list (one per line, a long title wraps), "Epics: none" without one.
    ...(epics.length ? [paragraph('epics-head', 'Epics'), pointList(pointsOf(epics.map((epic) => ({ text: epic })), contentWidth - 24), 'epics')] : [paragraph('', 'Epics: none')]),
  ])
}

// PIR-285: a team's Releases slide — a row per stream ticked for the team (PIR-284) in the stream order of the app:
// Stream, Completed, Supported, and "All streams" with two or more. The figures are the rows the build worked out with
// piReleases for the teams' streams (exec.teamReleases) — the function and figures of Releases in the PI, never counted
// here; a stream without a figure shows "—" and its reason under the table. No slide for a team without a stream
// (General / Misc has none, LIM-597).
export const teamReleasesNote = 'Completed and Supported as Releases in the PI counts them: each release once over the PI.'
export const noTeamFigure = 'This meeting holds no release figure for the stream.'
export function teamReleaseSlides(meeting: Meeting, group: GroupSection, at: number, total: number): Slide[] {
  const names = group.team ? streamsOfGroup(meeting.settings, group.team.name) : []
  if (!names.length) return []
  const eyebrow = `RELEASES · TEAM ${at + 1} OF ${total}`, title = `Releases — ${nameOf(group)}`
  const exec = meeting.exec
  if (!exec) return flowSlides('group-flow', eyebrow, title, [missingBlock(noData)])
  const known = (exec.teamReleases ?? []).filter((row) => names.some((name) => sameStream(name, row.stream)))
  const rows: StreamReleases[] = [...known, ...names.filter((name) => !known.some((row) => sameStream(row.stream, name))).map((stream) => ({ stream, releases: null, why: exec.span ? noTeamFigure : exec.spanWhy }))]
  const counted = rows.filter((row) => isCount(row.releases)), supported = counted.filter((row) => isCount(row.supported))
  const sum = (list: readonly StreamReleases[], pick: (row: StreamReleases) => number | null | undefined) => list.reduce((all, row) => all + (pick(row) ?? 0), 0)
  const columns: Column[] = [{ label: 'Stream', width: 40 }, { label: 'Completed', width: 20, num: true }, { label: 'Supported', width: 40, num: true, lines: 2 }]
  const foot = rows.length > 1 ? `<tr><th scope="row">All streams</th><td class="num">${counted.length ? number(sum(counted, (row) => row.releases)) : '—'}</td><td class="num">${supported.length ? number(sum(supported, (row) => row.supported)) : '—'}</td></tr>` : undefined
  const whys = rows.filter((row) => !isCount(row.releases) && row.why).map((row) => `${streamLabel(row.stream)}: ${row.why}`)
  const blocks: Block[] = [
    table({ label: title, className: 'team-releases', columns, ...(foot ? { foot } : {}), rows: rows.map((row) => [
      cellOf(streamLabel(row.stream)),
      isCount(row.releases) ? cellOf(row.releases) : cellOf('—', -1),
      isCount(row.releases) && isCount(row.supported) ? cellOf(row.supported) : cellOf(isCount(row.releases) && row.supportedWhy ? `— ${row.supportedWhy}` : '—', -1),
    ]) }),
    ...(whys.length ? [paragraph('muted', `No figure — ${whys.join(' ')}`, { max: 3 })] : []),
    note(teamReleasesNote),
  ]
  return flowSlides('group-flow', eyebrow, title, blocks)
}

// PIR-286: the Closure slide — a row per team (General / Misc last when it is in the deck) and a last row "All teams":
// Closed in the PI (closedInPi, the Executive summary's rule; "—" with the reason without the PI's dates) and Carried
// forward (carriedForward: each Feature once) — the same functions through groupCounts. all: the Features of the deck,
// each once; without teams the one row "All Features".
export function closureSlides(meeting: Meeting, sections: readonly GroupSection[], all: readonly MeetingFeature[]): Slide[] {
  const exec = meeting.exec, span = exec?.span, why = !exec ? noData : span ? '' : exec.spanWhy
  const cells = (features: readonly MeetingFeature[]) => { const counts = groupCounts(features, span), open = stillOpenCounts(features, span).open; return { closed: counts.closed == null ? '—' : number(counts.closed), carried: number(counts.carried), open: number(open), counts, stillOpen: open } }
  const row = (label: string, features: readonly MeetingFeature[]) => { const { counts, stillOpen } = cells(features); return [cellOf(label), counts.closed == null ? cellOf('—', -1) : cellOf(counts.closed), cellOf(counts.carried), cellOf(stillOpen)] }
  const total = cells(all)
  const columns: Column[] = [{ label: 'Team', width: 40 }, { label: 'Closed in the PI', width: 20, num: true }, { label: 'Carried forward', width: 20, num: true }, { label: 'Still open', width: 20, num: true }]
  const foot = `<tr><th scope="row">All teams</th><td class="num">${total.closed}</td><td class="num">${total.carried}</td><td class="num">${total.open}</td></tr>`
  return flowSlides('closure', 'CLOSURE', 'Closure', [
    table({ label: 'Closure', className: 'closure', columns, rows: sections.length ? sections.map((section) => row(section.label, section.features)) : [row('All Features', all)], ...(sections.length ? { foot } : {}) }),
    ...(why ? [paragraph('muted', `Closed in the PI: — ${why}`, { max: 2 })] : []),
    note('Closed in the PI: Closed / Done with the Closed Date in the PI’s dates. Carried forward: moved to a later PI, or Move to next PI = Yes — each Feature once. Still open: not Closed / Done and not carried forward.'),
  ])
}

// PIR-291: the Per-Epic slides — one per entry of the setup (PIR-290), in their order: every Feature of the Epic in the
// meeting's Feature set (features: the deck's Features, the moved ones included) by ID — Feature, State, Assigned To
// (display name) and Moved to. The table runs on; an Epic without a Feature in the meeting says so. Each entry is one
// item of the arrangement ("epicpage:<Epic ID>").
export const epicPageItem = (epic: number) => `epicpage:${epic}`
export function epicPageSlides(meeting: Meeting, features: readonly MeetingFeature[]): Slide[] {
  return (meeting.settings?.epicPages ?? []).flatMap((page) => {
    // Oldest first by the Created Date (a Feature without one last), then by ID.
    const created = (feature: MeetingFeature) => (feature.createdDate ?? '').slice(0, 10) || '9999-12-31'
    const list = features.filter((feature) => feature.epicId === page.epic).sort((a, b) => created(a).localeCompare(created(b)) || a.id - b.id)
    const name = list.find((feature) => feature.epic)?.epic
    const blocks = list.length ? [table({ label: page.title, className: 'epic-page', columns: [{ label: 'Feature', width: 40, lines: 2 }, { label: 'Created', width: 13 }, { label: 'State', width: 12 }, { label: 'Assigned To', width: 20 }, { label: 'Moved to', width: 15 }],
      rows: list.map((feature) => [cellOf(`#${feature.id} ${feature.title}`, feature.id), cellOf(feature.createdDate ? formatShortDate(feature.createdDate.slice(0, 10)) : '—', feature.createdDate ?? ''), cellOf(feature.state || '—'), cellOf(assigneeOf(feature.assignedTo)), cellOf(feature.movedTo || '—')]) })]
      : [paragraph('muted', `No Feature of this Epic is in the meeting of ${meeting.pi}.`, { max: 2 })]
    return flowSlides('epic-pages', `EPIC · ${name ? `${name} (#${page.epic})` : `#${page.epic}`}`, page.title, blocks).map((slide) => ({ ...slide, item: epicPageItem(page.epic) }))
  })
}
