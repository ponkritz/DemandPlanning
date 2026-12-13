import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { navigate, openPage, startApp, text } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'
import { buildReviewComment } from '../src/piReviewPost.ts'
import { builtInFormSetup, serializePiFormSetup } from '../src/piReviewSetup.ts'

// TC-DSC-37 (DSC-10, DSC-09, DSC-07): the weekly check of the PI review store, started by the app itself. The check
// record's last check was 8 days ago; Rita opens the app on Home and does nothing else. The app reads the fetched data
// and Git storage, then runs the check in Background jobs: it reads the Discussions of the Features of the PIs PI Review
// offers, stores the review of Feature 202 written in Azure DevOps in Rita's file and writes the new lastCheck. A mocked
// GitHub (access.json, pi-review-form.json, the check record) and a fake dev.azure.com (the Time Writing fetch, an
// iteration tree around today, the Discussions), both answering from the first page load. Synthetic data only; every
// step waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const dayFromToday = (offset) => { const now = new Date(); return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset)).toISOString().slice(0, 10) }
const rita = { displayName: 'Rita Gomez', uniqueName: 'rita.gomez@example.com' }
const raw = (id, type, title, iterationPath, parent, extra = {}) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Project', 'System.WorkItemType': type, 'System.Title': title, 'System.State': 'Active', 'System.AreaPath': 'Project\\Quality', 'System.IterationPath': iterationPath, ...(parent ? { 'System.Parent': parent } : {}), 'System.AssignedTo': rita, ...extra } })
const span = (from, to) => ({ startDate: `${from}T00:00:00Z`, finishDate: `${to}T00:00:00Z` })
const node = (path, children = [], attributes) => ({ name: path.split('\\').at(-1) || 'Project', path: `\\Project\\Iteration${path ? `\\${path}` : ''}`, ...(attributes ? { attributes } : {}), children })
const tree = node('', [node('PI 2026.4', [node('PI 2026.4\\Sprint 1', [], span(dayFromToday(-210), dayFromToday(-100))), node('PI 2026.4\\Sprint 2', [], span(dayFromToday(-99), dayFromToday(25)))]), node('PI 2027.1', [], span(dayFromToday(26), dayFromToday(115)))])
const policy = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.members = { 'rita.gomez@example.com': ['Scrum Master'] }; return serializeAccess(value) }
// DSC-07: the last check 8 days ago, so the weekly check (DSC-10) is due when the app starts.
const lastCheck = new Date(Date.now() - 8 * 86_400_000).toISOString()
const checked = JSON.stringify({ schema: 1, kind: 'pi-review-checked', lastCheck: { at: lastCheck, by: 'Rita Gomez' }, features: {} })
const checkedPath = 'pi-review/discussions/checked.json', filePath = 'pi-review/discussions/PI-26.4/rita-gomez.json'
const until = async (check, what) => { for (const end = Date.now() + 60000; Date.now() < end;) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)) } assert.fail(`timed out waiting for ${what}`) }

test('TC-DSC-37: with a last check 8 days ago the app starts the weekly check by itself on Home — it stores a review written in Azure DevOps and writes the new lastCheck, shown in Background jobs', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': serializePiFormSetup({ ...builtInFormSetup(), reviewStart: dayFromToday(-200) }), [checkedPath]: checked } })
  const review = buildReviewComment({ learnings: 'Audit early', struggles: 'None', move: 'No', moveReason: '', movePi: 'PI 2027.1', mode: 'Review Offline', remarks: '', reviewedPi: 'PI 2026.4' })
  const world = [raw(100, 'Epic', 'DP releases', 'Project'), raw(201, 'Feature', 'Lab rig upgrade', 'Project\\PI 2026.4', 100), raw(202, 'Feature', 'Supplier audit pack', 'Project\\PI 2026.4', 100, { 'System.CommentCount': 1 })]
  const state = { comments: { 201: [], 202: [{ id: 502, text: review, createdBy: rita, createdDate: `${dayFromToday(-1)}T09:00:00Z` }] }, reads: [], posts: 0 }
  const profile = { id: 'tw-dsc', url: 'https://dev.azure.com/example/Project/_backlogs/backlog/Team%20A/Features', reason: 'Time Writing', token: 'x'.repeat(52), role: 'time-tracking', creatorEmail: 'rita.gomez@example.com' }
  const azure = async (route) => {
    const request = route.request(), path = decodeURIComponent(new URL(request.url()).pathname)
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Project\\Quality', includeChildren: true }] })
    if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: [{ target: { id: 100 } }] })
    if (path.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: world.filter((item) => ids.includes(item.id)) }) }
    if (path.endsWith('/_apis/wit/wiql')) {
      const query = JSON.parse(request.postData() ?? '{}').query ?? ''
      const parents = (/\[System\.Parent\] IN \(([\d,]+)\)/.exec(query)?.[1] ?? '').split(',').map(Number), after = Number(/\[System\.Id\] > (\d+)/.exec(query)?.[1] ?? 0)
      return json({ workItems: world.filter((item) => parents.includes(item.fields['System.Parent']) && item.id > after).map((item) => ({ id: item.id })) })
    }
    if (path.endsWith('/_apis/wit/classificationnodes/iterations')) return json(tree)
    const found = /\/_apis\/wit\/workItems\/(\d+)\/comments$/.exec(path)
    if (found) {
      if (request.method() !== 'GET') { state.posts += 1; return json({ message: 'not expected' }, 400) }
      const id = Number(found[1]), list = state.comments[id] ?? []
      state.reads.push(id)
      return json({ comments: list, count: list.length })
    }
    return json({ value: [] })
  }
  const { page, context, errors } = await openPage(app, { width: 1440, height: 900, init: ({ connection }) => {
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify([connection]))
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', 'rita.gomez@example.com')
  }, initArg: { connection: profile }, routes: async (context) => {
    await context.route('https://api.github.com/**', (route) => gh.route(route))
    await context.route('https://dev.azure.com/**', azure)
  } })

  // DSC-10: nothing clicked — the check runs in the background and writes the new lastCheck when it ends.
  const record = () => { const value = gh.read(checkedPath); return value ? JSON.parse(value) : null }
  await until(() => record()?.lastCheck?.at > lastCheck, 'the weekly check to write the new lastCheck')
  const written = record()
  assert.equal(written.lastCheck.by, 'Rita Gomez', 'the display name of the person whose app ran it')
  assert.ok(Date.parse(written.lastCheck.at) > Date.now() - 600_000, 'the new lastCheck is today')
  // DSC-09: the Features of the PIs PI Review offers, each read once; their records written.
  assert.deepEqual([...new Set(state.reads)].sort(), [201, 202])
  assert.equal(state.reads.length, 2, 'each Discussion read once')
  assert.deepEqual(Object.keys(written.features).sort(), ['201', '202'])
  assert.equal(written.features['202'].count, 1)
  // The review written in Azure DevOps is stored in its author's file of the PI it reviews.
  const file = JSON.parse(gh.read(filePath))
  assert.deepEqual(file.reviews.map((entry) => [entry.featureId, entry.commentId, entry.by, entry.learnings]), [[202, 502, 'Rita Gomez', 'Audit early']])
  assert.match(gh.writes.find((write) => write.paths.includes(checkedPath)).message, /^PI reviews: 2 Features checked against Azure DevOps by Rita Gomez/)
  assert.equal(state.posts, 0, 'nothing written to Azure DevOps')

  // Background jobs shows the weekly check and its result.
  await page.locator('.jobs-button').click()
  const panel = page.getByRole('dialog', { name: 'Background jobs' })
  const job = panel.locator('li.job', { hasText: 'Checking PI reviews' }).filter({ hasText: 'Weekly check:' }).first()
  await job.waitFor()
  assert.match(await text(job), /Weekly check: 2 Features changed since the last check · 2 Discussions read · 1 review stored · 0 removals marked\./)
  await panel.getByRole('button', { name: 'Close', exact: true }).click()

  // The page stayed usable: My PI Review shows 202 Reviewed (from the store or its Discussion).
  await navigate(page, 'My PI Review')
  const row = page.locator('.pir-table tbody tr').filter({ has: page.locator('td:nth-child(2)', { hasText: /^202$/ }) })
  await row.locator('.pill', { hasText: /^Reviewed$/ }).waitFor()
  assert.match(await text(page.locator('.pir-last-check')), /^Last checked against Azure DevOps on .+ by Rita Gomez$/)
  assert.deepEqual(errors, [])
  await context.close()
})
