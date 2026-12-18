import type { Action } from './access.ts'
import type { Scope } from './components/ScopeChip'
// Settings is a menu group of its own: one page per area, each split into
// sections shown one at a time (SET-14). The last page and the last section of each page are remembered here.
// SET-15: the group is headed Admin and holds the shared setup; My settings (what each person sets for themselves)
// opens from the person's name in the sidebar.
// SET-26, SET-37, SET-42: Admin has nine pages — Overview, Streams, Feature setup, PO & Team mapping, PI Review setup,
// People & access, Capacity & time, Pages & reports, Data & history. Every older page key ('options', 'pack', 'audit',
// 'access', 'masters', 'features', 'tables', 'history') and every moved section is still accepted (SET-28: `moved` below).
export type AdminTab = 'home' | 'connections' | 'epics' | 'mappings' | 'pireview' | 'resources' | 'capacity' | 'pages' | 'storage'
export type LegacyTab = 'options' | 'pack' | 'audit' | 'access' | 'masters' | 'features' | 'tables' | 'history'
export type SettingsTab = AdminTab | 'my' | 'look' | LegacyTab
export const settingsTabKey = 'demand-planning-settings-tab-v1'
export const settingsSectionKey = 'demand-planning-settings-section-v1'

// SET-26, SET-27: the sections of each Admin page in order, with whom a change affects (SET-16) and the permissions that
// show them (needs: at least one of them; none: everyone). The Overview is one page without sections.
// SET-43: Admin navigation has up to three levels — page → section (tab) → sub-section (a second tab row). A section with
// children shows them as a second row of tabs, one at a time, each with its own rights (shown to the people allowed one
// of them, and only within a section they may see); the section's node is then not used.
export interface AdminSection { key: string; label: string; scope: Scope; needs?: Action[]; children?: AdminSection[] }
export const adminSections: Record<AdminTab, AdminSection[]> = {
  home: [],
  connections: [
    // AR-051: one row per stream, with its Epics to match Features in.
    { key: 'mapping', label: 'Stream mapping', scope: 'tool-owner' },
    { key: 'counts', label: 'Release counts', scope: 'everyone' },
    // AR-114: the shared Epics only; each person's own ("Mine") is in My settings → My bulk creation Epics.
    { key: 'bulk', label: 'Bulk creation', scope: 'everyone', needs: ['streams.options'] },
  ],
  epics: [
    // Everyone who creates Features keeps their own version of the Feature setup here ("Use my own version").
    { key: 'setup', label: 'Setup per Epic', scope: 'both', needs: ['setup.feature', 'setup.epic', 'azure.write'] },
    // LST-03…LST-07: the Value lists and the Team lists from Azure DevOps in one tab (two files in Git).
    // SET-31: Lists and User Story templates are shown to everyone, read only without the right (each with the reason).
    { key: 'lists', label: 'Lists', scope: 'everyone' },
    { key: 'templates', label: 'User Story templates', scope: 'everyone' },
    // BKL-57: which Features track hours per User Story (story-hours.json); shown to everyone, changed with setup.feature.
    { key: 'storyhours', label: 'Hours per User Story', scope: 'everyone' },
  ],
  // SET-37…SET-41: the mappings and their rights (SET-27). Product Owners: read only without "Edit the Epic setup";
  // Team members: "Edit people". SET-42: Groups is in PI Review setup.
  mappings: [
    { key: 'owners', label: 'Product Owners', scope: 'everyone', needs: ['setup.feature', 'setup.epic', 'azure.write'] },
    { key: 'members', label: 'Team members', scope: 'everyone', needs: ['people.edit'] },
  ],
  // SET-42 (PIR-29, PIR-33, PIR-58…PIR-62, PIR-110, SET-39): PI Review setup — each part in a tab of its
  // own, Groups included; all with "PI Review: set up the review form".
  pireview: [
    { key: 'start', label: 'Dates and reminders', scope: 'everyone', needs: ['pireview.setup'] },
    { key: 'form', label: 'Review form', scope: 'everyone', needs: ['pireview.setup'] },
    { key: 'meeting', label: 'Meeting presentation', scope: 'everyone', needs: ['pireview.setup'] },
    { key: 'groups', label: 'Teams', scope: 'everyone', needs: ['pireview.setup'] },
    { key: 'template', label: 'PowerPoint template', scope: 'everyone', needs: ['pireview.setup'] },
  ],
  resources: [
    { key: 'people', label: 'People', scope: 'everyone', needs: ['people.edit'] },
    // SET-30: with "Access for emails not in Azure DevOps".
    { key: 'rights', label: 'Role rights', scope: 'everyone' },
    // PAL-06, PAL-08: the change log of People and access — only for the managers of people or access.
    { key: 'log', label: 'Change log', scope: 'everyone', needs: ['people.edit', 'access.manage'] },
  ],
  capacity: [
    // Capacity and absence, with the Capacity roles.
    { key: 'capacity', label: 'Capacity', scope: 'everyone', needs: ['capacity.settings', 'people.capacityRoles'] },
    { key: 'profiles', label: 'Calculation profiles', scope: 'everyone', needs: ['capacity.settings'] },
    // Bucket rules and Holidays and common activities.
    { key: 'classification', label: 'Hour classification', scope: 'everyone', needs: ['capacity.rules', 'capacity.time'] },
    { key: 'thresholds', label: 'Thresholds', scope: 'everyone', needs: ['capacity.rules'] },
    { key: 'locks', label: 'Month locks', scope: 'everyone', needs: ['capacity.periods'] },
  ],
  pages: [
    // PGB-12: shown to everyone; who may change what is shown there, disabled with the reason.
    { key: 'menu', label: 'Menu groups & pages', scope: 'everyone' },
    { key: 'pack', label: 'Monthly pack', scope: 'everyone', needs: ['pack.setup'] },
    // UI-12
    { key: 'tables', label: 'Design defaults', scope: 'everyone', needs: ['layout.defaults'] },
    // BRD-02: the team's broadcasts — only for the holders of broadcast.manage (Tool Owner and Admin by default).
    { key: 'broadcasts', label: 'Broadcasts', scope: 'everyone', needs: ['broadcast.manage'] },
    // MOV-02: where the app lives (it has moved) — the Tool Owner.
    { key: 'location', label: 'App address', scope: 'everyone', needs: ['pages.manage'] },
    // REC-08: per kind (SET-43) its On / Off — "Shared setup in Git …" (no new permission).
    // RCF-06: the fields of each kind — its manage permission (risks.manage …).
    { key: 'records', label: 'Risks, improvements, AI initiatives', scope: 'everyone', needs: ['storage.shared', 'risks.manage', 'improvements.manage', 'initiatives.manage'], children: [
      { key: 'risks', label: 'Risks', scope: 'everyone', needs: ['storage.shared', 'risks.manage'] },
      { key: 'improvements', label: 'Improvements', scope: 'everyone', needs: ['storage.shared', 'improvements.manage'] },
      { key: 'initiatives', label: 'AI initiatives', scope: 'everyone', needs: ['storage.shared', 'initiatives.manage'] },
    ] },
  ],
  storage: [
    // SET-55: Git storage (repository and Git token, this computer) is in My settings → Servers and PATs.
    { key: 'views', label: 'Other views', scope: 'both' },
    { key: 'shared', label: 'Connections in Git', scope: 'tool-owner', needs: ['storage.shared'] },
    { key: 'history', label: 'Historical hours', scope: 'everyone', needs: ['capacity.history'] },
    { key: 'changes', label: 'Changes', scope: 'everyone', needs: ['storage.shared'] },
    // Synthetic sample, with Reset synthetic MVP data (for the holders of storage.shared).
    { key: 'sample', label: 'Demo data', scope: 'computer' },
  ],
}
const labels: Record<AdminTab, string> = { home: 'Overview', connections: 'Streams', epics: 'Feature setup', mappings: 'PO & Team mapping', pireview: 'PI Review setup', resources: 'People & access', capacity: 'Capacity & time', pages: 'Pages & reports', storage: 'Data & history' }
// needs: the union of its sections' permissions; a page with a section for everyone (or no sections) is for everyone.
const unionOf = (sections: AdminSection[]): Action[] | undefined => !sections.length || sections.some((section) => !section.needs) ? undefined : [...new Set(sections.flatMap((section) => section.needs ?? []))]

// The Admin pages in menu order; needs: shown only to people allowed at least one of these permissions (CON-94, SET-27).
export const settingsPages: { key: AdminTab; label: string; needs?: Action[] }[] = (['home', 'connections', 'epics', 'mappings', 'pireview', 'resources', 'capacity', 'pages', 'storage'] as const)
  .map((key) => { const needs = unionOf(adminSections[key]); return { key, label: labels[key], ...(needs ? { needs } : {}) } })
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
export type SubSectionsKey = `${AdminTab}:${string}`
export const subSectionsKey = (tab: AdminTab, section: string): SubSectionsKey => `${tab}:${section}`
// SET-26, CON-94: the Admin page shown for the one asked (a remembered tab, a link): a page the viewer may not see opens
// the Overview instead — the content, the header and the newer-data notices alike. My settings and Look & feel are everyone's.
export const shownSettingsTab = (tab: SettingsTab, can: (action: Action) => boolean): SettingsTab => {
  const asked = resolveSettings(tab).tab
  return asked === 'my' || asked === 'look' || settingsPagesFor(can).some((page) => page.key === asked) ? asked : 'home'
}

// SET-15, SET-28: where an older page or section now lives (links, the Get started steps, Search settings and remembered
// choices keep working). A section key is looked up first ('page:section'), then the page.
// follow (SET-42): a page remembered with this section opens the page it moved to (readSettingsTab).
const moved: Record<string, { tab: SettingsTab; section?: string; follow?: true }> = {
  // EPS-01: the Epic setup replaces Master data.
  masters: { tab: 'epics', section: 'setup' },
  // EPS-08: Epic setup and Feature setup are one page.
  features: { tab: 'epics', section: 'setup' },
  // CON-97: one editor per Epic replaces the separate sections.
  'epics:all': { tab: 'epics', section: 'setup' }, 'epics:fields': { tab: 'epics', section: 'setup' }, 'epics:feature': { tab: 'epics', section: 'setup' },
  access: { tab: 'resources', section: 'rights' },
  'connections:email': { tab: 'my', section: 'email' }, 'connections:servers': { tab: 'my', section: 'servers' },
  // GIT-37: the Load from Git section is part of Git storage.
  'storage:load': { tab: 'my', section: 'servers' },
  // SET-55: Git storage is in My settings → Servers and PATs, next to the Azure DevOps PATs.
  'storage:git': { tab: 'my', section: 'servers' },
  'connections:views': { tab: 'storage', section: 'views' }, 'connections:sources': { tab: 'storage', section: 'views' }, 'connections:sample': { tab: 'storage', section: 'sample' },
  // SET-28 (11 pages → 7): Stream options is part of Streams.
  options: { tab: 'connections', section: 'mapping' }, 'options:epics': { tab: 'connections', section: 'mapping' },
  'options:counts': { tab: 'connections', section: 'counts' }, 'options:bulk': { tab: 'connections', section: 'bulk' },
  // SET-42: the old section PI Review form of Feature setup opens the Review form tab of PI Review setup; the old
  // Groups of PO & Team mapping opens its Groups tab.
  'epics:pireview': { tab: 'pireview', section: 'form', follow: true },
  'mappings:groups': { tab: 'pireview', section: 'groups', follow: true },
  // SET-41: the Team tree of People & access is Team members of PO & Team mapping.
  'resources:tree': { tab: 'mappings', section: 'members' },
  // Capacity roles are in Capacity & time → Capacity.
  'resources:capacity-roles': { tab: 'capacity', section: 'capacity' },
  // Capacity & time has five sections; Historical hours is in Data & history.
  'capacity:rules': { tab: 'capacity', section: 'classification' }, 'capacity:time': { tab: 'capacity', section: 'classification' },
  'capacity:insights': { tab: 'capacity', section: 'thresholds' }, 'capacity:period': { tab: 'capacity', section: 'locks' },
  'capacity:history': { tab: 'storage', section: 'history' }, history: { tab: 'storage', section: 'history' },
  // Reports and Table and chart defaults (Look & feel) are part of Pages & reports.
  pack: { tab: 'pages', section: 'pack' }, 'pack:pack': { tab: 'pages', section: 'pack' },
  tables: { tab: 'pages', section: 'tables' }, 'pack:tables': { tab: 'pages', section: 'tables' }, 'look:tables': { tab: 'pages', section: 'tables' },
  // Data & sharing → Read-only sources is gone (its By type is in the Other views row); Synthetic sample is Demo data.
  'storage:sources': { tab: 'storage', section: 'views' },
  // History is the section Changes of Data & history; its Reset is in Demo data.
  audit: { tab: 'storage', section: 'changes' },
}
export function resolveSettings(tab: SettingsTab, section?: string): { tab: SettingsTab; section?: string } {
  const to = (section ? moved[`${tab}:${section}`] : undefined) ?? moved[tab]
  return to ? { tab: to.tab, ...(to.section ? { section: to.section } : {}) } : { tab, ...(section ? { section } : {}) }
}
export const settingsLabel = (key: SettingsTab) => { const tab = resolveSettings(key).tab; return tab === 'my' ? mySettingsLabel : tab === 'look' ? lookLabel : isAdminTab(tab) ? labels[tab] : 'Admin' }

// SET-28, SET-42: a remembered page whose remembered section moved to PI Review setup (Feature & PI setup with PI Review
// form, PO & Team mapping with Groups: `follow`) opens that page on that tab; the choice is remembered there from then
// on. Other moved sections open the first section of the remembered page (SET-41).
export function readSettingsTab(): SettingsTab {
  try {
    const stored = localStorage.getItem(settingsTabKey) as SettingsTab | null, saved = stored ? resolveSettings(stored).tab : null
    if (!(saved === 'my' || saved === 'look' || settingsPages.some((page) => page.key === saved))) return 'home'
    const own = readSettingsSections()[saved!], now = own ? moved[`${saved}:${own}`] : undefined
    if (!now?.follow || !now.section) return saved!
    const { [saved!]: _left, ...others } = readSettingsSections()
    localStorage.setItem(settingsSectionKey, JSON.stringify({ ...others, [now.tab]: now.section }))
    saveSettingsTab(now.tab)
    return now.tab
  } catch { return 'home' }
}
export function saveSettingsTab(key: SettingsTab) { try { localStorage.setItem(settingsTabKey, key) } catch { /* not remembered */ } }

// The section last shown on each page ({ page: section }).
// SET-43: a section's sub-section row is remembered under 'page:section'.
export function readSettingsSections(): Partial<Record<SettingsTab | SubSectionsKey, string>> {
  try { const raw = JSON.parse(localStorage.getItem(settingsSectionKey) ?? '{}') as unknown; return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Partial<Record<SettingsTab | SubSectionsKey, string>> : {} } catch { return {} }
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
  try { localStorage.setItem(settingsSectionKey, JSON.stringify({ ...readSettingsSections(), [page]: section })) } catch { /* not remembered */ }
}
// The section shown: the one asked for when it exists, else the one remembered, else the first.
export function pickSection(sections: string[], wanted?: string) {
  return wanted && sections.includes(wanted) ? wanted : sections[0] ?? ''
}
