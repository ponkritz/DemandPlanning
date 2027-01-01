// Single source for navigation labels, header text and grouping so the sidebar and page header always agree.
export type Page = 'home' | 'mydash' | 'activities' | 'actuals' | 'teamcapacity' | 'pulse' | 'pireview' | 'people' | 'risks' | 'improvements' | 'initiatives' | 'mywork' | 'bulk' | 'mypireview' | 'board' | 'health' | 'windchill' | 'brite' | 'ondemand' | 'admin' | 'roles' | 'docs'
export type PageGroup = 'Home' | 'Data Insights' | 'My Work' | 'I&D Board' | 'Release Details' | 'Other views' | 'On-Demand' | 'Documentation' | 'My Playground' | 'Settings'

// hidden: kept in the build but not offered in the menu.
export interface PageMeta { id: Page; label: string; icon: string; group: PageGroup; detail: string; usesMonth: boolean; hidden?: boolean }

export const pages: PageMeta[] = [
  // NAV-42: Home is above the menu groups (not in pageGroups): the start page, open to everyone.
  { id: 'home', label: 'Home', icon: '⌂', group: 'Home', detail: 'The most important pages for your role as cards, then every page of the app by area.', usesMonth: false },
  { id: 'teamcapacity', label: 'Team Capacity', icon: '⚖', group: 'Data Insights', detail: 'The team at a glance and its monthly available hours, planned and actual work by team member: overview, workload, streams, plan quality and utilization.', usesMonth: true },
  // OV-17: Team overview was retired (product owner, 24 Dec 2026): its tabs are on Team Capacity, which its old key opens (pageFor).
  { id: 'pulse', label: 'Pulse Check', icon: '∿', group: 'Data Insights', detail: 'Last month’s releases and analysis, ongoing activities, and the current month’s releases.', usesMonth: true },
  { id: 'pireview', label: 'PI Review', icon: '◈', group: 'Data Insights', detail: 'The Features of a PI and their Discussions, read from Azure DevOps.', usesMonth: false },
  // NAV-53: Backlog Health is in Data Insights, after PI Review.
  { id: 'health', label: 'Backlog Health', icon: '✚', group: 'Data Insights', detail: 'What the Scrum Master needs from the backlog, for everyone in Time Writing: open work in Sprints that have ended, Features without DoD, unassigned work; each list as CSV.', usesMonth: false },
  // CAP-120: the People list of Admin → People & access as a page of its own, which the Tool Owner can move to any group.
  { id: 'people', label: 'People', icon: '☺', group: 'Data Insights', detail: 'The people of the team — region, role, reporting line, start and leave dates, access — in the same list and editor as Admin → People & access.', usesMonth: false },
  // REC-01: the shared records, each a page of its own at the end of Data Insights (after PI Review).
  { id: 'risks', label: 'Risks', icon: '⚑', group: 'Data Insights', detail: 'Every risk recorded by anyone, with who recorded it: change, close or remove your own — or anyone’s with the right to.', usesMonth: false },
  { id: 'improvements', label: 'Improvements', icon: '↗', group: 'Data Insights', detail: 'Every scope for improvement recorded by anyone, with who recorded it: change, close or remove your own — or anyone’s with the right to.', usesMonth: false },
  { id: 'initiatives', label: 'AI Initiatives', icon: '✦', group: 'Data Insights', detail: 'Every AI initiative recorded by anyone — its tool, how far it is and what it brings — with who recorded it.', usesMonth: false },
  { id: 'mydash', label: 'My dashboard', icon: '◰', group: 'My Work', detail: 'Your hours against your capacity, your open work and your streams and releases.', usesMonth: true },
  { id: 'activities', label: 'Time Writing', icon: '✎', group: 'My Work', detail: 'Your activities for the month: add this month’s tasks, enter planned and actual hours, and see what is left before the deadline.', usesMonth: true },
  // ACT-55: last month on a page of its own, in the menu only while its actuals are open and not marked as done.
  { id: 'actuals', label: 'Actuals', icon: '◷', group: 'My Work', detail: 'Your activities of last month: complete the actual hours before they are locked, then mark them as done.', usesMonth: false },
  { id: 'mywork', label: 'My Tasks [Board]', icon: '☑', group: 'My Work', detail: 'Your pending Azure DevOps items; finish them with Resolved or Closed.', usesMonth: false },
  { id: 'bulk', label: 'Sprint check', icon: '⇉', group: 'My Work', detail: 'Move your User Stories from past Sprints to the current one, and check the states of your Features and User Stories.', usesMonth: false },
  // PIR-17: the Features assigned to me in a PI and my review of each (Write review…).
  { id: 'mypireview', label: 'My PI Review', icon: '☆', group: 'My Work', detail: 'The Features assigned to you in a PI and whether you have written their PI review; write it here.', usesMonth: false },
  // NAV-58: the Time Writing backlog (QMS-0025) sits right under Home in the menu, in no group (it was the end of My Work, NAV-53).
  { id: 'board', label: 'Backlogs', icon: '▤', group: 'Home', detail: 'Plan and track the team’s work in an expandable Epic → Feature → User Story → Task backlog.', usesMonth: false },
  // NAV-65: Baselines was removed (product owner, 18 Dec 2026); a pin, page count or remembered page of it is left out.
  { id: 'windchill', label: 'Import Windchill export', icon: '◇', group: 'Release Details', detail: 'A Windchill search exported to CSV and imported here: its results with the file’s columns, and its releases for the chosen month.', usesMonth: true },
  { id: 'brite', label: 'BRITE', icon: '⬡', group: 'Release Details', detail: 'BRITE releases (planned): the exports and their rules are still to be defined.', usesMonth: false },
  // OND-01: one entry for every On-Demand page (CoNQ first); the menu lists each page by its name under On-Demand.
  { id: 'ondemand', label: 'On-Demand', icon: '▦', group: 'On-Demand', detail: 'Blank tables the team sets up itself — CoNQ (Cost of Non-Quality) and the pages added there: columns of text, numbers, dates, drop-downs and multi-selects, rows added and edited here, shared through Git.', usesMonth: false },
  // NAV-100: Snapshots was removed and Git history is a section of Admin → Data & history (product owner, 24 Dec 2026); a
  // pin, page count or remembered page of either is left out.
  { id: 'admin', label: 'Settings', icon: '⚙', group: 'Settings', detail: 'Azure DevOps connections, Git storage, capacity, periods, resources, master data and audit.', usesMonth: true },
  // NAV-117: the group Documentation — what each role does (DOC-35), then the documents of the tool.
  { id: 'roles', label: 'Role Guides', icon: '☷', group: 'Documentation', detail: 'What each role does in the app, when and where, and who may do what.', usesMonth: false },
  { id: 'docs', label: 'Tool Documentation', icon: '☰', group: 'Documentation', detail: 'Requirements, test plan and the other project documents of this build.', usesMonth: false },
]

// The Time Writing backlog is under My Work; the default streams' views (cloud or on-prem) under Release Details with the
// Windchill exports; every other view under Other views (NAV-32).
// I&D Board (NAV-53) has no page of its own: it stays a built-in group of the page builder, so
// the pages added to it and its settings and co-owners (PGB-02, PGB-08) are kept, and its heading and Home tile are shown
// only while it holds an added page the viewer may open.
// Settings is a group of its own: one menu entry per Settings page (SET-14).
// Testing (NAV-56): the group and its two pages (Planning Overview, Capacity vs Actual) are removed; a pin, hidden entry or
// count of them kept from an earlier version names no page any more and is skipped where it is read.
// PI Review Testing (PIR-261): the preview page is removed (its actions are in the PI Review Meeting); a pin, hidden entry
// or count of it names no page any more and is skipped where it is read, and a key of it asked for opens PI Review (pageFor).
// On-Demand (OND-01): the pages the team sets up itself, each listed by its name.
// PGB-90: My Playground (each person's own private pages, src/playground.ts) is last before Admin.
export const pageGroups: PageGroup[] = ['Data Insights', 'My Work', 'I&D Board', 'Release Details', 'Other views', 'On-Demand', 'Documentation', 'My Playground', 'Settings']
export const pageMeta = (id: Page) => pages.find((page) => page.id === id)!
// PGB-50: the names in the menu the Tool Owner gave the pages of the tool (menu-layout.json builtInPages), set by the app
// from the layout it shows; the menu, Home and the top bar use menuLabel. Empty: the page's own label.
let menuNames: Readonly<Record<string, string>> = {}
export function setMenuNames(names: Readonly<Record<string, string>>) { menuNames = names }
export const menuLabel = (id: Page) => menuNames[id] || pageMeta(id).label
// PIR-261 (as SET-28, NAV-56): the pages removed, each with the page that took its place.
export const retiredPages: Readonly<Record<string, Page>> = { pitesting: 'pireview', overview: 'teamcapacity', holidays: 'activities', leave: 'activities' }
// The page a key names — itself, the page that took a retired one's place, or null for a key that names no page.
export const pageFor = (key: string): Page | null => pages.some((page) => page.id === key) ? key as Page : retiredPages[key] ?? null

// The collapsed menu headings remembered in this browser (NAV-17, NAV-37): a heading's key is its name, except I&D Board's
// (NAV-53), whose key is new so that a state remembered while it held QMS-0025 and Backlog Health is forgotten with the
// removed sub-lists of Release Details (NAV-52); Expand all / Collapse all then see only the headings in the menu.
export const navKeyOf = (group: string) => group === 'I&D Board' ? 'group:i-d-board' : group
export const retiredNavKeys = ['release:ads', 'release:windchill', 'I&D Board', 'Testing', 'Data & governance']
export function readCollapsedNav(text: string | null): string[] {
  try { const saved = JSON.parse(text ?? '[]'); return Array.isArray(saved) ? [...new Set(saved.filter((key): key is string => typeof key === 'string' && !retiredNavKeys.includes(key)))] : [] } catch { return [] }
}
