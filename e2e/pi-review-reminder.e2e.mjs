import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { navigate, openPage, startApp, text, openPiFeatures, openPiSetup } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'
import { buildReviewComment } from '../src/piReviewPost.ts'
import { builtInFormSetup, parsePiFormSetup, serializePiFormSetup } from '../src/piReviewSetup.ts'

// The PI review reminder (PIR-214…PIR-217; TC-PIR-296 UAT, TC-PIR-297, TC-PIR-298 UAT) against a mocked GitHub
// (access.json, pi-review-form.json, the PI review store's checked.json) and a fake dev.azure.com (the Time Writing fetch,
// an iteration tree with PI 2026.4 ending on 20 Dec 2026, the Discussions). The browser's clock is fixed at a date
// before, inside or after the reminder window, so nothing depends on the day the suite runs. Rita Gomez (Scrum Master)
// has Features 201, 202 and 203 in PI 2026.4; Ben Okafor has 205, already reviewed. Synthetic data only; every step waits
// for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })
const shots = process.env.PI_REMINDER_SHOTS
const shot = async (target, name) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await target.screenshot({ path: `${shots}/${name}.png` }) }

// Local times of the browser (the reminder counts in the viewer's own calendar days).
const at = (day) => new Date(`${day}T09:00:00`)
const inWindow = at('2026-12-15') // 5 days before the end date
const beforeWindow = at('2026-12-05') // 15 days before: outside the default 10 days
const afterEnd = at('2026-12-22')
const rita = { displayName: 'Rita Gomez', uniqueName: 'rita.gomez@example.com' }
const ben = { displayName: 'Ben Okafor', uniqueName: 'ben.okafor@example.com' }
const raw = (id, type, title, iterationPath, parent, assignee = rita) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Project', 'System.WorkItemType': type, 'System.Title': title, 'System.State': 'Active', 'System.AreaPath': 'Project\\Quality', 'System.IterationPath': iterationPath, ...(parent ? { 'System.Parent': parent } : {}), 'System.AssignedTo': assignee } })
const world = [raw(100, 'Epic', 'DP releases', 'Project'), raw(201, 'Feature', 'Lab rig upgrade', 'Project\\PI 2026.4\\Sprint 2', 100), raw(202, 'Feature', 'Supplier audit pack', 'Project\\PI 2026.4', 100), raw(203, 'Feature', 'Fixture library refresh', 'Project\\PI 2026.4', 100), raw(205, 'Feature', 'Gauge study', 'Project\\PI 2026.4', 100, ben)]
const span = (from, to) => ({ startDate: `${from}T00:00:00Z`, finishDate: `${to}T00:00:00Z` })
const node = (path, children = [], attributes) => ({ name: path.split('\\').at(-1) || 'Project', path: `\\Project\\Iteration${path ? `\\${path}` : ''}`, ...(attributes ? { attributes } : {}), children })
// PI 2026.4 has no dates of its own: its end date is its last Sprint's finish (PIR-25).
const tree = node('', [node('PI 2026.4', [node('PI 2026.4\\Sprint 1', [], span('2026-09-21', '2026-11-15')), node('PI 2026.4\\Sprint 2', [], span('2026-11-16', '2026-12-20'))]), node('PI 2027.1', [], span('2026-12-21', '2027-03-21'))])
const review = (id, author) => ({ id, text: buildReviewComment({ learnings: 'Calibrate first', struggles: 'None', move: 'No', moveReason: '', movePi: 'PI 2027.1', mode: 'Review Offline', remarks: '', reviewedPi: 'PI 2026.4' }), createdBy: author, createdDate: '2026-12-01T10:00:00Z' })
const policy = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.members = { 'rita.gomez@example.com': ['Scrum Master'] }; return serializeAccess(value) }
// DSC-10: the weekly check of the PI reviews done at the fixed time, so it does not start during the scenario.
const checked = (when) => JSON.stringify({ schema: 1, kind: 'pi-review-checked', lastCheck: { at: when.toISOString(), by: 'Rita Gomez' }, features: {} })
const until = async (check, what) => { for (const end = Date.now() + 60000; Date.now() < end;) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)) } assert.fail(`timed out waiting for ${what}`) }

function fakeAzure(state) {
  return async (route) => {
    const request = route.request(), path = decodeURIComponent(new URL(request.url()).pathname)
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Project\\Quality', includeChildren: true }] })
    if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: [{ target: { id: 100 } }] })
    if (path.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: world.filter((item) => ids.includes(item.id)) }) }
    if (path.endsWith('/_apis/wit/wiql')) {
      const query = JSON.parse(request.postData() ?? '{}').query ?? ''
      const parents = (/\[System\.Parent\] IN \(([\d,]+)\)/.exec(query)?.[1] ?? '').split(',').map(Number), after = Number(/\[System\.Id\] > (\d+)/.exec(query)?.[1] ?? 0)
      return json({ workItems: world.filter((item) => parents.includes(item.fields['System.Parent']) && item.id > after).map((item) => ({ id: item.id })) })
    }
    if (path.endsWith('/_apis/work/teamsettings/iterations')) return json({ value: [] })
    if (path.endsWith('/_apis/wit/classificationnodes/iterations')) { await json(tree); state.iterationReads += 1; return }
    if (/\/teams\/[^/]+\/members/.test(path)) return json({ value: [] })
    const found = /\/_apis\/wit\/workItems\/(\d+)\/comments$/.exec(path)
    if (found) { const list = state.comments[Number(found[1])] ?? []; state.reads.push(Number(found[1])); return json({ comments: list, count: list.length }) }
    return json({ value: [] })
  }
}

// Opens the app as the person (work email) at the fixed time; remembered: My PI Review's PI chosen before.
async function open({ email = 'rita.gomez@example.com', when, form = builtInFormSetup(), comments = {} }) {
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': serializePiFormSetup(form), 'pi-review/discussions/checked.json': checked(when) } })
  const state = { comments: { 205: [review(51, ben)], ...comments }, reads: [], iterationReads: 0 }
  const profile = { id: 'tw-pir', url: 'https://dev.azure.com/example/Project/_backlogs/backlog/Team%20A/Features', reason: 'Time Writing', token: 'x'.repeat(52), role: 'time-tracking', creatorEmail: email }
  const { page, context, errors } = await openPage(app, { width: 1440, height: 900, scale: shots ? 2 : undefined, init: ({ connection, email }) => {
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify([connection]))
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', email)
    localStorage.setItem('demand-planning-my-pi-review-pi-v1', 'Project\\PI 2027.1')
    // RSK-10: the risk question of the fixed month answered, so it is not asked in the scenario.
    localStorage.setItem('demand-planning-risk-asked-v1', JSON.stringify({ schema: 1, people: { [email]: '2026-12' } }))
  }, initArg: { connection: profile, email }, routes: async (context) => {
    await context.clock.setFixedTime(when)
    await context.route('https://api.github.com/**', gh.route)
    await context.route('https://dev.azure.com/**', fakeAzure(state))
  } })
  await page.emulateMedia({ colorScheme: 'light' })
  return { page, context, errors, gh, state }
}
const reminderDialog = (page) => page.getByRole('dialog').filter({ has: page.locator('.modal-actions', { hasText: 'Open My PI Review' }) })
const banner = (page) => page.locator('.notice.pir-reminder')
// My PI Review on PI 2026.4, its review statuses read (the same Discussions the reminder counts).
async function myStatus(page, line) {
  await navigate(page, 'My PI Review')
  const select = page.getByLabel('PI', { exact: true })
  await until(async () => (await select.locator('option').allInnerTexts()).some((option) => option.startsWith('PI 2026.4')), 'PI 2026.4 offered')
  if (await select.inputValue() !== 'Project\\PI 2026.4') await select.selectOption('Project\\PI 2026.4')
  await until(async () => new RegExp(`^${line}( · .*)?$`).test(await text(page.locator('.data-table-status'))), `My PI Review: ${line}`)
}

test('TC-PIR-296: a person with Features to review, 5 days before the PI ends, gets the pop-up on opening the tool and the notice on every page; Later closes it, a page change does not bring it back, a reload does; Open My PI Review opens the closing PI; once reviewed, nothing', async () => {
  const { page, context, errors, state } = await open({ when: inWindow })
  // On opening: the pop-up, once the three Discussions are read — 3 Features (Ben's 205 is not Rita's).
  const dialog = reminderDialog(page)
  await dialog.waitFor()
  assert.match(await text(dialog), /PI REVIEW/)
  assert.match(await text(dialog), /3 Features to review for PI 2026\.4/)
  assert.match(await text(dialog), /PI 2026\.4 closes on December 20, 2026 — in 5 days\./)
  assert.doesNotMatch(await text(dialog), /comes back|Write the PI review/, 'the title and the date only — no explanation (PIR-214)')
  assert.deepEqual(await dialog.locator('.modal-actions button').allInnerTexts(), ['Later', 'Open My PI Review'])
  assert.equal(await dialog.locator('.modal-actions button.primary').innerText(), 'Open My PI Review')
  assert.deepEqual([...new Set(state.reads)].sort(), [201, 202, 203])
  // The notice at the top of the page, with the same count and the way to My PI Review.
  await banner(page).waitFor()
  assert.match(await text(banner(page)), /^3 Features to review for PI 2026\.4\. PI 2026\.4 closes on December 20, 2026 — in 5 days\. Open My PI Review →$/)
  await shot(page, 'pi-review-reminder-popup-1440-light')
  // Later: the pop-up closes, the notice stays — also on another page; changing pages does not ask again.
  await dialog.getByRole('button', { name: 'Later' }).click()
  await dialog.waitFor({ state: 'detached' })
  await openPiFeatures(page)
  await banner(page).waitFor()
  await page.locator('.pir-table').waitFor()
  assert.equal(await reminderDialog(page).count(), 0)
  await shot(page, 'pi-review-reminder-banner-1440-light')
  // Opening the tool again (reload): asked again.
  await page.reload()
  await reminderDialog(page).waitFor()
  // Open My PI Review: My PI Review on PI 2026.4 (not the PI 2027.1 remembered before), the three Features listed.
  await reminderDialog(page).getByRole('button', { name: 'Open My PI Review' }).click()
  await reminderDialog(page).waitFor({ state: 'detached' })
  await until(async () => await text(page.locator('header.topbar h1')) === 'My PI Review', 'My PI Review opened')
  await until(async () => await page.getByLabel('PI', { exact: true }).inputValue() === 'Project\\PI 2026.4', 'the closing PI chosen')
  await until(async () => /^0 of 3 reviewed( · .*)?$/.test(await text(page.locator('.data-table-status'))), 'the three Features')
  await banner(page).waitFor()
  // The reviews are written (in Azure DevOps): opening the tool again shows no pop-up and no notice.
  for (const id of [201, 202, 203]) state.comments[id] = [review(id * 10, rita)]
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await myStatus(page, '3 of 3 reviewed')
  assert.equal(await reminderDialog(page).count(), 0)
  assert.equal(await banner(page).count(), 0)
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-PIR-297: nobody else is reminded — a person with no Feature to review, before the window and after the PI end date: no pop-up, no notice', async () => {
  // Ben: his only Feature of PI 2026.4 is reviewed.
  {
    const { page, context, errors, state } = await open({ email: 'ben.okafor@example.com', when: inWindow })
    await until(async () => state.iterationReads >= 2, 'the iterations read')
    await myStatus(page, '1 of 1 reviewed')
    assert.equal(await reminderDialog(page).count(), 0)
    assert.equal(await banner(page).count(), 0)
    assert.deepEqual(errors, [])
    await context.close()
  }
  // Rita, 15 days before the end (outside the 10 days), then after the end date.
  const { page, context, errors, state } = await open({ when: beforeWindow })
  await until(async () => state.iterationReads >= 2, 'the iterations read')
  await myStatus(page, '0 of 3 reviewed')
  assert.equal(await reminderDialog(page).count(), 0)
  assert.equal(await banner(page).count(), 0)
  await page.clock.setFixedTime(afterEnd)
  const reads = state.iterationReads
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await until(async () => state.iterationReads >= reads + 2, 'the iterations read again')
  await myStatus(page, '0 of 3 reviewed')
  assert.equal(await reminderDialog(page).count(), 0)
  assert.equal(await banner(page).count(), 0)
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-PIR-298: the Scrum Master sets the reminder to 20 days in PI Review setup → Dates and reminders; 15 days before the end Rita is reminded', async () => {
  const { page, context, errors, gh, state } = await open({ when: beforeWindow })
  await until(async () => state.iterationReads >= 2, 'the iterations read')
  await openPiSetup(page)
  const panel = page.locator('article.pir-reminder-setup')
  await panel.waitFor()
  await until(async () => /From\s*10 days before the PI ends \(the default\)\s*Until\s*the day before the PI Review meeting/i.test(await text(panel)), 'the default shown')
  assert.equal(await reminderDialog(page).count(), 0)
  await panel.getByRole('button', { name: 'Edit reminder…' }).click()
  const editor = page.getByRole('dialog', { name: 'Team reminder — complete your reviews' })
  const days = editor.getByLabel('Days before the PI ends')
  assert.equal(await days.inputValue(), '10')
  // Not a whole number 1–60: Save to Git disabled, the reason beside it.
  await days.fill('61')
  assert.equal(await editor.getByRole('button', { name: 'Save to Git' }).isDisabled(), true)
  await editor.getByText('Enter a whole number of days from 1 to 60.').waitFor()
  await days.fill('20')
  await shot(page, 'pi-review-reminder-admin-editor-1440-light')
  await editor.getByRole('button', { name: 'Save to Git' }).click()
  await editor.waitFor({ state: 'detached' })
  await until(() => parsePiFormSetup(gh.read('pi-review-form.json')).reminderDays === 20, 'the days saved to Git')
  assert.equal(parsePiFormSetup(gh.read('pi-review-form.json')).fields.length, 5, 'the form fields kept')
  await until(async () => /^From\s*20 days before the PI ends\s*Until/i.test(await text(panel.locator('.settings-summary'))), 'the summary')
  // 15 days before the end is now inside the window: Rita (with three Features to review) is reminded.
  const dialog = reminderDialog(page)
  await dialog.waitFor()
  assert.match(await text(dialog), /3 Features to review for PI 2026\.4/)
  assert.match(await text(dialog), /— in 15 days\./)
  await dialog.getByRole('button', { name: 'Later' }).click()
  await dialog.waitFor({ state: 'detached' })
  await banner(page).waitFor()
  await shot(page, 'pi-review-reminder-admin-setting-1440-light')
  // Opening the tool again: the days come from Git, the pop-up is asked again.
  await page.reload()
  await reminderDialog(page).waitFor()
  assert.match(await text(reminderDialog(page)), /— in 15 days\./)
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-NAV-74: Home shows PI Review on the first medium card while the review is near, and not before', async () => {
  for (const [when, near] of [[inWindow, true], [new Date('2026-11-20T09:00:00Z'), false]]) {
    const { page, context, errors, state } = await open({ when })
    if (near) { const dialog = reminderDialog(page); await dialog.waitFor(); await dialog.getByRole('button', { name: 'Later' }).click() }
    await page.locator('.sidebar nav button', { hasText: 'Home' }).first().click()
    const review = page.locator('.home-card', { hasText: 'PI Review' })
    if (near) {
      await review.first().waitFor()
      assert.match(await page.locator('.home-card').nth(1).getAttribute('aria-label'), /PI Review$/)
      assert.deepEqual(await page.locator('.home-card-title').evaluateAll((all) => all.map((title) => getComputedStyle(title).fontSize)), ['24px', '20px', '20px', '14px', '14px', '14px', '14px'], 'each size its own type')
    } else {
      await until(async () => state.iterationReads >= 1, 'the iterations read')
      await page.waitForLoadState('networkidle')
      assert.equal(await review.count(), 0)
    }
    assert.deepEqual(errors, [])
    await context.close()
  }
})
