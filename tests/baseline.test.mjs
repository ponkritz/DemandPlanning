import test from 'node:test'
import assert from 'node:assert/strict'
import { exampleBaselineRules, normalizeRules, normalizeScopes } from '../src/baseline.ts'

// NAV-65: the Baselines page was removed (18 Dec 2026). Its formula, release rows and sample scopes went with it (their
// tests with TC-BAS-01…04, retired); the rules and scopes stay in the shared planning data, read and written as before
// so that an older app version still shows them (GIT-03, LIM-760).

test('GIT-03: the baseline rules and release scopes kept in the planning data are normalised as read, including the earlier types + line items shape (TC-GIT-02)', () => {
  assert.deepEqual(normalizeRules(undefined), exampleBaselineRules)
  assert.deepEqual(normalizeRules([]), [])
  assert.deepEqual(normalizeRules([{ stream: ' QMS ', hoursPerUnit: '1.5', baseUnits: -2, driver: ' procedures ', unitsPerDriver: 1, cap: 0 }, { stream: 'qms' }, 'x']),
    [{ stream: 'QMS', hoursPerUnit: 1.5, baseUnits: 0, driver: 'procedures', unitsPerDriver: 1 }])
  // Earlier shape: the first priced line item is kept; a types-only rule (old DP) becomes 0h per document.
  assert.deepEqual(normalizeRules([{ stream: 'CP', types: {}, items: [{ label: 'Documents', hoursPerUnit: 2, baseUnits: 14, driver: 'assets', unitsPerDriver: 11 }] }, { stream: 'DP', types: { Major: 40, PU: 20 }, items: [] }, { stream: 'Serviceability', types: {}, items: [{ label: 'Documents', hoursPerUnit: 2, baseUnits: 0, driver: 'documents', unitsPerDriver: 1 }], cap: 60 }]),
    [{ stream: 'CP', hoursPerUnit: 2, baseUnits: 14, driver: 'assets', unitsPerDriver: 11 }, { stream: 'DP', hoursPerUnit: 0, baseUnits: 0, driver: 'documents', unitsPerDriver: 1 }, { stream: 'Serviceability', hoursPerUnit: 2, baseUnits: 0, driver: 'documents', unitsPerDriver: 1, cap: 60 }])
  // A release type in an old scope entry is dropped; the driver count stays.
  assert.deepEqual(normalizeScopes([{ release: 'R', stream: 'CP', history: [{ at: '2026-10-14T00:00:00Z', drivers: { assets: 10 } }, { at: '2026-10-01T00:00:00Z', type: 'Major', drivers: { assets: 8 }, reason: 'Initial' }, { at: 'bad', drivers: {} }] }, { release: '', stream: 'CP', history: [] }]),
    [{ release: 'R', stream: 'CP', history: [{ at: '2026-10-01T00:00:00Z', drivers: { assets: 8 }, reason: 'Initial' }, { at: '2026-10-14T00:00:00Z', drivers: { assets: 10 } }] }])
})
