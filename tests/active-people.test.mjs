import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { activeOnly, isActivePerson } from '../src/activePeople.ts'

// NAV-116: the lists people are picked from. Synthetic people only.
const settings = { profiles: { 'Ben Okafor': { leftOn: '2026-12-31' }, 'Chen Wei': { leftOn: '2027-01-31' }, 'Fatima Zahra': { removed: true }, 'Ana Costa': { region: 'India' } }, azureEmails: { 'Ben Okafor': 'ben@example.com', 'Ana Costa': 'ana@example.com' } }
const active = (name, email) => isActivePerson(name, email, '2027-01-01', settings)

test('NAV-116: people who left or are not part of the team are not active; a later Left date and no settings are (TC-NAV-79)', () => {
  assert.deepEqual(['Ana Costa', 'Ben Okafor', 'Chen Wei', 'Fatima Zahra', 'Omar Haddad'].filter((name) => active(name)), ['Ana Costa', 'Chen Wei', 'Omar Haddad'])
  assert.equal(active('Ben Okafor (ben@example.com)'), false)
  assert.equal(active('Fatima Zahra (3)'), false)
  assert.equal(active('ben@example.com'), false, 'by the work email alone')
  assert.equal(active('B. Okafor', 'BEN@example.com'), false)
  assert.equal(isActivePerson('cy@example.com', '', '2027-01-01', { profiles: { 'Cy Gone': { email: 'cy@example.com', leftOn: '2026-11-30' } } }), false, 'by the work email saved with the person')
  assert.equal(active('new@example.com'), true)
  assert.deepEqual(activeOnly([{ name: 'Ana Costa' }, { name: 'Omar Haddad' }]).length, 2)
})

test('NAV-116: every list of people uses the rule (TC-NAV-80)', () => {
  const source = (file) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8')
  for (const file of ['components/PersonPicker.tsx', 'components/MultiSelect.tsx', 'components/PeoplePanel.tsx', 'components/OwnOtherViews.tsx']) assert.match(source(file), /isActivePerson\(/, file)
  for (const file of ['components/ViewAsDialog.tsx', 'components/ProductOwnersPanel.tsx', 'components/AccessPanel.tsx', 'components/BulkPick.tsx']) assert.match(source(file), /activeOnly\(/, file)
  for (const file of ['pages/PiReviewSummary.tsx', 'pages/PiReviewPage.tsx', 'components/QueryView.tsx', 'components/AzureWorkItemTree.tsx', 'components/WindchillReminderPanel.tsx', 'components/BroadcastsPanel.tsx', 'components/PageDialogs.tsx', 'useTeamFilters.tsx']) assert.match(source(file), /<MultiSelect [^\n]*?(label=\{label\}|label="[^"]+") people /, file)
  assert.match(source('App.tsx'), /setPeopleSettings\(capacityContext\(store\.state\)\)/)
})
