import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { startApp, text } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { azureWrites, openFor, openRecord, openRecordsPage, policy, reload, seeAll, tia, tom, until } from './recordFixture.mjs'

// AI Initiatives (AII-01…AII-07, UC-47): against a mocked GitHub (access.json; ai-initiatives/ai-initiatives.json does
// not exist yet) and a fake dev.azure.com. Tia Member records an AI initiative with a tool she types herself, at Trial,
// with its benefit — saved to ai-initiatives/ai-initiatives.json with her display name and no e-mail address, nothing
// into the risks or the improvements file —; the tool is then suggested before the starters, and the page AI
// Initiatives (REC-01) shows it. She moves it to In use with Change…. Tom Owner (Tool Owner: initiatives.manage, REC-05)
// sees it there with Change… and Remove… and removes it. Synthetic data only; every step waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })
const path = 'ai-initiatives/ai-initiatives.json'
const listOf = (gh) => { const file = gh.files()[path]; return file ? JSON.parse(file).initiatives : null }
const open = (page) => openRecord(page, 'Record AI Initiative', 'Record AI initiative', 'The AI initiative has no title.')
const lines = async (list) => (await list.getByRole('option').allInnerTexts()).map((line) => line.replace(/\s+/g, ' ').trim())

test('TC-AII-01: Record AI Initiative on Home — an initiative with a tool typed in, a status and a benefit is saved to ai-initiatives/ai-initiatives.json, the tool is then suggested before the starters, the page AI Initiatives shows it; the recorder moves it on with Change…, a holder of initiatives.manage removes it', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy() } })
  const { page, context, errors, calls } = await openFor(app, gh, tia.uniqueName)
  let dialog = await open(page)
  // AII-01: the pop-up of this kind.
  assert.equal(await text(dialog.locator('.eyebrow')), 'AI INITIATIVES · RECORD')
  // REC-03: no tabs; the link to the page.
  assert.equal(await dialog.getByRole('tablist').count(), 0)
  await dialog.getByRole('button', { name: 'See all AI initiatives →' }).waitFor()
  // AII-02: the fields in their order; the Status starts at Idea, nothing else is pre-filled.
  assert.deepEqual((await dialog.locator('.risk-block > label').allInnerTexts()).map((label) => label.split('\n')[0].trim()), ['Initiative', 'Tool', 'Status', 'Benefit', 'Description'])
  // UI-41: the required ones end with the red * (Initiative, Tool and Status), the optional ones have none.
  assert.deepEqual((await dialog.locator('.risk-block > label:has(.required-mark)').allInnerTexts()).map((label) => label.split('\n')[0].trim()), ['Initiative', 'Tool', 'Status'])
  const status = dialog.getByRole('combobox', { name: 'AI initiative 1: status' })
  assert.deepEqual(await status.locator('option').allInnerTexts(), ['Idea', 'Trial', 'In use', 'Stopped'])
  assert.equal(await status.inputValue(), 'idea')
  const tool = dialog.getByRole('combobox', { name: 'AI initiative 1: tool' })
  assert.equal(await tool.inputValue(), '')
  assert.equal(await dialog.getByRole('textbox', { name: 'AI initiative 1: benefit' }).inputValue(), '')
  // Save to Git says why it is disabled: first the title, then the tool.
  const save = dialog.getByRole('button', { name: 'Save to Git' })
  assert.equal(await save.isDisabled(), true)
  await dialog.getByRole('textbox', { name: 'AI initiative 1: title' }).fill('Draft test cases from requirements')
  assert.equal(await text(dialog.locator('.risk-actions .write-blocked')), 'The AI initiative has no tool.')
  assert.equal(await save.isDisabled(), true)
  // AII-03: with no initiative recorded the Tool list holds the three starters and ends with Other.
  await tool.click()
  const tools = dialog.getByRole('listbox', { name: 'AI tools' })
  assert.deepEqual(await lines(tools), ['ChatGPT', 'Claude', 'In-house tool', 'Other — type your own'])
  // Typing narrows the list; the text typed is the tool, whether or not it is a suggestion.
  await tool.fill('cl')
  assert.deepEqual(await lines(tools), ['Claude', 'Other — type your own'])
  await tool.fill('Test Case Copilot')
  assert.deepEqual(await lines(tools), ['Other — type your own'])
  await tools.getByRole('option', { name: 'Other — type your own' }).click()
  await tools.waitFor({ state: 'detached' })
  assert.equal(await tool.inputValue(), 'Test Case Copilot')
  assert.equal(await dialog.locator('.risk-actions .write-blocked').count(), 0)
  await status.selectOption('trial')
  await dialog.getByRole('textbox', { name: 'AI initiative 1: benefit' }).fill('A first draft in minutes instead of half a day')
  await dialog.getByRole('textbox', { name: 'AI initiative 1: description' }).fill('Two testers try it on the label requirements; every draft is reviewed.')
  await dialog.getByRole('button', { name: 'AI initiative 1: Features: None' }).click()
  await dialog.getByRole('listbox', { name: 'AI initiative 1: Features' }).getByLabel('#207 Sample tracking labels').check()
  await page.keyboard.press('Escape')
  await dialog.getByRole('button', { name: 'AI initiative 1: Features: #207 Sample tracking labels' }).waitFor()
  // ＋ Add another AI initiative: the second block is named in the reason.
  await dialog.getByRole('button', { name: '＋ Add another AI initiative' }).click()
  assert.equal(await text(dialog.locator('.risk-actions .write-blocked')), 'AI initiative 2 has no title.')
  await dialog.getByRole('textbox', { name: 'AI initiative 2: title' }).fill('Summaries of review minutes')
  assert.equal(await text(dialog.locator('.risk-actions .write-blocked')), 'AI initiative 2 has no tool.')
  await dialog.getByRole('button', { name: 'Remove AI initiative 2' }).click()
  await save.click()
  // AII-05: the pop-up closes once the write succeeded; AII-04: the file holds the initiative with the display name.
  await dialog.waitFor({ state: 'detached' })
  const saved = listOf(gh)
  assert.equal(saved.length, 1)
  assert.deepEqual(Object.keys(saved[0]), ['id', 'title', 'description', 'features', 'tool', 'status', 'benefit', 'by', 'at'])
  const { id, at, ...rest } = saved[0]
  assert.match(id, /^a-[a-z0-9]{12}$/)
  assert.match(at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/)
  assert.deepEqual(rest, { title: 'Draft test cases from requirements', description: 'Two testers try it on the label requirements; every draft is reviewed.', features: [{ id: 207, title: 'Sample tracking labels' }], tool: 'Test Case Copilot', status: 'trial', benefit: 'A first draft in minutes instead of half a day', by: 'Tia Member' })
  const file = JSON.parse(gh.files()[path])
  assert.deepEqual([file.schema, file.kind, Object.keys(file)], [1, 'ai-initiatives', ['schema', 'kind', 'initiatives']])
  assert.doesNotMatch(gh.files()[path], /@|test-token/, 'no e-mail address and no token in the file')
  assert.deepEqual(gh.writes.filter((write) => !write.paths.some((path) => path.endsWith('-history.json'))).at(-1).paths, [path])
  assert.match(gh.writes.filter((write) => !write.paths.some((path) => path.endsWith('-history.json'))).at(-1).message, /^AI initiatives: 1 recorded by Tia Member \[saved /)
  assert.equal(gh.files()['risks/risks.json'], undefined, 'nothing is written into the risks file')
  assert.equal(gh.files()['improvements/improvements.json'], undefined)
  // AII-05, AII-03: nothing is written to Azure DevOps, and no request goes to any other host (no AI tool is called).
  assert.deepEqual(azureWrites(calls), [])

  // AII-03: at the next open the tool typed is suggested — first, with how many initiatives use it — before the starters.
  await reload(page)
  dialog = await open(page)
  await dialog.getByRole('combobox', { name: 'AI initiative 1: tool' }).click()
  assert.deepEqual(await lines(dialog.getByRole('listbox', { name: 'AI tools' })), ['Test Case Copilot 1 initiative', 'ChatGPT', 'Claude', 'In-house tool', 'Other — type your own'])
  await page.mouse.move(0, 0) // off the list, so only the keyboard marks a line
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  assert.equal(await dialog.getByRole('combobox', { name: 'AI initiative 1: tool' }).inputValue(), 'Test Case Copilot')
  // AII-02: the title suggests the titles recorded, with the hint in initiatives.
  await dialog.getByRole('combobox', { name: 'AI initiative 1: title' }).click()
  assert.deepEqual(await lines(dialog.getByRole('listbox', { name: 'Recorded AI initiative titles' })), ['Draft test cases from requirements 1 initiative', 'Other — type your own'])
  await page.keyboard.press('Escape')
  // AII-06, REC-01: See all AI initiatives (asking first: the block holds a tool) opens the page — the columns, the row,
  // and for the recorder Change… and Remove… (no Close).
  const panel = await seeAll(page, dialog, 'AI initiatives', 'Discard the AI initiative you typed?')
  assert.equal(await text(panel.locator('.record-count')), '1 of 1 AI initiatives · 1 not stopped')
  const row = panel.locator('tbody tr', { hasText: 'Draft test cases from requirements' })
  await row.waitFor()
  assert.deepEqual((await panel.locator('thead th').allInnerTexts()).map((cell) => cell.replace(/\s+/g, ' ').trim().toLowerCase()).filter(Boolean), ['initiative', 'tool', 'status', 'benefit', 'description', 'features', 'recorded by', 'recorded', 'actions'])
  const cells = (await row.locator('td').allInnerTexts()).map((cell) => cell.replace(/\s+/g, ' ').trim())
  assert.deepEqual(cells.slice(0, 7), ['Draft test cases from requirements', 'Test Case Copilot', 'Trial', 'A first draft in minutes instead of half a day', 'Two testers try it on the label requirements; every draft is reviewed.', 'Sample tracking labels', 'Tia Member'])
  assert.match(cells[7], /^\d{1,2} [A-Z][a-z]{2} \d{4}$/, 'the date in the short form')
  assert.deepEqual(await row.getByRole('button').allInnerTexts(), ['Change…', 'Remove…'])
  for (const button of await row.getByRole('button').all()) { const box = await button.boundingBox(); assert.ok(box.x + box.width <= 1440, 'every action is visible at 1440 px') }
  // Change…: every field, the Status included — the initiative moves to In use, stored with who changed it and when.
  await row.getByRole('button', { name: 'Change Draft test cases from requirements…' }).click()
  const change = page.getByRole('dialog', { name: 'Change AI initiative', exact: true })
  assert.equal(await change.getByRole('combobox', { name: 'AI initiative: status' }).inputValue(), 'trial')
  assert.equal(await change.getByRole('combobox', { name: 'AI initiative: tool' }).inputValue(), 'Test Case Copilot')
  await change.getByRole('combobox', { name: 'AI initiative: status' }).selectOption('in-use')
  await change.getByRole('button', { name: 'Save to Git' }).click()
  await change.waitFor({ state: 'detached' })
  assert.equal(listOf(gh)[0].status, 'in-use')
  assert.equal(listOf(gh)[0].changedBy, 'Tia Member')
  assert.match(gh.writes.filter((write) => !write.paths.some((path) => path.endsWith('-history.json'))).at(-1).message, /^AI initiatives: 1 changed by Tia Member \[saved /)
  await row.locator('td', { hasText: /^In use$/ }).waitFor()
  assert.deepEqual(errors, [])
  await context.close()

  // Tom Owner (Tool Owner: initiatives.manage, REC-05) sees everyone's initiatives on the page: Change… and Remove… on
  // Tia's, and no Close.
  const second = await openFor(app, gh, tom.uniqueName)
  const theirs = await openRecordsPage(second.page, 'AI Initiatives')
  const other = theirs.locator('tbody tr', { hasText: 'Draft test cases from requirements' })
  assert.match(await text(other), /Tia Member/)
  assert.deepEqual(await other.getByRole('button').allInnerTexts(), ['↑', '↓', 'Change…', 'Create Feature…', 'Remove…'], 'a manager also has ↑ ↓ (REC-11) and Create Feature… (RFE-01)')
  await other.getByRole('button', { name: 'Remove Draft test cases from requirements…' }).click()
  const asking = second.page.getByRole('dialog', { name: 'Remove “Draft test cases from requirements”?' })
  assert.match(await text(asking), /removes the AI initiative “Draft test cases from requirements”, recorded by Tia Member/)
  await asking.getByRole('button', { name: 'Remove AI initiative' }).click()
  await until(() => 'removedAt' in listOf(gh)[0], 'the removal in Git')
  assert.deepEqual(Object.keys(listOf(gh)[0]), ['id', 'removedAt', 'removedBy'])
  assert.match(gh.writes.filter((write) => !write.paths.some((path) => path.endsWith('-history.json'))).at(-1).message, /^AI initiatives: 1 removed by Tom Owner \[saved /)
  await other.waitFor({ state: 'detached' })
  // A removed initiative leaves the suggestions: the Tool list is the starters again (Record AI initiative… of the page).
  await second.page.locator('.page-actions').getByRole('button', { name: 'Record AI initiative…' }).click()
  const record = second.page.getByRole('dialog', { name: 'Record AI initiative', exact: true })
  await record.locator('.risk-actions .write-blocked', { hasText: 'The AI initiative has no title.' }).waitFor()
  await record.getByRole('combobox', { name: 'AI initiative 1: tool' }).click()
  assert.deepEqual(await lines(record.getByRole('listbox', { name: 'AI tools' })), ['ChatGPT', 'Claude', 'In-house tool', 'Other — type your own'])
  assert.deepEqual(second.errors, [])
  await second.context.close()
})
