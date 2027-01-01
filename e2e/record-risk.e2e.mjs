import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { openPage, startApp, text } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { openRecordsPage } from './recordFixture.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'

// Project risks (RSK-01…RSK-11, UC-46): against a mocked GitHub (access.json; risks/risks.json does not exist yet) and
// a fake dev.azure.com (the Time Writing fetch, which gives the app Tia Member's display name and the Features). Tia is
// asked the monthly question: "Not now" brings it back at the next load, "No risks this month" stops it. She records a
// risk with two Features from the question — saved to risks/risks.json with her display name and no e-mail address —;
// its title is then suggested, and the page Risks (REC-01) shows it with her name. Tom Owner (Tool Owner: risks.manage,
// REC-05) sees it there with Change…, Close and Remove…, and closes it. Synthetic data only; every step waits for what it needs, never for a time.
// RISK_SHOTS=<folder> saves screenshots (scale 2).
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })
const shots = process.env.RISK_SHOTS
const shot = async (page, name) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await page.screenshot({ path: `${shots}/${name}.png` }) }

const tia = { displayName: 'Tia Member', uniqueName: 'tia.member@example.com' }, tom = { displayName: 'Tom Owner', uniqueName: 'tom.owner@example.com' }
const raw = (id, type, title, parent, assignee = tia) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Project', 'System.WorkItemType': type, 'System.Title': title, 'System.State': 'Active', 'System.AreaPath': 'Project\\Quality', 'System.IterationPath': 'Project\\PI 2026.4', ...(parent ? { 'System.Parent': parent } : {}), 'System.AssignedTo': assignee } })
const world = [raw(100, 'Epic', 'DP releases'), raw(205, 'Feature', 'Lab rig upgrade', 100), raw(206, 'Feature', 'Fixture library refresh', 100, tom), raw(207, 'Feature', 'Sample tracking labels', 100)]
const node = (path, children = [], attributes) => ({ name: path.split('\\').at(-1) || 'Project', path: `\\Project\\Iteration${path ? `\\${path}` : ''}`, ...(attributes ? { attributes } : {}), children })
function fakeAzure(calls) {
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
const policy = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.members = { [tom.uniqueName]: ['Tool Owner'], [tia.uniqueName]: ['Team Member'] }; return serializeAccess(value) }
async function open(gh, email, { riskQuestion = true } = {}) {
  const calls = []
  const profile = { id: 'tw-risk', url: 'https://dev.azure.com/example/Project/_backlogs/backlog/Team%20A/Features', reason: 'Time Writing', token: 'x'.repeat(52), role: 'time-tracking', creatorEmail: email }
  const { page, context, errors } = await openPage(app, { width: 1440, height: 900, scale: shots ? 2 : undefined, riskQuestion, init: ({ connection, who }) => {
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify([connection]))
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', who)
  }, initArg: { connection: profile, who: email } })
  await page.emulateMedia({ colorScheme: 'light' })
  await context.route('https://api.github.com/**', gh.route)
  await context.route('https://dev.azure.com/**', fakeAzure(calls))
  const guide = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(guide, () => guide.getByRole('button', { name: 'Close', exact: true }).last().click())
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  return { page, context, errors, calls }
}
const reload = async (page) => { await page.reload(); await page.locator('.sidebar nav').waitFor() }
const until = async (check, what) => { for (const end = Date.now() + 60000; Date.now() < end;) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)) } assert.fail(`timed out waiting for ${what}`) }
const question = (page) => page.getByRole('dialog', { name: 'Do you see any risks in the projects you work on?' })
const popup = (page) => page.getByRole('dialog', { name: 'Record risk', exact: true })
const mark = (page) => page.evaluate(() => localStorage.getItem('demand-planning-risk-asked-v1'))
const month = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}` }
// Record Risk on Home, opened and waited for until a risk can be saved here (the file read, the name known) — the same
// conditions as the monthly question's, so after it the question has been asked if it was due.
async function openRecord(page) {
  await page.getByRole('button', { name: 'Record Risk', exact: true }).click()
  const dialog = popup(page)
  await dialog.locator('.risk-actions .write-blocked', { hasText: 'The risk has no title.' }).waitFor()
  // REC-18 (TC-REC-19): a drawer from the right, as a page's ＋ button on Home — not a pop-up in the middle.
  assert.equal(await dialog.evaluate((element) => element.classList.contains('drawer') && element.getBoundingClientRect().right >= window.innerWidth - 1), true, 'Record Risk opens a drawer on the right')
  return dialog
}
const risksOf = (gh) => { const file = gh.files()['risks/risks.json']; return file ? JSON.parse(file).risks : null }

test('TC-RSK-01: the monthly question — Not now returns at the next load, No risks this month stops it; a risk with two Features is saved to risks/risks.json, its title is then suggested and the page Risks shows it with the recorder\'s name', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy() } })
  const { page, context, errors, calls } = await open(gh, tia.uniqueName)
  // RSK-01: Record Risk is in the head of Home, next to the search.
  await page.locator('.home-actions').getByRole('button', { name: 'Record Risk', exact: true }).waitFor()
  // RSK-10: the question, once Git storage and the risks file are read and the name is known.
  await question(page).waitFor()
  assert.match(await text(question(page).locator('.eyebrow')), /^RISKS · [A-Z]+ \d{4}$/)
  assert.match(await text(question(page)), /saved to Git storage, and everyone who uses the app sees them with your name/)
  assert.deepEqual(await question(page).locator('.modal-actions button').allInnerTexts(), ['Not now', 'No risks this month', 'Record a risk'])
  await shot(page, 'risk-question')
  // RSK-11: Not now — no answer; asked again at the next open.
  await question(page).getByRole('button', { name: 'Not now' }).click()
  await question(page).waitFor({ state: 'detached' })
  assert.equal(await mark(page), null)
  await reload(page)
  await question(page).waitFor()
  // No risks this month: answered, in this browser only.
  await question(page).getByRole('button', { name: 'No risks this month' }).click()
  await question(page).waitFor({ state: 'detached' })
  assert.deepEqual(JSON.parse(await mark(page)), { schema: 1, people: { [tia.uniqueName]: month() } })
  assert.equal(risksOf(gh), null, 'nothing is written to Git for "No risks"')
  await reload(page)
  let dialog = await openRecord(page)
  // RSK-03: with no risk recorded yet the Risk line is a plain text line, without a list.
  assert.equal(await dialog.getByRole('combobox', { name: 'Risk 1: title' }).count(), 0)
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await dialog.waitFor({ state: 'detached' })
  assert.equal(await question(page).count(), 0, 'answered for the month: not asked again')

  // A new month (the mark gone): asked again; Record a risk opens the pop-up.
  await page.evaluate(() => localStorage.removeItem('demand-planning-risk-asked-v1'))
  await reload(page)
  await question(page).waitFor()
  await question(page).getByRole('button', { name: 'Record a risk' }).click()
  dialog = popup(page)
  await dialog.waitFor()
  assert.equal(await question(page).count(), 0)
  assert.equal(await text(dialog.locator('.eyebrow')), 'RISKS · RECORD')
  // REC-03: the pop-up records only — no tabs, and the link to the page Risks.
  assert.equal(await dialog.getByRole('tablist').count(), 0)
  await dialog.getByRole('button', { name: 'See all risks →' }).waitFor()
  // RSK-02: Save to Git is disabled, with the reason as visible text, while the Risk line is empty.
  const save = dialog.getByRole('button', { name: 'Save to Git' })
  assert.equal(await save.isDisabled(), true)
  assert.equal(await text(dialog.locator('.risk-actions .write-blocked')), 'The risk has no title.')
  await dialog.getByRole('textbox', { name: 'Risk 1: title' }).fill('Supplier delivers the lab rig late')
  await dialog.getByRole('textbox', { name: 'Risk 1: description' }).fill('The supplier announced two more weeks; the rig is needed for the verification.')
  // RSK-04: the Features as "#id title", those assigned to the person first; nothing chosen at the start.
  await dialog.getByRole('button', { name: 'Risk 1: Features: None' }).click()
  const features = dialog.getByRole('group', { name: 'Risk 1: Features' })
  assert.deepEqual((await features.locator('label').allInnerTexts()).map((line) => line.trim()), ['#205 Lab rig upgrade', '#207 Sample tracking labels', '#206 Fixture library refresh'])
  assert.equal(await features.getByRole('checkbox', { checked: true }).count(), 0)
  await features.getByLabel('#205 Lab rig upgrade').check()
  await features.getByLabel('#206 Fixture library refresh').check()
  await page.keyboard.press('Escape')
  await dialog.getByRole('button', { name: 'Risk 1: Features: 2 selected' }).waitFor()
  // ＋ Add another risk: a second block, which keeps Save to Git disabled until it has a title or is removed.
  await dialog.getByRole('button', { name: '＋ Add another risk' }).click()
  assert.equal(await text(dialog.locator('.risk-actions .write-blocked')), 'Risk 2 has no title.')
  await dialog.getByRole('button', { name: 'Remove risk 2' }).click()
  assert.equal(await dialog.locator('.risk-actions .write-blocked').count(), 0)
  await shot(page, 'risk-record')
  await save.click()
  // RSK-06: the pop-up closes once the write succeeded; the file holds the risk with the display name.
  await dialog.waitFor({ state: 'detached' })
  const risks = risksOf(gh)
  assert.equal(risks.length, 1)
  const { id, at, ...saved } = risks[0]
  assert.match(id, /^r-[a-z0-9]{12}$/)
  assert.match(at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/)
  assert.deepEqual(saved, { title: 'Supplier delivers the lab rig late', description: 'The supplier announced two more weeks; the rig is needed for the verification.', features: [{ id: 205, title: 'Lab rig upgrade' }, { id: 206, title: 'Fixture library refresh' }], by: 'Tia Member', status: 'open' })
  assert.doesNotMatch(gh.files()['risks/risks.json'], /@|test-token/, 'no e-mail address and no token in the file')
  const write = gh.writes.filter((write) => !write.paths.some((path) => path.endsWith('-history.json'))).at(-1)
  assert.deepEqual(write.paths, ['risks/risks.json'])
  assert.match(write.message, /^Risks: 1 recorded by Tia Member \[saved /)
  // RSK-11: a saved risk answers the month.
  assert.deepEqual(JSON.parse(await mark(page)), { schema: 1, people: { [tia.uniqueName]: month() } })
  // RSK-06: nothing is written to Azure DevOps.
  assert.deepEqual(calls.filter((call) => !/^(GET|POST \S*\/_apis\/wit\/(wiql|workitemsbatch)$)/.test(call)), [])

  // RSK-03: at the next open the title is a suggestion, with how many risks use it; the list ends with Other.
  await reload(page)
  dialog = await openRecord(page)
  const title = dialog.getByRole('combobox', { name: 'Risk 1: title' })
  await title.click()
  const list = dialog.getByRole('listbox', { name: 'Recorded risk titles' })
  assert.deepEqual((await list.getByRole('option').allInnerTexts()).map((line) => line.replace(/\s+/g, ' ').trim()), ['Supplier delivers the lab rig late 1 risk', 'Other — type your own'])
  // Typing narrows to the suggestions that hold every word typed; the text typed is the title.
  await title.fill('rig supplier')
  assert.equal(await list.getByRole('option').count(), 2)
  await title.fill('budget overrun')
  assert.deepEqual(await list.getByRole('option').allInnerTexts(), ['Other — type your own'])
  await shot(page, 'risk-suggestions')
  await list.getByRole('option', { name: 'Other — type your own' }).click()
  await list.waitFor({ state: 'detached' })
  assert.equal(await title.inputValue(), 'budget overrun')
  // ↓ opens the list again, ↓ Enter puts a suggestion's title in the field; Escape closes the list, not the pop-up.
  await page.mouse.move(0, 0) // off the list, so only the keyboard marks a line
  await title.fill('')
  await title.press('ArrowDown')
  await title.press('Enter')
  assert.equal(await title.inputValue(), 'Supplier delivers the lab rig late')
  await title.press('ArrowDown')
  await list.waitFor()
  await title.press('Escape')
  await list.waitFor({ state: 'detached' })
  assert.equal(await dialog.count(), 1)
  assert.equal(await title.inputValue(), 'Supplier delivers the lab rig late')
  // RSK-02, REC-03: See all risks with text in a block asks first, naming what would be lost, then opens the page.
  await dialog.getByRole('button', { name: 'See all risks →' }).click()
  const discard = page.getByRole('dialog', { name: 'Discard the risk you typed?' })
  await discard.waitFor()
  assert.match(await text(discard), /“Supplier delivers the lab rig late”/)
  await discard.getByRole('button', { name: 'Discard changes' }).click()
  await dialog.waitFor({ state: 'detached' })
  // RSK-08, RSK-09, REC-01: the page Risks — the risk with who recorded it; the recorder has Change…, Close and Remove….
  const panel = page.locator('.table-panel', { has: page.locator('.record-count') })
  await panel.waitFor()
  assert.equal(await text(page.locator('header.topbar h1')), 'Risks')
  assert.equal(await text(panel.locator('.record-count')), '1 of 1 risks · 1 open')
  const row = panel.locator('tbody tr', { hasText: 'Supplier delivers the lab rig late' })
  await row.waitFor()
  const cells = (await row.locator('td').allInnerTexts()).map((cell) => cell.replace(/\s+/g, ' ').trim())
  // RCF-11: the columns in the order of the fields (Status after Features), then Recorded by and Recorded.
  assert.deepEqual(cells.slice(0, 5), ['Supplier delivers the lab rig late', 'The supplier announced two more weeks; the rig is needed for the verification.', 'Lab rig upgrade, Fixture library refresh', 'Open', 'Tia Member'])
  assert.deepEqual(await row.getByRole('button').allInnerTexts(), ['Change…', 'Close', 'Remove…'])
  await shot(page, 'risk-all')
  assert.equal(await question(page).count(), 0, 'a saved risk answered the month')
  assert.deepEqual(errors, [])
  await context.close()

  // Tom Owner (Tool Owner: "Risks: change, close, reopen and remove anyone's risk", REC-05) sees everyone's risks on the
  // page Risks: Change…, Close and Remove… on Tia's.
  const second = await open(gh, tom.uniqueName, { riskQuestion: false })
  const theirs = await openRecordsPage(second.page, 'Risks')
  const other = theirs.locator('tbody tr', { hasText: 'Supplier delivers the lab rig late' })
  assert.match(await text(other), /Tia Member/)
  assert.deepEqual(await other.getByRole('button').allInnerTexts(), ['↑', '↓', 'Change…', 'Close', 'Remove…'], 'a manager also has ↑ ↓ (REC-11)')
  await other.getByRole('button', { name: 'Close Supplier delivers the lab rig late' }).click()
  await until(() => risksOf(gh)[0].status === 'closed', 'the closed risk in Git')
  assert.equal(risksOf(gh)[0].closedBy, 'Tom Owner')
  assert.match(gh.writes.filter((write) => !write.paths.some((path) => path.endsWith('-history.json'))).at(-1).message, /^Risks: 1 closed by Tom Owner \[saved /)
  await theirs.locator('.record-count', { hasText: '1 of 1 risks · 0 open' }).waitFor()
  assert.match(await text(other), /Closed .* by Tom Owner/)
  assert.deepEqual(await other.getByRole('button').allInnerTexts(), ['↑', '↓', 'Change…', 'Reopen', 'Remove…'])
  assert.deepEqual(second.errors, [])
  await second.context.close()
})
