import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { openPage, openSection, startApp } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'

// UI-48 (TC-UI-43): the unsaved-changes question built into every pop-up. Admin → Pages & reports → Broadcasts →
// ＋ Add broadcast… (a pop-up with input) against a mocked GitHub; synthetic data only; each step waits for what it needs.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const policy = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.members = { 'owner@example.com': ['Tool Owner'] }; return serializeAccess(value) }

test('TC-UI-43: a pop-up with a typed field asks on × and Escape — Keep editing keeps it, Discard changes closes it; without a change, and with Cancel, it closes at once', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy() } })
  const { page, context, errors } = await openPage(app, { git: { repo: gh, email: 'owner@example.com' } })
  await openSection(page, 'Pages & reports', 'Broadcasts')
  const add = page.locator('.broadcasts-setup').getByRole('button', { name: '＋ Add broadcast…' })
  const dialog = page.getByRole('dialog', { name: 'Add a broadcast' })
  const question = page.getByRole('dialog', { name: 'Discard your changes?' })
  // No change: Escape closes at once.
  await add.click(); await dialog.waitFor()
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'detached' })
  assert.equal(await question.count(), 0)
  // A typed message: Escape asks; Keep editing keeps the pop-up and the text.
  await add.click()
  await dialog.getByRole('textbox', { name: 'Message' }).fill('Planning notes for the team')
  await page.keyboard.press('Escape')
  await question.waitFor()
  assert.deepEqual((await question.locator('.modal-actions button').allInnerTexts()).map((label) => label.trim()), ['Keep editing', 'Discard changes'], 'Keep editing first')
  assert.match(await question.innerText(), /Add a broadcast/, 'the question names the pop-up')
  await question.getByRole('button', { name: 'Keep editing' }).click()
  await question.waitFor({ state: 'detached' })
  assert.equal(await dialog.getByRole('textbox', { name: 'Message' }).inputValue(), 'Planning notes for the team')
  // × asks too; Discard changes closes the pop-up without saving.
  await dialog.getByRole('button', { name: 'Close' }).click()
  await question.getByRole('button', { name: 'Discard changes' }).click()
  await dialog.waitFor({ state: 'detached' })
  assert.equal(await question.count(), 0)
  assert.equal(await page.locator('.broadcasts-setup tbody tr', { hasText: 'Planning notes' }).count(), 0, 'nothing was added')
  // Cancel is the person's own choice: it closes without asking.
  await add.click()
  await dialog.getByRole('textbox', { name: 'Message' }).fill('Another note')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await dialog.waitFor({ state: 'detached' })
  assert.equal(await question.count(), 0)
  assert.deepEqual(errors, [])
  await context.close()
})
