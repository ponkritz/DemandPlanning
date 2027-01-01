// Shared set-up for the end-to-end suite (e2e/*.e2e.mjs): serves the built web app (dist/) from this process on a
// free port, opens a Chromium page with Playwright, collects page errors, and offers the actions the scenarios share.
// The suite runs against the build under test, exactly as the browser would, with no Azure DevOps, GitHub or network:
// data comes from the synthetic sample (SMP-01) or from fixtures in e2e/fixtures.
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { defaultPolicy, serializeAccess } from '../src/access.ts'
import { normalizeCapacitySettings } from '../src/capacity.ts'
import { planningData } from '../src/gitStorage.ts'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'
import { completeOrder, legacySlideOrder } from '../src/piMeetingSlides.ts'
import { planningParts, splitPlanning } from '../src/planningSplit.ts'
import { fakeGitHub } from './fakeGitHub.mjs'
import { sampleDataset, sampleProfiles } from '../src/sampleData.ts'
import { connectionPresetsFixture as connectionPresets } from '../tests/fixtures/connectionPresets.mjs'
import { seedState } from '../src/seed.ts'

const root = new URL('../', import.meta.url)
export const fixture = (name) => fileURLToPath(new URL(`fixtures/${name}`, import.meta.url))

// The web server of the suite. It runs inside the test process, so it cannot die on its own: a separate `vite preview`
// process that ended early made every later scenario of its file fail with ERR_CONNECTION_REFUSED.
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webm': 'video/webm' }
export async function serveFolder(folder) {
  const server = createServer(async (request, response) => {
    response.on('error', () => { /* the page went away */ })
    try {
      const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname)
      const file = normalize(join(folder, path === '/' ? 'index.html' : path))
      if (!file.startsWith(normalize(folder + sep))) { response.writeHead(403).end(); return }
      const body = await readFile(file)
      const head = { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache', 'accept-ranges': 'bytes' }
      // A clip asks for a part of its file.
      const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? '')
      if (range && Number(range[1]) < body.length) {
        const from = Number(range[1]), to = Math.min(range[2] ? Number(range[2]) : body.length - 1, body.length - 1)
        response.writeHead(206, { ...head, 'content-range': `bytes ${from}-${to}/${body.length}` }).end(body.subarray(from, to + 1))
      } else response.writeHead(200, head).end(body)
    } catch { response.writeHead(404).end() }
  })
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve) })
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => new Promise((resolve) => { server.close(resolve); server.closeAllConnections() }) }
}

export async function startApp() {
  if (!existsSync(new URL('dist/index.html', root))) throw new Error('dist/index.html is missing: run `pnpm build:web` before `pnpm test:e2e`.')
  const { url, close } = await serveFolder(fileURLToPath(new URL('dist', root)))
  const browser = await chromium.launch()
  const stop = async () => { await browser.close(); await close() }
  return { url, browser, stop }
}

// CON-101: the app is read-only until a roles file is loaded. A scenario that changes something opens with one cached in
// this browser (as after an earlier read from Git), the starting matrix with everyone else in `role` (Tool Owner: every
// right, as the app had before without a file).
export const cachedRoles = (role = 'Tool Owner') => { const policy = defaultPolicy(); policy.defaultRole = role; return serializeAccess(policy) }
// The same roles as access.json in a mocked GitHub contents answer (a read that finds no file would drop the cached copy).
export const rolesFile = (role = 'Tool Owner') => ({ type: 'file', encoding: 'base64', content: Buffer.from(cachedRoles(role)).toString('base64'), sha: 'roles' })

// A fresh browser context (clean storage) with the Get started pop-up dismissed unless asked for, the guided tour seen
// unless asked for (TOUR-01: tour: true leaves it to start by itself), and page errors recorded.
// roles: a role name (or true for Tool Owner) caches a roles file first (cachedRoles); a scenario's own init runs after.
// scale: the device scale factor (2 for sharp screenshots); the default is the browser's (1). The suite uses en-US
// so date assertions have the same format across runner locales.
// loadFromGit (GIT-29): the forced "Load latest Release Details" pop-up (GIT-36), which shows once per change of the shared Streams
// file, is answered whenever it is in the way (Playwright's locator handler); false leaves it to the scenario.
// riskQuestion (RSK-10): the monthly "Do you see any risks…?" pop-up is asked once the person's name is known, which
// can be in the middle of a scenario; unless asked for, the month is marked answered for the work e-mail(s) this browser
// holds (as after "No risks this month"), at every load, after the scenario's own init.
// routes: called with the context before the first page load, so a scenario's mocked servers answer that load too (a route
// added after openPage misses the first start, whose late requests could then reach the mock while the page reloads).
// PAL-04: every save of People and access goes to Git at once (never with the sample). A fake data repository for the
// scenarios that change people: the planning data as its part files (setup/…, GIT-43), access.json (by default everyone a
// Tool Owner) and any other files; git: { repo, email } connects this browser to it (the token, the work email) before
// the first load.
export function peopleRepo({ profiles = {}, capacity = {}, policy, files = {}, monthlySnapshot } = {}) {
  const parts = splitPlanning(planningData({ baselineRules: [], releaseScopes: [], resourceProfiles: profiles, capacitySettings: normalizeCapacitySettings(capacity) }))
  const roles = policy ?? (() => { const fallback = defaultPolicy(); fallback.defaultRole = 'Tool Owner'; return fallback })()
  return fakeGitHub({ monthlySnapshot, files: { 'access.json': serializeAccess(roles), ...Object.fromEntries(planningParts.map(({ part, file }) => [`setup/${file}`, parts[part]])), ...files } })
}
// PAL-04: the synthetic sample's work items and people, NOT marked as the sample (so People and access can save), with the
// planning data and the roles in a fake data repository: the scenarios that change people on the sample's data.
export function sampleOnGitState() {
  const preset = connectionPresets.find((entry) => entry.key === 'time-writing-cloud')
  const sample = sampleDataset({ organization: preset.organization, project: preset.project, team: preset.team }, new Date().toISOString().slice(0, 7))
  return { ...seedState, azureWorkItems: sample.items, azureBacklogScope: { ...sample.scope, sample: false }, releaseSource: sample.releaseSource, releasePlans: sample.releasePlans, resourceProfiles: sampleProfiles }
}
export async function openSampleOnGit(app, { email = 'lead@example.com', policy, profiles = sampleProfiles, capacity, files, state = sampleOnGitState(), monthlySnapshot, ...options } = {}) {
  const repo = peopleRepo({ policy, profiles, capacity, files, monthlySnapshot })
  const opened = await openPage(app, { ...options, git: { repo, email }, initArg: state, init: (data) => {
    if (!sessionStorage.getItem('sample-on-git')) { localStorage.setItem('demand-planning-mvp-v1', JSON.stringify(data)); sessionStorage.setItem('sample-on-git', 'loaded') }
  } })
  return { ...opened, repo }
}
// CI uses UTC; explicit overrides exercise viewer-local dates independently of the host machine.
export async function openPage(app, { width = 1300, height = 1000, guide = false, tour = false, roles, init, initArg, scale, timezoneId = 'UTC', loadFromGit = true, riskQuestion = false, routes, git, allFilters = true } = {}) {
  const context = await app.browser.newContext({ viewport: { width, height }, acceptDownloads: true, locale: 'en-US', ...(timezoneId ? { timezoneId } : {}), ...(scale ? { deviceScaleFactor: scale } : {}) })
  const errors = []
  if (!guide) await context.addInitScript(() => { localStorage.setItem('demand-planning-setup-guide-v1', 'dismissed') })
  if (!tour) await context.addInitScript(() => { localStorage.setItem('demand-planning-tour-v1', 'seen') })
  // UI-49: every filter row starts with all its filters in view (as after ▾ More filters), so a scenario can use any
  // filter at any window width; filter-bar.e2e (allFilters: false) checks the one line itself.
  if (allFilters) await context.addInitScript(() => { try { const map = JSON.parse(localStorage.getItem('demand-planning-filter-bars-v1') ?? '{}'); if (!map['*']) localStorage.setItem('demand-planning-filter-bars-v1', JSON.stringify({ ...map, '*': 'all' })) } catch { /* the default */ } })
  if (roles) await context.addInitScript((text) => { localStorage.setItem('demand-planning-access-v1', text) }, cachedRoles(roles === true ? 'Tool Owner' : roles))
  if (init) await context.addInitScript(init, initArg)
  if (git) {
    await context.addInitScript((email) => {
      localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
      localStorage.setItem('demand-planning-git-token-v1', 'test-token')
      if (email) localStorage.setItem('demand-planning-work-email-v1', email)
    }, git.email ?? '')
    await context.route('https://api.github.com/**', git.repo.route)
  }
  // CI-12: E2E_CPU_SLOWDOWN=4 runs every page of the scenario on a CPU four times slower (Chromium's own throttling), as on
  // a busy laptop, so a step that only works because the app happens to be fast (a race) fails here rather than for a user.
  const slowdown = Number(process.env.E2E_CPU_SLOWDOWN ?? 1)
  if (slowdown > 1) {
    const open = context.newPage.bind(context)
    context.newPage = async () => { const page = await open(); await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: slowdown }); return page }
  }
  const page = await context.newPage()
  page.on('pageerror', (error) => errors.push(error.message))
  if (loadFromGit) {
    const forced = page.getByRole('dialog', { name: 'Load latest Release Details' })
    await page.addLocatorHandler(forced, async () => { await forced.getByRole('button', { name: /^(Load latest Release Details|Retry)$/ }).click(); await forced.waitFor({ state: 'detached' }) })
  }
  if (routes) await routes(context)
  // After routes: a scenario that fixes its date there has the risk question answered for that month, not for the real one.
  if (!riskQuestion) await context.addInitScript(() => {
    try {
      const emails = new Set()
      const add = (value) => { if (typeof value === 'string' && value.includes('@')) emails.add(value.trim().toLowerCase()) }
      add(localStorage.getItem('demand-planning-work-email-v1'))
      for (const profile of JSON.parse(localStorage.getItem('demand-planning-azure-connection-profiles-v1') ?? '[]')) add(profile?.creatorEmail)
      const now = new Date(), month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
      if (emails.size) localStorage.setItem('demand-planning-risk-asked-v1', JSON.stringify({ schema: 1, people: Object.fromEntries([...emails].map((email) => [email, month])) }))
    } catch { /* the scenario answers the question itself */ }
  })
  await page.goto(app.url)
  await page.locator('.sidebar nav').waitFor({ state: 'attached' })
  return { page, context, errors }
}

// Pages load on demand: wait for the page's code too (the "Loading the page…" placeholder gone).
export const navigate = async (page, label) => { await page.locator('.sidebar nav button', { hasText: label }).first().click(); await page.locator('header.topbar h1').waitFor(); await page.locator('.page-loading').waitFor({ state: 'detached' }) }
// SET-26: an Admin page and one of its sections (the row of sections is there only when the person sees more than one).
export const openSection = async (page, label, section) => { await navigate(page, label); const tab = page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: section, exact: true }); if (await tab.count()) await tab.click() }

// SET-80: PI Review setup is the last tab of PI Review, its parts below each other (article.pir-start, .pir-setup, …).
export const openPiSetup = async (page) => { await navigate(page, /^\W*PI Review$/); await page.getByRole('tab', { name: 'Setup', exact: true }).click(); await page.locator('.pi-setup').waitFor() }
// PI Review on its tab Features, whichever tab was open last (PIR-30).
export const openPiFeatures = async (page) => { await navigate(page, /^\W*PI Review$/); await page.getByRole('tab', { name: 'Features', exact: true }).click() }
// UI-63: the section index on the left (Documentation, Design defaults): an item, its closed group opened first.
export const indexItems = (page, label) => page.getByRole('navigation', { name: label, exact: true }).locator('.section-index-item')
export const openIndexItem = async (page, label, item) => {
  const nav = page.getByRole('navigation', { name: label, exact: true })
  await nav.getByRole('searchbox').fill(item)
  await nav.getByRole('button', { name: item, exact: true }).click()
  await nav.getByRole('searchbox').fill('')
  await nav.locator('[aria-current="page"]', { hasText: item }).waitFor()
}

// UI-85: one Epic chosen in the searchable Epic picker (or an ID typed that is not on the loaded board).
export const chooseEpic = async (scope, label, typed) => { const box = scope.getByRole('combobox', { name: label, exact: true }); await box.click(); await box.fill(typed); await scope.getByRole('option').first().waitFor(); await box.press('Enter') }

// The Epics the picker offers ("#id title"); its list is closed again.
export const offeredEpics = async (scope, label = 'Parent Epic') => { const box = scope.getByRole('combobox', { name: label, exact: true }); await box.click(); await scope.getByRole('option').first().waitFor(); const all = await scope.getByRole('option').allInnerTexts(); await box.press('Tab'); return all }
export const chooseEpicAt = async (scope, index) => { const label = (await offeredEpics(scope))[index]; await chooseEpic(scope, 'Parent Epic', label); return Number(label.match(/#(\d+)/)[1]) }

export async function loadSample(page) {
  await page.getByRole('button', { name: 'Load synthetic sample' }).first().click()
  await page.locator('.notice', { hasText: 'synthetic sample dataset' }).first().waitFor()
}

// UI-76: a table's Column options — the button in its toolbar opens the one pop-up of every table; Apply (or Cancel)
// closes it. `scope` is the table (or what holds its toolbar).
export async function openColumnOptions(scope) {
  await scope.getByRole('button', { name: /^Column options/ }).first().click()
  const dialog = scope.page().getByRole('dialog', { name: 'Column options' })
  await dialog.waitFor()
  return dialog
}
export async function closeColumnOptions(dialog, button = 'Apply') {
  await dialog.getByRole('button', { name: button, exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
}
export const text = async (locator) => (await locator.innerText()).replace(/\s+/g, ' ').trim()

// CHT-25: the text of a panel's ⓘ (the one by its title), opened by pointing at it and closed with Escape.
export async function infoText(page, panel) {
  const button = panel.locator('h2 .info-button').first()
  await page.mouse.move(0, 0)
  await button.hover()
  const tip = page.getByRole('tooltip')
  await tip.waitFor()
  const value = await text(tip)
  await page.keyboard.press('Escape')
  await tip.waitFor({ state: 'detached' })
  return value
}
// OND-61, DSH-13: the items of a ⋯ menu ("More actions: {label}"), opened; the caller closes it with Escape.
export async function menuOf(page, label) {
  await page.getByRole('button', { name: `More actions: ${label}`, exact: true }).click()
  const menu = page.getByRole('menu', { name: label, exact: true })
  await menu.waitFor()
  return menu
}

// Reload a page that has the synthetic sample loaded. The sample is saved to IndexedDB in the background; a reload
// that beats that save (slow CI runners) starts without it, so it is loaded again. Settings kept in localStorage stay.
export async function reloadWithSample(page) {
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  const kept = await page.locator('.notice', { hasText: 'synthetic sample dataset' }).first().waitFor({ timeout: 5000 }).then(() => true, () => false)
  if (!kept) await loadSample(page)
}

// NAV-48: an item of the profile menu (top right).
// UI-95: on a phone the profile, the theme and ↻ stand behind the top bar's ⋯.
export async function openTopbarMore(page) {
  const more = page.getByRole('button', { name: 'Data, theme and profile' })
  if (await more.isVisible() && await more.getAttribute('aria-expanded') !== 'true') await more.click()
}
export async function profileItem(page, name) {
  await openTopbarMore(page)
  await page.locator('header.topbar').getByRole('button', { name: /^Profile/ }).click()
  await page.getByRole('menu', { name: 'Profile' }).getByRole('menuitem', { name }).click()
}

// CAP-58, CAP-59: Admin → People & access → People — open a person's drawer by a click on their row (the name cell, not
// the tick box), and the text behind the source line's ⓘ (where the people come from, the team read).
export async function openPerson(page, name) {
  await page.locator(`.people-table tr[data-row-key="${name}"] td`).nth(1).click()
  const drawer = page.locator('aside.drawer[role="dialog"]', { has: page.getByRole('heading', { name, exact: true }) })
  await drawer.waitFor()
  return drawer
}
export async function peopleSource(page) {
  await page.mouse.move(0, 0)
  await page.getByRole('button', { name: 'Where the people come from' }).hover()
  const tip = page.getByRole('tooltip')
  await tip.waitFor()
  const value = await text(tip)
  await page.keyboard.press('Escape')
  await tip.waitFor({ state: 'detached' })
  return value
}
// A value of a MultiSelect filter ticked or unticked (the list opened, then closed with Escape).
// A pop-up that opens meanwhile and is closed by a locator handler (the Get started guide after a failed fetch, loaded on
// demand, NFR-08) also closes the list: the list is opened again and the box set to the state wanted, never toggled twice.
export async function toggleFilter(page, label, option) {
  const button = page.getByRole('button', { name: new RegExp(`^${label}: `) })
  const list = page.getByRole('group', { name: label, exact: true })
  const box = list.getByRole('checkbox', { name: option, exact: true })
  await button.click()
  const want = !(await box.isChecked())
  for (let attempt = 1; ; attempt++) {
    if (!(await list.isVisible())) await button.click()
    try { await box.setChecked(want, { timeout: 10_000 }); break } catch (failure) { if (attempt >= 3 || await list.isVisible()) throw failure }
  }
  await page.keyboard.press('Escape')
  await list.waitFor({ state: 'detached' })
}

// CHT-70: the chart and block pop-ups hold their fields in tabs (Data, Filters, Format, Elements, Narrative): open one
// before using its fields; it returns once that tab is the chosen one. Its name may carry a count, "Filters (2)".
export async function editorTab(dialog, name) {
  const tab = dialog.getByRole('tablist').getByRole('tab', { name: new RegExp(`^${name}\\b`) })
  await tab.click()
  await dialog.locator('[role="tab"][aria-selected="true"]', { hasText: name }).waitFor()
  return tab
}

// OND-124: the part of GitHub's Git Data API a page rename (and a delete of a page with more than one file) uses — one
// commit of many files: the branch's commit, a tree, a commit, the branch moved — for the scenarios that mock GitHub by
// hand with a map of files (path → text) and a list of writes ({ path, message, data } or { path, message, deleted }).
// Returns a handler that answers such a request (true) or leaves it (false). One branch; the commit's files are applied
// to the map when the branch is moved.
export function gitDataApi(files, writes, repo = '/repos/example/storage') {
  let head = '0'.repeat(40), counter = 0
  const trees = new Map(), commits = new Map()
  const sha = () => (++counter).toString(16).padStart(40, 'a')
  return (request, url, json) => {
    const path = url.pathname, method = request.method()
    if (!path.startsWith(`${repo}/git/`)) return false
    const rest = path.slice(repo.length)
    const body = request.postData() ? JSON.parse(request.postData()) : null
    if (/^\/git\/ref\/heads\//.test(rest) && method === 'GET') { json({ object: { sha: head } }); return true }
    if (/^\/git\/commits\/[0-9a-f]{40}$/.test(rest) && method === 'GET') { json({ tree: { sha: commits.get(rest.slice('/git/commits/'.length))?.tree ?? 'b'.repeat(40) } }); return true }
    if (rest === '/git/trees' && method === 'POST') { const made = sha(); trees.set(made, body.tree); json({ sha: made }); return true }
    if (rest === '/git/commits' && method === 'POST') { const made = sha(); commits.set(made, { tree: made, entries: trees.get(body.tree) ?? [], parent: body.parents[0], message: body.message }); json({ sha: made, html_url: `https://github.com/example/storage/commit/${made}` }); return true }
    if (/^\/git\/refs\/heads\//.test(rest) && method === 'PATCH') {
      const made = commits.get(body.sha)
      if (!made || made.parent !== head) { json({ message: 'Update is not a fast forward' }, 422); return true }
      head = body.sha
      for (const entry of made.entries) {
        if (entry.sha === null) { delete files[entry.path]; writes.push({ path: entry.path, message: made.message, deleted: true }); continue }
        files[entry.path] = entry.content
        let data = null
        try { data = JSON.parse(entry.content) } catch { /* not JSON */ }
        writes.push({ path: entry.path, message: made.message, data })
      }
      json({ object: { sha: head } }); return true
    }
    return false
  }
}

// UI-33, QV-73: the row of the page actions — the page's own bar (Page `bar`: a Release page's source bar, a period or
// filter bar) and the page actions with ⚙ last on one row, and no empty band under it. Waits for the page ⚙, then
// measures (CSS px): sameRow — ⚙ overlaps the bar's last line of controls vertically; gap — from the row to the next
// thing shown; height — of the row; line — the tallest control of the bar's last line; toolbars — rows of page actions.
export async function actionRow(page, gearName) {
  const toolbar = page.locator('.content > .page-toolbar')
  const gearButton = toolbar.getByRole('button', { name: gearName, exact: true })
  await gearButton.waitFor()
  return toolbar.evaluate((row, name) => {
    const shown = (element) => element.getClientRects().length > 0
    const box = (element) => element.getBoundingClientRect()
    const buttons = [...row.querySelectorAll('button')].filter(shown)
    const gear = box(buttons.find((button) => button.getAttribute('aria-label') === name))
    const controls = [...row.querySelectorAll('.page-bar button, .page-bar select, .page-bar input, .page-bar .me-bar')].filter(shown).map(box)
    if (!controls.length) return { toolbars: row.parentElement.querySelectorAll(':scope > .page-toolbar').length, sameRow: false, gearLast: true, gap: 0, height: Math.round(box(row).height), line: 0 }
    const lastLine = Math.max(...controls.map((control) => control.bottom))
    const onLast = controls.filter((control) => control.bottom > lastLine - 12)
    let next = row.nextElementSibling
    while (next && !shown(next)) next = next.nextElementSibling
    return {
      toolbars: row.parentElement.querySelectorAll(':scope > .page-toolbar').length,
      sameRow: onLast.some((control) => gear.top < control.bottom && gear.bottom > control.top),
      gearLast: gear.right >= Math.max(...controls.map((control) => control.right)),
      gap: next ? Math.round(box(next).top - box(row).bottom) : 0,
      height: Math.round(box(row).height),
      line: Math.round(Math.max(...onLast.map((control) => control.height))),
    }
  }, gearName)
}

// SET-55: Git storage (repository, Git PAT, Load everything) is in My settings → Connections.
export async function openGitStorage(page) {
  await profileItem(page, 'My settings')
  await page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Connections' }).click()
  await page.locator('.connection-panel', { hasText: 'Git storage' }).first().waitFor()
}

// PIR-234…PIR-238: Conduct PI Meeting, Download .pptx and Open PI Meeting with the whole deck (PI Review, PI Review
// Testing) first open the confirmation of the Agenda and the groups — click the button, then Continue once it is enabled
// (it waits for the moved Features' history read), and wait for the pop-up to close. A scoped deck (Team Member,
// Product Owner, My PI Review) has no pop-up: click its button directly.
export const meetingConfirm = (page) => page.getByRole('dialog', { name: /^Check the Agenda and the teams of / })
export async function clickMeeting(button) {
  const page = button.page()
  await button.click()
  const dialog = meetingConfirm(page)
  await dialog.waitFor({ timeout: 60000 })
  await dialog.getByRole('button', { name: 'Continue', exact: true }).click({ timeout: 60000 })
  await dialog.waitFor({ state: 'detached', timeout: 60000 })
}

// PIR-281: the Meeting presentation as a team saved it before the default flow — the earlier default order, the kinds
// new with the default flow at their place, and Team dividers and Releases per team, Closure and Sections per person
// hidden. The scenarios about the earlier slides (Summary, the executive slides, the question slides, …) seed it: a setup
// never saved now gets the default flow, which hides them (e2e/pi-meeting-default-flow.e2e.mjs covers that deck).
export const classicHidden = ['group-flow', 'closure', 'team']
export const classicMeeting = (extra = {}) => ({ ...defaultMeetingSettings(), slideOrder: completeOrder(legacySlideOrder), hiddenSlides: [...classicHidden], ...extra })

// CAP-87: Team Capacity opens on its first tab, Overview; the month table is the tab Team members.
export async function openTeamMembers(page) {
  await navigate(page, 'Team Capacity')
  const tab = page.getByRole('tab', { name: 'Team members', exact: true })
  await tab.click()
  await page.locator('[role="tab"][aria-selected="true"]', { hasText: 'Team members' }).waitFor()
}
