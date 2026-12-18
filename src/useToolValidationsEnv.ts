import { useMemo } from 'react'
import { defaultStreams, profileForStream } from './streams'
import { normalizeReleaseSourceSettings, streamPatterns } from './releaseSettings'
import { viewSource } from './viewSources'
import { cleanDays, ownersReason as toolOwnersReason, setToolMasterList } from './toolValidationsBasics'
import { useToolValidations, type SourceData, type ToolValidationsEnv } from './useToolValidations'
import { listKnownServers, collectionUrlFrom, splitAzureUrl } from './azureCredentials'
import type { DashboardAzure } from './pages/CustomDashboardPage'
import { gitReasonOf, kindOf, type Viewer } from './menuLayout'
import { useModule } from './useModule'
import { utcToday } from './businessTime'
import { dashboardSourcesModule, querySourcesModule } from './appModules'
import type { capacityContext } from './capacity'
import type { PageProps } from './pages/types'
import type { GitStorage } from './useGitStorage'
import type { AzureWorkspace } from './useAzureWorkspace'
import type { WindchillWorkspace } from './useWindchill'
import type { Access } from './useAccess'
import type { MyWork } from './useMyWork'
import type { OnDemandStore } from './useOnDemand'
import type { MenuLayoutStore } from './useMenuLayout'
import type { PersonalViewsStore } from './usePersonalViews'
import type { DataModeStore } from './useDataMode'

// The Tool Validations master list and the data sources of the On-Demand Dashboards (split from App.tsx).
export interface ToolValidationsEnvInput {
  store: PageProps['store']; azure: AzureWorkspace; git: GitStorage; windchill: WindchillWorkspace; onDemand: OnDemandStore; menu: MenuLayoutStore
  viewer: Viewer; access: Access; my: MyWork; personalViews: PersonalViewsStore; dataMode: DataModeStore; reportAzure: AzureWorkspace
  dashboardHoursSettings: ReturnType<typeof capacityContext>
}

export function useToolValidationsEnv({ store, azure, git, windchill, onDemand, menu, viewer, access, my, personalViews, dataMode, reportAzure, dashboardHoursSettings }: ToolValidationsEnvInput) {
  // TVL-01…TVL-12: the Tool Validations master list (tool-validations.json in Git), its sources and who may change it —
  // the Tool Owner and the list's co-owners, never while viewing as someone else, with the sample or without a token that
  // can write. The Tool Validations query's tools are appended whenever its data is fetched (TVL-04).
  const toolStream = defaultStreams.find((stream) => stream.rule === 'tool')!
  const toolProfile = profileForStream(toolStream, azure.connectionProfiles)
  const releaseSources = azure.connectionProfiles.filter((profile) => profile.role === 'release-source').length
  const toolData = toolProfile ? viewSource(store.state, toolProfile.id, toolProfile.role, toolProfile.query, releaseSources) : undefined
  const toolPatterns = useMemo(() => streamPatterns(store.state.releaseSourceSettings, toolStream.name), [store.state.releaseSourceSettings, toolStream.name])
  // TVL-29: the completion date chosen in Stream mapping (TVL-20) dates the tools of the Azure DevOps sources.
  const toolCompletionField = normalizeReleaseSourceSettings(store.state.releaseSourceSettings).toolValidations?.completionField
  const toolSources = useMemo((): SourceData => ({
    streamItems: toolData?.items, patterns: toolPatterns, completionField: toolCompletionField,
    azure: azure.connectionProfiles.filter((profile) => profile.role !== 'time-tracking' && profile.id !== toolProfile?.id).map((profile) => { const data = viewSource(store.state, profile.id, profile.role, profile.query, releaseSources); return { id: profile.id, name: profile.viewName || profile.reason, items: data?.items, fetchedAt: data?.fetchedAt } }),
    windchill: windchill.views.filter((view) => view.exportFile).map((view) => { const data = windchill.sources.find((entry) => entry.viewId === view.id); return { id: view.id, name: view.name, columns: data?.columns ?? view.columns, rows: data?.rows } }),
    pages: onDemand.pages.filter((entry) => kindOf(menu.layout, entry.id) !== 'dashboard' && !entry.sample).map((entry) => ({ id: entry.id, name: entry.name, columns: entry.columns.map((column) => ({ id: column.id, name: column.name })), rows: entry.rows })),
  }), [toolData?.items, toolPatterns, toolCompletionField, azure.connectionProfiles, toolProfile?.id, store.state, releaseSources, windchill.views, windchill.sources, onDemand.pages, menu.layout])
  const toolValidations = useToolValidations(git, { items: toolData?.items, fetchedAt: toolData?.fetchedAt, patterns: toolPatterns, completionField: toolCompletionField, connection: toolProfile && { id: toolProfile.id, name: toolProfile.viewName || toolProfile.reason, shared: toolProfile.shared }, profiles: azure.connectionProfiles }, { viewer, blocked: access.viewingAs ? 'Viewing as someone else: read only, nothing is saved.' : gitReasonOf(git), by: my.self.me.name?.trim() || azure.creatorEmail.trim() }, toolSources)
  // TVL-36: Pulse Check, the Monthly pack and the cumulative chart count Tool Validations from this master list.
  setToolMasterList(toolValidations.shown.tools)
  const toolDaysKey = 'tool-validations:expiry-days'
  // TVL-18: the master list and the expiry list as data sources of the On-Demand Dashboards (the owners' dashboard tabs
  // and every other dashboard), for the roles that see Release Details.
  const toolsReadable = access.sees('release')
  // NFR-08: the data-set builder loads after the first screen.
  const sources = useModule(dashboardSourcesModule)
  const querySources = useModule(querySourcesModule)
  const toolDatasetList = useMemo(() => !sources ? [] : sources.toolDatasets({ file: toolValidations.shown, connected: toolValidations.connected, loaded: toolValidations.loaded }, toolsReadable, utcToday()), [sources, toolValidations.shown, toolValidations.connected, toolValidations.loaded, toolsReadable])
  // DSH-17…DSH-19: the Azure DevOps queries as data sources of the dashboards — the app's own queries with the viewer's
  // rights (the View as role; no My views while viewing as someone else), and the servers and projects of the connections
  // from which a builder adds a saved query (each read with the viewer's own PAT).
  const viewingAsSomeone = Boolean(access.viewingAs)
  const releaseSees = access.sees('release')
  const dashboardAzure = useMemo((): DashboardAzure => {
    const profiles = azure.connectionProfiles
    const connections = new Map<string, { server: string; project: string }>(), servers = new Map<string, string>()
    for (const profile of profiles) {
      let server = ''
      try { server = profile.baseUrl ? profile.baseUrl.replace(/\/+$/, '') : (() => { const url = new URL(profile.url); return `${url.origin}/${url.pathname.split('/').filter(Boolean)[0] ?? ''}` })() } catch { server = '' }
      const project = splitAzureUrl(profile.url, profile.baseUrl).project
      if (!server) continue
      servers.set(server.toLowerCase(), server)
      if (project) connections.set(`${server.toLowerCase()}|${project.toLowerCase()}`, { server, project })
    }
    for (const known of listKnownServers()) { try { const server = collectionUrlFrom(known.serverUrl, known.organization); servers.set(server.toLowerCase(), server) } catch { /* not a server */ } }
    return {
      connections: (wanted) => !querySources ? [] : querySources.connectionDatasets({ profiles, state: store.state, sees: (area) => area === 'release' ? releaseSees : access.sees(area), viewingAs: viewingAsSomeone }, wanted).map((found) => found.dataset),
      profiles, viewingAs: viewingAsSomeone, servers: [...servers.values()],
      queryConnections: [...connections.values()].sort((a, b) => `${a.server} ${a.project}`.localeCompare(`${b.server} ${b.project}`)),
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [querySources, azure.connectionProfiles, store.state.azureSources, store.state.releaseSource, releaseSees, viewingAsSomeone])
  const toolEnv: ToolValidationsEnv = { store: toolValidations, ownersReason: toolValidations.reason || toolOwnersReason(viewer), who: my.self.me.name?.trim() || azure.creatorEmail.trim(), personalDays: personalViews.filter(toolDaysKey, cleanDays), setPersonalDays: (days) => days === undefined ? personalViews.clearFilter(toolDaysKey) : personalViews.setFilter(toolDaysKey, days), sources: toolSources, datasets: toolDatasetList, pages: { git, onDemand, menu, viewer, me: azure.isSample ? '' : azure.creatorEmail.trim().toLowerCase() || my.self.me.name?.trim() || '', views: personalViews, dataMode, publisherName: my.self.me.name?.trim() || azure.creatorEmail.trim(), hours: { items: reportAzure.items, settings: dashboardHoursSettings, allowed: access.sees('insights') }, azure: dashboardAzure } }
  return { releaseSources, toolValidations, toolDatasetList, dashboardAzure, toolEnv }
}
