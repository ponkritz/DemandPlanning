import { collectionUrlFrom, serverKey, splitAzureUrl, splitCollectionUrl, viewNameOf, type AzureConnectionProfileSummary } from './azureCredentials.ts'
import { presetProjectUrl, type Preset } from './connectionPresets.ts'
import { isCloudBase } from './azureClient.ts'
import { isStreamMapping } from './otherViews.ts'
import type { UsedServer } from './setupConnections.ts'

// CON-258: the servers the shared setup uses — those of the Time Writing connection and the streams, and of the presets.
// The servers of a person's own views stay in My settings → Connections: they are never offered to everyone.
export function usedServers(profiles: AzureConnectionProfileSummary[], presets: Preset[]): UsedServer[] {
  const servers = new Map<string, UsedServer>()
  const add = (place: { url: string; baseUrl?: string }, use: string, timeWriting: boolean) => {
    const key = serverKey(place), base = splitAzureUrl(place.url, place.baseUrl).baseUrl
    const found = servers.get(key) ?? { key, label: base.replace(/^https:\/\//, ''), ...splitCollectionUrl(base), uses: [], timeWriting: false }
    if (!found.uses.includes(use)) found.uses.push(use)
    found.timeWriting ||= timeWriting; servers.set(key, found)
  }
  const mapped = profiles.filter(isStreamMapping)
  for (const profile of mapped) add(profile, viewNameOf(profile), profile.role === 'time-tracking')
  for (const preset of presets) {
    if (preset.role === 'time-tracking' && mapped.some((profile) => profile.role === 'time-tracking')) continue
    try { const base = collectionUrlFrom(preset.serverUrl, preset.organization); add({ url: presetProjectUrl(preset), ...(isCloudBase(base) ? {} : { baseUrl: base }) }, preset.viewName || preset.name, preset.role === 'time-tracking') } catch { /* a preset with an unusable address: skipped */ }
  }
  return [...servers.values()]
}
