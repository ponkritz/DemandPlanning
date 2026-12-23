import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { loadSample, navigate, openPage, profileItem, startApp, text } from './helpers.mjs'

// Connection speed (SPD-05…SPD-08, SPD-29…SPD-36; TC-SPD-06 and TC-SPD-16 UAT, TC-SPD-04). Against a mocked dev.azure.com (131 synthetic work items):
// the measurements come from real fetches of saved connections — the fetch at start, ⟳ Time Writing — never from seeded
// storage; the synthetic sample records nothing. My settings → Connection speed shows one row per
// connection saved on this computer, with its latest measurement or why it has none, and the tables Git storage and Pages; an admin changes the shared thresholds in Admin → Capacity & time → Thresholds
// and the class of a connection follows from its next fetch. Every step waits for what it needs.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const me = 'lead@example.com', storeKey = 'demand-planning-connection-speed-v1', profilesKey = 'demand-planning-azure-connection-profiles-v1'
const raw = (id, type, title, parent) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Quality', 'System.WorkItemType': type, 'System.Title': title, 'System.State': 'Active', 'System.AreaPath': 'Quality', 'System.IterationPath': 'Quality\\PI 1', ...(parent ? { 'System.Parent': parent } : {}), 'System.AssignedTo': { displayName: 'Lea Lead', uniqueName: me } } })
// One Epic with 130 Features: 131 items, over the lowest items threshold an admin can set (100).
const world = [raw(100, 'Epic', 'Quality stream'), ...Array.from({ length: 130 }, (_, index) => raw(200 + index, 'Feature', `Feature ${index + 1}`, 100))]
function fakeAzure() {
  const writes = [], state = { refuse: false }
  const route = (route) => {
    // The PAT is refused (TC-SPD-16): every request is answered 401.
    if (state.refuse) return route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Access denied' }) })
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
  return { route, writes, state }
}
const token = 'x'.repeat(52)
const profilesOf = (withPat) => [
  { id: 'tw', url: 'https://dev.azure.com/example/Quality/_backlogs/backlog/Team%20A/Epics', token: withPat ? token : '', reason: 'Time Writing', role: 'time-tracking', showInMenu: true, creatorEmail: me },
  { id: 'view-b', url: 'https://dev.azure.com/example/Quality/_backlogs/backlog/Team%20B/Epics', token: withPat ? token : '', reason: 'Team B backlog', role: 'backlog-view', showInMenu: true, creatorEmail: me },
  // Saved here with its PAT, never fetched on this computer (on-premises: not fetched at start): it gets no row.
  { id: 'view-c', url: 'https://azure.example.com/tfs/Collection/Quality/_backlogs/backlog/Team%20C/Epics', baseUrl: 'https://azure.example.com/tfs/Collection', token: withPat ? token : '', reason: 'Team C backlog', role: 'backlog-view', showInMenu: true, creatorEmail: me },
]
async function openApp(withPat, refuse = false) {
  const azure = fakeAzure()
  azure.state.refuse = refuse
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
const pagesKey = 'demand-planning-page-speed-v1'
const cellsOf = async (row) => (await row.getByRole('cell').allInnerTexts()).map((entry) => entry.replace(/\s+/g, ' ').trim())
const headersOf = (panel) => panel.locator('thead th').allTextContents().then((list) => list.map((entry) => entry.replace(/[▴▾↑↓]/g, '').replace(/\s+/g, ' ').trim()).filter(Boolean))

test('TC-SPD-06: My settings → Connection speed lists every connection with its reason, then the measurement of each one fetched', async () => {
  const { page, context, errors, azure } = await openApp(false)
  // Nothing fetched on this computer (no PAT entered): the section, its lines and one row per connection with the reason.
  const tabs = page.getByRole('tablist', { name: 'Sections' })
  let panel = await openSpeed(page)
  const names = await tabs.getByRole('tab').allInnerTexts()
  assert.equal(names.indexOf('Connection speed'), names.indexOf('Servers and PATs') + 1, 'Connection speed comes after Servers and PATs')
  await rowOf(panel, 'Team C backlog').waitFor()
  const section = await text(page.locator('.content'))
  assert.match(section, /Only you · This computer/)
  assert.ok(section.includes('Measured on this computer and its network. The same connection can be Heavy here and Normal on another computer.'))
  assert.ok(section.includes('For information only: in this version the class and the override do not change how a connection is fetched.'))
  assert.equal(await panel.locator('tbody tr').count(), 3)
  for (const name of ['Time Writing', 'Team B backlog', 'Team C backlog']) assert.deepEqual((await cellsOf(rowOf(panel, name))).slice(0, 8), [name, '', 'No PAT on this computer', '', '', '', '', 'Not measured'])
  assert.equal(await stored(page), null, 'nothing is stored before a fetch')

  // The synthetic sample records nothing: the rows stay as they were.
  await navigate(page, 'Home')
  await loadSample(page)
  panel = await openSpeed(page)
  await rowOf(panel, 'Time Writing').getByText('No PAT on this computer').waitFor()
  assert.equal(await stored(page), null, 'the sample is no fetch')

  assert.deepEqual(errors, [])
  await context.close()

  // The same connections with their PATs entered, in a new browser profile: the fetch at start fetches the two on
  // dev.azure.com (an on-premises connection is not fetched at start).
  const fetched = await openApp(true), page2 = fetched.page
  await startFetched(page2)
  panel = await openSpeed(page2)
  await rowOf(panel, 'Time Writing').getByText('Azure DevOps', { exact: true }).waitFor()
  await rowOf(panel, 'Team B backlog').getByText('Azure DevOps', { exact: true }).waitFor()
  assert.deepEqual(await headersOf(panel), ['Connection', 'Source', 'Last fetched', 'Duration (s)', 'Items', 'Requests', 'Longest freeze (s)', 'Class', 'Override'])
  assert.equal(await panel.locator('tbody tr').count(), 3, 'one row per connection saved here')
  assert.match(await text(panel), /3 of 3 connections/)
  const record = await stored(page2)
  assert.deepEqual(Object.keys(record).sort(), ['tw', 'view-b'])
  for (const [id, name] of [['tw', 'Time Writing'], ['view-b', 'Team B backlog']]) {
    const row = rowOf(panel, name), cells = await cellsOf(row)
    const latest = record[id].measurements.at(-1)
    assert.equal(record[id].measurements.length, 1, `${name}: one measurement for its one fetch`)
    assert.deepEqual([latest.items, record[id].override], [131, 'auto'])
    assert.ok(latest.requests >= 4 && Number.isInteger(latest.durationMs) && latest.durationMs > 0, JSON.stringify(latest))
    assert.deepEqual(Object.keys(latest).sort(), ['at', 'durationMs', 'items', 'longestFreezeMs', 'requests'], 'numbers and the fetch time only')
    assert.deepEqual(cells.slice(0, 2), [name, 'Azure DevOps'])
    assert.match(cells[3], /^\d+(\.\d{1,3})?$/, 'Duration in seconds'); assert.equal(Number(cells[3]), latest.durationMs / 1000)
    assert.equal(cells[4], '131'); assert.equal(cells[5], String(latest.requests))
    assert.match(cells[6], /^(\d+(\.\d{1,3})?|Not measured)$/)
    assert.match(cells[7], /^(Normal|Heavy)/)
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
  const classOf = async (name) => { const panel = await openSpeed(page); const row = rowOf(panel, name); await row.waitFor(); return { row, cell: row.getByRole('cell').nth(7) } }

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
  // (The page measurements have their own record on this computer, SPD-35 — like the connection ones, not app state.)
  const state = await page.evaluate((keys) => Object.entries(localStorage).filter(([name]) => !keys.includes(name)).map(([, value]) => value).join('\n'), [storeKey, 'demand-planning-page-speed-v1'])
  assert.doesNotMatch(state, /longestFreezeMs|durationMs/)
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-SPD-16: a connection never fetched on this computer is listed with its reason', async () => {
  const { page, context, errors } = await openApp(true)
  await startFetched(page)
  const panel = await openSpeed(page)
  // Team C backlog is on premises: saved here with its PAT, not fetched at start, so it has no measurement.
  const row = rowOf(panel, 'Team C backlog')
  await row.getByText('Not fetched on this computer yet').waitFor()
  await rowOf(panel, 'Time Writing').getByText('Azure DevOps', { exact: true }).waitFor()
  assert.deepEqual((await cellsOf(row)).slice(0, 8), ['Team C backlog', '', 'Not fetched on this computer yet', '', '', '', '', 'Not measured'])
  assert.equal(await row.getByRole('combobox', { name: 'Override for Team C backlog', exact: true }).inputValue(), 'auto')
  assert.match(await text(panel), /3 of 3 connections/)
  assert.equal(Object.hasOwn(await stored(page), 'view-c'), false, 'nothing is stored for it')
  // Its override can be set all the same, and is the only thing kept for it.
  await row.getByRole('combobox').selectOption({ label: 'Never cache' })
  assert.deepEqual((await stored(page))['view-c'], { measurements: [], class: null, override: 'never' })
  assert.deepEqual((await cellsOf(row)).slice(2, 8), ['Not fetched on this computer yet', '', '', '', '', 'Not measured'])
  // Git storage is not connected here: its table says so.
  const git = page.locator('.git-storage-speed')
  await git.getByText('Not read on this computer yet.').waitFor()
  assert.equal(await git.locator('tbody tr').count(), 0)
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-SPD-16: a failed fetch is shown as Last fetch failed, with its reason, and records no measurement', async () => {
  // The PAT is refused from the start: the fetch at start fails for both connections on dev.azure.com.
  const { page, context, azure } = await openApp(true, true)
  let panel = await openSpeed(page)
  // The app formats times in the browser's local time zone, which can be UTC or an offset such as GMT+5:30.
  const zone = '(?:[A-Z]{2,5}(?:[+-]\\d{1,2}(?::\\d{2})?)?)'
  const failedText = new RegExp(`^Last fetch failed [A-Z][a-z]{2} \\d{2}, \\d{4}, \\d{2}:\\d{2} [AP]M ${zone}: \\S.+`)
  for (const name of ['Time Writing', 'Team B backlog']) {
    const row = rowOf(panel, name)
    await row.getByText(/Last fetch failed/).waitFor()
    const cells = await cellsOf(row)
    assert.match(cells[2], failedText, 'the time, then why')
    assert.deepEqual([cells[1], ...cells.slice(3, 8)], ['', '', '', '', '', 'Not measured'])
  }
  await rowOf(panel, 'Team C backlog').getByText('Not fetched on this computer yet').waitFor()
  const failed = await stored(page)
  for (const id of ['tw', 'view-b']) {
    assert.deepEqual(Object.keys(failed[id]).sort(), ['class', 'failedAt', 'measurements', 'override'])
    assert.deepEqual([failed[id].measurements, failed[id].class], [[], null], 'no measurement for a failed fetch')
    assert.match(failed[id].failedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
  }
  // The stored time is left out of the check: its milliseconds can read "401" (SPD-32).
  const withoutTimes = Object.fromEntries(Object.entries(failed).map(([id, entry]) => [id, { ...entry, failedAt: '' }]))
  assert.doesNotMatch(JSON.stringify(withoutTimes), /denied|401|PAT|dev\.azure/i, 'the time only — the reason is not stored')

  // The PAT works again: ⟳ Time Writing succeeds, its measurement is shown and the failure is gone; the connection
  // not fetched again still says its last fetch failed.
  azure.state.refuse = false
  await page.locator('.fetch-time-writing:not([disabled])').click()
  panel = await openSpeed(page)
  await rowOf(panel, 'Time Writing').getByText('Azure DevOps', { exact: true }).waitFor()
  const cells = await cellsOf(rowOf(panel, 'Time Writing'))
  assert.doesNotMatch(cells[2], /failed/); assert.equal(cells[4], '131'); assert.match(cells[7], /^(Normal|Heavy)/)
  const fetchedNow = await stored(page)
  assert.equal(Object.hasOwn(fetchedNow.tw, 'failedAt'), false); assert.equal(fetchedNow.tw.measurements.length, 1)
  assert.equal(fetchedNow['view-b'].failedAt, failed['view-b'].failedAt); assert.equal(fetchedNow['view-b'].measurements.length, 0)

  // A fetch that fails after a measurement: the measurement stays, with the time of the failure under it.
  azure.state.refuse = true
  await page.locator('.fetch-time-writing:not([disabled])').click()
  await rowOf(panel, 'Time Writing').getByText(/Last fetch failed/).waitFor()
  const after = await cellsOf(rowOf(panel, 'Time Writing'))
  assert.match(after[2], new RegExp(`${zone} ?Last fetch failed [A-Z][a-z]{2} \\d{2}, \\d{4}, \\d{2}:\\d{2} [AP]M ${zone}$`)); assert.equal(after[1], 'Azure DevOps'); assert.equal(after[4], '131')
  const kept = await stored(page)
  assert.deepEqual(kept.tw.measurements, fetchedNow.tw.measurements); assert.match(kept.tw.failedAt, /Z$/)
  assert.deepEqual(azure.writes, [], 'nothing was written to Azure DevOps')
  await context.close()
})

test('TC-SPD-16: a page opened is measured and its row appears in Pages', async () => {
  const { page, context, errors } = await openApp(true)
  await startFetched(page)
  // Each page is left only once its draw is recorded (a page left before it is on screen is not measured).
  const draws = () => page.evaluate((key) => Object.values(JSON.parse(localStorage.getItem(key) ?? '{}').pages ?? {}).reduce((sum, list) => sum + list.length, 0), pagesKey)
  const opened = async (name) => { const before = await draws(); await navigate(page, name); await page.waitForFunction(([key, count]) => Object.values(JSON.parse(localStorage.getItem(key) ?? '{}').pages ?? {}).reduce((sum, list) => sum + list.length, 0) > count, [pagesKey, before]) }
  await opened('Team overview')
  await opened('Home')
  await opened('Team overview')
  await opened('Home')
  await openSpeed(page)
  const pages = page.locator('.page-speed')
  await rowOf(pages, 'Home').waitFor()
  await rowOf(pages, 'Team overview').waitFor()
  await rowOf(pages, 'My settings').waitFor()
  assert.deepEqual(await headersOf(pages), ['Page', 'Last opened', 'Last draw (s)', 'Median (s)', 'Measurements', 'Longest freeze (s)'])
  assert.ok((await text(page.locator('.content'))).includes('How long each page takes to draw on this computer, from opening it until it is on screen. Data a page reads after that is not included.'))
  // The row shows what is kept on this computer for the page: its last draw, the median and how many measurements.
  const record = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), pagesKey)
  assert.deepEqual(Object.keys(record).sort(), ['git', 'pages'])
  assert.deepEqual(record.git, [], 'Git storage is not connected: no read measured')
  const median = (values) => { const sorted = [...values].sort((a, b) => a - b), mid = sorted.length >> 1; return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2 }
  const drawsByCount = Object.entries(record.pages)
  for (const [key, draws] of drawsByCount) {
    assert.match(key, /^[a-z]{1,20}(:[A-Za-z0-9_-]{1,80})?$/, key)
    assert.ok(draws.length >= 1 && draws.length <= 5, key)
    for (const draw of draws) { assert.deepEqual(Object.keys(draw).sort(), ['at', 'durationMs', 'longestFreezeMs']); assert.ok(Number.isInteger(draw.durationMs) && draw.durationMs >= 0) }
  }
  assert.match(await text(pages), new RegExp(`${drawsByCount.length} of ${drawsByCount.length} pages`))
  const home = await cellsOf(rowOf(pages, 'Home'))
  const homeDraws = drawsByCount.find(([, draws]) => draws.length === Number(home[4]) && draws.at(-1).durationMs / 1000 === Number(home[2]))?.[1]
  assert.ok(homeDraws, `Home's row is one of the stored pages: ${home.join(' | ')}`)
  assert.ok(Number(home[4]) >= 2, 'Home was opened more than once')
  assert.equal(Number(home[3]), Number((median(homeDraws.map((draw) => draw.durationMs)) / 1000).toFixed(3)))
  assert.match(home[5], /^(\d+(\.\d{1,3})?|Not measured)$/)
  // No class and no override for a page.
  assert.equal(await pages.getByRole('combobox', { name: /^Override/ }).count(), 0)
  assert.doesNotMatch(JSON.stringify(record), /Home|Team overview|My settings|example\.com|Lea/, 'page keys, times and numbers only')
  assert.deepEqual(errors, [])
  await context.close()
})
