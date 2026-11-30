import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { defaultPolicy, serializeAccess } from '../src/access.ts'
import { seedState } from '../src/seed.ts'
import { navigate, openPage, openSection, startApp, toggleFilter } from './helpers.mjs'

let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const scope = { organization: 'ALMP-ORG-MSTP01', project: 'Patient Safety and Quality', team: 'InD Quality' }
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
]
const data = { ...seedState, azureWorkItems: items, azureBacklogScope: { ...scope, itemKeys: items.map(i => i.key), areaPaths: [], fetchedAt: stamp, sample: true },
  resourceProfiles: { [ada]: { listed: true, region: 'India', role: 'QE' }, [sam]: { listed: true, region: 'US', role: 'QMS' } },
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
  await page.reload()
  await navigate(page, 'Team Capacity')
  await page.getByRole('heading', { name: 'Team workload' }).waitFor()
  const filters = page.getByRole('group', { name: 'Team capacity filters' })
  await filters.getByLabel('Year', { exact: true }).selectOption(String(year))
  await filters.getByLabel('Quarter', { exact: true }).selectOption('1')
  await filters.getByLabel('Quarter', { exact: true }).selectOption('2')
  assert.equal(await filters.getByLabel('Month', { exact: true }).inputValue(), '4')
  await checkTile(page, 'Planned work (h)', 50)
  await checkTile(page, 'Actual work (h)', 27)
  await checkTile(page, 'Standard deductions (h)', 10)
  const gross = Number(await tile(page, 'Full capacity (h)').locator('strong').innerText())
  await checkTile(page, 'Available (h)', gross - 10)
  const total = page.getByRole('row').filter({ has: page.getByRole('cell', { name: 'Total / team', exact: true }) })
  const net = gross - 10
  assert.deepEqual(await total.getByRole('cell').allTextContents(), [
    'Total / team', '', '', String(gross), '0', '0', '10', String(net), '50', `${(50 / net * 100).toFixed(1)}%`,
    String(net - 50), '27', `${(27 / net * 100).toFixed(1)}%`, String(net - 27), '',
  ])
  const reset = () => filters.getByRole('button', { name: 'Reset filters' }).click()
  for (const [label, option, planned] of [['Region', 'India', 20], ['Role', 'QMS', 30], ['Team member', ada, 20]]) {
    await toggleFilter(page, label, option)
    await checkTile(page, 'Planned work (h)', planned)
    await checkTile(page, 'Standard deductions (h)', 5)
    if (label === 'Team member') {
      await page.getByRole('heading', { name: `${ada} · Time Writing` }).waitFor()
      const task = page.getByRole('row').filter({ has: page.getByRole('cell', { name: `April ${year} | Core`, exact: true }) })
      assert.deepEqual(await task.getByRole('cell').allTextContents(), [`April ${year} | Core`, '100', '101', '102', 'work', '20', '15'])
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
  await filters.getByLabel('Month', { exact: true }).selectOption('5')
  await checkTile(page, 'Planned work (h)', 5)
  await filters.getByLabel('Year', { exact: true }).selectOption(String(year - 1))
  await filters.getByLabel('Month', { exact: true }).selectOption('4')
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
