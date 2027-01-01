import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { seedState } from '../src/seed.ts'
import { defaultCapacitySettings } from '../src/capacity.ts'
import { navigate, openPage, startApp, text } from './helpers.mjs'

// ACT-31 (TC-ACT-26; KB-242): a regional holiday whose User Story and month Task are assigned to a person is a holiday,
// not their leave. Against a mocked dev.azure.com (read only: nothing is saved): Pat Doe (region US) has their own
// Feature under the Team Holidays and Training Epic and also holds the story and the month Task of the "Public Holiday -
// USA" Feature, which is mapped as a holiday for everyone in US. Time Writing shows the holiday row as a Public holiday
// (its hours changed only under Holidays), offers the four leave types under Pat's own Feature only (never under the
// holiday Feature), lines up the hours of the leave rows with the Planned (h) and Actual (h) columns, and takes the 40 h
// off the capacity once, as a holiday. ACT-32 (TC-ACT-27): Add a new activity → User Story (and Task) lists the Team
// Holidays and Training Epic and Pat's own Feature under it — not the holiday Feature, not another person's absence
// Feature; Time Writing task does not. ACT-33 (TC-ACT-28): the leave and holiday rows sit after a divider "Leave and
// holidays", whatever the sort, drawn as one block in one contrasting colour of the palette (divider and rows share
// one background, unlike the work rows and the card, with a coloured edge), readable (WCAG AA) in both themes; training
// (its Task of the month and its row to add) stays with the work rows above the divider.
// Synthetic data only; every step waits for what it needs.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const shots = process.env.E2E_SHOTS
const shot = async (page, name) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await page.screenshot({ path: `${shots}/${name}.png` }) }

const now = new Date()
const label = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const me = 'pat@example.com', absence = defaultCapacitySettings.absenceEpicId
const raw = (id, type, title, parent, who, fields = {}) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Quality', 'System.WorkItemType': type, 'System.Title': title, 'System.State': 'Active', 'System.AreaPath': 'Quality', 'System.IterationPath': 'Quality\\PI 1', ...(parent ? { 'System.Parent': parent } : {}), ...(who ? { 'System.AssignedTo': { displayName: who === me ? 'Pat Doe' : 'Sam Roe', uniqueName: who } } : {}), ...fields } })
const hours = (plan, done) => ({ 'Microsoft.VSTS.Scheduling.OriginalEstimate': plan, ...(done != null ? { 'Microsoft.VSTS.Scheduling.CompletedWork': done } : {}) })
const world = [
  raw(100, 'Epic', 'Quality stream'), raw(200, 'Feature', 'Core platform', 100, me), raw(201, 'User Story', 'Core platform - Time Writing', 200, me), raw(202, 'Task', `${label} | Core platform`, 201, me, hours(40)),
  raw(absence, 'Epic', 'Team Holidays & Trainings'),
  raw(37783, 'Feature', 'Pat Doe - Absence', absence, me), raw(37790, 'Feature', 'Sam Roe - Absence', absence, 'sam@example.com'),
  // ACT-33: Pat's training — a Training story with its month Task (a training row of the month) and a named training
  // story without one (a Training row to add); both stay with the work rows, above the divider.
  raw(37784, 'User Story', 'Pat Doe | Training | Time Writing', 37783, me), raw(37786, 'Task', `${label} | Pat Doe | Training | Time Writing`, 37784, me, hours(8, 4)),
  raw(37785, 'User Story', 'Pat Doe - GMP refresher training', 37783, me),
  // The regional holiday: the Feature is mapped as a holiday for everyone in US; its story and month Task are Pat's.
  raw(37802, 'Feature', 'Public Holiday - USA', absence),
  raw(39904, 'User Story', 'Public Holiday - USA - Time Writing', 37802, me), raw(39908, 'Task', `${label} | Public Holiday - USA`, 39904, me, hours(40, 40)),
]
function route(route) {
  const request = route.request(), path = decodeURIComponent(new URL(request.url()).pathname)
  const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Quality', includeChildren: true }] })
  if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: [{ target: { id: 100 } }, { target: { id: absence } }] })
  if (path.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: world.filter((item) => ids.includes(item.id)) }) }
  if (path.endsWith('/_apis/wit/wiql')) {
    const query = JSON.parse(request.postData() ?? '{}').query ?? ''
    const one = /\[System\.Parent\] = (\d+)/.exec(query), many = /\[System\.Parent\] IN \(([\d,\s]+)\)/.exec(query)
    const parents = one ? [Number(one[1])] : (many?.[1] ?? '').split(',').map(Number), after = Number(/\[System\.Id\] > (\d+)/.exec(query)?.[1] ?? 0)
    return json({ workItems: world.filter((item) => parents.includes(item.fields['System.Parent']) && item.id > after).map((item) => ({ id: item.id })) })
  }
  return json({ value: [] })
}
const data = { ...seedState, resourceProfiles: { 'Pat Doe': { listed: true, region: 'US' } }, capacitySettings: { ...defaultCapacitySettings, sharedTime: [{ id: 37802, kind: 'holiday', scope: 'US' }] } }
const cloud = { id: 'tw', url: 'https://dev.azure.com/example/Quality/_backlogs/backlog/Team%20A/Epics', token: 'x'.repeat(52), reason: 'Time Writing', role: 'time-tracking', showInMenu: true, creatorEmail: me }
const tile = (page, name) => page.locator('.metric-grid article', { has: page.locator('span', { hasText: new RegExp(`^${name}$`) }) }).first()

async function openTimeWriting() {
  const opened = await openPage(app, { width: 1440, height: 1000, scale: shots ? 2 : undefined, roles: true, init: ({ list, email, data }) => {
    localStorage.setItem('demand-planning-work-email-v1', email)
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(list))
    if (!sessionStorage.getItem('holiday-not-leave-fixture')) { localStorage.setItem('demand-planning-mvp-v1', JSON.stringify(data)); sessionStorage.setItem('holiday-not-leave-fixture', 'loaded') }
  }, initArg: { list: [cloud], email: me, data } })
  const { page, context } = opened
  await context.route('https://dev.azure.com/**', route)
  const failed = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(failed, () => failed.getByRole('button', { name: 'Close', exact: true }).last().click())
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await navigate(page, 'Time Writing')
  return opened
}

test('TC-ACT-26: a regional holiday assigned to a person is a holiday, not leave — no leave rows under it, hours under the columns, counted once', async () => {
  const { page, context, errors } = await openTimeWriting()
  const activities = page.locator('.data-table.act-table')
  const rowOf = (task) => activities.locator('tbody tr', { has: page.getByRole('link', { name: `#${task}`, exact: true }) })
  const holiday = rowOf(39908)
  await holiday.locator('.act-kind').waitFor()
  // The holiday row of Your activities says what it is: a public holiday for everyone in US, not "Leave".
  assert.equal((await holiday.locator('.act-kind').textContent()).trim(), 'Public holiday')
  assert.match(await text(holiday.locator('td small').first()), /^Public Holiday - USA · for everyone in US · Added Edit hours…$/)
  // Its hours change everyone's capacity in US: changed only with Edit hours… (CAP-76; in the block, ACT-37), not in the hour fields.
  assert.equal(await holiday.getByRole('button', { name: 'Edit the hours of Public Holiday - USA' }).isEnabled(), true)
  assert.equal(await holiday.getByRole('textbox', { name: /^Planned hours for / }).isDisabled(), true)
  assert.equal(await holiday.getByRole('textbox', { name: /^Actual hours for / }).isDisabled(), true)
  // Leave to add: the three leave types without a story under Pat's own Feature, none under the holiday Feature
  // (Pat's Training story exists; training stays with the work rows, ACT-33).
  const fold = activities.getByRole('button', { name: /Leave to add/ })
  await fold.click()
  const leave = activities.locator('tbody tr.act-leave-row')
  await leave.first().waitFor()
  assert.equal(await leave.count(), 3, 'PTO, Sick Leave and Unplanned Leave once each')
  const training = activities.locator('tbody tr.act-training-row')
  assert.equal(await training.count(), 1, 'the named training story without a Task this month')
  assert.equal(await training.getByRole('link', { name: '#37785', exact: true }).count(), 1)
  for (const kind of ['PTO', 'Sick Leave', 'Unplanned Leave']) {
    const row = leave.filter({ has: page.getByRole('checkbox', { name: `Add Pat Doe | ${kind} | Time Writing`, exact: true }) })
    assert.equal(await row.count(), 1, `one ${kind} row`)
    assert.equal(await row.getByRole('link', { name: '#37783', exact: true }).count(), 1, `${kind} goes under Pat's own Feature`)
  }
  assert.equal(await leave.getByRole('link', { name: '#37802', exact: true }).count(), 0, 'no leave under the holiday Feature')
  assert.equal(await text(activities.locator('.act-leave-note')), 'Public holidays · US: 40 h, added for everyone in US and already taken off your capacity — do not add them as leave.')
  // The hours of a leave row sit under the Planned (h) and Actual (h) columns of the table.
  const header = (name) => activities.locator('thead th', { hasText: name }).first().boundingBox()
  const planned = await header('Planned (h)'), actual = await header('Actual (h)')
  for (const row of [holiday, leave.first()]) {
    const plannedBox = await row.getByRole('textbox', { name: /^Planned hours for / }).boundingBox(), actualBox = await row.getByRole('textbox', { name: /^Actual hours for / }).boundingBox()
    assert.ok(plannedBox.x >= planned.x - 1 && plannedBox.x + plannedBox.width <= planned.x + planned.width + 1, `Planned input inside the Planned (h) column (${plannedBox.x}…${plannedBox.x + plannedBox.width} in ${planned.x}…${planned.x + planned.width})`)
    assert.ok(actualBox.x >= actual.x - 1 && actualBox.x + actualBox.width <= actual.x + actual.width + 1, `Actual input inside the Actual (h) column (${actualBox.x}…${actualBox.x + actualBox.width} in ${actual.x}…${actual.x + actual.width})`)
  }
  // ACT-38: the holiday is shown once — its row in the block, no separate card — and taken off the capacity once, as a holiday (not as leave).
  assert.equal(await page.locator('.act-holidays').count(), 0, 'no separate holidays card')
  assert.equal(await page.locator('.content .act-kind', { hasText: 'Public holiday' }).count(), 1, 'one holiday row')
  assert.equal((await text(page.locator('.content'))).split('Public Holiday - USA ·').length - 1, 1, 'the holiday named once on the page (its row)')
  const capacity = await text(tile(page, 'Capacity'))
  assert.match(capacity, /− 40h holiday/)
  assert.doesNotMatch(capacity, /leave −|h leave/, 'the holiday is not counted as leave as well')
  await activities.scrollIntoViewIfNeeded()
  await shot(page, 'holiday-not-leave')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-ACT-27: Add a new activity — a User Story can go under my own Feature of Team Holidays & Trainings; never the holiday Feature', async () => {
  const { page, context, errors } = await openTimeWriting()
  await page.locator('.data-table.act-table .act-kind').first().waitFor()
  await page.getByRole('button', { name: '＋ Add a new activity' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add a new activity' })
  await dialog.waitFor()
  const epic = dialog.getByRole('combobox', { name: 'Epic' })
  const epicOptions = async () => (await epic.locator('option').allTextContents()).map((entry) => entry.trim())
  const featureOptions = async () => {
    const box = dialog.getByRole('combobox', { name: 'Feature' })
    await box.click()
    const list = dialog.getByRole('listbox', { name: 'Feature' })
    await list.getByRole('option').first().waitFor()
    const options = (await list.getByRole('option').allInnerTexts()).map((entry) => entry.replace(/\s+/g, ' ').trim())
    // Escape would also close the pop-up: leaving the field closes its list.
    await box.evaluate((element) => element.blur())
    await list.waitFor({ state: 'detached' })
    return options
  }
  // Time Writing task (the default): the absence Epic keeps its own Leave and training list.
  assert.deepEqual(await epicOptions(), ['All Epics', '#100 Quality stream'])
  assert.deepEqual(await featureOptions(), ['#200 Core platform Quality stream'])
  // User Story: the absence Epic and Pat's own Feature under it.
  await dialog.getByRole('radio', { name: 'User Story' }).check()
  await epic.locator('option', { hasText: 'Team Holidays & Trainings' }).waitFor({ state: 'attached' })
  assert.deepEqual(await epicOptions(), ['All Epics', '#100 Quality stream', `#${absence} Team Holidays & Trainings`])
  assert.deepEqual(await featureOptions(), ['#200 Core platform Quality stream', '#37783 Pat Doe - Absence Team Holidays & Trainings'], 'not the holiday Feature #37802, not Sam Roe - Absence')
  await epic.selectOption(String(absence))
  assert.deepEqual(await featureOptions(), ['#37783 Pat Doe - Absence Team Holidays & Trainings'])
  const box = dialog.getByRole('combobox', { name: 'Feature' })
  await box.click()
  await dialog.getByRole('listbox', { name: 'Feature' }).getByRole('option', { name: /#37783/ }).click()
  await dialog.locator('.act-absence-hint').waitFor()
  assert.match(await text(dialog.locator('.act-absence-hint')), /hours count as leave, except training\. Put the type in the title: PTO, Sick Leave, Unplanned Leave or Training\.$/)
  await shot(page, 'holiday-add-story')
  // Task: the same Epics; back on Time Writing task the absence Epic goes and counts as no Epic chosen.
  await dialog.getByRole('radio', { name: 'Task', exact: true }).check()
  assert.deepEqual(await epicOptions(), ['All Epics', '#100 Quality stream', `#${absence} Team Holidays & Trainings`])
  await dialog.getByRole('radio', { name: 'Time Writing task' }).check()
  await epic.locator('option', { hasText: 'Team Holidays & Trainings' }).waitFor({ state: 'detached' })
  assert.equal(await epic.inputValue(), '')
  assert.deepEqual(await featureOptions(), ['#200 Core platform Quality stream'])
  assert.deepEqual(errors, [])
  await context.close()
})

// WCAG contrast of two computed colours ("rgb(r, g, b)").
const luminance = (color) => { const [r, g, b] = color.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number).map((value) => { const c = value / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }

test('TC-ACT-28: leave and holidays after a divider, as one block in a contrasting colour with a rounded teal outline on all sides, lighter than the page in the dark theme, training with the work rows, whatever the sort', async () => {
  const { page, context, errors } = await openTimeWriting()
  const activities = page.locator('.data-table.act-table')
  const divider = activities.locator('tbody tr.act-absence-head')
  await divider.waitFor()
  assert.match(await text(divider), /^Leave and holidays Leave Calendar Holiday Calendar ▸ Leave to add \(3\)/)
  await activities.getByRole('button', { name: /Leave to add/ }).click()
  await activities.locator('tbody tr.act-leave-row').first().waitFor()
  // Work and training rows (the project Task, the training Task of the month and the training row to add), the divider,
  // then only leave and holidays (the holiday Task and the three leave rows to add) — also after a sort.
  const parts = () => activities.locator('tbody tr').evaluateAll((rows) => {
    const at = rows.findIndex((row) => row.classList.contains('act-absence-head'))
    const pills = (list) => list.map((row) => row.querySelector('.act-kind')?.textContent.trim() ?? 'work').sort()
    return { above: pills(rows.slice(0, at)), below: pills(rows.slice(at + 1)), belowAbsence: rows.slice(at + 1).every((row) => row.classList.contains('act-absence')), aboveAbsence: rows.slice(0, at).some((row) => row.classList.contains('act-absence')) }
  })
  const expected = { above: ['Training', 'Training', 'work'], below: ['PTO', 'Public holiday', 'Sick Leave', 'Unplanned Leave'], belowAbsence: true, aboveAbsence: false }
  assert.deepEqual(await parts(), expected)
  for (const heading of ['Planned (h)', 'Activity']) {
    await activities.locator('thead').getByRole('button', { name: heading, exact: true }).click()
    await activities.locator('thead th[aria-sort="ascending"]', { hasText: heading }).waitFor()
    assert.deepEqual(await parts(), expected, `sorted by ${heading}`)
    await activities.locator('thead').getByRole('button', { name: new RegExp(`^${heading.replace(/[()]/g, '\\$&')}`) }).click()
    await activities.locator('thead th[aria-sort="descending"]', { hasText: heading }).waitFor()
    assert.deepEqual(await parts(), expected, `sorted by ${heading}, descending`)
  }
  // The training row to add is never pre-ticked.
  assert.equal(await activities.getByRole('checkbox', { name: 'Add Pat Doe - GMP refresher training', exact: true }).isChecked(), false)
  // The export follows the sections too (sorted by Activity, descending): the work and training rows first, then the
  // leave and holiday rows.
  await activities.getByRole('button', { name: /^Export/ }).click()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: 'CSV (.csv)' }).click()])
  const exported = (await readFile(await download.path(), 'utf8')).replace(/^\uFEFF/, '').trim().split(/\r?\n/).slice(1)
  const partOf = (line) => /Public Holiday - USA|\| (PTO|Sick Leave|Unplanned Leave) \|/.test(line) ? 'leave' : /GMP refresher training|37786/.test(line) ? 'training' : 'work'
  const order = exported.map(partOf)
  assert.deepEqual(order.slice(3), ['leave', 'leave', 'leave', 'leave'], exported.join('\n'))
  assert.deepEqual(order.slice(0, 3).sort(), ['training', 'training', 'work'], exported.join('\n'))
  // Tick one row to add: its hour fields open.
  await activities.getByRole('checkbox', { name: 'Add Pat Doe | PTO | Time Writing', exact: true }).check()
  const colours = () => page.evaluate(() => {
    const css = (element, property) => getComputedStyle(element)[property]
    // The colour a cell is seen on: its own background, else the first ancestor's that is not transparent.
    const seen = (element) => { for (let at = element; at; at = at.parentElement) { const bg = css(at, 'backgroundColor'); if (bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') return bg } return css(document.body, 'backgroundColor') }
    const card = document.querySelector('.act-card'), rows = [...document.querySelectorAll('.data-table.act-table tbody tr')]
    const work = rows.find((row) => !row.classList.contains('act-absence') && !row.querySelector('.act-kind')), head = rows.find((row) => row.classList.contains('act-absence-head'))
    const absence = rows.filter((row) => row.classList.contains('act-absence') && !row.classList.contains('act-absence-head'))
    const holiday = absence.find((row) => row.textContent.includes('Public holiday'))
    const pto = absence.find((row) => row.classList.contains('act-leave-row') && row.textContent.includes('| PTO |')), field = pto.querySelector('input.act-hours:not(:disabled)')
    const pill = holiday.querySelector('.act-kind'), link = holiday.querySelector('a.act-id'), note = holiday.querySelector('td small')
    return {
      cardBg: css(card, 'backgroundColor'), cardText: css(card, 'color'),
      workOwnBg: css(work.querySelector('td'), 'backgroundColor'), workBg: seen(work.querySelector('td')), workText: css(work, 'color'), workEdge: css(work.querySelector('td'), 'boxShadow'),
      dividerBg: seen(head.querySelector('td')),
      // ACT-39: a row of the block with an unsaved change (the PTO row ticked above) has the amber tint instead; the
      // rows without one share the block's background.
      absenceBgs: absence.filter((row) => !row.classList.contains('act-changed')).flatMap((row) => [...row.querySelectorAll('td')].map((cell) => seen(cell))),
      changedRows: absence.filter((row) => row.classList.contains('act-changed')).length,
      changedBgs: absence.filter((row) => row.classList.contains('act-changed')).flatMap((row) => [...row.querySelectorAll('td')].map((cell) => seen(cell))),
      // ACT-35: the outline of the block — the line colour, the divider's shadows and corners, each absence row's first and
      // last cell, and the corners of the last row.
      line: (() => { const swatch = document.createElement('span'); swatch.style.color = 'var(--act-leave-line)'; document.body.append(swatch); const value = css(swatch, 'color'); swatch.remove(); return value })(),
      head: { shadow: css(head.querySelector('td'), 'boxShadow'), radius: [css(head.querySelector('td'), 'borderTopLeftRadius'), css(head.querySelector('td'), 'borderTopRightRadius')] },
      sides: absence.map((row) => [css(row.querySelector('td:first-child'), 'boxShadow'), css(row.querySelector('td:last-child'), 'boxShadow')]),
      bottom: (() => { const last = absence.at(-1), first = last.querySelector('td:first-child'), end = last.querySelector('td:last-child'), middle = last.querySelector('td:nth-child(2)')
        return { first: css(first, 'boxShadow'), end: css(end, 'boxShadow'), middle: css(middle, 'boxShadow'), radius: [css(first, 'borderBottomLeftRadius'), css(end, 'borderBottomRightRadius')], last: last === rows.at(-1) } })(),
      rowBg: seen(holiday.querySelector('td')), rowText: css(holiday, 'color'), small: css(note, 'color'), link: css(link, 'color'), pillBg: css(pill, 'backgroundColor'), pillText: css(pill, 'color'), fieldBg: css(field, 'backgroundColor'), fieldText: css(field, 'color'),
    }
  })
  // Away from the rows, so no row is read with its hover colour.
  await page.mouse.move(1, 1)
  const inTheme = async (theme) => {
    await page.evaluate((value) => document.documentElement.setAttribute('data-theme', value), theme)
    await page.waitForFunction((value) => document.documentElement.getAttribute('data-theme') === value, theme)
    return colours()
  }
  const light = await inTheme('light'), dark = await inTheme('dark')
  assert.notEqual(light.cardBg, dark.cardBg, 'the page follows the theme')
  assert.notEqual(light.rowBg, dark.rowBg, 'the block follows the theme too (no fixed colour)')
  for (const [name, set] of [['light', light], ['dark', dark]]) {
    // The work rows are unchanged: no background of their own, on the card, the card's text colour, no edge.
    assert.equal(set.workOwnBg, 'rgba(0, 0, 0, 0)', `${name}: a work row has no background of its own`)
    assert.equal(set.workBg, set.cardBg, `${name}: the work rows sit on the card`)
    assert.equal(set.workText, set.cardText, `${name}: the work rows keep the card's text colour`)
    assert.equal(set.workEdge, 'none', `${name}: no edge on the work rows`)
    // One block: the divider and every cell of every absence row share one background, unlike the work rows and the card.
    assert.ok(set.absenceBgs.length > 0)
    for (const bg of set.absenceBgs) assert.equal(bg, set.dividerBg, `${name}: one background for the divider and the absence rows`)
    // ACT-39 (TC-ACT-33): the ticked PTO row is the one unsaved row — amber in every cell, inside the same outline (below).
    assert.equal(set.changedRows, 1, `${name}: only the ticked row is marked`)
    assert.ok(set.changedBgs.length > 0)
    for (const bg of set.changedBgs) assert.equal(bg, name === 'light' ? 'rgb(253, 243, 220)' : 'rgb(53, 42, 18)', `${name}: the unsaved row of the block has the amber tint`)
    assert.notEqual(set.dividerBg, set.workBg, `${name}: the block differs from the work rows`)
    assert.notEqual(set.dividerBg, set.cardBg, `${name}: the block differs from the card`)
    // Grouped (ACT-35): one 2 px outline in the line colour on all four sides of the block, with rounded corners — the top,
    // left and right of the divider, the left and right of every absence row, the bottom of the last row.
    const edge = (x, y) => `${set.line} ${x}px ${y}px 0px 0px inset`
    for (const part of [edge(2, 0), edge(-2, 0), edge(0, 2)]) assert.ok(set.head.shadow.includes(part), `${name}: the divider has ${part} (${set.head.shadow})`)
    assert.deepEqual(set.head.radius, ['10px', '10px'], `${name}: the top corners rounded`)
    for (const [left, right] of set.sides) {
      assert.ok(left.includes(edge(2, 0)), `${name}: the left edge on every absence row (${left})`)
      assert.ok(right.includes(edge(-2, 0)), `${name}: the right edge on every absence row (${right})`)
    }
    assert.equal(set.bottom.last, true, `${name}: the block ends the table`)
    for (const cell of [set.bottom.first, set.bottom.middle, set.bottom.end]) assert.ok(cell.includes(edge(0, -2)), `${name}: the bottom edge under the last row (${cell})`)
    assert.deepEqual(set.bottom.radius, ['10px', '10px'], `${name}: the bottom corners rounded`)
    for (const [what, fore, back] of [['text', set.rowText, set.rowBg], ['small line', set.small, set.rowBg], ['link', set.link, set.rowBg], ['pill', set.pillText, set.pillBg], ['hour field', set.fieldText, set.fieldBg]]) {
      assert.ok(contrast(fore, back) >= 4.5, `${name} page, ${what}: ${contrast(fore, back).toFixed(2)}:1 (${fore} on ${back})`)
    }
  }
  // ACT-36: teal, not purple — the pale teal in the light theme, a teal lighter than the page in the dark theme, its text
  // still at ≥ 4.5:1 (checked above); the outline in the teal line colour.
  assert.equal(light.rowBg, 'rgb(213, 242, 238)', 'light: the pale teal of the leave block')
  assert.equal(dark.rowBg, 'rgb(17, 68, 64)', 'dark: the teal of the leave block')
  assert.deepEqual([light.line, dark.line], ['rgb(13, 148, 136)', 'rgb(45, 212, 191)'], 'the teal outline in both themes')
  await inTheme('light')
  await activities.scrollIntoViewIfNeeded()
  await shot(page, 'holiday-section')
  assert.deepEqual(errors, [])
  await context.close()
})
