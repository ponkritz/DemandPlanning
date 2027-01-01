import test from 'node:test'
import assert from 'node:assert/strict'
import { bulkPlan, dpReleaseType } from '../src/dpBulk.ts'
import { cleanSetup, parseFeatureSetup, serializeFeatureSetup } from '../src/featureSetup.ts'

const row = (id, psName, release, assignedTo = '', program = 'DP') => ({ key: `dp/${id}`, id, title: `${psName} ${release}`, workItemType: 'Release', state: 'Active', assignedTo, fields: { 'Custom.PsName': psName, 'Custom.Release': release, 'Custom.SourceProgram': program } })

test('DPF-08: the type read from x.y.z.a (Major, Minor, MLD, Platform Update) only prefills a bulk row’s Release Classification', () => {
  assert.deepEqual(dpReleaseType('5.0.0.0'), { type: 'Major', kind: 'release' })
  assert.deepEqual(dpReleaseType('v5.2'), { type: 'Minor', kind: 'release' }, 'missing parts are 0, a "v" is ignored')
  assert.deepEqual(dpReleaseType('5.2.1.0'), { type: 'MLD', kind: 'pu' })
  assert.deepEqual(dpReleaseType('5.2.1.3'), { type: 'Platform Update', kind: 'pu' })
  assert.deepEqual(dpReleaseType('5.0.0.4'), { type: 'Platform Update', kind: 'pu' })
  assert.equal(dpReleaseType('R12'), null); assert.equal(dpReleaseType(''), null); assert.equal(dpReleaseType('1.2.3.4.5'), null)
})

test('DPF-09, EPS-12: no built-in Release / PU sets, and who the QE of a product was (qePage, qeColumns) is no longer read; the next save drops them (TC-DPF-08, TC-EPS-11)', () => {
  const setup = cleanSetup({ epicId: 13946, featureDoD: 'x', releaseTypes: { pu: { featureDoD: 'DT done', stories: [{ title: 'DT : Review' }] } }, qeColumns: { matchColumn: 'Product', qeColumn: 'QE Name' }, qePage: { pageId: 'resource-mapping', matchColumn: 'a', qeColumn: 'b', possibleColumn: 'c' } })
  for (const key of ['releaseTypes', 'qeColumns', 'qePage']) assert.equal(key in setup, false, `${key} is dropped on load, so the next save removes it from Git`)
  const old = JSON.stringify({ schema: 1, kind: 'feature-setup', epics: [{ epicId: 13946, featureDoD: 'x', qePage: { pageId: 'resource-mapping', matchColumn: 'a', qeColumn: 'b' } }] })
  const saved = serializeFeatureSetup(parseFeatureSetup(old))
  assert.doesNotMatch(saved, /qePage|qeColumns/)
  assert.equal(parseFeatureSetup(saved).epics[0].featureDoD, 'x', 'the rest of an older setup is kept')
})

test('DPF-04 / BLK-01: the bulk plan — title, type, or why a release is skipped; a 100% Feature match is never created; nobody is assigned by the plan', () => {
  const setup = cleanSetup({ epicId: 13946, featureDoD: 'x' })
  const rows = [row(1, 'Dose Planning', '5.2.1.3'), row(2, 'Dose Planning', 'R1'), row(3, 'Treatment Planning System', '2.0'), row(5, 'Dose Planning', '6.0')]
  const hits = { 5: { item: { id: 905 }, score: 100 }, 1: { item: { id: 901 }, score: 88 } }
  const plan = bulkPlan(rows, { setup, featureMatch: (item) => hits[item.id] })
  assert.deepEqual(plan.map((line) => [line.type ?? '', line.skip]), [
    ['Platform Update', ''],
    ['', ''],
    ['Major', ''],
    ['Major', 'Feature #905 on QMS-0025 matches it 100%'],
  ])
  assert.equal(plan.some((line) => 'qe' in line || 'email' in line), false, 'DPF-06: the person is chosen in the pop-up')
  assert.equal(plan[0].title, 'DP | Dose Planning | 5.2.1.3'); assert.equal(plan[0].set.featureDoD, 'x', 'DPF-07: an Epic with a setup uses its own DoD, not DP’s hidden built-in set')
  assert.match(bulkPlan([rows[0]], { setup: undefined, featureMatch: () => undefined })[0].skip, /has no Feature setup/, 'DPF-09: no setup at all — skipped, no built-in set')
  assert.equal(plan[0].note, 'a similar Feature #901 (88%) exists', 'BLK-01: a match below 100% is named, the release is still created')
})
