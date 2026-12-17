import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { navigate, openPage, startApp, text, clickMeeting, classicMeeting } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'
import { buildReviewComment } from '../src/piReviewPost.ts'
import { builtInFormSetup, parsePiFormSetup, serializePiFormSetup } from '../src/piReviewSetup.ts'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'

// PIR-194, PIR-195 (TC-PIR-269 UAT): the Scrum Master edits the values of "Advise to discuss the Feature during the Review
// meeting" — each with what it shows in the PI Review Meeting — and the meeting follows them: a Feature slide with only
// the Learnings, one with only the Struggles, and a Feature reviewed offline without a slide, listed on its person's
// divider. A mocked GitHub (access.json, pi-review-form.json) and a fake dev.azure.com dated around today. Synthetic data
// only; every step waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const dayFromToday = (offset) => { const now = new Date(); return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset)).toISOString().slice(0, 10) }
const start = dayFromToday(-65)
const rita = { displayName: 'Rita Gomez', uniqueName: 'rita.gomez@example.com' }, ken = { displayName: 'Ken Ito', uniqueName: 'ken.ito@example.com' }
const raw = (id, type, title, iterationPath, parent, assignee = rita) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Project', 'System.WorkItemType': type, 'System.Title': title, 'System.State': 'Active', 'System.AreaPath': 'Project\\Quality', 'System.IterationPath': iterationPath, ...(parent ? { 'System.Parent': parent } : {}), 'System.AssignedTo': assignee } })
const world = () => [raw(100, 'Epic', 'DP releases', 'Project'), raw(201, 'Feature', 'Lab rig upgrade', 'Project\\PI 2026.4', 100), raw(202, 'Feature', 'Supplier audit pack', 'Project\\PI 2026.4', 100, ken), raw(203, 'Feature', 'Fixture library refresh', 'Project\\PI 2026.4', 100)]
const span = (from, to) => ({ startDate: `${from}T00:00:00Z`, finishDate: `${to}T00:00:00Z` })
const node = (path, children = [], attributes) => ({ name: path.split('\\').at(-1) || 'Project', path: `\\Project\\Iteration${path ? `\\${path}` : ''}`, ...(attributes ? { attributes } : {}), children })
const tree = () => node('', [
  node('PI 2026.3', [], span(dayFromToday(-160), dayFromToday(-66))),
  node('PI 2026.4', [node('PI 2026.4\\Sprint 1', [], span(start, dayFromToday(-30))), node('PI 2026.4\\Sprint 2', [], span(dayFromToday(-29), dayFromToday(25)))]),
  node('PI 2027.1', [], span(dayFromToday(26), dayFromToday(115))),
])
const review = (id, mode, author = rita) => ({ id, text: buildReviewComment({ learnings: 'Calibrate the rig first', struggles: 'Vendor was late', move: 'No', moveReason: '', movePi: 'PI 2027.1', mode, remarks: '', reviewedPi: 'PI 2026.4' }), createdBy: author, createdDate: `${dayFromToday(-4)}T10:00:00Z` })
// 201: the renamed Learnings value; 202: Review Offline; 203: Discuss Struggles in Review Meeting.
const comments = () => ({ 201: [review(11, 'Learnings in the meeting')], 202: [review(21, 'Review Offline', ken)], 203: [review(31, 'Discuss Struggles in Review Meeting')] })
function fakeAzure(state) {
  return (route) => {
    const request = route.request(), url = new URL(request.url()), path = decodeURIComponent(url.pathname)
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
    if (path.endsWith('/_apis/wit/classificationnodes/iterations')) return json(tree())
    if (/\/teams\/[^/]+\/members/.test(path)) return json({ value: [] })
    const found = /\/_apis\/wit\/workItems\/(\d+)\/comments$/.exec(path)
    if (found) { const list = state.comments[Number(found[1])] ?? []; return json({ comments: list, count: list.length }) }
    return json({ value: [] })
  }
}
const policy = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.members = { 'rita.gomez@example.com': ['Scrum Master'] }; return serializeAccess(value) }
async function open(gh) {
  const state = { world: world(), comments: comments() }
  const profile = { id: 'tw-adv', url: 'https://dev.azure.com/example/Project/_backlogs/backlog/Team%20A/Features', reason: 'Time Writing', token: 'x'.repeat(52), role: 'time-tracking', creatorEmail: rita.uniqueName }
  const { page, context, errors } = await openPage(app, { width: 1440, height: 900, init: ({ connection, mail }) => {
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify([connection]))
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', mail)
  }, initArg: { connection: profile, mail: rita.uniqueName } })
  await page.emulateMedia({ colorScheme: 'light' })
  await context.route('https://api.github.com/**', gh.route)
  await context.route('https://dev.azure.com/**', fakeAzure(state))
  const guide = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(guide, () => guide.getByRole('button', { name: 'Close', exact: true }).last().click())
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  return { page, context, errors }
}
const until = async (check, what) => { for (const end = Date.now() + 60000; Date.now() < end;) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)) } assert.fail(`timed out waiting for ${what}`) }
// The slides of the HTML file: kind, title and body of each.
const slidesOf = (html) => [...html.matchAll(/<section class="slide slide-([\w-]+)[^"]*"[^>]*aria-label="\d+ of \d+: ([^"]*)">([\s\S]*?)<\/section>/g)].map((found) => ({ kind: found[1], title: found[2], body: found[3] }))

test('TC-PIR-269: the Scrum Master edits the Review meeting advice values with what each shows, and the PI meeting follows — only the Learnings, only the Struggles, no slide for Review Offline', async () => {
  // PIR-203: Sections per person (the Feature slides the advice decides on) is hidden by default; the team's saved Meeting
  // presentation shows it (a saved setup keeps its own hidden kinds, PIR-200) — and keeps it through the save of the form.
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start, meeting: classicMeeting({ hiddenSlides: ['group-flow', 'closure'] }) }) } })
  const { page, context, errors } = await open(gh)
  // Admin → Feature & PI setup → PI Review form: the four values, each with what it shows in the meeting.
  await navigate(page, 'PI Review setup')
  const tab = page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Review form' })
  if (await tab.count()) await tab.click()
  const panel = page.locator('article.pir-setup')
  const advice = panel.locator('tbody tr', { hasText: 'Advise to discuss the Feature during the Review meeting?' })
  await advice.waitFor()
  assert.equal(await text(advice.locator('td').nth(3)), 'Review Offline (No Feature slide (listed as reviewed offline)) · Discuss Learnings in Review Meeting (Learnings only) · Discuss Struggles in Review Meeting (Struggles only) · Discuss during Meeting (Learnings and Struggles)')
  await panel.getByRole('button', { name: 'Edit form…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit the PI Review form' })
  const shows = dialog.getByRole('group', { name: 'What each value shows in the PI Review Meeting' })
  await shows.waitFor()
  assert.deepEqual(await shows.getByRole('combobox').evaluateAll((selects) => selects.map((select) => select.value)), ['none', 'learnings', 'struggles', 'both'])
  // Rename a value: it keeps its meaning. Add one without a meaning in its words: it must be chosen before saving.
  const optionBox = dialog.getByRole('textbox', { name: 'Advise to discuss the Feature during the Review meeting? option 2' })
  await optionBox.fill('Learnings in the meeting')
  await shows.getByRole('combobox', { name: '“Learnings in the meeting” shows in the meeting' }).waitFor()
  assert.equal(await shows.getByRole('combobox', { name: '“Learnings in the meeting” shows in the meeting' }).inputValue(), 'learnings')
  await dialog.locator('li.od-column').nth(3).getByRole('button', { name: '＋ Add option' }).click()
  await dialog.getByRole('textbox', { name: 'Advise to discuss the Feature during the Review meeting? option 5' }).fill('Later')
  const later = shows.getByRole('combobox', { name: '“Later” shows in the meeting' })
  await later.waitFor()
  assert.equal(await later.inputValue(), '', 'nothing chosen for the person (UI-STANDARDS §12)')
  await dialog.getByRole('button', { name: 'Save to Git' }).click()
  assert.match(await text(dialog.locator('.notice.error')), /choose what “Later” shows in the PI Review Meeting/)
  await later.selectOption('both')
  await dialog.getByRole('button', { name: 'Save to Git' }).click()
  await dialog.waitFor({ state: 'detached' })
  await until(() => parsePiFormSetup(gh.read('pi-review-form.json')).fields.find((field) => field.id === 'review').options.includes('Later'), 'the setup in Git')
  assert.deepEqual(parsePiFormSetup(gh.read('pi-review-form.json')).meeting.hiddenSlides, ['group-flow', 'closure'], 'the saved Meeting presentation is kept')
  assert.deepEqual(parsePiFormSetup(gh.read('pi-review-form.json')).fields.find((field) => field.id === 'review').shows, { 'Review Offline': 'none', 'Learnings in the meeting': 'learnings', 'Discuss Struggles in Review Meeting': 'struggles', 'Discuss during Meeting': 'both', Later: 'both' })
  await advice.filter({ hasText: 'Learnings in the meeting (Learnings only)' }).waitFor()

  // PI Review → Conduct PI Meeting: the file follows each Feature's advice.
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/203"]').waitFor()
  const [download] = await Promise.all([page.waitForEvent('download'), clickMeeting(page.getByRole('button', { name: 'Conduct PI Meeting', exact: true }))])
  const slides = slidesOf(readFileSync(await download.path(), 'utf8'))
  const titles = slides.map((slide) => slide.title)
  assert.ok(titles.includes('#201 Lab rig upgrade') && titles.includes('#203 Fixture library refresh'))
  assert.ok(!titles.includes('#202 Supplier audit pack'), 'Review Offline: no Feature slide')
  const ken = slides.find((slide) => slide.kind === 'team' && slide.title === 'Ken Ito')
  assert.match(ken.body, /Reviewed offline \(no Feature slide\): #202 Supplier audit pack/)
  const rig = slides.find((slide) => slide.title === '#201 Lab rig upgrade').body, fixtures = slides.find((slide) => slide.title === '#203 Fixture library refresh').body
  assert.match(rig, /<h3>Learnings<\/h3><p[^>]*>Calibrate the rig first/)
  assert.doesNotMatch(rig, /Vendor was late/, 'only the Learnings')
  assert.match(fixtures, /<h3>Struggles<\/h3><p[^>]*>Vendor was late/)
  assert.doesNotMatch(fixtures, /Calibrate the rig first/, 'only the Struggles')
  // The Summary counts both shown Features as discussed and the offline one as Review Offline.
  const summary = slides.find((slide) => slide.kind === 'summary').body
  assert.match(summary, /Discuss during Meeting[\s\S]*?>2<[\s\S]*?Review Offline[\s\S]*?>1</)
  assert.deepEqual(errors, [])
  await context.close()
})
