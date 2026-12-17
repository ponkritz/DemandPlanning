import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { navigate, openPage, startApp, text } from './helpers.mjs'
import { seedState } from '../src/seed.ts'

// Release pages by PI and Date range (QV-84…QV-86; TC-QV-90 UAT): on the Digital Platform Release page the person who
// reports the counts chooses Date range — it starts as the header month — narrows it to October, sees the tiles and the
// Releases table follow, chooses PI (its months by the 15th-day rule, read from a fake dev.azure.com iteration tree), sees
// ⓘ name the period and its rule, uses the PI's dates as a Date range, and finds the choice again after a reload. Synthetic
// data only; dev.azure.com is answered in the browser, nothing leaves the machine. Every step waits for what it needs.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const base = { state: 'Approved', assignedTo: '', iterationPath: 'DHP', tags: '', organization: 'o', project: 'p', syncedAt: '' }
const item = (id, workItemType, title, extra = {}) => ({ ...base, key: `o/p/${id}`, id, workItemType, title, areaPath: 'DHP', url: `https://tfs.example.invalid/DHP/_workitems/edit/${id}`, ...extra })
const dp = (id, name, release, fields) => item(id, 'Release', `${name} ${release}`, { state: 'Active', areaPath: `DHP\\${name}`, fields: { PsName: name, Release: release, ...fields } })
const done = (milestone, date) => ({ [`Custom.${milestone}Date`]: `${date}T00:00:00Z`, [`Custom.${milestone}Status`]: 'Done' })
// Clinical Platform (QV-85): 26.5 — main Release Notes QA/QE-signed 16 Oct; 26.7 — a Test Plan 11 Oct, its Release Notes 4 Nov.
const slotColumns = [1, 2].flatMap((n) => [{ ref: `Custom.ApproverName${n}`, name: `ApproverName${n}` }, { ref: `Custom.ApproverFunction${n}`, name: `ApproverFunction${n}` }, { ref: `Custom.ApproverApprovalDate${n}`, name: `ApproverApprovalDate${n}` }])
const cpDoc = (id, parentId, type, date) => item(id, 'Document', type, { parentId, fields: { 'Custom.DocType': type, 'Custom.ApproverName1': 'Ana Costa', 'Custom.ApproverFunction1': 'QAQE for Software', 'Custom.ApproverApprovalDate1': date } })
const cpItems = [
  item(200, 'Release', 'Release 26.5 ClinicalPlatform'), item(201, 'Folder', 'Reports', { parentId: 200 }), cpDoc(202, 201, 'Release Notes', '2026-10-16T16:34:23Z'),
  item(400, 'Release', 'Release 26.7 ClinicalPlatform'), item(401, 'Folder', 'Plans', { parentId: 400 }), cpDoc(402, 401, 'Test Plan', '2026-10-11T08:00:00Z'), item(403, 'Folder', 'Reports', { parentId: 400 }), cpDoc(404, 403, 'Release Notes', '2026-11-04T08:00:00Z'),
]
// DoseNav 2.1 — DT 5 Oct; Cora 3.0 — DT 20 Oct; Vista 1.0 — DT 10 Nov.
const state = {
  ...seedState,
  azureSources: [{ connectionId: 'cp', name: 'cp', role: 'reference', organization: 'o', project: 'p', query: 'q', fetchedAt: '2026-11-20T08:00:00Z', columns: [{ ref: 'Custom.DocType', name: 'Type' }, ...slotColumns], items: cpItems },{ connectionId: 'dp', name: 'dp', role: 'reference', organization: 'o', project: 'p', query: 'q', fetchedAt: '2026-11-20T08:00:00Z', items: [dp(1, 'DoseNav', '2.1', done('DDT', '2026-10-05')), dp(2, 'Cora', '3.0', done('DDT', '2026-10-20')), dp(3, 'Vista', '1.0', done('DDT', '2026-11-10'))] }],
}
// PI 2026.4 runs 29 Sep – 8 Dec 2026: its months are October and November (15 Sep and 15 Dec are outside it).
const span = (from, to) => ({ startDate: `${from}T00:00:00Z`, finishDate: `${to}T00:00:00Z` })
const node = (path, children = [], attributes) => ({ name: path.split('\\').at(-1) || 'Project', path: `\\Project\\Iteration${path ? `\\${path}` : ''}`, ...(attributes ? { attributes } : {}), children })
const tree = node('', [node('PI 2026.4', [], span('2026-09-29', '2026-12-08')), node('PI 2027.1', [], span('2026-12-09', '2027-03-09'))])
const profiles = [
  { id: 'dp', url: 'https://tfs.example.invalid/tfs/DHP/Project/_queries/query/dp', reason: 'DP', token: 'x'.repeat(52), role: 'reference', baseUrl: 'https://tfs.example.invalid/tfs/DHP' },
  { id: 'cp', url: 'https://tfs.example.invalid/tfs/DHP/Project/_queries/query/cp', reason: 'CP', token: 'x'.repeat(52), role: 'reference', baseUrl: 'https://tfs.example.invalid/tfs/DHP' },
  { id: 'tw', url: 'https://dev.azure.com/example/Project/_backlogs/backlog/Team%20A/Features', reason: 'Time Writing', token: 'x'.repeat(52), role: 'time-tracking', creatorEmail: 'rita.gomez@example.com' },
]
const iterationReads = []
function fakeAzure(route) {
  const path = decodeURIComponent(new URL(route.request().url()).pathname)
  const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  if (path.endsWith('/_apis/wit/classificationnodes/iterations')) { iterationReads.push(path); return json(tree) }
  if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Project\\Quality', includeChildren: true }] })
  if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: [] })
  if (path.endsWith('/_apis/wit/wiql')) return json({ workItems: [] })
  return json({ value: [] })
}

async function open() {
  const opened = await openPage(app, { roles: true, initArg: { state, profiles }, routes: (context) => context.route('https://dev.azure.com/**', fakeAzure), init: (data) => {
    if (sessionStorage.getItem('release-pages-range')) return
    localStorage.setItem('demand-planning-mvp-v1', JSON.stringify(data.state))
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(data.profiles))
    localStorage.setItem('demand-planning-work-email-v1', 'rita.gomez@example.com')
    sessionStorage.setItem('release-pages-range', 'seeded')
  } })
  const guide = opened.page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await opened.page.addLocatorHandler(guide, () => guide.getByRole('button', { name: 'Close', exact: true }).last().click())
  return opened
}
const openDp = async (page, name = 'Digital Platform') => {
  await page.locator('.sidebar nav .nav-section', { hasText: 'RELEASE DETAILS' }).locator('button', { hasText: name }).first().click()
  await page.locator('.page-loading').waitFor({ state: 'detached' })
  await page.locator('.release-counts').waitFor()
}
const tiles = (page) => page.locator('.release-counts .metric-grid article').evaluateAll((articles) => articles.map((article) => [article.querySelector('span').textContent.trim(), article.querySelector('strong').textContent.trim()]))
// Waits until the first tile reads `label` (the period changed), then the tiles.
const tilesOf = async (page, label) => { await page.locator('.release-counts .metric-grid article span', { hasText: label }).first().waitFor(); return tiles(page) }
const releasesPanel = (page) => page.locator('.panel').filter({ has: page.locator('h2', { hasText: /^Releases/ }) }).first()
const rowNames = async (page, count) => {
  const rows = releasesPanel(page).locator('tbody tr')
  await rows.nth(count - 1).waitFor()
  await rows.nth(count).waitFor({ state: 'detached' })
  return (await rows.allInnerTexts()).map((row) => /(DoseNav|Cora|Vista)/.exec(row)?.[1]).sort()
}

test('TC-QV-90: a Release page by Date range and PI — the tiles and the Releases table follow, ⓘ names the period and its rule, Use the PI’s dates gives a Date range, and the choice is remembered after a reload', async () => {
  const { page, context, errors } = await open()
  await navigate(page, 'Pulse Check')
  await page.locator('header.topbar input[type=month]').fill('2026-11')
  await openDp(page)
  const show = page.getByRole('radiogroup', { name: 'Show' })
  assert.deepEqual(await show.getByRole('radio').allInnerTexts(), ['Selected month', 'PI', 'Date range', 'All months'])
  assert.equal(await show.getByRole('radio', { name: 'Selected month' }).getAttribute('aria-checked'), 'true', 'Selected month by default')
  assert.deepEqual(await tiles(page), [['Releases in November 2026', '1'], ['Completed', '1'], ['Supported', '1']])
  assert.deepEqual(await rowNames(page, 1), ['Vista'])
  // SM-750: the app may read the iterations for its own needs at start; the page adds a read only once PI is chosen.
  const readsBefore = iterationReads.length

  // Date range: starts as the header month, then October by day.
  await show.getByRole('radio', { name: 'Date range' }).click()
  const from = page.getByLabel('From', { exact: true }), to = page.getByLabel('To', { exact: true })
  await from.waitFor()
  assert.deepEqual([await from.inputValue(), await to.inputValue()], ['2026-11-01', '2026-11-30'], 'a new range starts as the header month')
  assert.deepEqual(await tilesOf(page, 'Releases in 1 Nov 2026 – 30 Nov 2026'), [['Releases in 1 Nov 2026 – 30 Nov 2026', '1'], ['Completed', '1'], ['Supported', '1']])
  await to.fill('2026-10-31')
  await page.locator('.notice.error', { hasText: 'To is before From' }).waitFor()
  await from.fill('2026-10-04')
  await page.locator('.notice.error', { hasText: 'To is before From' }).waitFor({ state: 'detached' })
  assert.deepEqual(await tilesOf(page, 'Releases in 4 Oct 2026 – 31 Oct 2026'), [['Releases in 4 Oct 2026 – 31 Oct 2026', '2'], ['Completed', '2'], ['Supported', '2']])
  assert.deepEqual(await rowNames(page, 2), ['Cora', 'DoseNav'])
  assert.equal(iterationReads.length, readsBefore, 'no iteration read for Selected month or Date range')
  const info = page.locator('.release-counts').getByRole('button', { name: /What was counted/ })
  await info.hover()
  const tip = page.getByRole('tooltip')
  await tip.waitFor()
  assert.match(await text(tip), /Period: 4 Oct 2026 – 31 Oct 2026 \(28 days, both included\), counted by the UTC day of each date/)
  await page.keyboard.press('Escape')
  await page.mouse.move(0, 0)

  // PI: its months (October and November), read from the Time Writing connection's iterations.
  await show.getByRole('radio', { name: 'PI' }).click()
  const pi = page.getByLabel('PI', { exact: true })
  await pi.locator('option', { hasText: 'PI 2026.4' }).waitFor({ state: 'attached' })
  await pi.selectOption({ label: (await pi.locator('option', { hasText: 'PI 2026.4' }).innerText()).trim() })
  assert.deepEqual(await tilesOf(page, 'Releases in PI 2026.4'), [['Releases in PI 2026.4', '3'], ['Completed', '3'], ['Supported', '3']])
  assert.deepEqual(await rowNames(page, 3), ['Cora', 'DoseNav', 'Vista'])
  assert.ok(iterationReads.length > readsBefore, 'the iterations are read once PI is chosen')
  await info.hover()
  await tip.waitFor()
  assert.match(await text(tip), /Period: PI 2026\.4, 29 Sept? 2026 – 8 Dec 2026\. A PI counts its months — each month whose 15th day is inside its dates: October 2026, November 2026/)
  await page.keyboard.press('Escape')
  await page.mouse.move(0, 0)

  // Remembered per page: after a reload the same PI.
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await navigate(page, 'Pulse Check')
  await page.locator('header.topbar input[type=month]').fill('2026-11')
  await openDp(page)
  assert.equal(await page.getByRole('radiogroup', { name: 'Show' }).getByRole('radio', { name: 'PI' }).getAttribute('aria-checked'), 'true')
  assert.deepEqual(await tilesOf(page, 'Releases in PI 2026.4'), [['Releases in PI 2026.4', '3'], ['Completed', '3'], ['Supported', '3']])

  // Use the PI's dates: a Date range over the PI's exact days.
  await page.getByRole('button', { name: 'Use the PI’s dates' }).click()
  await page.getByLabel('From', { exact: true }).waitFor()
  assert.deepEqual([await page.getByLabel('From', { exact: true }).inputValue(), await page.getByLabel('To', { exact: true }).inputValue()], ['2026-09-29', '2026-12-08'])
  assert.equal(await page.getByRole('radiogroup', { name: 'Show' }).getByRole('radio', { name: 'Date range' }).getAttribute('aria-checked'), 'true')
  assert.deepEqual(await tilesOf(page, /^Releases in 29 Sept? 2026 – 8 Dec 2026$/), [[(await tiles(page))[0][0], '3'], ['Completed', '3'], ['Supported', '3']])
  // Back to Selected month.
  await page.getByRole('radiogroup', { name: 'Show' }).getByRole('radio', { name: 'Selected month' }).click()
  assert.deepEqual(await tilesOf(page, 'Releases in November 2026'), [['Releases in November 2026', '1'], ['Completed', '1'], ['Supported', '1']])
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-QV-90: Clinical Platform by Date range — the tiles follow the period too (QV-85), its Releases table lists the containers signed on its days, and the choice is kept for this page only', async () => {
  const { page, context, errors } = await open()
  await navigate(page, 'Pulse Check')
  await page.locator('header.topbar input[type=month]').fill('2026-11')
  await openDp(page, 'Clinical Platform')
  assert.deepEqual(await tiles(page), [['Releases in November 2026', '1'], ['Completed', '1'], ['Supported', '1']])
  const show = page.getByRole('radiogroup', { name: 'Show' })
  await show.getByRole('radio', { name: 'Date range' }).click()
  await page.getByLabel('From', { exact: true }).fill('2026-10-01')
  await page.getByLabel('To', { exact: true }).fill('2026-10-31')
  assert.deepEqual(await tilesOf(page, 'Releases in 1 Oct 2026 – 31 Oct 2026'), [['Releases in 1 Oct 2026 – 31 Oct 2026', '2'], ['Completed', '1'], ['Supported', '2']])
  const rows = releasesPanel(page).locator('tbody tr')
  await rows.nth(1).waitFor()
  assert.equal(await rows.count(), 2, '26.5 (Release Notes 16 Oct) and 26.7 (Test Plan 11 Oct)')
  // All months lists every container but keeps the header month's tiles (QV-72).
  await show.getByRole('radio', { name: 'All months' }).click()
  assert.deepEqual(await tilesOf(page, 'Releases in November 2026'), [['Releases in November 2026', '1'], ['Completed', '1'], ['Supported', '1']])
  // Another Release page keeps its own choice: Digital Platform still opens on Selected month.
  await openDp(page)
  assert.equal(await page.getByRole('radiogroup', { name: 'Show' }).getByRole('radio', { name: 'Selected month' }).getAttribute('aria-checked'), 'true')
  assert.deepEqual(errors, [])
  await context.close()
})
