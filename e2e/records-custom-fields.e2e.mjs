import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { navigate, startApp, text, clickMeeting } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { openFor, openRecord, openRecordsPage, policy, tom, until } from './recordFixture.mjs'

// Records custom fields (RCF-01…RCF-17, UC-51), the UAT case TC-RCF-12: against a mocked GitHub (access.json; no
// risks/risks.json yet) and a fake dev.azure.com. Tom Owner (Tool Owner: risks.manage) opens Fields of risks in Admin,
// adds a Fixed dropdown (Severity: Low, High), an Adaptive dropdown (Supplier) and a Date (Review by), moves Severity up
// after the title, makes the title (Risk category) an Adaptive dropdown with two starting values and saves:
// risks/risks.json becomes schema 2 with its setup. He records two risks with those fields — one picks a starting value
// as its title, one types a new title, which is offered afterwards; the page Risks shows them as columns and filters by
// Severity. He renames the core value Closed to Done, then removes the used value High and the used title value: the
// confirmation names the risk that loses High (not the title, which stays), and one commit deletes it. The PI Review
// Meeting's Risks slide shows the custom fields in their order. Synthetic data only; every step waits for what it
// needs, never for a time. RCF_SHOTS=<folder> saves screenshots (scale 2).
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
  assert.deepEqual(await rowNames(editor), ['Risk category', 'Description', 'Features', 'Status'])
  await addField(page, editor, 'Severity', 'Fixed dropdown', ['Low', 'High'])
  await addField(page, editor, 'Supplier', 'Adaptive dropdown', ['Acme Labs'])
  await addField(page, editor, 'Review by', 'Date')
  for (let at = 4; at > 1; at -= 1) {
    await editor.getByRole('button', { name: 'Move Severity up' }).click()
    await until(async () => (await rowNames(editor)).indexOf('Severity') === at - 1, `Severity at row ${at}`)
  }
  assert.deepEqual(await rowNames(editor), ['Risk category', 'Severity', 'Description', 'Features', 'Status', 'Supplier', 'Review by'])
  // RCF-15: the core title becomes an Adaptive dropdown with two starting values (RCF-17: named Risk category by default).
  await editor.getByRole('button', { name: 'Edit Risk category…', exact: true }).click()
  let field = page.getByRole('dialog', { name: 'Edit Risk category', exact: true })
  assert.deepEqual(await field.getByRole('combobox', { name: 'Type' }).locator('option').allInnerTexts(), ['Text (one line)', 'Adaptive dropdown'])
  assert.equal(await field.getByRole('group', { name: /^Values/ }).count(), 0, 'Text: no list')
  await field.getByRole('combobox', { name: 'Type' }).selectOption({ label: 'Adaptive dropdown' })
  for (const [at, value] of ['Supplier delay', 'Calibration gap'].entries()) {
    await field.getByRole('button', { name: '＋ Add value' }).click()
    await field.getByRole('textbox', { name: `Value ${at + 1} of Risk category` }).fill(value)
  }
  assert.match(await text(field), /never changes the title of a risk/)
  await shot(field, 'risk-title-values')
  await field.getByRole('button', { name: 'Change field' }).click()
  await field.waitFor({ state: 'detached' })
  const titleRow = editor.locator('table.record-fields tbody tr').first()
  assert.deepEqual((await titleRow.locator('td').allInnerTexts()).slice(0, 4).map((cell) => cell.trim()), ['Risk category', 'Adaptive dropdown', 'Required', 'Supplier delay, Calibration gap'])
  await shot(editor, 'rcf-1-field-editor')
  await save(editor)
  await until(() => labelsOf(gh).length === 7, 'the fields in risks/risks.json')
  const saved = fileOf(gh)
  assert.equal(saved.schema, 2)
  assert.deepEqual(saved.risks, [])
  assert.deepEqual(labelsOf(gh), ['Risk category', 'Severity', 'Description', 'Features', 'Status', 'Supplier', 'Review by'])
  assert.deepEqual(saved.setup.fields.map((field) => field.type), ['adaptive', 'fixed', 'longtext', 'features', 'fixed', 'adaptive', 'date'])
  assert.deepEqual(fieldOf(gh, 'Risk category').values.map((value) => value.label), ['Supplier delay', 'Calibration gap'])
  assert.match(fieldOf(gh, 'Severity').key, /^f-[a-z0-9]{12}$/)
  assert.deepEqual(fieldOf(gh, 'Severity').values.map((value) => value.label), ['Low', 'High'])
  assert.ok(fieldOf(gh, 'Severity').values.every((value) => /^v-[a-z0-9]{12}$/.test(value.key)), 'stable value keys')
  assert.equal(saved.setup.changedBy, 'Tom Owner')
  assert.match(gh.writes.filter((write) => !write.paths.some((path) => path.endsWith('-history.json'))).at(-1).message, /^Risks: fields changed by Tom Owner/)
  assert.doesNotMatch(gh.files()['risks/risks.json'], /@|test-token/, 'no e-mail address and no token')
  await panel.locator('.settings-summary', { hasText: 'Severity' }).waitFor()

  // RCF-04: two risks recorded with the fields, in the order set up. RCF-15: the first picks a starting value of the
  // title, the second types a new one.
  await page.locator('.sidebar nav button', { hasText: /^\W*Home$/ }).first().click()
  const titleOptions = async (dialog) => {
    await dialog.getByRole('combobox', { name: 'Risk 1: title' }).click()
    const list = dialog.getByRole('listbox', { name: 'Risk category values' })
    await list.waitFor()
    return { list, lines: (await list.getByRole('option').allInnerTexts()).map((line) => line.replace(/\s+/g, ' ').trim()) }
  }
  for (const [title, severity, supplier] of [['Supplier delay', 'High', 'Acme Labs'], ['Calibration slot missed', 'Low', 'Brightline Metrology']]) {
    const dialog = await openRecord(page, 'Record Risk', 'Record risk', 'The risk has no title.')
    // The custom fields are drawn once the setup is read: wait for them, never one read right after the pop-up opens.
    const firstLabels = async () => (await dialog.locator('.risk-block > label').allInnerTexts()).map((label) => label.split('\n')[0].trim()).slice(0, 2)
    await until(async () => (await firstLabels()).join('|') === 'Risk category|Severity', 'the risk fields in the order set up')
    const { list, lines } = await titleOptions(dialog)
    if (severity === 'High') {
      assert.deepEqual(lines, ['Supplier delay', 'Calibration gap', 'Other — type your own'])
      await shot(page, 'record-risk-suggestions')
      await list.getByRole('option', { name: 'Supplier delay', exact: true }).click()
      await list.waitFor({ state: 'detached' })
      assert.equal(await dialog.getByRole('combobox', { name: 'Risk 1: title' }).inputValue(), 'Supplier delay')
    } else {
      assert.deepEqual(lines, ['Supplier delay 1 risk', 'Calibration gap', 'Other — type your own'])
      await dialog.getByRole('combobox', { name: 'Risk 1: title' }).fill(title)
      await page.keyboard.press('Tab')
    }
    await dialog.getByRole('combobox', { name: 'Risk 1: Severity' }).selectOption({ label: severity })
    await dialog.getByRole('combobox', { name: 'Risk 1: Supplier' }).fill(supplier)
    await page.keyboard.press('Escape')
    await dialog.getByRole('textbox', { name: 'Risk 1: Review by' }).fill('2026-12-18')
    if (severity === 'High') await shot(dialog, 'rcf-2-record-popup')
    await dialog.getByRole('button', { name: 'Save to Git' }).click()
    await dialog.waitFor({ state: 'detached' })
  }
  await until(() => fileOf(gh).risks.length === 2, 'two risks in Git')
  assert.deepEqual(fileOf(gh).risks.map((risk) => risk.title).sort(), ['Calibration slot missed', 'Supplier delay'])
  // RCF-15: the title typed is offered to everyone afterwards, with the starting values.
  {
    const dialog = await openRecord(page, 'Record Risk', 'Record risk', 'The risk has no title.')
    await until(async () => (await titleOptions(dialog)).lines.includes('Calibration slot missed 1 risk'), 'the typed title offered')
    await page.keyboard.press('Escape')
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await dialog.waitFor({ state: 'detached' })
  }
  const severity = fieldOf(gh, 'Severity'), supplier = fieldOf(gh, 'Supplier'), due = fieldOf(gh, 'Review by')
  const high = severity.values.find((value) => value.label === 'High').key
  const late = fileOf(gh).risks.find((risk) => risk.title === 'Supplier delay')
  assert.deepEqual(late.values, { [severity.key]: high, [supplier.key]: 'Acme Labs', [due.key]: '2026-12-18' })

  // RCF-11, RCF-12: the page — the fields as columns in their order, a filter per dropdown, Reset filters.
  const table = await openRecordsPage(page, 'Risks')
  await table.locator('.record-count', { hasText: /^2 of 2 risks/ }).waitFor()
  const heads = (await table.locator('thead th').allInnerTexts()).map((cell) => cell.replace(/\s+/g, ' ').trim().toLowerCase()).filter(Boolean)
  assert.deepEqual(heads.slice(0, 2), ['risk category', 'severity'])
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
  field = page.getByRole('dialog', { name: 'Edit Status', exact: true })
  assert.equal(await field.getByRole('button', { name: 'Remove Closed' }).isDisabled(), true, 'a core value cannot be removed')
  await field.getByRole('textbox', { name: 'Value 2 of Status' }).fill('Done')
  await field.getByRole('button', { name: 'Change field' }).click()
  await field.waitFor({ state: 'detached' })
  await save(editor)
  await until(() => fieldOf(gh, 'Status').values.some((value) => value.key === 'closed' && value.label === 'Done'), 'Closed renamed in Git')
  assert.equal(await page.getByRole('dialog', { name: 'Delete values of risks?' }).count(), 0, 'nothing deleted: no question')

  // RCF-07: the used value High removed — the question names what is deleted; one commit with the deletion. RCF-16: the
  // used title value Supplier delay removed with it — not in the question, and the risk keeps its title.
  ;({ panel, editor } = await openFields(page))
  await editor.getByRole('button', { name: 'Edit Risk category…', exact: true }).click()
  field = page.getByRole('dialog', { name: 'Edit Risk category', exact: true })
  await field.getByRole('button', { name: 'Remove Supplier delay' }).click()
  await field.getByRole('button', { name: 'Change field' }).click()
  await field.waitFor({ state: 'detached' })
  await editor.getByRole('button', { name: 'Edit Severity…', exact: true }).click()
  field = page.getByRole('dialog', { name: 'Edit Severity', exact: true })
  await field.getByRole('button', { name: 'Remove High' }).click()
  await field.getByRole('button', { name: 'Change field' }).click()
  await field.waitFor({ state: 'detached' })
  const dataWrites = () => gh.writes.filter((write) => !write.paths.some((path) => path.endsWith('-history.json'))).length
  const writes = dataWrites()
  await editor.getByRole('button', { name: 'Save to Git' }).click()
  const asking = page.getByRole('dialog', { name: 'Delete values of risks?' })
  assert.match(await text(asking), /The value “High” of “Severity” — it is deleted from 1 risk\./)
  assert.match(await text(asking), /Git history of risks\/risks\.json keeps them/)
  assert.doesNotMatch(await text(asking), /Supplier delay/)
  assert.equal(dataWrites(), writes, 'nothing saved before the answer')
  await shot(asking, 'rcf-4-delete-confirmation')
  await asking.getByRole('button', { name: 'Delete the values and save to Git' }).click()
  await editor.waitFor({ state: 'detached' })
  await until(() => fieldOf(gh, 'Severity').values.length === 1, 'High removed in Git')
  assert.equal(dataWrites(), writes + 1, 'one commit of the risks (their History is its own file, REC-34)')
  assert.deepEqual(fieldOf(gh, 'Risk category').values.map((value) => value.label), ['Calibration gap'])
  assert.match(gh.writes.filter((write) => !write.paths.some((path) => path.endsWith('-history.json'))).at(-1).message, /^Risks: fields changed, removed value “High” of “Severity” \(1\) by Tom Owner/)
  const after = fileOf(gh).risks.find((risk) => risk.title === 'Supplier delay')
  assert.deepEqual(after.values, { [supplier.key]: 'Acme Labs', [due.key]: '2026-12-18' })

  // RCF-13: the PI Review Meeting — the Risks slide shows the fields in their order after the title.
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/205"]').waitFor()
  const button = page.getByRole('button', { name: 'Conduct PI Meeting', exact: true })
  const [download] = await Promise.all([page.waitForEvent('download'), clickMeeting(button)])
  const html = readFileSync(await download.path(), 'utf8')
  const { file, close } = await openFile(html)
  const total = await file.locator('.slide').count()
  await file.keyboard.press('End')
  await file.locator('#counter', { hasText: `${total} / ${total}` }).waitFor()
  // PIR-255: the team's action slides follow the Risks slide (its two questions, Focus areas, the Action list): step back to it.
  const slide = file.locator('.slide.current')
  for (let at = total; at > 1 && (await text(slide.locator('h2'))) !== 'Risks'; at -= 1) { await file.keyboard.press('ArrowLeft'); await file.locator('#counter', { hasText: `${at - 1} / ${total}` }).waitFor() }
  assert.equal(await text(slide.locator('h2')), 'Risks')
  const columns = (await slide.locator('thead th').allInnerTexts()).map((cell) => cell.trim())
  assert.deepEqual(columns, ['Risk category', 'Severity', 'Description', 'Features', 'Supplier', 'Review by', 'Recorded by', 'Recorded'])
  assert.match(await text(slide), /Calibration slot missed\s+Low\b.*Brightline Metrology/)
  assert.match(await text(slide), /Supplier delay .*Acme Labs/)
  assert.match(await text(slide), /Acme Labs\s+18 Dec 2026/, 'the date as on the page')
  await shot(file, 'rcf-5-risks-slide')
  await close()
  assert.deepEqual(errors, [])
  await context.close()
})

// RCF-18…RCF-22, the UAT case TC-RCF-16: the Record form shows each field with only its character count; Tom Owner pastes
// the risk categories with their examples (the product owner's table, e2e/fixtures/risk-categories.md) into the title's
// values and gives a Fixed dropdown value examples; the open list and the field once a value is picked show them, in
// the Record pop-up and in Change…; the file holds them and a later save keeps them. RCF_SHOTS=<folder> saves
// record-plain, paste, editor, record-list and record-picked (scale 2). Every step waits for what it needs.
test('TC-RCF-16: a manager pastes the risk categories with their examples; the Record pop-up and Change… show the examples in the list and under the field, with only a count under each text', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy() } })
  const { page, context, errors } = await openFor(app, gh, tom.uniqueName, { scale: shots ? 2 : undefined })
  const table = readFileSync(new URL('./fixtures/risk-categories.md', import.meta.url), 'utf8')
  const resource = 'Insufficient resources, workload imbalance, dependency on key specialists'

  // RCF-21: the plain form — a count under each text, no help lines; one ⓘ for the pop-up.
  {
    const dialog = await openRecord(page, 'Record Risk', 'Record risk', 'The risk has no title.')
    const counts = async () => (await dialog.locator('.field-count').allInnerTexts()).map((line) => line.trim())
    assert.deepEqual(await counts(), ['0 / 120', '0 / 2,000'])
    assert.doesNotMatch(await text(dialog), /Never a PAT|A paragraph, up to|One line, up to|applies to every PI|yours come first/)
    assert.equal(await dialog.getByRole('button', { name: 'ⓘ About these fields' }).count(), 1)
    await dialog.getByRole('textbox', { name: 'Risk 1: description' }).fill('Two calibration rigs share one slot')
    await until(async () => (await counts())[1] === '35 / 2,000', 'the count of the description')
    await shot(dialog, 'record-plain')
    await dialog.getByRole('textbox', { name: 'Risk 1: description' }).fill('')
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await dialog.waitFor({ state: 'detached' })
  }

  // RCF-22: Paste values… with the table; RCF-18: examples typed for a Fixed value.
  let { editor } = await openFields(page)
  await editor.getByRole('button', { name: 'Edit Risk category…', exact: true }).click()
  let field = page.getByRole('dialog', { name: 'Edit Risk category', exact: true })
  await field.getByRole('combobox', { name: 'Type' }).selectOption({ label: 'Adaptive dropdown' })
  await field.getByRole('button', { name: 'Paste values…' }).click()
  const paste = page.getByRole('dialog', { name: 'Paste values of Risk category', exact: true })
  await paste.getByRole('textbox', { name: 'Values and examples' }).fill(table)
  await paste.getByRole('status').filter({ hasText: '12 values: 12 new, 0 examples updated' }).waitFor()
  await shot(paste, 'paste')
  await paste.getByRole('button', { name: 'Add values' }).click()
  await paste.waitFor({ state: 'detached' })
  assert.equal(await field.getByRole('textbox', { name: 'Value 12 of Risk category' }).inputValue(), 'Business Continuity')
  assert.equal(await field.getByRole('textbox', { name: 'Examples for Resource & Capacity' }).inputValue(), resource)
  // Pasted again with a changed line: the same name gets the new examples, nothing is added or removed.
  await field.getByRole('button', { name: 'Paste values…' }).click()
  await paste.getByRole('textbox', { name: 'Values and examples' }).fill('qms compliance — Process noncompliance, outdated procedures')
  await paste.getByRole('status').filter({ hasText: '1 value: 0 new, 1 examples updated' }).waitFor()
  await paste.getByRole('button', { name: 'Add values' }).click()
  await paste.waitFor({ state: 'detached' })
  assert.equal(await field.getByRole('textbox', { name: 'Examples for QMS Compliance' }).inputValue(), 'Process noncompliance, outdated procedures')
  assert.equal(await field.getByRole('textbox', { name: 'Value 13 of Risk category' }).count(), 0)
  await field.getByRole('textbox', { name: 'Name' }).scrollIntoViewIfNeeded()
  await shot(field, 'editor')
  await field.getByRole('button', { name: 'Change field' }).click()
  await field.waitFor({ state: 'detached' })
  await addField(page, editor, 'Severity', 'Fixed dropdown', ['Low', 'High'])
  await editor.getByRole('button', { name: 'Edit Severity…', exact: true }).click()
  field = page.getByRole('dialog', { name: 'Edit Severity', exact: true })
  await field.getByRole('textbox', { name: 'Examples for Low' }).fill('Cosmetic, no customer impact')
  await field.getByRole('button', { name: 'Change field' }).click()
  await field.waitFor({ state: 'detached' })
  await save(editor)
  await until(() => fileOf(gh)?.setup?.fields.some((entry) => entry.label === 'Severity'), 'the fields in Git')
  const values = fieldOf(gh, 'Risk category').values
  assert.equal(values.length, 12)
  assert.deepEqual(values[0], { key: values[0].key, label: 'Resource & Capacity', examples: resource })
  assert.deepEqual(Object.keys(fieldOf(gh, 'Severity').values[1]), ['key', 'label'], 'a value without examples is written as before')

  // RCF-19: Record risk — the examples under each value of the open list, then under the field once picked.
  await page.locator('.sidebar nav button', { hasText: /^\W*Home$/ }).first().click()
  {
    const dialog = await openRecord(page, 'Record Risk', 'Record risk', 'The risk has no title.')
    await dialog.getByRole('combobox', { name: 'Risk 1: title' }).click()
    const list = dialog.getByRole('listbox', { name: 'Risk category values' })
    const option = list.getByRole('option').filter({ hasText: 'Resource & Capacity' })
    assert.equal(await text(option.locator('.search-select-detail')), resource)
    assert.equal(await list.locator('.search-select-detail').count(), 12)
    await shot(page, 'record-list')
    await option.click()
    await list.waitFor({ state: 'detached' })
    const examples = dialog.locator('.field-examples', { hasText: `Examples: ${resource}` })
    await examples.waitFor()
    assert.match(await dialog.getByRole('combobox', { name: 'Risk 1: title' }).getAttribute('aria-describedby'), new RegExp(await examples.getAttribute('id')))
    // A Fixed dropdown with examples is the searchable select.
    await dialog.getByRole('combobox', { name: 'Risk 1: Severity' }).click()
    const levels = dialog.getByRole('listbox', { name: 'Severity values' })
    await levels.getByRole('option').filter({ hasText: 'Cosmetic, no customer impact' }).click()
    await dialog.locator('.field-examples', { hasText: 'Examples: Cosmetic, no customer impact' }).waitFor()
    await shot(dialog, 'record-picked')
    await dialog.getByRole('button', { name: 'Save to Git' }).click()
    await dialog.waitFor({ state: 'detached' })
  }
  await until(() => fileOf(gh).risks.length === 1, 'the risk in Git')
  assert.equal(fileOf(gh).risks[0].title, 'Resource & Capacity')

  // Change… shows them too; the page's columns do not.
  const page2 = await openRecordsPage(page, 'Risks')
  assert.doesNotMatch(await text(page2.locator('tbody')), /workload imbalance/)
  await page2.getByRole('button', { name: 'Change Resource & Capacity…' }).click()
  const change = page.getByRole('dialog', { name: 'Change risk', exact: true })
  await change.locator('.field-examples', { hasText: `Examples: ${resource}` }).waitFor()
  await change.locator('.field-examples', { hasText: 'Examples: Cosmetic, no customer impact' }).waitFor()
  await change.getByRole('button', { name: 'Cancel' }).click()
  await change.waitFor({ state: 'detached' })

  // RCF-20: a later save of the fields (High renamed) keeps every example; the editor shows them as read from the file.
  ;({ editor } = await openFields(page))
  await editor.getByRole('button', { name: 'Edit Severity…', exact: true }).click()
  field = page.getByRole('dialog', { name: 'Edit Severity', exact: true })
  await field.getByRole('textbox', { name: 'Value 2 of Severity' }).fill('Major')
  await field.getByRole('button', { name: 'Change field' }).click()
  await field.waitFor({ state: 'detached' })
  await save(editor)
  await until(() => fieldOf(gh, 'Severity').values[1].label === 'Major', 'the rename in Git')
  assert.equal(fieldOf(gh, 'Severity').values[0].examples, 'Cosmetic, no customer impact')
  assert.deepEqual(fieldOf(gh, 'Risk category').values, values)
  ;({ editor } = await openFields(page))
  await editor.getByRole('button', { name: 'Edit Risk category…', exact: true }).click()
  field = page.getByRole('dialog', { name: 'Edit Risk category', exact: true })
  assert.equal(await field.getByRole('textbox', { name: 'Examples for Business Continuity' }).inputValue(), 'Loss of critical infrastructure, tools, services or organizational knowledge')
  await field.getByRole('button', { name: 'Cancel' }).click()
  assert.deepEqual(errors, [])
  await context.close()
})
