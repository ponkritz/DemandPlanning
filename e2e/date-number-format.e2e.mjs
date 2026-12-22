import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { openPage, startApp, text } from './helpers.mjs'

// UI-57, UI-80, UI-81 (TC-UI-64): one on-screen date and number format, chosen by the Tool Owner in Admin → Design
// defaults → Dates & numbers. The number style 1.234,5 and the dates 18/12/2026 change the preview before Save and the
// app's tables after it (the sample table of the Tables tab, a shared DataTable). Synthetic data only; every step waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })
const adminGroup = (page) => page.locator('.sidebar .nav-section', { has: page.locator('button.nav-group', { hasText: 'ADMIN' }) })
const panel = (page, title) => page.locator('.panel', { has: page.getByRole('heading', { name: title }) })
const summary = async (page, title) => Object.fromEntries((await panel(page, title).locator('.settings-summary > div').evaluateAll((rows) => rows.map((row) => [row.querySelector('dt').textContent.trim(), row.querySelector('dd').textContent.trim()]))))
const sample = (scope, name) => text(scope.locator(`.design-preview [data-sample="${name}"]`))

test('TC-UI-64: Dates & numbers — the Tool Owner chooses 1.234,5 and 18/12/2026; the preview first, the app after Save', async () => {
  const { page, context, errors } = await openPage(app, { roles: true, width: 1440, height: 1000 })
  await adminGroup(page).locator('.nav-items button', { hasText: 'Design defaults' }).click()
  await page.locator('header.topbar h1', { hasText: 'Design defaults' }).waitFor()
  await page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Dates & numbers', exact: true }).click()
  await panel(page, 'Dates & numbers').locator('.settings-summary').waitFor()
  assert.equal((await summary(page, 'Dates & numbers'))['Number style'], '1,234.5', 'the built-in style')
  assert.equal(await sample(page, 'count'), '12,345')
  assert.equal(await sample(page, 'currency'), '1,950.00 EUR')
  // Edit…: the preview of the pop-up follows the choice before Save; the app keeps the saved format.
  await panel(page, 'Dates & numbers').getByRole('button', { name: 'Edit…' }).click()
  const editor = page.getByRole('dialog', { name: 'Edit the dates and numbers' })
  await editor.getByRole('combobox', { name: 'Number style' }).selectOption({ label: '1.234,5' })
  await editor.getByRole('combobox', { name: 'Dates on screen' }).selectOption({ label: '18/12/2026' })
  await editor.locator('.design-preview [data-sample="count"]', { hasText: '12.345' }).waitFor()
  assert.equal(await sample(editor, 'hours'), '1.234,57')
  assert.equal(await sample(editor, 'percent'), '87,5%')
  assert.equal(await sample(editor, 'currency'), '1.950,00 EUR')
  assert.equal(await sample(editor, 'short'), '18/12/2026')
  await editor.getByRole('button', { name: 'Save' }).click()
  await editor.waitFor({ state: 'detached' })
  assert.equal((await summary(page, 'Dates & numbers'))['Number style'], '1.234,5')
  assert.equal(await sample(page, 'count'), '12.345')
  // The app's tables follow the saved format: the sample table of the Tables tab (a shared DataTable).
  await page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Tables', exact: true }).click()
  const row = panel(page, 'How it looks').locator('tr', { hasText: 'Sample release 4.3' })
  await row.waitFor()
  assert.match(await text(row), /12\/02\/2027/, 'the due date in the team\'s date format')
  assert.match(await text(row), /86,5/, 'the hours with the decimal comma')
  assert.deepEqual(errors, [])
  await context.close()
})
