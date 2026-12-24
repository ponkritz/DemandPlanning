import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { navigate, openPage, startApp, text, toggleFilter } from './helpers.mjs'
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
// PIS-19: Features 201 (Rita, closed 30 Nov, in the PI), 202 (Rita, closed 10 Sep, before the PI's first Sprint) and 205
// (Ben, closed on the PI's last day) have a Closed Date.
const closedOn = { 201: '2026-11-30T15:00:00Z', 202: '2026-09-10T15:00:00Z', 205: '2026-12-20T18:00:00Z' }
const raw = (id, title, assignee, iterationPath = 'Project\\PI 2026.4') => ({ id, rev: 1, fields: { 'System.TeamProject': 'Project', 'System.WorkItemType': id === 100 ? 'Epic' : 'Feature', 'System.Title': title, 'System.State': closedOn[id] ? 'Closed' : 'Active', ...(closedOn[id] ? { 'Microsoft.VSTS.Common.ClosedDate': closedOn[id] } : {}), 'System.AreaPath': 'Project\\Quality', 'System.IterationPath': iterationPath, ...(id === 100 ? {} : { 'System.Parent': 100 }), ...(assignee ? { 'System.AssignedTo': assignee } : {}) } })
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
  assert.deepEqual(await sections(page).getByRole('tab').allInnerTexts(), ['Features', 'Summary', 'Setup'])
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
  // PIS-19: Features closed in the PI — Rita 1 (202 closed before the PI), Ben 1 (on the PI's last day), Unassigned 0.
  assert.deepEqual(await cells(summaryTable(page).locator('tr.matrix-total')), ['Total', '6', '3', '3', '0', '50', '1', '', '2'])
  assert.deepEqual([(await cells(summaryRow(page, 'Rita Gomez')))[8], (await cells(summaryRow(page, 'Ben Okafor')))[8], (await cells(summaryRow(page, 'Unassigned')))[8]], ['1', '1', '0'])
  await summaryRow(page, 'Rita Gomez').getByRole('button', { name: 'List the 1 Feature Rita Gomez closed in PI 2026.4' }).click()
  const closedList = page.getByRole('dialog', { name: 'Features Rita Gomez closed in PI 2026.4' })
  await closedList.locator('tbody tr').first().waitFor()
  assert.deepEqual((await closedList.locator('tbody tr').allInnerTexts()).map((row) => row.replace(/\s+/g, ' ').trim()), ['201 Lab rig upgrade November 30, 2026'])
  await closedList.locator('.modal-heading').getByRole('button', { name: 'Close' }).click()
  await closedList.waitFor({ state: 'detached' })
  assert.deepEqual(await tiles(page), ['Review completion (%) 50 6 Features of PI 2026.4', 'Features reviewed 3 of 6 3 Features pending', 'People with pending reviews 1 of 2 people', 'Days to the PI Review meeting 18 December 23, 2026'])
  assert.equal(await page.locator('.notice', { hasText: 'not read yet' }).count(), 0)
  await page.locator('main').evaluate((element) => element.scrollTo?.(0, 0))
  await shot(page, 'pi-summary-tab')
  // PIR-225: the Tool Owner adds a chart over the Summary rows with the dashboard block editor (PGB-39).
  const insights = page.locator('.builtin-insights')
  await insights.getByText('No blocks yet.').waitFor()
  await insights.getByRole('button', { name: '＋ Add block…' }).click()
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
  assert.equal(await theirs.getByRole('button', { name: '＋ Add block…' }).isDisabled(), true)
  assert.match(await text(theirs), /Only the Tool Owner and roles allowed “Build On-Demand Dashboards” add and arrange the charts of PI Review summary\./)
  assert.deepEqual(other.errors, [])
  await other.context.close()
})

// PIR-249, PIR-250 (TC-PIR-346, UAT): the Review filter of the Features tab (the Summary's rule) and the Person and Review
// filters of the Summary, whose Total row, status line and first three tiles follow the people shown.
test('TC-PIR-346: the lead filters the PI Review Features and Summary by review; the Total row and tiles follow; Reset filters restores', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': serializePiFormSetup({ ...builtInFormSetup(), meetingDates: { 'PI 2026.4': '2026-12-23' } }), 'pi-review/discussions/checked.json': checked } })
  const { page, context, errors } = await open(gh, 'rita.gomez@example.com')
  const featureKeys = () => page.locator('.pir-table tbody tr[data-row-key]').evaluateAll((rows) => rows.map((row) => row.getAttribute('data-row-key').split('/').at(-1)).sort())
  const featureStatus = () => text(page.locator('.panel:has(.pir-table) .data-table-status'))
  const resetFeatures = page.locator('.pir-filters').getByRole('button', { name: 'Reset filters' })
  await page.locator('.pir-table tr[data-row-key="example/project/207"]').waitFor()
  // PIR-249: Not read — the Discussions not read yet (Rita's own are read when the page opens, PIR-35).
  await toggleFilter(page, 'Review', 'Not read')
  await until(async () => (await featureKeys()).join() === '205,206,207', 'only the unread Features shown')
  assert.match(await featureStatus(), /^3 of 6 Features/)
  await toggleFilter(page, 'Review', 'Not read')
  // ↻ Read all Discussions; then Not reviewed: no review yet, only one for another PI, or nobody assigned.
  await page.getByRole('button', { name: '↻ Read all Discussions' }).click()
  await toggleFilter(page, 'Review', 'Not reviewed')
  await until(async () => (await featureKeys()).join() === '202,203,207', 'the Not reviewed Features shown')
  await toggleFilter(page, 'Review', 'Not reviewed')
  await toggleFilter(page, 'Review', 'Reviewed')
  await until(async () => (await featureKeys()).join() === '201,205,206', 'the Reviewed Features shown')
  assert.equal(await resetFeatures.isDisabled(), false)
  await resetFeatures.click()
  await until(async () => (await featureKeys()).length === 6, 'every Feature shown again')
  assert.equal(await page.getByRole('button', { name: 'Review: All' }).count(), 1)
  assert.equal(await resetFeatures.isDisabled(), true)

  // PIR-250: the Summary's Person and Review filters.
  await sections(page).getByRole('tab', { name: 'Summary' }).click()
  const summaryStatus = () => text(page.locator('.panel:has(h2:has-text("Review completion by person")) .data-table-status'))
  const people = () => summaryTable(page).locator('tr:not(.matrix-total) td:first-child').allInnerTexts()
  const total = () => cells(summaryTable(page).locator('tr.matrix-total'))
  const resetSummary = page.getByRole('group', { name: 'Summary filters' }).getByRole('button', { name: 'Reset filters' })
  await until(async () => (await summaryStatus()) === '3 of 3 people · 6 Features' && (await total())[4] === '0', 'every Discussion read')
  assert.equal(await resetSummary.isDisabled(), true)
  // PI Review filter row (product owner, 14 Dec 2026: "all the filters of the same height, aligned in the same row, neat"): the PI picker,
  // Person, Review and Reset filters are 36 px high, on one row, their bottoms aligned — on the Summary and on the Features tab.
  const rowOf = async (group) => group.locator('select, .multi-button, > button').evaluateAll((controls) => controls.map((control) => { const box = control.getBoundingClientRect(); return { height: Math.round(box.height), bottom: Math.round(box.bottom) } }))
  const summaryRow = await rowOf(page.getByRole('group', { name: 'Summary filters' }))
  assert.equal(summaryRow.length, 4, 'PI, Person, Review and Reset filters')
  assert.ok(summaryRow.every((box) => box.height === 36 && box.bottom === summaryRow[0].bottom), `one height, one row: ${JSON.stringify(summaryRow)}`)
  await toggleFilter(page, 'Person', 'Rita Gomez')
  await until(async () => (await summaryStatus()) === '1 of 3 people · 3 Features', 'Rita’s row only')
  assert.deepEqual(await people(), ['Rita Gomez'])
  assert.deepEqual(await total(), ['Total of the people shown', '3', '1', '2', '0', '33', '1', '', '1'], 'PIS-19: Rita’s Features closed in the PI')
  assert.deepEqual(await tiles(page), ['Review completion (%) 33 3 Features of the people shown', 'Features reviewed 1 of 3 2 Features pending', 'People with pending reviews 1 of 1 person', 'Days to the PI Review meeting 18 December 23, 2026'])
  // Both filters together: Rita is not Reviewed — no row.
  await toggleFilter(page, 'Review', 'Reviewed')
  await page.getByText('No person matches the filters.').waitFor()
  await toggleFilter(page, 'Person', 'Rita Gomez')
  await until(async () => (await summaryStatus()) === '1 of 3 people · 2 Features', 'the Reviewed people only')
  assert.deepEqual(await people(), ['Ben Okafor'])
  assert.deepEqual(await total(), ['Total of the people shown', '2', '2', '0', '0', '100', '0', '', '1'])
  assert.match((await tiles(page))[0], /^Review completion \(%\) 100 2 Features of the people shown$/)
  // Not reviewed: Rita and the Unassigned row.
  await toggleFilter(page, 'Review', 'Reviewed')
  await toggleFilter(page, 'Review', 'Not reviewed')
  await until(async () => (await people()).join() === 'Rita Gomez,Unassigned', 'the Not reviewed people')
  // Reset filters: the whole PI again.
  await resetSummary.click()
  await until(async () => (await summaryStatus()) === '3 of 3 people · 6 Features', 'every person shown again')
  assert.deepEqual(await total(), ['Total', '6', '3', '3', '0', '50', '1', '', '2'])
  assert.deepEqual(await tiles(page), ['Review completion (%) 50 6 Features of PI 2026.4', 'Features reviewed 3 of 6 3 Features pending', 'People with pending reviews 1 of 2 people', 'Days to the PI Review meeting 18 December 23, 2026'])
  assert.equal(await resetSummary.isDisabled(), true)
  assert.deepEqual(errors, [])
  await context.close()
})
