import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { cachedRoles, loadSample, openPage, startApp, text, clickMeeting, classicMeeting } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { syntheticDeckTemplate } from './deckTemplate.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'
import { buildReviewComment } from '../src/piReviewPost.ts'
import { builtInFormSetup, serializePiFormSetup } from '../src/piReviewSetup.ts'
import { improvementRecords } from '../src/improvements.ts'
import { unzip } from '../src/xlsx.ts'

// The team's actions in the PI Review Meeting (PIR-255…PIR-262; TC-PIR-367 UAT, TC-PIR-369, TC-PIR-375) against a mocked
// GitHub (access.json — still naming the retired area `pitesting` —, pi-review-form.json with the start date, the team's
// PowerPoint template in Storage, an open improvement; no actions file yet) and a fake dev.azure.com dated around today
// (the Features 201…203 of PI 2026.4 and their Discussions). Rita Gomez is the Scrum Master (conducts), Ken Ito a lead
// with "PI Review: post" but not "conduct" (the whole deck, Review only), Ana Lima a Team Member (her own slides). Rita
// opens the PI Review Meeting on PI Review, writes an Action on a question slide, a focus area and an action in Conduct,
// moves an action slide, saves the actions and the arrangement to Git and downloads the HTML (its copy in Git) and the
// .pptx; Ken sees them read only; Ana's deck has no action slides; nobody finds PI Review Testing, and a pin of it is
// left out. Synthetic data only; every step waits for what it needs (the dialog, the counter, the slide, the file in
// Git, the download), never for a time. PI_ACTIONS_SHOTS=<folder>: screenshots at device scale 2.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })
const shots = process.env.PI_ACTIONS_SHOTS
const shot = async (target, name) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await target.evaluate((modal) => { const stage = modal.querySelector('.pir-deck-stage'); if (stage) stage.scrollTop = 0 }); await target.screenshot({ path: `${shots}/pi-actions-${name}.png` }) }

const dayFromToday = (offset) => { const now = new Date(); return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset)).toISOString().slice(0, 10) }
const start = dayFromToday(-65)
const rita = { displayName: 'Rita Gomez', uniqueName: 'rita.gomez@example.com' }, ken = { displayName: 'Ken Ito', uniqueName: 'ken.ito@example.com' }, ana = { displayName: 'Ana Lima', uniqueName: 'ana.lima@example.com' }
const raw = (id, type, title, iterationPath, parent, assignee = rita) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Project', 'System.WorkItemType': type, 'System.Title': title, 'System.State': 'Active', 'System.AreaPath': 'Project\\Quality', 'System.IterationPath': iterationPath, ...(parent ? { 'System.Parent': parent } : {}), 'System.AssignedTo': assignee } })
const world = () => [raw(100, 'Epic', 'DP releases', 'Project'), raw(201, 'Feature', 'Lab rig upgrade', 'Project\\PI 2026.4', 100), raw(202, 'Feature', 'Supplier audit pack', 'Project\\PI 2026.4', 100, ken), raw(203, 'Feature', 'Fixture library refresh', 'Project\\PI 2026.4', 100, ana)]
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
// Ken: a lead who posts reviews (the whole deck) but does not conduct; Ana: a Team Member who sees PI Review (her own
// slides). The file was saved by v19.6.0, so the Scrum Master still lists the retired area `pitesting` (PIR-261).
const policy = () => {
  const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.members = { 'rita.gomez@example.com': ['Scrum Master'], 'ken.ito@example.com': ['Product Owner'] }
  value.roles['Product Owner'].areas.push('insights'); value.roles['Product Owner'].actions.push('pireview.post'); value.roles['Team Member'].areas.push('insights')
  // Rita also manages the improvements, so Create Feature… is offered to her (RFE-01: the manage right).
  value.roles['Scrum Master'].actions.push('improvements.manage')
  const file = JSON.parse(serializeAccess(value)); file.roles['Scrum Master'].areas.push('pitesting'); file.roles['Team Member'].deny = ['pitesting']
  return JSON.stringify(file, null, 2)
}
const improvements = () => improvementRecords.serialize(improvementRecords.add(improvementRecords.empty(), [{ title: 'Faster rig booking', description: '', features: [] }], 'Ken Ito', '2026-12-01T09:00:00Z', ['i-aaaaaaaaaaaa']))
async function open(gh, email, template) {
  const state = { world: world(), comments: comments(), writes: [] }
  const profile = { id: 'tw-prt', url: 'https://dev.azure.com/example/Project/_backlogs/backlog/Team%20A/Features', reason: 'Time Writing', token: 'x'.repeat(52), role: 'time-tracking', creatorEmail: email }
  const { page, context, errors } = await openPage(app, { width: 1440, height: 900, scale: shots ? 2 : undefined, init: ({ connection, mail }) => {
    // PIR-261: a page count of the retired page kept in this browser (NAV-45).
    localStorage.setItem('demand-planning-usage-v1', JSON.stringify({ enabled: true, since: '2026-11-01', counts: { pitesting: 4, pireview: 1 } }))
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
const seeded = (extra = {}) => ({ 'access.json': policy(), 'pi-review-form.json': serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start, meeting: classicMeeting() }), [checkedPath]: checkedAt(new Date().toISOString()), 'improvements/improvements.json': improvements(), ...extra })
async function openMeeting(page) {
  await go(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/203"]').waitFor()
  const opener = page.locator('.page-actions').getByRole('button', { name: 'Open PI Meeting', exact: true })
  await until(() => opener.isEnabled(), 'Open PI Meeting enabled')
  return opener
}
const deckOf = (page) => page.getByRole('dialog', { name: /^PI Review Meeting — PI 2026\.4 · / })
const xmlOf = async (download) => [...await unzip(new Uint8Array(readFileSync(await download.path())))].filter(([name]) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).map(([, bytes]) => new TextDecoder().decode(bytes)).join('')

test('TC-PIR-367: The Scrum Master writes and saves the team’s actions in the PI Review Meeting and downloads them — a lead sees them read only, a Team Member’s own slides have none, PI Review Testing is gone', async () => {
  const gh = fakeGitHub({ files: seeded() })
  const template = syntheticDeckTemplate({ look: true })
  const { page, context, errors, state } = await open(gh, rita.uniqueName, template)
  // PIR-261: no PI Review Testing in the menu (the access.json naming `pitesting` is read without an error).
  const names = (await page.locator('.sidebar nav button').allInnerTexts()).map((label) => label.replace(/^\W+/, '').trim())
  assert.ok(names.includes('PI Review') && !names.some((name) => /PI Review Testing/.test(name)), names.join(', '))
  await clickMeeting(await openMeeting(page))
  const dialog = deckOf(page)
  await dialog.locator('.pir-deck-slide').waitFor()
  assert.equal(await text(dialog.locator('.modal-heading .eyebrow')), 'PI REVIEW MEETING · REVIEW')
  // PIR-255: the whole deck holds the question → action slides, Focus areas and the Action list before the closing slide.
  const labels = await labelsShown(dialog)
  for (const question of questions) assert.equal(labels.filter((label) => label === question).length, 1, question)
  assert.deepEqual(labels.slice(-3, -1), ['Focus areas for the next PI', 'Action list'])
  await slideTo(dialog, questions[0])
  assert.match((await slideNow(dialog)).text, /On the meeting’s slides: .*Action No action written yet\./i)
  // PIR-258: Review is read only — no editor under the slide.
  assert.equal(await dialog.getByRole('textbox', { name: 'Action of service and capacity' }).count(), 0)
  // PIR-287: the open improvement is on the slide Improvements; the question slide names the two list slides.
  await slideTo(dialog, 'Improvements')
  assert.match((await slideNow(dialog)).text, /Faster rig booking/)
  await slideTo(dialog, questions[5])
  assert.match((await slideNow(dialog)).text, /On the meeting’s slides: Improvements, AI initiatives\./)

  // PIR-256, PIR-258: Conduct — the action slides as sections of their own (the pill Action), the editors under them.
  await dialog.getByRole('radio', { name: 'Conduct', exact: true }).click()
  const arrange = dialog.locator('section[aria-label="Arrange slides"]')
  await arrange.waitFor()
  assert.equal(await arrange.locator('.pill', { hasText: /^Action$/ }).count(), 8)
  await arrange.getByRole('button', { name: questions[0], exact: true }).click()
  await until(async () => (await slideNow(dialog)).label === questions[0], 'the service question shown')
  await dialog.getByRole('textbox', { name: 'Action of service and capacity' }).fill('Ask for two more testers')
  await until(async () => /Action Ask for two more testers/i.test((await slideNow(dialog)).text), 'the Action on the slide')
  await shot(dialog, '1-action-slide')
  // PIR-262: Record risk… under the Risks question (the app's own pop-up, unchanged), and under Improvements the open
  // improvements with Create Feature… and Record improvement….
  await arrange.getByRole('button', { name: questions[4], exact: true }).click()
  await dialog.getByRole('button', { name: 'Record risk…', exact: true }).click()
  const risk = page.getByRole('dialog', { name: 'Record risk', exact: true })
  await risk.waitFor()
  await risk.getByRole('button', { name: 'Cancel', exact: true }).click()
  await risk.waitFor({ state: 'detached' })
  // PIR-287: the controls of the open improvements are under the slide Improvements.
  await arrange.getByRole('button', { name: 'Improvements', exact: true }).click()
  const editor = dialog.locator('section[aria-label="The open improvements"]')
  await editor.locator('tr', { hasText: 'Faster rig booking' }).waitFor()
  assert.equal(await editor.getByRole('button', { name: 'Record improvement…', exact: true }).count(), 1)
  assert.equal(await editor.getByRole('button', { name: 'Create Feature for Faster rig booking…', exact: true }).count(), 1, 'Create Feature… of the Improvements page')
  // A focus area and an action of the action list.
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
  await shot(dialog, '2-action-list')
  // PIR-256: the Action list moved above Focus areas, the focus kept on the moved row (KB-223).
  await arrange.getByRole('button', { name: 'Move Action list up', exact: true }).click()
  await until(async () => { const rows = (await arrange.locator('.pir-deck-list > li .pir-deck-name').allInnerTexts()).map((row) => row.trim()); return rows.indexOf('Action list') === rows.indexOf('Focus areas for the next PI') - 1 }, 'the Action list above Focus areas')
  await until(() => page.evaluate(() => document.activeElement?.getAttribute('aria-label') === 'Move Action list up' || document.activeElement?.getAttribute('aria-label') === 'Move Action list down'), 'the focus kept on the moved row')

  // PIR-259: Save actions to Git (ghost, before Save arrangement to Git) — the actions file only.
  const footer = dialog.locator('.modal-actions')
  assert.deepEqual((await footer.getByRole('button').allInnerTexts()).slice(-2), ['Save actions to Git', 'Save arrangement to Git'])
  const writesBefore = gh.writes.length
  await footer.getByRole('button', { name: 'Save actions to Git', exact: true }).click()
  await until(() => Boolean(gh.files()[path]), `${path} written`)
  const saved = gh.files()[path], file = JSON.parse(saved)
  assert.equal(file.kind, 'pi-review-testing')
  assert.deepEqual(file.actions, { service: 'Ask for two more testers' })
  assert.deepEqual(file.focus, ['Shorter rig bookings'])
  assert.deepEqual(file.items.map(({ id: _id, ...item }) => item), [{ action: 'Book the rig for PI 2027.1', owner: 'Rita Gomez', due: '2027-01-15', feature: 201 }])
  assert.ok(!('arrangement' in file), 'the arrangement is not in the actions file')
  assert.ok(!/@|test-token|x{52}/.test(saved), 'no e-mail address, no token')
  assert.deepEqual(gh.writes.slice(writesBefore).map((write) => [write.message, write.paths]), [['PI Review Meeting PI 2026.4: actions saved by Rita Gomez [by Rita Gomez <rita.gomez@example.com>]', [path]]])
  await until(() => footer.getByRole('button', { name: 'Save actions to Git', exact: true }).isDisabled(), 'nothing left to save')
  // PIR-256: the arrangement (the action slides moved) in the meeting's own arrangement.json.
  await footer.getByRole('button', { name: 'Save arrangement to Git', exact: true }).click()
  const arrangementPath = 'pi-review/meetings/PI-2026.4/arrangement.json'
  await until(() => Boolean(gh.files()[arrangementPath]), `${arrangementPath} written`)
  const sections = JSON.parse(gh.files()[arrangementPath]).sections
  assert.ok(sections.indexOf('actions:actions') < sections.indexOf('actions:focus'), sections.join(','))

  // PIR-260: Download HTML (its copy in Git) and .pptx carry the actions and the improvements; never the on-screen buttons.
  const [html] = await Promise.all([page.waitForEvent('download'), footer.getByRole('button', { name: 'Download HTML', exact: true }).click()])
  assert.match(html.suggestedFilename(), /^PI-Review-Meeting-PI-2026\.4-.*\.html$/)
  const htmlText = readFileSync(await html.path(), 'utf8')
  for (const typed of ['Ask for two more testers', 'Shorter rig bookings', 'Book the rig for PI 2027.1', 'Faster rig booking']) assert.ok(htmlText.includes(typed), typed)
  const copyPath = () => Object.keys(gh.files()).find((name) => /^pi-review\/meetings\/PI-2026\.4\/PI-Review-Meeting-.*\.html$/.test(name))
  await until(() => Boolean(copyPath()), 'the copy in Git')
  assert.ok(gh.files()[copyPath()].includes('Ask for two more testers'), 'the copy in Git holds the actions')
  const [pptx] = await Promise.all([page.waitForEvent('download'), footer.getByRole('button', { name: 'Download .pptx', exact: true }).click()])
  assert.match(pptx.suggestedFilename(), /^PI-Review-Meeting-PI-2026\.4-.*\.pptx$/)
  const xml = await xmlOf(pptx)
  for (const typed of ['Ask for two more testers', 'Shorter rig bookings', 'Book the rig for PI 2027.1', 'Faster rig booking']) assert.ok(xml.includes(typed), typed)
  assert.ok(!/Record risk|Create Feature|Record improvement/.test(xml) && !/Record risk|Create Feature|Record improvement/.test(htmlText), 'the on-screen buttons are not in the downloads')
  assert.deepEqual(state.writes, [], 'nothing written to Azure DevOps')
  // Saved: Close closes at once.
  await footer.getByRole('button', { name: 'Close', exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
  assert.deepEqual(errors, [])
  await context.close()

  // PIR-258: Ken (PI Review: post, not conduct) — the whole deck with Rita's actions, read only.
  const lead = await open(gh, ken.uniqueName)
  await clickMeeting(await openMeeting(lead.page))
  const leadDeck = deckOf(lead.page)
  await leadDeck.locator('.pir-deck-slide').waitFor()
  assert.equal(await leadDeck.getByRole('radio', { name: 'Conduct', exact: true }).isDisabled(), true)
  await slideTo(leadDeck, questions[0])
  assert.match((await slideNow(leadDeck)).text, /Action Ask for two more testers/i)
  assert.equal(await leadDeck.getByRole('textbox').count(), 0, 'no editor')
  assert.equal(await leadDeck.getByRole('button', { name: /Save actions to Git|Record risk…/ }).count(), 0)
  assert.deepEqual(lead.errors, [])
  await lead.context.close()

  // PIR-255 (LIM-576), PIR-261: Ana's own slides — no action slides; a pin of PI Review Testing kept from v19.6.0 in her
  // views in Git is left out, her pin of PI Review opens PI Review.
  gh.put('personal-views/ana.lima@example.com.json', JSON.stringify({ schema: 1, kind: 'personal-views', sections: {}, menu: { pinned: ['pitesting', 'pireview'], hidden: ['pitesting'] }, filters: {} }))
  const member = await open(gh, ana.uniqueName)
  const pinned = member.page.locator('.nav-pinned .nav-items button')
  await until(async () => (await pinned.allInnerTexts()).map((label) => label.replace(/^\W+/, '').trim()).join('|') === 'PI Review', 'the pins: PI Review only')
  await pinned.first().click()
  await member.page.locator('header.topbar h1', { hasText: 'PI Review' }).waitFor()
  await member.page.locator('.pir-table tr[data-row-key="example/project/203"]').waitFor()
  const own = member.page.locator('.page-actions').getByRole('button', { name: 'Open PI Meeting', exact: true })
  await until(() => own.isEnabled(), 'Open PI Meeting enabled')
  await own.click()
  const memberDeck = deckOf(member.page)
  await memberDeck.locator('.pir-deck-slide').waitFor()
  const memberLabels = await labelsShown(memberDeck)
  assert.ok(!memberLabels.some((label) => questions.includes(label)), memberLabels.join(' | '))
  assert.deepEqual(member.errors, [])
  await member.context.close()
  assert.equal(gh.files()[path], saved, 'nobody else wrote the actions')
})

// M10-031: in a known state, never the day the suite runs: the browser's clock is fixed (5 Dec 2026, in the sample's PI
// 2026.4). With the synthetic sample the actions file is not read: each action slide says so (the fixed line), the
// Action typed shows, Save actions to Git is disabled with the reason, and Close asks before discarding.
const sampleDay = new Date('2026-12-05T09:00:00Z')
test('TC-PIR-369: PIR-257, PIR-259 — with the synthetic sample the action slides say the actions were not read, an Action typed in Conduct shows, nothing can be saved (and says why), Close asks first', async () => {
  const { page, context, errors } = await openPage(app, { width: 1440, height: 900, init: (text) => { localStorage.setItem('demand-planning-access-v1', text) }, initArg: cachedRoles('Tool Owner'), routes: async (context) => { await context.clock.setFixedTime(sampleDay) } })
  await page.emulateMedia({ colorScheme: 'light' })
  await loadSample(page)
  await go(page, 'PI Review')
  const opener = page.locator('.page-actions').getByRole('button', { name: 'Open PI Meeting', exact: true })
  await until(() => opener.isEnabled(), 'Open PI Meeting enabled')
  await clickMeeting(opener)
  const dialog = deckOf(page)
  await dialog.locator('.pir-deck-slide').waitFor()
  // PIR-288: the question slides are hidden by default (the sample has no saved setup) — shown again for this PI in Conduct.
  await dialog.getByRole('radio', { name: 'Conduct', exact: true }).click()
  const arrange = dialog.locator('section[aria-label="Arrange slides"]')
  await arrange.waitFor()
  await arrange.getByRole('checkbox', { name: `Show ${questions[1]}`, exact: true }).check()
  await slideTo(dialog, questions[1])
  assert.match((await slideNow(dialog)).text, /The team’s actions of PI 2026\.4 were not read: synthetic sample data is loaded\./)
  assert.doesNotMatch((await slideNow(dialog)).text, /No action written yet/)
  await dialog.getByRole('textbox', { name: 'Action of our objectives' }).fill('Try it out')
  const save = dialog.locator('.modal-actions').getByRole('button', { name: 'Save actions to Git', exact: true })
  await until(async () => (await dialog.locator('.modal-actions .write-blocked').allInnerTexts()).some((line) => line.trim() === 'Synthetic sample data is loaded. Saving to Git is disabled.'), 'the reason shown')
  assert.equal(await save.isDisabled(), true)
  await dialog.locator('.modal-actions').getByRole('button', { name: 'Close', exact: true }).click()
  // (The question shown again for this PI is a change to the arrangement too, so the pop-up names both.)
  const ask = page.getByRole('dialog', { name: 'Discard the changes not saved?' })
  await ask.waitFor()
  await ask.getByRole('button', { name: 'Discard changes', exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-PIR-375: PIR-259 — an Action saved while someone else saved the file since the meeting was opened is merged: the team’s other Actions, focus areas and action list are kept', async () => {
  const team = { schema: 1, kind: 'pi-review-testing', pi: 'PI 2026.4', actions: { risks: 'Decide on the vendor by 15 Jan' }, focus: ['Shorter rig bookings'], items: [{ id: 't-aaaaaaaaaaaa', action: 'Book the rig for PI 2027.1', owner: 'Ken Ito' }] }
  const gh = fakeGitHub({ files: seeded({ [path]: `${JSON.stringify(team, null, 1)}\n` }) })
  const { page, context, errors, state } = await open(gh, rita.uniqueName)
  await clickMeeting(await openMeeting(page))
  const dialog = deckOf(page)
  await dialog.locator('.pir-deck-slide').waitFor()
  await slideTo(dialog, questions[4])
  assert.match((await slideNow(dialog)).text, /Action Decide on the vendor by 15 Jan/i)
  await dialog.getByRole('radio', { name: 'Conduct', exact: true }).click()
  const arrange = dialog.locator('section[aria-label="Arrange slides"]')
  await arrange.getByRole('button', { name: questions[0], exact: true }).click()
  await dialog.getByRole('textbox', { name: 'Action of service and capacity' }).fill('Ask for two more testers')
  // Someone else saves the file meanwhile (another focus area, another action).
  gh.put(path, `${JSON.stringify({ ...team, focus: [...team.focus, 'Fewer handovers'], items: [...team.items, { id: 't-bbbbbbbbbbbb', action: 'Audit plan', owner: 'Ken Ito' }] }, null, 1)}\n`)
  const save = dialog.locator('.modal-actions').getByRole('button', { name: 'Save actions to Git', exact: true })
  await until(() => save.isEnabled(), 'Save actions to Git enabled')
  await save.click()
  await until(() => JSON.parse(gh.files()[path]).actions.service === 'Ask for two more testers', `${path} saved`)
  const file = JSON.parse(gh.files()[path])
  assert.deepEqual(file.actions, { service: 'Ask for two more testers', risks: 'Decide on the vendor by 15 Jan' })
  assert.deepEqual(file.focus, ['Shorter rig bookings', 'Fewer handovers'])
  assert.deepEqual(file.items.map((item) => item.action), ['Book the rig for PI 2027.1', 'Audit plan'])
  assert.deepEqual(state.writes, [])
  assert.deepEqual(errors, [])
  await context.close()
})
