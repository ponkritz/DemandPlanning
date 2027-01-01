import { roles as allRoles, type Role } from './access.ts'

// NAV-109, NAV-110: what an Admin sets per access role for everyone — the pages of the Home cards and the pages pinned in the
// menu. Kept as one entry of the shared default views (personal-views-defaults.json, MYD-09), so an older version of the
// app keeps it unchanged. Keys: a page id, ondemand:<page>, or a Release Details entry (MYD-36).
export const roleHomeKey = 'role-home'
// NAV-112: a person's own cards, an entry of their own views.
export const ownCardsKey = 'home-cards'
export const parseOwnCards = (raw: unknown) => keys(raw, maxCards)
export const maxCards = 7, maxRolePins = 20
export interface RoleHomeEntry { cards: string[]; pinned: string[] }
export type RoleHome = Partial<Record<Role, RoleHomeEntry>>
// The order in which the roles of a person with several roles lead.
export const roleOrder: Role[] = ['People Manager', 'Product Owner', 'Scrum Master', 'Tool Owner', 'Admin', 'Team Member']

const keys = (value: unknown, max: number) => Array.isArray(value) ? [...new Set(value.filter((entry): entry is string => typeof entry === 'string' && /^[\w:.-]{1,80}$/.test(entry)))].slice(0, max) : []
export function parseRoleHome(raw: unknown): RoleHome {
  const out: RoleHome = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  for (const role of allRoles) {
    const entry = (raw as Record<string, { cards?: unknown; pinned?: unknown } | null>)[role]
    if (!entry || typeof entry !== 'object') continue
    const cards = keys(entry.cards, maxCards), pinned = keys(entry.pinned, maxRolePins)
    if (cards.length || pinned.length) out[role] = { cards, pinned }
  }
  return out
}
/** The setup with one role's lists set; a role with two empty lists is as built in, so it is left out. */
export function withRoleHome(setup: RoleHome, role: Role, entry: RoleHomeEntry): RoleHome {
  return parseRoleHome({ ...setup, [role]: entry })
}
/** NAV-110: the pins of a person who has not changed their own menu — those of each role held, each page once. */
export const rolePins = (setup: RoleHome, roles: readonly Role[]) => [...new Set(roleOrder.filter((role) => roles.includes(role)).flatMap((role) => setup[role]?.pinned ?? []))]
