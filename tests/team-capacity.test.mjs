import assert from 'node:assert/strict'
import test from 'node:test'
import { mapAzureWorkItem, savedBacklogItems } from '../src/azureRead.ts'
import { validateBackup } from '../src/browserState.ts'
import { defaultCapacitySettings } from '../src/capacity.ts'
import { actualsBehind, actualsWindow, capacitySums, taskSums, teamCapacity, teamCapacityActualStatuses, teamCapacityPeriod, teamCapacityPlanStatuses } from '../src/teamCapacity.ts'
import { defaultProfile } from '../src/calculationProfiles.ts'
import { showsMonthOpen } from '../src/teamCapacityColumnSpecs.ts'
import { actualsNotUpdatedBelowOf, normalizeCapacitySettings, planningNotCompletedBelowOf } from '../src/capacity.ts'
import { applyCapacityPart, capacityPartProblem } from '../src/settingSaves.ts'
import { groupTree } from '../src/tableGroups.ts'
import { bandOf } from '../src/dashboard.ts'

const item = (id, workItemType, title, fields = {}) => ({
  id, key: `org/project/${id}`, workItemType, title, state: 'Active', tags: '', assignedTo: '',
  areaPath: '', iterationPath: '', organization: 'org', project: 'project', syncedAt: '', url: '', ...fields,
})
const task = (id, parentId, assignedTo, originalEstimate, completedWork, fields) => item(id, 'Task', 'October 2026 | Time Writing', {
  parentId, assignedTo, originalEstimate, completedWork, ...fields,
})
const items = [
  item(1, 'Epic', 'First stream'), item(2, 'Epic', 'Second stream'), item(90, 'Epic', 'Holidays and Training'),
  item(11, 'Feature', 'First release', { parentId: 1, assignedTo: 'Ana' }), item(12, 'Feature', 'Second release', { parentId: 2 }),
  item(21, 'User Story', 'First release - Time Writing', { parentId: 11, originalEstimate: 999, completedWork: 999 }),
  item(22, 'User Story', 'Second release - Time Writing', { parentId: 12 }),
  item(91, 'Feature', 'Ana - PTO', { parentId: 90 }),
  item(92, 'Feature', 'Public Holidays - India', { parentId: 90 }),
  task(31, 21, '', 12, 10), task(32, 22, 'Ana', 8, 7), task(33, 22, 'Ben', 15, 4),
  task(34, 22, 'Ana', 30, 20, { state: 'Removed' }),
  task(35, 22, 'Ana', 31, 21, { title: 'September 2026 | Time Writing' }),
  task(93, 91, 'Ana', 9, 0), task(94, 91, 'Ana', 4), task(95, 91, 'Ana', 8, 6),
  task(96, 92, '', 8),
]
const input = {
  items, month: '2026-10', people: ['Cora', 'Dora', 'Eva'],
  settings: {
    ...defaultCapacitySettings, absenceEpicId: 90,
    teamCapacityDeductions: { travel: 2, breaks: 3, meetings: 1 },
    // CAP-74: Team Capacity follows the default calculation profile; v3 takes the standard deductions off.
    defaultProfileId: 'current-v3-deductions',
    profiles: {
      Ana: { region: 'India', role: 'QE' }, Ben: { region: 'Netherlands', role: 'QMS' },
      Cora: { region: 'India', role: 'QE', joinedOn: '2026-10-16' }, Dora: { role: 'Lead' }, Eva: { removed: true },
    },
  },
}

test('Team Capacity uses recorded zero for PTO and applies mapped holidays and shared hours by person', () => {
  const model = teamCapacity(input)
  assert.equal(model.workingDays, 22)
  assert.deepEqual(model.rows.map(({ name }) => name), ['Ana', 'Ben', 'Cora'])
  const [ana, ben, cora] = model.rows
  assert.deepEqual([ana.grossHours, ana.holidayHours, ana.ptoHours, ana.sharedHours, ana.capacityHours], [176, 8, 10, 6, 152])
  assert.deepEqual([ben.holidayHours, ben.capacityHours], [0, 170])
  assert.deepEqual([cora.employedDays, cora.holidayHours, cora.capacityHours], [11, 8, 77], 'CAP-74: half the month employed, half the 6 h deductions')
  assert.equal(model.totals.capacityHours, 399)
  assert.deepEqual(model.mappings.holidays, [{ id: 92, title: 'Public Holidays - India', scope: 'India', hours: 8, people: 2 }])
})

test('Team Capacity uses monthly Task fields and filters workload by stream without reducing capacity', () => {
  assert.deepEqual([teamCapacity(input).totals.plannedHours, teamCapacity(input).totals.actualHours], [35, 21])
  // CAP-66 (changed 3 Dec 2026): no Product owner filter — an old `owners` value is not read (nothing filtered by it).
  assert.deepEqual(teamCapacity(input, { owners: ['nobody@example.invalid'] }).totals, teamCapacity(input).totals, 'owners ignored')
  assert.equal('owners' in teamCapacity(input).options, false, 'no Product owner options')
  const model = teamCapacity(input, { regions: ['India'], roles: ['QE'], people: ['Ana'], streams: ['org/project/1'] })
  assert.equal(model.totals.people, 1)
  assert.deepEqual([model.totals.plannedHours, model.totals.actualHours, model.totals.capacityHours, model.totals.remainingHours], [12, 10, 152, 140])
  assert.deepEqual(model.rows[0].tasks.filter(task => task.kind === 'work').map(({ id, storyId, featureId, epicId, originalEstimate, completedWork }) => [id, storyId, featureId, epicId, originalEstimate, completedWork]), [[31, 21, 11, 1, 12, 10]])
  assert.deepEqual(model.options.people, ['Ana', 'Ben', 'Cora'])
})

test('Team Capacity floors net hours at zero and retains the work causing a planning gap', () => {
  const settings = { ...input.settings, teamCapacityDeductions: { travel: 160, breaks: 30, meetings: 5 } }
  const model = teamCapacity({ ...input, settings }, { people: ['Ana'] })
  assert.deepEqual([model.totals.capacityHours, model.totals.plannedHours, model.totals.actualHours, model.totals.remainingHours], [0, 20, 17, -20])
})

test('Azure DevOps mapping and saved-scope validation retain explicitly recorded zero PTO', () => {
  const config = { organization: 'org', project: 'project', team: 'team' }
  const zeroPto = mapAzureWorkItem({ id: 93, fields: {
    'System.Title': 'October 2026 | Time Writing', 'System.WorkItemType': 'Task', 'System.State': 'Active',
    'System.AssignedTo': 'Ana', 'System.Parent': 91,
    'Microsoft.VSTS.Scheduling.OriginalEstimate': 9, 'Microsoft.VSTS.Scheduling.CompletedWork': 0,
  } }, config)
  const source = items.filter((entry) => entry.id !== 93).concat(zeroPto)
  const state = validateBackup(structuredClone({ schemaVersion: 1, periods: [], audits: [], azureWorkItems: source }))
  const scope = { ...config, itemKeys: source.map((entry) => entry.key) }
  const restored = savedBacklogItems(state.azureWorkItems, scope, config)
  assert.equal(restored.find((entry) => entry.id === 93).completedWork, 0)
  assert.equal(teamCapacity({ ...input, items: restored }).rows.find((row) => row.name === 'Ana').ptoHours, 10)
})

test('CAP-65: sick, unplanned and other leave lower the available hours too, only the kinds the default profile takes off (TC-CAP-89)', () => {
  const leave = [item(97, 'Feature', 'Ana - Sick leave', { parentId: 90 }), item(98, 'Feature', 'Ana - Unplanned leave', { parentId: 90 }), item(99, 'Feature', 'Ana - Jury duty', { parentId: 90 }),
    task(971, 97, 'Ana', 40, 32), task(981, 98, 'Ana', 8), task(991, 99, 'Ana', 4, 0)]
  const before = teamCapacity(input).rows[0], row = teamCapacity({ ...input, items: [...items, ...leave] }).rows[0]
  assert.deepEqual([row.ptoHours, row.leaveHours, row.capacityHours], [10, 40, before.capacityHours - 40], 'actual 32, planned 8, a recorded 0')
  assert.deepEqual(row.tasks.filter((entry) => entry.kind === 'leave').map((entry) => entry.id), [971, 981, 991])
  assert.equal(teamCapacity({ ...input, items: [...items, ...leave] }).totals.leaveHours, 40)
  const profile = { ...defaultProfile(input.settings), id: 'pto-only', builtIn: undefined, absenceKinds: ['PTO', 'Public holiday'] }
  const only = teamCapacity({ ...input, items: [...items, ...leave], settings: { ...input.settings, calculationProfiles: [profile], defaultProfileId: 'pto-only' } }).rows[0]
  assert.deepEqual([only.ptoHours, only.leaveHours, only.capacityHours], [10, 0, before.capacityHours])
})

test('CAP-84: the actual figures of a month that still runs are marked not finished, a finished month is not (TC-CAP-90)', () => {
  const at = (now) => teamCapacity({ ...input, now: new Date(now) })
  assert.deepEqual([at('2026-10-31T23:00:00Z').monthOpen, at('2026-10-31T23:00:00Z').rows[0].monthOpen, at('2026-11-01T00:00:00Z').monthOpen], [true, true, false])
  assert.deepEqual([showsMonthOpen({ monthOpen: true, actualStatus: 'Capacity' }), showsMonthOpen({ monthOpen: true, actualStatus: 'No capacity' }), showsMonthOpen({ monthOpen: false, actualStatus: 'Capacity' })], [true, false, false])
  const period = teamCapacityPeriod({ ...input, now: new Date('2026-10-12T00:00:00Z') }, [{ month: '2026-09' }, { month: '2026-10' }])
  assert.deepEqual([period.monthOpen, period.rows[0].monthOpen], [true, true], 'a period with a running month')
})

// CAP-68 (KB-235, TC-CAP-38): new joiners whose Time tracking started (1 Dec 2026) is saved under a profile whose name
// is not exactly the Azure DevOps name — other letter case or spaces (a non-breaking space too), or found by e-mail —
// have no capacity in October and November and are counted in December, once each; two matching profiles: the default.
test('CAP-68: a joiner’s Time tracking started is found by exact name, by letter case and spaces, or by e-mail — 0 days before it, one row (TC-CAP-38)', async () => {
  const { capacityModel, profileKeyOf } = await import('../src/capacity.ts')
  const joiners = ['Nia Joiner', 'Omar New', 'Pat Lee', 'Quinn Ray']
  const monthTasks = joiners.flatMap((name, at) => ['October', 'November', 'December'].map((month, m) => task(500 + at * 10 + m, 21, name, 8, 4, { title: `${month} 2026 | Time Writing` })))
  const settings = {
    ...defaultCapacitySettings, absenceEpicId: 90, defaultJoinedOn: '2026-05-01',
    azureEmails: { 'Pat Lee': 'pat.lee@example.com', 'Quinn Ray': 'quinn@example.com' },
    profiles: {
      'Nia Joiner': { joinedOn: '2026-12-01', listed: 'added', region: 'India' },
      ' omar  NEW ': { joinedOn: '2026-12-01', listed: 'added', region: 'US' },
      'Pat (contractor)': { email: 'PAT.LEE@example.com', joinedOn: '2026-12-01', listed: 'added' },
      'quinn ray': { joinedOn: '2026-12-01', listed: 'added' }, 'Quinn  Ray': { joinedOn: '2026-12-01', listed: 'added' },
    },
  }
  assert.deepEqual(joiners.map((name) => profileKeyOf(name, settings)), ['Nia Joiner', ' omar  NEW ', 'Pat (contractor)', undefined], 'exact, case and spaces, e-mail; two matches: none')
  const base = [...items.filter((entry) => entry.workItemType !== 'Task'), ...monthTasks]
  const counted = (month) => Object.fromEntries(capacityModel(base, month, settings).people.filter((person) => joiners.includes(person.name)).map((person) => [person.name, person.employedDays]))
  // Quinn Ray: two profiles match, so neither is used — the default Time tracking started (May) applies.
  assert.deepEqual(counted('2026-10'), { 'Quinn Ray': 22 })
  assert.deepEqual(counted('2026-11'), { 'Quinn Ray': 21 })
  assert.deepEqual(counted('2026-12'), { 'Nia Joiner': 23, 'Omar New': 23, 'Pat Lee': 23, 'Quinn Ray': 23 })
  // Team Capacity: no row for the joiners before December, and one row each (not a second one under the profile's name).
  const rows = (month) => teamCapacity({ items: base, month, settings }).rows.map((row) => row.name)
  for (const month of ['2026-10', '2026-11']) assert.deepEqual(rows(month).filter((name) => !['Ana', 'Ben'].includes(name)), ['Quinn Ray'], month)
  const december = teamCapacity({ items: base, month: '2026-12', settings }).rows
  assert.deepEqual(december.map((row) => row.name).filter((name) => !['Ana', 'Ben'].includes(name)), ['Nia Joiner', 'Omar New', 'Pat Lee', 'Quinn  Ray', 'quinn ray', 'Quinn Ray'], 'the two ambiguous profiles stay listed as before, not merged')
  assert.deepEqual([december.find((row) => row.name === 'Omar New').region, december.find((row) => row.name === 'Omar New').employedDays], ['US', 23], 'the profile found by case and spaces gives the region too')
})

// CAP-68 (KB-237, TC-CAP-40): Azure DevOps gives a joiner as "Surname , First" (a space before the comma) while the
// Time tracking started is saved as "Surname, First": the same person — counted from 1 Dec, not the default.
test('CAP-68: spaces around a comma do not hide a joiner’s Time tracking started (TC-CAP-40)', async () => {
  const { capacityModel, profileKeyOf, personKey } = await import('../src/capacity.ts')
  assert.equal(personKey('Example , Joy'), personKey('Example, Joy'))
  assert.equal(personKey('Example,Joy'), personKey('example,  joy'))
  assert.equal(personKey('Example ; Joy'), personKey('Example; Joy'))
  assert.notEqual(personKey('Example, Joy'), personKey('Joy Example'), 'no reordering, no fuzzy match')
  const azureName = 'Example , Joy'
  const monthTasks = ['October', 'November', 'December'].map((month, m) => task(700 + m, 21, azureName, 8, 4, { title: `${month} 2026 | Time Writing` }))
  const base = [...items.filter((entry) => entry.workItemType !== 'Task'), ...monthTasks]
  const settings = { ...defaultCapacitySettings, absenceEpicId: 90, defaultJoinedOn: '2026-05-01', profiles: { 'Example, Joy': { joinedOn: '2026-12-01', region: 'India' } } }
  assert.equal(profileKeyOf(azureName, settings), 'Example, Joy')
  const days = (month) => capacityModel(base, month, settings).people.find((person) => person.name === azureName)?.employedDays
  assert.deepEqual(['2026-10', '2026-11', '2026-12'].map(days), [undefined, undefined, 23])
  for (const month of ['2026-10', '2026-11']) assert.ok(!teamCapacity({ items: base, month, settings }).rows.some((row) => row.name === azureName), month)
  const row = teamCapacity({ items: base, month: '2026-12', settings }).rows.find((entry) => entry.name === azureName)
  assert.deepEqual([row.countedFrom, row.countedFromSource, row.profileName], ['2026-12-01', 'own', 'Example, Joy'])
  assert.deepEqual(teamCapacity({ items: base, month: '2026-12', settings }).unmatchedProfiles, [], 'the saved name is found, so no warning')
})

// CAP-68 (KB-237, TC-CAP-40): the team list gives "Example, Jay" and the Assigned To of the hours another spelling, both
// with the same work e-mail from Azure DevOps: the profile saved under the team's name is found by that e-mail.
test('CAP-68: a profile is found through the work e-mail Azure DevOps gives another spelling of the name (TC-CAP-40)', async () => {
  const { profileKeyOf, setAzureEmails, capacityContext, azureEmailsVersion } = await import('../src/capacity.ts')
  const profiles = { 'Example, Jay': { joinedOn: '2026-12-01' }, 'Twin, One': { joinedOn: '2026-12-01' }, 'Twin, Two': { joinedOn: '2026-12-01' } }
  const azureEmails = { 'Example, Jay': 'jay@example.com', 'Jay X. Example': 'JAY@example.com'.toLowerCase(), 'Twin, One': 'twin@example.com', 'Twin, Two': 'twin@example.com', 'T. Twin': 'twin@example.com' }
  assert.equal(profileKeyOf('Jay X. Example', { profiles, azureEmails }), 'Example, Jay')
  assert.equal(profileKeyOf('T. Twin', { profiles, azureEmails }), undefined, 'two profiles with that e-mail: none')
  assert.equal(profileKeyOf('Nobody', { profiles, azureEmails }), undefined)
  // The team's members feed the e-mails; the Assigned To of the work wins for a name in both; the version changes.
  const before = azureEmailsVersion()
  setAzureEmails([{ assignedTo: 'Jay X. Example', assignedToEmail: 'Jay@Example.com' }], [{ name: 'Example, Jay', email: 'jay@example.com' }, { name: 'Jay X. Example', email: 'other@example.com' }])
  const settings = capacityContext({ resourceProfiles: profiles })
  assert.deepEqual([settings.azureEmails['Example, Jay'], settings.azureEmails['Jay X. Example']], ['jay@example.com', 'jay@example.com'])
  assert.ok(azureEmailsVersion() > before)
  assert.equal(profileKeyOf('Jay X. Example', settings), 'Example, Jay')
  setAzureEmails([])
})

// CAP-68 (KB-238, TC-CAP-41): the product owner's case — the team list gives "Example , Joy" (listed, region, no date)
// and People hold Time tracking started 4 Dec 2026 under "Example, Joy". The exact profile has no dates, so the other
// spelling's dates count: no row in October or November, one row in December counted from 4 Dec (saved as "Example, Joy").
test('CAP-68: a profile without dates takes them from the other spelling of the same person (TC-CAP-41)', async () => {
  const { capacityModel, datesKeyOf, profileOf } = await import('../src/capacity.ts')
  const settings = {
    ...defaultCapacitySettings, absenceEpicId: 90, defaultJoinedOn: '2026-05-01',
    profiles: {
      'Example , Joy': { listed: 'team', region: 'India', role: 'QE' }, 'Example, Joy': { listed: 'team', region: 'India', joinedOn: '2026-12-04' },
      'Twin , Ann': { listed: 'team' }, 'Twin, Ann': { joinedOn: '2026-12-04' }, 'twin,ann': { joinedOn: '2026-11-02' },
    },
  }
  assert.equal(datesKeyOf('Example , Joy', settings), 'Example, Joy')
  assert.deepEqual(profileOf('Example , Joy', settings), { listed: 'team', region: 'India', role: 'QE', joinedOn: '2026-12-04' }, 'its own fields kept, the dates taken')
  assert.equal(datesKeyOf('Twin , Ann', settings), 'Twin , Ann', 'two other spellings with dates: none (never a guess)')
  const rows = (month, items = [...items0]) => teamCapacity({ items, month, settings }).rows.map((row) => row.name).filter((name) => name.startsWith('Example'))
  const items0 = items.filter((entry) => entry.workItemType !== 'Task')
  assert.deepEqual([rows('2026-10'), rows('2026-11'), rows('2026-12')], [[], [], ['Example , Joy']], 'one row, from December')
  const december = teamCapacity({ items: items0, month: '2026-12', settings })
  const row = december.rows.find((entry) => entry.name === 'Example , Joy')
  assert.deepEqual([row.countedFrom, row.countedFromSource, row.profileName, row.employedDays], ['2026-12-04', 'own', 'Example, Joy', 20])
  assert.ok(!december.unmatchedProfiles.some((entry) => entry.name === 'Example, Joy'), 'the dates are used, so no warning for them')
  // Hours booked under the team's spelling before the start are not counted.
  const october = [...items0, task(800, 21, 'Example , Joy', 8, 4, { title: 'October 2026 | Time Writing' })]
  assert.equal(capacityModel(october, '2026-10', settings).people.some((person) => person.name === 'Example , Joy'), false)
})

// CAP-69, CAP-70 (KB-236, TC-CAP-39): a joiner's Time tracking started saved as "Example, Joy" while Azure DevOps has
// "Joy Example" matches no CAP-68 rule: Team Capacity shows where each person is counted from (own, default, saved as),
// lists the dates that no Azure DevOps name finds, and Same person as… moves the profile, after which the joiner has no
// row in October and November and is counted in December. No fuzzy matching: without the link nothing changes.
test('CAP-69, CAP-70: Counted from, the dates no Azure DevOps name finds and Same person as… (TC-CAP-39)', async () => {
  const { linkProfile } = await import('../src/people.ts')
  const { profileKeyOf } = await import('../src/capacity.ts')
  const joy = 'Joy Example', saved = 'Example, Joy'
  const monthTasks = ['October', 'November', 'December'].flatMap((month, m) => [
    task(600 + m, 21, joy, 8, 4, { title: `${month} 2026 | Time Writing` }), task(610 + m, 21, 'Omar New', 8, 4, { title: `${month} 2026 | Time Writing` })])
  const base = [...items.filter((entry) => entry.workItemType !== 'Task'), ...monthTasks]
  const settings = {
    ...defaultCapacitySettings, absenceEpicId: 90, defaultJoinedOn: '2026-05-01',
    profiles: { [saved]: { joinedOn: '2026-12-01', region: 'India' }, ' omar  NEW ': { joinedOn: '2026-10-16' }, 'Left Long Ago': { leftOn: '2025-01-31' }, 'Gone Person': { joinedOn: '2026-01-01', removed: true } },
  }
  const october = teamCapacity({ items: base, month: '2026-10', settings })
  const row = (model, name) => model.rows.find((entry) => entry.name === name)
  assert.equal(profileKeyOf(joy, settings), undefined, 'CAP-68 does not guess "Example, Joy" for "Joy Example"')
  assert.deepEqual([row(october, joy).employedDays, row(october, joy).countedFrom, row(october, joy).countedFromSource, row(october, joy).profileName], [22, '2026-05-01', 'default', undefined])
  assert.deepEqual([row(october, 'Omar New').countedFrom, row(october, 'Omar New').countedFromSource, row(october, 'Omar New').profileName], ['2026-10-16', 'own', ' omar  NEW '])
  assert.deepEqual(october.unmatchedProfiles, [{ name: saved, joinedOn: '2026-12-01', leftOn: undefined }, { name: 'Left Long Ago', joinedOn: undefined, leftOn: '2025-01-31' }], 'removed profiles and profiles found by CAP-68 are not listed')
  assert.deepEqual(october.linkTargets, [joy], 'only Azure DevOps names counted from the default can be linked to')
  assert.deepEqual(teamCapacity({ items: base, month: '2026-10', settings: { ...settings, defaultJoinedOn: '' } }).rows.find((entry) => entry.name === joy).countedFromSource, 'none')

  // Same person as…: the profile moves to the Azure DevOps name with all its fields.
  const moved = linkProfile(settings.profiles, saved, joy)
  assert.equal(moved.merged, false)
  assert.deepEqual(moved.profiles[joy], { joinedOn: '2026-12-01', region: 'India' })
  assert.equal(moved.profiles[saved], undefined)
  assert.match(moved.detail, /Example, Joy.*Time tracking started 2026-12-01.*moved to the Azure DevOps name Joy Example/)
  const after = { ...settings, profiles: moved.profiles }
  for (const month of ['2026-10', '2026-11']) assert.equal(row(teamCapacity({ items: base, month, settings: after }), joy), undefined, month)
  const december = teamCapacity({ items: base, month: '2026-12', settings: after })
  assert.deepEqual([row(december, joy).employedDays, row(december, joy).countedFromSource, row(december, joy).region, row(december, joy).plannedHours], [23, 'own', 'India', 8])
  assert.deepEqual(december.unmatchedProfiles.map((entry) => entry.name), ['Left Long Ago'])

  // A target with fields of its own keeps them and takes the dates; a profile CAP-68 found for it is folded in; Reports
  // to naming the old name follows.
  const merged = linkProfile({ [saved]: { joinedOn: '2026-12-01', region: 'India', role: 'QE' }, 'joy example': { region: 'US', leftOn: '2027-06-30' }, Boss: { reportsTo: saved } }, saved, joy, 'joy example')
  assert.equal(merged.merged, true)
  assert.deepEqual(merged.kept, ['region'])
  assert.deepEqual(merged.profiles[joy], { region: 'US', role: 'QE', joinedOn: '2026-12-01', leftOn: '2027-06-30' })
  assert.deepEqual(Object.keys(merged.profiles).sort(), ['Boss', joy])
  assert.equal(merged.profiles.Boss.reportsTo, joy)
  assert.match(merged.detail, /kept Joy Example's region; folded in the profile "joy example"/)
  assert.throws(() => linkProfile(settings.profiles, 'Nobody', joy), /No profile is saved for Nobody/)
  assert.throws(() => linkProfile(settings.profiles, saved, saved), /Choose another name/)
})

// CAP-71, CAP-72 (TC-CAP-42): everyone in the team is listed — the Time Writing team's members beside the people with
// month Tasks — with the same exclusions (Not part of the team, a role not counted, not employed in the month); a person
// with available hours and their own planned work below 50 % of them (none included, CAP-85) is "Planning not completed",
// whatever the Stream filter.
test('CAP-71, CAP-72, CAP-85: every team member listed, Planning not completed for available hours without (enough) planned work (TC-CAP-42)', () => {
  const team = ['Tea Member', 'Ana', 'Pia Plan', 'Lea Leave', 'Eva', 'Dora', 'Jon Joiner', 'Lou Leaver', 'Example , Joy', 'Jay Example']
  const extra = [
    item(97, 'Feature', 'Lea Leave - PTO', { parentId: 90 }), item(98, 'User Story', 'Lea Leave | PTO | Time Writing', { parentId: 97 }),
    task(41, 98, 'Lea Leave', 176, undefined, { title: 'October 2026 | Lea Leave | PTO' }),
    task(42, 21, 'Pia Plan', 10, undefined), task(43, 22, 'Example, Joy', 6, 2), task(44, 22, 'Example, Jay', 4, 1),
  ]
  const settings = {
    ...input.settings, defaultJoinedOn: '2026-05-01',
    azureEmails: { 'Jay Example': 'jay@example.com', 'Example, Jay': 'jay@example.com' },
    profiles: {
      ...input.settings.profiles,
      'Jon Joiner': { joinedOn: '2026-11-02' }, 'Lou Leaver': { leftOn: '2026-09-30' },
      'Example , Joy': { listed: 'team', region: 'India' }, 'Example, Joy': { joinedOn: '2026-05-01' },
    },
  }
  const base = { ...input, items: [...items, ...extra], people: team, settings }
  const model = teamCapacity(base)
  const row = (name, at = model) => at.rows.find((entry) => entry.name === name)
  assert.deepEqual(model.rows.map(({ name }) => name), ['Ana', 'Ben', 'Example, Jay', 'Example, Joy', 'Lea Leave', 'Pia Plan', 'Tea Member'],
    'removed (Eva), role not counted (Dora), a joiner before the start and a leaver after Left on not listed; another spelling one row')
  const tea = row('Tea Member')
  assert.deepEqual([tea.employedDays, tea.grossHours, tea.holidayHours, tea.ptoHours, tea.sharedHours, tea.capacityHours, tea.plannedHours, tea.tasks.length],
    [22, 176, 0, 0, 6, 170, 0, 0], 'no profile, no Tasks: the full month after the standard deductions')
  assert.deepEqual([tea.countedFrom, tea.countedFromSource], ['2026-05-01', 'default'])
  assert.deepEqual([tea.planStatus, tea.planningNotCompleted], ['Planning not completed', true], 'no planned work: in the one bucket (CAP-85)')
  assert.deepEqual([row('Pia Plan').planStatus, row('Pia Plan').planningNotCompleted, row('Pia Plan').actualHours], ['Planning not completed', true, 0], 'planned, but below 50 % of the available hours: the same bucket (CAP-85)')
  for (const name of ['Ana', 'Ben']) assert.equal(row(name).planningNotCompleted, row(name).ownPlannedHours < row(name).capacityHours * 0.5, `${name}: the flag is the 50 % rule`)
  for (const entry of model.rows) assert.equal(entry.planningNotCompleted, entry.planStatus === 'Planning not completed', `${entry.name}: the flag and the status agree`)
  assert.deepEqual([row('Lea Leave').capacityHours, row('Lea Leave').planStatus, row('Lea Leave').planningNotCompleted], [0, 'No capacity', false], 'a month of leave: not flagged')
  assert.deepEqual([row('Example, Joy').plannedHours, row('Example, Jay').plannedHours], [6, 4], 'the team list’s "Example , Joy" / "Jay Example" (same work e-mail) and the Assigned To spelling: one row with its Tasks')
  assert.equal(model.totals.planningNotCompleted, model.rows.filter((entry) => entry.planStatus === 'Planning not completed').length, 'the tile counts the bucket')
  assert.ok(model.totals.planningNotCompleted >= 2)
  assert.ok(model.options.people.includes('Tea Member'))
  // The Stream filter narrows the work hours, not the flag: Pia's plan is in another stream.
  const filtered = teamCapacity(base, { streams: ['org/project/2'] })
  assert.deepEqual([row('Pia Plan', filtered).plannedHours, row('Pia Plan', filtered).planningNotCompleted, row('Pia Plan', filtered).planStatus], [0, true, 'Planning not completed'], 'the flag follows the own plan in every stream')
  assert.equal(row('Tea Member', filtered).planningNotCompleted, true)
  // The Plan status filter shows the people to follow up; the totals follow it.
  const flagged = teamCapacity(base, { planStatuses: ['Planning not completed'] })
  assert.ok(flagged.rows.map(({ name }) => name).includes('Tea Member') && flagged.rows.map(({ name }) => name).includes('Pia Plan'))
  assert.deepEqual([flagged.totals.people, flagged.totals.planningNotCompleted], [flagged.rows.length, flagged.rows.length])
  // November: the joiner is listed from their start; the leaver still not.
  const november = teamCapacity({ ...base, month: '2026-11' })
  assert.ok(row('Jon Joiner', november))
  assert.equal(row('Lou Leaver', november), undefined)
  // Without the team list (the sample), as before: only the people with Tasks and the listed profiles.
  assert.equal(row('Tea Member', teamCapacity({ ...base, people: [] })), undefined)
})

// CAP-71 (KB-238, TC-CAP-42): the team list's "Example , Joy" (listed, no dates) and the Assigned To "Example, Joy" with
// the dates saved under that spelling — one row, counted from those dates; with only the team list, one row too.
test('CAP-71: a team-list spelling and an Assigned To spelling of the same person are one row (TC-CAP-42)', () => {
  const settings = { ...input.settings, profiles: { 'Example , Joy': { listed: 'team', region: 'India' }, 'Example, Joy': { listed: 'team', joinedOn: '2026-10-16' } } }
  const withTask = [...items, task(45, 22, 'Example, Joy', 6, 2)]
  const names = (model) => model.rows.map((row) => row.name).filter((name) => name.startsWith('Example'))
  assert.deepEqual(names(teamCapacity({ ...input, items: withTask, people: ['Example , Joy'], settings })), ['Example, Joy'])
  assert.deepEqual(names(teamCapacity({ ...input, items: withTask, people: [], settings })), ['Example, Joy'], 'the listed profile alone does not add a second row either')
  const teamOnly = teamCapacity({ ...input, items, people: ['Example , Joy'], settings })
  assert.deepEqual(names(teamOnly), ['Example , Joy'])
  assert.deepEqual([teamOnly.rows.find((row) => row.name === 'Example , Joy').employedDays, teamOnly.rows.find((row) => row.name === 'Example , Joy').planStatus], [11, 'Planning not completed'])
})

// CAP-79 (TC-CAP-49): Team Capacity reads the report pages' items — the Historical hours merged in by withHistory
// (HIS-05): before the cut-off the imported hours only, from it on Azure DevOps only. Synthetic data only.
const historyCase = async () => {
  const { buildHistoryFile, withHistory } = await import('../src/history.ts')
  const ado = [
    ...items,
    task(51, 21, 'Ana', 99, 99, { title: 'August 2026 | Time Writing' }), task(52, 22, 'Ben', 40, 30, { title: 'August 2026 | Time Writing' }),
  ]
  const file = buildHistoryFile({ rows: [
    { person: 'Ana', month: '2026-08', epicId: 1, stream: 'First', activity: 'First release', planned: 100, actual: 90 },
    { person: 'Ana', month: '2026-08', featureId: 91, stream: 'Leave', activity: 'PTO', actual: 16 },
    { person: 'All-BLR', month: '2026-08', epicId: 90, stream: 'Holidays', activity: 'Independence Day', planned: 8, actual: 8 },
    { person: 'Lou Leaver', month: '2026-08', epicId: 2, stream: 'Second', activity: 'Second release', planned: 60, actual: 50 },
  ], cutoff: '2026-10', source: 'plan.xlsx', sheet: 'TransformedData', importedBy: '', streamEpics: {}, people: {} })
  const settings = { ...input.settings, profiles: { ...input.settings.profiles, 'Lou Leaver': { region: 'India', role: 'QE', leftOn: '2026-08-31' } } }
  return { ado, merged: withHistory(ado, file).items, settings }
}

test('TC-CAP-49: a month before the cut-off counts the imported planned and actual hours, PTO and holidays, and leaves out the Azure DevOps Time Writing Tasks of that month (CAP-79, HIS-05, HIS-09, HIS-12, HIS-13)', async () => {
  const { merged, settings } = await historyCase()
  const august = teamCapacity({ ...input, items: merged, month: '2026-08', people: [], settings })
  const row = (name) => august.rows.find((entry) => entry.name === name)
  assert.deepEqual([row('Ana').plannedHours, row('Ana').actualHours, row('Ana').ptoHours, row('Ana').holidayHours], [100, 90, 16, 8], 'Ana: the imported hours, her own leave and the All-BLR holiday — not the 99 h Azure DevOps Task')
  assert.equal(row('Ben'), undefined, 'Ben: his August Azure DevOps Task left out, no imported row, no profile listed')
  assert.deepEqual([row('Lou Leaver').plannedHours, row('Lou Leaver').actualHours, row('Lou Leaver').region, row('Lou Leaver').role, row('Lou Leaver').holidayHours], [60, 50, 'India', 'QE', 8], 'a leaver of the history listed in a month employed, with the profile of People')
  assert.deepEqual([august.totals.plannedHours, august.totals.actualHours], [160, 140])
  // The member's Time Writing table: the imported rows marked, no link, no stand-in IDs (the real Epic and Feature kept).
  const tasks = row('Ana').tasks.map((entry) => [entry.title, entry.kind, entry.imported, entry.url, entry.epicId, entry.featureId, entry.originalEstimate, entry.completedWork])
  assert.deepEqual(tasks, [['2026-08 | First release', 'work', true, '', 1, undefined, 100, 90], ['2026-08 | PTO', 'pto', true, '', 90, 91, undefined, 16]])
  assert.ok(!row('Ana').tasks.some((entry) => entry.id === 51), 'the Azure DevOps August Task is not listed')
  // September: Lou has left (Left on), so is not listed.
  assert.equal(teamCapacity({ ...input, items: merged, month: '2026-09', people: [], settings }).rows.find((entry) => entry.name === 'Lou Leaver'), undefined)
})

test('TC-CAP-49: a month from the cut-off on is unchanged by the Historical hours (CAP-79, HIS-05)', async () => {
  const { ado, merged, settings } = await historyCase()
  const without = teamCapacity({ ...input, items: ado, settings }), withImport = teamCapacity({ ...input, items: merged, settings })
  assert.deepEqual(withImport.totals, without.totals, 'October: the same tiles and totals')
  assert.deepEqual(withImport.rows.map(({ name, capacityHours, plannedHours, actualHours, planStatus, tasks }) => [name, capacityHours, plannedHours, actualHours, planStatus, tasks.length]),
    without.rows.map(({ name, capacityHours, plannedHours, actualHours, planStatus, tasks }) => [name, capacityHours, plannedHours, actualHours, planStatus, tasks.length]))
  assert.ok(withImport.rows.every((entry) => entry.tasks.every((one) => !one.imported)))
})

test('TC-CAP-49: Planning not completed (no planned work) is not shown for a person with imported Expected hours; a person without an imported row is flagged as before (CAP-79, CAP-72)', async () => {
  const { merged, settings } = await historyCase()
  const august = teamCapacity({ ...input, items: merged, month: '2026-08', people: ['Ana', 'Tea Member'], settings })
  const row = (name) => august.rows.find((entry) => entry.name === name)
  assert.ok(row('Ana').ownPlannedHours > 0 && row('Lou Leaver').ownPlannedHours > 0, 'imported Expected hours are planned work')
  for (const name of ['Ana', 'Lou Leaver']) assert.equal(row(name).planningNotCompleted, row(name).ownPlannedHours < row(name).capacityHours * 0.5, `${name}: judged by the 50 % rule on the imported hours`)
  assert.deepEqual([row('Tea Member').planStatus, row('Tea Member').planningNotCompleted], ['Planning not completed', true], 'no imported row: available hours, no planned work')
  assert.equal(august.totals.planningNotCompleted, august.rows.filter((entry) => entry.planningNotCompleted).length)
})

// CAP-80 (TC-CAP-51): Group by on Team workload — each group's subtotals are the sums of its members, the groups of one
// level add up to the Total / team row, and the utilizations are recomputed from the sums (not averaged).
test('CAP-80: group subtotals are the sums of their members and add up to the Total / team row; utilizations from the sums (TC-CAP-51)', () => {
  const model = teamCapacity(input)
  const groups = groupTree(model.rows, ['region'], (row) => row.region ?? '')
  assert.deepEqual(groups.map((group) => [group.value, group.rows.map((row) => row.name)]), [['India', ['Ana', 'Cora']], ['Netherlands', ['Ben']]])
  const india = capacitySums(groups[0].rows)
  const [ana, , cora] = model.rows
  for (const key of ['grossHours', 'ptoHours', 'holidayHours', 'sharedHours', 'capacityHours', 'plannedHours', 'actualHours', 'remainingHours']) {
    assert.equal(india[key], ana[key] + cora[key], `India ${key} is Ana's plus Cora's`)
    assert.equal(groups.reduce((hours, group) => hours + capacitySums(group.rows)[key], 0), model.totals[key], `the groups' ${key} add up to the Total / team row`)
  }
  assert.equal(india.people, 2)
  assert.deepEqual(capacitySums(model.rows), model.totals, 'the Total / team row is the same sum over every row')
  // Utilization of a group: sum of planned ÷ sum of available — not the mean of the members' utilizations.
  const synthetic = [{ capacityHours: 100, plannedHours: 100 }, { capacityHours: 50, plannedHours: 0 }].map((row) => ({ employedDays: 0, grossHours: 0, holidayHours: 0, ptoHours: 0, leaveHours: 0, sharedHours: 0, actualHours: 0, remainingHours: row.capacityHours - row.plannedHours, planningNotCompleted: false, ...row }))
  const sums = capacitySums(synthetic)
  assert.equal(Math.round(sums.plannedHours / sums.capacityHours * 1000) / 10, 66.7, '100 of 150 h, not the mean of 100 % and 0 %')
  assert.deepEqual(capacitySums([]), { people: 0, employedDays: 0, grossHours: 0, holidayHours: 0, ptoHours: 0, leaveHours: 0, sharedHours: 0, capacityHours: 0, plannedHours: 0, actualHours: 0, remainingHours: 0, planningNotCompleted: 0 })
})

test('CAP-80: a group of one member’s Tasks sums the Original estimate and Completed work that are recorded; none recorded stays empty (TC-CAP-51)', () => {
  assert.deepEqual(taskSums([{ originalEstimate: 8, completedWork: 0 }, { originalEstimate: 4 }, { completedWork: 6 }]), { originalEstimate: 12, completedWork: 6 })
  assert.deepEqual(taskSums([{}, { originalEstimate: undefined }]), { originalEstimate: undefined, completedWork: undefined })
  const ana = teamCapacity(input).rows[0]
  const byType = groupTree(ana.tasks, ['kind'], (task) => task.kind)
  assert.equal(byType.reduce((hours, group) => hours + (taskSums(group.rows).originalEstimate ?? 0), 0), taskSums(ana.tasks).originalEstimate, 'the Type groups add up to all Tasks')
})

// CAP-81 (TC-CAP-52): the Status of a member follows the Utilization bands of the settings — Overloaded above *Overloaded
// above*, Capacity below *Has capacity below*, Balanced between — the same rule as the colour of the plan utilization.
test('CAP-81: Overloaded, Balanced and Capacity follow the Utilization bands of the settings, as the colour of the plan utilization (TC-CAP-52)', () => {
  // CAP-84: Planning not completed set to 1 % so the bands alone decide here (TC-CAP-54 tests it).
  const statusAt = (overloadedAt, availableBelow) => teamCapacity({ ...input, settings: { ...input.settings, overloadedAt, availableBelow, planningNotCompletedBelow: 1 } }).rows.filter((row) => row.capacityHours > 0 && !row.planningNotCompleted)
  const tone = { over: 'Overloaded', balanced: 'Balanced', spare: 'Capacity' }
  for (const [over, below] of [[100, 80], [5, 2], [120, 1], [1, 0]]) {
    const rows = statusAt(over, below)
    assert.ok(rows.length > 0)
    for (const row of rows) assert.equal(row.planStatus, tone[bandOf(row.plannedHours / row.capacityHours * 100, { overloadedAt: over, availableBelow: below })], `${row.name} at ${over} / ${below}: Status and colour agree`)
  }
  // The default (Overloaded above 100 %) is unchanged: planned work above the available hours.
  const ana = statusAt(100, 80).find((row) => row.name === 'Ana')
  assert.equal(ana.planStatus, ana.plannedHours > ana.capacityHours ? 'Overloaded' : ana.plannedHours / ana.capacityHours >= 0.8 ? 'Balanced' : 'Capacity')
  assert.equal(statusAt(1, 0).find((row) => row.name === 'Ana').planStatus, 'Overloaded', 'a lower Overloaded above makes a member Overloaded sooner')
})

// CAP-82 (TC-CAP-53): Actuals not completed — actual work below X % (default 50, set with the Utilization bands) of the
// month's planned work, checked only from the last seven days of the month until the actuals closure (Month locks).
test('CAP-82: below the threshold is Actuals not completed — 49 % is, 50 % and 51 % are not; only with planned work and in the window (TC-CAP-53)', () => {
  assert.deepEqual([49, 50, 51].map((actual) => actualsBehind(100, actual, true, 50)), [true, false, false])
  assert.equal(actualsBehind(0, 0, true, 50), false, 'no planned work: never')
  assert.equal(actualsBehind(100, 0, false, 50), false, 'outside the window: never')
  assert.deepEqual([79, 80].map((actual) => actualsBehind(100, actual, true, 80)), [true, false], 'a custom threshold')
})

test('CAP-82: the window runs from the last seven days of the month until the actuals closure, in UTC; past and future months are outside (TC-CAP-53)', () => {
  const at = (iso, month = '2026-10', settings = {}) => actualsWindow(month, settings, new Date(iso))
  assert.deepEqual(at('2026-10-24T23:59:59Z'), { from: '2026-10-25', until: '2026-11-04', open: false }, 'before the window: the day before the last seven')
  assert.equal(at('2026-10-25T00:00:00Z').open, true, 'the first day of the window (31 − 6 = the 25th)')
  assert.equal(at('2026-10-31T12:00:00Z').open, true, 'during the window')
  assert.equal(at('2026-11-04T23:59:59Z').open, true, 'the last day before the closure (the actuals lock day, 4th of the next month)')
  assert.equal(at('2026-11-05T00:00:00Z').open, false, 'after the closure')
  assert.equal(at('2026-10-28T10:00:00Z', '2026-09').open, false, 'a past month whose actuals are closed')
  assert.equal(at('2026-10-28T10:00:00Z', '2026-11').open, false, 'a future month')
  assert.equal(at('2026-02-21T10:00:00Z', '2026-02').from, '2026-02-22', 'February: the last seven days start on the 22nd')
  assert.deepEqual(at('2026-11-06T10:00:00Z', '2026-10', { monthLocks: { '2026-10': { actualsOn: '2026-11-07' } } }), { from: '2026-10-25', until: '2026-11-07', open: true }, 'a closure moved in Month locks')
  assert.equal(at('2026-10-28T10:00:00Z', '2026-10', { monthLocks: { '2026-10': { actualsLocked: true } } }).open, false, 'actuals locked early: closed')
  assert.equal(at('2026-10-28T10:00:00Z', '2026-10', { actualsLockDay: 2 }).until, '2026-11-02', 'the actuals lock day of Month locks')
})

test('CAP-82, CAP-85: a member is Actuals not completed in the window only, after Planning not completed and before the load statuses; the team flag on the totals (TC-CAP-53)', () => {
  const run = (now, below) => teamCapacity({ ...input, now: new Date(now), settings: { ...input.settings, ...(below ? { actualsNotUpdatedBelow: below } : {}) } })
  // Ana: 20 h planned, 17 h actual of her own (85 %).
  const ana = (model) => model.rows.find((row) => row.name === 'Ana')
  assert.equal(ana(run('2026-10-28T10:00:00Z', 86)).actualStatus, 'Actuals not completed', '85 % below 86 %: flagged in the window')
  assert.notEqual(ana(run('2026-10-28T10:00:00Z', 85)).actualStatus, 'Actuals not completed', '85 % is not below 85 %')
  assert.notEqual(ana(run('2026-10-20T10:00:00Z', 86)).actualStatus, 'Actuals not completed', 'before the window: not flagged')
  assert.notEqual(ana(run('2026-11-05T10:00:00Z', 86)).actualStatus, 'Actuals not completed', 'after the closure: not flagged')
  const inWindow = run('2026-10-28T10:00:00Z', 100)
  for (const row of inWindow.rows) {
    if (row.capacityHours <= 0) assert.equal(row.planStatus, 'No capacity')
    else if (row.planningNotCompleted) assert.equal(row.planStatus, 'Planning not completed', 'Planning not completed comes first')
  }
  assert.equal(inWindow.actualsNotCompleted, inWindow.rows.filter((row) => row.actualStatus === 'Actuals not completed').length)
  assert.ok(inWindow.actualsNotCompleted > 0)
  assert.equal(inWindow.teamActualsNotCompleted, inWindow.totals.actualHours < inWindow.totals.plannedHours, 'the team at 100 %: behind when actual < planned')
  assert.equal(run('2026-10-20T10:00:00Z', 100).teamActualsNotCompleted, false, 'the team flag is in the window only')
  assert.deepEqual(teamCapacity(input, { actualStatuses: ['Actuals not completed'] }).rows.every((row) => row.actualStatus === 'Actuals not completed'), true, 'the Actual status filter offers it')
})

test('CAP-82: Actuals not completed below is a whole number from 1 to 100, 50 by default and for an old settings file; saved with the Utilization bands (TC-CAP-53)', () => {
  assert.equal(actualsNotUpdatedBelowOf(normalizeCapacitySettings({ overloadedAt: 100, availableBelow: 80 })), 50, 'an old file without it reads 50')
  assert.equal('actualsNotUpdatedBelow' in normalizeCapacitySettings({}), false, 'not written until set')
  assert.equal(normalizeCapacitySettings({ actualsNotUpdatedBelow: 70 }).actualsNotUpdatedBelow, 70)
  for (const wrong of [0, 101, 50.5, '', 'x', null]) assert.equal(actualsNotUpdatedBelowOf(normalizeCapacitySettings({ actualsNotUpdatedBelow: wrong })), 50, `${String(wrong)}: the default`)
  const input = { overloadedAt: '100', availableBelow: '80' }
  assert.match(capacityPartProblem('bands', { ...input, actualsNotUpdatedBelow: '0' }), /from 1 to 100/)
  assert.match(capacityPartProblem('bands', { ...input, actualsNotUpdatedBelow: '101' }), /from 1 to 100/)
  assert.match(capacityPartProblem('bands', { ...input, actualsNotUpdatedBelow: '40.5' }), /whole number/)
  const saved = applyCapacityPart({ overloadedAt: 100, availableBelow: 80, hoursPerDay: 7 }, 'bands', { ...input, actualsNotUpdatedBelow: '60' })
  assert.equal(saved.settings.actualsNotUpdatedBelow, 60)
  assert.equal(saved.settings.hoursPerDay, 7, 'the other settings kept')
  assert.match(saved.detail, /actuals not completed below 60% of plan/)
  assert.equal(applyCapacityPart(saved.settings, 'bands', input).settings.actualsNotUpdatedBelow, 60, 'a caller without the field keeps the saved value')
})

// CAP-84, CAP-85 (TC-CAP-54): Plan status "Planning not completed" — the person's own planned work below X % (default 50,
// set with the Utilization bands) of their available hours, none planned included; before the load bands.
test('CAP-84, CAP-85: Planning not completed below the set share of the available hours, no planned work included, before the bands (TC-CAP-54)', () => {
  const run = (below) => teamCapacity({ ...input, settings: { ...input.settings, ...(below ? { planningNotCompletedBelow: below } : {}) } })
  for (const below of [undefined, 1, 30, 100]) {
    const share = below ?? 50
    const model = run(below)
    assert.equal(model.planBelow, share, 'the threshold used (50 without a saved value)')
    for (const row of model.rows) {
      const expected = row.capacityHours <= 0 ? 'No capacity' : row.ownPlannedHours < row.capacityHours * share / 100 ? 'Planning not completed' : undefined
      if (expected) assert.equal(row.planStatus, expected, `${row.name} at ${share} %`)
      else assert.ok(['Overloaded', 'Balanced', 'Capacity'].includes(row.planStatus), `${row.name} at ${share} %: a band`)
    }
  }
  assert.ok(run(100).rows.some((row) => row.planStatus === 'Planning not completed' && row.ownPlannedHours > 0), 'at 100 % someone with planned work is below')
  assert.ok(run(1).rows.some((row) => row.planStatus === 'Planning not completed' && row.ownPlannedHours === 0), 'at 1 % no planned work is still below (CAP-85)')
  // The Plan status filter offers it; the totals follow the filter.
  const flagged = teamCapacity(input, { planStatuses: ['Planning not completed'] })
  assert.ok(flagged.rows.every((row) => row.planStatus === 'Planning not completed'))
  assert.equal(flagged.totals.people, flagged.rows.length)
})

test('CAP-84: Planning not completed below is a whole number from 1 to 100, 50 by default and for an old settings file; saved with the Utilization bands (TC-CAP-54)', () => {
  assert.equal(planningNotCompletedBelowOf(normalizeCapacitySettings({ overloadedAt: 100, availableBelow: 80 })), 50, 'an old file without it reads 50')
  assert.equal('planningNotCompletedBelow' in normalizeCapacitySettings({}), false, 'not written until set')
  assert.equal(normalizeCapacitySettings({ planningNotCompletedBelow: 40 }).planningNotCompletedBelow, 40)
  for (const wrong of [0, 101, 50.5, '', 'x', null]) assert.equal(planningNotCompletedBelowOf(normalizeCapacitySettings({ planningNotCompletedBelow: wrong })), 50, `${String(wrong)}: the default`)
  const input = { overloadedAt: '100', availableBelow: '80' }
  assert.match(capacityPartProblem('bands', { ...input, planningNotCompletedBelow: '0' }), /Planning not completed below.*from 1 to 100/)
  assert.match(capacityPartProblem('bands', { ...input, planningNotCompletedBelow: '40.5' }), /whole number/)
  const saved = applyCapacityPart({ overloadedAt: 100, availableBelow: 80, hoursPerDay: 7, actualsNotUpdatedBelow: 60 }, 'bands', { ...input, planningNotCompletedBelow: '40' })
  assert.deepEqual([saved.settings.planningNotCompletedBelow, saved.settings.actualsNotUpdatedBelow, saved.settings.hoursPerDay], [40, 60, 7], 'the other settings kept')
  assert.match(saved.detail, /planning not completed below 40% of available; actuals not completed below 60% of plan/)
  assert.equal(applyCapacityPart(saved.settings, 'bands', input).settings.planningNotCompletedBelow, 40, 'a caller without the field keeps the saved value')
})

// CAP-84 (TC-CAP-55): Actual status — Actuals not completed in its window (CAP-82), else the Utilization band of the actual
// utilization shown (actual work ÷ available hours), the same rule as its colour; No capacity without available hours.
test('CAP-84: Actual status — Actuals not completed in the window, else the band of the actual utilization; its own filter (TC-CAP-55)', () => {
  const tone = { over: 'Overloaded', balanced: 'Balanced', spare: 'Capacity' }
  for (const [over, below] of [[100, 80], [5, 2], [120, 1]]) {
    const model = teamCapacity({ ...input, now: new Date('2026-10-20T10:00:00Z'), settings: { ...input.settings, overloadedAt: over, availableBelow: below } })
    for (const row of model.rows) {
      if (row.capacityHours <= 0) assert.equal(row.actualStatus, 'No capacity')
      else assert.equal(row.actualStatus, tone[bandOf(row.actualHours / row.capacityHours * 100, { overloadedAt: over, availableBelow: below })], `${row.name} at ${over} / ${below}: Actual status and colour agree`)
    }
  }
  const ana = (model) => model.rows.find((row) => row.name === 'Ana')
  const inWindow = teamCapacity({ ...input, now: new Date('2026-10-28T10:00:00Z'), settings: { ...input.settings, actualsNotUpdatedBelow: 86 } })
  assert.equal(ana(inWindow).actualStatus, 'Actuals not completed', 'in the window: Actuals not completed')
  assert.notEqual(ana(inWindow).planStatus, 'Actuals not completed', 'the Plan status is not changed by the actuals')
  // Plan status and Actual status are separate: each filter narrows by its own status, both together by both.
  const both = teamCapacity(input, { planStatuses: ['Overloaded', 'Balanced', 'Capacity', 'Planning not completed'], actualStatuses: ['Capacity'] })
  assert.ok(both.rows.length > 0)
  assert.ok(both.rows.every((row) => row.actualStatus === 'Capacity' && row.planStatus !== 'No capacity'))
  assert.deepEqual(teamCapacityPlanStatuses, ['Planning not completed', 'Overloaded', 'Balanced', 'Capacity', 'No capacity'])
  assert.deepEqual(teamCapacityActualStatuses, ['Actuals not completed', 'Overloaded', 'Balanced', 'Capacity', 'No capacity'])
})
