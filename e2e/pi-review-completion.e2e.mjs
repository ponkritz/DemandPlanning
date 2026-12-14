import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { navigate, openPage, startApp, text } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'
import { buildReviewComment } from '../src/piReviewPost.ts'
import { builtInFormSetup, serializePiFormSetup } from '../src/piReviewSetup.ts'

// The Scrum Master's review completion pop-up (PIR-230…PIR-233; TC-PIR-324 UAT, TC-PIR-325, TC-PIR-326) against a
// mocked GitHub (access.json, pi-review-form.json with the meeting date of PI 26.4 on Tuesday 15 Dec 2026, the PI review
// store's checked.json) and a fake dev.azure.com (the Time Writing fetch, the iteration tree, the Discussions). The
// browser's clock is pinned (Playwright clock) inside or outside the 3 working days before the meeting, so nothing depends
// on the day the suite runs. Sam Rivera is the Scrum Master; PI 2026.4 has 6 Features: 3 reviewed, Alex Morgan 2 pending
// (from the store: checked, no review), Jordan Lee 1 pending. Synthetic data only; every step waits for what it needs,
// never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })
const shots = process.env.PI_COMPLETION_SHOTS
const shot = async (target, name) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await target.screenshot({ path: `${shots}/${name}.png` }) }

// Local times of the browser (the window counts the viewer's own calendar days).
const at = (day) => new Date(`${day}T09:00:00`)
const monday = at('2026-12-14') // the last working day before the meeting
const meetingDay = at('2026-12-15')
const person = (name) => ({ displayName: name, uniqueName: `${name.toLowerCase().replace(' ', '.')}@example.com` })
const sam = person('Sam Rivera'), alex = person('Alex Morgan'), jordan = person('Jordan Lee'), casey = person('Casey Kim')
const raw = (id, type, title, iterationPath, parent, assignee) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Project', 'System.WorkItemType': type, 'System.Title': title, 'System.State': 'Active', 'System.AreaPath': 'Project\\Quality', 'System.IterationPath': iterationPath, 'System.ChangedDate': '2026-12-01T08:00:00Z', ...(parent ? { 'System.Parent': parent } : {}), ...(assignee ? { 'System.AssignedTo': assignee } : {}) } })
const base = [
  raw(100, 'Epic', 'DP releases', 'Project'),
  raw(301, 'Feature', 'Lab rig upgrade', 'Project\\PI 2026.4', 100, alex),
  raw(302, 'Feature', 'Supplier audit pack', 'Project\\PI 2026.4', 100, alex),
  raw(303, 'Feature', 'Fixture library refresh', 'Project\\PI 2026.4', 100, alex),
  raw(304, 'Feature', 'Gauge study', 'Project\\PI 2026.4', 100, jordan),
  raw(305, 'Feature', 'Torque audit', 'Project\\PI 2026.4', 100, jordan),
  raw(306, 'Feature', 'Calibration log', 'Project\\PI 2026.4', 100, casey),
  raw(401, 'Feature', 'Next PI work', 'Project\\PI 2027.1', 100, casey),
]
const span = (from, to) => ({ startDate: `${from}T00:00:00Z`, finishDate: `${to}T00:00:00Z` })
const node = (path, children = [], attributes) => ({ name: path.split('\\').at(-1) || 'Project', path: `\\Project\\Iteration${path ? `\\${path}` : ''}`, ...(attributes ? { attributes } : {}), children })
const tree = node('', [node('PI 2026.4', [node('PI 2026.4\\Sprint 1', [], span('2026-09-21', '2026-11-15')), node('PI 2026.4\\Sprint 2', [], span('2026-11-16', '2026-12-20'))]), node('PI 2027.1', [], span('2026-12-21', '2027-03-21'))])
const review = (id, author) => ({ id, text: buildReviewComment({ learnings: 'Calibrate first', struggles: 'None', move: 'No', moveReason: '', movePi: 'PI 2027.1', mode: 'Review Offline', remarks: '', reviewedPi: 'PI 2026.4' }), createdBy: author, createdDate: '2026-12-01T10:00:00Z' })
const policy = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.members = { 'sam.rivera@example.com': ['Scrum Master'] }; return serializeAccess(value) }
// DSC-07: 302 and 303 checked against Azure DevOps without a review (Pending from the store: not read again by the pop-up);
// the weekly check done at the pinned time, so it does not start during the scenario (DSC-10).
const checked = (when, ids) => JSON.stringify({ schema: 1, kind: 'pi-review-checked', lastCheck: { at: when.toISOString(), by: 'Sam Rivera' }, features: Object.fromEntries(ids.map((id) => [id, { changed: '2026-12-01T08:00:00Z', at: '2026-12-02T08:00:00Z' }])) })
const form = () => serializePiFormSetup({ ...builtInFormSetup(), meetingDates: { 'PI 26.4': '2026-12-15' } })
const reviewed = { 301: [review(31, alex)], 305: [review(35, jordan)], 306: [review(36, casey)] }
const until = async (check, what) => { for (const end = Date.now() + 60000; Date.now() < end;) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)) } assert.fail(`timed out waiting for ${what}`) }

function fakeAzure(state) {
  return async (route) => {
    const request = route.request(), path = decodeURIComponent(new URL(request.url()).pathname)
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Project\\Quality', includeChildren: true }] })
    if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: [{ target: { id: 100 } }] })
    if (path.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: state.world.filter((item) => ids.includes(item.id)) }) }
    if (path.endsWith('/_apis/wit/wiql')) {
      const query = JSON.parse(request.postData() ?? '{}').query ?? ''
      const parents = (/\[System\.Parent\] IN \(([\d,]+)\)/.exec(query)?.[1] ?? '').split(',').map(Number), after = Number(/\[System\.Id\] > (\d+)/.exec(query)?.[1] ?? 0)
      return json({ workItems: state.world.filter((item) => parents.includes(item.fields['System.Parent']) && item.id > after).map((item) => ({ id: item.id })) })
    }
    if (path.endsWith('/_apis/work/teamsettings/iterations')) return json({ value: [] })
    if (path.endsWith('/_apis/wit/classificationnodes/iterations')) return json(tree)
    if (/\/teams\/[^/]+\/members/.test(path)) return json({ value: [] })
    const found = /\/_apis\/wit\/workItems\/(\d+)\/comments$/.exec(path)
    if (found) { const list = state.comments[Number(found[1])] ?? []; state.reads.push(Number(found[1])); return json({ comments: list, count: list.length }) }
    if (request.method() !== 'GET' && request.method() !== 'POST') state.writes.push(`${request.method()} ${path}`)
    return json({ value: [] })
  }
}

// Opens the app as the person (work email) at the pinned time. PI Review remembers PI 2027.1 and its Features tab, so
// Open PI Review is seen to change them.
async function open({ email = 'sam.rivera@example.com', when = monday, world = base, comments = reviewed, checkedIds = [302, 303] }) {
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': form(), 'pi-review/discussions/checked.json': checked(when, checkedIds) } })
  const state = { world, comments: { ...comments }, reads: [], writes: [], moduleLoads: 0 }
  const profile = { id: 'tw-pirc', url: 'https://dev.azure.com/example/Project/_backlogs/backlog/Team%20A/Features', reason: 'Time Writing', token: 'x'.repeat(52), role: 'time-tracking', creatorEmail: email }
  const { page, context, errors } = await openPage(app, { width: 1440, height: 900, scale: shots ? 2 : undefined, init: ({ connection, email }) => {
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify([connection]))
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', email)
    if (!sessionStorage.getItem('pirc-init')) {
      sessionStorage.setItem('pirc-init', '1')
      localStorage.setItem('demand-planning-pi-review-pi-v1', 'Project\\PI 2027.1')
      localStorage.setItem('demand-planning-pi-review-tab-v1', 'features')
    }
    // RSK-10: the risk question of the pinned month answered, so it is not asked in the scenario.
    localStorage.setItem('demand-planning-risk-asked-v1', JSON.stringify({ schema: 1, people: { [email]: '2026-12' } }))
  }, initArg: { connection: profile, email }, routes: async (context) => {
    await context.clock.setFixedTime(when)
    await context.route('https://api.github.com/**', gh.route)
    await context.route('https://dev.azure.com/**', fakeAzure(state))
    context.on('request', (request) => { if (/PiReviewCompletion-[\w-]+\.js$/.test(request.url())) state.moduleLoads += 1 })
  } })
  await page.emulateMedia({ colorScheme: 'light' })
  return { page, context, errors, gh, state }
}
const completionDialog = (page) => page.getByRole('dialog').filter({ has: page.getByRole('button', { name: 'Open PI Review', exact: true }) })
const reminderDialog = (page) => page.getByRole('dialog').filter({ has: page.getByRole('button', { name: 'Open My PI Review', exact: true }) })
const shownKey = 'demand-planning-pir-completion-shown-v1'
const doneKey = 'demand-planning-pir-completion-done-v1'
// The pop-up's module has been loaded in this page load (it decides before any read whether to show).
// The pop-up's module requested by the browser (it decides before any read whether to show); after: the count before a
// reload. (The pinned clock replaces performance, so the resource timings cannot tell.)
const moduleLoaded = (state, after = 0) => until(async () => state.moduleLoads > after, 'the completion module loaded')
const sections = (page) => page.getByRole('tablist', { name: 'PI Review sections' })
const tiles = async (page) => (await page.locator('main .metric-grid article').allInnerTexts()).map((tile) => tile.replace(/\s+/g, ' ').trim())

test('TC-PIR-324: the Scrum Master sees the completion pop-up on the first opening of the day — once a day, Open PI Review opens the Summary of that PI; a Team Member and the meeting day get none', async () => {
  const { page, context, errors, state, gh } = await open({})
  // On opening, Monday 14 Dec (meeting Tuesday 15 Dec): the pop-up, once every status is known.
  const dialog = completionDialog(page)
  await dialog.waitFor()
  assert.match(await text(dialog), /^PI REVIEW/)
  assert.equal(await text(dialog.locator('h2')), 'Review completion for PI 2026.4: 50%')
  assert.match(await text(dialog), /3 of 6 Features reviewed \(50%\)\./)
  assert.match(await text(dialog), /PI Review meeting on December 15, 2026 — in 1 day\./)
  assert.match(await text(dialog), /Not reviewed yet/)
  assert.deepEqual(await dialog.locator('.pir-completion-list li').allInnerTexts(), ['Alex Morgan — 2 Features', 'Jordan Lee — 1 Feature'])
  assert.deepEqual(await dialog.locator('.modal-actions button').allInnerTexts(), ['Close', 'Open PI Review'])
  assert.equal(await dialog.locator('.modal-actions button.primary').innerText(), 'Open PI Review')
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'Open PI Review', 'Open PI Review focused')
  // PIR-232: the store first — 302 and 303 come from the check record; only the others are read from Azure DevOps.
  assert.deepEqual([...new Set(state.reads)].sort(), [301, 304, 305, 306])
  // PIR-230: the day kept as soon as it opened — work email and PI only.
  assert.deepEqual(JSON.parse(await page.evaluate((key) => localStorage.getItem(key), shownKey)), { 'sam.rivera@example.com|PI 2026.4': '2026-12-14' })
  await shot(page, 'pi-review-completion-popup-names')
  // Close: gone; a reload the same day does not bring it back and reads nothing.
  await dialog.locator('.modal-actions').getByRole('button', { name: 'Close' }).click()
  await dialog.waitFor({ state: 'detached' })
  const loadsBefore = state.moduleLoads
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await moduleLoaded(state, loadsBefore)
  const readsBefore = state.reads.length
  await navigate(page, 'PI Review')
  await sections(page).waitFor()
  assert.equal(await completionDialog(page).count(), 0)
  assert.equal(state.reads.length, readsBefore, 'nothing read for the pop-up after it was shown today')
  // A fresh day (the kept day cleared): shown again; Open PI Review opens PI Review on PI 2026.4 with the Summary tab.
  await page.evaluate((key) => localStorage.removeItem(key), shownKey)
  await page.reload()
  await completionDialog(page).waitFor()
  await completionDialog(page).getByRole('button', { name: 'Open PI Review' }).click()
  await completionDialog(page).waitFor({ state: 'detached' })
  await until(async () => await text(page.locator('header.topbar h1')) === 'PI Review', 'PI Review opened')
  await until(async () => await sections(page).getByRole('tab', { name: 'Summary' }).getAttribute('aria-selected') === 'true', 'the Summary tab')
  await until(async () => await page.getByLabel('PI', { exact: true }).first().inputValue() === 'Project\\PI 2026.4', 'PI 2026.4 chosen')
  // The same figures in the Summary's tiles.
  await until(async () => (await tiles(page))[1]?.startsWith('Features reviewed 3 of 6'), 'the Summary tiles')
  assert.match((await tiles(page))[0], /^Review completion \(%\) 50 /)
  // Nothing written anywhere but the day: no Git file, no Azure DevOps write.
  assert.deepEqual(state.writes, [])
  assert.deepEqual(gh.writes, [], 'no Git write')
  assert.deepEqual(errors, [])
  await context.close()
  // A Team Member (Alex) on the same day: his own reminder, no completion pop-up, nobody else's Discussions read.
  {
    const { page, context, errors, state } = await open({ email: 'alex.morgan@example.com' })
    await reminderDialog(page).waitFor()
    await moduleLoaded(state)
    assert.equal(await completionDialog(page).count(), 0)
    assert.ok(state.reads.every((id) => [301, 302, 303].includes(id)), `only his own Features read: ${state.reads}`)
    assert.deepEqual(errors, [])
    await context.close()
  }
  // The meeting day itself: no pop-up, nothing read.
  {
    const { page, context, errors, state } = await open({ when: meetingDay })
    await page.locator('.sidebar nav').waitFor()
    await moduleLoaded(state)
    await navigate(page, 'PI Review')
    await sections(page).waitFor()
    assert.equal(await completionDialog(page).count(), 0)
    assert.deepEqual(state.reads, [])
    assert.deepEqual(errors, [])
    await context.close()
  }
})

test('TC-PIR-326: a Scrum Master also due their own reminder sees one start pop-up at a time — the other follows after Close', async () => {
  // Sam has a Feature of his own to review: the reminder is due as well.
  const { page, context, errors } = await open({ world: [...base, raw(307, 'Feature', 'Sprint metrics', 'Project\\PI 2026.4', 100, sam)] })
  const both = page.getByRole('dialog')
  const first = page.getByRole('dialog').filter({ has: page.locator('.modal-actions') })
  await first.waitFor()
  const firstIsCompletion = await completionDialog(page).count() === 1
  assert.equal(await both.count(), 1, 'one pop-up at a time')
  if (firstIsCompletion) {
    assert.match(await text(completionDialog(page)), /Review completion for PI 2026\.4: 43%/)
    assert.match(await text(completionDialog(page)), /Sam Rivera — 1 Feature/)
  }
  await first.locator('.modal-actions').getByRole('button', { name: firstIsCompletion ? 'Close' : 'Later' }).click()
  const second = firstIsCompletion ? reminderDialog(page) : completionDialog(page)
  await second.waitFor()
  assert.equal(await both.count(), 1, 'still one pop-up at a time')
  if (!firstIsCompletion) assert.match(await text(second), /Review completion for PI 2026\.4: 43%/)
  else assert.match(await text(second), /1 Feature to review for PI 2026\.4/)
  await second.locator('.modal-actions').getByRole('button', { name: firstIsCompletion ? 'Later' : 'Close' }).click()
  await second.waitFor({ state: 'detached' })
  assert.equal(await both.count(), 0)
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-PIR-325: with every Feature reviewed the pop-up shows once, at 100%, with "Every Feature of PI 2026.4 has its review." instead of the list — and not again on the next window day', async () => {
  // Every Feature reviewed in Azure DevOps; none in the check record (so each is read). Friday 11 Dec, a window day.
  const friday = at('2026-12-11')
  const { page, context, errors, state } = await open({ when: friday, comments: { ...reviewed, 302: [review(32, alex)], 303: [review(33, alex)], 304: [review(34, jordan)] }, checkedIds: [] })
  const dialog = completionDialog(page)
  await dialog.waitFor()
  assert.equal(await text(dialog.locator('h2')), 'Review completion for PI 2026.4: 100%')
  assert.match(await text(dialog), /6 of 6 Features reviewed \(100%\)\./)
  assert.match(await text(dialog), /Every Feature of PI 2026\.4 has its review\./)
  assert.doesNotMatch(await text(dialog), /Not reviewed yet/)
  assert.equal(await dialog.locator('.pir-completion-list').count(), 0)
  await shot(page, 'pi-review-completion-popup-100')
  // PIR-230: the done mark kept beside the day — work email and PI only.
  const stored = (key) => page.evaluate((name) => JSON.parse(localStorage.getItem(name) ?? 'null'), key)
  await until(async () => (await stored(doneKey))?.['sam.rivera@example.com|PI 2026.4'] === '2026-12-11', 'the done mark kept')
  assert.deepEqual(await stored(doneKey), { 'sam.rivera@example.com|PI 2026.4': '2026-12-11' })
  // ×, as Close, closes it.
  await dialog.locator('.modal-heading').getByRole('button', { name: 'Close' }).click()
  await dialog.waitFor({ state: 'detached' })
  // The next window day (Monday 14 Dec, the pinned clock moved on): the store and the Discussions are read again (to see a
  // drop below 100%), every Feature is still reviewed, and the pop-up does not come back.
  await context.clock.setFixedTime(monday)
  const loadsBefore = state.moduleLoads, readsBefore = state.reads.length
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await moduleLoaded(state, loadsBefore)
  await until(async () => [301, 302, 303, 304, 305, 306].every((id) => state.reads.slice(readsBefore).includes(id)), 'every Discussion of PI 2026.4 read again on Monday')
  await navigate(page, 'PI Review')
  await sections(page).waitFor()
  assert.equal(await completionDialog(page).count(), 0, 'not shown again at 100%')
  assert.deepEqual(await stored(shownKey), { 'sam.rivera@example.com|PI 2026.4': '2026-12-11' }, 'Monday not used up as a shown day')
  assert.deepEqual(await stored(doneKey), { 'sam.rivera@example.com|PI 2026.4': '2026-12-11' }, 'the done mark kept')
  assert.deepEqual(errors, [])
  await context.close()
})
