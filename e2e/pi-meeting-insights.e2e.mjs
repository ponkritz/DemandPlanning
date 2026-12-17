import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { navigate, openPage, startApp, clickMeeting, classicMeeting } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'
import { buildReviewComment } from '../src/piReviewPost.ts'
import { builtInFormSetup, serializePiFormSetup } from '../src/piReviewSetup.ts'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'
import { emptyFile, emptyMapping, serializeToolValidations, toolKey } from '../src/toolValidations.ts'
import { unzip } from '../src/xlsx.ts'

// PIS-01…12 (TC-PIS-20): the Tool Owner ticks Insights of PI Review → Summary as slides; Conduct PI Meeting and Download .pptx hold
// them. Against a mocked GitHub (access.json, pi-review-form.json, tool-validations.json) and a fake dev.azure.com dated around today.
// Synthetic data only; every step waits for what it needs, never for a time (CI-12).
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const dayFromToday = (offset) => { const now = new Date(); return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset)).toISOString().slice(0, 10) }
const start = dayFromToday(-65)
const rita = { displayName: 'Rita Gomez', uniqueName: 'rita.gomez@example.com' }
const raw = (id, type, title, iterationPath, parent) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Project', 'System.WorkItemType': type, 'System.Title': title, 'System.State': 'Active', 'System.AreaPath': 'Project\\Quality', 'System.IterationPath': iterationPath, ...(parent ? { 'System.Parent': parent } : {}), 'System.AssignedTo': rita } })
const world = [raw(100, 'Epic', 'Lab tools', 'Project'), raw(201, 'Feature', 'Lab rig upgrade', 'Project\\PI 2026.4', 100)]
const span = (from, to) => ({ startDate: `${from}T00:00:00Z`, finishDate: `${to}T00:00:00Z` })
const node = (path, children = [], attributes) => ({ name: path.split('\\').at(-1) || 'Project', path: `\\Project\\Iteration${path ? `\\${path}` : ''}`, ...(attributes ? { attributes } : {}), children })
const tree = () => node('', [node('PI 2026.4', [], span(start, dayFromToday(25))), node('PI 2027.1', [], span(dayFromToday(26), dayFromToday(115)))])
const comments = { 201: [{ id: 12, text: buildReviewComment({ learnings: 'Calibrate first', struggles: 'Vendor late', move: 'No', moveReason: '', movePi: 'PI 2027.1', remarks: '', mode: 'Discuss during Meeting', reviewedPi: 'PI 2026.4' }), createdBy: rita, createdDate: `${dayFromToday(-5)}T10:00:00Z` }] }
function fakeAzure(route) {
  const request = route.request(), url = new URL(request.url()), path = decodeURIComponent(url.pathname)
  const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Project\\Quality', includeChildren: true }] })
  if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: [{ target: { id: 100 } }] })
  if (path.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: world.filter((item) => ids.includes(item.id)) }) }
  if (path.endsWith('/_apis/wit/wiql')) {
    const query = JSON.parse(request.postData() ?? '{}').query ?? ''
    const parents = (/\[System\.Parent\] IN \(([\d,]+)\)/.exec(query)?.[1] ?? '').split(',').map(Number), after = Number(/\[System\.Id\] > (\d+)/.exec(query)?.[1] ?? 0)
    return json({ workItems: world.filter((item) => parents.includes(item.fields['System.Parent']) && item.id > after).map((item) => ({ id: item.id })) })
  }
  if (path.endsWith('/_apis/wit/classificationnodes/iterations')) return json(tree())
  const found = /\/_apis\/wit\/workItems\/(\d+)\/comments$/.exec(path)
  if (found) { const list = comments[Number(found[1])] ?? []; return json({ comments: list, count: list.length }) }
  return json({ value: [] })
}

const policy = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.members = { 'rita.gomez@example.com': ['Tool Owner'] }; return serializeAccess(value) }
const stream = { stream: { inSource: true } }
const entry = (name, version, offset, validated) => ({ key: toolKey(name, version), name, version, manual: [], sources: stream, addedAt: '2026-01-01T00:00:00Z', ...(offset == null ? {} : { dueDate: dayFromToday(offset) }), ...(validated == null ? {} : { validationDate: dayFromToday(validated) }) })
const toolsFile = serializeToolValidations({ ...emptyFile(), defaultDays: 30, tools: [entry('Torque Analyzer', '2.0', -5), entry('Leak Tester', '5.2', 3), entry('Scale Bridge', '1.0', 10), entry('Report Builder', '9', 400, -3), entry('Manual Caliper App', '1', null)] })
const until = async (check, what) => { for (const end = Date.now() + 60000; Date.now() < end;) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)) } assert.fail(`timed out waiting for ${what}`) }
const sections = (page) => page.getByRole('tablist', { name: 'PI Review sections' })

test('TC-PIS-20: the Tool Owner ticks two Insights of PI Review → Summary as slides of one topic, and Conduct PI Meeting and Download .pptx hold them — “Tool Validation – Pg 1 / Pg 2”, “Conducted by” on the first slide, the .pptx with a figures table and no chart picture', async () => {
  // The meeting's Subtitle does not hold {builtBy}, so “Conducted by <name>” is not a duplicate (PIS-12).
  const meeting = classicMeeting({ subtitle: 'Built {date}, {time}' })
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start, meeting }), 'tool-validations.json': toolsFile } })
  const profile = { id: 'tw-insights', url: 'https://dev.azure.com/example/Project/_backlogs/backlog/Team%20A/Features', reason: 'Time Writing', token: 'x'.repeat(52), role: 'time-tracking', creatorEmail: 'rita.gomez@example.com' }
  const { page, context, errors } = await openPage(app, { width: 1440, height: 900, init: ({ connection }) => {
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify([connection]))
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', 'rita.gomez@example.com')
  }, initArg: { connection: profile } })
  await page.emulateMedia({ colorScheme: 'light' })
  await context.route('https://api.github.com/**', gh.route)
  await context.route('https://dev.azure.com/**', fakeAzure)
  const guide = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(guide, () => guide.getByRole('button', { name: 'Close', exact: true }).last().click())
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/201"]').waitFor()
  await sections(page).getByRole('tab', { name: 'Summary' }).click()

  // PIS-01…03: two Insights over the Tool Validations master list, ticked as slides — same topic in other spelling, pages 1 and 2.
  const insights = page.locator('.builtin-insights')
  const addInsight = async (title, topic, pageNumber) => {
    await insights.getByRole('button', { name: '＋ Add block…' }).click()
    const block = page.getByRole('dialog', { name: 'Add a block' })
    await block.getByLabel('Title').fill(title)
    await block.getByRole('radio', { name: 'Bar chart' }).check()
    await block.getByLabel('Data source').selectOption('tools:master')
    await block.getByLabel('Show as a slide in the PI Review Meeting').check()
    await block.getByLabel('Slide topic').fill(topic)
    await block.getByLabel('Slide page').fill(String(pageNumber))
    await block.getByRole('button', { name: 'Add block' }).click()
    await block.waitFor({ state: 'detached' })
  }
  await addInsight('Tools by status', 'Tool Validation', 1)
  await addInsight('Tools by due month', 'tool  validation', 2)
  // The panel marks each ticked Insight.
  await insights.getByText('Slide: Tool Validation – Pg 1').waitFor()
  await insights.getByText('Slide: tool validation – Pg 2').waitFor()
  const file = 'dashboards/builtin-pireviewsummary.json'
  await until(() => { try { return JSON.parse(gh.read(file) ?? '{}').blocks?.length === 2 } catch { return false } }, 'both Insights saved to Git')
  const saved = JSON.parse(gh.read(file))
  assert.deepEqual(saved.blocks.map((block) => [block.title, block.source, block.slide, block.slideTopic, block.slidePage]), [['Tools by status', 'tools:master', true, 'Tool Validation', 1], ['Tools by due month', 'tools:master', true, 'tool validation', 2]])
  assert.equal(saved.schema, 1, 'the file schema stays 1 (LIM-592)')

  // PIS-03…05, PIS-12: Conduct PI Meeting — one slide per page, the topic written as the first Insight of it wrote it.
  await page.getByRole('tab', { name: 'Features' }).first().click().catch(() => {})
  const [html] = await Promise.all([page.waitForEvent('download'), clickMeeting(page.getByRole('button', { name: 'Conduct PI Meeting', exact: true }))])
  const deck = readFileSync(await html.path(), 'utf8')
  assert.ok(deck.includes('Tool Validation – Pg 1'), 'Pg 1 slide')
  assert.ok(deck.includes('Tool Validation – Pg 2'), 'Pg 2 slide')
  assert.ok(deck.includes('Tools by status') && deck.includes('Tools by due month'))
  assert.ok(deck.includes('insight-figures'), 'the figures table')
  assert.ok(deck.includes('<svg'), 'the chart')
  assert.ok(deck.includes('Conducted by Rita Gomez'), 'Conducted by on the first slide')
  assert.ok(deck.indexOf('Conducted by Rita Gomez') < deck.indexOf('Tool Validation – Pg 1'), 'the first slide comes before the Insights')

  // PIS-08: Download .pptx — the figures as a native table and a note, no chart picture.
  const pptxButton = page.locator('.page-actions').getByRole('button', { name: 'Download .pptx', exact: true })
  await until(() => pptxButton.isEnabled(), 'Download .pptx enabled after the build')
  const [pptx] = await Promise.all([page.waitForEvent('download'), clickMeeting(pptxButton)])
  const parts = await unzip(new Uint8Array(readFileSync(await pptx.path())))
  const slides = [...parts.keys()].filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).map((name) => new TextDecoder().decode(parts.get(name)))
  assert.ok(slides.some((xml) => xml.includes('Tool Validation – Pg 1') && xml.includes('Tools by status')), 'the Pg 1 slide in the .pptx')
  assert.ok(slides.some((xml) => xml.includes('Tool Validation – Pg 2')), 'the Pg 2 slide in the .pptx')
  assert.ok(slides.some((xml) => xml.includes('Conducted by Rita Gomez')), 'Conducted by in the .pptx')
  assert.equal([...parts.keys()].some((name) => /^ppt\/(media|charts)\//.test(name) && /Insight|chart/i.test(name)), false, 'no chart picture or chart part')
  // PIS-11: nothing was written outside the PI Review store (checked list, Discussions copy, the HTML file) but the Insights file.
  assert.equal(gh.read('tool-validations.json'), toolsFile)
  assert.deepEqual([...new Set(gh.writes.flatMap((write) => write.paths))].filter((path) => !path.startsWith('pi-review/')), [file])
  assert.deepEqual(errors, [])
  await context.close()
})
