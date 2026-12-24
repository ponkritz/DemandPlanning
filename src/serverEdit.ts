import { collectionUrlFrom, composeAzureUrl, serverKey, splitAzureUrl, type AzureConnectionProfileSummary } from './azureCredentials.ts'
import { isCloudBase } from './azureClient.ts'
import { connectionKey } from './viewDefinitions.ts'

// CON-257: Edit server — the new address of one server (My settings → Connections) put on every connection that
// uses it. Pure: works out the changed connections, or throws why nothing may change; no PAT is read or carried over.
export interface ServerPlace { serverUrl: string; organization: string }
export interface ServerMove { base: string; key: string; same: boolean; profiles: AzureConnectionProfileSummary[] }
export function planServerMove(oldKey: string, to: ServerPlace, all: readonly AzureConnectionProfileSummary[]): ServerMove {
  const base = collectionUrlFrom(to.serverUrl, to.organization), cloud = isCloudBase(base)
  const key = serverKey({ url: base, ...(cloud ? {} : { baseUrl: base }) })
  const using = all.filter((profile) => serverKey(profile) === oldKey)
  if (!cloud && using.some((profile) => profile.role === 'time-tracking')) throw new Error('The Time Writing connection is on this server: it works on Azure DevOps Services (dev.azure.com) only, so the Server URL must stay empty.')
  const profiles = using.map((profile) => {
    const { project, team } = splitAzureUrl(profile.url, profile.baseUrl), { baseUrl: _old, ...rest } = profile
    return { ...rest, url: composeAzureUrl(base, project, team), ...(cloud ? {} : { baseUrl: base }) }
  })
  if (key !== oldKey) for (const next of profiles) {
    if (next.role === 'time-tracking') continue
    const twin = all.find((profile) => profile.role !== 'time-tracking' && serverKey(profile) === key && connectionKey(profile) === connectionKey(next))
    if (twin) throw new Error(`“${twin.viewName || twin.reason}” already reads the same project and query on that server. Remove one of the two connections first. Nothing was changed.`)
  }
  return { base, key, same: key === oldKey, profiles }
}
