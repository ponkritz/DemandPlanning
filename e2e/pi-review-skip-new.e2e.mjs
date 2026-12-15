import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { navigate, openPage, startApp, text } from './helpers.mjs'

// PIR-253 (TC-PIR-357, UAT): a Feature in the State New is not in PI Review — not on the Features tab, not counted in the
// Summary, not on My PI Review — and once a fetch shows it Active it appears in all three. Against a fake dev.azure.com
// (the Time Writing fetch, PI 2026.4 current, empty Discussions). Rita Gomez has Feature 201 (Active) and 205 (New) in
// PI 2026.4. Synthetic data only; every step waits for what it needs, never for a time (CI-12).
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const rita = { displayName: 'Rita Gomez', uniqueName: 'rita.gomez@example.com' }
const raw = (id, type, title, iterationPath, state = 'Active') => ({ id, rev: 1, fields: { 'System.TeamProject': 'Project', 'System.WorkItemType': type, 'System.Title': title, 'System.State': state, 'System.AreaPath': 'Project\\Quality', 'System.IterationPath': iterationPath, ...(type === 'Epic' ? {} : { 'System.Parent': 100, 'System.AssignedTo': rita }) } })
const node = (path, children = [], attributes) => ({ name: path.split('\\').at(-1) || 'Project', path: `\\Project\\Iteration${path ? `\\${path}` : ''}`, ...(attributes ? { attributes } : {}), children })
const always = { startDate: '2000-01-01T00:00:00Z', finishDate: '2099-12-31T00:00:00Z' }

function fakeAzure(world) {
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
    if (path.endsWith('/_apis/work/teamsettings/iterations')) return json({ value: [{ name: 'Sprint 2', path: 'Project\\PI 2026.4\\Sprint 2', attributes: always }] })
    if (path.endsWith('/_apis/wit/classificationnodes/iterations')) return json(node('', [node('PI 2026.4', [node('PI 2026.4\\Sprint 2', [], always)])]))
    if (/\/_apis\/wit\/workItems\/\d+\/comments$/.test(path)) return json({ comments: [], count: 0 })
    return json({ value: [] })
  }
}

const sections = (page) => page.getByRole('tablist', { name: 'PI Review sections' })
const rowKeys = (page) => page.locator('.pir-table tbody tr[data-row-key]').evaluateAll((rows) => rows.map((row) => row.dataset.rowKey))
const summaryTotal = (page) => page.locator('.panel:has(h2:has-text("Review completion by person")) tbody tr.matrix-total')
const myIds = (page) => page.locator('.pir-table tbody tr td:nth-child(2)').allInnerTexts()

test('TC-PIR-357: a Feature in the State New is not in PI Review, its Summary or My PI Review; once a fetch shows it Active it appears in all three', async () => {
  const world = [raw(100, 'Epic', 'DP releases', 'Project'), raw(201, 'Feature', 'Lab rig upgrade', 'Project\\PI 2026.4'), raw(205, 'Feature', 'Gauge study kick-off', 'Project\\PI 2026.4\\Sprint 2', 'New')]
  const profile = { id: 'tw-pir', url: 'https://dev.azure.com/example/Project/_backlogs/backlog/Team%20A/Features', reason: 'Time Writing', token: 'x'.repeat(52), role: 'time-tracking', creatorEmail: 'rita.gomez@example.com' }
  const { page, context, errors } = await openPage(app, { roles: 'Tool Owner', init: (connection) => {
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify([connection]))
    localStorage.setItem('demand-planning-work-email-v1', 'rita.gomez@example.com')
  }, initArg: profile, routes: (context) => context.route('https://dev.azure.com/**', fakeAzure(world)) })
  const guide = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(guide, () => guide.getByRole('button', { name: 'Close', exact: true }).last().click())

  // PI Review → Features: only 201; the New Feature 205 is neither listed nor counted.
  await navigate(page, 'PI Review')
  await page.locator('.pir-filters .pill', { hasText: 'Current PI' }).waitFor()
  await page.locator('.pir-table tr[data-row-key="example/project/201"]').waitFor()
  assert.deepEqual(await rowKeys(page), ['example/project/201'])
  assert.match(await text(page.locator('.data-table-status')), /^1 of 1 Features?$/)
  // PI Review → Summary: one Feature in the total.
  await sections(page).getByRole('tab', { name: 'Summary' }).click()
  await summaryTotal(page).waitFor()
  assert.equal((await summaryTotal(page).locator('td').allInnerTexts())[1].trim(), '1')
  // My PI Review: only 201.
  await navigate(page, 'My PI Review')
  await page.locator('.pir-filters .pill', { hasText: 'Current PI' }).waitFor()
  await page.locator('.pir-table tbody tr td:nth-child(2)', { hasText: /^201$/ }).waitFor()
  assert.deepEqual(await myIds(page), ['201'])

  // 205 is started in Azure DevOps; the next fetch (⟳ Time Writing) brings it into My PI Review, PI Review and the Summary.
  world[2] = raw(205, 'Feature', 'Gauge study kick-off', 'Project\\PI 2026.4\\Sprint 2', 'Active')
  await page.getByRole('button', { name: '⟳ Time Writing' }).click()
  await page.locator('.pir-table tbody tr td:nth-child(2)', { hasText: /^205$/ }).waitFor()
  assert.deepEqual(await myIds(page), ['201', '205'])
  await navigate(page, 'PI Review')
  // (The Summary tab, chosen last, is remembered: back to Features.)
  await sections(page).getByRole('tab', { name: 'Features' }).click()
  await page.locator('.pir-table tr[data-row-key="example/project/205"]').waitFor()
  assert.deepEqual(await rowKeys(page), ['example/project/201', 'example/project/205'])
  await sections(page).getByRole('tab', { name: 'Summary' }).click()
  await page.waitForFunction(() => document.querySelector('.panel tbody tr.matrix-total td:nth-child(2)')?.textContent?.trim() === '2')
  assert.deepEqual(errors, [])
  await context.close()
})
