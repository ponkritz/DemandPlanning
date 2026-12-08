import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { navigate, openPage, startApp, text } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'
import { buildReviewComment } from '../src/piReviewPost.ts'
import { builtInFormSetup, serializePiFormSetup } from '../src/piReviewSetup.ts'

// TC-DSC-15 (UAT; DSC-05, DSC-08, DSC-11): the PI review store — one JSON file per person in the Git data repository.
// Rita posts the review of Feature 201 from My PI Review: it is stored in her file of PI 26.4. After a reload, while the
// Discussion reads are held, My PI Review shows 201 Reviewed at once from the store. A review of 202 written directly in
// Azure DevOps is picked up by Check now (only Rita's Features, the weekly date unchanged) and is then shown from the
// store too. A mocked GitHub (access.json, pi-review-form.json, the check record) and a fake dev.azure.com (the Time
// Writing fetch, an iteration tree around today, the Discussions and the comment POST). Synthetic data only; every step
// waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })
const shots = process.env.PI_REVIEW_STORE_SHOTS
const shot = async (target, name) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await target.screenshot({ path: `${shots}/${name}.png` }) }

const dayFromToday = (offset) => { const now = new Date(); return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset)).toISOString().slice(0, 10) }
const rita = { displayName: 'Rita Gomez', uniqueName: 'rita.gomez@example.com' }
const raw = (id, type, title, iterationPath, parent, extra = {}) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Project', 'System.WorkItemType': type, 'System.Title': title, 'System.State': 'Active', 'System.AreaPath': 'Project\\Quality', 'System.IterationPath': iterationPath, ...(parent ? { 'System.Parent': parent } : {}), 'System.AssignedTo': rita, ...extra } })
const span = (from, to) => ({ startDate: `${from}T00:00:00Z`, finishDate: `${to}T00:00:00Z` })
const node = (path, children = [], attributes) => ({ name: path.split('\\').at(-1) || 'Project', path: `\\Project\\Iteration${path ? `\\${path}` : ''}`, ...(attributes ? { attributes } : {}), children })
const tree = node('', [node('PI 2026.4', [node('PI 2026.4\\Sprint 1', [], span(dayFromToday(-210), dayFromToday(-100))), node('PI 2026.4\\Sprint 2', [], span(dayFromToday(-99), dayFromToday(25)))]), node('PI 2027.1', [], span(dayFromToday(26), dayFromToday(115)))])
const policy = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.members = { 'rita.gomez@example.com': ['Scrum Master'] }; return serializeAccess(value) }
// DSC-07: a check record whose last check was just now, so the weekly check (DSC-10) does not start in this scenario.
const lastCheck = new Date().toISOString()
const checked = JSON.stringify({ schema: 1, kind: 'pi-review-checked', lastCheck: { at: lastCheck, by: 'Rita Gomez' }, features: {} })
const filePath = 'pi-review/discussions/PI-26.4/rita-gomez.json'
const until = async (check, what) => { for (const end = Date.now() + 60000; Date.now() < end;) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)) } assert.fail(`timed out waiting for ${what}`) }
async function jobDone(page, label, detail) {
  await page.locator('.jobs-button').click()
  const panel = page.getByRole('dialog', { name: 'Background jobs' })
  const job = panel.locator('li.job', { hasText: label }).filter({ hasText: detail }).first()
  await job.waitFor()
  const value = await text(job)
  await panel.getByRole('button', { name: 'Close', exact: true }).click()
  return value
}

test('TC-DSC-15: a posted review is stored in the poster\'s file, shown at once after a reload from the store, and Check now stores a review written in Azure DevOps', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': serializePiFormSetup({ ...builtInFormSetup(), reviewStart: dayFromToday(-200) }), 'pi-review/discussions/checked.json': checked } })
  const world = [raw(100, 'Epic', 'DP releases', 'Project'), raw(201, 'Feature', 'Lab rig upgrade', 'Project\\PI 2026.4', 100), raw(202, 'Feature', 'Supplier audit pack', 'Project\\PI 2026.4', 100)]
  const state = { comments: { 201: [], 202: [] }, reads: [], posts: 0, gate: null }
  const profile = { id: 'tw-dsc', url: 'https://dev.azure.com/example/Project/_backlogs/backlog/Team%20A/Features', reason: 'Time Writing', token: 'x'.repeat(52), role: 'time-tracking', creatorEmail: 'rita.gomez@example.com' }
  const { page, context, errors } = await openPage(app, { width: 1440, height: 900, scale: shots ? 2 : undefined, init: ({ connection }) => {
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify([connection]))
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', 'rita.gomez@example.com')
  }, initArg: { connection: profile } })
  await page.emulateMedia({ colorScheme: 'light' })
  await context.route('https://api.github.com/**', (route) => gh.route(route))
  await context.route('https://dev.azure.com/**', async (route) => {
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
      const id = Number(found[1]), list = state.comments[id] ??= []
      if (request.method() === 'POST') {
        const body = JSON.parse(request.postData() ?? '{}')
        state.posts += 1
        const comment = { id: 500 + state.posts, text: body.text, createdBy: rita, createdDate: new Date().toISOString() }
        list.unshift(comment)
        return json(comment)
      }
      state.reads.push(id)
      // The Discussion reads after a reload wait for the gate: the page must show the store before they answer.
      if (state.gate) await state.gate.promise
      return json({ comments: list, count: list.length })
    }
    return json({ value: [] })
  })
  const hold = () => { let release; const promise = new Promise((resolve) => { release = resolve }); state.gate = { promise, release } }
  const open = () => { const gate = state.gate; state.gate = null; gate?.release() }
  const row = (id) => page.locator('.pir-table tbody tr').filter({ has: page.locator('td:nth-child(2)', { hasText: new RegExp(`^${id}$`) }) })
  const pill = (id, label) => row(id).locator('.pill', { hasText: new RegExp(`^${label}$`) })
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await navigate(page, 'My PI Review')
  await pill('201', 'Not reviewed').waitFor()
  await pill('202', 'Not reviewed').waitFor()

  // DSC-05: Review… posts the review; the job stores it in Rita's file of the PI it reviews.
  await page.getByRole('button', { name: 'Review Feature 201' }).click()
  const dialog = page.getByRole('dialog', { name: 'Review of Feature #201' })
  await dialog.getByRole('textbox', { name: /^Learnings/ }).fill('Book the rig early')
  await dialog.getByRole('textbox', { name: /^Struggles/ }).fill('Parts late')
  await dialog.getByRole('radio', { name: 'Review Offline' }).check()
  await dialog.getByRole('button', { name: 'Post to Azure DevOps' }).click()
  await page.getByRole('dialog', { name: 'Post the review to Feature #201?' }).getByRole('button', { name: 'Post review to #201' }).click()
  assert.match(await jobDone(page, 'Post review · #201', `Stored in Git (${filePath})`), /Posted to the Discussion of #201/)
  const stored = JSON.parse(gh.read(filePath))
  assert.equal(stored.person, 'Rita Gomez')
  assert.equal(stored.pi, 'PI 26.4')
  assert.deepEqual(stored.reviews.map((entry) => [entry.featureId, entry.commentId, entry.by, entry.learnings]), [[201, 501, 'Rita Gomez', 'Book the rig early']])
  assert.doesNotMatch(gh.read(filePath), /@|rita\.gomez|test-token|x{20}/, 'DSC-02: no e-mail address, identity or token in the file')
  assert.match(gh.writes.find((write) => write.paths.includes(filePath)).message, /^PI review: #201 by Rita Gomez/)

  // Meanwhile a review of 202 is written directly in Azure DevOps (its comment count changes).
  state.comments[202] = [{ id: 502, text: buildReviewComment({ learnings: 'Audit early', struggles: 'None', move: 'No', moveReason: '', movePi: 'PI 2027.1', mode: 'Review Offline', remarks: '', reviewedPi: 'PI 2026.4' }), createdBy: rita, createdDate: `${dayFromToday(-1)}T09:00:00Z` }]
  world.find((item) => item.id === 202).fields['System.CommentCount'] = 1

  // DSC-08: after a reload, with every Discussion read held, 201 is Reviewed at once — from the store.
  hold()
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await navigate(page, 'My PI Review')
  await pill('201', 'Reviewed').waitFor()
  assert.ok(state.gate, 'the Discussion reads have not answered')
  assert.match(await text(page.locator('.data-table-status')), /^1 of 2 reviewed · Reviews from Git storage · checked against Azure DevOps on .+$/)
  assert.match(await text(page.locator('.pir-last-check')), /^Last checked against Azure DevOps on .+ by Rita Gomez$/)
  await shot(page, 'pi-review-store-1-from-store-1440-light')
  open()
  await pill('202', 'Reviewed').waitFor()

  // DSC-11: Check now — the Features shown only; it stores the review written in Azure DevOps, not the weekly date.
  const readsBefore = state.reads.length
  const check = page.getByRole('button', { name: 'Check now', exact: true })
  await until(async () => !(await check.isDisabled()), 'Check now enabled')
  await check.click()
  assert.match(await jobDone(page, 'Checking PI reviews · 2 Features of My PI Review', 'Check now:'), /2 Features changed since the last check · 2 Discussions read · 1 review stored/)
  assert.deepEqual(state.reads.slice(readsBefore).sort(), [201, 202], 'only the Features shown are read')
  const after = JSON.parse(gh.read(filePath))
  assert.deepEqual(after.reviews.map((entry) => [entry.featureId, entry.commentId]).sort((a, b) => a[0] - b[0]), [[201, 501], [202, 502]])
  const record = JSON.parse(gh.read('pi-review/discussions/checked.json'))
  assert.equal(record.lastCheck.at, lastCheck, 'Check now does not change the date of the weekly check')
  assert.deepEqual(Object.keys(record.features).sort(), ['201', '202'])
  assert.equal(record.features['202'].count, 1)
  assert.equal(await page.getByRole('button', { name: 'Check now', exact: true }).isDisabled(), false)
  await shot(page, 'pi-review-store-2-after-check-now-1440-light')

  // Reloaded once more with the reads held: 202 is now Reviewed from the store as well.
  hold()
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await navigate(page, 'My PI Review')
  await pill('202', 'Reviewed').waitFor()
  await pill('201', 'Reviewed').waitFor()
  assert.ok(state.gate, 'the Discussion reads have not answered')
  open()
  assert.deepEqual(errors, [])
  await context.close()
})
