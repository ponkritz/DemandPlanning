import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { loadSample, navigate, openPage, startApp } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'

// UI-78 (TC-UI-61, KB-369): with Wrap text on, a table takes the full width of its box and long text wraps at its
// column's share of it — an On-Demand page with one Long text column at 1920 px (before: the text held at 42rem and the
// table narrower than its panel) and the page Backlog Health of the synthetic sample (a table of short text, before: as wide
// as its content). A dragged column keeps its width while the table still fills the box; Wrap text off brings back one
// line per cell. Synthetic data only; every step waits for what it needs (a condition in the page), never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const owner = 'owner@example.com'
const policy = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.members = { [owner]: ['Tool Owner'] }; return serializeAccess(value) }
const layout = () => JSON.stringify({ schema: 1, kind: 'menu-layout', groups: {}, pages: { notes: { type: 'table', group: 'on-demand', order: 1, icon: '▦', owners: [owner] } } })
const long = 'A synthetic note that is long on purpose: the supplier of the example rig has announced a delay of six weeks, the lab plans a second source, the team reviews the plan every Monday until the rig arrives and is qualified, and the outcome is written down here for everyone who reads the table later on.'
const notes = () => JSON.stringify({
  schema: 1, kind: 'on-demand-page', id: 'notes', name: 'Notes', description: 'Synthetic notes', keyPrefix: 'NOT',
  columns: [{ id: 'c1', name: 'Note', type: 'longtext', options: [], required: false }],
  rows: [1, 2].map((n) => ({ id: `r${n}`, key: `NOT-261201-A1B${n}`, seq: n, addedBy: 'ana@example.com', addedAt: '2026-12-01T08:00:00.000Z', cells: { c1: long } })),
  insights: [],
})
// The table of a .data-table, its scroll box and, when given, the cell holding `text`: widths, heights and the widest
// line of that cell's text (from its line boxes).
const measure = (table, text) => table.evaluate((element, text) => {
  const box = element.parentElement, style = getComputedStyle(box)
  const out = { table: element.getBoundingClientRect().width, box: box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight), className: element.className }
  const cell = text ? [...element.querySelectorAll('tbody td')].find((td) => td.textContent.includes(text)) : undefined
  if (cell) {
    const range = document.createRange(); range.selectNodeContents(cell)
    const lines = [...range.getClientRects()].filter((rect) => rect.width > 0)
    out.cell = { width: cell.getBoundingClientRect().width, height: cell.getBoundingClientRect().height, line: Math.max(...lines.map((rect) => rect.right)) - Math.min(...lines.map((rect) => rect.left)), lineHeight: parseFloat(getComputedStyle(cell).lineHeight) || 18, whiteSpace: getComputedStyle(cell).whiteSpace }
  }
  return out
}, text)

test('TC-UI-61: Wrap text — the table fills its box and a Long text wraps at its column’s share of it (not at 42rem); a dragged column keeps its width; off, one line again', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'menu-layout.json': layout(), 'on-demand/notes.json': notes() } })
  const azure = (context) => context.route('https://dev.azure.com/**', (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
  const { page, context, errors } = await openPage(app, { width: 1920, height: 1000, git: { repo: gh, email: owner }, routes: azure })
  const guide = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(guide, () => guide.getByRole('button', { name: 'Close', exact: true }).last().click())
  await navigate(page, 'Notes')
  const panel = page.locator('.data-table', { has: page.locator('tbody tr', { hasText: 'NOT-0002' }) }).first()
  await panel.waitFor()
  const table = panel.locator('table.resizable')
  await panel.getByLabel('Wrap text').check()
  await panel.locator('table.resizable.wrap').waitFor()
  let now = await measure(table, 'synthetic note')
  assert.ok(now.table >= now.box * 0.98, `the table fills its box (${now.table} of ${now.box})`)
  assert.ok(now.cell.width <= now.box + 1, `the Long text cell stays inside the box (${now.cell.width} ≤ ${now.box})`)
  assert.ok(now.cell.height > now.cell.lineHeight * 1.5, `the Long text wraps (${now.cell.height}px tall)`)
  assert.ok(now.cell.line > 42 * 16 + 40, `the Long text uses its column’s width, not 42rem (${Math.round(now.cell.line)} px lines in a ${Math.round(now.cell.width)} px cell)`)
  assert.ok(now.cell.line >= now.cell.width - 40, `the lines run the width of the cell (${Math.round(now.cell.line)} of ${Math.round(now.cell.width)})`)

  // QV-38 kept: a dragged column keeps its width; the table still fills the box and the others share the rest.
  const heading = table.locator('thead th', { hasText: 'Added by' })
  const startWidth = (await heading.boundingBox()).width
  const handle = (await heading.getByRole('separator').boundingBox())
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2)
  await page.mouse.down()
  await page.mouse.move(handle.x + handle.width / 2 + 120, handle.y + handle.height / 2, { steps: 4 })
  await page.mouse.up()
  await page.waitForFunction(({ start }) => { const th = [...document.querySelectorAll('.data-table thead th')].find((cell) => cell.textContent.includes('Added by')); return th && th.style.width && th.getBoundingClientRect().width >= start + 100 }, { start: startWidth })
  now = await measure(table, 'synthetic note')
  const dragged = Number.parseFloat(await heading.evaluate((th) => th.style.width))
  assert.ok(Math.abs((await heading.boundingBox()).width - dragged) <= 1, 'the dragged column has the width it was given')
  assert.ok(now.table >= now.box * 0.98 && now.table <= now.box + 1, `the table still fills its box (${now.table} of ${now.box})`)

  // Off: one line per cell, the table as wide as its columns (QV-38).
  await panel.getByLabel('Wrap text').uncheck()
  await panel.locator('table.resizable.no-wrap').waitFor()
  now = await measure(table, 'synthetic note')
  assert.equal(now.cell.whiteSpace, 'nowrap')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-UI-61: Wrap text — a table of short text (Backlog Health) fills its panel instead of staying as wide as its content', async () => {
  const { page, context, errors } = await openPage(app, { roles: true, width: 1440, height: 900 })
  await loadSample(page)
  await navigate(page, 'Backlog Health')
  const panel = page.locator('.data-table', { has: page.locator('label.wrap-toggle') }).first()
  await panel.waitFor()
  const table = panel.locator('table.resizable')
  await panel.getByLabel('Wrap text').check()
  await panel.locator('table.resizable.wrap').waitFor()
  const now = await measure(table)
  assert.ok(now.table >= now.box * 0.95 && now.table <= now.box + 1, `the table fills its box (${now.table} of ${now.box})`)
  assert.deepEqual(errors, [])
  await context.close()
})
