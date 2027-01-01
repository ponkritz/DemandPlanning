import type { Role } from './access.ts'
import type { Page } from './pages/registry.ts'
import { maxCards, roleOrder, type RoleHome } from './roleHome.ts'

// NAV-106…NAV-111: the cards of Home — one large, two medium, four small. The large one is the most important page of
// the person's roles, whatever menu group it is in; the others are the pages the person pinned, then the rest of the roles'
// lists. An Admin may set the list of a role (roleHome.ts). Every other page stays in the quiet groups under them.
// Per role, most important first. The first page is the role's lead card.
export const rolePages: Record<Role, Page[]> = {
  'People Manager': ['teamcapacity', 'pulse', 'pireview', 'people', 'activities', 'mywork', 'risks'],
  'Product Owner': ['pireview', 'board', 'health', 'pulse', 'teamcapacity', 'risks', 'improvements'],
  'Scrum Master': ['health', 'board', 'bulk', 'teamcapacity', 'mywork', 'pireview', 'pulse'],
  'Tool Owner': ['teamcapacity', 'admin', 'pulse', 'health', 'activities', 'pireview', 'board'],
  Admin: ['teamcapacity', 'admin', 'pulse', 'health', 'activities', 'pireview', 'board'],
  'Team Member': ['activities', 'mywork', 'bulk', 'mypireview', 'mydash', 'board', 'risks'],
}
const fillPages: Page[] = ['risks', 'improvements', 'initiatives', 'docs']
// NAV-111: the pages of the PI review; from a role's list they get a card only while a PI review is near.
export const reviewPages: readonly string[] = ['pireview', 'mypireview']

export interface CardChoice { roles: readonly Role[]; setup?: RoleHome; pins?: readonly string[]; near?: boolean; own?: readonly string[]; can: (key: string) => boolean }
/** The pages of the cards, the large one first, then the two medium ones; only pages the person may open, each once, at most
 * seven. Too few (or no role): filled from the Team Member's list, then the records and Documentation. */
export function cardPages({ roles, setup = {}, pins = [], near = false, own = [], can }: CardChoice): string[] {
  const ok = (key: string) => can(key) && (near || !reviewPages.includes(key))
  // NAV-112: the person's own choice stands alone, unless nothing of it can be shown.
  const chosen = own.filter(ok)
  if (chosen.length) return [...new Set(chosen)].slice(0, maxCards)
  const lists = roleOrder.filter((role) => roles.includes(role)).map((role) => (setup[role]?.cards.length ? setup[role].cards : rolePages[role]).filter(ok))
  const wanted = [...new Set([...lists.flatMap((list) => list.slice(0, 1)), ...lists.flat(), ...[...rolePages['Team Member'], ...fillPages].filter(ok)])]
  const large = wanted.slice(0, 1)
  // A review that is near takes the first medium card, unless it is the large one already.
  const review = near && !reviewPages.includes(large[0]) ? wanted.filter((key) => reviewPages.includes(key)).slice(0, 1) : []
  return [...new Set([...large, ...review, ...pins.filter(can), ...wanted])].slice(0, maxCards)
}

// The words and the icon (24 × 24 line drawing) of a card. lead: its title as the large first card.
export interface CardText { lead: string; detail: string; icon: string }
export const cardTexts: Partial<Record<Page, CardText>> = {
  activities: { lead: 'Book my time', detail: 'This month’s Tasks, planned and actual hours.', icon: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18M12 7v5l3 2' },
  mywork: { lead: 'Work on my tasks', detail: 'Your open items; close them here.', icon: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01' },
  bulk: { lead: 'Check my Sprint', detail: 'Move stories out of past Sprints and check states.', icon: 'M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5' },
  mypireview: { lead: 'Write my PI review', detail: 'Your Features of the PI and their reviews.', icon: 'M4 5h16v11H8l-4 4zM8 9h8M8 12h5' },
  mydash: { lead: 'See my month', detail: 'Your hours, open work and releases in one view.', icon: 'M4 13a8 8 0 0 1 16 0M12 13l4-4M4 17h16' },
  teamcapacity: { lead: 'Check team capacity', detail: 'Available, planned and actual hours of the team.', icon: 'M4 20h16M7 20v-7M12 20V5M17 20v-10' },
  pulse: { lead: 'See the releases', detail: 'Last month’s and this month’s releases.', icon: 'M3 12h4l3-7l4 14l3-7h4' },
  pireview: { lead: 'Review the PI', detail: 'The Features of a PI and their reviews.', icon: 'M4 6h16v14H4zM4 10h16M9 3v4M15 3v4' },
  people: { lead: 'See the team', detail: 'Region, role, reporting line and dates.', icon: 'M9 11a3.5 3.5 0 1 0 0-7a3.5 3.5 0 0 0 0 7M3 20c0-4 3-6 6-6s6 2 6 6M16 5a3 3 0 0 1 0 6M18 14c2 .7 3 2.600 3 6' },
  board: { lead: 'Plan the backlog', detail: 'Epics, Features, User Stories and Tasks.', icon: 'M4 6h16M8 12h12M12 18h8' },
  health: { lead: 'Check the backlog', detail: 'Old Sprints, missing DoD and unassigned work.', icon: 'M12 3l8 3v6c0 5-3.500 8-8 9c-4.500-1-8-4-8-9V6zM9 12l2 2l4-4' },
  risks: { lead: 'Follow the risks', detail: 'Every risk recorded, with who recorded it.', icon: 'M6 21V4h11l-2 4l2 4H6' },
  improvements: { lead: 'Improve how we work', detail: 'Every improvement recorded, with who recorded it.', icon: 'M4 17l6-6l4 4l6-8M15 7h5v5' },
  initiatives: { lead: 'Follow the AI initiatives', detail: 'Every AI initiative: its tool, status and benefit.', icon: 'M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z' },
  docs: { lead: 'Read the documents', detail: 'User guide, requirements and test plan.', icon: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7' },
  admin: { lead: 'Set up the app', detail: 'Streams, people, capacity, pages and history.', icon: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 4.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 0 0 0-5M8 14.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 0 0 0-5' },
}
// symbol: the menu's sign of a page without a drawing (an added page, a Release Details entry).
export interface HomeCard { key: string; name: string; text: Omit<CardText, 'icon'> & { icon?: string }; symbol?: string; open: () => void }
// What a card shows from the loaded data; nothing while the data is not loaded (never a false zero).
export interface HomeFigure { chip?: string; warn?: boolean; line?: string; done?: number; of?: number }
export type HomeFigures = Partial<Record<Page, HomeFigure>>
