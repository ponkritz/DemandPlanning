import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { seedState } from '../src/seed.ts'
import { connectionPresetsFixture as connectionPresets } from '../tests/fixtures/connectionPresets.mjs'
import { buildHistoryFile, serializeHistory } from '../src/history.ts'
import { cachedRoles, navigate, openPage, startApp, text, toggleFilter } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'

let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

// CAP-79 (TC-CAP-49 UAT): Team Capacity counts the Historical hours (history-hours.json in the fake Git) by the report
// pages' rule (HIS-05) — before the cut-off (May) the imported hours only, Azure DevOps Tasks of those months left out;
// from the cut-off on Azure DevOps only. Synthetic data only.
const preset = connectionPresets.find((entry) => entry.key === 'time-writing-cloud')
const scope = { organization: preset.organization, project: preset.project, team: preset.team }
const year = new Date().getFullYear()
const stamp = new Date(year, 0, 1).toISOString()
const item = (id, workItemType, title, parentId, assignedTo = '', originalEstimate, completedWork) => ({
  ...scope, id, key: String(id), title, workItemType, parentId, assignedTo, originalEstimate, completedWork,
  state: 'Active', areaPath: '', iterationPath: '', tags: '', url: `https://dev.azure.com/example/Project/_workitems/edit/${id}`, syncedAt: stamp,
})
const ada = 'Ada Example', sam = 'Sam Example', lou = 'Lou Leaver'
const cutoff = `${year}-05`, april = `${year}-04`
const items = [
  item(100, 'Epic', 'Platform'), item(101, 'Feature', 'Core', 100), item(102, 'User Story', 'Core - Time Writing', 101),
  // April in Azure DevOps: left out (before the cut-off the history counts).
  item(103, 'Task', `April ${year} | Core`, 102, ada, 99, 99), item(104, 'Task', `April ${year} | Core`, 102, sam, 40, 30),
  // May in Azure DevOps: counted (from the cut-off on).
  item(105, 'Task', `May ${year} | Core`, 102, ada, 20, 15), item(106, 'Task', `May ${year} | Core`, 102, sam, 10, 4),
]
// The history: Ada 30 h planned / 25 h recorded on Epic 100 in April; Lou (left in April) 12 h / 10 h; Sam (added in
// People) no row.
const history = buildHistoryFile({ rows: [
  { person: ada, month: april, epicId: 100, stream: 'Platform', activity: 'Core release', planned: 30, actual: 25 },
  { person: lou, month: april, epicId: 100, stream: 'Platform', activity: 'Core release', planned: 12, actual: 10 },
  { person: ada, month: `${year}-03`, epicId: 100, stream: 'Platform', activity: 'Core release', planned: 7, actual: 7 },
], cutoff, source: 'plan.xlsx', sheet: 'TransformedData', importedBy: 'Example Lead', streamEpics: {}, people: {} })
const data = { ...seedState, azureWorkItems: items, azureBacklogScope: { ...scope, itemKeys: items.map((entry) => entry.key), areaPaths: [], fetchedAt: stamp, sample: true },
  resourceProfiles: { [ada]: { listed: 'added', region: 'India', role: 'QE' }, [sam]: { listed: 'added', region: 'US', role: 'QMS' }, [lou]: { region: 'India', role: 'QE', leftOn: `${year}-04-30` } },
  capacitySettings: { defaultJoinedOn: '2020-01-01' } }
const init = ({ data }) => {
  if (!sessionStorage.getItem('team-capacity-history-fixture')) {
    localStorage.setItem('demand-planning-mvp-v1', JSON.stringify(data))
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    sessionStorage.setItem('team-capacity-history-fixture', 'loaded')
  }
}
const tile = (page, label) => page.locator('.metric-grid article').filter({ has: page.getByText(label, { exact: true }) })
const checkTile = (page, label, expected) => tile(page, label).getByText(String(expected), { exact: true }).waitFor()
const chooseMonth = (page, key) => page.locator('header.topbar input[aria-label="Month"]').fill(key)
const rowOf = (page, name) => page.getByRole('row').filter({ has: page.getByRole('cell', { name, exact: true }) })

test('TC-CAP-49: Team Capacity shows the Historical hours for a month before the cut-off and Azure DevOps from it on, never both', async () => {
  const gh = fakeGitHub({ files: { 'access.json': cachedRoles(), 'history-hours.json': serializeHistory(history) } })
  let historyRead = false
  const { page, context, errors } = await openPage(app, { roles: true, init, initArg: { data } })
  // CAP-82: a day outside every Actuals not completed window of April (after its closure), whatever the real date.
  await page.clock.setFixedTime(new Date(Date.UTC(year, 6, 15, 12)))
  await context.route('https://api.github.com/**', (route) => { if (route.request().url().includes('history-hours.json')) historyRead = true; return gh.route(route) })
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await navigate(page, 'Team Capacity')
  await page.getByRole('heading', { name: 'Team workload' }).waitFor()
  await chooseMonth(page, april)
  const aprilName = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' }).format(new Date(`${april}-01T00:00:00`))
  const cutoffName = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' }).format(new Date(`${cutoff}-01T00:00:00`))
  // The intro says where April's hours come from once the history is read.
  await page.getByText(`Capacity in ${aprilName} after PTO, regional holidays and standard deductions, beside the planned and actual work — from Historical hours, as every month before ${cutoffName}.`, { exact: true }).waitFor()
  assert.ok(historyRead, 'the Historical hours read from Git')
  // April: Ada 30 / 25 and Lou 12 / 10 from the history; the Azure DevOps April Tasks (99 h, 40 h) left out.
  await checkTile(page, 'Planned work (h)', 42)
  await checkTile(page, 'Actual work (h)', 35)
  assert.deepEqual((await rowOf(page, lou).getByRole('cell').allTextContents()).slice(0, 3), [lou, 'QE', 'India'], 'a leaver of the history listed in a month employed, with the profile of People')
  // CAP-84: the Plan status is the first pill of a row, the Actual status the second.
  assert.match(await text(rowOf(page, ada).locator('.pill').first()), /^(Planning not completed|Capacity|Balanced|Overloaded)$/, 'imported planned hours: judged by the 50 % rule')
  assert.equal(await text(rowOf(page, sam).locator('.pill').first()), 'Planning not completed', 'no imported row: flagged as before')
  // CAP-83, CAP-85: the Planning half of the Not completed (people) tile counts the rows in the bucket.
  const flagged = await page.locator('.team-capacity-striped').first().locator('tbody tr').evaluateAll((rows) => rows.filter((row) => row.querySelector('.pill')?.textContent === 'Planning not completed').length)
  await page.getByRole('group', { name: new RegExp(`^Not completed \\(people\\): Planning, ${flagged} `) }).waitFor()
  // Ada's detail: the imported row, marked, no link; the Epic ID of the real Epic, no stand-in Feature ID.
  await toggleFilter(page, 'Team member', ada)
  await page.getByRole('heading', { name: `${ada} · Time Writing` }).waitFor()
  const imported = rowOf(page, `${april} | Core release (Historical hours)`)
  assert.deepEqual(await imported.getByRole('cell').allTextContents(), [`${april} | Core release (Historical hours)`, '100', '—', '—', 'Work', '30', '25'])
  assert.equal(await imported.getByRole('link').count(), 0, 'no link: not in Azure DevOps')
  assert.equal(await page.getByRole('cell', { name: `April ${year} | Core`, exact: true }).count(), 0, 'the Azure DevOps April Task is left out')
  // May (the cut-off): Azure DevOps only, as without the history; the leaver not listed.
  await page.getByRole('group', { name: 'Team capacity filters' }).getByRole('button', { name: 'Reset filters' }).click()
  await chooseMonth(page, cutoff)
  await page.getByText(`Capacity in ${cutoffName} after PTO, regional holidays and standard deductions, beside the planned and actual work.`, { exact: true }).waitFor()
  await checkTile(page, 'Planned work (h)', 30)
  await checkTile(page, 'Actual work (h)', 19)
  assert.equal(await rowOf(page, lou).count(), 0, 'after Left on: not listed')
  assert.deepEqual(errors, [])
  await context.close()
})

// MYD-34, DF-1313 (TC-MYD-20): My dashboard's My hours table is drawn from the same report items as Team Capacity, so a
// month before the cut-off shows the Historical hours (and the Azure DevOps April Task of 99 h is left out), "—" in the ad-hoc columns.
test('TC-MYD-20: My hours on My dashboard shows the Historical hours of a month before the cut-off, as Team Capacity does', async () => {
  const gh = fakeGitHub({ files: { 'access.json': cachedRoles(), 'history-hours.json': serializeHistory(history) } })
  const { page, context, errors } = await openPage(app, { roles: true, init: ({ data, name }) => {
    if (!sessionStorage.getItem('team-capacity-history-fixture')) {
      localStorage.setItem('demand-planning-mvp-v1', JSON.stringify(data))
      localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
      localStorage.setItem('demand-planning-git-token-v1', 'test-token')
      localStorage.setItem('demand-planning-my-name-v1', name)
      sessionStorage.setItem('team-capacity-history-fixture', 'loaded')
    }
  }, initArg: { data, name: ada } })
  await page.clock.setFixedTime(new Date(Date.UTC(year, 6, 15, 12)))
  await context.route('https://api.github.com/**', (route) => gh.route(route))
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await navigate(page, 'My dashboard')
  await chooseMonth(page, `${year}-07`) // the table: July and the six months before it, April among them
  const table = page.locator('.content .data-table').first()
  const aprilName = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' }).format(new Date(`${april}-01T00:00:00`))
  const row = table.locator('tbody tr', { has: page.getByRole('cell', { name: aprilName, exact: true }) })
  await row.waitFor()
  const heads = (await table.locator('thead th').evaluateAll((list) => list.map((cell) => cell.textContent))).map((head) => head.replace(/\s*[ⓘ▾▴]\s*/g, '').trim())
  const cells = Object.fromEntries((await row.locator('td').allInnerTexts()).map((cell, index) => [heads[index], cell.trim()]))
  assert.deepEqual([cells['Planned work (h)'], cells['Actual work (h)'], cells['Ad-hoc plan (h)'], cells['Ad-hoc actual (%)']], ['30', '25', '—', '—'], 'the imported April hours, no ad-hoc mark; the 99 h Azure DevOps Task left out')
  assert.deepEqual(errors, [])
  await context.close()
})
