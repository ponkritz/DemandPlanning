import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { navigate, openPage, startApp, clickMeeting, classicMeeting } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'
import { buildReviewComment } from '../src/piReviewPost.ts'
import { builtInFormSetup, serializePiFormSetup } from '../src/piReviewSetup.ts'
import { emptyArrangement, serializeArrangement } from '../src/piMeetingArrange.ts'
import { unzip } from '../src/xlsx.ts'

// The PI Review Meeting on screen in two modes (PIR-180…PIR-189; TC-PIR-187 UAT) against a mocked GitHub (access.json,
// pi-review-form.json with the start date, the arrangement and the meeting written) and a fake dev.azure.com dated around
// today. Rita Gomez is the Scrum Master (pireview.conduct); Ken Ito is a Team Member. Synthetic data only; every step
// waits for what it needs (the dialog, the slide counter, the file in Git, the download), never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })
const shots = process.env.PI_MEETING_SHOTS
const shot = async (target, name) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await target.screenshot({ path: `${shots}/${name}.png` }) }

const dayFromToday = (offset) => { const now = new Date(); return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset)).toISOString().slice(0, 10) }
const start = dayFromToday(-65)
const rita = { displayName: 'Rita Gomez', uniqueName: 'rita.gomez@example.com' }, ken = { displayName: 'Ken Ito', uniqueName: 'ken.ito@example.com' }
const raw = (id, type, title, iterationPath, parent, assignee = rita) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Project', 'System.WorkItemType': type, 'System.Title': title, 'System.State': 'Active', 'System.AreaPath': 'Project\\Quality', 'System.IterationPath': iterationPath, ...(parent ? { 'System.Parent': parent } : {}), 'System.AssignedTo': assignee } })
const world = () => [raw(100, 'Epic', 'DP releases', 'Project'), raw(201, 'Feature', 'Lab rig upgrade', 'Project\\PI 2026.4', 100), raw(202, 'Feature', 'Supplier audit pack', 'Project\\PI 2026.4', 100, ken), raw(203, 'Feature', 'Fixture library refresh', 'Project\\PI 2026.4', 100)]
const span = (from, to) => ({ startDate: `${from}T00:00:00Z`, finishDate: `${to}T00:00:00Z` })
const node = (path, children = [], attributes) => ({ name: path.split('\\').at(-1) || 'Project', path: `\\Project\\Iteration${path ? `\\${path}` : ''}`, ...(attributes ? { attributes } : {}), children })
const tree = () => node('', [
  node('PI 2026.3', [], span(dayFromToday(-160), dayFromToday(-66))),
  node('PI 2026.4', [node('PI 2026.4\\Sprint 1', [], span(start, dayFromToday(-30))), node('PI 2026.4\\Sprint 2', [], span(dayFromToday(-29), dayFromToday(25)))]),
  node('PI 2027.1', [], span(dayFromToday(26), dayFromToday(115))),
])
const review = (id, offset, form, author = rita) => ({ id, text: buildReviewComment({ struggles: 'None', move: 'No', moveReason: '', movePi: 'PI 2027.1', remarks: '', reviewedPi: 'PI 2026.4', ...form }), createdBy: author, createdDate: `${dayFromToday(offset)}T10:00:00Z` })
const comments = () => ({
  201: [review(12, -5, { learnings: 'Calibrate first', mode: 'Discuss during Meeting' })],
  202: [review(21, -4, { learnings: 'Book the auditor early', mode: '' }, ken)],
  203: [review(31, -3, { learnings: 'Refresh the library monthly', mode: '' })],
  // TC-PIR-241's Features (in its world only).
  204: [review(41, -2, { learnings: 'List the gauges first', mode: '' }, { displayName: 'Lee Park', uniqueName: 'lee.park@example.com' })],
  205: [review(51, -2, { learnings: 'Book the rig online', mode: 'Discuss during Meeting' }, { displayName: 'Ana Silva', uniqueName: 'ana.silva@example.com' })],
})
function fakeAzure(state) {
  return (route) => {
    const request = route.request(), url = new URL(request.url()), path = decodeURIComponent(url.pathname)
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Project\\Quality', includeChildren: true }] })
    if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: state.world.filter((item) => item.fields['System.WorkItemType'] === 'Epic').map((item) => ({ target: { id: item.id } })) })
    if (path.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: state.world.filter((item) => ids.includes(item.id)) }) }
    if (path.endsWith('/_apis/wit/wiql')) {
      const query = JSON.parse(request.postData() ?? '{}').query ?? ''
      const parents = (/\[System\.Parent\] IN \(([\d,]+)\)/.exec(query)?.[1] ?? '').split(',').map(Number), after = Number(/\[System\.Id\] > (\d+)/.exec(query)?.[1] ?? 0)
      return json({ workItems: state.world.filter((item) => parents.includes(item.fields['System.Parent']) && item.id > after).map((item) => ({ id: item.id })) })
    }
    if (path.endsWith('/_apis/work/teamsettings/iterations')) return json({ value: [] })
    if (path.endsWith('/_apis/wit/classificationnodes/iterations')) return json(tree())
    if (/\/teams\/[^/]+\/members/.test(path)) return json({ value: [] })
    const found = /\/_apis\/wit\/workItems\/(\d+)\/comments$/.exec(path)
    if (found) { state.reads.push(Number(found[1])); const list = state.comments[Number(found[1])] ?? []; return json({ comments: list, count: list.length }) }
    return json({ value: [] })
  }
}
// The starting matrix (pireview.conduct and, CON-150, Team insights for the Scrum Master), with the team's insights for the
// Team Member here too.
const policy = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.roles['Team Member'].areas.push('insights'); value.members = { 'rita.gomez@example.com': ['Scrum Master'] }; return serializeAccess(value) }
async function open(gh, email, more = []) {
  const state = { world: [...world(), ...more], comments: comments(), reads: [] }
  const profile = { id: 'tw-pim', url: 'https://dev.azure.com/example/Project/_backlogs/backlog/Team%20A/Features', reason: 'Time Writing', token: 'x'.repeat(52), role: 'time-tracking', creatorEmail: email }
  const { page, context, errors } = await openPage(app, { width: 1440, height: 900, scale: shots ? 2 : undefined, init: ({ connection, mail }) => {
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
  return { page, context, errors, state }
}
const until = async (check, what) => { for (const end = Date.now() + 60000; Date.now() < end;) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)) } assert.fail(`timed out waiting for ${what}`) }
// Every slide on screen — its label and its text (the slide is drawn in a shadow root) — stepping with Next and waiting
// for the counter and the slide each time.
async function slidesShown(dialog) {
  const counter = dialog.locator('.pir-deck-counter')
  await counter.filter({ hasText: /^1 \/ \d+$/ }).waitFor()
  const total = Number((await counter.innerText()).split(' / ')[1]), slides = []
  for (let at = 1; at <= total; at += 1) {
    await counter.filter({ hasText: `${at} / ${total}` }).waitFor()
    const slide = dialog.locator(`.pir-deck-slide[aria-label^="${at} of ${total}: "]`)
    await slide.locator('section.slide').waitFor()
    slides.push({ label: await slide.getAttribute('aria-label'), text: await slide.evaluate((host) => host.shadowRoot.querySelector('section.slide').innerText.replace(/\s+/g, ' ').trim()) })
    if (at < total) await dialog.getByRole('button', { name: 'Next', exact: true }).click()
  }
  return slides
}
const slideLabels = async (dialog) => (await slidesShown(dialog)).map((slide) => slide.label)
const arrangement = 'pi-review/meetings/PI-2026.4/arrangement.json'

test('TC-PIR-187: the Scrum Master arranges the PI meeting in the output (a section moved, a section and a slide hidden, saved to Git) and downloads it in that order; a Team Member reviews only their own slides', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start, meeting: classicMeeting() }) } })
  const { page, context, errors } = await open(gh, 'rita.gomez@example.com')
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/203"]').waitFor()
  // Open PI Meeting: the Discussions read, the deck on screen in Review (look only), the whole deck for the Scrum Master.
  await clickMeeting(page.getByRole('button', { name: 'Open PI Meeting', exact: true }))
  const dialog = page.getByRole('dialog', { name: /^PI Review Meeting — PI 2026\.4 · / })
  await dialog.locator('.pir-deck-slide').waitFor()
  assert.equal(await dialog.getByRole('radio', { name: 'Review', exact: true }).getAttribute('aria-checked'), 'true', 'Review is the default mode')
  assert.equal(await dialog.locator('section[aria-label="Arrange slides"]').count(), 0, 'no arranging in Review')
  const before = await slideLabels(dialog)
  assert.ok(before.some((label) => /: Summary$/.test(label)))
  // PIR-247: Topics for discussion (before them) is titled by person too — Rita Gomez's Discuss during Meeting points.
  const topics = before.findIndex((label) => /: Rita Gomez$/.test(label))
  assert.ok(topics < before.findIndex((label) => /: Ken Ito$/.test(label)) && before.findIndex((label) => /: Ken Ito$/.test(label)) < before.findLastIndex((label) => /: Rita Gomez$/.test(label)), 'people in name order by default')
  // PIR-203: by default each person has their Learnings and Struggles table and no divider or Feature slide.
  assert.equal(before.filter((label) => /: (Ken Ito|Rita Gomez)$/.test(label)).length, 3, before.join(' | '))
  assert.ok(!before.some((label) => /: #\d+ /.test(label)), before.join(' | '))
  // TC-PIR-234 (KB-222, KB-225): a slide change announces the slide's name; Actual size shows the slide at 1280 × 720, so
  // browser zoom enlarges it (the stage scrolls); Fit to window is the default.
  await dialog.locator('.sr-only[aria-live="polite"]', { hasText: /^Slide \d+ of \d+: \S/ }).waitFor()
  assert.equal(await dialog.getByRole('radio', { name: 'Fit to window', exact: true }).getAttribute('aria-checked'), 'true')
  await dialog.getByRole('radio', { name: 'Actual size', exact: true }).click()
  const actual = dialog.locator('.pir-deck-slide.actual')
  await actual.waitFor()
  assert.equal(Math.round((await actual.boundingBox()).width), 1282, 'the 1280 px slide and its border')
  await dialog.getByRole('radio', { name: 'Fit to window', exact: true }).click()
  // TC-PIR-421 (PIR-186): on a 1280 × 720 projector the slide fills its place — its width or its height — with the buttons below it in view.
  const viewport = page.viewportSize()
  await page.setViewportSize({ width: 1280, height: 720 })
  for (let tries = 0; ; tries += 1) {
    const [slide, stage, next] = [await dialog.locator('.pir-deck-slide').boundingBox(), await dialog.locator('.pir-deck-stage').boundingBox(), await dialog.getByRole('button', { name: 'Next', exact: true }).boundingBox()]
    const fills = slide.width >= stage.width - 3 || slide.height >= stage.height - 70
    if (fills && slide.width > Math.min(711, stage.width * 0.58) && next.y + next.height <= stage.y + stage.height + 1) break
    assert.ok(tries < 100, `the slide ${Math.round(slide.width)} × ${Math.round(slide.height)} in ${Math.round(stage.width)} × ${Math.round(stage.height)}`)
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  // Full screen: the slide and its buttons alone, much larger; the keyboard moves on; leaving it gives the pop-up back.
  await dialog.getByRole('button', { name: 'Full screen', exact: true }).click()
  for (let tries = 0; ; tries += 1) {
    const [whole, wide] = [await page.evaluate(() => Boolean(document.fullscreenElement?.matches('.pir-deck-stage'))), (await dialog.locator('.pir-deck-slide').boundingBox()).width]
    if (whole && wide > 1100) break
    assert.ok(tries < 100, `Full screen ${whole}: ${Math.round(wide)} px wide`)
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  await page.keyboard.press('Home')
  await dialog.locator('.pir-deck-counter', { hasText: /^1 \/ / }).waitFor()
  await page.evaluate(() => document.exitFullscreen())
  await dialog.getByRole('button', { name: 'Full screen', exact: true }).waitFor()
  await dialog.locator('.pir-deck-nav').getByText('Fit to window').waitFor()
  await page.setViewportSize(viewport)
  await actual.waitFor({ state: 'detached' })
  // Conduct: Rita's section above Ken's, the Summary hidden, the slide of Feature 201 hidden — with the keyboard.
  // TC-PIR-231 (KB-225): the mode is a radio group — one Tab stop, → chooses Conduct.
  await dialog.getByRole('radio', { name: 'Review', exact: true }).focus()
  await page.keyboard.press('ArrowRight')
  await dialog.locator('[role="radio"][aria-checked="true"]:focus', { hasText: 'Conduct' }).waitFor()
  assert.equal(await dialog.getByRole('radio', { name: 'Review', exact: true }).getAttribute('tabindex'), '-1', 'one Tab stop in the mode group')
  const arrange = dialog.locator('section[aria-label="Arrange slides"]')
  await arrange.waitFor()
  await shot(dialog, 'pi-arrange-1-conduct')
  // PIR-203, PIR-183: Sections per person is hidden by the default setup — each person's section is listed unticked and
  // shown again for this PI's meeting with its Show tick box (the divider and the Feature slides are back).
  const counter = dialog.locator('.pir-deck-counter')
  for (const [name, slides] of [['Rita Gomez', 3], ['Ken Ito', 2]]) {
    const total = Number((await counter.innerText()).split(' / ')[1])
    assert.equal(await arrange.getByRole('checkbox', { name: `Show Assigned To · ${name}`, exact: true }).isChecked(), false, `${name}'s section is hidden by the setup`)
    await arrange.getByRole('checkbox', { name: `Show Assigned To · ${name}`, exact: true }).check()
    await arrange.locator(`input[aria-label="Show Assigned To · ${name}"]:checked`).waitFor()
    await counter.filter({ hasText: new RegExp(`^\\d+ / ${total + slides}$`) }).waitFor()
  }
  // TC-PIR-232 (KB-223): Enter on Up moves Rita's section and the focus stays on its Up / Down; each section counts its slides.
  await arrange.getByRole('button', { name: 'Move Assigned To · Rita Gomez up', exact: true }).focus()
  await page.keyboard.press('Enter')
  await arrange.locator('button:focus[aria-label^="Move Assigned To · Rita Gomez "]').waitFor()
  await arrange.locator('.pir-deck-row', { hasText: 'Summary' }).getByText(/^\d+ slides?$/).first().waitFor()
  // Show is a tick box with one name (KB-223): unticked, the section is hidden.
  await arrange.getByRole('checkbox', { name: 'Show Summary', exact: true }).uncheck()
  await arrange.locator('input[aria-label="Show Summary"]:not(:checked)').waitFor()
  await arrange.getByRole('button', { name: 'Expand Assigned To · Rita Gomez', exact: true }).click()
  await arrange.getByRole('checkbox', { name: 'Show #201 Lab rig upgrade', exact: true }).focus()
  await page.keyboard.press('Space')
  await arrange.locator('input[aria-label="Show #201 Lab rig upgrade"]:not(:checked)').waitFor()
  await shot(dialog, 'pi-arrange-2-arranged')
  // Save arrangement to Git: the file of this PI's meeting, names only.
  await dialog.getByRole('button', { name: 'Save arrangement to Git', exact: true }).click()
  await until(() => /"hidden"/.test(gh.read(arrangement) ?? ''), 'the arrangement in Git')
  const saved = JSON.parse(gh.read(arrangement))
  assert.equal(saved.pi, 'PI 2026.4')
  assert.deepEqual(saved.hidden.sort(), ['kind:summary', 'person:rita gomez/feature:201'])
  assert.deepEqual(saved.shown.sort(), ['person:ken ito', 'person:rita gomez'], 'the sections shown again for this PI')
  assert.ok(saved.sections.indexOf('person:rita gomez') < saved.sections.indexOf('person:ken ito'))
  assert.doesNotMatch(gh.read(arrangement), /@example\.com/)
  await dialog.getByText('Saved arrangement of PI 2026.4 by Rita Gomez.').waitFor()
  // Download HTML: the file in the arrangement shown (Rita before Ken, no Summary, no slide of Feature 201).
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download HTML', exact: true }).click()])
  const html = readFileSync(await download.path(), 'utf8')
  const labels = [...html.matchAll(/aria-label="\d+ of \d+: ([^"]*)"/g)].map((found) => found[1])
  assert.ok(!labels.includes('Summary'), 'the hidden Summary is not in the file')
  assert.ok(!labels.some((label) => label.startsWith('#201 ')), 'the hidden Feature slide is not in the file')
  assert.ok(labels.indexOf('Rita Gomez') >= 0 && labels.indexOf('Rita Gomez') < labels.indexOf('Ken Ito'))
  assert.ok(labels.some((label) => label.startsWith('#203 ')) && labels.some((label) => label.startsWith('#202 ')))
  // CON-151 (D5, TC-CON-111): "Also save a copy to Git" is ticked by default in Conduct, so that download kept one copy in
  // Git; unticked, the next download saves none (the result says so).
  const copies = () => Object.keys(gh.files() ?? {}).filter((path) => /^pi-review\/meetings\/PI-2026\.4\/PI-Review-Meeting-.*\.html$/.test(path)).length
  const copyBox = dialog.getByRole('checkbox', { name: 'Also save a copy to Git', exact: true })
  assert.equal(await copyBox.isChecked(), true, 'ticked by default')
  await until(() => copies() === 1, 'the copy of the meeting in Git')
  await page.getByText(/Saved to Git as pi-review\/meetings\/PI-2026\.4\//).waitFor()
  await copyBox.uncheck()
  const [unsaved] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download HTML', exact: true }).click()])
  assert.match(unsaved.suggestedFilename(), /^PI-Review-Meeting-PI-2026\.4-.*\.html$/)
  await page.getByText(/No copy saved to Git \(“Also save a copy to Git” was not ticked\)\./).waitFor()
  assert.equal(copies(), 1, 'no second copy in Git')
  await shot(dialog, 'pi-arrange-2b-no-git-copy')
  await dialog.getByRole('button', { name: 'Close', exact: true }).first().click()
  await dialog.waitFor({ state: 'detached' })
  // TC-PIR-233 (KB-224): the focus is back on Open PI Meeting.
  await page.locator('button:focus', { hasText: 'Open PI Meeting' }).waitFor()
  // Conduct PI Meeting from the page follows the saved arrangement too.
  const [again] = await Promise.all([page.waitForEvent('download'), clickMeeting(page.getByRole('button', { name: 'Conduct PI Meeting', exact: true }))])
  assert.ok(![...readFileSync(await again.path(), 'utf8').matchAll(/aria-label="\d+ of \d+: ([^"]*)"/g)].some((found) => found[1] === 'Summary'))
  assert.deepEqual(errors, [])
  await context.close()

  // Ken Ito (Team Member): Review only — his own section and Feature, no overview slide, nobody else's Feature; Conduct
  // disabled with the reason.
  const member = await open(gh, 'ken.ito@example.com')
  await navigate(member.page, 'PI Review')
  await member.page.locator('.pir-table tr[data-row-key="example/project/202"]').waitFor()
  assert.equal(await member.page.getByRole('button', { name: 'Conduct PI Meeting' }).count(), 0)
  await member.page.getByRole('button', { name: 'Open PI Meeting', exact: true }).click()
  const mine = member.page.getByRole('dialog', { name: /^PI Review Meeting — PI 2026\.4 · / })
  await mine.locator('.pir-deck-slide').waitFor()
  assert.equal(await mine.getByRole('radio', { name: 'Conduct', exact: true }).isDisabled(), true)
  await mine.getByText('Conduct is for people with the “PI Review Meeting: conduct” right (by default Scrum Master, Admin, Tool Owner and People Manager).').waitFor()
  const own = await slideLabels(mine)
  await shot(mine, 'pi-arrange-3-member-review')
  assert.ok(own.some((label) => /: Ken Ito$/.test(label)))
  assert.ok(own.some((label) => /: #202 Supplier audit pack$/.test(label)))
  assert.ok(!own.some((label) => /Rita Gomez|#201|#203|: Summary$|Executive summary/.test(label)), own.join(' | '))
  assert.deepEqual(member.errors, [])
  await member.context.close()
})

test('TC-PIR-187: a stale save keeps the newer arrangement someone else saved meanwhile, says who and offers to reload it; Close with changes not saved asks first', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start, meeting: classicMeeting() }) } })
  const { page, context, errors } = await open(gh, 'rita.gomez@example.com')
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/203"]').waitFor()
  await clickMeeting(page.getByRole('button', { name: 'Open PI Meeting', exact: true }))
  const dialog = page.getByRole('dialog', { name: /^PI Review Meeting — PI 2026\.4 · / })
  await dialog.locator('.pir-deck-slide').waitFor()
  await dialog.getByRole('radio', { name: 'Conduct', exact: true }).click()
  const arrange = dialog.locator('section[aria-label="Arrange slides"]')
  await arrange.waitFor()
  // Close with a change not saved asks first: Keep editing keeps the meeting and the change.
  await arrange.getByRole('checkbox', { name: 'Show Summary', exact: true }).uncheck()
  await arrange.locator('input[aria-label="Show Summary"]:not(:checked)').waitFor()
  await dialog.locator('.modal-actions').getByRole('button', { name: 'Close', exact: true }).click()
  const ask = page.getByRole('dialog', { name: 'Discard the arrangement changes?' })
  await ask.waitFor()
  await ask.getByRole('button', { name: 'Keep editing', exact: true }).click()
  await ask.waitFor({ state: 'detached' })
  await arrange.locator('input[aria-label="Show Summary"]:not(:checked)').waitFor()
  // Meanwhile Ken Ito saves another arrangement of PI 2026.4 (newer than the one the meeting was opened with).
  const kens = serializeArrangement('PI 2026.4', { ...emptyArrangement(), hidden: ['kind:agenda'] }, 'Ken Ito')
  gh.put(arrangement, kens)
  const save = dialog.getByRole('button', { name: 'Save arrangement to Git', exact: true })
  await save.click()
  await dialog.getByText('Ken Ito saved a newer slide arrangement of PI 2026.4 after you opened the meeting.', { exact: false }).waitFor()
  await dialog.getByText('Ken Ito saved a newer slide arrangement of PI 2026.4: reload it before you save.').waitFor()
  assert.equal(await save.isDisabled(), true)
  assert.equal(gh.read(arrangement), kens, 'Ken’s arrangement is kept in Git')
  await arrange.locator('input[aria-label="Show Summary"]:not(:checked)').waitFor()
  await shot(dialog, 'pi-arrange-4-newer-kept')
  // Reload their arrangement: Ken's is shown and the change is gone; nothing to save, and Close no longer asks.
  await dialog.getByRole('button', { name: 'Reload their arrangement', exact: true }).click()
  await dialog.getByText('Saved arrangement of PI 2026.4 by Ken Ito.').waitFor()
  await arrange.locator('input[aria-label="Show Summary"]:checked').waitFor()
  await dialog.getByText('No change to save.').waitFor()
  await dialog.locator('.modal-actions').getByRole('button', { name: 'Close', exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
  assert.equal(gh.read(arrangement), kens)
  assert.deepEqual(errors, [])
  await context.close()
})

// PIR-186, PIR-188 (PM-32; TC-PIR-247): the meeting on screen with the keyboard — ← / → / Home / End / Page Up / Page Down
// on the slides — Reset to setup order, and Download .pptx in Conduct in the arrangement shown (its slides counted).
test('TC-PIR-247: the Scrum Master steps through the meeting on screen with the keyboard, resets an arrangement to the setup order and downloads the .pptx in the arrangement shown', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'pi-review-form.json': serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start, meeting: classicMeeting() }) } })
  const { page, context, errors } = await open(gh, 'rita.gomez@example.com')
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/203"]').waitFor()
  await clickMeeting(page.getByRole('button', { name: 'Open PI Meeting', exact: true }))
  const dialog = page.getByRole('dialog', { name: /^PI Review Meeting — PI 2026\.4 · / })
  const counter = dialog.locator('.pir-deck-counter')
  await counter.filter({ hasText: /^1 \/ \d+$/ }).waitFor()
  const total = Number((await counter.innerText()).split(' / ')[1])
  assert.ok(total > 3, `${total} slides`)
  const at = async (index) => { await counter.filter({ hasText: `${index} / ${total}` }).waitFor(); await dialog.locator(`.pir-deck-slide[aria-label^="${index} of ${total}: "]`).waitFor() }
  // The keys work while the slides have the focus.
  const stage = dialog.getByRole('region', { name: 'Slides', exact: true })
  await stage.focus()
  await page.keyboard.press('End')
  await at(total)
  assert.equal(await dialog.getByRole('button', { name: 'Next', exact: true }).isDisabled(), true, 'the last slide')
  await page.keyboard.press('ArrowRight')
  await at(total)
  await page.keyboard.press('Home')
  await at(1)
  assert.equal(await dialog.getByRole('button', { name: 'Previous', exact: true }).isDisabled(), true, 'the first slide')
  await page.keyboard.press('ArrowLeft')
  await at(1)
  await page.keyboard.press('ArrowRight')
  await at(2)
  await page.keyboard.press('PageDown')
  await at(3)
  await page.keyboard.press('PageUp')
  await at(2)
  // The keys also work from the buttons of the viewer.
  await dialog.getByRole('button', { name: 'Next', exact: true }).focus()
  await page.keyboard.press('End')
  await at(total)
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowRight')
  await at(2)

  // Conduct: the Summary and Ken Ito's slide (his Learnings and Struggles, PIR-203) hidden and Rita Gomez's section —
  // hidden by the default setup — shown for this PI: Reset to setup order undoes all three and is then off.
  await dialog.getByRole('radio', { name: 'Conduct', exact: true }).click()
  const arrange = dialog.locator('section[aria-label="Arrange slides"]')
  await arrange.waitFor()
  const reset = arrange.getByRole('button', { name: 'Reset to setup order', exact: true })
  assert.equal(await reset.isDisabled(), true, 'already the setup order')
  assert.equal(await reset.getAttribute('title'), 'Already the setup order.')
  await arrange.getByRole('checkbox', { name: 'Show Summary', exact: true }).uncheck()
  await arrange.getByRole('button', { name: 'Expand Learnings and Struggles per person', exact: true }).click()
  await arrange.getByRole('checkbox', { name: 'Show Ken Ito', exact: true }).uncheck()
  assert.equal(await arrange.getByRole('checkbox', { name: 'Show Assigned To · Rita Gomez', exact: true }).isChecked(), false, 'Sections per person is hidden by the default setup')
  await arrange.getByRole('checkbox', { name: 'Show Assigned To · Rita Gomez', exact: true }).check()
  const shown = total - 2 + 3 // without the Summary and Ken Ito's slide; with Rita Gomez's divider and her two Feature slides
  await counter.filter({ hasText: new RegExp(`^\\d+ / ${shown}$`) }).waitFor()
  await dialog.getByText('Changes not saved yet: shown here and used by Download.', { exact: false }).waitFor()
  // Download .pptx in Conduct: the arrangement shown, not the one saved (none) — the same slides as on screen.
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download .pptx', exact: true }).click()])
  assert.match(download.suggestedFilename(), /^PI-Review-Meeting-PI-2026\.4-.*\.pptx$/)
  const files = await unzip(new Uint8Array(readFileSync(await download.path())))
  const slides = [...files.keys()].filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
  assert.equal(slides.length, shown, 'the .pptx has the slides shown')
  const xml = [...files].filter(([name]) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).map(([, bytes]) => new TextDecoder().decode(bytes)).join('')
  assert.doesNotMatch(xml, /<a:t>Ken Ito<\/a:t>|<a:t>Summary<\/a:t>/, 'no slide of Ken Ito and no Summary')
  assert.match(xml, /<a:t>Rita Gomez<\/a:t>/, 'the slides of Rita Gomez')
  assert.match(xml, /<a:t>#201 Lab rig upgrade<\/a:t>/, 'the Feature slides of the section shown for this PI')
  await page.getByText(new RegExp(`Downloaded PI-Review-Meeting-PI-2026\\.4-.*\\.pptx \\(${shown} slides, the built-in layout\\)\\.`)).waitFor()
  await reset.click()
  await arrange.locator('input[aria-label="Show Summary"]:checked').waitFor()
  await arrange.locator('input[aria-label="Show Ken Ito"]:checked').waitFor()
  await arrange.locator('input[aria-label="Show Assigned To · Rita Gomez"]:not(:checked)').waitFor()
  await counter.filter({ hasText: new RegExp(`^\\d+ / ${total}$`) }).waitFor()
  assert.equal(await reset.isDisabled(), true, 'the setup order again')
  await dialog.getByText('No change to save.').waitFor()
  assert.equal(gh.read(arrangement), null, 'nothing saved to Git')
  assert.deepEqual(errors, [])
  await context.close()
})

// PIR-181, PIR-185 (PM-57; TC-PIR-241): a Product Owner reviews the slides of their own Features and of the Features under
// the Epics they are the Product Owner of (Admin → Epic setup) — nobody else's, no overview slide, Conduct disabled.
test('TC-PIR-241: a Product Owner reviews only the slides of their own Features and of their Epics’ Features', async () => {
  const ana = { displayName: 'Ana Silva', uniqueName: 'ana.silva@example.com' }, lee = { displayName: 'Lee Park', uniqueName: 'lee.park@example.com' }
  // Audits #110: Ana is its Product Owner; 204 is Lee's. 205 under DP releases is Ana's own.
  const more = [raw(110, 'Epic', 'Audits', 'Project'), raw(204, 'Feature', 'Gauge calibration list', 'Project\\PI 2026.4', 110, lee), raw(205, 'Feature', 'Rig booking tool', 'Project\\PI 2026.4', 100, ana)]
  const epicSetup = `${JSON.stringify({ schema: 1, kind: 'epic-setup', lists: [], epics: [{ epicId: 110, epicTitle: 'Audits', fields: [], productOwner: { email: 'ana.silva@example.com', name: 'Ana Silva' } }] }, null, 2)}\n`
  const owners = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.roles['Product Owner'].areas.push('insights'); value.members = { 'rita.gomez@example.com': ['Scrum Master'], 'ana.silva@example.com': ['Product Owner'] }; return serializeAccess(value) }
  const gh = fakeGitHub({ files: { 'access.json': owners(), 'epic-setup.json': epicSetup, 'pi-review-form.json': serializePiFormSetup({ ...builtInFormSetup(), reviewStart: start, meeting: classicMeeting() }) } })
  const { page, context, errors } = await open(gh, 'ana.silva@example.com', more)
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/204"]').waitFor()
  assert.equal(await page.getByRole('button', { name: 'Conduct PI Meeting' }).count(), 0, 'no Conduct PI Meeting for a Product Owner')
  await page.getByRole('button', { name: 'Open PI Meeting', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: /^PI Review Meeting — PI 2026\.4 · / })
  await dialog.locator('.pir-deck-slide').waitFor()
  assert.equal(await dialog.getByRole('radio', { name: 'Conduct', exact: true }).isDisabled(), true)
  await dialog.getByText('Review: look only. Your slides only: the Features assigned to you and those of the Epics you are the Product Owner of;', { exact: false }).waitFor()
  const slides = await slidesShown(dialog), labels = slides.map((slide) => slide.label.replace(/^\d+ of \d+: /, ''))
  // PIR-203, PIR-181: the default deck in her scope — the Title, one Learnings and Struggles table for herself and one
  // for Lee Park (the Feature under her Epic), Features not reviewed and the Risks; no divider and no Feature slide.
  assert.deepEqual(labels, ['PI Review Meeting — PI 2026.4', 'Ana Silva', 'Lee Park', 'Features not reviewed', 'Risks'])
  const textOf = (name) => slides[labels.indexOf(name)].text
  assert.match(textOf('Ana Silva'), /LEARNINGS AND STRUGGLES · 1 OF 2/i)
  assert.ok(textOf('Ana Silva').includes('Book the rig online') && textOf('Ana Silva').includes('Rig booking tool'), textOf('Ana Silva'))
  assert.match(textOf('Lee Park'), /LEARNINGS AND STRUGGLES · 2 OF 2/i)
  assert.ok(textOf('Lee Park').includes('List the gauges first') && textOf('Lee Park').includes('Gauge calibration list'), textOf('Lee Park'))
  // Nobody else's Feature, review or name on any slide of the scoped deck.
  const all = slides.map((slide) => `${slide.label} ${slide.text}`).join(' | ')
  assert.doesNotMatch(all, /Rita Gomez|Ken Ito|#201|#202|#203|Lab rig upgrade|Supplier audit pack|Fixture library refresh|Calibrate first|Book the auditor early|Refresh the library monthly|Executive summary|Hours per Epic/)
  await dialog.locator('.modal-actions').getByRole('button', { name: 'Close', exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
  await page.locator('.jobs-button').click()
  await page.getByRole('dialog', { name: 'Background jobs' }).getByText(/Opened PI Review Meeting — PI 2026\.4 on screen \(\d+ slides, your slides only\)/).waitFor()
  assert.deepEqual(errors, [])
  await context.close()
})
