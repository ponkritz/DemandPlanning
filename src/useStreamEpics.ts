import { createContext, useContext, useMemo } from 'react'
import { dpBulkDatesSaved, normalizeReleaseSourceSettings, streamEpics } from './releaseSettings'
import { bulkEpicFor, loadMyBulkEpics, withBulkEpics, type BulkStream } from './bulkEpics'
import { streamNamedBy } from './streams'
import { dpBulkDatesOf } from './dpBulkDateSettings'

// QV-57: the shared release-source settings, provided once by the app, so that every board match (release tables,
// DP, CP, Windchill releases) searches only the Epics chosen for its stream.
export const ReleaseSettingsContext = createContext<unknown>(undefined)
// The Epics of a stream, by its name or a view name that names it ([] = the whole board). A custom stream keeps its
// Epics in its own definition (STR-04). The stream's bulk creation Epics (shared and mine) are always searched too, so a
// Feature made there is found and not made again.
const noEpics: number[] = []
export function useStreamEpics(name: string) {
  const settings = useContext(ReleaseSettingsContext)
  const stream = streamNamedBy([name])
  const chosen = stream?.custom ? stream.epics ?? noEpics : streamEpics(settings, stream?.name ?? name)
  const key = withBulkEpics(chosen, stream?.name ?? name, normalizeReleaseSourceSettings(settings).bulkEpics, loadMyBulkEpics()).join(',')
  return useMemo(() => key ? key.split(',').map(Number) : noEpics, [key])
}

// STR-25: the stream a Digital Platform Release page belongs to — DP itself, or a copy of it (Duplicate stream…), so that
// its QMS-0025 match, Create Feature and Create Features use that stream's Epics and bulk creation Epic.
export const DpStreamContext = createContext('DP')
export const useDpStream = () => useContext(DpStreamContext)

// QV-59: the Epic a stream's bulk Feature creation works under (mine, else shared; none built in), and where it comes from.
export function useBulkEpic(stream: BulkStream) {
  const settings = useContext(ReleaseSettingsContext)
  return bulkEpicFor(stream, normalizeReleaseSourceSettings(settings).bulkEpics, loadMyBulkEpics())
}

// DPF-13: the DP query's date columns that give a Feature made by DP bulk creation its Start and Target dates (shared
// setting; the defaults DRPE Date and DDT Date without one).
export function useDpBulkDates(stream?: string) {
  // STR-28: the stream of the DP page this runs on (DP, or a copy of it with its own dates).
  const shown = useContext(DpStreamContext)
  return dpBulkDatesOf(dpBulkDatesSaved(normalizeReleaseSourceSettings(useContext(ReleaseSettingsContext)), stream ?? shown))
}
