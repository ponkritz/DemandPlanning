import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { navigate, openPage, startApp, text } from './helpers.mjs'

let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

test('TC-DOC-20: Role Guides opens on the person\'s own role; each tab shows its section', async () => {
  const { page, context, errors } = await openPage(app, { roles: 'Scrum Master' })
  await navigate(page, 'Role Guides')
  const tabs = page.getByRole('tablist', { name: 'Result' })
  await tabs.getByRole('tab', { name: 'Scrum Master', selected: true }).waitFor()
  await page.getByRole('heading', { name: 'Scrum Master' }).waitFor()
  await page.getByRole('cell', { name: 'Run the meeting and record the actions' }).waitFor()
  if (process.env.WC_SHOT) await page.screenshot({ path: `${process.env.WC_SHOT}/role-guides.png` })
  for (const name of ['Team Member', 'Product Owner', 'People Manager', 'Admin', 'Tool Owner', 'Who may do what']) {
    await tabs.getByRole('tab', { name, exact: true }).click()
    await page.getByRole('heading', { name, exact: true }).waitFor()
    assert.equal(await page.locator('.docs-panel').count(), 1)
  }
  assert.match(await text(page.getByRole('row', { name: /Open Backlog Health/ })), /– Yes Yes – Yes Yes/)
  assert.deepEqual(errors, [])
  await context.close()
})
