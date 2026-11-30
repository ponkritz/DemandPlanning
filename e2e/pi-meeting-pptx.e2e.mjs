import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { navigate, openPage, startApp } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { syntheticDeckTemplate } from './deckTemplate.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'
import { buildReviewComment } from '../src/piReviewPost.ts'
import { builtInFormSetup, serializePiFormSetup } from '../src/piReviewSetup.ts'
import { serializeCustomStreams } from '../src/customStreams.ts'
import { unzip } from '../src/xlsx.ts'

// The PI Review Meeting as a PowerPoint deck in the team's template (PIR-110…PIR-118; TC-PIR-119 UAT; PIR-158…PIR-165:
// TC-PIR-167 UAT) against a mocked
// GitHub (access.json, the PI Review form setup with two groups and the Org name; the template file kept as bytes) and a
// fake dev.azure.com (the Time Writing fetch, the iteration tree, the Discussions). Rita Gomez is the Scrum Master ("PI
// Review: set up the review form"). Synthetic data and a generated template only; every step waits for what it needs.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const dayFromToday = (offset) => { const now = new Date(); return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset)).toISOString().slice(0, 10) }
const start = dayFromToday(-65), end = dayFromToday(25)
const rita = { displayName: 'Rita Gomez', uniqueName: 'rita.gomez@example.com' }, ken = { displayName: 'Ken Ito', uniqueName: 'ken.ito@example.com' }
const pi = 'Project\\PI 2026.4'
const raw = (id, type, title, iterationPath, parent, fields = {}) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Project', 'System.WorkItemType': type, 'System.Title': title, 'System.State': 'Active', 'System.AreaPath': 'Project\\Quality', 'System.IterationPath': iterationPath, 'System.AssignedTo': rita, 'System.CreatedDate': `${dayFromToday(-50)}T08:00:00Z`, ...(parent ? { 'System.Parent': parent } : {}), ...fields } })
const world = () => [
  raw(100, 'Epic', 'Tools', 'Project'), raw(110, 'Epic', 'Audits', 'Project'),
  raw(201, 'Feature', 'Lab rig upgrade', pi, 100), raw(202, 'Feature', 'Fixture library refresh', pi, 100, { 'System.AssignedTo': ken }),
  raw(211, 'Feature', 'Supplier audit pack', pi, 110, { 'System.AssignedTo': ken }), raw(213, 'Feature', 'Audit checklist', pi, 110),
]
const span = (from, to) => ({ startDate: `${from}T00:00:00Z`, finishDate: `${to}T00:00:00Z` })
const node = (path, children = [], attributes) => ({ name: path.split('\\').at(-1) || 'Project', path: `\\Project\\Iteration${path ? `\\${path}` : ''}`, ...(attributes ? { attributes } : {}), children })
const tree = () => node('', [node('PI 2026.4', [], span(start, end))])
const review = (id, offset, form, author = rita) => ({ id, text: buildReviewComment({ struggles: 'None', move: 'No', moveReason: '', movePi: 'PI 2027.1', remarks: '', reviewedPi: 'PI 2026.4', ...form }), createdBy: author, createdDate: `${dayFromToday(offset)}T10:00:00Z` })
const comments = {
  201: [review(11, -5, { learnings: 'Calibrate first', struggles: 'Vendor was late', mode: 'Discuss during Meeting' })],
  202: [review(21, -4, { learnings: 'Book the rig early', mode: 'Offline Review', move: 'Yes', moveReason: 'Rig late' }, ken)],
  211: [review(31, -3, { learnings: 'Plan sooner', mode: 'Offline Review' }, ken)],
}
function fakeAzure(route) {
  const request = route.request(), url = new URL(request.url()), path = decodeURIComponent(url.pathname)
  const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
  const items = world()
  if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Project\\Quality', includeChildren: true }] })
  if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: items.filter((item) => item.fields['System.WorkItemType'] === 'Epic').map((item) => ({ target: { id: item.id } })) })
  if (path.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: items.filter((item) => ids.includes(item.id)) }) }
  if (path.endsWith('/_apis/wit/wiql')) {
    const query = JSON.parse(request.postData() ?? '{}').query ?? ''
    const parents = (/\[System\.Parent\] IN \(([\d,]+)\)/.exec(query)?.[1] ?? '').split(',').map(Number), after = Number(/\[System\.Id\] > (\d+)/.exec(query)?.[1] ?? 0)
    return json({ workItems: items.filter((item) => parents.includes(item.fields['System.Parent']) && item.id > after).map((item) => ({ id: item.id })) })
  }
  if (path.endsWith('/_apis/wit/classificationnodes/iterations')) return json(tree())
  if (/\/_apis\/wit\/workItems\/\d+\/updates$/.test(path)) return json({ count: 0, value: [] })
  const found = /\/_apis\/wit\/workItems\/(\d+)\/comments$/.exec(path)
  if (found) { const list = comments[Number(found[1])] ?? []; return json({ comments: list, count: list.length }) }
  return json({ value: [] })
}
const policy = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; if (!value.roles['Scrum Master'].areas.includes('insights')) value.roles['Scrum Master'].areas.push('insights'); value.members = { 'rita.gomez@example.com': ['Scrum Master'] }; return serializeAccess(value) }
// The template file in the mocked Storage, kept as bytes (the shared fake keeps text files): read raw, its version id,
// saved with PUT (base64). Every other request goes on to the shared fake.
function templateStore() {
  const store = { bytes: null, puts: 0 }
  store.route = (route) => {
    const request = route.request(), accept = request.headers().accept ?? ''
    if (request.method() === 'PUT') { store.bytes = Buffer.from(JSON.parse(request.postData()).content, 'base64'); store.puts += 1; return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: { sha: 'a'.repeat(40) }, commit: { html_url: 'https://github.com/example/storage/commit/1' } }) }) }
    if (request.method() === 'GET' && !store.bytes) return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ message: 'Not Found' }) })
    if (request.method() === 'GET' && /raw/.test(accept)) return route.fulfill({ status: 200, contentType: 'application/octet-stream', body: store.bytes })
    if (request.method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'file', name: 'pi-meeting-template.pptx', path: 'pi-meeting-template.pptx', size: store.bytes.length, encoding: 'none', content: '', sha: 'a'.repeat(40) }) })
    return route.fallback()
  }
  return store
}
const shots = process.env.PI_PPTX_SHOTS
const shot = async (target, name) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await target.screenshot({ path: `${shots}/${name}.png` }) }
const texts = (xml) => [...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((match) => match[1])

test('TC-PIR-119: the Scrum Master uploads the team’s PowerPoint template (an unknown placeholder named) and downloads the PI Review Meeting as .pptx — Title, person divider and Feature slides from the template with the placeholders filled, the other slides as tables, n / N and the Org name', async () => {
  const form = { ...JSON.parse(serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start })), schema: 2, meeting: { orgName: 'Example Quality Org', piTitle: 'PI {PI} Review', teams: [{ name: 'Quality Tools', short: 'QTL', epics: [100] }, { name: 'Platform Services', short: 'PLS', epics: [110] }] } }
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': `${JSON.stringify(form, null, 2)}\n` } })
  const template = templateStore()
  const profile = { id: 'tw-pptx', url: 'https://dev.azure.com/example/Project/_backlogs/backlog/Team%20A/Features', reason: 'Time Writing', token: 'x'.repeat(52), role: 'time-tracking', creatorEmail: 'rita.gomez@example.com' }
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
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/213"]').waitFor()

  // Admin → Feature & PI setup → PI Review form → Meeting template: none yet; the placeholders listed.
  await navigate(page, 'Feature & PI setup')
  const tab = page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'PI Review form' })
  if (await tab.count()) await tab.click()
  const panel = page.locator('article.pir-deck-template')
  await panel.getByText('None: Download .pptx uses the built-in layout').waitFor()
  await panel.getByText('Slide 1: Title · slide 2: person divider · slide 3: Feature slide · last slide (of more than three): closing slide').waitFor()
  const reference = page.locator('article', { has: page.getByRole('heading', { name: 'Template placeholders' }) })
  for (const name of ['{OrgName}', '{ScrumMaster}', '{SlideNo}', '{GroupName}', '{FeatureTitle}', '{Learnings}', '{Struggles}']) await reference.getByRole('cell', { name, exact: true }).waitFor()
  // Upload a synthetic template: saved to Storage, the unknown placeholder named.
  const bytes = syntheticDeckTemplate()
  await panel.locator('input[type="file"]').setInputFiles({ name: 'team-template.pptx', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', buffer: Buffer.from(bytes) })
  await panel.getByText(/^In Storage \(\d+ KB\), pi-meeting-template\.pptx in example\/storage$/).waitFor()
  await panel.getByText('Unknown placeholders, left as written: {Mystery}.', { exact: false }).waitFor()
  assert.equal(template.puts, 1)
  assert.deepEqual(new Uint8Array(template.bytes), bytes, 'the file saved as uploaded')
  await panel.getByRole('button', { name: 'Remove template' }).waitFor()
  await shot(panel, 'pi-pptx-1-template-panel')
  await panel.getByRole('button', { name: 'Replace template…' }).or(panel.getByText('Replace template…')).first().waitFor()

  // PI Review → Download .pptx.
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/213"]').waitFor()
  await shot(page.getByRole('button', { name: 'Download .pptx', exact: true }).locator('..'), 'pi-pptx-2-page-actions')
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download .pptx', exact: true }).click()])
  assert.match(download.suggestedFilename(), /^PI-Review-Meeting-PI-2026\.4-.*\.pptx$/)
  const files = await unzip(new Uint8Array(readFileSync(await download.path())))
  const decoder = new TextDecoder(), read = (path) => decoder.decode(files.get(path))
  const count = [...read('ppt/presentation.xml').matchAll(/<p:sldId /g)].length
  const slides = Array.from({ length: count }, (_, at) => read(`ppt/slides/slide${at + 1}.xml`))
  assert.match(texts(slides[0]).join('|'), /^PI 2026\.4 Review\|Example Quality Org · QMS {2}· \{Mystery\}\|Author: {2}· Dept: {2}· \d{1,2} \w{3} \d{4}\|Scrum Master $/, 'the Title from slide 1: placeholders filled, the unknown one as written')
  const all = slides.map((xml) => texts(xml).join('|'))
  const known = /\{(OrgName|PI|PITitle|QMS|Author|ScrumMaster|Dept|Date|SlideNo|SlideCount|GroupName|GroupShort|InThePI|Created|Closed|CarriedForward|FeatureId|FeatureTitle|Epic|ProductOwner|AssignedTo|State|MoveToNextPI|ReviewMode|Learnings|Struggles|Remarks|Team|ReviewedBy)\}/
  assert.ok(all.every((value) => !known.test(value)), 'no known placeholder left')
  // PIR-158, PIR-159: a divider per person from slide 2 (a template written for the Group divider: {GroupName} is the
  // person), then their Feature slides.
  const groupAt = all.findIndex((value) => value.startsWith('Group Ken Ito ()'))
  assert.ok(groupAt > 0, 'Ken Ito’s divider from slide 2')
  assert.match(all[groupAt], new RegExp(`In the PI 2 · .*\\|${groupAt + 1} of ${count}$`))
  assert.match(all[groupAt + 1], /^#202 Fixture library refresh\|Tools · Ken Ito · Active · PO \|Book the rig early\|/, 'Ken Ito’s Features after his divider')
  assert.match(all[groupAt + 2], /^#211 Supplier audit pack\|Audits · Ken Ito · /)
  assert.ok(all[groupAt + 3].startsWith('Group Rita Gomez ()'), 'then Rita Gomez’s divider')
  assert.match(all[groupAt + 4], /^#201 Lab rig upgrade\|Tools · Rita Gomez · Active · PO \|Calibrate first\|Vendor was late\|/)
  assert.match(slides[groupAt + 4], /<a:fld [^>]*type="slidenum">[\s\S]*<a:t> \/ \d+<\/a:t>[\s\S]*<a:t>Example Quality Org<\/a:t>/, 'n / N and the Org name in the layout’s footer')
  const summary = slides.find((xml) => /<a:t>Summary by Epic<\/a:t>/.test(xml))
  assert.match(summary, /<a:tbl>/, 'the other slides: native tables')
  assert.ok(!all.some((value) => value.includes('Ignored extra slide')), 'slide 4 of the template is not used')
  assert.equal(all.at(-1), 'Thank you · Example Quality Org · PI 2026.4', 'PIR-160: the template’s last slide closes the deck')
  assert.doesNotMatch(all.join('|'), /@example\.com/, 'no e-mail address in the deck')
  assert.deepEqual(errors, [])
  await context.close()
})

// PIR-158…PIR-165 (TC-PIR-167 UAT): the product owner's deck of 30 Nov 2026 — the title slide with {ScrumMaster}, the
// Feature slides grouped per Assigned To (a divider per person), one Releases per Epic slide per Epic by group, and the
// template's last slide as the closing slide; the HTML deck in the same order. Git holds the custom stream "Platform"
// ticked for the meeting but not connected, so each Epic's slide shows "—" with the reason.
test('TC-PIR-167: the Scrum Master builds the PI Review Meeting with sections per Assigned To, Releases per Epic and the template’s closing slide — the HTML deck and the .pptx in the same order, {ScrumMaster} filled', async () => {
  const form = { ...JSON.parse(serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start })), schema: 2, meeting: { orgName: 'Example Quality Org', piTitle: 'Program Increment {PI}', qms: 'Review Meeting – QMS 0025', author: 'Rita Gomez', streams: ['Platform'], teams: [{ name: 'Quality Tools', short: 'QTL', epics: [100] }, { name: 'Platform Services', short: 'PLS', epics: [110] }] } }
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': `${JSON.stringify(form, null, 2)}\n`, 'custom-streams.json': serializeCustomStreams([{ name: 'Platform', rule: 'dp', fuzzy: false, epics: [100] }]) } })
  const template = templateStore()
  const profile = { id: 'tw-pptx', url: 'https://dev.azure.com/example/Project/_backlogs/backlog/Team%20A/Features', reason: 'Time Writing', token: 'x'.repeat(52), role: 'time-tracking', creatorEmail: 'rita.gomez@example.com' }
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

  // The template of five slides: slide 4 ignored, slide 5 the closing slide — said after the upload.
  await navigate(page, 'Feature & PI setup')
  const tab = page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'PI Review form' })
  if (await tab.count()) await tab.click()
  const panel = page.locator('article.pir-deck-template')
  await panel.getByText('None: Download .pptx uses the built-in layout').waitFor()
  await panel.locator('input[type="file"]').setInputFiles({ name: 'team-template.pptx', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', buffer: Buffer.from(syntheticDeckTemplate()) })
  await panel.getByText(/^In Storage \(\d+ KB\), pi-meeting-template\.pptx in example\/storage$/).waitFor()
  await panel.getByText('Slide 4 is ignored; slide 5 is the closing slide.', { exact: false }).waitFor()

  // Conduct PI Meeting: the HTML deck — a divider per person (name order), their Feature slides, then one Releases per
  // Epic slide per Epic in the groups' order.
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/213"]').waitFor()
  const [htmlDownload] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Conduct PI Meeting', exact: true }).click()])
  const html = readFileSync(await htmlDownload.path(), 'utf8')
  const deck = [...html.matchAll(/<section class="slide slide-([\w-]+)"[^>]*aria-label="\d+ of \d+: ([^"]*)">\s*<header[^>]*><p class="eyebrow">([^<]*)<\/p>/g)].map((found) => ({ kind: found[1], title: found[2], eyebrow: found[3] }))
  const sections = deck.filter((slide) => ['team', 'discuss', 'reviewed', 'epic-releases'].includes(slide.kind)).map((slide) => `${slide.title} · ${slide.eyebrow}`)
  assert.deepEqual(sections, [
    'Ken Ito · ASSIGNED TO · 1 OF 2', '#202 Fixture library refresh · QTL · REVIEWED · TOOLS · 1 OF 1', '#211 Supplier audit pack · PLS · REVIEWED · AUDITS · 1 OF 1',
    'Rita Gomez · ASSIGNED TO · 2 OF 2', '#201 Lab rig upgrade · QTL · DISCUSS DURING MEETING · 1 OF 1',
    'Tools (#100) · RELEASES PER EPIC · QUALITY TOOLS (QTL)', 'Audits (#110) · RELEASES PER EPIC · PLATFORM SERVICES (PLS)',
  ])
  const epicSlide = /<section class="slide slide-epic-releases"[^>]*aria-label="\d+ of \d+: Tools \(#100\)">[\s\S]*?<\/section>/.exec(html)[0]
  assert.match(epicSlide, /Average per Epic<\/dt><dd><strong>—<\/strong>/, 'no release: "—"')
  assert.match(epicSlide, /Not read: Platform: No Release Details data/, 'with the reason')
  assert.match(epicSlide, /Average per Epic = the Epic’s hours in the PI/, 'the formula in the note')

  // Download .pptx: the same order; {ScrumMaster} on the title; the Epic slides as native slides; the closing slide last.
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download .pptx', exact: true }).click()])
  const files = await unzip(new Uint8Array(readFileSync(await download.path())))
  const decoder = new TextDecoder(), read = (path) => decoder.decode(files.get(path))
  const count = [...read('ppt/presentation.xml').matchAll(/<p:sldId /g)].length
  const all = Array.from({ length: count }, (_, at) => texts(read(`ppt/slides/slide${at + 1}.xml`)).join('|'))
  assert.match(all[0], /^Program Increment 2026\.4\|Example Quality Org · QMS Review Meeting – QMS 0025 · \{Mystery\}\|Author: Rita Gomez · Dept: {2}· \d{1,2} \w{3} \d{4}\|Scrum Master Rita Gomez$/)
  const ken = all.findIndex((value) => value.startsWith('Group Ken Ito ()')), rita = all.findIndex((value) => value.startsWith('Group Rita Gomez ()'))
  assert.ok(ken > 0 && rita === ken + 3, 'Ken Ito’s divider, his two Features, then Rita Gomez’s divider')
  const tools = all.findIndex((value) => value.startsWith('Tools (#100)|RELEASES PER EPIC · QUALITY TOOLS (QTL)'))
  assert.ok(tools > rita, 'Releases per Epic after the Feature slides')
  assert.ok(all[tools + 1].startsWith('Audits (#110)|RELEASES PER EPIC · PLATFORM SERVICES (PLS)'))
  assert.match(all[tools], /Average per Epic\|—\|/)
  assert.equal(all.at(-1), 'Thank you · Example Quality Org · PI 2026.4', 'the template’s last slide closes the deck')
  assert.ok(!all.some((value) => value.includes('Ignored extra slide')))
  assert.doesNotMatch(all.join('|'), /@example\.com/, 'no e-mail address in the deck')
  assert.deepEqual(errors, [])
  await context.close()
})
