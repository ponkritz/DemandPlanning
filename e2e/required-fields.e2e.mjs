import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { openPage, profileItem, startApp, text } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { openFor, openRecord, policy, tia, until } from './recordFixture.mjs'

// UI-41 (UI-STANDARDS §3 Required fields, approved 2026-12-12; TC-UI-37): every required field's label ends with a red
// * (hidden from screen readers; the control itself is required), a form with a required field shows "* Required" once at
// its top, nothing says "(optional)", a required control is tinted until it has a value and, left empty after the person
// used it, has a red border and its short reason. Checked on two representative forms — the Record risk pop-up (a record
// form) and Add connection (an Azure DevOps setting) — in light and dark mode. Synthetic data only; every step waits for what
// it needs, never for a time. REQUIRED_SHOTS=<folder> saves screenshots (scale 2).
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })
const shots = process.env.REQUIRED_SHOTS
const shot = async (locator, name) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await locator.screenshot({ path: `${shots}/${name}.png` }) }

// The colours of the tokens (src/index.css), as the browser reports them.
const light = { tint: 'rgb(255, 247, 224)', surface: 'rgb(255, 255, 255)', danger: 'rgb(220, 38, 38)', mark: 'rgb(185, 28, 28)' }
const dark = { tint: 'rgb(43, 36, 16)', mark: 'rgb(252, 165, 165)' }
const style = (locator, property, pseudo = null) => locator.evaluate((element, [name, part]) => getComputedStyle(element, part)[name], [property, pseudo])

// The parts every form with a required field has: the legend once, at the top, and no "(optional)".
async function checkForm(form) {
  const legend = form.locator('.required-legend')
  assert.equal(await legend.count(), 1, 'one "* Required" legend')
  assert.equal(await text(legend), '* Required')
  assert.doesNotMatch(await text(form), /\(optional/, 'no "(optional)" on any label')
}
// A required field: its label ends with the red * (generated content, hidden from screen readers), the control is
// required, its name stays the label without the *, and the * is on the line of the label's text (not a line of its own).
async function checkRequired(label, control, name, colours) {
  const mark = label.locator('.required-mark')
  assert.equal(await mark.count(), 1, 'the label has its red *')
  assert.equal(await mark.getAttribute('aria-hidden'), 'true', 'the * is not read out')
  assert.equal(await style(mark, 'content', '::before'), '"\u00a0*" / ""', 'the * as generated content without alternative text')
  assert.equal(await style(mark, 'color'), colours.mark, 'the * is in the danger text colour')
  assert.equal(await control.evaluate((element) => element.required || element.getAttribute('aria-required') === 'true'), true, 'the control is required')
  if (name) assert.match(await control.ariaSnapshot(), new RegExp(`"${name}"`), 'the accessible name without the *')
  const [markBox, textBox] = [await mark.locator('xpath=..').boundingBox(), await label.locator('.field-label').boundingBox()]
  assert.ok(markBox && textBox && Math.abs(markBox.y - textBox.y) < 2, 'the * on the line of the label text')
}

test('TC-UI-37: required fields — a red * on each required label, "* Required" once per form, no "(optional)", a tint until filled and a red border with its reason once left empty (Record risk, Add server; light and dark)', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy() } })
  const { page, context, errors } = await openFor(app, gh, tia.uniqueName, { scale: shots ? 2 : undefined })
  const dialog = await openRecord(page, 'Record Risk', 'Record risk', 'The risk has no title.')
  await checkForm(dialog)
  const title = dialog.getByLabel('Risk 1: title', { exact: true })
  const titleLabel = dialog.locator('.risk-block > label', { has: page.getByLabel('Risk 1: title', { exact: true }) })
  await checkRequired(titleLabel, title, '', light)
  // An optional field (the Description, set up optional) has no *.
  const description = dialog.locator('.risk-block > label', { has: page.getByLabel('Risk 1: description', { exact: true }) })
  assert.equal(await description.locator('.required-mark').count(), 0, 'an optional field has no *')
  // Tinted while empty, the normal surface once filled.
  assert.equal(await style(title, 'backgroundColor'), light.tint, 'an empty required field is tinted')
  await shot(dialog, 'record-risk-light')
  await title.click()
  await page.keyboard.type('Supplier delay')
  await until(async () => await style(title, 'backgroundColor') === light.surface, 'the tint to go once the field has a value')
  // Emptied by the person and left: the red border and the short reason under it.
  for (let left = 'Supplier delay'.length; left > 0; left--) await page.keyboard.press('Backspace')
  await page.keyboard.press('Tab')
  await until(async () => await style(title, 'borderTopColor') === light.danger, 'the red border of a required field left empty')
  assert.equal(await style(titleLabel, 'content', '::after'), '"Required: fill this in."', 'its short reason')
  await shot(dialog, 'record-risk-left-empty')
  // Dark mode: the dark tint and the dark danger text.
  await page.emulateMedia({ colorScheme: 'dark' })
  await until(async () => await style(title, 'backgroundColor') === dark.tint, 'the dark tint')
  assert.equal(await style(titleLabel.locator('.required-mark'), 'color'), dark.mark)
  await shot(dialog, 'record-risk-dark')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-UI-37: Add connection (My settings → Connections) — Organization / collection and PAT carry the *, Server URL does not; the legend once', async () => {
  const { page, context, errors } = await openPage(app, { width: 1440, height: 900, scale: shots ? 2 : undefined })
  await page.emulateMedia({ colorScheme: 'light' })
  await profileItem(page, 'My settings')
  await page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Connections' }).click()
  await page.getByRole('button', { name: '＋ Add connection…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add connection' })
  await dialog.waitFor()
  await checkForm(dialog)
  // PAT's label also holds its help line, so it is found by its password box.
  const fields = [['Organization / collection', dialog.getByLabel('Organization / collection', { exact: true }), dialog.locator('label', { has: page.getByLabel('Organization / collection', { exact: true }) })],
    ['PAT', dialog.locator('input[type="password"]'), dialog.locator('label', { has: page.locator('input[type="password"]') })]]
  for (const [name, control, label] of fields) {
    await checkRequired(label, control, name === 'PAT' ? '' : name, light)
    assert.equal(await style(control, 'backgroundColor'), light.tint, `${name}: tinted while empty`)
  }
  const url = dialog.locator('input[type="url"]'), urlLabel = dialog.locator('label', { has: page.locator('input[type="url"]') })
  assert.match(await text(urlLabel), /^Server URL \(on-prem only\)/)
  assert.equal(await urlLabel.locator('.required-mark').count(), 0, 'Server URL is optional: no *')
  assert.equal(await style(url, 'backgroundColor'), light.surface, 'an optional field is not tinted')
  await shot(dialog, 'add-server-light')
  assert.deepEqual(errors, [])
  await context.close()
})
