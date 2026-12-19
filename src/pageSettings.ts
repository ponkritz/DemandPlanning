import { streamLabel } from './streams.ts'
import type { Action } from './access.ts'
import { adminSections, type AdminTab } from './settingsTabs.ts'
import type { Scope } from './components/ScopeChip'
import { countStreams } from './releaseSettings.ts'

// SET-46…SET-54: targeted settings. One catalogue of the shared settings a page can open (SET-47): each setting is
// defined once — its name, the shared fields it holds, the Admin section where it lives (Open in Admin →), the rights
// that change it and its editor (the SAME editor Admin uses; AdminPage renders it, `only`). A page offers them two
// ways: the item ⚙ "Change <setting>" right after the tile / panel / figure the setting drives (itemSettings,
// SET-48…SET-51) and the page ⚙ "Settings for <page>", which lists the settings used on the page (pageSettingRows,
// SET-52). Both are shown only to people who hold a right that changes the setting (SET-53; in View as the viewed
// person's or role's rights). Personal settings and Design defaults stay in Admin / My settings.
export type SettingsPage = 'activities' | 'mywork' | 'release' | 'mydash' | 'overview' | 'teamcapacity' | 'pulse' | 'risks' | 'improvements' | 'initiatives'

// The eight insights of Team overview (the `group` of insightThresholds.ts thresholdFields), one setting each.
export const insightSettings = {
  'thr:forecast': 'Month-end forecast',
  'thr:accuracy': 'Plan accuracy',
  'thr:momentum': 'Stream momentum',
  'thr:resilience': 'Resilience',
  'thr:unusual': 'Unusual months',
  'thr:health': 'Plan health',
  'thr:persistent': 'Persistent overload',
  'thr:concentration': 'Concentration',
} as const
export type InsightSettingId = keyof typeof insightSettings
export type CapacityPart = 'deductions' | 'hoursPerDay' | 'absenceEpic' | 'bands' | 'npra'
export type SettingId = CapacityPart | 'profiles' | 'bucketRules' | 'sharedTime' | 'capacityRoles' | InsightSettingId | 'thr:monitor'
  | 'locks' | 'counts' | 'mapping' | 'releaseClass' | 'epicSetup' | 'templates' | 'pack' | RecordsSettingId
// REC-08: the setup of one kind of the shared records (Admin → Pages & reports → Risks, improvements, AI initiatives).
// RCF-06: the fields of one kind (its manage permission), kept in its own data file.
// RFE-02: the Epic for created Features of improvements and AI initiatives (the kind's manage permission, its own file).
export type RecordsSettingId = 'records:risks' | 'records:improvements' | 'records:initiatives' | 'fields:risks' | 'fields:improvements' | 'fields:initiatives' | 'epic:improvements' | 'epic:initiatives'

export interface SettingDef {
  id: SettingId
  label: string
  // The shared fields the setting holds — a save writes these and nothing else (SET-47, KB-41).
  fields: string[]
  // Where it lives in Admin (Open in Admin →).
  tab: AdminTab
  section: string
  scope: Scope
  // The rights that change it (any one of them).
  change: Action[]
  // Insight thresholds: the insights (thresholdFields groups) the editor shows and saves.
  groups?: string[]
  // Not in any page list: only its Admin Edit… (NPRA maximum was until a figure used it) or an item ⚙ (thr:monitor).
  wide?: boolean
  // SET-43: the sub-section of its Admin section (Open in Admin → opens it).
  sub?: string
}

// The rights that CHANGE an Admin section (shared settings only): the section's own permissions in Admin, except where
// Admin shows the section to everyone (read only) or for a personal part — Setup per Epic: the shared Feature and Epic
// setup (not "Create work items", which keeps the person's own version); Stream mapping: the mapping (Tool Owner,
// CON-93) or the Epics to match Features in; Release counts: "Enter release counts"; User Story templates: "Edit Epic
// setup value lists and User Story templates". A section that holds several settings lists the rights of all of them.
const change: Record<string, Action[]> = {
  'connections:mapping': ['streams.manage', 'streams.options'],
  'connections:counts': ['release.counts'],
  'epics:setup': ['setup.feature', 'setup.epic'],
  'epics:templates': ['setup.values'],
  'capacity:capacity': ['capacity.settings', 'people.capacityRoles'],
  'capacity:profiles': ['capacity.settings'],
  'capacity:classification': ['capacity.rules', 'capacity.time'],
  'capacity:thresholds': ['capacity.rules'],
  'capacity:locks': ['capacity.periods'],
  'pages:pack': ['pack.setup'],
  'pages:records': ['storage.shared', 'risks.manage', 'improvements.manage', 'initiatives.manage'],
}
// UI-52: every tab of Design defaults is changed with "Table, chart and page defaults".
export const changeRights = (tab: AdminTab, section: string): Action[] => change[`${tab}:${section}`] ?? (tab === 'design' ? ['layout.defaults'] : [])

const def = (id: SettingId, label: string, tab: AdminTab, section: string, rights: Action[], fields: string[], extra: Partial<SettingDef> = {}): SettingDef => {
  const entry = adminSections[tab].find((item) => item.key === section)
  if (!entry) throw new Error(`No Admin section ${tab}:${section}`)
  return { id, label, fields, tab, section, scope: entry.scope, change: rights, ...extra }
}
const insight = (id: InsightSettingId): SettingDef => def(id, `Insight thresholds: ${insightSettings[id]}`, 'capacity', 'thresholds', ['capacity.rules'], ['insightThresholds'], { groups: [insightSettings[id]] })
export const releaseClassLabel = 'Release Classification'
// SET-47: the catalogue.
export const settingsCatalogue: Record<SettingId, SettingDef> = {
  deductions: def('deductions', 'Standard deductions', 'capacity', 'capacity', ['capacity.settings'], ['teamCapacityDeductions']),
  hoursPerDay: def('hoursPerDay', 'Funded hours per day', 'capacity', 'capacity', ['capacity.settings'], ['hoursPerDay']),
  absenceEpic: def('absenceEpic', 'Team Holidays and Training Epic', 'capacity', 'capacity', ['capacity.settings'], ['absenceEpicId']),
  bands: def('bands', 'Utilization bands', 'capacity', 'capacity', ['capacity.settings'], ['overloadedAt', 'availableBelow']),
  npra: def('npra', 'NPRA maximum', 'capacity', 'capacity', ['capacity.settings'], ['npraHoursPerMonth']),
  profiles: def('profiles', 'Calculation profiles', 'capacity', 'profiles', ['capacity.settings'], ['calculationProfiles', 'defaultProfileId', 'profileTerms'], { wide: true }),
  bucketRules: def('bucketRules', 'Hour classification', 'capacity', 'classification', ['capacity.rules'], ['bucketRules'], { wide: true }),
  sharedTime: def('sharedTime', 'Holidays and common activities', 'capacity', 'classification', ['capacity.time'], ['sharedTime'], { wide: true }),
  capacityRoles: def('capacityRoles', 'Capacity roles', 'capacity', 'capacity', ['people.capacityRoles'], ['capacityRoles'], { wide: true }),
  'thr:forecast': insight('thr:forecast'),
  'thr:accuracy': insight('thr:accuracy'),
  'thr:momentum': insight('thr:momentum'),
  'thr:resilience': insight('thr:resilience'),
  'thr:unusual': insight('thr:unusual'),
  'thr:health': insight('thr:health'),
  'thr:persistent': insight('thr:persistent'),
  'thr:concentration': insight('thr:concentration'),
  // Team overview's panel "Repeated overload & concentration" shows both insights: one pop-up with both (SET-49).
  'thr:monitor': def('thr:monitor', 'Insight thresholds: Persistent overload and Concentration', 'capacity', 'thresholds', ['capacity.rules'], ['insightThresholds'], { groups: [insightSettings['thr:persistent'], insightSettings['thr:concentration']] }),
  locks: def('locks', 'Month locks', 'capacity', 'locks', ['capacity.periods'], ['planLockDay', 'actualsLockDay', 'monthLocks'], { wide: true }),
  counts: def('counts', 'Release counts', 'connections', 'counts', ['release.counts'], ['releaseSourceSettings.countOverrides'], { wide: true }),
  mapping: def('mapping', 'Stream mapping', 'connections', 'mapping', ['streams.manage', 'streams.options'], ['the stream’s mapping row'], { wide: true }),
  releaseClass: def('releaseClass', releaseClassLabel, 'epics', 'setup', ['setup.feature', 'setup.epic'], ['the bulk creation Epic’s setup'], { wide: true }),
  epicSetup: def('epicSetup', 'Setup per Epic', 'epics', 'setup', ['setup.feature', 'setup.epic'], ['the Feature and Epic setup'], { wide: true }),
  templates: def('templates', 'User Story templates', 'epics', 'templates', ['setup.values'], ['the shared User Story templates'], { wide: true }),
  pack: def('pack', 'Monthly pack setup', 'pages', 'pack', ['pack.setup'], ['the Monthly pack lines and KPIs'], { wide: true }),
  // REC-08: one setting per kind — its On / Off and its fields (records-setup.json); the editor of its Admin sub-section.
  // RCF-06 (changed REC-08): the On / Off of records-setup.json; the fields are a setting of their own.
  'records:risks': def('records:risks', 'Risks: on / off', 'pages', 'records', ['storage.shared'], ['the setup of the risks'], { wide: true, sub: 'risks' }),
  'records:improvements': def('records:improvements', 'Improvements: on / off', 'pages', 'records', ['storage.shared'], ['the setup of the improvements'], { wide: true, sub: 'improvements' }),
  'records:initiatives': def('records:initiatives', 'AI initiatives: on / off', 'pages', 'records', ['storage.shared'], ['the setup of the AI initiatives'], { wide: true, sub: 'initiatives' }),
  'fields:risks': def('fields:risks', 'Fields of risks', 'pages', 'records', ['risks.manage'], ['the fields of risks/risks.json'], { wide: true, sub: 'risks' }),
  'fields:improvements': def('fields:improvements', 'Fields of improvements', 'pages', 'records', ['improvements.manage'], ['the fields of improvements/improvements.json'], { wide: true, sub: 'improvements' }),
  'fields:initiatives': def('fields:initiatives', 'Fields of AI initiatives', 'pages', 'records', ['initiatives.manage'], ['the fields of ai-initiatives/ai-initiatives.json'], { wide: true, sub: 'initiatives' }),
  'epic:improvements': def('epic:improvements', 'Epic for created Features of improvements', 'pages', 'records', ['improvements.manage'], ['the Epic of improvements/improvements.json'], { sub: 'improvements' }),
  'epic:initiatives': def('epic:initiatives', 'Epic for created Features of AI initiatives', 'pages', 'records', ['initiatives.manage'], ['the Epic of ai-initiatives/ai-initiatives.json'], { sub: 'initiatives' }),
}
export const settingOf = (id: SettingId): SettingDef => settingsCatalogue[id]

// SET-52: the settings each page lists, in this order, each with where on the page it counts.
const row = (id: SettingId, where: string) => ({ id, where })
const insightRows = [
  row('thr:forecast', 'Where the month is heading'), row('thr:accuracy', 'How well do plans predict the hours?'), row('thr:momentum', 'Which streams gain or lose effort?'),
  row('thr:resilience', 'Where does the team depend on one person?'), row('thr:unusual', 'Which months stand out for a person?'), row('thr:health', 'How healthy is the plan?'),
  row('thr:persistent', 'Repeated overload & concentration'), row('thr:concentration', 'Repeated overload & concentration'),
]
export const pageSettingRows: Record<SettingsPage, { id: SettingId; where: string }[]> = {
  activities: [
    row('deductions', 'The Capacity tile'), row('hoursPerDay', 'The Capacity tile: working days × hours per day'), row('absenceEpic', 'Leave under it counts as absence'),
    row('profiles', 'How the Capacity tile is worked out'), row('bucketRules', 'Which Tasks count as PTO, sick leave, training or NPRA'), row('sharedTime', 'The public holidays of the Leave and holidays block'),
    row('locks', 'The tile Plan / Actuals: last day'), row('epicSetup', 'The fields of New Feature'), row('templates', 'The User Stories a new Feature gets'),
  ],
  mywork: [row('absenceEpic', 'Its Features are not counted in the tile tasks missing; leave under it is left out of the list, training is shown'), row('epicSetup', 'The fields of New Feature'), row('templates', 'The User Stories a new Feature gets')],
  mydash: [
    row('deductions', 'My hours: the Standard deductions (h) and Available (h) columns'), row('hoursPerDay', 'My hours: the Full capacity (h) and Available (h) columns'), row('bands', 'My hours: Plan status, Actual status and when the utilization turns red'), row('profiles', 'How the capacity is worked out'),
    row('bucketRules', 'Which hours count as absence, training or NPRA'), row('sharedTime', 'Holidays taken off the capacity'), row('absenceEpic', 'My open work: work under it is left out'),
  ],
  overview: [
    row('bands', 'Planned utilization and the overloaded / has capacity counts'), row('deductions', 'Unplanned capacity and every capacity figure'), row('hoursPerDay', 'Every capacity figure'),
    row('profiles', 'The Utilization tab’s profile and formula'), row('capacityRoles', 'Who is left out of the capacity'), row('bucketRules', 'Which hours count as absence, training or NPRA'),
    row('sharedTime', 'Holidays and common activities in the hours'), ...insightRows, row('counts', 'The Delivery tile'),
  ],
  teamcapacity: [
    row('deductions', 'The tile and column Standard deductions (h)'), row('hoursPerDay', 'Full capacity (h)'), row('sharedTime', 'Holidays (h)'), row('bucketRules', 'PTO (h): which Tasks are PTO'),
    row('capacityRoles', 'Who is left out of the capacity'), row('absenceEpic', 'Leave under it counts as PTO'),
    row('bands', 'Plan status, Actual status, the utilization colours, Planning not completed and Actuals not completed (the Actual work tile)'),
    // CAP-89: Team overview's tiles and tabs on Team Capacity — the same settings as there.
    row('profiles', 'How the utilization is worked out'), ...insightRows, row('counts', 'The Delivery tile'),
  ],
  pulse: [row('counts', 'Releases: the counts of Clinical Platform, Digital Platform and Interoperability'), row('pack', 'The Monthly pack tab'), row('profiles', 'Last month: how the utilization is worked out'), row('npra', 'Last month: the Maximum of the NPRA table')],
  // SET-51: a Release Details page — its stream's row of Stream mapping, its Release counts (CP, DP, IOCC) and the
  // Release Classification of its bulk creation Epic (Setup per Epic opened on that Epic; DP, IOCC, Content).
  release: [row('mapping', 'The stream’s queries and data sets'), row('counts', 'The Completed / Supported counts'), row('releaseClass', 'The Release Classification of its Features')],
  // REC-08: each page of the shared records lists its kind's setup.
  risks: [row('records:risks', 'Whether risks are recorded'), row('fields:risks', 'The fields of the form, of this list, its filters and the Risks slide, in their order')],
  improvements: [row('records:improvements', 'Whether improvements are recorded'), row('fields:improvements', 'The fields of the form, of this list and its filters, in their order'), row('epic:improvements', 'Create Feature: the Epic of the Features created')],
  initiatives: [row('records:initiatives', 'Whether AI initiatives are recorded'), row('fields:initiatives', 'The fields of the form, of this list and its filters, in their order'), row('epic:initiatives', 'Create Feature: the Epic of the Features created')],
}
export const pageSettingLists = Object.fromEntries(Object.entries(pageSettingRows).map(([page, rows]) => [page, rows.map((entry) => entry.id)])) as Record<SettingsPage, SettingId[]>

// SET-48…SET-51: the item ⚙s — per page, the tile / panel / figure (its key in the page's code) and the setting behind
// it. Where one row of tiles has several tiles driven by one setting, only the first carries the ⚙ (SET-46).
export const itemSettings: Record<SettingsPage, Record<string, SettingId>> = {
  activities: { capacity: 'deductions', lastDay: 'locks', holidays: 'sharedTime' },
  mywork: { tasksMissing: 'absenceEpic' },
  mydash: { planned: 'deductions', utilization: 'bands', openWork: 'absenceEpic' },
  overview: {
    plannedUtilization: 'bands', unplannedCapacity: 'deductions', health: 'thr:health', forecast: 'thr:forecast', accuracy: 'thr:accuracy', momentum: 'thr:momentum',
    resilience: 'thr:resilience', unusual: 'thr:unusual', monitor: 'thr:monitor', profileLine: 'profiles',
  },
  teamcapacity: {
    deductions: 'deductions', fullCapacity: 'hoursPerDay', holidays: 'sharedTime', pto: 'bucketRules', actual: 'bands',
    // CAP-89: the panels of Team overview's tabs, the same item ⚙s as there.
    health: 'thr:health', forecast: 'thr:forecast', accuracy: 'thr:accuracy', momentum: 'thr:momentum', resilience: 'thr:resilience', unusual: 'thr:unusual', monitor: 'thr:monitor',
  },
  pulse: { releases: 'counts', pack: 'pack', npra: 'npra' },
  release: { counts: 'counts' },
  // RFE-02: the item ⚙ next to the reason why Create Feature is disabled without an Epic.
  risks: {}, improvements: { featureEpic: 'epic:improvements' }, initiatives: { featureEpic: 'epic:initiatives' },
}

// The streams with Release counts (releaseSource.ts countStreams) and with a bulk creation Epic (BulkStream).
export const countedStreams: readonly string[] = countStreams
// SET-51: the stream of a Release counts editor fixed to one stream and month (an item ⚙) — null for a stream without
// Release counts: the editor then shows nothing (never the counts of another stream).
export const fixedCountsStream = (stream?: string): string | null => stream && countedStreams.includes(stream) ? stream : null
export const bulkStreams: readonly string[] = ['DP', 'IOCC', 'Content']

type Can = (action: Action) => boolean
// SET-53: may the person change this setting (on this page, for this stream)? A Release Details page needs its stream;
// Release counts exist for CP, DP and IOCC only, a Release Classification for DP, IOCC and Content only.
export function canChangeSetting(id: SettingId, can: Can, page?: SettingsPage, stream?: string): boolean {
  if (page === 'release') {
    if (!stream) return false
    if (id === 'counts' && !countedStreams.includes(stream)) return false
    if (id === 'releaseClass' && !bulkStreams.includes(stream)) return false
  }
  if (id === 'counts' && stream && !countedStreams.includes(stream)) return false
  return settingsCatalogue[id].change.some(can)
}
// SET-52, SET-53: the settings of a page the person may change, in the page's order (none: no page ⚙).
export function settingsFor(page: SettingsPage, can: Can, stream?: string): SettingDef[] {
  if (page === 'release' && !stream) return []
  return pageSettingLists[page].filter((id) => canChangeSetting(id, can, page, stream)).map(settingOf)
}
export const showsPageSettings = (page: SettingsPage, can: Can, stream?: string) => settingsFor(page, can, stream).length > 0
// SET-48…SET-51, SET-53: the setting behind an item of a page, when the person may change it (else null: no item ⚙).
export function itemSettingFor(page: SettingsPage | null, item: string, can: Can, stream?: string): SettingDef | null {
  // Only the page's own items: a key inherited from Object.prototype ('constructor', 'toString') is no item.
  const id = page && Object.hasOwn(itemSettings[page], item) ? itemSettings[page][item] : undefined
  return id && canChangeSetting(id, can, page!, stream) ? settingOf(id) : null
}

// UI-STANDARDS §6: the accessible name and title of the page ⚙ and its pop-up, and of an item ⚙.
export const pageSettingsLabel = (pageName: string) => `Settings for ${pageName}`
// stream: the stream of a row with its own ⚙ (Pulse Check's Releases), so each ⚙ of the table has its own name.
export const settingTitle = (id: SettingId, stream?: string) => stream ? `${settingsCatalogue[id].label} of ${streamLabel(stream)}` : settingsCatalogue[id].label
export const changeSettingLabel = (id: SettingId, stream?: string) => `Change ${settingTitle(id, stream)}`
export const settingsEyebrow = (pageName: string) => `SETTINGS · ${pageName.toUpperCase()}`

// SET-46: "Also used by …" — the other pages whose list names the setting (thr:monitor: its two insights).
export const settingsPageNames: Record<SettingsPage, string> = {
  activities: 'Time Writing', mywork: 'My Tasks [Board]', mydash: 'My dashboard', overview: 'Team overview', teamcapacity: 'Team Capacity',
  pulse: 'Pulse Check', release: 'the Release Details pages', risks: 'Risks', improvements: 'Improvements', initiatives: 'AI Initiatives',
}
const listOrder: SettingsPage[] = ['activities', 'mywork', 'mydash', 'overview', 'teamcapacity', 'pulse', 'release', 'risks', 'improvements', 'initiatives']
const sentence = (names: string[]) => names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
export function alsoUsedBy(id: SettingId, page: SettingsPage | null): string {
  const ids: SettingId[] = id === 'thr:monitor' ? ['thr:persistent', 'thr:concentration'] : [id]
  const pages = listOrder.filter((entry) => entry !== page && pageSettingLists[entry].some((listed) => ids.includes(listed)))
  return pages.length ? `Also used by ${sentence(pages.map((entry) => settingsPageNames[entry]))}.` : ''
}

// The app page a settings list belongs to (a Release Details page is a read-only stream view or a Windchill export).
export function settingsPageOf(page: string, releaseStream?: string): SettingsPage | null {
  if (page === 'activities' || page === 'mywork' || page === 'mydash' || page === 'overview' || page === 'pulse' || page === 'teamcapacity' || page === 'risks' || page === 'improvements' || page === 'initiatives') return page
  if ((page === 'board' || page === 'windchill') && releaseStream) return 'release'
  return null
}
