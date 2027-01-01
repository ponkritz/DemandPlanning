import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { connectionPresetsFixture as connectionPresets } from '../tests/fixtures/connectionPresets.mjs'
import { seedState } from '../src/seed.ts'
import { openColumnOptions, openPage, openTeamMembers, rolesFile, startApp, text } from './helpers.mjs'

// QFC-21 (TC-QFC-18): the team's own columns in Team Capacity's Team workload, against a mocked GitHub. Synthetic data
// only; every step waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const preset = connectionPresets.find((entry) => entry.key === 'time-writing-cloud')
const scope = { organization: preset.organization, project: preset.project, team: preset.team }
const year = new Date().getFullYear(), stamp = new Date(year, 0, 1).toISOString()
const item = (id, workItemType, title, parentId, assignedTo = '', originalEstimate, completedWork) => ({ ...scope, id, key: String(id), title, workItemType, parentId, assignedTo, originalEstimate, completedWork, state: 'Active', areaPath: '', iterationPath: '', tags: '', url: '', syncedAt: stamp })
const ada = 'Ada Example', sam = 'Sam Example'
const items = [item(100, 'Epic', 'Platform'), item(101, 'Feature', 'Core', 100), item(102, 'User Story', 'Core - Time Writing', 101),
  item(103, 'Task', `April ${year} | Core`, 102, ada, 120, 90), item(203, 'Task', `April ${year} | Core`, 102, sam, 80, 40)]
const data = { ...seedState, azureWorkItems: items, azureBacklogScope: { ...scope, itemKeys: items.map((entry) => entry.key), areaPaths: [], fetchedAt: stamp, sample: false },
  resourceProfiles: { [ada]: { listed: true, region: 'India', role: 'QE' }, [sam]: { listed: true, region: 'US', role: 'QMS' } }, capacitySettings: { defaultJoinedOn: '2020-01-01' } }
const init = (state) => {
  if (!sessionStorage.getItem('team-formula-fixture')) { localStorage.setItem('demand-planning-mvp-v1', JSON.stringify(state)); sessionStorage.setItem('team-formula-fixture', 'loaded') }
  localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
  localStorage.setItem('demand-planning-git-token-v1', 'test-token')
}
const file = 'table-formulas.json'
async function open(role, files) {
  const writes = []
  const routes = (context) => context.route('https://api.github.com/**', (route) => {
    const request = route.request(), url = new URL(request.url())
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (/\/branches\/[^/]+$/.test(url.pathname)) return json({ name: 'main' })
    if (url.pathname === '/repos/example/storage') return json({ permissions: { push: true } })
    if (url.pathname === '/repos/example/storage/commits') return json([])
    const match = /^\/repos\/example\/storage\/contents\/(.*)$/.exec(url.pathname)
    if (!match) return json({ message: 'Not Found' }, 404)
    const path = decodeURIComponent(match[1])
    if (request.method() === 'PUT') {
      if (path === '.demand-planning-write-check') return json({ message: 'Invalid request' }, 422)
      files[path] = Buffer.from(JSON.parse(request.postData()).content, 'base64').toString()
      writes.push(path)
      return json({ content: { sha: `v${writes.length}` }, commit: { html_url: 'https://github.com/example/storage/commit/v1' } })
    }
    if (path === 'access.json') return json(rolesFile(role))
    if (files[path] != null) return json({ type: 'file', encoding: 'base64', content: Buffer.from(files[path]).toString('base64'), sha: `s${files[path].length}` })
    return json({ message: 'Not Found' }, 404)
  })
  const opened = await openPage(app, { roles: role, init, initArg: data, routes })
  await openTeamMembers(opened.page)
  await opened.page.locator('input[type="month"][aria-label="Month"]').fill(`${year}-04`)
  await opened.page.getByText(`Capacity in April ${year} beside`, { exact: false }).waitFor()
  return { ...opened, writes, table: opened.page.locator('.team-capacity-striped') }
}

test('TC-QFC-18: a Formula column in Team Capacity’s Team workload — worked out per member, saved to Git under teamcapacity/team, read only without the right', async () => {
  const files = {}
  const { page, context, errors, writes, table } = await open('Tool Owner', files)
  const panel = await openColumnOptions(table)
  await panel.getByRole('button', { name: 'Formula columns…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Formula columns' })
  assert.match(await text(dialog.locator('.eyebrow, header').first()), /FORMULA COLUMNS · TEAM WORKLOAD/)
  await dialog.getByRole('button', { name: '＋ Add formula column' }).click()
  await dialog.getByLabel('Formula column 1 name').fill('Plan x2')
  await dialog.getByLabel('Formula column 1 formula').fill('[Planned work (h)] * 2')
  await dialog.getByText(/Preview — gives a number/).waitFor()
  await dialog.getByRole('button', { name: 'Save to Git' }).click()
  await dialog.waitFor({ state: 'detached' })
  await panel.getByRole('checkbox', { name: 'Plan x2' }).waitFor()
  await page.keyboard.press('Escape')
  // Each member's own value: Ada 120 h, Sam 80 h planned.
  await table.locator('tbody tr', { hasText: ada }).getByRole('cell', { name: '240', exact: true }).waitFor()
  await table.locator('tbody tr', { hasText: sam }).getByRole('cell', { name: '160', exact: true }).waitFor()
  while (!writes.includes(file)) await page.waitForFunction(() => new Promise((resolve) => requestAnimationFrame(() => resolve(true))))
  const saved = JSON.parse(files[file])
  assert.deepEqual(Object.keys(saved.tables), ['teamcapacity/team'])
  assert.deepEqual(saved.tables['teamcapacity/team'].columns.map(({ name, formula }) => [name, formula]), [['Plan x2', '{planned} * 2']])
  assert.doesNotMatch(files[file], /Example|240|160/, 'the formula only: no name, no value')
  assert.deepEqual(errors, [])
  await context.close()

  // Another person: the column is there; without the right the pop-up is read only.
  const viewer = await open('Scrum Master', files)
  await viewer.table.locator('thead th', { hasText: 'Plan x2' }).waitFor()
  const options = await openColumnOptions(viewer.table)
  await options.getByRole('button', { name: 'Formula columns…' }).click()
  const readOnly = viewer.page.getByRole('dialog', { name: 'Formula columns' })
  await readOnly.locator('.write-blocked').first().waitFor()
  assert.equal(await readOnly.getByRole('button', { name: 'Save to Git' }).count(), 0)
  assert.deepEqual(viewer.errors, [])
  await viewer.context.close()
})
