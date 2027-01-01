import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { navigate, openSampleOnGit, sampleOnGitState, startApp } from './helpers.mjs'
import { dueMonth, parseSnapshot, parseSnapshotSetup } from '../src/pulseSnapshot.ts'
import { defaultPolicy } from '../src/access.ts'
import { monthName } from '../src/format.ts'

// PSN-01…PSN-09 (TC-PSN-04, TC-PSN-05 UAT): the monthly snapshot of Pulse Check with the synthetic sample on a fake Git
// storage. E2E_SHOTS=<folder> saves the pictures. Every step waits on what it needs.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })
const shots = process.env.E2E_SHOTS
const due = dueMonth(new Date().toISOString()), file = `pulse-snapshots/${due}.json`, setupFile = 'pulse-snapshots/setup.json'
const openTab = async (page) => { await navigate(page, 'Pulse Check'); await page.getByRole('tab', { name: 'Monthly snapshots' }).click(); await page.getByRole('heading', { name: 'Monthly snapshots' }).waitFor() }
const count = (repo) => repo.writes.filter((write) => write.paths.includes(file)).length
// The fake storage lives in this process: read again until the app has written the file (30 s at most).
const written = async (repo, path) => { for (const end = Date.now() + 30_000; ;) { if (repo.read(path) != null) return repo.read(path); assert.ok(Date.now() < end, `${path} is written`); await new Promise((next) => setTimeout(next, 50)) } }
const teamPolicy = defaultPolicy(); teamPolicy.defaultRole = 'Scrum Master'

const pageNames = ['Pulse Check → Releases', 'Pulse Check → Last month (work closed and opened)', 'Team Capacity → Utilization', 'Team Capacity → Team members', 'Pulse Check → Last month (Time Writing gaps)', 'Pulse Check → Ongoing activities'].map((name) => `Data Insights → ${name}`)

test('TC-PSN-04: the app saves the month due once by itself; Pulse Check → Monthly snapshots shows it read-only by page, name and stream, and a later start writes nothing', async () => {
  const { page, context, errors, repo } = await openSampleOnGit(app, { monthlySnapshot: true, scale: shots ? 2 : undefined, width: 1440 })
  if (shots) mkdirSync(shots, { recursive: true })
  const saved = await written(repo, file), snapshot = parseSnapshot(saved, due)
  assert.deepEqual([...new Set(snapshot.tables.map((table) => table.tab))], pageNames, 'PSN-10: Group → page → tab')
  await openTab(page)
  const content = page.locator('.content')
  assert.equal(await content.getByLabel('Snapshot of', { exact: true }).locator('option:checked').innerText(), monthName(due))
  await content.getByText(/^Saved on .* Read only/).waitFor()
  await content.getByRole('heading', { name: `Releases per stream · ${monthName(due)}` }).waitFor()
  await content.getByLabel('Page', { exact: true }).selectOption('Data Insights → Team Capacity → Utilization')
  await content.getByRole('heading', { name: `Hours by name and stream · ${monthName(due)}` }).waitFor()
  if (shots) await page.screenshot({ path: `${shots}/pulse-snapshot.png` })
  assert.equal(await content.getByRole('button', { name: 'Save snapshot…' }).count(), 0, 'a saved month offers no save')
  assert.equal(await content.getByRole('tablist').count(), 1, 'UI-63: no tab row in the tab')
  assert.equal(await content.getByLabel('Period', { exact: true }).count(), 0, 'no period of the live page beside a saved month')
  // A later start reads the folder and writes nothing.
  await page.reload()
  await openTab(page)
  await content.getByText(/^Saved on .* Read only/).waitFor()
  assert.equal(count(repo), 1)
  assert.equal(repo.read(file), saved)
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-PSN-05: who has the right adds and removes pages for the next snapshots; the saved month keeps its pages; a Scrum Master sees the snapshot and cannot change it', async () => {
  const { page, context, errors, repo } = await openSampleOnGit(app, { monthlySnapshot: true, scale: shots ? 2 : undefined, width: 1440 })
  const saved = await written(repo, file)
  await openTab(page)
  await page.getByRole('button', { name: 'Edit pages…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Pages in the snapshot' })
  await dialog.getByLabel('Data Insights → Risks', { exact: true }).check()
  await dialog.getByLabel('Data Insights → Pulse Check → Last month (Time Writing gaps)', { exact: true }).uncheck()
  if (shots) await page.screenshot({ path: `${shots}/pulse-snapshot-pages.png` })
  await dialog.getByRole('button', { name: 'Save to Git' }).click()
  await dialog.waitFor({ state: 'detached' })
  assert.deepEqual(parseSnapshotSetup(repo.read(setupFile)).map((entry) => entry.key), ['releases', 'work', 'utilization', 'members', 'ongoing', 'risks'])
  assert.equal(repo.read(file), saved, 'the saved month does not change')
  // No page chosen: not saved, with the reason.
  await page.getByRole('button', { name: 'Edit pages…' }).click()
  for (const box of await dialog.getByRole('checkbox', { checked: true }).all().then((list) => list.reverse())) await box.uncheck()
  await dialog.getByText('Choose at least one page.').waitFor()
  assert.equal(await dialog.getByRole('button', { name: 'Save to Git' }).isDisabled(), true)
  assert.deepEqual(errors, [])
  await context.close()

  // PSN-10: a month saved with the first, short names ("Team members") is shown with the full ones.
  const old = JSON.parse(saved)
  const short = Object.fromEntries(pageNames.map((name, at) => [name, ['Releases', 'Work', 'Utilization', 'Team members', 'Gaps', 'Ongoing'][at]]))
  for (const table of old.tables) table.tab = short[table.tab]
  const member = await openSampleOnGit(app, { monthlySnapshot: true, policy: teamPolicy, email: 'scrum@example.com', files: { [file]: JSON.stringify(old) } })
  await openTab(member.page)
  await member.page.locator('.content').getByText(/^Saved on .* Read only/).waitFor()
  assert.deepEqual(await member.page.locator('.content').getByLabel('Page', { exact: true }).locator('option').allInnerTexts(), pageNames)
  assert.equal(await member.page.getByRole('button', { name: 'Edit pages…' }).isDisabled(), true)
  assert.equal(count(member.repo), 0)
  assert.deepEqual(member.errors, [])
  await member.context.close()
})

test('TC-PSN-06: with older hours the app saves nothing by itself; the tab names what it waits for, and Save snapshot… saves it after a confirmation', async () => {
  // The same sample, read on the last day of the month due: too early for its hours.
  const state = sampleOnGitState(), early = `${due}-28T08:00:00Z`
  state.azureBacklogScope = { ...state.azureBacklogScope, fetchedAt: early }
  const { page, context, errors, repo } = await openSampleOnGit(app, { monthlySnapshot: true, state })
  await openTab(page)
  const content = page.locator('.content')
  await content.getByText(`${monthName(due)} is not saved yet.`).waitFor()
  await content.getByText(/It waits for newer data: .*Time Writing \(read on /).waitFor()
  assert.equal(count(repo), 0)
  await content.getByRole('button', { name: 'Save snapshot…' }).click()
  const dialog = page.getByRole('dialog', { name: `Save the snapshot of ${monthName(due)}` })
  await dialog.getByText(/Older or missing data goes in as it is: .*Time Writing/).waitFor()
  await dialog.getByRole('button', { name: 'Save snapshot', exact: true }).click()
  const snapshot = parseSnapshot(await written(repo, file), due)
  assert.ok(snapshot.notes.some((note) => note.startsWith('Time Writing: ')))
  await content.getByText('Saved with older or missing data:').waitFor()
  assert.equal(count(repo), 1)
  assert.deepEqual(errors, [])
  await context.close()
})
