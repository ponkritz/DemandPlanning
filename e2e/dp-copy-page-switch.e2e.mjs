import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { cachedRoles, openPage, startApp } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'

// NFR-12 (TC-PERF-04): a copy of Digital Platform added by the Tool Owner (Duplicate stream…, STR-25), here
// "Lab Platform [Copy]" in custom-streams.json. With its connection, a large synthetic Release query (1,500 releases) and
// a large QMS-0025 board (2,500 Features with a User Story and a Task each), its page opens, and switching to another page and back — also through Digital Platform
// — never blocks the window for more than 2 seconds (times the CPU slowdown of CI-12): the QMS-0025 match is worked out
// once, not at every render (KB-361, the freeze on the copy of Digital Platform). The on-prem query server (read only),
// dev.azure.com and GitHub are mocked; nothing is written. Synthetic data only; every step waits for what it needs.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const releasesCount = 1500, featuresCount = 2500
const now = new Date()
const day = (days) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + days)).toISOString().slice(0, 10)
const programs = Array.from({ length: 20 }, (_, i) => `Program${i}`)
const releases = Array.from({ length: releasesCount }, (_, i) => ({ id: 10000 + i, name: `Product${i % 300}`, release: `${1 + (i % 7)}.${Math.floor(i / 300)}`, program: programs[i % 20], off: (i % 360) - 180 }))
const fieldList = [['System.Id', 'ID'], ['System.Title', 'Title'], ['System.AssignedTo', 'Assigned To'], ['Custom.PsName', 'PsName'], ['Custom.Release', 'Release'], ['Custom.SourceProgram', 'SourceProgram'], ['Custom.DRPEDate', 'DRPEDate'], ['Custom.DRPEStatus', 'DRPEStatus'], ['Custom.DRfHDate', 'DRfHDate'], ['Custom.DRfHStatus', 'DRfHStatus'], ['Custom.DDTDate', 'DDTDate'], ['Custom.DDTStatus', 'DDTStatus']]
const dpQuery = `SELECT ${fieldList.map(([ref]) => `[${ref}]`).join(', ')} FROM WorkItems WHERE [System.WorkItemType] = 'Release'`
const dpRaw = (entry) => ({ id: entry.id, rev: 1, fields: { 'System.TeamProject': 'DP', 'System.WorkItemType': 'Release', 'System.Title': `${entry.name} ${entry.release}`, 'System.State': 'Active', 'System.AreaPath': 'DP', 'System.IterationPath': 'DP', 'System.AssignedTo': `Person ${entry.id % 37}`, 'Custom.PsName': entry.name, 'Custom.Release': entry.release, 'Custom.SourceProgram': entry.program, 'Custom.DRPEDate': `${day(entry.off - 90)}T00:00:00Z`, 'Custom.DRPEStatus': 'Done', 'Custom.DRfHDate': `${day(entry.off - 30)}T00:00:00Z`, 'Custom.DRfHStatus': entry.off < 30 ? 'Done' : 'Planned', 'Custom.DDTDate': `${day(entry.off)}T00:00:00Z`, 'Custom.DDTStatus': entry.off < 0 ? 'Done' : 'Planned' } })
const releaseById = new Map(releases.map((entry) => [entry.id, entry]))
function fakeQueryServer(route) {
  const request = route.request(), path = decodeURIComponent(new URL(request.url()).pathname)
  const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  if (path.endsWith('/_apis/wit/fields')) return json({ value: fieldList.map(([referenceName, name]) => ({ referenceName, name })) })
  if (path.endsWith('/_apis/wit/wiql')) { const from = Number(/\[System\.Id\] > (\d+)/.exec(JSON.parse(request.postData() ?? '{}').query ?? '')?.[1] ?? 0); return json({ workItems: releases.filter((entry) => entry.id > from).map((entry) => ({ id: entry.id })) }) }
  if (path.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: ids.map((id) => releaseById.get(id)).filter(Boolean).map(dpRaw) }) }
  return json({ value: [] })
}
// QMS-0025: two Epics; Features titled like the releases (a third exactly, the others close), each with a User Story and a Task.
const twRaw = (id, type, title, parent) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Quality', 'System.WorkItemType': type, 'System.Title': title, 'System.State': 'Active', 'System.AreaPath': 'Quality\\DP', 'System.IterationPath': 'Quality\\PI 1', ...(parent ? { 'System.Parent': parent } : {}) } })
const world = [twRaw(100, 'Epic', 'DP releases'), twRaw(300, 'Epic', 'Lab releases')]
for (let i = 0; i < featuresCount; i++) {
  const entry = releases[i % releasesCount], id = 100000 + i
  world.push(twRaw(id, 'Feature', i % 3 === 0 ? `${entry.program} | ${entry.name} | ${entry.release}` : `${entry.program} ${entry.name}x ${entry.release}`, i % 2 ? 300 : 100))
  world.push(twRaw(200000 + i, 'User Story', `PRD ${entry.name} ${entry.release}`, id))
  world.push(twRaw(300000 + i, 'Task', `Time writing ${entry.name}`, 200000 + i))
}
const worldById = new Map(world.map((item) => [item.id, item])), children = new Map()
for (const item of world) { const parent = item.fields['System.Parent']; if (parent) children.set(parent, [...(children.get(parent) ?? []), item]) }
function fakeAzure(route) {
  const request = route.request(), path = decodeURIComponent(new URL(request.url()).pathname)
  const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Quality\\DP', includeChildren: true }] })
  if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: [{ target: { id: 100 } }, { target: { id: 300 } }] })
  if (path.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: ids.map((id) => worldById.get(id)).filter(Boolean) }) }
  if (path.endsWith('/_apis/wit/wiql')) {
    const query = JSON.parse(request.postData() ?? '{}').query ?? ''
    const one = /\[System\.Parent\] = (\d+)/.exec(query), many = /\[System\.Parent\] IN \(([\d,\s]+)\)/.exec(query)
    const parents = one ? [Number(one[1])] : (many?.[1] ?? '').split(',').map(Number), from = Number(/\[System\.Id\] > (\d+)/.exec(query)?.[1] ?? 0)
    return json({ workItems: parents.flatMap((parent) => children.get(parent) ?? []).filter((item) => item.id > from).map((item) => ({ id: item.id })) })
  }
  return json({ value: [] })
}
const shownName = 'Lab Platform [Copy]'
const customStreams = JSON.stringify({ schema: 1, kind: 'custom-streams', streams: [{ name: shownName, rule: 'dp', fuzzy: true, epics: [300], copyOf: 'DP' }] })
const profiles = [
  { id: 'tw', url: 'https://dev.azure.com/example/Quality/_backlogs/backlog/Team%20A/Epics', token: 'x'.repeat(52), reason: 'QMS-0025', role: 'time-tracking', showInMenu: true, creatorEmail: 'lead@example.com' },
  { id: 'dp', url: 'https://azure.example.com/tfs/Collection/DP', baseUrl: 'https://azure.example.com/tfs', token: 'e2e-token-0123456789', reason: 'DP', viewName: 'DP', role: 'release-source', query: dpQuery, showInMenu: true },
  // The copy's own connection, named after it (STR-25).
  { id: 'ped', url: 'https://azure.example.com/tfs/Collection/DP', baseUrl: 'https://azure.example.com/tfs', token: 'e2e-token-0123456789', reason: shownName, viewName: shownName, role: 'release-source', query: dpQuery, showInMenu: true },
]

test('TC-PERF-04: a copy of Digital Platform with a large Release query and board — switching to another page and back never blocks for more than 2 seconds', async () => {
  const slowdown = Number(process.env.E2E_CPU_SLOWDOWN ?? 1), limit = 2000 * slowdown
  const gh = fakeGitHub({ files: { 'access.json': cachedRoles('Tool Owner'), 'custom-streams.json': customStreams } })
  const { page, context, errors } = await openPage(app, { width: 1440, height: 900, roles: true, init: ({ list }) => {
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', 'lead@example.com')
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(list))
  }, initArg: { list: profiles } })
  await context.route('https://api.github.com/**', gh.route)
  await context.route('https://dev.azure.com/**', fakeAzure)
  await context.route('https://azure.example.com/**', fakeQueryServer)
  for (const title of ['Get started', 'Could not fetch from Azure DevOps']) {
    const dialog = page.getByRole('dialog').filter({ hasText: title })
    await page.addLocatorHandler(dialog, () => dialog.getByRole('button', { name: 'Close', exact: true }).last().click())
  }
  // Long tasks of the page (PerformanceObserver), from the first load.
  await page.addInitScript(() => {
    window.__longTasks = []
    new PerformanceObserver((list) => { for (const entry of list.getEntries()) window.__longTasks.push({ start: entry.startTime, ms: entry.duration }) }).observe({ type: 'longtask', buffered: true })
  })
  page.setDefaultTimeout(120000 * slowdown)
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  const menu = (name) => page.locator('.sidebar nav button').filter({ hasText: name }).first()
  const releasesTable = () => page.locator('.panel', { has: page.locator('h2', { hasText: /^Releases/ }) }).first()
  // Listed once in the menu, under Release Details (not under Other views).
  await menu(shownName).waitFor()
  assert.equal(await page.locator('.sidebar nav button').filter({ hasText: shownName }).count(), 1, 'one menu entry')

  // The whole QMS-0025 board is read at the start (Time Writing connection): its item count in the header.
  await page.locator('.topbar').getByText(`${2 + featuresCount * 3} items`).waitFor()
  // Fetch each Release query and show All months.
  const dpName = /(^|[^A-Za-z[])Digital Platform$/
  for (const [name, title] of [[shownName, shownName], [dpName, 'Digital Platform']]) {
    await menu(name).click()
    await page.locator('.page-loading').waitFor({ state: 'detached' })
    await page.locator('h1', { hasText: title }).first().waitFor()
    const fetch = page.getByRole('button', { name: /^Fetch from Azure$/ }).first()
    // The page may load the data itself just before the click (the button is gone then): the rows below are what counts.
    if (await fetch.count()) await fetch.click({ timeout: 10000 * slowdown }).catch(() => {})
    await page.getByLabel('Period', { exact: true }).selectOption('all')
    await releasesTable().locator('td', { hasText: /Feature \d+ \(?\d+%/ }).first().waitFor()
  }
  // The fetches' background work (saving the results, Git) is done; then each page once more, so that what is measured
  // below is leaving and coming back (NFR-12), not the first QMS-0025 match of data saved again meanwhile.
  await page.locator('.jobs-button').getByText('Jobs done').waitFor()
  for (const name of [dpName, shownName]) {
    await menu(name).click()
    await page.locator('.page-loading').waitFor({ state: 'detached' })
    await releasesTable().locator('td', { hasText: /Feature \d+ \(?\d+%/ }).first().waitFor()
  }
  // Read like Digital Platform: DP's counts and its QMS-0025 match column, with a Feature matched.
  const counts = await page.locator('.release-counts').first().innerText()
  for (const part of ['Completed', 'Supported', 'What was counted']) assert.ok(counts.includes(part), `the copy shows ${part}`)

  // Each step: the long tasks from its click until what it needs is shown and two frames have been drawn.
  const steps = []
  async function step(label, action, ready) {
    const from = await page.evaluate(() => performance.now())
    await action()
    await ready()
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 0)))))
    const long = await page.evaluate((start) => window.__longTasks.filter((entry) => entry.start >= start).map((entry) => Math.round(entry.ms)), from)
    steps.push({ label, longest: Math.max(0, ...long) })
  }
  const pulse = /^\W*Pulse Check$/
  const leave = () => step('leave', () => menu(pulse).click(), async () => { await page.locator('.page-loading').waitFor({ state: 'detached' }); await page.locator('.release-page').first().waitFor({ state: 'detached' }); await page.locator('h1', { hasText: 'Pulse Check' }).first().waitFor() })
  const open = (name, label) => step(label, () => menu(name).click(), async () => { await page.locator('.page-loading').waitFor({ state: 'detached' }); await releasesTable().locator('td', { hasText: /Feature \d+ \(?\d+%/ }).first().waitFor() })
  // Three rounds; the best of each step counts: a busy machine stops the page now and then, slow code is slow in every round.
  for (let round = 0; round < 3; round++) {
    await leave()
    await open(shownName, 'back to the copy')
    await open(dpName, 'Digital Platform')
    await open(shownName, 'the copy again')
  }
  const all = steps.splice(0)
  for (const label of new Set(all.map((entry) => entry.label))) steps.push({ label, longest: Math.min(...all.filter((entry) => entry.label === label).map((entry) => entry.longest)) })
  if (process.env.E2E_SHOW_STEPS) console.log(JSON.stringify(all))
  for (const entry of steps) assert.ok(entry.longest < limit, `${entry.label}: the longest task took ${entry.longest} ms (limit ${limit} ms): ${JSON.stringify(steps)}`)
  assert.deepEqual(errors, [])
})
