import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { navigate, startApp, text } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { openFor, openRecord, openRecordsPage, policy, tom, until } from './recordFixture.mjs'

// Records custom fields (RCF-01…RCF-14, UC-51), the UAT case TC-RCF-12: against a mocked GitHub (access.json; no
// risks/risks.json yet) and a fake dev.azure.com. Tom Owner (Tool Owner: risks.manage) opens Fields of risks in Admin,
// adds a Fixed dropdown (Severity: Low, High), an Adaptive dropdown (Supplier) and a Date (Review by), moves Severity up
// after the title and saves: risks/risks.json becomes schema 2 with its setup. He records two risks with those fields;
// the page Risks shows them as columns and filters by Severity. He renames the core value Closed to Done, then removes
// the used value High: the confirmation names the risk that loses it, and one commit deletes it. The PI Review Meeting's
// Risks slide shows the custom fields in their order. Synthetic data only; every step waits for what it needs, never
// for a time. RCF_SHOTS=<folder> saves screenshots (scale 2).
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })
const shots = process.env.RCF_SHOTS
const shot = async (target, name) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await target.screenshot({ path: `${shots}/${name}.png` }) }
const fileOf = (gh) => { const file = gh.files()['risks/risks.json']; return file ? JSON.parse(file) : null }
const labelsOf = (gh) => fileOf(gh)?.setup?.fields.map((field) => field.label) ?? []
const fieldOf = (gh, label) => fileOf(gh).setup.fields.find((field) => field.label === label)
const rowNames = async (editor) => (await editor.locator('table.record-fields tbody tr td:first-child').allInnerTexts()).map((cell) => cell.trim())

// Admin → Pages & reports → Risks, improvements, AI initiatives → Risks: the panel Fields of risks, its editor opened.
async function openFields(page) {
  await page.locator('.sidebar nav button', { hasText: /^\W*Pages & reports$/ }).click()
  await page.locator('header.topbar h1', { hasText: 'Pages & reports' }).waitFor()
  await page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Risks, improvements, AI initiatives', exact: true }).click()
  await page.getByRole('tablist', { name: 'Risks, improvements, AI initiatives sections' }).getByRole('tab', { name: 'Risks', exact: true }).click()
  const panel = page.locator('.panel', { has: page.locator('.eyebrow', { hasText: /^SETTINGS · RISKS · FIELDS$/ }) })
  await panel.getByRole('button', { name: 'Edit the fields of risks…' }).and(page.locator(':enabled')).click()
  const editor = page.getByRole('dialog', { name: 'Edit the fields of risks' })
  await editor.waitFor()
  return { panel, editor }
}
// ＋ Add field… in the editor: name, type, the values of a dropdown; Add field.
async function addField(page, editor, name, type, values = []) {
  await editor.getByRole('button', { name: '＋ Add field…' }).click()
  const field = page.getByRole('dialog', { name: 'Add a field', exact: true })
  await field.getByRole('textbox', { name: 'Name' }).fill(name)
  await field.getByRole('combobox', { name: 'Type' }).selectOption({ label: type })
  for (const [at, value] of values.entries()) {
    await field.getByRole('button', { name: '＋ Add value' }).click()
    await field.getByRole('textbox', { name: `Value ${at + 1} of ${name}` }).fill(value)
  }
  await field.getByRole('button', { name: 'Add field' }).click()
  await field.waitFor({ state: 'detached' })
  await editor.locator('table.record-fields tbody tr', { hasText: name }).waitFor()
}
async function save(editor) {
  await editor.getByRole('button', { name: 'Save to Git' }).click()
  await editor.waitFor({ state: 'detached' })
}
// The meeting file on its own, from file:// in a fresh context (as the PI meeting scenarios open it).
async function openFile(html) {
  const dir = mkdtempSync(join(tmpdir(), 'dph-rcf-'))
  const path = join(dir, 'meeting.html')
  writeFileSync(path, html)
  const context = await app.browser.newContext({ viewport: { width: 1280, height: 800 }, ...(shots ? { deviceScaleFactor: 2 } : {}) })
  await context.route(/^(?!file:)/, (route) => route.abort())
  const file = await context.newPage()
  const slowdown = Number(process.env.E2E_CPU_SLOWDOWN ?? 1)
  if (slowdown > 1) await (await context.newCDPSession(file)).send('Emulation.setCPUThrottlingRate', { rate: slowdown })
  await file.goto(pathToFileURL(path).href)
  await file.locator('html.js').waitFor({ state: 'attached' })
  return { file, close: async () => { await context.close(); rmSync(dir, { recursive: true, force: true }) } }
}

test('TC-RCF-12: a manager adds a Fixed dropdown, an Adaptive dropdown and a Date to the risks and moves them, records risks with them, filters the page, renames a core value, deletes a used value after the question, and the Risks slide shows the fields', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy() } })
  const { page, context, errors } = await openFor(app, gh, tom.uniqueName, { scale: shots ? 2 : undefined })
  // The PI Review reads the Discussions of the Features: none here.
  await context.route(/\/_apis\/wit\/workItems\/\d+\/comments/, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ comments: [], count: 0 }) }))

  // RCF-01…RCF-03: the fields as released, then three added and Severity moved up after the title.
  let { panel, editor } = await openFields(page)
  assert.deepEqual(await rowNames(editor), ['Risk', 'Description', 'Features', 'Status'])
  await addField(page, editor, 'Severity', 'Fixed dropdown', ['Low', 'High'])
  await addField(page, editor, 'Supplier', 'Adaptive dropdown', ['Acme Labs'])
  await addField(page, editor, 'Review by', 'Date')
  for (let at = 4; at > 1; at -= 1) {
    await editor.getByRole('button', { name: 'Move Severity up' }).click()
    await until(async () => (await rowNames(editor)).indexOf('Severity') === at - 1, `Severity at row ${at}`)
  }
  assert.deepEqual(await rowNames(editor), ['Risk', 'Severity', 'Description', 'Features', 'Status', 'Supplier', 'Review by'])
  await shot(editor, 'rcf-1-field-editor')
  await save(editor)
  await until(() => labelsOf(gh).length === 7, 'the fields in risks/risks.json')
  const saved = fileOf(gh)
  assert.equal(saved.schema, 2)
  assert.deepEqual(saved.risks, [])
  assert.deepEqual(labelsOf(gh), ['Risk', 'Severity', 'Description', 'Features', 'Status', 'Supplier', 'Review by'])
  assert.deepEqual(saved.setup.fields.map((field) => field.type), ['text', 'fixed', 'longtext', 'features', 'fixed', 'adaptive', 'date'])
  assert.match(fieldOf(gh, 'Severity').key, /^f-[a-z0-9]{12}$/)
  assert.deepEqual(fieldOf(gh, 'Severity').values.map((value) => value.label), ['Low', 'High'])
  assert.ok(fieldOf(gh, 'Severity').values.every((value) => /^v-[a-z0-9]{12}$/.test(value.key)), 'stable value keys')
  assert.equal(saved.setup.changedBy, 'Tom Owner')
  assert.match(gh.writes.at(-1).message, /^Risks: fields changed by Tom Owner/)
  assert.doesNotMatch(gh.files()['risks/risks.json'], /@|test-token/, 'no e-mail address and no token')
  await panel.locator('.settings-summary', { hasText: 'Severity' }).waitFor()

  // RCF-04: two risks recorded with the fields, in the order set up.
  await page.locator('.sidebar nav button', { hasText: /^\W*Home$/ }).first().click()
  for (const [title, severity, supplier] of [['Supplier delivers the lab rig late', 'High', 'Acme Labs'], ['Calibration slot missed', 'Low', 'Brightline Metrology']]) {
    const dialog = await openRecord(page, 'Record Risk', 'Record risk', 'The risk has no title.')
    assert.deepEqual((await dialog.locator('.risk-block > label').allInnerTexts()).map((label) => label.split('\n')[0].trim()).slice(0, 2), ['Risk', 'Severity (optional)'])
    // RSK-08: the title is offered from the risks recorded once there is one.
    await dialog.getByRole('textbox', { name: 'Risk 1: title' }).or(dialog.getByRole('combobox', { name: 'Risk 1: title' })).fill(title)
    await page.keyboard.press('Tab')
    await dialog.getByRole('combobox', { name: 'Risk 1: Severity' }).selectOption({ label: severity })
    await dialog.getByRole('combobox', { name: 'Risk 1: Supplier' }).fill(supplier)
    await page.keyboard.press('Escape')
    await dialog.getByRole('textbox', { name: 'Risk 1: Review by' }).fill('2026-12-18')
    if (severity === 'High') await shot(dialog, 'rcf-2-record-popup')
    await dialog.getByRole('button', { name: 'Save to Git' }).click()
    await dialog.waitFor({ state: 'detached' })
  }
  await until(() => fileOf(gh).risks.length === 2, 'two risks in Git')
  const severity = fieldOf(gh, 'Severity'), supplier = fieldOf(gh, 'Supplier'), due = fieldOf(gh, 'Review by')
  const high = severity.values.find((value) => value.label === 'High').key
  const late = fileOf(gh).risks.find((risk) => risk.title === 'Supplier delivers the lab rig late')
  assert.deepEqual(late.values, { [severity.key]: high, [supplier.key]: 'Acme Labs', [due.key]: '2026-12-18' })

  // RCF-11, RCF-12: the page — the fields as columns in their order, a filter per dropdown, Reset filters.
  const table = await openRecordsPage(page, 'Risks')
  await table.locator('.record-count', { hasText: /^2 of 2 risks/ }).waitFor()
  const heads = (await table.locator('thead th').allInnerTexts()).map((cell) => cell.replace(/\s+/g, ' ').trim().toLowerCase()).filter(Boolean)
  assert.deepEqual(heads.slice(0, 2), ['risk', 'severity'])
  assert.ok(heads.indexOf('supplier') > heads.indexOf('status') && heads.indexOf('review by') === heads.indexOf('supplier') + 1, heads.join(', '))
  await table.getByRole('button', { name: 'Severity: All' }).click()
  await table.getByRole('listbox', { name: 'Severity' }).getByRole('checkbox', { name: 'High' }).check()
  await page.keyboard.press('Escape')
  await table.locator('.record-count', { hasText: /^1 of 2 risks/ }).waitFor()
  assert.equal(await table.locator('tbody tr', { hasText: 'Calibration slot missed' }).count(), 0)
  await shot(page, 'rcf-3-page-filter')
  await table.getByRole('button', { name: 'Reset filters' }).click()
  await table.locator('.record-count', { hasText: /^2 of 2 risks/ }).waitFor()

  // RCF-05: the core value Closed renamed to Done — kept as the end status (its key), no question.
  ;({ panel, editor } = await openFields(page))
  await editor.getByRole('button', { name: 'Edit Status…', exact: true }).click()
  let field = page.getByRole('dialog', { name: 'Edit Status', exact: true })
  assert.equal(await field.getByRole('button', { name: 'Remove Closed' }).isDisabled(), true, 'a core value cannot be removed')
  await field.getByRole('textbox', { name: 'Value 2 of Status' }).fill('Done')
  await field.getByRole('button', { name: 'Change field' }).click()
  await field.waitFor({ state: 'detached' })
  await save(editor)
  await until(() => fieldOf(gh, 'Status').values.some((value) => value.key === 'closed' && value.label === 'Done'), 'Closed renamed in Git')
  assert.equal(await page.getByRole('dialog', { name: 'Delete values of risks?' }).count(), 0, 'nothing deleted: no question')

  // RCF-07: the used value High removed — the question names what is deleted; one commit with the deletion.
  ;({ panel, editor } = await openFields(page))
  await editor.getByRole('button', { name: 'Edit Severity…', exact: true }).click()
  field = page.getByRole('dialog', { name: 'Edit Severity', exact: true })
  await field.getByRole('button', { name: 'Remove High' }).click()
  await field.getByRole('button', { name: 'Change field' }).click()
  await field.waitFor({ state: 'detached' })
  const writes = gh.writes.length
  await editor.getByRole('button', { name: 'Save to Git' }).click()
  const asking = page.getByRole('dialog', { name: 'Delete values of risks?' })
  assert.match(await text(asking), /The value “High” of “Severity” — it is deleted from 1 risk\./)
  assert.match(await text(asking), /Git history of risks\/risks\.json keeps them/)
  assert.equal(gh.writes.length, writes, 'nothing saved before the answer')
  await shot(asking, 'rcf-4-delete-confirmation')
  await asking.getByRole('button', { name: 'Delete the values and save to Git' }).click()
  await editor.waitFor({ state: 'detached' })
  await until(() => fieldOf(gh, 'Severity').values.length === 1, 'High removed in Git')
  assert.equal(gh.writes.length, writes + 1, 'one commit')
  assert.match(gh.writes.at(-1).message, /^Risks: fields changed, removed value “High” of “Severity” \(1\) by Tom Owner/)
  const after = fileOf(gh).risks.find((risk) => risk.title === 'Supplier delivers the lab rig late')
  assert.deepEqual(after.values, { [supplier.key]: 'Acme Labs', [due.key]: '2026-12-18' })

  // RCF-13: the PI Review Meeting — the Risks slide shows the fields in their order after the title.
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/205"]').waitFor()
  const button = page.getByRole('button', { name: 'Conduct PI Meeting', exact: true })
  const [download] = await Promise.all([page.waitForEvent('download'), button.click()])
  const html = readFileSync(await download.path(), 'utf8')
  const { file, close } = await openFile(html)
  const total = await file.locator('.slide').count()
  await file.keyboard.press('End')
  await file.locator('#counter', { hasText: `${total} / ${total}` }).waitFor()
  const slide = file.locator('.slide.current')
  assert.equal(await text(slide.locator('h2')), 'Risks')
  const columns = (await slide.locator('thead th').allInnerTexts()).map((cell) => cell.trim())
  assert.deepEqual(columns, ['Risk', 'Severity', 'Description', 'Features', 'Supplier', 'Review by', 'Recorded by', 'Recorded'])
  assert.match(await text(slide), /Calibration slot missed\s+Low\b.*Brightline Metrology/)
  assert.match(await text(slide), /Supplier delivers the lab rig late .*Acme Labs/)
  assert.match(await text(slide), /Acme Labs\s+18 Dec 2026/, 'the date as on the page')
  await shot(file, 'rcf-5-risks-slide')
  await close()
  assert.deepEqual(errors, [])
  await context.close()
})
