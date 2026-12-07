import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { loadSample, navigate, openPage, profileItem, startApp, text } from './helpers.mjs'
import { tourSteps } from '../src/guidedTour.ts'

// The guided tour (TOUR-01…TOUR-10, TC-TOUR-01…06): it starts by itself on a first open before Get started, Take the
// tour replays it, its steps with the keyboard, no data / the sample / phone width, and that it writes nothing but
// its flag. No network: the synthetic sample, and a mocked GitHub for the scenario with Git storage connected.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const tourKey = 'demand-planning-tour-v1'
const usageKey = 'demand-planning-usage-v1'
// The steps come from the app (TOUR-04); TC-TOUR-06 checks their titles and the exact element each points at.
const titles = tourSteps.map((step) => step.title)
const count = tourSteps.length
const stepAt = (n) => tourSteps[n - 1]
const headingOf = { home: 'Home', activities: 'Time Writing', mywork: 'My Tasks [Board]', mydash: 'My dashboard' }
const pageOf = Object.fromEntries(tourSteps.filter((step) => step.page).map((step) => [step.title, headingOf[step.page]]))

const anyTour = (page) => page.getByRole('dialog', { name: /^Guided tour, step / })
const getStarted = (page) => page.getByRole('dialog', { name: 'Get started', exact: true })
// The page shown, waited for (a step opens its page in an effect after its pop-up is drawn).
const waitHeading = (page, name) => page.waitForFunction((label) => document.querySelector('header.topbar h1')?.textContent.trim() === label, name)
const storage = (page) => page.evaluate(() => Object.fromEntries(Object.entries(localStorage)))
const counting = () => { if (!localStorage.getItem('demand-planning-usage-v1')) localStorage.setItem('demand-planning-usage-v1', JSON.stringify({ enabled: true, since: '2026-01-01', counts: {} })) }

// The step's pop-up (exact name), returned once shown.
async function atStep(page, n) {
  const dialog = page.getByRole('dialog', { name: `Guided tour, step ${n} of ${count}: ${titles[n - 1]}`, exact: true })
  await dialog.waitFor()
  assert.equal(await text(dialog.locator('.eyebrow')), `Step ${n} of ${count}`)
  assert.equal(await text(dialog.getByRole('heading', { level: 2 })), titles[n - 1])
  return dialog
}
// The step's element is found in the page as the app finds it (TOUR-10, findTourTarget): the first shown match of
// target whose accessible name or text starts with label.
// The highlight is measured in a requestAnimationFrame after each step change: wait until the outline is round the
// step's element (4 px out) and the pop-up is next to it, inside the window.
async function waitHighlighted(page, step) {
  await page.waitForFunction((step) => {
    const element = [...document.querySelectorAll(step.target)].find((item) => item.getClientRects().length > 0 && (!step.label || (item.getAttribute('aria-label') ?? item.textContent ?? '').trim().startsWith(step.label))) ?? null
    const spot = document.querySelector('.tour-spot'), pop = document.querySelector('.tour-pop')
    if (!spot || !element || !pop || pop.classList.contains('tour-pop-centred')) return false
    const a = spot.getBoundingClientRect(), b = element.getBoundingClientRect(), p = pop.getBoundingClientRect()
    const near = (x, y) => Math.abs(x - y) <= 1.5
    return near(a.top, b.top - 4) && near(a.left, b.left - 4) && near(a.width, b.width + 8) && near(a.height, b.height + 8)
      && p.left >= 0 && p.top >= 0 && p.right <= window.innerWidth && p.bottom <= window.innerHeight
  }, { target: step.target, label: step.label })
}
// Highlighted when the step's element is shown, else centred with no outline (TOUR-07).
async function waitPlaced(page, step) {
  await page.waitForFunction((step) => {
    const element = [...document.querySelectorAll(step.target)].find((item) => item.getClientRects().length > 0 && (!step.label || (item.getAttribute('aria-label') ?? item.textContent ?? '').trim().startsWith(step.label))) ?? null
    if (!element) return Boolean(document.querySelector('.tour-pop.tour-pop-centred')) && !document.querySelector('.tour-spot')
    const spot = document.querySelector('.tour-spot')
    if (!spot) return false
    const a = spot.getBoundingClientRect(), b = element.getBoundingClientRect()
    return Math.abs(a.top - (b.top - 4)) <= 1.5 && Math.abs(a.left - (b.left - 4)) <= 1.5 && Math.abs(a.width - (b.width + 8)) <= 1.5
  }, { target: step.target, label: step.label })
}
async function waitCentred(page) {
  await page.waitForFunction(() => document.querySelector('.tour-pop.tour-pop-centred') && !document.querySelector('.tour-spot'))
}
const waitFocus = (page, label) => page.waitForFunction((name) => document.activeElement?.textContent?.trim() === name, label)
const waitProfileFocus = (page) => page.waitForFunction(() => document.activeElement?.classList.contains('profile-button'))
const noSideScroll = (page) => page.evaluate(() => {
  const pop = document.querySelector('.tour-pop').getBoundingClientRect()
  return document.documentElement.scrollWidth <= document.documentElement.clientWidth && pop.left >= 0 && pop.right <= window.innerWidth
})
const next = (page) => page.getByRole('button', { name: 'Next', exact: true }).click()

// Every step with Next, checking its count, title, page and highlight (or centred text); ends on the last step.
async function walk(page, { each } = {}) {
  for (let n = 1; n <= count; n++) {
    if (n > 1) await next(page)
    await atStep(page, n)
    const title = titles[n - 1]
    if (pageOf[title]) await waitHeading(page, pageOf[title])
    await waitPlaced(page, stepAt(n))
    if (each) await each(n)
  }
}

test('TC-TOUR-01: a first open starts the tour before Get started; Get started opens when the tour ends; a reload does not start the tour again', async () => {
  const { page, context, errors } = await openPage(app, { guide: true, tour: true })
  const step1 = await atStep(page, 1)
  assert.equal(await getStarted(page).count(), 0, 'Get started waits for the tour')
  assert.equal((await storage(page))[tourKey], 'seen')
  await waitHeading(page, 'Home')

  await step1.getByRole('button', { name: 'Skip tour', exact: true }).click()
  await anyTour(page).waitFor({ state: 'detached' })
  const guide = getStarted(page)
  await guide.waitFor()
  assert.match(await text(guide), /Connect Git storage/)
  await waitHeading(page, 'Home')

  // Close Get started (not dismissed for good) and reload: Get started opens by itself again, the tour does not.
  await guide.getByRole('button', { name: 'Close', exact: true }).last().click()
  await guide.waitFor({ state: 'detached' })
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await getStarted(page).waitFor()
  assert.equal(await anyTour(page).count(), 0, 'no tour after a reload')

  // A second tab of the same browser profile.
  const second = await context.newPage()
  await second.goto(app.url)
  await second.locator('.sidebar nav').waitFor()
  await getStarted(second).waitFor()
  assert.equal(await anyTour(second).count(), 0, 'no tour in a second tab')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-TOUR-02: Take the tour in the profile menu replays the tour from step 1; Finish returns to the page shown before and the focus to the profile button', async () => {
  const { page, context, errors } = await openPage(app, { init: counting })
  await loadSample(page)
  await navigate(page, 'Team overview')
  const usage = (await storage(page))[usageKey]
  assert.match(usage, /"overview":1/)

  await profileItem(page, 'Take the tour')
  const step1 = await atStep(page, 1)
  assert.equal(await page.getByRole('menu', { name: 'Profile' }).count(), 0, 'the profile menu closes')
  await waitHeading(page, 'Home')
  assert.equal(await step1.getByRole('button', { name: 'Back', exact: true }).count(), 0)
  for (let n = 2; n <= count; n++) { await next(page); await atStep(page, n) }
  const last = await atStep(page, count)
  await waitHeading(page, 'My dashboard')
  assert.equal(await last.getByRole('button', { name: 'Next', exact: true }).count(), 0, 'Finish instead of Next')
  await last.getByRole('button', { name: 'Finish', exact: true }).click()
  await anyTour(page).waitFor({ state: 'detached' })
  await waitProfileFocus(page)
  await waitHeading(page, 'Team overview')

  // Again, and Escape on step 3: ends at once, no question.
  await profileItem(page, 'Take the tour')
  await atStep(page, 1)
  await next(page); await atStep(page, 2)
  await next(page); await atStep(page, 3)
  await page.keyboard.press('Escape')
  await anyTour(page).waitFor({ state: 'detached' })
  await waitProfileFocus(page)
  assert.equal(await page.getByRole('dialog').count(), 0, 'no question')
  await waitHeading(page, 'Team overview')

  // TOUR-08: the pages the tour opened (and the page shown again) are not counted as visits.
  assert.equal((await storage(page))[usageKey], usage)
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-TOUR-03: the steps with Back, Next and Finish; Tab and Shift+Tab stay in the pop-up; Escape ends the tour; a step without its element is centred', async () => {
  const { page, context, errors } = await openPage(app)
  await profileItem(page, 'Take the tour')
  const step1 = await atStep(page, 1)
  await waitHighlighted(page, stepAt(1))
  assert.equal(await step1.getAttribute('aria-modal'), 'true')
  const describedBy = await step1.getAttribute('aria-describedby')
  assert.match(await text(page.locator(`[id="${describedBy}"]`)), /^Home has one tile per area\./)
  await waitFocus(page, 'Next')
  assert.equal(await step1.getByRole('button', { name: 'Back', exact: true }).count(), 0)

  // Tab and Shift+Tab move only between Skip tour and Next.
  for (const [key, label] of [['Tab', 'Skip tour'], ['Tab', 'Next'], ['Tab', 'Skip tour'], ['Shift+Tab', 'Next'], ['Shift+Tab', 'Skip tour'], ['Shift+Tab', 'Next']]) {
    await page.keyboard.press(key)
    await waitFocus(page, label)
  }
  // Focus that reaches the page behind another way is brought back into the pop-up.
  await page.evaluate(() => document.querySelector('.sidebar nav button').focus())
  await waitFocus(page, 'Next')

  // A click beside the pop-up (on a menu item) lands on the layer: nothing happens on the page behind.
  const item = await page.locator('.sidebar nav button', { hasText: 'Time Writing' }).first().boundingBox()
  const x = item.x + item.width / 2, y = item.y + item.height / 2
  assert.equal(await page.evaluate(([px, py]) => document.elementFromPoint(px, py)?.className, [x, y]), 'tour-layer')
  await page.mouse.click(x, y)
  await atStep(page, 1)
  await waitHeading(page, 'Home')

  // Next to step 5, Back once, Next again; step 5 (Background jobs: no job yet) is centred with no outline.
  for (let n = 2; n <= 5; n++) { await next(page); await atStep(page, n) }
  const jobs = await atStep(page, 5)
  await waitCentred(page)
  assert.match(await text(jobs), /⟳ n running/)
  await jobs.getByRole('button', { name: 'Back', exact: true }).click()
  await atStep(page, 4)
  await waitHighlighted(page, stepAt(4))
  await next(page)
  await atStep(page, 5)
  await waitCentred(page)
  for (let n = 6; n <= count; n++) {
    await next(page)
    await atStep(page, n)
    if (pageOf[titles[n - 1]]) await waitHeading(page, pageOf[titles[n - 1]])
    await waitPlaced(page, stepAt(n))
    await waitFocus(page, n === count ? 'Finish' : 'Next')
  }
  await page.getByRole('button', { name: 'Finish', exact: true }).click()
  await anyTour(page).waitFor({ state: 'detached' })
  assert.equal(await page.getByRole('dialog').count(), 0)
  await waitHeading(page, 'Home')

  // Escape on step 1 ends it at once too.
  await profileItem(page, 'Take the tour')
  await atStep(page, 1)
  await page.keyboard.press('Escape')
  await anyTour(page).waitFor({ state: 'detached' })
  assert.equal(await page.getByRole('dialog').count(), 0)
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-TOUR-04: the tour works with no data and with the sample; at phone width the menu step opens ☰ and closes it when left, and no step scrolls sideways', async () => {
  // No data.
  {
    const { page, context, errors } = await openPage(app)
    await profileItem(page, 'Take the tour')
    await walk(page)
    await page.getByRole('button', { name: 'Finish', exact: true }).click()
    await anyTour(page).waitFor({ state: 'detached' })
    assert.equal(await page.locator('.notice.error, [role="alert"]').count(), 0, 'no error message')
    assert.deepEqual(errors, [])
    await context.close()
  }
  // The synthetic sample: every step shows its count and title; a step whose element is not on the page is centred.
  {
    const { page, context, errors } = await openPage(app)
    await loadSample(page)
    await profileItem(page, 'Take the tour')
    for (let n = 1; n <= count; n++) {
      if (n > 1) await next(page)
      const dialog = await atStep(page, n)
      assert.ok((await text(dialog.locator('p').nth(1))).length > 40, 'the step’s text')
      if (pageOf[titles[n - 1]]) await waitHeading(page, pageOf[titles[n - 1]])
      await waitPlaced(page, stepAt(n))
    }
    await page.getByRole('button', { name: 'Finish', exact: true }).click()
    await anyTour(page).waitFor({ state: 'detached' })
    assert.deepEqual(errors, [])
    await context.close()
  }
  // Phone width, 390 × 844.
  {
    const { page, context, errors } = await openPage(app, { width: 390, height: 844 })
    const shell = page.locator('.app-shell')
    const navOpen = () => shell.evaluate((element) => element.classList.contains('nav-open'))
    await profileItem(page, 'Take the tour')
    await walk(page, { each: async (n) => {
      assert.ok(await noSideScroll(page), `step ${n}: no sideways scroll, the pop-up inside the width`)
      if (n === 2) assert.equal(await navOpen(), true, 'the menu step opens ☰')
      if (n === 3) { await page.locator('.app-shell:not(.nav-open)').waitFor(); assert.equal(await page.getByRole('button', { name: 'Open menu', exact: true }).getAttribute('aria-expanded'), 'false') }
    } })
    await page.getByRole('button', { name: 'Finish', exact: true }).click()
    await anyTour(page).waitFor({ state: 'detached' })

    // Skip tour on the menu step: the start page with the menu closed.
    await profileItem(page, 'Take the tour')
    await atStep(page, 1)
    await next(page)
    await atStep(page, 2)
    await waitHighlighted(page, stepAt(2))
    assert.equal(await navOpen(), true)
    await page.getByRole('button', { name: 'Skip tour', exact: true }).click()
    await anyTour(page).waitFor({ state: 'detached' })
    await page.locator('.app-shell:not(.nav-open)').waitFor()
    await waitHeading(page, 'Home')
    assert.deepEqual(errors, [])
    await context.close()
  }
})

test('TC-TOUR-05: the tour sends no request to Azure DevOps or Git and changes no local value but its flag; it does not start by itself after Get started was dismissed or a setup step was done', async () => {
  // Git storage connected (a required setup step done) against a mocked GitHub, the flag removed, counting on.
  const connect = () => {
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.removeItem('demand-planning-tour-v1')
    if (!localStorage.getItem('demand-planning-usage-v1')) localStorage.setItem('demand-planning-usage-v1', JSON.stringify({ enabled: true, since: '2026-01-01', counts: {} }))
  }
  const { page, context, errors } = await openPage(app, { guide: true, tour: true, init: connect })
  await context.route('https://dev.azure.com/**', (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
  await context.route('https://api.github.com/**', (route) => {
    const url = new URL(route.request().url())
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (url.pathname === '/repos/example/storage') return json({ permissions: { push: true } })
    if (url.pathname === '/repos/example/storage/commits') return json([])
    if (url.pathname === '/repos/example/storage/branches/main') return json({ name: 'main' })
    return json({ message: 'Not Found' }, 404)
  })
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  // Get started opens by itself (the PAT still to do) once the Git read is over; the tour did not start before it.
  const guide = getStarted(page)
  await guide.waitFor()
  await guide.locator('text=Connect Git storage').waitFor()
  assert.equal(await anyTour(page).count(), 0, 'no tour by itself with Git storage connected')
  assert.equal((await storage(page))[tourKey], undefined)
  await guide.getByRole('button', { name: 'Close', exact: true }).last().click()
  await guide.waitFor({ state: 'detached' })
  await loadSample(page)
  await navigate(page, 'Team overview')
  // SPD-34: the draw of Team overview is stored a moment after it is painted; wait for it, so it is not taken for a
  // change made by the tour (the tour itself records nothing).
  await page.waitForFunction(() => { try { return (JSON.parse(localStorage.getItem('demand-planning-page-speed-v1') ?? '{}').pages?.overview ?? []).length > 0 } catch { return false } })

  const before = await storage(page)
  const requests = []
  page.on('request', (request) => { if (/^https:\/\/(dev\.azure\.com|api\.github\.com)\//.test(request.url())) requests.push(`${request.method()} ${request.url()}`) })
  await profileItem(page, 'Take the tour')
  await atStep(page, 1)
  for (let n = 2; n <= count; n++) { await next(page); await atStep(page, n) }
  await page.getByRole('button', { name: 'Finish', exact: true }).click()
  await anyTour(page).waitFor({ state: 'detached' })
  await waitProfileFocus(page)
  await waitHeading(page, 'Team overview')
  const afterTour = await storage(page)
  assert.deepEqual(requests, [], 'no request to Azure DevOps or GitHub during the tour')
  const changed = [...new Set([...Object.keys(before), ...Object.keys(afterTour)])].filter((key) => before[key] !== afterTour[key])
  assert.deepEqual(changed, [tourKey], 'only the tour flag changes')
  assert.equal(afterTour[tourKey], 'seen')
  assert.equal(afterTour[usageKey], before[usageKey], 'usage counts unchanged')
  assert.deepEqual(errors, [])
  await context.close()

  // Get started dismissed: no tour by itself; Take the tour still starts it.
  {
    const { page, context, errors } = await openPage(app, { tour: true })
    await page.locator('.home').waitFor()
    assert.equal(await anyTour(page).count(), 0, 'no tour by itself after Get started was dismissed')
    assert.equal((await storage(page))[tourKey], undefined)
    await profileItem(page, 'Take the tour')
    await atStep(page, 1)
    assert.deepEqual(errors, [])
    await context.close()
  }
  // Any value but "seen" counts as not seen: the tour starts by itself.
  for (const value of ['Seen', 'true', '1']) {
    const { page, context, errors } = await openPage(app, { guide: true, tour: true, init: (flag) => { if (!sessionStorage.getItem('set')) { sessionStorage.setItem('set', '1'); localStorage.setItem('demand-planning-tour-v1', flag) } }, initArg: value })
    await atStep(page, 1)
    assert.equal((await storage(page))[tourKey], 'seen')
    assert.deepEqual(errors, [])
    await context.close()
  }
})

test('TC-TOUR-06: with data, each step points at the exact button or field it names — ↻ Refresh, Setup, your initial, the month, ＋ Add a new activity, the hours table, Save, the type filter, Edit, Close <type>, ＋ Add block…', async () => {
  const { page, context, errors } = await openPage(app, { roles: 'Admin', init: () => localStorage.setItem('demand-planning-my-name-v1', 'Chen Wei') })
  await loadSample(page)
  await profileItem(page, 'Take the tour')
  // The element each step must outline, by its own name or text (not the whole page).
  const expected = {
    refresh: /^Refresh from Azure$/, month: /^Month/, setup: /^Setup · \d\/4$/, profile: /^Profile \(/, add: /^＋ Add a new activity$/, hours: /Planned \(h\).*Actual \(h\)/,
    save: /^(Nothing to save|Save)/, filter: /^All$/, edit: /^Edit$/, close: /^Close (Feature|User Story|Task)$/, mydash: /^＋ Add block…$/,
  }
  await walk(page, { each: async (n) => {
    const step = stepAt(n)
    if (!expected[step.id]) return
    await waitHighlighted(page, step)
    const name = await page.evaluate((step) => { const element = [...document.querySelectorAll(step.target)].find((item) => item.getClientRects().length > 0 && (!step.label || (item.getAttribute('aria-label') ?? item.textContent ?? '').trim().startsWith(step.label))) ?? null; return (element.getAttribute('aria-label') ?? element.textContent).trim() }, { target: step.target, label: step.label })
    assert.match(name, expected[step.id], `step ${n} (${step.title}) points at ${name}`)
  } })
  await page.getByRole('button', { name: 'Finish', exact: true }).click()
  await anyTour(page).waitFor({ state: 'detached' })
  assert.deepEqual(errors, [])
  await context.close()
})
