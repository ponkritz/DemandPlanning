import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { navigate, openPage, startApp, text, clickMeeting, classicMeeting } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'
import { buildReviewComment } from '../src/piReviewPost.ts'
import { builtInFormSetup, parsePiFormSetup, serializePiFormSetup } from '../src/piReviewSetup.ts'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'
import { serializeCustomStreams } from '../src/customStreams.ts'
import { piMonths } from '../src/piMeetingData.ts'
import { buildHistoryFile, serializeHistory } from '../src/history.ts'
import { slideKeys, slideTitles } from '../src/piMeetingActions.ts'

// The executive PI Review Meeting (PIR-51…PIR-62; TC-PIR-61 UAT) against a mocked GitHub (access.json, the PI Review
// form setup, a custom stream "Platform" over the Tools Epic) and a fake dev.azure.com dated around today (the Time
// Writing fetch with month Tasks, the iteration tree, the Discussions). Rita Gomez is the Scrum Master ("PI Review: set
// up the review form"). Synthetic data only; every step waits for what it needs, never for a time.
// PIR-203: Sections per person (each person's divider and Feature slides) is hidden by default. The scenarios that read a
// Feature slide (the "Moved to" label, the Team line) start from a saved Meeting presentation that shows it — a saved
// setup keeps its own hidden kinds (PIR-200).
// PIR-281: the earlier order with every earlier kind shown (classicMeeting, e2e/helpers.mjs).
const withFeatureSlides = () => classicMeeting({ hiddenSlides: ['group-flow', 'closure'] })
// PIR-260: the team's action slides of the whole deck (pi-meeting-actions.e2e.mjs) left out of the meeting's own order.
const actionTitles = slideKeys.map((key) => slideTitles[key].question)
const ownSlide = (title) => !actionTitles.includes(title.replace(/ \(\d+ of \d+\)$/, '').replace(/ · .*$/, ''))
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })
const shots = process.env.PI_EXEC_SHOTS
const shot = async (target, name) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await target.screenshot({ path: `${shots}/${name}.png` }) }

const dayFromToday = (offset) => { const now = new Date(); return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset)).toISOString().slice(0, 10) }
const start = dayFromToday(-65), end = dayFromToday(25)
const months = piMonths({ start, end })
const monthTitle = (month) => `${new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`))} | Time Writing`
const rita = { displayName: 'Rita Gomez', uniqueName: 'rita.gomez@example.com' }, ken = { displayName: 'Ken Ito', uniqueName: 'ken.ito@example.com' }
const raw = (id, type, title, iterationPath, parent, fields = {}) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Project', 'System.WorkItemType': type, 'System.Title': title, 'System.State': 'Active', 'System.AreaPath': 'Project\\Quality', 'System.IterationPath': iterationPath, ...(parent ? { 'System.Parent': parent } : {}), 'System.AssignedTo': rita, 'System.CreatedDate': `${dayFromToday(-80)}T08:00:00Z`, ...fields } })
const pi = 'Project\\PI 2026.4'
// Tools #100: 201 closed in the PI (ad-hoc), 202 carried forward twice in a row, 220 open for 400 days (long-running,
// PIR-85: more than Tools' 12 months), 221 open for 300 days (below Tools' 12 months, above the default 6).
// Audits #110: 211, 212 (carried forward), 213.
const world = () => [
  raw(100, 'Epic', 'Tools', 'Project'), raw(110, 'Epic', 'Audits', 'Project'),
  raw(201, 'Feature', 'Lab rig upgrade', pi, 100, { 'System.State': 'Closed', 'Microsoft.VSTS.Common.ClosedDate': `${dayFromToday(-10)}T09:00:00Z`, 'System.Tags': 'ad-hoc' }),
  raw(202, 'Feature', 'Fixture library refresh', pi, 100),
  raw(211, 'Feature', 'Supplier audit pack', pi, 110, { 'System.AssignedTo': ken }), raw(212, 'Feature', 'Calibration plan', pi, 110), raw(213, 'Feature', 'Audit checklist', pi, 110),
  raw(220, 'Feature', 'Platform 3.0 qualification', 'Project', 100, { 'System.CreatedDate': `${dayFromToday(-400)}T08:00:00Z` }),
  raw(221, 'Feature', 'Legacy rig retirement', 'Project', 100, { 'System.CreatedDate': `${dayFromToday(-300)}T08:00:00Z` }),
  // Time Writing: Tools 40 h a month and 200 h in the PI's last month (a spike), Audits 20 h a month.
  ...months.flatMap((month, at) => [
    raw(900 + at * 2, 'Task', monthTitle(month), 'Project', 202, { 'Microsoft.VSTS.Scheduling.OriginalEstimate': 40, 'Microsoft.VSTS.Scheduling.CompletedWork': at === months.length - 1 ? 200 : 40 }),
    raw(901 + at * 2, 'Task', monthTitle(month), 'Project', 211, { 'System.AssignedTo': ken, 'Microsoft.VSTS.Scheduling.OriginalEstimate': 20, 'Microsoft.VSTS.Scheduling.CompletedWork': 20 }),
  ]),
]
const span = (from, to) => ({ startDate: `${from}T00:00:00Z`, finishDate: `${to}T00:00:00Z` })
const node = (path, children = [], attributes) => ({ name: path.split('\\').at(-1) || 'Project', path: `\\Project\\Iteration${path ? `\\${path}` : ''}`, ...(attributes ? { attributes } : {}), children })
const tree = () => node('', [
  node('PI 2026.3', [], span(dayFromToday(-160), dayFromToday(-66))),
  node('PI 2026.4', [node('PI 2026.4\\Sprint 1', [], span(start, dayFromToday(-30))), node('PI 2026.4\\Sprint 2', [], span(dayFromToday(-29), end))]),
  node('PI 2027.1', [], span(dayFromToday(26), dayFromToday(115))),
])
const review = (id, offset, form, author = rita, forPi = 'PI 2026.4') => ({ id, text: buildReviewComment({ struggles: 'None', move: 'No', moveReason: '', movePi: 'PI 2027.1', remarks: '', reviewedPi: forPi, ...form }), createdBy: author, createdDate: `${dayFromToday(offset)}T10:00:00Z` })
const comments = () => ({
  201: [review(11, -5, { learnings: 'Calibrate first', struggles: 'Vendor was late', mode: 'Discuss during Meeting' }, ken)],
  202: [review(21, -60, { learnings: 'Book early', mode: '', move: 'Yes', moveReason: 'Rig late' }, rita, 'PI 2026.3'), review(22, -4, { learnings: 'Book the rig', mode: '', move: 'Yes', moveReason: 'Rig late again' })],
  212: [review(31, -3, { learnings: 'Plan sooner', mode: '', move: 'Yes', moveReason: 'Waiting for the lab' })],
})
function fakeAzure(state) {
  return (route) => {
    const request = route.request(), url = new URL(request.url()), path = decodeURIComponent(url.pathname)
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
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
    // PIR-93: a work item's history (updates) — 'fail' answers 500; none known: no updates.
    const history = /\/_apis\/wit\/workItems\/(\d+)\/updates$/.exec(path)
    if (history) { const id = Number(history[1]), list = state.updates?.[id]; state.reads?.push({ id, method: request.method() }); return list === 'fail' ? json({ message: 'Server error' }, 500) : json({ count: (list ?? []).length, value: list ?? [] }) }
    const found = /\/_apis\/wit\/workItems\/(\d+)\/comments$/.exec(path)
    if (found) { const list = state.comments[Number(found[1])] ?? []; return json({ comments: list, count: list.length }) }
    return json({ value: [] })
  }
}
const policy = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; if (!value.roles['Scrum Master'].areas.includes('insights')) value.roles['Scrum Master'].areas.push('insights'); value.members = { 'rita.gomez@example.com': ['Scrum Master'] }; return serializeAccess(value) }
async function open(gh, more = [], extra = {}) {
  const state = { world: [...world(), ...more], comments: comments(), ...extra }
  const profile = { id: 'tw-exec', url: 'https://dev.azure.com/example/Project/_backlogs/backlog/Team%20A/Features', reason: 'Time Writing', token: 'x'.repeat(52), role: 'time-tracking', creatorEmail: 'rita.gomez@example.com' }
  const { page, context, errors } = await openPage(app, { width: 1440, height: 900, scale: shots ? 2 : undefined, init: ({ connection }) => {
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify([connection]))
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', 'rita.gomez@example.com')
  }, initArg: { connection: profile } })
  await page.emulateMedia({ colorScheme: 'light' })
  await context.route('https://api.github.com/**', gh.route)
  await context.route('https://dev.azure.com/**', fakeAzure(state))
  const guide = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(guide, () => guide.getByRole('button', { name: 'Close', exact: true }).last().click())
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  return { page, context, errors, state }
}
const until = async (check, what) => { for (const end = Date.now() + 60000; Date.now() < end;) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)) } assert.fail(`timed out waiting for ${what}`) }
async function openFile(html, name) {
  const dir = mkdtempSync(join(tmpdir(), 'dph-exec-'))
  const path = join(dir, name)
  writeFileSync(path, html)
  const context = await app.browser.newContext({ viewport: { width: 1280, height: 800 }, ...(shots ? { deviceScaleFactor: 2 } : {}) })
  const requests = [], problems = []
  await context.route(/^(?!file:)/, (route) => { requests.push(route.request().url()); return route.abort() })
  const file = await context.newPage()
  const slowdown = Number(process.env.E2E_CPU_SLOWDOWN ?? 1)
  if (slowdown > 1) await (await context.newCDPSession(file)).send('Emulation.setCPUThrottlingRate', { rate: slowdown })
  file.on('console', (message) => { if (message.type() === 'error' || message.type() === 'warning') problems.push(message.text()) })
  file.on('pageerror', (error) => problems.push(error.message))
  await file.goto(pathToFileURL(path).href)
  await file.locator('html.js').waitFor({ state: 'attached' })
  return { file, requests, problems, close: async () => { await context.close(); rmSync(dir, { recursive: true, force: true }) } }
}
const current = (file) => file.locator('.slide.current')

test('TC-PIR-61: the Scrum Master sets up the meeting presentation (a low-contrast colour refused, saved to Git) and conducts the meeting — the executive slides in order, the footer with n / N, a table re-sorted by keyboard', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start, meeting: classicMeeting() }), 'custom-streams.json': serializeCustomStreams([{ name: 'Platform', rule: 'dp', fuzzy: false, epics: [100] }]) } })
  const { page, context, errors } = await open(gh)
  // The data first (PI Review), so the setup names the Epics.
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/213"]').waitFor()

  // Admin → Feature & PI setup → PI Review form → Meeting presentation.
  await navigate(page, 'PI Review setup')
  const tab = page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Meeting presentation' })
  if (await tab.count()) await tab.click()
  const panel = page.locator('article.pir-meeting-setup')
  await panel.getByText('None ticked (the Releases slide says “No release-based streams chosen”)').waitFor()
  await panel.getByRole('button', { name: 'Edit meeting presentation…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit the meeting presentation' })
  await dialog.getByLabel('Footer text', { exact: true }).fill('Confidential · {team} · PI {PI}')
  await dialog.getByLabel('Team name', { exact: true }).fill('Quality')
  await dialog.getByLabel('Title slide', { exact: true }).selectOption('dark')
  await dialog.getByLabel('Order Epics by').selectOption('features')
  await dialog.getByRole('checkbox', { name: 'Platform', exact: true }).check()
  // PIR-85: the limits are months — the default row (6) and Tools' own 12.
  const limits = dialog.getByRole('table', { name: 'Long-running after (months) per Epic' })
  assert.equal(await limits.getByLabel('Long-running after, default').inputValue(), '6')
  await limits.getByLabel('Long-running after, Tools (#100)').fill('12')
  // PIR-206: the default limit 1 month makes the PI's Audits Features (80 days old) long-running for Repeat carry-overs;
  // "Repeat carry-overs: at least (PIs in a row)" starts at its default 2.
  await limits.getByLabel('Long-running after, default').fill('1')
  assert.equal(await dialog.getByLabel('Repeat carry-overs, at least PIs in a row').inputValue(), '2')
  // WCAG AA: a light orange is refused with the reason; Save to Git does not save it.
  await dialog.getByLabel('Accent colour', { exact: true }).fill('#f2a600')
  await dialog.locator('.notice', { hasText: /contrast with white is 2\.\d\d:1, below the 4\.5:1 of WCAG AA/ }).waitFor()
  await dialog.getByRole('button', { name: 'Save to Git' }).click()
  await dialog.getByText('Fix the problems above first.').waitFor()
  await dialog.getByLabel('Accent colour', { exact: true }).fill('#1b5e20')
  await until(async () => (await dialog.locator('.notice').count()) === 0, 'the contrast notice to go')
  await dialog.getByRole('img', { name: 'Footer preview' }).getByText('Confidential · Quality · PI 26.4').waitFor()
  await shot(dialog, 'pi-exec-6-settings-editor')
  await dialog.getByRole('button', { name: 'Save to Git' }).click()
  await dialog.waitFor({ state: 'hidden' })
  await until(() => /"schema": 2/.test(gh.read('pi-review-form.json') ?? ''), 'the settings in Git')
  const saved = parsePiFormSetup(gh.read('pi-review-form.json')).meeting
  assert.deepEqual({ ...saved }, { ...saved, streams: ['Platform'], longRunningMonths: { 100: 12 }, longRunningMonthsDefault: 1, repeatCarryPis: 2, epicOrder: 'features', footer: 'Confidential · {team} · PI {PI}', team: 'Quality', accent: '#1b5e20', titleTheme: 'dark' })
  // PIR-200: the save writes the hidden kinds of the setup as it was (the classic setup of this scenario).
  assert.deepEqual(saved.hiddenSlides, ['group-flow', 'closure', 'team'])
  await panel.getByText('Number of Features (most first)').waitFor()
  await panel.getByText('1 month by default; Tools (#100): 12 months').waitFor()
  await panel.getByText('Carried forward in at least 2 PIs in a row, or long-running').waitFor()
  await shot(panel, 'pi-exec-5-settings-panel')

  // Conduct the meeting.
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/213"]').waitFor()
  const [download] = await Promise.all([page.waitForEvent('download'), clickMeeting(page.getByRole('button', { name: 'Conduct PI Meeting', exact: true }))])
  const name = download.suggestedFilename()
  const html = readFileSync(await download.path(), 'utf8')
  assert.doesNotMatch(html, /@example\.com|https?:/)
  const { file, requests, problems, close } = await openFile(html, name)
  const total = await file.locator('.slide').count()
  const titles = []
  for (let at = 0; at < total; at += 1) titles.push(await text(file.locator('.slide').nth(at).locator('h1, h2').first()))
  const own = titles.filter(ownSlide), ownAt = titles.flatMap((title, at) => ownSlide(title) ? [at] : [])
  assert.deepEqual(own.slice(0, 15), [
    'PI Review Meeting — PI 2026.4', 'Summary', 'Summary by Epic', 'Executive summary', 'Review completion per Epic', 'PI-over-PI trend: PI 2026.3 → PI 2026.4',
    // PIR-247: Topics for discussion — one table per person, titled by the person.
    'Repeat carry-overs', 'Rita Gomez', 'Releases in the PI', 'Hours per Epic', 'Utilization',
    'Actual hours (team, by month)', 'Features closed (by sprint)', 'Ad-hoc Features added (by sprint)', 'Long-running Features',
  ])
  // PIR-203: the default deck — where the sections per person were, one Learnings and Struggles table per person with a
  // review (all three reviewed Features are Rita Gomez's); no divider and no Feature slide; then Releases per Epic (one
  // slide per Epic, most Features first), Features not reviewed, the Themes and the Risks last (PIR-204).
  assert.deepEqual(own.slice(15), ['Rita Gomez', 'Audits (#110)', 'Tools (#100)', 'Features not reviewed', 'Learnings', 'Struggles', 'Tools', 'Risks', 'Improvements', 'AI initiatives'])
  assert.equal(await file.locator('.slide').nth(ownAt[15]).locator('.eyebrow').innerText(), 'LEARNINGS AND STRUGGLES · 1 OF 1')
  // PIR-201: one table — Point | Features (the Feature's title), a heading row for each list.
  assert.deepEqual(await file.locator('.slide').nth(ownAt[15]).locator('table.person-themes tbody tr').evaluateAll((rows) => rows.map((row) => [...row.cells].map((cell) => cell.textContent.replace(/\s+/g, ' ').trim()).join(' | '))), [
    'Learnings', 'Calibrate first | Lab rig upgrade', 'Book the rig | Fixture library refresh', 'Plan sooner | Calibration plan', 'Struggles', 'Vendor was late | Lab rig upgrade',
  ])
  assert.equal(await file.locator('.slide .eyebrow', { hasText: /^ASSIGNED TO · / }).count(), 0, 'no divider')
  assert.ok(!titles.some((title) => /^#\d+ /.test(title)), 'no Feature slide')
  // The title slide: dark, the accent colour, no footer (PIR-105); the footer text and n / N on every other slide.
  assert.match(await current(file).getAttribute('class'), /slide-title dark/)
  assert.equal(await file.locator('.slide').first().locator('footer').count(), 0)
  for (let at = 1; at < total; at += 1) {
    const footer = file.locator('.slide').nth(at).locator('footer')
    assert.equal(await text(footer.locator('.footer-text')), 'Confidential · Quality · PI 2026.4')
    assert.equal(await text(footer.locator('.slide-number')), `${at + 1} / ${total}`)
  }
  await shot(file, 'pi-exec-1-title-slide')
  const go = async (title) => { const at = titles.indexOf(title); await file.keyboard.press('Home'); await file.locator('#counter', { hasText: `1 / ${total}` }).waitFor(); for (let step = 0; step < at; step += 1) await file.keyboard.press('ArrowRight'); await file.locator('#counter', { hasText: `${at + 1} / ${total}` }).waitFor() }
  // Executive summary: Audits (3 Features) before Tools (2) — Order Epics by Number of Features.
  await go('Executive summary')
  const rows = current(file).locator('table.sortable tbody tr td:first-child')
  assert.deepEqual(await rows.allInnerTexts(), ['Audits', 'Tools'])
  assert.match(await text(current(file).locator('.tiles')), /Closed in the PI 1 .*Carried forward 2 2 to PI 2027\.1.*Ad-hoc Features covered 1/)
  await shot(file, 'pi-exec-2-executive-summary')
  // Re-sort by keyboard: Tab to the Epic ID header, Enter sorts ascending, Enter again descending (aria-sort follows).
  const header = current(file).locator('table.sortable th', { hasText: 'Epic ID' })
  await header.locator('button').focus()
  await file.keyboard.press('Enter')
  await until(async () => (await header.getAttribute('aria-sort')) === 'ascending', 'ascending')
  assert.deepEqual(await rows.allInnerTexts(), ['Tools', 'Audits'])
  await file.keyboard.press('Enter')
  await until(async () => (await header.getAttribute('aria-sort')) === 'descending', 'descending')
  assert.deepEqual(await rows.allInnerTexts(), ['Audits', 'Tools'])
  assert.equal(await text(file.locator('#counter')), `${titles.indexOf('Executive summary') + 1} / ${total}`, 'Enter on a header does not change the slide')
  // Review completion: the Not reviewed number opens the list.
  await go('Review completion per Epic')
  await current(file).locator('button.goto').first().click()
  await file.locator('.slide.current h2', { hasText: 'Features not reviewed' }).waitFor()
  // Repeat carry-overs (PIR-206, PIR-207): 202, two PIs in a row; the PI's Audits Features long-running (over the default
  // 1 month), each once, with the Assigned To by display name (never the e-mail) instead of the Product Owner.
  await go('Repeat carry-overs')
  const repeat = await text(current(file))
  await shot(file, 'pi-exec-8-repeat-carry-overs')
  assert.match(repeat, /in 2 or more PIs in a row, or long-running/)
  assert.match(repeat, /Assigned To Listed for PIs in a row Carried forward in Created Open \(months · limit\)/)
  assert.match(repeat, /202 Fixture library refresh Tools Rita Gomez Carry-overs 2 PI 2026\.3 → PI 2026\.4 — —/)
  assert.match(repeat, /211 Supplier audit pack Audits Ken Ito Long-running — — \d{4}-\d{2}-\d{2} [\d.]+ · 1 month/)
  assert.equal(repeat.match(/\b202 Fixture/g).length, 1, 'each Feature once')
  assert.doesNotMatch(repeat, /Product Owner|@/)
  // Topics for discussion (PIR-246, PIR-247): Rita Gomez's Feature marked Discuss during Meeting, its points grouped; no
  // Raised by.
  await go('Rita Gomez')
  assert.equal(await current(file).locator('.eyebrow').innerText(), 'TOPICS FOR DISCUSSION · 1 OF 1')
  assert.match(await text(current(file)), /Learnings Calibrate first #201 Lab rig upgrade Struggles Vendor was late #201 Lab rig upgrade/)
  assert.doesNotMatch(await text(current(file)), /Ken Ito|Raised by/)
  // Releases of Platform: no Release Details data, said so.
  await go('Releases in the PI')
  assert.match(await text(current(file)), /Platform — — [—\s]*\(No Release Details data: no connection is set up for it\.\)/)
  // Hours per Epic and Utilization from the Time Writing month Tasks.
  await go('Hours per Epic')
  const tools = 40 * (months.length - 1) + 200, audits = 20 * months.length
  assert.match(await text(current(file)), new RegExp(`Tools #100 ${tools} h ${Math.round(tools / (tools + audits) * 1000) / 10} %`))
  await shot(file, 'pi-exec-3-hours')
  await go('Utilization')
  // PM-80: the figure itself — the PI's actual hours (Tools and Audits above) ÷ the available capacity the slide states,
  // to one decimal, as the Dashboard works it out.
  const utilization = /Team utilization ([\d.]+) % ([\d,.]+) h actual ÷ ([\d,.]+) h available/.exec(await text(current(file)))
  assert.ok(utilization, await text(current(file)))
  const [actualHours, available] = [utilization[2], utilization[3]].map((value) => Number(value.replace(/,/g, '')))
  assert.equal(actualHours, tools + audits)
  assert.ok(available > 0)
  assert.equal(utilization[1], String(Math.round(actualHours / available * 1000) / 10))
  // The hours trend: the last month is a spike, labelled and listed with its top contributors.
  await go('Actual hours (team, by month)')
  assert.match(await text(current(file)), /Rule: a spike is a point above 1\.5 × the PI’s average/)
  assert.match(await text(current(file)), /Tools 200 h, Audits 20 h/)
  assert.equal(await current(file).locator('svg circle[r="7"]').count(), 1)
  await shot(file, 'pi-exec-4-trends-spike')
  // Long-running (PIR-85): 220 (open for 400 days; Tools' limit 12 months), not 221 (300 days).
  await go('Long-running Features')
  assert.match(await text(current(file)), /Not Closed \/ Done and created more than N months ago \(N per Epic, set in PI setup\)/)
  assert.match(await text(current(file)), /Assigned To State/)
  assert.match(await text(current(file)), /220 Platform 3\.0 qualification Tools Rita Gomez Active .* 12 months /)
  assert.doesNotMatch(await text(current(file)), /Legacy rig retirement/)
  await shot(file, 'pi-exec-7-long-running')
  assert.deepEqual(requests, [], 'no request leaves the file')
  assert.deepEqual(problems, [])
  await close()
  assert.deepEqual(errors, [])
  await context.close()
})

// PIR-86…PIR-90, PIR-96, PIR-97 (TC-PIR-92 UAT): the groups (formerly presenting teams). Synthetic groups "Quality Tools
// (QTL)" (Tools #100) and "Platform Services (PLS)" (Audits #110); Plans #120 with Feature 231 belongs to no group
// (General / Misc). Git starts with a malformed group (no Epics): it is left out with a visible note, and the save writes
// only the groups shown.
test('TC-PIR-92: the Scrum Master sets up the groups (an Epic of another group cannot be ticked, the order changed, Save to Git) and conducts the meeting — the Agenda after the title (General / Misc last), one section per person (PIR-158) and Releases per Epic', async () => {
  const form = { ...JSON.parse(serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start })), schema: 2, meeting: { hiddenSlides: ['group-flow', 'closure'], teams: [{ name: 'Lab Systems', epics: [] }] } }
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': `${JSON.stringify(form, null, 2)}\n` } })
  const { page, context, errors } = await open(gh, [raw(120, 'Epic', 'Plans', 'Project'), raw(231, 'Feature', 'Capacity plan', pi, 120)])
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/231"]').waitFor()

  // Admin → Feature & PI setup → PI Review form → Meeting presentation: the Agenda sentence stays in Edit meeting
  // presentation…; the groups are only a link to PO & Team mapping → Groups (SET-39).
  await navigate(page, 'PI Review setup')
  const tab = page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Meeting presentation' })
  if (await tab.count()) await tab.click()
  const meeting = page.locator('article.pir-meeting-setup')
  await meeting.getByRole('button', { name: 'Edit meeting presentation…' }).waitFor()
  assert.equal(await meeting.getByRole('button', { name: 'Edit teams…' }).count(), 0, 'the groups editor moved')
  await meeting.getByRole('button', { name: 'Edit meeting presentation…' }).click()
  const presentation = page.getByRole('dialog', { name: 'Edit the meeting presentation' })
  assert.equal(await presentation.getByLabel('Agenda sentence', { exact: true }).inputValue(), 'The following teams will present the Features they have been working on during PI {PI}')
  await presentation.getByRole('button', { name: 'Cancel' }).click()
  await presentation.waitFor({ state: 'detached' })
  await meeting.getByRole('button', { name: 'Teams tab →' }).click()
  await page.locator('header.topbar h1', { hasText: 'PI Review setup' }).waitFor()
  // PO & Team mapping → Groups (the link opens that section): the malformed group is named in a note.
  const panel = page.locator('article.pir-groups-setup')
  await panel.locator('.notice', { hasText: 'Team 1: Lab Systems: choose at least one Epic — left out.' }).waitFor()
  await page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Teams', selected: true }).waitFor()
  await panel.getByText('None (no Agenda slide and no team dividers; the sections per person without team names)').waitFor()
  await panel.getByRole('button', { name: 'Edit teams…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit the teams' })
  await dialog.getByText('No teams: the meeting has no Agenda slide').waitFor()
  assert.equal(await dialog.getByLabel('Agenda sentence', { exact: true }).count(), 0, 'the Agenda sentence is in Edit meeting presentation…')
  // ＋ Add team… twice; the second group's picker refuses Audits (in Platform Services) with the reason.
  const addTeam = async (name, short, epic, refused) => {
    await dialog.getByRole('button', { name: '＋ Add team…' }).click()
    const one = page.getByRole('dialog', { name: 'Add a team' })
    await one.getByLabel('Name', { exact: true }).fill(name)
    await one.getByLabel('Short name', { exact: true }).fill(short)
    await one.getByRole('button', { name: 'Epics: None' }).click()
    if (refused) {
      const taken = one.getByRole('checkbox', { name: new RegExp(`^${refused.epic.replace(/[()#]/g, '\\$&')}`) })
      assert.equal(await taken.isDisabled(), true)
      await one.locator('.multi-option-disabled', { hasText: refused.why }).waitFor()
    }
    await one.getByRole('checkbox', { name: epic }).check()
    await one.getByRole('button', { name: new RegExp(`^Epics: ${epic.replace(/[()#]/g, '\\$&')}`) }).click()
    await one.getByRole('button', { name: 'Add team', exact: true }).click()
    await one.waitFor({ state: 'hidden' })
  }
  await addTeam('Platform Services', 'PLS', 'Audits (#110)')
  await addTeam('Quality Tools', 'QTL', 'Tools (#100)', { epic: 'Audits (#110)', why: 'in Platform Services (PLS) (an Epic belongs to one team only)' })
  const table = dialog.getByRole('table', { name: 'Teams' })
  const names = () => table.locator('tbody tr td:nth-child(2)').allInnerTexts()
  assert.deepEqual(await names(), ['Platform Services', 'Quality Tools', 'General / Misc'], 'General / Misc built in, last')
  // ↑ moves Quality Tools first.
  await table.getByRole('button', { name: 'Move Quality Tools up' }).click()
  await until(async () => (await names()).join('|') === 'Quality Tools|Platform Services|General / Misc', 'the new order')
  // PIR-275, PIR-277: General / Misc is off by default; this meeting includes it (the tick box of its editor).
  await dialog.getByRole('button', { name: 'Edit General / Misc' }).click()
  const generalOne = page.getByRole('dialog', { name: 'Edit General / Misc' })
  assert.equal(await generalOne.getByRole('checkbox', { name: 'Include General / Misc in the PI Review Meeting' }).isChecked(), false, 'off by default')
  await generalOne.getByRole('checkbox', { name: 'Include General / Misc in the PI Review Meeting' }).check()
  await generalOne.getByRole('button', { name: 'Update team', exact: true }).click()
  await generalOne.waitFor({ state: 'hidden' })
  await shot(dialog, 'pi-teams-1-editor')
  await dialog.getByRole('button', { name: 'Save to Git' }).click()
  await dialog.waitFor({ state: 'hidden' })
  await until(() => /Quality Tools/.test(gh.read('pi-review-form.json') ?? ''), 'the teams in Git')
  const saved = JSON.parse(gh.read('pi-review-form.json'))
  assert.equal(saved.schema, 2)
  assert.deepEqual(saved.meeting.teams, [{ name: 'Quality Tools', short: 'QTL', epics: [100] }, { name: 'Platform Services', short: 'PLS', epics: [110] }], 'the malformed group is gone')
  await panel.getByText('1. Quality Tools (QTL) (1 Epic) · 2. Platform Services (PLS) (1 Epic) · 3. General / Misc (the Features of no team, last)').waitFor()
  assert.equal(await panel.locator('.notice', { hasText: 'Team 1' }).count(), 0)
  await shot(panel, 'pi-teams-2-panel')

  // Conduct the meeting.
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/231"]').waitFor()
  const [download] = await Promise.all([page.waitForEvent('download'), clickMeeting(page.getByRole('button', { name: 'Conduct PI Meeting', exact: true }))])
  const html = readFileSync(await download.path(), 'utf8')
  const { file, requests, problems, close } = await openFile(html, download.suggestedFilename())
  const total = await file.locator('.slide').count()
  const titles = []
  for (let at = 0; at < total; at += 1) titles.push(await text(file.locator('.slide').nth(at).locator('h1, h2').first()))
  assert.deepEqual(titles.slice(0, 4), ['PI Review Meeting — PI 2026.4', 'Agenda', 'Features per team', 'Summary'])
  const from = titles.indexOf('Long-running Features')
  assert.ok(from > 3, 'the executive slides before the sections')
  // PIR-158: one section per person, then Releases per Epic (PIR-163). The setup in Git was
  // saved before PIR-200 and names no hidden kinds, so it hides none (PIR-203): the Feature slides stay.
  // PIR-270: with groups a divider per group in the groups' order before its first person (Rita Gomez under Quality Tools,
  // Ken Ito under Platform Services); General / Misc's people were shown earlier, so its divider ends the sections.
  const ownAfter = titles.slice(from + 1).filter(ownSlide)
  assert.deepEqual(ownAfter, [
    'Quality Tools', 'Rita Gomez', '#201 Lab rig upgrade', '#202 Fixture library refresh', '#212 Calibration plan',
    'Platform Services', 'Ken Ito', 'General / Misc',
    // PIR-203, PIR-204: her Learnings and Struggles table right after the sections; the Risks last.
    'Rita Gomez',
    'Releases per Epic', 'Features not reviewed', 'Learnings', 'Struggles', 'Tools', 'Risks', 'Improvements', 'AI initiatives',
  ])
  // The Agenda: the sentence for this PI and the teams in their order, "Name (SHORT)".
  await file.keyboard.press('ArrowRight')
  await file.locator('#counter', { hasText: `2 / ${total}` }).waitFor()
  assert.equal(await text(current(file).locator('p.big')), 'The following teams will present the Features they have been working on during PI 2026.4')
  assert.deepEqual(await current(file).locator('ul.agenda li').allInnerTexts(), ['Quality Tools (QTL)', 'Platform Services (PLS)', 'General / Misc'])
  await shot(file, 'pi-teams-3-agenda')
  // A divider: the person, the numbers of their Features as KPI cards, their groups; each Feature slide names its group in
  // the eyebrow (PIR-158).
  // PIR-247: Topics for discussion is titled by person too: the sections are found after the executive slides.
  const go = async (title) => { const at = titles.indexOf(title, from); await file.keyboard.press('Home'); await file.locator('#counter', { hasText: `1 / ${total}` }).waitFor(); for (let step = 0; step < at; step += 1) await file.keyboard.press('ArrowRight'); await file.locator('#counter', { hasText: `${at + 1} / ${total}` }).waitFor() }
  await go('Rita Gomez')
  // PIR-270: Rita Gomez first (under Quality Tools, the first group).
  assert.equal(await text(current(file).locator('.eyebrow')), 'ASSIGNED TO · 1 OF 2')
  assert.match(await text(current(file)), /In the PI 5 .*Carried forward 2 .*Reviewed 3 2 not reviewed — in “Features not reviewed”.*Teams: Quality Tools \(QTL\), Platform Services \(PLS\), General \/ Misc/)
  await shot(file, 'pi-teams-4-divider')
  await go('#201 Lab rig upgrade')
  assert.equal(await text(current(file).locator('.eyebrow')), 'QTL · DISCUSS DURING MEETING · 1 OF 1')
  await go('#212 Calibration plan')
  assert.equal(await text(current(file).locator('.eyebrow')), 'PLS · REVIEWED · AUDITS · 1 OF 1')
  await go('Ken Ito')
  assert.match(await text(current(file)), /In the PI 1 .*Reviewed 0 1 not reviewed/)
  assert.deepEqual(requests, [], 'no request leaves the file')
  assert.deepEqual(problems, [])
  await close()
  assert.deepEqual(errors, [])
  await context.close()
})

// PIR-91…PIR-95 (TC-PIR-98 UAT): Features moved to a later PI in Azure DevOps. Synthetic Features now in PI 2027.1: 214
// (Audits) was in PI 2026.4 Sprint 1 and has a review headed for PI 2026.4 with Move = No; 216 (Tools) was in PI 2026.3
// and PI 2026.4, without a review; 217 was never in PI 2026.4; 215's history cannot be read (500). 202 (in PI 2026.4
// now) came from PI 2026.3. The history is the work item's updates (GET), mocked like the other reads.
const iterationUpdate = (rev, from, to) => ({ id: rev, rev, revisedDate: `${dayFromToday(-90 + rev)}T08:00:00Z`, fields: { 'System.IterationPath': { ...(from ? { oldValue: from } : {}), newValue: to } } })
const updates = () => ({
  202: [iterationUpdate(1, '', 'Project\\PI 2026.3'), iterationUpdate(2, 'Project\\PI 2026.3', 'Project\\PI 2026.4\\Sprint 2')],
  214: [iterationUpdate(1, '', 'Project\\PI 2026.4\\Sprint 1'), iterationUpdate(2, 'Project\\PI 2026.4\\Sprint 1', 'Project\\PI 2027.1')],
  215: 'fail',
  216: [iterationUpdate(1, '', 'Project\\PI 2026.3'), iterationUpdate(2, 'Project\\PI 2026.3', 'project\\pi 2026.4'), iterationUpdate(3, 'project\\pi 2026.4', 'Project\\PI 2027.1')],
  217: [iterationUpdate(1, '', 'Project\\PI 2027.1')],
})
test('TC-PIR-98: the Scrum Master conducts the meeting with Features moved to a later PI — each in its PI labelled "Moved to PI 2027.1", counted as carried forward once, the unreadable history left out and said', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start, meeting: withFeatureSlides() }) } })
  const later = 'Project\\PI 2027.1'
  const more = [raw(214, 'Feature', 'Audit trail export', later, 110), raw(215, 'Feature', 'Gauge database', later, 100), raw(216, 'Feature', 'Rig booking tool', later, 100), raw(217, 'Feature', 'Next year plan', later, 110)]
  const comments214 = { 214: [review(41, -20, { learnings: 'Scope grew', mode: '', move: 'No' })] }
  const { page, context, errors, state } = await open(gh, more, { updates: updates(), reads: [] })
  Object.assign(state.comments, comments214)
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/213"]').waitFor()
  // PIR-95: the PI Review page itself is unchanged — the moved Features are not in its table.
  assert.equal(await page.locator('.pir-table tr[data-row-key="example/project/214"]').count(), 0)
  const panel = page.locator('article.table-panel', { has: page.getByRole('heading', { name: 'PI Review Meetings' }) })
  const [download] = await Promise.all([page.waitForEvent('download'), clickMeeting(page.getByRole('button', { name: 'Conduct PI Meeting', exact: true }))])
  // The job result says how many Features were left out and why.
  await panel.locator('.notice', { hasText: '1 Feature now in a later PI was not checked for a move out of this PI or the previous one (the history could not be read): left out.' }).waitFor()
  // Only GETs of the updates, for the Features now in a later PI than PI 2026.3 / PI 2026.4.
  assert.deepEqual([...new Set(state.reads.map((entry) => entry.method))], ['GET'])
  assert.deepEqual([...new Set(state.reads.map((entry) => entry.id))].sort(), [201, 202, 211, 212, 213, 214, 215, 216, 217])
  const html = readFileSync(await download.path(), 'utf8')
  const { file, requests, problems, close } = await openFile(html, download.suggestedFilename())
  const total = await file.locator('.slide').count()
  const titles = []
  for (let at = 0; at < total; at += 1) titles.push(await text(file.locator('.slide').nth(at).locator('h1, h2').first()))
  assert.ok(titles.includes('#214 Audit trail export'), 'the moved Feature with its review has its slide')
  assert.ok(!titles.some((title) => /Gauge database|Next year plan/.test(title)))
  const go = async (title) => { const at = titles.indexOf(title); await file.keyboard.press('Home'); await file.locator('#counter', { hasText: `1 / ${total}` }).waitFor(); for (let step = 0; step < at; step += 1) await file.keyboard.press('ArrowRight'); await file.locator('#counter', { hasText: `${at + 1} / ${total}` }).waitFor() }
  await go('#214 Audit trail export')
  assert.equal(await text(current(file).locator('p.moved')), 'Moved to PI 2027.1')
  await shot(file, 'pi-moved-1-feature')
  // Executive summary: 202 and 212 (Move = Yes), 214 (moved, its review says No) and 216 (moved) — each once.
  await go('Executive summary')
  assert.match(await text(current(file).locator('.tiles')), /Features in the PI 7 .*Carried forward 4 4 to PI 2027\.1/)
  // Review completion: 7 Features, 4 with a review.
  await go('Review completion per Epic')
  assert.match(await text(current(file)), /4 of 7 Features have a review headed for PI 2026\.4/)
  // PI-over-PI: PI 2026.3 ended before PI Review starts — only its moved Features count (202, 216).
  await go('PI-over-PI trend: PI 2026.3 → PI 2026.4')
  assert.match(await text(current(file)), /Carried forward 2 4 ▲ 2 .*only the Features moved to a later PI count/)
  // Repeat carry-overs: 216 moved out of PI 2026.3 and PI 2026.4, labelled; 202 by its reviews.
  await go('Repeat carry-overs')
  assert.match(await text(current(file)), /216 Rig booking tool Moved to PI 2027\.1 Tools Rita Gomez Carry-overs 2 PI 2026\.3 → PI 2026\.4/)
  assert.match(await text(current(file)), /202 Fixture library refresh Tools Rita Gomez Carry-overs 2/)
  await shot(file, 'pi-moved-2-repeat')
  // Features not reviewed: 216 with its label.
  await go('Features not reviewed')
  assert.match(await text(current(file)), /216 Rig booking tool Moved to PI 2027\.1 Tools/)
  assert.deepEqual(requests, [], 'no request leaves the file')
  assert.deepEqual(problems, [])
  await close()

  // Built again in the same page load: only the unreadable history is read again.
  state.reads.length = 0
  // The download comes after the histories were read.
  await Promise.all([page.waitForEvent('download'), clickMeeting(page.getByRole('button', { name: 'Conduct PI Meeting', exact: true }))])
  assert.deepEqual([...new Set(state.reads.map((entry) => entry.id))], [215])
  assert.deepEqual(errors, [])
  await context.close()
})

// PIR-96…PIR-103 (TC-PIR-108 UAT): the groups with General / Misc, the Features per team slide, the slides by Assigned To
// with the Team, a member's Story review and the discussion colours. Synthetic: Git starts with the group "Quality Tools
// (QTL)" (Tools #100); the Scrum Master adds "Platform Services (PLS)" (Audits #110) and ticks Business Management #130
// for General / Misc (its Feature 232 created during the PI); Plans #120 (Feature 231) is in no group. Ken Ito has the
// User Story 401 under #202 with a month Task of 16 h and a comment headed "Story Review for PI 2026.4".
test('TC-PIR-108: the Scrum Master sets up the groups with General / Misc and the discussion colours (a low-contrast colour refused) and conducts the meeting — Features per group beside its chart, the slides by Assigned To with the Team and a Story review, Topics without When', async () => {
  const form = { ...JSON.parse(serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start })), schema: 2, meeting: { hiddenSlides: ['group-flow', 'closure'], teams: [{ name: 'Quality Tools', short: 'QTL', epics: [100] }] } }
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': `${JSON.stringify(form, null, 2)}\n` } })
  const story = 'Story Review for PI 2026.4\nLearnings of PI 2026.4:\n- Pair on the rig\nStruggles of PI 2026.4:\n- Parts late'
  const more = [
    raw(120, 'Epic', 'Plans', 'Project'), raw(130, 'Epic', 'Business Management', 'Project'),
    raw(231, 'Feature', 'Capacity plan', pi, 120), raw(232, 'Feature', 'Budget review', pi, 130, { 'System.AssignedTo': ken, 'System.CreatedDate': `${dayFromToday(-10)}T08:00:00Z` }),
    raw(401, 'User Story', 'Rig booking story', 'Project', 202, { 'System.AssignedTo': ken }),
    raw(402, 'Task', monthTitle(months.at(-1)), 'Project', 401, { 'System.AssignedTo': ken, 'Microsoft.VSTS.Scheduling.OriginalEstimate': 16, 'Microsoft.VSTS.Scheduling.CompletedWork': 16 }),
  ]
  const { page, context, errors, state } = await open(gh, more)
  state.comments[401] = [{ id: 51, text: story, createdBy: ken, createdDate: `${dayFromToday(-2)}T10:00:00Z` }]
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/232"]').waitFor()

  // PO & Team mapping → Groups → Edit teams…: ＋ Add team… Platform Services; General / Misc (built in, last) gets
  // Business Management (SET-39).
  await navigate(page, 'PI Review setup')
  const groupsTab = page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Teams' })
  if (await groupsTab.count()) await groupsTab.click()
  const groups = page.locator('article.pir-groups-setup')
  await groups.getByText('1. Quality Tools (QTL) (1 Epic) · 2. General / Misc (not included in the meeting)').waitFor()
  await groups.getByRole('button', { name: 'Edit teams…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit the teams' })
  await dialog.getByRole('button', { name: '＋ Add team…' }).click()
  const one = page.getByRole('dialog', { name: 'Add a team' })
  await one.getByLabel('Name', { exact: true }).fill('Platform Services')
  await one.getByLabel('Short name', { exact: true }).fill('PLS')
  await one.getByRole('button', { name: 'Epics: None' }).click()
  await one.getByRole('checkbox', { name: 'Audits (#110)' }).check()
  await one.getByRole('button', { name: /^Epics: Audits/ }).click()
  await one.getByRole('button', { name: 'Add team', exact: true }).click()
  await one.waitFor({ state: 'hidden' })
  await dialog.getByRole('button', { name: 'Edit General / Misc' }).click()
  const general = page.getByRole('dialog', { name: 'Edit General / Misc' })
  assert.equal(await general.getByLabel('Short name', { exact: true }).count(), 0, 'General / Misc has no short name')
  await general.getByRole('button', { name: 'Epics: None' }).click()
  // An Epic of a group cannot be ticked for General / Misc.
  assert.equal(await general.getByRole('checkbox', { name: /^Tools \(#100\)/ }).isDisabled(), true)
  await general.getByRole('checkbox', { name: 'Business Management (#130)' }).check()
  await general.getByRole('button', { name: /^Epics: Business Management/ }).click()
  await general.getByRole('checkbox', { name: 'Include General / Misc in the PI Review Meeting' }).check()
  await general.getByRole('button', { name: 'Update team', exact: true }).click()
  await general.waitFor({ state: 'hidden' })
  await dialog.getByRole('table', { name: 'Teams' }).getByText('Business Management (#130), every Epic in no team, and Features without an Epic').waitFor()
  await shot(dialog, 'pi-groups-1-editor')
  await dialog.getByRole('button', { name: 'Save to Git' }).click()
  await dialog.waitFor({ state: 'hidden' })
  await until(() => /Business Management|"general"/.test(gh.read('pi-review-form.json') ?? '') && /Platform Services/.test(gh.read('pi-review-form.json') ?? ''), 'the groups in Git')
  assert.deepEqual(JSON.parse(gh.read('pi-review-form.json')).meeting.general, { name: 'General / Misc', epics: [130], include: true })

  // Feature & PI setup → PI Review form → Edit meeting presentation…: a dark red Struggles colour is refused with the
  // reason, a light one saved.
  await navigate(page, 'PI Review setup')
  const tab = page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Meeting presentation' })
  if (await tab.count()) await tab.click()
  const panel = page.locator('article.pir-meeting-setup')
  await panel.getByRole('button', { name: 'Edit meeting presentation…' }).click()
  const editor = page.getByRole('dialog', { name: 'Edit the meeting presentation' })
  assert.equal(await editor.getByLabel('Learnings colour', { exact: true }).inputValue(), '#e8f5e9')
  // PIR-125 (TC-PIR-135): the three colours are colour pickers, not typed #rrggbb.
  for (const name of ['Accent colour', 'Learnings colour', 'Struggles colour']) assert.equal(await editor.getByLabel(name, { exact: true }).getAttribute('type'), 'color')
  await editor.getByLabel('Struggles colour', { exact: true }).fill('#8b0000')
  await editor.locator('.notice', { hasText: /Struggles colour #8b0000: the slide text \(#1b2430\) on it has a contrast of 1\.\d\d:1, below the 4\.5:1 of WCAG AA/ }).waitFor()
  await editor.getByRole('button', { name: 'Save to Git' }).click()
  await editor.getByText('Fix the problems above first.').waitFor()
  await editor.getByLabel('Struggles colour', { exact: true }).fill('#ffe3e0')
  await until(async () => (await editor.locator('.notice').count()) === 0, 'the contrast notice to go')
  await shot(editor, 'pi-groups-2-colours')
  await editor.getByRole('button', { name: 'Save to Git' }).click()
  await editor.waitFor({ state: 'hidden' })
  await until(() => /"strugglesColour": "#ffe3e0"/.test(gh.read('pi-review-form.json') ?? ''), 'the colour in Git')
  await panel.getByText('Learnings #e8f5e9 · Struggles #ffe3e0').waitFor()

  // Conduct the meeting: the Story Discussions are read in the same job.
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/232"]').waitFor()
  const [download] = await Promise.all([page.waitForEvent('download'), clickMeeting(page.getByRole('button', { name: 'Conduct PI Meeting', exact: true }))])
  const html = readFileSync(await download.path(), 'utf8')
  assert.doesNotMatch(html, /@example\.com|https?:/)
  const { file, requests, problems, close } = await openFile(html, download.suggestedFilename())
  const total = await file.locator('.slide').count()
  const titles = []
  for (let at = 0; at < total; at += 1) titles.push(await text(file.locator('.slide').nth(at).locator('h1, h2').first()))
  assert.deepEqual(titles.slice(0, 4), ['PI Review Meeting — PI 2026.4', 'Agenda', 'Features per team', 'Summary'])
  const from = titles.indexOf('Long-running Features')
  // PIR-270: a divider per group before its first person (Quality Tools: Rita Gomez; Platform Services: Ken Ito).
  assert.deepEqual(titles.slice(from + 1).filter(ownSlide), ['Quality Tools', 'Rita Gomez', '#201 Lab rig upgrade', '#202 Fixture library refresh', '#212 Calibration plan', 'Platform Services', 'Ken Ito', 'General / Misc', 'Rita Gomez', 'Releases per Epic', 'Features not reviewed', 'Learnings', 'Struggles', 'Tools', 'Risks', 'Improvements', 'AI initiatives'])
  // PIR-247: Topics for discussion is titled by person too — a person's divider is found after the executive slides.
  const topicsAt = titles.indexOf('Rita Gomez')
  const go = async (title) => { const at = title === 'Topics for discussion' ? topicsAt : titles.indexOf(title, ['Ken Ito', 'Rita Gomez'].includes(title) ? from : 0); await file.keyboard.press('Home'); await file.locator('#counter', { hasText: `1 / ${total}` }).waitFor(); for (let step = 0; step < at; step += 1) await file.keyboard.press('ArrowRight'); await file.locator('#counter', { hasText: `${at + 1} / ${total}` }).waitFor() }
  const fits = async () => current(file).evaluate((slide) => { const body = slide.querySelector('.body'); const box = slide.getBoundingClientRect(); return body.scrollHeight <= body.clientHeight + 1 && [...slide.querySelectorAll('*')].every((node) => { const at = node.getBoundingClientRect(); return !at.width || (at.right <= box.right + 1 && at.bottom <= box.bottom + 1) }) })
  // PIR-279: Features per team: one card In the PI, the pie left, the table right (In the PI and Share, the totals), no note; within the 16:9 slide.
  await go('Features per team')
  assert.deepEqual((await current(file).locator('.side-table tbody tr').allInnerTexts()).map((row) => row.replace(/\s+/g, ' ').trim()), ['Quality Tools (QTL) 2 29', 'Platform Services (PLS) 3 43', 'General / Misc 2 28']) 
  assert.equal(await text(current(file).locator('.side-table tfoot tr')), 'All teams 7 100')
  assert.deepEqual((await current(file).locator('.side-table thead th').allInnerTexts()).map((head) => head.trim()), ['Team', 'In the PI', 'Share (%)'])
  assert.match(await text(current(file).locator('.tiles')), /^In the PI 7 /)
  assert.equal(await current(file).locator('.tiles .tile').count(), 1)
  assert.equal(await current(file).locator('.side-chart svg path').count(), 3, 'a slice per group')
  assert.deepEqual((await current(file).locator('.side-chart svg text.label').allTextContents()).map((entry) => entry.trim()), ['QTL — 2 (29 %)', 'PLS — 3 (43 %)', 'General / Misc — 2 (28 %)'])
  assert.equal(await current(file).locator('.body p').count(), 0, 'no note at the bottom')
  const [chart, sheet] = await Promise.all([current(file).locator('.side-chart').boundingBox(), current(file).locator('.side-table').boundingBox()])
  assert.ok(chart.x + chart.width <= sheet.x, 'the chart left of the table')
  assert.equal(await fits(), true)
  await shot(file, 'pi-groups-3-features-per-group')
  // A person's divider (PIR-158): the same four numbers for their Features as KPI cards, their groups.
  await go('Ken Ito')
  assert.match(await text(current(file).locator('.tiles').first()), /In the PI 2 .*Created during the PI 1 .*Closed 0 .*Carried forward 0/)
  assert.match(await text(current(file)), /Teams: Platform Services \(PLS\), General \/ Misc/)
  await shot(file, 'pi-groups-4-divider')
  // The Feature slides of Rita Gomez's section (her divider names her: no person heading); the Team with the hours; Ken
  // Ito's Story review after the owner's, the Learnings and Struggles on their colours.
  await go('#201 Lab rig upgrade')
  assert.equal(await current(file).locator('p.person').count(), 0)
  await go('#202 Fixture library refresh')
  assert.equal(await current(file).locator('p.person').count(), 0)
  const tools = 40 * (months.length - 1) + 200
  assert.equal(await text(current(file).locator('p.team')), `Team · hours in the PI Rita Gomez (owner) ${tools.toLocaleString('en')} h · Ken Ito 16 h`)
  assert.match(await text(current(file).locator('p.story-head')), /^Story review · Ken Ito · #401 Rig booking story · /)
  const tones = await current(file).locator('section.tone').evaluateAll((nodes) => nodes.map((node) => `${node.querySelector('h3').textContent} ${getComputedStyle(node).backgroundColor}`))
  assert.deepEqual(tones, ['Learnings rgb(232, 245, 233)', 'Struggles rgb(255, 227, 224)', 'Learnings rgb(232, 245, 233)', 'Struggles rgb(255, 227, 224)'], 'the owner’s, then the Story review’s')
  assert.match(await text(current(file)), /Review by Rita Gomez, .* Story review · Ken Ito · #401 Rig booking story · .* Pair on the rig .* Parts late/)
  assert.equal(await fits(), true)
  await shot(file, 'pi-groups-5-feature-team-story')
  // Topics for discussion (PIR-247, changed 13 Dec 2026): one table per Assigned To, no When and no Raised by.
  await go('Topics for discussion')
  assert.ok(topicsAt < from)
  assert.equal(await text(current(file).locator('.eyebrow')), 'TOPICS FOR DISCUSSION · 1 OF 1')
  assert.deepEqual(await current(file).locator('thead th').allInnerTexts(), ['Point', 'Features'])
  assert.deepEqual(await current(file).locator('tr.group').allInnerTexts(), ['Learnings', 'Struggles'])
  assert.equal(await text(current(file).locator('tr.tone-learnings')), 'Calibrate first #201 Lab rig upgrade')
  await shot(file, 'pi-groups-6-topics')
  assert.deepEqual(requests, [], 'no request leaves the file')
  assert.deepEqual(problems, [])
  await close()
  assert.deepEqual(errors, [])
  await context.close()
})

// PIR-104…PIR-109 (TC-PIR-114 UAT): the deck's layout. Git holds two groups (Quality Tools: Tools #100, Platform Services:
// Audits #110). The Scrum Master fills in the title page (a synthetic organisation), keeps the Date default, moves
// Learnings above Features not reviewed, hides Repeat carry-overs (the Title row cannot be moved or hidden, and says why)
// and saves to Git; the meeting then shows the title page without a footer, the slide number left and the Org name right
// on every other slide, the new order without the hidden kind, and every analytics slide with its KPI cards first and its
// chart left of its table, inside the 16:9 slide.
test('TC-PIR-114: the Scrum Master sets the title page, the footer and the slides (one moved, one hidden) and conducts the meeting — the title page, n / N left and the Org name right, the analytics slides with KPI cards and chart beside table inside 16:9', async () => {
  const form = { ...JSON.parse(serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start })), schema: 2, meeting: { hiddenSlides: ['group-flow', 'closure'], teams: [{ name: 'Quality Tools', short: 'QTL', epics: [100] }, { name: 'Platform Services', short: 'PLS', epics: [110] }] } }
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': `${JSON.stringify(form, null, 2)}\n`, 'custom-streams.json': serializeCustomStreams([{ name: 'Platform', rule: 'dp', fuzzy: false, epics: [100] }]) } })
  const { page, context, errors } = await open(gh)
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/213"]').waitFor()

  await navigate(page, 'PI Review setup')
  const tab = page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Meeting presentation' })
  if (await tab.count()) await tab.click()
  const panel = page.locator('article.pir-meeting-setup')
  await panel.getByText(/; hidden: Team dividers and Releases per team, Closure$/).waitFor()
  await panel.getByRole('button', { name: 'Edit meeting presentation…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit the meeting presentation' })
  // The title page: the PI name and the Date start with their defaults; while unused the Title and Subtitle are shown.
  assert.equal(await dialog.getByLabel('PI name and number', { exact: true }).inputValue(), 'PI {PI}')
  assert.equal(await dialog.getByLabel('Date', { exact: true }).inputValue(), '{date}')
  await dialog.getByText('the title slide shows the Title and Subtitle below.', { exact: false }).waitFor()
  await dialog.getByLabel('Org name', { exact: true }).fill('Example Quality Org')
  await dialog.getByLabel('PI name and number', { exact: true }).fill('PI {PI} Review')
  await dialog.getByLabel('QMS', { exact: true }).fill('QMS-0042 rev. 3')
  await dialog.getByLabel('Author', { exact: true }).fill('{builtBy}')
  await dialog.getByLabel('Dept', { exact: true }).fill('Quality Engineering')
  await dialog.getByText('In use: the Title and Subtitle below are not shown.', { exact: false }).waitFor()
  const preview = dialog.getByRole('img', { name: 'Title slide preview' })
  await preview.getByText('Example Quality Org').waitFor()
  await preview.getByText('PI 26.4 Review').waitFor()
  await preview.getByText('Dept: Quality Engineering').waitFor()
  const footerPreview = dialog.getByRole('img', { name: 'Footer preview' })
  assert.deepEqual(await footerPreview.locator('.pir-preview-footer > span').allInnerTexts(), ['2 / 24', '', 'Example Quality Org'])
  await dialog.getByRole('checkbox', { name: 'Platform', exact: true }).check()
  // The Slides list: one row per kind; the Title fixed, with the reason.
  const slides = dialog.getByRole('table', { name: 'Slides', exact: true })
  const names = async () => (await slides.locator('tbody tr td:nth-child(2)').allInnerTexts()).map((name) => name.split(/\n| · /)[0])
  assert.deepEqual((await names()).slice(0, 6), ['Title', 'Agenda', 'Team dividers and Releases per team', 'Closure', 'Features per team', 'Summary'])
  assert.equal(await slides.getByRole('button', { name: 'Move Title up' }).isDisabled(), true)
  assert.equal(await slides.getByRole('button', { name: 'Move Title down' }).isDisabled(), true)
  assert.equal(await slides.getByRole('button', { name: 'Move Agenda up' }).isDisabled(), true, 'nothing above the Title')
  assert.equal(await slides.getByRole('checkbox', { name: 'Show Title' }).isDisabled(), true)
  await slides.getByText('always first and shown').waitFor()
  await slides.getByRole('button', { name: 'Move Learnings up' }).click()
  await until(async () => { const list = await names(); return list.indexOf('Learnings') === list.indexOf('Features not reviewed') - 1 }, 'Learnings above Features not reviewed')
  await slides.getByRole('checkbox', { name: 'Show Repeat carry-overs' }).uncheck()
  await slides.scrollIntoViewIfNeeded()
  await shot(dialog, 'pi-layout-3-slides-setup')
  await dialog.getByRole('button', { name: 'Save to Git' }).click()
  await dialog.waitFor({ state: 'hidden' })
  await until(() => /"orgName": "Example Quality Org"/.test(gh.read('pi-review-form.json') ?? ''), 'the title page in Git')
  const saved = JSON.parse(gh.read('pi-review-form.json')).meeting
  assert.deepEqual({ orgName: saved.orgName, piTitle: saved.piTitle, qms: saved.qms, author: saved.author, dept: saved.dept, titleDate: saved.titleDate, hiddenSlides: saved.hiddenSlides }, { orgName: 'Example Quality Org', piTitle: 'PI {PI} Review', qms: 'QMS-0042 rev. 3', author: '{builtBy}', dept: 'Quality Engineering', titleDate: '{date}', hiddenSlides: ['group-flow', 'closure', 'repeat'] })
  assert.equal(saved.slideOrder.indexOf('learnings'), saved.slideOrder.indexOf('not-reviewed') - 1)
  await panel.getByText(/; hidden: Team dividers and Releases per team, Closure, Repeat carry-overs$/).waitFor()
  await shot(panel, 'pi-layout-7-settings-panel')

  // Conduct the meeting.
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/213"]').waitFor()
  const [download] = await Promise.all([page.waitForEvent('download'), clickMeeting(page.getByRole('button', { name: 'Conduct PI Meeting', exact: true }))])
  const html = readFileSync(await download.path(), 'utf8')
  assert.doesNotMatch(html, /@example\.com|https?:/)
  const { file, requests, problems, close } = await openFile(html, download.suggestedFilename())
  const total = await file.locator('.slide').count()
  const titles = []
  for (let at = 0; at < total; at += 1) titles.push((await file.locator('.slide').nth(at).getAttribute('aria-label')).replace(/^\d+ of \d+: /, ''))
  assert.equal(titles[0], 'PI 2026.4 Review')
  assert.ok(!titles.includes('Repeat carry-overs'), 'the hidden kind is left out')
  assert.equal(titles.indexOf('Learnings'), titles.indexOf('Features not reviewed') - 1, 'the new order')
  const fits = async () => current(file).evaluate((slide) => { const body = slide.querySelector('.body'); const box = slide.getBoundingClientRect(); return body.scrollHeight <= body.clientHeight + 1 && [...slide.querySelectorAll('*')].every((node) => { const at = node.getBoundingClientRect(); return !at.width || (at.right <= box.right + 1 && at.bottom <= box.bottom + 1) }) })
  // The title page: Org name, PI name and number, QMS, Author, Dept, Date — in that order; no footer.
  const title = current(file)
  assert.match(await title.getAttribute('class'), /slide-title title-page/)
  assert.equal(await text(title.locator('p.org')), 'Example Quality Org')
  assert.equal(await text(title.locator('h1')), 'PI 2026.4 Review')
  assert.equal(await text(title.locator('p.qms')), 'QMS-0042 rev. 3')
  assert.deepEqual(await title.locator('dl.title-meta dt').allTextContents(), ['Author', 'Dept', 'Date'])
  const meta = await title.locator('dl.title-meta dd').allTextContents()
  assert.deepEqual(meta.slice(0, 2), ['Rita Gomez', 'Quality Engineering'])
  assert.match(meta[2], /^\d{1,2} [A-Z][a-z]{2} \d{4}$/, 'the build’s date')
  const tops = await Promise.all(['p.org', 'h1', 'p.qms', 'dl.title-meta'].map(async (selector) => (await title.locator(selector).boundingBox()).y))
  assert.deepEqual([...tops].sort((a, b) => a - b), tops, 'top to bottom in the order of the fields')
  assert.equal(await title.locator('footer').count(), 0)
  assert.equal(await fits(), true)
  await shot(file, 'pi-layout-1-title-slide')
  const go = async (name) => { const at = titles.indexOf(name); assert.ok(at >= 0, name); await file.keyboard.press('Home'); await file.locator('#counter', { hasText: `1 / ${total}` }).waitFor(); for (let step = 0; step < at; step += 1) await file.keyboard.press('ArrowRight'); await file.locator('#counter', { hasText: `${at + 1} / ${total}` }).waitFor() }
  // The footer: n / N at the left corner, the Org name at the right corner; the controls below the slide, never over it.
  await go('Summary')
  const footer = current(file).locator('footer')
  assert.equal(await text(footer.locator('.slide-number')), `${titles.indexOf('Summary') + 1} / ${total}`)
  assert.equal(await text(footer.locator('.footer-org')), 'Example Quality Org')
  const [slideBox, numberBox, orgText, controls] = await Promise.all([current(file).boundingBox(), footer.locator('.slide-number').boundingBox(), footer.locator('.footer-org').evaluate((node) => { const range = document.createRange(); range.selectNodeContents(node); const box = range.getBoundingClientRect(); return { x: box.x, width: box.width } }), file.locator('.controls').boundingBox()])
  assert.ok(numberBox.x - slideBox.x < 60, 'the number at the left corner')
  assert.ok(slideBox.x + slideBox.width - (orgText.x + orgText.width) < 60, 'the Org name at the right corner')
  assert.ok(controls.y >= slideBox.y + slideBox.height, 'the controls below the slide, not over the footer')
  await shot(footer, 'pi-layout-2-footer')
  // Every analytics slide: the KPI cards first, then (with a chart) the chart left of the table; inside the 16:9 slide.
  for (const name of ['Features per team', 'Executive summary', 'Review completion per Epic', 'PI-over-PI trend: PI 2026.3 → PI 2026.4', 'Releases in the PI', 'Hours per Epic', 'Utilization', 'Actual hours (team, by month)']) {
    await go(name)
    assert.equal(await current(file).locator('.body > :first-child').evaluate((node) => node.matches('dl.tiles')), true, `${name}: KPI cards first`)
    const pair = current(file).locator('.side-by-side')
    if (await pair.count()) {
      const [chart, sheet] = await Promise.all([pair.first().locator('.side-chart').boundingBox(), pair.first().locator('.side-table').boundingBox()])
      assert.ok(chart.x + chart.width <= sheet.x, `${name}: the chart left of the table`)
    }
    assert.equal(await current(file).locator('.chart-frame').count(), 0, `${name}: no frame`)
    assert.equal(await fits(), true, `${name}: inside the 16:9 slide`)
    if (name === 'Executive summary') await shot(file, 'pi-layout-4-executive-summary')
    if (name === 'Hours per Epic') await shot(file, 'pi-layout-5-hours')
    if (name === 'Features per team') await shot(file, 'pi-layout-6-features-per-group')
  }
  assert.match(await text(current(file).locator('.tiles')), /Peak 220 h .*Spikes 1/)
  assert.deepEqual(requests, [], 'no request leaves the file')
  assert.deepEqual(problems, [])
  await close()
  assert.deepEqual(errors, [])
  await context.close()
})

// PIR-150…PIR-157 (TC-PIR-159 UAT): the PI started before the tool did — the Historical hours (history-hours.json in the
// fake Git, cut-off = the PI's second month) hold its first month: Rita 50 h on Tools, Ken 25 h on Audits and 15 h mapped
// to Feature #201; Azure DevOps also has Tasks of that month (40 h and 20 h) that must not count. From the cut-off on,
// Azure DevOps. Synthetic data only.
test('TC-PIR-159: the Scrum Master conducts the meeting of a PI that started before the cut-off — the first month from Historical hours (said once on each hours slide, rows marked "incl. historical"), the later ones from Azure DevOps, never both; the Team of a Feature with its mapped historical hours', async () => {
  const cutoff = months[1], first = months[0]
  const history = buildHistoryFile({ rows: [
    { person: 'Rita Gomez', month: first, epicId: 100, stream: '', activity: 'Planning sheet', actual: 50 },
    { person: 'Ken Ito', month: first, epicId: 110, stream: '', activity: 'Planning sheet', actual: 25 },
    { person: 'Ken Ito', month: first, epicId: 100, featureId: 201, stream: '', activity: 'Rig upgrade', actual: 15 },
  ], cutoff, source: 'plan.xlsx', sheet: 'TransformedData', importedBy: 'Rita Gomez', streamEpics: {}, people: {} })
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start, meeting: withFeatureSlides() }), 'history-hours.json': serializeHistory(history) } })
  let historyRead = false
  const watched = { ...gh, route: (route) => { if (route.request().url().includes('history-hours.json')) historyRead = true; return gh.route(route) } }
  const { page, context, errors } = await open(watched)
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/213"]').waitFor()
  await until(() => historyRead, 'the Historical hours read from Git')
  const [download] = await Promise.all([page.waitForEvent('download'), clickMeeting(page.getByRole('button', { name: 'Conduct PI Meeting', exact: true }))])
  const html = readFileSync(await download.path(), 'utf8')
  const { file, requests, problems, close } = await openFile(html, download.suggestedFilename())
  const total = await file.locator('.slide').count()
  const titles = []
  for (let at = 0; at < total; at += 1) titles.push(await text(file.locator('.slide').nth(at).locator('h1, h2').first()))
  const go = async (title) => { const at = titles.indexOf(title); assert.ok(at >= 0, title); await file.keyboard.press('Home'); await file.locator('#counter', { hasText: `1 / ${total}` }).waitFor(); for (let step = 0; step < at; step += 1) await file.keyboard.press('ArrowRight'); await file.locator('#counter', { hasText: `${at + 1} / ${total}` }).waitFor() }
  const later = months.slice(1)
  const tools = 50 + 15 + later.reduce((sum, _, at) => sum + (at === later.length - 1 ? 200 : 40), 0), audits = 25 + 20 * later.length
  const label = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${cutoff}-01T00:00:00Z`))
  const note = `Hours before ${label} from Historical hours`
  // Hours per Epic: the first month from the history (not its Azure DevOps Tasks), the note once, the Epics marked.
  await go('Hours per Epic')
  const hoursText = await text(current(file))
  assert.equal(hoursText.split(note).length - 1, 1, 'the note once')
  assert.match(hoursText, new RegExp(`Actual hours ${(tools + audits).toLocaleString('en')} h`))
  assert.match(hoursText, new RegExp(`Tools incl\\. historical #100 ${tools.toLocaleString('en')} h`))
  assert.match(hoursText, new RegExp(`Audits incl\\. historical #110 ${audits.toLocaleString('en')} h`))
  await shot(file, 'pi-history-1-hours')
  // Utilization: the first month marked, the note once.
  await go('Utilization')
  const utilText = await text(current(file))
  assert.equal(utilText.split(note).length - 1, 1)
  const firstLabel = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${first}-01T00:00:00Z`))
  assert.match(utilText, new RegExp(`${firstLabel} incl\\. historical ${(50 + 25 + 15).toLocaleString('en')} h`))
  // The hours trend: the note once.
  await go('Actual hours (team, by month)')
  assert.equal((await text(current(file))).split(note).length - 1, 1)
  // The Feature slide: Ken's 15 h mapped to #201, and the Team line says which earlier hours it holds.
  await go('#201 Lab rig upgrade')
  const team = await text(current(file).locator('p.team'))
  assert.match(team, new RegExp(`^Team · hours in the PI \\(before ${label}: only Historical hours mapped to this Feature\\) Rita Gomez \\(owner\\) 0 h · Ken Ito 15 h$`))
  await shot(file, 'pi-history-2-feature')
  assert.deepEqual(requests, [], 'no request leaves the file')
  assert.deepEqual(problems, [])
  await close()
  assert.deepEqual(errors, [])
  await context.close()
})

// PIR-208, PIR-210 (TC-PIR-285): the S&S IT Windchill export imported under Release Details is counted on Releases in the
// PI — its releases with a document dated in a month of the PI, each once (Remote Viewer 1.6 in two months), a release of
// an earlier PI's month left out — and its Release Classification is "—" with no note. Synthetic export, dated around
// today like the PI.
test('TC-PIR-285: the Scrum Master imports the S&S IT export and conducts the meeting — Releases in the PI counts S&S IT’s releases over the PI’s months, each once, Release Classification "—"', async () => {
  const access = (() => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; if (!value.roles['Scrum Master'].areas.includes('insights')) value.roles['Scrum Master'].areas.push('insights'); value.roles['Scrum Master'].actions.push('windchill.import'); value.members = { 'rita.gomez@example.com': ['Scrum Master'] }; return serializeAccess(value) })()
  const form = { ...JSON.parse(serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start })), schema: 2, meeting: { hiddenSlides: ['group-flow', 'closure'], streams: ['S&S IT'] } }
  const gh = fakeGitHub({ files: { 'access.json': access, 'pi-review-form.json': `${JSON.stringify(form, null, 2)}\n` } })
  const { page, context, errors } = await open(gh)
  const day = (month) => `${month}-15`
  const csv = ['Number,Name,State,Last Modified',
    `DHF-101,Remote Viewer 1.6 Test Plan,Released,${day(months[0])}`,
    `DHF-102,Remote Viewer 1.6 Test Report,Released,${day(months.at(-1))}`,
    `DHF-103,Remote Viewer 1.7 SRS,Released,${day(months.at(-1))}`,
    `DHF-104,Service Tool 3.1 SRS,Released,${dayFromToday(-120)}`].join('\n')
  await navigate(page, 'Import Windchill export')
  await page.getByLabel('Name', { exact: true }).fill('S&S IT')
  await page.locator('input[type=file]').first().setInputFiles({ name: 'sns.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
  await page.locator('.panel').filter({ has: page.locator('h2, h3', { hasText: /^Releases/ }) }).first().waitFor()

  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/213"]').waitFor()
  const [download] = await Promise.all([page.waitForEvent('download'), clickMeeting(page.getByRole('button', { name: 'Conduct PI Meeting', exact: true }))])
  const { file, close } = await openFile(readFileSync(await download.path(), 'utf8'), download.suggestedFilename())
  const total = await file.locator('.slide').count()
  const titles = []
  for (let at = 0; at < total; at += 1) titles.push(await text(file.locator('.slide').nth(at).locator('h1, h2').first()))
  const at = titles.indexOf('Releases in the PI')
  assert.ok(at > 0, titles.join(' | '))
  const slide = file.locator('.slide').nth(at)
  const row = slide.locator('table[aria-label="Releases per stream"] tbody tr').first()
  // PIR-242…PIR-245: Completed 2, Supported = Completed (PIR-244), each month "C / S" (Remote Viewer 1.6 once, in its first
  // month), the breakdown "—" with no note.
  assert.deepEqual(await row.locator('td').evaluateAll((cells) => cells.map((cell) => cell.textContent.trim())), ['Service Platform', '2', '2', ...months.map((_, index) => index === 0 || index === months.length - 1 ? '1 / 1' : '0 / 0'), '—'])
  assert.match(await text(slide), /a month whose 15th day is inside the PI’s dates/)
  if (shots) { await file.keyboard.press('Home'); await file.locator('#counter', { hasText: `1 / ${total}` }).waitFor(); for (let step = 0; step < at; step += 1) await file.keyboard.press('ArrowRight'); await file.locator('#counter', { hasText: `${at + 1} / ${total}` }).waitFor(); await shot(file, 'pi-windchill-1-releases-in-the-pi') }
  await close()
  assert.deepEqual(errors, [])
  await context.close()
})

// PIR-239…PIR-241 (TC-PIR-336 UAT): the Scrum Master chooses the Epics that count for Repeat carry-overs (Tools #100) and
// the tag that leaves a Feature out, saves to Git and conducts the meeting. Git starts with "Long-running after" 1 month,
// so every open Feature of the PI (80 days old) is long-running: Audits' 211, 212, 213 are left out by the Epics, the new
// Tools Feature 214 tagged "Not a carry-over" by the tag; 202 (Tools, carried forward twice) stays.
test('TC-PIR-336: the Scrum Master sets the Epics that count and the no-carry-over tag (Save to Git) and conducts the meeting — Repeat carry-overs lists only the Features that count and says what was left out', async () => {
  const form = { ...JSON.parse(serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start })), schema: 2, meeting: { hiddenSlides: ['group-flow', 'closure'], longRunningMonthsDefault: 1 } }
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': `${JSON.stringify(form, null, 2)}\n` } })
  const { page, context, errors } = await open(gh, [raw(214, 'Feature', 'Rig spares stock', pi, 100, { 'System.Tags': 'Lab; not a carry-over ' })])
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/214"]').waitFor()

  await navigate(page, 'PI Review setup')
  const tab = page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Meeting presentation' })
  if (await tab.count()) await tab.click()
  const panel = page.locator('article.pir-meeting-setup')
  await panel.getByText('Carried forward in at least 2 PIs in a row, or long-running; all Epics').waitFor()
  await panel.getByRole('button', { name: 'Edit meeting presentation…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit the meeting presentation' })
  // Nothing ticked = all Epics (the default); the fetched Epics by name.
  await dialog.getByRole('button', { name: 'Epics that count for Repeat carry-overs: All Epics' }).click()
  await dialog.getByRole('checkbox', { name: 'Tools (#100)' }).check()
  await dialog.getByRole('button', { name: 'Epics that count for Repeat carry-overs: Tools (#100)' }).click()
  // A ";" is refused with the reason; then the tag.
  const tag = dialog.getByLabel('Leave out of Repeat carry-overs: Features tagged')
  assert.equal(await tag.getAttribute('placeholder'), 'e.g. Not a carry-over')
  await tag.fill('Not; a carry-over')
  await dialog.getByRole('button', { name: 'Save to Git' }).click()
  await dialog.locator('.notice', { hasText: 'Leave out of Repeat carry-overs (tag): one line of at most 100 characters, without “;”.' }).waitFor()
  await tag.fill('Not a Carry-over')
  await shot(dialog, 'pi-repeat-1-settings')
  await dialog.getByRole('button', { name: 'Save to Git' }).click()
  await dialog.waitFor({ state: 'hidden' })
  await until(() => /"repeatSkipTag": "Not a Carry-over"/.test(gh.read('pi-review-form.json') ?? ''), 'the settings in Git')
  const saved = JSON.parse(gh.read('pi-review-form.json')).meeting
  assert.deepEqual([saved.repeatEpics, saved.repeatSkipTag], [[100], 'Not a Carry-over'])
  await panel.getByText('Carried forward in at least 2 PIs in a row, or long-running; 1 Epic: Tools (#100); Features tagged “Not a Carry-over” left out').waitFor()

  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/214"]').waitFor()
  const [download] = await Promise.all([page.waitForEvent('download'), clickMeeting(page.getByRole('button', { name: 'Conduct PI Meeting', exact: true }))])
  const { file, requests, problems, close } = await openFile(readFileSync(await download.path(), 'utf8'), download.suggestedFilename())
  const total = await file.locator('.slide').count()
  const titles = []
  for (let at = 0; at < total; at += 1) titles.push(await text(file.locator('.slide').nth(at).locator('h1, h2').first()))
  const at = titles.indexOf('Repeat carry-overs')
  await file.keyboard.press('Home')
  await file.locator('#counter', { hasText: `1 / ${total}` }).waitFor()
  for (let step = 0; step < at; step += 1) await file.keyboard.press('ArrowRight')
  await file.locator('#counter', { hasText: `${at + 1} / ${total}` }).waitFor()
  const slide = await text(current(file))
  assert.match(slide, /, for the Epics chosen\./)
  assert.deepEqual(await current(file).locator('table tbody tr td:first-child').allInnerTexts(), ['202'])
  assert.match(slide, /Left out: 3 Features of Epics not chosen for Repeat carry-overs \(or without an Epic\); 1 Feature tagged “Not a Carry-over”\. The Epics and the tag are set in Admin → PI Review setup → Meeting presentation\./)
  assert.doesNotMatch(slide, /Rig spares stock|Supplier audit pack/)
  await shot(file, 'pi-repeat-2-slide')
  assert.deepEqual(requests, [])
  assert.deepEqual(problems, [])
  await close()
  assert.deepEqual(errors, [])
  await context.close()
})
