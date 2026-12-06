import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { loadSample, navigate, openPage, profileItem, startApp, text } from './helpers.mjs'

// Connection speed (SPD-05…SPD-08; TC-SPD-06 UAT, TC-SPD-04). Against a mocked dev.azure.com (131 synthetic work items):
// the measurements come from real fetches of saved connections — the fetch at start, ⟳ Time Writing — never from seeded
// storage; the synthetic sample records nothing. My settings → Connection speed shows the empty state, then one row per
// connection fetched on this computer; an admin changes the shared thresholds in Admin → Capacity & time → Thresholds
// and the class of a connection follows from its next fetch. Every step waits for what it needs.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const me = 'lead@example.com', storeKey = 'demand-planning-connection-speed-v1', profilesKey = 'demand-planning-azure-connection-profiles-v1'
const raw = (id, type, title, parent) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Quality', 'System.WorkItemType': type, 'System.Title': title, 'System.State': 'Active', 'System.AreaPath': 'Quality', 'System.IterationPath': 'Quality\\PI 1', ...(parent ? { 'System.Parent': parent } : {}), 'System.AssignedTo': { displayName: 'Lea Lead', uniqueName: me } } })
// One Epic with 130 Features: 131 items, over the lowest items threshold an admin can set (100).
const world = [raw(100, 'Epic', 'Quality stream'), ...Array.from({ length: 130 }, (_, index) => raw(200 + index, 'Feature', `Feature ${index + 1}`, 100))]
function fakeAzure() {
  const writes = []
  const route = (route) => {
    const request = route.request(), path = decodeURIComponent(new URL(request.url()).pathname)
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
    if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Quality', includeChildren: true }] })
    if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: [{ target: { id: 100 } }] })
    if (path.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: world.filter((item) => ids.includes(item.id)) }) }
    if (path.endsWith('/_apis/wit/wiql')) {
      const query = JSON.parse(request.postData() ?? '{}').query ?? ''
      const parents = (/\[System\.Parent\] IN \(([\d,\s]+)\)/.exec(query)?.[1] ?? /\[System\.Parent\] = (\d+)/.exec(query)?.[1] ?? '').split(',').map(Number), after = Number(/\[System\.Id\] > (\d+)/.exec(query)?.[1] ?? 0)
      return json({ workItems: world.filter((item) => parents.includes(item.fields['System.Parent']) && item.id > after).map((item) => ({ id: item.id })) })
    }
    if (request.method() !== 'GET') writes.push(`${request.method()} ${path}`)
    return json({ value: [] })
  }
  return { route, writes }
}
const token = 'x'.repeat(52)
const profilesOf = (withPat) => [
  { id: 'tw', url: 'https://dev.azure.com/example/Quality/_backlogs/backlog/Team%20A/Epics', token: withPat ? token : '', reason: 'Time Writing', role: 'time-tracking', showInMenu: true, creatorEmail: me },
  { id: 'view-b', url: 'https://dev.azure.com/example/Quality/_backlogs/backlog/Team%20B/Epics', token: withPat ? token : '', reason: 'Team B backlog', role: 'backlog-view', showInMenu: true, creatorEmail: me },
  // Saved here with its PAT, never fetched on this computer (on-premises: not fetched at start): it gets no row.
  { id: 'view-c', url: 'https://azure.example.com/tfs/Collection/Quality/_backlogs/backlog/Team%20C/Epics', baseUrl: 'https://azure.example.com/tfs/Collection', token: withPat ? token : '', reason: 'Team C backlog', role: 'backlog-view', showInMenu: true, creatorEmail: me },
]
async function openApp(withPat) {
  const azure = fakeAzure()
  // The connections are put in place once (not on every load), so the PATs entered later stay.
  const opened = await openPage(app, { width: 1440, height: 900, roles: true, init: ({ list, email, key }) => {
    localStorage.setItem('demand-planning-work-email-v1', email)
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(list))
  }, initArg: { list: profilesOf(withPat), email: me, key: profilesKey } })
  await opened.context.route('https://dev.azure.com/**', azure.route)
  await opened.context.route('https://azure.example.com/**', (route) => route.abort('connectionrefused'))
  const dialog = opened.page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await opened.page.addLocatorHandler(dialog, () => dialog.getByRole('button', { name: 'Close', exact: true }).last().click())
  await opened.page.reload()
  await opened.page.locator('.sidebar nav').waitFor()
  return { ...opened, azure }
}
async function jobsPanel(page) {
  await page.locator('.jobs-button').click()
  const panel = page.getByRole('dialog', { name: 'Background jobs' })
  await panel.waitFor()
  return panel
}
// The fetch at start has ended: every connection with a PAT was fetched and saved.
async function startFetched(page) {
  const panel = await jobsPanel(page)
  await panel.locator('li.job.job-done', { hasText: 'Fetch Azure DevOps at start' }).waitFor()
  await panel.getByRole('button', { name: 'Close', exact: true }).click()
}
async function openSpeed(page) {
  await profileItem(page, 'My settings')
  await page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Connection speed', exact: true }).click()
  const panel = page.locator('.connection-speed')
  await panel.waitFor()
  return panel
}
const rowOf = (panel, name) => panel.locator('tbody tr', { has: panel.page().getByRole('cell', { name, exact: true }) })
const stored = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), storeKey)
const emptyText = 'Nothing measured on this computer yet. Fetch a connection (↻ Refresh) to see its speed here.'

test('TC-SPD-06: My settings → Connection speed shows the empty state, then the table with one row per measured connection', async () => {
  const { page, context, errors, azure } = await openApp(false)
  // Nothing fetched on this computer (no PAT entered): the section, its lines and the empty state.
  const tabs = page.getByRole('tablist', { name: 'Sections' })
  let panel = await openSpeed(page)
  const names = await tabs.getByRole('tab').allInnerTexts()
  assert.equal(names.indexOf('Connection speed'), names.indexOf('Servers and PATs') + 1, 'Connection speed comes after Servers and PATs')
  await panel.getByText(emptyText).waitFor()
  const section = await text(page.locator('.content'))
  assert.match(section, /Only you · This computer/)
  assert.ok(section.includes('Measured on this computer and its network. The same connection can be Heavy here and Normal on another computer.'))
  assert.ok(section.includes('For information only: in this version the class and the override do not change how a connection is fetched.'))
  assert.equal(await panel.locator('tbody tr').count(), 0)
  assert.equal(await stored(page), null, 'nothing is stored before a fetch')

  // The synthetic sample records nothing: still the empty state.
  await navigate(page, 'Home')
  await loadSample(page)
  panel = await openSpeed(page)
  await panel.getByText(emptyText).waitFor()
  assert.equal(await stored(page), null, 'the sample is no fetch')

  assert.deepEqual(errors, [])
  await context.close()

  // The same connections with their PATs entered, in a new browser profile: the fetch at start fetches the two on
  // dev.azure.com (an on-premises connection is not fetched at start).
  const fetched = await openApp(true), page2 = fetched.page
  await startFetched(page2)
  panel = await openSpeed(page2)
  await rowOf(panel, 'Time Writing').waitFor()
  await rowOf(panel, 'Team B backlog').waitFor()
  assert.deepEqual(await panel.locator('thead th').allTextContents().then((list) => list.map((entry) => entry.replace(/[▴▾↑↓]/g, '').replace(/\s+/g, ' ').trim()).filter(Boolean)), ['Connection', 'Last fetched', 'Duration (s)', 'Items', 'Requests', 'Longest freeze (s)', 'Class', 'Override'])
  assert.equal(await panel.locator('tbody tr').count(), 2, 'one row per connection fetched, none for Team C backlog (never fetched here)')
  assert.match(await text(panel), /2 of 3 connections/)
  assert.equal(await panel.getByText(emptyText).count(), 0)
  const record = await stored(page2)
  assert.deepEqual(Object.keys(record).sort(), ['tw', 'view-b'])
  for (const [id, name] of [['tw', 'Time Writing'], ['view-b', 'Team B backlog']]) {
    const row = rowOf(panel, name), cells = (await row.getByRole('cell').allInnerTexts()).map((entry) => entry.replace(/\s+/g, ' ').trim())
    const latest = record[id].measurements.at(-1)
    assert.equal(record[id].measurements.length, 1, `${name}: one measurement for its one fetch`)
    assert.deepEqual([latest.items, record[id].override], [131, 'auto'])
    assert.ok(latest.requests >= 4 && Number.isInteger(latest.durationMs) && latest.durationMs > 0, JSON.stringify(latest))
    assert.deepEqual(Object.keys(latest).sort(), ['at', 'durationMs', 'items', 'longestFreezeMs', 'requests'], 'numbers and the fetch time only')
    assert.equal(cells[0], name)
    assert.match(cells[2], /^\d+(\.\d{1,3})?$/, 'Duration in seconds'); assert.equal(Number(cells[2]), latest.durationMs / 1000)
    assert.equal(cells[3], '131'); assert.equal(cells[4], String(latest.requests))
    assert.match(cells[5], /^(\d+(\.\d{1,3})?|Not measured)$/)
    assert.match(cells[6], /^(Normal|Heavy)/)
    assert.equal(await row.getByRole('combobox', { name: `Override for ${name}`, exact: true }).inputValue(), 'auto')
  }
  assert.deepEqual(await rowOf(panel, 'Time Writing').getByRole('combobox').locator('option').allInnerTexts(), ['Automatic', 'Always cache', 'Never cache'])

  // SPD-06: the override is kept on this computer with the measurements; SPD-07: the class stays as it was.
  const classBefore = (await stored(page2)).tw.class
  await rowOf(panel, 'Time Writing').getByRole('combobox', { name: 'Override for Time Writing', exact: true }).selectOption({ label: 'Always cache' })
  const chosen = await stored(page2)
  assert.deepEqual([chosen.tw.override, chosen.tw.class, chosen.tw.measurements.length, chosen['view-b'].override], ['always', classBefore, 1, 'auto'], 'kept with the measurements; the class and the measurements are untouched')
  await page2.reload()
  await page2.locator('.sidebar nav').waitFor()
  await startFetched(page2)
  panel = await openSpeed(page2)
  await rowOf(panel, 'Time Writing').waitFor()
  assert.equal(await rowOf(panel, 'Time Writing').getByRole('combobox').inputValue(), 'always')
  assert.equal(await rowOf(panel, 'Team B backlog').getByRole('combobox').inputValue(), 'auto')
  const afterReload = await stored(page2)
  assert.deepEqual([afterReload.tw.override, afterReload.tw.measurements.length, afterReload['view-b'].measurements.length], ['always', 2, 2], 'the fetch at start added one measurement each; the connection is fetched as before with the override set')
  assert.deepEqual([...azure.writes, ...fetched.azure.writes], [], 'nothing was written to Azure DevOps')
  assert.deepEqual(fetched.errors, [])
  await fetched.context.close()
})

test('TC-SPD-06: an admin changes a threshold in Admin → Capacity & time → Thresholds and the class shown follows', async () => {
  const { page, context, errors } = await openApp(true)
  await startFetched(page)
  const thresholds = async () => {
    await navigate(page, 'Capacity & time')
    await page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Thresholds', exact: true }).click()
    const panel = page.locator('article.panel', { has: page.locator('h2', { hasText: 'Connection speed' }) })
    await panel.waitFor()
    return panel
  }
  // Fills the pop-up and saves; the pop-up closes only when the values were accepted.
  const edit = async (panel, values) => {
    await panel.getByRole('button', { name: 'Edit…', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Edit connection speed thresholds' })
    await dialog.waitFor()
    for (const [label, value] of Object.entries(values)) await dialog.getByRole('spinbutton', { name: label, exact: true }).fill(value)
    await dialog.getByRole('button', { name: 'Save', exact: true }).click()
    return dialog
  }
  // ⟳ Time Writing; waits for the entry of this fetch (the nth of the session) to be done.
  let fetches = 0
  const fetchTimeWriting = async () => {
    fetches += 1
    await page.locator('.fetch-time-writing:not([disabled])').click()
    const jobs = await jobsPanel(page)
    await jobs.locator('li.job.job-done', { hasText: 'Fetch Time Writing · Time Writing' }).filter({ hasText: 'Time Writing fetched from Azure DevOps and saved.' }).nth(fetches - 1).waitFor()
    await jobs.getByRole('button', { name: 'Close', exact: true }).click()
  }
  const classOf = async (name) => { const panel = await openSpeed(page); const row = rowOf(panel, name); await row.waitFor(); return { row, cell: row.getByRole('cell').nth(6) } }

  // The built-in values, below the Insight thresholds, shared in Git, with the line of SPD-07.
  let panel = await thresholds()
  assert.match(await text(panel), /Duration over 5 s.*Items over 2,000 items.*Longest freeze over 0\.5 s/i)
  assert.match(await text(panel), /For information only: in this version the class and the override do not change how a connection is fetched\./)
  const content = await text(page.locator('.content'))
  assert.ok(content.indexOf('Insight thresholds') >= 0 && content.indexOf('Insight thresholds') < content.lastIndexOf('Connection speed'), 'below the Insight thresholds')
  assert.match(content, /Everyone · Shared in Git/)

  // A value outside its range is refused with the range named; nothing is saved.
  let dialog = await edit(panel, { 'Items over': '99' })
  await dialog.getByText('Not saved: Items over must be 100 to 100,000, a whole number. Enter a value in the range and save again.').waitFor()
  await dialog.getByRole('spinbutton', { name: 'Items over', exact: true }).fill('150.5')
  await dialog.getByRole('spinbutton', { name: 'Duration over (s)', exact: true }).fill('121')
  await dialog.getByRole('spinbutton', { name: 'Longest freeze over (s)', exact: true }).fill('0.05')
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await dialog.getByText('Not saved: Duration over must be 1 to 120 s; Items over must be 100 to 100,000, a whole number; Longest freeze over must be 0.1 to 10 s. Enter a value in the range and save again.').waitFor()
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
  assert.match(await text(panel), /Duration over 5 s.*Items over 2,000 items.*Longest freeze over 0\.5 s/i, 'the values saved before are shown')

  // The items threshold below the 131 items of the Time Writing connection (the duration and the freeze at their
  // highest, so only the items decide whatever the speed of this computer). It applies from the next fetch.
  dialog = await edit(panel, { 'Duration over (s)': '120', 'Items over': '100', 'Longest freeze over (s)': '10' })
  await dialog.waitFor({ state: 'detached' })
  assert.match(await text(panel), /Duration over 120 s.*Items over 100 items.*Longest freeze over 10 s/i)
  await fetchTimeWriting()
  let shown = await classOf('Time Writing')
  await shown.cell.getByText('Heavy', { exact: true }).waitFor()
  assert.equal(await text(shown.cell), 'Heavy 131 items, over 100')
  // The other connection was not fetched again: it keeps its class.
  const before = await stored(page)
  assert.deepEqual([before.tw.class, before.tw.measurements.length, before['view-b'].measurements.length], ['heavy', 2, 1])

  // The items threshold back to 2,000: Heavy is kept, with what ends it, until the next fetch — the third in a row at
  // or under every threshold — makes the connection Normal again.
  panel = await thresholds()
  dialog = await edit(panel, { 'Items over': '2000' })
  await dialog.waitFor({ state: 'detached' })
  shown = await classOf('Time Writing')
  await shown.cell.getByText('Heavy', { exact: true }).waitFor()
  assert.equal(await text(shown.cell), 'Heavy Heavy until 3 fetches in a row stay under the thresholds')
  await fetchTimeWriting()
  shown = await classOf('Time Writing')
  await shown.cell.getByText('Normal', { exact: true }).waitFor()
  assert.equal(await text(shown.cell), 'Normal')
  assert.equal((await stored(page)).tw.measurements.length, 3)

  // Reset to defaults: 5 s, 2,000 items and 0.5 s again; pressed again, nothing is left to reset.
  panel = await thresholds()
  await panel.getByRole('button', { name: 'Reset to defaults', exact: true }).click()
  await panel.getByText('5 s', { exact: true }).waitFor()
  assert.match(await text(panel), /Duration over 5 s.*Items over 2,000 items.*Longest freeze over 0\.5 s/i)
  // The thresholds are the only shared part: the app state holds no measurement, class or override.
  const state = await page.evaluate((key) => Object.entries(localStorage).filter(([name]) => name !== key).map(([, value]) => value).join('\n'), storeKey)
  assert.doesNotMatch(state, /longestFreezeMs|durationMs/)
  assert.deepEqual(errors, [])
  await context.close()
})
