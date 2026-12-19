import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { loadSample, navigate, openPage, startApp, text } from './helpers.mjs'

// ACT-34 (TC-ACT-29; product owner, 3 Dec 2026): on Time Writing the row of Your activities — its title, ＋ Add a new
// activity, Close Features, Close Tasks and the save button — is the page's top row, shared with the page ⚙ (last at
// the right), and sticks under the top bar with the cards while the page scrolls; the card below keeps the intro
// sentence and its heading for screen readers. Save works as before from the row (against a mocked dev.azure.com that
// records each PATCH). Synthetic data only; every step waits for what it needs.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const shots = process.env.E2E_SHOTS
const shot = async (page, name) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await page.screenshot({ path: `${shots}/${name}.png` }) }

// The parts of the row, by role and name, inside the page's toolbar.
const parts = (page) => {
  const row = page.locator('.activities-page > .page-toolbar')
  return {
    row,
    items: [
      ['title', row.getByText(/^Your activities for /)],
      ['add', row.getByRole('button', { name: '＋ Add a new activity' })],
      ['close features', row.getByRole('checkbox', { name: 'Close Features' })],
      ['close tasks', row.getByRole('checkbox', { name: 'Close Tasks' })],
      ['save', row.getByRole('button', { name: /^Save \d+ activit|^Nothing to save$/ })],
      ['page ⚙', row.getByRole('button', { name: 'Settings for Time Writing' })],
    ],
  }
}
const middles = async (items) => Promise.all(items.map(async ([name, locator]) => { const box = await locator.boundingBox(); assert.ok(box, `${name} is shown`); return { name, x: box.x, y: box.y + box.height / 2 } }))

test('TC-ACT-29: the title of Your activities, ＋ Add a new activity, Close Features, Close Tasks and Save share the row of the page ⚙ and stay under the top bar with the cards', async () => {
  const { page, context, errors } = await openPage(app, { width: 1280, height: 900, scale: shots ? 2 : undefined, roles: true, init: (name) => { localStorage.setItem('demand-planning-my-name-v1', name) }, initArg: 'Ana Costa' })
  await loadSample(page)
  await navigate(page, 'Time Writing')
  const { row, items } = parts(page)
  await row.getByRole('button', { name: /^Save \d+ activit|^Nothing to save$/ }).waitFor()
  // The card keeps its heading (for screen readers) and the intro sentence; the row is a group named by the title.
  const content = page.locator('.content')
  assert.equal(await content.getByRole('heading', { name: /^Your activities for / }).count(), 1, 'one heading “Your activities for …”, in the card')
  assert.equal(await row.getByRole('heading').count(), 0, 'no heading outside a panel (UI-STANDARDS §1)')
  assert.equal(await page.getByRole('group', { name: /^Your activities for / }).count(), 1)
  assert.match(await text(content.locator('.act-card').first().locator('.act-sub').first()), /^Record your activities for /, 'the intro sentence stays in the card')
  // Nothing that writes is ticked at first.
  assert.equal(await row.getByRole('checkbox', { name: 'Close Features' }).isChecked(), false)
  assert.equal(await row.getByRole('checkbox', { name: 'Close Tasks' }).isChecked(), false)
  for (const width of [1280, 1920]) {
    await page.setViewportSize({ width, height: 900 })
    await page.evaluate(() => window.scrollTo(0, 0))
    const at = await middles(items)
    const spread = Math.max(...at.map((part) => part.y)) - Math.min(...at.map((part) => part.y))
    assert.ok(spread <= 4, `one row at ${width} px: ${JSON.stringify(at)}`)
    assert.deepEqual(at.map((part) => part.name), [...at].sort((a, b) => a.x - b.x).map((part) => part.name), `in order, ⚙ last at the right at ${width} px`)
    // The row is the first thing under the top bar: the cards come after it.
    const order = await page.evaluate(() => document.querySelector('.activities-page > .page-toolbar').getBoundingClientRect().bottom <= document.querySelector('.act-top').getBoundingClientRect().top)
    assert.ok(order, `the row is above the cards at ${width} px`)
  }
  await shot(page, 'activities-row-1-top')
  // Scrolled down: the row sits right under the top bar, the cards right under the row, Save can be clicked there.
  await page.setViewportSize({ width: 1280, height: 600 })
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await page.waitForFunction(() => window.scrollY > 200)
  // The narrower window wraps the top bar; its new height reaches --topbar-h one frame later (ResizeObserver, ACT-22):
  // wait for the sticky row to follow it, then measure.
  await page.waitForFunction(() => Math.abs(document.querySelector('.activities-page > .page-toolbar').getBoundingClientRect().top - document.querySelector('header.topbar').getBoundingClientRect().bottom) <= 1, null, { timeout: 5000 }).catch(() => undefined)
  const stuck = await page.evaluate(() => {
    const bar = document.querySelector('header.topbar').getBoundingClientRect(), row = document.querySelector('.activities-page > .page-toolbar').getBoundingClientRect(), cards = document.querySelector('.act-top').getBoundingClientRect()
    return { row: Math.abs(row.top - bar.bottom), cards: Math.abs(cards.top - row.bottom) }
  })
  assert.ok(stuck.row <= 1, `the row sits under the top bar (${stuck.row}px)`)
  assert.ok(stuck.cards <= 1, `the cards sit under the row (${stuck.cards}px)`)
  for (const [name, locator] of items) {
    const onTop = await locator.evaluate((element) => { const box = element.getBoundingClientRect(); const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2); return Boolean(hit && (element.contains(hit) || hit.contains(element) || hit.closest('label')?.contains(element))) })
    assert.ok(onTop, `${name} is visible and not covered after scrolling`)
  }
  await shot(page, 'activities-row-2-scrolled')
  // Narrow screens: not sticky, every part still shown (the row wraps), nothing wider than the page.
  await page.setViewportSize({ width: 760, height: 900 })
  await page.evaluate(() => window.scrollTo(0, 0))
  assert.equal(await row.evaluate((element) => getComputedStyle(element).position), 'static')
  await middles(items)
  assert.ok(await row.evaluate((element) => element.scrollWidth <= element.clientWidth + 1), 'the row wraps instead of overflowing')
  assert.deepEqual(errors, [])
  await context.close()
})

// A mocked dev.azure.com: one Active Feature with the person's Time Writing story and this month's Task.
const now = new Date()
const label = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const me = 'lead@example.com'
const raw = (id, type, title, parent) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Quality', 'System.WorkItemType': type, 'System.Title': title, 'System.State': 'Active', 'System.AreaPath': 'Quality', 'System.IterationPath': 'Quality\\PI 1', ...(parent ? { 'System.Parent': parent } : {}), 'System.AssignedTo': { displayName: 'Lea Lead', uniqueName: me } } })
function fakeAzure() {
  const world = [raw(100, 'Epic', 'Quality stream'), raw(200, 'Feature', 'Core platform', 100), raw(201, 'User Story', 'Core platform - Time Writing', 200), raw(202, 'Task', `${label} | Core platform`, 201)], patches = []
  const route = (route) => {
    const request = route.request(), url = new URL(request.url()), path = decodeURIComponent(url.pathname)
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
    if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Quality', includeChildren: true }] })
    if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: [{ target: { id: 100 } }] })
    if (path.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: world.filter((item) => ids.includes(item.id)) }) }
    if (path.endsWith('/_apis/wit/wiql')) {
      const query = JSON.parse(request.postData() ?? '{}').query ?? ''
      const one = /\[System\.Parent\] = (\d+)/.exec(query), many = /\[System\.Parent\] IN \(([\d,\s]+)\)/.exec(query)
      const parents = one ? [Number(one[1])] : (many?.[1] ?? '').split(',').map(Number), after = Number(/\[System\.Id\] > (\d+)/.exec(query)?.[1] ?? 0)
      return json({ workItems: world.filter((item) => parents.includes(item.fields['System.Parent']) && item.id > after).map((item) => ({ id: item.id })) })
    }
    const update = /\/_apis\/wit\/workitems\/(\d+)$/.exec(path)
    if (update && request.method() === 'PATCH') {
      const item = world.find((entry) => entry.id === Number(update[1])), body = JSON.parse(request.postData() ?? '[]')
      patches.push({ id: item.id, body })
      for (const entry of body) if (entry.path?.startsWith('/fields/')) item.fields[entry.path.slice(8)] = entry.value
      item.rev += 1
      return json(item)
    }
    return json({ value: [] })
  }
  return { route, patches }
}
const cloud = { id: 'tw', url: 'https://dev.azure.com/example/Quality/_backlogs/backlog/Team%20A/Epics', token: 'x'.repeat(52), reason: 'Time Writing', role: 'time-tracking', showInMenu: true, creatorEmail: me }

test('TC-ACT-29: Save in the top row of Time Writing writes the hours as before', async () => {
  const azure = fakeAzure()
  const { page, context, errors } = await openPage(app, { width: 1280, height: 900, roles: true, init: ({ list, email }) => {
    localStorage.setItem('demand-planning-work-email-v1', email)
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(list))
  }, initArg: { list: [cloud], email: me } })
  await context.route('https://dev.azure.com/**', azure.route)
  const failed = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(failed, () => failed.getByRole('button', { name: 'Close', exact: true }).last().click())
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await navigate(page, 'Time Writing')
  const { row } = parts(page)
  await row.getByRole('button', { name: 'Nothing to save' }).waitFor()
  assert.ok(await row.getByRole('button', { name: 'Nothing to save' }).isDisabled(), 'nothing to save before an hour is entered')
  await page.getByLabel('Actual hours for Core platform').fill('6')
  await row.getByRole('button', { name: 'Save 1 activity' }).click()
  await page.locator('.act-message', { hasText: '1 updated' }).waitFor()
  const hours = azure.patches.find((patch) => patch.id === 202 && patch.body.some((entry) => entry.path === '/fields/Microsoft.VSTS.Scheduling.CompletedWork'))
  assert.ok(hours, 'the hours of the month Task are written')
  assert.equal(hours.body.find((entry) => entry.path === '/fields/Microsoft.VSTS.Scheduling.CompletedWork').value, 6)
  await row.getByRole('button', { name: 'Nothing to save' }).waitFor()
  assert.deepEqual(errors, [])
  await context.close()
})
