import { accessChangeProblem, accessFile, type AccessPolicy } from './access.ts'

// CON-131, CON-132 (AR-002, AR-003): the one way access.json is saved. Every writer (Role rights, the People drawer, the
// bulk Set access role…, Access for emails not in Azure DevOps) saves through useAccess.save → the People and access
// commit (peopleSave.commitPeopleChange, PAL-04), which passes the same rule (checkAccessSave → accessChangeProblem)
// against the policy the change was made from (base) and refuses the commit when access.json at the branch's head is not
// the version (blob sha) of that policy: when someone else saved access.json since, nothing of theirs is overwritten —
// and nothing of the save (profile, log entries) is written either.
export type AccessBase = { policy: AccessPolicy | null; sha: string | null }
export const accessConflictText = `Not saved: someone else saved ${accessFile} in Git after you started this change, so it was not written over theirs. Your change is kept here: choose Reload from Git to see theirs, then make your change again.`
export function checkAccessSave(base: AccessBase, after: AccessPolicy, email: string) {
  const problem = accessChangeProblem(base.policy, after, email)
  if (problem) throw new Error(problem)
}

// CON-133 (AR-001): CON-93 also inside Git storage — the shared stream mapping (azure-views.json) and the data files of
// its connections are written only while the viewer may change the stream mapping (canManageStreams). useAccess sets
// it; fail closed: until a policy is loaded nobody may.
let streamsAllowed = false
export function setStreamsGuard(allowed: boolean) { streamsAllowed = allowed }
export const streamsBlockedText = 'Not saved: only a Tool Owner (“Change the stream mapping”) can change the shared stream mapping in Git (CON-93). Nothing was changed in Git.'
export function assertCanManageStreams() { if (!streamsAllowed) throw new Error(streamsBlockedText) }

// QFC-04: the shared Formula columns (table-formulas.json) are written only while the viewer may save a view for everyone
// (layout.defaults, UI-20), checked again where the file is written; useAccess sets it, fail closed until a policy is loaded.
let tableFormulasAllowed = false
export function setTableFormulasGuard(allowed: boolean) { tableFormulasAllowed = allowed }
export const tableFormulasBlockedText = 'Not saved: only people with “Table, chart and page defaults” can change the Formula columns of the tables. Nothing was changed in Git.'
export function assertCanChangeTableFormulas() { if (!tableFormulasAllowed) throw new Error(tableFormulasBlockedText) }

// BRD-02, BRD-11: the broadcasts (broadcasts.json) are written only while the viewer may manage them (broadcast.manage),
// never in View as; useAccess sets it, fail closed until a policy is loaded.
let broadcastsAllowed = false
export function setBroadcastsGuard(allowed: boolean) { broadcastsAllowed = allowed }
export function assertCanManageBroadcasts() { if (!broadcastsAllowed) throw new Error('Not saved: only people with “Broadcasts: add, end and remove notices shown to the team” can change the broadcasts. Nothing was changed in Git.') }
