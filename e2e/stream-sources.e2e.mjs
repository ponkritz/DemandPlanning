import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fixture, navigate, openPage, startApp, text } from './helpers.mjs'
import { seedState } from '../src/seed.ts'
import { readXlsx } from '../src/xlsx.ts'

// Several sources under one stream (STR-42…STR-45; TC-STR-46 UAT): as Tool Owner, add a CSV file uploaded by hand
// (Release Details → Import Windchill export) to Content / Model Releases (Admin → Streams → Stream mapping → ⋯ →
// Further sources…). Pulse Check then counts the sum of the stream's Azure DevOps connection and the upload — the
// release in both once — in the Counted releases table and in Download (Excel), each row with its Source and Source
// type. Synthetic data only (a Content view as fetched, e2e/fixtures/windchill-export.csv); nothing leaves the machine.
// Every step waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const base = { state: 'Approved', assignedTo: '', iterationPath: 'DHP', tags: '', organization: 'o', project: 'p', syncedAt: '' }
const doc = (id, title, approvalDate) => ({ ...base, key: `o/p/${id}`, id, workItemType: 'Document', title, areaPath: 'DHP\\Content', url: `https://tfs.example.invalid/DHP/_workitems/edit/${id}`, approvalDate })
// Content in October 2026: Label Set ABC v4, and Remote Diagnostics 1.6 — also a release of the uploaded file.
const state = { ...seedState, azureSources: [{ connectionId: 'ct', name: 'ct', role: 'reference', organization: 'o', project: 'p', query: 'q', fetchedAt: '2026-11-20T08:00:00Z', items: [doc(1, 'Label Set ABC v4', '2026-10-08T10:00:00Z'), doc(2, 'Remote Diagnostics 1.6', '2026-10-09T10:00:00Z')] }] }
const profiles = [{ id: 'ct', url: 'https://tfs.example.invalid/tfs/DHP/Project/_queries/query/ct', reason: 'Content', token: 'x'.repeat(52), role: 'reference', baseUrl: 'https://tfs.example.invalid/tfs/DHP' }]
const panelOf = (page, title) => page.locator('.panel').filter({ has: page.locator('h2', { hasText: title }) }).first()
const completedIn = async (page) => Number((await text(panelOf(page, /^Counted releases · October 2026/).locator('.record-count'))).match(/(\d+) completed/)?.[1] ?? NaN)

test('TC-STR-46: as Tool Owner add a manual upload to Content / Model Releases — Pulse Check and Download (Excel) count the sum of its sources, the release in both once, each row with its Source type', async () => {
  const { page, context, errors } = await openPage(app, { roles: true, initArg: { state, profiles }, init: (data) => {
    if (sessionStorage.getItem('stream-sources')) return
    localStorage.setItem('demand-planning-mvp-v1', JSON.stringify(data.state))
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(data.profiles))
    sessionStorage.setItem('stream-sources', 'seeded')
  } })
  await context.route(/tfs\.example\.invalid/, (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))

  // The file uploaded by hand: Release Details → Import Windchill export (the existing upload path), named "Model exports".
  await navigate(page, 'Import Windchill export')
  await page.getByLabel('Name', { exact: true }).fill('Model exports')
  await page.locator('input[type=file]').first().setInputFiles(fixture('windchill-export.csv'))
  await page.locator('.panel').filter({ has: page.locator('h2, h3', { hasText: /^Releases/ }) }).first().waitFor()

  // Pulse Check before: Content counts its Azure DevOps connection only (2 in October).
  await navigate(page, 'Pulse Check')
  await page.locator('header.topbar input[type=month]').fill('2026-11')
  await panelOf(page, /^Counted releases · October 2026/).locator('.record-count').waitFor()
  const before = await completedIn(page)

  // STR-42: Stream mapping → Content / Model Releases ⋯ → Further sources… → a Manual upload "Model exports".
  await navigate(page, /Streams$/)
  await page.getByRole('button', { name: 'More actions: Content / Model Releases' }).click()
  await page.getByRole('menuitem', { name: 'Further sources…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit the sources of Content / Model Releases' })
  await dialog.waitFor()
  await dialog.getByRole('button', { name: '＋ Add source' }).click()
  await dialog.getByLabel('Source 2 kind').selectOption('upload')
  await dialog.getByLabel('Source 2 name').selectOption('Model exports')
  await dialog.getByText(/^Found/).waitFor()
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
  const row = page.locator('tr.further-source-row[data-stream="Content"]')
  await row.waitFor()
  assert.match(await text(row), /Model exports .*Further source 2 · Manual upload .*Found/)

  // STR-43, STR-44: Pulse Check — the sum of the two sources: + the 4 releases of the file in October, less Remote
  // Diagnostics 1.6 already counted from Azure DevOps.
  await navigate(page, 'Pulse Check')
  const counted = panelOf(page, /^Counted releases · October 2026/)
  await counted.locator('.record-count').waitFor()
  await page.waitForFunction((want) => [...document.querySelectorAll('.panel h2')].some((heading) => /^Counted releases · October 2026/.test(heading.textContent ?? '') && new RegExp(`\\b${want} completed`).test(heading.closest('.panel')?.querySelector('.record-count')?.textContent ?? '')), before + 3)
  assert.equal(await completedIn(page), before + 3)

  // STR-43, STR-45: Download (Excel) of Q4 2026 — the Content rows add up to the sum, each naming its Source and Source type.
  await page.locator('.pulse-period select').first().selectOption('quarter')
  await panelOf(page, /^Releases · Q4 2026 vs Q3 2026/).waitFor()
  const download = page.waitForEvent('download')
  await page.locator('.page-actions').getByRole('button', { name: 'Download (Excel)', exact: true }).click()
  const sheets = await readXlsx(new Uint8Array(readFileSync(await (await download).path())))
  const data = sheets.find((sheet) => sheet.name === 'Releases Q4 2026').rows, col = (name) => data[0].indexOf(name)
  assert.ok(col('Source type') === col('Source') + 1, 'Source type next to Source')
  const content = data.slice(1).filter((entry) => entry[col('Stream')] === 'Content / Model Releases' && entry[col('Counted as')] === 'Completed')
  assert.equal(content.length, 5, 'Label Set ABC v4, Remote Diagnostics 1.6 (once) and the file’s three other October releases')
  assert.deepEqual([...new Set(content.map((entry) => `${entry[col('Source')]} · ${entry[col('Source type')]}`))].sort(), ['Content · Azure DevOps', 'Model exports · Manual upload'])
  assert.deepEqual(errors.filter((entry) => !/401|Unauthorized|tfs\.example\.invalid/.test(entry)), [])
  await context.close()
})
