import { useMemo, useState } from 'react'
import { dataSources } from './dashboardPages'
import { withoutHidden } from './onDemand'
import { parseTracker, type KpiTracker } from './kpiTracker'
import { runInBackground } from './backgroundJobs'
import type { LoadAction } from './dashboardSources'
import type { SiteInput } from './piSummarySources'
import type { Area } from './access'
import type { AppState, AzureWorkItem } from './domain'
import type { AzureConnectionProfileSummary } from './azureCredentials'
import type { CapacitySettings } from './capacity'
import type { WindchillInput } from './cumulativeReleases'
import type { Me } from './myWork'
import type { OnDemandStore } from './useOnDemand'
import type { HistoryStore } from './useHistory'

// PIS-14: what PI Review → Summary's dashboard reads besides its six sources — the data the app has loaded, as My dashboard
// reads it (AppPages hands over the same stores); the KPI tracker is read here on request (Load the KPI tracker).
export interface SummarySiteEnv { onDemand: OnDemandStore; isDashboard: (id: string) => boolean; settings: CapacitySettings; history: HistoryStore; items: AzureWorkItem[]; viewingAs: boolean }
interface SiteParts {
  sees?: (area: Area) => boolean; me?: Me; state: AppState; profiles: AzureConnectionProfileSummary[]; windchill?: WindchillInput
  gitConnected: boolean; readKpiTracker?: () => Promise<{ text: string | null }>; fetchAzure?: () => Promise<{ skipped?: string; ok: number; targets: number }>
}

export function usePiSummarySite(env: SummarySiteEnv | undefined, parts: SiteParts): { site?: SiteInput; load?: (action: LoadAction) => void } {
  const [kpi, setKpi] = useState<KpiTracker | null | undefined>(undefined)
  const { sees, me, state, profiles, windchill } = parts
  const site = useMemo((): SiteInput | undefined => {
    if (!env || !sees) return undefined
    const visibleStored = (id: string) => { const found = env.onDemand.stored(id); return found ? withoutHidden(found) : null }
    return {
      sees, me: me ?? {}, items: env.items, settings: env.settings, kpi,
      releases: { state, profiles, ...(windchill ? { windchill } : {}) },
      history: { file: env.history.file, loaded: env.history.loaded, connected: parts.gitConnected },
      windchill: state.windchillSources ?? [],
      pages: dataSources(env.onDemand.pages, visibleStored, env.isDashboard, ''),
      connections: { profiles, state, viewingAs: env.viewingAs },
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [env?.items, env?.settings, env?.onDemand.pages, env?.history.file, env?.history.loaded, env?.viewingAs, parts.gitConnected, sees, me?.email, me?.name, state, profiles, windchill, kpi])
  const load = (action: LoadAction) => {
    if (action === 'kpi' && parts.readKpiTracker) runInBackground('pisummary:kpi', 'Load the KPI tracker', async () => { const read = await parts.readKpiTracker!(); setKpi(read.text == null ? null : parseTracker(read.text)); return { text: read.text == null ? 'There is no KPI tracker copy in Git yet.' : 'The KPI tracker is read.' } })
    if (action === 'history') void env?.history.reload()
    if (action === 'azure' && parts.fetchAzure) runInBackground('pisummary:fetch', 'Fetch Azure DevOps', async () => { const result = await parts.fetchAzure!(); return { text: result.skipped || `${result.ok} of ${result.targets} connection${result.targets === 1 ? '' : 's'} fetched.`, failed: Boolean(result.skipped) || result.ok < result.targets } })
  }
  return site ? { site, load } : {}
}
