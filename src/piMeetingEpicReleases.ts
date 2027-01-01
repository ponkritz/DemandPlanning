// PIR-161…PIR-164 Releases per Epic. One slide per Epic of the PI's Features, by
// Group (the meeting's groups, General / Misc last) then Epic, after the Feature slides: the releases and documents of
// the ticked streams in the PI (Completed, else Supported) that a Feature of the Epic tracks by today's name-matching
// rule (releaseSource.ts tracksRelease: the Feature's title names the release and its exact version; each Feature counts
// for the release(s) with the longest name it matches), each with that Feature's hours in the PI (its Team hours,
// PIR-102 — the Historical hours rule of PIR-157 through withHistory), and the average per Epic = the Epic's hours in the
// PI (Hours per Epic, PIR-55 / PIR-150) ÷ its releases (each release once). "—" with the reason when there is none.
// Pure: no DOM, Git or network.
import { tracksRelease } from './releaseSource.ts'
import { streamLabel } from './streams.ts'
import { epicRank, historicalTag, historyNote, monthLabel, type PiRelease } from './piMeetingData.ts'
export { piReleaseList, type PiRelease, type ReleaseStatus } from './piMeetingData.ts'
import { missingBlock } from './piMeetingExec.ts'
import { cellOf, flowSlides, paragraph, table, tiles, type Block } from './piMeetingLayout.ts'
import { defaultMeetingSettings, leaveOutGeneral } from './piMeetingSettings.ts'
import { plural } from './piMeetingText.ts'
import type { Meeting, MeetingFeature, Slide } from './piMeeting.ts'
import { formatNumber } from './format.ts'

// ---- the attribution: today's release-to-Feature name matching ----
export const releaseLabel = (release: Pick<PiRelease, 'name' | 'release'>) => [release.name, release.release].filter((part) => part.trim()).join(' ')
// PIR-161: the releases each Feature tracks — its title names the release (tracksRelease); a Feature counts only for the
// release(s) with the longest name it matches ("Dose Planning Lite 1.0" tracks Dose Planning Lite, not Dose Planning),
// as attachFeatures does on the Release pages.
export function releasesOfFeatures(releases: readonly PiRelease[], features: readonly Pick<MeetingFeature, 'id' | 'title'>[]): Map<number, PiRelease[]> {
  const out = new Map<number, PiRelease[]>()
  for (const feature of features) {
    const matching = releases.filter((release) => tracksRelease(feature.title, release.name, release.release))
    if (!matching.length) continue
    const longest = Math.max(...matching.map((release) => release.name.trim().length))
    out.set(feature.id, matching.filter((release) => release.name.trim().length === longest))
  }
  return out
}

// ---- the figures of one Epic ----
// hours: the linked Feature's hours in the PI (its Team hours; null: not known).
export interface EpicReleaseRow { release: PiRelease; featureId: number; featureTitle: string; hours: number | null }
export interface EpicReleases { epicId: number; epic: string; group: string; rows: EpicReleaseRow[]; releases: number; completed: number; supported: number; epicHours: number | null; hoursWhy: string; historical: boolean; average: number | null; averageWhy: string }
const round1 = (value: number) => Math.round(value * 10) / 10
// PIR-162: a Feature's hours in the PI — the sum of its Team's hours (PIR-102; before the cut-off the Historical hours
// mapped to it, PIR-157); null when the PI's months are not known.
export function featureHours(feature: Pick<MeetingFeature, 'team'>, spanKnown: boolean): number | null {
  if (!feature.team?.length) return spanKnown ? 0 : null
  if (feature.team.some((member) => member.hours == null)) return null
  return Math.round(feature.team.reduce((sum, member) => sum + (member.hours ?? 0), 0) * 100) / 100
}
const noData = 'Not worked out: the executive figures were not given to this meeting.'
export const averageFormula = 'Average per Epic = the Epic’s hours in the PI (as on Hours per Epic) ÷ its releases in the PI, each release once.'
const unreadStreams = (exec: Meeting['exec']) => (exec?.releases ?? []).filter((entry) => entry.releases == null).map((entry) => streamLabel(entry.stream))
// PIR-161…PIR-163: the Epics of the PI's Features (No Epic left out) in the order of the slides — by group (the order of
// `groups`: each section's Epics; General / Misc last), then Epic in the chosen order — with their releases and figures.
export function epicReleaseFigures(meeting: Meeting, groups: readonly { label: string; features: readonly MeetingFeature[] }[] = []): EpicReleases[] {
  const exec = meeting.exec
  const order = epicRank(meeting.features, (meeting.settings ?? defaultMeetingSettings()).epicOrder)
  const groupOf = new Map<number, { at: number; label: string }>()
  groups.forEach((group, at) => { for (const feature of group.features) if (feature.epicId != null && !groupOf.has(feature.epicId)) groupOf.set(feature.epicId, { at, label: group.label }) })
  const epics = new Map<number, MeetingFeature[]>()
  const kept = leaveOutGeneral(meeting.settings, meeting.features, (feature) => feature.epicId).kept
  for (const feature of kept) if (feature.epicId != null) epics.set(feature.epicId, [...(epics.get(feature.epicId) ?? []), feature])
  const byFeature = releasesOfFeatures(exec?.releaseList ?? [], kept)
  const spanKnown = Boolean(exec?.span)
  const hoursWhy = !exec ? noData : exec.hours.why
  // PIR-163: a ticked stream that was not read has no count: "—", never 0; a figure with a part missing says "not complete".
  const unread = unreadStreams(exec)
  return [...epics].map(([epicId, features]): EpicReleases & { rank: number; groupAt: number } => {
    const rows = [...features].sort((a, b) => a.id - b.id).flatMap((feature) => (byFeature.get(feature.id) ?? []).map((release) => ({ release, featureId: feature.id, featureTitle: feature.title, hours: featureHours(feature, spanKnown) })))
      .sort((a, b) => a.release.month.localeCompare(b.release.month) || a.release.stream.localeCompare(b.release.stream) || releaseLabel(a.release).localeCompare(releaseLabel(b.release), undefined, { numeric: true }) || a.featureId - b.featureId)
    const unique = new Map(rows.map((row) => [`${row.release.stream}\u0000${row.release.key}`, row.release]))
    const entry = exec && !exec.hours.why ? exec.hours.byEpic.find((epic) => epic.epicId === epicId) : undefined
    const epicHours = exec && !exec.hours.why ? round1(entry?.hours ?? 0) : null
    const averageWhy = epicHours == null ? hoursWhy : !unique.size && unread.length ? `Not read: ${unread.join(', ')}` : !unique.size ? 'No release of the ticked streams in the PI is tracked by a Feature of this Epic.' : ''
    const group = groupOf.get(epicId)
    return {
      epicId, epic: features[0].epic || `Epic #${epicId}`, group: group?.label ?? '', rows, releases: unique.size,
      completed: [...unique.values()].filter((release) => release.status === 'Completed').length, supported: [...unique.values()].filter((release) => release.status === 'Supported').length,
      epicHours, hoursWhy: epicHours == null ? hoursWhy : '', historical: Boolean(entry?.historical), average: !averageWhy && epicHours != null ? round1(epicHours / unique.size) : null, averageWhy,
      rank: order(features[0]), groupAt: group?.at ?? groups.length,
    }
  }).sort((a, b) => a.groupAt - b.groupAt || a.rank - b.rank || a.epicId - b.epicId).map(({ rank: _rank, groupAt: _groupAt, ...rest }) => rest)
}

// ---- the slides (PIR-163, PIR-164) ----
const number = (value: number) => formatNumber(value, { maxDecimals: 1 })
const hoursText = (value: number | null) => value == null ? '—' : `${number(value)} h`
const note = (value: string) => paragraph('note', value, { font: 13, lineHeight: 18, max: 3 })
const kind = 'epic-releases' as const
// PIR-163: one slide per Epic ("(n of N)" when its table runs on): eyebrow "Releases per Epic · <group>", the Epic and its
// ID as the title, three KPI cards (Releases, Epic hours in the PI, Average per Epic), the table (Release / document,
// Stream, Month, Status, Documents, Feature, Hours) and the note with the rule and the formula. Without the executive
// figures or without a ticked stream: one slide with the reason.
export function epicReleaseSlides(meeting: Meeting, groups: readonly { label: string; features: readonly MeetingFeature[] }[] = []): Slide[] {
  const exec = meeting.exec, title = 'Releases per Epic'
  if (!exec) return flowSlides(kind, 'RELEASES PER EPIC', title, [missingBlock(noData)])
  const streams = (meeting.settings ?? defaultMeetingSettings()).streams
  if (!streams.length) return flowSlides(kind, 'RELEASES PER EPIC', title, [paragraph('', 'No release-based streams chosen.'), paragraph('muted', 'The streams are ticked in PI Review → Setup → Meeting presentation.')])
  const epics = epicReleaseFigures(meeting, groups)
  if (!epics.length) return flowSlides(kind, 'RELEASES PER EPIC', title, [paragraph('muted', 'No Feature of the PI has an Epic.')])
  const notRead = exec.releases.filter((entry) => entry.releases == null).map((entry) => `${streamLabel(entry.stream)}: ${entry.why}`), missing = unreadStreams(exec)
  const lead = exec.historyCutoff && epics.some((epic) => epic.historical || epic.rows.length) ? `${historyNote(exec.historyCutoff)}; from ${monthLabel(exec.historyCutoff)} on, Azure DevOps — never both for a month. ` : ''
  return epics.flatMap((epic) => {
    const blocks: Block[] = [
      ...(notRead.length ? [paragraph('warning', `Not read: ${notRead.join(' · ')}`, { max: 2 })] : []),
      ...(exec.hours.missingWhy && !exec.hours.why ? [paragraph('warning', exec.hours.missingWhy, { max: 2 })] : []),
      tiles([
        { label: 'Releases in the PI', value: missing.length && !epic.releases ? '—' : number(epic.releases), detail: `${epic.releases ? `${epic.completed} Completed · ${epic.supported} Supported` : missing.length ? '' : 'none tracked by its Features'}${missing.length ? `${epic.releases ? ' · ' : ''}not read: ${missing.join(', ')}` : ''}` },
        { label: 'Epic hours in the PI', value: hoursText(epic.epicHours), detail: epic.epicHours == null ? epic.hoursWhy : epic.historical ? `as on Hours per Epic, ${historicalTag}` : 'as on Hours per Epic' },
        { label: 'Average per Epic', value: epic.average == null ? '—' : hoursText(epic.average), detail: epic.average == null ? epic.averageWhy : `${hoursText(epic.epicHours)} ÷ ${plural(epic.releases, 'release')}${missing.length || (exec.hours.missingWhy && !exec.hours.why) ? ' · not complete' : ''}` },
      ]),
      ...(epic.rows.length ? [table({ label: `Releases of ${epic.epic}`, columns: [{ label: 'Release / document', width: 25 }, { label: 'Stream', width: 11 }, { label: 'Month', width: 10 }, { label: 'Status', width: 11 }, { label: 'Documents', width: 10, num: true }, { label: 'Feature', width: 23 }, { label: 'Hours', width: 10, num: true }],
        rows: epic.rows.map((row) => [cellOf(releaseLabel(row.release) || '—'), cellOf(streamLabel(row.release.stream)), cellOf(monthLabel(row.release.month)), cellOf(row.release.status), cellOf(row.release.documents ?? '—'), cellOf(`#${row.featureId} ${row.featureTitle}`), cellOf(hoursText(row.hours))]) })]
        : [paragraph('muted', `No release of ${streams.map(streamLabel).join(', ')} in the PI is tracked by a Feature of this Epic (a Feature whose title names the release and its version).`)]),
      note(`${lead}A release is on this slide when the title of a Feature of the Epic in the PI names it (the name-matching rule of the Release pages); a release tracked by several Features is listed for each and counted once. Hours: that Feature’s Team hours in the PI. ${averageFormula}`),
    ]
    return flowSlides(kind, `RELEASES PER EPIC${epic.group ? ` · ${epic.group.toUpperCase()}` : ''}`, `${epic.epic} (#${epic.epicId})`, blocks)
  })
}
