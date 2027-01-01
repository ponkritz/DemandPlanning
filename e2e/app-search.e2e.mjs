import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { loadSample, openPage, startApp, text } from './helpers.mjs'

// Search the app (NAV-113…NAV-115), with the synthetic sample: the search bar of the top bar and Ctrl K.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })
const searchOf = (page) => page.getByRole('dialog', { name: 'Search the app' })

test('TC-NAV-76: the search bar finds a page, a setting and a work item; Enter opens the first and the arrow keys move', async () => {
  const { page, context, errors } = await openPage(app)
  await loadSample(page)
  const bar = page.locator('header.topbar').getByRole('button', { name: 'Search the app (Ctrl K)' })
  await bar.click()
  const search = searchOf(page), field = search.getByLabel('Search the app', { exact: true })
  await field.fill('pulse')
  const first = search.getByRole('listbox', { name: 'Places found' }).getByRole('option').first()
  assert.match(await text(first), /^Pulse Check/)
  await field.press('ArrowDown')
  assert.equal(await first.evaluate((node) => node === document.activeElement), true, '↓ moves to the first result')
  await page.keyboard.press('Enter')
  await page.locator('header.topbar h1').filter({ hasText: 'Pulse Check' }).waitFor()
  // A setting, from Ctrl K.
  await page.keyboard.press('Control+k')
  await field.fill('month locks')
  await search.getByRole('option').filter({ hasText: 'Month locks' }).first().waitFor()
  // A work item by a word of its title, then by its number.
  await field.fill('leave')
  const items = search.getByRole('region', { name: 'Work items' }).getByRole('link')
  await items.first().waitFor()
  assert.ok(await items.count() <= 8)
  const id = /^#(\d+)/.exec(await text(items.first()))[1]
  await field.fill(`#${id}`)
  await items.filter({ hasText: `#${id}` }).first().waitFor()
  assert.ok((await text(items.first())).startsWith(`#${id} `), 'the item itself is first')
  assert.match(await items.first().getAttribute('href'), /^https:\/\//)
  assert.deepEqual([await items.first().getAttribute('target'), await items.first().getAttribute('rel')], ['_blank', 'noreferrer'])
  await field.fill('nothing like this at all')
  await search.getByText('Nothing matches').waitFor()
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-NAV-77: a problem typed in the search is answered; Troubleshooting opens the chapter', async () => {
  const { page, context, errors } = await openPage(app)
  await loadSample(page)
  await page.keyboard.press('Control+k')
  await searchOf(page).getByLabel('Search the app', { exact: true }).fill('greyed out')
  await searchOf(page).getByRole('region', { name: 'Troubleshooting' }).getByRole('button', { name: /^A button is greyed out/ }).click()
  await searchOf(page).getByText('Read the line next to it').waitFor()
  // Escape closes the answer, then the pop-up.
  await page.keyboard.press('Escape')
  await searchOf(page).getByText('Read the line next to it').waitFor({ state: 'detached' })
  await page.keyboard.press('Escape')
  await searchOf(page).waitFor({ state: 'detached' })
  await page.keyboard.press('Control+k')
  await searchOf(page).getByLabel('Search the app', { exact: true }).fill('greyed out')
  // The typed words go to Ask the app.
  await searchOf(page).getByRole('button', { name: 'Ask the app: “greyed out”' }).click()
  const ask = page.getByRole('dialog', { name: 'Ask the app' })
  await ask.getByText('greyed out').first().waitFor()
  await page.keyboard.press('Escape')
  await ask.waitFor({ state: 'detached' })
  await page.locator('header.topbar').getByRole('button', { name: /^Profile/ }).click()
  await page.getByRole('menuitem', { name: 'Troubleshooting' }).click()
  const heading = page.getByRole('heading', { name: 'Troubleshooting and FAQ', exact: true })
  await heading.waitFor()
  await page.waitForFunction((node) => { const top = node.getBoundingClientRect().top; return top >= 0 && top < window.innerHeight }, await heading.elementHandle())
  assert.deepEqual(errors, [])
  await context.close()
})
