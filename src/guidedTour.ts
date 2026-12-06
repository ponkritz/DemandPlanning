// The guided tour (TOUR-01…TOUR-09): its steps — the Quick start's (DOC-16) — the rule for when it starts by itself, and
// the one value it stores, the "tour seen" flag of this browser or desktop install.
import type { Page } from './pages/registry'

export const tourKey = 'demand-planning-tour-v1'

export interface TourStep {
  id: string
  title: string
  text: string
  // The page the step opens (TOUR-04); none: it stays on the page shown.
  page?: Page
  // The element the step highlights (TOUR-10: the exact button or field where there is one); when it is not shown the
  // text is centred (TOUR-07).
  target: string
  // Of the elements matching target, the first whose accessible name or text starts with this (TOUR-10).
  label?: string
  // The menu step: at phone width it opens the menu behind ☰ (TOUR-07).
  menu?: boolean
}

// TOUR-04, TOUR-10: the Quick start's steps (DOC-16), each pointing at the exact button or field it names. The tour only
// points: nothing is clicked or saved (TOUR-08).
export const tourSteps: TourStep[] = [
  { id: 'home', page: 'home', target: '.home', title: 'Home', text: 'Home has one tile per area. Click a tile, or one of its small buttons to go straight to a page. The search box filters tiles and pages as you type.' },
  { id: 'menu', target: '.sidebar nav', menu: true, title: 'The menu', text: 'The menu on the left groups the pages: Data Insights, My Work, Release Details, On-Demand, Data & governance and Admin. You see only what your roles may open.' },
  { id: 'refresh', target: '.topbar .icon-refresh', title: '↻ Refresh', text: 'Click ↻ Refresh to fetch your data from Azure DevOps again. The data status next to it says how fresh the data is.' },
  { id: 'setup', target: '.topbar .setup-button', title: 'Setup · n/4', text: 'Until everything is set up, Setup · n/4 opens Get started: Connect Git storage, Save PAT, Your work email, then Fetch now.' },
  { id: 'jobs', target: '.jobs-indicator', title: 'Background jobs', text: 'Saves run in the background, so you can keep working. Once one has started, the top bar shows ⟳ n running, then the result; click it for the details of each job.' },
  { id: 'profile', target: '.topbar .profile-button', title: 'Your initial: profile and My settings', text: 'Click your initial at the top right. My settings holds Your work email and, under Servers and PATs, your Azure DevOps PAT (one per server) and Git storage. Take the tour is in this menu too.' },
  { id: 'reason', page: 'activities', target: '.write-blocked', title: 'A greyed-out button says why', text: 'A greyed-out button always comes with a short line that says why: your role, Git storage not connected, the sample loaded, or someone else editing the row.' },
  { id: 'month', page: 'activities', target: '.topbar .month-picker', title: 'The month', text: 'The month in the top bar is the month the page shows. On Time Writing, check it before you enter hours; pick another month to see or change that one.' },
  { id: 'add', page: 'activities', target: 'main .act-add-open', title: '＋ Add a new activity', text: 'On My Work → Time Writing, click ＋ Add a new activity to add a row for the month at the top: choose the Epic and the activity.' },
  { id: 'hours', page: 'activities', target: 'main .act-card table', title: 'Planned (h) and Actual (h)', text: 'Type your hours in the Planned (h) and Actual (h) columns of each row. The last-day card says until when the month can be changed.' },
  { id: 'save', page: 'activities', target: 'main .act-save-top', title: 'Save', text: 'Click Save n activities to write your hours. Until you change something it reads Nothing to save; the save runs as a background job.' },
  { id: 'filter', page: 'mywork', target: 'main .chip', label: 'All', title: 'Filter by type', text: 'On My Work → My Tasks [Board], these buttons show one type at a time — Feature, User Story, Bug, Task — with how many you have open.' },
  { id: 'edit', page: 'mywork', target: 'main .text-button', label: 'Edit', title: 'Edit', text: 'Click Edit on a row to change the item in place: title, state, dates and the other fields.' },
  { id: 'close', page: 'mywork', target: 'main button', label: 'Close ', title: 'Close <type>', text: 'Click Close Feature, Close User Story or Close Task to set the item to Closed when the work is done. A New item offers Set … to Active first.' },
  { id: 'mydash', page: 'mydash', target: 'main button.primary', label: '＋ Add block', title: 'My dashboard', text: 'Data Insights → My dashboard shows your hours against your capacity, your open work and your releases. ＋ Add block… adds a block of your own; Customize moves and resizes them. That is the tour: Take the tour in your profile shows it again.' },
]

// TOUR-10: the step's element — the first shown element matching target whose accessible name or text starts with label.
export function findTourTarget(step: Pick<TourStep, 'target' | 'label'>, root: ParentNode = document): HTMLElement | null {
  for (const element of root.querySelectorAll<HTMLElement>(step.target)) {
    if (element.getClientRects().length === 0) continue
    if (!step.label) return element
    const name = (element.getAttribute('aria-label') ?? element.textContent ?? '').trim()
    if (name.startsWith(step.label)) return element
  }
  return null
}

// TOUR-08: read strictly — only "seen" counts as seen.
export const tourSeen = (value: string | null | undefined) => value === 'seen'

// TOUR-01: by itself only on the very first open — the flag not set, Get started not dismissed and no required setup
// step done.
export function tourStartsByItself({ flag, guide, requiredDone }: { flag: string | null; guide: string | null; requiredDone: number }) {
  return !tourSeen(flag) && guide !== 'dismissed' && requiredDone === 0
}

export function readTourFlag(storage: Pick<Storage, 'getItem'> = localStorage): string | null {
  try { return storage.getItem(tourKey) } catch { return null }
}

export function markTourSeen(storage: Pick<Storage, 'setItem'> = localStorage) {
  try { storage.setItem(tourKey, 'seen') } catch { /* this visit only (LIM-408) */ }
}
