import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { cachedRoles, openPage, openSection, startApp, text } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'

// CON-272…CON-277 (TC-CON-186, UAT): the Windchill exports of the month. Git is mocked; synthetic data only; every step
// waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const columns = ['Number', 'Name', 'State', 'Last Modified']
const view = { id: 'wc-sit', name: 'S&S IT', entitySet: '', filters: [], columns, showInMenu: true, exportFile: 'november.csv' }
const snapshot = JSON.stringify({ schema: 1, kind: 'windchill-view-snapshot', view, source: { viewId: view.id, name: view.name, fetchedAt: '2026-12-03T08:00:00.000Z', query: '', columns, rows: [{ Number: 'DOC-0', Name: 'Widget 0.9 Report', State: 'Released', 'Last Modified': '2025-06-20' }, { Number: 'DOC-1', Name: 'Widget 1.0 Report', State: 'Released', 'Last Modified': '2026-11-20' }] } })
const open = (gh, day) => openPage(app, { git: { repo: gh, email: 'owner@example.com' }, routes: async (context) => { await context.clock.setFixedTime(new Date(`${day}T09:00:00Z`)) } })
const files = (role = 'Tool Owner') => ({ 'access.json': cachedRoles(role), 'windchill-data/wc-sit.json': snapshot })
const notice = (page) => page.getByRole('region', { name: 'Windchill reminder' })
const until = async (check, what) => { for (const end = Date.now() + 60000; Date.now() < end;) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)) } assert.fail(`timed out waiting for ${what}`) }
const csv = (day) => ({ name: 'december.csv', mimeType: 'text/csv', buffer: Buffer.from(`Number,Name,State,Last Modified\nDOC-1,Widget 1.0 Report,Released,${day}\nDOC-2,Widget 1.1 Report,Released,${day}\n`) })

test('TC-CON-186: the guide with a picture is set up in Admin; the reminder shows until the file is uploaded', async () => {
  const gh = fakeGitHub({ files: files() })
  const { page, context, errors } = await open(gh, '2027-01-04')
  // Day 4: a pop-up once, then the notice.
  const ask = page.getByRole('dialog', { name: 'Upload the Windchill export' })
  await ask.waitFor()
  assert.match(await text(ask), /Not uploaded yet in January 2027\. Upload by January 7, 2027\. Service Platform/)
  await ask.getByRole('button', { name: 'Later' }).click()
  await notice(page).getByText('Windchill export due').waitFor()

  await openSection(page, /Pages & reports$/, 'Reminders')
  const panel = page.locator('.windchill-reminder'), row = panel.locator('tbody tr', { hasText: 'Service Platform' })
  await row.getByText('Not uploaded').waitFor()
  await row.getByRole('button', { name: 'Edit the guide of Service Platform' }).click()
  const editor = page.getByRole('dialog', { name: 'Edit the guide of Service Platform' })
  assert.equal(await editor.getByRole('checkbox', { name: /Remind each month/ }).isChecked(), true)
  await editor.getByRole('button', { name: '＋ Add filter' }).click()
  await editor.getByLabel('Filter 1: field').fill('State')
  await editor.getByLabel('Filter 1: condition').fill('is')
  await editor.getByLabel('Filter 1: value').fill('Released')
  await editor.getByRole('button', { name: '＋ Add step' }).click()
  await editor.getByRole('textbox', { name: 'Step 1' }).fill('Open the saved search and set the filters.')
  const png = Buffer.from(await page.evaluate(() => { const canvas = document.createElement('canvas'); canvas.width = 3000; canvas.height = 1500; const draw = canvas.getContext('2d'); draw.fillStyle = '#4f46e5'; draw.fillRect(0, 0, 3000, 1500); draw.fillStyle = "#fff"; draw.font = "36px sans-serif"; for (let line = 1; line < 24; line++) draw.fillText("Saved search - criteria row " + line, 80, line * 60); return canvas.toDataURL('image/png').split(',')[1] }), 'base64')
  await editor.getByLabel('Picture file of step 1').setInputFiles({ name: 'search.png', mimeType: 'image/png', buffer: png })
  await editor.getByRole('img', { name: 'Step 1' }).waitFor()
  await editor.getByRole('button', { name: 'Save to Git' }).click()
  await editor.waitFor({ state: 'detached' })
  await row.getByText('1 filter · 1 step · 1 picture').waitFor()
  const saved = JSON.parse(gh.read('windchill-reminder.json')).exports['wc-sit']
  assert.equal(saved.remind, true)
  assert.match(saved.steps[0].picture, /^[0-9a-f]{32}\.jpg$/)

  // CON-272, CON-274: the audience is shown in the table and changed in its own pop-up.
  await row.getByText('Everyone who may import').waitFor()
  await panel.getByRole('button', { name: 'Edit audience and last day…' }).click()
  const audience = page.getByRole('dialog', { name: 'Edit audience and last day' })
  await audience.getByRole('button', { name: /^Audience/ }).waitFor()
  await audience.getByRole('button', { name: 'Cancel' }).click()

  // The guide from the notice: the filters, the step and its picture read from Git.
  await notice(page).getByRole('button', { name: 'Upload Service Platform →' }).click()
  const guide = page.getByRole('dialog', { name: 'How to export Service Platform' })
  await guide.getByRole('listitem').filter({ hasText: 'State is Released' }).waitFor()
  const picture = guide.getByRole('img', { name: /^Step 1: Open the saved search/ })
  await picture.waitFor()
  await until(() => picture.evaluate((image) => image.complete && image.naturalWidth === 2560), 'the picture, made smaller')
  // CON-278: the guide fills the window; a click shows the picture twice as wide, another click makes it fit again.
  const width = () => picture.evaluate((image) => Math.round(image.getBoundingClientRect().width))
  const fit = await width()
  assert.ok(fit > 1000, `the picture uses the window (${fit})`)
  await picture.click()
  await until(async () => await width() > fit * 1.9, 'the picture twice as wide')
  if (process.env.WC_SHOT) { await page.screenshot({ path: `${process.env.WC_SHOT}/wc-zoom.png` }) }
  await picture.click()
  await until(async () => await width() === fit, 'the picture fits again')
  if (process.env.WC_SHOT) { await page.screenshot({ path: `${process.env.WC_SHOT}/wc-guide.png` }) }
  // CON-277: a file without a document of last month is asked about; Cancel keeps the reminder.
  const upload = guide.getByLabel('Upload the export of Service Platform')
  await upload.setInputFiles(csv('2026-11-20'))
  const replace = page.getByRole('dialog', { name: 'Upload to “Service Platform”?' })
  await replace.getByText(/Check the file: its newest document is dated .*, before last month/).waitFor()
  await replace.getByRole('button', { name: 'Cancel' }).click()
  await upload.setInputFiles(csv('2026-12-18'))
  await replace.waitFor()
  assert.doesNotMatch(await text(replace), /Check the file/)
  if (process.env.WC_SHOT) { await page.screenshot({ path: `${process.env.WC_SHOT}/wc-add.png` }) }
  // CON-279: the file is added; a row of an earlier period stays.
  const before = JSON.parse(gh.read('windchill-data/wc-sit.json')).source.rows
  await replace.getByRole('button', { name: 'Add to the results' }).click()
  await guide.waitFor({ state: 'detached' })
  await notice(page).waitFor({ state: 'detached' })
  await row.getByText('Uploaded', { exact: true }).waitFor()
  await until(() => gh.read('windchill-data/wc-sit.json').includes('DOC-2'), 'the upload saved to Git')
  const after = JSON.parse(gh.read('windchill-data/wc-sit.json')).source.rows
  assert.deepEqual(after.map((row) => `${row.Number} ${row['Last Modified']}`), [...before.filter((row) => !['DOC-1', 'DOC-2'].includes(row.Number)).map((row) => `${row.Number} ${row['Last Modified']}`), 'DOC-1 2026-12-18', 'DOC-2 2026-12-18'], 'CON-279')
  assert.ok(after.length > 2, 'rows of an earlier period are kept')
  if (process.env.WC_SHOT) { await panel.screenshot({ path: `${process.env.WC_SHOT}/wc-admin.png` }) }
  assert.deepEqual(errors, [])
  await context.close()

  // Someone else, the same month: nothing. The next month after the last day: overdue.
  const same = await open(gh, '2027-01-20')
  await same.page.locator('.sidebar nav button', { hasText: 'Service Platform' }).first().waitFor()
  await openSection(same.page, /Pages & reports$/, 'Reminders')
  await same.page.locator('.windchill-reminder tbody tr', { hasText: 'Service Platform' }).getByText('Uploaded', { exact: true }).waitFor()
  assert.equal(await notice(same.page).count(), 0)
  await same.context.close()
  const late = await open(gh, '2027-02-08')
  await late.page.getByRole('dialog', { name: 'Windchill export overdue' }).getByRole('button', { name: 'Later' }).click()
  assert.match(await text(notice(late.page)), /Windchill export overdue: Service Platform not uploaded in February 2027\. It was due by February 7, 2027/)
  if (process.env.WC_SHOT) { await late.page.screenshot({ path: `${process.env.WC_SHOT}/wc-late.png` }) }
  assert.deepEqual(late.errors, [])
  await late.context.close()
})

test('TC-CON-187: a person without the right to import is not reminded', async () => {
  const gh = fakeGitHub({ files: files('Team Member') })
  const { page, context, errors } = await open(gh, '2027-01-04')
  await page.locator('.sidebar nav button', { hasText: 'Time Writing' }).first().waitFor()
  await until(() => gh.reads?.some?.((path) => path.includes('windchill-reminder.json')) ?? true, 'the reminder file read')
  assert.equal(await notice(page).count(), 0)
  assert.equal(await page.getByRole('dialog', { name: 'Upload the Windchill export' }).count(), 0)
  assert.deepEqual(errors, [])
  await context.close()
})
