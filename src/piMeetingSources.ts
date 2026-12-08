// PIR-54, PIR-57, PIR-161 Where the meeting's releases and long-running Features come from: the Release Details data of each
// stream ticked in the Meeting presentation settings (releaseOverview.ts defaultStreamReleases, month by month over the
// PI), the Release Classification of each release detected from its number by its stream's Epic (the stream's bulk
// creation Epic, else the first Epic mapped to the stream that has a Release Classification — epicSetup.ts), and the
// Epics mapped to each stream (Admin → Streams → Stream mapping; a custom stream's own Epics).
// PIR-208, PIR-209: a stream read from a Windchill export (S&S IT, each ECP export, a custom Windchill stream) counts the
// releases Pulse Check counts for each month (cumulativeReleases.ts windchillReleasesOf, the Monthly pack's
// WindchillData), and Content / Model Releases adds the model releases its page counts (releaseOverview.ts modelPartOf,
// modelMonth) — both by their month, without a date.
import { defaultStreamReleases, modelMonth, modelPartOf } from './releaseOverview.ts'
import { windchillReleasesOf, type WindchillInput } from './cumulativeReleases.ts'
import { allStreams, sameStream, type StreamDef } from './streams.ts'
import { normalizeReleaseSourceSettings, streamEpics } from './releaseSource.ts'
import { bulkEpicFor, bulkStreams, loadMyBulkEpics, type BulkStream } from './bulkEpics.ts'
import { classificationOf, detectClassification, type EpicSetupFile } from './epicSetup.ts'
import type { ReleaseInput } from './piMeetingData.ts'
import type { AppState } from './domain'
import type { AzureConnectionProfileSummary } from './azureCredentials.ts'

type ReleaseState = Pick<AppState, 'azureSources' | 'releaseSource'> & Partial<Pick<AppState, 'releaseSourceSettings' | 'windchillSources'>>
// The Epics of each ticked stream ([] when none is mapped).
export function meetingStreamEpics(streams: readonly string[], settings: unknown): Record<string, number[]> {
  return Object.fromEntries(streams.map((name) => { const stream = allStreams().find((entry) => sameStream(entry.name, name)); return [name, stream?.custom ? stream.epics ?? [] : streamEpics(settings, stream?.name ?? name)] }))
}
// The months touching the PI's dates (a release is then kept when its own date is inside the PI).
export function monthsTouching(start: string, end: string): string[] {
  const months: string[] = []
  for (const at = new Date(`${start.slice(0, 7)}-01T00:00:00Z`); at.toISOString().slice(0, 7) <= end.slice(0, 7); at.setUTCMonth(at.getUTCMonth() + 1)) months.push(at.toISOString().slice(0, 7))
  return months
}
// PIR-208: a Windchill stream's releases of each month touching the PI, from each of its exports (an ECP stream: every
// export of it, a release once per export, as Pulse Check adds up the exports' lines); no Release Classification (the
// slide shows "—"). Without an imported export, the reason.
function windchillInput(name: string, stream: StreamDef, months: readonly string[], windchill: WindchillInput | undefined): ReleaseInput {
  if (!windchill) return { stream: name, why: 'The Windchill exports were not given to this meeting.', releases: [] }
  const perMonth = months.map((month) => ({ month, lines: windchillReleasesOf(windchill, month).filter((line) => line.stream.name === stream.name) }))
  if (!perMonth.some(({ lines }) => lines.some((line) => line.imported))) return { stream: name, why: `No Windchill export imported for ${name} (Release Details → ${name}).`, releases: [] }
  return { stream: name, noClasses: true, releases: perMonth.flatMap(({ month, lines }) => lines.flatMap((line) => line.releases.map((release) => ({ key: `${line.name}|${release.key}`.toLowerCase(), release: release.release, name: release.name, month })))) }
}
export function meetingReleaseInputs(streams: readonly string[], months: readonly string[], state: ReleaseState, profiles: AzureConnectionProfileSummary[], epicFile: EpicSetupFile | null, windchill?: WindchillInput): ReleaseInput[] {
  const perMonth = months.map((month) => ({ month, streams: defaultStreamReleases(state, profiles, month) }))
  const settings = normalizeReleaseSourceSettings(state.releaseSourceSettings)
  const epics = meetingStreamEpics(streams, state.releaseSourceSettings)
  // PIR-209: the Windchill part of Content / Model Releases (the S&S IT export, the folder filter), as its page reads it.
  const models = modelPartOf(state)
  return streams.map((name): ReleaseInput => {
    const stream = allStreams().find((entry) => sameStream(entry.name, name))
    if (!stream) return { stream: name, why: 'This stream is no longer set up (Admin → Streams).', releases: [] }
    if (stream.source !== 'azure') return windchillInput(name, stream, months, windchill)
    const found = perMonth.map((entry) => ({ month: entry.month, stream: entry.streams.find((item) => sameStream(item.name, name)) }))
    const notSet = found.find((entry) => !entry.stream || entry.stream.notSetUp || entry.stream.noData || !entry.stream.fetchedAt)
    // PIR-209: Content / Model Releases without its Azure DevOps data still counts its model releases, as its page does (CMR-09).
    if (notSet && !(stream.models && !stream.custom && models?.result)) return { stream: name, why: `No Release Details data: ${notSet.stream?.noData || (notSet.stream && !notSet.stream.notSetUp ? 'not fetched yet' : 'no connection is set up for it')}.`, releases: [] }
    // The Epic whose Release Classification classifies the stream's releases.
    const bulk = (bulkStreams as readonly string[]).includes(stream.name) ? bulkEpicFor(stream.name as BulkStream, settings.bulkEpics, loadMyBulkEpics()).epicId : undefined
    const epicId = [bulk, ...(epics[name] ?? [])].find((id) => id != null && classificationOf(epicFile, id).values.length > 0)
    const classes = epicId != null ? classificationOf(epicFile, epicId) : undefined
    return {
      stream: name,
      // PIR-209: Content / Model Releases — its Azure DevOps releases (the first models.azure of the month) by their date,
      // and its model releases of the month (modelMonth: a document dated in the month, CMR-07) by their month, each
      // once by its group, model folder and number.
      releases: found.flatMap((entry) => [
        ...(entry.stream?.models ? entry.stream.releases.slice(0, entry.stream.models.azure) : entry.stream?.releases ?? []).map((release) => ({ key: [release.type ?? '', release.name, release.release].join('|').toLowerCase(), release: release.release, name: release.name, documents: release.documents, ...(release.approvalDate ? { date: release.approvalDate } : {}), month: entry.month })),
        ...(entry.stream?.models && models ? modelMonth(models, entry.month).map(({ release, documents }) => ({ key: `model|${release.key}`, release: release.release, name: release.name, documents: documents.length, month: entry.month })) : []),
      ]),
      // PIR-161: the Supported releases by name (DP: with their date; the others in their month), for Releases per Epic.
      supported: found.flatMap((entry) => entry.stream!.supportedReleases ? entry.stream!.supportedReleases.map((release) => ({ key: release.key, name: release.name, release: release.release, ...(release.date ? { date: release.date } : {}), month: entry.month }))
        : (entry.stream!.supportedEntries ?? []).map((release) => ({ key: release.key, name: release.name ?? release.label, release: release.release ?? '', month: entry.month }))),
      ...(classes ? { classify: (release: string) => detectClassification(classes, release) } : { classWhy: `No Epic of ${name} has a Release Classification list (Admin → Feature setup).` }),
    }
  })
}
