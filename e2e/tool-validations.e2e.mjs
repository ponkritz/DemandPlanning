import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { gitDataApi, infoText, navigate, openPage, rolesFile, startApp, text } from './helpers.mjs'
import { startingColumns } from '../src/toolColumns.ts'

// Tool Validations master list (TVL-01…TVL-14): the Tool Owner maps the Tool Validations query; its tools are added to
// the master list in Git when it is fetched; the page opens on its Expiry list tab, which lists what is overdue, due within
// the viewer's window and without a due date (the owners set the team default there too); the Master list tab next to
// it holds only the master list; the Tool List [TFS] tab holds the query's rows (no Releases table); the Setup tab, last, holds the
// sources and the team settings; there is no ＋ Add tool… (TVL-40: tools come from the sources only), the team default is changed (Expiry list, then Setup) and a manual list (a Table page) is added as a source (Setup → Sources) — its own tab — merged in from
// that tab and removed again, with its tab and the tool only it held (TC-TVL-07, UAT; TC-TVL-09, TC-TVL-37). A Team Member reads it all, Setup included, with
// the buttons disabled and the reason shown, and keeps a window of their own (TC-TVL-05, TC-TVL-06); a tool with only a
// validation date is due 24 months later (default), on both lists (TC-TVL-20).
// TVL-15…TVL-18: the Tool Owner adds a Table tab and an On-Demand Dashboard tab (Setup → Tabs), renames and reorders
// them, adds a row on the Table tab and a chart of the master list on the dashboard tab, and removes both — one page
// deleted, one kept hidden; the pages are never in the menu (TC-TVL-11, UAT). A Team Member reads the tabs with every
// change disabled and the reason shown (TC-TVL-13).
// TVL-24…TVL-26: a hidden page made a tab again (TC-TVL-21), the list's co-owners written to the tab pages and taken off
// again without touching those added by hand (TC-TVL-22), a dashboard block with Show expiry status off (TC-TVL-23).
// TVL-27, TVL-28: the Tool Owner sets the due date highlights on Setup; the Master list and the Expiry list tint the rows
// with a pill and a legend; a Team Member sees them read only (TC-TVL-25, UAT).
// TVL-32: the Tool Owner adds a Validation Documents source — its tab lists its rows with every column, the master list
// unchanged — and a Tool List source whose tools are appended; changed to Validation Documents, its tools stay, "Not in
// source now" (TC-TVL-31, UAT).
// GitHub and Azure DevOps are mocked; nothing leaves the machine.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

// Optional screenshots (E2E_SHOTS=<folder>); the assertions never depend on them.
const shots = process.env.E2E_SHOTS
const shot = async (page, name) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await page.screenshot({ path: `${shots}/${name}.png`, fullPage: false }) }

const day = (offset) => { const at = new Date(); at.setUTCHours(0, 0, 0, 0); at.setUTCDate(at.getUTCDate() + offset); return at.toISOString().slice(0, 10) }
const yearsBack = (date, years) => `${Number(date.slice(0, 4)) - years}${date.slice(4)}`
// TVL-06: a day plus whole calendar months (the last day of a shorter month), and the days from today to a day (UTC).
const plusMonths = (date, months) => { const [y, m, d] = date.split('-').map(Number); const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate(); return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10) }
const daysTo = (date) => Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${day(0)}T00:00:00Z`)) / 86_400_000)
const longDate = (page, date) => page.evaluate((value) => new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`)), date)
const setup = () => {
  localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
  localStorage.setItem('demand-planning-git-token-v1', 'test-token')
  localStorage.setItem('demand-planning-servers-v1', JSON.stringify([{ serverUrl: '', organization: 'example' }]))
  localStorage.setItem('demand-planning-server-pats-v1', JSON.stringify({ 'https://dev.azure.com/example': 'test-pat' }))
}
// The viewer of the second scenario has no PAT: nothing is fetched, the master list is shown as Git has it. This browser
// tab remembers the Master list tab ("tool-master"): it opens the Master list (TVL-14).
const setupReader = () => {
  localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
  localStorage.setItem('demand-planning-git-token-v1', 'test-token')
  sessionStorage.setItem('demand-planning-result-tab-v1', JSON.stringify({ 'azure:Tool Validations': 'tool-master' }))
}
// Synthetic validation documents: Minitab 21 (two documents, approved — and last changed, the completion date that dates
// them, TVL-29 — two years before 30 days from now, valid 24 months: due in 30 days), LabVIEW 2020 (due date 10 days ago: overdue), Python 3.11 (no dates), JMP 17 (valid 36 months from a
// month ago: due later).
const documents = () => [
  { id: 201, title: 'Minitab 21 Validation Plan', area: 'DHP\\Tool Validations\\Minitab', iteration: 'DHP\\Release 21', approved: `${yearsBack(day(28), 2)}T09:00:00Z`, period: '24' },
  { id: 202, title: 'Minitab 21 Validation Report', area: 'DHP\\Tool Validations\\Minitab', iteration: 'DHP\\Release 21', approved: `${yearsBack(day(30), 2)}T09:00:00Z`, period: '24' },
  { id: 203, title: 'LabVIEW 2020 Validation Report', area: 'DHP\\Tool Validations\\LabVIEW', iteration: 'DHP\\Release 2020', due: `${day(-10)}T00:00:00Z` },
  { id: 204, title: 'Python 3.11 Validation Report', area: 'DHP\\Tool Validations', iteration: 'DHP' },
  { id: 205, title: 'JMP 17 Validation Report', area: 'DHP\\Tool Validations\\JMP', iteration: 'DHP\\Release 17', approved: `${day(-30)}T09:00:00Z`, period: '3 years' },
].map((entry) => ({ id: entry.id, rev: 1, fields: { 'System.Id': entry.id, 'System.Title': entry.title, 'System.WorkItemType': 'Document', 'System.State': 'Approved', 'System.AreaPath': entry.area, 'System.IterationPath': entry.iteration, 'System.TeamProject': 'DHP', ...(entry.approved ? { 'Custom.AuthorApprovalDate': entry.approved, 'System.ChangedDate': entry.approved } : {}), ...(entry.period ? { 'Custom.ValidityPeriod': entry.period } : {}), ...(entry.due ? { 'Microsoft.VSTS.Scheduling.DueDate': entry.due } : {}) } }))
// A manual list kept as a Table page of the app (On-Demand): LabVIEW (also in the query) and Polyspace (only here).
const toolRegister = () => JSON.stringify({ schema: 1, kind: 'on-demand-page', id: 'tool-register', name: 'Tool register', description: '', keyPrefix: 'TR', insights: [],
  columns: [{ id: 'c-tool', name: 'Tool', type: 'text', options: [], required: true }, { id: 'c-version', name: 'Version', type: 'text', options: [], required: false }, { id: 'c-due', name: 'Due date', type: 'date', options: [], required: false }],
  rows: [{ id: 'r-1', cells: { 'c-tool': 'LabVIEW', 'c-version': '2020' } }, { id: 'r-2', cells: { 'c-tool': 'Polyspace', 'c-version': 'R2024a', 'c-due': day(20) } }] })

async function mock(context, files, role = 'Tool Owner') {
  const writes = []
  // OND-124: a page renamed moves its file in one commit (the Git Data API).
  const gitData = gitDataApi(files, writes)
  await context.route('https://dev.azure.com/**', (route) => {
    const request = route.request(), url = new URL(request.url())
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
    const all = documents()
    if (url.pathname.endsWith('/_apis/wit/wiql')) { const query = JSON.parse(request.postData() ?? '{}').query ?? ''; return json({ workItems: /\[System\.Id\] > 0\b/.test(query) ? all.map(({ id }) => ({ id })) : [] }) }
    if (url.pathname.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: all.filter((entry) => ids.includes(entry.id)) }) }
    if (url.pathname.endsWith('/_apis/wit/fields')) return json({ value: [{ referenceName: 'Custom.AuthorApprovalDate', name: 'Author Approval Date' }, { referenceName: 'Custom.ValidityPeriod', name: 'Validity Period' }, { referenceName: 'Microsoft.VSTS.Scheduling.DueDate', name: 'Due Date' }] })
    return json({ value: [] })
  })
  await context.route('https://api.github.com/**', (route) => {
    const request = route.request(), url = new URL(request.url())
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (url.pathname === '/repos/example/storage') return json({ permissions: { push: true } })
    if (url.pathname === '/repos/example/storage/commits') return json([])
    // GIT-25: the branch exists (as in a real repository), so a 404 of a file means it is missing.
    if (url.pathname === '/repos/example/storage/branches/main') return json({ name: 'main' })
    if (gitData(request, url, json)) return
    const match = /^\/repos\/example\/storage\/contents\/(.*)$/.exec(url.pathname)
    if (!match) return json({ message: 'Not Found' }, 404)
    const path = decodeURIComponent(match[1])
    // TVL-16: a Tool Owner deletes the page of a removed tab.
    if (request.method() === 'DELETE') {
      if (files[path] == null) return json({ message: 'Not Found' }, 404)
      delete files[path]
      writes.push({ path, message: JSON.parse(request.postData()).message, deleted: true })
      return json({ commit: { sha: `d${writes.length}` } })
    }
    if (request.method() === 'PUT') {
      if (path === '.demand-planning-write-check') return json({ message: 'Invalid request' }, 422)
      const body = JSON.parse(request.postData())
      files[path] = Buffer.from(body.content, 'base64').toString()
      writes.push({ path, message: body.message, data: JSON.parse(files[path]) })
      return json({ content: { sha: `v${writes.length}` }, commit: { html_url: `https://github.com/example/storage/commit/v${writes.length}` } })
    }
    if (path === 'access.json') return json(rolesFile(role))
    const folder = Object.keys(files).filter((name) => name.startsWith(`${path}/`))
    if (files[path] == null && folder.length) return json(folder.map((name) => ({ type: 'file', name: name.slice(path.length + 1), path: name, sha: `s${files[name].length}` })))
    if (files[path] != null) return json({ type: 'file', encoding: 'base64', content: Buffer.from(files[path]).toString('base64'), sha: `s${files[path].length}` })
    return json({ message: 'Not Found' }, 404)
  })
  return writes
}
const releaseDetails = (page) => page.locator('.sidebar nav .nav-section', { hasText: 'RELEASE DETAILS' })
// TVL-64: the counts of the Expiry list's Status filter, as its buttons read.
const statusCounts = async (panel) => (await panel.getByRole('group', { name: 'Status' }).getByRole('button').allInnerTexts()).map((label) => label.trim())
const panelTitled = (page, title) => page.locator('.panel').filter({ has: page.locator('h2', { hasText: new RegExp(`^${title}`) }) })
const until = async (check, what) => { for (const end = Date.now() + 30000; Date.now() < end;) { const value = check(); if (value) return value; await new Promise((resolve) => setTimeout(resolve, 50)) } throw new Error(`Timed out waiting for ${what}`) }
const savedList = (writes, test = () => true) => [...writes].reverse().find((entry) => entry.path === 'tool-validations.json' && test(entry))
const tabLabels = async (tabs) => (await tabs.getByRole('tab').allInnerTexts()).map((label) => label.trim())
const selectedTab = async (tabs) => (await tabs.locator('[role=tab][aria-selected=true]').innerText()).trim()
// TVL-76: Table · Source is a Segmented switch (a radio group), not a tab row. TVL-88: a Tool List source's reads
// "Working Page · Preview before merge · Source Mapping" (group "Views of this source").
const viewSwitch = (page) => page.getByRole('radiogroup', { name: 'Views of this source' })
const preview = 'Preview before merge', mappingView = 'Source Mapping', workingView = 'Working Page'
const workingPage = async (page, tabs, source) => { await tabs.getByRole('tab', { name: source, exact: true }).click(); await viewSwitch(page).getByRole('radio', { name: workingView, exact: true }).click() }
const selectedView = async (views) => (await views.locator('[role=radio][aria-checked=true]').innerText()).trim()
// TVL-52, TVL-58: a source is a top tab of its own, named after it, with the views Table | Source (TVL-88: Preview
// before merge | Source for a Tool List source); 'Table' picks the first view, whichever its name.
const openSource = async (page, tabs, name, view = 'Table') => {
  await tabs.getByRole('tab', { name, exact: true }).click()
  const views = viewSwitch(page)
  await (view === 'Table' ? views.getByRole('radio', { name: /^(Table|Preview before merge)$/ }) : views.getByRole('radio', { name: view === 'Source' ? /^Source( Mapping)?$/ : view })).click()
}
const rowsOf = async (panel) => (await panel.locator('tbody tr').allInnerTexts()).map((row) => row.replace(/\s+/g, ' ').trim())
// The azure-views.json the first scenario shares, so the second one opens with the same Tool Validations connection.
let sharedViews = null

test('TC-TVL-07: the Tool Owner maps the Tool Validations query — its tools land in the master list in Git, Validation expiry lists overdue, due soon and no due date; no adding by hand, the team default changed and a manual list merged in and removed with the tool only it held', async () => {
  const files = { 'on-demand/tool-register.json': toolRegister() }
  const { page, context, errors } = await openPage(app, { init: setup })
  page.addLocatorHandler(page.getByRole('dialog', { name: /Could not fetch from Azure DevOps/ }), async (dialog) => { await dialog.getByRole('button', { name: /Close|Not now|Dismiss/ }).first().click() })
  const writes = await mock(context, files)
  await page.reload()
  await page.locator('.sidebar nav').waitFor()

  // Stream mapping → Tool Validations → Add query: the connection, fetched at once.
  await navigate(page, /Streams$/)
  const mapping = page.locator('.connection-panel', { hasText: 'STEP 2' })
  // The stream's own row (TVL-19 adds a "Tool Validations · Validation Documents" row below it, TVL-33).
  const row = mapping.locator('tbody tr.stream-source[data-source="Tool Validations"]')
  await row.getByRole('button', { name: 'Add query' }).click()
  const form = page.getByRole('dialog', { name: 'New connection' })
  assert.equal(await form.getByLabel('Name', { exact: true }).inputValue(), 'Tool Validations')
  await form.locator('label', { hasText: /^Server/ }).locator('select').selectOption('https://dev.azure.com/example')
  await form.locator('label', { hasText: /^Project/ }).locator('input').fill('DHP')
  await form.getByRole('radio', { name: 'Tool List' }).check()
  await form.locator('label.query-field textarea').fill("SELECT [System.Id], [System.Title], [System.AreaPath], [System.IterationPath], [Custom.AuthorApprovalDate], [Custom.ValidityPeriod], [Microsoft.VSTS.Scheduling.DueDate] FROM WorkItems WHERE [System.WorkItemType] = 'Document'")
  await form.getByRole('button', { name: 'Save and refresh data' }).click()
  await form.waitFor({ state: 'detached' })
  sharedViews = await until(() => files['azure-views.json'], 'the shared connection setup')

  // TVL-04: the fetch adds its tools to the master list in Git (the Tool Owner may edit it), with the guessed mapping.
  const first = await until(() => savedList(writes), 'the master list saved to Git')
  assert.match(first.message, /^Tool Validations: 4 new, 0 updated, 0 no longer in the source from the Tool Validations query \[saved \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z\]/)
  assert.deepEqual(first.data.tools.map((entry) => `${entry.name} ${entry.version}`), ['JMP 17', 'LabVIEW 2020', 'Minitab 21', 'Python 3.11'])
  const minitab = first.data.tools.find((entry) => entry.name === 'Minitab')
  assert.deepEqual([minitab.validationDate, minitab.validityMonths, minitab.sources], [yearsBack(day(30), 2), 24, { stream: { inSource: true } }], 'the latest approval of its two documents and the period')
  assert.equal(first.data.tools.find((entry) => entry.name === 'LabVIEW').dueDate, day(-10))
  assert.deepEqual([first.data.schema, first.data.kind, first.data.defaultDays, first.data.sources[0].mapping.confirmed], [2, 'tool-validations', 60, false])

  // Release Details → Tool Validations: TVL-14 the tabs Expiry list | Master list | Tool List [TFS] | Setup (one query:
  // no Validation Documents [TFS]); the Expiry list opens
  // first — the tiles on top (the team default of 60 days), then the expiry table; no master list, no Sources or Team
  // settings there.
  await releaseDetails(page).locator('button:not(.nav-missing)', { hasText: 'Tool Validations' }).click()
  await page.locator('.page-loading').waitFor({ state: 'detached' })
  const tabs = page.getByRole('tablist', { name: 'Result' })
  await tabs.waitFor()
  assert.deepEqual(await tabLabels(tabs), ['Expiry list', 'Master list', 'Tool List [TFS]', 'Setup'])
  assert.equal(await selectedTab(tabs), 'Expiry list', 'the Expiry list opens first')
  const expiry = panelTitled(page, 'Validation expiry')
  const master = panelTitled(page, 'Master list')
  await expiry.locator('tbody tr').first().waitFor()
  assert.equal(await page.getByRole('tabpanel').locator('.panel').count(), 1, 'only the expiry table on the Expiry list tab')
  assert.equal(await master.count(), 0, 'the master list is not on this tab')
  assert.deepEqual([await panelTitled(page, 'Sources').count(), await panelTitled(page, 'Team settings').count()], [0, 0], 'Sources and Team settings are on Setup')
  assert.equal(await page.getByLabel('Expiring in the next (days)').count(), 1, 'the window N on the Expiry list tab')
  // TVL-64: no tiles above the table — the counts are on the Status filter and in the panel's ⓘ; the window is on the table's line.
  assert.equal(await page.getByRole('tabpanel').locator('.metric-grid').count(), 0, 'no tiles on the Expiry list tab')
  assert.deepEqual(await statusCounts(expiry), ['All', 'Overdue (1)', 'Due soon (1)', 'No due date (1)'])
  assert.match(await infoText(page, expiry), /Overdue: 1\. Due in the next 60 days: 1, by .+\. No due date: 1\./)
  // TVL-65 (TC-TVL-75): the list opens on the overdue tools; All shows the rest, Reset filters comes back to Overdue.
  const statusGroup = expiry.getByRole('group', { name: 'Status' })
  assert.equal(await statusGroup.getByRole('button', { name: 'Overdue (1)' }).getAttribute('aria-pressed'), 'true', 'Overdue is chosen by default')
  assert.deepEqual((await rowsOf(expiry)).map((row) => row.split(' ')[0]), ['Overdue'], 'only the overdue tool at first')
  await statusGroup.getByRole('button', { name: 'All', exact: true }).click()
  await expiry.locator('tbody tr', { hasText: 'Python' }).waitFor()
  assert.equal(await expiry.locator('.data-table-toolbar .tool-expiry-window').count(), 1, 'the window N on the table\'s line of controls')
  const listed = await rowsOf(expiry)
  assert.equal(listed.length, 3, 'JMP is due later: not listed')
  assert.match(listed[0], /^Overdue LabVIEW 2020 .* 10 days overdue/)
  assert.match(listed[1], /^Due soon Minitab 21 .* 30 days left/)
  assert.match(listed[2], /^No due date Validation In-Progress Python 3\.11 No due date/, 'TVL-60: the grouping stays No due date, the status of a tool from the Tool List [TFS] is shown beside it')
  await expiry.getByRole('button', { name: 'Reset filters' }).click()
  assert.equal(await expiry.getByRole('group', { name: 'Status' }).getByRole('button', { name: 'Overdue (1)' }).getAttribute('aria-pressed'), 'true', 'Reset filters comes back to Overdue')
  await expiry.getByRole('group', { name: 'Status' }).getByRole('button', { name: 'All', exact: true }).click()
  await shot(page, 'expiry')
  // KB-93: the window, the filter row and the table's first column line up with the panel's title.
  const left = (locator) => locator.first().evaluate((element) => Math.round(element.getBoundingClientRect().left))
  // UI-49: the row's fold button (▾) is first on the line, so it — not the Status filter — lines up with the title.
  const lineUp = async (panel) => {
    const title = await left(panel.locator('.panel-heading h2'))
    // TVL-64: the Master list's controls on one line (UI-40): its filter line has no box of its own, so its first control counts.
    const edges = [await left(panel.locator('.data-table-toolbar .filter-bar-fold, .data-table-toolbar > :not(.filter-bar)')), await left(panel.locator('thead th').first().locator('span, button').first())]
    assert.deepEqual(edges, edges.map(() => title), `the left edges line up with the title at ${title}px`)
  }
  await lineUp(expiry) // TVL-64: the window N first on the table's line, then the Status filter
  // UI-49: the filter row starts with its fold button (▾), which lines up with the title; the window N follows it.
  assert.equal(await left(expiry.locator('.filter-bar-fold')), await left(expiry.locator('.panel-heading h2')), 'the fold button lines up with the title')

  // TVL-09: my own window — 10 days drops Minitab; Use the team default brings it back.
  const window = page.getByLabel('Expiring in the next (days)')
  await window.fill('10')
  await expiry.getByRole('button', { name: 'Due soon (0)' }).waitFor()
  assert.equal((await rowsOf(expiry)).length, 2)
  assert.match(await text(expiry), /Your own window \(10 days\), kept for you; the team default is 60 days\./)
  await page.getByRole('button', { name: 'Use the team default (60)' }).click()
  await expiry.getByRole('button', { name: 'Due soon (1)' }).waitFor()
  assert.equal((await rowsOf(expiry)).length, 3)
  assert.ok(await page.getByRole('button', { name: 'Set 60 days as team default' }).isDisabled(), 'already the team default')
  // TVL-09: the Tool Owner makes the window shown the team default right here — saved to Git as Team settings saves it.
  await window.fill('45')
  await page.getByRole('button', { name: 'Set 45 days as team default' }).click()
  const fromExpiry = await until(() => savedList(writes, (entry) => entry.data.defaultDays === 45), 'the team default set on the Expiry list')
  assert.match(fromExpiry.message, /^Tool Validations: team default 45 days, 0 co-owners/)
  // TVL-64: the team default named on its button only. The new default shows at once; my own window ends when Git has answered.
  await expiry.getByRole('button', { name: 'Use the team default (45)', disabled: true }).waitFor()

  // TVL-10, TVL-14: the Master list tab — only the master list: no tiles, no expiry table, no window N.
  await tabs.getByRole('tab', { name: 'Master list' }).click()
  await master.locator('tbody tr').first().waitFor()
  assert.equal(await page.getByRole('tabpanel').locator('.panel').count(), 1, 'only the master list on the Master list tab')
  assert.deepEqual([await expiry.count(), await page.getByRole('tabpanel').locator('.metric-grid').count(), await page.getByLabel('Expiring in the next (days)').count()], [0, 0, 0], 'no expiry table, no tiles, no window N on the Master list tab')
  await lineUp(master)

  // TVL-14: the Tool List [TFS] tab — the query's rows, no Releases table, no expiry view.
  await tabs.getByRole('tab', { name: 'Tool List [TFS]' }).click()
  await panelTitled(page, 'Tool List \\[TFS\\]').locator('tbody tr').first().waitFor()
  assert.equal(await text(panelTitled(page, 'Tool List \\[TFS\\]').locator('.record-count').first()), '5 rows')
  assert.equal(await panelTitled(page, 'Releases').count(), 0, 'no Releases table')
  assert.equal(await page.getByLabel('Expiring in the next (days)').count(), 0)
  await shot(page, 'tool-list-tfs')
  // TVL-53: Table (first) | Source — the Source sub tab has Edit mapping… and no Merge / Remove….
  const sub = viewSwitch(page)
  assert.deepEqual((await sub.getByRole('radio').allInnerTexts()).map((label) => label.trim()), ['Table', 'Source'])
  assert.equal(await selectedView(sub), 'Table')
  await sub.getByRole('radio', { name: /^Source( Mapping)?$/ }).click()
  await panelTitled(page, 'Source').getByRole('button', { name: 'Edit mapping…' }).waitFor()
  assert.deepEqual(await panelTitled(page, 'Source').locator('.button-row button').allInnerTexts(), ['Edit mapping…'])
  assert.equal(await panelTitled(page, 'Tool List \\[TFS\\]').count(), 0, 'Table and Source never stack')
  await shot(page, 'tool-list-tfs-source')
  await sub.getByRole('radio', { name: 'Table' }).click()

  // TVL-10, TVL-40: the Master list has no ＋ Add tool… — tools come from the sources only; no legacy entry, so no
  // "Added by hand" filter and no notice about it.
  await tabs.getByRole('tab', { name: 'Master list' }).click()
  await master.locator('tbody tr').first().waitFor()
  assert.equal((await rowsOf(master)).length, 4)
  assert.equal(await master.locator('.write-blocked').count(), 0, 'nothing blocked for the Tool Owner')
  assert.match(await infoText(page, master), /Tools from Azure DevOps are changed there: Edit is disabled for them/, 'TVL-64: the tools of the query (TVL-30) explained in the ⓘ')
  assert.equal(await page.getByRole('button', { name: /Add tool/ }).count(), 0, 'no ＋ Add tool… anywhere on the page')
  assert.deepEqual(await master.getByRole('group', { name: 'Status' }).getByRole('button').allInnerTexts(), ['All', 'In source (4)'])
  assert.equal(await page.getByText(/added by hand and (is|are) in no source/).count(), 0)
  await shot(page, 'master-list-no-add')

  // TVL-09, TVL-14: the team default on the Setup tab (Sources and Team settings; no expiry view, no master list), saved in Git.
  await tabs.getByRole('tab', { name: 'Setup' }).click()
  await panelTitled(page, 'Team settings').waitFor()
  assert.equal(await panelTitled(page, 'Sources').count(), 1, 'Sources on Setup')
  assert.deepEqual([await panelTitled(page, 'Master list').count(), await page.getByLabel('Expiring in the next (days)').count()], [0, 0])
  assert.ok((await panelTitled(page, 'Sources').boundingBox()).y < (await panelTitled(page, 'Team settings').boundingBox()).y, 'Sources, then Team settings')
  await shot(page, 'setup')
  await panelTitled(page, 'Team settings').getByRole('button', { name: 'Edit…' }).click()
  const team = page.getByRole('dialog', { name: 'Team settings' })
  // KB-91: the co-owners list closes — with Escape (the pop-up stays open), with its own button, and with a click elsewhere in the pop-up.
  const ownersButton = team.getByRole('button', { name: /^Co-owners of the list/ })
  const ownersList = team.getByRole('group', { name: /^Co-owners of the list/ })
  await ownersButton.click()
  await ownersList.waitFor()
  await page.keyboard.press('Escape')
  await ownersList.waitFor({ state: 'detached' })
  assert.equal(await team.isVisible(), true, 'Escape closes only the list, not the pop-up')
  assert.equal(await ownersButton.evaluate((element) => element === document.activeElement), true, 'the focus is back on the list button')
  await ownersButton.click()
  await ownersList.waitFor()
  await ownersButton.click()
  await ownersList.waitFor({ state: 'detached' })
  await ownersButton.click()
  await ownersList.waitFor()
  await team.getByLabel('Expiry window, team default (days)').click()
  await ownersList.waitFor({ state: 'detached' })
  await team.getByLabel('Expiry window, team default (days)').fill('30')
  await team.getByRole('button', { name: 'Save to Git' }).click()
  await team.waitFor({ state: 'detached' })
  assert.equal((await until(() => savedList(writes, (entry) => entry.data.defaultDays === 30), 'the team default')).data.defaultDays, 30)

  // TVL-05: a manual list (Table page) as a source (Setup → Sources), merged into the master list after a preview.
  const sources = panelTitled(page, 'Sources')
  await sources.getByRole('button', { name: '＋ Add source…' }).click()
  const addSource = page.getByRole('dialog', { name: 'Add a source' })
  await addSource.locator('label', { hasText: /^Kind/ }).locator('select').selectOption('ondemand')
  await addSource.getByRole('radio', { name: 'An existing table page' }).check() // TVL-38: a new page is the default
  await addSource.locator('label', { hasText: /^Table page/ }).locator('select').selectOption('tool-register')
  assert.equal(await addSource.locator('label', { hasText: /^Name/ }).locator('input').inputValue(), 'Tool register')
  await addSource.getByRole('radio', { name: 'Tool List' }).check()
  await addSource.getByRole('button', { name: 'Add source' }).click()
  await addSource.waitFor({ state: 'detached' })
  const register = sources.locator('tbody tr', { hasText: 'Tool register' })
  await register.waitFor()
  assert.match(await text(register), /Guessed Tool name: Tool · Version: Version · Due date: Due date/)
  // TVL-14, TVL-58: the source has its own top tab, named after it, after Tool List [TFS] and before Setup — its rows as
  // mapped, with Edit mapping… and Merge into master list….
  await tabs.getByRole('tab', { name: 'Tool register', exact: true }).waitFor()
  assert.deepEqual(await tabLabels(tabs), ['Expiry list', 'Master list', 'Tool List [TFS]', 'Tool register', 'Setup'])
  assert.equal(await selectedTab(tabs), 'Setup', 'Setup stays open after adding the source')
  await openSource(page, tabs, 'Tool register')
  assert.deepEqual((await viewSwitch(page).getByRole('radio').allInnerTexts()).map((label) => label.trim()), [preview, mappingView], 'TVL-88: a Tool List source')
  assert.equal(await selectedView(viewSwitch(page)), preview, 'Preview before merge opens first')
  const own = panelTitled(page, 'Tool register')
  await own.locator('tbody tr').first().waitFor()
  const ownRows = await rowsOf(own)
  assert.equal(ownRows.length, 2)
  assert.match(ownRows[0], /^LabVIEW 2020 .*Not merged yet$/)
  assert.match(ownRows[1], /^Polyspace R2024a — — .*\d{4} \(from the source\) Not merged yet$/, 'its due date read (no period: none needed, no default)')
  await shot(page, 'source-tab')
  // TVL-52: the Source sub tab — what it reads from, category, Guessed, merge state and the three actions.
  await viewSwitch(page).getByRole('radio', { name: /^Source( Mapping)?$/ }).click()
  const details = panelTitled(page, 'Source')
  assert.match(await text(details), /Reads from .*Tool register.*2 rows Category Tool List Field mapping Guessed .*Master list Not merged yet: confirm the mapping/i)
  assert.equal(await details.getByRole('button', { name: 'Edit mapping…' }).isDisabled(), false)
  assert.equal(await details.getByRole('button', { name: 'Remove…' }).isDisabled(), false)
  assert.equal(await panelTitled(page, 'Tool register').count(), 0, 'Table and Source never stack')
  await shot(page, 'source-sub-tab')
  await details.getByRole('button', { name: 'Merge into master list…' }).click()
  const merge = page.getByRole('dialog', { name: 'Merge Tool register into the master list' })
  assert.match(await text(merge), /2 rows of Tool register read with its field mapping: 1 new, 1 updated, 0 no longer in the source\. New: Polyspace/)
  await shot(page, 'merge')
  await merge.getByRole('button', { name: 'Merge into master list' }).click()
  await merge.waitFor({ state: 'detached' })
  const merged = await until(() => savedList(writes, (entry) => entry.data.tools.some((tool) => tool.name === 'Polyspace')), 'the merge')
  assert.deepEqual(merged.data.tools.find((entry) => entry.name === 'LabVIEW').sources, { stream: { inSource: true }, 'tool-register': { inSource: true } }, 'one entry, both sources')
  assert.ok(merged.data.sources.find((source) => source.id === 'tool-register').mergedAt)
  await viewSwitch(page).getByRole('radio', { name: preview }).click()
  await own.locator('tbody tr', { hasText: 'Polyspace' }).getByText('Merged', { exact: true }).waitFor()

  // TVL-14, TVL-40: removing the source (Setup → Sources) removes its tab and, in the same save, Polyspace (only in it);
  // LabVIEW, which the query holds, stays.
  await tabs.getByRole('tab', { name: 'Master list' }).click()
  await master.locator('tbody tr', { hasText: 'Polyspace' }).waitFor()
  await shot(page, 'master-list')
  await tabs.getByRole('tab', { name: 'Setup' }).click()
  await sources.locator('tbody tr', { hasText: 'Tool register' }).getByRole('button', { name: 'Remove' }).click()
  const removeSource = page.getByRole('dialog', { name: 'Remove the source Tool register' })
  assert.match(await text(removeSource), /1 tool of the master list is in no other source: it is removed from the list with this source, with dates and notes — Polyspace\. 1 tool another source holds stays\./)
  await removeSource.getByRole('button', { name: 'Remove Tool register' }).click()
  await removeSource.waitFor({ state: 'detached' })
  await tabs.getByRole('tab', { name: 'Tool register', exact: true }).waitFor({ state: 'detached' })
  assert.deepEqual(await tabLabels(tabs), ['Expiry list', 'Master list', 'Tool List [TFS]', 'Setup'])
  assert.equal(await sources.locator('tbody tr', { hasText: 'Tool register' }).count(), 0)
  const removed = await until(() => savedList(writes, (entry) => !entry.data.sources.some((source) => source.id === 'tool-register')), 'the source removed')
  assert.deepEqual(removed.data.tools.map((tool) => tool.name), ['JMP', 'LabVIEW', 'Minitab', 'Python'], 'Polyspace (only in the source) removed; LabVIEW (also in the query) stays')
  assert.deepEqual(removed.data.tools.find((tool) => tool.name === 'LabVIEW').sources, { stream: { inSource: true } })
  assert.match(removed.message, /^Tool Validations: remove source Tool register — 1 removed from the master list: in no source any more/)
  await tabs.getByRole('tab', { name: 'Master list' }).click()
  await master.locator('tbody tr', { hasText: 'LabVIEW' }).waitFor()
  assert.equal(await master.locator('tbody tr', { hasText: 'Polyspace' }).count(), 0, 'gone from the Master list')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-TVL-06: a Team Member reads the master list and the expiry view — every change disabled with the reason — and keeps a window of their own; a tool with only a validation date is due 24 months later (TC-TVL-20)', async () => {
  assert.ok(sharedViews, 'the first scenario shared the connection setup')
  // TVL-06 (TC-TVL-20): SAS 9.4 and R 4.3 have only a validation date — due 24 months after it (default): SAS overdue,
  // R due within the window.
  const sasValidated = day(-800), rValidated = day(-720)
  const sasDue = plusMonths(sasValidated, 24), rDue = plusMonths(rValidated, 24)
  const list = { schema: 2, columns: storedSet(), kind: 'tool-validations', defaultDays: 45, owners: ['co.owner@example.com'], sources: [{ id: 'stream', kind: 'stream', name: 'Tool Validations', mapping: { periodUnit: 'months', confirmed: true, name: '@tool-name', version: '@tool-version', dueDate: 'Microsoft.VSTS.Scheduling.DueDate' } }, { id: 'windchill-tools', kind: 'windchill', name: 'Windchill tools', ref: 'wc-tools', mapping: { periodUnit: 'months', confirmed: true, name: 'Name' } }],
    tools: [{ name: 'LabVIEW', version: '2020', dueDate: day(-3), sources: { stream: { inSource: false } }, addedAt: '2026-01-05T10:00:00Z' }, { name: 'Excel Validator', version: '2.0', dueDate: day(40), manual: ['dueDate'], sources: {}, addedAt: '2026-01-05T10:00:00Z' },
      { name: 'SAS', version: '9.4', validationDate: sasValidated, sources: { stream: { inSource: true } }, addedAt: '2026-01-05T10:00:00Z' }, { name: 'R', version: '4.3', validationDate: rValidated, sources: {}, addedAt: '2026-01-05T10:00:00Z' }] }
  const files = { 'azure-views.json': sharedViews, 'tool-validations.json': JSON.stringify(list) }
  const { page, context, errors } = await openPage(app, { init: setupReader })
  page.addLocatorHandler(page.getByRole('dialog', { name: /Could not fetch from Azure DevOps/ }), async (dialog) => { await dialog.getByRole('button', { name: /Close|Not now|Dismiss/ }).first().click() })
  const writes = await mock(context, files, 'Team Member')
  await page.reload()
  const entry = releaseDetails(page).locator('button:not(.nav-missing)', { hasText: 'Tool Validations' })
  await entry.waitFor()
  await entry.click()
  await page.locator('.page-loading').waitFor({ state: 'detached' })
  const tabs = page.getByRole('tablist', { name: 'Result' })
  await tabs.waitFor()
  // TVL-14: the remembered Master list tab ("tool-master") opens the Master list, not the Expiry list; the Windchill
  // source has its tab; Setup is last and shown to everyone.
  assert.deepEqual(await tabLabels(tabs), ['Expiry list', 'Master list', 'Tool List [TFS]', 'Windchill tools', 'Setup'])
  assert.equal(await selectedTab(tabs), 'Master list', 'the remembered tab')
  await panelTitled(page, 'Master list').locator('tbody tr', { hasText: 'LabVIEW' }).waitFor()
  await tabs.getByRole('tab', { name: 'Expiry list' }).click()
  const expiry = panelTitled(page, 'Validation expiry')
  await expiry.locator('tbody tr', { hasText: 'SAS' }).waitFor()
  await expiry.getByRole('group', { name: 'Status' }).getByRole('button', { name: 'All', exact: true }).click()
  await expiry.locator('tbody tr').filter({ has: page.getByRole('cell', { name: 'R', exact: true }) }).waitFor()
  assert.equal(await panelTitled(page, 'Master list').count(), 0, 'the master list is on its own tab')
  assert.deepEqual(await statusCounts(expiry), ['All', 'Overdue (2)', 'Due soon (2)', 'No due date (0)'], 'SAS and R have a due date (default)')
  assert.match(await infoText(page, expiry), /Due in the next 45 days: 2/, 'the team default from Git: 45 days')
  // TVL-06, TVL-08: the defaulted due date, the days left and "(default)" on the Expiry list.
  const defaulted = '24 \\(default\\)'
  assert.match(await text(expiry.locator('tbody tr', { hasText: 'SAS' })), new RegExp(`^Overdue SAS 9\\.4 ${await longDate(page, sasDue)} Overdue / today ${-daysTo(sasDue)} days overdue completion date \\+ 24 months \\(default\\) .*\\(completion date\\) ${defaulted}$`))
  assert.match(await text(expiry.locator('tbody tr').filter({ has: page.getByRole('cell', { name: 'R', exact: true }) })), new RegExp(`^Due soon R 4\\.3 ${await longDate(page, rDue)} ≤ 30 days ${daysTo(rDue)} days left validation date \\+ 24 months \\(default\\) .* ${defaulted}$`), 'R was added by hand: its own validation date')
  // TVL-28 with TVL-06: the defaulted due dates are highlighted in the default bands — SAS overdue (red), R within 30 days (amber).
  const tint = async (row) => /\btvl-hl-(\w+)/.exec((await row.getAttribute('class')) ?? '')?.[1] ?? ''
  assert.deepEqual([await tint(expiry.locator('tbody tr', { hasText: 'SAS' })), await tint(expiry.locator('tbody tr').filter({ has: page.getByRole('cell', { name: 'R', exact: true }) }))], ['red', 'amber'])
  // TVL-09: anyone keeps a window of their own.
  await page.getByLabel('Expiring in the next (days)').fill('20')
  await expiry.getByRole('button', { name: 'Due soon (1)' }).waitFor()
  assert.deepEqual((await rowsOf(expiry)).map((row) => /^(Overdue|Due soon) (\S+)/.exec(row)?.slice(1).join(' ')), ['Overdue SAS', 'Overdue LabVIEW', 'Due soon R'], 'R (due in about 10 days, default) stays; Excel Validator (40 days) drops')
  assert.equal(await page.getByRole('button', { name: 'Use the team default (45)' }).isDisabled(), false)
  const reason = 'Only a Tool Owner (“Manage pages and menu groups”) or a co-owner of the Tool Validations list can change it. A Tool Owner names the co-owners in Team settings.'
  // TVL-09, TVL-11: only the owners set the team default here — disabled with the reason.
  const setDefault = page.getByRole('button', { name: 'Set 20 days as team default' })
  assert.ok(await setDefault.isDisabled())
  assert.equal(await setDefault.getAttribute('title'), reason)
  assert.equal(await text(page.locator('.tool-expiry-window .write-blocked')), reason)

  // TVL-11: the master list read only (its own tab, without the tiles and the window) — the reason visible next to the
  // disabled buttons.
  await tabs.getByRole('tab', { name: 'Master list' }).click()
  const master = panelTitled(page, 'Master list')
  await master.locator('tbody tr', { hasText: 'LabVIEW' }).waitFor()
  assert.match(await text(master.locator('tbody tr', { hasText: 'LabVIEW' })), /Tool List \[TFS\] \(not in it now\)/, 'the Source column says the tool is no longer in it')
  // TVL-06: the Master list shows the period as "24 (default)" and the due date worked out with it.
  assert.match(await text(master.locator('tbody tr', { hasText: 'SAS' })), new RegExp(`^SAS 9\\.4 Overdue ${await longDate(page, sasValidated)} \\(completion date\\) 24 \\(default\\) ${await longDate(page, sasDue)} Overdue / today \\(completion date \\+ 24 months \\(default\\)\\) Tool List \\[TFS\\]`), 'TVL-29: from the Tool Validations query, whose mapping names no validation date: the completion date')
  assert.equal(await text(master.locator('.write-blocked')), reason)
  // TVL-40: no ＋ Add tool…; the two legacy entries added by hand (R, Excel Validator) are shown, with the notice that
  // they go at the next fetch or merge and the "Added by hand" filter while they remain.
  assert.equal(await page.getByRole('button', { name: /Add tool/ }).count(), 0, 'no ＋ Add tool…')
  assert.equal(await text(page.getByText(/added by hand and (is|are) in no source/)), '2 tools were added by hand and are in no source: they are removed from the master list, with dates and notes, at the next fetch or merge. Tools come from the sources only — to keep them, add them to a source, e.g. a manual list (Setup → Sources).')
  await master.getByRole('group', { name: 'Status' }).getByRole('button', { name: 'Added by hand (2)' }).click()
  assert.deepEqual((await rowsOf(master)).map((row) => row.split(' ')[0]).sort(), ['Excel', 'R'])
  await master.getByRole('button', { name: 'Reset filters' }).click()
  assert.ok(await master.getByRole('button', { name: 'Edit', exact: true }).first().isDisabled())
  assert.ok(await master.getByRole('button', { name: 'Remove' }).first().isDisabled())
  assert.deepEqual([await panelTitled(page, 'Sources').count(), await panelTitled(page, 'Team settings').count(), await panelTitled(page, 'Validation expiry').count(), await page.getByLabel('Expiring in the next (days)').count()], [0, 0, 0, 0], 'only the master list on the Master list tab')
  await shot(page, 'read-only')
  // TVL-11, TVL-14: Setup read only — Sources and Team settings shown, every button disabled with the reason.
  await tabs.getByRole('tab', { name: 'Setup' }).click()
  const sources = panelTitled(page, 'Sources')
  await sources.locator('tbody tr', { hasText: 'Windchill tools' }).waitFor()
  assert.equal(await text(sources.locator('.write-blocked')), reason)
  const addSource = sources.getByRole('button', { name: '＋ Add source…' })
  assert.ok(await addSource.isDisabled())
  assert.equal(await addSource.getAttribute('title'), reason)
  for (const name of ['Edit mapping…', 'Merge into master list…', 'Remove']) assert.ok(await sources.locator('tbody tr', { hasText: 'Windchill tools' }).getByRole('button', { name }).isDisabled(), name)
  const team = panelTitled(page, 'Team settings')
  assert.ok(await team.getByRole('button', { name: 'Edit…' }).isDisabled())
  assert.equal(await text(team.locator('.write-blocked')), reason)
  assert.match(await text(team), /Expiry window \(team default\) 45 days Co-owners co\.owner@example\.com/i)
  await shot(page, 'setup-read-only')
  // TVL-14: the source's tab says how to load its data; its buttons are disabled with the reason too.
  await openSource(page, tabs, 'Windchill tools')
  const own = panelTitled(page, 'Windchill tools')
  await own.getByText('That Windchill export is not in this browser.').waitFor()
  assert.match(await text(own), /Import the Windchill export \(Import Windchill export\)/)
  // TVL-88: a Windchill export is a Tool List source too — Preview before merge · Source, its Merge into master list… disabled with the reason.
  assert.deepEqual((await viewSwitch(page).getByRole('radio').allInnerTexts()).map((label) => label.trim()), [preview, mappingView])
  assert.ok(await own.getByRole('button', { name: 'Merge into master list…' }).isDisabled())
  assert.equal(await own.getByRole('button', { name: 'Merge into master list…' }).getAttribute('title'), reason)
  await openSource(page, tabs, 'Windchill tools', 'Source')
  const details = panelTitled(page, 'Source')
  assert.equal(await text(details.locator('.write-blocked')), reason)
  for (const name of ['Edit mapping…', 'Merge into master list…', 'Remove…']) assert.ok(await details.getByRole('button', { name }).isDisabled(), name)
  // The Tool List [TFS] tab before a fetch: the usual fetch empty state.
  await tabs.getByRole('tab', { name: 'Tool List [TFS]' }).click()
  await page.getByText('“Tool Validations” has not been fetched yet.').waitFor()
  assert.equal(writes.filter((write) => write.path === 'tool-validations.json').length, 0, 'nothing written to the master list')
  assert.deepEqual(errors, [])
  await context.close()
})

// TVL-15…TVL-18: the master list both scenarios below start from (Git), with the Tool Validations connection of the first.
// TVL-59, TVL-61: the column set a team stored before v21.5 (calculated Validation Status, Upcoming PRR and Source, the hidden Status,
// Current Month Status and Added in, and the lists Is Tool Validated and AI Tool?) — a file that stores it keeps it exactly.
const storedSet = () => [
  { id: 'tool-id', name: 'Tool ID', type: 'text', field: 'id' }, { id: 'tool-name', name: 'Tool Name', type: 'text', field: 'name' }, { id: 'intended-use', name: 'Intended Use', type: 'text' },
  { id: 'is-tool-validated', name: 'Is Tool Validated', type: 'list', field: 'validated', values: ['Validated', 'Not Validated', 'Validation In-Progress'] },
  { id: 'validation-status', name: 'Validation Status', type: 'calculated', calculated: 'validationStatus' }, { id: 'ai-tool', name: 'AI Tool?', type: 'list', values: ['Yes', 'No'] },
  { id: 'last-validation-date', name: 'Last Validation Date', type: 'date', field: 'validationDate' }, { id: 'frequency', name: 'Frequency of Validation', type: 'number', field: 'validityMonths' },
  { id: 'upcoming-prr', name: 'Upcoming PRR', type: 'calculated', calculated: 'upcomingPrr' }, { id: 'source', name: 'Source', type: 'calculated', calculated: 'source' },
  { id: 'version', name: 'Version', type: 'text', field: 'version', hidden: true }, { id: 'used-by', name: 'Used by', type: 'text', field: 'usedBy', hidden: true }, { id: 'type', name: 'Type', type: 'text', field: 'type', hidden: true },
  { id: 'status', name: 'Status', type: 'calculated', calculated: 'state', hidden: true }, { id: 'month-status', name: 'Current Month Status', type: 'calculated', calculated: 'monthStatus', hidden: true },
  { id: 'notes', name: 'Notes', type: 'text', field: 'notes', hidden: true }, { id: 'added', name: 'Added in', type: 'calculated', calculated: 'added', hidden: true },
]
const listWith = (extra = {}) => JSON.stringify({ schema: 2, columns: storedSet(), kind: 'tool-validations', defaultDays: 60, owners: [], sources: [{ id: 'stream', kind: 'stream', name: 'Tool Validations', mapping: { periodUnit: 'months', confirmed: true, name: '@tool-name', version: '@tool-version', dueDate: 'Microsoft.VSTS.Scheduling.DueDate' } }],
  tools: [
    { name: 'LabVIEW', version: '2020', dueDate: day(-3), sources: { stream: { inSource: true } }, addedAt: '2026-01-05T10:00:00Z' },
    { name: 'Minitab', version: '21', dueDate: day(20), sources: { stream: { inSource: true } }, addedAt: '2026-01-05T10:00:00Z' },
    { name: 'Python', version: '3.11', sources: {}, addedAt: '2026-01-05T10:00:00Z' },
    { name: 'JMP', version: '17', dueDate: day(400), sources: { stream: { inSource: true } }, addedAt: '2026-01-05T10:00:00Z' },
  ], ...extra })
const setupOwnTabs = () => {
  localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
  localStorage.setItem('demand-planning-git-token-v1', 'test-token')
}
const lastWrite = (writes, path, test = () => true) => [...writes].reverse().find((entry) => entry.path === path && test(entry))
const openToolValidations = async (page) => {
  const entry = releaseDetails(page).locator('button:not(.nav-missing)', { hasText: 'Tool Validations' })
  await entry.waitFor()
  await entry.click()
  await page.locator('.page-loading').waitFor({ state: 'detached' })
  const tabs = page.getByRole('tablist', { name: 'Result' }).first()
  await tabs.waitFor()
  return tabs
}
const enabled = (locator) => locator.and(locator.page().locator(':enabled')).waitFor()

test('TC-TVL-11: the Tool Owner adds a Table tab and an On-Demand Dashboard tab, renames and reorders them, adds a row and a chart of the master list, and removes them — the pages are never in the menu', async () => {
  assert.ok(sharedViews, 'the first scenario shared the connection setup')
  const files = { 'azure-views.json': sharedViews, 'tool-validations.json': listWith() }
  const { page, context, errors } = await openPage(app, { init: setupOwnTabs, width: 1440, height: 1000 })
  page.addLocatorHandler(page.getByRole('dialog', { name: /Could not fetch from Azure DevOps/ }), async (dialog) => { await dialog.getByRole('button', { name: /Close|Not now|Dismiss/ }).first().click() })
  const writes = await mock(context, files)
  await page.reload()
  const tabs = await openToolValidations(page)
  assert.deepEqual(await tabLabels(tabs), ['Expiry list', 'Master list', 'Tool List [TFS]', 'Setup'])

  // TVL-15: Setup → Tabs → ＋ Add tab… — a Table page named Open items.
  await tabs.getByRole('tab', { name: 'Setup' }).click()
  const tabsPanel = panelTitled(page, 'Tabs')
  await tabsPanel.getByText('No tabs added yet.').waitFor()
  assert.ok((await panelTitled(page, 'Sources').boundingBox()).y < (await tabsPanel.boundingBox()).y && (await tabsPanel.boundingBox()).y < (await panelTitled(page, 'Team settings').boundingBox()).y, 'Sources, Tabs, Team settings')
  const addButton = tabsPanel.getByRole('button', { name: '＋ Add tab…' })
  await enabled(addButton)
  await addButton.click()
  let dialog = page.getByRole('dialog', { name: 'Add a tab' })
  assert.deepEqual((await dialog.locator('.pgb-kind label').allInnerTexts()).map((label) => label.trim()), ['Table (Build your own)', 'Table (Query)', 'Insights', 'Dashboard'])
  assert.equal(await dialog.getByRole('checkbox', { name: 'Table (Build your own)' }).isChecked(), true, 'Table (Build your own) ticked first')
  await dialog.getByLabel('Page name', { exact: true }).fill('Open items')
  await dialog.getByLabel(/^Description/).fill('Actions on the tools')
  await shot(page, 'custom-tabs-add-dialog')
  await dialog.getByRole('button', { name: 'Add tab' }).click()
  await dialog.waitFor({ state: 'detached' })
  let saved = await until(() => lastWrite(writes, 'tool-validations.json', (entry) => entry.data.tabs?.length === 1), 'the tab in tool-validations.json')
  assert.deepEqual(saved.data.tabs, [{ pageId: 'open-items', name: 'Open items', kind: 'table' }])
  assert.match(saved.message, /^Tool Validations: add the tab Open items \(Table, page open-items\)/)
  assert.equal(lastWrite(writes, 'on-demand/Open items--open-items.json').data.name, 'Open items', 'the page is in Git as every On-Demand page, named after it (OND-120)')
  assert.deepEqual(lastWrite(writes, 'menu-layout.json').data.pages['open-items'], { type: 'table', group: 'on-demand', order: 1, icon: '▦', owners: [], hidden: true }, 'placed hidden: not in the menu')
  await tabs.getByRole('tab', { name: 'Open items' }).waitFor()
  assert.deepEqual(await tabLabels(tabs), ['Expiry list', 'Master list', 'Tool List [TFS]', 'Open items', 'Setup'], 'after the source tabs, before Setup')
  assert.equal(await selectedTab(tabs), 'Setup', 'Setup stays open')

  // An On-Demand Dashboard tab.
  await enabled(addButton)
  await addButton.click()
  dialog = page.getByRole('dialog', { name: 'Add a tab' })
  await dialog.getByRole('checkbox', { name: 'Table (Build your own)' }).uncheck(); await dialog.getByRole('checkbox', { name: 'Dashboard', exact: true }).check()
  await dialog.getByLabel('Page name', { exact: true }).fill('Tool dashboard')
  await dialog.getByRole('button', { name: 'Add tab' }).click()
  await dialog.waitFor({ state: 'detached' })
  saved = await until(() => lastWrite(writes, 'tool-validations.json', (entry) => entry.data.tabs?.length === 2), 'the second tab')
  assert.deepEqual(saved.data.tabs.map((tab) => `${tab.pageId}:${tab.kind}`), ['open-items:table', 'tool-dashboard:dashboard'])
  await tabs.getByRole('tab', { name: 'Tool dashboard' }).waitFor()
  assert.deepEqual(await tabLabels(tabs), ['Expiry list', 'Master list', 'Tool List [TFS]', 'Open items', 'Tool dashboard', 'Setup'])

  // TVL-16: Rename… renames the tab and its page; ← moves the dashboard first.
  await tabsPanel.locator('tbody tr', { hasText: 'Open items' }).getByRole('button', { name: 'Rename…' }).click()
  dialog = page.getByRole('dialog', { name: 'Rename the tab Open items' })
  await dialog.getByLabel('Page name', { exact: true }).fill('Open actions')
  await dialog.getByRole('button', { name: 'Save to Git' }).click()
  await dialog.waitFor({ state: 'detached' })
  await until(() => lastWrite(writes, 'tool-validations.json', (entry) => entry.data.tabs?.[0]?.name === 'Open actions'), 'the tab renamed')
  await until(() => lastWrite(writes, 'on-demand/Open actions--open-items.json', (entry) => entry.data.name === 'Open actions'), 'the page renamed')
  // OND-124: the file moved with the name, in the same commit.
  assert.equal(files['on-demand/Open items--open-items.json'], undefined, 'the old file is gone')
  assert.equal(writes.find((entry) => entry.deleted && entry.path === 'on-demand/Open items--open-items.json')?.message, lastWrite(writes, 'on-demand/Open actions--open-items.json').message, 'one commit')
  await tabs.getByRole('tab', { name: 'Open actions' }).waitFor()
  const left = tabsPanel.getByRole('button', { name: 'Move Tool dashboard left' })
  await enabled(left)
  await left.click()
  await until(() => lastWrite(writes, 'tool-validations.json', (entry) => entry.data.tabs?.[0]?.pageId === 'tool-dashboard'), 'the tabs reordered')
  await tabsPanel.locator('tbody tr').first().filter({ hasText: 'Tool dashboard' }).waitFor()
  assert.deepEqual(await tabLabels(tabs), ['Expiry list', 'Master list', 'Tool List [TFS]', 'Tool dashboard', 'Open actions', 'Setup'])
  assert.ok(await tabsPanel.getByRole('button', { name: 'Move Tool dashboard left' }).isDisabled(), 'the first cannot move left')
  await shot(page, 'custom-tabs-setup')

  // TVL-17: the Table tab is the page as everywhere — columns, then a row saved to Git from the row drawer.
  await tabs.getByRole('tab', { name: 'Open actions' }).click()
  const setUp = page.getByRole('button', { name: 'Set up columns…' })
  await enabled(setUp)
  await setUp.click()
  const columns = page.getByRole('dialog', { name: 'Set up columns' })
  await columns.getByRole('button', { name: '＋ Add column' }).click()
  await columns.getByLabel('Column 1 name').fill('Action')
  await columns.getByRole('button', { name: 'Save', exact: true }).click()
  await columns.waitFor({ state: 'detached' })
  await until(() => lastWrite(writes, 'on-demand/Open actions--open-items.json', (entry) => entry.data.columns?.length === 1), 'the column saved')
  const addRow = page.getByRole('button', { name: '＋ Add row' })
  await enabled(addRow)
  await addRow.click()
  const row = page.getByRole('dialog', { name: 'New row' })
  await row.getByLabel('Action').fill('Re-validate LabVIEW 2020')
  await row.getByRole('button', { name: 'Save to Git' }).click()
  const withRow = await until(() => lastWrite(writes, 'on-demand/Open actions--open-items.json', (entry) => entry.data.rows?.length === 1), 'the row saved to Git')
  assert.equal(Object.values(withRow.data.rows[0].cells)[0], 'Re-validate LabVIEW 2020')
  await page.locator('.od-panel tbody tr', { hasText: 'Re-validate LabVIEW 2020' }).waitFor()
  await page.keyboard.press('Escape')
  await page.locator('aside.drawer').waitFor({ state: 'detached' })
  assert.equal(await page.getByRole('button', { name: '＋ Add page…' }).count(), 0, 'nothing of the menu on the tab')
  await shot(page, 'custom-tabs-table')

  // TVL-18: the dashboard tab — a bar chart of the master list by Status.
  await tabs.getByRole('tab', { name: 'Tool dashboard' }).click()
  const addBlock = page.getByRole('button', { name: '＋ Add block…' })
  await enabled(addBlock)
  await addBlock.click()
  dialog = page.getByRole('dialog', { name: 'Add a block' })
  await dialog.getByLabel('Title').fill('Tools by status')
  await dialog.getByRole('radio', { name: 'Bar chart' }).check()
  await dialog.getByLabel('Data source').selectOption('tools:master')
  await dialog.getByLabel('Categories by').selectOption({ label: 'Status (Dropdown)' })
  await dialog.getByRole('button', { name: 'Add block' }).click()
  await dialog.waitFor({ state: 'detached' })
  const chart = panelTitled(page, 'Tools by status')
  await chart.locator('.viz-root').waitFor()
  const block = await until(() => lastWrite(writes, 'dashboards/Tool dashboard--tool-dashboard.json'), 'the dashboard saved')
  assert.deepEqual(block.data.blocks.map((entry) => [entry.type, entry.source, entry.category, entry.period ?? 'none']), [['bar', 'tools:master', 'tv-status', 'none']], 'no period column')
  await page.mouse.move(0, 0)
  await shot(page, 'custom-tabs-dashboard')
  await chart.getByRole('button', { name: 'Table', exact: true }).click()
  await chart.locator('table').waitFor()
  assert.match(await text(chart.locator('table')), /Overdue 1/)
  assert.match(await text(chart.locator('table')), /Due soon 1/)

  // Never in the menu (nor in the On-Demand group).
  const menu = await text(page.locator('.sidebar nav'))
  for (const name of ['Open actions', 'Tool dashboard']) assert.equal(menu.includes(name), false, `${name} is not in the menu`)

  // TVL-16: Remove… asks first; the Tool Owner deletes Open actions with its data, keeps Tool dashboard hidden.
  await tabs.getByRole('tab', { name: 'Setup' }).click()
  await tabsPanel.locator('tbody tr', { hasText: 'Open actions' }).getByRole('button', { name: 'Remove…' }).click()
  dialog = page.getByRole('dialog', { name: 'Remove the tab Open actions' })
  assert.match(await text(dialog), /Its page — 1 row — is:/)
  assert.equal(await dialog.getByRole('radio', { name: 'Kept in Git, hidden' }).isChecked(), true, 'kept unless chosen')
  await dialog.getByRole('radio', { name: 'Deleted with its data' }).check()
  await dialog.getByRole('button', { name: 'Remove Open actions and delete its page' }).click()
  await dialog.waitFor({ state: 'detached' })
  await until(() => writes.find((entry) => entry.deleted && entry.path === 'on-demand/Open actions--open-items.json'), 'the page deleted')
  await until(() => lastWrite(writes, 'menu-layout.json', (entry) => !entry.data.pages['open-items']), 'its place removed')
  assert.deepEqual(lastWrite(writes, 'tool-validations.json').data.tabs.map((tab) => tab.pageId), ['tool-dashboard'])
  await tabs.getByRole('tab', { name: 'Open actions' }).waitFor({ state: 'detached' })
  await tabsPanel.locator('tbody tr', { hasText: 'Tool dashboard' }).getByRole('button', { name: 'Remove…' }).click()
  dialog = page.getByRole('dialog', { name: 'Remove the tab Tool dashboard' })
  await dialog.getByRole('button', { name: 'Remove Tool dashboard', exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
  await until(() => lastWrite(writes, 'tool-validations.json', (entry) => !entry.data.tabs), 'no tabs left')
  await tabs.getByRole('tab', { name: 'Tool dashboard' }).waitFor({ state: 'detached' })
  assert.deepEqual(await tabLabels(tabs), ['Expiry list', 'Master list', 'Tool List [TFS]', 'Setup'])
  assert.ok(files['dashboards/Tool dashboard--tool-dashboard.json'] && files['on-demand/Tool dashboard--tool-dashboard.json'], 'the kept page and its blocks stay in Git')
  assert.equal(JSON.parse(files['menu-layout.json']).pages['tool-dashboard'].hidden, true, 'hidden')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-TVL-13: a Team Member reads the owners’ tabs — the Table and the dashboard shown, every change disabled with the reason; Setup → Tabs read only', async () => {
  assert.ok(sharedViews, 'the first scenario shared the connection setup')
  const table = { schema: 1, kind: 'on-demand-page', id: 'open-actions', name: 'Open actions', description: '', keyPrefix: 'OA', insights: [], columns: [{ id: 'c-action', name: 'Action', type: 'text', options: [], required: false }], rows: [{ id: 'r-1', cells: { 'c-action': 'Re-validate LabVIEW 2020' } }] }
  const dashboardPage = { schema: 1, kind: 'on-demand-page', id: 'tool-dashboard', name: 'Tool dashboard', description: '', keyPrefix: 'TD', insights: [], columns: [], rows: [] }
  const blocks = { schema: 1, kind: 'dashboard', id: 'tool-dashboard', tabs: [], filters: [], blocks: [{ id: 'b1', title: 'Tools by status', type: 'bar', source: 'tools:master', category: 'tv-status', second: '', measure: 'count', value: '', filters: [], sort: 'value', period: '' }] }
  const layout = { schema: 1, kind: 'menu-layout', groups: {}, pages: { 'open-actions': { type: 'table', group: 'on-demand', order: 1, icon: '▦', owners: [], hidden: true }, 'tool-dashboard': { type: 'dashboard', group: 'on-demand', order: 2, icon: '▦', owners: [], hidden: true } } }
  const files = { 'azure-views.json': sharedViews, 'tool-validations.json': listWith({ tabs: [{ pageId: 'tool-dashboard', name: 'Tool dashboard', kind: 'dashboard' }, { pageId: 'open-actions', name: 'Open actions', kind: 'table' }] }), 'on-demand/open-actions.json': JSON.stringify(table), 'on-demand/tool-dashboard.json': JSON.stringify(dashboardPage), 'dashboards/tool-dashboard.json': JSON.stringify(blocks), 'menu-layout.json': JSON.stringify(layout) }
  const { page, context, errors } = await openPage(app, { init: setupOwnTabs })
  page.addLocatorHandler(page.getByRole('dialog', { name: /Could not fetch from Azure DevOps/ }), async (dialog) => { await dialog.getByRole('button', { name: /Close|Not now|Dismiss/ }).first().click() })
  const writes = await mock(context, files, 'Team Member')
  await page.reload()
  const tabs = await openToolValidations(page)
  await tabs.getByRole('tab', { name: 'Open actions' }).waitFor()
  assert.deepEqual(await tabLabels(tabs), ['Expiry list', 'Master list', 'Tool List [TFS]', 'Tool dashboard', 'Open actions', 'Setup'])
  const menu = await text(page.locator('.sidebar nav'))
  for (const name of ['Open actions', 'Tool dashboard']) assert.equal(menu.includes(name), false, `${name} is not in the menu`)
  // The dashboard tab: the chart of the master list, built by the owners; the builder's buttons disabled with the reason.
  await tabs.getByRole('tab', { name: 'Tool dashboard' }).click()
  await panelTitled(page, 'Tools by status').locator('.viz-root').waitFor()
  assert.equal(await page.getByRole('button', { name: '＋ Add block…' }).count(), 0, 'no ＋ Add block… as the main action')
  assert.match(await text(page.locator('.dashboard-page .write-blocked').first()), /Build On-Demand Dashboards/)
  // The Table tab: the row shown; ＋ Add row and Set up columns… disabled with the reason.
  await tabs.getByRole('tab', { name: 'Open actions' }).click()
  await page.locator('.od-panel tbody tr', { hasText: 'Re-validate LabVIEW 2020' }).waitFor()
  // PGR-03: a contributor by default — ＋ Add row open; setting the table up is the owners'.
  assert.equal(await page.getByRole('button', { name: '＋ Add row' }).isDisabled(), false, '＋ Add row')
  assert.ok(await page.getByRole('button', { name: 'Set up columns…' }).isDisabled(), 'Set up columns…')
  assert.match(await text(page.locator('.od-panel .write-blocked').first()), /Set up On-Demand pages/)
  // Setup → Tabs read only, with the list's reason (TVL-11).
  await tabs.getByRole('tab', { name: 'Setup' }).click()
  const tabsPanel = panelTitled(page, 'Tabs')
  await tabsPanel.locator('tbody tr', { hasText: 'Open actions' }).waitFor()
  const reason = 'Only a Tool Owner (“Manage pages and menu groups”) or a co-owner of the Tool Validations list can change it. A Tool Owner names the co-owners in Team settings.'
  assert.equal(await text(tabsPanel.locator('.write-blocked')), reason)
  assert.ok(await tabsPanel.getByRole('button', { name: '＋ Add tab…' }).isDisabled())
  assert.equal(await tabsPanel.getByRole('button', { name: '＋ Add tab…' }).getAttribute('title'), reason)
  for (const name of ['Move Open actions left', 'Rename…', 'Remove…']) assert.ok(await tabsPanel.locator('tbody tr', { hasText: 'Open actions' }).getByRole('button', { name }).isDisabled(), name)
  assert.equal(writes.length, 0, 'nothing written')
  assert.deepEqual(errors, [])
  await context.close()
})

// TVL-24…TVL-26: a hidden page made a tab again, the list's co-owners written to the tab pages, and a dashboard block
// without the expiry status.
const tablePage = (id, name, rows = []) => JSON.stringify({ schema: 1, kind: 'on-demand-page', id, name, description: '', keyPrefix: 'TP', insights: [], columns: [{ id: 'c-action', name: 'Action', type: 'text', options: [], required: false }], rows: rows.map((value, index) => ({ id: `r-${index + 1}`, cells: { 'c-action': value } })) })
const placed = (type, order, extra = {}) => ({ type, group: 'on-demand', order, icon: '▦', owners: [], ...extra })
const layoutWith = (pages) => JSON.stringify({ schema: 1, kind: 'menu-layout', groups: {}, pages })
const openOwners = async (files) => {
  const { page: browser, context, errors } = await openPage(app, { init: setupOwnTabs, width: 1440, height: 1000 })
  browser.addLocatorHandler(browser.getByRole('dialog', { name: /Could not fetch from Azure DevOps/ }), async (dialog) => { await dialog.getByRole('button', { name: /Close|Not now|Dismiss/ }).first().click() })
  const writes = await mock(context, files)
  await browser.reload()
  const tabs = await openToolValidations(browser)
  return { page: browser, context, errors, writes, tabs }
}

test('TC-TVL-21: the Tool Owner makes a hidden page a tab again with ＋ Add existing page as tab… — it leaves the list of hidden pages, gets the list’s co-owners, and loses them again when its tab is removed', async () => {
  assert.ok(sharedViews, 'the first scenario shared the connection setup')
  const files = {
    'azure-views.json': sharedViews, 'tool-validations.json': listWith({ owners: ['ana@example.com'] }),
    'on-demand/old-actions.json': tablePage('old-actions', 'Old actions', ['Check the LabVIEW licence']), 'on-demand/team-notes.json': tablePage('team-notes', 'Team notes'),
    'menu-layout.json': layoutWith({ 'old-actions': placed('table', 1, { owners: ['hand@example.com'], hidden: true }), 'team-notes': placed('table', 2) }),
  }
  const { page, context, errors, writes, tabs } = await openOwners(files)
  assert.deepEqual(await tabLabels(tabs), ['Expiry list', 'Master list', 'Tool List [TFS]', 'Setup'])
  await tabs.getByRole('tab', { name: 'Setup' }).click()
  const tabsPanel = panelTitled(page, 'Tabs')
  const existing = tabsPanel.getByRole('button', { name: '＋ Add existing page as tab…' })
  await enabled(existing)
  await existing.click()
  const dialog = page.getByRole('dialog', { name: 'Add an existing page as a tab' })
  assert.deepEqual((await dialog.getByLabel('Page', { exact: true }).locator('option').allInnerTexts()).map((label) => label.trim()), ['Old actions (Table, 1 row)'], 'only the hidden page; the page in the menu is not offered')
  assert.equal(await dialog.getByLabel('Page name', { exact: true }).inputValue(), 'Old actions', 'named after its page')
  await shot(page, 'tvl-add-existing-tab')
  await dialog.getByRole('button', { name: 'Add tab' }).click()
  await dialog.waitFor({ state: 'detached' })
  const saved = await until(() => lastWrite(writes, 'tool-validations.json', (entry) => entry.data.tabs?.length === 1), 'the tab in tool-validations.json')
  assert.deepEqual(saved.data.tabs, [{ pageId: 'old-actions', name: 'Old actions', kind: 'table' }])
  assert.match(saved.message, /^Tool Validations: add the existing page Old actions as the tab Old actions \(Table, page old-actions\)/)
  // TVL-25: the list's co-owner written to the page, the one added by hand kept; the page stays hidden.
  const layout = await until(() => lastWrite(writes, 'menu-layout.json', (entry) => entry.data.pages['old-actions'].ownersFromList), 'the co-owners written to the page')
  assert.deepEqual(layout.data.pages['old-actions'], placed('table', 1, { owners: ['hand@example.com', 'ana@example.com'], hidden: true, ownersFromList: ['ana@example.com'] }))
  assert.match(layout.message, /^Pages & menu: the co-owners of the Tool Validations list written to the page of Old actions/)
  await tabs.getByRole('tab', { name: 'Old actions' }).waitFor()
  assert.deepEqual(await tabLabels(tabs), ['Expiry list', 'Master list', 'Tool List [TFS]', 'Old actions', 'Setup'], 'after the source tabs, before Setup')
  assert.equal(await selectedTab(tabs), 'Setup', 'Setup stays open')
  await tabsPanel.locator('tbody tr', { hasText: '1 from the list · 1 added by hand' }).waitFor()
  // It is a tab now: no other hidden page is left to add.
  await existing.and(page.locator(':disabled')).waitFor()
  assert.match(await existing.getAttribute('title'), /^No hidden On-Demand page that is not a tab yet/)
  await shot(page, 'tvl-tabs-co-owners')
  await tabs.getByRole('tab', { name: 'Old actions' }).click()
  await page.locator('.od-panel tbody tr', { hasText: 'Check the LabVIEW licence' }).waitFor()
  const menu = await text(page.locator('.sidebar nav'))
  assert.equal(menu.includes('Old actions'), false, 'still not in the menu')
  // Removed again, page kept: the co-owner the list wrote is taken off, the one added by hand stays; it can be added again.
  await tabs.getByRole('tab', { name: 'Setup' }).click()
  await tabsPanel.locator('tbody tr', { hasText: 'Old actions' }).getByRole('button', { name: 'Remove…' }).click()
  const remove = page.getByRole('dialog', { name: 'Remove the tab Old actions' })
  await remove.getByRole('button', { name: 'Remove Old actions', exact: true }).click()
  await remove.waitFor({ state: 'detached' })
  const off = await until(() => lastWrite(writes, 'menu-layout.json', (entry) => !entry.data.pages['old-actions'].ownersFromList), 'the list’s co-owners taken off the page')
  assert.deepEqual(off.data.pages['old-actions'], placed('table', 1, { owners: ['hand@example.com'], hidden: true }))
  await enabled(existing)
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-TVL-22: the list’s co-owners are written as co-owners of the tab pages and taken off when they leave the list — the co-owners added by hand stay', async () => {
  assert.ok(sharedViews, 'the first scenario shared the connection setup')
  const files = {
    'azure-views.json': sharedViews, 'tool-validations.json': listWith({ owners: ['ana@example.com', 'ben@example.com'], tabs: [{ pageId: 'checklist', name: 'Checklist', kind: 'table' }] }),
    'on-demand/checklist.json': tablePage('checklist', 'Checklist'),
    'menu-layout.json': layoutWith({ checklist: placed('table', 1, { owners: ['hand@example.com'], hidden: true }) }),
  }
  const { page, context, errors, writes, tabs } = await openOwners(files)
  await tabs.getByRole('tab', { name: 'Setup' }).click()
  const tabsPanel = panelTitled(page, 'Tabs')
  // A page not in line with the list (e.g. written by an older version): said so, and written on request.
  const behind = tabsPanel.locator('.notice', { hasText: 'The co-owners of the list are not yet written to the page of Checklist' })
  await behind.waitFor()
  await tabsPanel.locator('tbody tr', { hasText: '0 from the list · 1 added by hand' }).waitFor()
  const write = behind.getByRole('button', { name: 'Write the co-owners to the tab pages' })
  await enabled(write)
  await write.click()
  let layout = await until(() => lastWrite(writes, 'menu-layout.json'), 'the co-owners written')
  assert.deepEqual(layout.data.pages.checklist, placed('table', 1, { owners: ['hand@example.com', 'ana@example.com', 'ben@example.com'], hidden: true, ownersFromList: ['ana@example.com', 'ben@example.com'] }))
  await behind.waitFor({ state: 'detached' })
  await tabsPanel.locator('tbody tr', { hasText: '2 from the list · 1 added by hand' }).waitFor()
  // Team settings: Ben leaves the list — and the page; Hand (added by hand) stays.
  await panelTitled(page, 'Team settings').getByRole('button', { name: 'Edit…' }).click()
  const team = page.getByRole('dialog', { name: 'Team settings' })
  assert.match(await text(team), /also written as co-owners of the pages of the 1 tab/)
  await team.locator('.multi-button').click()
  // Unticked, Ben is no longer a co-owner (and no longer listed: he is not in Azure DevOps).
  await team.getByRole('checkbox', { name: /ben@example\.com/ }).click()
  await team.getByRole('checkbox', { name: /ben@example\.com/ }).waitFor({ state: 'detached' })
  await team.locator('.multi-button').click()
  await team.getByRole('button', { name: 'Save to Git' }).click()
  await team.waitFor({ state: 'detached' })
  const list = await until(() => lastWrite(writes, 'tool-validations.json', (entry) => entry.data.owners.length === 1), 'the co-owners saved')
  assert.deepEqual(list.data.owners, ['ana@example.com'])
  layout = await until(() => lastWrite(writes, 'menu-layout.json', (entry) => entry.data.pages.checklist.ownersFromList?.length === 1), 'Ben taken off the page')
  assert.deepEqual(layout.data.pages.checklist, placed('table', 1, { owners: ['hand@example.com', 'ana@example.com'], hidden: true, ownersFromList: ['ana@example.com'] }))
  await tabsPanel.locator('tbody tr', { hasText: '1 from the list · 1 added by hand' }).waitFor()
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-TVL-23: a dashboard block on the Tool Validations master list without the expiry status — Show expiry status off, Status and Days left neither offered nor shown', async () => {
  assert.ok(sharedViews, 'the first scenario shared the connection setup')
  const blocks = { schema: 1, kind: 'dashboard', id: 'tool-dashboard', tabs: [], filters: [], blocks: [{ id: 'b1', title: 'Tools by status', type: 'bar', source: 'tools:master', category: 'tv-status', second: '', measure: 'count', value: '', filters: [], sort: 'value', period: '' }] }
  const files = {
    'azure-views.json': sharedViews, 'tool-validations.json': listWith({ tabs: [{ pageId: 'tool-dashboard', name: 'Tool dashboard', kind: 'dashboard' }] }),
    'on-demand/tool-dashboard.json': JSON.stringify({ schema: 1, kind: 'on-demand-page', id: 'tool-dashboard', name: 'Tool dashboard', description: '', keyPrefix: 'TD', insights: [], columns: [], rows: [] }),
    'dashboards/tool-dashboard.json': JSON.stringify(blocks), 'menu-layout.json': layoutWith({ 'tool-dashboard': placed('dashboard', 1, { hidden: true }) }),
  }
  const { page, context, errors, writes, tabs } = await openOwners(files)
  await tabs.getByRole('tab', { name: 'Tool dashboard' }).click()
  const chart = panelTitled(page, 'Tools by status')
  await chart.locator('.viz-root').waitFor()
  const more = page.getByRole('button', { name: 'More actions: Tools by status', exact: true })
  await enabled(more)
  await more.click()
  await page.getByRole('menuitem', { name: 'Edit…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit the block' })
  const toggle = dialog.getByRole('checkbox', { name: 'Show expiry status' })
  assert.equal(await toggle.isChecked(), true, 'shown unless switched off')
  assert.match(await text(dialog.locator('.dsh-status-toggle')), /team default window of 60 days/)
  const offered = async () => (await dialog.getByLabel('Categories by').locator('option').evaluateAll((options) => options.map((option) => option.value)))
  assert.ok((await offered()).includes('tv-status'))
  await toggle.uncheck()
  await dialog.locator('.dsh-status-toggle', { hasText: 'Status and Days left are left out of this block.' }).waitFor()
  assert.equal((await offered()).some((id) => id === 'tv-status' || id === 'tv-days'), false, 'Status and Days left (the expiry status) not offered; the master list’s own columns, e.g. the Status column In source / Not in source, still are')
  assert.notEqual(await dialog.getByLabel('Categories by').inputValue(), 'tv-status', 'the category on Status replaced')
  await dialog.getByLabel('Categories by').selectOption({ label: 'In source now (Dropdown)' })
  await shot(page, 'tvl-hide-expiry-status')
  await dialog.getByRole('button', { name: 'Save to Git' }).click()
  await dialog.waitFor({ state: 'detached' })
  const saved = await until(() => lastWrite(writes, 'dashboards/tool-dashboard.json', (entry) => entry.data.blocks[0].hideStatus), 'the block saved without the status')
  assert.deepEqual([saved.data.blocks[0].hideStatus, saved.data.blocks[0].category], [true, 'tv-state'])
  await chart.getByRole('button', { name: 'Table', exact: true }).click()
  await chart.locator('table').waitFor()
  const shown = await text(chart.locator('table'))
  assert.match(shown, /In source/)
  assert.equal(/Overdue|Due soon|Days left/.test(shown), false, 'no status in the block')
  assert.deepEqual(errors, [])
  await context.close()
})

// TVL-27, TVL-28: the due date highlights — the default bands until saved, set on Setup by the Tool Owner, saved to Git,
// shown on the Master list and the Expiry list (row tint, pill, legend), read only for a Team Member (TC-TVL-25, UAT).
const rowOf = (panel, name) => panel.locator('tbody tr', { hasText: name })
const tintOf = async (row) => /\btvl-hl-(\w+)/.exec((await row.getAttribute('class')) ?? '')?.[1] ?? ''
// TVL-64: the legend is in the panel's ⓘ (shown on hover, in a pop-up of its own), not above the table.
const legendOf = async (panel) => {
  const page = panel.page()
  assert.equal(await panel.locator('.tvl-legend').count(), 0, 'no legend line above the table')
  await page.mouse.move(0, 0)
  await panel.locator('h2 .info-button').first().hover()
  const tip = page.getByRole('tooltip')
  await tip.waitFor()
  const items = (await tip.locator('.tvl-legend .tvl-legend-item').allInnerTexts()).map((item) => item.trim())
  await page.keyboard.press('Escape')
  await tip.waitFor({ state: 'detached' })
  return items
}
const pillOf = async (row) => { const pill = row.locator('.tvl-band'); return await pill.count() ? text(pill) : '' }

test('TC-TVL-25: the Tool Owner sets the due date highlights on Setup — saved to Git; the Master list and the Expiry list tint the rows with a pill and a legend; a Team Member sees them read only', async () => {
  assert.ok(sharedViews, 'the first scenario shared the connection setup')
  const files = { 'azure-views.json': sharedViews, 'tool-validations.json': listWith() }
  const { page, context, errors } = await openPage(app, { init: setupOwnTabs, width: 1440, height: 1000 })
  page.addLocatorHandler(page.getByRole('dialog', { name: /Could not fetch from Azure DevOps/ }), async (dialog) => { await dialog.getByRole('button', { name: /Close|Not now|Dismiss/ }).first().click() })
  const writes = await mock(context, files)
  await page.reload()
  const tabs = await openToolValidations(page)

  // No `highlights` in the file: the default bands — overdue or due today red, within 30 days amber, within 90 days yellow.
  await tabs.getByRole('tab', { name: 'Master list' }).click()
  const master = panelTitled(page, 'Master list')
  await rowOf(master, 'LabVIEW').waitFor()
  assert.deepEqual([await tintOf(rowOf(master, 'LabVIEW')), await pillOf(rowOf(master, 'LabVIEW'))], ['red', 'Overdue / today'], 'overdue: the first band')
  assert.deepEqual([await tintOf(rowOf(master, 'Minitab')), await pillOf(rowOf(master, 'Minitab'))], ['amber', '≤ 30 days'], 'due in 20 days')
  assert.deepEqual([await tintOf(rowOf(master, 'JMP')), await pillOf(rowOf(master, 'JMP'))], ['', ''], 'due in 400 days: later than every band')
  assert.deepEqual([await tintOf(rowOf(master, 'Python')), await pillOf(rowOf(master, 'Python'))], ['', ''], 'no due date: never highlighted')
  assert.deepEqual(await legendOf(master), ['Overdue or due today', 'Due within 30 days', 'Due within 90 days'])

  // Setup → Due date highlights: the bands with their tools now, "not saved in Git yet".
  await tabs.getByRole('tab', { name: 'Setup' }).click()
  const panel = panelTitled(page, 'Due date highlights')
  await panel.locator('tbody tr').first().waitFor()
  assert.deepEqual(await rowsOf(panel), ['Overdue or due today Red 1', 'Due within 30 days Amber 1', 'Due within 90 days Yellow 0'])
  assert.match(await text(panel), /The default bands — not saved in Git yet/)
  assert.equal(await panel.locator('.write-blocked').count(), 0, 'nothing blocked for the Tool Owner')
  assert.ok((await panelTitled(page, 'Team settings').boundingBox()).y < (await panel.boundingBox()).y, 'under Team settings')

  // Edit…: the 30-day band blue, the 90-day band removed, ＋ Add band — the same days twice refused, then 450 days green.
  await panel.getByRole('button', { name: 'Edit…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Due date highlights' })
  await dialog.getByLabel('Colour of band 2').selectOption('blue')
  await dialog.getByRole('button', { name: 'Remove band 3' }).click()
  await dialog.getByRole('button', { name: '＋ Add band' }).click()
  const days = dialog.getByLabel('Days of band 3')
  assert.equal(await days.inputValue(), '60', 'a new band 30 days after the last')
  await days.fill('30')
  await dialog.getByRole('status').getByText('Two bands have 30 days').waitFor()
  await dialog.getByRole('button', { name: 'Save to Git' }).click()
  await dialog.locator('.notice', { hasText: 'Two bands have 30 days: each band needs its own number of days.' }).waitFor()
  assert.equal(writes.length, 0, 'nothing saved with the error')
  await days.fill('450')
  await dialog.getByLabel('Colour of band 3').selectOption('green')
  await dialog.getByRole('status').getByText(/^Now: Overdue or due today — 1 tool · Due within 30 days — 1 tool · Due within 450 days — 1 tool\.$/).waitFor()
  await dialog.getByRole('button', { name: 'Save to Git' }).click()
  await dialog.waitFor({ state: 'detached' })
  const saved = await until(() => savedList(writes, (entry) => entry.data.highlights), 'the bands saved to Git')
  assert.deepEqual(saved.data.highlights, [{ days: 0, colour: 'red' }, { days: 30, colour: 'blue' }, { days: 450, colour: 'green' }])
  assert.match(saved.message, /^Tool Validations: due date highlights — 0 days red, 30 days blue, 450 days green \[saved /)
  await panel.getByText('The team\'s bands, saved in tool-validations.json.').waitFor()
  assert.deepEqual(await rowsOf(panel), ['Overdue or due today Red 1', 'Due within 30 days Blue 1', 'Due within 450 days Green 1'])

  // The Master list and the Expiry list show the new bands.
  await tabs.getByRole('tab', { name: 'Master list' }).click()
  await rowOf(master, 'JMP').locator('.tvl-band').waitFor()
  assert.deepEqual([await tintOf(rowOf(master, 'LabVIEW')), await tintOf(rowOf(master, 'Minitab')), await tintOf(rowOf(master, 'JMP')), await tintOf(rowOf(master, 'Python'))], ['red', 'blue', 'green', ''])
  assert.deepEqual([await pillOf(rowOf(master, 'Minitab')), await pillOf(rowOf(master, 'JMP'))], ['≤ 30 days', '≤ 450 days'])
  assert.deepEqual(await legendOf(master), ['Overdue or due today', 'Due within 30 days', 'Due within 450 days'])
  await tabs.getByRole('tab', { name: 'Expiry list' }).click()
  const expiry = panelTitled(page, 'Validation expiry')
  // TVL-65: the list opens on Overdue; All shows the tools due later too.
  await expiry.getByRole('group', { name: 'Status' }).getByRole('button', { name: 'All', exact: true }).click()
  await rowOf(expiry, 'Minitab').waitFor()
  assert.deepEqual([await tintOf(rowOf(expiry, 'LabVIEW')), await pillOf(rowOf(expiry, 'LabVIEW')), await tintOf(rowOf(expiry, 'Minitab')), await pillOf(rowOf(expiry, 'Minitab')), await tintOf(rowOf(expiry, 'Python'))], ['red', 'Overdue / today', 'blue', '≤ 30 days', ''])
  assert.deepEqual(await legendOf(expiry), ['Overdue or due today', 'Due within 30 days', 'Due within 450 days'])

  // A Team Member sees the same bands; Edit… disabled with the reason; nothing written.
  const reader = await openPage(app, { init: setupOwnTabs })
  reader.page.addLocatorHandler(reader.page.getByRole('dialog', { name: /Could not fetch from Azure DevOps/ }), async (box) => { await box.getByRole('button', { name: /Close|Not now|Dismiss/ }).first().click() })
  const readerWrites = await mock(reader.context, files, 'Team Member')
  await reader.page.reload()
  const readerTabs = await openToolValidations(reader.page)
  await readerTabs.getByRole('tab', { name: 'Master list' }).click()
  const readerMaster = panelTitled(reader.page, 'Master list')
  await rowOf(readerMaster, 'JMP').locator('.tvl-band').waitFor()
  assert.deepEqual([await tintOf(rowOf(readerMaster, 'LabVIEW')), await tintOf(rowOf(readerMaster, 'Minitab')), await tintOf(rowOf(readerMaster, 'JMP'))], ['red', 'blue', 'green'])
  await readerTabs.getByRole('tab', { name: 'Setup' }).click()
  const readerPanel = panelTitled(reader.page, 'Due date highlights')
  await readerPanel.locator('tbody tr').first().waitFor()
  const reason = 'Only a Tool Owner (“Manage pages and menu groups”) or a co-owner of the Tool Validations list can change it. A Tool Owner names the co-owners in Team settings.'
  assert.ok(await readerPanel.getByRole('button', { name: 'Edit…' }).isDisabled())
  assert.equal(await readerPanel.getByRole('button', { name: 'Edit…' }).getAttribute('title'), reason)
  assert.equal(await text(readerPanel.locator('.write-blocked')), reason)
  assert.equal(readerWrites.length, 0, 'nothing written by the Team Member')
  assert.deepEqual(reader.errors, [])
  await reader.context.close()

  // Every band removed: saved as an empty list — no row tinted, no legend.
  await tabs.getByRole('tab', { name: 'Setup' }).click()
  await panel.getByRole('button', { name: 'Edit…' }).click()
  for (let left = 3; left > 0; left--) await dialog.getByRole('button', { name: `Remove band ${left}` }).click()
  await dialog.getByText('No bands: nothing is highlighted.').waitFor()
  await dialog.getByRole('button', { name: 'Save to Git' }).click()
  await dialog.waitFor({ state: 'detached' })
  const cleared = await until(() => savedList(writes, (entry) => Array.isArray(entry.data.highlights) && entry.data.highlights.length === 0), 'no bands saved')
  assert.match(cleared.message, /^Tool Validations: due date highlights — none/)
  await panel.getByText('No highlighting: every band was removed.').waitFor()
  await tabs.getByRole('tab', { name: 'Master list' }).click()
  await rowOf(master, 'LabVIEW').waitFor()
  assert.deepEqual([await master.locator('tbody tr.tvl-hl').count(), await master.locator('.tvl-band').count(), await master.locator('.tvl-legend').count()], [0, 0, 0])
  assert.deepEqual(errors, [])
  await context.close()
})

// TVL-32: a table page of signed validation documents (no tool name or version column the master list reads).
const signedDocs = () => JSON.stringify({ schema: 1, kind: 'on-demand-page', id: 'signed-docs', name: 'Signed documents register', description: '', keyPrefix: 'SD', insights: [],
  columns: [{ id: 'c-doc', name: 'Document', type: 'text', options: [], required: true }, { id: 'c-tool', name: 'Tool', type: 'text', options: [], required: false }, { id: 'c-by', name: 'Signed by', type: 'text', options: [], required: false }, { id: 'c-on', name: 'Signed on', type: 'date', options: [], required: false }],
  rows: [{ id: 'r-1', cells: { 'c-doc': 'Minitab 21 Validation Plan', 'c-tool': 'Minitab 21', 'c-by': 'Ana Costa', 'c-on': '2026-10-14' } }, { id: 'r-2', cells: { 'c-doc': 'Polyspace R2024a Validation Report', 'c-tool': 'Polyspace R2024a', 'c-by': 'Bo Li', 'c-on': '2026-10-21' } }] })

test('TC-TVL-31: the Tool Owner adds a Validation Documents source — its tab lists its rows with every column, the master list unchanged — and a Tool List source whose tools are appended; changed to Validation Documents, its tools stay', async () => {
  assert.ok(sharedViews, 'the first scenario shared the connection setup')
  const files = { 'azure-views.json': sharedViews, 'tool-validations.json': listWith(), 'on-demand/tool-register.json': toolRegister(), 'on-demand/signed-docs.json': signedDocs() }
  const { page, context, errors } = await openPage(app, { init: setupOwnTabs, width: 1440, height: 1000, scale: shots ? 2 : undefined })
  page.addLocatorHandler(page.getByRole('dialog', { name: /Could not fetch from Azure DevOps/ }), async (dialog) => { await dialog.getByRole('button', { name: /Close|Not now|Dismiss/ }).first().click() })
  const writes = await mock(context, files)
  await page.reload()
  const tabs = await openToolValidations(page)
  await tabs.getByRole('tab', { name: 'Setup' }).click()
  const sources = panelTitled(page, 'Sources')
  await sources.locator('tbody tr').first().waitFor()
  assert.match(await text(sources.locator('tbody tr', { hasText: 'Tool Validations' }).first()), /Tool List/, 'the Tool Validations query is a Tool List')

  // ＋ Add source…: the Category is asked, nothing chosen; Validation Documents needs no field mapping.
  await sources.getByRole('button', { name: '＋ Add source…' }).click()
  const addSource = page.getByRole('dialog', { name: 'Add a source' })
  const category = addSource.locator('fieldset', { has: page.locator('legend', { hasText: /^Category$/ }) })
  assert.deepEqual(await category.getByRole('radio').evaluateAll((radios) => radios.map((radio) => [radio.parentElement.textContent.trim(), radio.checked, radio.required])), [['Tool List', false, true], ['Validation Documents', false, true]], 'required, nothing pre-selected')
  await addSource.locator('label', { hasText: /^Kind/ }).locator('select').selectOption('ondemand')
  await addSource.getByRole('radio', { name: 'An existing table page' }).check() // TVL-38: a new page is the default
  await addSource.locator('label', { hasText: /^Table page/ }).locator('select').selectOption('signed-docs')
  await addSource.getByRole('button', { name: 'Add source' }).click()
  assert.equal(await addSource.isVisible(), true, 'not added without a category')
  assert.equal(writes.length, 0)
  await category.getByRole('radio', { name: 'Validation Documents' }).check()
  await addSource.getByText('No field mapping is needed: its tab lists every column of its rows.').waitFor()
  await shot(page, 'add-source-category')
  await addSource.getByRole('button', { name: 'Add source' }).click()
  await addSource.waitFor({ state: 'detached' })
  const added = await until(() => savedList(writes, (entry) => entry.data.sources.some((source) => source.id === 'signed-documents-register')), 'the Validation Documents source saved')
  const docsSource = added.data.sources.find((source) => source.id === 'signed-documents-register')
  assert.deepEqual([docsSource.category, docsSource.kind, docsSource.ref], ['documents', 'ondemand', 'signed-docs'])
  assert.deepEqual(added.data.tools.map((entry) => entry.name), ['JMP', 'LabVIEW', 'Minitab', 'Python'], 'the master list unchanged')
  const docsRow = sources.locator('tbody tr', { hasText: 'Signed documents register' })
  await docsRow.waitFor()
  assert.match(await text(docsRow), /Validation Documents .*Not needed — every column is listed on its tab/)
  assert.equal(await docsRow.getByRole('button', { name: 'Merge into master list…' }).count(), 0, 'never merged into the master list')

  // Its tab: every column of its rows, in the page's order; nothing merged; the master list as it was.
  await openSource(page, tabs, 'Signed documents register')
  const own = panelTitled(page, 'Signed documents register')
  await own.locator('tbody tr').first().waitFor()
  assert.deepEqual((await own.locator('thead th').allTextContents()).map((label) => label.replace(/[▴▾]/g, '').trim()).filter(Boolean), ['Document', 'Tool', 'Signed by', 'Signed on'])
  assert.deepEqual(await rowsOf(own), ['Minitab 21 Validation Plan Minitab 21 Ana Costa 2026-10-14', 'Polyspace R2024a Validation Report Polyspace R2024a Bo Li 2026-10-21'])
  assert.match(await text(own.locator('.record-count')), /^2 rows · not in the master list$/)
  await shot(page, 'validation-documents-tab')
  await openSource(page, tabs, 'Signed documents register', 'Source')
  assert.equal(await panelTitled(page, 'Source').getByRole('button', { name: 'Merge into master list…' }).count(), 0)
  assert.deepEqual(await panelTitled(page, 'Source').locator('.button-row button').allInnerTexts(), ['Edit mapping…', 'Remove…'])
  await tabs.getByRole('tab', { name: 'Master list' }).click()
  const master = panelTitled(page, 'Master list')
  await master.locator('tbody tr').first().waitFor()
  assert.equal((await rowsOf(master)).length, 4, 'no tool of the documents added')
  assert.equal(await master.locator('tbody tr', { hasText: 'Polyspace' }).count(), 0)

  // A Tool List source: merged, its tools appended.
  await tabs.getByRole('tab', { name: 'Setup' }).click()
  await sources.getByRole('button', { name: '＋ Add source…' }).click()
  await addSource.locator('label', { hasText: /^Kind/ }).locator('select').selectOption('ondemand')
  await addSource.getByRole('radio', { name: 'An existing table page' }).check() // TVL-38: a new page is the default
  await addSource.locator('label', { hasText: /^Table page/ }).locator('select').selectOption('tool-register')
  await category.getByRole('radio', { name: 'Tool List' }).check()
  await addSource.getByRole('button', { name: 'Add source' }).click()
  await addSource.waitFor({ state: 'detached' })
  const listRow = sources.locator('tbody tr', { hasText: 'Tool register' })
  await listRow.getByRole('button', { name: 'Merge into master list…' }).click()
  const merge = page.getByRole('dialog', { name: 'Merge Tool register into the master list' })
  await merge.getByRole('button', { name: 'Merge into master list' }).click()
  await merge.waitFor({ state: 'detached' })
  const merged = await until(() => savedList(writes, (entry) => entry.data.tools.some((tool) => tool.name === 'Polyspace')), 'the Tool List merged')
  assert.deepEqual(merged.data.tools.find((entry) => entry.name === 'Polyspace').sources, { 'tool-register': { inSource: true } }, 'appended from the Tool List')
  assert.equal(merged.data.sources.find((source) => source.id === 'tool-register').category, 'tools')

  // Changed to Validation Documents (Edit mapping…): it stops feeding the master list; TVL-39: Polyspace, only in it, is
  // removed; LabVIEW, also in the Tool Validations query, stays.
  await listRow.getByRole('button', { name: 'Edit mapping…' }).click()
  const edit = page.getByRole('dialog', { name: 'Field mapping of Tool register' })
  await edit.getByRole('radio', { name: 'Validation Documents' }).check()
  await edit.getByText(/2 tools of the master list came from Tool register: they are removed from the list, with dates and notes, unless another source holds them \(TVL-39\)\.$/).waitFor()
  await edit.getByRole('button', { name: 'Save to Git' }).click()
  await edit.waitFor({ state: 'detached' })
  const changed = await until(() => savedList(writes, (entry) => entry.data.sources.find((source) => source.id === 'tool-register')?.category === 'documents'), 'the category changed')
  assert.match(changed.message, /^Tool Validations: Tool register is Validation Documents — 2 no longer in the source, 1 removed from the master list/)
  assert.equal(changed.data.tools.some((entry) => entry.name === 'Polyspace'), false, 'in no source any more: removed')
  assert.deepEqual(changed.data.tools.find((entry) => entry.name === 'LabVIEW').sources, { stream: { inSource: true }, 'tool-register': { inSource: false } })
  await tabs.getByRole('tab', { name: 'Master list' }).click()
  await master.locator('tbody tr', { hasText: 'LabVIEW' }).waitFor()
  assert.equal(await master.locator('tbody tr', { hasText: 'Polyspace' }).count(), 0, 'not listed')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-TVL-34: a table page that is an owners’ tab and is then added as a manual-list source is shown once — the source tab, with the page as its Working Page view to enter rows; removed as a source, it is a tab again', async () => {
  assert.ok(sharedViews, 'the first scenario shared the connection setup')
  const layout = layoutWith({ 'tool-register': { type: 'table', group: 'on-demand', order: 1, icon: '▦', owners: [], hidden: true } })
  const files = { 'azure-views.json': sharedViews, 'tool-validations.json': listWith({ tabs: [{ pageId: 'tool-register', name: 'Tool register', kind: 'table' }] }), 'on-demand/tool-register.json': toolRegister(), 'menu-layout.json': layout }
  const { page, context, errors } = await openPage(app, { init: setupOwnTabs, width: 1440, height: 1000 })
  page.addLocatorHandler(page.getByRole('dialog', { name: /Could not fetch from Azure DevOps/ }), async (dialog) => { await dialog.getByRole('button', { name: /Close|Not now|Dismiss/ }).first().click() })
  const writes = await mock(context, files)
  await page.reload()
  const tabs = await openToolValidations(page)
  await tabs.getByRole('tab', { name: 'Tool register' }).waitFor()
  assert.deepEqual(await tabLabels(tabs), ['Expiry list', 'Master list', 'Tool List [TFS]', 'Tool register', 'Setup'], 'the owners’ tab')

  // Setup → Sources → ＋ Add source…: the same page as a manual list (Tool List).
  await tabs.getByRole('tab', { name: 'Setup' }).click()
  const sources = panelTitled(page, 'Sources')
  await sources.locator('tbody tr').first().waitFor()
  const add = sources.getByRole('button', { name: '＋ Add source…' })
  await enabled(add)
  await add.click()
  const addSource = page.getByRole('dialog', { name: 'Add a source' })
  await addSource.locator('label', { hasText: /^Kind/ }).locator('select').selectOption('ondemand')
  await addSource.getByRole('radio', { name: 'An existing table page' }).check() // TVL-38: a new page is the default
  await addSource.locator('label', { hasText: /^Table page/ }).locator('select').selectOption('tool-register')
  await addSource.locator('label', { hasText: /^Name/ }).locator('input').fill('Other tools')
  await addSource.locator('fieldset', { has: page.locator('legend', { hasText: /^Category$/ }) }).getByRole('radio', { name: 'Tool List' }).check()
  await addSource.getByRole('button', { name: 'Add source' }).click()
  await addSource.waitFor({ state: 'detached' })
  await until(() => savedList(writes, (entry) => entry.data.sources.some((source) => source.ref === 'tool-register')), 'the source saved')

  // TVL-37, TVL-87: the page once — on the source's tab, in the place of the source tabs, as its Working Page view (opens
  // first); the owners' tab of the page (Tool register) is gone.
  await tabs.getByRole('tab', { name: 'Tool register', exact: true }).waitFor({ state: 'detached' })
  assert.deepEqual(await tabLabels(tabs), ['Expiry list', 'Master list', 'Tool List [TFS]', 'Other tools', 'Setup'], 'the page once')
  await tabs.getByRole('tab', { name: 'Other tools', exact: true }).click()
  assert.equal(await selectedView(viewSwitch(page)), workingView, 'Working Page opens first')
  await openSource(page, tabs, 'Other tools')
  // Preview before merge: the source's rows as mapped, no page to enter rows.
  const sourcePanel = panelTitled(page, 'Other tools')
  await sourcePanel.locator('tbody tr').first().waitFor()
  assert.equal(await page.locator('.od-panel').count(), 0, 'the page is on Working Page')
  await workingPage(page, tabs, 'Other tools')
  const table = page.locator('.od-panel')
  await table.locator('tbody tr', { hasText: 'Polyspace' }).waitFor()
  await enabled(table.getByRole('button', { name: '＋ Add row' }))
  await shot(page, 'tool-source-working-page')

  // Removed as a source, the page is an owners' tab again.
  await tabs.getByRole('tab', { name: 'Setup' }).click()
  await sources.locator('tbody tr', { hasText: 'Other tools' }).getByRole('button', { name: 'Remove' }).click()
  const remove = page.getByRole('dialog').filter({ hasText: 'Other tools' })
  await remove.locator('.modal-actions button').last().click()
  await remove.waitFor({ state: 'detached' })
  await tabs.getByRole('tab', { name: 'Tool register' }).waitFor()
  assert.deepEqual(await tabLabels(tabs), ['Expiry list', 'Master list', 'Tool List [TFS]', 'Tool register', 'Setup'])
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-TVL-35: the Tool Owner adds a manual list as a new table page from ＋ Add source… — the page is created hidden with the Tool List columns, mapped, and is the Working Page view of the source tab (Working Page · Preview before merge · Source Mapping, TC-TVL-90, TC-TVL-91); a row entered there is read by the source', async () => {
  assert.ok(sharedViews, 'the first scenario shared the connection setup')
  const files = { 'azure-views.json': sharedViews, 'tool-validations.json': listWith() }
  const { page, context, errors } = await openPage(app, { init: setupOwnTabs, width: 1440, height: 1000, scale: shots ? 2 : undefined })
  page.addLocatorHandler(page.getByRole('dialog', { name: /Could not fetch from Azure DevOps/ }), async (dialog) => { await dialog.getByRole('button', { name: /Close|Not now|Dismiss/ }).first().click() })
  const writes = await mock(context, files)
  await page.reload()
  const tabs = await openToolValidations(page)
  await tabs.getByRole('tab', { name: 'Setup' }).click()
  const sources = panelTitled(page, 'Sources')
  await sources.locator('tbody tr').first().waitFor()
  const add = sources.getByRole('button', { name: '＋ Add source…' })
  await enabled(add)
  await add.click()
  const addSource = page.getByRole('dialog', { name: 'Add a source' })
  await addSource.locator('label', { hasText: /^Kind/ }).locator('select').selectOption('ondemand')
  // TVL-38: New table page is chosen first; no page to pick, the name names the source, its tab and its page.
  assert.equal(await addSource.getByRole('radio', { name: 'New table page' }).isChecked(), true, 'a new page first')
  assert.equal(await addSource.locator('label', { hasText: /^Table page/ }).locator('select').count(), 0, 'no page to pick')
  await addSource.getByLabel('Page name', { exact: true }).fill('Other sources')
  await addSource.locator('fieldset', { has: page.locator('legend', { hasText: /^Category$/ }) }).getByRole('radio', { name: 'Tool List' }).check()
  await addSource.getByText('The page starts with the columns Tool, Version, Validation date and Validity (months)').waitFor()
  await shot(page, 'add-source-new-page')
  await addSource.getByRole('button', { name: 'Add source' }).click()
  await addSource.waitFor({ state: 'detached' })
  const saved = await until(() => savedList(writes, (entry) => entry.data.sources.some((source) => source.name === 'Other sources')), 'the source saved')
  const source = saved.data.sources.find((entry) => entry.name === 'Other sources')
  assert.deepEqual([source.kind, source.ref, source.category ?? 'tools'], ['ondemand', 'other-sources', 'tools'])
  assert.deepEqual([source.mapping.name, source.mapping.version, source.mapping.validationDate, source.mapping.validityPeriod], ['c-tool', 'c-version', 'c-validated', 'c-validity'], 'mapped from the columns')
  assert.deepEqual(saved.data.tabs, [{ pageId: 'other-sources', name: 'Other sources', kind: 'table' }], 'its page is a tab of this page')
  const pageFile = lastWrite(writes, 'on-demand/Other sources--other-sources.json')
  assert.deepEqual(pageFile.data.columns.map((column) => `${column.name}:${column.type}`), ['Tool:text', 'Version:text', 'Validation date:date', 'Validity (months):number'])
  assert.equal(lastWrite(writes, 'menu-layout.json').data.pages['other-sources'].hidden, true, 'hidden from the menu')
  // TVL-87 (TC-TVL-90): one tab, the source's, with its table page as the view "Working Page"; a row entered there is
  // read by the source.
  await tabs.getByRole('tab', { name: 'Other sources', exact: true }).waitFor()
  assert.deepEqual(await tabLabels(tabs), ['Expiry list', 'Master list', 'Tool List [TFS]', 'Other sources', 'Setup'])
  await openSource(page, tabs, 'Other sources')
  // TVL-42: the mapping is still Guessed — "Not merged yet: confirm the mapping"; saved with Edit mapping… (Source sub tab), rows are merged by themselves.
  await page.getByText('Not merged yet: confirm the mapping').first().waitFor()
  await openSource(page, tabs, 'Other sources', 'Source')
  await panelTitled(page, 'Source').getByRole('button', { name: 'Edit mapping…' }).click()
  const confirm = page.getByRole('dialog', { name: /mapping/i })
  await confirm.getByRole('button', { name: 'Save to Git' }).click()
  await confirm.waitFor({ state: 'detached' })
  await until(() => savedList(writes, (entry) => entry.data.sources.some((entry) => entry.id === 'other-sources' && entry.mapping.confirmed)), 'the mapping saved')
  // TVL-88 (TC-TVL-91): the three views, in this order; the preview has no page to enter rows.
  await openSource(page, tabs, 'Other sources')
  assert.deepEqual((await viewSwitch(page).getByRole('radio').allInnerTexts()).map((label) => label.trim()), [workingView, preview, mappingView])
  await panelTitled(page, 'Other sources').getByRole('button', { name: 'Merge into master list…' }).waitFor()
  assert.equal(await page.locator('.od-panel').count(), 0, 'the table page is not on the preview')
  await workingPage(page, tabs, 'Other sources')
  const table = page.locator('.od-panel')
  await table.waitFor()
  await shot(page, 'working-page')
  const addRow = table.getByRole('button', { name: '＋ Add row' })
  await enabled(addRow)
  await addRow.click()
  const drawer = page.locator('.drawer, [role=dialog]').filter({ has: page.getByLabel('Tool', { exact: true }) }).last()
  await drawer.getByLabel('Tool', { exact: true }).fill('MATLAB')
  await drawer.getByLabel('Version', { exact: true }).fill('R2025b')
  await drawer.getByRole('button', { name: /^Save/ }).click()
  await table.locator('tbody tr', { hasText: 'MATLAB' }).waitFor()
  // The saved row stays open in its drawer: closed before going back to the source's tab.
  await page.locator('aside.drawer').getByRole('button', { name: 'Close', exact: true }).click()
  await page.locator('.drawer-backdrop').waitFor({ state: 'detached' })
  // Preview before merge reads the row; Source Mapping and back.
  await openSource(page, tabs, 'Other sources')
  assert.equal(await selectedView(viewSwitch(page)), preview)
  await panelTitled(page, 'Other sources').locator('tbody tr', { hasText: 'MATLAB' }).waitFor()
  await shot(page, 'preview-before-merge')
  // TVL-41 (TC-TVL-38): the row is merged into the master list without a click — one write of tool-validations.json, "1 new, 0 updated".
  const automatic = await until(() => savedList(writes, (entry) => entry.data.tools.some((tool) => tool.name === 'MATLAB')), 'the automatic merge')
  assert.match(automatic.message, /^Tool Validations: merge Other sources automatically — 1 new, 0 updated( \[saved .*\])?$/)
  assert.ok(automatic.data.sources.find((entry) => entry.id === 'other-sources').mergedAt)
  await panelTitled(page, 'Other sources').locator('tbody tr', { hasText: 'MATLAB' }).getByText('Merged', { exact: true }).waitFor()
  await viewSwitch(page).getByRole('radio', { name: /^Source( Mapping)?$/ }).click()
  await panelTitled(page, 'Source').getByRole('button', { name: 'Edit mapping…' }).waitFor()
  assert.equal(await page.locator('.od-panel').count(), 0)
  await viewSwitch(page).getByRole('radio', { name: preview, exact: true }).click()
  await panelTitled(page, 'Other sources').locator('tbody tr', { hasText: 'MATLAB' }).waitFor()
  assert.equal(writes.filter((entry) => entry.path === 'tool-validations.json' && entry.data.tools.some((tool) => tool.name === 'MATLAB')).length, 1, 'one commit, no loop')
  assert.deepEqual([...new Set(writes.slice(writes.indexOf(automatic) - 0).map((entry) => entry.path))], ['tool-validations.json'], 'nothing else written by the merge')
  assert.deepEqual(errors, [])
  await context.close()
})

// TVL-41, TVL-42 (TC-TVL-38, TC-TVL-39): a change by someone without the right is merged when the Tool Owner opens Tool Validations;
// a source with a Guessed mapping is not merged until its mapping is saved.
const registerPage = (id, name, rows) => JSON.stringify({ schema: 1, kind: 'on-demand-page', id, name, description: '', keyPrefix: 'TR', insights: [],
  columns: [{ id: 'c-tool', name: 'Tool', type: 'text', options: [], required: true }, { id: 'c-version', name: 'Version', type: 'text', options: [], required: false }],
  rows: rows.map(([tool, version], index) => ({ id: `r-${index}`, cells: { 'c-tool': tool, 'c-version': version } })) })
test('TC-TVL-38: a Team Member sees what waits for the Tool Owner; the Tool Owner opening the page merges it without a click; a Guessed mapping is not merged until it is saved', async () => {
  assert.ok(sharedViews, 'the first scenario shared the connection setup')
  const source = (id, name, confirmed) => ({ id, kind: 'ondemand', name, ref: id, mapping: { name: 'c-tool', version: 'c-version', periodUnit: 'months', confirmed }, ...(confirmed ? { mergedAt: '2026-01-05T10:00:00Z', mergedBy: 'Diya Sharma' } : {}) })
  const list = JSON.parse(listWith({ tools: [{ name: 'LabVIEW', version: '2020', sources: { 'tool-register': { inSource: true } }, addedAt: '2026-01-05T10:00:00Z' }] }))
  list.sources.push(source('tool-register', 'Tool register', true), source('tool-second', 'Second list', false))
  const files = { 'azure-views.json': sharedViews, 'tool-validations.json': JSON.stringify(list), 'on-demand/tool-register.json': registerPage('tool-register', 'Tool register', [['LabVIEW', '2020'], ['Polyspace', 'R2024a']]), 'on-demand/tool-second.json': registerPage('tool-second', 'Second list', [['Guesswork', '1']]) }
  const names = (writes) => writes.filter((entry) => entry.path === 'tool-validations.json')

  // A Team Member opens the page: nothing is written, the tabs say who merges.
  const member = await openPage(app, { init: setupOwnTabs, width: 1440, height: 1000 })
  member.page.addLocatorHandler(member.page.getByRole('dialog', { name: /Could not fetch from Azure DevOps/ }), async (dialog) => { await dialog.getByRole('button', { name: /Close|Not now|Dismiss/ }).first().click() })
  const memberWrites = await mock(member.context, files, 'Team Member')
  await member.page.reload()
  const memberTabs = await openToolValidations(member.page)
  await openSource(member.page, memberTabs, 'Tool register')
  await member.page.getByText('Not merged yet: the next Tool Owner or co-owner who opens Tool Validations merges it').first().waitFor()
  await openSource(member.page, memberTabs, 'Second list')
  await member.page.getByText('Not merged yet: confirm the mapping').first().waitFor()
  assert.equal(names(memberWrites).length, 0, 'a Team Member writes nothing')
  assert.deepEqual(errors0(member), [])
  await member.context.close()

  // The Tool Owner opens it: Polyspace is merged — one commit, "1 new, 0 updated", only tool-validations.json.
  const { page, context, errors } = await openPage(app, { init: setupOwnTabs, width: 1440, height: 1000 })
  page.addLocatorHandler(page.getByRole('dialog', { name: /Could not fetch from Azure DevOps/ }), async (dialog) => { await dialog.getByRole('button', { name: /Close|Not now|Dismiss/ }).first().click() })
  const writes = await mock(context, files)
  await page.reload()
  const tabs = await openToolValidations(page)
  const merged = await until(() => savedList(writes, (entry) => entry.data.tools.some((tool) => tool.name === 'Polyspace')), 'the automatic merge')
  assert.match(merged.message, /^Tool Validations: merge Tool register automatically — 1 new, 0 updated( \[saved .*\])?$/)
  assert.equal(merged.data.tools.some((tool) => tool.name === 'Guesswork'), false, 'the Guessed mapping is not merged')
  await openSource(page, tabs, 'Tool register', 'Source')
  await page.getByText(/Merged .* by /).first().waitFor()
  await openSource(page, tabs, 'Second list')
  await page.getByText('Not merged yet: confirm the mapping').first().waitFor()
  assert.deepEqual(writes.map((entry) => entry.path), ['tool-validations.json'], 'one commit and nothing else')

  // Edit mapping… → Save to Git confirms the mapping: the source is merged by itself.
  await openSource(page, tabs, 'Second list', 'Source')
  await panelTitled(page, 'Source').getByRole('button', { name: 'Edit mapping…' }).click()
  const mapping = page.getByRole('dialog', { name: /mapping/i })
  await mapping.getByRole('button', { name: 'Save to Git' }).click()
  await mapping.waitFor({ state: 'detached' })
  const second = await until(() => savedList(writes, (entry) => entry.data.tools.some((tool) => tool.name === 'Guesswork')), 'the merge after the mapping')
  assert.match(second.message, /^Tool Validations: merge Second list automatically — 1 new, 0 updated( \[saved .*\])?$/)
  assert.equal(names(writes).filter((entry) => entry.data.tools.some((tool) => tool.name === 'Guesswork')).length, 1, 'no loop')
  assert.deepEqual(errors, [])
  await context.close()
})
const errors0 = (opened) => opened.errors

// TVL-44…TVL-50 (TC-TVL-41, UAT): the Tool Owner defines the master list's columns — Setup → Columns lists the starting set, a list
// column is added with its values, a value renamed, the column hidden and moved, a value typed for a tool — saved to Git as
// schema 2; the Master list follows. A Team Member reads the columns with every change disabled and the reason shown.
const masterHeads = async (panel) => (await panel.locator('thead th').allTextContents()).map((head) => head.replace(/\s+/g, ' ').trim())
test('TC-TVL-41: the Tool Owner defines the master list’s columns — adds a list column with values, renames a value, hides and moves it, types a value for a tool; the Master list follows; a Team Member sees every change disabled with the reason', async () => {
  assert.ok(sharedViews, 'the first scenario shared the connection setup')
  const files = { 'azure-views.json': sharedViews, 'tool-validations.json': listWith({ schema: 1, columns: undefined }) }
  const { page, context, errors } = await openPage(app, { init: setupOwnTabs, width: 1440, height: 1000 })
  page.addLocatorHandler(page.getByRole('dialog', { name: /Could not fetch from Azure DevOps/ }), async (dialog) => { await dialog.getByRole('button', { name: /Close|Not now|Dismiss/ }).first().click() })
  const writes = await mock(context, files)
  await page.reload()
  const tabs = await openToolValidations(page)

  // The starting set: ten columns shown (Version and the older ones hidden) — a file of schema 1 is read as it is; TVL-61: the
  // calculated columns are kept (Overdue worked out) and no column is a list of values.
  await tabs.getByRole('tab', { name: 'Master list' }).click()
  const master = panelTitled(page, 'Master list')
  await rowOf(master, 'LabVIEW').waitFor()
  const heads = await masterHeads(master)
  for (const name of ['Tool ID', 'Tool Name', 'Intended Use', 'Is Tool Validated', 'Validation Status', 'AI Tool?', 'Last Validation Date', 'Frequency of Validation', 'Upcoming PRR', 'Source']) assert.ok(heads.some((head) => head.startsWith(name)), `${name} is a column`)
  assert.ok(!heads.some((head) => head.startsWith('Version')), 'Version is hidden to start with')
  assert.match(await text(rowOf(master, 'LabVIEW')), /LabVIEW\s+2020.*Overdue/, 'the version after the name; Overdue calculated from the Upcoming PRR')
  assert.equal(await master.getByText('Not in list').count(), 0, 'TVL-61: no Not in list mark')

  // Setup → Columns: the starting set (TVL-61: the calculated columns, no list of values, so no Remove the value lists…).
  await tabs.getByRole('tab', { name: 'Setup' }).click()
  const panel = panelTitled(page, 'Columns')
  await panel.locator('tbody tr').first().waitFor()
  assert.equal(await panel.locator('tbody tr').count(), 17)
  assert.equal(await panel.locator('tbody tr', { hasText: /Calculated:/ }).count(), 6, 'the calculated columns are kept')
  assert.equal(await panel.locator('tbody tr', { hasText: 'List of values' }).count(), 0, 'no list column to start with')
  assert.equal(await panel.getByRole('button', { name: 'Remove the value lists…' }).count(), 0, 'nothing to remove')
  // ＋ Add column… a list with two values.
  await shot(page, 'tvl-setup-columns', panel)
  assert.equal(await panel.locator('.write-blocked').count(), 0, 'nothing blocked for the Tool Owner')
  await panel.getByRole('button', { name: '＋ Add column…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add column' })
  await dialog.getByLabel(/^Name/).fill('Risk level')
  await dialog.getByLabel('Type').selectOption('list')
  await dialog.getByRole('button', { name: '＋ Add value' }).click()
  await dialog.getByRole('textbox', { name: 'Value 1', exact: true }).fill('High')
  await dialog.getByRole('button', { name: '＋ Add value' }).click()
  await dialog.getByRole('textbox', { name: 'Value 2', exact: true }).fill('Low')
  await shot(page, 'tvl-add-column', dialog)
  await dialog.getByRole('button', { name: 'Add column' }).click()
  await dialog.waitFor({ state: 'detached' })
  const added = await until(() => savedList(writes, (entry) => entry.data.columns?.some((column) => column.id === 'risk-level')), 'the column saved to Git')
  assert.equal(added.data.schema, 2, 'saved as schema 2')
  assert.deepEqual(added.data.columns.find((column) => column.id === 'risk-level'), { id: 'risk-level', name: 'Risk level', type: 'list', values: ['High', 'Low'] })
  assert.match(added.message, /^Tool Validations: add the column Risk level \[saved /)

  // Edit…: rename High to Critical; the pop-up says no tool changes (none has a value).
  await panel.locator('tbody tr', { hasText: 'Risk level' }).getByRole('button', { name: 'Edit…' }).click()
  const edit = page.getByRole('dialog', { name: 'Edit Risk level' })
  await edit.getByRole('textbox', { name: 'Value 1', exact: true }).fill('Critical')
  await edit.getByText('Saving changes no tool.').waitFor()
  await edit.getByRole('button', { name: 'Save to Git' }).click()
  await edit.waitFor({ state: 'detached' })
  await until(() => savedList(writes, (entry) => entry.data.columns?.find((column) => column.id === 'risk-level')?.values[0] === 'Critical'), 'the renamed value saved')

  // ← moves it one place left.
  await panel.getByRole('button', { name: 'Move Risk level left' }).click()
  await until(() => savedList(writes, (entry) => entry.data.columns?.at(-2)?.id === 'risk-level'), 'the column moved')

  // Master list: type a value for Python (in no Azure DevOps source) with Edit — the new column offers the list.
  await tabs.getByRole('tab', { name: 'Master list' }).click()
  await rowOf(master, 'Python').getByRole('button', { name: 'Edit', exact: true }).click()
  const form = page.getByRole('dialog', { name: 'Edit Python' })
  await form.getByLabel('Risk level').selectOption('Critical')
  await form.getByLabel('AI Tool?').fill('Yes')
  await form.getByRole('button', { name: 'Save to Git' }).click()
  await form.waitFor({ state: 'detached' })
  const typed = await until(() => savedList(writes, (entry) => entry.data.tools?.some((tool) => tool.name === 'Python' && tool.values)), 'the values saved to Git')
  assert.deepEqual(typed.data.tools.find((tool) => tool.name === 'Python').values, { 'ai-tool': 'Yes', 'risk-level': 'Critical' })
  assert.match(await text(rowOf(master, 'Python')), /Yes/, 'AI Tool? Yes in the table')
  assert.ok((await masterHeads(master)).some((head) => head.startsWith('Risk level')), 'the new column is in the Master list')

  // Hide it again: Edit… → Shown unticked.
  await tabs.getByRole('tab', { name: 'Setup' }).click()
  await panel.locator('tbody tr', { hasText: 'Risk level' }).getByRole('button', { name: 'Edit…' }).click()
  const hide = page.getByRole('dialog', { name: 'Edit Risk level' })
  await hide.getByLabel('Shown in the master list').uncheck()
  await hide.getByRole('button', { name: 'Save to Git' }).click()
  await hide.waitFor({ state: 'detached' })
  await until(() => savedList(writes, (entry) => entry.data.columns?.find((column) => column.id === 'risk-level')?.hidden === true), 'the column hidden')
  // Remove… asks first and names the number of tools whose value goes with the column (Python has one).
  await panel.locator('tbody tr', { hasText: 'Risk level' }).getByRole('button', { name: 'Remove…' }).click()
  const removal = page.getByRole('dialog', { name: 'Remove Risk level' })
  await removal.getByText('1 tool has a value in it: it is deleted with the column.').waitFor()
  await removal.getByRole('button', { name: 'Cancel' }).click()
  await removal.waitFor({ state: 'detached' })
  assert.equal(await savedList(writes.slice(writes.indexOf(added)), (entry) => !entry.data.columns?.some((column) => column.id === 'risk-level')), undefined, 'Cancel removes nothing')
  await panel.locator('tbody tr', { hasText: 'Risk level' }).getByRole('button', { name: 'Remove…' }).click()
  await removal.getByRole('button', { name: 'Remove Risk level' }).click()
  await removal.waitFor({ state: 'detached' })
  const removed = await until(() => savedList(writes, (entry) => !entry.data.columns?.some((column) => column.id === 'risk-level')), 'the column removed')
  assert.deepEqual(removed.data.tools.find((tool) => tool.name === 'Python').values, { 'ai-tool': 'Yes' }, 'its values went with it, the others stayed')
  // TVL-59: a type that cannot hold Python's “Yes” asks first, naming the count; Cancel saves nothing.
  const writesBefore = writes.length
  await panel.locator('tbody tr', { hasText: 'AI Tool?' }).getByRole('button', { name: 'Edit…' }).click()
  const aiEdit = page.getByRole('dialog', { name: 'Edit AI Tool?' })
  await aiEdit.getByLabel('Type').selectOption('number')
  await aiEdit.getByRole('button', { name: 'Save to Git' }).click()
  const ask = page.getByRole('dialog', { name: 'Change AI Tool? to Number?' })
  await ask.getByText(/^1 tool has a value in AI Tool\? that the type Number cannot hold: it is cleared for everyone in the same save\./).waitFor()
  await ask.getByRole('button', { name: 'Cancel' }).click()
  await aiEdit.getByRole('button', { name: 'Cancel' }).click()
  await aiEdit.waitFor({ state: 'detached' })
  assert.equal(writes.length, writesBefore, 'Cancel changes nothing')
  // TVL-59, TVL-60: the calculated Validation Status turned into a list starts with the five statuses as its values.
  await panel.locator('tbody tr', { hasText: 'Validation Status' }).getByRole('button', { name: 'Edit…' }).click()
  const toList = page.getByRole('dialog', { name: 'Edit Validation Status' })
  await toList.getByLabel('Type').selectOption('list')
  assert.deepEqual(await Promise.all([1, 2, 3, 4, 5].map((n) => toList.getByRole('textbox', { name: `Value ${n}`, exact: true }).inputValue())), ['Overdue', 'Due soon', 'Later', 'Validation In-Progress', 'Need Info'])
  await toList.getByRole('button', { name: 'Cancel' }).click()
  await toList.waitFor({ state: 'detached' })
  assert.equal(writes.length, writesBefore, 'Cancel changes nothing')
  assert.deepEqual(errors, [], 'no console errors')

  // A Team Member: the columns are read only, with the reason.
  const reader = await openPage(app, { init: setupOwnTabs, width: 1440, height: 1000 })
  reader.page.addLocatorHandler(reader.page.getByRole('dialog', { name: /Could not fetch from Azure DevOps/ }), async (dialogue) => { await dialogue.getByRole('button', { name: /Close|Not now|Dismiss/ }).first().click() })
  await mock(reader.context, { ...files }, 'Team Member')
  await reader.page.reload()
  const readerTabs = await openToolValidations(reader.page)
  await readerTabs.getByRole('tab', { name: 'Setup' }).click()
  const readerPanel = panelTitled(reader.page, 'Columns')
  await readerPanel.locator('tbody tr').first().waitFor()
  assert.equal(await readerPanel.getByRole('button', { name: '＋ Add column…' }).isDisabled(), true)
  assert.equal(await readerPanel.getByRole('button', { name: 'Edit…' }).first().isDisabled(), true)
  assert.match(await text(readerPanel), /Only a Tool Owner/, 'the reason is shown')
})

// TVL-46 (DF-1272, TC-TVL-43): a column set the app cannot use as a whole is shown as the starting set and listed as not used; the
// Tool Owner cannot save over it — Add column… and Edit… are disabled with the reason — so the team's columns in Git stay.
test('TC-TVL-43: a damaged column set in Git is listed as not used and nothing can be saved over it — the Tool Owner’s Add column… and Edit… are disabled with the reason', async () => {
  assert.ok(sharedViews, 'the first scenario shared the connection setup')
  const damaged = JSON.parse(listWith())
  damaged.schema = 2
  damaged.columns = startingColumns().filter((column) => column.id !== 'upcoming-prr')
  const files = { 'azure-views.json': sharedViews, 'tool-validations.json': JSON.stringify(damaged) }
  const { page, context, errors } = await openPage(app, { init: setupOwnTabs, width: 1440, height: 1000 })
  page.addLocatorHandler(page.getByRole('dialog', { name: /Could not fetch from Azure DevOps/ }), async (dialog) => { await dialog.getByRole('button', { name: /Close|Not now|Dismiss/ }).first().click() })
  const writes = await mock(context, files)
  await page.reload()
  const tabs = await openToolValidations(page)
  await tabs.getByRole('tab', { name: 'Setup' }).click()
  const panel = panelTitled(page, 'Columns')
  await panel.locator('tbody tr').first().waitFor()
  await page.getByText(/Not used — tool-validations\.json in Git: .*upcoming-prr is missing/).waitFor()
  assert.equal(await panel.getByRole('button', { name: '＋ Add column…' }).isDisabled(), true)
  assert.equal(await panel.getByRole('button', { name: 'Edit…' }).first().isDisabled(), true)
  assert.match(await text(panel), /a save would replace the team's columns with the starting set/, 'the reason is shown')
  assert.equal(savedList(writes), undefined, 'nothing was written to Git')
  assert.deepEqual(errors, [], 'no console errors')
})

// TVL-62, TVL-63 (TC-TVL-72, UAT): a team whose stored column set still has value lists (Is Tool Validated, AI Tool?) — a
// source value not in the list is marked Not in list; the Tool Owner removes the value lists in Setup → Columns (asked first,
// Cancel saves nothing): both become text, every tool keeps its value, the mark goes; the calculated Validation Status is not
// offered in Edit mapping… and a mapping stored for it is dropped at the save.
test('TC-TVL-72: the Tool Owner removes the value lists — Is Tool Validated and AI Tool? become text, the values kept, no Not in list; a calculated column is never mapped', async () => {
  assert.ok(sharedViews, 'the first scenario shared the connection setup')
  const stored = JSON.parse(listWith())
  stored.sources[0].mapping.columns = { 'validation-status': 'System.State', 'intended-use': 'System.Title' }
  stored.tools[0].validated = 'Validation in process'
  stored.tools[2].values = { 'ai-tool': 'Yes' }
  stored.tools[2].entered = ['ai-tool']
  const files = { 'azure-views.json': sharedViews, 'tool-validations.json': JSON.stringify(stored) }
  const { page, context, errors } = await openPage(app, { init: setupOwnTabs, width: 1440, height: 1000 })
  page.addLocatorHandler(page.getByRole('dialog', { name: /Could not fetch from Azure DevOps/ }), async (dialog) => { await dialog.getByRole('button', { name: /Close|Not now|Dismiss/ }).first().click() })
  const writes = await mock(context, files)
  await page.reload()
  const tabs = await openToolValidations(page)
  await tabs.getByRole('tab', { name: 'Master list' }).click()
  const master = panelTitled(page, 'Master list')
  await rowOf(master, 'LabVIEW').getByText('Not in list').waitFor()

  // TVL-63: Edit mapping… of the Tool List [TFS] offers no calculated column (Validation Status), only the plain ones.
  await tabs.getByRole('tab', { name: 'Tool List [TFS]' }).click()
  await viewSwitch(page).getByRole('radio', { name: /^Source( Mapping)?$/ }).click()
  await panelTitled(page, 'Source').getByRole('button', { name: 'Edit mapping…' }).click()
  const mapping = page.getByRole('dialog', { name: /mapping/i })
  await mapping.getByText('Intended Use', { exact: true }).waitFor()
  assert.equal(await mapping.getByText('Validation Status', { exact: true }).count(), 0, 'no calculated column is offered')
  await mapping.getByRole('button', { name: 'Cancel' }).click()
  await mapping.waitFor({ state: 'detached' })

  // TVL-62: Setup → Columns → Remove the value lists… names both list columns; Cancel saves nothing.
  await tabs.getByRole('tab', { name: 'Setup' }).click()
  const panel = panelTitled(page, 'Columns')
  await panel.locator('tbody tr').first().waitFor()
  const before = writes.length
  await panel.getByRole('button', { name: 'Remove the value lists…' }).click()
  const ask = page.getByRole('dialog', { name: 'Remove the value lists?' })
  await ask.getByText(/^Is Tool Validated \(3 values\)$/).waitFor()
  await ask.getByText(/^AI Tool\? \(2 values\)$/).waitFor()
  await ask.getByText(/Each tool keeps the text it holds; no value is removed\./).waitFor()
  await ask.getByRole('button', { name: 'Cancel' }).click()
  await ask.waitFor({ state: 'detached' })
  assert.equal(writes.length, before, 'Cancel saves nothing')
  await panel.getByRole('button', { name: 'Remove the value lists…' }).click()
  await ask.getByRole('button', { name: 'Change 2 columns to text' }).click()
  await ask.waitFor({ state: 'detached' })
  const saved = await until(() => savedList(writes, (entry) => entry.data.columns?.find((column) => column.id === 'ai-tool')?.type === 'text'), 'the value lists removed')
  assert.match(saved.message, /^Tool Validations: remove the value lists — Is Tool Validated, AI Tool\? to text \[saved /)
  assert.deepEqual(saved.data.columns.find((column) => column.id === 'is-tool-validated'), { id: 'is-tool-validated', name: 'Is Tool Validated', type: 'text', field: 'validated' })
  assert.equal(saved.data.columns.find((column) => column.id === 'validation-status').type, 'calculated', 'the calculated column is not touched')
  assert.deepEqual([saved.data.tools.find((tool) => tool.name === 'LabVIEW').validated, saved.data.tools.find((tool) => tool.name === 'Python').values], ['Validation in process', { 'ai-tool': 'Yes' }], 'every value kept')
  assert.deepEqual(saved.data.sources.find((source) => source.id === 'stream').mapping.columns, { 'intended-use': 'System.Title' }, 'TVL-63: the mapping of the calculated column dropped')
  assert.equal(await panel.getByRole('button', { name: 'Remove the value lists…' }).count(), 0, 'nothing left to remove')

  // The Master list shows the text, without the mark.
  await tabs.getByRole('tab', { name: 'Master list' }).click()
  await rowOf(master, 'LabVIEW').getByText('Validation in process').waitFor()
  assert.equal(await master.getByText('Not in list').count(), 0, 'no Not in list mark')
  assert.deepEqual(errors, [], 'no console errors')
  await context.close()
})

// TVL-52, TVL-58 (DF-1300, DF-1305): the source tabs share one place, so each source keeps its own
// Table / Source choice and pop-up; a Validation Documents source has no Merge into master list….
const twoSources = () => {
  const source = (id, name, category) => ({ id, kind: 'ondemand', name, ref: id, ...(category ? { category } : {}), mapping: { name: 'c-tool', version: 'c-version', periodUnit: 'months', confirmed: true }, ...(category ? {} : { mergedAt: '2026-01-05T10:00:00Z', mergedBy: 'Diya Sharma' }) })
  const base = JSON.parse(listWith())
  base.sources.push(source('tool-register', 'Tool register'), source('lab-tools', 'Lab tools'), source('signed-docs', 'Signed documents register', 'documents'))
  return { 'azure-views.json': sharedViews, 'tool-validations.json': JSON.stringify(base), 'on-demand/tool-register.json': toolRegister(), 'on-demand/lab-tools.json': toolRegister().replace('"id":"tool-register"', '"id":"lab-tools"').replace('"name":"Tool register"', '"name":"Lab tools"'), 'on-demand/signed-docs.json': signedDocs() }
}

// TVL-87, TVL-88: every kind of other source at once — an Azure DevOps query, two manual lists whose pages are owners'
// tabs, a Validation Documents source.
test('TC-TVL-91: each Tool List source reads Preview before merge · Source Mapping, whatever its kind; each manual list has its Working Page first; a Validation Documents source keeps Table · Source', async () => {
  assert.ok(sharedViews, 'the first scenario shared the connection setup')
  const files = twoSources()
  const list = JSON.parse(files['tool-validations.json'])
  list.sources.splice(1, 0, { id: 'npss', kind: 'azure', name: 'Tool List [NPSS]', ref: 'npss-query', mapping: { name: 'System.Title', periodUnit: 'months', confirmed: true } })
  list.tabs = [{ pageId: 'tool-register', name: 'Tool register', kind: 'table' }, { pageId: 'lab-tools', name: 'Lab tools', kind: 'table' }]
  files['tool-validations.json'] = JSON.stringify(list)
  const { page, context, errors } = await openPage(app, { init: setupOwnTabs, width: 1440, height: 1000, scale: shots ? 2 : undefined })
  page.addLocatorHandler(page.getByRole('dialog', { name: /Could not fetch from Azure DevOps/ }), async (dialog) => { await dialog.getByRole('button', { name: /Close|Not now|Dismiss/ }).first().click() })
  await mock(context, files)
  await page.reload()
  const tabs = await openToolValidations(page)
  await tabs.getByRole('tab', { name: 'Lab tools', exact: true }).waitFor()
  assert.deepEqual(await tabLabels(tabs), ['Expiry list', 'Master list', 'Tool List [TFS]', 'Tool List [NPSS]', 'Tool register', 'Lab tools', 'Signed documents register', 'Setup'])
  const radios = async () => (await viewSwitch(page).getByRole('radio').allInnerTexts()).map((label) => label.trim())
  // An Azure DevOps query: Preview before merge · Source Mapping; its data is not in this browser, so Merge waits for it.
  await tabs.getByRole('tab', { name: 'Tool List [NPSS]', exact: true }).click()
  await viewSwitch(page).waitFor()
  assert.deepEqual(await radios(), [preview, mappingView])
  assert.equal(await selectedView(viewSwitch(page)), preview)
  assert.ok(await panelTitled(page, 'Tool List \\[NPSS\\]').getByRole('button', { name: 'Merge into master list…' }).isDisabled(), 'no data, no merge')
  // A manual list: Preview before merge with its rows and Merge into master list… enabled; its page on Working Page, the first view.
  await openSource(page, tabs, 'Tool register')
  assert.deepEqual(await radios(), [workingView, preview, mappingView])
  const own = panelTitled(page, 'Tool register')
  await own.locator('tbody tr', { hasText: 'Polyspace' }).waitFor()
  await enabled(own.getByRole('button', { name: 'Merge into master list…' }))
  await own.getByRole('button', { name: 'Merge into master list…' }).click()
  const merge = page.getByRole('dialog').filter({ hasText: 'Tool register' })
  await merge.getByRole('button', { name: 'Cancel' }).click()
  await merge.waitFor({ state: 'detached' })
  await viewSwitch(page).getByRole('radio', { name: /^Source( Mapping)?$/ }).click()
  await panelTitled(page, 'Source').getByRole('button', { name: 'Edit mapping…' }).waitFor()
  await viewSwitch(page).getByRole('radio', { name: preview, exact: true }).click()
  await own.locator('tbody tr', { hasText: 'Polyspace' }).waitFor()
  await workingPage(page, tabs, 'Tool register')
  await page.locator('.od-panel').locator('tbody tr', { hasText: 'Polyspace' }).waitFor()
  await tabs.getByRole('tab', { name: 'Lab tools', exact: true }).click()
  assert.equal(await selectedView(viewSwitch(page)), workingView, 'nothing chosen yet: Working Page opens first')
  // A Validation Documents source never merges: Table · Source.
  await tabs.getByRole('tab', { name: 'Signed documents register', exact: true }).click()
  await viewSwitch(page).waitFor()
  assert.deepEqual(await radios(), ['Table', 'Source'])
  assert.equal(await page.getByRole('button', { name: 'Merge into master list…' }).count(), 0)
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-TVL-52: the Source sub tab belongs to its source — switching sources shows the other source’s own sub tab and no pop-up; a Validation Documents source has no Merge into master list…', async () => {
  assert.ok(sharedViews, 'the first scenario shared the connection setup')
  const { page, context, errors } = await openPage(app, { init: setupOwnTabs, width: 1440, height: 1000 })
  page.addLocatorHandler(page.getByRole('dialog', { name: /Could not fetch from Azure DevOps/ }), async (dialog) => { await dialog.getByRole('button', { name: /Close|Not now|Dismiss/ }).first().click() })
  await mock(context, twoSources())
  await page.reload()
  const tabs = await openToolValidations(page)
  // TVL-58: each other source is a top tab of its own, in the order added; no Tool List [Other Source] tab.
  const sourceTabs = tabs
  const views = viewSwitch(page)
  assert.deepEqual(await tabLabels(tabs), ['Expiry list', 'Master list', 'Tool List [TFS]', 'Tool register', 'Lab tools', 'Signed documents register', 'Setup'])

  // Source of the first source: its pop-up opens and is cancelled.
  await openSource(page, tabs, 'Tool register', 'Source')
  assert.equal(await selectedView(views), mappingView)
  const source = panelTitled(page, 'Source')
  await source.getByRole('button', { name: 'Remove…' }).click()
  const removeFirst = page.getByRole('dialog', { name: 'Remove the source Tool register' })
  await removeFirst.getByRole('button', { name: 'Cancel' }).click()
  await removeFirst.waitFor({ state: 'detached' })

  // The second source opens on its own Table sub tab (not on the Source of the first one), without any pop-up.
  await sourceTabs.getByRole('tab', { name: 'Lab tools', exact: true }).click()
  await panelTitled(page, 'Lab tools').waitFor()
  assert.equal(await selectedView(views), preview, 'the Source choice of Tool register does not carry over')
  assert.equal(await page.getByRole('dialog').count(), 0, 'no pop-up of the other source')
  await views.getByRole('radio', { name: /^Source( Mapping)?$/ }).click()
  assert.match(await text(source.locator('.settings-summary, dl').first()), /Lab tools|lab-tools/, 'its own reading')
  assert.equal(await page.getByRole('dialog').count(), 0, 'no pop-up carried over')
  await source.getByRole('button', { name: 'Remove…' }).click()
  const removeSecond = page.getByRole('dialog', { name: 'Remove the source Lab tools' })
  await removeSecond.waitFor()
  assert.equal(await page.getByRole('dialog', { name: 'Remove the source Tool register' }).count(), 0, 'the pop-up names the source in view')
  await removeSecond.getByRole('button', { name: 'Cancel' }).click()
  await removeSecond.waitFor({ state: 'detached' })

  // The first source keeps its own choice (Source); the Validation Documents source has no Merge into master list….
  await sourceTabs.getByRole('tab', { name: 'Tool register', exact: true }).click()
  assert.equal(await selectedView(views), mappingView, 'each source keeps its own choice')
  assert.deepEqual(await source.locator('.button-row button').allInnerTexts(), ['Edit mapping…', 'Merge into master list…', 'Remove…'])
  await sourceTabs.getByRole('tab', { name: 'Signed documents register', exact: true }).click()
  assert.equal(await selectedView(views), 'Table', 'a source not opened before opens on Table')
  assert.deepEqual((await views.getByRole('radio').allInnerTexts()).map((label) => label.trim()), ['Table', 'Source'], 'TVL-88: a Validation Documents source never merges — Table · Source')
  await views.getByRole('radio', { name: /^Source( Mapping)?$/ }).click()
  assert.equal(await source.getByRole('button', { name: 'Merge into master list…' }).count(), 0)
  assert.deepEqual(await source.locator('.button-row button').allInnerTexts(), ['Edit mapping…', 'Remove…'])
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-TVL-53: a Team Member cannot Remove… a source from its Source sub tab — disabled with the reason of Setup → Sources', async () => {
  assert.ok(sharedViews, 'the first scenario shared the connection setup')
  const { page, context, errors } = await openPage(app, { init: setupReader })
  page.addLocatorHandler(page.getByRole('dialog', { name: /Could not fetch from Azure DevOps/ }), async (dialog) => { await dialog.getByRole('button', { name: /Close|Not now|Dismiss/ }).first().click() })
  await mock(context, twoSources(), 'Team Member')
  await page.reload()
  const tabs = await openToolValidations(page)
  await openSource(page, tabs, 'Tool register', 'Source')
  const remove = panelTitled(page, 'Source').getByRole('button', { name: 'Remove…' })
  assert.ok(await remove.isDisabled(), 'disabled without the right')
  const reason = await remove.getAttribute('title')
  assert.match(reason, /^Only a Tool Owner/)
  assert.ok(await panelTitled(page, 'Source').getByRole('button', { name: 'Edit mapping…' }).isDisabled())
  await tabs.getByRole('tab', { name: 'Setup' }).click()
  const row = panelTitled(page, 'Sources').locator('tbody tr', { hasText: 'Tool register' })
  await row.waitFor()
  assert.ok(await row.getByRole('button', { name: 'Remove' }).isDisabled())
  assert.equal(await row.getByRole('button', { name: 'Remove' }).getAttribute('title'), reason, 'the same reason as Setup → Sources')
  assert.deepEqual(errors, [])
  await context.close()
})

// TVL-58 (DF-1440): a browser tab that remembers the Tool List [Other Source] tab of before ("tool-other") and the source
// chosen on its sub tab row opens that source's own top tab — no error, no empty page.
const setupOldOtherTab = () => {
  localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
  localStorage.setItem('demand-planning-git-token-v1', 'test-token')
  sessionStorage.setItem('demand-planning-result-tab-v1', JSON.stringify({ 'azure:Tool Validations': 'tool-other', 'azure:Tool Validations:sources': 'tool-source:lab-tools' }))
}

test('TC-TVL-68: each other source is a top tab named after it, in the order added, before Setup — the Tool List [Other Source] tab remembered from before opens the source it had open', async () => {
  assert.ok(sharedViews, 'the first scenario shared the connection setup')
  const { page, context, errors } = await openPage(app, { init: setupOldOtherTab })
  page.addLocatorHandler(page.getByRole('dialog', { name: /Could not fetch from Azure DevOps/ }), async (dialog) => { await dialog.getByRole('button', { name: /Close|Not now|Dismiss/ }).first().click() })
  await mock(context, twoSources())
  await page.reload()
  const tabs = await openToolValidations(page)
  await tabs.getByRole('tab', { name: 'Lab tools', exact: true }).waitFor()
  assert.deepEqual(await tabLabels(tabs), ['Expiry list', 'Master list', 'Tool List [TFS]', 'Tool register', 'Lab tools', 'Signed documents register', 'Setup'])
  assert.equal(await tabs.getByRole('tab', { name: 'Tool List [Other Source]' }).count(), 0, 'no Tool List [Other Source] tab')
  await tabs.locator('[role=tab][aria-selected=true]', { hasText: 'Lab tools' }).waitFor()
  assert.equal(await selectedTab(tabs), 'Lab tools', 'the source the old sub tab row had open')
  await panelTitled(page, 'Lab tools').waitFor()
  assert.equal(await selectedView(viewSwitch(page)), preview, 'its Preview before merge · Source switch, Preview first (TVL-88)')
  await shot(page, 'source-top-tabs')
  assert.deepEqual(errors, [])
  await context.close()
})
