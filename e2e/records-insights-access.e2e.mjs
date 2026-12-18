import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { navigate, openPerson, peopleRepo, startApp, text } from './helpers.mjs'
import { openFor, openRecordsPage, tia, tom, until } from './recordFixture.mjs'
import { defaultPolicy } from '../src/access.ts'

// RIN-01…RIN-03 (TC-RIN-04, UAT): who may add charts on the Insights tab of Risks, Improvements and AI initiatives —
// against a mocked GitHub (access.json, the planning data) and a fake dev.azure.com. Tom Owner (Tool Owner) gives Tia
// Member (Team Member, no Insights right by role) "Add Insights: Improvements" in Admin → People & access (saved to
// access.json by her work e-mail); Tia can then add a chart on Improvements, saved for everyone, but not on Risks.
// Synthetic data only; every step waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const roles = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.members = { [tom.uniqueName]: ['Tool Owner'], [tia.uniqueName]: ['Team Member'] }; return value }

test('TC-RIN-04: the Tool Owner gives a Team Member Add Insights for Improvements in People & access; she adds a chart there, not on Risks', async () => {
  const gh = peopleRepo({ policy: roles() })
  const access = () => JSON.parse(gh.read('access.json'))
  {
    const { page, context, errors } = await openFor(app, gh, tom.uniqueName)
    await navigate(page, 'People & access')
    await page.locator('.people-table tr[data-row-key="Tia Member"]').waitFor()
    const drawer = await openPerson(page, 'Tia Member')
    await drawer.getByRole('button', { name: 'Edit', exact: true }).click()
    await drawer.getByRole('button', { name: 'Add Insights: Only by role' }).click()
    const list = page.getByRole('listbox', { name: 'Add Insights' })
    await list.getByRole('checkbox', { name: 'Improvements', exact: true }).check()
    await page.keyboard.press('Escape')
    await list.waitFor({ state: 'detached' })
    await drawer.getByRole('button', { name: 'Save', exact: true }).click()
    await until(() => access().grants?.[tia.uniqueName]?.length === 1, 'the grant in access.json')
    assert.deepEqual(access().grants, { [tia.uniqueName]: ['improvements.insights'] })
    assert.equal(access().permissions, 17)
    assert.deepEqual(access().members[tia.uniqueName], ['Team Member'], 'her roles unchanged')
    await drawer.getByText('Add Insights').waitFor()
    assert.match(await text(drawer), /Add Insights\s*Improvements/)
    assert.deepEqual(errors, [])
    await context.close()
  }
  {
    const { page, context, errors } = await openFor(app, gh, tia.uniqueName)
    await openRecordsPage(page, 'Improvements')
    await page.getByRole('tab', { name: 'Insights (0)' }).click()
    const add = page.getByRole('button', { name: '＋ Add chart / table' })
    await add.and(page.locator(':enabled')).waitFor()
    await add.click()
    const dialog = page.getByRole('dialog', { name: 'Add a chart or table' })
    await dialog.getByLabel('Title').fill('Improvements by status')
    await dialog.getByRole('button', { name: 'Add chart' }).click()
    await dialog.waitFor({ state: 'detached' })
    await until(() => JSON.parse(gh.read('improvements/improvements.json') ?? '{}').insights?.charts?.length === 1, 'the chart in Git')
    assert.equal(JSON.parse(gh.read('improvements/improvements.json')).insights.changedBy, tia.displayName)
    // Risks: no grant and no role right — the button says why.
    await openRecordsPage(page, 'Risks')
    await page.getByRole('tab', { name: 'Insights (0)' }).click()
    await page.locator('.od-insights-head', { hasText: 'Risks: add and change Insights' }).waitFor()
    assert.equal(await page.getByRole('button', { name: '＋ Add chart / table' }).isDisabled(), true)
    assert.deepEqual(errors, [])
    await context.close()
  }
})
