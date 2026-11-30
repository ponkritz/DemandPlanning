import assert from 'node:assert/strict'
import test from 'node:test'
import { mapAzureWorkItem, savedBacklogItems } from '../src/azureRead.ts'
import { validateBackup } from '../src/browserState.ts'
import { defaultCapacitySettings } from '../src/capacity.ts'
import { teamCapacity } from '../src/teamCapacity.ts'

const item = (id, workItemType, title, fields = {}) => ({
  id, key: `org/project/${id}`, workItemType, title, state: 'Active', tags: '', assignedTo: '',
  areaPath: '', iterationPath: '', organization: 'org', project: 'project', syncedAt: '', url: '', ...fields,
})
const task = (id, parentId, assignedTo, originalEstimate, completedWork, fields) => item(id, 'Task', 'October 2026 | Time Writing', {
  parentId, assignedTo, originalEstimate, completedWork, ...fields,
})
const items = [
  item(1, 'Epic', 'First stream'), item(2, 'Epic', 'Second stream'), item(90, 'Epic', 'Holidays and Training'),
  item(11, 'Feature', 'First release', { parentId: 1, assignedTo: 'Ana' }), item(12, 'Feature', 'Second release', { parentId: 2 }),
  item(21, 'User Story', 'First release - Time Writing', { parentId: 11, originalEstimate: 999, completedWork: 999 }),
  item(22, 'User Story', 'Second release - Time Writing', { parentId: 12 }),
  item(91, 'Feature', 'Ana - PTO', { parentId: 90 }),
  item(92, 'Feature', 'Public Holidays - India', { parentId: 90 }),
  task(31, 21, '', 12, 10), task(32, 22, 'Ana', 8, 7), task(33, 22, 'Ben', 15, 4),
  task(34, 22, 'Ana', 30, 20, { state: 'Removed' }),
  task(35, 22, 'Ana', 31, 21, { title: 'September 2026 | Time Writing' }),
  task(93, 91, 'Ana', 9, 0), task(94, 91, 'Ana', 4), task(95, 91, 'Ana', 8, 6),
  task(96, 92, '', 8),
]
const input = {
  items, month: '2026-10', people: ['Cora', 'Dora', 'Eva'],
  settings: {
    ...defaultCapacitySettings, absenceEpicId: 90,
    teamCapacityDeductions: { travel: 2, breaks: 3, meetings: 1 },
    profiles: {
      Ana: { region: 'India', role: 'QE' }, Ben: { region: 'Netherlands', role: 'QMS' },
      Cora: { region: 'India', role: 'QE', joinedOn: '2026-10-16' }, Dora: { role: 'Lead' }, Eva: { removed: true },
    },
  },
  epicFile: { epics: [{ epicId: 1, productOwner: { name: 'Owner', email: 'owner@example.invalid' } }] },
}

test('Team Capacity uses recorded zero for PTO and applies mapped holidays and shared hours by person', () => {
  const model = teamCapacity(input)
  assert.equal(model.workingDays, 22)
  assert.deepEqual(model.rows.map(({ name }) => name), ['Ana', 'Ben', 'Cora'])
  const [ana, ben, cora] = model.rows
  assert.deepEqual([ana.grossHours, ana.holidayHours, ana.ptoHours, ana.sharedHours, ana.capacityHours], [176, 8, 10, 6, 152])
  assert.deepEqual([ben.holidayHours, ben.capacityHours], [0, 170])
  assert.deepEqual([cora.employedDays, cora.holidayHours, cora.capacityHours], [11, 8, 74])
  assert.equal(model.totals.capacityHours, 396)
  assert.deepEqual(model.mappings.holidays, [{ id: 92, title: 'Public Holidays - India', scope: 'India', hours: 8, people: 2 }])
})

test('Team Capacity uses monthly Task fields and filters workload by stream and Product Owner without reducing capacity', () => {
  assert.deepEqual([teamCapacity(input).totals.plannedHours, teamCapacity(input).totals.actualHours], [35, 21])
  const model = teamCapacity(input, { regions: ['India'], roles: ['QE'], people: ['Ana'], streams: ['org/project/1'], owners: ['OWNER@example.invalid'] })
  assert.equal(model.totals.people, 1)
  assert.deepEqual([model.totals.plannedHours, model.totals.actualHours, model.totals.capacityHours, model.totals.remainingHours], [12, 10, 152, 140])
  assert.deepEqual(model.rows[0].tasks.filter(task => task.kind === 'work').map(({ id, storyId, featureId, epicId, originalEstimate, completedWork }) => [id, storyId, featureId, epicId, originalEstimate, completedWork]), [[31, 21, 11, 1, 12, 10]])
  assert.deepEqual(model.options.people, ['Ana', 'Ben', 'Cora'])
})

test('Team Capacity floors net hours at zero and retains the work causing a planning gap', () => {
  const settings = { ...input.settings, teamCapacityDeductions: { travel: 160, breaks: 30, meetings: 5 } }
  const model = teamCapacity({ ...input, settings }, { people: ['Ana'] })
  assert.deepEqual([model.totals.capacityHours, model.totals.plannedHours, model.totals.actualHours, model.totals.remainingHours], [0, 20, 17, -20])
})

test('Azure DevOps mapping and saved-scope validation retain explicitly recorded zero PTO', () => {
  const config = { organization: 'org', project: 'project', team: 'team' }
  const zeroPto = mapAzureWorkItem({ id: 93, fields: {
    'System.Title': 'October 2026 | Time Writing', 'System.WorkItemType': 'Task', 'System.State': 'Active',
    'System.AssignedTo': 'Ana', 'System.Parent': 91,
    'Microsoft.VSTS.Scheduling.OriginalEstimate': 9, 'Microsoft.VSTS.Scheduling.CompletedWork': 0,
  } }, config)
  const source = items.filter((entry) => entry.id !== 93).concat(zeroPto)
  const state = validateBackup(structuredClone({ schemaVersion: 1, people: [], activities: [], efforts: [], baselines: [], periods: [], releases: [], audits: [], snapshots: [], masters: [], azureWorkItems: source }))
  const scope = { ...config, itemKeys: source.map((entry) => entry.key) }
  const restored = savedBacklogItems(state.azureWorkItems, scope, config)
  assert.equal(restored.find((entry) => entry.id === 93).completedWork, 0)
  assert.equal(teamCapacity({ ...input, items: restored }).rows.find((row) => row.name === 'Ana').ptoHours, 10)
})
