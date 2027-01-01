import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { seedState } from '../src/seed.ts'
import { defaultPolicy } from '../src/access.ts'
import { defaultCapacitySettings } from '../src/capacity.ts'
import { navigate, openPage, peopleRepo, startApp, text } from './helpers.mjs'

// CAP-132…CAP-143 (TC-CAP-94 UAT): a Team Member uploads the holiday calendar on its page (saved to Git at once), updates the month's holiday Task after ticking
// it, and a person who leaves on 8 January loses only the holiday of 1 January. Against a mocked dev.azure.com that
// records every PATCH, on a fixed day (4 January 2027). Synthetic data only; every step waits for what it needs.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const me = 'lead@example.com', absence = defaultCapacitySettings.absenceEpicId
const raw = (id, type, title, parent, state, who, fields = {}) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Quality', 'System.WorkItemType': type, 'System.Title': title, 'System.State': state, 'System.AreaPath': 'Quality', 'System.IterationPath': 'Quality\\PI 1', ...(parent ? { 'System.Parent': parent } : {}), ...(who ? { 'System.AssignedTo': { displayName: who === me ? 'Lea Lead' : who, uniqueName: who } } : {}), ...fields } })
const hours = (plan) => ({ 'Microsoft.VSTS.Scheduling.OriginalEstimate': plan })
const worldOf = () => [
  raw(100, 'Epic', 'Quality stream', undefined, 'Active'),
  raw(200, 'Feature', 'Core platform', 100, 'Active'), raw(201, 'User Story', 'Core platform - Time Writing', 200, 'Active', me), raw(202, 'Task', 'January 2027 | Core platform', 201, 'Active', me, hours(20)),
  raw(absence, 'Epic', 'Team Holidays and Training', undefined, 'Active'),
  raw(300, 'Feature', 'Public Holidays - India', absence, 'Active'), raw(301, 'User Story', 'Public Holidays - India - Time Writing', 300, 'Active'),
  raw(303, 'Task', 'January 2027 | Public holidays', 301, 'Active', undefined, { ...hours(40), 'System.Description': '<div>Agreed with the region.</div>' }),
]
function fakeAzure() {
  const world = worldOf(), patches = []
  const route = (route) => {
    const request = route.request(), url = new URL(request.url()), path = decodeURIComponent(url.pathname)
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
    const update = /\/_apis\/wit\/workitems\/(\d+)$/.exec(path)
    if (update && request.method() === 'PATCH') {
      const item = world.find((entry) => entry.id === Number(update[1])), body = JSON.parse(request.postData() ?? '[]')
      patches.push({ id: item.id, host: url.hostname, body })
      for (const entry of body) if (entry.path?.startsWith('/fields/')) item.fields[entry.path.slice(8)] = entry.value
      item.rev += 1
      return json(item)
    }
    const single = /\/_apis\/wit\/workitems\/(\d+)$/.exec(path)
    if (single) return json(world.find((entry) => entry.id === Number(single[1])) ?? {}, world.some((entry) => entry.id === Number(single[1])) ? 200 : 404)
    return json({ value: [] })
  }
  return { route, patches }
}
const data = { ...seedState, resourceProfiles: { 'Lea Lead': { listed: true, region: 'India', leftOn: '2027-01-08' } }, capacitySettings: { ...defaultCapacitySettings } }
const cloud = { id: 'tw', url: 'https://dev.azure.com/example/Quality/_backlogs/backlog/Team%20A/Epics', token: 'x'.repeat(52), reason: 'Time Writing', role: 'time-tracking', showInMenu: true, creatorEmail: me }

test('TC-CAP-94: the holiday calendar — uploaded on its page, written to the ticked holiday Task, and a person who leaves loses only the holidays before their last day', async () => {
  const azure = fakeAzure(), repo = peopleRepo({ profiles: data.resourceProfiles, policy: defaultPolicy() })
  const inGit = () => (JSON.parse(repo.read('setup/capacity.json')).capacitySettings.holidayCalendar ?? []).map((entry) => `${entry.date} ${entry.name}`)
  const { page, context, errors } = await openPage(app, { width: 1440, height: 900, git: { repo, email: me }, routes: async (context) => { await context.clock.setFixedTime(new Date('2027-01-04T10:00:00Z')); await context.route('https://dev.azure.com/**', azure.route) }, init: ({ list, email, data }) => {
    localStorage.setItem('demand-planning-work-email-v1', email)
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(list))
    if (!localStorage.getItem('demand-planning-mvp-v1')) localStorage.setItem('demand-planning-mvp-v1', JSON.stringify(data))
  }, initArg: { list: [cloud], email: me, data } })
  const failed = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(failed, () => failed.getByRole('button', { name: 'Close', exact: true }).last().click())
  await navigate(page, 'Time Writing')
  const note = page.locator('.act-leave-note')
  await note.filter({ hasText: 'Public holidays · India: 40 h' }).waitFor()

  // CAP-140, CAP-141: CAP-153: in a pop-up on Time Writing, as a Team Member.
  await page.getByRole('button', { name: 'Holiday Calendar', exact: true }).click()
  const popup = page.getByRole('dialog', { name: 'Holiday Calendar' })
  const panel = page.locator('.holiday-calendar')
  await panel.getByRole('button', { name: 'Upload calendar…' }).click()
  const upload = page.getByRole('dialog', { name: 'Upload a calendar' })
  const file = upload.locator('input[type="file"]')
  const csv = (rows) => ({ name: 'calendar.csv', mimeType: 'text/csv', buffer: Buffer.from(['Date,Holiday,Region,Type', ...rows].join('\n')) })
  await file.setInputFiles(csv(['01/02/2027,New Year,India,']))
  await upload.getByRole('alert').filter({ hasText: 'Row 2: the date “01/02/2027” is not clear' }).waitFor()
  assert.equal(await upload.getByRole('button', { name: 'Save calendar' }).isDisabled(), true)
  await file.setInputFiles(csv(['2027-01-01,New Year,India,', '2027-01-15,Harvest,India,any words', '2027-01-25,Founders,India,', '2027-01-26,Republic Day,India,']))
  await upload.getByText('India 2027: 4 days').waitFor()
  await upload.getByRole('button', { name: 'Save calendar' }).click()
  await upload.waitFor({ state: 'detached' })
  assert.deepEqual(inGit(), ['2027-01-01 New Year', '2027-01-15 Harvest', '2027-01-25 Founders', '2027-01-26 Republic Day'], 'CAP-142: in Git without Save to Git')
  // Someone else adds a day meanwhile: it is kept by the next change here.
  const held = JSON.parse(repo.read('setup/capacity.json'))
  held.capacitySettings.holidayCalendar.push({ date: '2027-04-27', name: 'King’s Day', scope: 'Netherlands', type: '' })
  repo.put('setup/capacity.json', `${JSON.stringify(held, null, 2)}\n`)
  // CAP-139: one calendar per region; the days are on the calendar of their own region only, by year and by month.
  const region = (name) => panel.getByRole('region', { name: new RegExp(`^Holidays of ${name}`) })
  const marked = (name) => region(name).getByRole('button', { name: /Change…$/ })
  await region('India').getByText('4 days').waitFor()
  assert.deepEqual([await panel.getByRole('region', { name: /^Holidays of/ }).count(), await marked('India').count(), await marked('Netherlands').count(), await marked('US').count()], [3, 4, 0, 0])
  await panel.getByRole('radio', { name: 'Year' }).click()
  await panel.getByRole('button', { name: 'Next year' }).waitFor()
  assert.deepEqual([await marked('India').count(), await marked('US').count()], [4, 0])
  await panel.getByRole('radio', { name: 'Month' }).click()
  await panel.getByRole('button', { name: 'Next month' }).click()
  await region('India').getByText('No holidays this month.').waitFor()
  await panel.getByRole('button', { name: 'Previous month' }).click()
  await marked('India').nth(1).click()
  const change = page.getByRole('dialog', { name: 'Change Harvest' })
  assert.equal(await change.getByLabel('Date').inputValue(), '2027-01-15')
  await change.getByRole('button', { name: 'Cancel' }).click()
  await panel.getByRole('radio', { name: 'List' }).click()
  await panel.getByRole('cell', { name: 'Republic Day', exact: true }).waitFor()
  // CAP-136, CAP-137: no hours to type, and the day of the week from the date.
  await panel.getByRole('button', { name: '＋ Add day…' }).click()
  const form = page.getByRole('dialog', { name: 'Add a day' })
  await form.getByLabel('Date').fill('2027-02-05')
  await form.getByText('Friday.', { exact: true }).waitFor()
  assert.equal(await form.getByRole('textbox', { name: /^Hours/ }).count(), 0)
  await form.getByLabel('Date').fill('2027-02-06')
  await form.getByText('Saturday: a Saturday or Sunday takes nothing off.').waitFor()
  assert.equal(await form.getByLabel('Type').inputValue(), '', 'CAP-138: optional, any text')
  await form.getByRole('button', { name: 'Cancel' }).click()
  await form.waitFor({ state: 'detached' })

  // A wellness day, typed.
  await panel.getByRole('button', { name: '＋ Add day…' }).click()
  const add = page.getByRole('dialog', { name: 'Add a day' })
  await add.getByLabel('Date', { exact: true }).fill('2027-02-10')
  await add.getByLabel('Holiday', { exact: true }).fill('Team wellness')
  await add.getByLabel('Type').fill('Team day, floating')
  await add.getByLabel('Region', { exact: true }).selectOption('India')
  await add.getByRole('button', { name: 'Add day' }).click()
  await panel.getByRole('cell', { name: 'Team day, floating', exact: true }).waitFor()
  assert.deepEqual(inGit().slice(4), ['2027-02-10 Team wellness', '2027-04-27 King’s Day'], 'CAP-142: both days')

  await panel.getByRole('button', { name: 'Update holiday Tasks…' }).click()
  const tasks = page.getByRole('dialog', { name: 'Update holiday Tasks' })
  const button = tasks.getByRole('button', { name: /^Update Tasks/ })
  assert.equal(await button.isDisabled(), true, 'nothing is ticked first')
  const february = tasks.getByRole('checkbox', { name: /^Select February 2027, India/ })
  assert.equal(await february.isDisabled(), true, 'no Task for that month')
  await tasks.getByRole('checkbox', { name: /^Select January 2027, India/ }).check()
  assert.match(await text(tasks.getByRole('row', { name: /January 2027/ })), /#303.*1 New Year, 15 Harvest, 25 Founders, 26 Republic Day.*40 \/ —.*32 \/ 32.*Update hours and list/, 'the hours now and new, before the write')
  const patched = page.waitForResponse((response) => response.request().method() === 'PATCH' && response.url().includes('/workitems/303'))
  await button.click()
  await patched
  await tasks.waitFor({ state: 'detached' })
  assert.deepEqual(azure.patches.map((entry) => [entry.id, entry.host]), [[303, 'dev.azure.com']], 'only the ticked Task is written')
  const written = Object.fromEntries(azure.patches[0].body.filter((entry) => entry.path.startsWith('/fields/Microsoft.VSTS.Scheduling.')).map((entry) => [entry.path.slice(34), entry.value]))
  assert.deepEqual(written, { OriginalEstimate: 32, CompletedWork: 32 })

  // CAP-143: the list goes under the text that was there; afterwards the Task is up to date.
  assert.equal(azure.patches[0].body.find((entry) => entry.path === '/fields/System.Description').value, 'Agreed with the region.<br><br>Holidays in January 2027, India:<br>1 January 2027 (Friday): New Year<br>15 January 2027 (Friday): Harvest<br>25 January 2027 (Monday): Founders<br>26 January 2027 (Tuesday): Republic Day')
  await panel.getByRole('button', { name: 'Update holiday Tasks…' }).click()
  await tasks.getByRole('row', { name: /January 2027/ }).getByText('Up to date').waitFor()
  if (process.env.WC_SHOT) await page.screenshot({ path: `${process.env.WC_SHOT}/holiday-tasks.png` })
  await tasks.getByRole('button', { name: 'Cancel' }).click()

  await popup.getByRole('button', { name: 'Close', exact: true }).last().click()
  await note.filter({ hasText: 'Public holidays · India: 8 h' }).waitFor()
  const block = page.locator('tr.act-absence-head')
  assert.match(await text(block), /From the holiday calendar: .* New Year \(8 h\)\./)
  assert.match(await text(block), /Not taken off, before your first or after your last day: .*Harvest.*Founders.*Republic Day/)
  assert.deepEqual(errors, [])
  await context.close()
})
