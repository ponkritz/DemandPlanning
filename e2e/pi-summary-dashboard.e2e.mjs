import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { navigate, openPage, startApp, clickMeeting, classicMeeting } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'
import { buildReviewComment } from '../src/piReviewPost.ts'
import { builtInFormSetup, serializePiFormSetup } from '../src/piReviewSetup.ts'

// PIS-14…PIS-18 (TC-PIS-25, UAT): PI Review → Summary is a dashboard — the Tool Owner adds a chart block over an On-Demand table
// page (a source the Insights did not offer before), marks it as a slide, and Conduct PI Meeting holds that slide. Against a
// mocked GitHub (access.json, pi-review-form.json, on-demand/issues.json) and a fake dev.azure.com dated around today.
// Synthetic data only; every step waits for what it needs, never for a time (CI-12).
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const dayFromToday = (offset) => { const now = new Date(); return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset)).toISOString().slice(0, 10) }
const start = dayFromToday(-65)
const rita = { displayName: 'Rita Gomez', uniqueName: 'rita.gomez@example.com' }
const raw = (id, type, title, iterationPath, parent) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Project', 'System.WorkItemType': type, 'System.Title': title, 'System.State': 'Active', 'System.AreaPath': 'Project\\Quality', 'System.IterationPath': iterationPath, ...(parent ? { 'System.Parent': parent } : {}), 'System.AssignedTo': rita } })
const world = [raw(100, 'Epic', 'Lab tools', 'Project'), raw(201, 'Feature', 'Lab rig upgrade', 'Project\\PI 2026.4', 100)]
const span = (from, to) => ({ startDate: `${from}T00:00:00Z`, finishDate: `${to}T00:00:00Z` })
const node = (path, children = [], attributes) => ({ name: path.split('\\').at(-1) || 'Project', path: `\\Project\\Iteration${path ? `\\${path}` : ''}`, ...(attributes ? { attributes } : {}), children })
const tree = () => node('', [node('PI 2026.4', [], span(start, dayFromToday(25))), node('PI 2027.1', [], span(dayFromToday(26), dayFromToday(115)))])
const comments = { 201: [{ id: 12, text: buildReviewComment({ learnings: 'Calibrate first', struggles: 'Vendor late', move: 'No', moveReason: '', movePi: 'PI 2027.1', remarks: '', mode: 'Discuss during Meeting', reviewedPi: 'PI 2026.4' }), createdBy: rita, createdDate: `${dayFromToday(-5)}T10:00:00Z` }] }
function fakeAzure(route) {
  const request = route.request(), url = new URL(request.url()), path = decodeURIComponent(url.pathname)
  const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Project\\Quality', includeChildren: true }] })
  if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: [{ target: { id: 100 } }] })
  if (path.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: world.filter((item) => ids.includes(item.id)) }) }
  if (path.endsWith('/_apis/wit/wiql')) {
    const query = JSON.parse(request.postData() ?? '{}').query ?? ''
    const parents = (/\[System\.Parent\] IN \(([\d,]+)\)/.exec(query)?.[1] ?? '').split(',').map(Number), after = Number(/\[System\.Id\] > (\d+)/.exec(query)?.[1] ?? 0)
    return json({ workItems: world.filter((item) => parents.includes(item.fields['System.Parent']) && item.id > after).map((item) => ({ id: item.id })) })
  }
  if (path.endsWith('/_apis/wit/classificationnodes/iterations')) return json(tree())
  const found = /\/_apis\/wit\/workItems\/(\d+)\/comments$/.exec(path)
  if (found) { const list = comments[Number(found[1])] ?? []; return json({ comments: list, count: list.length }) }
  return json({ value: [] })
}

const policy = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.members = { 'rita.gomez@example.com': ['Tool Owner'] }; return serializeAccess(value) }
const until = async (check, what) => { for (const end = Date.now() + 60000; Date.now() < end;) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)) } assert.fail(`timed out waiting for ${what}`) }
const sections = (page) => page.getByRole('tablist', { name: 'PI Review sections' })

const issues = () => JSON.stringify({ schema: 1, kind: 'on-demand-page', id: 'issues', name: 'Quality issues', description: 'Synthetic issues', keyPrefix: 'QI',
  columns: [{ id: 'c1', name: 'Category', type: 'dropdown', options: ['Audit', 'CAPA'] }, { id: 'c2', name: 'Raised', type: 'date' }],
  rows: [['Audit', -20], ['Audit', -10], ['CAPA', -3]].map(([category, offset], index) => ({ id: `r${index + 1}`, seq: index + 1, cells: { c1: category, c2: dayFromToday(offset) } })), insights: [] })

test('TC-PIS-25: PI Review → Summary is a dashboard — the Tool Owner adds a chart block over an On-Demand table page with the PI as its period, marks it as a slide, and Conduct PI Meeting shows it as “Quality – Pg 1”', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start, meeting: classicMeeting() }), 'on-demand/issues.json': issues() } })
  const profile = { id: 'tw-summary', url: 'https://dev.azure.com/example/Project/_backlogs/backlog/Team%20A/Features', reason: 'Time Writing', token: 'x'.repeat(52), role: 'time-tracking', creatorEmail: 'rita.gomez@example.com' }
  const { page, context, errors } = await openPage(app, { width: 1440, height: 900, init: ({ connection }) => {
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify([connection]))
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', 'rita.gomez@example.com')
  }, initArg: { connection: profile } })
  await page.emulateMedia({ colorScheme: 'light' })
  await context.route('https://api.github.com/**', gh.route)
  await context.route('https://dev.azure.com/**', fakeAzure)
  const guide = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(guide, () => guide.getByRole('button', { name: 'Close', exact: true }).last().click())
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/201"]').waitFor()
  await sections(page).getByRole('tab', { name: 'Summary' }).click()

  // PIS-14: ＋ Add block… offers the On-Demand table page; a bar chart by Category, marked as a slide (PIS-16).
  const dashboard = page.locator('.builtin-insights')
  await dashboard.getByRole('heading', { name: 'Summary dashboard' }).waitFor()
  await dashboard.getByRole('button', { name: '＋ Add block…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add a block' })
  await dialog.getByLabel('Title').fill('Issues by category')
  await dialog.getByRole('radio', { name: 'Bar chart' }).check()
  const sourceList = dialog.getByLabel('Data source')
  await until(async () => (await sourceList.locator('option').allTextContents()).some((label) => label.includes('Quality issues')), 'the On-Demand table page offered as a data source')
  await sourceList.selectOption('page:issues')
  await dialog.getByLabel('Show as a slide in the PI Review Meeting').check()
  await dialog.getByLabel('Slide topic').fill('Quality')
  await dialog.getByLabel('Slide page').fill('1')
  await dialog.getByRole('button', { name: 'Add block' }).click()
  await dialog.waitFor({ state: 'detached' })
  await dashboard.getByText('Slide: Quality – Pg 1').waitFor()
  // PIS-15: the period is the PI's, as the slides use it.
  await dashboard.getByRole('status').filter({ hasText: /^Period: PI 2026\.4, .* — the period of the slides\.$/ }).waitFor()
  const file = 'dashboards/builtin-pireviewsummary.json'
  await until(() => { try { return JSON.parse(gh.read(file) ?? '{}').blocks?.length === 1 } catch { return false } }, 'the block saved to Git')
  const saved = JSON.parse(gh.read(file))
  assert.deepEqual(saved.blocks.map((block) => [block.title, block.source, block.type, block.slide, block.slideTopic, block.slidePage]), [['Issues by category', 'page:issues', 'bar', true, 'Quality', 1]])

  // PIS-17: Conduct PI Meeting — the block is the Insight slide “Quality – Pg 1” with its chart over the page's rows.
  const [html] = await Promise.all([page.waitForEvent('download'), clickMeeting(page.getByRole('button', { name: 'Conduct PI Meeting', exact: true }))])
  const deck = readFileSync(await html.path(), 'utf8')
  assert.ok(deck.includes('Quality – Pg 1'), 'the slide of the block')
  assert.ok(deck.includes('Issues by category'), 'the block title on its slide')
  assert.ok(deck.includes('Audit') && deck.includes('CAPA'), 'the categories of the On-Demand page')
  assert.ok(deck.includes('3 of 3 rows counted'), 'every row of the page in the PI')
  assert.deepEqual(errors, [])
  await context.close()
})
