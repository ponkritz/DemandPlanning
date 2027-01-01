import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { seedState } from '../src/seed.ts'
import { defaultCapacitySettings } from '../src/capacity.ts'
import { loadSample, navigate, openPage, openTeamMembers, startApp, text } from './helpers.mjs'

// MON-26 (TC-MON-12, UAT) and CAP-86 (TC-CAP-57, UAT), product owner 12 Dec 2026: a month Task added after its month's
// planning lock is tagged ad-hoc and created with its Original Estimate in the create request itself — then locked —
// and the ad-hoc plan and actual are shown with their share on Time Writing and Team Capacity. TC-MON-12 runs against a
// mocked dev.azure.com that records every POST and PATCH; TC-CAP-57 on the synthetic sample. Synthetic data only; every
// step waits for what it needs, never on time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const now = new Date()
const key = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`
const label = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const me = 'lead@example.com', absence = defaultCapacitySettings.absenceEpicId
const planned = 'Microsoft.VSTS.Scheduling.OriginalEstimate', done = 'Microsoft.VSTS.Scheduling.CompletedWork'
const raw = (id, type, title, parent, who, fields = {}, state = 'Active') => ({ id, rev: 1, fields: { 'System.TeamProject': 'Quality', 'System.WorkItemType': type, 'System.Title': title, 'System.State': state, 'System.AreaPath': 'Quality', 'System.IterationPath': 'Quality\\PI 1', ...(parent ? { 'System.Parent': parent } : {}), ...(who ? { 'System.AssignedTo': { displayName: 'Lea Lead', uniqueName: who } } : {}), ...fields } })
const worldOf = () => [
  raw(100, 'Epic', 'Quality stream'),
  raw(200, 'Feature', 'Core platform', 100, me), raw(201, 'User Story', 'Core platform - Time Writing', 200, me), raw(202, 'Task', `${label} | Core platform`, 201, me, { [planned]: 40, [done]: 2 }),
  // A Feature of mine with its Time Writing story and no month Task: under Suggested missing items.
  raw(400, 'Feature', 'Audit trail', 100, me), raw(401, 'User Story', 'Audit trail - Time Writing', 400, me),
  raw(absence, 'Epic', 'Team Holidays and Training'),
]
function fakeAzure() {
  const world = worldOf(), posts = [], patches = []
  let nextId = 900
  const route = async (route) => {
    const request = route.request(), url = new URL(request.url()), path = decodeURIComponent(url.pathname), method = request.method()
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Quality', includeChildren: true }] })
    if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: [{ target: { id: 100 } }, { target: { id: absence } }] })
    if (path.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: world.filter((item) => ids.includes(item.id)) }) }
    if (path.endsWith('/_apis/wit/wiql')) {
      const query = JSON.parse(request.postData() ?? '{}').query ?? ''
      const one = /\[System\.Parent\] = (\d+)/.exec(query), many = /\[System\.Parent\] IN \(([\d,\s]+)\)/.exec(query)
      const parents = one ? [Number(one[1])] : (many?.[1] ?? '').split(',').map(Number), after = Number(/\[System\.Id\] > (\d+)/.exec(query)?.[1] ?? 0)
      return json({ workItems: world.filter((item) => parents.includes(item.fields['System.Parent']) && item.id > after).map((item) => ({ id: item.id })) })
    }
    const create = /\/_apis\/wit\/workitems\/\$(.+)$/.exec(path)
    if (create && method === 'POST') {
      const body = JSON.parse(request.postData() ?? '[]'), field = (name) => body.find((entry) => entry.path === `/fields/${name}`)?.value
      if (url.searchParams.get('validateOnly') === 'true') return json({ id: -1, fields: {} })
      posts.push({ type: create[1], title: field('System.Title'), body })
      const parent = Number(/\/workItems\/(\d+)$/.exec(body.find((item) => item.path === '/relations/-')?.value?.url ?? '')?.[1])
      // Every field of the JSON patch is kept, as Azure DevOps keeps it (the hours and the tag included).
      const fields = Object.fromEntries(body.filter((entry) => entry.path.startsWith('/fields/') && !['System.Title', 'System.AssignedTo'].includes(entry.path.slice(8))).map((entry) => [entry.path.slice(8), entry.value]))
      const item = raw(nextId += 1, create[1], field('System.Title'), parent, field('System.AssignedTo'), fields, 'New')
      world.push(item)
      return json(item)
    }
    const single = /\/_apis\/wit\/workitems\/(\d+)$/.exec(path)
    if (single && method === 'PATCH') {
      const item = world.find((entry) => entry.id === Number(single[1])), body = JSON.parse(request.postData() ?? '[]')
      patches.push({ id: item.id, body })
      for (const change of body) if (change.path?.startsWith('/fields/')) item.fields[change.path.slice(8)] = change.value
      item.rev += 1
      return json(item)
    }
    if (single) return json(world.find((entry) => entry.id === Number(single[1])) ?? {}, world.some((entry) => entry.id === Number(single[1])) ? 200 : 404)
    return json({ value: [] })
  }
  return { route, posts, patches, world }
}
// This month's planning locked early in Settings, its actuals open (MON-06, MON-07, MON-21).
const data = { ...seedState, resourceProfiles: { 'Lea Lead': { listed: true, region: 'Netherlands' } }, capacitySettings: { ...defaultCapacitySettings, monthLocks: { [key]: { planLocked: true } } } }
const cloud = { id: 'tw', url: 'https://dev.azure.com/example/Quality/_backlogs/backlog/Team%20A/Epics', token: 'x'.repeat(52), reason: 'Time Writing', role: 'time-tracking', showInMenu: true, creatorEmail: me }

test('TC-MON-12: Time Writing after the planning lock — a new Task takes its planned hours, is tagged ad-hoc and created with its Original Estimate in one request; then its estimate is locked and the footer shows the ad-hoc figures', async () => {
  const azure = fakeAzure()
  const { page, context, errors } = await openPage(app, { width: 1440, height: 1000, roles: true, init: ({ list, email, data }) => {
    localStorage.setItem('demand-planning-theme', 'light')
    localStorage.setItem('demand-planning-work-email-v1', email)
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(list))
    if (!sessionStorage.getItem('ad-hoc-estimate-fixture')) { localStorage.setItem('demand-planning-mvp-v1', JSON.stringify(data)); sessionStorage.setItem('ad-hoc-estimate-fixture', 'loaded') }
  }, initArg: { list: [cloud], email: me, data } })
  await context.route('https://dev.azure.com/**', azure.route)
  const failed = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(failed, () => failed.getByRole('button', { name: 'Close', exact: true }).last().click())
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await navigate(page, 'Time Writing')
  const table = page.locator('.data-table.act-table'), bar = page.locator('.act-bar')
  const taskRow = (id) => table.locator('tbody tr', { has: page.getByRole('link', { name: `#${id}`, exact: true }) })
  const plan = (row) => row.getByRole('textbox', { name: /^Planned hours for / }), actual = (row) => row.getByRole('textbox', { name: /^Actual hours for / })
  // 1. The existing Task: Planned locked (planning locked), no Ad-hoc mark; the footer counts its saved hours.
  await taskRow(202).waitFor()
  assert.equal(await plan(taskRow(202)).isDisabled(), true)
  assert.equal(await taskRow(202).locator('.act-adhoc').count(), 0)
  const footer = page.locator('.act-adhoc-footer')
  const tile = (name) => footer.locator('.metric-grid article').filter({ has: page.getByText(name, { exact: true }) })
  assert.equal(await text(tile('Ad-hoc planned (h)').locator('strong')), '0')
  assert.match(await text(tile('Ad-hoc planned (h)').locator('small')), /^0\.0% of planned hours · saved, without leave and holidays$/)
  // 2. Add the suggestion: its row is marked Ad-hoc before Save and its Planned field takes hours.
  await page.locator('.act-suggest', { hasText: 'Audit trail' }).getByRole('button', { name: 'Add', exact: true }).click()
  const added = table.locator('tbody tr', { hasText: 'Audit trail' })
  await added.locator('.act-adhoc', { hasText: 'Ad-hoc' }).waitFor()
  assert.equal(await plan(added).isDisabled(), false, 'the Planned field of a row to add stays open after the lock')
  await plan(added).fill('6')
  await actual(added).fill('1')
  await bar.getByRole('button', { name: 'Save 1 activity', exact: true }).click()
  await page.locator('.act-message.act-success').waitFor()
  // 3. One create request carries the estimate, the Completed Work and the tag; no later PATCH writes an estimate on it.
  const task = azure.posts.find((entry) => entry.type === 'Task')
  const value = (name) => task.body.find((entry) => entry.path === `/fields/${name}`)?.value
  assert.deepEqual([value(planned), value(done), value('System.Tags')], [6, 1, 'ad-hoc'])
  const created = azure.world.find((entry) => entry.fields['System.Title'] === task.title)
  assert.ok(!azure.patches.some((patch) => patch.id === created.id && patch.body.some((entry) => entry.path === `/fields/${planned}`)), 'the estimate is not written by a second request')
  // 4. After the refresh: the new Task's row is marked Ad-hoc and its Planned hours are locked at 6.
  const row = taskRow(created.id)
  await row.locator('.act-adhoc').waitFor()
  assert.equal(await plan(row).inputValue(), '6')
  assert.equal(await plan(row).isDisabled(), true, 'no edits after creation')
  // 5. The footer: 6 of 46 planned hours (13.0 %) and 1 of 3 actual hours (33.3 %), saved hours only.
  await tile('Ad-hoc planned (h)').locator('strong', { hasText: /^6$/ }).waitFor()
  assert.match(await text(tile('Ad-hoc planned (h)').locator('small')), /^13\.0% of planned hours/)
  assert.equal(await text(tile('Ad-hoc actual (h)').locator('strong')), '1')
  assert.match(await text(tile('Ad-hoc actual (h)').locator('small')), /^33\.3% of actual hours/)
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-CAP-57: Team Capacity — Ad-hoc plan and Ad-hoc actual tiles with their share, four Team workload columns with the Total row, and the CSV export', async () => {
  // The sample's ad-hoc Tasks are on the leads: every role is counted here so they are on the page.
  const state = { ...seedState, capacitySettings: { ...defaultCapacitySettings, capacityRoles: { excludedResourceRoles: [], excludedAccessRoles: [] } } }
  const { page, context, errors } = await openPage(app, { width: 1440, height: 1000, roles: true, init: ({ data }) => {
    if (!sessionStorage.getItem('ad-hoc-figures-fixture')) { localStorage.setItem('demand-planning-mvp-v1', JSON.stringify(data)); sessionStorage.setItem('ad-hoc-figures-fixture', 'loaded') }
  }, initArg: { data: state } })
  await loadSample(page)
  await openTeamMembers(page)
  const tile = (name) => page.locator('.metric-grid article').filter({ has: page.getByText(name, { exact: true }) })
  await tile('Ad-hoc plan (h)').waitFor()
  const number = (value) => Number(value.replace(/,/g, ''))
  const plannedAll = number(await text(tile('Planned work (h)').locator('strong'))), actualAll = number(await text(tile('Actual work (h)').locator('strong')))
  const adhocPlan = number(await text(tile('Ad-hoc plan (h)').locator('strong'))), adhocActual = number(await text(tile('Ad-hoc actual (h)').locator('strong')))
  assert.ok(adhocPlan > 0 && adhocActual > 0, 'the sample has ad-hoc hours this month')
  assert.equal(await text(tile('Ad-hoc plan (h)').locator('small')), `${(Math.round(adhocPlan / plannedAll * 1000) / 10).toFixed(1)}% of planned work`)
  assert.equal(await text(tile('Ad-hoc actual (h)').locator('small')), `${(Math.round(adhocActual / actualAll * 1000) / 10).toFixed(1)}% of actual work`)
  // The tiles stand next to Planned work and Actual work, the figure in the ad-hoc colour (not the text colour).
  const labels = await page.locator('.metric-grid article > span').allInnerTexts()
  assert.equal(labels.indexOf('Ad-hoc plan (h)'), labels.indexOf('Planned work (h)') + 1)
  assert.equal(labels.indexOf('Ad-hoc actual (h)'), labels.indexOf('Actual work (h)') + 1)
  const colours = await tile('Ad-hoc plan (h)').evaluate((article) => [getComputedStyle(article.querySelector('.adhoc-figure')).color, getComputedStyle(document.documentElement).getPropertyValue('--adhoc').trim()])
  assert.equal(colours[0], 'rgb(190, 24, 93)', `the --adhoc token (${colours[1]})`)
  // Team workload: the four columns, the unit in the header; the Total / team row as the tiles.
  const panel = page.locator('.panel', { has: page.getByRole('heading', { name: 'Team workload' }) })
  for (const header of ['Ad-hoc plan (h)', 'Ad-hoc plan (%)', 'Ad-hoc actual (h)', 'Ad-hoc actual (%)']) await panel.locator('thead th', { hasText: header }).first().waitFor()
  // Export (CSV): the four columns and the Total / team row with the same figures.
  await panel.getByRole('button', { name: /^Export/ }).click()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: 'CSV (.csv)' }).click()])
  const csv = (await readFile(await download.path(), 'utf8')).replace(/^﻿/, '').trim().split(/\r?\n/)
  const head = csv[0].split(','), total = csv.find((line) => line.startsWith('Total / team')).split(',')
  for (const header of ['Ad-hoc plan (h)', 'Ad-hoc plan (%)', 'Ad-hoc actual (h)', 'Ad-hoc actual (%)']) assert.ok(head.includes(header), `${header} exported`)
  assert.equal(number(total[head.indexOf('Ad-hoc plan (h)')]), adhocPlan)
  assert.equal(number(total[head.indexOf('Ad-hoc actual (h)')]), adhocActual)
  assert.equal(Number(total[head.indexOf('Ad-hoc plan (%)')]), Math.round(adhocPlan / plannedAll * 1000) / 10)
  assert.deepEqual(errors, [])
  await context.close()
})
