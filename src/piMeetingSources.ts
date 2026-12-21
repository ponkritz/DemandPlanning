// PIR-54, PIR-57, PIR-161 Where the meeting's releases and long-running Features come from: the Release Details data of each
// stream ticked in the Meeting presentation settings (releaseOverview.ts defaultStreamReleases, month by month over the
// PI), the Release Classification of each release detected from its number by its stream's Epic (the stream's bulk
// creation Epic, else the first Epic mapped to the stream that has a Release Classification — epicSetup.ts), and the
// Epics mapped to each stream (Admin → Streams → Stream mapping; a custom stream's own Epics).
// PIR-208, PIR-209: a stream read from a Windchill export (S&S IT, each ECP export, a custom Windchill stream) counts the
// releases Pulse Check counts for each month (cumulativeReleases.ts windchillReleasesOf, the Monthly pack's
// WindchillData), and Content / Model Releases adds the model releases its page counts (releaseOverview.ts modelPartOf,
// modelMonth) — both by their month, without a date.
import { modelMonth, modelPartOf } from './releaseOverview.ts'
import { ienCounting, ienMonth, ienStreamDef, ienStreamsOf, type IenInput } from './ienEpics.ts'
import type { AzureWorkItem } from './domain'
import { windchillReleasesOf, type WindchillInput } from './cumulativeReleases.ts'
import { allStreams, labelOf, sameStream, type StreamDef } from './streams.ts'
import { normalizeReleaseSourceSettings, streamEpics } from './releaseSettings.ts'
import { bulkEpicFor, bulkStreams, loadMyBulkEpics, type BulkStream } from './bulkEpics.ts'
import { classificationOf, detectClassification, type EpicSetupFile } from './epicSetup.ts'
import type { ReleaseInput } from './piMeetingData.ts'
import type { AppState } from './domain'
import type { AzureConnectionProfileSummary } from './azureCredentials.ts'

type ReleaseState = Pick<AppState, 'azureSources' | 'releaseSource'> & Partial<Pick<AppState, 'releaseSourceSettings' | 'windchillSources' | 'azureBacklogScope'>>
// The Epics of each ticked stream ([] when none is mapped).
export function meetingStreamEpics(streams: readonly string[], settings: unknown): Record<string, number[]> {
  return Object.fromEntries(streams.map((name) => { const stream = allStreams().find((entry) => sameStream(entry.name, name)); return [name, stream?.custom ? stream.epics ?? [] : streamEpics(settings, stream?.name ?? name)] }))
}
// PIR-208: a Windchill stream's releases of each month of the PI, from each of its exports (an ECP stream: every
// export of it, a release once per export, as Pulse Check adds up the exports' lines); no Release Classification (the
// slide shows "—"); PIR-244: Supported = the same releases (Pulse Check's Supported line). Without an imported export, the
// reason.
// STR-37: IEN (Capabilities) from its Pulse Check source, the same count as Pulse Check — with Epics, each Feature closed in
// a month of the PI is a Completed release ("#id title"), and with Epics only its Windchill exports are not read and it has
// no Supported releases (Supported: —, as Pulse Check); with Epics and Windchill the Windchill releases count as well
// (Supported: those releases).
function ienInput(name: string, months: readonly string[], ien: IenInput, windchill: WindchillInput): ReleaseInput {
  const own = ienStreamDef()
  const features = months.flatMap((month) => ienMonth(ien, month).counted.map(({ feature }) => ({ key: `ien|${feature.id}`, release: '', name: `#${feature.id} ${feature.title}`.trim(), month })))
  const fromWindchill = ien.source === 'both' ? months.flatMap((month) => windchillReleasesOf(windchill, month).filter((line) => line.stream === own).flatMap((line) => line.releases.map((release) => ({ key: `${line.name}|${release.key}`.toLowerCase(), release: release.release, name: release.name, month })))) : []
  return { stream: name, noClasses: true, releases: [...features, ...fromWindchill], ...(ien.source === 'epics' ? { noSupported: 'IEN counts from Epics: a Feature is never a Supported release (STR-33).' } : { supported: fromWindchill.map(({ key, release, name: label, month }) => ({ key, release, name: label ?? '', month })) }) }
}
function windchillInput(name: string, stream: StreamDef, months: readonly string[], windchill: WindchillInput | undefined): ReleaseInput {
  if (!windchill) return { stream: name, why: 'The Windchill exports were not given to this meeting.', releases: [] }
  const perMonth = months.map((month) => ({ month, lines: windchillReleasesOf(windchill, month).filter((line) => line.stream.name === stream.name) }))
  if (!perMonth.some(({ lines }) => lines.some((line) => line.imported))) return { stream: name, why: `No Windchill export imported for ${labelOf(stream)} (Release Details → ${labelOf(stream)}).`, releases: [] }
  return { stream: name, noClasses: true, sameSupported: true, releases: perMonth.flatMap(({ month, lines }) => lines.flatMap((line) => line.releases.map((release) => ({ key: `${line.name}|${release.key}`.toLowerCase(), release: release.release, name: release.name, month })))) }
}
// PIR-248 (b), OI-27: where Tool Validations' Periodic Review / New Validation are kept is not known yet.
export const toolTypeWhy = 'Periodic Review / New Validation: where these values are kept is not known yet.'
// PIR-243: months — the months of the PI (piMonths: each month whose 15th day is inside the PI's dates).
// STR-37: items — the fetched board's work items, for IEN from its Pulse Check source (ienCounting).
export function meetingReleaseInputs(streams: readonly string[], months: readonly string[], state: ReleaseState, profiles: AzureConnectionProfileSummary[], epicFile: EpicSetupFile | null, windchill?: WindchillInput, items?: readonly AzureWorkItem[]): ReleaseInput[] {
  const { ien, windchill: counting } = ienCounting(state, items, windchill)
  const streamsOf = ienStreamsOf(state, profiles, ien)
  const perMonth = months.map((month) => ({ month, streams: streamsOf(month) }))
  const settings = normalizeReleaseSourceSettings(state.releaseSourceSettings)
  const epics = meetingStreamEpics(streams, state.releaseSourceSettings)
  // PIR-209: the Windchill part of Content / Model Releases (the S&S IT export, the folder filter), as its page reads it.
  const models = modelPartOf(state)
  return streams.map((name): ReleaseInput => {
    const stream = allStreams().find((entry) => sameStream(entry.name, name))
    if (!stream) return { stream: name, why: 'This stream is no longer set up (Admin → Streams).', releases: [] }
    if (stream === ienStreamDef() && ien.source !== 'windchill') return ienInput(name, months, ien, counting)
    if (stream.source !== 'azure') return windchillInput(name, stream, months, windchill && counting)
    const found = perMonth.map((entry) => ({ month: entry.month, stream: entry.streams.find((item) => sameStream(item.name, name)) }))
    // PIR-244 (QV-58): a month of DP, CP or IOCC without data uses the counts an Admin entered for it.
    const enteredOf = (entry: (typeof found)[number]) => entry.stream?.noData ? entry.stream.entered : undefined
    const notSet = found.find((entry) => (!entry.stream || entry.stream.notSetUp || entry.stream.noData || !entry.stream.fetchedAt) && !enteredOf(entry))
    // PIR-209: Content / Model Releases without its Azure DevOps data still counts its model releases, as its page does (CMR-09).
    if (notSet && !(stream.models && !stream.custom && models?.result)) return { stream: name, why: `No Release Details data: ${notSet.stream?.noData || (notSet.stream && !notSet.stream.notSetUp ? 'not fetched yet' : 'no connection is set up for it')}.`, releases: [] }
    const entered = Object.fromEntries(found.flatMap((entry) => { const counts = enteredOf(entry); return counts ? [[entry.month, { completed: counts.completed ?? 0, supported: counts.supported ?? 0 }]] : [] }))
    // PIR-244: a stream whose data has no Supported count (Content / Model Releases, a custom stream "Like DP").
    const noSupported = found.some((entry) => entry.stream?.supported != null || enteredOf(entry)) ? '' : stream.models ? 'One count of releases, no Supported (CMR-07).' : 'Counts releases only, no Supported (STR-03).'
    // PIR-248: IOCC and a custom stream "Like IOCC" by Type of Release; Tool Validations "—" with why (OI-27); the others
    // by the Release Classification of the Epic whose list classifies the stream's releases.
    const bulk = (bulkStreams as readonly string[]).includes(stream.name) ? bulkEpicFor(stream.name as BulkStream, settings.bulkEpics, loadMyBulkEpics()).epicId : undefined
    const epicId = [bulk, ...(epics[name] ?? [])].find((id) => id != null && classificationOf(epicFile, id).values.length > 0)
    const classes = epicId != null ? classificationOf(epicFile, epicId) : undefined
    const breakdown = stream.rule === 'iocc' ? { byType: true } : stream.rule === 'tool' ? { classWhy: toolTypeWhy } : classes ? { classify: (release: string) => detectClassification(classes, release) } : { classWhy: `No Epic of ${name} has a Release Classification list (Admin → Feature setup).` }
    return {
      stream: name,
      // PIR-209: Content / Model Releases — its Azure DevOps releases (the first models.azure of the month) and its model
      // releases of the month (modelMonth: a document dated in the month, CMR-07), each once by its group, model folder
      // and number; every release in the month it is counted in (PIR-243).
      releases: found.flatMap((entry) => [
        ...(entry.stream?.models ? entry.stream.releases.slice(0, entry.stream.models.azure) : entry.stream?.releases ?? []).map((release) => ({ key: [release.type ?? '', release.name, release.release].join('|').toLowerCase(), release: release.release, name: release.name, documents: release.documents, ...(release.type ? { type: release.type } : {}), month: entry.month })),
        ...(entry.stream?.models && models ? modelMonth(models, entry.month).map(({ release, documents }) => ({ key: `model|${release.key}`, release: release.release, name: release.name, documents: documents.length, month: entry.month })) : []),
      ]),
      // PIR-161, PIR-244: the Supported releases by name, in their month (a month without its stream: none).
      supported: found.flatMap((entry) => entry.stream?.supportedReleases ? entry.stream.supportedReleases.map((release) => ({ key: release.key, name: release.name, release: release.release, month: entry.month }))
        : (entry.stream?.supportedEntries ?? []).map((release) => ({ key: release.key, name: release.name ?? release.label, release: release.release ?? '', month: entry.month }))),
      ...(Object.keys(entered).length ? { entered } : {}),
      ...(noSupported ? { noSupported } : {}),
      ...breakdown,
    }
  })
}
