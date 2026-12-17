import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { navigate, openPage, startApp, text } from './helpers.mjs'

// PI Review, release 1 (PIR-01…PIR-06; TC-PIR-06, UAT): against a mocked Azure DevOps — the Time Writing fetch, the
// iterations (PI 2026.4 current) and the Comments API with two pages — the current PI is chosen, its Features listed,
// a Feature's Discussion read in the drawer as plain text from both pages, and Read all Discussions completes as a
// background job. Synthetic data only; every step waits for what it needs, never for a time.
// PI Review columns (PIR-07…PIR-10; TC-PIR-09, UAT): Feature 201's newest comment is a review headed "Feature Review for
// PI 2026.4" written with the field headings, so the drawer's Latest review and the table's five columns show it split;
// Feature 202's comments have no "Feature Review for PI …" heading (PIR-49, PIR-50: older reviews and chat do not count),
// so it is Not reviewed and its columns stay empty; Export carries the five columns.
// PI Review keyword fallback (PIR-11; TC-PIR-11, UAT): Feature 204's newest review has no field heading but sentences with
// keywords, so its Struggles, Learnings and Move to Next PI are suggested — marked "(suggested)" with the tooltip — the
// drawer says "Suggested from keywords" and Export's Split from says Keywords (Headings for 201, None for 202).
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const profile = { id: 'tw-pir', url: 'https://dev.azure.com/example/Project/_backlogs/backlog/Team%20A/Features', reason: 'Time Writing', token: 'x'.repeat(52), role: 'time-tracking', creatorEmail: 'lead@example.com' }
const raw = (id, type, title, iterationPath, parent, state = 'Active') => ({ id, rev: 1, fields: { 'System.TeamProject': 'Project', 'System.WorkItemType': type, 'System.Title': title, 'System.State': state, 'System.AreaPath': 'Project\\Quality', 'System.IterationPath': iterationPath, ...(parent ? { 'System.Parent': parent } : {}), 'System.AssignedTo': { displayName: 'Rita Gomez', uniqueName: 'rita.gomez@example.com' } } })
export const piWorld = [
  raw(100, 'Epic', 'DP releases', 'Project'),
  raw(201, 'Feature', 'DP 4.2 release review', 'Project\\PI 2026.4', 100),
  raw(202, 'Feature', 'CP template update', 'Project\\PI 2026.4\\Sprint 2', 100, 'Resolved'),
  // PIR-253: a Feature in the State New is not in PI Review (not listed, counted or read).
  raw(205, 'Feature', 'Gauge study kick-off', 'Project\\PI 2026.4', 100, 'New'),
  raw(203, 'Feature', 'IOCC carry-over', 'Project\\PI 2026.3', 100),
  raw(301, 'User Story', 'Finish IOCC docs', 'Project\\PI 2026.4\\Sprint 2', 203),
]
const dated = (name, path, start, finish) => ({ name, path, attributes: { startDate: `${start}T00:00:00Z`, finishDate: `${finish}T00:00:00Z` } })
const node = (path, children = [], attributes) => ({ name: path.split('\\').at(-1) || 'Project', path: `\\Project\\Iteration${path ? `\\${path}` : ''}`, ...(attributes ? { attributes } : {}), children })
export const piToken = 'page 2/of+2=='
// The Discussion of Feature 201 in two pages (newest first), with a mention, an image, a script and a deleted comment.
const firstPage = [
  { id: 5, text: '<div><b>Feature Review for PI 2026.4</b></div><div><b>Struggles:</b> test rig late</div><div>Learnings: book the rig early<br>share the calendar</div><div>Move to next PI: Yes - waiting for vendor</div>', createdBy: { displayName: 'Ben Okafor' }, createdDate: '2026-11-21T14:30:00Z' },
  { id: 4, text: '<div>Blocked by the <b>test rig</b>, asked <a href="#" data-vss-mention="version:2.0,aa11">@Ana Costa</a> to help</div>', createdBy: { displayName: 'Rita Gomez' }, createdDate: '2026-11-20T09:00:00Z' },
  { id: 3, text: '<p>Lesson: book the rig early</p><script>window.hacked = true</script>', createdBy: { displayName: 'Ben Okafor' }, createdDate: '2026-11-18T09:00:00Z' },
]
// Feature 204 (TC-PIR-11): the newest review without a field heading, an older comment with headings but without the
// review heading (no review, PIR-49).
export const keywordFeature = raw(204, 'Feature', 'Lab move review', 'Project\\PI 2026.4', 100)
const keywordComments = [
  { id: 12, text: '<div>Struggles: old text</div>', createdBy: { displayName: 'Rita Gomez' }, createdDate: '2026-11-10T09:00:00Z' },
  { id: 13, text: '<div>Feature Review for PI 2026.4:</div><div>We were blocked by the vendor for two Sprints. No issues with the docs.</div><div>Next time we book the rig at PI planning.</div><div>Spill over to next PI — partly, the rig test.</div>', createdBy: { displayName: 'Ben Okafor' }, createdDate: '2026-11-22T10:00:00Z' },
]
const secondPage = [
  { id: 2, text: 'Gone', isDeleted: true, createdBy: { displayName: 'Ben Okafor' }, createdDate: '2026-11-10T09:00:00Z' },
  { id: 1, text: '<p>Screenshot <img src="https://example.invalid/x.png" onerror="window.hacked = true"> attached</p>', createdBy: { displayName: 'Ana Costa' }, createdDate: '2026-11-02T09:00:00Z' },
]

// A fake dev.azure.com for the Time Writing fetch, the iterations and the comments; `seen` records the comment URLs.
export function fakeAzure(seen = [], world = piWorld) {
  return (route) => {
    const request = route.request(), url = new URL(request.url()), path = decodeURIComponent(url.pathname)
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Project\\Quality', includeChildren: true }] })
    if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: [{ target: { id: 100 } }] })
    if (path.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: world.filter((item) => ids.includes(item.id)) }) }
    if (path.endsWith('/_apis/wit/wiql')) {
      const query = JSON.parse(request.postData() ?? '{}').query ?? ''
      const parents = (/\[System\.Parent\] IN \(([\d,]+)\)/.exec(query)?.[1] ?? '').split(',').map(Number), after = Number(/\[System\.Id\] > (\d+)/.exec(query)?.[1] ?? 0)
      return json({ workItems: world.filter((item) => parents.includes(item.fields['System.Parent']) && item.id > after).map((item) => ({ id: item.id })) })
    }
    if (path.endsWith('/_apis/work/teamsettings/iterations')) return json({ value: [dated('Sprint 2', 'Project\\PI 2026.4\\Sprint 2', '2000-01-01', '2099-12-31'), dated('Sprint 6', 'Project\\PI 2026.3\\Sprint 6', '2000-01-01', '2000-01-14')] })
    if (path.endsWith('/_apis/wit/classificationnodes/iterations')) return json(node('', [node('PI 2026.3', [node('PI 2026.3\\Sprint 6', [], { startDate: '2000-01-01T00:00:00Z', finishDate: '2000-01-14T00:00:00Z' })]), node('PI 2026.4', [node('PI 2026.4\\Sprint 2', [], { startDate: '2000-01-01T00:00:00Z', finishDate: '2099-12-31T00:00:00Z' })])]))
    const comments = /\/_apis\/wit\/workItems\/(\d+)\/comments$/.exec(path)
    if (comments) {
      seen.push(request.url())
      const token = url.searchParams.get('continuationToken')
      if (comments[1] === '201') return json(token === piToken ? { comments: secondPage, count: 2 } : { comments: firstPage, count: 2, continuationToken: piToken })
      if (comments[1] === '202') return json({ comments: [{ id: 8, text: 'Kick-off: Struggles are expected', createdBy: { displayName: 'Rita Gomez' }, createdDate: '2026-11-01T09:00:00Z' }, { id: 9, text: 'Ready for review', createdBy: { displayName: 'Ana Costa' }, createdDate: '2026-11-19T09:00:00Z' }], count: 2 })
      if (comments[1] === '204') return json({ comments: keywordComments, count: 2 })
      return json({ comments: [], count: 0 })
    }
    return json({ value: [] })
  }
}

// Opens the app with the Time Writing connection, the mocked Azure DevOps, and PI Review open.
export async function openPiReview({ world, ...options } = {}) {
  const seen = []
  const { page, context, errors } = await openPage(app, { roles: 'Tool Owner', ...options, init: (connection) => {
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify([connection]))
    localStorage.setItem('demand-planning-work-email-v1', 'lead@example.com')
  }, initArg: profile })
  await context.route('https://dev.azure.com/**', fakeAzure(seen, world))
  const guide = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(guide, () => guide.getByRole('button', { name: 'Close', exact: true }).last().click())
  await page.reload()
  await navigate(page, 'PI Review')
  return { page, context, errors, seen }
}

// The text of a Feature's cell in the column headed `label` (its sort button's text, without the sort arrow).
async function cell(page, key, label) {
  const headings = await page.locator('.pir-table thead th').evaluateAll((cells) => cells.map((th) => (th.querySelector('.sort-button')?.textContent ?? th.textContent ?? '').replace(/[▴▾]/g, '').trim()))
  const at = headings.indexOf(label)
  assert.ok(at >= 0, `column ${label} in ${headings.join(' | ')}`)
  return text(page.locator(`.pir-table tr[data-row-key="${key}"] td`).nth(at))
}
// The tooltip of a Feature's cell in the column headed `label`.
async function cellTitle(page, key, label) {
  const headings = await page.locator('.pir-table thead th').evaluateAll((cells) => cells.map((th) => (th.querySelector('.sort-button')?.textContent ?? th.textContent ?? '').replace(/[▴▾]/g, '').trim()))
  return page.locator(`.pir-table tr[data-row-key="${key}"] td`).nth(headings.indexOf(label)).getAttribute('title')
}
const localDateTime = (page, iso) => page.evaluate((value) => new Intl.DateTimeFormat(undefined, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' }).format(new Date(value)), iso)
const rowKeys = (page) => page.locator('.pir-table tbody tr[data-row-key]').evaluateAll((rows) => rows.map((row) => row.dataset.rowKey))

test('TC-PIR-06: the current PI is preselected, its Features listed, a Discussion read in the drawer as plain text from both pages, and Read all Discussions completes', async () => {
  const { page, context, errors, seen } = await openPiReview()
  // PIR-02: the current PI (the Sprint dates cover today) is chosen, with the Current PI chip; both PIs are offered, newest first.
  const select = page.getByLabel('PI', { exact: true })
  await page.locator('.pir-filters .pill', { hasText: 'Current PI' }).waitFor()
  assert.equal(await select.inputValue(), 'Project\\PI 2026.4')
  // PIR-33: PI 2026.3 (its Sprint ended in 2000) ended before PI Review starts: not offered.
  assert.deepEqual(await select.locator('option').allInnerTexts(), ['PI 2026.4 (current)'])
  // PIR-03, PIR-04: the PI's Features by ID; the toggle adds the Feature with a User Story in the PI.
  await page.locator('.pir-table tr[data-row-key="example/project/202"]').waitFor()
  assert.deepEqual(await rowKeys(page), ['example/project/201', 'example/project/202'], 'PIR-253: the New Feature 205 is not listed')
  assert.match(await text(page.locator('.pir-table tr[data-row-key="example/project/201"]')), /^201 DP 4\.2 release review DP releases 100 Active Rita Gomez — PI 2026\.4 — — — — — — — — — — Review…$/) // PIR-77: one more — for Old format
  assert.match(await text(page.locator('.data-table-status')), /^2 of 2 Features$/)
  // PIR-296 (TC-PIR-406): Feature ID first, Epic ID beside Epic, both right-aligned.
  const heads = await page.locator('.pir-table thead th').evaluateAll((cells) => cells.map((th) => (th.querySelector('.sort-button')?.textContent ?? th.textContent ?? '').replace(/[▴▾]/g, '').trim()))
  assert.deepEqual(heads.slice(0, 4), ['Feature ID', 'Title', 'Epic', 'Epic ID'])
  assert.equal(await cell(page, 'example/project/201', 'Epic ID'), '100')
  assert.match(await page.locator('.pir-table tr[data-row-key="example/project/201"] td').nth(3).getAttribute('class') ?? '', /align-right/)
  await page.getByRole('checkbox', { name: 'Also Features with User Stories in this PI' }).check()
  await page.locator('.pir-table tr[data-row-key="example/project/203"]').waitFor()
  await page.getByRole('checkbox', { name: 'Also Features with User Stories in this PI' }).uncheck()
  await page.locator('.pir-table tr[data-row-key="example/project/203"]').waitFor({ state: 'detached' })
  // PIR-05: the drawer reads the whole Discussion — both pages, the token sent back URL-encoded — newest first, as text.
  await page.locator('.pir-table tr[data-row-key="example/project/201"] td').nth(1).click()
  const drawer = page.locator('aside.drawer[role="dialog"]', { has: page.getByRole('heading', { name: 'Feature #201', exact: true }) })
  await drawer.waitFor()
  const items = drawer.locator('.pir-comments > li')
  await drawer.getByRole('heading', { name: 'Discussion (4)' }).waitFor()
  assert.deepEqual(await items.locator('.pir-comment-text').allInnerTexts(), ['Feature Review for PI 2026.4\n\nStruggles: test rig late\n\nLearnings: book the rig early\nshare the calendar\n\nMove to next PI: Yes - waiting for vendor', 'Blocked by the test rig, asked @Ana Costa to help', 'Lesson: book the rig early', 'Screenshot [image] attached'])
  assert.match(await text(items.first()), /^Ben Okafor /)
  assert.equal(await drawer.locator('.pir-comments img, .pir-comments script, .pir-comments a').count(), 0, 'no markup rendered')
  assert.equal(await page.evaluate(() => window.hacked), undefined)
  assert.ok(seen.some((url) => url.includes('/workItems/201/comments?') && url.includes(`continuationToken=${encodeURIComponent(piToken)}`)), `second page asked with the token: ${seen.join(' ')}`)
  assert.equal(await drawer.getByRole('link', { name: 'Open in Azure DevOps →' }).getAttribute('href'), 'https://dev.azure.com/example/Project/_workitems/edit/201')
  await page.keyboard.press('Escape')
  await drawer.waitFor({ state: 'detached' })
  assert.equal(await cell(page, 'example/project/201', 'Comments'), '4')
  // PIR-06: Read all Discussions reads the rest as a background job; the Comments column fills in.
  await page.getByRole('button', { name: '↻ Read all Discussions' }).click()
  await page.locator('.jobs-button').click()
  const panel = page.getByRole('dialog', { name: 'Background jobs' })
  const job = panel.locator('li.job', { hasText: 'Reading Discussions · PI 2026.4' })
  await job.filter({ hasText: '1 of 1 read.' }).waitFor()
  await panel.getByRole('button', { name: 'Close', exact: true }).click()
  assert.equal(await cell(page, 'example/project/202', 'Comments'), '2')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-PIR-09: after Read all Discussions the five columns show each Feature\'s newest comment, split by its headings, can be filtered by Move to next PI and are exported', async () => {
  const { page, context, errors } = await openPiReview()
  await page.locator('.pir-table tr[data-row-key="example/project/202"]').waitFor()
  // PIR-09: before a Discussion is read the five columns show "—" with the hint.
  const five = ['Date and Time of Comment', 'Comment', 'Struggles', 'Learnings', 'Move to Next PI']
  const values = async (key) => { const found = []; for (const label of five) found.push(await cell(page, key, label)); return found }
  assert.deepEqual(await values('example/project/201'), ['—', '—', '—', '—', '—'])
  assert.match(await cellTitle(page, 'example/project/201', 'Move to Next PI'), /not read yet: open the Feature, or ↻ Read all Discussions/)
  await page.getByRole('button', { name: '↻ Read all Discussions' }).click()
  await page.locator('.jobs-button').click()
  const panel = page.getByRole('dialog', { name: 'Background jobs' })
  await panel.locator('li.job', { hasText: 'Reading Discussions · PI 2026.4' }).filter({ hasText: '2 of 2 read.' }).waitFor()
  await panel.getByRole('button', { name: 'Close', exact: true }).click()
  // PIR-07, PIR-09: each Feature's newest comment by date — split for 201; for 202 (listed after an older one) whole only.
  assert.deepEqual(await values('example/project/201'), [await localDateTime(page, '2026-11-21T14:30:00Z'), 'Feature Review for PI 2026.4 · Struggles: test rig late · Learnings: book the rig early · share the calendar · Move to next PI: Yes - waiting for vendor', 'test rig late', 'book the rig early · share the calendar', 'Yes — waiting for vendor'])
  // PIR-49, PIR-50: 202's comments carry no "Feature Review for PI 2026.4" heading (an older review, a chat): Not reviewed.
  assert.deepEqual(await values('example/project/202'), ['Not reviewed', '', '', '', ''])
  assert.match(await cellTitle(page, 'example/project/202', 'Date and Time of Comment'), /^Not reviewed: no comment headed “Feature Review for PI 2026\.4”\. Only comments headed “Feature Review for PI …” count as a PI review/)
  assert.match(await cellTitle(page, 'example/project/201', 'Move to Next PI'), /^Yes — waiting for vendor$/)
  // PIR-09: sorted by the date, newest first on the first click; filtered by the Move value.
  const byDate = page.locator('.pir-table thead .sort-button', { hasText: 'Date and Time of Comment' })
  await byDate.click()
  await page.locator('.pir-table thead th[aria-sort="descending"]', { hasText: 'Date and Time of Comment' }).waitFor()
  // (202 is Not reviewed: no date, so the two clicks only reverse the order.)
  const descending = await rowKeys(page)
  assert.deepEqual([...descending].sort(), ['example/project/201', 'example/project/202'])
  await byDate.click()
  await page.locator('.pir-table thead th[aria-sort="ascending"]', { hasText: 'Date and Time of Comment' }).waitFor()
  assert.deepEqual(await rowKeys(page), [...descending].reverse())
  await page.getByRole('button', { name: /^Move to next PI:/ }).click()
  await page.getByRole('listbox', { name: 'Move to next PI' }).getByRole('checkbox', { name: 'Yes', exact: true }).check()
  await page.locator('.pir-table tr[data-row-key="example/project/202"]').waitFor({ state: 'detached' })
  assert.deepEqual(await rowKeys(page), ['example/project/201'])
  await page.keyboard.press('Escape')
  await page.getByRole('listbox', { name: 'Move to next PI' }).waitFor({ state: 'detached' })
  await page.getByRole('button', { name: 'Reset filters' }).click()
  await page.locator('.pir-table tr[data-row-key="example/project/202"]').waitFor()
  // PIR-09: Export carries the five columns, the whole comment with its line breaks.
  const download = page.waitForEvent('download')
  const exportButton = page.locator('.pir-table').getByRole('button', { name: /^Export/ }).first()
  const menu = /▾/.test(await exportButton.innerText())
  await exportButton.click()
  if (menu) await page.getByRole('menuitem', { name: 'CSV (.csv)' }).click()
  const csv = readFileSync(await (await download).path(), 'utf8').replace(/\r\n/g, '\n')
  assert.match(csv, /Date and Time of Comment,Comment,Struggles,Learnings,Move to Next PI/)
  assert.match(csv, /2026-11-21[^,]*,"Feature Review for PI 2026\.4\n\nStruggles: test rig late\n\nLearnings: book the rig early\nshare the calendar\n\nMove to next PI: Yes - waiting for vendor",test rig late,"book the rig early\nshare the calendar",Yes — waiting for vendor/)
  assert.doesNotMatch(csv, /Ready for review/)
  // PIR-10: the drawer shows the latest review split above the Discussion (read already: not read again).
  await page.locator('.pir-table tr[data-row-key="example/project/201"] td').nth(1).click()
  const drawer = page.locator('aside.drawer[role="dialog"]', { has: page.getByRole('heading', { name: 'Feature #201', exact: true }) })
  await drawer.getByRole('heading', { name: 'Discussion (4)' }).waitFor()
  const latest = drawer.getByRole('region', { name: 'Latest review' })
  assert.equal(await text(latest.locator('.pir-comment-head')), `Ben Okafor ${await localDateTime(page, '2026-11-21T14:30:00Z')}`)
  assert.deepEqual(await latest.locator('dd').allInnerTexts(), ['test rig late', 'book the rig early\nshare the calendar', 'Yes — waiting for vendor', '—', '—'])
  await page.keyboard.press('Escape')
  await drawer.waitFor({ state: 'detached' })
  assert.deepEqual(errors, [])
  await context.close()
})

// PI_REVIEW_SHOTS=<folder>: a screenshot of the table with a split and a suggested row for the review (not taken otherwise).
const shots = process.env.PI_REVIEW_SHOTS
test('TC-PIR-11: a newest comment without headings has its Struggles, Learnings and Move to Next PI suggested from keywords, marked, and exported with Split from', async () => {
  const { page, context, errors } = await openPiReview({ world: [...piWorld, keywordFeature], ...(shots ? { width: 1440, height: 900, scale: 2 } : {}) })
  await page.locator('.pir-table tr[data-row-key="example/project/204"]').waitFor()
  await page.getByRole('button', { name: '↻ Read all Discussions' }).click()
  await page.locator('.jobs-button').click()
  const panel = page.getByRole('dialog', { name: 'Background jobs' })
  await panel.locator('li.job', { hasText: 'Reading Discussions · PI 2026.4' }).filter({ hasText: '3 of 3 read.' }).waitFor()
  await panel.getByRole('button', { name: 'Close', exact: true }).click()
  // PIR-11: 204's newest comment (no heading) — the sentences with keywords, each marked "(suggested)"; the sentence
  // "No issues with the docs." is not taken (negation); the Move value only from "partly" right after the phrase.
  const row = 'example/project/204'
  assert.equal(await cell(page, row, 'Struggles'), '(suggested) We were blocked by the vendor for two Sprints.')
  assert.equal(await cell(page, row, 'Learnings'), '(suggested) Next time we book the rig at PI planning.')
  assert.equal(await cell(page, row, 'Move to Next PI'), '(suggested) Partly — the rig test.')
  assert.equal(await page.locator(`.pir-table tr[data-row-key="${row}"] .pir-suggested`).count(), 3)
  const struggles = page.locator(`.pir-table tr[data-row-key="${row}"] td`, { has: page.locator('.pir-suggested', { hasText: 'blocked by the vendor' }) })
  assert.equal(await struggles.getAttribute('title'), 'Suggested from keywords, not headings:\nWe were blocked by the vendor for two Sprints.')
  // PIR-08: 201 split by its headings, not marked.
  assert.equal(await cell(page, 'example/project/201', 'Struggles'), 'test rig late')
  assert.equal(await page.locator('.pir-table tr[data-row-key="example/project/201"] .pir-suggested').count(), 0)
  // PIR-09, PIR-11: the Move filter uses the suggested value too.
  await page.getByRole('button', { name: /^Move to next PI:/ }).click()
  await page.getByRole('listbox', { name: 'Move to next PI' }).getByRole('checkbox', { name: 'Partly', exact: true }).check()
  await page.locator('.pir-table tr[data-row-key="example/project/201"]').waitFor({ state: 'detached' })
  assert.deepEqual(await rowKeys(page), [row])
  await page.keyboard.press('Escape')
  await page.getByRole('listbox', { name: 'Move to next PI' }).waitFor({ state: 'detached' })
  await page.getByRole('button', { name: 'Reset filters' }).click()
  await page.locator('.pir-table tr[data-row-key="example/project/201"]').waitFor()
  if (shots) { mkdirSync(shots, { recursive: true }); await page.emulateMedia({ colorScheme: 'light' }); await page.locator('.pir-table .data-table-scroll').evaluate((box) => { box.scrollLeft = box.scrollWidth }); await page.screenshot({ path: `${shots}/pi-review-split-1440-light.png` }) }
  // PIR-11: Export adds Split from (hidden in the table, exported always): Headings, None, Keywords. PIR-28: Reviewed PI
  // before it (empty: these comments name no reviewed PI).
  const download = page.waitForEvent('download')
  const exportButton = page.locator('.pir-table').getByRole('button', { name: /^Export/ }).first()
  const menu = /▾/.test(await exportButton.innerText())
  await exportButton.click()
  if (menu) await page.getByRole('menuitem', { name: 'CSV (.csv)' }).click()
  const csv = readFileSync(await (await download).path(), 'utf8').replace(/\r\n/g, '\n')
  assert.match(csv, /Struggles,Learnings,Move to Next PI,Review mode,Additional Remarks,Reviewed PI,Split from\n/)
  assert.match(csv, /Yes — waiting for vendor,,,PI 2026\.4,Headings\n/)
  assert.match(csv, /,,,,,,,,,None\n/)
  assert.match(csv, /,We were blocked by the vendor for two Sprints\.,Next time we book the rig at PI planning\.,Partly — the rig test\.,,,PI 2026\.4,Keywords\n?/)
  // PIR-10, PIR-11: the drawer's Latest comment says the texts are suggested.
  await page.locator(`.pir-table tr[data-row-key="${row}"] td`).nth(1).click()
  const drawer = page.locator('aside.drawer[role="dialog"]', { has: page.getByRole('heading', { name: 'Feature #204', exact: true }) })
  await drawer.getByRole('heading', { name: 'Discussion (2)' }).waitFor()
  const latest = drawer.getByRole('region', { name: 'Latest review' })
  assert.match(await text(latest.locator('.pir-suggested-note')), /^Suggested from keywords/)
  assert.deepEqual(await latest.locator('.pir-split.pir-suggested dd').allInnerTexts(), ['We were blocked by the vendor for two Sprints.', 'Next time we book the rig at PI planning.', 'Partly — the rig test.'])
  await page.keyboard.press('Escape')
  await drawer.waitFor({ state: 'detached' })
  assert.deepEqual(errors, [])
  await context.close()
})
