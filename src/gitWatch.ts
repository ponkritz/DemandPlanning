import { pageIdOfPath } from './pageFiles.ts'
import { isPlanningPath, partOfPath } from './planningSplit.ts'

// GIT-15: picking up what others save to Git while the app is open. Every shared file the app reads or writes is
// remembered with the version (blob sha) it has; a check lists the folders of those files (one call per folder, no
// file contents) and names the files whose version in Git is no longer the one remembered.

export type SeenVersions = Record<string, string | null>
export interface FolderEntry { path: string; sha: string }

export const watchIntervalMs = 5 * 60 * 1000
// A check when the window comes back is skipped when the last one is more recent than this.
export const watchFocusGapMs = 60 * 1000

export const folderOf = (path: string) => path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''
export const watchedFolders = (seen: SeenVersions) => [...new Set(Object.keys(seen).map(folderOf))].sort()

// The files whose version differs: changed, created (remembered as missing, now there) or removed. A folder that was
// not listed (its listing failed) says nothing about its files.
export function changedFiles(seen: SeenVersions, listings: Record<string, FolderEntry[]>): string[] {
  return Object.keys(seen).filter((path) => {
    const listing = listings[folderOf(path)]
    if (!listing) return false
    const now = listing.find((entry) => entry.path === path)?.sha ?? null
    return now !== seen[path]
  }).sort()
}

// Names people know the shared files by, for the banner.
const fileNames: [RegExp, string][] = [
  [/(^|\/)access\.json$/, 'Access'],
  [/(^|\/)feature-setup\.json$/, 'Feature setup'],
  [/(^|\/)epic-setup\.json$/, 'Epic setup'],
  [/(^|\/)feature-setup\/[^/]+\.json$/, 'Your Feature setup'],
  [/(^|\/)azure-views\.json$/, 'Stream mapping and connections'],
  [/(^|\/)custom-streams\.json$/, 'Custom streams'],
  [/(^|\/)other-views\/unassigned\.json$/, 'Unassigned Other views'],
  [/(^|\/)other-views\/[^/]+\.json$/, 'Your Other views'],
  [/(^|\/)monthly-pack-setup\.json$/, 'Monthly pack setup'],
  [/(^|\/)monthly-pack\/(\d{4}-\d{2})\.json$/, 'Monthly pack $2'],
  [/(^|\/)pulse-snapshots\/(\d{4}-\d{2})\.json$/, 'Pulse Check snapshot $2'],
  [/(^|\/)pulse-snapshots\/setup\.json$/, 'Pages of the Pulse Check snapshot'],
  [/(^|\/)personal-views-defaults\.json$/, 'Default views'],
  [/(^|\/)personal-views\/[^/]+\.json$/, 'Your views'],
  [/(^|\/)history-hours\.json$/, 'Historical hours'],
  [/(^|\/)broadcasts\.json$/, 'Reminders'],
  [/(^|\/)windchill-(reminder\.json$|guide\/)/, 'Windchill reminder and guide'],
  [/(^|\/)tool-validations\.json$/, 'Tool Validations master list'],
  [/(^|\/)pi-review-form\.json$/, 'PI Review form'],
  [/(^|\/)shared-lists\.json$/, 'Built-in lists'],
  [/(^|\/)table-formulas\.json$/, 'Formula columns of the tables'],
  [/(^|\/)row-locks\.json$/, 'Row lock timeout'],
  [/(^|\/)menu-layout\.json$/, 'Pages & menu'],
  [/(^|\/)records-setup\.json$/, 'Setup of risks, improvements and AI initiatives'],
  [/(^|\/)risks\/risks\.json$/, 'Risks'],
  [/(^|\/)improvements\/improvements\.json$/, 'Improvements'],
  [/(^|\/)ai-initiatives\/ai-initiatives\.json$/, 'AI initiatives'],
]
export function fileLabel(path: string, planningPath: string) {
  if (path === planningPath) return 'Planning data (capacity, calculation profiles, resources, table defaults)'
  // GIT-41: a part file of the planning data, by its part.
  const part = partOfPath(path, planningPath)
  if (part) return `Planning data: ${part.label}`
  // OND-122: a page's file or folder, by its id (the old form "<id>" or the named form "<name>--<id>").
  const page = /(^|\/)on-demand\/[^/]+(?:\.json|\/page\.json|\/rows)$/.test(path) ? pageIdOfPath(path) : null
  if (page) return `On-Demand page ${page.id}`
  // OND-134: a Dashboard blocks file of either form.
  const blocks = /(^|\/)dashboards\/[^/]+\.json$/.test(path) ? pageIdOfPath(path, 'dashboards') : null
  if (blocks) return `Dashboard ${blocks.id}`
  for (const [pattern, label] of fileNames) { const match = pattern.exec(path); if (match) return label.replace('$2', match[2] ?? '') }
  return path
}

// ---- GIT-18: which versions are this window's own, and which page shows a newer file ----------------------------
// KB-82: every version this window wrote — and the version each save replaced — is its own, a file with a save of this
// window on its way is left to the next check, and only a version that is none of these is newer. So a late read, or a
// listing that still shows the version before this window's save, never counts as "saved by someone else".
export interface WatchState { seen: SeenVersions; own: Record<string, (string | null)[]>; busy: Record<string, number> }
export const emptyWatch = (): WatchState => ({ seen: {}, own: {}, busy: {} })
const ownKept = 20
// A version this window wrote (and the one it replaced): never "newer data" when a listing shows it later.
export function rememberOwn(state: WatchState, path: string, version: string | null, replaced?: string | null) {
  const list = (state.own[path] ?? []).filter((entry) => entry !== version && entry !== replaced)
  state.own[path] = [...list, ...(replaced !== undefined ? [replaced] : []), version].slice(-ownKept)
  state.seen[path] = version
}
export const beginSave = (state: WatchState, path: string) => { state.busy[path] = (state.busy[path] ?? 0) + 1 }
export const endSave = (state: WatchState, path: string) => { const left = (state.busy[path] ?? 1) - 1; if (left > 0) state.busy[path] = left; else delete state.busy[path] }
// The files with a newer version in Git than the one here, saved by someone else (or in another window): changed,
// created or removed; not one this window wrote or replaced, not one with a save of this window on its way.
export function newerFiles(state: WatchState, listings: Record<string, FolderEntry[]>): { path: string; sha: string | null }[] {
  return changedFiles(state.seen, listings).flatMap((path) => {
    if (state.busy[path]) return []
    const now = listings[folderOf(path)]?.find((entry) => entry.path === path)?.sha ?? null
    return (state.own[path] ?? []).includes(now) ? [] : [{ path, sha: now }]
  })
}

// A newer file as the page notice names it: who saved it and when (from its latest commit, when known), and whether it
// was saved in another window of this browser.
export interface RemoteChange { path: string; sha: string | null; by?: string; at?: string; otherWindow?: boolean }

// GIT-18: the pages that show each shared file. A page key is a built-in page's id ('pulse', 'board' …), an Admin
// page 'admin:<tab>', or an added page 'ondemand:<page id>' (Table, Table + Insights and On-Demand Dashboard alike).
// '*' is every page; 'admin:*' every Admin page. quiet: loaded without a notice when nothing of it is unsaved here — the
// menu layout (the menu is refreshed), the default and own views, the access roles away from People & roles (GIT-23)
// and the planning data (GIT-15).
// loader: how the newer file is loaded without reloading the app ('reload': only a full reload can).
export interface FilePages { pages: string[]; quiet?: 'menu' | 'views' | 'planning' | 'access' | 'piForm' | 'lists' | 'recordsSetup'; loader: string }
const reportPages = ['mydash', 'teamcapacity', 'pulse']
const featurePages = ['board', 'windchill', 'mywork', 'activities', 'actuals', 'admin:epics']
// SET-38: the Epic setup also holds the Product Owners (Admin → PO & Team mapping).
const epicSetupPages = [...featurePages, 'admin:mappings']
const releasePages = ['board', 'windchill', 'home', 'admin:connections']
export function pagesOfFile(path: string, planningPath: string, dashboardsReading: (pageId: string) => string[] = () => []): FilePages {
  const folder = folderOf(planningPath)
  const name = folder && path.startsWith(`${folder}/`) ? path.slice(folder.length + 1) : path
  // GIT-41: the planning data's part files (setup/ next to the data file) and, while there are none, the single file.
  if (isPlanningPath(path, planningPath)) return { pages: ['admin:*', 'people'], quiet: 'planning', loader: 'planning' }
  // OND-31: a row-file page's page.json and rows folder are the page's data; its locks (OND-35, on the branch `locks`, or
  // in the folder locks/ of the data branch) never raise a notice.
  if (/^locks\//.test(name)) return { pages: [], loader: 'none' }
  if (name === 'row-locks.json') return { pages: ['admin:pages'], loader: 'rowLocks' }
  // OND-122: a page's file or folder in either form ("<id>" or "<name>--<id>"): the page of that id.
  const onDemand = /^on-demand\/[^/]+(?:\.json|\/page\.json|\/rows)$/.test(name) ? pageIdOfPath(name) : null
  if (onDemand) return { pages: [`ondemand:${onDemand.id}`, ...dashboardsReading(onDemand.id).map((id) => `ondemand:${id}`), 'admin:pages'], loader: `ondemand:${onDemand.id}` }
  const dashboard = /^dashboards\/[^/]+\.json$/.test(name) ? pageIdOfPath(name, 'dashboards') : null
  if (dashboard) return { pages: [`ondemand:${dashboard.id}`], loader: 'remount' }
  if (name === 'menu-layout.json') return { pages: ['admin:pages'], quiet: 'menu', loader: 'menu' }
  // PGB-42: the tabs of the built-in pages: the page that shows them opens afresh.
  if (name === 'builtin-page-tabs.json') return { pages: ['teamcapacity'], loader: 'remount' }
  if (name === 'personal-views-defaults.json' || /^personal-views\/[^/]+\.json$/.test(name)) return { pages: ['admin:my', 'admin:look'], quiet: 'views', loader: 'views' }
  // GIT-23: the roles are loaded quietly on every page (rights update in place); only Admin → People & access, where
  // someone may be editing them, shows the notice.
  if (name === 'access.json') return { pages: ['admin:resources', 'people'], quiet: 'access', loader: 'access' }
  // GIT-28: qe-mapping.json is not read by the app (QE Mapping removed): a change to it never raises a notice.
  if (name === 'qe-mapping.json') return { pages: [], loader: 'none' }
  // DSC-08: the PI review store (one file per person, written after every post and by the check) is read again when a
  // page shows the PI: a change to it never raises a notice.
  if (/^pi-review\/discussions\//.test(name)) return { pages: [], loader: 'none' }
  if (name === 'feature-setup.json' || /^feature-setup\/[^/]+\.json$/.test(name)) return { pages: featurePages, loader: 'featureSetup' }
  if (name === 'epic-setup.json') return { pages: epicSetupPages, loader: 'epicSetup' }
  if (name === 'custom-streams.json') return { pages: releasePages, loader: 'customStreams' }
  // CON-120, CON-122: a person's Other views and the unassigned list are synced like the connection setup.
  if (/^other-views\/[^/]+\.json$/.test(name)) return { pages: ['admin:connections', 'admin:storage'], loader: 'connections' }
  if (name === 'azure-views.json') return { pages: ['admin:connections', 'admin:storage'], loader: 'connections' }
  if (name === 'monthly-pack-setup.json' || /^monthly-pack\/\d{4}-\d{2}\.json$/.test(name)) return { pages: ['pulse', 'admin:pages'], loader: 'monthlyPack' }
  // PSN-02: a snapshot is written once and read when its tab opens: it never raises a notice.
  if (/^pulse-snapshots\//.test(name)) return { pages: [], loader: 'none' }
  if (name === 'history-hours.json') return { pages: [...reportPages, 'admin:storage'], loader: 'history' }
  // TVL-02: the Tool Validations master list is shown on its Release page (a read-only view of the board page).
  if (name === 'tool-validations.json') return { pages: ['board'], loader: 'toolValidations' }
  // PIR-19: the PI Review form setup is loaded quietly on every page (the form, the comment and the split follow it);
  // only PI Review, for who may set it up (SET-80: the Dates and reminders, the form, the Meeting presentation and its Groups), where
  // someone may be editing it, shows the notice.
  if (name === 'pi-review-form.json') return { pages: ['pireview'], quiet: 'piForm', loader: 'piForm' }
  // LST-02: the built-in lists are loaded quietly on every page (the columns follow them); only Admin → Feature
  // setup, where someone may be refreshing one, shows the notice.
  if (name === 'shared-lists.json') return { pages: ['admin:epics'], quiet: 'lists', loader: 'sharedLists' }
  // QFC-05: the Formula columns of the view and Release tables are shown on the Release Details and view pages (the board
  // page): a newer file is offered there as Load from Git, never a full reload.
  if (name === 'table-formulas.json') return { pages: ['board'], loader: 'tableFormulas' }
  // REC-08: the setup of the records is loaded quietly on every page (Home buttons and pages follow it); only Admin →
  // Pages & reports, where someone may be editing it, shows the notice. REC-01: each kind's file is its page's data.
  if (name === 'records-setup.json') return { pages: ['admin:pages'], quiet: 'recordsSetup', loader: 'recordsSetup' }
  // BRD-09: a newer broadcasts.json is read at the next start or Load from Git (no notice on every page); Admin → Pages &
  // reports, where someone may be editing the broadcasts, shows it.
  if (name === 'broadcasts.json') return { pages: ['admin:pages'], loader: 'remount' }
  if (name === 'windchill-reminder.json') return { pages: ['admin:connections'], loader: 'remount' }
  if (name === 'risks/risks.json') return { pages: ['risks'], loader: 'remount' }
  if (name === 'improvements/improvements.json') return { pages: ['improvements'], loader: 'remount' }
  if (name === 'ai-initiatives/ai-initiatives.json') return { pages: ['initiatives'], loader: 'remount' }
  // A file this build does not map: every page, and only a full reload loads it.
  return { pages: ['*'], loader: 'reload' }
}
export const pageMatches = (patterns: string[], key: string) => patterns.some((pattern) => pattern === '*' || pattern === key || (pattern.endsWith(':*') && key.startsWith(pattern.slice(0, -1))))
// The newer files the page in use shows: those of its data that are not loaded quietly.
export function changesForPage<T extends { path: string }>(changes: T[], key: string, targetOf: (path: string) => FilePages, quiet: (target: FilePages) => boolean): T[] {
  return changes.filter((change) => { const target = targetOf(change.path); return !quiet(target) && pageMatches(target.pages, key) })
}
