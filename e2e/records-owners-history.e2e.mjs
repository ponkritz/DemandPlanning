import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { menuOf, startApp } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { openFor, openRecordsPage, policy, tia, tom, until } from './recordFixture.mjs'
import { riskRecords } from '../src/risks.ts'

// REC-29…REC-35 (UC-49), the UAT case TC-REC-30: against a mocked GitHub (access.json and a risks/risks.json with one risk
// Ken Ito recorded) and a fake dev.azure.com. Tia Member (Team Member) cannot change Ken's risk; Tom Owner (Tool Owner)
// names Tia a co-owner of Risks (⋯ → Page rights…, saved in builtin-page-tabs.json), opens the risk in the drawer and
// changes it with Edit — the change is in the risk's History (risks/risks-history.json) and in the drawer; Tia, now a
// co-owner, changes Ken's risk and sees Tom's change in its History. Synthetic data only; every step waits for what it
// needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })
const rid = 'r-000000000001'
const risksFile = () => riskRecords.serialize(riskRecords.add(riskRecords.empty(), [{ title: 'Supplier delay', description: '', features: [] }], 'Ken Ito', '2026-12-01T09:00:00Z', [rid]))
const json = (gh, path) => { const text = gh.files()[path]; return text ? JSON.parse(text) : null }
const historyOf = (gh) => json(gh, 'risks/risks-history.json')?.entries?.[rid] ?? []

test('TC-REC-30: the Tool Owner names a co-owner of Risks; a change made in the drawer is in the risk’s History; the co-owner changes anyone’s risk', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'risks/risks.json': risksFile() } })

  // Tia, not a co-owner: Ken's risk has no Change…; in the drawer Edit says why.
  let tiaOpen = await openFor(app, gh, tia.uniqueName)
  let panel = await openRecordsPage(tiaOpen.page, 'Risks')
  await panel.locator('tbody tr', { hasText: 'Supplier delay' }).waitFor()
  assert.equal(await panel.getByRole('button', { name: 'Change Supplier delay…' }).count(), 0)
  await panel.locator('tbody tr', { hasText: 'Supplier delay' }).locator('td').first().click()
  let drawer = tiaOpen.page.getByRole('dialog', { name: rid })
  await drawer.getByText('You can change the risks you recorded; this one was recorded by Ken Ito.').first().waitFor()
  assert.equal(await drawer.getByRole('button', { name: 'Edit' }).isDisabled(), true)
  assert.deepEqual(tiaOpen.errors, [])
  await tiaOpen.context.close()

  // Tom names Tia a co-owner of Risks.
  const tomOpen = await openFor(app, gh, tom.uniqueName)
  panel = await openRecordsPage(tomOpen.page, 'Risks')
  await panel.locator('tbody tr', { hasText: 'Supplier delay' }).waitFor()
  const menu = await menuOf(tomOpen.page, 'page Risks')
  const item = menu.getByRole('menuitem', { name: 'Page rights…' })
  await item.and(tomOpen.page.locator(':enabled')).waitFor()
  await item.click()
  const owners = tomOpen.page.getByRole('dialog', { name: 'Who changes Risks' })
  await owners.getByRole('button', { name: /^Co-owners/ }).click()
  await owners.getByRole('checkbox', { name: /Tia Member/ }).check()
  await owners.getByRole('button', { name: 'Save to Git' }).click()
  await owners.waitFor({ state: 'detached' })
  await until(() => json(gh, 'builtin-page-tabs.json')?.pages?.risks?.owners?.join() === tia.uniqueName, 'the co-owner in builtin-page-tabs.json')
  assert.deepEqual(json(gh, 'builtin-page-tabs.json').pages.risks, { owners: [tia.uniqueName], tabs: [] })

  // Tom opens the risk in the drawer and changes it with Edit: its History says who changed what.
  await panel.locator('tbody tr', { hasText: 'Supplier delay' }).locator('td').first().click()
  drawer = tomOpen.page.getByRole('dialog', { name: rid })
  await drawer.getByText('No changes recorded yet').waitFor()
  await drawer.getByRole('button', { name: 'Edit' }).click()
  const change = tomOpen.page.getByRole('dialog', { name: 'Change risk', exact: true })
  await change.getByRole('textbox', { name: /description/ }).fill('Two weeks late.')
  await change.getByRole('button', { name: 'Save to Git' }).click()
  await change.waitFor({ state: 'detached' })
  await until(() => historyOf(gh).length === 1, 'the change in risks/risks-history.json')
  const [entry] = historyOf(gh)
  assert.equal(entry.by, tom.displayName)
  assert.deepEqual(entry.changes, [{ column: 'description', from: '', to: 'Two weeks late.' }])
  assert.equal(json(gh, 'risks/risks.json').risks[0].id, rid, 'the risk keeps its id in its own file')
  assert.doesNotMatch(gh.files()['risks/risks-history.json'], /@/, 'never an e-mail address')
  const history = drawer.getByRole('region', { name: 'History' })
  await history.getByText(`Changed · `, { exact: false }).waitFor()
  await history.getByText('Two weeks late.').waitFor()
  assert.deepEqual(tomOpen.errors, [])
  await tomOpen.context.close()

  // Tia, now a co-owner: Change… on Ken's risk, and Tom's change in its History.
  tiaOpen = await openFor(app, gh, tia.uniqueName)
  panel = await openRecordsPage(tiaOpen.page, 'Risks')
  await panel.getByRole('button', { name: 'Change Supplier delay…' }).waitFor()
  await panel.locator('tbody tr', { hasText: 'Supplier delay' }).locator('td').first().click()
  drawer = tiaOpen.page.getByRole('dialog', { name: rid })
  await drawer.getByRole('region', { name: 'History' }).getByText(tom.displayName, { exact: false }).waitFor()
  await drawer.getByRole('button', { name: 'Edit' }).and(tiaOpen.page.locator(':enabled')).waitFor()
  await drawer.getByRole('button', { name: /^Close/ }).first().click()
  await drawer.waitFor({ state: 'detached' })
  // PGR-11: a co-owner sets who changes the page too — the Owner is the Tool Owner, everyone contributes.
  const tiaMenu = await menuOf(tiaOpen.page, 'page Risks')
  const rights = tiaMenu.getByRole('menuitem', { name: 'Page rights…' })
  await rights.and(tiaOpen.page.locator(':enabled')).waitFor()
  await rights.click()
  const who = tiaOpen.page.getByRole('dialog', { name: 'Who changes Risks' })
  await who.getByText('The Tool Owner (Admin → People & access)').waitFor()
  await who.getByText('Everyone who sees Risks: they record entries and change the ones they recorded.').waitFor()
  await who.getByRole('button', { name: 'Cancel' }).click()
  await who.waitFor({ state: 'detached' })
  assert.deepEqual(tiaOpen.errors, [])
  await tiaOpen.context.close()
})
