import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { cachedRoles, navigate, openPage, startApp, text } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { serializeViews, viewsFile } from '../src/viewDefinitions.ts'
import { defaultPolicy, serializeAccess } from '../src/access.ts'

// Stream safety (CON-153…CON-155, TVL-55, TVL-56; KB-339, KB-340) — TC-TVL-64 (UAT): the Tool Owner renames the Tool
// List connection: the editor asks first; after confirming, the master list is unchanged, nothing is written to Git and
// a notice says why; the name given back, the merge is normal again. TC-TVL-65: a Tool Owner confirms another
// connection as the Tool List after the preview — one save. TC-CON-124 (UAT): Stream mapping lists every connection of
// a stream with its role, and removing one names the consequence. GitHub (e2e/fakeGitHub.mjs) and Azure DevOps are
// faked with synthetic rows; nothing leaves the machine. Every step waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const shots = process.env.E2E_SHOTS
const shot = async (page, name, locator) => { if (!shots) return; mkdirSync(shots, { recursive: true }); if (locator) await locator.screenshot({ path: `${shots}/${name}.png` }); else await page.screenshot({ path: `${shots}/${name}.png`, fullPage: false }) }

const profilesKey = 'demand-planning-azure-connection-profiles-v1'
const toolsQuery = "SELECT [System.Id], [System.Title], [System.ChangedDate] FROM WorkItems WHERE [System.WorkItemType] = 'Tool'"
const documentsQuery = "SELECT [System.Id], [System.Title], [System.Parent], [Custom.ApproverName1] FROM WorkItems WHERE [System.WorkItemType] = 'Document'"
const view = (id, viewName, query, extra = {}) => ({ id, url: 'https://dev.azure.com/example/DHP', reason: viewName, viewName, role: 'release-source', showInMenu: false, query, ...extra })
const toolsView = view('tvtools', 'Tool Validations', toolsQuery), documentsView = view('tvdocs', 'Tool Validations Signed documents', documentsQuery)
const base = (id, type, title, extra) => ({ id, rev: 1, fields: { 'System.Id': id, 'System.Title': title, 'System.WorkItemType': type, 'System.State': 'Active', 'System.AreaPath': 'DHP', 'System.IterationPath': 'DHP', 'System.TeamProject': 'DHP', 'System.ChangedDate': '2026-10-05T10:00:00Z', ...extra } })
const tools = [base(501, 'Tool', 'Minitab 21'), base(502, 'Tool', 'LabVIEW 2020'), base(503, 'Tool', 'JMP 17')]
const documents = [base(601, 'Document', 'Minitab 21 Validation Plan', { 'System.Parent': 501, 'Custom.ApproverName1': 'Ana Costa' }), base(602, 'Document', 'JMP 17 Validation Report', { 'System.Parent': 503, 'Custom.ApproverName1': 'Bo Li' })]
const listFile = (ref) => JSON.stringify({ schema: 2, kind: 'tool-validations', defaultDays: 60, owners: [], sources: [{ id: 'stream', kind: 'stream', name: 'Tool Validations', ...(ref ? { ref } : {}), mapping: { periodUnit: 'months', confirmed: false } }], tools: [] })

// Azure DevOps, read only: the Tool query's and the Document query's rows; anything else is empty.
async function fakeAzure(context) {
  await context.route('https://dev.azure.com/**', (route) => {
    const request = route.request(), url = new URL(request.url())
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
    if (request.method() !== 'GET' && !/\/_apis\/wit\/(wiql|workitemsbatch)$/.test(url.pathname)) return route.fulfill({ status: 405, body: 'read only' })
    if (url.pathname.endsWith('/_apis/wit/wiql')) {
      const query = JSON.parse(request.postData() ?? '{}').query ?? ''
      const rows = /'Tool'/.test(query) ? tools : /'Document'/.test(query) ? documents : []
      return json({ workItems: /\[System\.Id\] > 0\b/.test(query) ? rows.map(({ id }) => ({ id })) : [] })
    }
    if (url.pathname.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: [...tools, ...documents].filter((entry) => ids.includes(entry.id)) }) }
    return json({ value: [] })
  })
}
// A Tool Owner with Git storage connected, the given connections set up here and in the shared setup in Git.
// owner: the Tool Owner by name (work email owner@example.com) — the right to remove a view for everyone is a named person's.
const named = () => { const policy = defaultPolicy(); policy.defaultRole = 'Team Member'; policy.members = { 'owner@example.com': ['Tool Owner'] }; return serializeAccess(policy) }
async function open(files, views, owner = false) {
  const gh = fakeGitHub({ files: { 'access.json': owner ? named() : cachedRoles('Tool Owner'), 'azure-views.json': serializeViews(viewsFile(views)), ...files } })
  const { page, context, errors } = await openPage(app, { width: 1440, height: 1000, scale: shots ? 2 : undefined, init: ({ key, profiles, who }) => {
    if (who) localStorage.setItem('demand-planning-work-email-v1', who)
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(profiles))
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-servers-v1', JSON.stringify([{ serverUrl: '', organization: 'example' }]))
    localStorage.setItem('demand-planning-server-pats-v1', JSON.stringify({ 'https://dev.azure.com/example': 'test-pat' }))
  }, initArg: { key: profilesKey, profiles: views.map((entry) => ({ ...entry, token: '' })), who: owner ? 'owner@example.com' : '' } })
  page.addLocatorHandler(page.getByRole('dialog', { name: /Could not fetch from Azure DevOps/ }), async (dialog) => { await dialog.getByRole('button', { name: /Close|Not now|Dismiss/ }).first().click() })
  await context.route('https://api.github.com/**', gh.route)
  await fakeAzure(context)
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  return { gh, page, errors }
}
const until = async (check, what) => { for (const end = Date.now() + 60000; Date.now() < end;) { const value = await check(); if (value) return value; await new Promise((resolve) => setTimeout(resolve, 50)) } throw new Error(`Timed out waiting for ${what}`) }
const panelTitled = (page, title) => page.locator('.panel').filter({ has: page.locator('h2', { hasText: new RegExp(`^${title}`) }) })
const mappingPanel = (page) => page.locator('.connection-panel', { hasText: 'STEP 2' })
// The Stream mapping row of a connection, by its view name (the small text under the stream's name).
const mappingRow = (page, viewName) => mappingPanel(page).locator('tbody tr').filter({ has: page.locator('td:first-child small', { hasText: new RegExp(`^${viewName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }) })
const roleCell = (page, viewName) => mappingRow(page, viewName).locator('td').nth(1)
const listWrites = (gh) => gh.writes.filter((write) => write.paths.includes('tool-validations.json')).length
const listInGit = (gh) => JSON.parse(gh.files()['tool-validations.json'])
const stored = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '[]').map((entry) => `${entry.id}:${entry.viewName ?? entry.reason}`).sort(), profilesKey)
async function masterList(page) {
  await page.locator('.sidebar nav .nav-section', { hasText: 'RELEASE DETAILS' }).locator('button:not(.nav-missing)', { hasText: 'Tool Validations' }).click()
  await page.locator('.page-loading').waitFor({ state: 'detached' })
  await page.getByRole('tablist', { name: 'Result' }).getByRole('tab', { name: 'Master list' }).click()
  return panelTitled(page, 'Master list')
}
async function rename(page, row, name) {
  await row.getByRole('button', { name: 'Edit', exact: true }).click()
  const editor = page.getByRole('dialog', { name: /^Edit “/ })
  await editor.getByLabel('Name', { exact: true }).fill(name)
  await editor.getByLabel('View name').fill(name)
  await editor.getByRole('button', { name: 'Save and refresh data' }).click()
  return editor
}

test('TC-TVL-64: the Tool Owner renames the Tool List connection — the editor asks first; the master list is unchanged, nothing is written to Git and a notice says why; the name given back, it merges again', async () => {
  const { gh, page, errors } = await open({ 'tool-validations.json': listFile() }, [toolsView, documentsView])
  // TVL-56: a list saved before TVL-55 — the first fetch adds the tools and remembers the Tool List connection in that save.
  await navigate(page, /Streams$/)
  assert.equal(await text(roleCell(page, 'Tool Validations')), 'Tool List')
  await mappingRow(page, 'Tool Validations').getByRole('button', { name: 'Fetch' }).click()
  await mappingRow(page, 'Tool Validations Signed documents').getByRole('button', { name: 'Fetch' }).click()
  await until(() => { const file = listInGit(gh); return file.tools.length === 3 && file.sources[0].ref === 'tvtools' }, 'the three tools and the remembered connection in Git')
  const written = listWrites(gh)

  // CON-153: the new name takes the connection out of its stream — Save asks first.
  const editor = await rename(page, mappingRow(page, 'Tool Validations'), 'Tools master')
  const question = page.getByRole('dialog', { name: 'Change the stream or role of “Tool Validations”?' })
  await question.waitFor()
  assert.equal(await text(question.locator('.eyebrow')), 'AZURE DEVOPS · STREAM MAPPING')
  const asked = await text(question)
  assert.match(asked, /Stream and role now Tool Validations · Tool List After the save In no stream/i)
  assert.match(asked, /Tool Validations then reads “Tool Validations Signed documents” as its Tool List\./)
  assert.match(asked, /“Tool Validations” is no longer part of the Release page, the Pulse Check line and the counts of Tool Validations\./)
  assert.match(asked, /the automatic merge of the master list stops until a Tool Owner or co-owner confirms the Tool List connection.*No tool is marked or removed by this change\./)
  assert.match(asked, /The shared Stream mapping in Git \(azure-views\.json\) keeps “Tool Validations” as it is now/)
  assert.deepEqual(await question.locator('.modal-actions button').allInnerTexts(), ['Cancel', 'Save and leave Tool Validations'], 'Cancel first, the main action named after what it does')
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'Cancel', 'Cancel has the focus')
  await shot(page, 'stream-safety-question', question)
  // Cancel: back in the editor with the typed values, nothing saved.
  await question.getByRole('button', { name: 'Cancel' }).click()
  await question.waitFor({ state: 'detached' })
  assert.equal(await editor.getByLabel('Name', { exact: true }).inputValue(), 'Tools master')
  assert.deepEqual(await stored(page), ['tvdocs:Tool Validations Signed documents', 'tvtools:Tool Validations'])
  // The main action saves.
  await editor.getByRole('button', { name: 'Save and refresh data' }).click()
  await question.getByRole('button', { name: 'Save and leave Tool Validations' }).click()
  await editor.waitFor({ state: 'detached' })
  assert.deepEqual(await stored(page), ['tvdocs:Tool Validations Signed documents', 'tvtools:Tools master'])
  await roleCell(page, 'Tool Validations Signed documents').getByText('Tool List').waitFor()

  // TVL-55: the Tool Validations query is now read from the documents connection — nothing merged, nothing written.
  const master = await masterList(page)
  const notice = page.locator('.tool-list-guard')
  const use = notice.getByRole('button', { name: 'Use this connection as the Tool List…' })
  await until(() => use.isEnabled(), 'the preview of the skipped merge (the documents rows are read)')
  assert.match(await text(notice), /The Tool Validations query is now read from “Tool Validations Signed documents”; the master list was last merged from Tools master\. Nothing was merged, so no tool is marked or removed\. If the name of the Tool List connection was changed, give it a name that starts with Tool Validations again \(Admin → Streams → Stream mapping\), or check the roles in Tool Validations queries\./)
  assert.match(await text(master.locator('.record-count')), /^3 of 3 tools$/)
  assert.equal(await master.getByRole('button', { name: /^Not in source now/ }).count(), 0, 'no tool is marked')
  assert.deepEqual((await master.locator('tbody tr td:nth-child(2)').allInnerTexts()).map((name) => name.trim()).sort(), ['JMP 17', 'LabVIEW 2020', 'Minitab 21'])
  assert.equal(listWrites(gh), written, 'nothing written to tool-validations.json')
  assert.equal(listInGit(gh).tools.length, 3)
  await shot(page, 'stream-safety-notice', notice)
  // The preview says what confirming would do; Cancel changes nothing.
  await use.click()
  const confirm = page.getByRole('dialog', { name: 'Use “Tool Validations Signed documents” as the Tool List?' })
  // The documents' titles name two of the tools; the third would be removed with its dates and notes.
  assert.match(await text(confirm), /0 new, 2 updated, 1 no longer in the source \(1 removed from the master list: in no source any more\)/)
  assert.match(await text(confirm), /Removed from the master list — in no source any more, with their dates and notes: LabVIEW 2020/)
  assert.match(await text(confirm), /It was last merged from Tools master\./)
  assert.deepEqual(await confirm.locator('.modal-actions button').allInnerTexts(), ['Cancel', 'Use as the Tool List'])
  await shot(page, 'stream-safety-preview', confirm)
  await confirm.getByRole('button', { name: 'Cancel' }).click()
  await confirm.waitFor({ state: 'detached' })
  assert.equal(listWrites(gh), written)
  // Setup → Sources says the same.
  await page.getByRole('tablist', { name: 'Result' }).getByRole('tab', { name: 'Setup' }).click()
  await panelTitled(page, 'Sources').locator('.tool-list-guard').getByText('Nothing was merged').waitFor()

  // The name given back (the connection is under Other views now, marked as the person's own): asked again, then merged as before.
  await navigate(page, 'Data & history')
  await page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Other views' }).click()
  const own = page.locator('table.connection-table tbody tr', { hasText: 'Tools master' })
  await own.getByText('Only you').waitFor()
  const again = await rename(page, own, 'Tool Validations')
  const back = page.getByRole('dialog', { name: 'Change the stream or role of “Tools master”?' })
  assert.match(await text(back), /After the save Tool Validations · Tool List/i)
  await back.getByRole('button', { name: 'Save and add to Tool Validations' }).click()
  await again.waitFor({ state: 'detached' })
  await masterList(page)
  await notice.waitFor({ state: 'detached' })
  assert.match(await text(panelTitled(page, 'Master list').locator('.record-count')), /^3 of 3 tools$/)
  assert.equal(listInGit(gh).sources[0].ref, 'tvtools')
  assert.equal(listInGit(gh).tools.length, 3)
  assert.deepEqual(errors, [])
})

test('TC-TVL-65: a list last merged from another connection — a Tool Owner confirms the Tool List after the preview: the merge and the remembered connection in one save', async () => {
  const { gh, page, errors } = await open({ 'tool-validations.json': listFile('retired-connection') }, [toolsView, documentsView])
  await navigate(page, /Streams$/)
  await mappingRow(page, 'Tool Validations').getByRole('button', { name: 'Fetch' }).click()
  await masterList(page)
  const notice = page.locator('.tool-list-guard')
  const use = notice.getByRole('button', { name: 'Use this connection as the Tool List…' })
  await until(() => use.isEnabled(), 'the fetched rows of the Tool List connection')
  assert.match(await text(notice), /now read from “Tool Validations”; the master list was last merged from the connection with the id retired-connection \(not set up here\)\. Nothing was merged/)
  assert.match(await text(panelTitled(page, 'Master list').locator('.record-count')), /^0 of 0 tools$/, 'nothing is shown as merged')
  assert.equal(listWrites(gh), 0)
  await use.click()
  const confirm = page.getByRole('dialog', { name: 'Use “Tool Validations” as the Tool List?' })
  assert.match(await text(confirm), /3 new, 0 updated, 0 no longer in the source/)
  // KB-362: the write to Git is held until the pop-up was seen waiting for it.
  let release
  const seen = new Promise((resolve) => { release = resolve })
  await page.route('https://api.github.com/**/tool-validations.json*', async (route) => { if (route.request().method() === 'PUT') await seen; await route.fallback() })
  await confirm.getByRole('button', { name: 'Use as the Tool List' }).click()
  await notice.waitFor({ state: 'detached' })
  await confirm.getByRole('button', { name: 'Saving to Git…' }).waitFor()
  release()
  await confirm.waitFor({ state: 'detached' })
  const file = listInGit(gh)
  assert.equal(file.sources[0].ref, 'tvtools'); assert.equal(file.tools.length, 3)
  assert.equal(listWrites(gh), 1, 'one save: the merge and the remembered connection')
  assert.match(await text(panelTitled(page, 'Master list').locator('.record-count')), /^3 of 3 tools$/)
  assert.deepEqual(errors, [])
})

test('TC-CON-124: Stream mapping lists every connection of a stream with its role; Other views does not; removing one names what the stream reads afterwards', async () => {
  const tree = view('cptree', 'CP', 'SELECT [System.Id] FROM WorkItemLinks WHERE [Source].[System.WorkItemType] = \'Release\''), cpNames = view('cpnames', 'CP Releases', "SELECT [System.Id] FROM WorkItems WHERE [System.WorkItemType] = 'Release'"), cpOld = view('cpold', 'CP documents (old)', "SELECT [System.Id] FROM WorkItems WHERE [System.WorkItemType] = 'Old'")
  const dp = view('dpmain', 'DP [Completed Releases]', "SELECT [System.Id] FROM WorkItems WHERE [System.WorkItemType] = 'DP'"), dpSecond = view('dpsecond', 'DP second', "SELECT [System.Id] FROM WorkItems WHERE [System.WorkItemType] = 'DP2'")
  const archive = view('tvarchive', 'Tool Validations archive', "SELECT [System.Id] FROM WorkItems WHERE [System.WorkItemType] = 'Archive'")
  const { gh, page, errors } = await open({}, [toolsView, documentsView, archive, tree, cpNames, cpOld, dp, dpSecond], true)
  await navigate(page, /Streams$/)
  const mapping = mappingPanel(page)
  assert.deepEqual((await mapping.locator("thead th").allTextContents()).slice(0, 2), ['Stream', 'Role'])
  const expected = [['Tool Validations', 'Tool List'], ['Tool Validations Signed documents', 'Validation Documents'], ['Tool Validations archive', 'Not used'], ['CP', 'Release tree'], ['CP Releases', 'Other — not used by the stream'], ['CP documents (old)', 'Other — not used by the stream'], ['DP [Completed Releases]', 'Stream query'], ['DP second', 'Other — not used by the stream']]
  for (const [name, role] of expected) assert.equal(await text(roleCell(page, name)), role, name)
  assert.equal(await mappingRow(page, 'CP documents (old)').getAttribute('data-stream'), 'CP', 'STR-16: the row sits under its stream (Clinical Platform)')
  assert.match(await text(mapping.locator('tr.stream-parent[data-stream="CP"]')), /^\S*\s*Clinical Platform/)
  for (const [name] of expected) assert.equal(await mappingRow(page, name).getByRole('button', { name: 'Edit', exact: true }).count(), 1, `Edit on ${name}`)
  await shot(page, 'stream-mapping-roles', mapping)
  // CON-155: removal from the Stream mapping row, for everyone, with the consequence; Cancel removes nothing.
  await mappingRow(page, 'CP').getByRole('button', { name: 'More actions: Shared view CP', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Remove for everyone…' }).click()
  const removal = page.getByRole('dialog', { name: 'Remove “CP” for everyone?' })
  assert.match(await text(removal), /What this changes for its stream “CP” is now: Clinical Platform · Release tree\. Clinical Platform then reads “CP Releases” as its Release tree; not used: “CP documents \(old\)”\./)
  await shot(page, 'stream-mapping-removal', removal)
  await removal.getByRole('button', { name: 'Cancel' }).click()
  await removal.waitFor({ state: 'detached' })
  assert.equal(gh.writes.filter((write) => write.paths.some((path) => /azure-views/.test(path))).length, 0, 'nothing removed')
  // A stream's connection is not listed under Other views.
  await navigate(page, 'Data & history')
  await page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Other views' }).click()
  await page.getByText('No other views.').waitFor()
  assert.equal(await page.locator('table.connection-table').count(), 0)
  assert.match(await text(page.locator('.own-views-note')), /These are your Other views: .* only you see them\./)
  assert.deepEqual(errors, [])
})

test('TC-CON-128: Stream mapping says which connections are Used and Not used; Clean up duplicates… removes the ticked ones for everyone, backed up, and the stream still reads its own', async () => {
  const dp = view('dpmain', 'DP [Completed Releases]', "SELECT [System.Id] FROM WorkItems WHERE [System.WorkItemType] = 'DP'")
  const dpSecond = view('dpsecond', 'DP second', "SELECT [System.Id] FROM WorkItems WHERE [System.WorkItemType] = 'DP2'")
  const dpThird = view('dpthird', 'DP third', "SELECT [System.Id] FROM WorkItems WHERE [System.WorkItemType] = 'DP3'")
  const { gh, page, errors } = await open({}, [toolsView, documentsView, dp, dpSecond, dpThird], true)
  // A new browser loads the shared Stream mapping once first (GIT-36); wait until it has, so its pop-up does not come up
  // over the clean-up.
  await navigate(page, /Streams$/)
  // (openPage answers the pop-up when it comes up during an action; this waits until the load it starts is done.)
  await until(async () => { await mappingPanel(page).locator('thead').waitFor(); return page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('demand-planning-streams-loaded-v1') ?? '{}')).length > 0) }, 'the first load of the Stream mapping')
  const mapping = mappingPanel(page)
  assert.deepEqual((await mapping.locator('thead th').allTextContents()).slice(0, 3), ['Stream', 'Role', 'In use'])
  const inUse = (name) => mappingRow(page, name).locator('td').nth(2)
  assert.match(await text(inUse('DP [Completed Releases]')), /^Used A stream reads this connection$/)
  assert.match(await text(inUse('DP second')), /^Not used No stream reads it/)
  assert.match(await text(inUse('DP third')), /^Not used No stream reads it/)
  assert.match(await text(inUse('Tool Validations')), /^Used/)
  // CON-157: Clean up duplicates… — nothing ticked, the reasons, Remove for everyone of the ticked ones only.
  await mapping.getByRole('button', { name: 'Clean up duplicates… (2)' }).click()
  const dialog = page.getByRole('dialog', { name: 'Clean up duplicate and unused connections' })
  assert.equal(await dialog.getByRole('checkbox', { checked: true }).count(), 0, 'none ticked')
  await dialog.getByText('Tick the connections to remove.').waitFor()
  // CON-158: enough to check each — server · project, last fetch, the query — and a backup first (no PAT).
  const second = dialog.locator('.cleanup-list > li', { hasText: 'DP second' })
  assert.match(await text(second), /Not read by Digital Platform Server · project Cloud · example · DHP/)
  assert.match(await text(second), /Last fetch 0 documents · /)
  await second.getByText('Show the query').click()
  await second.getByText("SELECT [System.Id] FROM WorkItems WHERE [System.WorkItemType] = 'DP2'").waitFor()
  assert.equal(await dialog.getByRole('button', { name: 'Download backup (JSON)' }).isDisabled(), true, 'nothing ticked: nothing to back up')
  await dialog.getByRole('checkbox', { name: /DP second/ }).check()
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download backup (JSON)' }).click()])
  const backup = JSON.parse(await (await import('node:fs/promises')).readFile(await download.path(), 'utf8'))
  assert.deepEqual(backup.connections.map((entry) => [entry.id, entry.viewName, entry.query]), [['dpsecond', 'DP second', "SELECT [System.Id] FROM WorkItems WHERE [System.WorkItemType] = 'DP2'"]])
  assert.doesNotMatch(JSON.stringify(backup), /token|pat/i, 'never a PAT')
  await dialog.getByRole('button', { name: 'Remove 1 for everyone' }).click()
  // (A Load latest Release Details pop-up may follow the change of the shared setup; openPage answers it.)
  await until(async () => await dialog.count() === 0, 'the clean-up pop-up closed')
  const views = await until(() => { const file = gh.read('azure-views.json'); return file && !file.includes('dpsecond') && file }, 'DP second gone from the shared setup')
  assert.ok(views.includes('dpmain') && views.includes('dpthird'), 'the others stay')
  assert.ok(Object.keys(gh.files()).some((path) => path.startsWith('azure-views-backups/')), 'a backup in Git')
  await mappingRow(page, 'DP second').waitFor({ state: 'detached' })
  assert.match(await text(inUse('DP [Completed Releases]')), /^Used/, 'the stream still reads its own connection')
  await mapping.getByRole('button', { name: 'Clean up duplicates… (1)' }).waitFor()
  assert.deepEqual(errors, [])
})
