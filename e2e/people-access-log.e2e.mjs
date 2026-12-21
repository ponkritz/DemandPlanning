import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { navigate, openPage, openPerson, openSection, peopleRepo, startApp, text } from './helpers.mjs'
import { defaultPolicy, serializeAccess, withMemberRoles } from '../src/access.ts'
import { parseLog } from '../src/peopleLog.ts'

// PAL-01…PAL-12 (TC-PAL-14 UAT, with TC-PAL-04, TC-PAL-06, TC-PAL-07, TC-PAL-08, TC-PAL-10, TC-PAL-13): the People and
// access change log end to end, against a fake data repository (synthetic names and emails only). Manager A changes a
// person in the drawer → one commit with the log; manager B sees it in the person's History; a Role rights change is in
// the Change log; a Team Member sees neither and the log is not read for them; the Tool Owner fills the log from the Git
// history and a second run adds nothing; with a read-only token the saves are disabled with the reason. Every step waits
// for what it needs (polling), never for a time (CI-12).
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const year = new Date().getUTCFullYear()
const team = [['Rita Gomez', 'rita.gomez@example.com'], ['Omar Haddad', 'omar.haddad@example.com'], ['Lea Lead', 'lead@example.com'], ['Ben Manager', 'ben.manager@example.com'], ['Tom Member', 'tom.member@example.com']]
const policy = () => {
  const roles = defaultPolicy()
  roles.defaultRole = 'Team Member'
  roles.members = { 'lead@example.com': ['Tool Owner', 'Admin'], 'ben.manager@example.com': ['Admin'], 'omar.haddad@example.com': ['Team Member'], 'tom.member@example.com': ['Team Member'] }
  return roles
}
const connection = { id: 'tw-people', url: 'https://dev.azure.com/example/Project/_backlogs/backlog/Team%20A/Features', reason: 'Time Writing', token: 'x'.repeat(52), role: 'time-tracking' }
// One person's browser: the Time Writing connection (only its team is read), the fake repository, their work email.
async function as(repo, email, extra = {}) {
  const opened = await openPage(app, { init: (profile) => { localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify([profile])) }, initArg: connection, git: { repo, email }, ...extra,
    routes: async (context) => {
      await context.route('https://dev.azure.com/**', (route) => /\/teams\/[^/]+\/members/.test(route.request().url())
        ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ value: team.map(([displayName, uniqueName]) => ({ identity: { displayName, uniqueName } })) }) })
        : route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
      if (extra.routes) await extra.routes(context)
    } })
  const guide = opened.page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await opened.page.addLocatorHandler(guide, () => guide.getByRole('button', { name: 'Close', exact: true }).last().click())
  return opened
}
const logEntries = (repo) => { const file = repo.read(`people-access-log/${year}.json`); return file ? parseLog(file).entries : [] }
const jobsPanel = async (page) => { const panel = page.getByRole('dialog', { name: 'Background jobs' }); if (!await panel.count()) await page.locator('.jobs-button').click(); await panel.waitFor(); return panel }
const quiet = (errors) => errors.filter((entry) => !/401|Unauthorized|Failed to load resource/.test(entry))

test('TC-PAL-14: a drawer change is one commit with its log; another manager sees it in the History; a Role rights change is in the Change log; a Team Member sees neither; the Tool Owner fills the log from Git history once', async () => {
  const repo = peopleRepo({ policy: policy(), profiles: { 'Rita Gomez': { role: 'QE' } } })
  // History before this release: two saves of access.json, one by the app (its [by …] tag) and one outside it.
  repo.put('access.json', serializeAccess(withMemberRoles(policy(), 'omar.haddad@example.com', ['Scrum Master'])), 'main', 'Access: Omar → Scrum Master [by Ben Manager <ben.manager@example.com>]', 'ben-gh')
  repo.put('access.json', serializeAccess(policy()), 'main', 'Undo Omar', 'Cleo Outside')

  // Manager A (Lea, Tool Owner and Admin): Rita's region and app access roles in the drawer → ONE commit with the log.
  const a = await as(repo, 'lead@example.com')
  await navigate(a.page, 'People & access')
  await a.page.locator('.people-table tr[data-row-key="Rita Gomez"]').waitFor()
  assert.equal(await a.page.locator('section.content .git-bar').count(), 0, 'no Git bar on People: nothing waits for Save to Git (TC-PAL-13); a pop-up over it (the Could not fetch guide) has its own')
  const drawer = await openPerson(a.page, 'Rita Gomez')
  await drawer.getByRole('region', { name: 'History' }).getByText('No changes recorded for Rita Gomez yet.').waitFor()
  await drawer.getByRole('button', { name: 'Edit', exact: true }).click()
  await drawer.getByLabel('Region', { exact: true }).selectOption('India')
  await drawer.getByRole('button', { name: /^App access roles: / }).click()
  const list = a.page.getByRole('listbox', { name: 'App access roles' })
  await list.getByRole('checkbox', { name: 'Scrum Master', exact: true }).check()
  await a.page.keyboard.press('Escape')
  await list.waitFor({ state: 'detached' })
  const writes = repo.writes.length
  await drawer.getByRole('button', { name: 'Save', exact: true }).click()
  await drawer.getByRole('button', { name: 'Edit', exact: true }).waitFor()
  assert.equal(repo.writes.length, writes + 1, 'one commit (TC-PAL-04)')
  assert.deepEqual([...repo.writes.at(-1).paths].sort(), ['access.json', `people-access-log/${year}.json`, 'setup/people.json'])
  assert.deepEqual(JSON.parse(repo.read('access.json')).members['rita.gomez@example.com'], ['Scrum Master'])
  assert.equal(JSON.parse(repo.read('setup/people.json')).resourceProfiles['Rita Gomez'].region, 'India')
  assert.deepEqual(logEntries(repo).map((entry) => `${entry.kind}|${entry.target}|${entry.field}|${entry.new}|${entry.by}`).sort(), ['member|Rita Gomez|Scrum Master|member|lead@example.com', 'person|Rita Gomez|region|India|lead@example.com'])
  // Her own History at once (TC-PAL-07): one change, its time and who, one line per field.
  const history = drawer.getByRole('region', { name: 'History' })
  await history.getByText('Region: (empty) → India').waitFor()
  assert.match(await text(history), /^History Changed · .+ · lead@example\.com Region: \(empty\) → India Added to Scrum Master Every saved change is kept in Git, one file per year \(people-access-log\/\); nothing is deleted\.$/)
  await a.page.keyboard.press('Escape')
  await drawer.waitFor({ state: 'detached' })
  // Not shown as unsaved anywhere: the planning data has no Git bar asking to save it (PAL-04, GIT-44).
  await navigate(a.page, 'Capacity & time')
  await a.page.locator('.git-bar-synced').first().waitFor()
  assert.equal(await a.page.locator('.git-bar-dirty').count(), 0, 'the direct save is not "Unsaved changes"')

  // A Role rights change (Lea): the Change log lists it (TC-PAL-08).
  await openSection(a.page, 'People & access', 'Role rights')
  await a.page.getByLabel('Scrum Master: Edit people (region, team role, reports to, dates), remove and restore').selectOption('allow')
  await a.page.locator('.git-bar-dirty').getByRole('button', { name: 'Save to Git' }).click()
  await a.page.locator('.git-bar-dirty').waitFor({ state: 'detached' })
  await a.page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Change log', exact: true }).click()
  const log = a.page.locator('.change-log-panel')
  await log.locator('tbody tr', { hasText: 'Role rights · Scrum Master · Edit people' }).waitFor()
  assert.match(await text(log.locator('tbody tr', { hasText: 'Role rights · Scrum Master · Edit people' })), /lead@example\.com Role rights · Scrum Master · Edit people Not set → Allow/)
  assert.ok(await log.locator('tbody tr', { hasText: 'App access · Rita Gomez' }).count(), 'role memberships are listed too (PO answer 4)')
  assert.equal(await log.locator('tbody tr', { hasText: 'Person · Rita Gomez' }).count(), 0, 'a person’s profile fields are in their History only')
  // PAL-09: the ⓘ says what the log proves and what it does not.
  await log.getByRole('button', { name: 'Info' }).first().hover()
  const tip = a.page.getByRole('tooltip')
  await tip.waitFor()
  assert.match(await text(tip), /saved by this app.*not verified \(CON-41\).*Git history of people-access-log\/ is the record of such edits.*does not keep the files from people who can read the repository/)
  await a.page.keyboard.press('Escape')

  // The Tool Owner fills the log from the Git history (TC-PAL-10): the confirmation names what will be read.
  await log.getByRole('button', { name: 'Fill the log from Git history…' }).click()
  const confirm = a.page.getByRole('dialog', { name: 'Fill the log from Git history' })
  await confirm.waitFor()
  assert.match(await text(confirm), /access\.json: 2 commits/)
  assert.match(await text(confirm), /2 versions will be read: about \d+ GitHub requests on your token/)
  assert.match(await text(confirm), /The entries name the people of those commits/)
  await confirm.getByRole('button', { name: 'Fill the log', exact: true }).click()
  await confirm.waitFor({ state: 'detached' })
  const panel = await jobsPanel(a.page)
  const job = panel.locator('li.job', { hasText: 'Fill the log from Git history' })
  await job.filter({ hasText: /entries written/ }).waitFor()
  assert.match(await text(job), /2 versions read; 3 entries written to people-access-log\/ in 1 commit\./)
  await panel.getByRole('button', { name: 'Close', exact: true }).click()
  await log.locator('tbody tr', { hasText: 'from Git history' }).first().waitFor()
  assert.match(await text(log.locator('tbody tr', { hasText: 'Roles file' })), /Ben Manager \(ben\.manager@example\.com\) Roles file Roles file set up\s*from Git history/, "the [by …] tag: the app user, name with email")
  assert.match(await text(log.locator('tbody tr', { hasText: 'Removed from Scrum Master' })), /Cleo Outside App access · omar\.haddad@example\.com Removed from Scrum Master\s*from Git history/, 'no tag: the commit’s author name')
  // A second run adds nothing: nothing is left to read.
  await log.getByRole('button', { name: 'Fill the log from Git history…' }).click()
  await confirm.getByText('Nothing to read: the history of these files is in the log already.').waitFor()
  assert.equal(await confirm.getByRole('button', { name: 'Fill the log', exact: true }).isDisabled(), true)
  await confirm.getByRole('button', { name: 'Cancel' }).click()
  const entries = logEntries(repo).length
  assert.deepEqual(quiet(a.errors), [])
  await a.context.close()

  // Manager B (Ben, Admin) in another browser: Rita's History shows Lea's change, read from Git (TC-PAL-07).
  const b = await as(repo, 'ben.manager@example.com')
  await navigate(b.page, 'People & access')
  await b.page.locator('.people-table tr[data-row-key="Rita Gomez"]').waitFor()
  const rita = await openPerson(b.page, 'Rita Gomez')
  await rita.getByRole('region', { name: 'History' }).getByText('Added to Scrum Master').waitFor()
  assert.match(await text(rita.getByRole('region', { name: 'History' })), /Changed · .+ · lead@example\.com Region: \(empty\) → India Added to Scrum Master/)
  assert.deepEqual(quiet(b.errors), [])
  await b.context.close()

  // A Team Member (Tom): no History, no Change log — and the log files are not read for them (TC-PAL-06).
  const calls = repo.calls.length
  const tom = await as(repo, 'tom.member@example.com')
  await navigate(tom.page, 'People & access')
  await tom.page.getByText('Roles and access').first().waitFor()
  assert.equal(await tom.page.getByRole('tab', { name: 'Change log' }).count(), 0)
  assert.equal(await tom.page.locator('.change-log-panel, .people-table').count(), 0)
  assert.equal(repo.calls.slice(calls).filter((call) => call.includes('/contents/people-access-log')).length, 0, 'nothing of the log is read')
  assert.equal(logEntries(repo).length, entries)
  assert.deepEqual(quiet(tom.errors), [])
  await tom.context.close()
})

test('TC-PAL-13: with a token that can read but not save, every People and access save is disabled with the reason', async () => {
  const repo = peopleRepo({ policy: policy(), profiles: { 'Rita Gomez': { role: 'QE' } } })
  const { page, context, errors } = await as(repo, 'lead@example.com', { routes: (context) => context.route('https://api.github.com/repos/example/storage', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ permissions: { push: false } }) })) })
  await navigate(page, 'People & access')
  await page.locator('.people-table tr[data-row-key="Rita Gomez"]').waitFor()
  const drawer = await openPerson(page, 'Rita Gomez')
  await drawer.locator('.write-blocked', { hasText: 'Your Git token can read but not save, so nothing can be saved here.' }).waitFor()
  for (const name of ['Edit', 'Mark as left…', 'Not part of the team']) assert.equal(await drawer.getByRole('button', { name, exact: true }).isDisabled(), true, `${name} disabled`)
  assert.equal(repo.writes.length, 0)
  assert.deepEqual(quiet(errors), [])
  await context.close()
})
