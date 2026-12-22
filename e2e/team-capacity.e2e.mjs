import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { defaultPolicy, serializeAccess } from '../src/access.ts'
import { seedState } from '../src/seed.ts'
import { connectionPresetsFixture as connectionPresets } from '../tests/fixtures/connectionPresets.mjs'
import { navigate, openPage, openPerson, openSection, peopleRepo, startApp, text, toggleFilter } from './helpers.mjs'

let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

// CAP-65…CAP-67 (TC-CAP-37 UAT): Team Capacity with synthetic member-months, streams and Product Owners. The period is the
// month of the top bar (UI-STANDARDS §7). Synthetic data only.
// The scope of the app's default Time Writing connection (the cached items must match it to be shown).
const preset = connectionPresets.find((entry) => entry.key === 'time-writing-cloud')
const scope = { organization: preset.organization, project: preset.project, team: preset.team }
const year = new Date().getFullYear()
const stamp = new Date(year, 0, 1).toISOString()
const item = (id, workItemType, title, parentId, assignedTo = '', originalEstimate, completedWork) => ({
  ...scope, id, key: String(id), title, workItemType, parentId, assignedTo, originalEstimate, completedWork,
  state: 'Active', areaPath: '', iterationPath: '', tags: '', url: '', syncedAt: stamp,
})
const ada = 'Ada Example', sam = 'Sam Example'
const items = [
  item(100, 'Epic', 'Platform'), item(101, 'Feature', 'Core', 100), item(102, 'User Story', 'Core - Time Writing', 101),
  item(103, 'Task', `April ${year} | Core`, 102, ada, 20, 15), item(104, 'Task', `May ${year} | Core`, 102, ada, 5, 2),
  item(105, 'Task', `April ${year - 1} | Core`, 102, ada, 2, 1),
  item(200, 'Epic', 'Services'), item(201, 'Feature', 'Service update', 200), item(202, 'User Story', 'Service update - Time Writing', 201),
  item(203, 'Task', `April ${year} | Service update`, 202, sam, 30, 12),
  // CAP-68 (KB-235): a joiner from May (a Task in April too, as for the joiners reported) whose profile is saved as " joy\u00a0EXAMPLE " (other case and spaces).
  item(204, 'Task', `May ${year} | Service update`, 202, 'Joy Example', 0, 0),
  item(205, 'Task', `April ${year} | Service update`, 202, 'Joy Example', 0, 0),
]
const data = { ...seedState, azureWorkItems: items, azureBacklogScope: { ...scope, itemKeys: items.map(i => i.key), areaPaths: [], fetchedAt: stamp, sample: true },
  resourceProfiles: { [ada]: { listed: true, region: 'India', role: 'QE' }, [sam]: { listed: true, region: 'US', role: 'QMS' }, ' joy\u00a0EXAMPLE ': { listed: true, region: 'US', role: 'QMS', joinedOn: `${year}-05-01` } },
  capacitySettings: { defaultJoinedOn: '2020-01-01' } }
const epics = { schema: 1, kind: 'epic-setup', lists: [], epics: [
  { epicId: 100, epicTitle: 'Platform', fields: [], productOwner: { name: 'Pat Example', email: 'pat@example.invalid' } },
  { epicId: 200, epicTitle: 'Services', fields: [], productOwner: { name: 'Jo Example', email: 'jo@example.invalid' } },
] }
const initial = { init: ({ data, epics }) => {
  if (!sessionStorage.getItem('team-capacity-fixture')) {
    localStorage.setItem('demand-planning-mvp-v1', JSON.stringify(data))
    localStorage.setItem('demand-planning-epic-setup-v1', JSON.stringify(epics))
    sessionStorage.setItem('team-capacity-fixture', 'loaded')
  }
}, initArg: { data, epics } }
// CAP-82: a day after April's Actuals not completed window (closed on 4 May), so April's statuses and colours do not
// depend on the real date; the CAP-82 test sets its own days.
const outsideWindow = (page) => page.clock.setFixedTime(new Date(Date.UTC(year, 6, 15, 12)))
const tile = (page, label) => page.locator('.metric-grid article').filter({ has: page.getByText(label, { exact: true }) })
// CAP-83: a half of the Not completed (people) tile with its count.
const notUpdated = (page, half, count) => page.getByRole('group', { name: new RegExp(`^Not completed \\(people\\): ${half}, ${count === '—' ? '—' : count} `) }).waitFor()
const checkTile = (page, label, expected) => tile(page, label).getByText(String(expected), { exact: true }).waitFor()
const chooseMonth = (page, key) => page.locator('header.topbar input[aria-label="Month"]').fill(key)
// KB-241: a utilization cell in the default bands (overloaded above 100 %, spare below 80 %): ↑ / ↓ and one decimal, the unit in the header.
const utilText = (value) => `${value > 100 ? '↑ ' : value < 80 ? '↓ ' : ''}${value.toFixed(1)}`

test('TC-CAP-37: Team Capacity filters reconcile Task hours and show each member’s shared deductions after reload', async t => {
  const { page, context, errors } = await openPage(app, { roles: true, ...initial })
  await openSection(page, 'Capacity & time', 'Capacity')
  // SET-47: one Edit… per capacity setting — Standard deductions on its own.
  await page.getByRole('button', { name: 'Edit Standard deductions…', exact: true }).click()
  const form = page.getByRole('dialog', { name: 'Standard deductions' })
  assert.equal(await form.getByLabel('Funded hours per day').count(), 0, 'only the Standard deductions')
  await form.getByLabel('Travel (h)').fill('3')
  await form.getByLabel('Breaks (h)').fill('1.5')
  await form.getByLabel('Meetings (h)').fill('0.5')
  await form.getByRole('button', { name: 'Save Standard deductions' }).click()
  await page.getByText('Travel 3 h · Breaks 1.5 h · Meetings 0.5 h', { exact: true }).waitFor()
  await t.waitFor(async () => assert.equal(await page.evaluate(() => new Promise(resolve => {
    const open = indexedDB.open('demand-planning-data-v1')
    open.onsuccess = () => {
      const read = open.result.transaction('snapshots').objectStore('snapshots').get('current')
      read.onsuccess = () => { open.result.close(); resolve(read.result?.capacitySettings?.teamCapacityDeductions?.travel === 3) }
    }
  })), true), { timeout: 15000 })
  // CAP-74, CAP-77: Team Capacity takes the standard deductions off when the default calculation profile does — v3,
  // the built-in default.
  await page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Calculation profiles' }).click()
  const v3 = page.getByRole('table', { name: 'Calculation profiles' }).locator('tbody tr', { hasText: 'v3 — Current with standard deductions' })
  await v3.getByText('Default', { exact: false }).first().waitFor()
  await page.reload()
  await navigate(page, 'Team Capacity')
  await page.getByRole('heading', { name: 'Team workload' }).waitFor()
  const filters = page.getByRole('group', { name: 'Team capacity filters' })
  await chooseMonth(page, `${year}-04`)
  await page.getByText(`Capacity in April ${year} after`, { exact: false }).waitFor()
  await checkTile(page, 'Planned work (h)', 50)
  await checkTile(page, 'Actual work (h)', 27)
  await checkTile(page, 'Standard deductions (h)', 10)
  const gross = Number(await tile(page, 'Full capacity (h)').locator('strong').innerText())
  await checkTile(page, 'Available (h)', gross - 10)
  const total = page.getByRole('row').filter({ has: page.getByRole('cell', { name: 'Total / team', exact: true }) })
  const net = gross - 10
  assert.deepEqual(await total.getByRole('cell').allTextContents(), [
    'Total / team', '', '', '', String(gross), '0', '0', '10', String(net), '50', utilText(50 / net * 100),
    String(net - 50), '', '0', '0.0%', '27', utilText(27 / net * 100), String(net - 27), '', '0', '0.0%',
  ], 'CAP-86: no ad-hoc Task — Ad-hoc plan / actual 0 h, 0.0 % of the planned and actual work')
  const reset = () => filters.getByRole('button', { name: 'Reset filters' }).click()
  for (const [label, option, planned] of [['Region', 'India', 20], ['Role', 'QMS', 30], ['Team member', ada, 20]]) {
    await toggleFilter(page, label, option)
    await checkTile(page, 'Planned work (h)', planned)
    await checkTile(page, 'Standard deductions (h)', 5)
    if (label === 'Team member') {
      await page.getByRole('heading', { name: `${ada} · Time Writing` }).waitFor()
      const task = page.getByRole('row').filter({ has: page.getByRole('cell', { name: `April ${year} | Core`, exact: true }) })
      assert.deepEqual(await task.getByRole('cell').allTextContents(), [`April ${year} | Core`, '100', '101', '102', 'Work', '20', '15'])
      assert.equal(await page.getByRole('cell', { name: `May ${year} | Core`, exact: true }).count(), 0)
    }
    await reset()
  }
  // CAP-66 (changed 3 Dec 2026): no Product owner filter — Stream is the one filter of the work hours.
  assert.equal(await filters.getByRole('button', { name: /^Product owner/ }).count(), 0, 'no Product owner filter')
  for (const [label, option, plan, actual] of [['Stream', 'Platform', 20, 15], ['Stream', 'Services', 30, 12]]) {
    await toggleFilter(page, label, option)
    await checkTile(page, 'Planned work (h)', plan)
    await checkTile(page, 'Actual work (h)', actual)
    await checkTile(page, 'Available (h)', gross - 10)
    await reset()
  }
  // CAP-68: the joiner has no row before May (also not under the profile's spelling), and one row from May.
  assert.equal(await page.getByRole('cell', { name: /joy/i }).count(), 0, 'no joiner row in April')
  await chooseMonth(page, `${year}-05`)
  await checkTile(page, 'Planned work (h)', 5)
  await page.getByRole('cell', { name: 'Joy Example', exact: true }).waitFor()
  assert.equal(await page.getByRole('cell', { name: /^\s*joy\s+example\s*$/i }).count(), 1, 'one row for the joiner')
  // CAP-69: Counted from names the profile's own spelling, found by CAP-68.
  await page.getByRole('cell', { name: new RegExp(`^May 1, ${year} \\(saved as\\s+joy\\s+EXAMPLE\\s*\\)$`) }).waitFor()
  await chooseMonth(page, `${year - 1}-04`)
  await checkTile(page, 'Planned work (h)', 2)
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-CAP-37: a viewer without the capacity settings permission cannot edit shared deductions', async () => {
  const policy = defaultPolicy()
  policy.defaultRole = 'Admin'
  policy.roles.Admin.deny = ['capacity.settings']
  const { page, context } = await openPage(app, { init: access => localStorage.setItem('demand-planning-access-v1', access), initArg: serializeAccess(policy) })
  await openSection(page, 'Capacity & time', 'Capacity')
  await page.getByRole('heading', { name: 'Capacity roles' }).waitFor()
  assert.equal(await page.getByRole('button', { name: /^Edit .+…$/ }).count(), 0, 'no Edit… of a capacity setting')
  await context.close()
})

// CAP-66 (changed 1 Dec 2026): alternating row shades in both themes, after sorting and filtering; the Total row keeps its own.
test('TC-CAP-37: Team Capacity stripes follow displayed rows in both themes and preserve totals', async () => {
  // A second Task for Ada makes both tables exercise the alternate row.
  const extra = item(106, 'Task', `April ${year} | Verification`, 102, ada, 3, 1)
  // CAP-85: Ada and Sam plan below 50 % (highlighted as Planning not completed); at 1 % neither is, so the plain stripes show.
  const fixtureData = { ...data, azureWorkItems: [...items, extra], capacitySettings: { ...data.capacitySettings, planningNotCompletedBelow: 1 },
    azureBacklogScope: { ...data.azureBacklogScope, itemKeys: [...data.azureBacklogScope.itemKeys, extra.key] } }
  const { page, context, errors } = await openPage(app, { roles: true, ...initial, initArg: { data: fixtureData, epics } })
  await outsideWindow(page)
  await navigate(page, 'Team Capacity')
  const filters = page.getByRole('group', { name: 'Team capacity filters' })
  await chooseMonth(page, `${year}-04`)
  await page.getByText(`Capacity in April ${year} after`, { exact: false }).waitFor()
  const sheets = page.locator('.team-capacity-striped')
  const workload = sheets.first()
  const taskA = `April ${year} | Core`, taskB = extra.title
  // The stripes of the plain list: No grouping instead of the default Role / Region (CAP-80; the group rows, TC-CAP-51).
  await workload.getByRole('combobox', { name: 'Group by' }).selectOption({ label: 'No grouping' })
  await workload.locator('tr.data-table-group').first().waitFor({ state: 'detached' })

  async function checkColors(table, expectedNames, withTotal) {
    await page.mouse.move(1, 1)
    const result = await table.evaluate(container => {
      const swatch = document.createElement('span')
      container.appendChild(swatch)
      const token = name => { swatch.style.backgroundColor = `var(--${name})`; return getComputedStyle(swatch).backgroundColor }
      // UI-51, KB-351: even rows take the stripe token; the total row keeps the summary surface.
      const colors = [token('surface'), token('row-stripe')]
      const summary = token('surface-2')
      swatch.remove()
      const rows = [...container.querySelectorAll('tbody > tr')].map(row => ({
        name: row.cells[0].textContent,
        backgrounds: [...new Set([...row.cells].map(cell => getComputedStyle(cell).backgroundColor))],
        total: row.classList.contains('matrix-total'),
      }))
      return { colors, summary, rows }
    })
    const rows = result.rows.filter(row => !row.total)
    assert.deepEqual(rows.map(row => row.name), expectedNames)
    assert.notEqual(...result.colors)
    rows.forEach((row, index) => assert.deepEqual(row.backgrounds, [result.colors[index % 2]], row.name))
    const totals = result.rows.filter(row => row.total)
    assert.equal(totals.length, withTotal ? 1 : 0)
    if (withTotal) assert.deepEqual(totals[0].backgrounds, [result.summary], 'totals keep the summary surface')
    return result.colors
  }
  const sort = workload.getByRole('button', { name: /^Team member(?: [▴▾])?$/ })
  const palettes = []
  for (const theme of ['light', 'dark']) {
    await page.getByRole('button', { name: /^Theme:/ }).click()
    assert.equal(await page.locator('html').getAttribute('data-theme'), theme)
    const initialOrder = theme === 'light' ? [ada, sam] : [sam, ada]
    palettes.push(await checkColors(workload, initialOrder, true))
    if (theme === 'light') {
      await sort.click()
      await sort.click()
      await checkColors(workload, [sam, ada], true)
    }
    await toggleFilter(page, 'Team member', ada)
    await page.getByRole('heading', { name: `${ada} · Time Writing` }).waitFor()
    await checkColors(workload, [ada], true)
    const details = sheets.nth(1)
    const taskSort = details.getByRole('button', { name: /^Task(?: [▴▾])?$/ })
    const taskHeading = taskSort.locator('xpath=ancestor::th')
    if (await taskHeading.getAttribute('aria-sort') !== 'ascending') await taskSort.click()
    await checkColors(details, [taskA, taskB], false)
    await taskSort.click()
    await checkColors(details, [taskB, taskA], false)
    await filters.getByRole('button', { name: 'Reset filters' }).click()
  }
  assert.notDeepEqual(palettes[0], palettes[1], 'both theme palettes were exercised')
  assert.deepEqual(errors, [])
  await context.close()
})

// CAP-69, CAP-70 (KB-236): a joiner whose Time tracking started (1 December) is saved as "Example, Joy" while Azure DevOps
// has "Joy Example" — no CAP-68 rule finds it, so October is counted from the default. Counted from says so, the notice
// names the saved dates, and Same person as… → Link moves the profile: no row in October, counted in December.
const joinerItems = [
  item(300, 'Epic', 'Onboarding'), item(301, 'Feature', 'Onboarding work', 300), item(302, 'User Story', 'Onboarding work - Time Writing', 301),
  ...['October', 'November', 'December'].map((month, at) => item(303 + at, 'Task', `${month} ${year} | Onboarding work`, 302, 'Joy Example', 8, 4)),
  item(306, 'Task', `October ${year} | Onboarding work`, 302, ada, 6, 6),
]
const joinerData = { ...seedState, azureWorkItems: joinerItems, azureBacklogScope: { ...scope, itemKeys: joinerItems.map(i => i.key), areaPaths: [], fetchedAt: stamp, sample: true },
  resourceProfiles: { [ada]: { region: 'India', role: 'QE', joinedOn: `${year}-01-15` }, 'Example, Joy': { region: 'US', joinedOn: `${year}-12-01` } },
  capacitySettings: { defaultJoinedOn: `${year}-01-01` } }
// PAL-04: Same person as… saves to Git at once — the same people and items, not marked as the sample, with the planning
// data in a fake data repository.
const joinerOnGit = () => ({ initArg: { data: { ...joinerData, azureBacklogScope: { ...joinerData.azureBacklogScope, sample: false } }, epics }, git: { repo: peopleRepo({ profiles: joinerData.resourceProfiles, capacity: joinerData.capacitySettings }), email: 'lead@example.com' } })
const joinerInit = { init: ({ data, epics, access }) => {
  if (!sessionStorage.getItem('team-capacity-fixture')) {
    localStorage.setItem('demand-planning-mvp-v1', JSON.stringify(data))
    localStorage.setItem('demand-planning-epic-setup-v1', JSON.stringify(epics))
    if (access) localStorage.setItem('demand-planning-access-v1', access)
    sessionStorage.setItem('team-capacity-fixture', 'loaded')
  }
} }

test('TC-CAP-37: a joiner saved under another name is counted from the default until Same person as… links the profile', async () => {
  const onGit = joinerOnGit()
  const { page, context, errors } = await openPage(app, { ...joinerInit, ...onGit })
  await navigate(page, 'Team Capacity')
  await chooseMonth(page, `${year}-10`)
  await page.getByText(`Capacity in October ${year} after`, { exact: false }).waitFor()
  const joy = page.getByRole('row').filter({ has: page.getByRole('cell', { name: 'Joy Example', exact: true }) })
  await joy.getByRole('cell', { name: `January 1, ${year} (default)`, exact: true }).waitFor()
  const adaRow = page.getByRole('row').filter({ has: page.getByRole('cell', { name: ada, exact: true }) })
  await adaRow.getByRole('cell', { name: `January 15, ${year} (own)`, exact: true }).waitFor()
  const notice = page.locator('.team-capacity-unmatched')
  await notice.getByText(`Dates saved for names with no work in Azure DevOps: Example, Joy (from December 1, ${year})`, { exact: false }).waitFor()
  await notice.getByRole('button', { name: 'Same person as… Example, Joy' }).click()
  const dialog = page.getByRole('dialog', { name: 'Same person as… Example, Joy' })
  const linkButton = dialog.getByRole('button', { name: /^Link/ })
  assert.equal(await linkButton.isDisabled(), true, 'nothing pre-selected: Link waits for a choice')
  await dialog.getByText('Choose the Azure DevOps name first.', { exact: true }).waitFor()
  await dialog.getByLabel('Azure DevOps name').selectOption('Joy Example')
  await dialog.getByRole('button', { name: 'Link to Joy Example', exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
  // PAL-04: saved to Git at once, in one commit with its log entries (the move itself: "Same person as").
  const saved = JSON.parse(onGit.git.repo.read('setup/people.json')).resourceProfiles
  assert.deepEqual([saved['Example, Joy'], saved['Joy Example']?.joinedOn], [undefined, `${year}-12-01`])
  assert.ok(JSON.parse(onGit.git.repo.read(`people-access-log/${new Date().getUTCFullYear()}.json`)).entries.some((entry) => entry.field === 'profile' && entry.old === 'Example, Joy' && entry.new === 'Joy Example'))
  // Linked: no row in October (and no notice); counted in December from the joiner's own date.
  await joy.waitFor({ state: 'detached' })
  assert.equal(await notice.count(), 0)
  await checkTile(page, 'Planned work (h)', 6)
  await chooseMonth(page, `${year}-12`)
  await page.getByText(`Capacity in December ${year} after`, { exact: false }).waitFor()
  await joy.getByRole('cell', { name: `December 1, ${year} (own)`, exact: true }).waitFor()
  assert.equal(await joy.getByRole('cell', { name: 'US', exact: true }).count(), 1, 'the region moved with the profile')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-CAP-37: without Edit people the Same person as… link is disabled with the reason', async () => {
  const policy = defaultPolicy()
  policy.defaultRole = 'Admin'
  policy.roles.Admin.deny = ['people.edit']
  const { page, context, errors } = await openPage(app, { ...joinerInit, initArg: { data: joinerData, epics, access: serializeAccess(policy) } })
  await navigate(page, 'Team Capacity')
  await chooseMonth(page, `${year}-10`)
  const notice = page.locator('.team-capacity-unmatched')
  await notice.getByText('Your role does not allow', { exact: false }).waitFor()
  assert.equal(await notice.getByRole('button', { name: 'Same person as… Example, Joy' }).isDisabled(), true)
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-CAP-37: Same person as… in Admin → People links a name not in Azure DevOps to the Azure DevOps name', async () => {
  const onGit = joinerOnGit()
  const { page, context, errors } = await openPage(app, { ...joinerInit, ...onGit })
  await navigate(page, 'People & access')
  await page.locator('.people-table').waitFor()
  await page.locator('.people-table tr[data-row-key="Joy Example"]').getByText(`Active since January 1, ${year}`, { exact: false }).waitFor()
  await toggleFilter(page, 'Status', 'Not in Azure DevOps')
  const drawer = await openPerson(page, 'Example, Joy')
  await drawer.getByRole('button', { name: 'Same person as…', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Same person as… Example, Joy' })
  await dialog.getByLabel('Azure DevOps name').selectOption('Joy Example')
  await dialog.getByRole('button', { name: 'Link to Joy Example', exact: true }).click()
  await drawer.waitFor({ state: 'detached' })
  await page.locator('.people-table tr[data-row-key="Example, Joy"]').waitFor({ state: 'detached' })
  await page.locator('.people-table tr[data-row-key="Joy Example"]').getByText(`Active since December 1, ${year}`, { exact: false }).waitFor()
  assert.equal(JSON.parse(onGit.git.repo.read('setup/people.json')).resourceProfiles['Joy Example'].joinedOn, `${year}-12-01`, 'saved to Git at once (PAL-04)')
  assert.deepEqual(errors, [])
  await context.close()
})

// CAP-71, CAP-72 (TC-CAP-37 UAT): everyone in the team. Against a mocked dev.azure.com (read only): the Time Writing team
// lists Ada (a month Task with an Original Estimate of 120 h, above 50 % of her available hours, CAP-85), Ben (no Time Writing at all) and Nia (Time tracking started on the
// first of next month, no Tasks). Ben is listed with the full month, highlighted as "Planning not completed" and counted in
// the tile; the Status filter shows only him; Nia is not listed before her start and is from it. Synthetic data only;
// every step waits for what it needs.
test('TC-CAP-37: every team member is listed and a member without planned work is highlighted as Planning not completed', async () => {
  // The 10th of this month: before its Actuals not completed window (CAP-82), whatever the real day.
  const real = new Date(), now = new Date(Date.UTC(real.getUTCFullYear(), real.getUTCMonth(), 10, 12))
  const monthKey = (offset) => { const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1)); return date.toISOString().slice(0, 7) }
  const label = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  const person = (name) => ({ displayName: name, uniqueName: `${name.split(' ')[0].toLowerCase()}@example.com` })
  const raw = (id, type, title, parent, fields = {}) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Quality', 'System.WorkItemType': type, 'System.Title': title, 'System.State': 'Active', 'System.AreaPath': 'Quality', 'System.IterationPath': 'Quality\\PI 1', ...(parent ? { 'System.Parent': parent } : {}), ...fields } })
  const world = [raw(100, 'Epic', 'Quality stream'), raw(200, 'Feature', 'Core platform', 100), raw(201, 'User Story', 'Core platform - Time Writing', 200),
    raw(202, 'Task', `${label} | Core platform`, 201, { 'System.AssignedTo': person(ada), 'Microsoft.VSTS.Scheduling.OriginalEstimate': 120 })]
  const members = [ada, 'Ben Example', 'Nia Example'].map((name) => ({ identity: person(name) }))
  const route = (route) => {
    const request = route.request(), path = decodeURIComponent(new URL(request.url()).pathname)
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
    if (/\/teams\/[^/]+\/members/.test(path)) return json({ value: members })
    if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Quality', includeChildren: true }] })
    if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: [{ target: { id: 100 } }] })
    if (path.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: world.filter((entry) => ids.includes(entry.id)) }) }
    if (path.endsWith('/_apis/wit/wiql')) {
      const query = JSON.parse(request.postData() ?? '{}').query ?? ''
      const one = /\[System\.Parent\] = (\d+)/.exec(query), many = /\[System\.Parent\] IN \(([\d,\s]+)\)/.exec(query)
      const parents = one ? [Number(one[1])] : (many?.[1] ?? '').split(',').map(Number), after = Number(/\[System\.Id\] > (\d+)/.exec(query)?.[1] ?? 0)
      return json({ workItems: world.filter((entry) => parents.includes(entry.fields['System.Parent']) && entry.id > after).map((entry) => ({ id: entry.id })) })
    }
    return json({ value: [] })
  }
  const cloud = { id: 'tw', url: 'https://dev.azure.com/example/Quality/_backlogs/backlog/Team%20A/Epics', token: 'x'.repeat(52), reason: 'Time Writing', role: 'time-tracking', showInMenu: true, creatorEmail: 'ada@example.com' }
  const fixture = { ...seedState, resourceProfiles: { 'Nia Example': { joinedOn: `${monthKey(1)}-01` } }, capacitySettings: { defaultJoinedOn: '2020-01-01' } }
  const { page, context, errors } = await openPage(app, { roles: true, init: ({ list, data }) => {
    if (sessionStorage.getItem('team-capacity-fixture')) return
    localStorage.setItem('demand-planning-work-email-v1', 'ada@example.com')
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(list))
    localStorage.setItem('demand-planning-mvp-v1', JSON.stringify(data))
    sessionStorage.setItem('team-capacity-fixture', 'loaded')
  }, initArg: { list: [cloud], data: fixture } })
  await context.route('https://dev.azure.com/**', route)
  await page.clock.setFixedTime(now)
  const guide = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(guide, () => guide.getByRole('button', { name: 'Close', exact: true }).last().click())
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await navigate(page, 'Team Capacity')
  await chooseMonth(page, monthKey(0))
  const rowOf = (name) => page.getByRole('row').filter({ has: page.getByRole('cell', { name, exact: true }) })
  const ben = rowOf('Ben Example'), adaRow = rowOf(ada), nia = rowOf('Nia Example')
  // Ben comes with the team list (read after the start fetch): the full month, no planned work — highlighted.
  await ben.getByRole('cell', { name: 'Planning not completed', exact: true }).waitFor()
  await adaRow.locator('.pill').first().filter({ hasText: /^Capacity$/ }).waitFor()
  assert.equal(await ben.locator('.pill.pill-warning').innerText(), 'Planning not completed')
  const highlight = await ben.evaluate((row) => {
    const swatch = document.createElement('span'); document.body.appendChild(swatch)
    swatch.style.backgroundColor = 'var(--hl-amber-bg)'; const amber = getComputedStyle(swatch).backgroundColor; swatch.remove()
    return { amber, cells: [...new Set([...row.cells].map((cell) => getComputedStyle(cell).backgroundColor))], marked: row.classList.contains('tvl-hl-amber') }
  })
  assert.deepEqual(highlight.cells, [highlight.amber], 'the row in the warning tint, over the stripes')
  assert.equal(highlight.marked, true)
  assert.equal(await adaRow.evaluate((row) => row.classList.contains('tvl-hl-amber')), false, 'planned work: not highlighted')
  await notUpdated(page, 'Planning', 1)
  assert.equal(await nia.count(), 0, 'not listed before her Time tracking started')
  // The Status filter (CAP-84: its Plan options) shows the people whose planning is not updated first and only.
  await toggleFilter(page, 'Status', 'Plan: Planning not completed')
  await adaRow.waitFor({ state: 'detached' })
  assert.equal(await ben.count(), 1)
  await page.getByRole('group', { name: 'Team capacity filters' }).getByRole('button', { name: 'Reset filters' }).click()
  await adaRow.waitFor()
  // Next month: Nia is listed from her start; nobody has planned work yet, so all three are flagged.
  await chooseMonth(page, monthKey(1))
  await nia.getByRole('cell', { name: 'Planning not completed', exact: true }).waitFor()
  await notUpdated(page, 'Planning', 3)
  assert.deepEqual(errors, [])
  await context.close()
})

// KB-241 (TC-CAP-50): Team Capacity fits the window — no sideways scroll of the page at 1280 and 1920 px (nor on a phone),
// the filter bar and the table's toolbar inside the panel and lined up with its title, the eight tiles in two even rows,
// and the utilizations and statuses in the colours of Team overview (Settings bands, Pill tones), in both themes.
test('TC-CAP-50: Team Capacity fits the window at 1280 and 1920 px, with even tiles and utilization colours', async () => {
  // Sam's 300 h on top of 30 h is far above any month's capacity (Overloaded); Ada's 20 h far below (spare).
  const heavy = item(206, 'Task', `April ${year} | Service update review`, 202, sam, 300, 0)
  const fixtureData = { ...data, azureWorkItems: [...items, heavy],
    azureBacklogScope: { ...data.azureBacklogScope, itemKeys: [...data.azureBacklogScope.itemKeys, heavy.key] } }
  const { page, context, errors } = await openPage(app, { width: 1280, roles: true, allFilters: false, ...initial, initArg: { data: fixtureData, epics } })
  await outsideWindow(page)
  await navigate(page, 'Team Capacity')
  await chooseMonth(page, `${year}-04`)
  await page.getByText(`Capacity in April ${year} after`, { exact: false }).waitFor()
  const filters = page.getByRole('group', { name: 'Team capacity filters' })
  await filters.waitFor()
  const layout = () => page.evaluate(() => {
    const panel = document.querySelector('.table-panel').getBoundingClientRect()
    const title = document.querySelector('.table-panel .panel-heading h2').getBoundingClientRect()
    const notice = document.querySelector('.table-panel > .notice')?.getBoundingClientRect()
    const reset = [...document.querySelectorAll('.table-panel [role="group"] button')].find((button) => button.textContent === 'Reset filters').getBoundingClientRect()
    const fields = [...document.querySelectorAll('.table-panel [role="group"] .multi-button')].filter((field) => !field.closest('[data-filter-hidden]')).map((field) => field.getBoundingClientRect())
    const controls = [...document.querySelectorAll('.team-capacity-striped .data-table-controls > *')].map((control) => control.getBoundingClientRect())
    const tiles = [...document.querySelectorAll('.metric-grid > article')].map((tile) => tile.getBoundingClientRect())
    const rows = [...new Set(tiles.map((tile) => Math.round(tile.top)))].map((top) => tiles.filter((tile) => Math.round(tile.top) === top).length)
    return {
      sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      inPanel: [reset, ...fields, ...controls, ...tiles].every((rect) => rect.left >= panel.left - 1 && rect.right <= panel.right + 1),
      // UI-49: the row starts with its fold button (▾), which lines up with the title.
      lined: Math.abs(document.querySelector('.table-panel .filter-bar-fold').getBoundingClientRect().left - title.left) <= 1 && (!notice || Math.abs(notice.left - title.left) <= 1),
      resetOnFieldLine: fields.some((field) => Math.abs(field.bottom - reset.bottom) <= 1 && Math.abs(field.height - reset.height) <= 1),
      controlHeights: controls.filter((rect) => rect.height > 20).map((rect) => Math.round(rect.height)),
      // UI-37: Group by on the filters' line — its pick list with the same vertical middle as a filter field.
      groupByOnFieldLine: (() => { const element = document.querySelector('.team-capacity-striped [role="group"][aria-label="Group the table"] select[aria-label="Group by"]'); if (element.closest('[data-filter-hidden]')) return true /* UI-49: behind More filters */
        const select = element.getBoundingClientRect(), middle = select.top + select.height / 2
        return fields.some((field) => Math.abs(field.top + field.height / 2 - middle) <= 3) && select.left > reset.right && select.right <= panel.right + 1 })(),
      rows, widths: [...new Set(tiles.map((tile) => Math.round(tile.width)))].length,
    }
  })
  for (const width of [1280, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    const shown = await layout()
    assert.equal(shown.sideways, false, `${width} px: no sideways scroll of the page`)
    assert.equal(shown.inPanel, true, `${width} px: filters, Reset filters, the table controls and the tiles stay inside the page`)
    assert.equal(shown.lined, true, `${width} px: the filter bar and the notice line up with the panel title`)
    assert.equal(shown.resetOnFieldLine, true, `${width} px: Reset filters on the fields' line, as tall as a field`)
    assert.equal(shown.groupByOnFieldLine, true, `${width} px: Group by after Reset filters on the filters' line`)
    assert.deepEqual([...new Set(shown.controlHeights)], [36], `${width} px: Column options, the density pick list and Export share one height`)
    assert.deepEqual(shown.rows, [5, 5], `${width} px: ten tiles (CAP-86: Ad-hoc plan and Ad-hoc actual added) in two rows of five`)
    assert.equal(shown.widths, 1, `${width} px: every tile as wide as the others`)
  }
  await page.setViewportSize({ width: 390, height: 900 })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false, '390 px: no sideways scroll of the page')
  await page.setViewportSize({ width: 1280, height: 1000 })
  // The utilizations: ↑ red over the band, ↓ blue under it (Util, as on Team overview); the statuses in their Pill tones.
  const rowOf = (name) => page.locator('.team-capacity-striped').first().getByRole('row').filter({ has: page.getByRole('cell', { name, exact: true }) })
  const tone = async (locator) => locator.evaluate((element) => ({ cls: element.className, text: element.textContent, color: getComputedStyle(element).color }))
  const token = (name) => page.evaluate((name) => { const swatch = document.createElement('span'); swatch.style.color = `var(--${name})`; document.body.append(swatch); const value = getComputedStyle(swatch).color; swatch.remove(); return value }, name)
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme })
    const [samPlan, adaPlan] = [await tone(rowOf(sam).locator('.util').first()), await tone(rowOf(ada).locator('.util').first())]
    assert.equal(samPlan.cls, 'util util-over', `${scheme}: Sam's plan utilization is over the band`)
    assert.match(samPlan.text, /^↑ \d+\.\d$/)
    assert.equal(samPlan.color, await token('danger'), `${scheme}: over in the danger colour`)
    assert.equal(adaPlan.cls, 'util util-spare', `${scheme}: Ada's plan utilization is under the band`)
    assert.match(adaPlan.text, /^↓ \d+\.\d$/)
    assert.equal(adaPlan.color, await token('viz-series-1'), `${scheme}: spare in the series blue`)
    const hint = await tone(tile(page, 'Planned work (h)').locator('small .util'))
    assert.match(hint.cls, /^util util-(over|balanced|spare)$/, 'the tile hint is a utilization in its band')
    assert.equal(hint.color, await token(hint.cls.endsWith('over') ? 'danger' : hint.cls.endsWith('spare') ? 'viz-series-1' : 'success'), `${scheme}: the tile hint keeps its band colour`)
    // CAP-84: the Plan status is the first pill of a row, the Actual status the second.
    assert.equal(await rowOf(sam).locator('.pill').first().getAttribute('class'), 'pill pill-danger', 'Overloaded in the danger pill')
    assert.equal(await text(rowOf(sam).locator('.pill').first()), 'Overloaded')
    assert.equal(await rowOf(ada).locator('.pill').first().getAttribute('class'), 'pill pill-warning', 'Planning not completed (20 h, below 50 % of the available hours) in the warning pill')
    assert.equal(await text(rowOf(ada).locator('.pill').first()), 'Planning not completed')
    assert.equal(await rowOf(ada).locator('.pill').last().getAttribute('class'), 'pill pill-info', 'the Actual status Capacity in the info pill')
    assert.equal(await text(rowOf(ada).locator('.pill').last()), 'Capacity')
  }
  assert.deepEqual(errors, [])
  await context.close()
})

// CAP-80, UI-35, UI-37 (TC-CAP-51): Group by on Team workload — grouped by Role, then Region by default (changed 3 Dec
// 2026), Group by on the filters' line; grouped by Region each group row shows
// its member count and the subtotals of its members under their columns (utilizations from the sums, the statuses empty), the
// groups add up to the Total / team row, groups close and open, and the grouping stays after a reload (the table's view) —
// also a deliberate No grouping, which the default does not replace. No Filter by column: the page's own filter bar is the one filter. Synthetic data only; every step waits on what it needs.
test('TC-CAP-51: Team workload groups by Region with subtotals that add up to the Total / team row, and groups close and open', async () => {
  const lee = 'Lee Example'
  const extra = item(207, 'Task', `April ${year} | Service update tests`, 202, lee, 12, 9)
  const fixtureData = { ...data, azureWorkItems: [...items, extra],
    azureBacklogScope: { ...data.azureBacklogScope, itemKeys: [...data.azureBacklogScope.itemKeys, extra.key] },
    resourceProfiles: { ...data.resourceProfiles, [lee]: { listed: true, region: 'US', role: 'QE' } } }
  const { page, context, errors } = await openPage(app, { width: 1536, roles: true, ...initial, initArg: { data: fixtureData, epics } })
  await outsideWindow(page)
  await navigate(page, 'Team Capacity')
  await chooseMonth(page, `${year}-04`)
  await page.getByText(`Capacity in April ${year} after`, { exact: false }).waitFor()
  const table = page.locator('.team-capacity-striped').first()
  const bar = table.getByRole('group', { name: 'Group the table' })
  const groupBy = bar.getByRole('combobox', { name: 'Group by' })
  await table.getByRole('cell', { name: lee, exact: true }).waitFor()
  // Default: grouped by Role, then Region, the groups open; Group by offers Role, Region, Plan status and Actual status only; no Filter by
  // column (the page's filter bar is the one filter).
  assert.equal(await groupBy.inputValue(), 'role', 'grouped by Role by default')
  assert.equal(await bar.getByRole('combobox', { name: 'Group level 2' }).inputValue(), 'region', 'then by Region by default')
  assert.deepEqual(await table.locator('tr.data-table-group').evaluateAll((rows) => rows.map((row) => row.cells[0].textContent.trim())),
    ['▾ Role: QE 2 rows', '▾ Region: India 1 row', '▾ Region: US 1 row', '▾ Role: QMS 1 row', '▾ Region: US 1 row'], 'Role, then Region within it, open')
  await table.getByRole('cell', { name: sam, exact: true }).waitFor()
  assert.deepEqual(await groupBy.locator('option').allTextContents(), ['No grouping', 'Role', 'Region', 'Plan status', 'Actual status'])
  assert.equal(await table.getByRole('button', { name: 'Filter by column' }).count(), 0, 'no Filter by column')
  await groupBy.selectOption({ label: 'Region' })
  await table.locator('tr.data-table-group').getByRole('button', { name: '▾ Role: QE' }).waitFor({ state: 'detached' })
  await table.locator('tr.data-table-group').nth(1).waitFor()
  // Every row of the table body as { group, cells by column label } (a group row's label cell spans the first columns).
  const read = () => table.evaluate((box) => {
    const labels = [...box.querySelectorAll('thead tr:first-child th')].map((th) => th.querySelector('.sort-button')?.textContent.replace(/ [▴▾]$/, '') ?? '')
    return [...box.querySelectorAll('tbody > tr')].map((row) => {
      const cells = {}; let at = 0
      for (const cell of row.cells) { cells[labels[at]] = cell.textContent.trim(); at += cell.colSpan }
      return { group: row.classList.contains('data-table-group'), total: row.classList.contains('matrix-total'), cells }
    })
  })
  const hourColumns = ['Full capacity (h)', 'PTO (h)', 'Holiday (h)', 'Standard deductions (h)', 'Available (h)', 'Planned work (h)', 'Free / gap (h)', 'Actual work (h)', 'Actual free (h)']
  const check = (rows) => {
    const groups = [], total = rows.find((row) => row.total)
    for (const row of rows.filter((entry) => !entry.total)) if (row.group) groups.push({ row, members: [] }); else groups.at(-1).members.push(row)
    assert.deepEqual(groups.map(({ row, members }) => [row.cells['Team member'], members.map((member) => member.cells['Team member'])]),
      [['▾ Region: India 1 row', [ada]], ['▾ Region: US 2 rows', [lee, sam]]], 'India, then US; each with its count, the members under it')
    const sum = (list, label) => list.reduce((hours, row) => hours + Number(row.cells[label]), 0)
    for (const { row, members } of groups) {
      for (const label of hourColumns) assert.ok(Math.abs(Number(row.cells[label]) - sum(members, label)) < 1e-9, `${row.cells['Team member']}: ${label} is the sum of its members`)
      assert.equal(row.cells['Plan utilization (%)'], utilText(sum(members, 'Planned work (h)') / sum(members, 'Available (h)') * 100), 'plan utilization from the sums')
      assert.equal(row.cells['Actual utilization (%)'], utilText(sum(members, 'Actual work (h)') / sum(members, 'Available (h)') * 100), 'actual utilization from the sums')
      assert.deepEqual([row.cells['Plan status'], row.cells['Actual status']], ['', ''], 'no status in a group row')
    }
    for (const label of hourColumns) assert.ok(Math.abs(Number(total.cells[label]) - groups.reduce((hours, { row }) => hours + Number(row.cells[label]), 0)) < 1e-9, `the groups add up to the Total / team ${label}`)
  }
  check(await read())
  // The subtotal utilizations in the colours of the cells (Util): a band class on each.
  assert.equal(await table.locator('tr.data-table-group .util').count(), 4)
  // Close and open one group; Collapse all leaves the group rows with their subtotals; Expand all brings the rows back.
  const us = table.locator('tr.data-table-group').getByRole('button', { name: '▾ Region: US' })
  await us.click()
  await table.getByRole('cell', { name: lee, exact: true }).waitFor({ state: 'detached' })
  assert.equal(await table.locator('tr.data-table-group').getByRole('button', { name: '▸ Region: US' }).getAttribute('aria-expanded'), 'false')
  await table.locator('tr.data-table-group').getByRole('button', { name: '▸ Region: US' }).click()
  await table.getByRole('cell', { name: lee, exact: true }).waitFor()
  await bar.getByRole('button', { name: 'Collapse all' }).click()
  await table.getByRole('cell', { name: ada, exact: true }).waitFor({ state: 'detached' })
  assert.equal(await table.locator('tbody tr:not(.data-table-group):not(.matrix-total)').count(), 0, 'only the group rows and the Total row')
  assert.equal(await table.locator('tr.data-table-group').count(), 2)
  await bar.getByRole('button', { name: 'Expand all' }).click()
  await table.getByRole('cell', { name: sam, exact: true }).waitFor()
  check(await read())
  // The grouping is part of the table's view: kept after a reload; No grouping brings the plain list back.
  await page.reload()
  await navigate(page, 'Team Capacity')
  await chooseMonth(page, `${year}-04`)
  await table.locator('tr.data-table-group').nth(1).waitFor()
  assert.equal(await groupBy.inputValue(), 'region')
  await groupBy.selectOption({ label: 'No grouping' })
  await table.locator('tr.data-table-group').first().waitFor({ state: 'detached' })
  await table.getByRole('cell', { name: lee, exact: true }).waitFor()
  // A deliberate No grouping is kept: after a reload the plain list, not the default Role / Region.
  await page.reload()
  await navigate(page, 'Team Capacity')
  await chooseMonth(page, `${year}-04`)
  await table.getByRole('cell', { name: lee, exact: true }).waitFor()
  assert.equal(await groupBy.inputValue(), '', 'No grouping kept after a reload')
  assert.equal(await table.locator('tr.data-table-group').count(), 0)
  assert.deepEqual(errors, [])
  await context.close()
})

// CAP-82, CAP-83, UI-36 (TC-CAP-53): Actuals not completed — Sam (12 of 30 h planned, 40 %) is below the default 50 %
// in April's window (from 24 April until the actuals closure on 4 May): his Actual status pill (CAP-84), his actual-hours block in
// amber, the Actuals half of the Not completed tile counts him; before the window nothing of it shows ("—" with the
// window). The threshold is changed from the ⚙ of the Actual work tile: at 60 % the team (27 of 50 h, 54 %) is behind
// too and the tile turns amber; at 30 % nobody is. The pair tile is as wide and as tall as its row neighbours.
// Synthetic data; the days are fixed with the page clock; every step waits on what it needs.
test('TC-CAP-53: Actuals not completed in its window — the pill, the amber actual-hours block and tile, the split tile, and the threshold from the Actual work tile', async () => {
  const { page, context, errors } = await openPage(app, { width: 1280, roles: true, ...initial })
  const table = page.locator('.team-capacity-striped').first()
  const rowOf = (name) => table.getByRole('row').filter({ has: page.getByRole('cell', { name, exact: true }) })
  const actualTile = tile(page, 'Actual work (h)')
  const blockOf = (name) => rowOf(name).locator('td.band-tint').evaluateAll((cells) => cells.map((cell) => cell.className.replace(/align-right ?/, '').trim()))
  // Before the window (20 April): no Actuals not completed anywhere; the Actuals half says when it is checked.
  await page.clock.setFixedTime(new Date(Date.UTC(year, 3, 20, 12)))
  await navigate(page, 'Team Capacity')
  await chooseMonth(page, `${year}-04`)
  await rowOf(sam).getByRole('cell', { name: 'Capacity', exact: true }).waitFor()
  await page.getByRole('group', { name: new RegExp(`^Not completed \\(people\\): Actuals, — \\(Actuals not completed is checked from April 24, ${year} until May 4, ${year}\\)$`) }).waitFor()
  assert.equal(await table.getByText('Actuals not completed', { exact: true }).count(), 0)
  // In the window (28 April): Sam is flagged — pill, amber block of his three actual-hours cells and his Actual status; Ada (75 %) is not.
  await page.clock.setFixedTime(new Date(Date.UTC(year, 3, 28, 12)))
  await chooseMonth(page, `${year}-05`)
  await chooseMonth(page, `${year}-04`)
  await rowOf(sam).getByRole('cell', { name: 'Actuals not completed', exact: true }).waitFor()
  assert.equal(await rowOf(sam).locator('.pill').last().getAttribute('class'), 'pill pill-warning', 'the Actual status pill')
  assert.deepEqual(await blockOf(sam), ['band-tint band-tint-warning', 'band-tint band-tint-warning', 'band-tint band-tint-warning', 'band-tint band-tint-warning'], 'Actual work, Actual utilization, Actual free and Actual status (CAP-84) in amber')
  assert.deepEqual(await blockOf(ada), [], 'spare and updated: no tint')
  await notUpdated(page, 'Actuals', 1)
  await notUpdated(page, 'Planning', 2) // CAP-85: Ada and Sam plan below 50 % of their available hours
  assert.equal(await actualTile.getAttribute('data-band'), 'spare', 'the team at 54 % of its plan: not behind; its actual utilization is spare')
  // Colours: the tint is the amber token, the utilization on it keeps the readable band text colour.
  const colours = await rowOf(sam).evaluate((row) => {
    const swatch = document.createElement('span'); document.body.append(swatch)
    const token = (name) => { swatch.style.backgroundColor = `var(--${name})`; return getComputedStyle(swatch).backgroundColor }
    const amber = token('hl-amber-bg'); swatch.remove()
    return { amber, cells: [...row.querySelectorAll('td.band-tint')].map((cell) => getComputedStyle(cell).backgroundColor) }
  })
  assert.deepEqual([...new Set(colours.cells)], [colours.amber], 'the block in the amber tint, over the stripes')
  // The threshold from the ⚙ of the Actual work tile: 60 % — the team is behind too, the tile turns amber.
  const setThreshold = async (value) => {
    await actualTile.getByRole('button', { name: 'Change Utilization bands', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Utilization bands', exact: true })
    await dialog.getByLabel('Actuals not completed below (% of plan)').fill(String(value))
    await dialog.getByRole('button', { name: 'Save Utilization bands', exact: true }).click()
    await dialog.getByText('Utilization bands saved here.', { exact: false }).waitFor()
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'detached' })
  }
  await setThreshold(60)
  await page.waitForFunction(() => document.querySelector('.metric-grid article[data-band="warning"]')?.textContent.includes('Actual work (h)'))
  assert.match(await text(actualTile.locator('small')), /^Actuals not completed · /)
  const tint = await actualTile.evaluate((tile) => { const swatch = document.createElement('span'); document.body.append(swatch); swatch.style.backgroundColor = 'var(--hl-amber-bg)'; const amber = getComputedStyle(swatch).backgroundColor; swatch.remove(); return { amber, own: getComputedStyle(tile).backgroundColor } })
  assert.equal(tint.own, tint.amber, 'the Actual work tile in the amber tint')
  // 30 %: nobody is behind any more.
  await setThreshold(30)
  await rowOf(sam).getByRole('cell', { name: 'Capacity', exact: true }).waitFor()
  await notUpdated(page, 'Actuals', 0)
  assert.equal(await actualTile.getAttribute('data-band'), 'spare')
  // The split tile is the size of its row neighbours at 1280 and 1920 px, and fits at 390 px.
  for (const width of [1280, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    const boxes = await page.locator('.metric-grid > article').evaluateAll((tiles) => tiles.map((tile) => { const box = tile.getBoundingClientRect(); return { pair: tile.classList.contains('metric-pair'), top: Math.round(box.top), width: box.width, height: box.height } }))
    const pair = boxes.find((box) => box.pair), row = boxes.filter((box) => box.top === pair.top && !box.pair)
    assert.equal(row.length, 4, `${width} px: the pair tile in a row of five (CAP-86: ten tiles)`)
    for (const other of row) {
      assert.ok(Math.abs(other.width - pair.width) <= 1, `${width} px: as wide as its neighbours`)
      assert.ok(Math.abs(other.height - pair.height) <= 1, `${width} px: as tall as its neighbours`)
    }
  }
  await page.setViewportSize({ width: 390, height: 900 })
  assert.equal(await page.locator('.metric-pair').evaluate((tile) => tile.scrollWidth <= tile.clientWidth + 1 && [...tile.querySelectorAll('.metric-pair-part')].every((part) => part.getBoundingClientRect().right <= tile.getBoundingClientRect().right + 1)), true, '390 px: nothing runs out of the tile')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false, '390 px: no sideways scroll')
  assert.deepEqual(errors, [])
  await context.close()
})

// CAP-84 (TC-CAP-54, TC-CAP-55 UAT): Plan status and Actual status in two columns. In April (outside the Actuals not
// updated window) Ada has 20 h planned and Sam 30 h of 176 h available (11 % and 17 %): both below the default 50 % —
// Planning not completed — and both spare on their actual hours (Capacity). At 15 % (set from the ⚙ of the Actual work
// tile, with the Utilization bands) only Ada is; Sam's Plan status is the band (Capacity). The Status filter's Plan and
// Actual options narrow by each status; Group by offers both. Synthetic data; every step waits on what it needs.
test('TC-CAP-55: Plan status and Actual status in two columns, Planning not completed below its threshold, one Status filter for both', async () => {
  const { page, context, errors } = await openPage(app, { width: 1280, roles: true, ...initial })
  await outsideWindow(page)
  await navigate(page, 'Team Capacity')
  await chooseMonth(page, `${year}-04`)
  const table = page.locator('.team-capacity-striped').first()
  const rowOf = (name) => table.getByRole('row').filter({ has: page.getByRole('cell', { name, exact: true }) })
  const statuses = (name) => rowOf(name).locator('.pill').allTextContents()
  await rowOf(ada).locator('.pill').nth(1).waitFor()
  const headers = await table.locator('thead tr:first-child th').evaluateAll((cells) => cells.map((cell) => cell.querySelector('.sort-button')?.textContent.replace(/ [▴▾]$/, '') ?? ''))
  assert.equal(headers.indexOf('Plan status'), headers.indexOf('Free / gap (h)') + 1, 'Plan status after the plan figures')
  assert.equal(headers.indexOf('Actual status'), headers.indexOf('Actual free (h)') + 1, 'Actual status after the actual figures')
  assert.equal(headers.includes('Status'), false, 'no single Status column any more')
  assert.deepEqual(await statuses(ada), ['Planning not completed', 'Capacity'])
  assert.deepEqual(await statuses(sam), ['Planning not completed', 'Capacity'])
  // 15 %: Ada (11 %) still below, Sam (17 %) not — his Plan status is the band of his plan utilization.
  await tile(page, 'Actual work (h)').getByRole('button', { name: 'Change Utilization bands', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Utilization bands', exact: true })
  await dialog.getByLabel('Planning not completed below (% of available)').fill('15')
  await dialog.getByRole('button', { name: 'Save Utilization bands', exact: true }).click()
  await dialog.getByText('Utilization bands saved here.', { exact: false }).waitFor()
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'detached' })
  await rowOf(sam).locator('.pill').first().filter({ hasText: /^Capacity$/ }).waitFor()
  assert.deepEqual(await statuses(ada), ['Planning not completed', 'Capacity'])
  // The Status filter: a Plan option keeps only Ada; adding an Actual option keeps the people with both.
  await toggleFilter(page, 'Status', 'Plan: Planning not completed')
  await rowOf(sam).waitFor({ state: 'detached' })
  assert.equal(await rowOf(ada).count(), 1)
  await toggleFilter(page, 'Status', 'Actual: Overloaded')
  await rowOf(ada).waitFor({ state: 'detached' })
  await page.getByRole('group', { name: 'Team capacity filters' }).getByRole('button', { name: 'Reset filters' }).click()
  await rowOf(sam).waitFor()
  // Group by the Actual status: both under Capacity.
  const groupBy = table.getByRole('group', { name: 'Group the table' }).getByRole('combobox', { name: 'Group by' })
  await groupBy.selectOption({ label: 'Actual status' })
  await table.locator('tr.data-table-group').getByRole('button', { name: '▾ Actual status: Capacity' }).waitFor()
  assert.deepEqual(errors, [])
  await context.close()
})

// UI-38: an open filter list is never cut off by its panel — with no rows left (the panel at its shortest) the Status
// list shows whole, its last option visible and on top, over the Insights panel below.
test('TC-UI-34: a filter list opened over a short or empty table is shown whole, not cut off by the panel', async () => {
  const { page, context, errors } = await openPage(app, { width: 1440, roles: true, ...initial })
  await outsideWindow(page)
  await navigate(page, 'Team Capacity')
  await chooseMonth(page, `${year}-04`)
  await page.locator('.team-capacity-striped').first().waitFor()
  await toggleFilter(page, 'Status', 'Actual: Overloaded')
  await toggleFilter(page, 'Status', 'Plan: Planning not completed')
  await page.getByText('No people match the selected filters.').first().waitFor()
  await page.getByRole('button', { name: /^Status: / }).click()
  const list = page.getByRole('listbox', { name: 'Status', exact: true })
  await list.waitFor()
  const last = list.getByRole('checkbox').last()
  await last.scrollIntoViewIfNeeded()
  const seen = await list.evaluate((element) => {
    const options = [...element.querySelectorAll('input[type="checkbox"]')], box = element.getBoundingClientRect()
    const panel = element.closest('.panel').getBoundingClientRect()
    const shown = options.map((option) => { const r = option.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return element.contains(hit) })
    return { shown, below: box.bottom > panel.bottom, overflow: getComputedStyle(element.closest('.panel')).overflowY }
  })
  assert.ok(seen.below, 'the list reaches past the short panel (the case that was cut off)')
  assert.equal(seen.overflow, 'visible', 'the panel lets the open list out')
  // Every option of the list can be seen and clicked (on top of what follows), the last one included.
  for (let at = 0; at < seen.shown.length; at += 1) {
    await list.getByRole('checkbox').nth(at).scrollIntoViewIfNeeded()
    assert.equal(await list.getByRole('checkbox').nth(at).evaluate((option) => { const r = option.getBoundingClientRect(); return option.closest('[role="listbox"]').contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) }), true, `option ${at + 1} visible`)
  }
  await last.click()
  assert.equal(await last.isChecked(), true)
  // Closed again, the panel scrolls its overflow as before.
  await page.keyboard.press('Escape')
  await list.waitFor({ state: 'detached' })
  assert.equal(await page.locator('.table-panel').filter({ has: page.getByRole('group', { name: 'Team capacity filters' }) }).evaluate((panel) => getComputedStyle(panel).overflowY), 'auto')
  assert.deepEqual(errors, [])
  await context.close()
})
