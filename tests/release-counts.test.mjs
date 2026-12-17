import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeCountOverrides, normalizeReleaseSourceSettings, releaseRegister, viewMonthOf } from '../src/releaseSource.ts'
import { ioccListedReason } from '../src/ioccMilestones.ts'
import { completedCount, countedRows, defaultStreamReleases, supportedCount } from '../src/releaseOverview.ts'
import { releaseComparison } from '../src/pulseCheck.ts'
import { packStreamsOf } from '../src/packInputs.ts'

test('QV-58: entered release counts — CP, DP and IOCC only, months YYYY-MM, whole numbers (TC-QV-39)', () => {
  assert.deepEqual(normalizeCountOverrides({ cp: { '2026-10': { completed: 3, supported: '5' }, '2026-13': { completed: 1 }, '2026-09': { completed: -1, supported: 2.5 } }, Content: { '2026-10': { completed: 1 } }, DP: { '2026-10': {} } }), { CP: { '2026-10': { completed: 3, supported: 5 } } })
  assert.equal(normalizeCountOverrides('x'), undefined)
  assert.deepEqual(normalizeReleaseSourceSettings({ countOverrides: { IOCC: { '2026-11': { supported: 4 } } } }).countOverrides, { IOCC: { '2026-11': { supported: 4 } } })
})

test('QV-58: a stream without data takes the entered counts, marked; without them it is a placeholder; data always wins (TC-QV-39)', () => {
  const state = { azureSources: [], releaseSourceSettings: { countOverrides: { CP: { '2026-10': { completed: 3, supported: 5 } } } } }
  const streams = defaultStreamReleases(state, [], '2026-10')
  const cp = streams.find((stream) => stream.name === 'CP'), dp = streams.find((stream) => stream.name === 'DP'), content = streams.find((stream) => stream.name === 'Content')
  assert.equal(cp.noData, 'not set up')
  assert.deepEqual([completedCount(cp), supportedCount(cp)], [3, 5], 'entered counts used')
  assert.equal(dp.noData, 'not set up')
  assert.equal(dp.entered, undefined, 'no entered counts: a placeholder')
  assert.equal(content.noData, undefined, 'only CP, DP and IOCC take entered counts')
  assert.equal(completedCount({ releases: [{}, {}], entered: { completed: 9 }, noData: '' }), 2, 'with data, the data counts')
  const compared = releaseComparison(streams, defaultStreamReleases(state, [], '2026-09')).find((row) => row.name === 'CP')
  assert.deepEqual([compared.releases, compared.supported, compared.previousReleases], [3, 5, 0], 'Pulse Check compares the entered month')
  const pack = packStreamsOf(state, [], { views: [], sources: [] }, '2026-10').find((row) => row.name === 'CP')
  assert.deepEqual(pack, { name: 'CP', releases: ['3 completed releases (entered)'], supported: 5 }, 'the Monthly pack shows them as entered')
})

// Release page Counted as: the column joins the releases behind the tiles to the Releases table's rows by work item.
const countDoc = (id, areaPath, title, approvalDate, extra = {}) => ({ key: `o/p/${id}`, id, title, workItemType: 'Document', state: 'Approved', assignedTo: '', areaPath, iterationPath: '', tags: '', url: '', organization: 'o', project: 'p', syncedAt: '', changedDate: '2026-10-20T10:00:00Z', ...(approvalDate ? { approvalDate } : {}), ...extra })
const countSource = (connectionId, items) => ({ connectionId, name: connectionId, role: 'reference', organization: 'o', project: 'p', query: 'q', fetchedAt: '2026-10-20T00:00:00Z', items })

test('Release page Counted as: IOCC — Completed rows equal the Completed tile, Completed + Supported rows the Supported tile; the rest listed only with the reason', () => {
  const items = [
    countDoc(1, 'DHP\\IOCC\\Mobile', 'IOCC Mobile 2.3.1 Release Notes', '2026-10-03T10:00:00Z'),
    countDoc(2, 'DHP\\IOCC\\Mobile', 'IOCC Mobile 2.3.1 Release Plan', '2026-10-01T10:00:00Z'),
    countDoc(3, 'DHP\\IOCC\\Core', 'Patient Monitor v1.4 Release Plan', '2026-10-04T10:00:00Z'),
    countDoc(4, 'DHP\\IOCC\\Core', 'Patient Monitor v2.0 Design Spec', '2026-10-05T10:00:00Z'),
    countDoc(5, 'DHP\\IOCC\\Core', 'Gateway 3.0 Release Notes', undefined),
    countDoc(6, 'DHP\\IOCC\\Core', 'Hub 1.0 Verification Report', '2026-09-28T10:00:00Z'),
  ]
  const state = { azureSources: [countSource('io', items)] }
  const iocc = defaultStreamReleases(state, [{ id: 'io', reason: 'IOCC', role: 'reference' }], '2026-10').find((stream) => stream.name === 'IOCC')
  const rows = releaseRegister(items.filter((item) => viewMonthOf(item) === '2026-10'), [], { rule: 'iocc' })
  const { byRow, missing } = countedRows(iocc.counted, rows, (row) => row.key, (row) => row.items.map((item) => item.id))
  const as = rows.map((row) => byRow.get(row.key))
  assert.equal(as.filter((value) => value === 'completed').length, completedCount(iocc), 'Completed rows = Completed tile')
  assert.equal(as.filter(Boolean).length, supportedCount(iocc), 'Completed + Supported rows = Supported tile')
  assert.deepEqual([completedCount(iocc), supportedCount(iocc), missing.length], [1, 2, 0])
  const listed = rows.filter((row) => !byRow.get(row.key)).map((row) => `${row.name} ${row.release}: ${ioccListedReason(row.items, '2026-10')}`).sort()
  assert.deepEqual(listed, ['Gateway 3.0: no Author Approval Date: listed by its Changed Date', 'Patient Monitor Design Spec 2.0: not a Release Plan, Release Notes or Verification Report'])
  // A counted release without a row of its own is reported, not dropped.
  assert.deepEqual(countedRows(iocc.counted, rows.filter((row) => row.name !== 'Patient Monitor'), (row) => row.key, (row) => row.items.map((item) => item.id)).missing.map((release) => release.label), ['Patient Monitor 1.4 (Core)'])
})

test('Release page Counted as: DP — the rows the tiles counted, one per release, by its work item', () => {
  const dpItem = (id, name, ddt, fields = {}) => ({ ...countDoc(id, `DHP\\${name}`, name, undefined), fields: { PsName: name, Release: '1.0', 'Custom.DDTDate': ddt, ...fields } })
  const items = [
    dpItem(1, 'DoseNav', '2026-10-05T00:00:00Z', { 'Custom.DDTStatus': 'Done' }),
    dpItem(2, 'Atlas', '2026-10-06T00:00:00Z', { 'Custom.DDTStatus': 'Planned', DRfHDate: '2026-10-02T00:00:00Z', DRfHStatus: 'Done' }),
    dpItem(3, 'Beacon', '2026-10-07T00:00:00Z', { 'Custom.DDTStatus': 'Planned' }),
  ]
  const dp = defaultStreamReleases({ azureSources: [countSource('dp', items)] }, [{ id: 'dp', reason: 'DP', role: 'reference' }], '2026-10').find((stream) => stream.name === 'DP')
  const { byRow, missing } = countedRows(dp.counted, items, (item) => String(item.id), (item) => [item.id])
  assert.deepEqual(items.map((item) => byRow.get(String(item.id)) ?? ''), ['completed', 'supported', ''])
  assert.deepEqual([completedCount(dp), supportedCount(dp), missing.length], [1, 2, 0])
})
