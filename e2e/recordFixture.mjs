import assert from 'node:assert/strict'
import { openPage } from './helpers.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'

// The fixture of the Record Improvement and Record AI Initiative scenarios (IMP, AII): the people and Features of the
// Record Risk scenario — Tia Member (Team Member) and Tom Owner (Tool Owner: PI Review Meeting: conduct) —, a fake
// dev.azure.com (the Time Writing fetch, which gives the app the person's display name and the Features) and the app
// opened on a mocked GitHub with access.json. Synthetic data only.
export const tia = { displayName: 'Tia Member', uniqueName: 'tia.member@example.com' }, tom = { displayName: 'Tom Owner', uniqueName: 'tom.owner@example.com' }
export const raw = (id, type, title, parent, assignee = tia) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Project', 'System.WorkItemType': type, 'System.Title': title, 'System.State': 'Active', 'System.AreaPath': 'Project\\Quality', 'System.IterationPath': 'Project\\PI 2026.4', ...(parent ? { 'System.Parent': parent } : {}), 'System.AssignedTo': assignee } })
const world = [raw(100, 'Epic', 'DP releases'), raw(205, 'Feature', 'Lab rig upgrade', 100), raw(206, 'Feature', 'Fixture library refresh', 100, tom), raw(207, 'Feature', 'Sample tracking labels', 100)]
const node = (path, children = [], attributes) => ({ name: path.split('\\').at(-1) || 'Project', path: `\\Project\\Iteration${path ? `\\${path}` : ''}`, ...(attributes ? { attributes } : {}), children })
function fakeAzure(calls, world) {
  return (route) => {
    const request = route.request(), url = new URL(request.url()), path = decodeURIComponent(url.pathname)
    calls.push(`${request.method()} ${path}`)
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Project\\Quality', includeChildren: true }] })
    if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: [{ target: { id: 100 } }] })
    if (path.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: world.filter((item) => ids.includes(item.id)) }) }
    if (path.endsWith('/_apis/wit/wiql')) {
      const query = JSON.parse(request.postData() ?? '{}').query ?? ''
      const parents = (/\[System\.Parent\] IN \(([\d,]+)\)/.exec(query)?.[1] ?? '').split(',').map(Number), after = Number(/\[System\.Id\] > (\d+)/.exec(query)?.[1] ?? 0)
      return json({ workItems: world.filter((item) => parents.includes(item.fields['System.Parent']) && item.id > after).map((item) => ({ id: item.id })) })
    }
    if (path.endsWith('/_apis/work/teamsettings/iterations')) return json({ value: [{ name: 'Sprint 2', path: 'Project\\PI 2026.4\\Sprint 2', attributes: { startDate: '2000-01-01T00:00:00Z', finishDate: '2099-12-31T00:00:00Z' } }] })
    if (path.endsWith('/_apis/wit/classificationnodes/iterations')) return json(node('', [node('PI 2026.4', [node('PI 2026.4\\Sprint 2', [], { startDate: '2000-01-01T00:00:00Z', finishDate: '2099-12-31T00:00:00Z' })])]))
    return json({ value: [] })
  }
}
export const policy = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.members = { [tom.uniqueName]: ['Tool Owner'], [tia.uniqueName]: ['Team Member'] }; return serializeAccess(value) }
// The app opened for the person with this work e-mail. riskQuestion: leave the monthly risk question to the scenario;
// more: further work items of this person's fetch (a Feature assigned to them gives the app their display name).
// scale: the device scale factor (2 for screenshots).
export async function openFor(app, gh, email, { riskQuestion = false, more = [], scale, allFilters = true } = {}) {
  const calls = []
  const profile = { id: 'tw-record', url: 'https://dev.azure.com/example/Project/_backlogs/backlog/Team%20A/Features', reason: 'Time Writing', token: 'x'.repeat(52), role: 'time-tracking', creatorEmail: email }
  const { page, context, errors } = await openPage(app, { width: 1440, height: 900, scale, riskQuestion, allFilters, init: ({ connection, who }) => {
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify([connection]))
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', who)
  }, initArg: { connection: profile, who: email } })
  await page.emulateMedia({ colorScheme: 'light' })
  await context.route('https://api.github.com/**', gh.route)
  await context.route('https://dev.azure.com/**', fakeAzure(calls, [...world, ...more]))
  const guide = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(guide, () => guide.getByRole('button', { name: 'Close', exact: true }).last().click())
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  return { page, context, errors, calls }
}
export const reload = async (page) => { await page.reload(); await page.locator('.sidebar nav').waitFor() }
export const until = async (check, what) => { for (const end = Date.now() + 60000; Date.now() < end;) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)) } assert.fail(`timed out waiting for ${what}`) }
// A Record button of Home clicked, and its pop-up waited for until a record can be saved here (the file read, the name
// known): Save to Git then says only that the title is missing.
export async function openRecord(page, button, title, missing) {
  await page.locator('.home-actions').getByRole('button', { name: button, exact: true }).click()
  const dialog = page.getByRole('dialog', { name: title, exact: true })
  await dialog.locator('.risk-actions .write-blocked', { hasText: missing }).waitFor()
  return dialog
}
// The calls to dev.azure.com that are not reads (GET, or the WIQL / batch reads sent as POST).
export const azureWrites = (calls) => calls.filter((call) => !/^(GET|POST \S*\/_apis\/wit\/(wiql|workitemsbatch)$)/.test(call))
// REC-01: a kind's page under Data Insights opened from the menu, and its table waited for (the file read).
export async function openRecordsPage(page, label) {
  await page.locator('.sidebar nav button', { hasText: new RegExp(`^\\W*${label}$`) }).click()
  await page.locator('header.topbar h1', { hasText: label }).waitFor()
  const panel = page.locator('.table-panel', { has: page.locator('.record-count') })
  await panel.waitFor()
  return panel
}
// REC-03: the "See all …" link of a Record pop-up; with text in a block it asks first, as Cancel does.
export async function seeAll(page, dialog, many, discard) {
  await dialog.getByRole('button', { name: `See all ${many} →` }).click()
  if (discard) {
    const asking = page.getByRole('dialog', { name: discard })
    await asking.waitFor()
    await asking.getByRole('button', { name: 'Discard changes' }).click()
  }
  await dialog.waitFor({ state: 'detached' })
  const panel = page.locator('.table-panel', { has: page.locator('.record-count') })
  await panel.waitFor()
  return panel
}
