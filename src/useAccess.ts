import { useCallback, useEffect, useMemo, useState } from 'react'
import { canManagePages, canManageStreams, parseAccess, rightsFor, sampleOwnerRights, serializeAccess, type AccessPolicy, type Action, type Area } from './access'
import { setAppLocationGuard, setBroadcastDoneGuard, setBroadcastsGuard, setPlanningRights, setPulseSnapshotsGuard, setSharedSetupRights, setStreamsGuard, setTableFormulasGuard, setWindchillGuard, type AccessBase } from './accessSave'
import { cachedPolicy, cachePolicy } from './accessCache'
import { blobSha } from './planningSplit'
import type { PeopleSave } from './useGitPeople'
import { guardAzureWrites } from './azureClient'
import { setMeetingWriteGuard } from './meetingWrites'
import type { GitStorage } from './useGitStorage'
import type { AzureWorkspace } from './useAzureWorkspace'
import { canViewAs, setViewAsGuard, viewAsLabel, viewAsRights, type ViewAs } from './viewAs'

type PolicyState = { scope: string; policy: AccessPolicy | null; sha: string | null; error: string; loaded: boolean }

// The viewer's access: who they are (the email entered on the Time Writing connection, the same one new work is
// assigned to) and the roles policy in Git (access.json, or the copy cached in this browser from an earlier read).
// CON-101 (fail closed): until a policy is loaded everyone is read-only — every menu area, no action. Bootstrap: when
// Git storage read that no access.json exists (the read succeeded, the file is absent), the viewer may set up the
// first roles file (access.manage only). Without an email, the policy's default role applies. The email is typed in,
// not verified.
export function useAccess(git: GitStorage, azure: AzureWorkspace, viewAs: ViewAs | null = null) {
  const email = azure.isSample ? '' : azure.creatorEmail.trim().toLowerCase()

  const scope = git.accessScope
  const { readAccess } = git
  const [state, setState] = useState<PolicyState>({ scope: '', policy: null, sha: null, error: '', loaded: false })
  // Returns the policy read (GIT-23: App compares the viewer's rights before and after a quiet load); undefined when
  // nothing was read.
  const load = useCallback(async (): Promise<AccessPolicy | null | undefined> => {
    if (!scope) return undefined
    try {
      const file = await readAccess()
      const policy = file.text == null ? null : parseAccess(file.text)
      cachePolicy(scope, policy ? serializeAccess(policy) : null)
      setState({ scope, policy, sha: file.sha, error: '', loaded: true })
      return policy
    } catch (failure) {
      // A file that cannot be read or understood keeps the last policy in force.
      setState((current) => ({ ...current, scope, policy: current.scope === scope ? current.policy : cachedPolicy(scope), error: failure instanceof Error ? failure.message : String(failure), loaded: true }))
    }
  }, [scope, readAccess, setState])
  const gitLoading = git.status === 'loading'
  useEffect(() => { if (scope && !gitLoading) void Promise.resolve().then(load) }, [scope, gitLoading, load])
  const cached = useMemo(() => cachedPolicy(scope), [scope])
  const current = state.scope === scope && scope ? state : { policy: cached, sha: null, error: '', loaded: !scope }
  // CON-101: Git storage confirmed that there is no access.json (not an error, not still loading).
  const bootstrap = Boolean(scope) && state.scope === scope && state.loaded && !state.error && !state.policy

  // The viewer's own rights decide who may use View as; while it is on, the page follows the person's or role's rights.
  // SMP-07: with the synthetic sample loaded the viewer is its sample user, a Tool Owner with every right (sampleOwnerRights);
  // its writes stay in this browser (Azure DevOps and Git storage refuse them while the sample is loaded).
  // Only for the sample's own user — no roles file is in force (the demo without Git, CON-101 would make it read-only);
  // with a roles file a person keeps their own rights on the sample too (no one gains a right by loading it).
  const sampleOwner = azure.isSample && !current.policy
  const ownRights = sampleOwner ? sampleOwnerRights() : rightsFor(current.policy, email, bootstrap)
  const active = viewAs && canViewAs(ownRights) ? viewAs : null
  const rights = active ? viewAsRights(current.policy, active) : ownRights
  const readOnly = !current.policy && !(sampleOwner && !active)
  useEffect(() => { guardAzureWrites((permission) => rights.actions.has(permission), readOnly ? 'The app is read-only until the access roles (access.json) are loaded: connect Git storage in Admin → Data & history. Nothing was changed.' : undefined, active ? '' : email) })
  useEffect(() => { setViewAsGuard(active ? viewAsLabel(active) : ''); return () => setViewAsGuard('') }, [active])
  // CON-133: Git storage writes the shared stream mapping only for those who may change it (CON-93).
  const streamsAllowed = canManageStreams(current.policy, rights)
  useEffect(() => { setStreamsGuard(streamsAllowed) }, [streamsAllowed])
  // GIT-69: each part of the shared planning data is saved only with the right of its Admin page.
  useEffect(() => { setPlanningRights(!current.policy || active ? null : (action) => action === 'streams.manage' ? streamsAllowed : rights.actions.has(action)) })
  // CON-269: the shared Feature setup, Epic setup and role starter views, each with the right of its page.
  useEffect(() => { setSharedSetupRights(!current.policy || active ? null : (action) => rights.actions.has(action)) })
  // QFC-04: the Formula columns of the tables are written only with the right of Save view for everyone, never in View as.
  const formulasAllowed = Boolean(current.policy) && !active && rights.actions.has('layout.defaults')
  useEffect(() => { setTableFormulasGuard(formulasAllowed) }, [formulasAllowed])
  // PSN-05: the monthly snapshots of Pulse Check, likewise with pulse.snapshot.
  const snapshotsAllowed = Boolean(current.policy) && !active && rights.actions.has('pulse.snapshot')
  useEffect(() => { setPulseSnapshotsGuard(snapshotsAllowed) }, [snapshotsAllowed])
  // CON-267: the Windchill exports, likewise with windchill.import (the sample's owner has it without a policy).
  const windchillAllowed = !active && rights.actions.has('windchill.import')
  useEffect(() => { setWindchillGuard(windchillAllowed) }, [windchillAllowed])
  // BRD-11: the broadcasts, likewise with broadcast.manage.
  const broadcastsAllowed = Boolean(current.policy) && !active && rights.actions.has('broadcast.manage')
  useEffect(() => { setBroadcastsGuard(broadcastsAllowed) }, [broadcastsAllowed])
  useEffect(() => { setBroadcastDoneGuard(!active) }, [active])
  // MOV-02: where the app has moved — the Tool Owner only.
  const appLocationAllowed = Boolean(current.policy) && !active && canManagePages(current.policy, rights)
  useEffect(() => { setAppLocationGuard(appLocationAllowed) }, [appLocationAllowed])
  // PM-49 (KB-190): the PI Review Meeting writers in Git storage check the viewer's rights themselves (meetingWrites.ts),
  // and only once this scope's access.json was read — not from the copy cached in this browser, not after a failed read
  // (fail closed, M08-101, KB-271).
  const rolesRead = Boolean(scope) && state.scope === scope && state.loaded && !state.error && Boolean(state.policy)
  useEffect(() => { setMeetingWriteGuard((right) => rolesRead && rights.actions.has(right as Action), rolesRead) })

  // CON-131, CON-132: every save of access.json passes the same rule and is written over the version it was made from
  // (base: the policy and sha a draft started from; by default the policy loaded now), so a newer file is never lost.
  // PAL-04: it is one commit with its entries of the People and access log (and, from the person's drawer, with the
  // profile change: with); a refused save writes neither.
  async function save(policy: AccessPolicy, message: string, base: AccessBase = { policy: current.policy, sha: current.sha }, with_: Omit<PeopleSave, 'access' | 'message'> = {}) {
    const result = await git.savePeople({ ...with_, message: message || 'Update access.json', access: { base, after: policy, email } })
    const sha = result.access ? await blobSha(result.access.text) : base.sha ?? ''
    cachePolicy(scope, serializeAccess(policy))
    setState({ scope, policy: parseAccess(serializeAccess(policy)), sha, error: '', loaded: true })
    return { sha, commitUrl: result.commitUrl, result }
  }

  return {
    email,
    policy: current.policy, sha: current.sha, loaded: current.loaded, error: current.error, path: git.accessPath, history: git.accessHistory,
    // CON-101: no roles file loaded, so the app is read-only; bootstrap: none exists yet, so the viewer may set one up.
    readOnly, bootstrap,
    rights, ownRights, canViewAs: canViewAs(ownRights), viewingAs: active,
    sees: (area: Area) => rights.areas.has(area),
    can: (action: Action) => rights.actions.has(action),
    // CON-93: the stream mapping and its query logic: Tool Owners (or, while none exists, those who manage access).
    canManageStreams: streamsAllowed || (sampleOwner && !active),
    // SMP: the sample user manages the pages and menu (a Tool Owner) whatever the roles file says.
    sampleOwner: sampleOwner && !active,
    reload: load, save,
  }
}
export type Access = ReturnType<typeof useAccess>
