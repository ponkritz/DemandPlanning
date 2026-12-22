import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { closeColumnOptions, loadSample, navigate, openColumnOptions, openPage, reloadWithSample, startApp, text } from './helpers.mjs'

// UI-76 (TC-UI-60, UAT): one column settings design on every table — "Column options". The QMS-0025 board (its own
// table) and the People list (DataTable) open the same pop-up: the same title, the same parts in the same order and the
// same buttons; a choice applied there is kept after a reload, each table where it kept it before.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

// What makes the pop-up the same on every table: its title, the parts in order, the list and the footer buttons.
async function design(dialog) {
  return dialog.evaluate((box) => ({
    title: box.querySelector('h2')?.textContent,
    parts: [...box.children].slice(1).map((child) => child.tagName.toLowerCase() + (child.classList.length ? `.${[...child.classList].filter((name) => name !== 'muted').join('.')}` : '')).filter((part) => !part.startsWith('div.view-for-everyone')),
    list: box.querySelectorAll('ol.column-options > li.column-option').length > 0,
    moves: [...box.querySelectorAll('li.column-option .column-move button')].every((button) => /^Move .+ (up|down)$/.test(button.getAttribute('aria-label') ?? '')),
    showAll: [...box.querySelectorAll('.column-options-tools button')].map((button) => button.textContent).includes('Show all'),
    footer: [...box.querySelectorAll('.modal-actions button')].map((button) => button.textContent).slice(-2),
    primary: box.querySelector('.modal-actions button.primary')?.textContent,
  }))
}

const boardHeaders = async (page) => (await page.locator('.backlog-table thead th').allInnerTexts()).map((entry) => entry.trim()).filter((entry) => entry && entry !== '＋−')
const peopleHeaders = async (page) => (await page.locator('.people-table thead th').allInnerTexts()).map((entry) => entry.replace(/[▴▾]/g, '').trim().toLowerCase())
const peopleTable = (page) => page.locator('.people-table').locator('xpath=ancestor::*[.//button[starts-with(normalize-space(.), "Column options")]][1]')

test('TC-UI-60: the QMS-0025 board and the People list open the same Column options pop-up; a column hidden or shown there is kept after a reload', async () => {
  const { page, context, errors } = await openPage(app, { roles: true, width: 1440, height: 900 })
  await loadSample(page)

  // The board: one "Column options" button, no other column settings.
  await navigate(page, 'QMS-0025')
  await page.locator('.backlog-table thead th').first().waitFor()
  assert.equal(await page.getByRole('button', { name: /^Columns\b/ }).count(), 0, 'no "Columns" button')
  assert.equal(await page.getByRole('button', { name: /^Column options/ }).count(), 1, 'one Column options button')
  assert.equal(await page.getByRole('button', { name: '⚙ Column Options' }).count(), 0, 'not the earlier button')
  assert.ok((await boardHeaders(page)).includes('Description'), 'Description shown at first')
  const boardButton = page.locator('.backlog-toolbar').getByRole('button', { name: /^Column options/ })
  const [shownAtFirst, all] = (/\((\d+) of (\d+)\)/.exec(await text(boardButton)) ?? [0, 0, 0]).slice(1).map(Number)
  assert.ok(all > shownAtFirst, `the board starts with some columns hidden: ${await text(boardButton)}`)
  let dialog = await openColumnOptions(page.locator('.backlog-toolbar'))
  const board = await design(dialog)
  assert.equal(board.title, 'Column options')
  assert.ok(board.list && board.moves && board.showAll, `the list with ↑ ↓ and Show all: ${JSON.stringify(board)}`)
  assert.deepEqual(board.footer, ['Cancel', 'Apply'], 'Cancel then Apply, last')
  assert.equal(board.primary, 'Apply')
  // Nothing changes before Apply; Cancel drops it.
  await dialog.getByRole('checkbox', { name: 'Description', exact: true }).uncheck()
  assert.ok((await boardHeaders(page)).includes('Description'), 'not applied yet')
  await closeColumnOptions(dialog, 'Cancel')
  assert.ok((await boardHeaders(page)).includes('Description'), 'Cancel keeps the columns')
  dialog = await openColumnOptions(page.locator('.backlog-toolbar'))
  await dialog.getByRole('checkbox', { name: 'Description', exact: true }).uncheck()
  await closeColumnOptions(dialog)
  assert.equal((await boardHeaders(page)).includes('Description'), false, 'Description hidden on Apply')
  assert.equal(await text(boardButton), `Column options (${shownAtFirst - 1} of ${all})`, 'the button counts the column hidden')

  // The People list (a DataTable): the same pop-up.
  await navigate(page, 'People & access')
  await page.locator('.people-table tbody tr').first().waitFor()
  assert.equal(await page.getByRole('button', { name: /^Columns\b/ }).count(), 0, 'no "Columns" button')
  assert.equal((await peopleHeaders(page)).includes('email'), false, 'Email hidden at first (CAP-58)')
  dialog = await openColumnOptions(peopleTable(page))
  const people = await design(dialog)
  assert.deepEqual(people, board, 'the same design as on the board')
  await dialog.getByRole('checkbox', { name: 'Email', exact: true }).check()
  await closeColumnOptions(dialog)
  await page.locator('.people-table thead th', { hasText: /^Email$/i }).waitFor()

  // After a reload both choices are kept.
  await reloadWithSample(page)
  await navigate(page, 'People & access')
  await page.locator('.people-table thead th', { hasText: /^Email$/i }).waitFor()
  await navigate(page, 'QMS-0025')
  await page.locator('.backlog-table thead th').first().waitFor()
  assert.equal((await boardHeaders(page)).includes('Description'), false, 'the board keeps Description hidden')
  dialog = await openColumnOptions(page.locator('.backlog-toolbar'))
  assert.equal(await dialog.getByRole('checkbox', { name: 'Description', exact: true }).isChecked(), false, 'the pop-up shows the kept choice')
  await closeColumnOptions(dialog, 'Cancel')
  assert.deepEqual(errors, [])
  await context.close()
})
