import { accessChangeProblem, accessFile, type AccessPolicy, type Action } from './access.ts'
import { partRights, type PlanningPart } from './planningSplit.ts'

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

// PSN-05: a monthly snapshot of Pulse Check is written and its pages are chosen only by who has pulse.snapshot, never in
// View as; useAccess sets it, fail closed until a policy is loaded.
let snapshotsAllowed = false
export function setPulseSnapshotsGuard(allowed: boolean) { snapshotsAllowed = allowed }
export function assertCanSavePulseSnapshot() { if (!snapshotsAllowed) throw new Error('Not saved: only people with “Pulse Check: save the monthly snapshot and choose its pages” can do this. Nothing was changed in Git.') }

// BRD-02, BRD-11: the broadcasts (broadcasts.json) are written only while the viewer may manage them (broadcast.manage),
// never in View as; useAccess sets it, fail closed until a policy is loaded.
let broadcastsAllowed = false
export function setBroadcastsGuard(allowed: boolean) { broadcastsAllowed = allowed }
// BRD-17, BRD-20: marking a task done needs no right — only one's own Done is written — but never in View as.
let broadcastDoneAllowed = false
export function setBroadcastDoneGuard(allowed: boolean) { broadcastDoneAllowed = allowed }
export function assertCanMarkBroadcastDone() { if (!broadcastDoneAllowed) throw new Error('Not saved: in View as nothing is saved to Git.') }
export function assertCanManageBroadcasts() { if (!broadcastsAllowed) throw new Error('Not saved: only people with “Reminders: add, end and remove reminders shown to the team” can change the reminders. Nothing was changed in Git.') }

// MOV-02: app-location.json (where the app has moved) is written only by the Tool Owner ("Manage pages and menu groups"),
// never in View as.
let appLocationAllowed = false
export function setAppLocationGuard(allowed: boolean) { appLocationAllowed = allowed }
export function assertCanSetAppLocation() { if (!appLocationAllowed) throw new Error('Not saved: only the Tool Owner (“Manage pages and menu groups”) sets where the app has moved. Nothing was changed.') }

// GIT-69 (PT-26): Save to Git writes a part of the shared planning data only for who may change it on its Admin page
// (planningSplit.ts partRights), never in View as; useAccess sets the rights, fail closed until a policy is loaded.
let mayDo: (action: Action) => boolean = () => false
export function setPlanningRights(may: ((action: Action) => boolean) | null) { mayDo = may ?? (() => false) }
export const maySavePart = (part: PlanningPart) => partRights[part].some((action) => mayDo(action))

// CON-267 (M06-009): the shared Windchill exports (windchill-data/, windchill-analysis/) are imported, set up and written
// only with windchill.import, never in View as; useAccess sets it, fail closed.
let windchillAllowed = false
export function setWindchillGuard(allowed: boolean) { windchillAllowed = allowed }
export const mayImportWindchill = () => windchillAllowed
export const windchillBlockedText = 'Not saved: only people with “Import Windchill exports” can import an export or change how it is read. Nothing was changed.'
export function assertCanImportWindchill() { if (!windchillAllowed) throw new Error(windchillBlockedText) }

// CON-269: the shared Feature setup, Epic setup and role starter views are written only with the right of their page, never
// in View as; useAccess sets the rights, fail closed until a policy is loaded.
let maySetup: (action: Action) => boolean = () => false
export function setSharedSetupRights(may: ((action: Action) => boolean) | null) { maySetup = may ?? (() => false) }
export const sharedSetupBlockedText = (what: string) => `Not saved: your role may not change ${what}. Nothing was changed in Git.`
function assertAny(actions: Action[], what: string) { if (!actions.some((action) => maySetup(action))) throw new Error(sharedSetupBlockedText(what)) }
export const assertCanWriteFeatureSetup = () => assertAny(['setup.feature'], 'the shared Feature setup')
export const assertCanWriteEpicSetup = () => assertAny(['setup.epic', 'setup.values'], 'the Epic setup')
export const assertCanWriteRoleStarters = () => assertAny(['storage.shared'], 'the starter views of the roles')
