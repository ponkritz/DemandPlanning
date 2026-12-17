import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { navigate, openPage, startApp, clickMeeting } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'
import { buildReviewComment } from '../src/piReviewPost.ts'
import { builtInFormSetup, parsePiFormSetup, serializePiFormSetup } from '../src/piReviewSetup.ts'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'
import { unzip } from '../src/xlsx.ts'

// PIR-270…PIR-274 (TC-PIR-370, UAT): a divider per group in the sections per person, against a mocked GitHub (access.json,
// pi-review-form.json with two groups and the sections per person shown) and a fake dev.azure.com dated around today.
// Rita Gomez is the Scrum Master. Platform Services holds Audits #110 (Ken Ito's Gauge list), Quality Tools holds Tools
// #100 (Rita Gomez's two Features and Ken Ito's Supplier audit pack). Synthetic data only; every step waits for what it
// needs (the dialog, the slide counter, the file in Git, the download), never for a time.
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
  // PIR-297 (TC-PIR-407): Plans #120 is tagged to no team (General / Misc not included): Lee Park's Feature is not in the
  // deck, but its Learnings and Struggles are.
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
  205: [review(51, -2, { learnings: 'Archive plans weekly', struggles: 'Old plans unreadable', mode: '' }, lee)],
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
// PIR-282: Team dividers and Releases per team hidden, so the Sections per person draw the team dividers (PIR-270).
const meeting = { ...defaultMeetingSettings(), hiddenSlides: ['group-flow'], teams: [{ name: 'Platform Services', short: 'PLS', epics: [110] }, { name: 'Quality Tools', short: 'QTL', epics: [100] }] }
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

test('TC-PIR-370: with groups the sections per person start with a divider per group in the groups’ order (its Epics and people), the counts after ticking the setting, a divider moves and hides with its section and is a slide of the .pptx', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start, meeting }) } })
  const { page, context, errors } = await open(gh)
  // 1. The whole deck in Review: Platform Services' divider, then Ken Ito (his first group); Quality Tools', then Rita Gomez.
  let dialog = await openMeeting(page)
  let slides = await slidesShown(dialog)
  // A group divider by its eyebrow (Topics and the Learnings and Struggles per person are titled by person too).
  const at = (title) => slides.findIndex((slide) => slide.title === title && /^TEAM · /.test(slide.text))
  const platform = at('Platform Services'), tools = at('Quality Tools')
  assert.ok(platform > 0 && tools > platform, slides.map((slide) => slide.title).join(' | '))
  assert.match(slides[platform + 1].text, /^ASSIGNED TO · 1 OF 2 Ken Ito/, 'the group divider right before its first person')
  assert.match(slides[tools + 1].text, /^ASSIGNED TO · 2 OF 2 Rita Gomez/)
  assert.match(slides[platform].text, /TEAM · 1 OF 2 Platform Services PLS Epics: Audits People: Ken Ito/)
  assert.match(slides[tools].text, /TEAM · 2 OF 2 Quality Tools QTL Epics: Tools People: Ken Ito, Rita Gomez Their section is under an earlier team: Ken Ito/)
  assert.doesNotMatch(slides[platform].text, /In the PI/, 'no counts by default')
  // PIR-297 (TC-PIR-407): the Learnings and Struggles are not limited to the Epics tagged to a team — Lee Park's Feature
  // under Plans (no team) is on the Learnings, the Struggles and his own Learnings and Struggles per person slide, and
  // nowhere else (no person section, no team divider names him).
  const kindOf = (eyebrow) => slides.filter((slide) => slide.text.startsWith(eyebrow))
  assert.match(kindOf('THEMES').map((slide) => slide.text).join(' '), /#205 Archive plans weekly/)
  assert.match(kindOf('THEMES').map((slide) => slide.text).join(' '), /#205 Old plans unreadable/)
  const leeSlide = kindOf('LEARNINGS AND STRUGGLES').find((slide) => slide.title === 'Lee Park')
  assert.ok(leeSlide, slides.map((slide) => slide.title).join(' | '))
  assert.match(leeSlide.text, /Archive plans weekly Plan archive/)
  assert.match(leeSlide.text, /Old plans unreadable Plan archive/)
  assert.equal(slides.some((slide) => !/^(THEMES|LEARNINGS AND STRUGGLES)/.test(slide.text) && /Lee Park|Plan archive/.test(slide.text)), false, 'no other slide names Lee Park or his Feature')
  await dialog.getByRole('button', { name: 'Close', exact: true }).first().click()
  await dialog.waitFor({ state: 'detached' })

  // 2. Admin → PI Review setup → Meeting presentation: tick "Show the counts on team dividers" and save.
  await navigate(page, 'PI Review setup')
  const tab = page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Meeting presentation' })
  if (await tab.count()) await tab.click()
  const panel = page.locator('article.pir-meeting-setup')
  await panel.getByText('Not shown', { exact: true }).waitFor()
  await panel.getByRole('button', { name: 'Edit meeting presentation…' }).click()
  const editor = page.getByRole('dialog', { name: 'Edit the meeting presentation' })
  const box = editor.getByRole('checkbox', { name: 'Show the counts on team dividers', exact: true })
  assert.equal(await box.isChecked(), false, 'off by default')
  await box.check()
  await editor.getByRole('button', { name: 'Save to Git' }).click()
  await editor.waitFor({ state: 'hidden' })
  await until(() => /"groupDividerCounts": true/.test(gh.read('pi-review-form.json') ?? ''), 'the setting in Git')
  assert.equal(parsePiFormSetup(gh.read('pi-review-form.json')).meeting.groupDividerCounts, true)
  await panel.getByText('Shown (In the PI, Created during the PI, Closed, Carried forward)').waitFor()

  // 3. The meeting again: the counts on the group dividers (Platform Services: Gauge list).
  dialog = await openMeeting(page)
  slides = await slidesShown(dialog)
  assert.match(slides[at('Platform Services')].text, /In the PI 1 /)
  assert.match(slides[at('Quality Tools')].text, /In the PI 3 /)

  // 4. Conduct: Download .pptx has the group dividers as slides.
  await dialog.getByRole('radio', { name: 'Conduct', exact: true }).click()
  const arrange = dialog.locator('section[aria-label="Arrange slides"]')
  await arrange.waitFor()
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download .pptx', exact: true }).click()])
  const files = await unzip(new Uint8Array(readFileSync(await download.path())))
  const xml = [...files].filter(([name]) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).map(([, bytes]) => new TextDecoder().decode(bytes)).join('')
  assert.match(xml, /<a:t>TEAM · 1 OF 2<\/a:t>/)
  assert.match(xml, /<a:t>Platform Services<\/a:t>/)
  assert.match(xml, /<a:t>People: Ken Ito, Rita Gomez<\/a:t>/)

  // 5. Arrange slides: the group divider is the first item of its person's section ("Team · …"); moving Rita Gomez's
  // section up moves Quality Tools' divider with it, hiding it hides the divider too.
  await arrange.getByRole('button', { name: 'Expand Assigned To · Ken Ito', exact: true }).click()
  const kenItems = arrange.locator('ol[aria-label="Slides of Assigned To · Ken Ito"] .pir-deck-name')
  await kenItems.first().waitFor()
  assert.deepEqual((await kenItems.allInnerTexts()).slice(0, 2), ['Team · Platform Services', 'Divider · Ken Ito'])
  const counter = dialog.locator('.pir-deck-counter')
  const total = Number((await counter.innerText()).split(' / ')[1])
  await arrange.getByRole('button', { name: 'Move Assigned To · Rita Gomez up', exact: true }).click()
  const names = arrange.locator('.pir-deck-list > li > .pir-deck-row .pir-deck-name')
  await until(async () => { const list = await names.allInnerTexts(); return list.indexOf('Assigned To · Rita Gomez') >= 0 && list.indexOf('Assigned To · Rita Gomez') < list.indexOf('Assigned To · Ken Ito') }, 'Rita Gomez’s section above Ken Ito’s')
  await arrange.getByRole('checkbox', { name: 'Show Assigned To · Rita Gomez', exact: true }).uncheck()
  await arrange.locator('input[aria-label="Show Assigned To · Rita Gomez"]:not(:checked)').waitFor()
  await counter.filter({ hasText: new RegExp(`^\\d+ / ${total - 4}$`) }).waitFor() // Quality Tools' divider, Rita's divider and her two Feature slides
  const [hidden] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download HTML', exact: true }).click()])
  const labels = [...readFileSync(await hidden.path(), 'utf8').matchAll(/aria-label="\d+ of \d+: ([^"]*)"/g)].map((found) => found[1])
  assert.ok(labels.includes('Platform Services') && !labels.includes('Quality Tools'), labels.join(' | '))
  // The group divider alone, as a single slide.
  // (The team's own block — hidden in this setup — is a section named "Team · Platform Services" too, PIR-282: the divider
  // meant here is the item of Ken Ito's section.)
  await arrange.locator('ol[aria-label="Slides of Assigned To · Ken Ito"]').getByRole('checkbox', { name: 'Show Team · Platform Services', exact: true }).uncheck()
  await counter.filter({ hasText: new RegExp(`^\\d+ / ${total - 5}$`) }).waitFor()
  assert.deepEqual(errors, [])
  await context.close()
})
