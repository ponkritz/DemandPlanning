import test from 'node:test'
import assert from 'node:assert/strict'
import { applyPlanningData, parsePlanning, planningData, serializePlanning } from '../src/gitStorage.ts'
import * as gitStorage from '../src/gitStorage.ts'
import { blobSha, isPlanningPath, joinPlanning, partOfPath, partPath, partPaths, planningParts, readPlanning, serializePart, setupFolderOf, splitPlanning, writePlanning } from '../src/planningSplit.ts'
import { fileLabel, pagesOfFile } from '../src/gitWatch.ts'
import { fakeGitHub } from '../e2e/fakeGitHub.mjs'

// GIT-41…GIT-45: the planning data as one file per part in setup/ next to the configured data file. Synthetic data only.
const config = { owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }
const pat = 'github_pat_' + 'Q'.repeat(70)
const state = {
  baselineRules: [{ stream: 'CP', types: {}, items: [{ label: 'Documents', hoursPerUnit: 2, baseUnits: 14, driver: 'assets', unitsPerDriver: 11 }] }, { stream: 'DP', types: {}, items: [{ label: 'Reviews', hoursPerUnit: 1.5, baseUnits: 4, driver: 'features', unitsPerDriver: 2 }] }],
  releaseScopes: [{ release: 'CP | Sample Suite | v3.1', stream: 'CP', history: [{ at: '2026-10-01T10:00:00Z', drivers: { assets: 10 }, reason: 'Initial' }] }],
  resourceProfiles: { 'Zoë Example': { region: 'Netherlands', role: 'QE', email: 'zoe.example@example.com' }, 'Arun Sample': { region: 'India', role: 'Lead', peopleManager: true, joinedOn: '2026-02-01' }, 'Casey Test': { region: 'US', role: 'QMS', reportsTo: 'Arun Sample' } },
  capacitySettings: { absenceEpicId: 1234, hoursPerDay: 8, overloadedAt: 100, availableBelow: 80, npraHoursPerMonth: 20, planLockDay: 5, actualsLockDay: 3, sharedTime: [{ id: 900, kind: 'activity', scope: 'everyone', label: 'PI Planning' }, { id: 60, kind: 'holiday', scope: 'India' }] },
  setupLinks: { github: 'https://github.com/settings/tokens' },
  tableDefaults: { defaultDensity: 'compact' },
  releaseSourceSettings: { matchThreshold: 70 },
}
const oldText = serializePlanning(planningData(state))

test('GIT-41: the parts — one file each in setup/ next to the data file, with a header, sorted keys and pretty output (TC-GIT-39)', () => {
  assert.deepEqual(partPaths('planning-data.json'), ['setup/people.json', 'setup/capacity.json', 'setup/baseline-rules.json', 'setup/release-scopes.json', 'setup/setup-links.json', 'setup/table-defaults.json', 'setup/release-sources.json'])
  assert.equal(setupFolderOf('team/data/planning.json'), 'team/data/setup', 'the folder of the configured data file')
  assert.equal(partPath('team/data/planning.json', 'people'), 'team/data/setup/people.json')
  assert.equal(partOfPath('setup/capacity.json', 'planning-data.json')?.part, 'capacity')
  assert.equal(partOfPath('feature-setup/a@example.com.json', 'planning-data.json'), null, 'another folder is not a part')
  assert.equal(isPlanningPath('planning-data.json', 'planning-data.json'), true)
  assert.equal(isPlanningPath('setup/other.json', 'planning-data.json'), false)
  const data = planningData(state)
  const texts = splitPlanning(data)
  assert.deepEqual(Object.keys(texts), planningParts.map((entry) => entry.part))
  for (const { part, key } of planningParts) {
    const text = texts[part]
    assert.ok(text.endsWith('}\n') && text.includes('\n  "schema": 1,\n  "part": '), `${part}: 2-space JSON with a trailing newline, the header first`)
    const file = JSON.parse(text)
    assert.deepEqual(Object.keys(file).slice(0, 2), ['schema', 'part']); assert.equal(file.part, part)
    assert.deepEqual(Object.keys(file).slice(2), [key], `${part}: only its field`)
  }
  const people = JSON.parse(texts.people).resourceProfiles
  assert.deepEqual(Object.keys(people), ['Arun Sample', 'Casey Test', 'Zoë Example'], 'people sorted by name')
  assert.deepEqual(Object.keys(people['Arun Sample']), [...Object.keys(people['Arun Sample'])].sort(), 'keys sorted inside too')
  assert.deepEqual(JSON.parse(texts['capacity']).capacitySettings.sharedTime.map((rule) => rule.id), [60, 900], 'arrays keep the data order (mappings by ID)')
  // Stable: the same data always gives the same text, whatever order it was built in.
  const reversed = { ...state, resourceProfiles: Object.fromEntries(Object.entries(state.resourceProfiles).reverse()) }
  assert.deepEqual(splitPlanning(planningData(reversed)), texts)
  assert.equal(serializePart({ schema: 1, baselineRules: [], releaseScopes: [], resourceProfiles: {} }, 'setup-links'), '{\n  "schema": 1,\n  "part": "setup-links"\n}\n', 'an unset part keeps its header only')
})

test('GIT-41: split and join round trip equals the single file for a realistic file (TC-GIT-39)', () => {
  const single = parsePlanning(oldText)
  const { data, missing } = joinPlanning(splitPlanning(single))
  assert.deepEqual(missing, [])
  assert.deepEqual(data, single)
  assert.equal(serializePlanning(data), oldText, 'the same data as the single file, byte for byte when written as one')
  assert.ok(single.capacitySettings && single.setupLinks && single.tableDefaults && single.releaseSourceSettings, 'every part has data')
  assert.throws(() => joinPlanning({ people: '{' }), /setup\/people\.json in Git is not valid JSON/)
  assert.throws(() => joinPlanning({ people: '{"schema":1,"part":"capacity"}' }), /not a Demand Planning people file/)
})

test('GIT-42: the part files are read when they exist; the single file only when none exists (TC-GIT-40)', async () => {
  const parts = Object.fromEntries(Object.entries(splitPlanning(planningData(state))).map(([part, text]) => [`setup/${planningParts.find((entry) => entry.part === part).file}`, text]))
  const stale = serializePlanning(planningData({ ...state, resourceProfiles: {} }))
  const split = fakeGitHub({ files: { 'planning-data.json': stale, ...parts } })
  const read = await readPlanning(config, 'token', split.fetch)
  assert.equal(read.mode, 'split'); assert.deepEqual(read.missing, [])
  assert.deepEqual(read.data, planningData(state), 'the parts win over the stale single file')
  assert.equal(split.calls.some((call) => call.endsWith('/contents/planning-data.json')), false, 'the single file is not read')
  assert.equal(read.versions['setup/people.json'], await blobSha(parts['setup/people.json']))
  const single = fakeGitHub({ files: { 'planning-data.json': oldText } })
  const old = await readPlanning(config, 'token', single.fetch)
  assert.equal(old.mode, 'single'); assert.deepEqual(old.data, parsePlanning(oldText)); assert.ok(old.singleSha)
  assert.deepEqual(Object.values(old.versions), [null, null, null, null, null, null, null], 'every part missing (watched to notice them)')
  const none = await readPlanning(config, 'token', fakeGitHub({ files: {} }).fetch)
  assert.equal(none.mode, 'none'); assert.equal(none.data, null)
})

test('GIT-42: a part file missing loads as that part’s default and is named (TC-GIT-41)', async () => {
  const parts = splitPlanning(planningData(state))
  const files = Object.fromEntries(planningParts.filter((entry) => entry.part !== 'people' && entry.part !== 'table-defaults').map((entry) => [`setup/${entry.file}`, parts[entry.part]]))
  const read = await readPlanning(config, 'token', fakeGitHub({ files }).fetch)
  assert.equal(read.mode, 'split'); assert.deepEqual(read.missing, ['people', 'table-defaults'])
  assert.deepEqual(read.data.resourceProfiles, {}, 'no people')
  assert.equal(read.data.tableDefaults, undefined, 'Table defaults: this browser’s are kept (as an older file without them)')
  assert.deepEqual(read.data.baselineRules, planningData(state).baselineRules)
  const here = applyPlanningData({ ...state, tableDefaults: { defaultDensity: 'comfortable' } }, read.data)
  assert.deepEqual(here.tableDefaults, { defaultDensity: 'comfortable' })
  assert.equal(read.versions['setup/people.json'], null)
})

test('GIT-43: the first save writes every part in one commit and leaves planning-data.json as it is (TC-GIT-42)', async () => {
  const github = fakeGitHub({ files: { 'planning-data.json': oldText, 'azure-views.json': '{}\n' } })
  const read = await readPlanning(config, 'token', github.fetch)
  const changed = planningData({ ...state, resourceProfiles: { ...state.resourceProfiles, 'Casey Test': { region: 'Netherlands', role: 'QMS' } } })
  const before = github.writes.length
  const saved = await writePlanning(config, 'token', changed, read, 'Casey moved to the Netherlands', github.fetch)
  assert.equal(github.writes.length - before, 1, 'one commit')
  assert.deepEqual([...github.writes.at(-1).paths].sort(), [...partPaths('planning-data.json')].sort(), 'every part, nothing else')
  assert.match(github.writes.at(-1).message, /^Casey moved to the Netherlands/)
  assert.equal(github.read('planning-data.json'), oldText, 'the single file is unchanged: the backup older apps read')
  assert.deepEqual(saved.written.length, 7); assert.equal(saved.base.mode, 'split')
  for (const path of partPaths('planning-data.json')) assert.equal(saved.base.versions[path], await blobSha(github.read(path)), `${path}: its version known without a read`)
  const back = await readPlanning(config, 'token', github.fetch)
  assert.deepEqual(back.data, changed)
  assert.equal('writePlanningFile' in gitStorage, false, 'no code path writes the single file any more')
  // Someone else moved first (the parts exist now): the first save of a browser that loaded the single file is a conflict.
  await assert.rejects(writePlanning(config, 'token', changed, read, 'late', github.fetch), gitStorage.GitConflictError)
  // An older app saved the single file after it was loaded here: a conflict too, nothing written.
  const other = fakeGitHub({ files: { 'planning-data.json': oldText } })
  const loaded = await readPlanning(config, 'token', other.fetch)
  other.put('planning-data.json', stale())
  await assert.rejects(writePlanning(config, 'token', changed, loaded, 'x', other.fetch), gitStorage.GitConflictError)
  assert.equal(other.read('setup/people.json'), null)
  // Nothing in Git at all: the first save creates the parts, never the single file.
  const empty = fakeGitHub({ files: {} })
  await writePlanning(config, 'token', changed, await readPlanning(config, 'token', empty.fetch), '', empty.fetch)
  assert.equal(empty.read('planning-data.json'), null); assert.ok(empty.read('setup/capacity.json'))
  assert.match(empty.writes.at(-1).message, /^Update planning data/)
})
const stale = () => serializePlanning(planningData({ ...state, baselineRules: [] }))

test('GIT-44: a later save writes only the parts that changed; a part changed by someone else is a conflict only when written here (TC-GIT-43)', async () => {
  const github = fakeGitHub({ files: { 'planning-data.json': oldText } })
  const first = await writePlanning(config, 'token', planningData(state), await readPlanning(config, 'token', github.fetch), 'move', github.fetch)
  const people = planningData({ ...state, resourceProfiles: { ...state.resourceProfiles, 'Dana New': { region: 'US', role: 'QE' } } })
  const second = await writePlanning(config, 'token', people, first.base, 'Dana New joined', github.fetch)
  assert.deepEqual(second.written, ['people']); assert.deepEqual(github.writes.at(-1).paths, ['setup/people.json'])
  assert.equal(await writePlanning(config, 'token', people, second.base, 'nothing', github.fetch), null, 'nothing changed: no commit')
  // Someone else changes the capacity settings: a People save here still goes through, a capacity save is refused.
  const theirs = splitPlanning(planningData({ ...state, capacitySettings: { ...state.capacitySettings, hoursPerDay: 7.5 } })).capacity
  github.put('setup/capacity.json', theirs)
  const again = planningData({ ...state, resourceProfiles: {} })
  const third = await writePlanning(config, 'token', again, second.base, 'Everyone removed', github.fetch)
  assert.deepEqual(third.written, ['people']); assert.equal(github.read('setup/capacity.json'), theirs, 'their capacity change kept')
  await assert.rejects(writePlanning(config, 'token', planningData({ ...state, capacitySettings: { ...state.capacitySettings, hoursPerDay: 6 } }), third.base, 'x', github.fetch), gitStorage.GitConflictError)
  // A part file deleted in Git is written again at the next save.
  github.put('setup/setup-links.json', null)
  const read = await readPlanning(config, 'token', github.fetch)
  assert.deepEqual(read.missing, ['setup-links'])
  const fourth = await writePlanning(config, 'token', planningData({ ...state, resourceProfiles: {}, capacitySettings: JSON.parse(theirs).capacitySettings }), read, 'restore', github.fetch)
  assert.ok(fourth.written.includes('setup-links'))
  assert.equal(github.read('planning-data.json'), oldText, 'the single file never written')
})

test('GIT-45: no token or PAT in any part file (TC-GIT-44)', async () => {
  const github = fakeGitHub({ files: {} })
  // Whatever the app state holds next to the planning data (connections with PATs, a token by mistake), only the
  // normalised fields of the planning data reach a part file.
  const polluted = { ...state, azureSources: [{ token: pat }], gitToken: pat, setupLinks: { github: 'https://github.com/settings/tokens', token: pat }, resourceProfiles: { ...state.resourceProfiles, 'Pat Holder': { region: 'US', token: pat, pat } }, capacitySettings: { ...state.capacitySettings, token: pat, azureEmails: { 'Pat Holder': 'p@example.com' }, accessRoles: { 'p@example.com': ['Admin'] } }, tableDefaults: { defaultDensity: 'compact', token: pat }, releaseSourceSettings: { matchThreshold: 70, token: pat } }
  await writePlanning(config, pat, planningData(polluted), await readPlanning(config, pat, github.fetch), 'no secrets', github.fetch)
  for (const path of partPaths('planning-data.json')) {
    const text = github.read(path)
    assert.ok(text, `${path} written`)
    assert.equal(text.includes(pat), false, `${path}: no PAT`)
    assert.equal(/"(token|pat|azureEmails|accessRoles)"/.test(text), false, `${path}: no token field`)
  }
  assert.equal(github.writes.at(-1).message.includes(pat), false, 'nor in the commit message')
})

test('GIT-41: a part file in Git is planning data for the newer-data check and the notice (TC-GIT-39)', () => {
  assert.equal(fileLabel('setup/people.json', 'planning-data.json'), 'Planning data: People')
  assert.deepEqual(pagesOfFile('setup/capacity.json', 'planning-data.json'), { pages: ['baselines', 'admin:*'], quiet: 'planning', loader: 'planning' })
  assert.deepEqual(pagesOfFile('data/setup/people.json', 'data/planning-data.json').loader, 'planning')
  assert.deepEqual(pagesOfFile('planning-data.json', 'planning-data.json').loader, 'planning')
})
