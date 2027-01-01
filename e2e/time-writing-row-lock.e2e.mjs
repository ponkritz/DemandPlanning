import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { seedState } from '../src/seed.ts'
import { defaultCapacitySettings } from '../src/capacity.ts'
import { closeColumnOptions, navigate, openColumnOptions, openPage, startApp, text } from './helpers.mjs'

// Time Writing — the unsaved row's colour and the per-row lock while a save runs (ACT-39…ACT-44; TC-ACT-32 UAT,
// TC-ACT-33…TC-ACT-37). Against a mocked dev.azure.com that records every POST and PATCH and can hold one request until
// the test lets it go (a promise the test resolves — no timer) or answer it with 400: a changed row is tinted amber over
// the whole row and reads Unsaved (the rows marked are the rows Save counts); while a save runs only the rows it writes
// are read-only and read Saving…, Save and the actions that start a save are disabled with the line that says why, and
// every other row stays editable; what is typed meanwhile is kept and written by the next Save; a row whose write
// failed keeps its hours and its mark; a new Task whose hours were not written carries them on its own row; Close
// Tasks and Add a new activity lock only the row of the Task they write; the lock is still there when the page is left
// and opened again while the save runs. Lea Lead (region Netherlands) has three work month Tasks, a PTO month Task, a
// suggestion, leave and training rows to add and a public holiday. Synthetic data only; every step waits for what it
// needs. The Actual (h) fields are used throughout: Planned (h) is read-only after the month's planning lock (the 5th).
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const shots = process.env.E2E_SHOTS
const shot = async (page, name) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await page.screenshot({ path: `${shots}/${name}.png` }) }

const now = new Date()
const label = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const me = 'lead@example.com', absence = defaultCapacitySettings.absenceEpicId
const done = 'Microsoft.VSTS.Scheduling.CompletedWork', planned = 'Microsoft.VSTS.Scheduling.OriginalEstimate'
const raw = (id, type, title, parent, who, fields = {}, state = 'Active') => ({ id, rev: 1, fields: { 'System.TeamProject': 'Quality', 'System.WorkItemType': type, 'System.Title': title, 'System.State': state, 'System.AreaPath': 'Quality', 'System.IterationPath': 'Quality\\PI 1', ...(parent ? { 'System.Parent': parent } : {}), ...(who ? { 'System.AssignedTo': { displayName: 'Lea Lead', uniqueName: who } } : {}), ...fields } })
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
      const item = raw(nextId += 1, create[1], field('System.Title'), parent, field('System.AssignedTo'), { 'System.AreaPath': field('System.AreaPath'), 'System.IterationPath': field('System.IterationPath') ?? 'Quality', ...(field('System.Tags') ? { 'System.Tags': field('System.Tags') } : {}), ...(field(planned) != null ? { [planned]: field(planned) } : {}), ...(field(done) != null ? { [done]: field(done) } : {}) }, 'New')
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

const data = { ...seedState, resourceProfiles: { 'Lea Lead': { listed: true, region: 'Netherlands' } }, capacitySettings: { ...defaultCapacitySettings } }
const cloud = { id: 'tw', url: 'https://dev.azure.com/example/Quality/_backlogs/backlog/Team%20A/Epics', token: 'x'.repeat(52), reason: 'Time Writing', role: 'time-tracking', showInMenu: true, creatorEmail: me }

// planningOpen (MON-26): the month's planning lock moved to its last day in Settings — a Task added then is created and
// its hours written by a request of their own (ACT-43's "added, its hours not saved"); after the planning lock a new
// Task is ad-hoc and gets its hours in the create request itself, so that case cannot happen.
const lastDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).toISOString().slice(0, 10)
const openPlanning = { ...data, capacitySettings: { ...data.capacitySettings, monthLocks: { [lastDay.slice(0, 7)]: { planOn: lastDay } } } }
async function openTimeWriting({ width = 1440, height = 1000, planningOpen = false } = {}) {
  const azure = fakeAzure()
  const opened = await openPage(app, { width, height, scale: shots ? 2 : undefined, roles: true, init: ({ list, email, data }) => {
    localStorage.setItem('demand-planning-theme', 'light')
    localStorage.setItem('demand-planning-work-email-v1', email)
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(list))
    if (!sessionStorage.getItem('time-writing-row-lock-fixture')) { localStorage.setItem('demand-planning-mvp-v1', JSON.stringify(data)); sessionStorage.setItem('time-writing-row-lock-fixture', 'loaded') }
  }, initArg: { list: [cloud], email: me, data: planningOpen ? openPlanning : data } })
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
const plan = (row) => row.getByRole('textbox', { name: /^Planned hours for / })
const word = (row, state) => row.locator('.act-row-state', { hasText: new RegExp(`^${state}$`) })
// What a row shows of its mark: the class, the word in its small line, and the backgrounds of the cells shown.
const look = (row) => row.evaluate((tr) => ({ marked: tr.classList.contains('act-changed'), word: tr.querySelector('.act-row-state')?.textContent ?? '', backgrounds: [...new Set([...tr.cells].filter((cell) => getComputedStyle(cell).display !== 'none').map((cell) => getComputedStyle(cell).backgroundColor))] }))
const amber = { light: 'rgb(253, 243, 220)', dark: 'rgb(53, 42, 18)' }, teal = { light: 'rgb(213, 242, 238)', dark: 'rgb(17, 68, 64)' }
const luminance = (rgb) => { const [r, g, b] = rgb.map((value) => { const part = value / 255; return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }

test('TC-ACT-32: Time Writing — a changed row is tinted and reads Unsaved, only the rows being saved are locked, an edit made during the save is kept and saved with the next Save', async () => {
  const { page, context, errors, azure, table, rowWith, taskRow, save, saveNamed, line, addActivity, closeFeatures, closeTasks, editHoliday, tile, marked, states, message } = await openTimeWriting()
  const a = taskRow(202), b = taskRow(302), c = taskRow(502), d = taskRow(602)
  // 1. Nothing changed: Save reads Nothing to save, no row is tinted, no row reads Unsaved.
  await saveNamed('Nothing to save').waitFor()
  await d.waitFor()
  assert.equal(await save.isDisabled(), true)
  assert.equal(await marked.count(), 0, 'no row is tinted')
  assert.equal(await states.count(), 0, 'no row reads Unsaved or Saving…')
  assert.equal(await tile.count(), 0)
  assert.equal(await line.count(), 0)
  assert.equal(await actual(a).inputValue(), '2')
  const planBefore = await Promise.all([a, b, c, d].map((row) => plan(row).isDisabled()))
  // 2. An hour typed in a work row and in the PTO row: both are tinted over the whole row and read Unsaved.
  await actual(a).fill('4')
  await word(a, 'Unsaved').waitFor()
  await actual(d).fill('3')
  await word(d, 'Unsaved').waitFor()
  await saveNamed('Save 2 activities').waitFor()
  await page.mouse.move(1, 1)
  for (const [name, row] of [['A', a], ['D (PTO, amber instead of the teal of its block)', d]]) assert.deepEqual(await look(row), { marked: true, word: 'Unsaved', backgrounds: [amber.light] }, name)
  for (const [name, row] of [['B', b], ['C', c]]) { const seen = await look(row); assert.deepEqual([seen.marked, seen.word, seen.backgrounds.includes(amber.light)], [false, '', false], name) }
  assert.match(await text(a.locator('td small').first()), /Added · Unsaved$/, 'the word is in the small line under the activity name')
  assert.match(await text(tile), /^Unsaved changes 2\b/)
  assert.equal(await marked.count(), 2)
  // 3. Typed back to the saved value: the mark goes without a save; typed again it is back.
  await actual(a).fill('2')
  await saveNamed('Save 1 activity').waitFor()
  assert.deepEqual([(await look(a)).marked, (await look(a)).word, await marked.count()], [false, '', 1])
  await actual(a).fill('4')
  await saveNamed('Save 2 activities').waitFor()
  await word(a, 'Unsaved').waitFor()
  assert.equal(await editHoliday.isDisabled(), false, 'Edit hours… of my region’s holiday is offered before the save')
  // 4. Save, with the PATCH of the first row (A) held by Azure DevOps.
  const gate = azure.hold(writesHours(202))
  await saveNamed('Save 2 activities').click()
  await word(a, 'Saving…').waitFor()
  await word(d, 'Saving…').waitFor()
  await gate.arrived()
  // Only the rows being written are read-only (ACT-41): they read Saving… in place of Unsaved and keep their tint.
  for (const [name, row] of [['A', a], ['D', d]]) {
    assert.deepEqual(await look(row), { marked: true, word: 'Saving…', backgrounds: [amber.light] }, name)
    assert.equal(await actual(row).isDisabled(), true, `${name}: Actual (h) is read-only`)
    assert.equal(await plan(row).isDisabled(), true, `${name}: Planned (h) is read-only`)
  }
  assert.equal(await table.locator('tbody .act-row-state', { hasText: 'Unsaved' }).count(), 0)
  // One save at a time (ACT-44): Save reads Saving… and is disabled, the line says why, the actions that start a save wait.
  assert.equal((await save.innerText()).trim(), 'Saving…')
  assert.equal(await save.isDisabled(), true)
  await line.waitFor()
  assert.equal(await addActivity.isDisabled(), true, '＋ Add a new activity')
  assert.equal(await closeFeatures.isDisabled(), true, 'Close Features')
  assert.equal(await closeTasks.isDisabled(), true, 'Close Tasks')
  assert.equal(await editHoliday.isDisabled(), true, 'Edit hours…')
  // A press on the disabled Save does nothing: exactly one PATCH has been sent, with the first row's hours only.
  await save.click({ force: true })
  assert.deepEqual(hourPatches(azure), [[202, { CompletedWork: 4 }]], 'one PATCH, for A, with Completed Work 4')
  // 5. Every other row stays editable: an hour typed in B, a suggestion added and taken out again, the table sorted.
  assert.equal(await actual(b).isDisabled(), false)
  assert.equal(await actual(c).isDisabled(), false)
  await actual(b).fill('5')
  await word(b, 'Unsaved').waitFor()
  assert.deepEqual(await look(b), { marked: true, word: 'Unsaved', backgrounds: [amber.light] })
  await page.locator('.act-suggest', { hasText: 'Audit trail' }).getByRole('button', { name: 'Add', exact: true }).click()
  const added = rowWith(page.getByRole('checkbox', { name: 'Add Audit trail', exact: true }))
  await word(added, 'Unsaved').waitFor()
  assert.equal(await actual(added).isDisabled(), false, 'the row added meanwhile takes hours')
  // (a click: unticked, the row leaves the table and is a suggestion again)
  await added.getByRole('checkbox', { name: 'Add Audit trail', exact: true }).click()
  await page.locator('.act-suggest', { hasText: 'Audit trail' }).waitFor()
  await table.locator('thead').getByRole('button', { name: 'Actual (h)', exact: true }).click()
  await table.locator('thead th[aria-sort="ascending"]', { hasText: 'Actual (h)' }).waitFor()
  await table.getByRole('button', { name: /Leave to add/ }).click()
  await table.locator('tbody tr.act-leave-row').first().waitFor()
  assert.deepEqual([(await look(a)).word, (await look(d)).word, await actual(a).isDisabled()], ['Saving…', 'Saving…', true], 'A and D stay locked')
  assert.deepEqual(hourPatches(azure), [[202, { CompletedWork: 4 }]], 'still one PATCH: nothing typed meanwhile was sent')
  await shot(page, 'time-writing-row-lock-saving')
  // 6. Azure DevOps answers: the save ends with its result.
  gate.release()
  await message.filter({ hasText: '2 updated' }).waitFor()
  await saveNamed('Save 1 activity').waitFor()
  assert.match(await text(message), new RegExp(`^0 activities added, 2 updated for ${label}\\.`))
  assert.doesNotMatch(await text(message), /failed/)
  // A and D: saved, shown, not tinted, editable again. B: what was typed meanwhile is kept, tinted, Unsaved.
  for (const [name, row, value] of [['A', a, '4'], ['D', d, '3']]) {
    assert.deepEqual([(await look(row)).marked, (await look(row)).word, await actual(row).inputValue(), await actual(row).isDisabled()], [false, '', value, false], name)
  }
  assert.deepEqual(await look(b), { marked: true, word: 'Unsaved', backgrounds: [amber.light] })
  assert.equal(await actual(b).inputValue(), '5')
  assert.equal(await marked.count(), 1)
  assert.match(await text(tile), /^Unsaved changes 1\b/)
  // The save wrote the values of the moment it started: A and D, nothing for B.
  assert.deepEqual(hourPatches(azure), [[202, { CompletedWork: 4 }], [602, { CompletedWork: 3 }]])
  assert.deepEqual([azure.item(202).fields[done], azure.item(602).fields[done], azure.item(302).fields[done]], [4, 3, undefined], 'in Azure DevOps: A 4, D 3, B unchanged')
  assert.deepEqual(azure.posts, [], 'no Task was created')
  // The line is gone and the four actions are back; no field is read-only because of the save.
  assert.equal(await line.count(), 0)
  assert.deepEqual([await addActivity.isDisabled(), await closeFeatures.isDisabled(), await closeTasks.isDisabled(), await editHoliday.isDisabled()], [false, false, false, false])
  assert.deepEqual(await Promise.all([a, b, c, d].map((row) => actual(row).isDisabled())), [false, false, false, false])
  assert.deepEqual(await Promise.all([a, b, c, d].map((row) => plan(row).isDisabled())), planBefore, 'Planned (h) is as before the save (the month’s planning lock only)')
  // 7. The next Save writes what was typed meanwhile — one PATCH, for B.
  await saveNamed('Save 1 activity').click()
  await message.filter({ hasText: '1 updated' }).waitFor()
  await saveNamed('Nothing to save').waitFor()
  assert.deepEqual(hourPatches(azure).slice(2), [[302, { CompletedWork: 5 }]])
  assert.equal(azure.item(302).fields[done], 5)
  assert.deepEqual([await marked.count(), await states.count(), await tile.count(), await actual(b).inputValue()], [0, 0, 0, '5'])
  assert.ok(azure.patches.every((patch) => patch.host === 'dev.azure.com'))
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-ACT-36: a row whose write failed keeps its typed hours and its Unsaved mark, is named in the result and is written by the next Save', async () => {
  // Planning open (MON-26): the Task added and its hours written by a second request, which can fail on its own.
  const { page, context, errors, azure, table, rowWith, taskRow, save, saveNamed, tile, marked, states, message } = await openTimeWriting({ planningOpen: true })
  const a = taskRow(202), b = taskRow(302)
  await saveNamed('Nothing to save').waitFor()
  // Azure DevOps answers 400 for the hours of B (Lab tools) and 200 for A (Core platform).
  azure.state.fail = (entry) => writesHours(302)(entry) ? 400 : 0
  await actual(a).fill('6')
  await actual(b).fill('1')
  await saveNamed('Save 2 activities').click()
  await message.filter({ hasText: '1 failed' }).waitFor()
  await saveNamed('Save 1 activity').waitFor()
  // The result: 1 updated, 1 failed — the failed row named with the reason.
  const result = await text(message)
  assert.match(result, new RegExp(`^0 activities added, 1 updated for ${label}\\..* 1 failed — #302: .+`))
  assert.equal(await message.evaluate((element) => element.classList.contains('act-error')), true)
  // A: written, shown, not tinted. B: the typed 1 is still there, tinted, Unsaved (not Saving…), editable, counted.
  await word(b, 'Unsaved').waitFor()
  assert.deepEqual([(await look(a)).marked, (await look(a)).word, await actual(a).inputValue()], [false, '', '6'])
  assert.deepEqual(await look(b), { marked: true, word: 'Unsaved', backgrounds: [amber.light] })
  assert.deepEqual([await actual(b).inputValue(), await actual(b).isDisabled(), await actual(a).isDisabled()], ['1', false, false])
  assert.equal(await marked.count(), 1)
  assert.match(await text(tile), /^Unsaved changes 1\b/)
  assert.deepEqual([azure.item(202).fields[done], azure.item(302).fields[done]], [6, undefined], 'in Azure DevOps: A 6, B not written')
  assert.deepEqual(hourPatches(azure), [[202, { CompletedWork: 6 }], [302, { CompletedWork: 1 }]])
  // The row is changed to 2 and saved again; now Azure DevOps answers 200.
  azure.state.fail = null
  await actual(b).fill('2')
  await saveNamed('Save 1 activity').click()
  await message.filter({ hasText: '0 activities added, 1 updated' }).filter({ hasNotText: 'failed' }).waitFor()
  await saveNamed('Nothing to save').waitFor()
  assert.deepEqual(hourPatches(azure).slice(2), [[302, { CompletedWork: 2 }]], 'the next Save writes the failed row, and only it')
  assert.equal(azure.item(302).fields[done], 2)
  assert.deepEqual([await marked.count(), await states.count(), await actual(b).inputValue()], [0, 0, '2'])

  // A row to add whose Task cannot be added (ACT-43): it stays ticked with its hours, marked and counted.
  await page.locator('.act-suggest', { hasText: 'Audit trail' }).getByRole('button', { name: 'Add', exact: true }).click()
  const box = page.getByRole('checkbox', { name: 'Add Audit trail', exact: true })
  const added = rowWith(box)
  await actual(added).fill('2')
  await saveNamed('Save 1 activity').waitFor()
  azure.state.fail = (entry) => entry.method === 'POST' ? 400 : 0
  // While the save runs the row to add is held too: its tick box and its hours.
  const creating = azure.hold((entry) => entry.method === 'POST' && entry.type === 'Task')
  await saveNamed('Save 1 activity').click()
  await word(added, 'Saving…').waitFor()
  await creating.arrived()
  assert.deepEqual([await box.isDisabled(), await box.isChecked(), await actual(added).isDisabled(), (await look(added)).marked], [true, true, true, true], 'the tick box and the hours of the row being added are read-only')
  assert.equal(await actual(a).isDisabled(), false, 'another row stays editable')
  creating.release()
  await message.filter({ hasText: /0 activities added, 0 updated .* 1 failed — Audit trail: / }).waitFor()
  await saveNamed('Save 1 activity').waitFor()
  await word(added, 'Unsaved').waitFor()
  assert.deepEqual([await box.isChecked(), await box.isDisabled(), await actual(added).inputValue(), await actual(added).isDisabled()], [true, false, '2', false], 'still ticked, with the typed hours, editable')
  assert.equal(azure.world.some((item) => item.fields['System.Title'] === `${label} | Audit trail`), false, 'no Task was created')
  assert.equal(await page.locator('.act-suggest', { hasText: 'Audit trail' }).count(), 0, 'the row did not go back to the suggestions')

  // The Task is added but its hours are not written (ACT-43): the typed hours go to the row of the new Task.
  azure.state.fail = (entry) => entry.method === 'PATCH' && ![202, 302, 502, 602].includes(entry.id) && entry.body.some((change) => change.path === `/fields/${done}`) ? 400 : 0
  await saveNamed('Save 1 activity').click()
  // The row to add goes (after the refresh it is a Task's row), and the result is this save's own: the Task is added
  // (1 activity added) but its hours failed. (Waiting for the text of the save before would pass only while that
  // message is still shown — a race on a slower machine.)
  await box.waitFor({ state: 'detached' })
  await message.filter({ hasText: /^1 activity added, 0 updated .* 1 failed — Audit trail: .*added, its hours not saved/ }).waitFor()
  const created = azure.world.find((item) => item.fields['System.WorkItemType'] === 'Task' && item.fields['System.Title'] === `${label} | Audit trail`)
  assert.ok(created, 'the month Task exists in Azure DevOps')
  assert.deepEqual([created.fields['System.Title'], created.fields['System.Parent'], created.fields[done]], [`${label} | Audit trail`, 401, undefined])
  const fresh = taskRow(created.id)
  await word(fresh, 'Unsaved').waitFor()
  await saveNamed('Save 1 activity').waitFor()
  assert.equal(await box.count(), 0, 'the row to add is gone: it is a month Task’s row now')
  assert.deepEqual(await look(fresh), { marked: true, word: 'Unsaved', backgrounds: [amber.light] })
  assert.deepEqual([await actual(fresh).inputValue(), await actual(fresh).isDisabled()], ['2', false], 'the typed hours are on the row of the new Task')
  assert.equal(await marked.count(), 1)
  // The next Save writes them to that Task; no second Task is created.
  azure.state.fail = null
  const tasksBefore = azure.posts.filter((post) => post.type === 'Task').length
  await saveNamed('Save 1 activity').click()
  await saveNamed('Nothing to save').waitFor()
  assert.equal(azure.item(created.id).fields[done], 2)
  assert.equal(azure.posts.filter((post) => post.type === 'Task').length, tasksBefore, 'no second Task')
  assert.deepEqual([await marked.count(), await states.count(), await actual(fresh).inputValue(), await save.isDisabled()], [0, 0, '2', true])
  assert.equal(await table.locator('tbody tr', { hasText: 'Audit trail' }).count(), 1)
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-ACT-33: every cell of an unsaved row has the amber tint in the light and the dark theme, also a leave row and at phone width; the rows reading Unsaved equal the number on Save; no tint in print', async () => {
  const { page, context, errors, azure, table, rowWith, taskRow, save, saveNamed, tile, marked, states } = await openTimeWriting()
  const a = taskRow(202), b = taskRow(302), d = taskRow(602), holiday = taskRow(703), divider = table.locator('tbody tr.act-absence-head')
  await saveNamed('Nothing to save').waitFor()
  await holiday.waitFor()
  assert.deepEqual([await marked.count(), await states.count()], [0, 0])
  await page.mouse.move(1, 1)
  const edgesBefore = await d.evaluate((tr) => [getComputedStyle(tr.cells[0]).boxShadow, getComputedStyle(tr.cells[tr.cells.length - 1]).boxShadow])
  assert.deepEqual((await look(d)).backgrounds, [teal.light], 'unchanged, the PTO row has the teal of its block')
  // Five rows of every kind: a work Task, the PTO Task, a training row to add, a Leave to add row, a suggestion added.
  await actual(a).fill('7')
  await actual(d).fill('8')
  await table.getByRole('button', { name: /Leave to add/ }).click()
  const trainingBox = page.getByRole('checkbox', { name: /^Add .*Training/ }), sickBox = page.getByRole('checkbox', { name: /^Add .*Sick Leave/ })
  await trainingBox.check()
  await sickBox.check()
  await page.locator('.act-suggest', { hasText: 'Audit trail' }).getByRole('button', { name: 'Add', exact: true }).click()
  const suggestionBox = page.getByRole('checkbox', { name: 'Add Audit trail', exact: true })
  const training = rowWith(trainingBox), sick = rowWith(sickBox), suggestion = rowWith(suggestionBox)
  await saveNamed('Save 5 activities').waitFor()
  await page.mouse.move(1, 1)
  // The same number three times: the rows reading Unsaved, Save, the Unsaved changes tile — and the tinted rows.
  const counts = async () => [await table.locator('tbody .act-row-state', { hasText: /^Unsaved$/ }).count(), await marked.count(), (await save.innerText()).trim(), (await text(tile)).match(/^Unsaved changes (\d+)/)?.[1]]
  assert.deepEqual(await counts(), [5, 5, 'Save 5 activities', '5'])
  const all = [['work row', a], ['PTO row', d], ['training row to add', training], ['Leave to add row', sick], ['row added from the suggestions', suggestion]]
  for (const [name, row] of all) assert.deepEqual(await look(row), { marked: true, word: 'Unsaved', backgrounds: [amber.light] }, name)
  // No other row is tinted: an unchanged work row, the holiday row and the divider keep their own colour.
  assert.equal((await look(b)).backgrounds.includes(amber.light), false)
  assert.deepEqual([(await look(holiday)).backgrounds, (await look(divider)).backgrounds], [[teal.light], [teal.light]], 'the rest of the block keeps the teal')
  assert.deepEqual(await d.evaluate((tr) => [getComputedStyle(tr.cells[0]).boxShadow, getComputedStyle(tr.cells[tr.cells.length - 1]).boxShadow]), edgesBefore, 'the outline of the block is unchanged on the marked row')
  // A column hidden and shown again with Column options (UI-76): every cell shown has the tint.
  const cells = await a.locator('td').count()
  let options = await openColumnOptions(table)
  await options.getByRole('checkbox', { name: 'User Story ID' }).uncheck()
  await closeColumnOptions(options)
  await table.locator('thead th').filter({ hasText: 'User Story ID' }).waitFor({ state: 'detached' })
  assert.equal(await a.locator('td').count(), cells - 1)
  assert.deepEqual((await look(a)).backgrounds, [amber.light])
  options = await openColumnOptions(table)
  await options.getByRole('checkbox', { name: 'User Story ID' }).check()
  await closeColumnOptions(options)
  await table.locator('thead th').filter({ hasText: 'User Story ID' }).waitFor()
  await page.mouse.move(1, 1)
  assert.equal(await a.locator('td').count(), cells)
  assert.deepEqual((await look(a)).backgrounds, [amber.light], 'also the column shown again')
  // Both themes: the tint is --hl-amber-bg, and every text on it is readable (≥ 4.5:1).
  const colours = (row) => row.evaluate((tr) => {
    const parse = (value) => { const parts = value.match(/[\d.]+/g).map(Number); return { rgb: parts.slice(0, 3), alpha: parts.length > 3 ? parts[3] : 1 } }
    // The colour an element is seen on: its own background over what is behind it.
    const seen = (element) => { const layers = []; for (let at = element; at; at = at.parentElement) { const bg = parse(getComputedStyle(at).backgroundColor); if (bg.alpha > 0) layers.push(bg); if (bg.alpha === 1) break } let colour = [255, 255, 255]; for (const layer of layers.reverse()) colour = colour.map((value, index) => layer.rgb[index] * layer.alpha + value * (1 - layer.alpha)); return colour }
    const pair = (element) => element ? { fore: parse(getComputedStyle(element).color).rgb, back: seen(element) } : null
    return { token: getComputedStyle(document.documentElement).getPropertyValue('--hl-amber-bg').trim(), text: pair(tr.querySelector('td strong')), small: pair(tr.querySelector('td small')), word: pair(tr.querySelector('.act-row-state')), link: pair(tr.querySelector('a.act-id')), idLink: pair(tr.querySelector('td:not(:nth-child(3)) > a[href]')), epic: pair(tr.querySelector('td.act-stream')), pill: pair(tr.querySelector('.act-kind')), field: pair(tr.querySelector('input.act-hours:not(:disabled)')) }
  })
  const inTheme = async (theme) => {
    await page.evaluate((value) => document.documentElement.setAttribute('data-theme', value), theme)
    await page.waitForFunction((value) => document.documentElement.getAttribute('data-theme') === value, theme)
  }
  for (const theme of ['dark', 'light']) {
    await inTheme(theme)
    for (const [name, row] of all) {
      assert.deepEqual(await look(row), { marked: true, word: 'Unsaved', backgrounds: [amber[theme]] }, `${theme}: ${name}`)
      const set = await colours(row)
      assert.equal(set.token.toLowerCase(), theme === 'light' ? '#fdf3dc' : '#352a12', `${theme}: the token`)
      for (const what of ['text', 'small', 'word', 'link', 'idLink', 'epic', 'pill', 'field']) {
        if (!set[what]) continue
        const ratio = contrast(set[what].fore, set[what].back)
        assert.ok(ratio >= 4.5, `${theme}, ${name}, ${what}: ${ratio.toFixed(2)}:1 (${set[what].fore} on ${set[what].back.map(Math.round)})`)
      }
    }
    // Each kind of text was measured on at least one row.
    const measured = await Promise.all(all.map(([, row]) => colours(row)))
    for (const what of ['text', 'small', 'word', 'link', 'idLink', 'pill', 'field']) assert.ok(measured.some((set) => set[what]), `${theme}: ${what} is on a marked row`)
    assert.deepEqual([(await look(holiday)).backgrounds, (await look(divider)).backgrounds], [[teal[theme]], [teal[theme]]], `${theme}: the other rows of the block keep the teal`)
    assert.equal((await look(b)).backgrounds.includes(amber[theme]), false, `${theme}: an unchanged row is not tinted`)
    await shot(page, `time-writing-row-lock-${theme}`)
  }
  // Print: no tinted row (the rule is for the screen only); the word stays.
  await page.emulateMedia({ media: 'print' })
  for (const [name, row] of all) { const seen = await look(row); assert.equal(seen.backgrounds.some((bg) => bg === amber.light || bg === amber.dark), false, `print: ${name} is not tinted (${seen.backgrounds})`) }
  await page.emulateMedia({ media: 'screen' })
  assert.deepEqual((await look(a)).backgrounds, [amber.light])
  // The CSV has the rows and their hours as shown, and no column or word for the mark.
  await table.getByRole('button', { name: /^Export/ }).click()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: 'CSV (.csv)' }).click()])
  const csv = (await readFile(await download.path(), 'utf8')).replace(/^﻿/, '')
  assert.match(csv, /Core platform/)
  assert.doesNotMatch(csv, /Unsaved|Saving…/)
  // Unticked, a row leaves the set: the training row, and the suggestion (back under Suggested missing items).
  await trainingBox.uncheck()
  await suggestionBox.click()
  await saveNamed('Save 3 activities').waitFor()
  await page.locator('.act-suggest', { hasText: 'Audit trail' }).waitFor()
  await page.mouse.move(1, 1)
  assert.deepEqual(await counts(), [3, 3, 'Save 3 activities', '3'])
  assert.deepEqual([(await look(training)).marked, (await look(training)).word, (await look(training)).backgrounds.includes(amber.light)], [false, '', false])
  // A phone width (ACT-07: the Epic column goes, the stream is under the activity name): every cell shown of a marked
  // row has the tint and the row reads Unsaved.
  await page.setViewportSize({ width: 390, height: 800 })
  await table.locator('thead th.act-stream').waitFor({ state: 'hidden' })
  await page.mouse.move(1, 1)
  for (const [name, row] of [['work row', a], ['PTO row', d], ['Leave to add row', sick]]) {
    await row.scrollIntoViewIfNeeded()
    const card = await row.evaluate((tr) => ({ cells: tr.cells.length, shown: [...tr.cells].filter((cell) => getComputedStyle(cell).display !== 'none').length, stream: getComputedStyle(tr.querySelector('.act-stream-inline')).display }))
    assert.deepEqual([card.shown, card.stream], [card.cells - 1, 'inline'], `phone: ${name} without the Epic column, the stream in the small line`)
    assert.deepEqual(await look(row), { marked: true, word: 'Unsaved', backgrounds: [amber.light] }, `phone: ${name}`)
    assert.equal(await row.locator('.act-row-state').isVisible(), true, `phone: ${name} reads Unsaved`)
  }
  await shot(page, 'time-writing-row-lock-phone')
  // Nothing was saved: the marks were made and undone without a write.
  assert.deepEqual([azure.patches.length, azure.posts.length], [0, 0])
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-ACT-34: Close Tasks and Add a new activity lock only the row of the Task they write; the lock holds when the page is left and opened again while the save runs', async () => {
  const { page, context, errors, azure, table, taskRow, save, saveNamed, line, closeTasks, marked, states, message } = await openTimeWriting()
  const a = taskRow(202), b = taskRow(302), c = taskRow(502), holiday = taskRow(703)
  await saveNamed('Nothing to save').waitFor()
  // The lock is kept outside the page (the save is a background job): leave Time Writing while C is saved, and come back.
  await actual(c).fill('6')
  const first = azure.hold(writesHours(502))
  await saveNamed('Save 1 activity').click()
  await word(c, 'Saving…').waitFor()
  await first.arrived()
  // ACT-46, ACT-50: C still counts as unsaved (its write has not returned), so leaving asks first — with the line about
  // the running save; Discard changes opens the other page and the save goes on.
  await page.locator('.sidebar nav button', { hasText: 'My Tasks [Board]' }).first().click()
  const leave = page.getByRole('dialog', { name: 'Discard the unsaved Time Writing changes?' })
  await leave.getByText('A save is still running and goes on in the background.', { exact: false }).waitFor()
  await leave.getByRole('button', { name: 'Discard changes', exact: true }).click()
  await page.locator('.activities-page').waitFor({ state: 'detached' })
  await navigate(page, 'Time Writing')
  await word(c, 'Saving…').waitFor()
  assert.deepEqual([await actual(c).isDisabled(), (await look(c)).marked, (await save.innerText()).trim(), await save.isDisabled(), await actual(a).isDisabled()], [true, true, 'Saving…', true, false], 'C is still held and tinted, Save still waits, A is editable')
  await line.waitFor()
  first.release()
  await saveNamed('Nothing to save').waitFor()
  await page.waitForFunction(() => !document.querySelector('.data-table.act-table tbody .act-row-state'))
  assert.deepEqual([await actual(c).inputValue(), await actual(c).isDisabled(), await marked.count()], ['6', false, 0], 'the saved value is shown and the row is free again')
  assert.equal(azure.item(502).fields[done], 6)

  // Close Tasks: only the row of the Task being closed is read-only and reads Saving… (without the tint: it has no unsaved change).
  await closeTasks.check()
  await table.getByRole('checkbox', { name: 'Close Lab tools', exact: true }).check()
  await page.locator('.act-bar').getByRole('button', { name: 'Close 1 Task', exact: true }).click()
  const dialog = page.getByRole('dialog').filter({ has: page.getByRole('list', { name: 'Items to close' }) })
  await dialog.waitFor()
  assert.equal(await dialog.getByRole('list', { name: 'Items to close' }).getByRole('checkbox').count(), 1, 'the ticked Task alone')
  await dialog.getByRole('checkbox', { name: /I have updated my Time Writing hours/ }).check()
  const closing = azure.hold((entry) => entry.method === 'PATCH' && entry.id === 302 && entry.body.some((change) => change.path === '/fields/System.State'))
  await dialog.getByRole('button', { name: 'Close 1 item', exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
  await word(b, 'Saving…').waitFor()
  await closing.arrived()
  await page.mouse.move(1, 1)
  assert.deepEqual([await actual(b).isDisabled(), await plan(b).isDisabled(), await table.getByRole('checkbox', { name: 'Close Lab tools', exact: true }).isDisabled(), (await look(b)).marked], [true, true, true, false], 'B: hours and tick box read-only, no tint')
  assert.equal(await states.count(), 1, 'only B reads Saving…')
  assert.deepEqual([await actual(a).isDisabled(), await table.getByRole('checkbox', { name: 'Close Core platform', exact: true }).isDisabled()], [false, false], 'A stays editable')
  await actual(a).fill('9')
  await word(a, 'Unsaved').waitFor()
  await line.waitFor()
  closing.release()
  await message.filter({ hasText: '1 of 1 item closed: #302.' }).waitFor()
  await b.locator('td small', { hasText: 'Closed · read-only' }).waitFor()
  await saveNamed('Save 1 activity').waitFor()
  assert.equal(azure.item(302).fields['System.State'], 'Closed')
  assert.deepEqual([await actual(b).isDisabled(), (await look(b)).word, (await look(a)).word, await actual(a).inputValue(), await actual(a).isDisabled()], [true, '', 'Unsaved', '9', false], 'B is read-only as a closed Task (not Saving…); A keeps what was typed')
  assert.equal(await line.count(), 0)
  // The typed 9 on A is saved, so the next step starts clean.
  await saveNamed('Save 1 activity').click()
  await saveNamed('Nothing to save').waitFor()
  assert.equal(azure.item(202).fields[done], 9)

  // ＋ Add a new activity on a Feature where I already have this month's Task (A): only that Task's row is held.
  await page.locator('.act-bar').getByRole('button', { name: '＋ Add a new activity', exact: true }).click()
  const add = page.getByRole('dialog', { name: 'Add a new activity' })
  await add.waitFor()
  await add.getByRole('combobox', { name: 'Feature' }).click()
  await add.getByRole('listbox', { name: 'Feature' }).getByRole('option', { name: /#200/ }).click()
  await add.getByText('You already have this task for', { exact: false }).waitFor()
  const field = add.getByRole('textbox', { name: 'Actual hours', exact: true })
  assert.equal(await field.inputValue(), '9', 'the Task’s current hours are shown')
  await field.fill('11')
  const replacing = azure.hold(writesHours(202))
  await add.getByRole('button', { name: 'Save activity', exact: true }).click()
  await word(a, 'Saving…').waitFor()
  await replacing.arrived()
  assert.deepEqual([await actual(a).isDisabled(), await plan(a).isDisabled(), await actual(c).isDisabled()], [true, true, false], 'A is read-only, C is not')
  assert.equal(await states.count(), 1, 'only A reads Saving… — not the closed Task, not the holiday row')
  assert.equal((await look(holiday)).word, '')
  assert.equal(await add.getByRole('button', { name: 'Save activity', exact: true }).isDisabled(), true, 'no second save from the pop-up')
  replacing.release()
  await add.locator('.act-message', { hasText: 'already had its' }).waitFor()
  await page.waitForFunction(() => !document.querySelector('.data-table.act-table tbody .act-row-state'))
  assert.equal(azure.item(202).fields[done], 11)
  assert.equal(azure.posts.length, 0, 'no second Task was created')
  await page.keyboard.press('Escape')
  await add.waitFor({ state: 'detached' })
  await saveNamed('Nothing to save').waitFor()
  await page.waitForFunction(() => [...document.querySelectorAll('.data-table.act-table tbody input.act-hours')].some((input) => input.getAttribute('aria-label') === 'Actual hours for Core platform' && input.value === '11' && !input.disabled))
  assert.deepEqual([await actual(c).isDisabled(), await marked.count()], [false, 0])
  assert.deepEqual(errors, [])
  await context.close()
})
