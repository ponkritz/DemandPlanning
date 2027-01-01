import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeReleaseSourceSettings, releaseRegister, viewMonthOf } from '../src/releaseSource.ts'
import { ioccListedReason } from '../src/ioccMilestones.ts'
import { completedCount, countedRows, defaultStreamReleases, supportedCount, uncounted } from '../src/releaseOverview.ts'
import { releaseComparison } from '../src/pulseCheck.ts'
import { packStreamsOf } from '../src/packInputs.ts'

// Counts an Admin typed in before, as they still stand in a stored setup file or a backup.
const typed = { countOverrides: { CP: { '2026-10': { completed: 3, supported: 5 } } } }
test('QV-58: counts typed in before are dropped when the shared settings are read (TC-QV-39)', () => {
  assert.deepEqual(normalizeReleaseSourceSettings({ ...typed, matchThreshold: 90 }), { matchThreshold: 90 })
})

test('QV-58: a stream without data has no count, also with counts typed in before (TC-QV-39)', () => {
  const state = { azureSources: [], releaseSourceSettings: typed }
  const streams = defaultStreamReleases(state, [], '2026-10')
  const cp = streams.find((stream) => stream.name === 'CP'), content = streams.find((stream) => stream.name === 'Content')
  assert.equal(cp.noData, 'not set up')
  assert.equal(uncounted(cp), 'not set up', 'shown as — with the reason')
  assert.deepEqual([completedCount(cp), supportedCount(cp) ?? 0], [0, 0])
  assert.equal(content.noData, undefined, 'only CP, DP and IOCC name it on their Release page')
  const compared = releaseComparison(streams, defaultStreamReleases(state, [], '2026-09')).find((row) => row.name === 'CP')
  assert.deepEqual([compared.releases, compared.supported ?? 0], [0, 0], 'Pulse Check')
  const pack = packStreamsOf(state, [], { views: [], sources: [] }, '2026-10').find((row) => row.name === 'CP')
  assert.deepEqual(pack, { name: 'CP', releases: [], supported: 0 }, 'the Monthly pack')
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
