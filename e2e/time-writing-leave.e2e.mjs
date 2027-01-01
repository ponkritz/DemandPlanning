import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { seedState } from '../src/seed.ts'
import { defaultCapacitySettings } from '../src/capacity.ts'
import { tourSteps } from '../src/guidedTour.ts'
import { navigate, openPage, profileItem, startApp, text } from './helpers.mjs'

// Time Writing — leaving with unsaved changes (ACT-45…ACT-51; TC-ACT-38 UAT, TC-ACT-40…TC-ACT-45). Against the mocked
// dev.azure.com of time-writing-row-lock.e2e.mjs (it records every POST and PATCH and can hold one write until the test
// lets it go, or refuse it): with the Unsaved changes tile shown, a menu click, the profile menu, Search the app, View
// as, the header's Month, the Person picker and Take the tour first ask "Discard the unsaved Time Writing changes?" —
// Keep editing, Escape and × change nothing, Discard changes clears what was typed and then does what was asked for;
// without the tile nothing is asked. Another month or person starts empty, and a save held in one month neither locks
// nor marks a row in another. A reload with unsaved hours raises the browser's own leave dialog. A write that fails
// after Discard changes leaves nothing typed and is named in Background jobs. Lea Lead has three work month Tasks, a
// PTO month Task, a suggestion (Audit trail — the same row key in every month) and leave rows to add; Sam Tester has
// one month Task. Synthetic data only; every step waits for a dialog, a row or a request, never on time. The Actual (h)
// fields are used throughout: Planned (h) is read-only after the month's planning lock.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const now = new Date()
const label = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const me = 'lead@example.com', absence = defaultCapacitySettings.absenceEpicId
const done = 'Microsoft.VSTS.Scheduling.CompletedWork', planned = 'Microsoft.VSTS.Scheduling.OriginalEstimate'
const raw = (id, type, title, parent, who, fields = {}, state = 'Active') => ({ id, rev: 1, fields: { 'System.TeamProject': 'Quality', 'System.WorkItemType': type, 'System.Title': title, 'System.State': state, 'System.AreaPath': 'Quality', 'System.IterationPath': 'Quality\\PI 1', ...(parent ? { 'System.Parent': parent } : {}), ...(who ? { 'System.AssignedTo': { displayName: 'Lea Lead', uniqueName: who } } : {}), ...fields } })
const sam = { 'System.AssignedTo': { displayName: 'Sam Tester', uniqueName: 'sam@example.com' } }
const hours = (plan, actual) => ({ [planned]: plan, ...(actual != null ? { [done]: actual } : {}) })
// Every item is Active, so saving hours sets no State (ACT-24) and a save of hours is one PATCH for each Task.
const worldOf = () => [
  raw(100, 'Epic', 'Quality stream'),
  raw(200, 'Feature', 'Core platform', 100, me), raw(201, 'User Story', 'Core platform - Time Writing', 200, me), raw(202, 'Task', `${label} | Core platform`, 201, me, hours(40, 2)),
  raw(300, 'Feature', 'Lab tools', 100, me), raw(301, 'User Story', 'Lab tools - Time Writing', 300, me), raw(302, 'Task', `${label} | Lab tools`, 301, me, hours(16)),
  // A Feature of mine with its Time Writing story and no month Task: under Suggested missing items.
  raw(400, 'Feature', 'Audit trail', 100, me), raw(401, 'User Story', 'Audit trail - Time Writing', 400, me),
  raw(500, 'Feature', 'Data review', 100, me), raw(501, 'User Story', 'Data review - Time Writing', 500, me), raw(502, 'Task', `${label} | Data review`, 501, me, hours(8)),
  raw(absence, 'Epic', 'Team Holidays and Training'),
  // My leave: a PTO story with its month Task (a row of the block); Sick Leave, Unplanned Leave and Training are rows to add.
  raw(600, 'Feature', 'Lea Lead - Absence', absence, me), raw(601, 'User Story', 'Lea Lead | PTO | Time Writing', 600, me), raw(602, 'Task', `${label} | Lea Lead | PTO | Time Writing`, 601, me, hours(8)),
  // A public holiday of my region: one Task for everyone in the Netherlands, assigned to nobody.
  raw(700, 'Feature', 'Public Holidays - Netherlands', absence), raw(701, 'User Story', 'Public Holidays - Netherlands - Time Writing', 700), raw(703, 'Task', `${label} | Kings Day`, 701, undefined, hours(8)),
  // Another person with a month Task of their own (the Person picker's second name).
  raw(800, 'Feature', 'Sample store', 100, undefined, sam), raw(801, 'User Story', 'Sample store - Time Writing', 800, undefined, sam), raw(802, 'Task', `${label} | Sample store`, 801, undefined, { ...sam, ...hours(24, 3) }),
]
// A failure guard, not a wait: a held request that never arrives fails the test instead of hanging it.
const within = (promise, what) => { let timer; return Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`${what} did not happen within 60 s`)), 60000) })]).finally(() => clearTimeout(timer)) }
function fakeAzure() {
  const world = worldOf(), patches = [], posts = []
  let nextId = 900, held = null
  const state = { fail: null }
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
    // A write: recorded when it arrives, held when the test asked for it, refused when the test said so.
    const write = async (entry) => {
      if (held?.match(entry)) { const gate = held; held = null; gate.arrive(); await gate.opened }
      const status = state.fail?.(entry)
      if (status) { await json({ message: 'TF401320: mocked refusal of this write.' }, status); return false }
      return true
    }
    const create = /\/_apis\/wit\/workitems\/\$(.+)$/.exec(path)
    if (create && method === 'POST') {
      const body = JSON.parse(request.postData() ?? '[]'), field = (name) => body.find((entry) => entry.path === `/fields/${name}`)?.value
      if (url.searchParams.get('validateOnly') === 'true') return json({ id: -1, fields: {} })
      const entry = { method, type: create[1], title: field('System.Title'), body }
      posts.push(entry)
      if (!await write(entry)) return
      const parent = Number(/\/workItems\/(\d+)$/.exec(body.find((item) => item.path === '/relations/-')?.value?.url ?? '')?.[1])
      const item = raw(nextId += 1, create[1], field('System.Title'), parent, field('System.AssignedTo'), { ...(field('System.Tags') ? { 'System.Tags': field('System.Tags') } : {}), ...(field(planned) != null ? { [planned]: field(planned) } : {}), ...(field(done) != null ? { [done]: field(done) } : {}), ...(field('System.IterationPath') ? { 'System.IterationPath': field('System.IterationPath') } : {}) }, 'New')
      world.push(item)
      return json(item)
    }
    const single = /\/_apis\/wit\/workitems\/(\d+)$/.exec(path)
    if (single && method === 'PATCH') {
      const item = world.find((entry) => entry.id === Number(single[1])), body = JSON.parse(request.postData() ?? '[]')
      const entry = { method, id: item.id, host: url.hostname, body }
      patches.push(entry)
      if (!await write(entry)) return
      for (const change of body) if (change.path?.startsWith('/fields/')) item.fields[change.path.slice(8)] = change.value
      item.rev += 1
      return json(item)
    }
    if (single) return json(world.find((entry) => entry.id === Number(single[1])) ?? {}, world.some((entry) => entry.id === Number(single[1])) ? 200 : 404)
    return json({ value: [] })
  }
  // Hold the next write that matches until release(); arrived() resolves once Azure DevOps has received it.
  const hold = (match) => {
    let arrive, open
    const arrived = new Promise((resolve) => { arrive = resolve }), opened = new Promise((resolve) => { open = resolve })
    held = { match, arrive, opened }
    return { arrived: () => within(arrived, 'the held request'), release: open }
  }
  return { route, patches, posts, world, hold, state, item: (id) => world.find((entry) => entry.id === id) }
}
// The hours a PATCH wrote, as { CompletedWork, OriginalEstimate }, and whether a write sets hours or a State.
const hoursOf = (patch) => Object.fromEntries(patch.body.filter((entry) => entry.path.startsWith('/fields/Microsoft.VSTS.Scheduling.')).map((entry) => [entry.path.slice(34), entry.value]))
const writesHours = (id) => (entry) => entry.method === 'PATCH' && entry.id === id && entry.body.some((change) => change.path === `/fields/${done}`)
const hourPatches = (azure) => azure.patches.filter((patch) => patch.body.some((entry) => entry.path.startsWith('/fields/Microsoft.VSTS.Scheduling.'))).map((patch) => [patch.id, hoursOf(patch)])
// The next month, as the header's Month control holds it and as the page names it.
const monthKey = (offset) => { const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1)); return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}` }
const monthLabel = (offset) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1)).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const thisMonth = monthKey(0), nextMonth = monthKey(1), nextLabel = monthLabel(1)

const data = { ...seedState, resourceProfiles: { 'Lea Lead': { listed: true, region: 'Netherlands' }, 'Sam Tester': { listed: true, region: 'Netherlands' } }, capacitySettings: { ...defaultCapacitySettings } }
const cloud = { id: 'tw', url: 'https://dev.azure.com/example/Quality/_backlogs/backlog/Team%20A/Epics', token: 'x'.repeat(52), reason: 'Time Writing', role: 'time-tracking', showInMenu: true, creatorEmail: me }

async function openTimeWriting({ width = 1440, height = 1000 } = {}) {
  const azure = fakeAzure()
  const opened = await openPage(app, { width, height, roles: true, init: ({ list, email, data }) => {
    localStorage.setItem('demand-planning-theme', 'light')
    localStorage.setItem('demand-planning-work-email-v1', email)
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(list))
    if (!sessionStorage.getItem('time-writing-leave-fixture')) { localStorage.setItem('demand-planning-mvp-v1', JSON.stringify(data)); sessionStorage.setItem('time-writing-leave-fixture', 'loaded') }
  }, initArg: { list: [cloud], email: me, data } })
  const { page, context } = opened
  await context.route('https://dev.azure.com/**', azure.route)
  const failed = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(failed, () => failed.getByRole('button', { name: 'Close', exact: true }).last().click())
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await navigate(page, 'Time Writing')
  return { ...opened, azure, ...parts(page) }
}
// The parts of the page the scenarios read: the top row with Save, the table, a row by its Task ID or by something in it.
function parts(page) {
  const bar = page.locator('.act-bar'), table = page.locator('.data-table.act-table')
  const rowWith = (inner) => table.locator('tbody tr', { has: inner })
  const taskRow = (id) => rowWith(page.getByRole('link', { name: `#${id}`, exact: true }))
  return {
    bar, table, rowWith, taskRow,
    save: bar.locator('.act-save-top'),
    saveNamed: (name) => bar.getByRole('button', { name, exact: true }),
    line: bar.getByText('A save is running: what you change now is kept and saved with the next Save.', { exact: true }),
    addActivity: bar.getByRole('button', { name: '＋ Add a new activity', exact: true }),
    closeFeatures: bar.getByRole('checkbox', { name: 'Close Features', exact: true }),
    closeTasks: bar.getByRole('checkbox', { name: 'Close Tasks', exact: true }),
    editHoliday: table.getByRole('button', { name: 'Edit the hours of Kings Day', exact: true }),
    tile: page.locator('.metric-grid article', { has: page.locator('span', { hasText: /^Unsaved changes$/ }) }),
    marked: table.locator('tbody tr.act-changed'),
    states: table.locator('tbody .act-row-state'),
    message: page.locator('.content > .act-message, .activities-page > .act-message').first(),
  }
}
const actual = (row) => row.getByRole('textbox', { name: /^Actual hours for / })
const word = (row, state) => row.locator('.act-row-state', { hasText: new RegExp(`^${state}$`) })
// What a row shows of its mark: the class, the word in its small line, and the backgrounds of the cells shown.
const look = (row) => row.evaluate((tr) => ({ marked: tr.classList.contains('act-changed'), word: tr.querySelector('.act-row-state')?.textContent ?? '', backgrounds: [...new Set([...tr.cells].filter((cell) => getComputedStyle(cell).display !== 'none').map((cell) => getComputedStyle(cell).backgroundColor))] }))

// The question (ACT-46), its two buttons, the menu entry of another page and the header's controls.
const title = 'Discard the unsaved Time Writing changes?'
const savingNote = 'A save is still running and goes on in the background. If one of its rows fails after you leave, the hours typed for it are not kept; Background jobs names the row.'
const question = (count, month, cause) => `${count} unsaved change${count === 1 ? '' : 's'} on Time Writing for ${month} ${count === 1 ? 'is' : 'are'} not saved to Azure DevOps. ${cause} discards ${count === 1 ? 'it' : 'them'}.`
function shell(page) {
  const ask = page.getByRole('dialog', { name: title, exact: true })
  const gone = () => ask.waitFor({ state: 'detached' })
  return {
    ask, gone,
    // The question as shown, waited for: its text with the count, the month and the cause.
    asked: async (count, month, cause) => { await ask.waitFor(); await ask.getByText(question(count, month, cause), { exact: true }).waitFor() },
    keep: async () => { await ask.getByRole('button', { name: 'Keep editing', exact: true }).click(); await gone() },
    discard: async () => { await ask.getByRole('button', { name: 'Discard changes', exact: true }).click(); await gone() },
    heading: page.locator('header.topbar h1'),
    onPage: (name) => page.waitForFunction((label) => document.querySelector('header.topbar h1')?.textContent.trim() === label, name),
    other: page.locator('.sidebar nav button', { hasText: 'My dashboard' }).first(),
    month: page.getByRole('textbox', { name: 'Month', exact: true }),
    person: page.getByRole('combobox', { name: 'Person', exact: true }),
    barTitle: (month) => page.locator('.act-bar-title', { hasText: `Your activities for ${month}` }),
    left: () => page.locator('.activities-page').waitFor({ state: 'detached' }),
  }
}
const ticks = (table) => table.locator('tbody input[type=checkbox]:checked')

test('TC-ACT-38: Time Writing — a menu click with unsaved hours asks first: Keep editing keeps them, Discard changes leaves and nothing is typed on return; without unsaved changes nothing is asked', async () => {
  const { page, context, errors, azure, taskRow, save, saveNamed, tile, marked } = await openTimeWriting()
  const { ask, gone, asked, keep, discard, heading, onPage, other, left } = shell(page)
  const a = taskRow(202), b = taskRow(302)
  await saveNamed('Nothing to save').waitFor()
  await a.waitFor()

  // Without unsaved changes (the tile is not shown) the menu click opens the page at once.
  assert.equal(await tile.count(), 0)
  await other.click()
  await left()
  await onPage('My dashboard')
  assert.equal(await ask.count(), 0, 'no question')
  await navigate(page, 'Time Writing')
  await saveNamed('Nothing to save').waitFor()

  // One typed hour: the tile reads 1, and the menu click asks first — the page stays.
  await actual(a).fill('5')
  await word(a, 'Unsaved').waitFor()
  await tile.waitFor()
  assert.match(await text(tile), /^Unsaved changes 1\b/)
  await other.click()
  await asked(1, label, 'Opening another page')
  assert.equal(await text(heading), 'Time Writing')
  assert.match(await text(ask), new RegExp(`^TIME WRITING · ${label.toUpperCase()}\\b`), 'the eyebrow names the month')
  assert.equal(await ask.getByText('A save is still running', { exact: false }).count(), 0, 'no save runs: no sentence about one')
  // Keep editing first, a ghost button, with the focus; Discard changes last, the danger button.
  assert.deepEqual(await ask.locator('.modal-actions button').evaluateAll((list) => list.map((button) => [button.textContent, button.className])), [['Keep editing', 'ghost'], ['Discard changes', 'danger-button']])
  await page.waitForFunction(() => document.activeElement?.textContent === 'Keep editing')
  // Keep editing, Escape and × close the question and change nothing.
  const kept = async (how) => {
    await gone()
    assert.deepEqual([await text(heading), await actual(a).inputValue(), (await look(a)).word, (await text(tile)).match(/^Unsaved changes (\d+)/)?.[1], (await save.innerText()).trim()], ['Time Writing', '5', 'Unsaved', '1', 'Save 1 activity'], how)
  }
  await keep()
  await kept('Keep editing')
  await other.click()
  await asked(1, label, 'Opening another page')
  await page.keyboard.press('Escape')
  await kept('Escape')
  await other.click()
  await asked(1, label, 'Opening another page')
  await ask.getByRole('button', { name: 'Close', exact: true }).click()
  await kept('×')
  // The page already shown is no change: its own menu entry does not ask.
  await page.locator('.sidebar nav button', { hasText: 'Time Writing' }).first().click()
  await onPage('Time Writing')
  assert.equal(await ask.count(), 0)
  assert.equal(await actual(a).inputValue(), '5')
  // A second change: the text says 2, in the plural.
  await actual(b).fill('3')
  await saveNamed('Save 2 activities').waitFor()
  await other.click()
  await asked(2, label, 'Opening another page')
  // Discard changes opens the page asked for …
  await discard()
  await left()
  await onPage('My dashboard')
  // … and back on Time Writing nothing is typed: the saved values, no mark, no tile.
  await navigate(page, 'Time Writing')
  await saveNamed('Nothing to save').waitFor()
  await a.waitFor()
  assert.deepEqual([await actual(a).inputValue(), await actual(b).inputValue(), await marked.count(), await tile.count()], ['2', '', 0, 0])
  // Nothing was written, and with nothing unsaved the menu click opens the page at once again.
  assert.deepEqual([azure.patches.length, azure.posts.length], [0, 0])
  await other.click()
  await left()
  assert.equal(await ask.count(), 0)
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-ACT-41: a month or person change with unsaved changes asks first: Keep editing shows the month still in use; after Discard changes the new month has nothing ticked and Save reads Nothing to save', async () => {
  const { page, context, errors, azure, table, rowWith, taskRow, save, saveNamed, tile, marked } = await openTimeWriting()
  const { ask, asked, keep, discard, month, person, barTitle } = shell(page)
  const a = taskRow(202), sams = taskRow(802)
  await saveNamed('Nothing to save').waitFor()
  await a.waitFor()
  assert.equal(await month.inputValue(), thisMonth)

  // A row ticked to add with hours typed, and hours typed on a month Task: 2 unsaved changes.
  const trainingBox = page.getByRole('checkbox', { name: /^Add .*Training/ }), training = rowWith(trainingBox)
  await trainingBox.check()
  await actual(training).fill('4')
  await actual(a).fill('5')
  await saveNamed('Save 2 activities').waitFor()
  assert.match(await text(tile), /^Unsaved changes 2\b/)
  // The Month control: the question first; the control and the page still show the month in use.
  await month.fill(nextMonth)
  await asked(2, label, 'Changing the month')
  assert.equal(await month.inputValue(), thisMonth, 'until Discard changes the control shows the month still in use')
  assert.equal(await barTitle(label).count(), 1)
  await keep()
  assert.deepEqual([await month.inputValue(), await trainingBox.isChecked(), await actual(training).inputValue(), await actual(a).inputValue(), (await save.innerText()).trim()], [thisMonth, true, '4', '5', 'Save 2 activities'], 'Keep editing: the month and everything typed unchanged')
  // Discard changes: the next month, empty — nothing ticked, nothing typed, nothing marked or counted.
  await month.fill(nextMonth)
  await asked(2, label, 'Changing the month')
  await discard()
  await barTitle(nextLabel).waitFor()
  await saveNamed('Nothing to save').waitFor()
  await trainingBox.waitFor()
  assert.equal(await month.inputValue(), nextMonth)
  assert.deepEqual([await ticks(table).count(), await trainingBox.isChecked(), await actual(training).inputValue(), await marked.count(), await tile.count()], [0, false, '', 0, 0], 'the row ticked in the other month is not ticked or filled here')
  // Back, with nothing unsaved: no question, and the first month is empty as well (the discarded values are gone).
  await month.fill(thisMonth)
  await barTitle(label).waitFor()
  assert.equal(await ask.count(), 0)
  await saveNamed('Nothing to save').waitFor()
  await a.waitFor()
  assert.deepEqual([await trainingBox.isChecked(), await actual(training).inputValue(), await actual(a).inputValue(), await marked.count(), await tile.count()], [false, '', '2', 0, 0])

  // The Person picker asks the same question, ending "Changing the person …".
  const choose = async (name) => { await person.click(); await page.getByRole('listbox').getByRole('option', { name, exact: true }).click() }
  await actual(a).fill('7')
  await saveNamed('Save 1 activity').waitFor()
  await choose('Sam Tester')
  await asked(1, label, 'Changing the person')
  assert.deepEqual([await a.count(), await sams.count()], [1, 0], 'the page still shows the person in use')
  await keep()
  assert.deepEqual([await actual(a).inputValue(), (await look(a)).word, await sams.count()], ['7', 'Unsaved', 0], 'Keep editing: the person and the typed hours unchanged')
  await choose('Sam Tester')
  await asked(1, label, 'Changing the person')
  await discard()
  // Sam Tester's activities, empty: nothing typed, ticked, marked or counted; the picker names the person shown.
  await sams.waitFor()
  await page.locator('.act-bar-title').click()
  assert.equal(await person.inputValue(), 'Sam Tester')
  assert.deepEqual([await a.count(), await actual(sams).inputValue(), await ticks(table).count(), await marked.count(), await tile.count()], [0, '3', 0, 0, 0])
  // Hours typed for Sam are asked for the same way and do not come along to Lea.
  await actual(sams).fill('9')
  await word(sams, 'Unsaved').waitFor()
  await person.click()
  await page.getByRole('listbox').getByRole('option').first().click()
  await asked(1, label, 'Changing the person')
  await discard()
  await a.waitFor()
  await saveNamed('Nothing to save').waitFor()
  assert.deepEqual([await sams.count(), await actual(a).inputValue(), await marked.count(), await tile.count()], [0, '2', 0, 0])
  // Nothing was written in this scenario.
  assert.deepEqual([azure.patches.length, azure.posts.length], [0, 0])
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-ACT-42: a save held in one month does not lock or mark the same Feature\'s row in another month', async () => {
  const { page, context, errors, azure, table, rowWith, save, saveNamed, tile, marked, states, line } = await openTimeWriting()
  const { ask, asked, keep, discard, month, barTitle } = shell(page)
  await saveNamed('Nothing to save').waitFor()
  // Audit trail has no month Task: its row to add has the same key in every month. Ticked with 6 h in this month.
  const suggest = page.locator('.act-suggest', { hasText: 'Audit trail' }).getByRole('button', { name: 'Add', exact: true })
  const auditBox = page.getByRole('checkbox', { name: 'Add Audit trail', exact: true }), audit = rowWith(auditBox)
  await suggest.click()
  await actual(audit).fill('6')
  await saveNamed('Save 1 activity').waitFor()
  // Save, and Azure DevOps holds the creation of the Task.
  const gate = azure.hold((entry) => entry.method === 'POST')
  await saveNamed('Save 1 activity').click()
  await word(audit, 'Saving…').waitFor()
  await gate.arrived()
  assert.deepEqual([await auditBox.isDisabled(), await actual(audit).isDisabled(), (await look(audit)).marked], [true, true, true], 'in its own month the row is held and marked')
  // Leaving the month asks, with the sentence about the running save (its row still counts); Discard changes.
  await month.fill(nextMonth)
  await asked(1, label, 'Changing the month')
  await ask.getByText(savingNote, { exact: true }).waitFor()
  await discard()
  await barTitle(nextLabel).waitFor()
  await suggest.waitFor()
  // The next month while the save of the first runs: nothing reads Saving…, nothing is marked, nothing is ticked.
  assert.deepEqual([await states.count(), await marked.count(), await ticks(table).count(), await tile.count()], [0, 0, 0, 0])
  assert.equal(azure.posts.length, 1, 'the save is still held')
  // The same Feature's row here: it can be ticked and typed in, reads Unsaved (not Saving…), and counts for this month.
  await suggest.click()
  await auditBox.waitFor()
  assert.deepEqual([await auditBox.isChecked(), await auditBox.isDisabled(), await actual(audit).isDisabled(), await actual(audit).inputValue()], [true, false, false, ''], 'not locked, and the 6 of the other month is not here')
  await actual(audit).fill('7')
  await word(audit, 'Unsaved').waitFor()
  assert.equal(await word(audit, 'Saving…').count(), 0)
  assert.match(await text(tile), /^Unsaved changes 1\b/)
  // One save at a time (ACT-44) still holds for the app: Save waits, with the line that says why.
  await line.waitFor()
  assert.deepEqual([(await save.innerText()).trim(), await save.isDisabled()], ['Saving…', true])
  // Leaving this month asks for its own change only — no sentence about the save: none of its rows counts here.
  await month.fill(thisMonth)
  await asked(1, nextLabel, 'Changing the month')
  assert.equal(await ask.getByText('A save is still running', { exact: false }).count(), 0)
  await keep()
  // The held save ends: what is typed in this month stays — ticked, 7, Unsaved, counted by Save.
  gate.release()
  await saveNamed('Save 1 activity').waitFor()
  assert.deepEqual([await auditBox.isChecked(), await actual(audit).inputValue(), (await look(audit)).word, await marked.count()], [true, '7', 'Unsaved', 1])
  // The save wrote the first month only: one Task named after it, with the 6 of the moment Save was pressed.
  assert.deepEqual(azure.posts.map((post) => [post.type, post.title]), [['Task', `${label} | Audit trail`]])
  const created = azure.world.find((item) => item.fields['System.Title'] === `${label} | Audit trail`)
  // MON-26: after the planning lock the new Task's hours ride in its create request; before it, a PATCH of their own.
  const postedHours = azure.posts.filter((post) => post.type === 'Task' && post.body.some((entry) => entry.path.startsWith('/fields/Microsoft.VSTS.Scheduling.'))).map((post) => [created.id, hoursOf(post)])
  assert.deepEqual([...postedHours, ...hourPatches(azure)], [[created.id, { CompletedWork: 6 }]])
  // Back in the first month (this month's 7 discarded): the new Task's row with the saved 6, nothing typed or marked.
  await month.fill(thisMonth)
  await asked(1, nextLabel, 'Changing the month')
  await discard()
  await barTitle(label).waitFor()
  const added = rowWith(page.getByRole('link', { name: `#${created.id}`, exact: true }))
  await added.waitFor()
  await saveNamed('Nothing to save').waitFor()
  assert.deepEqual([await actual(added).inputValue(), await marked.count(), await states.count(), await tile.count(), await ticks(table).count()], ['6', 0, 0, 0, 0])
  assert.equal(azure.posts.length, 1, 'nothing was added for the other month')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-ACT-43: reloading with unsaved hours raises the browser\'s leave dialog; without unsaved changes it does not', async () => {
  const { page, context, errors, azure, taskRow, saveNamed, tile } = await openTimeWriting()
  const a = taskRow(202)
  await saveNamed('Nothing to save').waitFor()
  await a.waitFor()
  // Every dialog of the browser is recorded; the first answer is Stay (dismiss), later ones Leave (accept).
  const seen = []
  let answer = 'dismiss'
  page.on('dialog', async (dialog) => { seen.push(dialog.type()); await dialog[answer]() })
  const reloaded = async () => { await page.reload(); await page.locator('.sidebar nav').waitFor(); await navigate(page, 'Time Writing'); await saveNamed('Nothing to save').waitFor(); await a.waitFor() }
  // The app has other reasons to warn on leaving that are not Time Writing's: a background job that still runs (NAV-36)
  // and app data not yet written to this browser's database (just after a start or a fetch). Waited for — nothing in the
  // page objects to leaving — so that a dialog seen afterwards is the one of the typed hours. With unsaved Time Writing
  // changes this never becomes true: a listener registered without them would fail the step here.
  const settled = () => page.waitForFunction(() => { const event = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(event); return !event.defaultPrevented })

  // Without unsaved changes: a reload asks nothing.
  await settled()
  await reloaded()
  assert.deepEqual(seen, [])
  await settled()
  // With a typed hour (typed with the keyboard, as a person does): the browser's own leave dialog; Stay keeps it.
  await actual(a).click()
  await actual(a).press('ControlOrMeta+a')
  await page.keyboard.type('5')
  await tile.waitFor()
  // A mark on this document: still there afterwards means the document was not loaded again.
  await page.evaluate(() => { window.leaveMark = 'same document' })
  const asked = page.waitForEvent('dialog')
  // Not awaited: after Stay the reload never ends (Playwright gives it up when the page closes).
  page.reload().catch(() => undefined)
  assert.equal((await asked).type(), 'beforeunload')
  await page.waitForFunction(() => window.leaveMark === 'same document' && document.querySelector('.act-bar-title'))
  assert.deepEqual([seen, await actual(a).inputValue(), (await look(a)).word, (await text(tile)).match(/^Unsaved changes (\d+)/)?.[1]], [['beforeunload'], '5', 'Unsaved', '1'], 'Stay: the page and the typed hour are kept')
  assert.equal(await page.evaluate(() => window.leaveMark), 'same document', 'the reload did not happen')
  // Typed back to the saved value: nothing is unsaved any more, and a reload asks nothing.
  await actual(a).fill('2')
  await tile.waitFor({ state: 'detached' })
  await settled()
  await reloaded()
  assert.deepEqual(seen, ['beforeunload'], 'no second dialog')
  assert.equal(await page.evaluate(() => window.leaveMark), undefined, 'this time the document was loaded again')
  // Typed again and Leave: the app reloads and nothing is typed.
  await settled()
  await actual(a).click()
  await actual(a).press('ControlOrMeta+a')
  await page.keyboard.type('6')
  await tile.waitFor()
  answer = 'accept'
  await reloaded()
  assert.deepEqual(seen, ['beforeunload', 'beforeunload'])
  assert.deepEqual([await actual(a).inputValue(), await tile.count()], ['2', 0])
  assert.deepEqual([azure.patches.length, azure.posts.length], [0, 0])
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-ACT-40: the profile menu, Search the app and View as ask the same question; Exit View as for a person asks as a change of the person', async () => {
  const { page, context, errors, azure, taskRow, saveNamed, tile, marked } = await openTimeWriting()
  const { ask, asked, keep, discard, heading, onPage, left } = shell(page)
  const a = taskRow(202), sams = taskRow(802)
  await saveNamed('Nothing to save').waitFor()
  await a.waitFor()
  await actual(a).fill('5')
  await tile.waitFor()
  const still = async (how) => assert.deepEqual([await text(heading), await actual(a).inputValue(), (await look(a)).word], ['Time Writing', '5', 'Unsaved'], how)

  // The profile menu: User guide opens the Tool Documentation page — asked first; Keep editing leaves the stored tab alone.
  const docsTab = () => page.evaluate(() => localStorage.getItem('demand-planning-docs-tab-v1'))
  const tabBefore = await docsTab()
  await profileItem(page, 'User guide')
  await asked(1, label, 'Opening another page')
  await keep()
  await still('User guide, Keep editing')
  assert.equal(await docsTab(), tabBefore, 'nothing was changed by the click that was not followed')
  // Search the app (Ctrl K): the search itself is no page change; opening a result is.
  await page.keyboard.press('Control+k')
  const search = page.getByRole('dialog').filter({ hasText: 'Search the app' })
  await search.getByLabel('Search the app').fill('period control')
  assert.equal(await ask.count(), 0, 'searching does not ask')
  await search.getByLabel('Search the app').press('Enter')
  await asked(1, label, 'Opening another page')
  await keep()
  await still('Search the app, Keep editing')
  if (await search.count()) { await page.keyboard.press('Escape'); await search.waitFor({ state: 'detached' }) }
  // View as…: choosing is no change; starting it opens the start page as that person — asked first.
  await profileItem(page, 'View as…')
  const viewAs = page.getByRole('dialog', { name: 'View as', exact: true })
  await viewAs.getByRole('combobox', { name: 'Person' }).selectOption({ label: 'Sam Tester · sam@example.com' })
  await viewAs.getByRole('button', { name: 'View as', exact: true }).click()
  await asked(1, label, 'Opening another page')
  await keep()
  await still('View as, Keep editing')
  assert.equal(await page.locator('.view-as-banner').count(), 0, 'View as has not started')
  await viewAs.getByRole('button', { name: 'View as', exact: true }).click()
  await asked(1, label, 'Opening another page')
  await discard()
  await left()
  const banner = page.locator('.view-as-banner')
  await banner.waitFor()
  assert.match(await text(banner), /^👁 Viewing as Sam Tester\b/)
  await viewAs.waitFor({ state: 'detached' })

  // Viewing as Sam Tester, Time Writing shows Sam's activities, empty; an hour typed there is asked for on Exit View as,
  // as a change of the person.
  await navigate(page, 'Time Writing')
  await sams.waitFor()
  assert.deepEqual([await a.count(), await actual(sams).inputValue(), await marked.count(), await tile.count()], [0, '3', 0, 0], 'nothing typed for Lea came along')
  await actual(sams).fill('9')
  await word(sams, 'Unsaved').waitFor()
  await banner.getByRole('button', { name: 'Exit View as', exact: true }).click()
  await asked(1, label, 'Changing the person')
  await keep()
  assert.deepEqual([await banner.count(), await actual(sams).inputValue(), (await look(sams)).word], [1, '9', 'Unsaved'], 'Keep editing: still viewing as Sam, the hour kept')
  await banner.getByRole('button', { name: 'Exit View as', exact: true }).click()
  await asked(1, label, 'Changing the person')
  await discard()
  await banner.waitFor({ state: 'detached' })
  // Lea's own activities again, with nothing typed.
  await onPage('Time Writing')
  await a.waitFor()
  await saveNamed('Nothing to save').waitFor()
  assert.deepEqual([await sams.count(), await actual(a).inputValue(), await marked.count(), await tile.count()], [0, '2', 0, 0])
  assert.deepEqual([azure.patches.length, azure.posts.length], [0, 0])
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-ACT-45: Take the tour with unsaved hours asks first; Keep editing starts no tour; after Discard changes the tour runs to its end without another question and returns to Time Writing with nothing typed', async () => {
  const { page, context, errors, azure, taskRow, saveNamed, tile, marked } = await openTimeWriting()
  const { ask, asked, keep, discard, heading, onPage } = shell(page)
  const a = taskRow(202), tour = page.getByRole('dialog', { name: /^Guided tour, step / }), count = tourSteps.length
  const step = (n) => page.getByRole('dialog', { name: `Guided tour, step ${n} of ${count}: ${tourSteps[n - 1].title}`, exact: true })
  await saveNamed('Nothing to save').waitFor()
  await a.waitFor()
  await actual(a).fill('5')
  await tile.waitFor()
  // Take the tour: the question, ending "Starting the tour discards it."; Keep editing — no tour, the hour kept.
  await profileItem(page, 'Take the tour')
  await asked(1, label, 'Starting the tour')
  assert.equal(await tour.count(), 0, 'the tour waits for the answer')
  await keep()
  assert.deepEqual([await tour.count(), await text(heading), await actual(a).inputValue(), (await look(a)).word], [0, 'Time Writing', '5', 'Unsaved'])
  // Again, Discard changes: the tour starts at step 1; none of its steps (each may open a page) asks again.
  await profileItem(page, 'Take the tour')
  await asked(1, label, 'Starting the tour')
  await discard()
  for (let n = 1; n <= count; n++) {
    const shown = step(n)
    await shown.waitFor()
    assert.equal(await ask.count(), 0, `step ${n}: no question`)
    await shown.getByRole('button', { name: n === count ? 'Finish' : 'Next', exact: true }).click()
  }
  await tour.waitFor({ state: 'detached' })
  // Back on the page it was started from, without a question: Time Writing, with nothing typed.
  await onPage('Time Writing')
  assert.equal(await ask.count(), 0)
  await a.waitFor()
  await saveNamed('Nothing to save').waitFor()
  assert.deepEqual([await actual(a).inputValue(), await marked.count(), await tile.count()], ['2', 0, 0])
  // Without unsaved changes Take the tour starts at once.
  await profileItem(page, 'Take the tour')
  await step(1).waitFor()
  assert.equal(await ask.count(), 0)
  await page.keyboard.press('Escape')
  await tour.waitFor({ state: 'detached' })
  await onPage('Time Writing')
  assert.deepEqual([azure.patches.length, azure.posts.length], [0, 0])
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-ACT-44: a write that fails after Discard changes — the row keeps no typed hours and Background jobs names it with the reason', async () => {
  const { page, context, errors, azure, taskRow, saveNamed, tile, marked, states } = await openTimeWriting()
  const { ask, discard, onPage, other, left } = shell(page)
  const a = taskRow(202), c = taskRow(502)
  await saveNamed('Nothing to save').waitFor()
  await c.waitFor()
  // Two rows saved: A is written, the write of C is held by Azure DevOps.
  await actual(a).fill('6')
  await actual(c).fill('4')
  const held = azure.hold(writesHours(502))
  await saveNamed('Save 2 activities').click()
  await held.arrived()
  await word(c, 'Saving…').waitFor()
  // Leave while it runs: the question counts what is still unsaved and adds the sentence about the running save.
  await other.click()
  await ask.waitFor()
  await ask.getByText(savingNote, { exact: true }).waitFor()
  assert.match(await text(ask), /\b[12] unsaved changes? on Time Writing for /, 'the rows of the save that are not written yet still count')
  await discard()
  await left()
  await onPage('My dashboard')
  // Now Azure DevOps refuses the held write.
  azure.state.fail = (entry) => writesHours(502)(entry) ? 400 : 0
  held.release()
  // Background jobs: the save ended "to check", and its result names the row with the reason.
  const jobs = page.locator('header.topbar .jobs-button')
  await jobs.filter({ hasText: '⚠ 1 to check' }).waitFor()
  await jobs.click()
  const panel = page.getByRole('dialog', { name: 'Background jobs', exact: true })
  const job = panel.locator('li.job-error', { hasText: `Save 2 activities for ${label}` })
  await job.waitFor()
  assert.match(await text(job.locator('p')), new RegExp(`^0 activities added, 1 updated for ${label}\\..* 1 failed — #502: .*TF401320: mocked refusal of this write\\.`))
  await panel.getByRole('button', { name: 'Close', exact: true }).click()
  // Back on Time Writing: A shows its saved 6; C shows no typed hours, no mark, and is not counted — nothing to save.
  azure.state.fail = null
  await navigate(page, 'Time Writing')
  await c.waitFor()
  await saveNamed('Nothing to save').waitFor()
  assert.deepEqual([await actual(a).inputValue(), await actual(c).inputValue(), await actual(c).isDisabled(), (await look(c)).word, await marked.count(), await states.count(), await tile.count()], ['6', '', false, '', 0, 0, 0])
  assert.deepEqual([azure.item(202).fields[done], azure.item(502).fields[done]], [6, undefined], 'in Azure DevOps: A 6, C not written')
  assert.deepEqual(hourPatches(azure), [[202, { CompletedWork: 6 }], [502, { CompletedWork: 4 }]], 'the values of the moment Save was pressed, each sent once')
  assert.deepEqual(errors, [])
  await context.close()
})
