import { hasServerPat, listAzureConnectionProfiles, loadAzureConnectionProfile, serverKey, type AzureConnectionProfileSummary } from './azureCredentials.ts'
import type { AppState } from './domain'

// SET-17 My views: a person's own read-only views (a name, a server they already have a PAT for, a project and a
// query). Kept in this browser or desktop app only: never in the shared setup in Git, never a stream's connection
// (so the stream counts cannot change because of them), their data never saved to Git or a backup.

// The servers a view can use: those with a PAT here, from the saved connections (one entry per server).
export interface MyViewServer { key: string; base: string; onPrem: boolean }
// A connection's own PAT (older setups) counts as its server's until one is set for the server.
const hasPat = (key: string, profile: AzureConnectionProfileSummary) => hasServerPat(key) || Boolean(loadAzureConnectionProfile(profile.id)?.token)
export function myViewServers(profiles: AzureConnectionProfileSummary[], has: (key: string, profile: AzureConnectionProfileSummary) => boolean = hasPat): MyViewServer[] {
  const servers = new Map<string, MyViewServer>()
  for (const profile of profiles) {
    const key = serverKey(profile)
    if (!key || servers.has(key) || !has(key, profile)) continue
    const base = profile.baseUrl ? profile.baseUrl.replace(/\/+$/, '') : (() => { try { const url = new URL(profile.url); return `${url.origin}/${url.pathname.split('/').filter(Boolean)[0] ?? ''}` } catch { return '' } })()
    if (base) servers.set(key, { key, base, onPrem: Boolean(profile.baseUrl) })
  }
  return [...servers.values()].sort((a, b) => a.base.localeCompare(b.base))
}

// The app data without the data of My views: what is saved to a JSON backup.
export function withoutMyViews<T extends Pick<AppState, 'azureSources'>>(state: T, mine: Set<string> = myViewIds()): T {
  if (!mine.size || !state.azureSources?.some((source) => mine.has(source.connectionId))) return state
  return { ...state, azureSources: state.azureSources.filter((source) => !mine.has(source.connectionId)) }
}
export function myViewIds(storage: Pick<Storage, 'getItem'> = globalThis.localStorage) {
  try { return new Set(listAzureConnectionProfiles(storage).filter((profile) => profile.mine).map((profile) => profile.id)) } catch { return new Set<string>() }
}
