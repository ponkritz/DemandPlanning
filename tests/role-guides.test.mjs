import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { inflateRawSync } from 'node:zlib'
import { defaultPolicy } from '../src/access.ts'
import { builtInPagesOf, menuGroups, parseMenuLayout, placementOf, serializeMenuLayout } from '../src/menuLayout.ts'
import { roleGuideSection, roleGuideTabs, roleKitFile, roleKitName } from '../src/roleGuides.ts'

const source = readFileSync(new URL('../docs/roles/ROLE-GUIDES.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const roles = ['Team Member', 'Scrum Master', 'Product Owner', 'People Manager', 'Admin', 'Tool Owner']

test('DOC-35: a section for every tab; the table of rights equals the starting rights (TC-DOC-20)', () => {
  assert.deepEqual([...source.matchAll(/^## (.+)$/gm)].map((match) => match[1]), roleGuideTabs.map((tab) => tab.label))
  assert.deepEqual(roleGuideTabs.map((tab) => tab.label), ['New joiner', ...roles, 'Who may do what'])
  for (const tab of roleGuideTabs) assert.ok(roleGuideSection(source, tab.label).startsWith(`## ${tab.label}\n`) && roleGuideSection(source, tab.label).match(/^## /gm).length === 1, tab.label)
  assert.equal(roleGuideSection(source, 'Nobody'), '')
  const needs = {
    'Create and edit work items': ['azure.write', 'work.edit'], 'Open My Work and Time Writing': ['mywork', 'monthly'], 'Change the Holiday Calendar': ['holidays.edit'], 'See everyone\'s leave days': ['leave.all'],
    'Open Team Capacity, Pulse Check and PI Review': ['insights'], 'Assign new work to other people': ['azure.createForOthers'], 'Open Backlog Health': ['health'], 'Conduct the PI Review meeting': ['pireview.conduct'],
    'Publish report pages as a file': ['pages.publish'], 'Create Features in bulk': ['work.bulk'], 'Edit the Monthly pack text': ['pack.text'], 'Edit the shared Feature setup': ['setup.feature'],
    'Change anyone\'s risk, improvement or AI initiative': ['risks.manage', 'improvements.manage', 'initiatives.manage'], 'Post a PI review on any Feature': ['pireview.post'], 'Save the monthly snapshot': ['pulse.snapshot'],
    'Set up the PI Review form and dates': ['pireview.setup'], 'Change people, roles and month locks': ['people.edit', 'capacity.periods'], 'Change streams, menu groups and dashboards': ['streams.manage', 'pages.manage', 'dashboards.build'],
  }
  const rows = roleGuideSection(source, 'Who may do what').split('\n').filter((line) => line.startsWith('| ')).slice(1).map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim()))
  assert.deepEqual(rows.map((row) => row[0]), Object.keys(needs))
  const policy = defaultPolicy()
  for (const [label, ...cells] of rows) assert.deepEqual(cells, roles.map((role) => needs[label].every((need) => [...policy.roles[role].areas, ...policy.roles[role].actions].includes(need)) ? 'Yes' : '–'), label)
})

// The text of word/document.xml: its entry is found in the zip's list of contents.
function wordText(file) {
  const at = file.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1')); let next = file.readUInt32LE(at + 16)
  while (file.readUInt32LE(next) === 0x02014b50) {
    const size = file.readUInt32LE(next + 20), name = file.readUInt16LE(next + 28), extra = file.readUInt16LE(next + 30) + file.readUInt16LE(next + 32), start = file.readUInt32LE(next + 42)
    if (file.toString('utf8', next + 46, next + 46 + name) === 'word/document.xml') {
      const from = start + 30 + file.readUInt16LE(start + 26) + file.readUInt16LE(start + 28), part = file.subarray(from, from + size)
      return (file.readUInt16LE(next + 10) ? inflateRawSync(part) : part).toString('utf8').replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '').replaceAll('&apos;', '\'').replaceAll('&amp;', '&')
    }
    next += 46 + name + extra
  }
  return ''
}

test('DOC-36: a Word kit for New joiner and each role, with the activities of its guide (TC-DOC-21)', () => {
  const folder = new URL('../docs/roles/kits/', import.meta.url), names = ['New joiner', ...roles].map(roleKitName)
  assert.equal(roleKitName('Who may do what'), '')
  assert.deepEqual(readdirSync(folder).filter((name) => name.endsWith('.docx')).sort(), names.map(roleKitFile).sort())
  for (const role of roles) {
    const kit = wordText(readFileSync(new URL(roleKitFile(roleKitName(role)), folder)))
    assert.match(kit, new RegExp(`^${role} role kit\\n`)); assert.doesNotMatch(kit, /Handover record|hands over/i)
    const activities = roleGuideSection(source, role).split('### ')[0].split('\n').filter((line) => line.startsWith('| ')).slice(1).map((line) => line.split('|')[2].trim())
    assert.ok(activities.length > 4)
    for (const activity of activities) assert.ok(kit.includes(activity), `${role}: ${activity}`)
  }
  assert.match(wordText(readFileSync(new URL('new-joiner-kit.docx', folder))), /^New joiner kit\n[\s\S]*First-week checklist/)
})

test('NAV-117, PGB-98: a layout that names data-governance keeps its place and co-owners under documentation; its pages go to Data Insights (TC-NAV-82)', () => {
  const ids = ['data-governance', 'data-insights', 'my-work', 'i-d-board', 'release-details', 'other-views', 'on-demand']
  const groups = Object.fromEntries(ids.map((id, at) => [id, { order: at + 1, acceptsPages: id === 'data-governance', owners: id === 'data-governance' ? ['lea@example.com'] : [] }]))
  const file = { schema: 1, kind: 'menu-layout', groups: { ...groups, 'data-governance': { ...groups['data-governance'], pageOrder: ['docs', 'health'] }, 'g-scrum-activities': { name: 'Scrum Activities', order: 8, acceptsPages: true, owners: [] } }, pages: { audits: { type: 'table', group: 'data-governance', order: 1, icon: '▦', owners: [] } }, builtInPages: { health: { group: 'g-scrum-activities' }, risks: { group: 'data-governance' } } }
  const layout = parseMenuLayout(JSON.stringify(file)), first = menuGroups(layout)[0]
  assert.deepEqual([first.id, first.name, first.acceptsPages, first.owners], ['documentation', 'Documentation', true, ['lea@example.com']])
  assert.equal(placementOf(layout, 'audits').group, 'data-insights')
  assert.deepEqual(builtInPagesOf(layout, 'documentation').map((page) => page.id), ['docs', 'roles'])
  assert.deepEqual(builtInPagesOf(layout, 'g-scrum-activities').map((page) => page.id), ['health'], 'a page the Tool Owner moved stays there')
  assert.doesNotMatch(serializeMenuLayout(layout), /governance/, 'the next save has the new id only')
  const both = parseMenuLayout(JSON.stringify({ ...file, groups: { ...file.groups, documentation: { order: 3, acceptsPages: false, owners: [] } } }))
  assert.equal(both.groups.documentation.order, 3, 'the new id wins')
})
