import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { openPage, profileItem, startApp, text } from './helpers.mjs'

// UI-84 (TC-UI-68): every confirmation is the app's own pop-up, never the browser's window.confirm. My settings → Servers
// and PATs: Remove (the PAT) and Remove server ask in a Modal — eyebrow, the question, what will happen, Cancel first and
// the action last. Escape, Cancel and × keep the PAT, a click beside the pop-up keeps it open, Enter on the pop-up removes
// the PAT; Remove server removes the server. No browser dialog appears at any step. Synthetic server only; every step
// waits for what it needs, never for a time (CI-12).
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const setup = () => {
  localStorage.setItem('demand-planning-servers-v1', JSON.stringify([{ serverUrl: '', organization: 'example' }]))
  localStorage.setItem('demand-planning-server-pats-v1', JSON.stringify({ 'https://dev.azure.com/example': 'test-pat' }))
}

test('TC-UI-68: Remove token and Remove server ask in the app’s pop-up; Escape, Cancel, × and a click beside change nothing', async () => {
  const { page, context, errors } = await openPage(app, { init: setup })
  const browserDialogs = []
  page.on('dialog', (dialog) => { browserDialogs.push(dialog.message()); void dialog.dismiss() })
  await profileItem(page, 'My settings')
  await page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Connections' }).click()
  const row = page.locator('.connection-panel tbody tr', { hasText: 'example' }).first()
  await row.getByText('Token saved').waitFor()
  const ask = page.getByRole('dialog', { name: 'Remove the token?' })
  const open = async () => { await row.getByRole('button', { name: /^More actions/ }).click(); await page.getByRole('menuitem', { name: 'Remove token…' }).click(); await ask.waitFor() }

  await open()
  assert.equal(await text(ask.locator('.eyebrow').first()), 'MY SETTINGS · CONNECTIONS')
  assert.match(await text(ask), /The token for .*example.* is removed from this browser\. Connections on it cannot fetch until a token is entered again\. It is not revoked in Azure DevOps\./)
  assert.deepEqual(await ask.locator('.modal-actions button').allInnerTexts(), ['Cancel', 'Remove token'], 'Cancel first, the action last')
  assert.equal(await ask.locator('.modal-actions button').last().getAttribute('class'), 'danger-button')
  assert.equal(await ask.evaluate((box) => document.activeElement === box), true, 'the focus is on the pop-up itself')
  await page.keyboard.press('Escape')
  await ask.waitFor({ state: 'detached' })
  await row.getByText('Token saved').waitFor()

  await open()
  await ask.getByRole('button', { name: 'Cancel' }).click()
  await ask.waitFor({ state: 'detached' })
  await row.getByText('Token saved').waitFor()

  await open()
  await page.mouse.click(5, 5)
  assert.equal(await ask.isVisible(), true, 'a click beside a confirmation does not close it (UI-19)')
  await ask.getByRole('button', { name: 'Close', exact: true }).click()
  await ask.waitFor({ state: 'detached' })
  await row.getByText('Token saved').waitFor()

  await open()
  await page.keyboard.press('Enter')
  await ask.waitFor({ state: 'detached' })
  await row.getByText('No token').waitFor()
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('demand-planning-server-pats-v1') ?? '{}')['https://dev.azure.com/example'] ?? ''), '', 'Enter on the pop-up removed the PAT')

  await row.getByRole('button', { name: /^More actions/ }).click()
  await page.getByRole('menuitem', { name: 'Remove server…' }).click()
  const server = page.getByRole('dialog', { name: 'Remove this server?' })
  await server.waitFor()
  assert.deepEqual(await server.locator('.modal-actions button').allInnerTexts(), ['Cancel', 'Remove server'])
  await server.locator('.modal-actions').getByRole('button', { name: 'Remove server' }).click()
  await server.waitFor({ state: 'detached' })
  await row.waitFor({ state: 'detached' })

  assert.deepEqual(browserDialogs, [], 'no browser confirmation')
  assert.deepEqual(errors, [])
  await context.close()
})
