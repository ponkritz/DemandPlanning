import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { loadSample, navigate, openPage, reloadWithSample, rolesFile, startApp, text } from './helpers.mjs'

// Everything on My dashboard follows "Assigned to = Me" (MYD-37…MYD-40) against a mocked GitHub and the synthetic
// sample: a Pivot table over Azure DevOps work by Assigned to shows only my own row — in the block editor's preview
// too —, a KPI tile over Releases per stream stays team-wide and says so, and the same saved block shows another person
// their own rows (TC-MYD-22, TC-MYD-23). Tabs of my own with blocks on them, kept after a reload, seen by nobody else
// (TC-MYD-24, TC-MYD-25).
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const signIn = (email) => {
  localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
  localStorage.setItem('demand-planning-git-token-v1', 'test-token')
  localStorage.setItem('demand-planning-work-email-v1', email)
}
const puts = []
async function mockGitHub(context, files) {
  await context.route('https://dev.azure.com/**', (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
  await context.route('https://api.github.com/**', (route) => {
    const request = route.request(), url = new URL(request.url())
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (url.pathname === '/repos/example/storage') return json({ permissions: { push: true } })
    if (url.pathname === '/repos/example/storage/commits') return json([])
    if (url.pathname === '/repos/example/storage/branches/main') return json({ name: 'main' })
    const match = /^\/repos\/example\/storage\/contents\/(.*)$/.exec(url.pathname)
    if (!match) return json({ message: 'Not Found' }, 404)
    const path = decodeURIComponent(match[1])
    if (request.method() === 'PUT') { puts.push(path); return json({ message: 'Invalid request' }, 422) }
    if (path === 'access.json') return json(rolesFile('Tool Owner'))
    if (files[path] != null) return json({ type: 'file', encoding: 'base64', content: Buffer.from(files[path]).toString('base64'), sha: `s${files[path].length}` })
    return json({ message: 'Not Found' }, 404)
  })
}
async function open(email, files) {
  const { page, context, errors } = await openPage(app, { init: signIn, initArg: email })
  await mockGitHub(context, files)
  const guide = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(guide, async () => { await guide.getByRole('button', { name: 'Close', exact: true }).last().click() })
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await loadSample(page)
  await navigate(page, 'My dashboard')
  await page.locator('.content').getByRole('heading', { name: /^My hours · / }).waitFor()
  return { page, context, errors }
}
const panel = (page, title) => page.locator('.content .dsh-block', { has: page.locator('h2', { hasText: title }) })
const tile = (page, title) => page.locator('.content .my-dash-tile', { has: page.locator('span', { hasText: title }) })
const quiet = (errors) => errors.filter((entry) => !/401|Unauthorized/.test(entry))
const pivotRows = async (pivot) => (await pivot.locator('table tbody tr').allInnerTexts()).map((row) => row.replace(/\s+/g, ' ').trim())

test('TC-MYD-22, TC-MYD-23: My dashboard follows Assigned to = Me — a work-items block shows only my rows, a release block says it is team-wide, the same block shows another person their own', async () => {
  const { page, context, errors } = await open('ana.costa@example.com', {})
  await page.getByRole('button', { name: '＋ Add block…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add a block' })
  await dialog.waitFor()
  await dialog.getByLabel('Title').fill('Work by person')
  await dialog.getByRole('radio', { name: 'Pivot table', exact: true }).check()
  const pick = dialog.getByLabel('Data source')
  await pick.selectOption({ label: await pick.locator('option', { hasText: 'Azure DevOps work' }).first().textContent() })
  await dialog.getByLabel('Rows by').selectOption({ label: 'Assigned to (Dropdown)' })
  await dialog.getByLabel('Period filter on').selectOption({ value: '' })
  // MYD-40: the editor says the rows are mine, and its preview lists no one else.
  await dialog.getByText(/Only yours: the rows whose Assigned to is you \(\d+ of \d+\)\./).waitFor()
  assert.equal((await text(dialog)).includes('Ben Okafor'), false, 'no other person in the preview')
  await dialog.getByRole('button', { name: 'Add block' }).click()
  await dialog.waitFor({ state: 'detached' })
  const pivot = panel(page, 'Work by person')
  await pivot.locator('table tbody tr').first().waitFor()
  const mine = await pivotRows(pivot)
  assert.match(mine[0], /^Ana Costa \d+$/)
  assert.ok(mine.every((row) => /^(Ana Costa|Total) \d+$/.test(row)), `only my row: ${mine.join(' | ')}`)

  // MYD-38: a source without a person field stays team-wide and says so (not a warning).
  await page.getByRole('button', { name: '＋ Add block…' }).click()
  await dialog.waitFor()
  await dialog.getByLabel('Title').fill('Releases (team)')
  await dialog.getByRole('radio', { name: 'KPI tile', exact: true }).check()
  await pick.selectOption({ label: await pick.locator('option', { hasText: 'Releases per stream' }).first().textContent() })
  await dialog.getByText('Team-wide: this source has no Assigned To.').waitFor()
  await dialog.getByRole('button', { name: 'Add block' }).click()
  await dialog.waitFor({ state: 'detached' })
  await tile(page, 'Releases (team)').getByRole('note').filter({ hasText: 'Team-wide: this source has no Assigned To' }).waitFor()
  assert.equal(await tile(page, 'Releases (team)').locator('.notice').count(), 0, 'no warning')
  assert.deepEqual(quiet(errors), [])

  // MYD-37, MYD-01: the block stores the rule, not a name — another person with the same saved block sees their own rows.
  const kept = await page.evaluate(() => localStorage.getItem('demand-planning-views-v1:ana.costa@example.com'))
  assert.match(kept, /Work by person/)
  assert.equal(/Ana Costa/i.test(kept), false, 'no resolved name saved in the block')
  await context.close()
  const ben = await open('ben.okafor@example.com', { 'personal-views/ben.okafor@example.com.json': kept })
  const his = panel(ben.page, 'Work by person')
  await his.locator('table tbody tr').first().waitFor()
  const rows = await pivotRows(his)
  assert.match(rows[0], /^Ben Okafor \d+$/)
  assert.ok(rows.every((row) => /^(Ben Okafor|Total) \d+$/.test(row)), `only Ben's row: ${rows.join(' | ')}`)
  assert.deepEqual(quiet(ben.errors), [])
  await ben.context.close()
})

test('TC-MYD-24, TC-MYD-25: a tab of my own with an Insight on it — kept after a reload, opened again, not seen by another person, never in the shared defaults', async () => {
  const { page, context, errors } = await open('ana.costa@example.com', {})
  const content = page.locator('.content')
  // No tab of my own yet: no tab row.
  assert.equal(await content.getByRole('tablist', { name: 'Tabs of My dashboard' }).count(), 0)
  await page.getByRole('button', { name: '＋ Add tab…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add a tab' })
  await dialog.getByLabel('Tab name').fill('Overview')
  await dialog.getByRole('button', { name: 'Add tab' }).click()
  await dialog.locator('.notice', { hasText: 'already a tab named' }).waitFor()
  await dialog.getByLabel('Tab name').fill('My quality')
  await dialog.getByRole('button', { name: 'Add tab' }).click()
  await dialog.waitFor({ state: 'detached' })
  const tabs = content.getByRole('tablist', { name: 'Tabs of My dashboard' })
  await tabs.getByRole('tab', { name: 'My quality', selected: true }).waitFor()
  await content.locator('.empty-state', { hasText: 'No blocks on this tab yet.' }).waitFor()
  // An Insight on the tab: the block pop-up of My dashboard, Assigned to = Me applies.
  await page.getByRole('button', { name: '＋ Add block…' }).click()
  const block = page.getByRole('dialog', { name: 'Add a block' })
  await block.getByLabel('Title').fill('My work by person')
  await block.getByRole('radio', { name: 'Pivot table', exact: true }).check()
  const pick = block.getByLabel('Data source')
  await pick.selectOption({ label: await pick.locator('option', { hasText: 'Azure DevOps work' }).first().textContent() })
  await block.getByLabel('Rows by').selectOption({ label: 'Assigned to (Dropdown)' })
  await block.getByLabel('Period filter on').selectOption({ value: '' })
  await block.getByRole('button', { name: 'Add block' }).click()
  await block.waitFor({ state: 'detached' })
  await panel(page, 'My work by person').locator('table tbody tr').first().waitFor()
  assert.match((await pivotRows(panel(page, 'My work by person')))[0], /^Ana Costa \d+$/)
  // Overview keeps its own content; the block is on the tab only.
  await tabs.getByRole('tab', { name: 'Overview' }).click()
  await content.getByRole('heading', { name: /^My hours · / }).waitFor()
  assert.equal(await panel(page, 'My work by person').count(), 0)
  await tabs.getByRole('tab', { name: 'My quality' }).click()
  await panel(page, 'My work by person').waitFor()

  // Kept with my personal views; a reload opens the tab again.
  const kept = await page.evaluate(() => localStorage.getItem('demand-planning-views-v1:ana.costa@example.com'))
  assert.match(kept, /my-dashboard-tabs/)
  assert.match(kept, /My work by person/)
  await reloadWithSample(page)
  await navigate(page, 'My dashboard')
  await content.getByRole('tablist', { name: 'Tabs of My dashboard' }).getByRole('tab', { name: 'My quality', selected: true }).waitFor()
  await panel(page, 'My work by person').locator('table tbody tr').first().waitFor()
  assert.deepEqual(quiet(errors), [])
  await context.close()

  // Another person, with Ana's file in Git: no tab, no Insight of hers.
  const ben = await open('ben.okafor@example.com', { 'personal-views/ana.costa@example.com.json': kept })
  assert.equal(await ben.page.locator('.content').getByRole('tablist', { name: 'Tabs of My dashboard' }).count(), 0)
  assert.equal(await ben.page.getByText('My quality').count(), 0)
  assert.equal(await panel(ben.page, 'My work by person').count(), 0)
  assert.deepEqual(quiet(ben.errors), [])
  await ben.context.close()
  assert.equal(puts.filter((path) => path === 'personal-views-defaults.json').length, 0, 'never written to the shared defaults')
})

test('TC-MYD-40: a tab with Completed work — my closed Features with their User Stories and descriptions, a summary, the period, the export, and a block of my own on the same period', async () => {
  const { page, context, errors } = await open('ana.costa@example.com', {})
  const content = page.locator('.content')
  await page.getByRole('button', { name: '＋ Add tab…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add a tab' })
  await dialog.getByLabel('Tab name').fill('PPM')
  await dialog.getByRole('checkbox', { name: /^Start with Completed work/ }).check()
  await dialog.getByRole('button', { name: 'Add tab' }).click()
  await dialog.waitFor({ state: 'detached' })
  // (1) The summary and the hierarchy of this year.
  const year = String(new Date().getUTCFullYear())
  const table = content.locator('.table-panel', { has: page.locator('h2', { hasText: `Completed work · ${year}` }) })
  await table.waitFor()
  const features = Number(await content.locator('.metric-grid article', { hasText: 'Features closed' }).locator('strong').first().innerText())
  assert.ok(features >= 1, 'a closed Feature of mine')
  assert.equal(await table.getByRole('row').count() - 1, features, 'a row per Feature')
  await content.locator('.table-panel', { has: page.locator('h2', { hasText: `Summary per Epic · ${year}` }) }).locator('tbody tr').first().waitFor()
  await table.getByRole('button', { name: 'Expand all' }).click()
  await table.getByText('SFV review of deliverables').first().waitFor()
  assert.match(await text(table), /Feature DoD: IQOQ finished and checklist uploaded/, 'the description')
  // (2) The export holds each User Story under its Feature, open or not.
  await table.getByRole('button', { name: 'Collapse all' }).click()
  await table.getByRole('button', { name: /^Export/ }).click()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: 'CSV (.csv)' }).click()])
  const lines = readFileSync(await download.path(), 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean)
  assert.match(lines[0], /^Title,ID,Type,Feature,Description,Epic,State,Closed/)
  assert.match(lines[1], /,Feature,/)
  assert.match(lines[2], /,User Story,/)
  // (3) A block of my own on the tab follows the tab's period; the choice is kept after a reload.
  await page.getByRole('button', { name: '＋ Add block…' }).click()
  const block = page.getByRole('dialog', { name: 'Add a block' })
  await block.getByLabel('Title').fill('Closed items')
  await block.getByRole('radio', { name: 'KPI tile', exact: true }).check()
  const pick = block.getByLabel('Data source')
  await pick.selectOption({ label: await pick.locator('option', { hasText: 'Azure DevOps work' }).first().textContent() })
  await block.getByLabel('Period filter on').selectOption({ label: 'Closed' })
  await block.getByRole('button', { name: 'Add block' }).click()
  await block.waitFor({ state: 'detached' })
  const closed = async () => Number((await tile(page, 'Closed items').locator('strong').first().innerText()).replace(/\D/g, ''))
  assert.ok(await closed() >= features)
  await content.getByLabel('Year', { exact: true }).selectOption(String(Number(year) - 3))
  await content.getByText(`Nothing of yours was closed in ${Number(year) - 3}.`).waitFor()
  assert.equal(await closed(), 0, 'the block counts the tab’s period')
  await content.getByRole('group', { name: 'Period' }).getByRole('button', { name: 'Date range' }).or(content.getByRole('radio', { name: 'Date range' })).first().click()
  await content.getByLabel('From', { exact: true }).fill(`${year}-01-01`)
  await content.getByLabel('To', { exact: true }).fill(`${year}-12-31`)
  await table.or(content.locator('.table-panel', { hasText: 'Completed work ·' })).first().locator('tbody tr').first().waitFor()
  await reloadWithSample(page)
  await navigate(page, 'My dashboard')
  await content.getByLabel('From', { exact: true }).waitFor()
  assert.equal(await content.getByLabel('From', { exact: true }).inputValue(), `${year}-01-01`)
  // (4) ⋯ hides Completed work; the block stays.
  await page.getByRole('button', { name: /Tab PPM/ }).click()
  await page.getByRole('menuitem', { name: 'Hide Completed work' }).click()
  await content.getByRole('heading', { name: /^Completed work ·/ }).waitFor({ state: 'detached' })
  await tile(page, 'Closed items').waitFor()
  assert.deepEqual(quiet(errors), [])
  await context.close()
})
