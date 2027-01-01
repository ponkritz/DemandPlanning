import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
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
  for (const name of ['New joiner', 'Team Member', 'Product Owner', 'People Manager', 'Admin', 'Tool Owner', 'Who may do what']) {
    await tabs.getByRole('tab', { name, exact: true }).click()
    await page.getByRole('heading', { name, exact: true }).waitFor()
    assert.equal(await page.locator('.docs-panel').count(), 1)
  }
  assert.match(await text(page.getByRole('row', { name: /Open Backlog Health/ })), /– Yes Yes – Yes Yes/)
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-DOC-21: New joiner and each role offer their Word kit; Who may do what has none', async () => {
  const { page, context, errors } = await openPage(app, { roles: 'Team Member' })
  await navigate(page, 'Role Guides')
  const tabs = page.getByRole('tablist', { name: 'Result' })
  for (const [tab, button, name, file] of [['Team Member', 'Download role kit', 'Role kit - Team Member.docx', 'role-kit-team-member.docx'], ['New joiner', 'Download new joiner kit', 'New joiner kit.docx', 'new-joiner-kit.docx']]) {
    await tabs.getByRole('tab', { name: tab, exact: true }).click()
    await page.getByRole('heading', { name: tab, exact: true }).waitFor()
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: button }).click()])
    assert.equal(download.suggestedFilename(), name)
    assert.ok(readFileSync(await download.path()).equals(readFileSync(new URL(`../docs/roles/kits/${file}`, import.meta.url))), 'the same file')
  }
  if (process.env.WC_SHOT) await page.screenshot({ path: `${process.env.WC_SHOT}/role-kit.png` })
  await tabs.getByRole('tab', { name: 'Who may do what', exact: true }).click()
  await page.getByRole('heading', { name: 'Who may do what', exact: true }).waitFor()
  assert.equal(await page.getByRole('button', { name: /kit$/ }).count(), 0)
  assert.deepEqual(errors, [])
  await context.close()
})
