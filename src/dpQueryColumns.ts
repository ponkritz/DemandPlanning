import type { AppState } from './domain'
import type { AzureConnectionProfileSummary } from './azureCredentials'
import { dpDateColumns } from './dpBulkDates'
import { queryLayout } from './queryView'
import { allStreams, defaultStreams, profilesForStream } from './streams'
import { viewSource } from './viewSources'

// DPF-13, EPS-10: the date columns of the DP query offered in a setting — the DP bulk creation dates and a User Story's
// "Sprint from" — from the fetched data's columns, else the query's SELECT; the four DP milestones are always offered.
// STR-28: stream — a copy of Digital Platform reads its own query's columns ('DP' or none: Digital Platform's).
export function dpQueryDateColumns(state: Pick<AppState, 'azureSources' | 'releaseSource'>, profiles: AzureConnectionProfileSummary[], stream = 'DP') {
  const def = (stream === 'DP' ? undefined : allStreams().find((entry) => entry.name === stream)) ?? defaultStreams.find((entry) => entry.rule === 'dp')!
  const dp = profilesForStream(def, profiles)[0]
  const releaseConnections = profiles.filter((profile) => profile.role === 'release-source').length
  const source = dp ? viewSource(state, dp.id, dp.role, dp.query, releaseConnections) : undefined
  const columns = source?.columns?.length ? source.columns : dp?.query ? queryLayout(dp.query).columns.map((ref) => ({ ref, name: ref })) : []
  return { options: dpDateColumns(columns), fetched: Boolean(source?.columns?.length) }
}
