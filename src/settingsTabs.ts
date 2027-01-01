import type { Action } from './access.ts'
import type { Scope } from './components/ScopeChip'
import { designTabs } from './designTabs.ts'
import { pageMemory } from './pageMemory.ts'
// Settings is a menu group of its own: one page per area, each split into
// sections shown one at a time (SET-14). The last page and the last section of each page are remembered here.
// SET-15: the group is headed Admin and holds the shared setup; My settings (what each person sets for themselves)
// opens from the person's name in the sidebar.
// SET-26, SET-37, SET-42, UI-52: Admin has ten pages — Overview, Streams, Feature setup, PO & Team mapping,
// People & access, Capacity & time, Holiday and Leave Calendar, Pages & reports, Design defaults, Data & history. Every older page key ('options', 'pack', 'audit',
// 'access', 'masters', 'features', 'tables', 'history') and every moved section is still accepted (SET-28: `moved` below).
export type AdminTab = 'home' | 'connections' | 'epics' | 'mappings' | 'pireview' | 'resources' | 'capacity' | 'calendars' | 'pages' | 'design' | 'storage'
export type LegacyTab = 'options' | 'pack' | 'audit' | 'access' | 'masters' | 'features' | 'tables' | 'history'
export type SettingsTab = AdminTab | 'my' | 'look' | LegacyTab
export const settingsTabKey = 'demand-planning-settings-tab-v1'
export const settingsSectionKey = 'demand-planning-settings-section-v1'

// SET-26, SET-27: the sections of each Admin page in order, with whom a change affects (SET-16) and the permissions that
// show them (needs: at least one of them; none: everyone). The Overview is one page without sections.
// SET-43: Admin navigation has up to three levels — page → section (tab) → sub-section (a second tab row). A section with
// children shows them as a second row of tabs, one at a time, each with its own rights (shown to the people allowed one
// of them, and only within a section they may see); the section's node is then not used.
export type AdminDraft = 'broadcastDraft' | 'listDraft'
export interface AdminCommand { label: string; needs: Action[]; launch?: AdminDraft }
export interface AdminSection { viewLabel?: string; actions: 'view' | 'catalogue' | AdminCommand[]; key: string; label: string; scope: Scope; needs?: Action[]; children?: AdminSection[] }
export const adminSections: Record<AdminTab, AdminSection[]> = {
  home: [],
  connections: [
    // AR-051: one row per stream, with its Epics to match Features in.
    { key: 'mapping', label: 'Stream mapping', scope: 'tool-owner', actions: 'catalogue' },
    // SET-71: the shared Epics and each person's own, in one table for everyone.
    { key: 'bulk', label: 'Bulk creation', scope: 'both', actions: [{ label: 'Edit bulk creation', needs: ['streams.options'] }] },
    // CON-272: the monthly reminder and the export guide.
  ],
  epics: [
    // Everyone who creates Features keeps their own version of the Feature setup here ("Use my own version").
    { key: 'setup', label: 'Setup per Epic', scope: 'both', actions: 'catalogue', needs: ['setup.feature', 'setup.epic', 'azure.write'] },
    // LST-03…LST-07: the Value lists and the Team lists from Azure DevOps in one tab (two files in Git).
    // SET-31: Lists and User Story templates are shown to everyone, read only without the right (each with the reason).
    { key: 'lists', label: 'Lists', scope: 'everyone', actions: [{ label: 'Manage lists', needs: ['setup.values', 'lists.manage'] }, { label: '＋ New team list…', needs: ['lists.manage'], launch: 'listDraft' }] },
    { key: 'templates', label: 'User Story templates', scope: 'everyone', actions: 'catalogue' },
    // BKL-57: which Features track hours per User Story (story-hours.json); shown to everyone, changed with setup.feature.
    { key: 'storyhours', label: 'Hours per User Story', scope: 'everyone', actions: [{ label: 'Edit hours per User Story', needs: ['setup.feature'] }] },
  ],
  // SET-37…SET-41: the mappings and their rights (SET-27). Product Owners: read only without "Edit the Epic setup";
  // Team members: "Edit people". SET-42: Groups is in PI Review → Setup (SET-80).
  mappings: [
    { key: 'owners', label: 'Product Owners', scope: 'everyone', actions: [{ label: 'Edit Product Owners', needs: ['setup.epic'] }], needs: ['setup.feature', 'setup.epic', 'azure.write'] },
    { key: 'members', label: 'Team members', scope: 'everyone', actions: 'view', needs: ['people.edit'] },
  ],
  // SET-42 (PIR-29, PIR-33, PIR-58…PIR-62, PIR-110, SET-39): PI Review setup — each part in a tab of its
  // own, Groups included; all with "PI Review: set up the review form".
  pireview: [
    { key: 'start', label: 'Dates and reminders', scope: 'everyone', actions: [{ label: 'Edit dates and reminders', needs: ['pireview.setup'] }], needs: ['pireview.setup'] },
    { key: 'form', label: 'Review form', scope: 'everyone', actions: [{ label: 'Edit review form', needs: ['pireview.setup'] }], needs: ['pireview.setup'] },
    { key: 'meeting', label: 'Meeting presentation', scope: 'everyone', actions: [{ label: 'Edit meeting presentation', needs: ['pireview.setup'] }], needs: ['pireview.setup'] },
    { key: 'groups', label: 'Teams', scope: 'everyone', actions: [{ label: 'Manage teams', needs: ['pireview.setup'] }], needs: ['pireview.setup'] },
    { key: 'template', label: 'PowerPoint template', scope: 'everyone', actions: [{ label: 'Manage PowerPoint template', needs: ['pireview.setup'] }], needs: ['pireview.setup'] },
  ],
  resources: [
    { key: 'people', label: 'People', scope: 'everyone', actions: [{ label: 'Edit people', needs: ['people.edit'] }], needs: ['people.edit'] },
    // SET-30: with "Access for emails not in Azure DevOps".
    { key: 'rights', label: 'Role rights', scope: 'everyone', actions: [{ label: 'Manage role rights', needs: ['access.manage'] }] },
    // PAL-06, PAL-08: the change log of People and access — only for the managers of people or access.
    { key: 'log', label: 'Change log', scope: 'everyone', actions: 'view', needs: ['people.edit', 'access.manage'] },
  ],
  capacity: [
    // Capacity and absence, with the Capacity roles.
    { key: 'capacity', label: 'Capacity', scope: 'everyone', actions: 'catalogue', needs: ['capacity.settings', 'people.capacityRoles'] },
    { key: 'profiles', label: 'Calculation profiles', scope: 'everyone', actions: 'catalogue', needs: ['capacity.settings'] },
    // Bucket rules and Holidays and common activities.
    { key: 'classification', label: 'Hour classification', scope: 'everyone', actions: 'catalogue', needs: ['capacity.rules', 'capacity.time'] },
    { key: 'thresholds', label: 'Thresholds', scope: 'everyone', actions: 'catalogue', needs: ['capacity.rules'] },
    { key: 'locks', label: 'Month locks', scope: 'everyone', actions: 'catalogue', needs: ['capacity.periods'] },
  ],
  // CAP-154: the two calendars of Time Writing on a page of their own; every role has one of these rights by default.
  calendars: [
    { key: 'leave', label: 'Leave Calendar', scope: 'azure', actions: [{ label: 'Open the Leave Calendar', needs: ['work.hours', 'leave.all'] }], needs: ['work.hours', 'leave.all'] },
    { key: 'holidays', label: 'Holiday Calendar', scope: 'everyone', actions: [{ label: 'Add, change or upload holidays', needs: ['holidays.edit'] }], needs: ['work.hours', 'holidays.edit'] },
  ],
  pages: [
    // PGB-12: shown to everyone; who may change what is shown there, disabled with the reason.
    { key: 'menu', label: 'Menu groups & pages', scope: 'everyone', actions: [{ label: 'Manage menu groups & pages', needs: ['pages.manage'] }] },
    // NAV-109: the Home cards and the pinned pages of each access role.
    { key: 'rolehome', label: 'Home & pins per role', scope: 'everyone', actions: [{ label: 'Edit Home & pins per role', needs: ['layout.defaults'] }], needs: ['layout.defaults'] },
    { key: 'pack', label: 'Monthly pack', scope: 'everyone', actions: 'catalogue', needs: ['pack.setup'] },
    // BRD-02, CON-272: the reminders — the team's own for the holders of broadcast.manage (Tool Owner and Admin by default),
    // the automatic ones for those who may import Windchill exports.
    { key: 'broadcasts', label: 'Reminders', viewLabel: 'List reminders', scope: 'everyone', actions: [{ label: '＋ Add reminder…', needs: ['broadcast.manage'], launch: 'broadcastDraft' }], needs: ['broadcast.manage', 'windchill.import'] },
    // MOV-02: where the app lives (it has moved) — the Tool Owner.
    { key: 'location', label: 'App address', scope: 'everyone', actions: [{ label: 'Edit app address', needs: ['pages.manage'] }], needs: ['pages.manage'] },
    // REC-08: per kind (SET-43) its On / Off — "Shared setup in Git …" (no new permission).
    // RCF-06: the fields of each kind — its manage permission (risks.manage …).
    { key: 'records', label: 'Risks, improvements, AI initiatives', scope: 'everyone', actions: 'view', needs: ['storage.shared', 'risks.manage', 'improvements.manage', 'initiatives.manage'], children: [
      { key: 'risks', label: 'Risks', scope: 'everyone', actions: 'catalogue', needs: ['storage.shared', 'risks.manage'] },
      { key: 'improvements', label: 'Improvements', scope: 'everyone', actions: 'catalogue', needs: ['storage.shared', 'improvements.manage'] },
      { key: 'initiatives', label: 'AI initiatives', scope: 'everyone', actions: 'catalogue', needs: ['storage.shared', 'initiatives.manage'] },
    ] },
  ],
  // UI-52: Design defaults — a page of its own with a tab per kind of component of UI-STANDARDS (designTabs.ts), each
  // with what an Admin may set (sizes, formats, counts) and the fixed rules; all with "Table, chart and page defaults".
  design: designTabs.map((tab) => ({ key: tab.key, label: tab.label, scope: 'everyone' as const, actions: tab.settable ? [{ label: 'Edit design defaults', needs: ['layout.defaults'] as Action[] }] : 'view' as const, needs: ['layout.defaults'] as Action[] })),
  storage: [
    // SET-55: Git storage (repository and Git token, this computer) is in My settings → Connections.
    { key: 'views', label: 'Other views', scope: 'both', actions: [{ label: 'Manage other views', needs: ['storage.shared'] }] },
    { key: 'shared', label: 'Connections in Git', scope: 'tool-owner', actions: [{ label: 'Manage connections in Git', needs: ['storage.shared'] }], needs: ['storage.shared'] },
    { key: 'history', label: 'Historical hours', scope: 'everyone', actions: [{ label: 'Manage historical hours', needs: ['capacity.history'] }], needs: ['capacity.history'] },
    // GIT-67: who changed what in Git storage; it names people and their emails, so with Shared setup in Git.
    { key: 'githistory', label: 'Git history', scope: 'everyone', actions: 'view', needs: ['storage.shared'] },
    // STO-06: each person's own browser data, so for everyone.
    { key: 'backup', label: 'Backup and restore', viewLabel: 'Export or restore a backup', scope: 'computer', actions: 'view' },
    // Synthetic sample, with Reset synthetic MVP data (for the holders of storage.shared).
    { key: 'sample', label: 'Demo data', scope: 'computer', actions: 'view' },
  ],
}
const labels: Record<AdminTab, string> = { home: 'Overview', connections: 'Streams', epics: 'Feature setup', mappings: 'PO & Team mapping', pireview: 'PI Review setup', resources: 'People & access', capacity: 'Capacity & time', calendars: 'Holiday and Leave Calendar', pages: 'Pages & reports', design: 'Design defaults', storage: 'Data & history' }
// needs: the union of its sections' permissions; a page with a section for everyone (or no sections) is for everyone.
const unionOf = (sections: AdminSection[]): Action[] | undefined => !sections.length || sections.some((section) => !section.needs) ? undefined : [...new Set(sections.flatMap((section) => section.needs ?? []))]

// The Admin pages in menu order; needs: shown only to people allowed at least one of these permissions (CON-94, SET-27).
// place: the page's name in answers and search — for PI Review setup its page and tab.
interface SettingsPage { key: AdminTab; label: string; place: string; needs?: Action[] }
function pageOf(key: AdminTab): SettingsPage { const needs = unionOf(adminSections[key]); return { key, label: labels[key], place: key === 'pireview' ? 'PI Review → Setup' : labels[key], ...(needs ? { needs } : {}) } }
export const settingsPages: SettingsPage[] = (['home', 'connections', 'epics', 'mappings', 'resources', 'capacity', 'calendars', 'pages', 'design', 'storage'] as const).map(pageOf)
// SET-80: PI Review setup is the last tab of the page PI Review, not a page of the Admin menu; its sections, search words
// and links stay with the settings. settingsAreas: every page of settings by name, wherever it is shown.
export const piSetupTab = 'pireview' satisfies AdminTab
export const settingsAreas = [...settingsPages, pageOf(piSetupTab)]
export const mySettingsLabel = 'My settings'
// SET-18: Look & feel — the settings of how the app looks, one page with a tab each (opened from the profile menu).
export const lookLabel = 'Look & feel'
export const settingsPagesFor = (can: (action: Action) => boolean) => settingsPages.filter((page) => !page.needs || page.needs.some(can))
const isAdminTab = (tab: string): tab is AdminTab => tab in adminSections
// SET-27: a section is shown to the people allowed at least one of its permissions (My settings, Look & feel and
// sections not in the table: everyone).
export const sectionAllowed = (tab: SettingsTab, section: string | undefined, can: (action: Action) => boolean) => {
  const entry = section && isAdminTab(tab) ? adminSections[tab].find((item) => item.key === section) : undefined
  return !entry?.needs || entry.needs.some(can)
}
export const sectionsFor = (tab: AdminTab, can: (action: Action) => boolean) => adminSections[tab].filter((section) => sectionAllowed(tab, section.key, can))
// SET-43: the sub-sections of a section the viewer may see (none: the section has no second row), in their order.
export const subSectionsFor = (tab: AdminTab, section: string, can: (action: Action) => boolean): AdminSection[] => {
  const entry = adminSections[tab].find((item) => item.key === section)
  return entry && sectionAllowed(tab, section, can) ? (entry.children ?? []).filter((child) => !child.needs || child.needs.some(can)) : []
}
// SET-43: the key a sub-section row is remembered under ('page:section'), apart from the page's own section.
// Ask links can name either a section or one of its child tabs. Unknown keys fail closed.
export function settingsDestination(tab: AdminTab, key: string | undefined, can: (action: Action) => boolean) {
  if (!key) return { section: undefined, child: undefined }
  for (const section of sectionsFor(tab, can)) {
    if (section.key === key) return { section: key, child: undefined }
    if (subSectionsFor(tab, section.key, can).some(child => child.key === key)) {
      return { section: section.key, child: { page: subSectionsKey(tab, section.key), key } }
    }
  }
}
export type SubSectionsKey = `${AdminTab}:${string}`
export const subSectionsKey = (tab: AdminTab, section: string): SubSectionsKey => `${tab}:${section}`
// SET-26, CON-94: the Admin page shown for the one asked (a remembered tab, a link): a page the viewer may not see opens
// the Overview instead — the content, the header and the newer-data notices alike. My settings and Look & feel are everyone's.
export const shownSettingsTab = (tab: SettingsTab, can: (action: Action) => boolean): SettingsTab => {
  const asked = resolveSettings(tab).tab
  return asked === 'my' || asked === 'look' || settingsPagesFor(can).some((page) => page.key === asked) ? asked : 'home'
}

// SET-15, SET-28: where an older page or section now lives (links, the Get started steps, Search the app and remembered
// choices keep working). A section key is looked up first ('page:section'), then the page.
// follow (UI-52): a page remembered with this section opens the page it moved to (readSettingsTab).
const moved: Record<string, { tab: SettingsTab; section?: string; follow?: true }> = {
  // EPS-01: the Epic setup replaces Master data.
  masters: { tab: 'epics', section: 'setup' },
  // EPS-08: Epic setup and Feature setup are one page.
  features: { tab: 'epics', section: 'setup' },
  // CON-97: one editor per Epic replaces the separate sections.
  'epics:all': { tab: 'epics', section: 'setup' }, 'epics:fields': { tab: 'epics', section: 'setup' }, 'epics:feature': { tab: 'epics', section: 'setup' },
  access: { tab: 'resources', section: 'rights' },
  'connections:email': { tab: 'my', section: 'email' }, 'connections:servers': { tab: 'my', section: 'servers' },
  // CON-260: the shared list of Streams and the tokens are one table.
  'connections:connections': { tab: 'my', section: 'servers' },
  // GIT-37: the Load from Git section is part of Git storage.
  'storage:load': { tab: 'my', section: 'servers' },
  // SET-55: Git storage is in My settings → Connections, next to the Azure DevOps PATs.
  'storage:git': { tab: 'my', section: 'servers' },
  'connections:views': { tab: 'storage', section: 'views' }, 'connections:sources': { tab: 'storage', section: 'views' }, 'connections:sample': { tab: 'storage', section: 'sample' },
  // SET-28 (11 pages → 7): Stream options is part of Streams.
  options: { tab: 'connections', section: 'mapping' }, 'options:epics': { tab: 'connections', section: 'mapping' },
  // SET-70: the Release counts page is removed.
  'options:counts': { tab: 'connections', section: 'mapping' }, 'connections:counts': { tab: 'connections', section: 'mapping' }, 'my:bulk': { tab: 'connections', section: 'bulk' }, 'connections:windchill': { tab: 'pages', section: 'broadcasts' }, 'options:bulk': { tab: 'connections', section: 'bulk' },
  // SET-42: the old section PI Review form of Feature setup opens the Review form of PI Review → Setup; the old
  // Groups of PO & Team mapping opens its Groups tab.
  'epics:pireview': { tab: 'pireview', section: 'form' },
  'mappings:groups': { tab: 'pireview', section: 'groups' },
  // SET-41: the Team tree of People & access is Team members of PO & Team mapping.
  'resources:tree': { tab: 'mappings', section: 'members' },
  // Capacity roles are in Capacity & time → Capacity.
  'resources:capacity-roles': { tab: 'capacity', section: 'capacity' },
  // Capacity & time has five sections; Historical hours is in Data & history.
  'capacity:rules': { tab: 'capacity', section: 'classification' }, 'capacity:time': { tab: 'capacity', section: 'classification' },
  'capacity:insights': { tab: 'capacity', section: 'thresholds' }, 'capacity:period': { tab: 'capacity', section: 'locks' },
  'capacity:history': { tab: 'storage', section: 'history' }, history: { tab: 'storage', section: 'history' },
  // Reports are part of Pages & reports.
  pack: { tab: 'pages', section: 'pack' }, 'pack:pack': { tab: 'pages', section: 'pack' },
  // UI-52: Design defaults (Table and chart defaults of Look & feel, then a section of Pages & reports) is a page of its
  // own; a Pages & reports remembered on it opens the new page (follow).
  tables: { tab: 'design', section: 'tables' }, 'pack:tables': { tab: 'design', section: 'tables' }, 'look:tables': { tab: 'design', section: 'tables' },
  'pages:tables': { tab: 'design', section: 'tables', follow: true },
  // Data & sharing → Read-only sources is gone (its By type is in the Other views row); Synthetic sample is Demo data.
  'storage:sources': { tab: 'storage', section: 'views' },
  // GIT-68: History, later Changes, is part of Git history; its Reset is in Demo data.
  audit: { tab: 'storage', section: 'githistory' }, 'storage:changes': { tab: 'storage', section: 'githistory' },
}
export function resolveSettings(tab: SettingsTab, section?: string): { tab: SettingsTab; section?: string } {
  const to = (section ? moved[`${tab}:${section}`] : undefined) ?? moved[tab]
  return to ? { tab: to.tab, ...(to.section ? { section: to.section } : {}) } : { tab, ...(section ? { section } : {}) }
}
export const settingsLabel = (key: SettingsTab) => { const tab = resolveSettings(key).tab; return tab === 'my' ? mySettingsLabel : tab === 'look' ? lookLabel : isAdminTab(tab) ? labels[tab] : 'Admin' }

// SET-28: a remembered page whose remembered section moved with `follow` (Pages & reports → Design defaults) opens the page it
// moved to; other moved sections open the first section of the remembered page (SET-41). PI Review setup, remembered as a
// page of its own, is the last tab of PI Review now (SET-80): the Overview.
export function readSettingsTab(): SettingsTab {
  try {
    const stored = pageMemory.getItem(settingsTabKey) as SettingsTab | null, saved = stored ? resolveSettings(stored).tab : null
    if (!(saved === 'my' || saved === 'look' || settingsPages.some((page) => page.key === saved))) return 'home'
    const own = readSettingsSections()[saved!], now = own ? moved[`${saved}:${own}`] : undefined
    if (!now?.follow || !now.section) return saved!
    const { [saved!]: _left, ...others } = readSettingsSections()
    pageMemory.setItem(settingsSectionKey, JSON.stringify({ ...others, [now.tab]: now.section }))
    saveSettingsTab(now.tab)
    return now.tab
  } catch { return 'home' }
}
export function saveSettingsTab(key: SettingsTab) { try { pageMemory.setItem(settingsTabKey, key) } catch { /* not remembered */ } }

// The section last shown on each page ({ page: section }).
// SET-43: a section's sub-section row is remembered under 'page:section'.
export function readSettingsSections(): Partial<Record<SettingsTab | SubSectionsKey, string>> {
  try { const raw = JSON.parse(pageMemory.getItem(settingsSectionKey) ?? '{}') as unknown; return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Partial<Record<SettingsTab | SubSectionsKey, string>> : {} } catch { return {} }
}
// SET-28: a section remembered before it moved opens where it lives now when that is still on this page.
export function rememberedSection(page: SettingsTab | SubSectionsKey): string | undefined {
  const own = readSettingsSections()[page]
  if (!own) return undefined
  if (page.includes(':')) return own
  const now = resolveSettings(page as SettingsTab, own)
  return now.tab === page ? now.section : undefined
}
export function saveSettingsSection(page: SettingsTab | SubSectionsKey, section: string) {
  try { pageMemory.setItem(settingsSectionKey, JSON.stringify({ ...readSettingsSections(), [page]: section })) } catch { /* not remembered */ }
}
// The section shown: the one asked for when it exists, else the one remembered, else the first.
export function pickSection(sections: string[], wanted?: string) {
  return wanted && sections.includes(wanted) ? wanted : sections[0] ?? ''
}
