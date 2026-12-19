import { test, afterEach } from 'node:test'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { releasePins, releaseEntryTarget, streamPinId, streamPinIds, viewPinId, isReleasePinId } from '../src/releasePins.ts'
import { parseViews, serializeViews, emptyViews } from '../src/personalViews.ts'
import { allStreams, defaultStreams, releaseMenuEntries, setCustomStreams } from '../src/streams.ts'

const valid = /^[\w:.-]{1,80}$/
const profiles = [{ id: 'a1', reason: 'Dose planning (DP)', viewName: 'DP', role: 'reference' }]
const base = { windchillViews: [], profiles, views: [{ id: 'a1' }], others: { azure: [], windchill: [] }, sees: () => true }
const byId = (pins) => Object.fromEntries(pins.map((pin) => [pin.id, pin]))

test('MYD-36: pin id of a stream is its lower-case name, valid for the personal-views file and stable', () => {
  assert.equal(streamPinId({ name: 'DP' }), 'release:dp')
  assert.equal(streamPinId({ name: 'S&S IT' }), 'release:s-s-it')
  assert.equal(streamPinId({ name: 'Tool Validations' }), 'release:tool-validations')
  assert.ok(valid.test(streamPinId({ name: 'Ünï / ½ ' + 'x'.repeat(200) })), 'odd and long names stay valid')
  assert.ok(valid.test(streamPinId({ name: '' })))
  for (const stream of defaultStreams) assert.ok(valid.test(streamPinId(stream)))
  assert.equal(new Set(defaultStreams.map(streamPinId)).size, defaultStreams.length, 'built-in streams do not collide')
  assert.ok(isReleasePinId('release:dp') && isReleasePinId('view:ab') && isReleasePinId('windchill:ab') && !isReleasePinId('brite'))
})

test('MYD-36: parseViews keeps release:, view: and windchill: pin ids', () => {
  const mine = { ...emptyViews(), menu: { pinned: ['release:dp', 'view:0123456789abcdef0123456789abcdef', 'windchill:abc', 'brite'], hidden: [] } }
  assert.deepEqual(parseViews(serializeViews(mine)).menu.pinned, mine.menu.pinned)
  assert.deepEqual(parseViews(JSON.stringify({ schema: 1, kind: 'personal-views', menu: { pinned: ['release:' + 'x'.repeat(80), 'release:ok'] } })).menu.pinned, ['release:ok'], 'a too long id is dropped')
})

test('MYD-36: pins resolve for a stream that is set up, are not set up otherwise, and follow the person\'s access', () => {
  const pins = byId(releasePins(base))
  assert.deepEqual(pins['release:dp'].target, { page: 'board', viewId: 'a1' })
  assert.equal(pins['release:dp'].label, 'Digital Platform')
  assert.equal(pins['release:cp'].target, undefined, 'CP has no connection: listed, not set up')
  assert.equal(pins['release:s-s-it'].target, undefined, 'S&S IT has no export')
  assert.equal(Object.keys(pins).some((id) => id.startsWith('release:ecp')), false, 'a project stream without export has no entry')
  assert.ok(Object.values(pins).every((pin) => valid.test(pin.id)))
  // Not allowed: nothing is offered or resolved.
  assert.deepEqual(releasePins({ ...base, sees: () => false }), [])
  assert.equal(releasePins({ ...base, sees: (area) => area !== 'release' }).some((pin) => pin.group === 'Release Details'), false)
})

test('MYD-36: Windchill exports and Other views', () => {
  const sit = { id: 'w1', name: 'S&S IT', exportFile: 'sit.csv', showInMenu: true }
  const ecp = { id: 'w2', name: 'ECP - Type 1', exportFile: 'e.csv', logic: 'ecp', projectLevel: 2 }
  const pins = byId(releasePins({ ...base, windchillViews: [sit, ecp], others: { azure: [{ id: 'o1', name: 'Mine', onPrem: false }, { id: 'o2', name: 'Server', onPrem: true }], windchill: [{ id: 'w9', name: 'Misc' }] }, sees: (area) => area === 'release' }))
  assert.deepEqual(pins['release:s-s-it'].target, { page: 'windchill', viewId: 'w1' })
  assert.deepEqual(pins['windchill:w2'].target, { page: 'windchill', viewId: 'w2' })
  assert.equal(pins['windchill:w2'].label, 'IEN (Capabilities) - Type 1', 'STR-19: the export by the stream’s shown name')
  assert.equal(pins['view:o1'], undefined, 'a cloud view needs the board area')
  assert.deepEqual(pins['view:o2'].target, { page: 'board', viewId: 'o2' })
  assert.equal(pins['view:o2'].group, 'Other views')
  assert.deepEqual(pins['windchill:w9'].target, { page: 'windchill', viewId: 'w9' })
})

afterEach(() => setCustomStreams([]))
const azureStream = (name) => ({ name, source: 'azure', rule: 'title', fuzzy: false })

test('MYD-36: two streams whose names give the same key get distinct, stable pin ids (DF-1293)', () => {
  setCustomStreams([azureStream('S S IT'), azureStream('A B'), azureStream('A-B'), azureStream('a  b')])
  const ids = streamPinIds(allStreams())
  assert.equal(ids.get('S&S IT'), 'release:s-s-it', 'the built-in stream, first in the list, keeps the plain id')
  assert.equal(ids.get('S S IT'), 'release:s-s-it-2')
  assert.equal(ids.get('A B'), 'release:a-b')
  assert.equal(ids.get('A-B'), 'release:a-b-2')
  assert.equal(ids.get('a  b'), 'release:a--b', 'a different key stays as it is')
  assert.equal(new Set(ids.values()).size, ids.size)
  assert.ok([...ids.values()].every((id) => valid.test(id)))
  assert.deepEqual(streamPinIds(allStreams()), ids, 'stable: the same list gives the same ids')
  const pins = releasePins(base).filter((pin) => pin.group === 'Release Details')
  assert.equal(new Set(pins.map((pin) => pin.id)).size, pins.length, 'one pin id per entry in the Customize menu')
  assert.equal(pins.find((pin) => pin.label === 'S S IT').id, 'release:s-s-it-2')
  assert.equal(pins.find((pin) => pin.label === 'Service Platform').id, 'release:s-s-it', 'STR-15: shown as Service Platform, the pin id keeps the key')
  const long = streamPinIds([{ name: 'x'.repeat(100) }, { name: 'x'.repeat(90) }])
  assert.equal(new Set(long.values()).size, 2, 'names that agree up to the 70-character cut')
  assert.ok([...long.values()].every((id) => valid.test(id)))
})

test('MYD-36: a view or export id too long or with odd characters is shortened the same way and stays valid (DF-1291)', () => {
  assert.equal(viewPinId('view', '0123456789abcdef0123456789abcdef'), 'view:0123456789abcdef0123456789abcdef', 'a normal id is kept')
  const longId = 'v'.repeat(120), odd = 'my view / 1'
  for (const [prefix, id] of [['view', longId], ['windchill', longId], ['view', odd], ['windchill', '']]) {
    const pin = viewPinId(prefix, id)
    assert.ok(valid.test(pin), `${pin} is valid`)
    assert.equal(viewPinId(prefix, id), pin, 'deterministic')
    assert.ok(isReleasePinId(pin))
  }
  assert.notEqual(viewPinId('view', 'a'.repeat(120)), viewPinId('view', 'a'.repeat(121)), 'ids that agree up to the cut stay apart')
  const pins = releasePins({ ...base, others: { azure: [{ id: longId, name: 'Long', onPrem: true }], windchill: [{ id: longId, name: 'Long export' }] } })
  const mine = pins.filter((pin) => pin.group === 'Other views')
  assert.equal(mine.length, 2)
  assert.ok(mine.every((pin) => valid.test(pin.id) && pin.target.viewId === longId), 'the pin still opens the full id')
  const saved = { ...emptyViews(), menu: { pinned: mine.map((pin) => pin.id), hidden: [] } }
  assert.deepEqual(parseViews(serializeViews(saved)).menu.pinned, saved.menu.pinned, 'the shortened pins survive the personal-views file')
})

test('MYD-36: every Release Details pin with a target is an entry of the sidebar group and the other way round (DF-1296)', () => {
  setCustomStreams([azureStream('Labeling')])
  const sit = { id: 'w1', name: 'S&S IT', exportFile: 'sit.csv', showInMenu: true }
  const ecp = { id: 'w2', name: 'ECP - Type 1', exportFile: 'e.csv', logic: 'ecp', projectLevel: 2 }
  const input = { ...base, windchillViews: [sit, ecp], profiles: [...profiles, { id: 'a2', reason: 'Labeling', viewName: 'Labeling', role: 'reference' }], views: [{ id: 'a1' }, { id: 'a2' }] }
  const pins = releasePins(input).filter((pin) => pin.group === 'Release Details')
  const menu = releaseMenuEntries(input.windchillViews).map((entry) => ({ entry, target: releaseEntryTarget(entry, input.profiles, input.views) })).filter((item) => item.target)
  const key = (target) => `${target.page}:${target.viewId}`
  const withTarget = pins.filter((pin) => pin.target)
  assert.ok(withTarget.length >= 4, 'DP, Labeling, S&S IT and the ECP export')
  for (const pin of withTarget) assert.ok(menu.some((item) => key(item.target) === key(pin.target) && item.entry.label === pin.label), `${pin.label} is in the sidebar group with the same label`)
  for (const item of menu) assert.ok(withTarget.some((pin) => key(pin.target) === key(item.target)), `${item.entry.label} can be pinned`)
  const sidebar = readFileSync(new URL('../src/AppSidebar.tsx', import.meta.url), 'utf8')
  assert.equal((sidebar.match(/releaseEntryTarget\(entry, azure\.connectionProfiles, views\)/g) ?? []).length, 2, 'the Azure DevOps and the Windchill entries of the sidebar group take their target from the same function')
})
