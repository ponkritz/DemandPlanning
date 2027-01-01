import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { navigate, openSampleOnGit, startApp } from './helpers.mjs'

// CAP-127…CAP-130: every visual of Team Capacity's tabs has one ⋯ menu — the Tool Owner edits, moves, hides and resets it for
// everyone; the change is one entry of the shared views defaults in Git.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const file = 'personal-views-defaults.json'
const panel = (page, name) => page.getByRole('main').locator('article.panel', { has: page.getByRole('heading', { name, level: 2 }) }).first()
const menu = async (page, scope, item) => { await scope.locator('.visual-actions, .visual-bar').first().getByRole('button', { name: /^More actions: / }).click(); await page.getByRole('menuitem', { name: item, exact: true }).click() }
const stored = (repo) => JSON.parse(repo.read(file) ?? '{"filters":{}}').filters
async function until(check, what) { for (let step = 0; step < 100; step++) { if (check()) return; await new Promise((done) => { setTimeout(done, 100) }) } assert.fail(what) }

test('TC-CAP-82: every Team Capacity visual has a ⋯ menu; the Tool Owner renames, sizes, trims, moves, hides, redraws and resets one for everyone', async () => {
  const { page, context, errors, repo } = await openSampleOnGit(app, { width: 1440 })
  const main = page.getByRole('main')
  await navigate(page, 'Team Capacity')
  // Every visual of every tab has the menu.
  for (const [tab, count] of [['Overview', 4], ['Workload', 5], ['Streams', 4], ['Plan quality', 3], ['Utilization', 1]]) {
    await main.getByRole('tab', { name: tab, exact: true }).click()
    await main.locator('.visual-grid').first().waitFor()
    assert.equal(await main.locator('.visual-grid button[aria-haspopup="menu"]').count(), count, tab)
  }
  // Edit: title, width, lines and columns.
  await main.getByRole('tab', { name: 'Workload', exact: true }).click()
  const forecast = main.locator('[data-visual="forecast"]')
  await menu(page, forecast, 'Edit…')
  const dialog = page.getByRole('dialog', { name: /^Edit / })
  await dialog.getByLabel('Title').fill('Month-end outlook')
  await dialog.getByLabel('Width').selectOption('6')
  await dialog.getByLabel(/^Lines shown/).selectOption('3')
  assert.ok(await dialog.getByRole('checkbox', { name: 'Person', exact: true }).isDisabled(), 'the first column stays')
  await dialog.getByRole('checkbox', { name: 'Capacity h', exact: true }).uncheck()
  await dialog.getByRole('checkbox', { name: 'Month elapsed', exact: true }).uncheck()
  await dialog.getByRole('button', { name: 'Save to Git' }).click()
  await dialog.waitFor({ state: 'detached' })
  await panel(page, 'Month-end outlook').waitFor()
  assert.match(await forecast.getAttribute('class'), /visual-w6/)
  assert.equal(await forecast.locator('tbody tr').count(), 3)
  assert.deepEqual(await forecast.locator('th').allTextContents(), ['Person', 'Plan h', 'Recorded h', 'Projected h', 'vs plan', 'Status'])
  assert.equal(await forecast.locator('tbody tr').first().locator('td').count(), 6, 'the cells go with their column')
  assert.equal(await forecast.locator('.dash-card').count(), 3)
  assert.deepEqual(stored(repo)['visual:teamcapacity:forecast'], { title: 'Month-end outlook', width: 6, rows: 3, hidden: { 'Forecast by team member': ['Capacity h'], Cards: ['Month elapsed'] } })
  // Move and hide.
  await menu(page, forecast, 'Move up')
  await until(() => stored(repo)['visual-order:teamcapacity:capacity']?.[0] === 'forecast', 'the order is saved')
  await main.locator('.visual-cell').first().locator('h2', { hasText: 'Month-end outlook' }).waitFor()
  await menu(page, main.locator('[data-visual="look"]'), 'Hide for everyone')
  await main.locator('.visual-hidden', { hasText: 'People to look at' }).waitFor()
  assert.equal(await main.locator('[data-visual="look"]').count(), 0)
  await main.getByRole('button', { name: 'Show People to look at' }).click()
  await main.locator('[data-visual="look"]').waitFor()
  await until(() => !('visual:teamcapacity:look' in stored(repo)), 'an unchanged visual leaves no entry')
  // Another chart in place of the heatmap.
  const heat = main.locator('[data-visual="heatmap"]')
  await menu(page, heat, 'Change to another chart…')
  const editor = page.getByRole('dialog', { name: 'Chart in place of Utilization by month' })
  await editor.getByRole('button', { name: 'Save to Git' }).click()
  await editor.waitFor({ state: 'detached' })
  await until(() => stored(repo)['visual:teamcapacity:heatmap']?.chart?.source === 'builtin:capacity-months', 'the chart is saved')
  await heat.getByRole('heading', { name: 'Recorded hours per person and month' }).waitFor()
  assert.equal(await heat.locator('table.dash-heat').count(), 0)
  assert.ok(!/Ann|"cells"/.test(JSON.stringify(stored(repo)['visual:teamcapacity:heatmap'])), 'settings only, no figures')
  // Reset brings the original back.
  await menu(page, heat, 'Reset to the original')
  await heat.locator('table.dash-heat').waitFor()
  await menu(page, forecast, 'Reset to the original')
  await main.getByRole('heading', { name: /^Where .* is heading/ }).waitFor()
  assert.ok((await forecast.locator('th').allTextContents()).includes('Capacity h'))
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-CAP-83: someone without the right sees what the Tool Owner saved, without the ⋯ menus', async () => {
  const views = { schema: 1, kind: 'personal-views', sections: {}, menu: { pinned: [], hidden: [] }, filters: { 'visual:teamcapacity:rebalancing': { title: 'Moves', off: false }, 'visual:teamcapacity:look': { off: true }, 'visual:teamcapacity:forecast': 'damaged' } }
  const { defaultPolicy } = await import('../src/access.ts')
  const policy = defaultPolicy(); policy.defaultRole = 'People Manager'
  const { page, context, errors } = await openSampleOnGit(app, { width: 1440, policy, routes: (opened) => opened.addInitScript((value) => { localStorage.setItem('demand-planning-views-v1:defaults', value) }, JSON.stringify(views)) })
  const main = page.getByRole('main')
  await navigate(page, 'Team Capacity')
  await main.getByRole('tab', { name: 'Workload', exact: true }).click()
  await main.getByRole('heading', { name: 'Moves', level: 2 }).waitFor()
  await main.getByRole('heading', { name: /^Where .* is heading/ }).waitFor()
  assert.equal(await main.locator('[data-visual="look"]').count(), 0)
  assert.equal(await main.locator('.visual-hidden').count(), 0)
  assert.equal(await main.locator('.visual-grid button[aria-haspopup="menu"]').count(), 0)
  assert.deepEqual(errors, [])
  await context.close()
})
