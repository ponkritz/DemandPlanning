import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { infoText, navigate, openPage, startApp, text } from './helpers.mjs'
import { seedState } from '../src/seed.ts'
import { connectionPresetsFixture as connectionPresets } from '../tests/fixtures/connectionPresets.mjs'

// IEN (Capabilities) counted in Pulse Check from Epics (STR-32…STR-36; TC-STR-38 UAT): as Tool Owner, Admin → Streams →
// Stream mapping → IEN (Capabilities) · Pulse Check source → Edit…, choose Epics and pick one Epic with the Epic picker;
// Pulse Check then counts each Feature under it closed in the month — the Month tab's quadrant and Counted releases
// rows, the Quarter's period table — and its ⓘ says so. Synthetic board data only; nothing leaves the machine. Every
// step waits for what it needs, never for a time. SCREENSHOT_DIR=<folder> saves ien-setting.png and ien-pulse-*.png.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

// The scope of the app's default Time Writing connection (the cached items must match it to be shown).
const preset = connectionPresets.find((entry) => entry.key === 'time-writing-cloud')
const scope = { organization: preset.organization, project: preset.project, team: preset.team }
const stamp = '2026-12-01T08:00:00.000Z'
const item = (id, workItemType, title, parentId, extra = {}) => ({ ...scope, id, key: `ien-${id}`, title, workItemType, parentId, state: 'Closed', assignedTo: '', areaPath: '', iterationPath: '', tags: '', url: `https://dev.azure.com/example/_workitems/edit/${id}`, syncedAt: stamp, ...extra })
const items = [
  item(910, 'Epic', 'IEN Alpha programme', undefined, { state: 'Active' }), item(911, 'Epic', 'Other programme', undefined, { state: 'Active' }),
  item(9101, 'Feature', 'Imaging cart', 910, { closedDate: '2026-10-08T10:00:00Z' }),
  item(9102, 'Feature', 'Scanner bridge', 910, { closedDate: '2026-10-20T10:00:00Z' }),
  item(9103, 'Feature', 'Not IEN', 911, { closedDate: '2026-10-09T10:00:00Z' }),
  item(9104, 'Feature', 'Report viewer', 910, { closedDate: '2026-11-05T10:00:00Z' }),
  item(9105, 'Feature', 'Still open', 910, { state: 'Active' }),
]
const data = { ...seedState, azureWorkItems: items, azureBacklogScope: { ...scope, itemKeys: items.map((entry) => entry.key), areaPaths: [], fetchedAt: stamp, sample: true } }
const panelOf = (page, title) => page.locator('.panel').filter({ has: page.locator('h2', { hasText: title }) }).first()
const shot = async (locator, name) => { if (process.env.SCREENSHOT_DIR) await locator.screenshot({ path: `${process.env.SCREENSHOT_DIR}/${name}` }) }

test('TC-STR-38: as Tool Owner set IEN (Capabilities) to count from Epics and pick an Epic — Pulse Check counts its Features closed in the month (Month tab, Counted releases, Quarter) and says so', async () => {
  const { page, context, errors } = await openPage(app, { roles: true, scale: process.env.SCREENSHOT_DIR ? 2 : undefined, width: 1300, init: (state) => {
    if (sessionStorage.getItem('ien-epics')) return
    localStorage.setItem('demand-planning-mvp-v1', JSON.stringify(state))
    sessionStorage.setItem('ien-epics', 'seeded')
  }, initArg: data })
  // The default: IEN counts from its Windchill exports — no IEN quadrant from Epics on the Month tab.
  await navigate(page, 'Pulse Check')
  await page.locator('header.topbar input[type=month]').fill('2026-11')
  await panelOf(page, /^Counted releases · Oct 2026|^Counted releases · October 2026/).waitFor()
  assert.equal(await page.locator('.release-quadrant').filter({ has: page.locator('h2', { hasText: 'IEN (Capabilities)' }) }).count(), 0, 'nothing from Epics by default')

  // STR-32: Admin → Streams → Stream mapping → IEN (Capabilities) · Pulse Check source → Edit….
  await navigate(page, /Streams$/)
  const row = page.locator('tr.ien-pulse-row')
  await row.waitFor()
  assert.match(await text(row), /Pulse Check source .*Windchill exports \(default\).*Default/)
  await row.getByRole('button', { name: 'Edit where Pulse Check counts IEN (Capabilities) from' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit where Pulse Check counts IEN (Capabilities) from' })
  await dialog.waitFor()
  assert.equal(await dialog.getByLabel('Count from').inputValue(), 'windchill', 'Windchill exports by default')
  await dialog.getByLabel('Count from').selectOption('epics')
  // No Epic yet: Save is disabled and says why.
  await dialog.locator('.notice', { hasText: 'Choose at least one Epic' }).waitFor()
  assert.equal(await dialog.getByRole('button', { name: 'Save', exact: true }).isDisabled(), true)
  // The Epic picker: several Epics, with search, "#id title".
  await dialog.getByRole('button', { name: /^Epics: None/ }).click()
  await dialog.getByLabel('Filter Epics').fill('alpha')
  await dialog.locator('.multi-option', { hasText: '#910 IEN Alpha programme' }).locator('input').check()
  assert.equal(await dialog.locator('.multi-option', { hasText: '#911' }).count(), 0, 'the search narrows the list')
  await dialog.getByLabel('Filter Epics').press('Escape')
  await dialog.locator('.notice', { hasText: 'Choose at least one Epic' }).waitFor({ state: 'detached' })
  await shot(dialog, 'ien-setting.png')
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
  await row.getByText('Epics · 1 Epic: #910 IEN Alpha programme').waitFor()
  await shot(page.locator('tr.ien-pulse-row'), 'ien-setting-row.png')

  // STR-33, STR-34: the Month tab (Releases · Oct 2026) — IEN's quadrant counts the two Features closed in October.
  await navigate(page, 'Pulse Check')
  const quadrant = page.locator('.release-quadrant').filter({ has: page.locator('h2', { hasText: 'IEN (Capabilities)' }) })
  await quadrant.waitFor()
  assert.equal(await text(quadrant.locator('.quadrant-counts strong').first()), '2')
  assert.match(await text(quadrant), /#9101 Imaging cart.*#9102 Scanner bridge/)
  assert.doesNotMatch(await text(quadrant), /Not IEN|Report viewer|Still open/)
  // The Counted releases rows: the same two Features, Completed, with their link.
  const counted = panelOf(page, /^Counted releases · /)
  await counted.locator('tbody tr', { hasText: '#9101 Imaging cart' }).waitFor()
  const ienRows = counted.locator('tbody tr', { hasText: 'IEN (Capabilities)' })
  assert.equal(await ienRows.count(), 2)
  assert.match(await text(ienRows.first()), /Completed/)
  assert.equal(await ienRows.first().locator('a[href^="https://"]').count(), 1, 'the Feature linked')
  await shot(page.locator('main'), 'ien-pulse-month.png')

  // A Quarter: Q4 2026 counts the three Features (October and November), and the ⓘ says where IEN counts from.
  await page.locator('.pulse-period select').first().selectOption('quarter')
  const periodTable = panelOf(page, /^Releases · Q4 2026 vs Q3 2026/)
  await periodTable.waitFor()
  const ienRow = periodTable.locator('tbody tr', { hasText: 'IEN (Capabilities)' })
  await ienRow.waitFor()
  assert.equal(await text(ienRow.locator('td').nth(1)), '3')
  assert.match(await infoText(page, periodTable), /IEN \(Capabilities\) counts from Epics: each Feature under #910 IEN Alpha programme is one release/)
  await shot(page.locator('main'), 'ien-pulse-quarter.png')
  assert.deepEqual(errors, [])
  await context.close()
})
