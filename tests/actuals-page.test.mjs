import test from 'node:test'
import assert from 'node:assert/strict'
import { actualsDone, actualsMonth, markActualsDone, openActuals } from '../src/actualsPage.ts'

// ACT-55…ACT-58: the page Actuals of last month.
const at = (time) => new Date(time)

test('ACT-55: Actuals is about last month and is offered until its lock day has ended, moved or early locks included (TC-ACT-49)', () => {
  assert.equal(actualsMonth(at('2027-01-02T00:00:00Z')), '2026-12')
  assert.equal(openActuals({}, '', at('2027-01-04T23:59:00Z')), '2026-12', 'the lock day itself is open')
  assert.equal(openActuals({}, '', at('2027-01-05T00:00:01Z')), '')
  assert.equal(openActuals({ monthLocks: { '2026-12': { actualsOn: '2027-01-10' } } }, '', at('2027-01-09T00:00:00Z')), '2026-12')
  assert.equal(openActuals({ monthLocks: { '2026-12': { actualsLocked: true } } }, '', at('2027-01-02T00:00:00Z')), '')
})

test('ACT-58: marked as done hides that month only, per person (TC-ACT-50)', () => {
  const held = new Map(), before = globalThis.localStorage
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key) => held.get(key) ?? null, setItem: (key, value) => held.set(key, value) } })
  try {
    assert.equal(actualsDone('ana@example.com'), '')
    markActualsDone('Ana@Example.com', '2026-12')
    assert.equal(actualsDone('ana@example.com'), '2026-12')
    assert.equal(actualsDone('ben@example.com'), '')
    assert.equal(openActuals({}, '2026-12', at('2027-01-02T00:00:00Z')), '')
    assert.equal(openActuals({}, '2026-12', at('2027-02-02T00:00:00Z')), '2027-01', 'the next month asks again')
    held.set('demand-planning-actuals-done-v1', 'broken')
    assert.equal(actualsDone('ana@example.com'), '')
  } finally { Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: before }) }
})
