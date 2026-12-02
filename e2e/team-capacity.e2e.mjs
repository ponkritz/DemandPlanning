import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { defaultPolicy, serializeAccess } from '../src/access.ts'
import { seedState } from '../src/seed.ts'
import { connectionPresets } from '../src/connectionPresets.ts'
import { navigate, openPage, openPerson, openSection, startApp, toggleFilter } from './helpers.mjs'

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
const tile = (page, label) => page.locator('.metric-grid article').filter({ has: page.getByText(label, { exact: true }) })
const checkTile = (page, label, expected) => tile(page, label).getByText(String(expected), { exact: true }).waitFor()
const chooseMonth = (page, key) => page.locator('header.topbar input[aria-label="Month"]').fill(key)

test('TC-CAP-37: Team Capacity filters reconcile Task hours and show each member’s shared deductions after reload', async t => {
  const { page, context, errors } = await openPage(app, { roles: true, ...initial })
  await openSection(page, 'Capacity & time', 'Capacity')
  await page.getByRole('button', { name: 'Edit capacity settings…', exact: true }).click()
  const form = page.getByRole('dialog')
  await form.getByLabel('Travel (h)').fill('3')
  await form.getByLabel('Breaks (h)').fill('1.5')
  await form.getByLabel('Meetings (h)').fill('0.5')
  await form.getByRole('button', { name: 'Save capacity settings' }).click()
  await page.getByText('Travel 3 h · Breaks 1.5 h · Meetings 0.5 h', { exact: true }).waitFor()
  await t.waitFor(async () => assert.equal(await page.evaluate(() => new Promise(resolve => {
    const open = indexedDB.open('demand-planning-data-v1')
    open.onsuccess = () => {
      const read = open.result.transaction('snapshots').objectStore('snapshots').get('current')
      read.onsuccess = () => { open.result.close(); resolve(read.result?.capacitySettings?.teamCapacityDeductions?.travel === 3) }
    }
  })), true), { timeout: 15000 })
  // CAP-74, CAP-75: Team Capacity takes the standard deductions off when the default calculation profile does — v3.
  await page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Calculation profiles' }).click()
  const v3 = page.getByRole('table', { name: 'Calculation profiles' }).locator('tbody tr', { hasText: 'v3 — Current with standard deductions' })
  await v3.getByRole('button', { name: 'Make default' }).click()
  await v3.getByText('Default', { exact: false }).first().waitFor()
  await t.waitFor(async () => assert.equal(await page.evaluate(() => new Promise(resolve => {
    const open = indexedDB.open('demand-planning-data-v1')
    open.onsuccess = () => {
      const read = open.result.transaction('snapshots').objectStore('snapshots').get('current')
      read.onsuccess = () => { open.result.close(); resolve(read.result?.capacitySettings?.defaultProfileId === 'current-v3-deductions') }
    }
  })), true), { timeout: 15000 })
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
    'Total / team', '', '', '', String(gross), '0', '0', '10', String(net), '50', String(Math.round(50 / net * 1000) / 10),
    String(net - 50), '27', String(Math.round(27 / net * 1000) / 10), String(net - 27), '',
  ])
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
  for (const [label, option, plan, actual] of [['Stream', 'Platform', 20, 15], ['Product owner', 'Jo Example', 30, 12]]) {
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
  assert.equal(await page.getByRole('button', { name: 'Edit capacity settings…', exact: true }).count(), 0)
  await context.close()
})

// CAP-66 (changed 1 Dec 2026): alternating row shades in both themes, after sorting and filtering; the Total row keeps its own.
test('TC-CAP-37: Team Capacity stripes follow displayed rows in both themes and preserve totals', async () => {
  // A second Task for Ada makes both tables exercise the alternate row.
  const extra = item(106, 'Task', `April ${year} | Verification`, 102, ada, 3, 1)
  const fixtureData = { ...data, azureWorkItems: [...items, extra],
    azureBacklogScope: { ...data.azureBacklogScope, itemKeys: [...data.azureBacklogScope.itemKeys, extra.key] } }
  const { page, context, errors } = await openPage(app, { roles: true, ...initial, initArg: { data: fixtureData, epics } })
  await navigate(page, 'Team Capacity')
  const filters = page.getByRole('group', { name: 'Team capacity filters' })
  await chooseMonth(page, `${year}-04`)
  await page.getByText(`Capacity in April ${year} after`, { exact: false }).waitFor()
  const sheets = page.locator('.team-capacity-striped')
  const workload = sheets.first()
  const taskA = `April ${year} | Core`, taskB = extra.title

  async function checkColors(table, expectedNames, withTotal) {
    await page.mouse.move(1, 1)
    const result = await table.evaluate(container => {
      const swatch = document.createElement('span')
      container.appendChild(swatch)
      const token = name => { swatch.style.backgroundColor = `var(--${name})`; return getComputedStyle(swatch).backgroundColor }
      const colors = [token('surface'), token('surface-2')]
      swatch.remove()
      const rows = [...container.querySelectorAll('tbody > tr')].map(row => ({
        name: row.cells[0].textContent,
        backgrounds: [...new Set([...row.cells].map(cell => getComputedStyle(cell).backgroundColor))],
        total: row.classList.contains('matrix-total'),
      }))
      return { colors, rows }
    })
    const rows = result.rows.filter(row => !row.total)
    assert.deepEqual(rows.map(row => row.name), expectedNames)
    assert.notEqual(...result.colors)
    rows.forEach((row, index) => assert.deepEqual(row.backgrounds, [result.colors[index % 2]], row.name))
    const totals = result.rows.filter(row => row.total)
    assert.equal(totals.length, withTotal ? 1 : 0)
    if (withTotal) assert.deepEqual(totals[0].backgrounds, [result.colors[1]], 'totals keep the summary surface')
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
const joinerInit = { init: ({ data, epics, access }) => {
  if (!sessionStorage.getItem('team-capacity-fixture')) {
    localStorage.setItem('demand-planning-mvp-v1', JSON.stringify(data))
    localStorage.setItem('demand-planning-epic-setup-v1', JSON.stringify(epics))
    if (access) localStorage.setItem('demand-planning-access-v1', access)
    sessionStorage.setItem('team-capacity-fixture', 'loaded')
  }
} }

test('TC-CAP-37: a joiner saved under another name is counted from the default until Same person as… links the profile', async () => {
  const { page, context, errors } = await openPage(app, { roles: true, ...joinerInit, initArg: { data: joinerData, epics } })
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
  const { page, context, errors } = await openPage(app, { roles: true, ...joinerInit, initArg: { data: joinerData, epics } })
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
  assert.deepEqual(errors, [])
  await context.close()
})

// CAP-71, CAP-72 (TC-CAP-37 UAT): everyone in the team. Against a mocked dev.azure.com (read only): the Time Writing team
// lists Ada (a month Task with an Original Estimate), Ben (no Time Writing at all) and Nia (Time tracking started on the
// first of next month, no Tasks). Ben is listed with the full month, highlighted as "Planning not updated" and counted in
// the tile; the Status filter shows only him; Nia is not listed before her start and is from it. Synthetic data only;
// every step waits for what it needs.
test('TC-CAP-37: every team member is listed and a member without planned work is highlighted as Planning not updated', async () => {
  const now = new Date()
  const monthKey = (offset) => { const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1)); return date.toISOString().slice(0, 7) }
  const label = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  const person = (name) => ({ displayName: name, uniqueName: `${name.split(' ')[0].toLowerCase()}@example.com` })
  const raw = (id, type, title, parent, fields = {}) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Quality', 'System.WorkItemType': type, 'System.Title': title, 'System.State': 'Active', 'System.AreaPath': 'Quality', 'System.IterationPath': 'Quality\\PI 1', ...(parent ? { 'System.Parent': parent } : {}), ...fields } })
  const world = [raw(100, 'Epic', 'Quality stream'), raw(200, 'Feature', 'Core platform', 100), raw(201, 'User Story', 'Core platform - Time Writing', 200),
    raw(202, 'Task', `${label} | Core platform`, 201, { 'System.AssignedTo': person(ada), 'Microsoft.VSTS.Scheduling.OriginalEstimate': 40 })]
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
  const guide = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(guide, () => guide.getByRole('button', { name: 'Close', exact: true }).last().click())
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await navigate(page, 'Team Capacity')
  await chooseMonth(page, monthKey(0))
  const rowOf = (name) => page.getByRole('row').filter({ has: page.getByRole('cell', { name, exact: true }) })
  const ben = rowOf('Ben Example'), adaRow = rowOf(ada), nia = rowOf('Nia Example')
  // Ben comes with the team list (read after the start fetch): the full month, no planned work — highlighted.
  await ben.getByRole('cell', { name: 'Planning not updated', exact: true }).waitFor()
  await adaRow.getByRole('cell', { name: 'Capacity', exact: true }).waitFor()
  assert.equal(await ben.locator('.pill.pill-warning').innerText(), 'Planning not updated')
  const highlight = await ben.evaluate((row) => {
    const swatch = document.createElement('span'); document.body.appendChild(swatch)
    swatch.style.backgroundColor = 'var(--hl-amber-bg)'; const amber = getComputedStyle(swatch).backgroundColor; swatch.remove()
    return { amber, cells: [...new Set([...row.cells].map((cell) => getComputedStyle(cell).backgroundColor))], marked: row.classList.contains('tvl-hl-amber') }
  })
  assert.deepEqual(highlight.cells, [highlight.amber], 'the row in the warning tint, over the stripes')
  assert.equal(highlight.marked, true)
  assert.equal(await adaRow.evaluate((row) => row.classList.contains('tvl-hl-amber')), false, 'planned work: not highlighted')
  await checkTile(page, 'Planning not updated (people)', 1)
  assert.equal(await nia.count(), 0, 'not listed before her Time tracking started')
  // The Status filter shows the people whose planning is not updated first and only.
  await toggleFilter(page, 'Status', 'Planning not updated')
  await adaRow.waitFor({ state: 'detached' })
  assert.equal(await ben.count(), 1)
  await page.getByRole('group', { name: 'Team capacity filters' }).getByRole('button', { name: 'Reset filters' }).click()
  await adaRow.waitFor()
  // Next month: Nia is listed from her start; nobody has planned work yet, so all three are flagged.
  await chooseMonth(page, monthKey(1))
  await nia.getByRole('cell', { name: 'Planning not updated', exact: true }).waitFor()
  await checkTile(page, 'Planning not updated (people)', 3)
  assert.deepEqual(errors, [])
  await context.close()
})
