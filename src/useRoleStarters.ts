import { useEffect, useRef } from 'react'
import { recordJob } from './backgroundJobs'
import { applyStarters, parseStarters, startersBlocked } from './roleStarters'
import type { GitStorage } from './useGitStorage'
import type { AzureWorkspace } from './useAzureWorkspace'
import type { Access } from './useAccess'

export function useRoleStarters(azure: AzureWorkspace, git: GitStorage, access: Access, setupSynced: boolean) {
  // SET-23: the starter views of the person's own access roles (other-views/role-starters.json) copied once into their
  // My views on this computer — at start once the setup and the roles are loaded, and with every load from Git. Never in
  // View as, with the sample or without Git storage or a work email (startersBlocked); nothing is written to Git.
  const startersRef = useRef<() => Promise<string>>(async () => '')
  useEffect(() => { startersRef.current = async () => {
    if (startersBlocked({ email: azure.creatorEmail, connected: git.connected, isSample: azure.isSample || git.isSample, viewingAs: Boolean(access.viewingAs) }) || !access.policy) return 'starter views: none for now'
    const file = parseStarters((await git.readRoleStarters()).text)
    const result = applyStarters(file, access.ownRights.roles, git.streamsRepository, azure.creatorEmail)
    if (result.ids.length) {
      azure.reloadConnectionProfiles()
      recordJob('starter-views', 'Starter views for your role', { text: `Added for your role: ${result.copied.join(', ')}. They move into your My Playground as pages of your own (only you see them); keep or delete them there.` })
      for (const id of result.ids) void azure.fetchConnection(id)
    }
    return `starter views (${result.copied.length} added)`
  } })
  const startersApplied = useRef(false)
  useEffect(() => {
    if (startersApplied.current || !setupSynced || !access.policy || !git.connected) return
    startersApplied.current = true
    void startersRef.current().catch(() => undefined)
  }, [setupSynced, access.policy, git.connected])
  return startersRef
}
