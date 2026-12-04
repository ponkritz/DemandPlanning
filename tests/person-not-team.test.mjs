import test from 'node:test'
import assert from 'node:assert/strict'
import { teamPeople } from '../src/people.ts'
import { capacityContext } from '../src/capacity.ts'

// NAV-57 (TC-NAV-57): the Person pickers leave out the people marked Not part of the team (CAP-33).
const names = ['Ana Costa', 'Ben Okafor', 'Chen Wei', 'Fatima Zahra', 'Omar Haddad']
const settings = capacityContext({ resourceProfiles: {
  'Fatima Zahra': { removed: true, region: 'India' },
  'Ben Okafor': { leftOn: '2026-01-31' },
  'Chen Wei': { region: 'India' },
} })

test('TC-NAV-57: a person marked Not part of the team is left out of the Person list; Left, Active and people without a profile stay (NAV-57)', () => {
  assert.deepEqual(teamPeople(names, settings), ['Ana Costa', 'Ben Okafor', 'Chen Wei', 'Omar Haddad'])
  assert.deepEqual(teamPeople(names, capacityContext({})), names, 'no profiles: everyone')
  assert.deepEqual(teamPeople([], settings), [])
})

test('TC-NAV-57: the profile is found by the rule of capacity — another spelling of the same name counts (NAV-57)', () => {
  const spelled = capacityContext({ resourceProfiles: { 'Zahra, Fatima': { removed: true } } })
  assert.deepEqual(teamPeople(['Zahra , Fatima', 'Ana Costa'], spelled), ['Ana Costa'])
})

test('TC-NAV-57: the viewer themselves stays listed even when marked Not part of the team (NAV-57)', () => {
  assert.deepEqual(teamPeople(names, settings, ['Fatima Zahra']), ['Ana Costa', 'Ben Okafor', 'Chen Wei', 'Fatima Zahra', 'Omar Haddad'])
  assert.deepEqual(teamPeople(names, settings, [undefined]), ['Ana Costa', 'Ben Okafor', 'Chen Wei', 'Omar Haddad'])
})
