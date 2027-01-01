import type { AppState } from './domain'
import { parseAzureProjectUrl } from './azureRead.ts'
import { defaultReleaseQuery } from './releaseQuery.ts'

type Source = NonNullable<AppState['azureSources']>[number] | NonNullable<AppState['releaseSource']>

export interface ViewConnection { id: string; role?: string; query?: string; url?: string; baseUrl?: string }
const plain = (text: string | undefined) => (text ?? '').replace(/\s+/g, ' ').trim().toLowerCase()
// CON-271 (M01-030): the saved rows count for a connection only when they were fetched from its organization and project,
// and with its query (or team). After it is changed they are not shown as its data: it reads as not fetched yet.
export function fetchedAs(source: Pick<Source, 'organization' | 'project' | 'query'>, connection: ViewConnection): boolean {
  // A source without them (saved by an early version) counts as before.
  if (connection.query?.trim() && source.query && plain(connection.query) !== plain(source.query)) return false
  if (!connection.url) return true
  let place: ReturnType<typeof parseAzureProjectUrl>
  try { place = parseAzureProjectUrl(connection.url, connection.baseUrl) } catch { return true }
  const other = (here: string, there: string | undefined) => Boolean(there?.trim()) && plain(here) !== plain(there)
  if (other(place.organization, source.organization) || other(place.project, source.project)) return false
  const team = /^team backlog: (.+)$/.exec(plain(source.query))
  return !team || !place.team || Boolean(connection.query?.trim()) || team[1] === plain(place.team)
}

// The saved fetch of one read-only connection. Every connection has its own snapshot (by connection ID). Release
// sources fetched before that were kept in one shared snapshot; it is shown only for the connection whose query it
// was fetched with (or when there is a single release source), never for the others.
export function viewSource(state: Pick<AppState, 'azureSources' | 'releaseSource'>, connection: ViewConnection, releaseConnections: number): Source | undefined {
  const { id, role, query } = connection
  const own = (state.azureSources ?? []).find((entry) => entry.connectionId === id)
  if (own) return fetchedAs(own, connection) ? own : undefined
  const legacy = state.releaseSource
  if (role !== 'release-source' || !legacy) return undefined
  return releaseConnections <= 1 || legacy.query.trim() === (query?.trim() || defaultReleaseQuery).trim() ? legacy : undefined
}
