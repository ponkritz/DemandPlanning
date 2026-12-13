import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { navigate, openPage, startApp, clickMeeting } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { syntheticDeckTemplate } from './deckTemplate.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'
import { buildReviewComment } from '../src/piReviewPost.ts'
import { builtInFormSetup, serializePiFormSetup } from '../src/piReviewSetup.ts'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'

// PIR-190, PIR-111, PIR-168 (TC-PIR-257 UAT; KB-232, KB-233): the Scrum Master uploads a team template saved with other
// namespace prefixes (DrawingML as d:, PresentationML as pr:) whose Title holds one paragraph of a 20 pt run and a run of
// the layout's 48 pt; the Template check under the panel names the placeholders found on each slide; Open PI Meeting
// shows the slides' text, the Title's first line in view. Against a mocked GitHub (the template kept as bytes) and a fake
// dev.azure.com dated around today. Synthetic data and a generated template only; every step waits for what it needs.
// PIR-203: Sections per person (each person's divider and Feature slides) is hidden by default; the template's Feature slide (slide 3) is what this scenario reads, so the
// team's saved Meeting presentation shows it (a saved setup keeps its own hidden kinds, PIR-200).
const withFeatureSlides = { ...defaultMeetingSettings(), hiddenSlides: [] }
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })
const shots = process.env.PI_CHECK_SHOTS
const shot = async (target, name) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await target.screenshot({ path: `${shots}/${name}.png` }) }

const dayFromToday = (offset) => { const now = new Date(); return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset)).toISOString().slice(0, 10) }
const start = dayFromToday(-65)
const rita = { displayName: 'Rita Gomez', uniqueName: 'rita.gomez@example.com' }
const raw = (id, type, title, iterationPath, parent) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Project', 'System.WorkItemType': type, 'System.Title': title, 'System.State': 'Active', 'System.AreaPath': 'Project\\Quality', 'System.IterationPath': iterationPath, ...(parent ? { 'System.Parent': parent } : {}), 'System.AssignedTo': rita } })
const world = [raw(100, 'Epic', 'Tools', 'Project'), raw(201, 'Feature', 'Lab rig upgrade', 'Project\\PI 2026.4', 100)]
const span = (from, to) => ({ startDate: `${from}T00:00:00Z`, finishDate: `${to}T00:00:00Z` })
const node = (path, children = [], attributes) => ({ name: path.split('\\').at(-1) || 'Project', path: `\\Project\\Iteration${path ? `\\${path}` : ''}`, ...(attributes ? { attributes } : {}), children })
const tree = () => node('', [node('PI 2026.4', [], span(start, dayFromToday(25))), node('PI 2027.1', [], span(dayFromToday(26), dayFromToday(115)))])
const comments = { 201: [{ id: 12, text: buildReviewComment({ learnings: 'Calibrate first', struggles: 'Vendor late', move: 'No', moveReason: '', movePi: 'PI 2027.1', remarks: '', mode: 'Discuss during Meeting', reviewedPi: 'PI 2026.4' }), createdBy: rita, createdDate: `${dayFromToday(-5)}T10:00:00Z` }] }
function fakeAzure(route) {
  const request = route.request(), url = new URL(request.url()), path = decodeURIComponent(url.pathname)
  const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Project\\Quality', includeChildren: true }] })
  if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: [{ target: { id: 100 } }] })
  if (path.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: world.filter((item) => ids.includes(item.id)) }) }
  if (path.endsWith('/_apis/wit/wiql')) {
    const query = JSON.parse(request.postData() ?? '{}').query ?? ''
    const parents = (/\[System\.Parent\] IN \(([\d,]+)\)/.exec(query)?.[1] ?? '').split(',').map(Number), after = Number(/\[System\.Id\] > (\d+)/.exec(query)?.[1] ?? 0)
    return json({ workItems: world.filter((item) => parents.includes(item.fields['System.Parent']) && item.id > after).map((item) => ({ id: item.id })) })
  }
  if (path.endsWith('/_apis/wit/classificationnodes/iterations')) return json(tree())
  const found = /\/_apis\/wit\/workItems\/(\d+)\/comments$/.exec(path)
  if (found) { const list = comments[Number(found[1])] ?? []; return json({ comments: list, count: list.length }) }
  return json({ value: [] })
}
const policy = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.roles['Scrum Master'].areas.push('insights'); value.members = { 'rita.gomez@example.com': ['Scrum Master'] }; return serializeAccess(value) }
// The template file in the mocked Storage, kept as bytes: none at first, saved with PUT, read raw.
function templateStore() {
  const store = { bytes: null }
  store.route = (route) => {
    const request = route.request(), accept = request.headers().accept ?? ''
    if (request.method() === 'PUT') { store.bytes = Buffer.from(JSON.parse(request.postData()).content, 'base64'); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: { sha: 'b'.repeat(40) }, commit: { html_url: 'https://github.com/example/storage/commit/2' } }) }) }
    if (request.method() === 'GET' && !store.bytes) return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ message: 'Not Found' }) })
    if (request.method() === 'GET' && /raw/.test(accept)) return route.fulfill({ status: 200, contentType: 'application/octet-stream', body: store.bytes })
    if (request.method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'file', name: 'pi-meeting-template.pptx', path: 'pi-meeting-template.pptx', size: store.bytes.length, encoding: 'none', content: '', sha: 'b'.repeat(40) }) })
    return route.fallback()
  }
  return store
}

test('TC-PIR-257: the Scrum Master uploads a template saved with other namespace prefixes — the Template check names the placeholders found on each slide, and Open PI Meeting shows the slides’ text with the Title’s first line in view', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start, meeting: withFeatureSlides }) } })
  const template = templateStore()
  const profile = { id: 'tw-check', url: 'https://dev.azure.com/example/Project/_backlogs/backlog/Team%20A/Features', reason: 'Time Writing', token: 'x'.repeat(52), role: 'time-tracking', creatorEmail: 'rita.gomez@example.com' }
  const { page, context, errors } = await openPage(app, { width: 1440, height: 900, init: ({ connection }) => {
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify([connection]))
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', 'rita.gomez@example.com')
  }, initArg: { connection: profile } })
  await context.route('https://api.github.com/**', gh.route)
  await context.route(/^https:\/\/api\.github\.com\/repos\/example\/storage\/contents\/pi-meeting-template\.pptx/, template.route)
  await context.route('https://dev.azure.com/**', fakeAzure)
  const guide = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(guide, () => guide.getByRole('button', { name: 'Close', exact: true }).last().click())
  await page.reload()
  await page.locator('.sidebar nav').waitFor()

  // Admin → Feature & PI setup → PI Review form → Meeting template: upload the template; the Template check appears.
  await navigate(page, 'PI Review setup')
  const tab = page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'PowerPoint template' })
  if (await tab.count()) await tab.click()
  const panel = page.locator('article.pir-deck-template')
  await panel.getByText('None: Download .pptx, Conduct PI Meeting (and its copy in Git) and Open PI Meeting use the built-in look').waitFor()
  await panel.locator('input[type="file"]').setInputFiles({ name: 'team-template.pptx', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', buffer: Buffer.from(syntheticDeckTemplate({ variant: 'titleSizes+prefix' })) })
  await panel.getByText(/^In Storage \(\d+ KB\), pi-meeting-template\.pptx in example\/storage$/).waitFor()
  const check = page.locator('article', { has: page.getByRole('heading', { name: 'Template check' }) })
  const feature = check.locator('tr', { has: page.getByRole('cell', { name: 'Feature', exact: true }) })
  await feature.getByRole('cell', { name: /\{FeatureTitle\}/ }).waitFor()
  await check.getByText('4 template slides').waitFor()
  for (const [role, slide] of [['Title', '1'], ['Person divider', '2'], ['Feature', '3'], ['Closing', '5']]) {
    const row = check.locator('tr', { has: page.getByRole('cell', { name: role, exact: true }) })
    await row.getByRole('cell', { name: slide, exact: true }).first().waitFor()
    await row.getByRole('cell', { name: /Prefixes: d: \(DrawingML\), pr: \(PresentationML\)/ }).waitFor()
  }
  const title = check.locator('tr', { has: page.getByRole('cell', { name: 'Title', exact: true }) })
  await title.getByRole('cell', { name: /\{PITitle\}.*\{ScrumMaster\}/ }).waitFor()
  await title.getByRole('cell', { name: '{Mystery}', exact: true }).waitFor()
  assert.equal(await check.getByText('No text was found', { exact: false }).count(), 0, 'every slide has text')
  assert.doesNotMatch(await check.innerText(), /Program Increment|Synthetic Review Line|Thank you|Scrum Master Rita/, 'the slides’ own text is never shown')
  await shot(check, 'pi-template-check')

  // Open PI Meeting: the Title's two lines (20 pt and 48 pt) both in view, the Feature slide's text.
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/201"]').waitFor()
  await clickMeeting(page.getByRole('button', { name: 'Open PI Meeting', exact: true }))
  const dialog = page.getByRole('dialog', { name: /^PI Review Meeting — PI 2026\.4 · / })
  const counter = dialog.locator('.pir-deck-counter')
  await counter.filter({ hasText: /^1 \/ \d+$/ }).waitFor()
  const total = Number((await counter.innerText()).split(' / ')[1])
  const first = dialog.locator(`.pir-deck-slide[aria-label^="1 of ${total}: "]`)
  await first.locator('section.slide').waitFor()
  const lines = await first.evaluate((host) => {
    const section = host.shadowRoot.querySelector('section.slide'), box = section.getBoundingClientRect()
    return [...section.querySelectorAll('span')].filter((span) => /Program Increment|Synthetic Review Line/.test(span.textContent)).map((span) => { const rect = span.getBoundingClientRect(); return { text: span.textContent, inView: rect.top >= box.top && rect.bottom <= box.bottom && rect.height > 0, size: Number.parseFloat(getComputedStyle(span).fontSize) } })
  })
  assert.equal(lines.length, 2, JSON.stringify(lines))
  assert.ok(lines.every((line) => line.inView), `both lines of the Title in view: ${JSON.stringify(lines)}`)
  assert.ok(lines[0].text.startsWith('Program Increment ') && lines[0].text.includes('PI 2026.4') && lines[0].size < lines[1].size, `the first line in its own, smaller size: ${JSON.stringify(lines)}`)
  let featureText = ''
  for (let at = 1; at <= total && !featureText; at += 1) {
    await counter.filter({ hasText: `${at} / ${total}` }).waitFor()
    const frame = dialog.locator(`.pir-deck-slide[aria-label^="${at} of ${total}: "]`)
    await frame.locator('section.slide').waitFor()
    if (/: #201 Lab rig upgrade$/.test(await frame.getAttribute('aria-label') ?? '')) featureText = await frame.evaluate((host) => host.shadowRoot.querySelector('section.slide').innerText.replace(/\s+/g, ' '))
    else if (at < total) await dialog.getByRole('button', { name: 'Next', exact: true }).click()
  }
  for (const text of ['#201 Lab rig upgrade', 'Tools · Rita Gomez', 'Calibrate first', 'Vendor late']) assert.ok(featureText.includes(text), `${text} on the Feature slide: ${featureText}`)
  await shot(dialog, 'pi-template-check-deck')
  assert.deepEqual(errors, [])
  await context.close()
})
