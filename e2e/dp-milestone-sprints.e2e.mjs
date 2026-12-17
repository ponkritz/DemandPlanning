import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { cachedRoles, navigate, openPage, startApp, text } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'

// DP milestone Sprints (DMS-01…DMS-19; TC-DMS-01, UAT), against a mocked GitHub, a mocked on-prem DP query
// (azure.example.com, read only — any write is recorded) and a mocked dev.azure.com that records every change of a work
// item. One DP release with PRD and DT Done and SFV Planned; its Feature on the Time Writing connection has the
// stories PRD, SFV, DT and two IQOQ. While the switch is Off the plan is shown and nothing is written; the Tool Owner
// switches it On in Admin → Streams → Bulk creation (saved to Git) and the job runs by itself: PRD and DT are moved to
// the Sprint of their done day and closed, both IQOQ stories are moved and left open, SFV is untouched. The dates are
// set from today, so the Sprints hold whenever the test runs. Synthetic data only; every step waits for what it needs.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const shots = process.env.E2E_SHOTS
const shot = async (page, name, locator) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await (locator ?? page).screenshot({ path: `${shots}/${name}.png` }) }

const now = new Date()
const day = (months, date) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + months, date)).toISOString().slice(0, 10)
const dayText = (iso) => `${Number(iso.slice(8, 10))} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`
// Sprint 1: the 1st to the 14th two months ago; Sprint 2: the 1st to the 14th last month. No Sprint from the 15th on.
// PRD done on the 5th of last month — in Sprint 2. DT done on the 20th two months ago — between the Sprints: Sprint 1.
const sprints = [{ name: 'Sprint 1', start: day(-2, 1), finish: day(-2, 14) }, { name: 'Sprint 2', start: day(-1, 1), finish: day(-1, 14) }]
const prdDay = day(-1, 5), dtDay = day(-2, 20)
const release = { id: 501, 'System.TeamProject': 'DP', 'System.WorkItemType': 'Release', 'System.Title': 'Viewer 4.2', 'System.State': 'Active', 'System.AreaPath': 'DP', 'System.IterationPath': 'DP', 'Custom.PsName': 'Viewer', 'Custom.Release': '4.2', 'Custom.SourceProgram': 'Imaging',
  'Custom.DRPCDate': `${prdDay}T00:00:00Z`, 'Custom.DRPCStatus': 'Done', 'Custom.DRfHDate': `${day(1, 10)}T00:00:00Z`, 'Custom.DRfHStatus': 'Planned', 'Custom.DDTDate': `${dtDay}T00:00:00Z`, 'Custom.DDTStatus': 'Done' }
const dpQuery = 'SELECT [System.Id], [System.Title], [Custom.PsName], [Custom.Release], [Custom.SourceProgram], [Custom.DRPCDate], [Custom.DRPCStatus], [Custom.DRfHDate], [Custom.DRfHStatus], [Custom.DDTDate], [Custom.DDTStatus] FROM WorkItems WHERE [System.WorkItemType] = \'Release\''
const dpFields = ['System.Id', 'System.Title', 'Custom.PsName', 'Custom.Release', 'Custom.SourceProgram', 'Custom.DRPCDate', 'Custom.DRPCStatus', 'Custom.DRfHDate', 'Custom.DRfHStatus', 'Custom.DDTDate', 'Custom.DDTStatus']
// The on-prem DP query: read only (any write is recorded).
function fakeDp(writes) {
  return (route) => {
    const request = route.request(), path = decodeURIComponent(new URL(request.url()).pathname)
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
    if (path.endsWith('/_apis/wit/fields')) return json({ value: dpFields.map((referenceName) => ({ referenceName, name: referenceName.split('.').pop() })) })
    if (path.endsWith('/_apis/wit/wiql')) { const after = Number(/\[System\.Id\] > (\d+)/.exec(JSON.parse(request.postData() ?? '{}').query ?? '')?.[1] ?? 0); return json({ workItems: release.id > after ? [{ id: release.id }] : [] }) }
    if (path.endsWith('/_apis/wit/workitemsbatch')) { const { id, ...fields } = release; return json({ value: (JSON.parse(request.postData() ?? '{}').ids ?? []).includes(id) ? [{ id, rev: 1, fields }] : [] }) }
    if (!['GET', 'POST'].includes(request.method()) || !/\/_apis\/wit\/(wiql|workitemsbatch)$/.test(path) && request.method() !== 'GET') writes.push(`${request.method()} ${path}`)
    return json({ value: [] })
  }
}

// dev.azure.com: the Time Writing project — the DP Epic, the release's Feature and its milestone User Stories.
const twRaw = (id, type, title, parent, state = 'Active', assignee = { displayName: 'Rita Gomez', uniqueName: 'rita.gomez@example.com' }) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Quality', 'System.WorkItemType': type, 'System.Title': title, 'System.State': state, 'System.AreaPath': 'Quality\\DP', 'System.IterationPath': 'Quality\\PI 2026.4', ...(parent ? { 'System.Parent': parent } : {}), 'System.AssignedTo': assignee } })
const node = (path, children = [], attributes) => ({ name: path.split('\\').at(-1) || 'Quality', path: `\\Quality\\Iteration${path ? `\\${path}` : ''}`, ...(attributes ? { attributes } : {}), children })
const dates = (entry) => ({ startDate: `${entry.start}T00:00:00Z`, finishDate: `${entry.finish}T00:00:00Z` })
function fakeAzure() {
  // The Epic is the signed-in person's (lead@example.com), so the app knows their display name (DMS-22).
  const world = [twRaw(100, 'Epic', 'DP releases', undefined, 'Active', { displayName: 'Lena Lead', uniqueName: 'lead@example.com' }), twRaw(300, 'Feature', 'Imaging | Viewer | 4.2', 100),
    twRaw(301, 'User Story', 'PRD : Review of Deliverables (V-4.2.0.0)', 300), twRaw(302, 'User Story', 'SFV : Review of Deliverables (V-4.2.0.0)', 300), twRaw(303, 'User Story', 'DT : Review of Deliverables (V-4.2.0.0)', 300, 'New'),
    twRaw(304, 'User Story', 'IQOQ : Review of Deliverables (V-4.2.0.0)', 300), twRaw(305, 'User Story', 'IQOQ : Review of Deliverables (V-4.2.0.0) - China', 300),
    twRaw(306, 'Task', 'Review the checklist', 303, 'Closed')]
  const updates = [], others = []
  const route = (route) => {
    const request = route.request(), path = decodeURIComponent(new URL(request.url()).pathname)
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
    if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Quality\\DP', includeChildren: true }] })
    if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: [{ target: { id: 100 } }] })
    if (path.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: world.filter((item) => ids.includes(item.id)) }) }
    if (path.endsWith('/_apis/wit/wiql')) {
      const query = JSON.parse(request.postData() ?? '{}').query ?? ''
      const one = /\[System\.Parent\] = (\d+)/.exec(query), many = /\[System\.Parent\] IN \(([\d,\s]+)\)/.exec(query)
      const parents = one ? [Number(one[1])] : (many?.[1] ?? '').split(',').map(Number), after = Number(/\[System\.Id\] > (\d+)/.exec(query)?.[1] ?? 0)
      return json({ workItems: world.filter((item) => parents.includes(item.fields['System.Parent']) && item.id > after).map((item) => ({ id: item.id })) })
    }
    if (path.endsWith('/_apis/work/teamsettings/iterations')) return json({ value: sprints.map((entry) => ({ name: entry.name, path: `Quality\\PI 2026.4\\${entry.name}`, attributes: dates(entry) })) })
    if (path.endsWith('/_apis/wit/classificationnodes/iterations')) return json(node('', [node('PI 2026.4', sprints.map((entry) => node(`PI 2026.4\\${entry.name}`, [], dates(entry))))]))
    const update = /\/_apis\/wit\/workitems\/(\d+)$/.exec(path)
    if (update && request.method() === 'PATCH') {
      const item = world.find((entry) => entry.id === Number(update[1])), patch = JSON.parse(request.postData() ?? '[]').filter((entry) => entry.path?.startsWith('/fields/'))
      for (const entry of patch) { item.fields[entry.path.slice(8)] = entry.value; updates.push([item.id, entry.path.slice(8), entry.value]) }
      item.rev += 1
      return json(item)
    }
    if (update && request.method() === 'GET') return json(world.find((entry) => entry.id === Number(update[1])))
    if (!['GET', 'POST'].includes(request.method())) others.push(`${request.method()} ${path}`)
    return json({ value: [] })
  }
  return { route, updates, others, world }
}

const profiles = [
  { id: 'tw', url: 'https://dev.azure.com/example/Quality/_backlogs/backlog/Team%20A/Epics', token: 'x'.repeat(52), reason: 'QMS-0025', role: 'time-tracking', showInMenu: true, creatorEmail: 'lead@example.com' },
  { id: 'dp', url: 'https://azure.example.com/tfs/Collection/DP', baseUrl: 'https://azure.example.com/tfs', token: 'e2e-token-0123456789', reason: 'DP', viewName: 'DP', role: 'release-source', query: dpQuery, showInMenu: true },
]
async function openApp(gh) {
  const azure = fakeAzure(), dpWrites = []
  const opened = await openPage(app, { width: 1440, height: 900, scale: shots ? 2 : undefined, roles: true, init: ({ list }) => {
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', 'lead@example.com')
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(list))
  }, initArg: { list: profiles } })
  await opened.context.route('https://api.github.com/**', gh.route)
  await opened.context.route('https://dev.azure.com/**', azure.route)
  await opened.context.route('https://azure.example.com/**', fakeDp(dpWrites))
  for (const title of ['Get started', 'Could not fetch from Azure DevOps']) {
    const dialog = opened.page.getByRole('dialog').filter({ hasText: title })
    await opened.page.addLocatorHandler(dialog, () => dialog.getByRole('button', { name: 'Close', exact: true }).last().click())
  }
  await opened.page.reload()
  await opened.page.locator('.sidebar nav').waitFor()
  return { ...opened, azure, dpWrites }
}
// Release Details → DP with all months; the row of the release.
async function openDp(page, fetch = false) {
  await page.locator('.sidebar nav button').filter({ hasText: /(^|[^A-Za-z])Digital Platform$/ }).first().click()
  await page.locator('.page-loading').waitFor({ state: 'detached' })
  if (fetch) await page.getByRole('button', { name: /^(Fetch|Refresh) from Azure$/ }).first().click()
  await page.getByRole('radiogroup', { name: 'Show' }).getByRole('radio', { name: 'All months' }).click()
  const table = page.locator('.panel', { has: page.locator('h2', { hasText: /^Releases/ }) }).first()
  const row = table.locator('tbody tr', { hasText: 'Viewer' }).first()
  await row.waitFor()
  return { table, row }
}
async function milestonePanel(page) {
  await navigate(page, /Streams$/)
  await page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Bulk creation' }).click()
  const panel = page.locator('.dp-milestone-sprints')
  await panel.waitFor()
  return panel
}
const gapNote = `(no Sprint on ${dayText(dtDay)}: the last one before it)`
const planned = ['PRD #301 to move to Sprint 2 and close', 'SFV #302 Active · PI 2026.4 — SFV: Planned', `DT #303 to move to Sprint 1 ${gapNote} and close`, 'IQOQ #304 to move to Sprint 2 — then verify and close', 'IQOQ #305 to move to Sprint 2 — then verify and close']
const done = ['PRD #301 Closed · Sprint 2', 'SFV #302 Active · PI 2026.4 — SFV: Planned', 'DT #303 Closed · Sprint 1', 'IQOQ #304 Active · Sprint 2 — verify and close', 'IQOQ #305 Active · Sprint 2 — verify and close']

test('TC-DMS-01: Off shows the plan and writes nothing; the Tool Owner switches DP milestone Sprints On (saved to Git) and the job moves and closes PRD and DT, moves both IQOQ stories and leaves SFV', async () => {
  const gh = fakeGitHub({ files: { 'access.json': cachedRoles('Tool Owner') } })
  const { page, context, azure, dpWrites } = await openApp(gh)

  // (1) Off (no setting in Git): the DP table shows what would be done; nothing is written.
  let dp = await openDp(page, true)
  await dp.row.getByText('PRD #301 to move to Sprint 2 and close', { exact: false }).waitFor()
  assert.ok((await dp.table.locator('thead th').allTextContents()).some((header) => header.includes('Milestone User Stories')))
  assert.ok((await text(dp.row)).includes(planned.join(' · ')), await text(dp.row))
  await shot(page, 'dp-milestone-column-planned', dp.table)
  assert.deepEqual(azure.updates, [], 'Off: nothing is written')

  // (2) Admin → Streams → Bulk creation → DP milestone Sprints: Off with the totals; Show the list.
  const panel = await milestonePanel(page)
  await panel.getByText('2 User Stories to move and close, 2 IQOQ to move, 1 skipped').waitFor()
  assert.match(await text(panel.locator('.settings-summary')), /Automatic updates Off — preview only, nothing is written Only milestones done on or after Every done milestone Would be done now 2 User Stories to move and close, 2 IQOQ to move, 1 skipped/i)
  // DMS-22, DMS-23: nothing recorded on this computer yet; Off — it runs on no computer.
  assert.match(await text(panel.locator('.settings-summary')), /Last run on this computer Not recorded on this computer Next run on this computer Not on this computer: Automatic updates are Off\./i)
  await shot(page, 'dp-milestone-panel-off', panel)
  await panel.getByRole('button', { name: 'Show the list', exact: true }).click()
  const list = page.getByRole('dialog', { name: 'Milestone User Stories of the Digital Platform releases' })
  await list.locator('tbody tr').first().waitFor()
  assert.equal(await list.locator('tbody tr').count(), 5)
  for (const line of planned) assert.ok((await text(list)).includes(line), line)
  await shot(page, 'dp-milestone-list', list)
  await list.getByRole('button', { name: 'Close', exact: true }).last().click()
  await list.waitFor({ state: 'detached' })

  // (3) Switch on: confirmed with the totals, saved to Git at once.
  await panel.getByRole('button', { name: 'Edit automatic updates…', exact: true }).click()
  const editor = page.getByRole('dialog', { name: 'Digital Platform milestone Sprints' })
  assert.equal(await editor.getByLabel('Automatic updates').inputValue(), 'off', 'Off is the default')
  assert.equal(await editor.getByLabel('Only milestones done on or after').inputValue(), '')
  assert.equal(await editor.getByRole('button', { name: 'Save to Git', exact: true }).count(), 1)
  await editor.getByLabel('Automatic updates').selectOption('on')
  await editor.getByText('From now on the app moves and closes these User Stories by itself, for every release, when an allowed person opens it. Now: 2 User Stories to move and close, 2 IQOQ to move, 1 skipped.').waitFor()
  await shot(page, 'dp-milestone-switch-on', editor)
  assert.deepEqual(azure.updates, [], 'still nothing written before the switch is saved')
  await editor.getByRole('button', { name: 'Switch on and save to Git', exact: true }).click()
  await editor.waitFor({ state: 'detached' })
  await panel.locator('.settings-summary', { hasText: /Automatic updates\s*On/ }).waitFor()

  // (4) The job runs by itself and is listed in Background jobs with every item.
  await page.locator('.jobs-button').click()
  const jobs = page.getByRole('dialog', { name: 'Background jobs' })
  const job = jobs.locator('li.job.job-done', { hasText: 'Digital Platform milestone Sprints' })
  await job.waitFor()
  const result = await text(job)
  assert.ok(result.includes('2 moved and closed, 2 IQOQ moved.'), result)
  for (const line of [`Viewer 4.2 · PRD ${dayText(prdDay)} · #301: moved to Sprint 2 and closed`, `Viewer 4.2 · DT ${dayText(dtDay)} · #303: moved to Sprint 1 and closed`, `Viewer 4.2 · IQOQ ${dayText(prdDay)} · #304: moved to Sprint 2`, `Viewer 4.2 · IQOQ ${dayText(prdDay)} · #305: moved to Sprint 2`]) assert.ok(result.includes(line), `${line}\n${result}`)
  await shot(page, 'dp-milestone-job', jobs)
  await jobs.getByRole('button', { name: 'Close', exact: true }).click()
  await jobs.waitFor({ state: 'detached' })

  // (4b) TC-DMS-16: the panel names the last run on this computer — when, who (display name), the totals — and the
  // next run; Show in Background jobs opens the list at the job's entry. Kept in this browser only.
  const lastRow = panel.locator('.settings-summary > div', { hasText: 'Last run on this computer' })
  await lastRow.getByText('Lena Lead · 2 moved and closed, 2 IQOQ moved', { exact: false }).waitFor()
  await panel.locator('.settings-summary > div', { hasText: 'Next run on this computer' }).getByText('Already checked today on this computer — next at the first fetch tomorrow.').waitFor()
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('demand-planning-dp-milestone-last-run-v1')))
  assert.deepEqual(Object.keys(kept).sort(), ['at', 'by', 'job', 'result', 'state'])
  assert.deepEqual([kept.by, kept.state, kept.result], ['Lena Lead', 'done', '2 moved and closed, 2 IQOQ moved'])
  assert.ok(!JSON.stringify(kept).includes('@'), 'no e-mail address is kept')
  await shot(page, 'dms-panel', panel)
  await lastRow.getByRole('button', { name: 'Show in Background jobs →', exact: true }).click()
  await jobs.locator('li.job[aria-current="true"]', { hasText: 'Digital Platform milestone Sprints' }).waitFor()
  await jobs.getByRole('button', { name: 'Close', exact: true }).click()
  await jobs.waitFor({ state: 'detached' })
  assert.ok(!Object.values(gh.files('main') ?? {}).some((file) => String(file).includes('dp-milestone-last-run')), 'never in Git')
  assert.deepEqual(JSON.parse(gh.read('setup/release-sources.json')).releaseSourceSettings.dpMilestoneSprints, { on: true }, 'the switch is in Git')

  // What was written to dev.azure.com: only Iteration Path and State, of the four stories; SFV, the Feature and the
  // Task untouched; nothing was written to the on-prem DP server.
  const s1 = 'Quality\\PI 2026.4\\Sprint 1', s2 = 'Quality\\PI 2026.4\\Sprint 2'
  assert.deepEqual(azure.updates.filter(([, field]) => ['System.IterationPath', 'System.State'].includes(field)), [
    [301, 'System.IterationPath', s2], [301, 'System.State', 'Closed'],
    [303, 'System.IterationPath', s1], [303, 'System.State', 'Active'], [303, 'System.State', 'Closed'],
    [304, 'System.IterationPath', s2], [305, 'System.IterationPath', s2],
  ])
  assert.deepEqual([...new Set(azure.updates.map(([id]) => id))], [301, 303, 304, 305])
  assert.deepEqual([...new Set(azure.updates.map(([, field]) => field))].sort(), ['System.IterationPath', 'System.State'])
  assert.deepEqual(azure.others, []); assert.deepEqual(dpWrites, [], 'the DP server is only read')

  // (5) The DP table shows the result without a new fetch; a reload writes nothing more.
  dp = await openDp(page)
  await dp.row.getByText('PRD #301 Closed · Sprint 2', { exact: false }).waitFor()
  assert.ok((await text(dp.row)).includes(done.join(' · ')), await text(dp.row))
  await shot(page, 'dp-milestone-column-done', dp.table)
  const written = azure.updates.length
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  dp = await openDp(page)
  await dp.row.getByText('PRD #301 Closed · Sprint 2', { exact: false }).waitFor()
  assert.equal(azure.updates.length, written, 'run again with nothing changed: nothing is written')
  await context.close()
})
