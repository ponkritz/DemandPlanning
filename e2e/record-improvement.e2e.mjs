import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { startApp, text } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { azureWrites, openFor, openRecord, openRecordsPage, policy, reload, seeAll, tia, tom, until } from './recordFixture.mjs'

// Scope for Improvements (IMP-01…IMP-06, UC-47): against a mocked GitHub (access.json; neither improvements/
// improvements.json nor risks/risks.json exists yet) and a fake dev.azure.com. Tia Member finds the three Record buttons
// on Home, records a scope for improvement with a Feature — saved to improvements/improvements.json with her display
// name and no e-mail address, nothing into the risks file, and the monthly risk question is still asked —; its title is
// then suggested, and the page Improvements (REC-01) shows it with her name. Tom Owner (Tool Owner: improvements.manage,
// REC-05) sees it there with Change…, Close and Remove…, closes it and removes it. In the classic view the profile menu holds the three entries. Synthetic
// data only; every step waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })
const question = (page) => page.getByRole('dialog', { name: 'Do you see any risks in the projects you work on?' })
const mark = (page) => page.evaluate(() => localStorage.getItem('demand-planning-risk-asked-v1'))
const listOf = (gh) => { const file = gh.files()['improvements/improvements.json']; return file ? JSON.parse(file).improvements : null }
const open = (page) => openRecord(page, 'Record Improvement', 'Record scope for improvement', 'The improvement has no title.')

test('TC-IMP-01: Record Improvement on Home — a scope for improvement with a Feature is saved to improvements/improvements.json and never to the risks file, its title is then suggested, the page Improvements shows it with the recorder\'s name; a holder of improvements.manage closes and removes it; the monthly question stays about risks', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy() } })
  const { page, context, errors, calls } = await openFor(app, gh, tia.uniqueName, { riskQuestion: true })
  // IMP-01, AII-01, RSK-01: the three buttons in the head of Home, in this order, as ghost buttons.
  const head = page.locator('.home-head')
  await head.getByRole('button', { name: 'Record Improvement', exact: true }).waitFor()
  assert.deepEqual(await head.locator('.home-records button').allInnerTexts(), ['Risk', 'Improvement', 'AI Initiative'], 'shown without "Record"; the name read out keeps it (aria-label)')
  assert.equal(await head.locator('.home-records button.ghost').count(), 3)
  // …always: with any search text.
  await head.getByRole('searchbox', { name: 'Search pages' }).fill('nothing matches this')
  assert.equal(await head.locator('.home-records button').count(), 3)
  await head.getByRole('searchbox', { name: 'Search pages' }).fill('')
  // IMP-06: the monthly question is about risks; Not now leaves the month unanswered.
  await question(page).waitFor()
  await question(page).getByRole('button', { name: 'Not now' }).click()
  await question(page).waitFor({ state: 'detached' })

  let dialog = await open(page)
  // IMP-02, REC-03: the pop-up of this kind — eyebrow, title, no tabs, the link to the page; no control that changes the kind.
  assert.equal(await text(dialog.locator('.eyebrow')), 'IMPROVEMENTS · RECORD')
  assert.equal(await dialog.getByRole('tablist').count(), 0)
  await dialog.getByRole('button', { name: 'See all improvements →' }).waitFor()
  assert.equal(await dialog.locator('legend').innerText(), 'Improvement 1')
  // With none recorded yet the Improvement line is a plain text line; no Tool, Status or Benefit.
  assert.equal(await dialog.getByRole('combobox').count(), 0)
  assert.equal(await dialog.getByLabel(/tool|status|benefit/i).count(), 0)
  const save = dialog.getByRole('button', { name: 'Save to Git' })
  assert.equal(await save.isDisabled(), true)
  await dialog.getByRole('textbox', { name: 'Improvement 1: title' }).fill('Review checklists earlier in the sprint')
  await dialog.getByRole('textbox', { name: 'Improvement 1: description' }).fill('Findings arrive in the last days; a first pass in week one would spread the work.')
  await dialog.getByRole('button', { name: 'Improvement 1: Features: None' }).click()
  const features = dialog.getByRole('listbox', { name: 'Improvement 1: Features' })
  assert.deepEqual((await features.locator('label').allInnerTexts()).map((line) => line.trim()), ['#205 Lab rig upgrade', '#207 Sample tracking labels', '#206 Fixture library refresh'])
  await features.getByLabel('#207 Sample tracking labels').check()
  await page.keyboard.press('Escape')
  await dialog.getByRole('button', { name: 'Improvement 1: Features: #207 Sample tracking labels' }).waitFor()
  // ＋ Add another improvement: a second block keeps Save to Git disabled, with the reason as visible text.
  await dialog.getByRole('button', { name: '＋ Add another improvement' }).click()
  assert.equal(await text(dialog.locator('.risk-actions .write-blocked')), 'Improvement 2 has no title.')
  await dialog.getByRole('button', { name: 'Remove improvement 2' }).click()
  assert.equal(await dialog.locator('.risk-actions .write-blocked').count(), 0)
  await save.click()
  // IMP-04: the pop-up closes once the write succeeded; IMP-03: the file holds the improvement with the display name.
  await dialog.waitFor({ state: 'detached' })
  const saved = listOf(gh)
  assert.equal(saved.length, 1)
  const { id, at, ...rest } = saved[0]
  assert.match(id, /^i-[a-z0-9]{12}$/)
  assert.match(at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/)
  assert.deepEqual(rest, { title: 'Review checklists earlier in the sprint', description: 'Findings arrive in the last days; a first pass in week one would spread the work.', features: [{ id: 207, title: 'Sample tracking labels' }], by: 'Tia Member', status: 'open' })
  const file = JSON.parse(gh.files()['improvements/improvements.json'])
  assert.deepEqual([file.schema, file.kind, Object.keys(file)], [1, 'scope-for-improvements', ['schema', 'kind', 'improvements']])
  assert.doesNotMatch(gh.files()['improvements/improvements.json'], /@|test-token/, 'no e-mail address and no token in the file')
  assert.deepEqual(gh.writes.filter((write) => !write.paths.some((path) => path.endsWith('-history.json'))).at(-1).paths, ['improvements/improvements.json'])
  assert.match(gh.writes.filter((write) => !write.paths.some((path) => path.endsWith('-history.json'))).at(-1).message, /^Improvements: 1 recorded by Tia Member \[saved /)
  // IMP-03: the risks file is not written; IMP-06: the month of the risk question is not answered.
  assert.equal(gh.files()['risks/risks.json'], undefined)
  assert.equal(gh.files()['ai-initiatives/ai-initiatives.json'], undefined)
  assert.equal(await mark(page), null)
  assert.deepEqual(azureWrites(calls), [], 'nothing is written to Azure DevOps')

  // IMP-06: at the next open the risk question is asked again. IMP-02: the title is now a suggestion.
  await reload(page)
  await question(page).waitFor()
  await question(page).getByRole('button', { name: 'Not now' }).click()
  await question(page).waitFor({ state: 'detached' })
  dialog = await open(page)
  const title = dialog.getByRole('combobox', { name: 'Improvement 1: title' })
  await title.click()
  const list = dialog.getByRole('listbox', { name: 'Recorded improvement titles' })
  assert.deepEqual((await list.getByRole('option').allInnerTexts()).map((line) => line.replace(/\s+/g, ' ').trim()), ['Review checklists earlier in the sprint 1 improvement', 'Other — type your own'])
  await title.press('Escape')
  await list.waitFor({ state: 'detached' })
  // IMP-05, REC-01: See all improvements opens the page — the improvement with who recorded it; the recorder has
  // Change…, Close and Remove….
  const panel = await seeAll(page, dialog, 'improvements')
  assert.equal(await text(panel.locator('.record-count')), '1 of 1 improvements · 1 open')
  const row = panel.locator('tbody tr', { hasText: 'Review checklists earlier in the sprint' })
  await row.waitFor()
  assert.deepEqual(await panel.locator('thead th').allInnerTexts().then((cells) => cells.map((cell) => cell.replace(/\s+/g, ' ').trim().toLowerCase()).filter(Boolean)), ['improvement', 'description', 'features', 'status', 'recorded by', 'recorded', 'actions'])
  const cells = (await row.locator('td').allInnerTexts()).map((cell) => cell.replace(/\s+/g, ' ').trim())
  // RCF-11: the columns in the order of the fields (Status after Features), then Recorded by and Recorded.
  assert.deepEqual(cells.slice(0, 5), ['Review checklists earlier in the sprint', 'Findings arrive in the last days; a first pass in week one would spread the work.', 'Sample tracking labels', 'Open', 'Tia Member'])
  assert.match(cells[5], /^\d{1,2} [A-Z][a-z]{2} \d{4}$/, 'the date in the short form')
  assert.deepEqual(await row.getByRole('button').allInnerTexts(), ['Change…', 'Close', 'Remove…'])
  for (const button of await row.getByRole('button').all()) assert.ok((await button.boundingBox()).x + (await button.boundingBox()).width <= 1440, 'every action is visible at 1440 px')
  // IMP-01: in the classic view, which has no Home, the profile menu holds the three entries in the same order.
  await page.locator('header.topbar').getByRole('button', { name: /^Profile/ }).click()
  await page.getByRole('menu', { name: 'Profile' }).getByRole('menuitem', { name: /Classic view/ }).click()
  await page.locator('header.topbar h1', { hasText: 'My dashboard' }).waitFor()
  await page.locator('header.topbar').getByRole('button', { name: /^Profile/ }).click()
  const entries = (await page.getByRole('menu', { name: 'Profile' }).getByRole('menuitem').allInnerTexts()).map((entry) => entry.replace(/^\S+\s*/, '').split('\n')[0].trim())
  assert.deepEqual(entries.filter((entry) => entry.startsWith('Record')), ['Record Risk', 'Record Improvement', 'Record AI Initiative'])
  await page.getByRole('menu', { name: 'Profile' }).getByRole('menuitem', { name: /Record Improvement/ }).click()
  await page.getByRole('dialog', { name: 'Record scope for improvement', exact: true }).getByRole('button', { name: 'See all improvements →' }).waitFor()
  assert.deepEqual(errors, [])
  await context.close()

  // Tom Owner (Tool Owner: improvements.manage, REC-05) sees everyone's improvements on the page: Change…, Close and
  // Remove… on Tia's.
  const second = await openFor(app, gh, tom.uniqueName)
  const theirs = await openRecordsPage(second.page, 'Improvements')
  const other = theirs.locator('tbody tr', { hasText: 'Review checklists earlier in the sprint' })
  assert.match(await text(other), /Tia Member/)
  assert.deepEqual(await other.getByRole('button').allInnerTexts(), ['↑', '↓', 'Change…', 'Create Feature…', 'Close', 'Remove…'], 'a manager also has ↑ ↓ (REC-11) and Create Feature… (RFE-01)')
  await other.getByRole('button', { name: 'Close Review checklists earlier in the sprint' }).click()
  await until(() => listOf(gh)[0].status === 'closed', 'the closed improvement in Git')
  assert.equal(listOf(gh)[0].closedBy, 'Tom Owner')
  assert.match(gh.writes.filter((write) => !write.paths.some((path) => path.endsWith('-history.json'))).at(-1).message, /^Improvements: 1 closed by Tom Owner \[saved /)
  await theirs.locator('.record-count', { hasText: '1 of 1 improvements · 0 open' }).waitFor()
  assert.match(await text(other), /Closed .* by Tom Owner/)
  // RFE-01: no Create Feature… on a closed improvement — it is reopened first, and then offered again.
  assert.deepEqual(await other.getByRole('button').allInnerTexts(), ['↑', '↓', 'Change…', 'Reopen', 'Remove…'])
  await other.getByRole('button', { name: 'Reopen Review checklists earlier in the sprint' }).click()
  await until(() => listOf(gh)[0].status === 'open', 'the reopened improvement in Git')
  await theirs.locator('.record-count', { hasText: '1 of 1 improvements · 1 open' }).waitFor()
  await other.getByRole('button', { name: 'Create Feature for Review checklists earlier in the sprint…' }).waitFor()
  assert.deepEqual(await other.getByRole('button').allInnerTexts(), ['↑', '↓', 'Change…', 'Create Feature…', 'Close', 'Remove…'])
  // Remove… asks in a pop-up that names the improvement; the file keeps only its id, when and by whom.
  await other.getByRole('button', { name: 'Remove Review checklists earlier in the sprint…' }).click()
  const asking = second.page.getByRole('dialog', { name: 'Remove “Review checklists earlier in the sprint”?' })
  assert.match(await text(asking), /removes the improvement “Review checklists earlier in the sprint”, recorded by Tia Member/)
  await asking.getByRole('button', { name: 'Remove improvement' }).click()
  await until(() => 'removedAt' in listOf(gh)[0], 'the removal in Git')
  assert.deepEqual(Object.keys(listOf(gh)[0]), ['id', 'removedAt', 'removedBy'])
  assert.equal(listOf(gh)[0].removedBy, 'Tom Owner')
  assert.match(gh.writes.filter((write) => !write.paths.some((path) => path.endsWith('-history.json'))).at(-1).message, /^Improvements: 1 removed by Tom Owner \[saved /)
  await other.waitFor({ state: 'detached' })
  assert.equal(gh.files()['risks/risks.json'], undefined, 'the risks file was never written')
  assert.deepEqual(second.errors, [])
  await second.context.close()
})
