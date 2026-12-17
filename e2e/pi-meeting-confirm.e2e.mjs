import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { loadSample, meetingConfirm, navigate, openPage, startApp, text } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'
import { builtInFormSetup, serializePiFormSetup } from '../src/piReviewSetup.ts'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'

// The confirmation of the Agenda and the groups before the full PI Review Meeting is built (PIR-234…PIR-238; TC-PIR-332
// UAT, TC-PIR-327…TC-PIR-331) against a mocked GitHub (access.json, pi-review-form.json with one group) and a fake
// dev.azure.com dated around today. Rita Gomez is the Scrum Master ("PI Review: set up the review form", the whole deck);
// Ken Ito is a Team Member (his slides only). Feature 211 is now in PI 2027.1, its history shows PI 2026.4: a moved
// Feature, read before the counts (its read is held until the step has checked the loading line). Synthetic data only;
// every step waits for what it needs, never for a time (CI-12).
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const dayFromToday = (offset) => { const now = new Date(); return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset)).toISOString().slice(0, 10) }
const start = dayFromToday(-65)
const rita = { displayName: 'Rita Gomez', uniqueName: 'rita.gomez@example.com' }, ken = { displayName: 'Ken Ito', uniqueName: 'ken.ito@example.com' }
const raw = (id, type, title, iterationPath, parent, assignee = rita) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Project', 'System.WorkItemType': type, 'System.Title': title, 'System.State': 'Active', 'System.AreaPath': 'Project\\Quality', 'System.IterationPath': iterationPath, ...(parent ? { 'System.Parent': parent } : {}), 'System.AssignedTo': assignee, 'System.ChangedDate': '2026-12-01T10:00:00Z' } })
const world = () => [raw(100, 'Epic', 'DP releases', 'Project'), raw(110, 'Epic', 'Lab methods', 'Project'),
  raw(201, 'Feature', 'Lab rig upgrade', 'Project\\PI 2026.4', 100), raw(202, 'Feature', 'Supplier audit pack', 'Project\\PI 2026.4', 100, ken),
  raw(203, 'Feature', 'Method transfer', 'Project\\PI 2026.4', 110), raw(211, 'Feature', 'Fixture library refresh', 'Project\\PI 2027.1', 100)]
const span = (from, to) => ({ startDate: `${from}T00:00:00Z`, finishDate: `${to}T00:00:00Z` })
const node = (path, children = [], attributes) => ({ name: path.split('\\').at(-1) || 'Project', path: `\\Project\\Iteration${path ? `\\${path}` : ''}`, ...(attributes ? { attributes } : {}), children })
const tree = () => node('', [
  node('PI 2026.3', [], span(dayFromToday(-160), dayFromToday(-66))),
  node('PI 2026.4', [node('PI 2026.4\\Sprint 1', [], span(start, dayFromToday(-30))), node('PI 2026.4\\Sprint 2', [], span(dayFromToday(-29), dayFromToday(25)))]),
  node('PI 2027.1', [], span(dayFromToday(26), dayFromToday(115))),
])
const history = { 211: { value: [{ fields: { 'System.IterationPath': { newValue: 'Project\\PI 2026.4\\Sprint 2' } } }, { fields: { 'System.IterationPath': { oldValue: 'Project\\PI 2026.4\\Sprint 2', newValue: 'Project\\PI 2027.1' } } }] } }
function fakeAzure(state) {
  return async (route) => {
    const request = route.request(), url = new URL(request.url()), path = decodeURIComponent(url.pathname)
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Project\\Quality', includeChildren: true }] })
    if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: [{ target: { id: 100 } }, { target: { id: 110 } }] })
    if (path.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: state.world.filter((item) => ids.includes(item.id)) }) }
    if (path.endsWith('/_apis/wit/wiql')) {
      const query = JSON.parse(request.postData() ?? '{}').query ?? ''
      const parents = (/\[System\.Parent\] IN \(([\d,]+)\)/.exec(query)?.[1] ?? '').split(',').map(Number), after = Number(/\[System\.Id\] > (\d+)/.exec(query)?.[1] ?? 0)
      return json({ workItems: state.world.filter((item) => parents.includes(item.fields['System.Parent']) && item.id > after).map((item) => ({ id: item.id })) })
    }
    if (path.endsWith('/_apis/work/teamsettings/iterations')) return json({ value: [] })
    if (path.endsWith('/_apis/wit/classificationnodes/iterations')) return json(tree())
    if (/\/teams\/[^/]+\/members/.test(path)) return json({ value: [] })
    const updates = /\/_apis\/wit\/workItems\/(\d+)\/updates$/i.exec(path)
    if (updates) {
      const id = Number(updates[1])
      state.updates.push(id)
      if (id === 211) await state.gate
      return json(history[id] ?? { value: [] })
    }
    const found = /\/_apis\/wit\/workItems\/(\d+)\/comments$/.exec(path)
    if (found) { state.reads.push(Number(found[1])); return json({ comments: [], count: 0 }) }
    return json({ value: [] })
  }
}
const policy = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.roles['Team Member'].areas.push('insights'); if (!value.roles['Scrum Master'].areas.includes('insights')) value.roles['Scrum Master'].areas.push('insights'); value.members = { 'rita.gomez@example.com': ['Scrum Master'] }; return serializeAccess(value) }
const checked = () => JSON.stringify({ schema: 1, kind: 'pi-review-checked', lastCheck: { at: new Date().toISOString() }, features: {} })
const formFile = (extra = {}) => serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start, meeting: { ...defaultMeetingSettings(), teams: [{ name: 'Platform', short: 'PLS', epics: [100] }], agenda: 'Teams presenting in PI {PI} for {team}', ...extra } })
async function open(gh, email = 'rita.gomez@example.com', { held = false } = {}) {
  let release = () => undefined
  const state = { world: world(), reads: [], updates: [], gate: held ? new Promise((resolve) => { release = resolve }) : Promise.resolve() }
  const profile = { id: 'tw-pic', url: 'https://dev.azure.com/example/Project/_backlogs/backlog/Team%20A/Features', reason: 'Time Writing', token: 'x'.repeat(52), role: 'time-tracking', creatorEmail: email }
  const { page, context, errors } = await openPage(app, { width: 1440, height: 900, init: ({ connection, mail }) => {
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify([connection]))
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', mail)
  }, initArg: { connection: profile, mail: email } })
  await page.emulateMedia({ colorScheme: 'light' })
  await context.route('https://api.github.com/**', gh.route)
  await context.route('https://dev.azure.com/**', fakeAzure(state))
  const guide = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(guide, () => guide.getByRole('button', { name: 'Close', exact: true }).last().click())
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  return { page, context, errors, state, release: () => release() }
}
const cells = (dialog) => dialog.locator('table[aria-label="Teams"] tbody tr').evaluateAll((rows) => rows.map((row) => [...row.cells].map((cell) => cell.textContent.replace(/\s+/g, ' ').trim()).join(' | ')))
async function jobs(page) {
  await page.locator('.jobs-button').click()
  const panel = page.getByRole('dialog', { name: 'Background jobs' })
  await panel.waitFor()
  return panel
}

test('TC-PIR-332: the Scrum Master clicks Conduct PI Meeting, waits for the moved Features, checks the Agenda and the groups, cancels (nothing built), edits a group (the pop-up shows it) and continues — the build does not read the history again', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': formFile(), 'pi-review/discussions/checked.json': checked() } })
  const { page, context, errors, state, release } = await open(gh, 'rita.gomez@example.com', { held: true })
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/203"]').waitFor()
  const button = page.getByRole('button', { name: 'Conduct PI Meeting', exact: true })
  const readsBefore = state.reads.length
  await button.click()
  const dialog = meetingConfirm(page)
  await dialog.waitFor()
  assert.equal(await text(dialog.locator('.modal-heading')), 'PI REVIEW · MEETING Check the Agenda and the teams of PI 2026.4 ×')
  // TC-PIR-331 (PIR-238): the moved Features are read first — the loading line, Continue disabled with the reason.
  await dialog.getByRole('status').filter({ hasText: /^Reading the moved Features of PI 2026\.4… \d+ of 1$/ }).waitFor()
  const go = dialog.getByRole('button', { name: 'Continue', exact: true })
  assert.equal(await go.isDisabled(), true)
  await dialog.getByText('The moved Features of PI 2026.4 are still being read.').waitFor()
  assert.deepEqual(state.updates, [211])
  release()
  // TC-PIR-328 (PIR-235): the Agenda sentence filled, the groups with their Epics and Features (the moved 211 counted).
  await dialog.locator('table[aria-label="Teams"]').waitFor()
  await dialog.getByText('Teams presenting in PI 2026.4 for Project', { exact: true }).waitFor()
  assert.deepEqual(await cells(dialog), ['1 | Platform (PLS) | DP releases (#100) | 3', 'Last | General / Misc | every Epic in no team | not included in the meeting (General / Misc is off)'])
  // PIR-276: the confirmation names what the meeting leaves out.
  assert.match(await text(dialog.locator('.pir-confirm-left')), /^Not included in the meeting: 1 Feature, 0 people$/)
  assert.deepEqual(await dialog.locator('table[aria-label="Teams"] th').evaluateAll((heads) => heads.map((head) => head.textContent)), ['Order', 'Team', 'Epics', 'Features in PI 2026.4'])
  assert.equal(await text(dialog.locator('.pir-confirm-list')), 'Lab methods (#110): 1 Feature')
  assert.equal(await go.isDisabled(), false)
  // TC-PIR-330 (PIR-237): Cancel builds nothing, no Background jobs entry, no Discussion read; the focus is back on the button.
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
  await page.locator('button:focus', { hasText: 'Conduct PI Meeting' }).waitFor()
  assert.equal(state.reads.length, readsBefore)
  const panel = await jobs(page)
  assert.equal(await panel.locator('li.job', { hasText: 'PI Review Meeting · PI 2026.4' }).count(), 0)
  await panel.getByRole('button', { name: 'Close', exact: true }).click()
  await panel.waitFor({ state: 'detached' })
  // Again: the history is in memory — no loading line, no new request.
  await button.click()
  await dialog.locator('table[aria-label="Teams"]').waitFor()
  assert.deepEqual(state.updates, [211])
  // Edit teams… opens the existing editor; rename the group and Save to Git: the pop-up shows the new name.
  await dialog.getByRole('button', { name: 'Edit teams…', exact: true }).click()
  const editor = page.getByRole('dialog', { name: 'Edit the teams' })
  await editor.getByRole('button', { name: 'Edit Platform', exact: true }).click()
  const group = page.getByRole('dialog', { name: 'Edit Platform' })
  await group.getByLabel('Name', { exact: true }).fill('Platform Services')
  await group.getByRole('button', { name: 'Update team', exact: true }).click()
  await group.waitFor({ state: 'detached' })
  await editor.getByRole('button', { name: 'Save to Git', exact: true }).click()
  await editor.waitFor({ state: 'detached' })
  await dialog.locator('table[aria-label="Teams"] td', { hasText: 'Platform Services (PLS)' }).waitFor()
  assert.match(gh.writes.at(-1).message, /^PI Review Meeting presentation: /)
  assert.equal(JSON.parse(gh.read('pi-review-form.json')).meeting.teams[0].name, 'Platform Services')
  // Continue: the HTML deck is built; its history read of 211 is not repeated (the previous PI's candidates may be read).
  const [download] = await Promise.all([page.waitForEvent('download'), go.click()])
  assert.match(download.suggestedFilename(), /^PI-Review-Meeting-PI-2026\.4-.+\.html$/)
  await dialog.waitFor({ state: 'detached' })
  assert.equal(state.updates.filter((id) => id === 211).length, 1, 'the moved Feature’s history is read once')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-PIR-330: Download .pptx and Open PI Meeting (whole deck) go through the pop-up and Continue runs exactly the clicked action; Escape builds nothing', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': formFile(), 'pi-review/discussions/checked.json': checked() } })
  const { page, context, errors } = await open(gh)
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/203"]').waitFor()
  const dialog = meetingConfirm(page)
  // Escape closes it, nothing built, the focus back on Open PI Meeting.
  const opener = page.getByRole('button', { name: 'Open PI Meeting', exact: true })
  await opener.click()
  await dialog.locator('table[aria-label="Teams"]').waitFor()
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'detached' })
  await page.locator('button:focus', { hasText: 'Open PI Meeting' }).waitFor()
  assert.equal(await page.getByRole('dialog', { name: /^PI Review Meeting — PI 2026\.4 · / }).count(), 0)
  // Download .pptx → Continue: a .pptx, not the HTML file.
  await page.getByRole('button', { name: 'Download .pptx', exact: true }).click()
  const go = dialog.getByRole('button', { name: 'Continue', exact: true })
  await dialog.locator('table[aria-label="Teams"]').waitFor()
  const [pptx] = await Promise.all([page.waitForEvent('download'), go.click()])
  assert.match(pptx.suggestedFilename(), /\.pptx$/)
  // Open PI Meeting → Continue: the deck on screen.
  await opener.click()
  await dialog.locator('table[aria-label="Teams"]').waitFor()
  await go.click()
  const deck = page.getByRole('dialog', { name: /^PI Review Meeting — PI 2026\.4 · / })
  await deck.locator('.pir-deck-slide').waitFor()
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-PIR-380: General / Misc is not in the meeting by default — the pop-up says what is left out; the Scrum Master ticks Include General / Misc in Edit groups…, saves, and the Features are counted again', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': formFile(), 'pi-review/discussions/checked.json': checked() } })
  const { page, context, errors } = await open(gh)
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/203"]').waitFor()
  // PIR-278 (TC-PIR-377): the deck leaves General / Misc out, the Summary keeps counting its Features — read before and after.
  const sections = page.getByRole('tablist', { name: 'PI Review sections' })
  const summary = async () => { await sections.getByRole('tab', { name: 'Summary', exact: true }).click(); await page.locator('main .metric-grid article').first().waitFor(); return (await page.locator('main .metric-grid article').allInnerTexts()).map((tile) => tile.replace(/\s+/g, ' ').trim()) }
  const before = await summary()
  await sections.getByRole('tab', { name: 'Features', exact: true }).click()
  await page.getByRole('button', { name: 'Conduct PI Meeting', exact: true }).click()
  const dialog = meetingConfirm(page)
  await dialog.locator('table[aria-label="Teams"]').waitFor()
  await dialog.locator('.pir-confirm-left').waitFor()
  assert.match(await text(dialog.locator('.pir-confirm-left')), /^Not included in the meeting: \d Features?, \d (person|people)$/)
  await dialog.getByRole('button', { name: 'Edit teams…', exact: true }).click()
  const editor = page.getByRole('dialog', { name: 'Edit the teams' })
  await editor.getByRole('button', { name: 'Edit General / Misc', exact: true }).click()
  const general = page.getByRole('dialog', { name: 'Edit General / Misc' })
  const box = general.getByRole('checkbox', { name: 'Include General / Misc in the PI Review Meeting' })
  assert.equal(await box.isChecked(), false, 'unticked by default')
  await box.check()
  await general.getByRole('button', { name: 'Update team', exact: true }).click()
  await general.waitFor({ state: 'detached' })
  await editor.getByRole('button', { name: 'Save to Git', exact: true }).click()
  await editor.waitFor({ state: 'detached' })
  assert.equal(JSON.parse(gh.read('pi-review-form.json')).meeting.general.include, true)
  await dialog.locator('tr.pir-general-row td.num', { hasText: /^1$/ }).waitFor()
  assert.equal(await dialog.locator('.pir-confirm-left').count(), 0)
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
  assert.deepEqual(await summary(), before, 'the Summary counts the same Features whether or not the deck includes General / Misc (PIR-278)')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-PIR-327: a Team Member’s Open PI Meeting (own slides only) is built at the click — no pop-up and no history read before the build', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': formFile(), 'pi-review/discussions/checked.json': checked() } })
  const { page, context, errors, state } = await open(gh, 'ken.ito@example.com')
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/202"]').waitFor()
  assert.equal(await page.getByRole('button', { name: 'Conduct PI Meeting' }).count(), 0)
  await page.getByRole('button', { name: 'Open PI Meeting', exact: true }).click()
  const deck = page.getByRole('dialog', { name: /^PI Review Meeting — PI 2026\.4 · / })
  await deck.locator('.pir-deck-slide').waitFor()
  assert.equal(await meetingConfirm(page).count(), 0, 'no confirmation for a scoped deck')
  assert.deepEqual(state.updates, [], 'no history read: 211 is not in his scope')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-PIR-329: with the synthetic sample the pop-up still opens — without groups it says there is no Agenda; Edit groups… is disabled with the reason shown; Continue builds', async () => {
  const { page, context, errors } = await openPage(app, { roles: 'Tool Owner' })
  await loadSample(page)
  await navigate(page, 'PI Review')
  await page.getByRole('button', { name: 'Conduct PI Meeting', exact: true }).click()
  const dialog = meetingConfirm(page)
  await dialog.getByText('No teams are set up: the meeting has no Agenda slide, no team dividers and no Features per team slide.').waitFor()
  const edit = dialog.getByRole('button', { name: 'Edit teams…', exact: true })
  assert.equal(await edit.isDisabled(), true)
  await dialog.getByText('Synthetic sample data is loaded: the PI Review form is not saved to Git. Fetch your data first.').waitFor()
  assert.equal(await dialog.locator('table[aria-label="Teams"]').count(), 0)
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Continue', exact: true }).click()])
  assert.match(download.suggestedFilename(), /\.html$/)
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-PIR-328: hostile markup in a group name and the Agenda sentence is shown as text in the pop-up — no element made, no handler run', async () => {
  const hostile = '<img src=x onerror="window.__ran=1">'
  const form = serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start, meeting: { ...defaultMeetingSettings(), teams: [{ name: `Ops ${hostile}`.slice(0, 60), short: '', epics: [100] }], agenda: `Agenda ${hostile}` } })
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': form, 'pi-review/discussions/checked.json': checked() } })
  const { page, context, errors } = await open(gh)
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/203"]').waitFor()
  await page.getByRole('button', { name: 'Conduct PI Meeting', exact: true }).click()
  const dialog = meetingConfirm(page)
  await dialog.locator('table[aria-label="Teams"]').waitFor()
  await dialog.getByText(`Agenda ${hostile}`, { exact: true }).waitFor()
  assert.ok((await text(dialog.locator('table[aria-label="Teams"]'))).includes(`Ops ${hostile}`.slice(0, 60)))
  assert.equal(await dialog.locator('img').count(), 0)
  assert.equal(await page.evaluate(() => window.__ran), undefined)
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  assert.deepEqual(errors, [])
  await context.close()
})

// PIR-280 (TC-PIR-384, UAT; TC-PIR-383 at L1): the tick "Show the counts on team dividers" in the Conduct PI Meeting pop-up,
// saved by Continue. Rita Gomez (Scrum Master) ticks it, Cancel changes nothing, Continue saves it first and builds the deck
// with the four counts on the group divider (Sections per person shown in the setup).
const showTeam = () => serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start, meeting: { ...defaultMeetingSettings(), hiddenSlides: [], teams: [{ name: 'Platform', short: 'PLS', epics: [100] }], agenda: 'Teams presenting in PI {PI} for {team}' } })
test('TC-PIR-384: the Scrum Master ticks "Show the counts on group dividers" in the Conduct PI Meeting pop-up — Cancel writes nothing; Continue saves it for everyone first, then the deck’s group divider shows the four counts', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': showTeam(), 'pi-review/discussions/checked.json': checked() } })
  const { page, context, errors } = await open(gh)
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/203"]').waitFor()
  const dialog = meetingConfirm(page)
  const tick = dialog.getByRole('checkbox', { name: 'Show the counts on team dividers' })
  const line = dialog.getByText('Saved for everyone when you continue', { exact: true })
  await page.getByRole('button', { name: 'Conduct PI Meeting', exact: true }).click()
  await dialog.locator('table[aria-label="Teams"]').waitFor()
  await tick.waitFor()
  assert.equal(await tick.isChecked(), false, 'the saved value: off by default')
  assert.equal(await line.count(), 0, 'unchanged: no line')
  assert.equal(await dialog.getByText(/^The sections per person are hidden in the Slides list/).count(), 0, 'Sections per person are shown here')
  const writes = gh.writes.length
  // Cancel after ticking: nothing is written, the pop-up opens again unticked.
  await tick.check()
  await line.waitFor()
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
  assert.equal(gh.writes.length, writes, 'Cancel writes nothing')
  assert.equal(JSON.parse(gh.read('pi-review-form.json')).meeting.groupDividerCounts, undefined)
  await page.getByRole('button', { name: 'Conduct PI Meeting', exact: true }).click()
  await dialog.locator('table[aria-label="Teams"]').waitFor()
  assert.equal(await tick.isChecked(), false, 'the choice was discarded')
  // Unticking again clears the line; Escape also writes nothing.
  await tick.check()
  await line.waitFor()
  await tick.uncheck()
  await line.waitFor({ state: 'detached' })
  await tick.check()
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'detached' })
  assert.equal(gh.writes.length, writes, 'Escape writes nothing')
  // Tick, Continue: saved first (one commit, the editor’s message), then the deck is built with the saved value.
  await page.getByRole('button', { name: 'Conduct PI Meeting', exact: true }).click()
  await dialog.locator('table[aria-label="Teams"]').waitFor()
  await tick.check()
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Continue', exact: true }).click()])
  await dialog.waitFor({ state: 'detached' })
  assert.equal(JSON.parse(gh.read('pi-review-form.json')).meeting.groupDividerCounts, true)
  const setup = gh.writes.filter((write) => write.paths?.includes('pi-review-form.json'))
  assert.equal(setup.length, 1, 'one commit of the setup')
  assert.match(setup[0].message, /^PI Review Meeting presentation: counts on team dividers \[saved .+\] \[by Rita Gomez <rita\.gomez@example\.com>\]$/, 'the editor’s message, by name')
  const html = await readFile(await download.path(), 'utf8')
  // The divider's own slide (not the rest of the deck): its tiles hold the four counts — the build saw the saved value.
  const divider = /<section\b(?:(?!<\/section>)[\s\S])*TEAM · 1 OF 1(?:(?!<\/section>)[\s\S])*<\/section>/.exec(html)?.[0] ?? ''
  assert.ok(divider, 'the group divider is in the deck')
  assert.ok(divider.includes('<dl class="tiles'), 'the divider has the count tiles')
  for (const count of ['In the PI', 'Created during the PI', 'Closed', 'Carried forward']) assert.ok(divider.includes(`>${count}</dt>`), `the divider shows ${count}`)
  // Read back: the pop-up now shows it ticked, with no pending line.
  await page.getByRole('button', { name: 'Conduct PI Meeting', exact: true }).click()
  await dialog.locator('table[aria-label="Teams"]').waitFor()
  await tick.waitFor()
  assert.equal(await tick.isChecked(), true)
  assert.equal(await line.count(), 0)
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-PIR-384: with Sections per person hidden (the default) the pop-up says the deck has no group dividers; the tick stays usable', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': formFile({ hiddenSlides: [...defaultMeetingSettings().hiddenSlides, 'group-flow'] }), 'pi-review/discussions/checked.json': checked() } })
  const { page, context, errors } = await open(gh)
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/203"]').waitFor()
  await page.getByRole('button', { name: 'Conduct PI Meeting', exact: true }).click()
  const dialog = meetingConfirm(page)
  await dialog.locator('table[aria-label="Teams"]').waitFor()
  // PIR-283: the note only when both Team dividers and Releases per team and Sections per person are hidden.
  await dialog.getByText('The team dividers are hidden in the Slides list (Edit meeting presentation…).', { exact: true }).waitFor()
  assert.equal(await dialog.getByRole('checkbox', { name: 'Show the counts on team dividers' }).isEnabled(), true)
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  assert.deepEqual(errors, [])
  await context.close()
})
