import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { navigate, openPage, startApp } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'
import { buildReviewComment } from '../src/piReviewPost.ts'
import { builtInFormSetup, serializePiFormSetup } from '../src/piReviewSetup.ts'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'

// PIR-408…PIR-410 (TC-PIR-409, UAT): My PI Review — every column of PI Review offered in Columns, the columns of before
// shown by default; Preview My PI Presentation shows a slide for each reviewed Feature with its Learnings and Struggles
// and the person's Learnings and Struggles, whatever the team's Meeting presentation setup hides, and downloads a copy
// (.pptx and HTML); the Product Owner of the Epics of someone else's Features may preview them; on another person's list
// there is no Preview, no download and no Export. Against a mocked GitHub (access.json, the form setup, the Epic setup)
// and a fake dev.azure.com dated around today. Synthetic data only; every step waits for what it needs, never for a time.
// Rita Gomez is a People Manager (she may choose another person, PIR-24) and the Product Owner of Epic #100 "DP releases".
// PI 2026.4: #201 Rita (Epic 100, reviewed offline), #202 Ana (Epic 110), #203 Ken (Epic 100).
const until = async (check, what) => { for (const end = Date.now() + 60000; Date.now() < end;) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)) } assert.fail(`timed out waiting for ${what}`) }
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })
const shots = process.env.MYPI_SHOTS
const shot = async (target, name) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await target.screenshot({ path: `${shots}/${name}.png` }) }

const dayFromToday = (offset) => { const now = new Date(); return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset)).toISOString().slice(0, 10) }
const start = dayFromToday(-65)
const people = { rita: { displayName: 'Rita Gomez', uniqueName: 'rita.gomez@example.com' }, ana: { displayName: 'Ana Lima', uniqueName: 'ana.lima@example.com' }, ken: { displayName: 'Ken Ito', uniqueName: 'ken.ito@example.com' } }
const raw = (id, type, title, iterationPath, parent, person) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Project', 'System.WorkItemType': type, 'System.Title': title, 'System.State': 'Active', 'System.AreaPath': 'Project\\Quality', 'System.IterationPath': iterationPath, ...(parent ? { 'System.Parent': parent } : {}), ...(person ? { 'System.AssignedTo': person } : {}) } })
const world = [raw(100, 'Epic', 'DP releases', 'Project'), raw(110, 'Epic', 'Supplier audits', 'Project'),
  raw(201, 'Feature', 'Lab rig upgrade', 'Project\\PI 2026.4', 100, people.rita), raw(202, 'Feature', 'Audit checklist', 'Project\\PI 2026.4', 110, people.ana), raw(203, 'Feature', 'Release dashboard', 'Project\\PI 2026.4', 100, people.ken)]
const span = (from, to) => ({ startDate: `${from}T00:00:00Z`, finishDate: `${to}T00:00:00Z` })
const node = (path, children = [], attributes) => ({ name: path.split('\\').at(-1) || 'Project', path: `\\Project\\Iteration${path ? `\\${path}` : ''}`, ...(attributes ? { attributes } : {}), children })
const tree = () => node('', [
  node('PI 2026.4', [node('PI 2026.4\\Sprint 1', [], span(start, dayFromToday(-30))), node('PI 2026.4\\Sprint 2', [], span(dayFromToday(-29), dayFromToday(25)))]),
  node('PI 2027.1', [], span(dayFromToday(26), dayFromToday(115))),
])
const review = (learnings, struggles, mode) => buildReviewComment({ learnings, struggles, move: 'No', moveReason: '', movePi: 'PI 2027.1', remarks: '', mode, reviewedPi: 'PI 2026.4' })
const at = `${dayFromToday(-3)}T09:00:00Z`
const comments = {
  // Reviewed offline: PI Review's meeting gives it no Feature slide (PIR-195); the preview does.
  201: [{ id: 11, text: review('Calibrate the rig first', 'Vendor parts were late', 'Review Offline'), createdBy: people.rita, createdDate: at }],
  203: [{ id: 13, text: review('Ship the dashboard in slices', 'Data feed unstable', 'Discuss during Meeting'), createdBy: people.ken, createdDate: at }],
}
function fakeAzure(route) {
  const request = route.request(), url = new URL(request.url()), path = decodeURIComponent(url.pathname)
  const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Project\\Quality', includeChildren: true }] })
  if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: [{ target: { id: 100 } }, { target: { id: 110 } }] })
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
// Rita: People Manager (pireview.post: she may choose another person). The team's setup as released: Sections per person
// hidden (PIR-203), so Open PI Meeting gave her no Feature slide.
const policy = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.members = { 'rita.gomez@example.com': ['People Manager'] }; return serializeAccess(value) }
const epicSetup = () => `${JSON.stringify({ schema: 1, kind: 'epic-setup', lists: [], epics: [{ epicId: 100, epicTitle: 'DP releases', fields: [], productOwner: { email: 'rita.gomez@example.com', name: 'Rita Gomez' } }] }, null, 2)}\n`
async function open() {
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'epic-setup.json': epicSetup(), 'pi-review-form.json': serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start, meeting: defaultMeetingSettings() }) } })
  const profile = { id: 'tw-pid', url: 'https://dev.azure.com/example/Project/_backlogs/backlog/Team%20A/Features', reason: 'Time Writing', token: 'x'.repeat(52), role: 'time-tracking', creatorEmail: 'rita.gomez@example.com' }
  const { page, context, errors } = await openPage(app, { width: 1440, height: 900, scale: shots ? 2 : undefined, init: ({ connection }) => {
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify([connection]))
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', 'rita.gomez@example.com')
  }, initArg: { connection: profile } })
  await page.emulateMedia({ colorScheme: 'light' })
  await context.route('https://api.github.com/**', gh.route)
  await context.route('https://dev.azure.com/**', fakeAzure)
  const guide = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(guide, () => guide.getByRole('button', { name: 'Close', exact: true }).last().click())
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  return { page, context, errors }
}
const columnsOf = async (page, picture) => {
  await page.locator('main').getByRole('button', { name: /^Columns/ }).first().click()
  const list = page.locator('.column-chooser-list .column-choice')
  await list.first().waitFor()
  const all = (await list.allInnerTexts()).map((label) => label.replace('⋮⋮', '').trim().split('\n')[0].trim())
  const shown = await page.locator('.column-chooser-list .column-choice input[type="checkbox"]').evaluateAll((boxes) => boxes.map((box) => box.checked))
  if (picture) await shot(page, picture)
  await page.locator('main').getByRole('button', { name: /^Columns/ }).first().click()
  return { all, shown: all.filter((_, at) => shown[at]) }
}
const deckOf = (page) => page.getByRole('dialog', { name: /^PI Review Meeting — PI 2026\.4 · / })
async function slideTexts(dialog) {
  const counter = dialog.locator('.pir-deck-counter')
  await counter.filter({ hasText: /^1 \/ \d+$/ }).waitFor()
  const total = Number((await counter.innerText()).split(' / ')[1]), slides = []
  for (let at = 1; at <= total; at += 1) {
    await counter.filter({ hasText: `${at} / ${total}` }).waitFor()
    const frame = dialog.locator(`.pir-deck-slide[aria-label^="${at} of ${total}: "]`)
    await frame.locator('section.slide').waitFor()
    slides.push({ label: await frame.getAttribute('aria-label'), text: await frame.evaluate((host) => host.shadowRoot.querySelector('section.slide').innerText.replace(/\s+/g, ' ').trim()) })
    if (at < total) await dialog.getByRole('button', { name: 'Next', exact: true }).click()
  }
  return slides
}

test('TC-PIR-409: Preview My PI Presentation — every PI Review column offered on My PI Review (today’s shown by default); the preview shows a slide per reviewed Feature with its Learnings and Struggles and downloads a copy; the Product Owner may preview another person’s list; on someone else’s list no Preview, download or Export', async () => {
  const { page, context, errors } = await open()
  // PI Review's Columns, for the comparison.
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/201"]').waitFor()
  const piReview = await columnsOf(page)
  await navigate(page, 'My PI Review')
  await page.locator('.pir-table tbody tr').filter({ hasText: 'Lab rig upgrade' }).locator('.pill', { hasText: /^Reviewed$/ }).waitFor()
  // PIR-408: the same columns in the same order, the page's own review columns in place of Date and Time of Comment.
  const mine = await columnsOf(page, 'my-pi-review-columns')
  assert.deepEqual(mine.all, piReview.all.flatMap((label) => label === 'Date and Time of Comment' ? ['My review', 'Date of my review'] : [label]))
  assert.deepEqual(mine.shown, ['Feature ID', 'Title', 'State', 'My review', 'Date of my review', 'Move to Next PI', 'Review mode', 'Actions'])
  const button = page.locator('.page-actions').getByRole('button', { name: 'Preview My PI Presentation', exact: true })
  await until(() => button.isEnabled(), 'Preview My PI Presentation enabled')
  assert.equal(await page.getByRole('button', { name: 'Open PI Meeting', exact: true }).count(), 0, 'renamed')
  await page.locator('main').getByRole('button', { name: /^Export/ }).first().waitFor()
  await shot(page, 'my-pi-review-preview-button')
  // PIR-409: the preview — #201 (reviewed offline, Sections per person hidden in the setup) has its slide with both parts.
  await button.click()
  const dialog = deckOf(page)
  await dialog.locator('.pir-deck-slide').waitFor()
  await dialog.getByText(/^Preview: look only\. A slide for each reviewed Feature of your list/).waitFor()
  assert.equal(await dialog.getByText('To arrange or download the meeting, open it on PI Review.').count(), 0)
  const slides = await slideTexts(dialog)
  const feature = slides.find((slide) => /: #201 Lab rig upgrade$/.test(slide.label))
  assert.ok(feature && feature.text.includes('Calibrate the rig first') && feature.text.includes('Vendor parts were late'), slides.map((slide) => `${slide.label}: ${slide.text}`).join(' | '))
  const themes = slides.find((slide) => /: Rita Gomez$/.test(slide.label) && /learnings and struggles · \d of \d/i.test(slide.text))
  assert.ok(themes && themes.text.includes('Calibrate the rig first') && themes.text.includes('Vendor parts were late'), slides.map((slide) => `${slide.label}: ${slide.text}`).join(' | '))
  // Her slides as Open PI Meeting gave them (PIR-181): her Features and those of her Epic (Ken's #203), not Ana's #202.
  assert.ok(slides.some((slide) => /: #203 Release dashboard$/.test(slide.label)) && !slides.some((slide) => slide.text.includes('Audit checklist')), 'her scope')
  if (shots) {
    // The Feature slide on screen for the picture.
    await dialog.locator('.pir-deck-stage').focus()
    await page.keyboard.press('Home')
    for (let at = 0; at < slides.indexOf(feature); at += 1) await dialog.getByRole('button', { name: 'Next', exact: true }).click()
    await dialog.locator('.pir-deck-counter').filter({ hasText: `${slides.indexOf(feature) + 1} / ${slides.length}` }).waitFor()
    await shot(dialog, 'my-pi-presentation-preview')
  }
  // PIR-410: a copy, downloaded only.
  const [pptx] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download .pptx', exact: true }).click()])
  assert.match(pptx.suggestedFilename(), /^My-PI-Presentation-PI-2026\.4-Rita-Gomez-\d{4}-\d{2}-\d{2}-\d{4}\.pptx$/)
  assert.ok(readFileSync(await pptx.path()).subarray(0, 2).toString() === 'PK', 'a .pptx (zip) file')
  const [html] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download HTML', exact: true }).click()])
  const file = readFileSync(await html.path(), 'utf8')
  assert.ok(file.includes('Calibrate the rig first') && file.includes('Vendor parts were late'), 'the HTML copy holds the Learnings and Struggles')
  await dialog.locator('.modal-actions').getByRole('button', { name: 'Close', exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
  // Ana's list: #202 is under Epic 110, whose Product Owner Rita is not — no Preview, no download, no Export, the reason shown.
  const person = page.getByRole('combobox', { name: 'Person' })
  await person.click()
  await page.getByRole('listbox').getByRole('option', { name: 'Ana Lima', exact: true }).click()
  await page.getByRole('heading', { name: 'Features of Ana Lima' }).waitFor()
  await page.locator('.pir-table tbody tr').filter({ hasText: 'Audit checklist' }).waitFor()
  await page.getByText('This is Ana Lima’s list. Preview, download and Export are for your own list, or for the Product Owner of the Epics of all the Features listed.').waitFor()
  assert.equal(await page.getByRole('button', { name: 'Preview My PI Presentation', exact: true }).count(), 0, 'no Preview')
  assert.equal(await page.locator('main').getByRole('button', { name: /^Export/ }).count(), 0, 'no Export')
  await shot(page, 'my-pi-review-someone-else')
  // Ken's list: #203 is under Epic 100 — Rita is its Product Owner: Preview and Export, his slides.
  await person.click()
  await page.getByRole('listbox').getByRole('option', { name: 'Ken Ito', exact: true }).click()
  await page.getByRole('heading', { name: 'Features of Ken Ito' }).waitFor()
  await page.locator('.pir-table tbody tr').filter({ hasText: 'Release dashboard' }).waitFor()
  await until(() => button.isEnabled(), 'Preview enabled for the Product Owner')
  await page.locator('main').getByRole('button', { name: /^Export/ }).first().waitFor()
  await button.click()
  await deckOf(page).getByText(/^Preview: look only\. A slide for each reviewed Feature of Ken Ito’s list/).waitFor()
  const his = await slideTexts(deckOf(page))
  assert.ok(his.some((slide) => /: #203 Release dashboard$/.test(slide.label) && slide.text.includes('Data feed unstable')), his.map((slide) => slide.label).join(' | '))
  assert.ok(!his.some((slide) => slide.text.includes('Lab rig upgrade')), 'only Ken’s Features')
  assert.deepEqual(errors, [])
  await context.close()
})
