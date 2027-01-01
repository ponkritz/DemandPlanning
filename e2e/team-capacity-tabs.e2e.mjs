import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { seedState } from '../src/seed.ts'
import { connectionPresetsFixture as connectionPresets } from '../tests/fixtures/connectionPresets.mjs'
import { menuOf, openPage, openTeamMembers, rolesFile, startApp } from './helpers.mjs'

// PGB-41…PGB-43 against a mocked GitHub, synthetic data only: a co-owner of Team Capacity adds a tab, which shows after
// Team Capacity's own content, saved in builtin-page-tabs.json with a hidden tab page naming Team Capacity (TC-PGB-33,
// UAT); someone who is not a co-owner sees the tab but cannot add one. Every step waits for what it needs (a dialog, a
// write, a text), never for a time (CI-12). E2E_SHOTS=<folder>: the screenshots of the pop-up and of the page with its tab.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const shots = process.env.E2E_SHOTS || ''
const year = new Date().getUTCFullYear()
const preset = connectionPresets.find((entry) => entry.key === 'time-writing-cloud')
const scope = { organization: preset.organization, project: preset.project, team: preset.team }
const stamp = new Date(year, 0, 1).toISOString()
const item = (id, workItemType, title, parentId, assignedTo = '', originalEstimate, completedWork) => ({ ...scope, id, key: String(id), title, workItemType, parentId, assignedTo, originalEstimate, completedWork, state: 'Active', areaPath: '', iterationPath: '', tags: '', url: '', syncedAt: stamp })
const items = [
  item(100, 'Epic', 'Platform'), item(101, 'Feature', 'Core', 100), item(102, 'User Story', 'Core - Time Writing', 101),
  item(103, 'Task', `April ${year} | Core`, 102, 'Ada Example', 120, 90), item(203, 'Task', `April ${year} | Core`, 102, 'Sam Example', 60, 40),
]
const planning = { ...seedState, azureWorkItems: items, azureBacklogScope: { ...scope, itemKeys: items.map((entry) => entry.key), areaPaths: [], fetchedAt: stamp },
  resourceProfiles: { 'Ada Example': { listed: true, region: 'India', role: 'QE' }, 'Sam Example': { listed: true, region: 'US', role: 'QMS' } }, capacitySettings: { defaultJoinedOn: '2020-01-01' } }
const tabsFile = (tabs = []) => JSON.stringify({ schema: 1, kind: 'builtin-page-tabs', pages: { teamcapacity: { owners: ['ada@example.com'], tabs } } })

// The data repository: files by path (text), access.json with everyone in `role`, every write recorded.
async function mockGitHub(context, files, role) {
  const writes = []
  await context.route('https://dev.azure.com/**', (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
  await context.route('https://api.github.com/**', (route) => {
    const request = route.request(), url = new URL(request.url())
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (/^\/repos\/[^/]+\/[^/]+\/branches\/[^/]+$/.test(url.pathname)) return json({ name: 'main' })
    if (url.pathname === '/repos/example/storage') return json({ permissions: { push: true } })
    if (url.pathname === '/repos/example/storage/commits') return json([])
    const match = /^\/repos\/example\/storage\/contents\/(.*)$/.exec(url.pathname)
    if (!match) return json({ message: 'Not Found' }, 404)
    const path = decodeURIComponent(match[1])
    if (request.method() === 'PUT') {
      if (path === '.demand-planning-write-check') return json({ message: 'Invalid request' }, 422)
      const body = JSON.parse(request.postData())
      files[path] = Buffer.from(body.content, 'base64').toString()
      writes.push({ path, data: JSON.parse(files[path]) })
      return json({ content: { sha: `v${writes.length}` }, commit: { html_url: `https://github.com/example/storage/commit/v${writes.length}` } })
    }
    if (path === 'access.json') return json(rolesFile(role))
    const folder = Object.keys(files).filter((file) => file.startsWith(`${path}/`))
    if (folder.length) return json(folder.filter((file) => !file.slice(path.length + 1).includes('/')).map((file) => ({ type: 'file', name: file.slice(path.length + 1), path: file, sha: `s${files[file].length}` })))
    if (files[path] != null) return json({ type: 'file', encoding: 'base64', content: Buffer.from(files[path]).toString('base64'), sha: `s${files[path].length}` })
    return json({ message: 'Not Found' }, 404)
  })
  return writes
}
async function open(files, { role, email, scale } = {}) {
  const { page, context, errors } = await openPage(app, { init: (arg) => { const [mail, extra] = arg; localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' })); localStorage.setItem('demand-planning-git-token-v1', 'test-token'); localStorage.setItem('demand-planning-work-email-v1', mail); if (!sessionStorage.getItem('fixture')) { for (const [key, value] of Object.entries(extra)) localStorage.setItem(key, value); sessionStorage.setItem('fixture', 'loaded') } }, initArg: [email, { 'demand-planning-mvp-v1': JSON.stringify(planning) }], width: 1440, height: 1000, scale })
  const writes = await mockGitHub(context, files, role)
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await openTeamMembers(page)
  await page.locator('input[type="month"][aria-label="Month"]').fill(`${year}-04`)
  await page.getByRole('heading', { name: 'Team workload' }).waitFor()
  return { page, context, errors, writes }
}
// The write a step needs (polled as the mock records it); a safety limit only so that a missing write fails with the paths written.
const waitWrite = async (writes, test) => { const until = Date.now() + 30_000; for (;;) { const found = writes.find(test); if (found) return found; if (Date.now() > until) throw new Error(`no such write; written: ${writes.map((write) => write.path).join(', ')}`); await new Promise((resolve) => setTimeout(resolve, 50)) } }

test('TC-PGB-33: a co-owner of Team Capacity adds a tab — it shows after Team Capacity’s own content, saved in builtin-page-tabs.json; its page is hidden and names Team Capacity', async () => {
  const files = { 'builtin-page-tabs.json': tabsFile() }
  const { page, context, errors, writes } = await open(files, { role: 'People Manager', email: 'ada@example.com', scale: shots ? 2 : undefined })
  const menu = await menuOf(page, 'page Team Capacity')
  assert.equal(await menu.getByRole('menuitem', { name: 'Co-owners…' }).isDisabled(), true, 'only the Tool Owner names the co-owners')
  await menu.getByRole('menuitem', { name: '＋ Add tab…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add a tab' })
  await dialog.getByLabel('Tab name').fill('Leave plans')
  assert.equal(await dialog.getByRole('checkbox', { name: 'Table (Build your own)' }).isChecked(), true, 'the page type as Add page offers it')
  await dialog.getByText('The tab is a page of its own, hidden from the menu').waitFor()
  if (shots) await page.screenshot({ path: `${shots}/team-capacity-add-tab.png` })
  await dialog.getByRole('button', { name: 'Add tab' }).click()
  await dialog.waitFor({ state: 'detached' })
  // The tab row: Team Capacity's own tabs first (CAP-87), then the new tab, which opens.
  const tabs = page.getByRole('tablist', { name: 'Team Capacity tabs' })
  await tabs.getByRole('tab', { name: 'Leave plans', selected: true }).waitFor()
  assert.deepEqual(await tabs.getByRole('tab').allInnerTexts(), ['Overview', 'Team members', 'Workload', 'Streams', 'Plan quality', 'Utilization', 'Leave plans'])
  const host = await waitWrite(writes, (write) => write.path === 'builtin-page-tabs.json' && write.data.pages.teamcapacity?.tabs.length)
  const tabId = host.data.pages.teamcapacity.tabs[0].id
  assert.deepEqual(host.data.pages.teamcapacity, { owners: ['ada@example.com'], tabs: [{ id: tabId, name: 'Leave plans' }] })
  const tabPage = writes.find((write) => write.path.startsWith('on-demand/') && write.data.id === tabId)
  assert.equal(tabPage.data.tabOf, 'teamcapacity')
  assert.equal(tabPage.data.name, 'Team Capacity · Leave plans')
  const placed = writes.filter((write) => write.path === 'menu-layout.json').at(-1).data.pages[tabId]
  assert.deepEqual([placed.hidden, placed.group, placed.owners], [true, 'data-insights', ['ada@example.com']], 'hidden in Team Capacity’s group, with its co-owners')
  // The tab shows its page embedded: an empty table the co-owner sets up; not in the menu.
  await page.getByText('No columns yet.').waitFor()
  assert.equal(await page.locator('.sidebar nav button', { hasText: 'Leave plans' }).count(), 0)
  // Back on Team Capacity's own content: Team members.
  await tabs.getByRole('tab', { name: 'Team members' }).click()
  await page.getByRole('heading', { name: 'Team workload' }).waitFor()
  if (shots) { await tabs.getByRole('tab', { name: 'Leave plans' }).click(); await page.getByText('No columns yet.').waitFor(); await page.screenshot({ path: `${shots}/team-capacity-tab.png` }) }
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-PGB-33: someone who is not a co-owner sees Team Capacity’s tab, read only, and cannot add a tab', async () => {
  const files = {
    'builtin-page-tabs.json': tabsFile([{ id: 'team-capacity-leave-plans', name: 'Leave plans' }]),
    'on-demand/team-capacity-leave-plans.json': JSON.stringify({ schema: 1, kind: 'on-demand-page', id: 'team-capacity-leave-plans', name: 'Team Capacity · Leave plans', description: '', keyPrefix: 'LEAVE', columns: [{ id: 'c1', name: 'Plan', type: 'text' }], rows: [{ id: 'r1', key: 'LEAVE-261218-AB0C', seq: 1, cells: { c1: 'Ada away in August' } }], tabOf: 'teamcapacity' }),
    'menu-layout.json': JSON.stringify({ schema: 1, kind: 'menu-layout', groups: {}, pages: { 'team-capacity-leave-plans': { type: 'table', group: 'data-insights', order: 1, icon: '▦', owners: ['ada@example.com'], hidden: true } } }),
  }
  const { page, context, errors, writes } = await open(files, { role: 'People Manager', email: 'sam@example.com' })
  const tabs = page.getByRole('tablist', { name: 'Team Capacity tabs' })
  await tabs.getByRole('tab', { name: 'Leave plans' }).click()
  await page.getByText('Ada away in August').waitFor()
  const menu = await menuOf(page, 'page Team Capacity')
  const add = menu.getByRole('menuitem', { name: '＋ Add tab…' })
  assert.equal(await add.isDisabled(), true)
  assert.match(await add.getAttribute('title'), /Only the Tool Owner and the co-owners of Team Capacity add and change its tabs/)
  assert.equal(await menu.getByRole('menuitem', { name: 'Tabs…' }).isDisabled(), true)
  await page.keyboard.press('Escape')
  // PSN-01: the app's own monthly Pulse Check snapshot may be due at this start; it is not a change of this person.
  assert.deepEqual(writes.map((write) => write.path).filter((path) => !path.startsWith('pulse-snapshots/')), [], 'nothing saved')
  assert.deepEqual(errors, [])
  await context.close()
})
