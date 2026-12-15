import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { openPage, startApp, clickMeeting } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { syntheticDeckTemplate } from './deckTemplate.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'
import { buildReviewComment } from '../src/piReviewPost.ts'
import { builtInFormSetup, serializePiFormSetup } from '../src/piReviewSetup.ts'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'
import { escapeHtml } from '../src/standaloneHtml.ts'
import { unzip, zipBytes } from '../src/xlsx.ts'

// M10-036 (KB-294; PIR-189, PIR-260; TC-PIR-319, TC-PIR-368): the PI Review Meeting on screen with hostile markup in a
// Feature title (from Azure DevOps), in the team template's text and — on the team's action slides — in the actions file
// in Git (team-written) and in an Action typed in Conduct. Each would run
// script if it became markup in the app's page (img onerror, svg onload, a javascript: link, a script element). No
// handler runs (a window flag stays unset and the page reports no blocked inline script), no slide holds an element or
// attribute that could run or load, and the slides show the text. Against a mocked GitHub (access.json, the form setup
// with Sections per person shown, the template in Storage) and a fake dev.azure.com dated around today. Synthetic data
// only; every step waits for what it needs (the dialog, the counter, the slide, a test picture's load), never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const hostile = '<img src=x onerror=__hostile=1> <a href="javascript:__hostile=2">link</a> <svg onload=__hostile=3></svg> <script>__hostile=4</script>'
const title = `Lab rig ${hostile} upgrade`, note = `Ask for testers ${hostile} now`, templateText = `Fixed subtitle ${hostile} here`
const dayFromToday = (offset) => { const now = new Date(); return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset)).toISOString().slice(0, 10) }
const start = dayFromToday(-65)
const rita = { displayName: 'Rita Gomez', uniqueName: 'rita.gomez@example.com' }
const raw = (id, type, name, iterationPath, parent) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Project', 'System.WorkItemType': type, 'System.Title': name, 'System.State': 'Active', 'System.AreaPath': 'Project\\Quality', 'System.IterationPath': iterationPath, ...(parent ? { 'System.Parent': parent } : {}), 'System.AssignedTo': rita } })
const world = [raw(100, 'Epic', 'DP releases', 'Project'), raw(201, 'Feature', title, 'Project\\PI 2026.4', 100)]
const span = (from, to) => ({ startDate: `${from}T00:00:00Z`, finishDate: `${to}T00:00:00Z` })
const node = (path, children = [], attributes) => ({ name: path.split('\\').at(-1) || 'Project', path: `\\Project\\Iteration${path ? `\\${path}` : ''}`, ...(attributes ? { attributes } : {}), children })
const tree = () => node('', [
  node('PI 2026.4', [node('PI 2026.4\\Sprint 1', [], span(start, dayFromToday(-30))), node('PI 2026.4\\Sprint 2', [], span(dayFromToday(-29), dayFromToday(25)))]),
  node('PI 2027.1', [], span(dayFromToday(26), dayFromToday(115))),
])
const comments = { 201: [{ id: 12, text: buildReviewComment({ learnings: 'Calibrate first', struggles: 'Vendor late', move: 'No', moveReason: '', movePi: 'PI 2027.1', remarks: '', mode: 'Discuss during Meeting', reviewedPi: 'PI 2026.4' }), createdBy: rita, createdDate: `${dayFromToday(-5)}T10:00:00Z` }] }
function fakeAzure(route) {
  const request = route.request(), path = decodeURIComponent(new URL(request.url()).pathname)
  const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Project\\Quality', includeChildren: true }] })
  if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: [{ target: { id: 100 } }] })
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
// The team template with the hostile text in place of the Title slide's fixed subtitle (as a team could type it).
async function hostileTemplate() {
  const files = await unzip(syntheticDeckTemplate({ look: true, navy: true })), xml = new TextDecoder().decode(files.get('ppt/slides/slide1.xml'))
  files.set('ppt/slides/slide1.xml', new TextEncoder().encode(xml.replace('Fixed subtitle', escapeHtml(templateText))))
  return zipBytes([...files])
}
const templateRoute = (bytes) => (route) => {
  const request = route.request(), accept = request.headers().accept ?? ''
  if (request.method() === 'GET' && /raw/.test(accept)) return route.fulfill({ status: 200, contentType: 'application/octet-stream', body: Buffer.from(bytes) })
  if (request.method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'file', name: 'pi-meeting-template.pptx', path: 'pi-meeting-template.pptx', size: bytes.length, encoding: 'none', content: '', sha: 'a'.repeat(40) }) })
  return route.fallback()
}
const policy = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.members = { 'rita.gomez@example.com': ['Scrum Master'] }; return serializeAccess(value) }
async function open(files = {}) {
  const gh = fakeGitHub({ files: { ...files, 'access.json': policy(), 'pi-review-form.json': serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start, meeting: { ...defaultMeetingSettings(), hiddenSlides: [] } }) } })
  const profile = { id: 'tw-hostile', url: 'https://dev.azure.com/example/Project/_backlogs/backlog/Team%20A/Features', reason: 'Time Writing', token: 'x'.repeat(52), role: 'time-tracking', creatorEmail: rita.uniqueName }
  const { page, context, errors } = await openPage(app, { width: 1440, height: 900, init: ({ connection }) => {
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify([connection]))
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', 'rita.gomez@example.com')
    // An inline handler or script the page's policy refused (it would have run without the policy).
    window.__blocked = []
    document.addEventListener('securitypolicyviolation', (event) => window.__blocked.push(`${event.violatedDirective}: ${event.sample}`), true)
  }, initArg: { connection: profile } })
  await page.emulateMedia({ colorScheme: 'light' })
  await context.route('https://api.github.com/**', gh.route)
  await context.route(/^https:\/\/api\.github\.com\/repos\/example\/storage\/contents\/pi-meeting-template\.pptx/, templateRoute(await hostileTemplate()))
  await context.route('https://dev.azure.com/**', fakeAzure)
  const guide = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(guide, () => guide.getByRole('button', { name: 'Close', exact: true }).last().click())
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  return { page, context, errors }
}
const until = async (check, what) => { for (const end = Date.now() + 60000; Date.now() < end;) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)) } assert.fail(`timed out waiting for ${what}`) }
async function go(page, label) {
  await page.locator('.sidebar nav button', { hasText: new RegExp(`^\\W*${label}$`) }).click()
  await page.locator('header.topbar h1', { hasText: label }).waitFor()
  await page.locator('.page-loading').waitFor({ state: 'detached' })
}
// Every slide in turn (Next, waiting for the counter and the slide): its label, its text and what in its shadow root could
// run or load — an element that is never on a slide, an on* attribute, a URL or style attribute.
async function slidesOnScreen(dialog) {
  const counter = dialog.locator('.pir-deck-counter')
  await dialog.locator('.pir-deck-stage').focus()
  await dialog.page().keyboard.press('Home')
  await counter.filter({ hasText: /^1 \/ \d+$/ }).waitFor()
  const total = Number((await counter.innerText()).split(' / ')[1]), slides = []
  for (let at = 1; at <= total; at += 1) {
    await counter.filter({ hasText: `${at} / ${total}` }).waitFor()
    const frame = dialog.locator(`.pir-deck-slide[aria-label^="${at} of ${total}: "]`)
    await frame.locator('section.slide').waitFor()
    slides.push(await frame.evaluate((host) => {
      const root = host.shadowRoot, section = root.querySelector('section.slide'), risky = []
      for (const element of root.querySelectorAll('*')) {
        if (/^(?:script|iframe|object|embed|link|meta|base|form|img|image|a|foreignobject|use|template|math)$/i.test(element.localName)) risky.push(`<${element.localName}>`)
        for (const { name } of element.attributes) if (/^on|^(?:href|src|srcdoc|xlink:href|action|formaction|style)$/i.test(name)) risky.push(`${name} on <${element.localName}>`)
      }
      return { label: host.getAttribute('aria-label'), text: section.innerText.replace(/\s+/g, ' ').trim(), risky }
    }))
    if (at < total) await dialog.getByRole('button', { name: 'Next', exact: true }).click()
  }
  return slides
}
// No handler ran: a test picture of the page's own server, requested after every slide was shown, has failed to load —
// any picture a slide requested before has failed by then too — and the flag is still unset, nothing was blocked.
async function assertNothingRan(page) {
  await page.evaluate(() => new Promise((resolve) => { const probe = new Image(); probe.onload = probe.onerror = resolve; probe.src = `./no-such-picture-${Date.now()}.png` }))
  assert.equal(await page.evaluate(() => typeof window.__hostile), 'undefined', 'a hostile handler ran')
  assert.deepEqual(await page.evaluate(() => window.__blocked), [], 'the page refused an inline handler or script: hostile markup reached the slide')
}
const shown = (value) => value.replace(/\s+/g, ' ')
const assertSlides = (slides, texts) => {
  for (const slide of slides) assert.deepEqual(slide.risky, [], `${slide.label}: markup that could run or load`)
  const all = slides.map((slide) => slide.text).join(' | ')
  for (const value of texts) assert.ok(all.includes(shown(value)), `the text is shown as text: ${value.slice(0, 24)}… in ${all.slice(0, 400)}`)
}

test('TC-PIR-319: Open PI Meeting with hostile markup in a Feature title and in the team template — no handler runs, no slide holds markup that could run or load, the slides show the text', async () => {
  const { page, context, errors } = await open()
  await go(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/201"]').waitFor()
  await clickMeeting(page.getByRole('button', { name: 'Open PI Meeting', exact: true }))
  const dialog = page.getByRole('dialog', { name: /^PI Review Meeting — PI 2026\.4 · / })
  await dialog.locator('.pir-deck-slide').waitFor()
  const slides = await slidesOnScreen(dialog)
  await assertNothingRan(page)
  assertSlides(slides, [title, templateText])
  assert.ok(slides.some((slide) => slide.label.endsWith(`: #201 ${title}`)), 'the Feature slide, labelled with the title as text')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-PIR-368: PIR-260 — the action slides of the whole deck with hostile markup in the actions file in Git and in an Action typed in Conduct (and in a Feature title and the team template) — no handler runs, no slide holds markup that could run or load, the slides show the text', async () => {
  const saved = `Decide on the vendor ${hostile} soon`
  const file = `${JSON.stringify({ schema: 1, kind: 'pi-review-testing', pi: 'PI 2026.4', actions: { risks: saved }, focus: [`Focus ${hostile}`], items: [{ id: 't-aaaaaaaaaaaa', action: `Book ${hostile}`, owner: 'Rita Gomez' }] }, null, 1)}\n`
  const { page, context, errors } = await open({ 'pi-review-testing/PI-2026.4.json': file })
  await go(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/201"]').waitFor()
  await clickMeeting(page.getByRole('button', { name: 'Open PI Meeting', exact: true }))
  const dialog = page.getByRole('dialog', { name: /^PI Review Meeting — PI 2026\.4 · / })
  await dialog.locator('.pir-deck-slide').waitFor()
  await dialog.getByRole('radio', { name: 'Conduct', exact: true }).click()
  // The Action is typed under its slide in Conduct; the slides follow what is typed (a deferred value): wait until the slide shows it.
  const question = 'Did we serve the teams, within our capacity?'
  await dialog.locator('section[aria-label="Arrange slides"]').getByRole('button', { name: question, exact: true }).click()
  const frame = dialog.locator('.pir-deck-slide')
  await until(async () => ((await dialog.locator('.pir-deck-slide').getAttribute('aria-label')) ?? '').endsWith(`: ${question}`), 'the question slide shown')
  await dialog.getByRole('textbox', { name: 'Action of service and capacity' }).fill(note)
  await until(() => frame.evaluate((host) => host.shadowRoot?.querySelector('section.slide')?.textContent.includes('Ask for testers') ?? false), 'the typed Action on its slide')
  const slides = await slidesOnScreen(dialog)
  await assertNothingRan(page)
  assertSlides(slides, [title, note, saved, `Focus ${hostile}`, `Book ${hostile}`, templateText])
  assert.deepEqual(errors, [])
  await context.close()
})
