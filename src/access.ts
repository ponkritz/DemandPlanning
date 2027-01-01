// Role-based access: which menu areas each role sees and which actions it may take, and which roles each person
// (by the email of their Azure DevOps PAT) has. The policy is access.json in the Git data repository, next to the
// planning data, so only people who can write to that repository can change it. CON-101 (fail closed): until a policy
// is loaded everyone is read-only — every menu area is shown, no action is allowed — except that, once Git storage
// confirmed that no access.json exists, the viewer may create the first one (access.manage only). This decides what
// the app shows; Azure DevOps and GitHub still decide what each person's own tokens can read and change.
// CON-93: Tool Owner — the only role that changes the stream mapping and its query logic (streams.manage).
export const roles = ['Tool Owner', 'Admin', 'Product Owner', 'People Manager', 'Scrum Master', 'Team Member'] as const
export type Role = typeof roles[number]

export const areas = [
  { key: 'overview', label: 'My dashboard' },
  // MYD-05: the team's insights for selected roles only (Dashboard, Pulse Check, PI Review); My dashboard is for everyone.
  { key: 'insights', label: 'Team insights (Team Capacity, Pulse Check, PI Review)' },
  { key: 'mywork', label: 'My Tasks [Board]' },
  { key: 'bulk', label: 'Sprint check' },
  { key: 'monthly', label: 'Time Writing' },
  { key: 'board', label: 'I&D Board backlogs' },
  { key: 'health', label: 'Backlog Health' },
  { key: 'release', label: 'Release Details (on-prem views, Windchill exports)' },
  // CON-159: the Baselines area ('baselines') and its action ('baselines.edit') were removed with the page (NAV-65); an
  // older access.json that lists them is still read — the unknown keys are dropped, nothing is refused.
  // CON-117: the QE Mapping area ('qemapping') and its action ('qemapping.edit') were removed with the page; an older
  // access.json that lists them is still read — the unknown keys are dropped, nothing is refused.
  // NAV-100: the area 'snapshots' was removed with the page; an older access.json that lists it is still read.
  { key: 'docs', label: 'Documentation' },
  // OND-01 (permissions 4): the On-Demand pages (CoNQ and the pages added there). A file older than permissions 4 shows
  // it to every role it lists, as the starting matrix does.
  { key: 'ondemand', label: 'On-Demand pages (CoNQ …)', since: 4 },
  // REC-04 (permissions 14): the pages Risks, Improvements and AI Initiatives under Data Insights — each its own area,
  // allowed for every role in the starting matrix. A file older than permissions 14 gives them to every role it lists.
  // The area decides only whether the page is shown: recording from Home needs no area (RSK-01, IMP-01, AII-01).
  { key: 'risks', label: 'Risks', since: 14 },
  { key: 'improvements', label: 'Improvements', since: 14 },
  { key: 'initiatives', label: 'AI Initiatives', since: 14 },
  // CAP-153: the areas 'holidays' and 'leave' were removed with their pages; an older access.json that lists them is
  // still read. What a person may do there are the rights holidays.edit, work.hours and leave.all.
  // PIR-261: the area of the retired preview PI Review Testing ('pitesting', permissions 15) was removed with the page;
  // an access.json that still lists it (in areas or deny) is read without an error — the unknown key is dropped, nothing
  // is refused, no other right changes — and saved again it is gone. The permissions number stays 15 (CON-103: it marks
  // when a right was added; a removed one needs no migration, as for CON-117).
] as const
export type Area = typeof areas[number]['key']

// CON-94: every action is a permission of its own, in groups, each Allow, Deny or Not set per role. legacy: the action
// of access.json files written before CON-94 whose holders get this permission ('*': everyone, as the app had no
// check for it then), so nothing becomes more open or more closed than it was.
export const actionGroups = ['Work items in Azure DevOps', 'Release data', 'Streams', 'Setup', 'Capacity and time', 'People and access', 'Reports and sharing', 'On-Demand', 'Risks, improvements and AI initiatives'] as const
export const actions = [
  { key: 'azure.write', group: 'Work items in Azure DevOps', label: 'Create Features, User Stories and Tasks', legacy: 'azure.write' },
  { key: 'azure.createForOthers', group: 'Work items in Azure DevOps', label: 'Assign new work to other people', legacy: 'azure.createForOthers' },
  { key: 'work.edit', group: 'Work items in Azure DevOps', label: 'Edit the fields of a work item', legacy: 'azure.write' },
  { key: 'work.state', group: 'Work items in Azure DevOps', label: 'Change the state (Active, Closed), Close Features', legacy: 'azure.write' },
  { key: 'work.move', group: 'Work items in Azure DevOps', label: 'Move to another Sprint or PI (Sprint check, PI check)', legacy: 'azure.write' },
  { key: 'work.hours', group: 'Work items in Azure DevOps', label: 'Enter planned and actual hours (Time Writing)', legacy: 'azure.write' },
  { key: 'work.comment', group: 'Work items in Azure DevOps', label: 'Add a comment', legacy: 'azure.write' },
  { key: 'work.bulk', group: 'Work items in Azure DevOps', label: 'Bulk create Features (Digital Platform, Interoperability, Content)', legacy: 'azure.write' },
  // DMS-13 (permissions 13): let this person's app move and close the milestone User Stories of DP releases by itself
  // (with Change the state and Move to another Sprint or PI). A file older than permissions 13 gives it as the starting
  // matrix does (Tool Owner, Admin) to the roles it lists.
  { key: 'work.milestoneSprints', group: 'Work items in Azure DevOps', label: 'Digital Platform milestone Sprints: move and close the milestone User Stories of Digital Platform releases automatically', legacy: 'work.milestoneSprints', since: 13 },
  // CON-113 (permissions 7, PIR-13): post the PI Review of any Feature as a new comment (the leads). A Feature's own
  // assignee posts its review with "Add a comment". A file older than permissions 7 gives it as the starting matrix does
  // (Tool Owner, Admin, People Manager) to the roles it lists.
  { key: 'pireview.post', group: 'Work items in Azure DevOps', label: 'PI Review: post the review of a Feature', legacy: 'pireview.post', since: 7 },
  { key: 'windchill.import', group: 'Release data', label: 'Import Windchill exports', legacy: 'windchill.import' },
  { key: 'data.export', group: 'Release data', label: 'Export tables (Excel, CSV)', legacy: '*' },
  { key: 'streams.manage', group: 'Streams', label: 'Change the stream mapping and its query logic: servers, projects and queries of the streams, their data sets, release naming (Tool Owner)', legacy: 'streams.manage' },
  { key: 'streams.options', group: 'Streams', label: 'Streams: Epics to match Features in, shared bulk creation Epics', legacy: 'settings.manage' },
  { key: 'setup.feature', group: 'Setup', label: 'Edit the shared Feature setup', legacy: '*' },
  // EPS-04 (permissions 3): the Epic setup's fields and its value lists.
  { key: 'setup.epic', group: 'Setup', label: 'Edit the Epic setup (Feature fields per Epic, title pattern, Copy to Epics)', legacy: 'settings.manage', since: 3 },
  { key: 'setup.values', group: 'Setup', label: 'Edit Epic setup value lists and User Story templates', legacy: 'settings.manage', since: 3 },
  // CON-114 (permissions 8, PIR-19…PIR-24): set up the PI Review form — its fields, the headings written in the comment,
  // types, options, required, defaults and help (pi-review-form.json in Git). A file older than permissions 8 gives it
  // as the starting matrix does (Scrum Master and Tool Owner) to the roles it lists.
  { key: 'pireview.setup', group: 'Setup', label: 'PI Review: set up the review form (fields, headings, choices)', legacy: 'pireview.setup', since: 8 },
  // PIR-180 (permissions 10): conduct the PI Review Meeting — Conduct PI Meeting, Download .pptx and the Conduct mode of the
  // meeting on screen (arrange and hide its sections and slides, saved with the PI's meeting in Git). The starting matrix:
  // Tool Owner, Admin, Scrum Master and People Manager. A file older than permissions 10 gives it as the starting matrix does to the roles
  // it lists and also to every role that holds "PI Review: post the review of a Feature" or "PI Review: set up the review
  // form" there (who could conduct before keeps it).
  { key: 'pireview.conduct', group: 'Reports and sharing', label: 'PI Review Meeting: conduct (build, download, arrange and hide slides)', legacy: 'pireview.conduct', since: 10 },
  // PUB-03 (permissions 12): publish a report page (Team Capacity, a stream's Release page,
  // Backlog Health) as an interactive HTML file — on the pages whose menu area the person sees (PUB-02). The
  // starting matrix: Tool Owner, Admin, Product Owner and Scrum Master. A file older than permissions 12 gives it as the
  // starting matrix does to the roles it lists.
  { key: 'pages.publish', group: 'Reports and sharing', label: 'Publish report pages as interactive HTML', legacy: 'pages.publish', since: 12 },
  // CON-115 (permissions 9, LST-12): create, refresh from Azure DevOps, edit and remove the built-in lists (shared-lists.json
  // in Git) that On-Demand columns use. A file older than permissions 9 gives it as the starting matrix does (Tool Owner,
  // Admin and Scrum Master) to the roles it lists. Page co-owners create and refresh lists too
  // (src/sharedLists.ts, listsBlock) — ownership is per page in menu-layout.json, not a role.
  // PSN-05, PSN-09 (permissions 18): save Pulse Check's monthly snapshot and choose its pages. The starting matrix: Tool Owner,
  // Admin and People Manager. A file older than permissions 18 gives it as the starting matrix does to the roles it lists.
  { key: 'pulse.snapshot', group: 'Reports and sharing', label: 'Pulse Check: save the monthly snapshot and choose its pages', legacy: 'pulse.snapshot', since: 18 },
  { key: 'lists.manage', group: 'Setup', label: 'Manage built-in lists (create, refresh from Azure DevOps, edit, remove)', legacy: 'lists.manage', since: 9 },
  { key: 'capacity.settings', group: 'Capacity and time', label: 'Capacity and absence, calculation profiles', legacy: 'settings.manage' },
  { key: 'capacity.rules', group: 'Capacity and time', label: 'Bucket rules and insight thresholds', legacy: 'settings.manage' },
  { key: 'capacity.time', group: 'Capacity and time', label: 'Holidays and common activities', legacy: 'settings.manage' },
  // CAP-141 (permissions 20): change the days of the Holiday Calendar. The starting matrix: every role; a file older than
  // permissions 20 gives it to every role it lists.
  { key: 'holidays.edit', group: 'Capacity and time', label: 'Holiday Calendar: add, change, remove and upload days', legacy: 'holidays.edit', since: 20 },
  { key: 'leave.all', group: 'Capacity and time', label: 'Leave Calendar: see the leave dates of everyone', legacy: 'leave.all', since: 21 },
  { key: 'capacity.periods', group: 'Capacity and time', label: 'Month locks and locking a month’s figures', legacy: 'settings.manage' },
  { key: 'capacity.history', group: 'Capacity and time', label: 'Import historical hours', legacy: 'settings.manage' },
  { key: 'people.edit', group: 'People and access', label: 'Edit people (region, team role, reports to, dates), remove and restore', legacy: 'settings.manage' },
  { key: 'people.capacityRoles', group: 'People and access', label: 'Capacity roles', legacy: 'settings.manage' },
  { key: 'access.manage', group: 'People and access', label: 'Edit roles and members (Role rights)', legacy: 'access.manage' },
  { key: 'access.viewAs', group: 'People and access', label: 'View as another person or role', legacy: 'access.manage' },
  { key: 'pack.text', group: 'Reports and sharing', label: 'Monthly pack: edit the text', legacy: '*' },
  { key: 'pack.setup', group: 'Reports and sharing', label: 'Monthly pack: setup (lines, KPIs)', legacy: 'settings.manage' },
  { key: 'layout.defaults', group: 'Reports and sharing', label: 'Table, chart and page defaults, Get started links', legacy: 'settings.manage' },
  { key: 'storage.shared', group: 'Reports and sharing', label: 'Shared setup in Git, master data, audit', legacy: 'settings.manage' },
  // BRD-02 (permissions 16): add, end and remove the team's broadcasts (broadcasts.json in Git). The starting matrix: Tool
  // Owner and Admin. A file older than permissions 16 gives it as the starting matrix does to the roles it lists.
  { key: 'broadcast.manage', group: 'Reports and sharing', label: 'Reminders: add, end and remove reminders shown to the team', legacy: 'broadcast.manage', since: 16 },
  // CON-103 (permissions 4): the On-Demand pages' setup and their rows — a group of their own, as they are their own
  // menu area and their own data (not release data). A file older than permissions 4 gives them as the starting matrix
  // does (Tool Owner and Admin) to the roles it lists; nobody had them before (no older permission covered them).
  { key: 'ondemand.setup', group: 'On-Demand', label: 'Set up On-Demand pages (pages, columns, options)', legacy: 'ondemand.setup', since: 4 },
  { key: 'ondemand.edit', group: 'On-Demand', label: 'Edit On-Demand data (rows)', legacy: 'ondemand.edit', since: 4 },
  // CON-106 (permissions 5): the page builder (PGB-08) — create, rename, reorder, configure and remove menu groups, add,
  // move and remove any added page and name co-owners. A file older than permissions 5 gives it as the starting matrix
  // does: to a listed Tool Owner only (a file without the Tool Owner role gives that role every right, CON-93).
  { key: 'pages.manage', group: 'On-Demand', label: 'Manage pages and menu groups (Tool Owner)', legacy: 'pages.manage', since: 5 },
  // CON-107 (permissions 6): building the On-Demand Dashboards (DSH-09) — add, edit, arrange and copy blocks, tabs and
  // filters — on every dashboard; "Set up On-Demand pages" does not give it (it covers the table pages). A file older
  // than permissions 6 gives it as the starting matrix does: to a listed Tool Owner only (a file without the Tool Owner
  // role gives that role every right, CON-93). The page's and its group's co-owners keep building their dashboard.
  { key: 'dashboards.build', group: 'On-Demand', label: 'Build On-Demand Dashboards (blocks, tabs, filters — every dashboard)', legacy: 'dashboards.build', since: 6 },
  // REC-05 (permissions 14): act on ANYONE's entry of a kind on its page — they replace the rights PI Review Meeting:
  // conduct gave there (RSK-09, IMP-05, AII-06). The starting matrix: Tool Owner, Admin, Product Owner. A file older than
  // permissions 14 gives each to those roles it lists AND to every role that holds pireview.conduct there (nobody loses a
  // right). The recorder keeps the actions on their own entries without them.
  { key: 'risks.manage', group: 'Risks, improvements and AI initiatives', label: 'Risks: change, close, reopen and remove anyone’s risk', legacy: 'risks.manage', since: 14 },
  { key: 'improvements.manage', group: 'Risks, improvements and AI initiatives', label: 'Improvements: change, close, reopen and remove anyone’s improvement', legacy: 'improvements.manage', since: 14 },
  { key: 'initiatives.manage', group: 'Risks, improvements and AI initiatives', label: 'AI initiatives: change and remove anyone’s AI initiative', legacy: 'initiatives.manage', since: 14 },
  // RIN-01 (permissions 17): add, change, arrange and remove the charts and tables of a kind's Insights tab — split from
  // its manage right; a file older than 17 gives each to the roles that hold the kind's manage right there (nobody gains
  // or loses). Also given to named people in People & access (grants, RIN-03).
  { key: 'risks.insights', group: 'Risks, improvements and AI initiatives', label: 'Risks: add and change Insights (charts and tables)', legacy: 'risks.manage', since: 17 },
  { key: 'improvements.insights', group: 'Risks, improvements and AI initiatives', label: 'Improvements: add and change Insights (charts and tables)', legacy: 'improvements.manage', since: 17 },
  { key: 'initiatives.insights', group: 'Risks, improvements and AI initiatives', label: 'AI initiatives: add and change Insights (charts and tables)', legacy: 'initiatives.manage', since: 17 },
] as const
export type Action = typeof actions[number]['key']

// deny (CON-94): the areas and actions a role denies; since 9 Dec 2026 a denial removes a right only when none of the
// person's other roles allows it (the highest access applies).
export type Permission = Area | Action
export interface RoleRights { areas: Area[]; actions: Action[]; deny?: Permission[] }
// grants (RIN-03): rights given to a person by work e-mail besides their roles — only the Insights rights of the records.
export interface AccessPolicy { schema: 1; defaultRole: Role | null; roles: Record<Role, RoleRights>; members: Record<string, Role[]>; grants?: Record<string, Action[]> }
// restricted: a loaded policy decides the rights (false: no policy loaded, so the fail-closed rights apply).
export interface Rights { areas: Set<Area>; actions: Set<Action>; roles: Role[]; restricted: boolean }

const allAreas = areas.map((entry) => entry.key) as Area[]
const allActions = actions.map((entry) => entry.key) as Action[]
const myWork: Area[] = ['mywork', 'bulk', 'monthly']
// REC-04, REC-05: the pages of the shared records and the right to act on anyone's entries there.
const recordAreas: Area[] = ['risks', 'improvements', 'initiatives']
export const recordManage: readonly Action[] = ['risks.manage', 'improvements.manage', 'initiatives.manage']
export const recordInsights: readonly Action[] = ['risks.insights', 'improvements.insights', 'initiatives.insights']

export const accessFile = 'access.json'
export const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
export const normalEmail = (value: string) => value.trim().toLowerCase()

// The starting matrix (editable in Admin → People & access → Role rights): Backlog Health only for Scrum Masters, Product Owners and Admins.
const workActions: Action[] = ['azure.write', 'work.edit', 'work.state', 'work.move', 'work.hours', 'work.comment']
const everyone: Action[] = [...workActions, 'holidays.edit']
export function defaultPolicy(adminEmail = ''): AccessPolicy {
  return inOrder({
    schema: 1,
    defaultRole: 'Team Member',
    roles: {
      'Tool Owner': { areas: [...allAreas], actions: [...allActions] },
      'Admin': { areas: [...allAreas], actions: allActions.filter((action) => action !== 'streams.manage' && action !== 'pages.manage' && action !== 'dashboards.build' && action !== 'pireview.setup' && action !== 'leave.all') },
      // CON-94: the starting matrix; each cell can be set to Allow, Deny or Not set in Role rights.
      // CON-264 (permissions 19): the Product Owner sees Team insights, without conducting the PI Review Meeting.
      'Product Owner': { areas: ['overview', 'insights', 'board', 'health', 'release', 'docs', 'ondemand', ...recordAreas], actions: [...everyone, 'work.bulk', 'azure.createForOthers', 'data.export', 'pack.text', 'pages.publish', ...recordManage, ...recordInsights] },
      'People Manager': { areas: ['overview', 'insights', ...myWork, 'board', 'release', 'docs', 'ondemand', ...recordAreas], actions: [...everyone, 'work.bulk', 'pireview.post', 'pireview.conduct', 'azure.createForOthers', 'data.export', 'pack.text', 'pulse.snapshot', 'leave.all'] },
      // CON-150 (permissions 11, D3): the Scrum Master sees all of Team insights, so they open PI Review and conduct there.
      'Scrum Master': { areas: ['overview', 'insights', ...myWork, 'board', 'health', 'release', 'docs', 'ondemand', ...recordAreas], actions: [...everyone, 'azure.createForOthers', 'data.export', 'setup.feature', 'setup.epic', 'pireview.setup', 'lists.manage', 'pireview.conduct', 'pages.publish'] },
      'Team Member': { areas: ['overview', ...myWork, 'board', 'release', 'docs', 'ondemand', ...recordAreas], actions: [...everyone, 'data.export'] },
    },
    members: isEmail(adminEmail) ? { [normalEmail(adminEmail)]: ['Admin'] } : {},
  })
}
// Every list in catalog order, as a file is read back.
const order = [...allAreas, ...allActions] as Permission[]
const sorted = <T extends Permission>(list: T[]) => order.filter((key) => list.includes(key as T)) as T[]
function inOrder(policy: AccessPolicy): AccessPolicy {
  for (const rights of Object.values(policy.roles)) { rights.areas = sorted(rights.areas); rights.actions = sorted(rights.actions); if (rights.deny) rights.deny = sorted(rights.deny) }
  return policy
}

const pick = <T extends string>(value: unknown, allowed: readonly T[]) => Array.isArray(value) ? allowed.filter((entry) => value.includes(entry)) : []
// The permissions that did not exist before CON-94 (their presence marks a file written with the split permissions).
// 'qemapping.edit' (removed, CON-117) still marks such a file.
const newKeys = new Set<string>(['setup.epic', 'setup.values', 'work.edit', 'work.state', 'work.move', 'work.hours', 'work.comment', 'work.bulk', 'release.counts', 'qemapping.edit', 'data.export', 'streams.options', 'setup.feature', 'capacity.settings', 'capacity.rules', 'capacity.time', 'capacity.periods', 'capacity.history', 'people.edit', 'people.capacityRoles', 'access.viewAs', 'pack.text', 'pack.setup', 'layout.defaults', 'storage.shared', 'ondemand.setup', 'ondemand.edit', 'pages.manage', 'dashboards.build', 'pireview.post', 'pireview.setup', 'lists.manage', 'pireview.conduct', 'risks.manage', 'improvements.manage', 'initiatives.manage', 'broadcast.manage'])

// CON-150 (permissions 11, D3): a file older than permissions 11 whose Scrum Master still has exactly the menu areas of
// the former starting matrix gets Team insights for that role; a Scrum Master whose areas were changed keeps them as
// written, no other role changes and nothing is removed. Saved again, the file is permissions 11 and taken as written.
export const formerScrumMasterAreas: readonly Area[] = ['overview', ...myWork, 'board', 'health', 'release', 'docs', 'ondemand']
export const scrumMasterInsights = (version: number, role: Role, read: readonly Area[]) => version < 11 && role === 'Scrum Master'
  && read.length === formerScrumMasterAreas.length && formerScrumMasterAreas.every((area) => read.includes(area))

// CON-264 (permissions 19): the same once for the Product Owner, for a file older than permissions 19.
export const formerProductOwnerAreas: readonly Area[] = ['overview', 'board', 'health', 'release', 'docs', 'ondemand']
export const productOwnerInsights = (version: number, role: Role, read: readonly Area[]) => version < 19 && role === 'Product Owner'
  && read.length === formerProductOwnerAreas.length && formerProductOwnerAreas.every((area) => read.includes(area))

// Reads access.json: unknown roles, areas, actions and invalid emails are dropped; a role missing from the file has no
// rights. Throws on anything that is not an access policy, so a broken file is reported rather than ignored.
export function parseAccess(text: string): AccessPolicy {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { throw new Error(`${accessFile} is not valid JSON.`) }
  const input = raw as Partial<Record<keyof AccessPolicy, unknown>> | null
  if (!input || typeof input !== 'object' || input.schema !== 1 || !input.roles || typeof input.roles !== 'object' || !input.members || typeof input.members !== 'object') throw new Error(`${accessFile} is not an access file (schema 1 with roles and members).`)
  const rolesIn = input.roles as Record<string, Partial<Record<keyof RoleRights, unknown>> | undefined>
  const members: Record<string, Role[]> = {}
  for (const [email, value] of Object.entries(input.members as Record<string, unknown>)) {
    const assigned = pick(value, roles)
    if (isEmail(email) && assigned.length) members[normalEmail(email)] = [...new Set([...(members[normalEmail(email)] ?? []), ...assigned])]
  }
  // A file written before Team insights existed: the roles that saw the Data Insights then and lead people (Admin,
  // People Manager) keep the team's insights; every other role keeps My dashboard only.
  const before = !Object.values(rolesIn).some((role) => Array.isArray(role?.areas) && role.areas.includes('insights'))
  // CON-103: an area or action added with permissions 4 or later (since) starts as in the starting matrix for each role a
  // file older than it lists; a role missing from the file still has no rights.
  const version = Number((input as { permissions?: unknown }).permissions) || 0
  const starting = defaultPolicy()
  const sinceOf = (key: Permission) => ([...areas, ...actions].find((entry) => entry.key === key) as { since?: number } | undefined)?.since ?? 0
  const added = (key: Permission, role: Role) => !recordInsights.includes(key as Action) && sinceOf(key) >= 4 && sinceOf(key) > version && Boolean(rolesIn[role]) && (isArea(key) ? (starting.roles[role].areas as Permission[]) : (starting.roles[role].actions as Permission[])).includes(key)
  // NAV-100: an area list that named the removed page Snapshots was changed by hand, so it is not the former starting one.
  const changedByHand = (role: Role) => { const listed = rolesIn[role]?.areas; return Array.isArray(listed) && listed.includes('snapshots') }
  const areasOf = (role: Role) => { const listed = pick(rolesIn[role]?.areas, allAreas); const kept = before && listed.includes('overview') && (role === 'Tool Owner' || role === 'Admin' || role === 'People Manager') ? allAreas.filter((area) => listed.includes(area) || area === 'insights') : listed; const read = allAreas.filter((area) => kept.includes(area) || added(area, role)); const menu = read.filter((area) => !recordAreas.includes(area)); return !changedByHand(role) && (scrumMasterInsights(version, role, menu) || productOwnerInsights(version, role, menu)) ? allAreas.filter((area) => area === 'insights' || read.includes(area)) : read }
  // CON-94: a file written before the permissions were split lists only the old actions: each new permission is
  // allowed where its old action was (or for everyone, where the app had no check), so nothing changes for anyone.
  // permissions: 2 or 3 marks a file saved with the split permissions (so a role left with old keys only is not
  // migrated again). A permission added after the file's version (since) starts as in the starting matrix.
  const split = version >= 2 || Object.values(rolesIn).some((role) => Array.isArray(role?.actions) && role.actions.some((key) => newKeys.has(key as Action)))
  const actionsOf = (raw: unknown, role: Role) => {
    const listed = Array.isArray(raw) ? raw as string[] : []
    const read = split ? allActions.filter((key) => listed.includes(key) || added(key, role) || (version >= 2 && !recordInsights.includes(key) && sinceOf(key) > version && Boolean(rolesIn[role]) && starting.roles[role].actions.includes(key)))
      : allActions.filter((key) => { const legacy = actions.find((entry) => entry.key === key)!.legacy; return listed.includes(key) || added(key, role) || legacy === '*' || listed.includes(legacy) })
    // PIR-180: before permissions 10 the PI Review leads and the form setup holders conducted the meeting; they keep it.
    const conducting = version < 10 && !read.includes('pireview.conduct') && (read.includes('pireview.post') || read.includes('pireview.setup')) ? allActions.filter((key) => key === 'pireview.conduct' || read.includes(key)) : read
    // REC-05: before permissions 14 PI Review Meeting: conduct closed and removed anyone's risk, improvement and AI
    // initiative; the roles that hold it keep acting on everyone's entries, now through the three manage permissions.
    const managing = version < 14 && conducting.includes('pireview.conduct') ? allActions.filter((key) => recordManage.includes(key) || conducting.includes(key)) : conducting
    // RIN-01: before permissions 17 a kind's manage right changed its Insights; the roles that hold it keep doing so.
    return version < 17 ? allActions.filter((key) => managing.includes(key) || (recordInsights.includes(key) && managing.includes(key.replace('.insights', '.manage') as Action))) : managing
  }
  const denyOf = (raw: unknown): Partial<RoleRights> => { const denied = pick(raw, [...allAreas, ...allActions] as Permission[]); return denied.length ? { deny: denied } : {} }
  return {
    schema: 1,
    defaultRole: roles.includes(input.defaultRole as Role) ? input.defaultRole as Role : null,
    // CON-93: a file written before the Tool Owner role keeps its roles; Tool Owner gets every right until it is set.
    roles: Object.fromEntries(roles.map((role) => [role, role === 'Tool Owner' && !rolesIn[role] ? { areas: [...allAreas], actions: [...allActions] } : { areas: areasOf(role), actions: actionsOf(rolesIn[role]?.actions, role), ...denyOf(rolesIn[role]?.deny) }])) as Record<Role, RoleRights>,
    members,
    ...grantsOf(input.grants),
  }
}
// RIN-03: the grants read — a valid work e-mail with at least one of the Insights rights; anything else left out.
function grantsOf(raw: unknown): Pick<AccessPolicy, 'grants'> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const grants: Record<string, Action[]> = {}
  for (const [email, value] of Object.entries(raw)) { const given = pick(value, recordInsights); if (isEmail(email) && given.length) grants[normalEmail(email)] = [...new Set([...(grants[normalEmail(email)] ?? []), ...given])] }
  return Object.keys(grants).length ? { grants } : {}
}

export function serializeAccess(policy: AccessPolicy) {
  const members = Object.fromEntries(Object.entries(policy.members).filter(([email, assigned]) => isEmail(email) && assigned.length).sort(([a], [b]) => a.localeCompare(b)).map(([email, assigned]) => [normalEmail(email), roles.filter((role) => assigned.includes(role))]))
  const grants = Object.fromEntries(Object.entries(policy.grants ?? {}).filter(([email, given]) => isEmail(email) && given.some((key) => recordInsights.includes(key))).sort(([a], [b]) => a.localeCompare(b)).map(([email, given]) => [normalEmail(email), recordInsights.filter((key) => given.includes(key))]))
  return `${JSON.stringify({ schema: 1, permissions: 21, defaultRole: policy.defaultRole, roles: Object.fromEntries(roles.map((role) => [role, { areas: allAreas.filter((area) => policy.roles[role].areas.includes(area)), actions: allActions.filter((action) => policy.roles[role].actions.includes(action)), ...(policy.roles[role].deny?.length ? { deny: ([...allAreas, ...allActions] as Permission[]).filter((key) => policy.roles[role].deny!.includes(key)) } : {}) }])), members, ...(Object.keys(grants).length ? { grants } : {}) }, null, 2)}\n`
}

// CON-94: what one role allows — its allows less its own denials.
export function roleAllows(rights: RoleRights): { areas: Area[]; actions: Action[] } {
  const denied = new Set(rights.deny ?? [])
  return { areas: rights.areas.filter((area) => !denied.has(area)), actions: rights.actions.filter((action) => !denied.has(action)) }
}

// A person's rights: the union of their roles, or the default role when their email is not listed (or not known yet).
// CON-101: no policy = read-only (every menu area, no action); bootstrap (Git storage confirmed that there is no
// access.json yet) adds access.manage alone, so the first roles file can be set up.
export function rightsFor(policy: AccessPolicy | null, email: string, bootstrap = false): Rights {
  if (!policy) return { areas: new Set(allAreas), actions: new Set<Action>(bootstrap ? ['access.manage'] : []), roles: [], restricted: false }
  const listed = email ? policy.members[normalEmail(email)] ?? [] : []
  const assigned = listed.length ? listed : policy.defaultRole ? [policy.defaultRole] : []
  // CON-94 (changed 9 Dec 2026, product owner: "Highest role / Access should be applied"): the highest access applies —
  // a person gets every area and action that any of their roles allows. A role's Deny removes a right only when none
  // of the person's roles allows it; within one role its Deny still wins over its own allow (an older file's
  // migration can add both), so a person with one role, and the default role, keep exactly what they had.
  return {
    areas: new Set(assigned.flatMap((role) => roleAllows(policy.roles[role]).areas)),
    // RIN-03: and the person's own grants (by work e-mail), whatever their roles.
    actions: new Set([...assigned.flatMap((role) => roleAllows(policy.roles[role]).actions), ...(email ? policy.grants?.[normalEmail(email)] ?? [] : [])]),
    roles: assigned,
    restricted: true,
  }
}

// SMP: the synthetic sample's own user — a Tool Owner with every menu area and every action, so every page and ＋ Add
// page can be tried with the sample. Nothing it does leaves this browser: Azure DevOps refuses every write while the
// sample is loaded (OI-10, azureClient) and Git storage refuses every save (useGitStorage isSample); pages it adds stay here.
export function sampleOwnerRights(): Rights {
  return { areas: new Set(allAreas), actions: new Set(allActions), roles: ['Tool Owner'], restricted: true }
}

// GIT-23: what changed in the viewer's own rights when a newer access.json was loaded quietly, in words: "you can now
// {right}", "“{right}” removed", "you now see {area}", "{area} no longer shown" (menu areas first, in catalog order).
// Nothing when the rights are the same (also when no file was loaded before: the fail-closed state is not a change).
export function rightsChanges(before: Rights, after: Rights): string[] {
  if (!before.restricted || !after.restricted) return []
  const lower = (label: string) => /^[A-Z][a-z]/.test(label) ? label[0].toLowerCase() + label.slice(1) : label
  return [
    ...areas.filter((entry) => !before.areas.has(entry.key) && after.areas.has(entry.key)).map((entry) => `you now see ${entry.label}`),
    ...areas.filter((entry) => before.areas.has(entry.key) && !after.areas.has(entry.key)).map((entry) => `${entry.label} no longer shown`),
    ...actions.filter((entry) => !before.actions.has(entry.key) && after.actions.has(entry.key)).map((entry) => `you can now ${lower(entry.label)}`),
    ...actions.filter((entry) => before.actions.has(entry.key) && !after.actions.has(entry.key)).map((entry) => `“${entry.label}” removed`),
  ]
}
// The info line of GIT-23: who changed it and at most four changes ("and n more").
export function accessChangedText(who: string, changes: string[]) {
  const shown = changes.slice(0, 4).join('; ')
  return `Your access was changed by ${who || 'someone else'}: ${shown}${changes.length > 4 ? `; and ${changes.length - 4} more` : ''}.`
}

// CON-102: why a button that starts a change in Azure DevOps is disabled — '' when nothing is missing. Read-only (no
// roles file loaded, CON-101) says so; otherwise it names the missing permissions and where an Admin changes them.
export const readOnlyReason = 'Read only: the access roles are not loaded yet, so nothing can be changed in Azure DevOps.'
// where: what cannot be changed (OND-07: the On-Demand pages are in Git, not in Azure DevOps).
export function writeBlockedReason(readOnly: boolean, missing: Action[], where = 'in Azure DevOps') {
  if (!missing.length) return ''
  if (readOnly) return where === 'in Azure DevOps' ? readOnlyReason : `Read only: the access roles are not loaded yet, so nothing can be changed ${where}.`
  const labels = [...new Set(missing)].map((key) => `“${actions.find((entry) => entry.key === key)?.label ?? key}”`)
  return `Your role does not allow ${labels.join(', ')}. An Admin can change this in Admin → People & access → Role rights.`
}

// CON-94: one cell of the matrix — Allow, Deny or Not set — and changing it (an allow and a deny never coexist).
export type Cell = 'allow' | 'deny' | 'unset'
export const isArea = (key: Permission): key is Area => (allAreas as string[]).includes(key)
export function cellOf(rights: RoleRights, key: Permission): Cell {
  if (rights.deny?.includes(key)) return 'deny'
  return (isArea(key) ? (rights.areas as Permission[]) : (rights.actions as Permission[])).includes(key) ? 'allow' : 'unset'
}
export function setCell(rights: RoleRights, key: Permission, cell: Cell) {
  if (isArea(key)) rights.areas = sorted(rights.areas.filter((entry) => entry !== key).concat(cell === 'allow' ? [key] : []))
  else rights.actions = sorted(rights.actions.filter((entry) => entry !== key).concat(cell === 'allow' ? [key as Action] : []))
  const deny = sorted((rights.deny ?? []).filter((entry) => entry !== key).concat(cell === 'deny' ? [key] : []))
  if (deny.length) rights.deny = deny
  else delete rights.deny
}

// CON-94 "Check access": whether a person may do one thing, and which of their roles allow or deny it.
// CON-101: without a policy nothing is allowed (noPolicy), menu areas aside.
export function explainAccess(policy: AccessPolicy | null, email: string, key: Permission) {
  if (!policy) return { allowed: isArea(key), roles: [] as Role[], allowedBy: [] as Role[], deniedBy: [] as Role[], noPolicy: true }
  const { roles: assigned } = rightsFor(policy, email)
  const allowedBy = assigned.filter((role) => cellOf(policy.roles[role], key) === 'allow')
  const deniedBy = assigned.filter((role) => cellOf(policy.roles[role], key) === 'deny')
  // RIN-03: a right given to the person themselves (People & access) allows it too.
  const granted = !isArea(key) && Boolean(email) && (policy.grants?.[normalEmail(email)] ?? []).includes(key as Action)
  // The highest access applies: allowed when any of their roles allows it, whatever another role denies.
  return { allowed: allowedBy.length > 0 || granted, roles: assigned, allowedBy, deniedBy, noPolicy: false, granted }
}

// CON-104: a person's roles set as a whole — any number of them, kept in the matrix's order; none removes the person
// (the default role then applies). Never one role in place of the others.
export function withMemberRoles(policy: AccessPolicy, email: string, chosen: readonly Role[]): AccessPolicy {
  // serializeAccess keeps only what isEmail accepts: refused here, so no save says it stored what the file leaves out.
  if (chosen.length && !isEmail(email)) throw new Error(`Roles can only be given to a full work email (name@company.com), not to “${email.trim()}”.`)
  const next = structuredClone(policy)
  const ordered = roles.filter((role) => chosen.includes(role))
  if (ordered.length) next.members[normalEmail(email)] = ordered; else delete next.members[normalEmail(email)]
  return next
}

// RIN-03: a person's own Insights rights (grants) set to exactly those given (none: no grant of their own).
export function withGrants(policy: AccessPolicy, email: string, given: readonly Action[]): AccessPolicy {
  const next = structuredClone(policy), ordered = recordInsights.filter((key) => given.includes(key)), grants = { ...next.grants }
  if (ordered.length) grants[normalEmail(email)] = ordered; else delete grants[normalEmail(email)]
  if (Object.keys(grants).length) next.grants = grants; else delete next.grants
  return next
}
// A policy may not lock its editor out: the person saving it must keep a role that can manage access.
export function keepsManager(policy: AccessPolicy, email: string) {
  return Boolean(email) && rightsFor(policy, email).actions.has('access.manage')
}

// CON-93: whether anyone holds the stream mapping (a listed member, or everyone through the default role, with
// streams.manage). Until someone does, the people who manage access may change it, so nobody is locked out.
// CON-130 (AR-004): a holder is worked out from each person's effective rights (rightsFor: the highest access of their
// roles, CON-94), never from a role's allows alone.
const holdsStreams = (policy: AccessPolicy, email: string) => rightsFor(policy, email).actions.has('streams.manage')
const defaultHoldsStreams = (policy: AccessPolicy) => Boolean(policy.defaultRole) && rightsFor({ ...policy, members: {} }, '').actions.has('streams.manage')
export function toolOwnerExists(policy: AccessPolicy | null) {
  if (!policy) return false
  return Object.keys(policy.members).some((email) => holdsStreams(policy, email)) || defaultHoldsStreams(policy)
}
// CON-106: pages and menu groups (PGB-08): the holders of "Manage pages and menu groups" — or, while no Tool Owner
// exists (CON-93), the people who manage access, so nobody is locked out. Without a policy nobody (CON-101).
export function canManagePages(policy: AccessPolicy | null, rights: Pick<Rights, 'actions'>) {
  if (!policy) return false
  return rights.actions.has('pages.manage') || (!toolOwnerExists(policy) && rights.actions.has('access.manage'))
}
// CON-101: without a policy nobody changes the stream mapping (fail closed).
export function canManageStreams(policy: AccessPolicy | null, rights: Pick<Rights, 'actions'>) {
  if (!policy) return false
  return rights.actions.has('streams.manage') || (!toolOwnerExists(policy) && rights.actions.has('access.manage'))
}
// CON-93: who holds the stream mapping (members with streams.manage, and the default role's) and whether a change to
// the policy touches it — only someone who may change the stream mapping may change who holds it, and a policy that
// had a holder must keep one.
const streamHolders = (policy: AccessPolicy) => JSON.stringify({ members: Object.keys(policy.members).filter((email) => holdsStreams(policy, email)).sort(), roles: roles.filter((role) => policy.roles[role]?.actions.includes('streams.manage') && !policy.roles[role]?.deny?.includes('streams.manage')), defaultRole: defaultHoldsStreams(policy) ? policy.defaultRole : null })
export function toolOwnerChange(before: AccessPolicy | null, after: AccessPolicy, email: string): string {
  if (before && streamHolders(before) === streamHolders(after)) return ''
  if (before && !canManageStreams(before, rightsFor(before, email))) return 'Only a Tool Owner can change who holds the stream mapping (the Tool Owner role and “Change the stream mapping”).'
  if (toolOwnerExists(before) && !toolOwnerExists(after)) return 'Keep at least one Tool Owner: the stream mapping would have no owner.'
  return ''
}

// CON-131 (AR-003): the one rule every save of access.json passes (useAccess.save → checkAccessSave, PAL-04): CON-93 (only a
// Tool Owner changes who holds the stream mapping, and one must remain) and "a policy may not lock its editor out".
// '' when the change may be saved, else why not ("Not saved: …").
export function accessChangeProblem(before: AccessPolicy | null, after: AccessPolicy, email: string): string {
  // CON-131: only who may manage access now changes the roles; before is null while the first roles file is set up.
  if (before && email && !rightsFor(before, email).actions.has('access.manage')) return 'Not saved: only people with “Manage access” can change the access roles.'
  const owner = toolOwnerChange(before, after, email)
  if (owner) return `Not saved: ${owner}`
  if (!keepsManager(after, email)) return email ? `Not saved: ${email} would lose “Manage access”. Keep a role with it for yourself (e.g. Admin).` : 'Not saved: no email is set on your Time Writing connection, so the app cannot check that you keep “Manage access”.'
  return ''
}
