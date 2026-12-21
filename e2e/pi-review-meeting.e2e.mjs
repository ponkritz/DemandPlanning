import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { navigate, openPage, startApp, text } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'
import { buildReviewComment } from '../src/piReviewPost.ts'
import { builtInFormSetup, parsePiFormSetup, serializePiFormSetup } from '../src/piReviewSetup.ts'

// The PI Review meeting (PIR-218…PIR-222; TC-PIR-306 UAT, TC-PIR-307 UAT, TC-PIR-308 UAT) against a mocked GitHub
// (access.json, pi-review-form.json, the PI review store's checked.json) and a fake dev.azure.com (the Time Writing fetch,
// an iteration tree with PI 2026.4 ending on 20 Dec 2026 and PI 2027.1 after it, the Discussions, the moves). The
// browser's clock is fixed, so nothing depends on the day the suite runs. Rita Gomez (Scrum Master) has Features 201,
// 202, 203, 204 and 206 in PI 2026.4; Ben Okafor has 205. Synthetic data only; every step waits for what it needs, never
// for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })
const shots = process.env.PI_MEETING_SHOTS
const shot = async (target, name) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await target.screenshot({ path: `${shots}/${name}.png` }) }

const at = (day) => new Date(`${day}T09:00:00`)
const rita = { displayName: 'Rita Gomez', uniqueName: 'rita.gomez@example.com' }
const ben = { displayName: 'Ben Okafor', uniqueName: 'ben.okafor@example.com' }
const raw = (id, type, title, iterationPath, parent, assignee = rita, state = 'Active') => ({ id, rev: 1, fields: { 'System.TeamProject': 'Project', 'System.WorkItemType': type, 'System.Title': title, 'System.State': state, 'System.AreaPath': 'Project\\Quality', 'System.IterationPath': iterationPath, ...(parent ? { 'System.Parent': parent } : {}), 'System.AssignedTo': assignee } })
const worldOf = () => [
  raw(100, 'Epic', 'DP releases', 'Project'),
  raw(201, 'Feature', 'Lab rig upgrade', 'Project\\PI 2026.4\\Sprint 2', 100),
  raw(202, 'Feature', 'Supplier audit pack', 'Project\\PI 2026.4', 100),
  raw(203, 'Feature', 'Fixture library refresh', 'Project\\PI 2026.4', 100),
  raw(204, 'Feature', 'Torque tool checks', 'Project\\PI 2026.4', 100),
  raw(205, 'Feature', 'Gauge study', 'Project\\PI 2026.4', 100, ben),
  raw(206, 'Feature', 'Calibration log', 'Project\\PI 2026.4', 100),
  raw(401, 'User Story', 'Rig wiring', 'Project\\PI 2026.4\\Sprint 2', 201),
  raw(402, 'User Story', 'Rig software', 'Project\\PI 2026.4', 201, ben, 'New'),
  raw(403, 'User Story', 'Rig order', 'Project\\PI 2026.4\\Sprint 1', 201, rita, 'Closed'),
  raw(404, 'User Story', 'Audit checklist', 'Project\\PI 2026.4', 202),
]
const span = (from, to) => ({ startDate: `${from}T00:00:00Z`, finishDate: `${to}T00:00:00Z` })
const node = (path, children = [], attributes) => ({ name: path.split('\\').at(-1) || 'Project', path: `\\Project\\Iteration${path ? `\\${path}` : ''}`, ...(attributes ? { attributes } : {}), children })
const tree = node('', [node('PI 2026.4', [node('PI 2026.4\\Sprint 1', [], span('2026-09-21', '2026-11-15')), node('PI 2026.4\\Sprint 2', [], span('2026-11-16', '2026-12-20'))]), node('PI 2027.1', [node('PI 2027.1\\Sprint 1', [], span('2026-12-21', '2027-01-17'))], span('2026-12-21', '2027-03-21'))])
const review = (id, author, move, date = '2026-12-10T10:00:00Z') => ({ id, text: buildReviewComment({ learnings: 'Calibrate first', struggles: 'None', move, moveReason: move === 'Yes' ? 'The supplier is late' : '', movePi: 'PI 2027.1', mode: 'Review Offline', remarks: '', reviewedPi: 'PI 2026.4' }), createdBy: author, createdDate: date })
const partly = (id) => ({ id, text: 'Feature Review for PI 2026.4\nLearnings of PI 2026.4:\n- a\nStruggles of PI 2026.4:\n- b\nWhether the feature needs to be shifted to PI 2027.1 : Partly, the tests remain', createdBy: rita, createdDate: '2026-12-10T10:00:00Z' })
const policy = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.members = { 'rita.gomez@example.com': ['Scrum Master'] }; return serializeAccess(value) }
const checked = (when) => JSON.stringify({ schema: 1, kind: 'pi-review-checked', lastCheck: { at: when.toISOString(), by: 'Rita Gomez' }, features: {} })
const until = async (check, what) => { for (const end = Date.now() + 60000; Date.now() < end;) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)) } assert.fail(`timed out waiting for ${what}`) }
const withMeeting = (day) => ({ ...builtInFormSetup(), meetingDates: { 'PI 2026.4': day } })

function fakeAzure(state) {
  return async (route) => {
    const request = route.request(), path = decodeURIComponent(new URL(request.url()).pathname)
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    // PIR-222: a move — the JSON patch recorded, the item changed, as Azure DevOps answers.
    const patched = /\/_apis\/wit\/workitems\/(\d+)$/i.exec(path)
    if (patched && request.method() === 'PATCH') {
      const id = Number(patched[1]), body = JSON.parse(request.postData() ?? '[]'), entry = state.world.find((item) => item.id === id)
      state.patches.push({ id, body })
      for (const op of body) if (op.path === '/fields/System.IterationPath') entry.fields['System.IterationPath'] = op.value
      entry.rev += 1
      return json(entry)
    }
    if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Project\\Quality', includeChildren: true }] })
    if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: [{ target: { id: 100 } }] })
    if (path.endsWith('/_apis/wit/workitemsbatch')) { state.batches += 1; const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: state.world.filter((item) => ids.includes(item.id)) }) }
    if (path.endsWith('/_apis/wit/wiql')) {
      const query = JSON.parse(request.postData() ?? '{}').query ?? ''
      const parents = (/\[System\.Parent\] IN \(([\d,]+)\)/.exec(query)?.[1] ?? '').split(',').map(Number), after = Number(/\[System\.Id\] > (\d+)/.exec(query)?.[1] ?? 0)
      return json({ workItems: state.world.filter((item) => parents.includes(item.fields['System.Parent']) && item.id > after).map((item) => ({ id: item.id })) })
    }
    if (path.endsWith('/_apis/work/teamsettings/iterations')) return json({ value: [] })
    if (path.endsWith('/_apis/wit/classificationnodes/iterations')) { await json(tree); state.iterationReads += 1; return }
    if (/\/teams\/[^/]+\/members/.test(path)) return json({ value: [] })
    const found = /\/_apis\/wit\/workItems\/(\d+)\/comments$/.exec(path)
    if (found) { const list = state.comments[Number(found[1])] ?? []; state.reads.push(Number(found[1])); return json({ comments: list, count: list.length }) }
    return json({ value: [] })
  }
}

async function open({ email = 'rita.gomez@example.com', when, form = builtInFormSetup(), comments = {} }) {
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': serializePiFormSetup(form), 'pi-review/discussions/checked.json': checked(when) } })
  const state = { world: worldOf(), comments, reads: [], iterationReads: 0, patches: [], batches: 0 }
  const profile = { id: 'tw-pir', url: 'https://dev.azure.com/example/Project/_backlogs/backlog/Team%20A/Features', reason: 'Time Writing', token: 'x'.repeat(52), role: 'time-tracking', creatorEmail: email }
  const { page, context, errors } = await openPage(app, { width: 1440, height: 900, scale: shots ? 2 : undefined, init: ({ connection, email }) => {
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify([connection]))
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', email)
    localStorage.setItem('demand-planning-my-pi-review-pi-v1', 'Project\\PI 2026.4')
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
const moveDialog = (page) => page.getByRole('dialog').filter({ has: page.locator('.modal-actions', { hasText: 'Later' }) }).filter({ hasText: /^PI REVIEW/ }).filter({ has: page.locator('.data-table') })
const completionDialog = (page) => page.getByRole('dialog').filter({ has: page.getByRole('button', { name: 'Open PI Review', exact: true }) })
const banner = (page) => page.locator('.notice.pir-reminder')
async function myStatus(page, line) {
  await navigate(page, 'My PI Review')
  const select = page.getByLabel('PI', { exact: true })
  await until(async () => (await select.locator('option').allInnerTexts()).some((option) => option.startsWith('PI 2026.4')), 'PI 2026.4 offered')
  if (await select.inputValue() !== 'Project\\PI 2026.4') await select.selectOption('Project\\PI 2026.4')
  await until(async () => new RegExp(`^${line}( · .*)?$`).test(await text(page.locator('main .data-table-status'))), `My PI Review: ${line}`)
}

test('TC-PIR-306: the Scrum Master sets the PI Review meeting date of PI 2026.4 in PI Review setup → Dates and reminders', async () => {
  const { page, context, errors, gh, state } = await open({ when: at('2026-12-05') })
  await until(async () => state.iterationReads >= 2, 'the iterations read')
  await navigate(page, 'PI Review setup')
  await page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Dates and reminders' }).click()
  const panel = page.locator('article.pir-meeting-dates')
  await panel.waitFor()
  // The PIs of the PI picker, newest first, without a date yet.
  await until(async () => /PI 2027\.1\s*Not set\s*PI 2026\.4\s*Not set/.test(await text(panel.locator('.settings-summary'))), 'the PIs listed')
  await shot(panel, 'pi-meeting-admin-panel-empty')
  await panel.getByRole('button', { name: 'Edit meeting dates…' }).click()
  const editor = page.getByRole('dialog', { name: 'PI Review meeting dates' })
  const day = editor.getByLabel('PI Review meeting of PI 2026.4')
  assert.equal(await day.inputValue(), '')
  // Nothing changed: Save to Git disabled with the reason.
  assert.equal(await editor.getByRole('button', { name: 'Save to Git' }).isDisabled(), true)
  await editor.getByText('Nothing changed yet.').waitFor()
  await editor.getByText('PI 2026.4 ends on December 20, 2026.').waitFor()
  await day.fill('2026-12-23')
  await shot(page, 'pi-meeting-admin-editor')
  await editor.getByRole('button', { name: 'Save to Git' }).click()
  await editor.waitFor({ state: 'detached' })
  await until(() => parsePiFormSetup(gh.read('pi-review-form.json')).meetingDates?.['PI 2026.4'] === '2026-12-23', 'the date saved to Git')
  const saved = parsePiFormSetup(gh.read('pi-review-form.json'))
  assert.deepEqual(saved.meetingDates, { 'PI 2026.4': '2026-12-23' })
  assert.equal(saved.fields.length, 5, 'the form fields kept')
  await until(async () => /PI 2027\.1\s*Not set\s*PI 2026\.4\s*December 23, 2026$/.test(await text(panel.locator('.settings-summary'))), 'the summary')
  await shot(panel, 'pi-meeting-admin-panel')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-PIR-307: with the meeting on 23 Dec the reminder shows when the PI closes and when the meeting is, goes on after the end date until the day before the meeting and stops on the meeting day', async () => {
  const { page, context, errors, state } = await open({ when: at('2026-12-15'), form: withMeeting('2026-12-23') })
  const dialog = reminderDialog(page)
  await dialog.waitFor()
  assert.match(await text(dialog), /5 Features to review for PI 2026\.4/)
  assert.deepEqual(await dialog.locator('p:not(.eyebrow)').allInnerTexts(), ['PI 2026.4 closes on December 20, 2026 — in 5 days.', 'PI Review meeting on December 23, 2026 — in 8 days.'])
  assert.match(await text(banner(page)), /^5 Features to review for PI 2026\.4\. PI 2026\.4 closes on December 20, 2026 — in 5 days\. PI Review meeting on December 23, 2026 — in 8 days\. Open My PI Review →$/)
  await shot(page, 'pi-meeting-reminder-both-lines')
  await dialog.getByRole('button', { name: 'Later' }).click()
  await dialog.waitFor({ state: 'detached' })
  // 22 Dec, after the end date, the day before the meeting: still reminded.
  await page.clock.setFixedTime(at('2026-12-22'))
  await page.reload()
  // Rita is a Scrum Master and 22 Dec is in the last 3 working days before the meeting, so her completion pop-up
  // (PIR-230) is due too: of the two the one due first opens first and the other follows after Close (PIR-233).
  const first = page.getByRole('dialog').filter({ has: page.locator('.modal-actions') })
  await first.waitFor()
  if (await completionDialog(page).count()) {
    assert.match(await text(completionDialog(page)), /Review completion for PI 2026\.4: 0%/)
    await completionDialog(page).locator('.modal-actions').getByRole('button', { name: 'Close' }).click()
    await completionDialog(page).waitFor({ state: 'detached' })
  }
  await reminderDialog(page).waitFor()
  assert.equal(await page.getByRole('dialog').count(), 1, 'one start pop-up at a time')
  assert.deepEqual(await reminderDialog(page).locator('p:not(.eyebrow)').allInnerTexts(), ['PI 2026.4 closed on December 20, 2026.', 'PI Review meeting on December 23, 2026 — in 1 day.'])
  await reminderDialog(page).getByRole('button', { name: 'Later' }).click()
  // 23 Dec, the meeting day: no reminder (and nothing to move yet).
  await page.clock.setFixedTime(at('2026-12-23'))
  const reads = state.iterationReads
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  // A fresh read of the iteration tree after the reload (NFR-12: read once per opening, no more re-reads at every render),
  // then My PI Review's status, before nothing is asserted to show.
  await until(async () => state.iterationReads >= reads + 1, 'the iterations read again')
  await myStatus(page, '0 of 5 reviewed')
  assert.equal(await reminderDialog(page).count(), 0)
  assert.equal(await banner(page).count(), 0)
  assert.equal(await moveDialog(page).count(), 0)
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-PIR-308: the day after the meeting Rita is asked to move only her Features her review says Yes for; Later, asked again on the next opening; Move writes the Feature and its open User Stories, then nothing is asked', async () => {
  const comments = {
    201: [review(11, rita, 'Yes')], // Yes → PI 2027.1, with open User Stories 401 and 402 (403 Closed)
    202: [review(12, rita, 'No')],
    203: [partly(13)],
    204: [review(14, ben, 'Yes')], // Ben's review of Rita's Feature: not hers
    205: [review(15, ben, 'Yes')], // Ben's Feature
    206: [review(16, rita, 'Yes')],
  }
  const { page, context, errors, state } = await open({ when: at('2026-12-24'), form: withMeeting('2026-12-23'), comments })
  const dialog = moveDialog(page)
  await dialog.waitFor()
  assert.match(await text(dialog), /PI REVIEW/)
  assert.equal(await text(dialog.locator('h2')), 'Move 2 Features to PI 2027.1')
  await until(async () => (await dialog.locator('tbody tr').count()) === 2, 'two rows')
  assert.deepEqual(await dialog.locator('tbody tr').allInnerTexts().then((rows) => rows.map((row) => row.split('\t').map((cell) => cell.trim()))), [['#201', 'Lab rig upgrade', 'PI 2026.4', 'PI 2027.1', '2'], ['#206', 'Calibration log', 'PI 2026.4', 'PI 2027.1', '0']])
  assert.deepEqual(await dialog.locator('.modal-actions button').allInnerTexts(), ['Later', 'Move 2 Features'])
  assert.equal(await reminderDialog(page).count(), 0, 'no reminder after the meeting')
  await shot(page, 'pi-meeting-move-popup')
  // Later: nothing written; asked again on the next opening.
  await dialog.getByRole('button', { name: 'Later' }).click()
  await dialog.waitFor({ state: 'detached' })
  assert.deepEqual(state.patches, [])
  await page.reload()
  await moveDialog(page).waitFor()
  await moveDialog(page).getByRole('button', { name: 'Move 2 Features' }).click()
  await moveDialog(page).waitFor({ state: 'detached' })
  await until(() => state.patches.length === 4, 'the four moves')
  const set = (value) => [{ op: 'add', path: '/fields/System.IterationPath', value }]
  assert.deepEqual(state.patches, [{ id: 201, body: set('Project\\PI 2027.1') }, { id: 401, body: set('Project\\PI 2027.1') }, { id: 402, body: set('Project\\PI 2027.1') }, { id: 206, body: set('Project\\PI 2027.1') }])
  // The result in Background jobs.
  await page.locator('.jobs-indicator button').first().click()
  const jobs = page.getByRole('dialog', { name: 'Background jobs' })
  await until(async () => /Moved 2 Features and 2 User Stories to PI 2027\.1 \(#201, #401, #402, #206\)\./.test(await text(jobs)), 'the result')
  // Opening the tool again: nothing left to move — once the start fetch has read the items as Azure DevOps has them now
  // (the browser's copy may still be the one from before the move) and the Discussions of PI 2026.4 are read.
  const batches = state.batches
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await until(() => state.batches > batches, 'the items fetched again')
  await myStatus(page, '2 of 3 reviewed')
  await until(async () => await moveDialog(page).count() === 0, 'no move pop-up')
  assert.equal(state.patches.length, 4)
  assert.deepEqual(errors, [])
  await context.close()
})
