import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { navigate, openPage, rolesFile, startApp, text } from './helpers.mjs'

// OND-145…OND-151: a Tool Owner adds two Formula columns to CoNQ — [Cost] * [Quantity] and an IF — sees the preview on
// the first rows, a wrong formula is refused with its reason, saves; the table shows the computed values and sorts by
// them, and the page file in Git holds only the formula with column ids (TC-OND-155, UAT). Against a mocked GitHub, as
// e2e/row-drawer.e2e.mjs. Synthetic data only.
// OND-152 (TC-OND-158, UAT): the same Tool Owner adds =EDATE([Validation date], [Frequency (months)]) as "Next validation date".
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const signIn = () => {
  localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
  localStorage.setItem('demand-planning-git-token-v1', 'test-token')
  localStorage.setItem('demand-planning-work-email-v1', 'qe.lead@example.com')
}
async function mockGitHub(context, files, role = 'Tool Owner') {
  const writes = []
  await context.route('https://dev.azure.com/**', (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
  await context.route('https://api.github.com/**', (route) => {
    if (/^\/repos\/[^/]+\/[^/]+\/branches\/[^/]+$/.test(new URL(route.request().url()).pathname)) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ name: 'main' }) })
    const request = route.request(), url = new URL(request.url())
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (url.pathname === '/repos/example/storage') return json({ permissions: { push: true } })
    if (url.pathname === '/repos/example/storage/commits') return json([])
    const match = /^\/repos\/example\/storage\/contents\/(.*)$/.exec(url.pathname)
    if (!match) return json({ message: 'Not Found' }, 404)
    const path = decodeURIComponent(match[1])
    if (request.method() === 'PUT') {
      if (path === '.demand-planning-write-check') return json({ message: 'Invalid request' }, 422)
      const body = JSON.parse(request.postData())
      files[path] = Buffer.from(body.content, 'base64').toString()
      writes.push({ path, message: body.message, data: JSON.parse(files[path]) })
      return json({ content: { sha: `v${writes.length}` }, commit: { html_url: `https://github.com/example/storage/commit/v${writes.length}` } })
    }
    if (path === 'access.json') return json(rolesFile(role))
    const folder = Object.keys(files).filter((file) => file.startsWith(`${path}/`))
    if (folder.length) return json(folder.map((file) => ({ type: 'file', name: file.slice(path.length + 1), path: file, sha: `s${files[file].length}` })))
    if (files[path] != null) return json({ type: 'file', encoding: 'base64', content: Buffer.from(files[path]).toString('base64'), sha: `s${files[path].length}` })
    return json({ message: 'Not Found' }, 404)
  })
  return writes
}
const conqFile = () => JSON.stringify({
  schema: 1, kind: 'on-demand-page', id: 'conq', name: 'CoNQ', description: 'Cost of Non-Quality', keyPrefix: 'CONQ',
  columns: [
    { id: 'c1', name: 'Topic', type: 'text' },
    { id: 'c2', name: 'Cost', type: 'currency', currency: 'EUR' },
    { id: 'c3', name: 'Quantity', type: 'number' },
  ],
  rows: [
    { id: 'r1', key: 'CONQ-261120-K7Q2', seq: 1, cells: { c1: 'Seal ring', c2: '300 EUR', c3: '2' } },
    { id: 'r2', key: 'CONQ-261121-M3P4', seq: 2, cells: { c1: 'Label', c2: '12.5 EUR', c3: '4' } },
    { id: 'r3', key: 'CONQ-261122-N5R6', seq: 3, cells: { c1: 'Housing', c2: '80 EUR' } },
  ],
})

test('TC-OND-155: a Tool Owner adds Formula columns [Cost] * [Quantity] and an IF — preview, a wrong formula refused with the reason, saved as ids, the table shows and sorts the computed values', async () => {
  const files = { 'on-demand/conq.json': conqFile() }
  const { page, context, errors } = await openPage(app, { init: signIn })
  const writes = await mockGitHub(context, files)
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await navigate(page, 'CoNQ')
  await page.locator('.od-panel table tbody tr', { hasText: 'CONQ-0003' }).waitFor()

  await page.getByRole('button', { name: 'Set up columns…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Set up columns' })
  // A Formula column: typed with a column clicked into it, then the live preview on the first 3 rows.
  await dialog.getByRole('button', { name: '＋ Add column' }).click()
  await dialog.getByLabel('Column 4 name').fill('Total')
  await dialog.getByLabel('Column 4 type').selectOption('formula')
  assert.equal(await dialog.locator('.od-column').nth(3).getByRole('checkbox', { name: 'Required' }).isDisabled(), true, 'a Formula column is never required')
  const formula = dialog.getByLabel('Column 4 formula')
  await dialog.getByRole('button', { name: 'Insert [Cost]' }).click()
  await formula.press('End')
  await formula.pressSequentially(' * ')
  await dialog.getByRole('button', { name: 'Insert [Quantity]' }).first().click()
  assert.equal(await formula.inputValue(), '[Cost] * [Quantity]')
  const preview = dialog.locator('.od-column').nth(3).locator('.od-formula-preview')
  await preview.getByText('CONQ-0001').waitFor()
  assert.match(await text(preview), /gives a number, on the first 3 rows: CONQ-0001: 600 CONQ-0002: 50 CONQ-0003: — \(“Quantity” is empty\)/)

  // A wrong formula is refused with the reason: shown at once, and Save keeps the pop-up open with it.
  await dialog.getByRole('button', { name: '＋ Add column' }).click()
  await dialog.getByLabel('Column 5 name').fill('Band')
  await dialog.getByLabel('Column 5 type').selectOption('formula')
  const band = dialog.getByLabel('Column 5 formula')
  await band.fill('[Topic] * 2')
  await dialog.locator('.od-formula-error', { hasText: 'works on numbers only' }).waitFor()
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await dialog.locator('.notice', { hasText: 'The formula of “Band” is not valid: × (multiply) works on numbers only: “[Topic]” is text.' }).waitFor()
  assert.equal(writes.length, 0, 'nothing is saved while a formula is not valid')
  // The IF, using the other formula column.
  await band.fill('IF([Total] >= 100, "High", "Low")')
  const bandPreview = dialog.locator('.od-column').nth(4).locator('.od-formula-preview')
  await bandPreview.getByText('CONQ-0001').waitFor()
  assert.match(await text(bandPreview), /gives text, on the first 3 rows: CONQ-0001: High CONQ-0002: Low CONQ-0003: — \(“Total”: “Quantity” is empty\)/)
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await dialog.waitFor({ state: 'detached' })

  // The page file holds the formulas with column ids and no computed values.
  const saved = writes.filter((write) => write.path === 'on-demand/conq.json')
  assert.equal(saved.length, 1)
  const total = saved[0].data.columns.find((column) => column.name === 'Total'), bandColumn = saved[0].data.columns.find((column) => column.name === 'Band')
  assert.deepEqual({ type: total.type, formula: total.formula }, { type: 'formula', formula: '{c2} * {c3}' })
  assert.deepEqual({ type: bandColumn.type, formula: bandColumn.formula }, { type: 'formula', formula: `IF({${total.id}} >= 100, "High", "Low")` })
  for (const row of saved[0].data.rows) assert.ok(!(total.id in row.cells) && !(bandColumn.id in row.cells), 'no computed value in Git')

  // The table shows the computed values (a row without a value: "—" with the reason on hover) and sorts by them.
  const table = page.locator('.od-panel table')
  const totals = async () => (await table.locator('tbody tr').evaluateAll((rows, index) => rows.map((row) => row.querySelectorAll('td')[index]?.textContent?.trim()), await table.locator('thead th').evaluateAll((heads) => heads.findIndex((head) => head.textContent.startsWith('Total')))))
  await table.locator('tbody tr', { hasText: 'High' }).waitFor()
  assert.deepEqual(await totals(), ['600', '50', '—'])
  assert.equal(await table.locator('tbody tr', { hasText: 'CONQ-0003' }).locator('.od-formula-none').first().getAttribute('title'), 'No value: “Quantity” is empty')
  await table.locator('thead th', { hasText: 'Total' }).getByRole('button', { name: 'Total', exact: true }).click()
  await table.locator('thead th[aria-sort="ascending"]', { hasText: 'Total' }).waitFor()
  assert.deepEqual((await totals()).filter((value) => value !== '—'), ['50', '600'], 'sorted as numbers')

  // The row drawer shows the value read only.
  await table.locator('tbody tr', { hasText: 'CONQ-0001' }).locator('td').nth(2).click()
  const drawer = page.locator('aside.drawer[role="dialog"]')
  await drawer.waitFor()
  assert.match(await text(drawer.locator('.od-row-values')), /Total 600 Band High/)
  await drawer.getByRole('button', { name: 'Edit', exact: true }).click()
  await drawer.getByLabel('Quantity', { exact: true }).fill('3')
  await drawer.locator('output[aria-label="Total"]', { hasText: '900' }).waitFor()
  assert.equal(await drawer.getByRole('textbox', { name: 'Total' }).count(), 0, 'a Formula column is never typed')
  assert.deepEqual(errors, [])
})

const validationFile = () => JSON.stringify({
  schema: 1, kind: 'on-demand-page', id: 'conq', name: 'CoNQ', description: 'Cost of Non-Quality', keyPrefix: 'CONQ',
  columns: [
    { id: 'c1', name: 'Topic', type: 'text' },
    { id: 'c2', name: 'Validation date', type: 'date' },
    { id: 'c3', name: 'Frequency (months)', type: 'number' },
  ],
  rows: [
    { id: 'r1', key: 'CONQ-261120-K7Q2', seq: 1, cells: { c1: 'Tool A', c2: '2026-01-31', c3: '1' } },
    { id: 'r2', key: 'CONQ-261121-M3P4', seq: 2, cells: { c1: 'Tool B', c2: '2026-03-15', c3: '12' } },
    { id: 'r3', key: 'CONQ-261122-N5R6', seq: 3, cells: { c1: 'Tool C', c2: '2026-05-10' } },
  ],
})

test('TC-OND-158: a Tool Owner adds the Formula column “Next validation date” = EDATE([Validation date], [Frequency (months)]) — live preview, a wrong kind refused with the reason, the table shows and sorts the dates', async () => {
  const files = { 'on-demand/conq.json': validationFile() }
  const { page, context, errors } = await openPage(app, { init: signIn })
  const writes = await mockGitHub(context, files)
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await navigate(page, 'CoNQ')
  await page.locator('.od-panel table tbody tr', { hasText: 'CONQ-0003' }).waitFor()

  await page.getByRole('button', { name: 'Set up columns…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Set up columns' })
  await dialog.getByRole('button', { name: '＋ Add column' }).click()
  await dialog.getByLabel('Column 4 name').fill('Next validation date')
  await dialog.getByLabel('Column 4 type').selectOption('formula')
  const formula = dialog.getByLabel('Column 4 formula')
  // A wrong kind (a Text column as the months) is refused at once, with the reason.
  await formula.fill('EDATE([Validation date], [Topic])')
  await dialog.locator('.od-formula-error', { hasText: 'EDATE needs a number second: “[Topic]” is text.' }).waitFor()
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await dialog.locator('.notice', { hasText: 'The formula of “Next validation date” is not valid: EDATE needs a number second' }).waitFor()
  assert.equal(writes.length, 0, 'nothing is saved while a formula is not valid')
  await formula.fill('=EDATE([Validation date], [Frequency (months)])')
  const preview = dialog.locator('.od-column').nth(3).locator('.od-formula-preview')
  await preview.getByText('gives a date').waitFor()
  await preview.getByText('2026-02-28').waitFor()
  assert.match(await text(preview), /gives a date, on the first 3 rows: CONQ-0001: 2026-02-28 CONQ-0002: 2027-03-15 CONQ-0003: — \(“Frequency \(months\)” is empty\)/)
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await dialog.waitFor({ state: 'detached' })

  const saved = writes.filter((write) => write.path === 'on-demand/conq.json')
  assert.equal(saved.length, 1)
  assert.equal(saved[0].data.columns.at(-1).formula, '=EDATE({c2}, {c3})', 'the formula with column ids, no computed date')

  const table = page.locator('.od-panel table')
  const dates = async () => (await table.locator('tbody tr').evaluateAll((rows, index) => rows.map((row) => row.querySelectorAll('td')[index]?.textContent?.trim()), await table.locator('thead th').evaluateAll((heads) => heads.findIndex((head) => head.textContent.startsWith('Next validation date')))))
  await table.locator('tbody tr', { hasText: '2027-03-15' }).waitFor()
  assert.deepEqual(await dates(), ['2026-02-28', '2027-03-15', '—'])
  await table.locator('thead th', { hasText: 'Next validation date' }).getByRole('button', { name: 'Next validation date', exact: true }).click()
  await table.locator('thead th[aria-sort="ascending"]', { hasText: 'Next validation date' }).waitFor()
  assert.deepEqual((await dates()).filter((value) => value !== '—'), ['2026-02-28', '2027-03-15'], 'sorted as dates')
  assert.deepEqual(errors, [])
})

test('TC-OND-201: a Tool Owner adds a Formula column with XLOOKUP to an On-Demand page — live preview, an unknown page refused, the table shows the values of the other page', async () => {
  const mapping = JSON.stringify({ schema: 1, kind: 'on-demand-page', id: 'topic-owners', name: 'Topic Owners', description: '', keyPrefix: 'TOP',
    columns: [{ id: 'c1', name: 'Topic', type: 'text' }, { id: 'c2', name: 'Owner', type: 'text' }],
    rows: [{ id: 'r1', key: 'TOP-261120-K7Q2', seq: 1, cells: { c1: 'seal  RING', c2: 'Sam Example' } }, { id: 'r2', key: 'TOP-261120-K7Q3', seq: 2, cells: { c1: 'Label', c2: 'Kim Sample' } }] })
  const files = { 'on-demand/conq.json': conqFile(), 'on-demand/topic-owners.json': mapping }
  const { page, context, errors } = await openPage(app, { init: signIn })
  const writes = await mockGitHub(context, files)
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await navigate(page, 'CoNQ')
  await page.locator('.od-panel table tbody tr', { hasText: 'CONQ-0003' }).waitFor()
  await page.getByRole('button', { name: 'Set up columns…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Set up columns' })
  await dialog.getByRole('button', { name: '＋ Add column' }).click()
  await dialog.getByLabel('Column 4 name').fill('Topic owner')
  await dialog.getByLabel('Column 4 type').selectOption('formula')
  const formula = dialog.getByLabel('Column 4 formula')
  await formula.fill('=XLOOKUP([Topic], "Nope", "Topic", "Owner")')
  await dialog.locator('.od-formula-error', { hasText: '“Nope” is not an On-Demand page' }).waitFor()
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await dialog.locator('.notice', { hasText: 'The formula of “Topic owner” is not valid' }).waitFor()
  assert.equal(writes.length, 0, 'nothing is saved while the page is unknown')
  await formula.fill('=XLOOKUP([Topic], "Topic Owners", "Topic", "Owner", "nobody")')
  await dialog.locator('.od-column').nth(3).locator('.od-formula-preview').getByText('Sam Example').waitFor()
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
  const rows = page.locator('.od-panel table tbody tr')
  await rows.filter({ hasText: 'CONQ-0001' }).filter({ hasText: 'Sam Example' }).waitFor()
  await rows.filter({ hasText: 'CONQ-0002' }).filter({ hasText: 'Kim Sample' }).waitFor()
  await rows.filter({ hasText: 'CONQ-0003' }).filter({ hasText: 'nobody' }).waitFor()
  const saved = writes.filter((write) => write.path === 'on-demand/conq.json')
  assert.equal(saved.at(-1).data.columns.at(-1).formula, '=XLOOKUP({c1}, "Topic Owners", "Topic", "Owner", "nobody")')
  assert.doesNotMatch(files['on-demand/conq.json'], /Sam Example/, 'only the formula is saved, no value found')
  assert.deepEqual(errors, [])
})

// OND-206, OND-205, OND-202, OND-203: the list of functions, a total over another page and two results in the table.
test('TC-OND-202: a Tool Owner finds COUNTIFS in the list of functions, counts the rows of another page and shows TEXT and IFERROR results — preview, table, the file with formulas only', async () => {
  const mapping = JSON.stringify({ schema: 1, kind: 'on-demand-page', id: 'actions', name: 'Actions', description: '', keyPrefix: 'ACT',
    columns: [{ id: 'c1', name: 'Topic', type: 'text' }, { id: 'c2', name: 'Hours', type: 'number' }],
    rows: [['r1', 'Seal ring', '4'], ['r2', 'seal  RING', '6'], ['r3', 'Label', '1']].map(([id, topic, hours], i) => ({ id, key: `ACT-261120-K7Q${i + 2}`, seq: i + 1, cells: { c1: topic, c2: hours } })) })
  const files = { 'on-demand/conq.json': conqFile(), 'on-demand/actions.json': mapping }
  const { page, context, errors } = await openPage(app, { init: signIn })
  const writes = await mockGitHub(context, files)
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await navigate(page, 'CoNQ')
  await page.locator('.od-panel table tbody tr', { hasText: 'CONQ-0003' }).waitFor()
  await page.getByRole('button', { name: 'Set up columns…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Set up columns' })
  await dialog.getByRole('button', { name: '＋ Add column' }).click()
  await dialog.getByLabel('Column 4 name').fill('Actions')
  await dialog.getByLabel('Column 4 type').selectOption('formula')
  const formula = dialog.getByLabel('Column 4 formula')
  await dialog.getByText('Functions (47)').click()
  const list = dialog.getByRole('group', { name: 'Functions', exact: true })
  assert.equal(await list.getByRole('button').count(), 47)
  await dialog.getByLabel('Find a function').fill('rows match')
  await list.getByRole('button', { name: 'Insert COUNTIFS' }).click()
  assert.equal(await formula.inputValue(), 'COUNTIFS()')
  await page.waitForFunction(() => document.activeElement?.tagName === 'TEXTAREA' && document.activeElement.selectionStart === 9)
  await page.keyboard.type('"Actions", "Topic", [Topic]')
  const preview = dialog.locator('.od-column').nth(3).locator('.od-formula-preview')
  await preview.getByText('gives a number').waitFor()
  await formula.fill('=IFERROR(TEXT(AVERAGEIFS("Actions", "Hours", "Topic", [Topic]), "0.00"), "none") & " / " & COUNTIFS("Actions", "Topic", [Topic])')
  await preview.getByText('5.00 / 2').waitFor()
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
  const rows = page.locator('.od-panel table tbody tr')
  await rows.filter({ hasText: 'CONQ-0001' }).filter({ hasText: '5.00 / 2' }).waitFor()
  await rows.filter({ hasText: 'CONQ-0002' }).filter({ hasText: '1.00 / 1' }).waitFor()
  await rows.filter({ hasText: 'CONQ-0003' }).filter({ hasText: 'none / 0' }).waitFor()
  const saved = writes.filter((write) => write.path === 'on-demand/conq.json').at(-1).data
  assert.equal(saved.columns.at(-1).formula, '=IFERROR(TEXT(AVERAGEIFS("Actions", "Hours", "Topic", {c1}), "0.00"), "none") & " / " & COUNTIFS("Actions", "Topic", {c1})')
  assert.doesNotMatch(files['on-demand/conq.json'], /5\.00/, 'only the formula is saved')
  assert.deepEqual(errors, [])
})
