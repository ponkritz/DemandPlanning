import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { navigate, openPage, startApp, clickMeeting } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { syntheticDeckTemplate } from './deckTemplate.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'
import { buildReviewComment } from '../src/piReviewPost.ts'
import { builtInFormSetup, serializePiFormSetup } from '../src/piReviewSetup.ts'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'

// The PI Review Meeting on screen with the team template in Storage (PIR-172, PIR-189; KB-173…KB-175): every slide shows its text —
// the template's fixed text and the filled placeholders on navy fills and in a table, and the deck's own slides — in light
// and in dark mode, and on My PI Review the mode bar offers Review only. Against a mocked GitHub (access.json, the form
// setup, the template kept as bytes) and a fake dev.azure.com dated around today. Synthetic data only; every step waits for
// what it needs (the dialog, the slide counter), never for a time.
// PIR-203: Sections per person (each person's divider and Feature slides) is hidden by default; the template's Feature slide (slide 3) is what this scenario reads, so the
// team's saved Meeting presentation shows it (a saved setup keeps its own hidden kinds, PIR-200).
const withFeatureSlides = { ...defaultMeetingSettings(), hiddenSlides: [] }
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })
const shots = process.env.PI_DECK_SHOTS
const shot = async (target, name) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await target.screenshot({ path: `${shots}/${name}.png` }) }

const dayFromToday = (offset) => { const now = new Date(); return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset)).toISOString().slice(0, 10) }
const start = dayFromToday(-65)
const rita = { displayName: 'Rita Gomez', uniqueName: 'rita.gomez@example.com' }
const raw = (id, type, title, iterationPath, parent) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Project', 'System.WorkItemType': type, 'System.Title': title, 'System.State': 'Active', 'System.AreaPath': 'Project\\Quality', 'System.IterationPath': iterationPath, ...(parent ? { 'System.Parent': parent } : {}), 'System.AssignedTo': rita } })
const world = [raw(100, 'Epic', 'DP releases', 'Project'), raw(201, 'Feature', 'Lab rig upgrade', 'Project\\PI 2026.4', 100)]
const span = (from, to) => ({ startDate: `${from}T00:00:00Z`, finishDate: `${to}T00:00:00Z` })
const node = (path, children = [], attributes) => ({ name: path.split('\\').at(-1) || 'Project', path: `\\Project\\Iteration${path ? `\\${path}` : ''}`, ...(attributes ? { attributes } : {}), children })
const tree = () => node('', [
  node('PI 2026.4', [node('PI 2026.4\\Sprint 1', [], span(start, dayFromToday(-30))), node('PI 2026.4\\Sprint 2', [], span(dayFromToday(-29), dayFromToday(25)))]),
  node('PI 2027.1', [], span(dayFromToday(26), dayFromToday(115))),
])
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
  if (path.endsWith('/_apis/work/teamsettings/iterations')) return json({ value: [] })
  if (path.endsWith('/_apis/wit/classificationnodes/iterations')) return json(tree())
  if (/\/teams\/[^/]+\/members/.test(path)) return json({ value: [] })
  const found = /\/_apis\/wit\/workItems\/(\d+)\/comments$/.exec(path)
  if (found) { const list = comments[Number(found[1])] ?? []; return json({ comments: list, count: list.length }) }
  return json({ value: [] })
}
// The starting matrix: Rita is the Scrum Master (pireview.conduct), with the team's insights.
const policy = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.roles['Scrum Master'].areas.push('insights'); value.members = { 'rita.gomez@example.com': ['Scrum Master'] }; return serializeAccess(value) }
// The template in Storage, kept as bytes (read raw).
const templateRoute = (bytes) => (route) => {
  const request = route.request(), accept = request.headers().accept ?? ''
  if (request.method() === 'GET' && /raw/.test(accept)) return route.fulfill({ status: 200, contentType: 'application/octet-stream', body: Buffer.from(bytes) })
  if (request.method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'file', name: 'pi-meeting-template.pptx', path: 'pi-meeting-template.pptx', size: bytes.length, encoding: 'none', content: '', sha: 'a'.repeat(40) }) })
  return route.fallback()
}
async function open(colorScheme) {
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start, meeting: withFeatureSlides }) } })
  const profile = { id: 'tw-pid', url: 'https://dev.azure.com/example/Project/_backlogs/backlog/Team%20A/Features', reason: 'Time Writing', token: 'x'.repeat(52), role: 'time-tracking', creatorEmail: 'rita.gomez@example.com' }
  const { page, context, errors } = await openPage(app, { width: 1440, height: 900, scale: shots ? 2 : undefined, init: ({ connection }) => {
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify([connection]))
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', 'rita.gomez@example.com')
  }, initArg: { connection: profile } })
  await page.emulateMedia({ colorScheme })
  await context.route('https://api.github.com/**', gh.route)
  await context.route(/^https:\/\/api\.github\.com\/repos\/example\/storage\/contents\/pi-meeting-template\.pptx/, templateRoute(syntheticDeckTemplate({ look: true, navy: true })))
  await context.route('https://dev.azure.com/**', fakeAzure)
  const guide = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(guide, () => guide.getByRole('button', { name: 'Close', exact: true }).last().click())
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  return { page, context, errors }
}

// Each slide on screen: its label, its visible text (innerText of the shadow root) and the lowest contrast of a text run
// against the colour painted behind it (the topmost element there with a background), each run below WCAG AA listed.
async function slidesOnScreen(dialog) {
  const counter = dialog.locator('.pir-deck-counter')
  await counter.filter({ hasText: /^1 \/ \d+$/ }).waitFor()
  const total = Number((await counter.innerText()).split(' / ')[1]), slides = []
  for (let at = 1; at <= total; at += 1) {
    await counter.filter({ hasText: `${at} / ${total}` }).waitFor()
    const frame = dialog.locator(`.pir-deck-slide[aria-label^="${at} of ${total}: "]`)
    await frame.locator('section.slide').waitFor()
    slides.push(await frame.evaluate((host) => {
      const rgb = (value) => (/rgba?\(([^)]+)\)/.exec(value)?.[1] ?? '0,0,0,0').split(',').map(Number)
      const lum = ([r, g, b]) => [r, g, b].map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)
      const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
      const root = host.shadowRoot, section = root.querySelector('section.slide')
      // What is painted behind a text: the topmost element under the middle of the text (in the shadow root) with a
      // background — a colour, or the average of a gradient's colours.
      const paint = (element) => { const style = getComputedStyle(element), stops = [...style.backgroundImage.matchAll(/rgba?\([^)]+\)/g)].map((found) => rgb(found[0])); if (stops.length) return [0, 1, 2].map((at) => stops.reduce((sum, stop) => sum + stop[at], 0) / stops.length); const colour = rgb(style.backgroundColor); return colour[3] === 0 ? undefined : colour }
      const behind = (element) => { const box = element.getBoundingClientRect(); for (const below of root.elementsFromPoint(box.left + Math.min(box.width / 2, 8), box.top + box.height / 2)) { if (!section.contains(below) && below !== section) continue; const colour = paint(below); if (colour) return colour } return [255, 255, 255] }
      const walker = document.createTreeWalker(section, NodeFilter.SHOW_TEXT)
      let runs = 0
      const unreadable = []
      for (let text = walker.nextNode(); text; text = walker.nextNode()) {
        const parent = text.parentElement
        if (!text.textContent.trim() || !parent || !parent.getClientRects().length) continue
        const style = getComputedStyle(parent)
        if (style.visibility !== 'visible' || Number.parseFloat(style.fontSize) < 6) { unreadable.push(`${text.textContent.trim()} (hidden or tiny)`); continue }
        const fill = style.webkitTextFillColor && style.webkitTextFillColor !== style.color ? style.webkitTextFillColor : style.color
        runs += 1
        // WCAG AA: 4.5:1, or 3:1 for large text (24 px, or 18.66 px bold) — the slide's own px, before it is scaled to fit.
        const size = Number.parseFloat(style.fontSize), large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700), ratio = contrast(rgb(fill), behind(parent))
        if (ratio < (large ? 3 : 4.5)) unreadable.push(`${text.textContent.trim().slice(0, 40)} (${Math.round(ratio * 100) / 100}:1)`)
      }
      return { label: host.getAttribute('aria-label'), text: section.innerText.replace(/\s+/g, ' ').trim(), template: section.classList.contains('tpl'), runs, unreadable }
    }))
    if (at < total) await dialog.getByRole('button', { name: 'Next', exact: true }).click()
  }
  return slides
}

for (const scheme of ['light', 'dark']) {
  test(`TC-PIR-190: Open PI Meeting with the team template in Storage shows the text of every slide — template slides on navy fills and in a table, and the deck's own slides — readable (${scheme} mode)`, async () => {
    const { page, context, errors } = await open(scheme)
    await navigate(page, 'PI Review')
    await page.locator('.pir-table tr[data-row-key="example/project/201"]').waitFor()
    await clickMeeting(page.getByRole('button', { name: 'Open PI Meeting', exact: true }))
    const dialog = page.getByRole('dialog', { name: /^PI Review Meeting — PI 2026\.4 · / })
    await dialog.locator('.pir-deck-slide').waitFor()
    const slides = await slidesOnScreen(dialog)
    await shot(dialog, `pi-deck-text-${scheme}`)
    assert.ok(slides.some((slide) => slide.template), 'the template is used')
    for (const slide of slides) {
      assert.ok(slide.text.length > 0 && slide.runs > 0, `${slide.label}: no text shown`)
      assert.deepEqual(slide.unreadable, [], `${slide.label}: text hardly readable`)
    }
    const feature = slides.find((slide) => slide.template && /: #201 Lab rig upgrade$/.test(slide.label))
    assert.ok(feature, slides.map((slide) => slide.label).join(' | '))
    for (const fixed of ['#201 Lab rig upgrade', 'Calibrate first', 'Vendor late', 'Learnings', 'Status board', 'Next steps', 'Owner', 'Due']) assert.ok(feature.text.includes(fixed), `${fixed} on the Feature slide: ${feature.text}`)
    assert.ok(slides[0].template && slides[0].text.includes('Fixed subtitle'), `the Title slide: ${slides[0].text}`)
    assert.ok(slides.some((slide) => !slide.template && slide.text.includes('Summary')), 'a slide of the deck itself shows its text')
    // PIR-201: the Learnings and Struggles table of the person (the deck's own slide, on the discussion colours) is among them.
    const themes = slides.find((slide) => !slide.template && /: Rita Gomez$/.test(slide.label) && /learnings and struggles · 1 of 1/i.test(slide.text))
    assert.ok(themes && themes.text.includes('Calibrate first') && themes.text.includes('Vendor late') && themes.text.includes('Lab rig upgrade'), slides.map((slide) => `${slide.label}: ${slide.text}`).join(' | '))
    // The HTML file itself (Download HTML in Conduct) holds the same text.
    await dialog.getByRole('radio', { name: 'Conduct', exact: true }).click()
    const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download HTML', exact: true }).click()])
    const html = readFileSync(await download.path(), 'utf8')
    for (const fixed of ['Calibrate first', 'Vendor late', 'Status board', 'Next steps', 'Owner', 'Due']) assert.ok(html.includes(fixed), `${fixed} in the HTML file`)
    assert.deepEqual(errors, [])
    await context.close()
  })
}

// PIR-409: on My PI Review the button is Preview My PI Presentation (it was Open PI Meeting).
test('TC-PIR-191: Preview My PI Presentation on My PI Review shows the template slides with their text, and its mode bar offers Review only (no Conduct to choose)', async () => {
  const { page, context, errors } = await open('light')
  await navigate(page, 'My PI Review')
  await page.getByRole('button', { name: 'Preview My PI Presentation', exact: true }).waitFor()
  await page.getByRole('button', { name: 'Preview My PI Presentation', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: /^PI Review Meeting — PI 2026\.4 · / })
  await dialog.locator('.pir-deck-slide').waitFor()
  assert.equal(await dialog.getByRole('radio', { name: 'Conduct' }).count(), 0, 'no Conduct in the mode bar of My PI Review')
  // PIR-410: the preview says what it shows and offers a copy (no "open it on PI Review" any more).
  await dialog.getByText(/^Preview: look only\. A slide for each reviewed Feature of your list/).waitFor()
  await dialog.getByRole('button', { name: 'Download .pptx', exact: true }).waitFor()
  assert.equal(await dialog.getByText('To arrange or download the meeting, open it on PI Review.').count(), 0)
  const slides = await slidesOnScreen(dialog)
  await shot(dialog, 'pi-deck-text-my-review')
  for (const slide of slides) { assert.ok(slide.text.length > 0 && slide.runs > 0, `${slide.label}: no text shown`); assert.deepEqual(slide.unreadable, [], `${slide.label}: text hardly readable`) }
  assert.ok(slides.some((slide) => slide.template && slide.text.includes('Calibrate first')))
  assert.deepEqual(errors, [])
  await context.close()
})
