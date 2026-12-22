import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { openPage, startApp, text } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { openRecordsPage, policy, tia, tom, until } from './recordFixture.mjs'

// Create Feature from an improvement (RFE-01…RFE-08; TC-RFE-07, UAT): against a mocked GitHub (access.json and an
// improvements file with one improvement by Tia Member) and a fake dev.azure.com that records every create and lets the
// test change a work item's State, with one current PI / Sprint. Tom Owner (Tool Owner: improvements.manage, Create
// Features) sets the Epic for created Features from the page's item ⚙, creates a Feature with three action items (User
// Stories) from the improvement, sees its ID, State and progress in the column Feature, and — once the Feature is Done in the fake data —
// the offer to close the improvement, which he confirms. Synthetic data only; every step waits for what it needs, never
// for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const shots = process.env.E2E_SHOTS
const shot = async (locator, name) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await locator.screenshot({ path: `${shots}/${name}.png` }) }

const rita = { displayName: 'Rita Gomez', uniqueName: 'rita.gomez@example.com' }
const raw = (id, type, title, parent, assignee = tom, state = 'Active') => ({ id, rev: 1, fields: { 'System.TeamProject': 'Project', 'System.WorkItemType': type, 'System.Title': title, 'System.State': state, 'System.AreaPath': type === 'Epic' && id === 300 ? 'Project\\Improvements' : 'Project\\Quality', 'System.IterationPath': 'Project\\PI 2026.4', ...(parent ? { 'System.Parent': parent } : {}), 'System.AssignedTo': assignee } })
const node = (path, children = [], attributes) => ({ name: path.split('\\').at(-1) || 'Project', path: `\\Project\\Iteration${path ? `\\${path}` : ''}`, ...(attributes ? { attributes } : {}), children })
function fakeAzure() {
  const world = [raw(100, 'Epic', 'DP releases'), raw(300, 'Epic', 'Improvements Epic'), raw(205, 'Feature', 'Lab rig upgrade', 100), raw(206, 'Feature', 'Fixture library refresh', 100, rita)]
  const creates = [], calls = []
  let next = 1000
  const route = (route) => {
    const request = route.request(), url = new URL(request.url()), path = decodeURIComponent(url.pathname)
    calls.push(`${request.method()} ${path}`)
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Project\\Quality', includeChildren: true }] })
    if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: [{ target: { id: 100 } }, { target: { id: 300 } }] })
    if (path.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: world.filter((item) => ids.includes(item.id)) }) }
    if (path.endsWith('/_apis/wit/wiql')) {
      const query = JSON.parse(request.postData() ?? '{}').query ?? ''
      const one = /\[System\.Parent\] = (\d+)/.exec(query), many = /\[System\.Parent\] IN \(([\d,\s]+)\)/.exec(query)
      const parents = one ? [Number(one[1])] : (many?.[1] ?? '').split(',').map(Number), after = Number(/\[System\.Id\] > (\d+)/.exec(query)?.[1] ?? 0)
      return json({ workItems: world.filter((item) => parents.includes(item.fields['System.Parent']) && item.id > after).map((item) => ({ id: item.id })) })
    }
    if (path.endsWith('/_apis/work/teamsettings/iterations')) return json({ value: [{ name: 'Sprint 2', path: 'Project\\PI 2026.4\\Sprint 2', attributes: { startDate: '2000-01-01T00:00:00Z', finishDate: '2099-12-31T00:00:00Z' } }] })
    if (path.endsWith('/_apis/wit/classificationnodes/iterations')) return json(node('', [node('PI 2026.4', [node('PI 2026.4\\Sprint 2', [], { startDate: '2000-01-01T00:00:00Z', finishDate: '2099-12-31T00:00:00Z' })])]))
    const create = /\/_apis\/wit\/workitems\/\$(.+)$/.exec(path)
    if (create && request.method() === 'POST') {
      const type = create[1], patch = JSON.parse(request.postData() ?? '[]')
      const fields = Object.fromEntries(patch.filter((entry) => entry.path.startsWith('/fields/')).map((entry) => [entry.path.slice(8), entry.value]))
      const parent = Number(/\/workItems\/(\d+)$/.exec(patch.find((entry) => entry.path === '/relations/-')?.value?.url ?? '')?.[1] ?? 0)
      if (url.searchParams.get('validateOnly') === 'true') return json({ id: 0, fields: {} })
      const item = { id: ++next, rev: 1, fields: { 'System.TeamProject': 'Project', 'System.WorkItemType': type, 'System.State': 'New', ...fields, 'System.Parent': parent, 'System.AssignedTo': { displayName: fields['System.AssignedTo'], uniqueName: fields['System.AssignedTo'] } } }
      world.push(item); creates.push({ type, fields, parent, id: item.id })
      return json(item)
    }
    return json({ value: [] })
  }
  // The fake data changed by the test (a person finishing work in Azure DevOps).
  const setState = (id, state) => { world.find((item) => item.id === id).fields['System.State'] = state }
  return { route, creates, calls, setState }
}
const improvement = { id: 'i-000000000001', title: 'Review checklists earlier in the sprint', description: 'Findings arrive in the last days; a first pass in week one would spread the work.', features: [], by: tia.displayName, at: '2026-12-01T09:00:00Z', status: 'open' }
const listOf = (gh) => JSON.parse(gh.files()['improvements/improvements.json'])

async function openApp(gh, azure) {
  const profile = { id: 'tw-record', url: 'https://dev.azure.com/example/Project/_backlogs/backlog/Team%20A/Features', reason: 'Time Writing', token: 'x'.repeat(52), role: 'time-tracking', creatorEmail: tom.uniqueName }
  // UI-49: the real filter row (what does not fit the one line waits behind ▾ More filters).
  const opened = await openPage(app, { width: 1440, height: 900, scale: shots ? 2 : undefined, allFilters: false, init: ({ connection, who }) => {
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify([connection]))
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', who)
  }, initArg: { connection: profile, who: tom.uniqueName } })
  await opened.page.emulateMedia({ colorScheme: 'light' })
  await opened.context.route('https://api.github.com/**', gh.route)
  await opened.context.route('https://dev.azure.com/**', azure.route)
  const guide = opened.page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await opened.page.addLocatorHandler(guide, () => guide.getByRole('button', { name: 'Close', exact: true }).last().click())
  await opened.page.reload()
  await opened.page.locator('.sidebar nav').waitFor()
  return opened
}
async function finished(page, pattern) {
  await page.locator('.jobs-button').click()
  const panel = page.getByRole('dialog', { name: 'Background jobs' })
  await panel.getByText(pattern).first().waitFor()
  const all = await text(panel)
  await page.locator('.jobs-button').click()
  await panel.waitFor({ state: 'detached' })
  return all
}

test('TC-RFE-07: a manager sets the Epic for created Features, creates a Feature with 3 User Stories from an improvement, follows its ID, State and progress in the column Feature, and closes the improvement when the Feature is Done', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'improvements/improvements.json': `${JSON.stringify({ schema: 1, kind: 'scope-for-improvements', improvements: [improvement] }, null, 1)}\n` } })
  const azure = fakeAzure()
  const { page, context, errors } = await openApp(gh, azure)
  let panel = await openRecordsPage(page, 'Improvements')
  const row = panel.locator('tbody tr', { hasText: improvement.title })
  await row.waitFor()

  // (1) RFE-02: without an Epic Create Feature… is disabled with the reason and the item ⚙ that sets it; no column yet.
  const createButton = row.getByRole('button', { name: `Create Feature for ${improvement.title}…` })
  await panel.locator('.write-blocked', { hasText: 'Create Feature: No Epic for created Features is set for improvements' }).waitFor()
  assert.equal(await createButton.isDisabled(), true)
  assert.deepEqual(await row.getByRole('button').allInnerTexts(), ['↑', '↓', 'Change…', 'Create Feature…', 'Close', 'Remove…'])
  assert.equal(await panel.locator('thead th', { hasText: /^Feature$/ }).count(), 0, 'no column Feature before the setup')
  await panel.getByRole('button', { name: 'Change Epic for created Features of improvements' }).click()
  const settings = page.getByRole('dialog').filter({ has: page.locator('.eyebrow', { hasText: 'SETTINGS · IMPROVEMENTS' }) }).first()
  const epicPanel = settings.locator('.panel', { has: page.getByRole('heading', { name: 'Epic for created Features' }) })
  await epicPanel.getByRole('button', { name: 'Edit the Epic for created Features of improvements…' }).and(page.locator(':enabled')).click()
  const editor = page.getByRole('dialog', { name: 'Edit the Epic for created Features of improvements' })
  await editor.getByRole('combobox', { name: 'Epic' }).click()
  assert.deepEqual(await editor.getByRole('option').allInnerTexts(), ['#100 DP releases', '#300 Improvements Epic'], 'the Epics of the loaded data, "#id title"')
  await editor.getByRole('option', { name: '#300 Improvements Epic' }).click()
  await editor.getByRole('button', { name: 'Save to Git' }).click()
  await editor.waitFor({ state: 'detached' })
  await until(() => listOf(gh).featureEpic?.id === 300, 'the Epic in the improvements file')
  assert.equal(listOf(gh).schema, 4)
  assert.equal(listOf(gh).featureEpic.changedBy, 'Tom Owner')
  assert.match(gh.writes.filter((write) => !write.paths.some((path) => path.endsWith('-history.json'))).at(-1).message, /^Improvements: Epic for created Features #300 by Tom Owner/)
  await epicPanel.getByText('#300 Improvements Epic').waitFor()
  await shot(settings, 'settings-epic')
  await page.keyboard.press('Escape')
  await settings.waitFor({ state: 'detached' })

  // (2) RFE-03, RFE-04: the pop-up — the title prefilled, nothing else; the reason while the DoD is empty.
  await createButton.and(page.locator(':enabled')).click()
  const dialog = page.getByRole('dialog', { name: 'Create Feature', exact: true })
  assert.match(await text(dialog.locator('.eyebrow')), /^IMPROVEMENTS · CREATE FEATURE$/)
  assert.equal(await dialog.getByLabel('Feature title').inputValue(), improvement.title)
  assert.equal(await dialog.getByRole('combobox', { name: 'Assigned To' }).inputValue(), '', 'nobody chosen for the person')
  assert.equal(await dialog.getByLabel('Acceptance Criteria (Feature DoD)').inputValue(), '', 'no DoD pre-filled')
  await dialog.getByText('PI / Sprint: PI 2026.4 / Sprint 2').waitFor()
  await dialog.locator('.write-blocked', { hasText: 'Choose who the Feature and its User Stories are assigned to.' }).waitFor()
  const assignee = dialog.getByRole('combobox', { name: 'Assigned To' })
  await assignee.click()
  await assignee.fill('Rita')
  await page.getByRole('option', { name: 'Rita Gomez' }).click()
  await dialog.getByLabel('Action items', { exact: true }).fill('Draft the week-one checklist\nReview it with the QE leads\n\nRoll it out in Sprint 3')
  await dialog.getByText('3 action items — one per line').waitFor()
  await dialog.getByText('Each action item becomes a User Story under the Feature').waitFor()
  await dialog.locator('.write-blocked', { hasText: 'Enter the Acceptance Criteria (Feature DoD): a Feature is not created without it.' }).waitFor()
  const primary = dialog.getByRole('button', { name: 'Create Feature and 3 action items' })
  assert.equal(await primary.isDisabled(), true)
  await shot(dialog, 'dialog')
  await dialog.getByLabel('Acceptance Criteria (Feature DoD)').fill('The checklist is used in week one of every sprint.')
  await primary.and(page.locator(':enabled')).waitFor()
  await shot(dialog, 'dialog-ready')
  await primary.click()
  await dialog.waitFor({ state: 'detached' })
  const result = await finished(page, /Feature #1001 .* created under Epic #300 with 3 of 3 User Stories, and saved/)
  assert.doesNotMatch(result, /Not created/)

  // What was written: the Feature under Epic #300 in its Area Path and the PI, then three User Stories in the Sprint.
  const [feature, ...stories] = azure.creates
  assert.equal(feature.type, 'Feature')
  assert.equal(feature.parent, 300)
  assert.equal(feature.fields['System.Title'], improvement.title)
  assert.equal(feature.fields['System.AssignedTo'], 'rita.gomez@example.com')
  assert.equal(feature.fields['System.AreaPath'], 'Project\\Improvements')
  assert.equal(feature.fields['System.IterationPath'], 'Project\\PI 2026.4')
  assert.match(feature.fields['System.Description'], /Feature DoD: The checklist is used in week one of every sprint\..*Findings arrive in the last days.*Created from Improvement i-000000000001 in the Demand Planning app/s)
  assert.deepEqual(stories.map((story) => [story.type, story.parent, story.fields['System.Title'], story.fields['System.IterationPath'], story.fields['System.AssignedTo']]), [
    ['User Story', 1001, 'Draft the week-one checklist', 'Project\\PI 2026.4\\Sprint 2', 'rita.gomez@example.com'],
    ['User Story', 1001, 'Review it with the QE leads', 'Project\\PI 2026.4\\Sprint 2', 'rita.gomez@example.com'],
    ['User Story', 1001, 'Roll it out in Sprint 3', 'Project\\PI 2026.4\\Sprint 2', 'rita.gomez@example.com'],
  ])
  assert.ok(azure.calls.every((call) => !/^PATCH /.test(call)), 'nothing else is changed in Azure DevOps')
  // RFE-05: the Feature on the entry in Git (display name only), one Feature per entry: no Create Feature… any more.
  await until(() => listOf(gh).improvements[0].feature?.id === 1001, 'the Feature on the improvement in Git')
  assert.deepEqual(Object.keys(listOf(gh).improvements[0].feature), ['id', 'at', 'by'])
  assert.equal(listOf(gh).improvements[0].feature.by, 'Tom Owner')
  assert.doesNotMatch(gh.files()['improvements/improvements.json'], /@/)

  // (3) RFE-06: the column Feature — the ID (a link to Azure DevOps), the State and the progress of the User Stories.
  panel = page.locator('.table-panel', { has: page.locator('.record-count') })
  const cell = row.locator('.record-feature')
  await cell.filter({ hasText: '#1001 · New · 0 of 3 closed' }).waitFor()
  assert.equal(await cell.getByRole('link', { name: 'Open Feature #1001 in Azure DevOps' }).getAttribute('href'), 'https://dev.azure.com/example/Project/_workitems/edit/1001')
  assert.equal(await row.getByRole('button', { name: /^Create Feature for/ }).count(), 0)
  // RFE-06 with UI-40: ↻ stands among the table's actions on the one line of its controls at 1440 px (before Column options,
  // the same top within 3 px, 36 px tall) — no line of its own above the table.
  const refresh = panel.getByRole('button', { name: 'Read the created Features again' })
  const filters = panel.getByRole('group', { name: 'Improvement filters' })
  // UI-49: the controls in view on the line — the fold ▾, the filters shown, Search, Reset filters, ▾ More filters when
  // something waits behind it, ↻ and the table's actions (Column options, density, Export).
  const boxes = await panel.locator('.data-table-toolbar').first().evaluate((bar) => [...bar.querySelectorAll('button, select, input:not([type="checkbox"])')]
    .filter((control) => !control.closest('[data-filter-hidden], .multi-list, [role="menu"]') && control.getClientRects().length > 0)
    .map((control) => { const box = control.getBoundingClientRect(); return { name: (control.getAttribute('aria-label') ?? control.textContent).trim(), x: box.x, y: box.y, height: box.height } }))
  for (const [index, box] of boxes.entries()) {
    assert.ok(Math.abs(box.y - boxes[0].y) <= 3, `${box.name} on the one line (top ${box.y} vs ${boxes[0].y})`)
    assert.ok(Math.abs(box.height - 36) <= 1, `${box.name} is 36 px tall (${box.height})`)
    if (index) assert.ok(box.x > boxes[index - 1].x, `${box.name} after ${boxes[index - 1].name}`)
  }
  const names = boxes.map((box) => box.name)
  for (const name of ['Fold the filters', 'Reset filters', 'Read the created Features again', 'Row density']) assert.ok(names.includes(name), `${name} on the line: ${names.join(', ')}`)
  assert.ok(names.indexOf('Read the created Features again') < names.findIndex((name) => /^Column options/.test(name)), '↻ before Column options (UI-76)')
  void refresh; void filters
  assert.equal(await panel.locator('.data-table-controls').getByRole('button', { name: 'Read the created Features again' }).count(), 1)
  assert.equal(await panel.locator('.record-feature-note').count(), 0, 'no line above the table once Create Feature can be used')
  await shot(panel.locator('.data-table-toolbar').first(), 'improvements-toolbar')

  // (4) RFE-07: the Feature is Done in Azure DevOps (two stories closed): read again, the offer to close appears.
  azure.setState(1001, 'Done'); azure.setState(1002, 'Closed'); azure.setState(1003, 'Closed')
  await panel.getByRole('button', { name: 'Read the created Features again' }).click()
  await cell.filter({ hasText: '#1001 · Done · 2 of 3 closed' }).waitFor()
  const offer = cell.getByRole('button', { name: `Close ${improvement.title}…` })
  await offer.waitFor()
  assert.match(await text(cell), /Feature Done: Close…/)
  assert.equal(listOf(gh).improvements[0].status, 'open', 'an offer only: nothing is closed by itself')
  await shot(panel, 'improvements-tracking')
  await offer.click()
  const confirm = page.getByRole('dialog', { name: `Close “${improvement.title}”?` })
  assert.match(await text(confirm), /Feature #1001 is Done in Azure DevOps\. Close this improvement for everyone/)
  await shot(confirm, 'close-offer')
  await confirm.getByRole('button', { name: 'Close improvement' }).click()
  await until(() => listOf(gh).improvements[0].status === 'closed', 'the closed improvement in Git')
  assert.equal(listOf(gh).improvements[0].closedBy, 'Tom Owner')
  assert.equal(listOf(gh).improvements[0].feature.id, 1001, 'the link stays')
  await panel.locator('.record-count', { hasText: '1 of 1 improvements · 0 open' }).waitFor()
  assert.equal(await cell.getByRole('button').count(), 0, 'no offer once closed')
  assert.equal(azure.creates.length, 4, 'nothing created twice')
  assert.deepEqual(errors, [])
  await context.close()
})
