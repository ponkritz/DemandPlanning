import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { loadSample, navigate, openPage, startApp, text } from './helpers.mjs'

// New Feature on one page (BKL-63…BKL-67; TC-BKL-52 to TC-BKL-56, UAT TC-BKL-52 and TC-BKL-55) against a mocked
// dev.azure.com that records every create: Epic #100 whose Epic setup has two title fields (a list and a text) and
// whose Feature setup has a DoD, one User Story and a default Original Estimate of 8 h; Sprints dated around today, so
// the case holds whenever it runs. The saved PAT loads the Sprints by itself (BKL-65); the Time Writing section lists
// one row per month from this month to the Target date's month, the default pre-filled in each; one month is cleared,
// so it gets no Task (BKL-66); the create bodies show a Task only for the months with hours, the Time Writing story
// always. A second run without a saved PAT asks for it in place of the Sprint select. Synthetic data only; every step
// waits for what it needs, never for a time. E2E_SHOTS=<folder> saves screenshots (device scale factor 2).
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const shots = process.env.E2E_SHOTS
const shot = async (page, name, locator) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await (locator ?? page).screenshot({ path: `${shots}/${name}.png` }) }

const now = new Date()
const at = (days) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + days)).toISOString().slice(0, 10)
const day = (months, date) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + months, date)).toISOString().slice(0, 10)
const label = (months) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + months, 1)).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })

const sprints = [['Sprint 1', at(-50), at(-11)], ['Sprint 2', at(-10), at(10)], ['Sprint 3', at(11), at(60)]]
const raw = (id, type, title, parent) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Quality', 'System.WorkItemType': type, 'System.Title': title, 'System.State': 'Active', 'System.AreaPath': 'Quality\\Imaging', 'System.IterationPath': 'Quality\\PI 1', ...(parent ? { 'System.Parent': parent } : {}), 'System.AssignedTo': { displayName: 'Rita Gomez', uniqueName: 'rita.gomez@example.com' } } })
const node = (path, children = [], attributes) => ({ name: path.split('\\').at(-1) || 'Quality', path: `\\Quality\\Iteration${path ? `\\${path}` : ''}`, ...(attributes ? { attributes } : {}), children })
// dev.azure.com: the Epics #100 and #101, the Sprints, and every create recorded with its fields.
function fakeAzure({ refuseIterationsFor = '' } = {}) {
  const world = [raw(100, 'Epic', 'Imaging releases'), raw(101, 'Epic', 'Other work'), raw(200, 'Feature', 'Team admin', 100)]
  const creates = []
  let next = 1000
  const route = (route) => {
    const request = route.request(), url = new URL(request.url()), path = decodeURIComponent(url.pathname)
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Quality\\Imaging', includeChildren: true }] })
    if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: [{ target: { id: 100 } }, { target: { id: 101 } }] })
    if (path.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: world.filter((item) => ids.includes(item.id)) }) }
    if (path.endsWith('/_apis/wit/wiql')) {
      const query = JSON.parse(request.postData() ?? '{}').query ?? ''
      const one = /\[System\.Parent\] = (\d+)/.exec(query), many = /\[System\.Parent\] IN \(([\d,\s]+)\)/.exec(query)
      const parents = one ? [Number(one[1])] : (many?.[1] ?? '').split(',').map(Number), after = Number(/\[System\.Id\] > (\d+)/.exec(query)?.[1] ?? 0)
      return json({ workItems: world.filter((item) => parents.includes(item.fields['System.Parent']) && item.id > after).map((item) => ({ id: item.id })) })
    }
    // refuseIterationsFor: this PAT cannot read the Sprints (Basic auth with an empty user name).
    if (/\/_apis\/(work\/teamsettings|wit\/classificationnodes)\/iterations$/.test(path) && refuseIterationsFor && (request.headers().authorization ?? '').includes(Buffer.from(`:${refuseIterationsFor}`).toString('base64'))) return json({ message: 'TF400813: The user is not authorized to access this resource.' }, 401)
    if (path.endsWith('/_apis/work/teamsettings/iterations')) return json({ value: sprints.map(([name, start, finish]) => ({ name, path: `Quality\\PI 1\\${name}`, attributes: { startDate: `${start}T00:00:00Z`, finishDate: `${finish}T00:00:00Z` } })) })
    if (path.endsWith('/_apis/wit/classificationnodes/iterations')) return json(node('', [node('PI 1', sprints.map(([name, start, finish]) => node(`PI 1\\${name}`, [], { startDate: `${start}T00:00:00Z`, finishDate: `${finish}T00:00:00Z` })))]))
    const create = /\/_apis\/wit\/workitems\/\$(.+)$/.exec(path)
    if (create && request.method() === 'POST') {
      const type = create[1], patch = JSON.parse(request.postData() ?? '[]')
      const fields = Object.fromEntries(patch.filter((entry) => entry.path.startsWith('/fields/')).map((entry) => [entry.path.slice(8), entry.value]))
      const parent = Number(/\/workItems\/(\d+)$/.exec(patch.find((entry) => entry.path === '/relations/-')?.value?.url ?? '')?.[1] ?? 0)
      if (url.searchParams.get('validateOnly') === 'true') return json({ id: 0, fields: {} })
      const item = { id: ++next, rev: 1, fields: { 'System.TeamProject': 'Quality', 'System.WorkItemType': type, 'System.State': 'New', 'System.IterationPath': 'Quality', ...fields, 'System.Parent': parent, 'System.AssignedTo': { displayName: fields['System.AssignedTo'], uniqueName: fields['System.AssignedTo'] } } }
      world.push(item); creates.push({ type, fields, parent, id: item.id })
      return json(item)
    }
    const update = /\/_apis\/wit\/workitems\/(\d+)$/.exec(path)
    if (update && request.method() === 'PATCH') { const item = world.find((entry) => entry.id === Number(update[1])); for (const entry of JSON.parse(request.postData() ?? '[]')) if (entry.path?.startsWith('/fields/')) item.fields[entry.path.slice(8)] = entry.value; return json(item) }
    return json({ value: [] })
  }
  return { route, creates }
}

const empty = { title: '', description: '', assignedTo: '', areaPath: '', iterationPath: '' }
const epicSetup = { schema: 1, kind: 'epic-setup', lists: [{ id: 'program', name: 'Program', values: ['Imaging', 'Care'] }], epics: [{ epicId: 100, epicTitle: 'Imaging releases', fields: [{ label: 'Program', type: 'list', list: 'program', ifEmpty: 'block', into: 'title' }, { label: 'Release', type: 'text', ifEmpty: 'block', into: 'title' }] }] }
const featureSetup = { schema: 1, kind: 'feature-setup', epics: [{ epicId: 100, epicTitle: 'Imaging releases', featureDoD: 'Released and verified.', stories: [{ title: 'Release notes', description: '' }], timeWritingStory: { ...empty, title: '{feature} - Time Writing' }, task: { ...empty, title: '{month} | {feature}', originalEstimate: 8 } }] }
const profile = (token) => ({ id: 'tw', url: 'https://dev.azure.com/example/Quality/_backlogs/backlog/Team%20A/Epics', token, reason: 'QMS-0025', role: 'time-tracking', showInMenu: true, creatorEmail: 'lead@example.com' })

async function openForm({ token = 'x'.repeat(52), dark = false, refuseIterations = false } = {}) {
  const azure = fakeAzure({ refuseIterationsFor: refuseIterations ? token : '' })
  const opened = await openPage(app, { width: 1440, height: 1000, scale: shots ? 2 : undefined, roles: true, init: ({ list, epics, features, dark }) => {
    localStorage.setItem('demand-planning-work-email-v1', 'lead@example.com')
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(list))
    localStorage.setItem('demand-planning-epic-setup-v1', JSON.stringify(epics))
    localStorage.setItem('demand-planning-feature-setup-v1', JSON.stringify(features))
    if (dark) localStorage.setItem('demand-planning-theme', 'dark')
  }, initArg: { list: [profile(token)], epics: epicSetup, features: featureSetup, dark }, routes: (context) => context.route('https://dev.azure.com/**', azure.route) })
  for (const title of ['Get started', 'Could not fetch from Azure DevOps']) {
    const dialog = opened.page.getByRole('dialog').filter({ hasText: title })
    await opened.page.addLocatorHandler(dialog, () => dialog.getByRole('button', { name: 'Close', exact: true }).last().click())
  }
  await navigate(opened.page, 'QMS-0025')
  await opened.page.getByRole('button', { name: '＋ New Feature' }).first().click()
  const form = opened.page.locator('form.nf-form')
  await form.waitFor()
  return { ...opened, azure, form }
}
async function finished(page, pattern) {
  const jobs = page.locator('.jobs-button')
  await jobs.waitFor()
  await jobs.click()
  const panel = page.getByRole('dialog', { name: 'Background jobs' })
  await panel.getByText(pattern).first().waitFor()
  return text(panel)
}
const missing = (form) => text(form.locator('.nf-missing'))
// A section of the form by its heading (the Feature section is the first one).
const section = (form, name) => name === 'Feature' ? form.locator('section.nf-section').first() : form.locator('section.nf-section', { has: form.page().locator('h3', { hasText: name }) })

test('TC-BKL-52: New Feature on one page, Epic first — the sections appear once the Epic is chosen, the Epic’s title fields build the title, the saved PAT loads the Sprints by itself, one line says what is missing, Enter never creates (TC-BKL-53, TC-BKL-54, TC-BKL-56)', async () => {
  const { page, context, errors, form, azure } = await openForm()
  const modal = page.locator('.modal').filter({ has: form })
  // On open: only the Parent Epic and the "* Required" legend.
  assert.match(await text(form.locator('.required-legend')), /\* Required/)
  assert.deepEqual(await form.locator('h3').allInnerTexts(), [], 'no section headings before an Epic is chosen')
  assert.equal(await form.getByLabel('Feature title').count(), 0, 'no title field yet')
  assert.equal(await missing(form), 'To create it, choose the Parent Epic first.')
  assert.equal(await form.getByRole('button', { name: 'Create Feature' }).isDisabled(), true)
  assert.equal(await form.getByRole('button', { name: /Continue|Next/ }).count(), 0, 'no steps')
  await shot(page, 'on-open', modal)
  // An Epic with title fields: the four sections, in order; the fields come before the title, which is built from them.
  await form.getByLabel('Parent Epic').selectOption({ label: '#100 · Imaging releases' })
  await form.getByRole('heading', { name: 'Time Writing' }).waitFor()
  assert.deepEqual((await form.locator('h3').allInnerTexts()).map((entry) => entry.replace(/\s*ⓘ$/, '').trim()), ['Feature', 'Acceptance Criteria (Feature DoD)', 'User Stories', 'Time Writing'])
  const labels = (await section(form, 'Feature').locator('.field-label, .nf-pair > label').allInnerTexts()).map((entry) => entry.split('\n')[0].replace(/\s*\*$/, '').trim())
  assert.deepEqual(labels.slice(0, 4), ['Parent Epic', 'Program', 'Release', 'Feature title'], 'the Epic’s title fields first, then the title')
  assert.match(await text(section(form, 'Feature')), /Created as New, in the Area of the Parent Epic\./)
  assert.doesNotMatch(await text(section(form, 'Feature')), /\bState\b|FEATURE|↻ Reload|PAT —/, 'no State or Area fields, no FEATURE marker, no Reload, no PAT field')
  // BKL-65: the saved PAT loaded the Sprints by itself; the current one is chosen.
  const sprint = form.getByLabel('PI → Sprint', { exact: true })
  await form.locator('select[aria-label="PI → Sprint"] option:checked', { hasText: 'Sprint 2' }).waitFor({ state: 'attached' })
  assert.equal(await form.getByRole('button', { name: 'Use another PAT' }).count(), 1, 'a small link beside PI → Sprint')
  assert.equal(await missing(form), 'To create it, fill in Program, Release, the Feature title.', 'the DoD comes from the Epic setup')
  await form.locator('.nf-fields select').first().selectOption('Imaging')
  await form.locator('.nf-fields input').first().fill('4.2')
  const title = form.getByLabel('Feature title')
  assert.equal(await title.inputValue(), 'Imaging | 4.2', 'built from the fields above')
  assert.match(await text(form.locator('.nf-title-note')), /^Built from the fields above\.$/)
  await shot(page, 'title-fields', section(form, 'Feature'))
  assert.equal(await form.getByLabel(/^Acceptance Criteria \(Feature DoD\)/).inputValue(), 'Released and verified.')
  assert.equal(await form.locator('.nf-missing').count(), 0, 'nothing missing: no line')
  assert.equal(await form.getByRole('button', { name: 'Create Feature' }).isDisabled(), false)
  // Changed by hand: it no longer follows the fields.
  await title.fill('Imaging | 4.2 | Hotfix')
  await form.locator('.nf-title-note', { hasText: 'changed by hand; it no longer follows them' }).waitFor()
  await form.locator('.nf-fields input').first().fill('4.3')
  assert.equal(await title.inputValue(), 'Imaging | 4.2 | Hotfix', 'a field changed later does not undo the hand edit')
  // BKL-67: one ⓘ beside the User Stories heading; the stories, Track hours per User Story, Your own User Story.
  const stories = section(form, 'User Stories')
  assert.equal(await stories.getByRole('button', { name: 'About the User Stories' }).count(), 1)
  assert.doesNotMatch(await text(stories), /Always:|Paths and assignment/)
  assert.match(await text(stories), /Release notes.*Track hours per User Story.*Your own User Story/s)
  // Enter in a field never creates the Feature.
  await title.press('Enter')
  assert.equal(await form.isVisible(), true, 'still open after Enter')
  assert.equal(azure.creates.length, 0, 'nothing written')
  // A required field emptied: the line names it again.
  await form.locator('.nf-fields input').first().fill('')
  assert.equal(await missing(form), 'To create it, fill in Release.')
  // Changing the Epic resets what depends on it: the title, its fields, the DoD, the hours.
  await form.getByLabel('Parent Epic').selectOption({ label: '#101 · Other work' })
  await form.locator('.nf-title-note', { hasText: 'This Epic has no title fields set up: type the title.' }).waitFor()
  assert.equal(await form.getByLabel('Feature title').inputValue(), '', 'the title starts again')
  assert.equal(await form.locator('.nf-fields').count(), 0)
  assert.equal(await form.getByLabel(/^Acceptance Criteria \(Feature DoD\)/).inputValue(), '', 'this Epic has no DoD set up')
  assert.equal(await missing(form), 'To create it, fill in the Feature title, the Acceptance Criteria (Feature DoD).')
  assert.equal(await sprint.inputValue() !== '', true, 'the Sprint chosen stays')
  await form.getByRole('button', { name: 'Cancel' }).click()
  assert.equal(await page.locator('form.nf-form').count(), 0)
  assert.equal(azure.creates.length, 0)
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-BKL-55: New Feature Time Writing — one row per month to the Target date, the Epic default pre-filled, a cleared month gets no Task; the Time Writing User Story is always created', async () => {
  const { page, context, errors, form, azure } = await openForm()
  await form.getByLabel('Parent Epic').selectOption({ label: '#100 · Imaging releases' })
  await form.locator('.nf-fields select').first().selectOption('Imaging')
  await form.locator('.nf-fields input').first().fill('5.0')
  await form.locator('select[aria-label="PI → Sprint"] option:checked', { hasText: 'Sprint 2' }).waitFor({ state: 'attached' })
  const tw = section(form, 'Time Writing')
  const months = async () => (await tw.locator('tbody th').allInnerTexts()).map((entry) => entry.replace(/\s*·\s*ad-hoc$/, '').trim())
  assert.deepEqual(await months(), [label(0)], 'no dates: this month only')
  assert.equal(await tw.getByLabel(`Original Estimate (h) ${label(0)}`).inputValue(), '8', 'the Epic default pre-filled')
  assert.equal(await tw.getByRole('checkbox').count(), 0, 'no month Tasks tick box')
  await form.getByLabel('Target date', { exact: true }).fill(day(2, 15))
  await tw.getByLabel(`Original Estimate (h) ${label(2)}`).waitFor()
  assert.deepEqual(await months(), [label(0), label(1), label(2)], 'one row per month up to the Target date')
  assert.deepEqual(await tw.locator('tbody td.nf-task').allInnerTexts(), ['Created', 'Created', 'Created'], 'the default counts as hours')
  assert.equal(await tw.getByLabel(`Completed Work (h) ${label(1)}`).isDisabled(), true, 'no Completed Work for a future month')
  assert.equal(await tw.getByLabel(`Completed Work (h) ${label(0)}`).isDisabled(), false)
  // The middle month cleared: no Task for it; the Total says 16 h and 2 Tasks.
  await tw.getByLabel(`Original Estimate (h) ${label(1)}`).fill('')
  await tw.locator('tbody tr', { hasText: label(1) }).locator('td.nf-task', { hasText: 'No Task' }).waitFor()
  assert.deepEqual(await tw.locator('tfoot td').allInnerTexts(), ['16', '0', '2 Tasks'])
  await tw.getByLabel(`Original Estimate (h) ${label(2)}`).fill('6')
  await tw.getByLabel(`Completed Work (h) ${label(0)}`).fill('2')
  await tw.locator('tfoot td', { hasText: '14' }).waitFor()
  assert.match(await text(tw), /A month gets the Task “\{Month\} \| Imaging \| 5\.0” only when it has hours\. The Epic’s default \(8 h\) is filled in; clear a month for no Task\./)
  assert.match(await text(tw), /The Time Writing User Story “Imaging \| 5\.0 - Time Writing” is always created/)
  await shot(page, 'time-writing-3-months', tw)
  await form.getByRole('button', { name: 'Create Feature' }).click()
  assert.equal(await page.locator('form.nf-form').count(), 0, 'NAV-36: the form closes on Create Feature')
  await finished(page, /Hierarchy complete/)
  const feature = azure.creates.find((entry) => entry.type === 'Feature')
  assert.equal(feature.fields['System.Title'], 'Imaging | 5.0')
  assert.equal(feature.fields['System.AreaPath'], 'Quality\\Imaging', 'the Area of the Parent Epic')
  assert.match(feature.fields['System.Description'], /^Feature DoD: Released and verified\./)
  const story = azure.creates.filter((entry) => entry.type === 'User Story' && entry.fields['System.Title'] === 'Imaging | 5.0 - Time Writing')
  assert.equal(story.length, 1, 'the Time Writing User Story, once')
  const tasks = azure.creates.filter((entry) => entry.type === 'Task')
  assert.deepEqual(tasks.map((entry) => entry.fields['System.Title']), [`${label(0)} | Imaging | 5.0`, `${label(2)} | Imaging | 5.0`], 'a Task only for the months with hours')
  assert.ok(tasks.every((entry) => entry.parent === story[0].id), 'under the Time Writing story')
  assert.deepEqual(errors, [])
  await context.close()

  // No hours in any month: the Feature and its Time Writing story, no Task.
  const second = await openForm()
  await second.form.getByLabel('Parent Epic').selectOption({ label: '#100 · Imaging releases' })
  await second.form.locator('.nf-fields select').first().selectOption('Care')
  await second.form.locator('.nf-fields input').first().fill('1.0')
  await second.form.locator('select[aria-label="PI → Sprint"] option:checked', { hasText: 'Sprint 2' }).waitFor({ state: 'attached' })
  const row = section(second.form, 'Time Writing')
  await row.getByLabel(`Original Estimate (h) ${label(0)}`).fill('')
  await row.locator('tfoot td', { hasText: '0 Tasks' }).waitFor()
  await second.form.getByRole('button', { name: 'Create Feature' }).click()
  assert.match(await finished(second.page, /Hierarchy complete/), /no month Task \(no month has hours; add one with ＋ Time Writing Task\)/)
  assert.deepEqual(second.azure.creates.map((entry) => entry.type), ['Feature', 'User Story', 'User Story'], 'the Feature, its User Story and the Time Writing story; no Task')
  assert.equal(second.azure.creates.at(-1).fields['System.Title'], 'Care | 1.0 - Time Writing')
  assert.deepEqual(second.errors, [])
  await second.context.close()
})

test('TC-BKL-54: the PAT out of the form — without a saved PAT one line with a password PAT and Load Sprints stands in place of the Sprint select; a saved PAT that cannot read the Sprints brings the line with the reason; Use another PAT', async () => {
  // (1) The synthetic sample: no PAT saved; the Sprints are served once a PAT is typed, every other call refused.
  const sample = await openPage(app, { width: 1440, height: 1000, scale: shots ? 2 : undefined, roles: true })
  const dates = { startDate: `${at(-20)}T00:00:00Z`, finishDate: `${at(40)}T00:00:00Z` }, current = { startDate: `${at(-5)}T00:00:00Z`, finishDate: `${at(9)}T00:00:00Z` }
  await sample.context.route(/dev\.azure\.com/, (route) => /teamsettings\/iterations/.test(route.request().url())
    ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ value: [{ name: 'PI 99', path: 'E2E\\PI 99', attributes: dates }, { name: 'Sprint 99.1', path: 'E2E\\PI 99\\Sprint 99.1', attributes: current }] }) })
    : route.fulfill({ status: 401, contentType: 'application/json', body: '{"message":"Unauthorized"}' }))
  await loadSample(sample.page)
  await navigate(sample.page, 'QMS-0025')
  await sample.page.getByRole('button', { name: '＋ New Feature' }).first().click()
  let form = sample.page.locator('form.nf-form')
  await form.waitFor()
  await form.getByLabel('Parent Epic').selectOption({ index: 1 })
  let line = form.locator('.nf-pat')
  await line.waitFor()
  assert.equal(await text(line.locator('p')), 'Enter your PAT (Work Items: Read & Write) to load the Sprints. It is saved in this browser only.')
  const pat = line.getByLabel('PAT', { exact: true })
  assert.equal(await pat.getAttribute('type'), 'password')
  assert.equal(await form.locator('select[aria-label="PI → Sprint"]').count(), 0, 'in place of the Sprint select')
  assert.equal(await form.getByRole('button', { name: 'Use another PAT' }).count(), 0)
  assert.equal(await line.getByRole('button', { name: 'Load Sprints' }).isDisabled(), true, 'nothing to load with yet')
  await form.getByLabel('Feature title').fill('Synthetic | Service | 1.0')
  assert.match(await missing(form), /your PAT, to load the Sprints/)
  await shot(sample.page, 'without-pat', sample.page.locator('.modal').filter({ has: form }))
  await pat.fill('e2e-token-0123456789')
  await line.getByRole('button', { name: 'Load Sprints' }).click()
  await form.locator('select[aria-label="PI → Sprint"] option:checked', { hasText: 'Sprint 99.1' }).waitFor({ state: 'attached' })
  assert.equal(await form.locator('.nf-pat').count(), 0, 'the line goes once the Sprints are read')
  await form.getByRole('button', { name: 'Use another PAT' }).click()
  await form.locator('.nf-pat').waitFor()
  assert.equal(await form.getByLabel('PAT', { exact: true }).inputValue(), '', 'another PAT is typed afresh')
  await form.getByRole('button', { name: 'Cancel' }).click()
  assert.deepEqual(sample.errors.filter((entry) => !/401|Unauthorized/.test(entry)), [])
  await sample.context.close()

  // (2) A saved PAT that cannot read the Sprints (refused once): the line, with the reason; a PAT typed loads them. Dark mode.
  const saved = await openForm({ dark: true, refuseIterations: true })
  form = saved.form
  await form.getByLabel('Parent Epic').selectOption({ label: '#100 · Imaging releases' })
  line = form.locator('.nf-pat')
  await line.waitFor()
  assert.match(await text(line.locator('p')), /^The Sprints could not be read with the saved PAT \(.+\)\. Enter your PAT \(Work Items: Read & Write\) to load the Sprints\./)
  await form.locator('.nf-fields select').first().selectOption('Imaging')
  await form.locator('.nf-fields input').first().fill('4.2')
  await line.getByLabel('PAT', { exact: true }).fill('e2e-token-0123456789')
  await line.getByRole('button', { name: 'Load Sprints' }).click()
  await form.locator('select[aria-label="PI → Sprint"] option:checked', { hasText: 'Sprint 2' }).waitFor({ state: 'attached' })
  assert.equal(await form.locator('.nf-missing').count(), 0, 'nothing missing')
  await shot(saved.page, 'dark-mode', saved.page.locator('.modal').filter({ has: form }))
  await form.getByRole('button', { name: 'Cancel' }).click()
  assert.equal(saved.azure.creates.length, 0)
  assert.deepEqual(saved.errors, [])
  await saved.context.close()
})
