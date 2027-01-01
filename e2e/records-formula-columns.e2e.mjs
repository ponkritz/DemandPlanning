import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { closeColumnOptions, openColumnOptions, startApp } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { openFor, openRecordsPage, policy, tia, tom, until } from './recordFixture.mjs'

// QFC-22 (TC-QFC-19): Formula columns in the tables of Risks, Improvements and AI Initiatives, against a mocked GitHub.
// Synthetic data only; every step waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

test('TC-QFC-19: Formula columns on Risks — worked out per risk from its fields, saved to Git, shown to everyone; offered on Improvements and AI Initiatives too', async () => {
  const risk = { id: 'r-000000000001', title: 'Late supplier part', description: '', features: [], by: 'Tom Owner', at: '2026-03-10T09:00:00Z', status: 'open' }
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'risks/risks.json': JSON.stringify({ schema: 1, kind: 'project-risks', risks: [risk] }) } })
  const { page, context, errors } = await openFor(app, gh, tom.uniqueName)
  await openRecordsPage(page, 'Risks')
  const list = page.locator('.risk-list')
  await list.locator('tbody tr', { hasText: 'Late supplier part' }).waitFor()
  const options = await openColumnOptions(list)
  await options.getByRole('button', { name: 'Formula columns…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Formula columns' })
  await dialog.getByRole('button', { name: '＋ Add formula column' }).click()
  await dialog.getByLabel('Formula column 1 name').fill('Review by')
  await dialog.getByLabel('Formula column 1 formula').fill('EDATE([Recorded], 1)')
  await dialog.getByText(/Preview — gives a date/).waitFor()
  await dialog.getByRole('button', { name: 'Save to Git' }).click()
  await dialog.waitFor({ state: 'detached' })
  await closeColumnOptions(options, 'Cancel')
  await list.locator('thead th', { hasText: 'Review by' }).waitFor()
  await until(() => gh.read('table-formulas.json'), 'the formulas in Git')
  const saved = JSON.parse(gh.read('table-formulas.json'))
  assert.deepEqual(saved.tables['risks/records'].columns.map(({ name, formula }) => [name, formula]), [['Review by', 'EDATE({at}, 1)']])
  assert.doesNotMatch(gh.read('table-formulas.json'), /Late supplier|Example|Tom/, 'the formula only: no record')
  const cells = await list.locator('tbody tr', { hasText: 'Late supplier part' }).locator('td').allInnerTexts(), headings = await list.locator('thead th').allInnerTexts()
  assert.match(cells[headings.findIndex((entry) => /review by/i.test(entry))], /10/, 'a month after 10 March')
  assert.match(headings.at(-1), /actions/i, 'Actions stays last')
  for (const name of ['Improvements', 'AI Initiatives']) {
    await openRecordsPage(page, name)
    const panel = await openColumnOptions(page.locator('.risk-list'))
    await panel.getByRole('button', { name: 'Formula columns…' }).waitFor()
    await closeColumnOptions(panel, 'Cancel')
  }
  assert.deepEqual(errors, [])
  await context.close()

  const viewer = await openFor(app, gh, tia.uniqueName)
  await openRecordsPage(viewer.page, 'Risks')
  await viewer.page.locator('.risk-list thead th', { hasText: 'Review by' }).waitFor()
  assert.deepEqual(viewer.errors, [])
  await viewer.context.close()
})
