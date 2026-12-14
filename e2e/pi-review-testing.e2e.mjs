import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { cachedRoles, loadSample, openPage, startApp, text, clickMeeting } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { syntheticDeckTemplate } from './deckTemplate.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'
import { buildReviewComment } from '../src/piReviewPost.ts'
import { builtInFormSetup, serializePiFormSetup } from '../src/piReviewSetup.ts'
import { unzip } from '../src/xlsx.ts'

// PI Review Testing (preview; PRT-01…PRT-21, UC-53; TC-PRT-01 UAT) against a mocked GitHub (access.json, pi-review-form.json
// with the start date, the team's PowerPoint template in Storage; no pi-review-testing file yet) and a fake dev.azure.com
// dated around today (the Features 201…203 of PI 2026.4 and their Discussions). Rita Gomez is the Scrum Master; Ken Ito a
// Team Member. Rita opens the real PI Review Meeting on PI Review and then PI Review Testing's: the same slides, with the
// question → action slides added; she writes an Action, moves a slide, writes a focus area and an action, downloads the
// HTML and the .pptx (nothing written to Git) and saves (pi-review-testing/PI-2026.4.json only, nothing in the real
// meeting's folder). Synthetic data only; every step waits for what it needs (the dialog, the counter, the slide, the
// file in Git, the download), never for a time. PI_TESTING_SHOTS=<folder>: screenshots at device scale 2.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })
const shots = process.env.PI_TESTING_SHOTS
const shot = async (target, name) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await target.evaluate((modal) => { const stage = modal.querySelector('.pir-deck-stage'); if (stage) stage.scrollTop = 0 }); await target.screenshot({ path: `${shots}/pi-testing-full-${name}.png` }) }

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
const review = (id, offset, form, author = rita) => ({ id, text: buildReviewComment({ struggles: 'None', move: 'No', moveReason: '', movePi: 'PI 2027.1', remarks: '', reviewedPi: 'PI 2026.4', ...form }), createdBy: author, createdDate: `${dayFromToday(offset)}T10:00:00Z` })
const comments = () => ({
  201: [review(12, -5, { learnings: 'Calibrate first', struggles: 'Vendor was late', mode: 'Discuss during Meeting' })],
  202: [review(21, -4, { learnings: 'Book the auditor early', mode: '' }, ken)],
  203: [review(31, -3, { learnings: 'Refresh the library monthly', mode: '' })],
})
function fakeAzure(state) {
  return (route) => {
    const request = route.request(), url = new URL(request.url()), path = decodeURIComponent(url.pathname)
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (request.method() !== 'GET' && !path.endsWith('/_apis/wit/workitemsbatch') && !path.endsWith('/_apis/wit/wiql')) state.writes.push(`${request.method()} ${path}`)
    if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Project\\Quality', includeChildren: true }] })
    if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: state.world.filter((item) => item.fields['System.WorkItemType'] === 'Epic').map((item) => ({ target: { id: item.id } })) })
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
// The team's template in Storage (bytes, read raw); every other request goes on to the shared fake.
function templateStore(bytes) {
  return (route) => {
    const request = route.request(), accept = request.headers().accept ?? ''
    if (request.method() !== 'GET') return route.fallback()
    if (/raw/.test(accept)) return route.fulfill({ status: 200, contentType: 'application/octet-stream', body: Buffer.from(bytes) })
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'file', name: 'pi-meeting-template.pptx', path: 'pi-meeting-template.pptx', size: bytes.length, encoding: 'none', content: '', sha: 'a'.repeat(40) }) })
  }
}
const policy = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.members = { 'rita.gomez@example.com': ['Scrum Master'] }; return serializeAccess(value) }
async function open(gh, email, template) {
  const state = { world: world(), comments: comments(), writes: [] }
  const profile = { id: 'tw-prt', url: 'https://dev.azure.com/example/Project/_backlogs/backlog/Team%20A/Features', reason: 'Time Writing', token: 'x'.repeat(52), role: 'time-tracking', creatorEmail: email }
  const { page, context, errors } = await openPage(app, { width: 1440, height: 900, scale: shots ? 2 : undefined, init: ({ connection, mail }) => {
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify([connection]))
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', mail)
  }, initArg: { connection: profile, mail: email } })
  await page.emulateMedia({ colorScheme: 'light' })
  await context.route('https://api.github.com/**', gh.route)
  if (template) await context.route(/^https:\/\/api\.github\.com\/repos\/example\/storage\/contents\/pi-meeting-template\.pptx/, templateStore(template))
  await context.route('https://dev.azure.com/**', fakeAzure(state))
  const guide = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(guide, () => guide.getByRole('button', { name: 'Close', exact: true }).last().click())
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  return { page, context, errors, state }
}
const until = async (check, what) => { for (const end = Date.now() + 60000; Date.now() < end;) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)) } assert.fail(`timed out waiting for ${what}`) }
const menu = (page, label) => page.locator('.sidebar nav button', { hasText: new RegExp(`^\\W*${label}$`) })
async function go(page, label) {
  await menu(page, label).click()
  await page.locator('header.topbar h1', { hasText: label }).waitFor()
  await page.locator('.page-loading').waitFor({ state: 'detached' })
}
// The slide on screen: its label without "n of N: " and its text (drawn in a shadow root).
async function slideNow(dialog) {
  const counter = await dialog.locator('.pir-deck-counter').innerText(), [at, total] = counter.split(' / ').map(Number)
  const slide = dialog.locator(`.pir-deck-slide[aria-label^="${at} of ${total}: "]`)
  await slide.locator('section.slide').waitFor()
  return { at, total, label: (await slide.getAttribute('aria-label')).replace(/^\d+ of \d+: /, ''), text: await slide.evaluate((host) => host.shadowRoot.querySelector('section.slide').innerText.replace(/\s+/g, ' ').trim()) }
}
// Every slide's label, stepping with Next and waiting for the counter and the slide each time.
async function labelsShown(dialog) {
  const counter = dialog.locator('.pir-deck-counter')
  await dialog.locator('.pir-deck-stage').focus()
  await dialog.page().keyboard.press('Home')
  await counter.filter({ hasText: /^1 \/ \d+$/ }).waitFor()
  const total = Number((await counter.innerText()).split(' / ')[1]), labels = []
  for (let at = 1; at <= total; at += 1) {
    await counter.filter({ hasText: `${at} / ${total}` }).waitFor()
    const slide = dialog.locator(`.pir-deck-slide[aria-label^="${at} of ${total}: "]`)
    await slide.waitFor()
    labels.push((await slide.getAttribute('aria-label')).replace(/^\d+ of \d+: /, ''))
    if (at < total) await dialog.getByRole('button', { name: 'Next', exact: true }).click()
  }
  return labels
}
// Step to the slide with this label (from the first slide on).
async function slideTo(dialog, label) {
  await dialog.locator('.pir-deck-stage').focus()
  await dialog.page().keyboard.press('Home')
  const counter = dialog.locator('.pir-deck-counter')
  await counter.filter({ hasText: /^1 \/ \d+$/ }).waitFor()
  const total = Number((await counter.innerText()).split(' / ')[1])
  for (let at = 1; at <= total; at += 1) {
    await counter.filter({ hasText: `${at} / ${total}` }).waitFor()
    const slide = dialog.locator(`.pir-deck-slide[aria-label^="${at} of ${total}: "]`)
    await slide.waitFor()
    if ((await slide.getAttribute('aria-label')).endsWith(`: ${label}`)) return
    if (at < total) await dialog.getByRole('button', { name: 'Next', exact: true }).click()
  }
  assert.fail(`no slide ${label}`)
}
const questions = ['Did we serve the teams, within our capacity?', 'Did we do what we committed to?', 'Is quality getting better or worse?', 'What do we keep, what do we change?', 'Which risks need a decision?', 'Which improvements do we take on?', 'Focus areas for the next PI', 'Action list']
const path = 'pi-review-testing/PI-2026.4.json'
const checkedPath = 'pi-review/discussions/checked.json'
const checkedAt = (at) => JSON.stringify({ schema: 1, kind: 'pi-review-checked', lastCheck: { at, by: 'Rita Gomez' }, features: {} })

test('TC-PRT-01: PI Review Testing (preview) — the Scrum Master opens the full PI Review Meeting with the question → action slides in the team template, writes an Action, moves an action slide, writes a focus area and an action, downloads the HTML and the .pptx (not saved to Git) and saves to pi-review-testing/PI-2026.4.json only; a Team Member does not see the page', async () => {
  // M10-037: the weekly check (PIR-71) ran just now (checked.json's lastCheck), so it does not run alongside and every
  // write to Git below is named.
  const seededCheck = new Date().toISOString()
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start }), [checkedPath]: checkedAt(seededCheck) } })
  const template = syntheticDeckTemplate({ look: true })
  const { page, context, errors, state } = await open(gh, rita.uniqueName, template)
  // PRT-01: under Data Insights, right after PI Review; the Preview pill.
  const names = (await page.locator('.sidebar nav button').allInnerTexts()).map((label) => label.replace(/^\W+/, '').trim())
  assert.equal(names[names.indexOf('PI Review') + 1], 'PI Review Testing')

  // The real PI Review Meeting of PI 2026.4 (PI Review → Open PI Meeting): its slides, for comparison.
  await go(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/203"]').waitFor()
  await clickMeeting(page.getByRole('button', { name: 'Open PI Meeting', exact: true }))
  const real = page.getByRole('dialog', { name: /^PI Review Meeting — PI 2026\.4 · / })
  await real.locator('.pir-deck-slide').waitFor()
  const meetingLabels = await labelsShown(real)
  await real.locator('.modal-actions').getByRole('button', { name: 'Close', exact: true }).click()
  await real.waitFor({ state: 'detached' })
  // DSC-13: the real meeting's own build checked its 3 Features into the PI review store (checked.json had none of them).
  const storeWrite = { branch: 'main', message: 'PI reviews: 3 Features checked against Azure DevOps by Rita Gomez [by Rita Gomez <rita.gomez@example.com>]', paths: ['pi-review/discussions/PI-26.4/ken-ito.json', 'pi-review/discussions/PI-26.4/rita-gomez.json', checkedPath] }
  const writesOf = () => gh.writes.map((write) => ({ branch: write.branch, message: write.message, paths: [...(write.paths ?? [])].sort() }))
  assert.deepEqual(writesOf(), [storeWrite])

  // PRT-15: PI Review Testing → Open PI Meeting builds the same meeting, with the question → action slides added.
  await go(page, 'PI Review Testing')
  assert.match(await text(page.locator('header.topbar h1')), /^PI Review Testing Preview$/)
  // The PI is chosen once the iterations are read (usePiChoice): wait for it rather than read it at once.
  await until(() => page.getByRole('combobox', { name: 'PI' }).inputValue().then((value) => value.endsWith('PI 2026.4')), 'PI 2026.4 chosen')
  const opener = page.locator('.page-actions').getByRole('button', { name: 'Open PI Meeting', exact: true })
  await until(() => opener.isEnabled(), 'Open PI Meeting enabled')
  await clickMeeting(opener)
  const dialog = page.getByRole('dialog', { name: /^PI Review Meeting — PI 2026\.4 · / })
  await dialog.locator('.pir-deck-slide').waitFor()
  assert.equal(await text(dialog.locator('.modal-heading .eyebrow')), 'PI REVIEW TESTING · REVIEW')
  assert.equal(await dialog.getByRole('radio', { name: 'Review', exact: true }).getAttribute('aria-checked'), 'true')
  const labels = await labelsShown(dialog)
  assert.deepEqual(labels.filter((label) => !questions.includes(label)), meetingLabels, 'the meeting’s own slides, in its order')
  for (const question of questions) assert.equal(labels.filter((label) => label === question).length, 1, question)
  // PRT-16: Focus areas and the Action list before the template’s closing slide (the last slide of the meeting).
  assert.deepEqual(labels.slice(-3, -1), ['Focus areas for the next PI', 'Action list'])
  assert.equal(labels.at(-1), meetingLabels.at(-1))

  await slideTo(dialog, 'Summary')
  await shot(dialog, '2-meeting-slide')
  // PRT-16: an Action written under its slide shows on the slide.
  await slideTo(dialog, 'Did we serve the teams, within our capacity?')
  const service = await slideNow(dialog)
  assert.match(service.text, /On the meeting’s slides: .*Action No action written yet\./i)
  await dialog.getByRole('textbox', { name: 'Action of service and capacity' }).fill('Ask for two more testers')
  await until(async () => /Action Ask for two more testers/i.test((await slideNow(dialog)).text), 'the Action on the slide')
  await shot(dialog, '3-action-slide')

  // PRT-17: Conduct — the arrangement list with the action slides as their own sections; the Action list moved above
  // Focus areas (this page's arrangement only).
  await dialog.getByRole('radio', { name: 'Conduct', exact: true }).click()
  const arrange = dialog.locator('section[aria-label="Arrange slides"]')
  await arrange.waitFor()
  assert.equal(await arrange.locator('.pill', { hasText: /^Action$/ }).count(), 8)
  await arrange.getByRole('button', { name: 'Move Action list up', exact: true }).click()
  await until(async () => { const rows = (await arrange.locator('.pir-deck-list > li .pir-deck-name').allInnerTexts()).map((row) => row.trim()); return rows.indexOf('Action list') === rows.indexOf('Focus areas for the next PI') - 1 }, 'the Action list above Focus areas')
  // TC-PRT-16 (KB-292): ↑ with the keyboard moves the second section to the top — its ↑ is then disabled and the focus is
  // on its ↓, not lost to the page; ↓ moves it back and keeps the focus.
  const sectionNames = async () => (await arrange.locator('.pir-deck-list > li > .pir-deck-row .pir-deck-name').allInnerTexts()).map((row) => row.trim())
  const before = await sectionNames()
  const second = before[2]
  const focused = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.tagName ?? '')
  await arrange.getByRole('button', { name: `Move ${second} up`, exact: true }).focus()
  await page.keyboard.press('Enter')
  await until(async () => (await sectionNames())[1] === second, `${second} at the top`)
  await until(async () => (await focused()) === `Move ${second} down`, `the focus on Move ${second} down (now ${await focused()})`)
  await page.keyboard.press('Enter')
  await until(async () => JSON.stringify(await sectionNames()) === JSON.stringify(before), 'the order back as it was')
  await until(async () => (await focused()) === `Move ${second} down`, `the focus kept on Move ${second} down`)
  await dialog.evaluate((modal) => { modal.scrollTop = 0; modal.scrollLeft = 0; modal.querySelector('.pir-deck-arrange').scrollLeft = 0 })
  await shot(dialog, '1-review-arrange')
  // PRT-18: a focus area and an action of the action list.
  await arrange.getByRole('button', { name: 'Focus areas for the next PI', exact: true }).click()
  await dialog.getByRole('textbox', { name: 'Focus area 1' }).fill('Shorter rig bookings')
  await arrange.getByRole('button', { name: 'Action list', exact: true }).click()
  await dialog.getByRole('button', { name: '＋ Add action…' }).click()
  const add = page.getByRole('dialog', { name: 'Add action' })
  await add.getByRole('textbox', { name: 'Action' }).fill('Book the rig for PI 2027.1')
  await add.getByLabel('Due date', { exact: true }).fill('2027-01-15')
  await add.getByRole('textbox', { name: 'QMS-0025 item ID', exact: true }).fill('201')
  await add.getByRole('button', { name: 'Add', exact: true }).click()
  await add.waitFor({ state: 'detached' })
  await until(async () => { const now = await slideNow(dialog); return now.label === 'Action list' && now.text.includes('Book the rig for PI 2027.1') }, 'the action on the Action list slide')
  await shot(dialog, '4-action-list')
  const arranged = await labelsShown(dialog)
  assert.deepEqual(arranged.slice(-3), ['Action list', 'Focus areas for the next PI', meetingLabels.at(-1)])

  // PRT-19: Download HTML and .pptx — this page's arrangement and the typed texts; nothing written to Git.
  const writesBefore = gh.writes.length
  const [html] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download HTML', exact: true }).click()])
  assert.match(html.suggestedFilename(), /^PI-Review-Testing-PI-2026\.4-.*\.html$/)
  const htmlText = readFileSync(await html.path(), 'utf8')
  for (const typed of ['Ask for two more testers', 'Shorter rig bookings', 'Book the rig for PI 2027.1']) assert.ok(htmlText.includes(typed), typed)
  const sections = [...htmlText.matchAll(/<section class="slide ([^"]*)"[^>]*aria-label="\d+ of \d+: ([^"]*)"/g)].map((found) => ({ kind: found[1], label: found[2] }))
  assert.deepEqual(sections.slice(-3, -1).map((section) => section.label), ['Action list', 'Focus areas for the next PI'])
  assert.match(sections.at(-1).kind, /tpl-closing/, 'the closing slide last')
  const [pptx] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download .pptx', exact: true }).click()])
  assert.match(pptx.suggestedFilename(), /^PI-Review-Testing-PI-2026\.4-.*\.pptx$/)
  const files = await unzip(new Uint8Array(readFileSync(await pptx.path())))
  const xml = [...files].filter(([name]) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).map(([, bytes]) => new TextDecoder().decode(bytes)).join('')
  for (const typed of ['Ask for two more testers', 'Shorter rig bookings', 'Book the rig for PI 2027.1']) assert.ok(xml.includes(typed), typed)
  assert.ok(!/Record risk|Create Feature/.test(xml) && !/Record risk|Create Feature/.test(htmlText), 'the on-screen buttons are not in the downloads')
  assert.equal(gh.writes.length, writesBefore, 'the downloads write nothing to Git')

  // PRT-10…PRT-12, PRT-17: Save to Git — its own file: Actions, focus areas, action list and this page's arrangement.
  await dialog.locator('.modal-actions').getByRole('button', { name: 'Save to Git', exact: true }).click()
  await until(() => Boolean(gh.files()[path]), `${path} written`)
  const saved = gh.files()[path], file = JSON.parse(saved)
  assert.deepEqual(file.actions, { service: 'Ask for two more testers' })
  assert.deepEqual(file.focus, ['Shorter rig bookings'])
  assert.deepEqual(file.items.map(({ id: _id, ...item }) => item), [{ action: 'Book the rig for PI 2027.1', owner: 'Rita Gomez', due: '2027-01-15', feature: 201 }])
  assert.ok(file.arrangement.sections.indexOf('testing:actions') < file.arrangement.sections.indexOf('testing:focus'), 'the arrangement saved with the notes')
  assert.ok(!/@|test-token|x{52}/.test(saved), 'no e-mail address, no token')
  // PRT-21 (M10-037): the complete list of writes to Git — the real meeting's store check above (DSC-13; opening this
  // page's meeting found nothing changed since) and this page's own file, nothing else anywhere (nothing in
  // pi-review/meetings/); the weekly check did not run (it would have set lastCheck, DSC-10); nothing written to Azure DevOps.
  assert.deepEqual(writesOf(), [storeWrite, { branch: 'main', message: 'PI Review Testing PI 2026.4: actions saved by Rita Gomez [by Rita Gomez <rita.gomez@example.com>]', paths: [path] }])
  assert.equal(JSON.parse(gh.files()[checkedPath]).lastCheck.at, seededCheck)
  assert.deepEqual(state.writes, [])
  await dialog.locator('.modal-actions').getByRole('button', { name: 'Close', exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
  // PRT-20: the overview on the page.
  await page.locator('.prt-overview', { hasText: 'Ask for two more testers' }).waitFor()
  assert.deepEqual(errors, [])
  await context.close()

  // PRT-01: a Team Member does not see the page (until the roles file is read every menu area shows, CON-101).
  const member = await open(gh, ken.uniqueName)
  await until(async () => (await menu(member.page, 'PI Review Testing').count()) === 0 && (await menu(member.page, 'Team Capacity').count()) === 0, 'the Team Member menu')
  assert.deepEqual(member.errors, [])
  await member.context.close()
  assert.equal(gh.writes.length, 2, 'the Team Member wrote nothing')
})

// M10-031: TC-PRT-02 runs in known states, never on the day the suite runs. The browser's clock is fixed (5 Dec 2026, in
// the sample's PI 2026.4; the sample has no iteration dates, so its PI and "PI Review starts from" are fixed too). Run 1
// is a Tool Owner: Open PI Meeting is enabled and the PRT-12 sample refusal of Save to Git is shown. Run 2 is a role with
// PI Review Testing but neither "PI Review Meeting: conduct" nor "PI Review: post": none of the sample's Features is the
// viewer's, so Open PI Meeting is disabled and says why.
const sampleDay = new Date('2026-12-05T09:00:00Z')
const testingOnly = () => { const value = defaultPolicy(); value.roles['Team Member'].areas.push('pitesting'); return serializeAccess(value) }
async function openSample(access) {
  const opened = await openPage(app, { width: 1440, height: 900, init: (text) => { localStorage.setItem('demand-planning-access-v1', text) }, initArg: access, routes: async (context) => { await context.clock.setFixedTime(sampleDay) } })
  await opened.page.emulateMedia({ colorScheme: 'light' })
  await loadSample(opened.page)
  await go(opened.page, 'PI Review Testing')
  // KB-284: with the sample nothing is read from Git, and the overview says so (never a bare "No action written yet.").
  await opened.page.getByText('Synthetic sample data is loaded: the file of this PI is not read from Git', { exact: false }).waitFor()
  await until(() => opened.page.getByRole('combobox', { name: 'PI' }).inputValue().then((value) => value.endsWith('PI 2026.4')), 'PI 2026.4 chosen')
  return opened
}

test('TC-PRT-02: PI Review Testing with the synthetic sample — the meeting with its action slides on screen, nothing can be saved (and says why)', async () => {
  // Run 1 (Tool Owner): the meeting opens; an Action shows on its slide; Save to Git is refused for the sample (PRT-12).
  const { page, context, errors } = await openSample(cachedRoles('Tool Owner'))
  const opener = page.locator('.page-actions').getByRole('button', { name: 'Open PI Meeting', exact: true })
  await until(() => opener.isEnabled(), 'Open PI Meeting enabled')
  assert.equal(await page.locator('.page-actions .write-blocked').count(), 0)
  await clickMeeting(opener)
  const dialog = page.getByRole('dialog', { name: /^PI Review Meeting — PI 2026\.4 · / })
  await dialog.locator('.pir-deck-slide').waitFor()
  await slideTo(dialog, 'Did we do what we committed to?')
  await dialog.getByRole('textbox', { name: 'Action of our objectives' }).fill('Try it out')
  await until(async () => (await slideNow(dialog)).text.includes('Try it out'), 'the Action on the slide')
  const save = dialog.locator('.modal-actions').getByRole('button', { name: 'Save to Git', exact: true })
  assert.equal(await save.isDisabled(), true)
  assert.equal(await text(dialog.locator('.modal-actions .write-blocked')), 'Synthetic sample data is loaded. Saving to Git is disabled.')
  await dialog.locator('.modal-actions').getByRole('button', { name: 'Close', exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
  await page.locator('.prt-overview', { hasText: 'Try it out' }).waitFor()
  assert.deepEqual(errors, [])
  await context.close()

  // Run 2 (PI Review Testing without the conduct / post rights): Open PI Meeting is disabled and the reason is shown.
  const scoped = await openSample(testingOnly())
  const blocked = scoped.page.locator('.page-actions .write-blocked')
  await blocked.waitFor()
  assert.equal(await text(blocked), 'None of the Features of PI 2026.4 is assigned to you or under an Epic you are the Product Owner of.')
  assert.equal(await scoped.page.locator('.page-actions').getByRole('button', { name: 'Open PI Meeting', exact: true }).isDisabled(), true)
  assert.deepEqual(scoped.errors, [])
  await scoped.context.close()
})

test('TC-PRT-13: PI Review Testing — an Action typed while the file of the PI is still being read is saved merged onto the team’s file, which keeps its other Actions, focus areas and action list', async () => {
  // The team's file of PI 2026.4 is in Git; its read is held until an Action has been typed in the deck.
  const team = { schema: 1, kind: 'pi-review-testing', pi: 'PI 2026.4', actions: { risks: 'Decide on the vendor by 15 Jan' }, focus: ['Shorter rig bookings'], items: [{ id: 't-aaaaaaaaaaaa', action: 'Book the rig for PI 2027.1', owner: 'Ken Ito' }] }
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start }), [path]: `${JSON.stringify(team, null, 1)}\n` } })
  const { page, context, errors, state } = await open(gh, rita.uniqueName)
  let release, held = 0
  const gate = new Promise((resolve) => { release = resolve })
  await context.route(/^https:\/\/api\.github\.com\/repos\/example\/storage\/contents\/pi-review-testing\//, async (route) => {
    if (route.request().method() === 'GET' && !release.done) { held += 1; await gate }
    await route.fallback()
  })
  await go(page, 'PI Review Testing')
  await until(() => page.getByRole('combobox', { name: 'PI' }).inputValue().then((value) => value.endsWith('PI 2026.4')), 'PI 2026.4 chosen')
  await until(() => held > 0, 'the read of the PI’s file started (and held)')
  const opener = page.locator('.page-actions').getByRole('button', { name: 'Open PI Meeting', exact: true })
  await until(() => opener.isEnabled(), 'Open PI Meeting enabled')
  await clickMeeting(opener)
  const dialog = page.getByRole('dialog', { name: /^PI Review Meeting — PI 2026\.4 · / })
  await dialog.locator('.pir-deck-slide').waitFor()
  await slideTo(dialog, 'Did we serve the teams, within our capacity?')
  await dialog.getByRole('textbox', { name: 'Action of service and capacity' }).fill('Ask for two more testers')
  const save = dialog.locator('.modal-actions').getByRole('button', { name: 'Save to Git', exact: true })
  assert.equal(await save.isDisabled(), true, 'not saved while the file is being read')
  // The file arrives: the draft is shown merged onto it (the team's Action of the risks slide is there too).
  release.done = true
  release()
  await until(() => save.isEnabled(), 'Save to Git enabled once the file is read')
  await slideTo(dialog, 'Which risks need a decision?')
  assert.equal(await dialog.getByRole('textbox', { name: 'Action of risks' }).inputValue(), 'Decide on the vendor by 15 Jan')
  await save.click()
  await until(() => JSON.parse(gh.files()[path]).actions.service === 'Ask for two more testers', `${path} saved`)
  const file = JSON.parse(gh.files()[path])
  assert.deepEqual(file.actions, { service: 'Ask for two more testers', risks: 'Decide on the vendor by 15 Jan' })
  assert.deepEqual(file.focus, ['Shorter rig bookings'])
  assert.deepEqual(file.items, team.items)
  assert.deepEqual(state.writes, [])
  assert.deepEqual(errors, [])
  await context.close()
})
