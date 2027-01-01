import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { loadSample, navigate, openPage, openSection, profileItem, startApp, text } from './helpers.mjs'

// View as is read-only for the shared settings (CON-265; TC-CON-171, UAT) and a Windchill export is replaced only with
// the right (CON-267; TC-CON-173, UAT). Synthetic data only; every step waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })
const reason = 'Not while viewing as someone else: View as is read-only. Exit View as to make changes.'

test('TC-CON-171: while viewing as a Tool Owner the Month locks cannot be changed and say why; after Exit View as nothing has changed and they can', async () => {
  const { page, context, errors } = await openPage(app, { roles: 'Tool Owner', width: 1440 })
  await loadSample(page)
  await openSection(page, 'Capacity & time', 'Month locks')
  const cards = page.locator('.control-card'), lock = page.getByRole('button', { name: 'Lock now…', exact: true })
  await cards.first().waitFor()
  const before = [await text(cards.nth(0)), await text(cards.nth(1))], locks = await lock.count()
  assert.ok(locks > 0)
  assert.equal(await lock.first().isEnabled(), true)
  await profileItem(page, 'View as…')
  const dialog = page.getByRole('dialog', { name: 'View as' })
  await dialog.getByRole('radio', { name: 'A role' }).check()
  await dialog.getByRole('combobox', { name: 'Role' }).selectOption('Tool Owner')
  await dialog.getByRole('button', { name: 'View as', exact: true }).click()
  const banner = page.locator('.view-as-banner')
  await banner.waitFor()
  await openSection(page, 'Capacity & time', 'Month locks')
  await page.getByText(reason, { exact: true }).first().waitFor()
  for (let index = 0; index < locks; index++) assert.equal(await lock.nth(index).isDisabled(), true)
  assert.equal(await page.getByRole('button', { name: 'Edit default days…' }).isDisabled(), true)
  // Streams: the shared naming patterns are read only too.
  await navigate(page, /^\W*Streams$/)
  await page.getByText(reason, { exact: true }).first().waitFor()
  await banner.getByRole('button', { name: /^Exit/ }).click()
  await banner.waitFor({ state: 'detached' })
  await openSection(page, 'Capacity & time', 'Month locks')
  await cards.first().waitFor()
  assert.deepEqual([await text(cards.nth(0)), await text(cards.nth(1))], before)
  assert.equal(await lock.first().isEnabled(), true)
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-CON-173: a role without “Import Windchill exports” cannot replace an export and sees why; the Tool Owner can', async () => {
  const view = { id: 'wcexport1', name: 'S&S IT', entitySet: '', filters: [], columns: [], showInMenu: true, exportFile: 'export.csv' }
  for (const [role, may] of [['Scrum Master', false], ['Tool Owner', true]]) {
    const { page, context, errors } = await openPage(app, { roles: role, width: 1440, init: (views) => localStorage.setItem('demand-planning-windchill-views-v1', JSON.stringify(views)), initArg: [view] })
    await navigate(page, 'Service Platform')
    const newer = page.locator('.view-actions').getByRole('button', { name: 'Import newer export', exact: true })
    await newer.waitFor()
    assert.equal(await newer.isEnabled(), may, role)
    const why = page.locator('.release-page .write-blocked', { hasText: 'Your role does not allow “Import Windchill exports”.' })
    assert.equal(await why.count(), may ? 0 : 1, role)
    await page.getByRole('button', { name: 'More actions: Service Platform', exact: true }).click()
    assert.equal(await page.getByRole('menuitem', { name: 'Upload latest export…' }).isEnabled(), may, role)
    assert.deepEqual(errors, [])
    await context.close()
  }
})
