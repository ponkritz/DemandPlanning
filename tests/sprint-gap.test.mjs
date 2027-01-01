import test from 'node:test'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { addTask, addUserStory, betweenSuffix, currentIterationPairs, futureIterationPairs, guardAzureWrites, lastEndedSprintDays, popupIterationPairs, sprintOfDay, sprintRecheck, timeWritingPlace, timeWritingPlaceOf, todaysIterationPairs, writableSprint } from '../src/azureDevOps.ts'
import { defaultPi } from '../src/piReview.ts'
// CON-101: the write guard starts closed; these tests check the requests, so allow them.
guardAzureWrites(() => true)

// NAV-59 (TC-NAV-59): between Sprints, the last ended Sprint. Synthetic data only.
const sprint = (pi, name, startDate, finishDate, extra = {}) => ({ name, path: `Quality\\${pi}\\${name}`, attributes: { startDate: `${startDate}T00:00:00Z`, finishDate: `${finishDate}T00:00:00Z` }, ...extra })
const pi = (name, startDate, finishDate) => ({ name, path: `Quality\\${name}`, ...(startDate ? { attributes: { startDate: `${startDate}T00:00:00Z`, finishDate: `${finishDate}T00:00:00Z` } } : {}) })
const gapDay = new Date('2026-12-14T10:00:00Z')
const pi4 = pi('PI 26.4', '2026-10-01', '2026-12-11'), pi1 = pi('PI 27.1', '2027-01-04', '2027-03-26')
const s5 = sprint('PI 26.4', 'Sprint 5', '2026-11-16', '2026-11-27'), s6 = sprint('PI 26.4', 'Sprint 6', '2026-11-30', '2026-12-11')
const n1 = sprint('PI 27.1', 'Sprint 1', '2027-01-04', '2027-01-15')
const names = (pairs) => pairs.map((pair) => `${pair.pi.name} › ${pair.sprint.name}${pair.between ? ' (between)' : ''}`)

test('TC-NAV-59: a Sprint that holds today wins over an ended one; between Sprints the latest finish before today, under its PI, marked between', () => {
  assert.deepEqual(names(todaysIterationPairs([pi4, s5, s6, pi1, n1], new Date('2026-12-11T12:00:00Z'))), ['PI 26.4 › Sprint 6'], 'the finish day itself still holds today: current, no between flag')
  assert.deepEqual(names(todaysIterationPairs([pi4, s5, s6, pi1, n1], gapDay)), ['PI 26.4 › Sprint 6 (between)'], 'the gap: the last ended Sprint, not Sprint 5 nor the next one')
  assert.deepEqual(currentIterationPairs([pi4, s5, s6, pi1, n1], gapDay), [], 'currentIterationPairs keeps meaning "holds today" (EPS-10, PIR-02)')
  const undatedPi = pi('PI 26.4')
  assert.deepEqual(names(todaysIterationPairs([undatedPi, s5, s6], gapDay)), ['PI 26.4 › Sprint 6 (between)'], 'a PI without dates: the PI-named parent')
})

test('TC-NAV-59: a project with its Sprints right under it, and no level between, takes the project as the PI; a project with deeper levels does not', () => {
  const flat = (name, startDate, finishDate) => ({ ...sprint('x', name, startDate, finishDate), path: `Flat\\${name}` })
  const root = { name: 'Flat', path: 'Flat' }, one = flat('Sprint 1', '2026-12-07', '2026-12-18'), two = flat('Sprint 2', '2026-12-21', '2027-01-01')
  const [pair, ...rest] = todaysIterationPairs([root, one, two], gapDay)
  assert.deepEqual([pair.pi.path, pair.sprint.path, rest.length], ['Flat', 'Flat\\Sprint 1', 0])
  assert.deepEqual(names(todaysIterationPairs([one, two], gapDay)), ['Flat › Sprint 1'], 'also when only the team’s Sprints were read')
  assert.deepEqual(names(futureIterationPairs([root, one, two], gapDay)), ['Flat › Sprint 2'])
  const datedPi = { ...flat('PI 26.4', '2026-10-01', '2026-12-18') }
  assert.deepEqual(todaysIterationPairs([root, datedPi], gapDay), [], 'a PI is no Sprint')
  assert.deepEqual(todaysIterationPairs([root, one, pi4, s6], new Date('2026-12-14T10:00:00Z')).map((entry) => entry.sprint.name), ['Sprint 6'], 'PIs with Sprints: nothing changes')
  assert.equal(defaultPi([root, one, two], [], gapDay).pi, '', 'the project is never offered as a PI to review (PIR-02)')
})

test('TC-NAV-59: two Sprints ending on the latest day are both offered; the team’s Sprints first', () => {
  const other = sprint('PI 26.4', 'Sprint 6b', '2026-12-01', '2026-12-11')
  assert.deepEqual(names(todaysIterationPairs([pi4, s5, s6, other], gapDay)), ['PI 26.4 › Sprint 6 (between)', 'PI 26.4 › Sprint 6b (between)'], 'a tie: both, by start date')
  const team = { ...s5, teamConfigured: true }
  assert.deepEqual(names(todaysIterationPairs([pi4, team, s6], gapDay)), ['PI 26.4 › Sprint 5 (between)'], 'the team’s ended Sprint before a later one of another team')
})

test('TC-NAV-59: today is decided at midnight UTC (NAV-51)', () => {
  assert.deepEqual(names(todaysIterationPairs([pi4, s6, pi1, n1], new Date('2026-12-11T23:59:59Z'))), ['PI 26.4 › Sprint 6'])
  assert.deepEqual(names(todaysIterationPairs([pi4, s6, pi1, n1], new Date('2026-12-12T00:00:00Z'))), ['PI 26.4 › Sprint 6 (between)'])
  assert.deepEqual(names(todaysIterationPairs([pi4, s6, pi1, n1], new Date('2027-01-04T00:00:00Z'))), ['PI 27.1 › Sprint 1'], 'the next Sprint as soon as it starts')
})

test('TC-NAV-59: no dated Sprint or only future Sprints → none (the old behaviour)', () => {
  assert.deepEqual(todaysIterationPairs([{ name: 'PI 26.4', path: 'Quality\\PI 26.4' }, { name: 'Sprint 6', path: 'Quality\\PI 26.4\\Sprint 6' }], gapDay), [])
  assert.deepEqual(todaysIterationPairs([pi1, n1], gapDay), [])
  assert.deepEqual(todaysIterationPairs([], gapDay), [])
})

test('TC-NAV-59: the pop-ups offer the last ended Sprint first and the next dated Sprint between Sprints; only today’s Sprint on a normal day', () => {
  assert.deepEqual(names(popupIterationPairs([pi4, s5, s6, pi1, n1, sprint('PI 27.1', 'Sprint 2', '2027-01-18', '2027-01-29')], gapDay)), ['PI 26.4 › Sprint 6 (between)', 'PI 27.1 › Sprint 1'])
  assert.deepEqual(names(popupIterationPairs([pi4, s5, s6, pi1, n1], new Date('2026-12-07T10:00:00Z'))), ['PI 26.4 › Sprint 6'], 'a normal day: today’s Sprint only')
  assert.deepEqual(names(popupIterationPairs([pi4, s5, s6], gapDay)), ['PI 26.4 › Sprint 6 (between)'], 'no next dated Sprint: the last ended one only')
  assert.deepEqual(names(popupIterationPairs([pi1, n1], gapDay)), ['PI 27.1 › Sprint 1'], 'none ended: the future Sprints, as before')
})

test('TC-NAV-59: a milestone day in a finished Sprint still gives no Sprint (EPS-10 unchanged)', () => {
  assert.deepEqual(sprintOfDay([pi4, s5, s6, pi1, n1], '2026-12-03', gapDay), { past: s6 })
})

test('TC-NAV-59: Time Writing between Sprints goes to the last ended Sprint with a note; the place cache keeps the note', async () => {
  const place = timeWritingPlaceOf([pi4, s5, s6, pi1, n1], 'Quality', gapDay)
  assert.deepEqual(place, { path: s6.path, note: 'Today is between Sprints: the new Time Writing item is in PI 26.4 › Sprint 6, the last Sprint that ended (11 Dec 2026).' })
  assert.match(timeWritingPlaceOf([pi1, n1], 'Quality', gapDay).note, /No current Sprint was found.*project root/, 'only future Sprints: the project root as before')
  let reads = 0
  const transport = async (request) => {
    if (request.operation === 'iterations') { reads += 1; return { value: [pi4, s5, s6, pi1, n1] } }
    if (request.operation === 'iteration-tree') return { name: 'Quality', children: [] }
    throw new Error(`unexpected ${request.operation}`)
  }
  const config = { organization: 'org', project: 'Quality', team: 'T' }
  assert.deepEqual(await timeWritingPlace(config, 'pat', transport, gapDay), place)
  assert.deepEqual(await timeWritingPlace(config, 'pat', transport, gapDay), place, 'the cached place keeps its note')
  assert.equal(reads, 1, 'read once')
})

test('TC-NAV-59: the write check accepts an ended Sprint only when no Sprint holds today', async () => {
  const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10)
  const config = { organization: 'org', project: 'Quality', team: 'T' }
  const piNow = pi('PI 9', day(-60), day(60)), ended = sprint('PI 9', 'Sprint 1', day(-20), day(-3)), current = sprint('PI 9', 'Sprint 2', day(-2), day(10))
  const fake = (schedule) => async (request) => {
    if (request.operation === 'iterations') return { value: schedule }
    if (request.operation === 'iteration-tree') throw new Error('not used')
    throw new Error('reached the write')
  }
  const story = { parentId: 2, title: 'Write the plan', description: '', acceptanceCriteria: '', iterationPath: ended.path, assignedTo: 'ana@x.com' }
  const task = { storyId: 5, title: 'Review the draft', description: '', iterationPath: ended.path, assignedTo: 'ana@x.com' }
  await assert.rejects(addUserStory(config, 'pat', story, fake([piNow, ended, current])), /no longer current/, 'a current Sprint exists: the ended one is refused')
  await assert.rejects(addTask(config, 'pat', task, fake([piNow, ended, current])), /no longer current/)
  await assert.rejects(addUserStory(config, 'pat', story, fake([piNow, ended])), /reached the write/, 'between Sprints: the last ended one passes the check')
  await assert.rejects(addTask(config, 'pat', task, fake([piNow, ended])), /reached the write/)
  const older = sprint('PI 9', 'Sprint 0', day(-40), day(-21))
  await assert.rejects(addUserStory(config, 'pat', { ...story, iterationPath: older.path }, fake([piNow, older, ended])), /no longer current/, 'an earlier ended Sprint is refused')
})

test('TC-NAV-59: the last ended Sprint only when it ended at most 30 days before today (UTC); older → none', () => {
  assert.equal(lastEndedSprintDays, 30)
  const at = (days) => new Date(Date.parse('2026-12-11T00:00:00Z') + days * 86400000 + 3600000)
  assert.deepEqual(names(todaysIterationPairs([pi4, s6], at(29))), ['PI 26.4 › Sprint 6 (between)'], '29 days')
  assert.deepEqual(names(todaysIterationPairs([pi4, s6], at(30))), ['PI 26.4 › Sprint 6 (between)'], '30 days')
  assert.deepEqual(todaysIterationPairs([pi4, s6], at(31)), [], '31 days: the old behaviour')
  assert.match(timeWritingPlaceOf([pi4, s6], 'Quality', at(31)).note, /No current Sprint was found.*project root/)
  assert.deepEqual(names(popupIterationPairs([pi4, s6, pi1, n1], at(31))), ['PI 27.1 › Sprint 1'], 'the pop-ups: no ended Sprint, the future ones as before')
})

test('TC-NAV-59: the New Feature / Complete children check (PI and Sprint) accepts the last ended Sprint only between Sprints', () => {
  assert.equal(writableSprint([pi4, s5, s6, pi1, n1], s6.path, pi4.path, gapDay).ok, true, 'between Sprints: the last ended one')
  assert.equal(writableSprint([pi4, s5, s6, pi1, n1], n1.path, pi1.path, gapDay).ok, true, 'a future one')
  assert.equal(writableSprint([pi4, s5, s6, pi1, n1], s5.path, pi4.path, gapDay).ok, false, 'an earlier ended one')
  assert.equal(writableSprint([pi4, s5, s6, pi1, n1], s6.path, pi1.path, gapDay).ok, false, 'under another PI')
  assert.equal(writableSprint([pi4, s5, s6, pi1, n1], s5.path, pi4.path, new Date('2026-11-30T09:00:00Z')).ok, false, 'a Sprint holds today: an ended one is refused')
  const source = readFileSync(new URL('../src/components/FeatureEditor.tsx', import.meta.url), 'utf8')
  assert.match(source, /writableSprint\(choices, sprintPath, iterationPath\)\.ok/, 'New Feature and Complete children use the shared check')
})

test('TC-NAV-59: the re-check before a job writes stops it when the Sprint changed, naming the Sprint now in use', async () => {
  const config = { organization: 'org', project: 'Quality', team: 'T' }
  const transport = async (request) => request.operation === 'iterations' ? { value: [pi4, s5, s6, pi1, n1] } : { name: 'Quality', children: [] }
  assert.equal(await sprintRecheck(config, 'pat', s6.path, transport, gapDay), '', 'still the last ended Sprint')
  assert.equal(await sprintRecheck(config, 'pat', s6.path, transport, new Date('2027-01-04T00:00:01Z')), 'Nothing was written: Quality\\PI 26.4\\Sprint 6 is no longer today’s or a future Sprint (the Sprint now in use is PI 27.1 › Sprint 1). Open it again and review it.', 'after midnight UTC the next Sprint started')
  assert.match(await sprintRecheck(config, 'pat', s5.path, transport, gapDay), /the Sprint now in use is PI 26\.4 › Sprint 6 \(today is between Sprints\)/)
  assert.equal(await sprintRecheck(config, 'pat', n1.path, transport, gapDay), '', 'a future Sprint is still valid')
  // The iterations cannot be read: the re-check throws, so the background job fails before its first write (never writes).
  await assert.rejects(sprintRecheck(config, 'pat', s6.path, async () => { throw new Error('Azure DevOps did not answer') }, gapDay))
  const jobs = { 'src/components/DpBulkCreate.tsx': 'token, pair.sprint.path', 'src/components/IoccBulkCreate.tsx': 'token, pair.sprint.path', 'src/components/ContentBulkCreate.tsx': 'token, pair.sprint.path', 'src/components/RecordFeatureDialogs.tsx': 'pat, form.sprintPath', 'src/components/MoveTimeWritingItems.tsx': 'pat, to', 'src/pages/SprintCheckPage.tsx': 'pat, target' }
  for (const [file, args] of Object.entries(jobs)) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
    assert.ok(source.includes(`const changed = await sprintRecheck(config, ${args})`) && source.includes('if (changed) return { text: changed, failed: true }'), `${file}: re-checked before its job writes`)
  }
})

test('TC-NAV-59: every form and pop-up that shows today’s Sprint shows "(today is between Sprints)"; the bulk and Record Feature pop-ups take the pop-up rule with the last ended Sprint preselected', () => {
  assert.equal(betweenSuffix({ between: true }), ' (today is between Sprints)')
  assert.equal(betweenSuffix({}), '')
  const read = (file) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8')
  for (const file of ['components/FeatureEditor.tsx', 'components/StoryEditor.tsx', 'pages/MyActivitiesPage.tsx', 'components/RecordFeatureDialogs.tsx', 'components/BulkPick.tsx', 'components/MoveTimeWritingItems.tsx', 'pages/SprintCheckPage.tsx']) {
    const source = read(file)
    assert.match(source, /betweenSuffix\((pair|entry|pairs\[0\])\)/, `${file} shows the label`)
    assert.doesNotMatch(source, /currentIterationPairs/, `${file} uses today's rule, not currentIterationPairs`)
  }
  for (const file of ['components/DpBulkCreate.tsx', 'components/IoccBulkCreate.tsx', 'components/ContentBulkCreate.tsx']) {
    const source = read(file)
    assert.match(source, /const found = popupIterationPairs\(options\)/, `${file}: the pop-up rule`)
    assert.match(source, /setChoice\(presetSprint\(found\)\)/, `${file}: the last ended Sprint preselected`)
    assert.match(source, /<SprintPick /, `${file}: the shared PI / Sprint field with the label`)
  }
  const record = read('components/RecordFeatureDialogs.tsx')
  assert.match(record, /const found = popupIterationPairs\(options\)/)
  assert.match(record, /setChoice\(presetSprint\(found\)\)/, 'Record Feature preselects the last ended Sprint')
})
