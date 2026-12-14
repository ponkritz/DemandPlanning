import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { navigate, openPerson, openSampleOnGit, startApp } from './helpers.mjs'

// TC-NAV-57 (NAV-57): the Person pickers — the top bar's on the person-based pages (NAV-47) and My PI Review's (PIR-24) —
// leave out a person marked Not part of the team (CAP-33). A person already chosen stays shown; Me is always offered.
// The synthetic sample's people with the planning data in a fake data repository (PAL-04: the change is saved to Git at
// once); every step waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const options = async (page, picker) => {
  await picker.click()
  const list = page.getByRole('listbox')
  await list.waitFor()
  const names = await list.getByRole('option').allInnerTexts()
  await page.keyboard.press('Escape')
  await list.waitFor({ state: 'detached' })
  return names.map((name) => name.trim())
}

test('TC-NAV-57: a person marked Not part of the team is no longer offered by the Person pickers; a person already chosen stays shown', async () => {
  // A work email that no sample item carries: Me is the viewer, never one of the sample people.
  const { page, context, errors, repo } = await openSampleOnGit(app, { email: 'lead@example.com' })
  await navigate(page, 'My Tasks [Board]')
  const picker = page.locator('header.topbar').getByRole('combobox', { name: 'Person' })
  assert.ok((await options(page, picker)).includes('Fatima Zahra'), 'offered before')
  await navigate(page, 'My PI Review')
  const piPicker = page.locator('.pir-person').getByRole('combobox', { name: 'Person' })
  const piBefore = await options(page, piPicker)
  assert.ok(piBefore.includes('Fatima Zahra'), `My PI Review offers her before: ${piBefore.join(', ')}`)
  // The top bar's Person chosen before she is marked Not part of the team.
  await navigate(page, 'My Tasks [Board]')
  await picker.click()
  await page.getByRole('option', { name: 'Fatima Zahra', exact: true }).click()
  assert.equal(await picker.inputValue(), 'Fatima Zahra')

  await navigate(page, 'People & access')
  const drawer = await openPerson(page, 'Fatima Zahra')
  await drawer.getByRole('button', { name: 'Not part of the team' }).click()
  await page.getByRole('form', { name: 'Fatima Zahra not part of the team' }).getByRole('button', { name: 'Remove from the team' }).click()
  await drawer.locator('.od-row-facts', { hasText: /Status\s*Not part of the team/ }).waitFor()
  assert.equal(JSON.parse(repo.read('setup/people.json')).resourceProfiles['Fatima Zahra'].removed, true, 'saved to Git at once')
  await page.keyboard.press('Escape')
  await drawer.waitFor({ state: 'detached' })

  await navigate(page, 'My Tasks [Board]')
  assert.equal(await picker.inputValue(), 'Fatima Zahra', 'the person already chosen stays shown')
  const after = await options(page, picker)
  assert.ok(!after.includes('Fatima Zahra'), `no longer offered: ${after.join(', ')}`)
  assert.ok(after.includes('Chen Wei') && after[0] === 'Me', `the others and Me stay: ${after.join(', ')}`)
  await picker.click()
  await page.keyboard.type('Fatima')
  await page.getByRole('option', { name: /No one matches/ }).waitFor()
  await page.keyboard.press('Escape')
  // Another person picked: the board follows; Fatima cannot be picked again.
  await picker.click()
  await page.getByRole('option', { name: 'Chen Wei', exact: true }).click()
  assert.equal(await picker.inputValue(), 'Chen Wei')

  await navigate(page, 'My PI Review')
  const piAfter = await options(page, piPicker)
  assert.deepEqual(piAfter, piBefore.filter((name) => name !== 'Fatima Zahra'), 'My PI Review: the same list without her')
  assert.deepEqual(errors, [])
  await context.close()
})
