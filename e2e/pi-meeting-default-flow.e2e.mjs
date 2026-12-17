import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { navigate, openPage, startApp, clickMeeting } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'
import { buildReviewComment } from '../src/piReviewPost.ts'
import { builtInFormSetup, parsePiFormSetup, serializePiFormSetup } from '../src/piReviewSetup.ts'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'

// PIR-281…PIR-291 (TC-PIR-404, UAT; TC-PIR-397): the default flow of the PI Review Meeting against a mocked GitHub
// (access.json, pi-review-form.json) and a fake dev.azure.com dated around today. Rita Gomez is the Scrum Master.
// Platform Services holds Audits #110 (Ken Ito's Gauge list), Quality Tools holds Tools #100 (Rita Gomez's two Features
// and Ken Ito's Supplier audit pack). Synthetic data only; every step waits for what it needs (the dialog, the slide
// counter, the file in Git), never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const dayFromToday = (offset) => { const now = new Date(); return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset)).toISOString().slice(0, 10) }
const start = dayFromToday(-65)
const rita = { displayName: 'Rita Gomez', uniqueName: 'rita.gomez@example.com' }, ken = { displayName: 'Ken Ito', uniqueName: 'ken.ito@example.com' }, lee = { displayName: 'Lee Park', uniqueName: 'lee.park@example.com' }
const raw = (id, type, title, iterationPath, parent, assignee = rita) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Project', 'System.WorkItemType': type, 'System.Title': title, 'System.State': 'Active', 'System.AreaPath': 'Project\\Quality', 'System.IterationPath': iterationPath, ...(parent ? { 'System.Parent': parent } : {}), 'System.AssignedTo': assignee } })
const world = [
  raw(100, 'Epic', 'Tools', 'Project'), raw(110, 'Epic', 'Audits', 'Project'), raw(120, 'Epic', 'Plans', 'Project'),
  raw(201, 'Feature', 'Lab rig upgrade', 'Project\\PI 2026.4', 100), raw(202, 'Feature', 'Supplier audit pack', 'Project\\PI 2026.4', 100, ken),
  raw(203, 'Feature', 'Fixture library refresh', 'Project\\PI 2026.4', 100), raw(204, 'Feature', 'Gauge list', 'Project\\PI 2026.4', 110, ken),
  // PIR-297 (TC-PIR-407): Plans #120 is tagged to no team (General / Misc not included by default): Lee Park's Feature is
  // left out of the deck, but its Learnings and Struggles are on Topics for discussion.
  raw(205, 'Feature', 'Plan archive', 'Project\\PI 2026.4', 120, lee),
]
const span = (from, to) => ({ startDate: `${from}T00:00:00Z`, finishDate: `${to}T00:00:00Z` })
const node = (path, children = [], attributes) => ({ name: path.split('\\').at(-1) || 'Project', path: `\\Project\\Iteration${path ? `\\${path}` : ''}`, ...(attributes ? { attributes } : {}), children })
const tree = () => node('', [
  node('PI 2026.3', [], span(dayFromToday(-160), dayFromToday(-66))),
  node('PI 2026.4', [node('PI 2026.4\\Sprint 1', [], span(start, dayFromToday(-30))), node('PI 2026.4\\Sprint 2', [], span(dayFromToday(-29), dayFromToday(25)))]),
  node('PI 2027.1', [], span(dayFromToday(26), dayFromToday(115))),
])
const review = (id, offset, form, author = rita) => ({ id, text: buildReviewComment({ struggles: 'None', move: 'No', moveReason: '', movePi: 'PI 2027.1', remarks: '', reviewedPi: 'PI 2026.4', ...form }), createdBy: author, createdDate: `${dayFromToday(offset)}T10:00:00Z` })
const comments = {
  201: [review(12, -5, { learnings: 'Calibrate first', mode: 'Discuss during Meeting' })],
  202: [review(21, -4, { learnings: 'Book the auditor early', mode: '' }, ken)],
  203: [review(31, -3, { learnings: 'Refresh the library monthly', mode: '' })],
  204: [review(41, -2, { learnings: 'List the gauges first', mode: '' }, ken)],
  205: [review(51, -2, { learnings: 'Archive plans weekly', struggles: 'Old plans unreadable', mode: 'Discuss during Meeting' }, lee)],
}
function fakeAzure() {
  return (route) => {
    const request = route.request(), url = new URL(request.url()), path = decodeURIComponent(url.pathname)
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Project\\Quality', includeChildren: true }] })
    if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: world.filter((item) => item.fields['System.WorkItemType'] === 'Epic').map((item) => ({ target: { id: item.id } })) })
    if (path.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: world.filter((item) => ids.includes(item.id)) }) }
    if (path.endsWith('/_apis/wit/wiql')) {
      const query = JSON.parse(request.postData() ?? '{}').query ?? ''
      const parents = (/\[System\.Parent\] IN \(([\d,]+)\)/.exec(query)?.[1] ?? '').split(',').map(Number), after = Number(/\[System\.Id\] > (\d+)/.exec(query)?.[1] ?? 0)
      return json({ workItems: world.filter((item) => parents.includes(item.fields['System.Parent']) && item.id > after).map((item) => ({ id: item.id })) })
    }
    if (path.endsWith('/_apis/work/teamsettings/iterations')) return json({ value: [] })
    if (path.endsWith('/_apis/wit/classificationnodes/iterations')) return json(tree())
    if (/\/teams\/[^/]+\/members/.test(path)) return json({ value: [] })
    const found = /\/_apis\/wit\/workItems\/(\d+)\/comments$/.exec(path)
    if (found) { const list = comments[Number(found[1])] ?? []; return json({ comments: list, count: list.length }) }
    return json({ value: [] })
  }
}
const policy = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.members = { 'rita.gomez@example.com': ['Scrum Master'] }; return serializeAccess(value) }
async function open(gh) {
  const profile = { id: 'tw-pig', url: 'https://dev.azure.com/example/Project/_backlogs/backlog/Team%20A/Features', reason: 'Time Writing', token: 'x'.repeat(52), role: 'time-tracking', creatorEmail: 'rita.gomez@example.com' }
  const { page, context, errors } = await openPage(app, { width: 1440, height: 900, init: ({ connection, mail }) => {
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify([connection]))
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', mail)
  }, initArg: { connection: profile, mail: 'rita.gomez@example.com' } })
  await page.emulateMedia({ colorScheme: 'light' })
  await context.route('https://api.github.com/**', gh.route)
  await context.route('https://dev.azure.com/**', fakeAzure())
  const guide = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(guide, () => guide.getByRole('button', { name: 'Close', exact: true }).last().click())
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  return { page, context, errors }
}
const until = async (check, what) => { for (const end = Date.now() + 60000; Date.now() < end;) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)) } assert.fail(`timed out waiting for ${what}`) }
// Every slide on screen — its title (from its label) and its text — stepping with Next and waiting for the counter and the
// slide each time.
async function slidesShown(dialog) {
  const counter = dialog.locator('.pir-deck-counter')
  await counter.filter({ hasText: /^1 \/ \d+$/ }).waitFor()
  const total = Number((await counter.innerText()).split(' / ')[1]), slides = []
  for (let at = 1; at <= total; at += 1) {
    await counter.filter({ hasText: `${at} / ${total}` }).waitFor()
    const slide = dialog.locator(`.pir-deck-slide[aria-label^="${at} of ${total}: "]`)
    await slide.locator('section.slide').waitFor()
    slides.push({ title: (await slide.getAttribute('aria-label')).replace(/^\d+ of \d+: /, ''), text: await slide.evaluate((host) => host.shadowRoot.querySelector('section.slide').innerText.replace(/\s+/g, ' ').trim()) })
    if (at < total) await dialog.getByRole('button', { name: 'Next', exact: true }).click()
  }
  return slides
}
const openMeeting = async (page) => {
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/204"]').waitFor()
  await clickMeeting(page.getByRole('button', { name: 'Open PI Meeting', exact: true }))
  const dialog = page.getByRole('dialog', { name: /^PI Review Meeting — PI 2026\.4 · / })
  await dialog.locator('.pir-deck-slide').waitFor()
  return dialog
}

const teams = [{ name: 'Platform Services', short: 'PLS', epics: [110] }, { name: 'Quality Tools', short: 'QTL', epics: [100] }]
const titles = (slides) => slides.map((slide) => slide.title)
const closeDeck = async (dialog) => { await dialog.getByRole('button', { name: 'Close', exact: true }).first().click(); await dialog.waitFor({ state: 'detached' }) }

test('TC-PIR-404: the default flow — a setup never saved gets Title, Closure, Topics, Tools, Risks and the Action list; with teams each team’s divider with one count In the PI, then Closure per team; a Per-Epic slide set up in Edit meeting presentation… is in the deck', async () => {
  // 1. Never saved (no meeting settings in pi-review-form.json): the new default deck, no Summary and no executive slides.
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start }) } })
  const { page, context, errors } = await open(gh)
  let dialog = await openMeeting(page)
  let slides = await slidesShown(dialog)
  const order = (list, ...names) => names.map((name) => list.findIndex((title) => title === name || title.startsWith(`${name} (`)))
  let places = order(titles(slides), 'Closure', 'Tools', 'Risks', 'Action list')
  assert.ok(places.every((at) => at > 0) && places.every((at, index) => index === 0 || at > places[index - 1]), titles(slides).join(' | '))
  assert.equal(places[0], 1, 'Closure right after the Title (no teams: no Agenda, no dividers)')
  assert.match(slides[1].text, /^CLOSURE Closure .*All Features/)
  for (const hidden of ['Summary', 'Executive summary', 'Features per team', 'Learnings', 'Struggles', 'Focus areas for the next PI']) assert.ok(!titles(slides).includes(hidden), `${hidden} is hidden by default`)
  await closeDeck(dialog)

  // 2. The teams, as a team that adopts the default flow saves them (the default order and hidden kinds).
  gh.put('pi-review-form.json', serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start, meeting: { ...defaultMeetingSettings(), teams } }))
  await page.reload()
  await page.locator('.sidebar nav').waitFor()

  // 3. Edit meeting presentation…: a Per-Epic slide for Audits, saved to Git.
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/204"]').waitFor()
  await navigate(page, 'PI Review setup')
  const tab = page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Meeting presentation' })
  if (await tab.count()) await tab.click()
  const panel = page.locator('article.pir-meeting-setup')
  await panel.getByText('Platform Services: no stream (no Releases slide)', { exact: false }).waitFor()
  await panel.getByRole('button', { name: 'Edit meeting presentation…' }).click()
  const editor = page.getByRole('dialog', { name: 'Edit the meeting presentation' })
  await editor.getByRole('table', { name: 'Per-Epic slides' }).getByText('No Per-Epic slides: the deck has none.').waitFor()
  await editor.getByRole('button', { name: '＋ Add Per-Epic slide…', exact: true }).click()
  const one = page.getByRole('dialog', { name: 'Add a Per-Epic slide' })
  await one.getByRole('button', { name: 'Add Per-Epic slide', exact: true }).click()
  await one.getByText('Per-Epic slides: choose an Epic.').waitFor()
  await one.getByRole('combobox', { name: 'Epic' }).click()
  await page.getByRole('option', { name: '#110 Audits' }).click()
  await one.getByRole('textbox', { name: 'Slide title' }).fill('Audit readiness')
  await one.getByRole('button', { name: 'Add Per-Epic slide', exact: true }).click()
  await one.waitFor({ state: 'detached' })
  await editor.getByRole('table', { name: 'Per-Epic slides' }).getByRole('cell', { name: 'Audit readiness', exact: true }).waitFor()
  await editor.getByRole('button', { name: 'Save to Git' }).click()
  await editor.waitFor({ state: 'hidden' })
  await until(() => /"epicPages"/.test(gh.read('pi-review-form.json') ?? ''), 'the Per-Epic slide in Git')
  assert.deepEqual(parsePiFormSetup(gh.read('pi-review-form.json')).meeting.epicPages, [{ epic: 110, title: 'Audit readiness' }])

  // 4. The deck: Title, Agenda, a divider per team (one count), Closure per team, …, the Per-Epic slide, the Action list last.
  dialog = await openMeeting(page)
  slides = await slidesShown(dialog)
  assert.deepEqual(titles(slides).slice(1, 5), ['Agenda', 'Platform Services', 'Quality Tools', 'Closure'], titles(slides).join(' | '))
  assert.match(slides[2].text, /^TEAM · 1 OF 2 Platform Services PLS In the PI 1 .*Epics #110 Audits/)
  assert.match(slides[3].text, /^TEAM · 2 OF 2 Quality Tools QTL In the PI 3 .*Epics #100 Tools/)
  assert.doesNotMatch(slides[2].text, /People:|Created during the PI/)
  assert.match(slides[4].text, /^CLOSURE Closure Team Closed in the PI Carried forward Still open Platform Services \(PLS\) 0 0 1 Quality Tools \(QTL\) 0 0 3 All teams 0 0 4/, "Still open: every Feature of the fixture is open and not moved (PIR-295)")
  places = order(titles(slides), 'Closure', 'Tools', 'Risks', 'Audit readiness', 'Action list')
  assert.ok(places.every((at, index) => at > 0 && (index === 0 || at > places[index - 1])), titles(slides).join(' | '))
  const epic = slides[places[3]]
  assert.match(epic.text, /^EPIC · AUDITS \(#110\) Audit readiness Feature Created State Assigned To Moved to #\d+ .* (Active|Closed|Done) .*Ken Ito/, "the Created column, oldest first (PIR-291)")
  assert.ok(!titles(slides).includes('Summary'))
  // PIR-297 (TC-PIR-407): Topics for discussion — the Learnings and Struggles of the default deck — takes Lee Park's Feature
  // under Plans (tagged to no team); no other slide names him or it (PIR-276).
  const leeTopics = slides.find((slide) => slide.title.startsWith('Lee Park') && slide.text.startsWith('TOPICS FOR DISCUSSION'))
  assert.ok(leeTopics, titles(slides).join(' | '))
  assert.match(leeTopics.text, /Archive plans weekly #205 Plan archive/)
  assert.match(leeTopics.text, /Old plans unreadable #205 Plan archive/)
  assert.equal(slides.some((slide) => !slide.text.startsWith('TOPICS FOR DISCUSSION') && /Lee Park|Plan archive|#205/.test(slide.text)), false, 'no other slide names Lee Park or his Feature')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-PIR-397: in Conduct the Scrum Master adds an action from a team divider with ＋ Add action… — it is on the one Action list at once and written by Save actions to Git; Review has no such button', async () => {
  const path = 'pi-review-testing/PI-2026.4.json'
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start, meeting: { ...defaultMeetingSettings(), teams } }) } })
  const { page, context, errors } = await open(gh)
  const dialog = await openMeeting(page)
  // Review: look only.
  assert.equal(await dialog.getByRole('button', { name: '＋ Add action…' }).count(), 0)
  await dialog.getByRole('radio', { name: 'Conduct', exact: true }).click()
  const arrange = dialog.locator('section[aria-label="Arrange slides"]')
  await arrange.waitFor()
  // The team's block is a section of its own in Arrange slides; its divider is on screen.
  await arrange.getByRole('button', { name: 'Team · Quality Tools', exact: true }).click()
  await dialog.locator('.pir-deck-slide[aria-label$=": Quality Tools"]').waitFor()
  const addButton = dialog.getByRole('button', { name: '＋ Add action…', exact: true })
  await until(() => addButton.isEnabled(), '＋ Add action… enabled under the team divider')
  await addButton.click()
  const add = page.getByRole('dialog', { name: 'Add action' })
  await add.getByRole('textbox', { name: 'Action' }).fill('Plan the fixture refresh')
  await add.getByLabel('Due date', { exact: true }).fill('2027-02-01')
  await add.getByRole('button', { name: 'Add', exact: true }).click()
  await add.waitFor({ state: 'detached' })
  await dialog.getByText('1 on the Action list.', { exact: true }).waitFor()
  // The one Action list slide shows it at once.
  await arrange.getByRole('button', { name: 'Action list', exact: true }).click()
  const list = dialog.locator('.pir-deck-slide[aria-label$=": Action list"]')
  await list.locator('section.slide').waitFor()
  await until(async () => (await list.evaluate((host) => host.shadowRoot.querySelector('section.slide').innerText)).includes('Plan the fixture refresh'), 'the action on the Action list slide')
  assert.equal(await dialog.getByRole('button', { name: '＋ Add action…', exact: true }).count(), 1, 'the Action list slide has its own button only')
  // Written only by Save actions to Git, to the actions file of the PI.
  assert.equal(gh.files()[path], undefined, 'nothing written before the save')
  const footer = dialog.locator('.modal-actions')
  const writesBefore = gh.writes.length
  await footer.getByRole('button', { name: 'Save actions to Git', exact: true }).click()
  await until(() => Boolean(gh.files()[path]), `${path} written`)
  const file = JSON.parse(gh.files()[path])
  assert.deepEqual(file.items.map(({ id: _id, ...item }) => item), [{ action: 'Plan the fixture refresh', owner: 'Rita Gomez', due: '2027-02-01' }])
  assert.deepEqual(gh.writes.slice(writesBefore).map((write) => write.paths), [[path]])
  assert.ok(!/@|test-token|x{52}/.test(gh.files()[path]), 'no e-mail address, no token')
  assert.deepEqual(errors, [])
  await context.close()
})
