import { utcToday } from './businessTime.ts'
import { profileOf, type CapacitySettings } from './capacity.ts'
import { personStatus } from './people.ts'

// NAV-116: every list a person is picked from offers active people only. Left (a Left on date that has passed) and Not
// part of the team, both set in Admin → People & access, are left out; someone without settings there counts as active.
// A value already chosen stays. The app sets the people's settings at every draw, as it does the month locks.
type PeopleSettings = Pick<CapacitySettings, 'profiles' | 'azureEmails'>
let current: PeopleSettings = {}
export const setPeopleSettings = (next: PeopleSettings) => { current = next }

// name: the display name, also as "Name (email)" or "Name (me)" in a list; an email on its own is found by the work emails.
export function isActivePerson(name: string, email = '', today = utcToday(), settings = current): boolean {
  const active = (who: string) => { const status = personStatus(profileOf(who, settings), true, today); return status === 'active' }
  const note = /^(.*\S)\s+\(([^()]*)\)$/.exec(name), mail = (email || (note?.[2].includes('@') ? note[2] : name.includes('@') ? name : '')).trim().toLowerCase()
  if (!active(name) || note && !active(note[1])) return false
  const known: [string, string | undefined][] = [...Object.entries(settings.azureEmails ?? {}), ...Object.entries(settings.profiles ?? {}).map(([who, profile]): [string, string | undefined] => [who, profile.email])]
  return !mail || !known.some(([who, address]) => address?.trim().toLowerCase() === mail && !active(who))
}
export const activeOnly = <T extends { name: string; email?: string }>(people: readonly T[], keep: (person: T) => boolean = () => false) => people.filter((person) => keep(person) || isActivePerson(person.name, person.email))
