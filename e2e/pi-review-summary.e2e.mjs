import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { navigate, openPage, startApp, text } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'
import { buildReviewComment } from '../src/piReviewPost.ts'
import { builtInFormSetup, serializePiFormSetup } from '../src/piReviewSetup.ts'

// PI Review → Summary (PIR-223…PIR-226; TC-PIR-315, UAT) against a mocked GitHub (access.json, pi-review-form.json with
// the PI Review meeting of PI 2026.4 on 23 Dec, the PI review store's checked.json) and a fake dev.azure.com (the Time
// Writing fetch, PI 2026.4 ending on 20 Dec, the Discussions). The browser's clock is fixed on 5 Dec 2026 (no reminder
// yet). Rita Gomez (Tool Owner) has Features 201 (her review, Move Yes), 202 (only a review for PI 2026.3) and 203 (no
// comment); Ben Okafor (Scrum Master) has 205 and 206, both reviewed by him; 207 has nobody assigned. Synthetic data only;
// every step waits for what it needs, never for a time (CI-12).
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })
const shots = process.env.PI_SUMMARY_SHOTS
const shot = async (target, name) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await target.screenshot({ path: `${shots}/${name}.png` }) }

const when = new Date('2026-12-05T09:00:00')
const rita = { displayName: 'Rita Gomez', uniqueName: 'rita.gomez@example.com' }
const ben = { displayName: 'Ben Okafor', uniqueName: 'ben.okafor@example.com' }
const raw = (id, title, assignee, iterationPath = 'Project\\PI 2026.4') => ({ id, rev: 1, fields: { 'System.TeamProject': 'Project', 'System.WorkItemType': id === 100 ? 'Epic' : 'Feature', 'System.Title': title, 'System.State': 'Active', 'System.AreaPath': 'Project\\Quality', 'System.IterationPath': iterationPath, ...(id === 100 ? {} : { 'System.Parent': 100 }), ...(assignee ? { 'System.AssignedTo': assignee } : {}) } })
const world = [raw(100, 'DP releases', undefined, 'Project'), raw(201, 'Lab rig upgrade', rita), raw(202, 'Supplier audit pack', rita), raw(203, 'Fixture library refresh', rita), raw(205, 'Gauge study', ben), raw(206, 'Calibration log', ben), raw(207, 'Torque tool checks')]
const review = (id, author, move, reviewedPi = 'PI 2026.4', date = '2026-12-03T10:00:00Z') => ({ id, text: buildReviewComment({ learnings: 'Calibrate first', struggles: 'None', move, moveReason: move === 'Yes' ? 'The supplier is late' : '', movePi: 'PI 2027.1', mode: 'Review Offline', remarks: '', reviewedPi }), createdBy: author, createdDate: date })
const comments = { 201: [review(1, rita, 'Yes')], 202: [review(2, rita, 'No', 'PI 2026.3', '2026-09-10T10:00:00Z')], 205: [review(3, ben, 'Partly', 'PI 2026.4', '2026-12-04T08:00:00Z')], 206: [review(4, ben, 'No', 'PI 2026.4', '2026-12-02T08:00:00Z')] }
const span = (from, to) => ({ startDate: `${from}T00:00:00Z`, finishDate: `${to}T00:00:00Z` })
const node = (path, children = [], attributes) => ({ name: path.split('\\').at(-1) || 'Project', path: `\\Project\\Iteration${path ? `\\${path}` : ''}`, ...(attributes ? { attributes } : {}), children })
const tree = node('', [node('PI 2026.4', [node('PI 2026.4\\Sprint 1', [], span('2026-09-21', '2026-11-15')), node('PI 2026.4\\Sprint 2', [], span('2026-11-16', '2026-12-20'))])])
const policy = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.members = { 'rita.gomez@example.com': ['Tool Owner'], 'ben.okafor@example.com': ['Scrum Master'] }; return serializeAccess(value) }
const checked = JSON.stringify({ schema: 1, kind: 'pi-review-checked', lastCheck: { at: when.toISOString(), by: 'Rita Gomez' }, features: {} })
const until = async (check, what) => { for (const end = Date.now() + 60000; Date.now() < end;) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)) } assert.fail(`timed out waiting for ${what}`) }

function fakeAzure(reads) {
  return (route) => {
    const request = route.request(), path = decodeURIComponent(new URL(request.url()).pathname)
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (request.method() !== 'GET' && request.method() !== 'POST') return json({ message: 'read only' }, 405)
    if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Project\\Quality', includeChildren: true }] })
    if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: [{ target: { id: 100 } }] })
    if (path.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: world.filter((item) => ids.includes(item.id)) }) }
    if (path.endsWith('/_apis/wit/wiql')) {
      const query = JSON.parse(request.postData() ?? '{}').query ?? ''
      const parents = (/\[System\.Parent\] IN \(([\d,]+)\)/.exec(query)?.[1] ?? '').split(',').map(Number), after = Number(/\[System\.Id\] > (\d+)/.exec(query)?.[1] ?? 0)
      return json({ workItems: world.filter((item) => parents.includes(item.fields['System.Parent']) && item.id > after).map((item) => ({ id: item.id })) })
    }
    if (path.endsWith('/_apis/work/teamsettings/iterations')) return json({ value: [] })
    if (path.endsWith('/_apis/wit/classificationnodes/iterations')) return json(tree)
    if (/\/teams\/[^/]+\/members/.test(path)) return json({ value: [] })
    const found = /\/_apis\/wit\/workItems\/(\d+)\/comments$/.exec(path)
    if (found) { const list = comments[Number(found[1])] ?? []; reads.push(Number(found[1])); return json({ comments: list, count: list.length }) }
    return json({ value: [] })
  }
}

async function open(gh, email) {
  const reads = []
  const profile = { id: 'tw-pir', url: 'https://dev.azure.com/example/Project/_backlogs/backlog/Team%20A/Features', reason: 'Time Writing', token: 'x'.repeat(52), role: 'time-tracking', creatorEmail: email }
  const { page, context, errors } = await openPage(app, { width: 1440, height: 900, scale: shots ? 2 : undefined, init: ({ connection, email }) => {
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify([connection]))
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', email)
    localStorage.setItem('demand-planning-risk-asked-v1', JSON.stringify({ schema: 1, people: { [email]: '2026-12' } }))
  }, initArg: { connection: profile, email }, routes: async (context) => {
    await context.clock.setFixedTime(when)
    await context.route('https://api.github.com/**', gh.route)
    await context.route('https://dev.azure.com/**', fakeAzure(reads))
  } })
  await page.emulateMedia({ colorScheme: 'light' })
  await navigate(page, 'PI Review')
  await until(async () => (await page.getByLabel('PI', { exact: true }).inputValue().catch(() => '')) === 'Project\\PI 2026.4', 'PI 2026.4 chosen')
  return { page, context, errors, reads }
}
const sections = (page) => page.getByRole('tablist', { name: 'PI Review sections' })
const summaryTable = (page) => page.locator('.panel:has(h2:has-text("Review completion by person")) tbody')
// A person's row of the Summary table, by the Person cell.
const summaryRow = (page, person) => summaryTable(page).locator('tr:not(.matrix-total)').filter({ has: page.locator('td:first-child', { hasText: new RegExp(`^${person}$`) }) })
const cells = async (row) => (await row.locator('td').allInnerTexts()).map((cell) => cell.replace(/\s+/g, ' ').trim())
const tiles = async (page) => (await page.locator('main .metric-grid article').allInnerTexts()).map((tile) => tile.replace(/\s+/g, ' ').trim())

test('TC-PIR-315: the Summary tab of PI Review counts each person’s reviews for the PI, ↻ Read all Discussions completes it, the Tool Owner adds a chart that everyone sees', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': serializePiFormSetup({ ...builtInFormSetup(), meetingDates: { 'PI 2026.4': '2026-12-23' } }), 'pi-review/discussions/checked.json': checked } })
  const { page, context, errors, reads } = await open(gh, 'rita.gomez@example.com')
  // PIR-223: Features is the first tab and shown by default; the page's table is unchanged.
  assert.deepEqual(await sections(page).getByRole('tab').allInnerTexts(), ['Features', 'Summary'])
  assert.equal(await sections(page).getByRole('tab', { name: 'Features' }).getAttribute('aria-selected'), 'true')
  await page.locator('.pir-table tr[data-row-key="example/project/207"]').waitFor()
  await sections(page).getByRole('tab', { name: 'Summary' }).click()
  // Rita's own Discussions are read when the page opens (PIR-35); Ben's and the unassigned Feature are not read yet:
  // counted as Not read, no share worked out — never a guess.
  await until(async () => (await summaryRow(page, 'Rita Gomez').count()) > 0 && (await cells(summaryRow(page, 'Rita Gomez')))[4] === '0', 'Rita’s reviews read')
  const ritaCells = await cells(summaryRow(page, 'Rita Gomez'))
  assert.deepEqual(ritaCells.slice(0, 7), ['Rita Gomez', '3', '1', '2', '0', '33', '1'])
  assert.match(ritaCells[7], /Dec.* 2026/, 'her newest counted review')
  assert.deepEqual((await cells(summaryRow(page, 'Ben Okafor'))).slice(0, 6), ['Ben Okafor', '2', '0', '0', '2', '—'])
  assert.match((await tiles(page))[0], /^Review completion \(%\) — 3 Features not read yet$/)
  await page.locator('.notice', { hasText: '3 Features of PI 2026.4 are not read yet' }).waitFor()
  // PIR-224: ↻ Read all Discussions (the page's own action) reads the others; the rows and tiles follow.
  await page.getByRole('button', { name: '↻ Read all Discussions' }).click()
  await until(async () => (await cells(summaryRow(page, 'Ben Okafor')))[2] === '2', 'Ben’s reviews read')
  assert.ok([205, 206, 207].every((id) => reads.includes(id)))
  await until(async () => (await cells(summaryRow(page, 'Unassigned')))[4] === '0', 'the unassigned Feature read')
  assert.deepEqual((await cells(summaryRow(page, 'Ben Okafor'))).slice(0, 7), ['Ben Okafor', '2', '2', '0', '0', '100', '0'])
  assert.deepEqual((await cells(summaryRow(page, 'Unassigned'))).slice(0, 7), ['Unassigned', '1', '0', '1', '0', '0', '0'])
  assert.deepEqual(await summaryTable(page).locator('tr:not(.matrix-total) td:first-child').allInnerTexts(), ['Ben Okafor', 'Rita Gomez', 'Unassigned'], 'by name, Unassigned last')
  assert.deepEqual(await cells(summaryTable(page).locator('tr.matrix-total')), ['Total', '6', '3', '3', '0', '50', '1', ''])
  assert.deepEqual(await tiles(page), ['Review completion (%) 50 6 Features of PI 2026.4', 'Features reviewed 3 of 6 3 Features pending', 'People with pending reviews 1 of 2 people', 'Days to the PI Review meeting 18 December 23, 2026'])
  assert.equal(await page.locator('.notice', { hasText: 'not read yet' }).count(), 0)
  await page.locator('main').evaluate((element) => element.scrollTo?.(0, 0))
  await shot(page, 'pi-summary-tab')
  // PIR-225: the Tool Owner adds a chart over the Summary rows with the dashboard block editor (PGB-39).
  const insights = page.locator('.builtin-insights')
  await insights.getByText('No charts yet.').waitFor()
  await insights.getByRole('button', { name: '＋ Add chart…' }).click()
  const block = page.getByRole('dialog', { name: 'Add a block' })
  await block.getByLabel('Title').fill('Pending reviews by person')
  await block.getByRole('radio', { name: 'Bar chart' }).check()
  await block.getByLabel('Categories by').selectOption({ label: 'Person (Dropdown)' })
  await block.getByLabel('Measure').selectOption('sum')
  await block.getByLabel('Of the Number column').selectOption('pending')
  await shot(page, 'pi-summary-add-chart')
  await block.getByRole('button', { name: 'Add block' }).click()
  await block.waitFor({ state: 'detached' })
  const chart = insights.locator('.dsh-block', { has: page.locator('h2', { hasText: 'Pending reviews by person' }) })
  await chart.locator('.viz-root').waitFor()
  await insights.evaluate((element) => element.scrollIntoView({ block: 'start' }))
  await shot(page, 'pi-summary-chart')
  // PIR-226: saved in its own file, the chart's settings only — no name, no figure.
  const file = 'dashboards/builtin-pireviewsummary.json'
  await until(() => gh.read(file) != null, 'the chart saved to Git')
  const saved = JSON.parse(gh.read(file))
  assert.deepEqual(saved.blocks.map((entry) => [entry.title, entry.type, entry.source, entry.category, entry.value]), [['Pending reviews by person', 'bar', 'builtin:pireviewsummary', 'person', 'pending']])
  assert.doesNotMatch(gh.read(file), /Rita|Ben|Okafor|Gomez|Unassigned/)
  // The tab is remembered in this browser: after a reload the Summary opens with its chart, read from Git.
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await navigate(page, 'PI Review')
  assert.equal(await sections(page).getByRole('tab', { name: 'Summary' }).getAttribute('aria-selected'), 'true')
  await chart.locator('.viz-root').waitFor()
  assert.deepEqual(errors, [])
  await context.close()

  // Everyone who sees the page sees the charts: the Scrum Master (no "Build On-Demand Dashboards") reads them, read only.
  const other = await open(gh, 'ben.okafor@example.com')
  await sections(other.page).getByRole('tab', { name: 'Summary' }).click()
  const theirs = other.page.locator('.builtin-insights')
  await theirs.locator('.dsh-block', { has: other.page.locator('h2', { hasText: 'Pending reviews by person' }) }).locator('.viz-root').waitFor()
  assert.equal(await theirs.getByRole('button', { name: '＋ Add chart…' }).isDisabled(), true)
  assert.match(await text(theirs), /Only the Tool Owner and roles allowed “Build On-Demand Dashboards” add and arrange the charts of PI Review summary\./)
  assert.deepEqual(other.errors, [])
  await other.context.close()
})
