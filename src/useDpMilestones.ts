import { useMemo } from 'react'
import { defaultMatchThreshold, profileForStream, streamNamedBy } from './streams'
import { normalizeReleaseSourceSettings, streamEpics } from './releaseSettings'
import { viewSource } from './viewSources'
import { collectionUrl, isCloudBase } from './azureClient'
import { useDpMilestoneSprints } from './useDpMilestoneSprints'
import { dpMilestoneSprintsOf } from './dpMilestoneSprintSettings'
import type { PageProps } from './pages/types'
import type { GitStorage } from './useGitStorage'
import type { AzureWorkspace } from './useAzureWorkspace'
import type { Access } from './useAccess'
import type { MyWork } from './useMyWork'

export function useDpMilestones(store: PageProps['store'], azure: AzureWorkspace, git: GitStorage, access: Access, my: MyWork, releaseSources: number) {
  // DMS-10…DMS-19: DP milestone Sprints — the milestone User Stories of the DP releases (PRD, SFV, DT, IQOQ) are moved
  // to the Sprint of the milestone's done date and PRD, SFV, DT closed, as a background job. The DP rows are plain data
  // already loaded (their server is only read); the job gets the Time Writing connection's config and PAT only.
  const dpStream = useMemo(() => streamNamedBy(['DP']), [])
  const dpProfile = dpStream && !dpStream.custom ? profileForStream(dpStream, azure.connectionProfiles) : undefined
  const dpData = dpProfile ? viewSource(store.state, dpProfile.id, dpProfile.role, dpProfile.query, releaseSources) : undefined
  const sharedReleaseSettings = useMemo(() => normalizeReleaseSourceSettings(store.state.releaseSourceSettings), [store.state.releaseSourceSettings])
  const dpEpics = useMemo(() => streamEpics(store.state.releaseSourceSettings, dpStream?.name ?? 'DP'), [store.state.releaseSourceSettings, dpStream])
  const timeWritingOnCloud = useMemo(() => { try { return Boolean(azure.config) && isCloudBase(collectionUrl(azure.config!)) } catch { return false } }, [azure.config])
  const dpMilestoneView = useDpMilestoneSprints({
    config: azure.config, pat: azure.pat, rows: dpData?.items, dpFetchedAt: dpData?.fetchedAt ?? '', board: azure.items, epicIds: dpEpics, threshold: sharedReleaseSettings.matchThreshold ?? defaultMatchThreshold,
    settings: dpMilestoneSprintsOf(sharedReleaseSettings.dpMilestoneSprints), by: my.self.me.name ?? '', timeWritingFetched: azure.lastRefreshed, busy: azure.busy, isSample: azure.isSample || git.isSample, viewingAs: Boolean(access.viewingAs), readOnly: access.readOnly,
    canState: access.can('work.state'), canMove: access.can('work.move'), canRun: access.can('work.milestoneSprints'), cloud: timeWritingOnCloud,
    // Fail closed: the switch counts only once the shared settings were read from Git (DMS-13); without Git storage it stays Off.
    // Nor while this browser's planning data differs from Git (a restored backup, a switch not yet committed).
    settingsLoaded: git.connected && ['synced', 'saving'].includes(git.status) && !git.dirty,
    // DMS-17: one audit entry per User Story as soon as it is changed (or may have been, unconfirmed).
    onStep: (audit) => store.addAudit({ actor: 'u-owner', action: 'DP milestone Sprints', entity: 'AzureDevOps work item', entityId: `#${audit.item.id}`, detail: audit.detail }),
    onDone: ({ changed, allConfirmed }) => {
      // DMS-19: the stories written are merged when every write was confirmed, else the connection is fetched once.
      if (changed.length) azure.applyWorkItems(changed, 'DP milestone Sprints', `DP milestone Sprints: ${changed.length} User Stor${changed.length === 1 ? 'y' : 'ies'} changed (${changed.map((item) => `#${item.id}`).join(', ')}).`.slice(0, 300))
      if (!allConfirmed) void azure.fetchTimeWriting()
    },
  })
  return dpMilestoneView
}
