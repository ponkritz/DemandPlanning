import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { navigate, openPage, startApp, clickMeeting, classicMeeting } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { syntheticDeckTemplate } from './deckTemplate.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'
import { buildReviewComment } from '../src/piReviewPost.ts'
import { builtInFormSetup, serializePiFormSetup } from '../src/piReviewSetup.ts'
import { serializeCustomStreams } from '../src/customStreams.ts'
import { unzip } from '../src/xlsx.ts'
import { slideKeys, slideTitles } from '../src/piMeetingActions.ts'

// The PI Review Meeting as a PowerPoint deck in the team's template (PIR-110…PIR-118; TC-PIR-119 UAT; PIR-158…PIR-165:
// TC-PIR-167 UAT) against a mocked
// GitHub (access.json, the PI Review form setup with two groups and the Org name; the template file kept as bytes) and a
// fake dev.azure.com (the Time Writing fetch, the iteration tree, the Discussions). Rita Gomez is the Scrum Master ("PI
// Review: set up the review form"). Synthetic data and a generated template only; every step waits for what it needs.
// PIR-260: the team's action slides of the whole deck (pi-meeting-actions.e2e.mjs) left out of the meeting's own order.
const actionTitles = slideKeys.map((key) => slideTitles[key].question)
const ownSlide = (title) => !actionTitles.includes(title.replace(/ \(\d+ of \d+\)$/, '').replace(/ · .*$/, ''))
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
  raw(201, 'Feature', 'Lab rig upgrade', pi, 100, { 'System.Tags': 'Quality; On Hold', 'System.Description': '<p>Feature DoD: Signed &amp; verified</p><p>Calibrate &lt;rig&gt;.</p>' }),
  raw(202, 'Feature', 'Fixture library refresh', pi, 100, { 'System.AssignedTo': ken, 'System.Description': '<p>Replace fixtures.</p>' }),
  raw(211, 'Feature', 'Supplier audit pack', pi, 110, { 'System.AssignedTo': ken }), raw(213, 'Feature', 'Audit checklist', pi, 110),
]
const span = (from, to) => ({ startDate: `${from}T00:00:00Z`, finishDate: `${to}T00:00:00Z` })
const node = (path, children = [], attributes) => ({ name: path.split('\\').at(-1) || 'Project', path: `\\Project\\Iteration${path ? `\\${path}` : ''}`, ...(attributes ? { attributes } : {}), children })
const tree = () => node('', [node('PI 2026.4', [], span(start, end))])
const review = (id, offset, form, author = rita) => ({ id, text: buildReviewComment({ struggles: 'None', move: 'No', moveReason: '', movePi: 'PI 2027.1', remarks: '', reviewedPi: 'PI 2026.4', ...form }), createdBy: author, createdDate: `${dayFromToday(offset)}T10:00:00Z` })
const comments = {
  201: [review(11, -5, { learnings: 'Calibrate first', struggles: 'Vendor was late', mode: 'Discuss during Meeting' })],
  202: [review(21, -4, { learnings: 'Book the rig early', mode: '', move: 'Yes', moveReason: 'Rig & parts late' }, ken)],
  211: [review(31, -3, { learnings: 'Plan sooner', mode: '' }, ken)],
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
// PIR-198: more — further members (e.g. Ken Ito as a second Scrum Master for the title slide).
const policy = (more = {}) => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; if (!value.roles['Scrum Master'].areas.includes('insights')) value.roles['Scrum Master'].areas.push('insights'); value.members = { 'rita.gomez@example.com': ['Scrum Master'], ...more }; return serializeAccess(value) }
// The template file in the mocked Storage, kept as bytes (the shared fake keeps text files): read raw, its version id,
// saved with PUT (base64), removed with DELETE. Every other request goes on to the shared fake.
function templateStore() {
  const store = { bytes: null, puts: 0, deletes: 0 }
  store.route = (route) => {
    const request = route.request(), accept = request.headers().accept ?? ''
    // TC-PIR-248: Remove template deletes the file.
    if (request.method() === 'DELETE') { store.bytes = null; store.deletes += 1; return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ commit: { html_url: 'https://github.com/example/storage/commit/2' } }) }) }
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
  const form = { ...JSON.parse(serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start })), schema: 2, meeting: { hiddenSlides: ['group-flow', 'closure'], orgName: 'Example Quality Org', piTitle: 'PI {PI} Review', teams: [{ name: 'Quality Tools', short: 'QTL', epics: [100] }, { name: 'Platform Services', short: 'PLS', epics: [110] }] } }
  const gh = fakeGitHub({ files: { 'access.json': policy({ 'ken.ito@example.com': ['Scrum Master'] }), 'pi-review-form.json': `${JSON.stringify(form, null, 2)}\n` } })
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
  await navigate(page, 'PI Review setup')
  const tab = page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'PowerPoint template' })
  if (await tab.count()) await tab.click()
  const panel = page.locator('article.pir-deck-template')
  await panel.getByText('None: Download .pptx, Conduct PI Meeting (and its copy in Git) and Open PI Meeting use the built-in look').waitFor()
  await panel.getByText('Slide 1: Title · slide 2: person divider · slide 3: Feature slide · last slide (of more than three): closing slide').waitFor()
  const reference = page.locator('article', { has: page.getByRole('heading', { name: 'Template placeholders' }) })
  for (const name of ['{OrgName}', '{ScrumMaster}', '{SlideNo}', '{GroupName}', '{FeatureTitle}', '{FeatureDescription}', '{DefinitionOfDone}', '{ExpectedStatusAtPIClosure}', '{ReasonForNotCompletingFeature}', '{Learnings}', '{Struggles}']) await reference.getByRole('cell', { name, exact: true }).waitFor()
  // Upload a synthetic template: saved to Storage, the unknown placeholder named. TC-PIR-230 (KB-220): with the keyboard
  // only — Tab from the panel's ⓘ reaches Upload template… (the panel's action) and Enter opens the file picker.
  // The file chooser is listened for before the keys are pressed (its interception is set up asynchronously).
  const bytes = syntheticDeckTemplate({ featureTexts: true }), choosing = page.waitForEvent('filechooser')
  await panel.locator('.panel-heading h2 button').focus()
  await page.keyboard.press('Tab')
  await panel.locator('.panel-heading > button:focus', { hasText: 'Upload template…' }).waitFor()
  await page.keyboard.press('Enter')
  const chooser = await choosing
  await chooser.setFiles({ name: 'team-template.pptx', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', buffer: Buffer.from(bytes) })
  await panel.getByText(/^In Storage \(\d+ KB\), pi-meeting-template\.pptx in example\/storage$/).waitFor()
  await panel.getByText('Unknown placeholders, left as written: {Mystery}.', { exact: false }).waitFor()
  assert.equal(template.puts, 1)
  assert.deepEqual(new Uint8Array(template.bytes), bytes, 'the file saved as uploaded')
  await panel.getByRole('button', { name: 'Remove template' }).waitFor()
  await shot(panel, 'pi-pptx-1-template-panel')
  await panel.getByRole('button', { name: 'Replace template…', exact: true }).waitFor()

  // PI Review → Download .pptx.
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/213"]').waitFor()
  await shot(page.getByRole('button', { name: 'Download .pptx', exact: true }).locator('..'), 'pi-pptx-2-page-actions')
  const [download] = await Promise.all([page.waitForEvent('download'), clickMeeting(page.getByRole('button', { name: 'Download .pptx', exact: true }))])
  assert.match(download.suggestedFilename(), /^PI-Review-Meeting-PI-2026\.4-.*\.pptx$/)
  const files = await unzip(new Uint8Array(readFileSync(await download.path())))
  const decoder = new TextDecoder(), read = (path) => decoder.decode(files.get(path))
  const count = [...read('ppt/presentation.xml').matchAll(/<p:sldId /g)].length
  const slides = Array.from({ length: count }, (_, at) => read(`ppt/slides/slide${at + 1}.xml`))
  assert.match(texts(slides[0]).join('|'), /^PI 2026\.4 Review\|Example Quality Org · QMS {2}· \{Mystery\}\|Author: {2}· Dept: {2}· \d{1,2} \w{3} \d{4}\|Scrum Master Ken Ito, Rita Gomez$/, 'the Title from slide 1: placeholders filled ({ScrumMaster}: the two Scrum Masters, PIR-198), the unknown one as written')
  const all = slides.map((xml) => texts(xml).join('|'))
  const known = /\{(OrgName|PI|PITitle|QMS|Author|ScrumMaster|Dept|Date|SlideNo|SlideCount|GroupName|GroupShort|InThePI|Created|Closed|CarriedForward|FeatureId|FeatureTitle|FeatureDescription|DefinitionOfDone|ExpectedStatusAtPIClosure|ReasonForNotCompletingFeature|Epic|ProductOwner|AssignedTo|State|MoveToNextPI|ReviewMode|Learnings|Struggles|Remarks|Team|ReviewedBy)\}/
  assert.ok(all.every((value) => !known.test(value)), 'no known placeholder left')
  // PIR-158, PIR-159: a divider per person from slide 2 (a template written for the Group divider: {GroupName} is the
  // person), then their Feature slides.
  const groupAt = all.findIndex((value) => value.startsWith('Group Ken Ito ()'))
  assert.ok(groupAt > 0, 'Ken Ito’s divider from slide 2')
  assert.match(all[groupAt], new RegExp(`In the PI 2 · .*\\|${groupAt + 1} of ${count}$`))
  assert.match(all[groupAt + 1], /^#202 Fixture library refresh\|#100 Tools · Ken Ito · Active · PO \|Book the rig early\|/, 'Ken Ito’s Features after his divider')
  assert.match(all[groupAt + 2], /^#211 Supplier audit pack\|#110 Audits · Ken Ito · /)
  assert.ok(all[groupAt + 3].startsWith('Group Rita Gomez ()'), 'then Rita Gomez’s divider')
  assert.match(all[groupAt + 4], /^#201 Lab rig upgrade\|#100 Tools · Rita Gomez · Active · PO \|Calibrate first\|Vendor was late\|/)
  // PIR-196, PIR-197 (changed 1 Dec 2026): the Feature's own texts, the expected status and the move reason from the data.
  assert.match(all[groupAt + 1], /Description: Replace fixtures\.\|DoD: \|Expected status: Not completed\|Reason: Rig &amp; parts late/)
  assert.match(all[groupAt + 4], /Description: Calibrate &lt;rig&gt;\.\|DoD: Signed &amp; verified\|Expected status: On Hold\|Reason: (\||$)/)
  assert.match(all[groupAt + 2], /Description: \|DoD: \|Expected status: \|Reason: (\||$)/)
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
  const form = { ...JSON.parse(serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start })), schema: 2, meeting: { hiddenSlides: ['group-flow', 'closure'], orgName: 'Example Quality Org', piTitle: 'Program Increment {PI}', qms: 'Review Meeting – QMS 0025', author: 'Rita Gomez', streams: ['Platform'], teams: [{ name: 'Quality Tools', short: 'QTL', epics: [100] }, { name: 'Platform Services', short: 'PLS', epics: [110] }] } }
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
  await navigate(page, 'PI Review setup')
  const tab = page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'PowerPoint template' })
  if (await tab.count()) await tab.click()
  const panel = page.locator('article.pir-deck-template')
  await panel.getByText('None: Download .pptx, Conduct PI Meeting (and its copy in Git) and Open PI Meeting use the built-in look').waitFor()
  await panel.locator('input[type="file"]').setInputFiles({ name: 'team-template.pptx', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', buffer: Buffer.from(syntheticDeckTemplate()) })
  await panel.getByText(/^In Storage \(\d+ KB\), pi-meeting-template\.pptx in example\/storage$/).waitFor()
  await panel.getByText('Slide 4 is ignored; slide 5 is the closing slide.', { exact: false }).waitFor()

  // Conduct PI Meeting: the HTML deck — a divider per person (name order), their Feature slides, then one Releases per
  // Epic slide per Epic in the groups' order.
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/213"]').waitFor()
  const [htmlDownload] = await Promise.all([page.waitForEvent('download'), clickMeeting(page.getByRole('button', { name: 'Conduct PI Meeting', exact: true }))])
  const html = readFileSync(await htmlDownload.path(), 'utf8')
  // PIR-167: with the template in Storage the dividers and Feature slides are drawn from it (no eyebrow of the HTML deck).
  const deck = [...html.matchAll(/<section class="slide slide-([\w-]+)( tpl tpl-\w+)?"[^>]*aria-label="\d+ of \d+: ([^"]*)">\s*(?:<header[^>]*><p class="eyebrow">([^<]*)<\/p>)?/g)].map((found) => ({ kind: found[1], title: found[3], eyebrow: found[4] ?? (found[2] ?? '').replace(' tpl tpl-', 'template ') }))
  const sections = deck.filter((slide) => ['team', 'discuss', 'reviewed', 'epic-releases'].includes(slide.kind) && ownSlide(slide.title)).map((slide) => `${slide.title} · ${slide.eyebrow}`)
  // PIR-270, PIR-273: with groups a divider per group before its first person, as the deck's own slide (not the template's
  // slide 2); Platform Services' people were all shown under Quality Tools, so its divider ends the sections.
  assert.deepEqual(sections, [
    'Quality Tools · TEAM · 1 OF 2',
    'Ken Ito · template divider', '#202 Fixture library refresh · template feature', '#211 Supplier audit pack · template feature',
    'Rita Gomez · template divider', '#201 Lab rig upgrade · template feature',
    'Platform Services · TEAM · 2 OF 2',
    'Tools (#100) · RELEASES PER EPIC · QUALITY TOOLS (QTL)', 'Audits (#110) · RELEASES PER EPIC · PLATFORM SERVICES (PLS)',
  ])
  assert.match(deck.at(-1).title, /^Thank you · Example Quality Org · PI 2026\.4$/, 'PIR-160, PIR-171: the closing slide closes the HTML deck too')
  const epicSlide = /<section class="slide slide-epic-releases"[^>]*aria-label="\d+ of \d+: Tools \(#100\)">[\s\S]*?<\/section>/.exec(html)[0]
  assert.match(epicSlide, /Average per Epic<\/dt><dd><strong>—<\/strong>/, 'no release: "—"')
  assert.match(epicSlide, /Not read: Platform: No Release Details data/, 'with the reason')
  assert.match(epicSlide, /Average per Epic = the Epic’s hours in the PI/, 'the formula in the note')

  // Download .pptx: the same order; {ScrumMaster} on the title; the Epic slides as native slides; the closing slide last.
  const [download] = await Promise.all([page.waitForEvent('download'), clickMeeting(page.getByRole('button', { name: 'Download .pptx', exact: true }))])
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

// PIR-167…PIR-173 (TC-PIR-175 UAT): the template in the HTML deck — the Scrum Master uploads a template with a theme, a
// picture background on the Title, a gradient on the divider, the master's colour behind the Feature slide and a closing
// slide; Conduct PI Meeting draws those four kinds in the template's format (positions, fonts, colours, fixed text,
// placeholders filled) and puts the footer where the template's layout has it on every other slide. The file is opened
// in a browser page as it is (its own policy) and checked by its computed styles; every step waits for what it needs.
test('TC-PIR-175: the Scrum Master builds the HTML PI Review Meeting in the team’s template — Title, dividers, Feature slides and the closing slide in the template’s format, the template’s footer on the other slides', async () => {
  const form = { ...JSON.parse(serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start })), schema: 2, meeting: { hiddenSlides: ['group-flow', 'closure'], orgName: 'Example Quality Org', piTitle: 'Program Increment {PI}', author: 'Rita Gomez', teams: [{ name: 'Quality Tools', short: 'QTL', epics: [100] }, { name: 'Platform Services', short: 'PLS', epics: [110] }] } }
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

  await navigate(page, 'PI Review setup')
  const tab = page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'PowerPoint template' })
  if (await tab.count()) await tab.click()
  const panel = page.locator('article.pir-deck-template')
  await panel.getByText('None: Download .pptx, Conduct PI Meeting (and its copy in Git) and Open PI Meeting use the built-in look').waitFor()
  await panel.locator('input[type="file"]').setInputFiles({ name: 'team-template.pptx', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', buffer: Buffer.from(syntheticDeckTemplate({ look: true })) })
  await panel.getByText(/^In Storage \(\d+ KB\), pi-meeting-template\.pptx in example\/storage$/).waitFor()

  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/213"]').waitFor()
  const [htmlDownload] = await Promise.all([page.waitForEvent('download'), clickMeeting(page.getByRole('button', { name: 'Conduct PI Meeting', exact: true }))])
  await page.getByText(/slides, in the team template\)/).first().waitFor()
  const html = readFileSync(await htmlDownload.path(), 'utf8')
  assert.doesNotMatch(html, /<a:|<p:|@example\.com/, 'no template markup and no e-mail address in the file')

  // The file in a browser page of its own, as a person opens it.
  const deck = await context.newPage()
  await deck.setViewportSize({ width: 1280, height: 720 })
  await deck.setContent(html)
  const title = deck.locator('section.tpl-title')
  await title.locator('.tbg').waitFor({ state: 'attached' })
  const look = (locator, names) => locator.evaluate((element, list) => { const style = getComputedStyle(element); return Object.fromEntries(list.map((name) => [name, style.getPropertyValue(name)])) }, names)
  assert.match((await look(title.locator('.tbg'), ['background-image']))['background-image'], /^url\("data:image\/png;base64,/, 'the Title: the template’s picture background, from the file itself')
  await title.getByText('Program Increment 2026.4', { exact: true }).waitFor()
  await title.getByText('Scrum Master Rita Gomez', { exact: true }).waitFor()
  await title.getByText('Quality & Compliance · Fixed subtitle', { exact: true }).waitFor()
  assert.equal(await title.locator('footer').count(), 0, 'no footer on the Title')
  const divider = deck.locator('section.tpl-divider').first()
  assert.match((await look(divider.locator('.tbg'), ['background-image']))['background-image'], /^linear-gradient\((?:180deg, )?rgb\(31, 56, 100\)(?: 0%)?, rgb\(139, 30, 63\)(?: 100%)?\)$/, 'the divider: the template’s gradient')
  assert.equal((await look(divider.getByText('Group Ken Ito ()', { exact: true }), ['color'])).color, 'rgb(255, 255, 255)', 'its text readable on the dark gradient')
  const feature = deck.locator('section.tpl-feature', { hasText: '#201 Lab rig upgrade' })
  assert.equal((await look(feature.locator('.tbg'), ['background-color']))['background-color'], 'rgb(244, 241, 234)', 'the Feature slide: the master’s colour')
  const heading = feature.getByText('#201 Lab rig upgrade', { exact: true })
  const headingLook = await look(heading, ['font-family', 'color', 'font-weight'])
  assert.match(headingLook['font-family'], /^Georgia, system-ui/, 'the theme’s major font, the deck’s fonts after it')
  assert.equal(headingLook.color, 'rgb(139, 30, 63)')
  const box = await look(heading.locator('xpath=ancestor::div[contains(@class,"sh")][1]'), ['left', 'top', 'width'])
  assert.deepEqual(box, { left: '48px', top: '31.5px', width: '1184px' }, 'at the template’s place, scaled to the 16:9 slide')
  await feature.getByText('Calibrate first', { exact: true }).first().waitFor({ state: 'attached' })
  const closing = deck.locator('section.slide').last()
  assert.equal(await closing.getAttribute('class'), 'slide slide-closing tpl tpl-closing')
  assert.equal((await look(closing.locator('.tbg'), ['background-color']))['background-color'], 'rgb(31, 56, 100)')
  await closing.getByText('Thank you · Example Quality Org · PI 2026.4', { exact: true }).waitFor({ state: 'attached' })
  // Every other slide: the HTML deck's own look, the footer where the template's layout has its slide number.
  const summary = deck.locator('section.slide-summary').first()
  assert.equal(await summary.locator('header .eyebrow').count(), 1)
  const number = summary.locator('footer.tf .slide-number')
  assert.match(await number.textContent(), /^\d+ \/ \d+$/)
  assert.deepEqual(await look(number, ['left', 'top', 'text-align']), { left: '1049.9px', top: '671.9px', 'text-align': 'right' })
  assert.equal(await summary.locator('footer.tf .footer-org').textContent(), 'Example Quality Org')
  await deck.close()
  assert.deepEqual(errors, [])
  await context.close()
})

// PIR-110 (PM-35; TC-PIR-248): the Meeting template panel beyond the upload — a .pptm, a file over 10 MB and a broken file
// refused with the reason and nothing saved; Remove template asks first (Cancel keeps it); a newer template saved by
// someone else meanwhile is kept; with a Git token that can only read, the panel is read only with the reason.
test('TC-PIR-248: the Scrum Master’s refused templates, Remove template with its confirmation and a newer template kept; a read-only Git token cannot change the template', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start, meeting: classicMeeting() }) } })
  const template = templateStore(), state = { newer: false }
  const pptx = 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  async function setup({ readOnly = false } = {}) {
    const profile = { id: 'tw-pptx', url: 'https://dev.azure.com/example/Project/_backlogs/backlog/Team%20A/Features', reason: 'Time Writing', token: 'x'.repeat(52), role: 'time-tracking', creatorEmail: 'rita.gomez@example.com' }
    const opened = await openPage(app, { width: 1440, height: 900, init: ({ connection }) => {
      localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify([connection]))
      localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
      localStorage.setItem('demand-planning-git-token-v1', 'test-token')
      localStorage.setItem('demand-planning-work-email-v1', 'rita.gomez@example.com')
    }, initArg: { connection: profile } })
    const { page, context } = opened
    await context.route('https://api.github.com/**', gh.route)
    await context.route(/^https:\/\/api\.github\.com\/repos\/example\/storage\/contents\/pi-meeting-template\.pptx/, template.route)
    // Someone else's later save of the template: its commit carries a later save time (GIT-17).
    const newer = JSON.stringify([{ sha: 'c'.repeat(40), commit: { message: 'Replace PI Review Meeting template [saved 2099-01-01T00:00:00Z]', committer: { date: '2099-01-01T00:00:00Z' } } }])
    await context.route(/^https:\/\/api\.github\.com\/repos\/example\/storage\/commits\?path=pi-meeting-template\.pptx/, (route) => state.newer ? route.fulfill({ status: 200, contentType: 'application/json', body: newer }) : route.fallback())
    if (readOnly) await context.route(/^https:\/\/api\.github\.com\/repos\/example\/storage$/, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ permissions: { push: false } }) }))
    await context.route('https://dev.azure.com/**', fakeAzure)
    const guide = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
    await page.addLocatorHandler(guide, () => guide.getByRole('button', { name: 'Close', exact: true }).last().click())
    await page.reload()
    await page.locator('.sidebar nav').waitFor()
    await navigate(page, 'PI Review setup')
    const tab = page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'PowerPoint template' })
    if (await tab.count()) await tab.click()
    return { ...opened, panel: page.locator('article.pir-deck-template') }
  }
  const { page, context, errors, panel } = await setup()
  const none = 'None: Download .pptx, Conduct PI Meeting (and its copy in Git) and Open PI Meeting use the built-in look'
  await panel.getByText(none).waitFor()
  const input = panel.getByLabel('Upload a PI Review Meeting template (.pptx)', { exact: true })
  // The result of each upload is in Background jobs.
  const job = async (expected) => {
    await page.locator('.jobs-button').click()
    const jobs = page.getByRole('dialog', { name: 'Background jobs' })
    await jobs.getByText(expected).first().waitFor()
    await page.locator('.jobs-button').click()
    await jobs.waitFor({ state: 'detached' })
  }
  // Each upload once the previous one is done (the panel's action enabled again).
  const upload = async (name, buffer) => { await panel.locator('.panel-heading > button:enabled', { hasText: /^(Upload|Replace) template…$/ }).waitFor(); await input.setInputFiles({ name, mimeType: pptx, buffer }) }
  // Refused: a macro-enabled file, a file over 10 MB, a file that is not a PowerPoint file — nothing reaches Storage.
  await upload('team-template.pptm', Buffer.from(syntheticDeckTemplate()))
  await job('team-template.pptm is not saved: A macro-enabled file (.pptm) is refused: save it as a PowerPoint Presentation (.pptx).')
  await upload('huge.pptx', Buffer.alloc(10 * 1024 * 1024 + 1))
  await job('huge.pptx is larger than 10 MB.')
  await upload('broken.pptx', Buffer.from('not a PowerPoint file'))
  await job(/^broken\.pptx is not saved: /)
  assert.equal(template.puts, 0, 'nothing saved')
  await panel.getByText(none).waitFor()
  // A good template; Remove template asks first — Cancel keeps it, Remove template removes it from Storage.
  await upload('team-template.pptx', Buffer.from(syntheticDeckTemplate({ unknown: false })))
  await panel.getByText(/^In Storage \(\d+ KB\), pi-meeting-template\.pptx in example\/storage$/).waitFor()
  assert.equal(template.puts, 1)
  await panel.getByRole('button', { name: 'Remove template', exact: true }).click()
  const ask = page.getByRole('dialog', { name: 'Remove the meeting template?' })
  await ask.getByText('This removes pi-meeting-template.pptx from Storage (example/storage) for everyone.', { exact: false }).waitFor()
  await ask.getByRole('button', { name: 'Cancel', exact: true }).click()
  await ask.waitFor({ state: 'detached' })
  await panel.getByText(/^In Storage \(\d+ KB\)/).waitFor()
  assert.equal(template.deletes, 0, 'Cancel removes nothing')
  await panel.getByRole('button', { name: 'Remove template', exact: true }).click()
  await ask.getByRole('button', { name: 'Remove template', exact: true }).click()
  await ask.waitFor({ state: 'detached' })
  await panel.getByText(none).waitFor()
  assert.equal(template.deletes, 1)
  assert.equal(template.bytes, null)
  await job('Template removed from Storage: Download .pptx, Conduct PI Meeting (and its copy in Git) and Open PI Meeting use the built-in look.')
  // Uploaded again; then someone else saves a newer template: a replace from here keeps theirs and says so.
  await upload('team-template.pptx', Buffer.from(syntheticDeckTemplate({ unknown: false })))
  await panel.getByText(/^In Storage \(\d+ KB\)/).waitFor()
  assert.equal(template.puts, 2)
  state.newer = true
  await upload('other-template.pptx', Buffer.from(syntheticDeckTemplate({ look: true, unknown: false })))
  await job('Not replaced: a newer template saved by someone else is in Storage and is kept.')
  assert.equal(template.puts, 2, 'the newer template is not replaced')
  assert.deepEqual(errors, [])
  await context.close()

  // A Git token that can only read: the template is shown, but Replace and Remove are off, with the reason.
  const viewer = await setup({ readOnly: true })
  await viewer.panel.getByText(/^In Storage \(\d+ KB\), pi-meeting-template\.pptx in example\/storage$/).waitFor()
  await viewer.panel.getByText('View only: your Git token can read but not save.').first().waitFor()
  assert.equal(await viewer.panel.getByRole('button', { name: 'Replace template…', exact: true }).isDisabled(), true)
  assert.equal(await viewer.panel.getByRole('button', { name: 'Remove template', exact: true }).isDisabled(), true)
  assert.equal(template.puts, 2)
  assert.deepEqual(viewer.errors, [])
  await viewer.context.close()
})
