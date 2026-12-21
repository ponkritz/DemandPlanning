import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { defaultStreams, profileForStream, toolQueries } from '../src/streams.ts'
import { roleQuestion, rolesChanged, streamRoleDiff, streamRoleLabel, streamRoles } from '../src/streamRoles.ts'
import { confirmedToolList, mergeSource, mergeToolValidationsText, parseToolValidations, rememberToolList, serializeToolValidations, markMerged, streamSourceId, toolListGuard } from '../src/toolValidations.ts'
import { saveAzureConnectionProfile, loadAzureConnectionProfile, listAzureConnectionProfiles } from '../src/azureCredentials.ts'
import { mergeViews, syncViewsFromGit } from '../src/viewDefinitions.ts'
import { isOtherView, isStreamMapping } from '../src/otherViews.ts'

// CON-153…CON-155, TVL-55, TVL-56 (KB-339, KB-340): the roles of a stream's connections, what an edit changes, and the
// guard that ties the automatic append of the master list to its Tool List connection.
const url = 'https://tfs.example.com/tfs/ExampleCollection/Example.Vault', baseUrl = 'https://tfs.example.com/tfs/ExampleCollection'
const view = (id, viewName, extra = {}) => ({ id, url, baseUrl, reason: viewName, viewName, role: 'release-source', query: `SELECT [System.Id] FROM WorkItems WHERE [System.Id] > ${id.length}`, ...extra })
const tools = view('tools', 'Tool Validations'), documents = view('docs', 'Tool Validations Signed documents')
const tree = view('cp-tree', 'CP', { query: 'SELECT [System.Id] FROM WorkItemLinks WHERE [Source].[System.Id] > 0' }), names = view('cp-names', 'CP Releases'), old = view('cp-old', 'CP documents (old)')
const dp = view('dp', 'DP [Completed Releases]', { shared: true }), dp2 = view('dp2', 'DP second'), other = view('misc', 'My custom query', { role: 'reference' })
const all = [tools, documents, tree, names, old, dp, dp2, other, { id: 'tw', url, reason: 'QMS-0025', role: 'time-tracking' }]
const roleOf = (roles, id) => { const found = roles.find((entry) => entry.profile.id === id); return found ? `${found.stream.name}: ${streamRoleLabel[found.role]}` : undefined }

test('CON-154: every connection of a stream has its role — the role the app reads it in', () => {
  const roles = streamRoles(all, { cpNames: 'cp-names' })
  assert.equal(roleOf(roles, 'tools'), 'Tool Validations: Tool List')
  assert.equal(roleOf(roles, 'docs'), 'Tool Validations: Validation Documents')
  assert.equal(roleOf(roles, 'cp-tree'), 'CP: Release tree')
  assert.equal(roleOf(roles, 'cp-names'), 'CP: Names')
  assert.equal(roleOf(roles, 'cp-old'), 'CP: Other — not used by the stream')
  assert.equal(roleOf(roles, 'dp'), 'DP: Stream query', 'the shared setup’s connection is the one the stream reads')
  assert.equal(roleOf(roles, 'dp2'), 'DP: Other — not used by the stream')
  assert.equal(roleOf(roles, 'misc'), undefined, 'a connection of no stream has no role')
  assert.equal(roleOf(roles, 'tw'), undefined, 'never a Time Writing connection')
  assert.equal(roleOf(streamRoles(all), 'cp-names'), 'CP: Other — not used by the stream', 'Names only once the data says so')
  // The same answers as the readers.
  const tool = defaultStreams.find((stream) => stream.rule === 'tool'), cp = defaultStreams.find((stream) => stream.rule === 'cp')
  assert.equal(roles.find((entry) => entry.role === 'tools').profile, toolQueries(tool, all).tools)
  assert.equal(roles.find((entry) => entry.role === 'tree').profile, profileForStream(cp, all))
  // A third Tool Validations connection is Not used; the stream's rows are together, the one it reads first.
  const third = streamRoles([view('x', 'Tool Validations archive'), tools, documents])
  assert.deepEqual(third.map((entry) => `${entry.profile.id}:${entry.role}`), ['x:tools', 'docs:documents', 'tools:unused'], 'as toolQueries: the first connection that is not the documents query is the Tool List')
  assert.equal(roleOf(streamRoles([{ ...tools, mine: true }]), 'tools'), undefined, 'never one of My views')
})

test('CON-153: an edit that takes a connection out of its stream, moves it or changes a role is found; any other edit is not', () => {
  const edit = (id, change) => all.map((profile) => profile.id === id ? { ...profile, ...change } : profile)
  // KB-339: the Tool List connection renamed so that its name no longer starts with the stream's name.
  const left = streamRoleDiff(all, edit('tools', { viewName: 'Tools master', reason: 'Tools master' }))
  assert.ok(rolesChanged(left))
  assert.deepEqual(left.changes.map((change) => `${change.id}:${change.before?.role}>${change.after?.role}`), ['tools:tools>undefined', 'docs:documents>tools'], 'the documents connection becomes the Tool List')
  assert.equal(left.toolList, true)
  const question = roleQuestion(left, 'tools')
  assert.equal(question.now, 'Tool Validations · Tool List'); assert.equal(question.after, 'In no stream')
  assert.equal(question.action, 'Save and leave Tool Validations')
  assert.ok(question.consequences.some((line) => /Tool Validations then reads “Tool Validations Signed documents” as its Tool List\./.test(line)), question.consequences.join('\n'))
  assert.ok(question.consequences.some((line) => /“Tool Validations” is no longer part of the Release page, the Pulse Check line and the counts of Tool Validations\./.test(line)))
  assert.ok(question.consequences.some((line) => /automatic merge of the master list stops until a Tool Owner or co-owner confirms.*No tool is marked or removed/.test(line)))
  // The only connection leaves: the stream is then Not mapped.
  const alone = streamRoleDiff([dp], [{ ...dp, viewName: 'Old releases', reason: 'Old releases' }])
  assert.match(roleQuestion(alone, 'dp').consequences.join(' '), /Digital Platform is then Not mapped: its Release page, Pulse Check line and counts show no data\./)
  // Moved to another stream.
  const moved = roleQuestion(streamRoleDiff(all, edit('dp2', { viewName: 'IOCC second', reason: 'IOCC second' })), 'dp2')
  assert.equal(moved.now, 'Digital Platform · Other — not used by the stream'); assert.equal(moved.after, 'Interoperability · Stream query'); assert.equal(moved.action, 'Save and move to Interoperability')
  // A role change without leaving: the documents connection loses the word the role was found by.
  const role = streamRoleDiff([tools, documents], [tools, { ...documents, viewName: 'Tool Validations extra', reason: 'Tool Validations extra' }])
  assert.deepEqual(role.changes.map((change) => `${change.id}:${change.before?.role}>${change.after?.role}`), ['docs:documents>unused'])
  assert.equal(roleQuestion(role, 'docs').action, 'Save and change roles')
  // Used for → Time Writing takes it out of its stream.
  assert.equal(roleQuestion(streamRoleDiff(all, edit('dp', { role: 'time-tracking' })), 'dp').action, 'Save and leave Digital Platform')
  // The Validation Documents setting names the renamed connection: it names none afterwards.
  const chosen = [tools, view('second', 'Tool Validations B')]
  const orphan = streamRoleDiff(chosen, [tools, { ...chosen[1], viewName: 'Tool Validations C', reason: 'Tool Validations C' }], { setting: 'Tool Validations B' })
  assert.equal(orphan.orphaned, 'Tool Validations B'); assert.ok(rolesChanged(orphan))
  assert.match(roleQuestion(orphan, 'second').consequences.join(' '), /Validation Documents query setting \(“Tool Validations B”\) then names no connection/)
  // No stream and no role changes: no question.
  for (const same of [edit('tools', { reason: 'Tool Validations (TFS)' }), edit('misc', { viewName: 'Another name' }), edit('dp', { viewName: 'DP [All Releases]' }), edit('cp-old', { showInMenu: false })]) assert.equal(rolesChanged(streamRoleDiff(all, same)), false)
})

test('CON-155: removing a connection of a stream names what the stream reads afterwards', () => {
  const without = (id) => all.filter((profile) => profile.id !== id)
  const question = roleQuestion(streamRoleDiff(all, without('tools')), 'tools', true)
  assert.equal(question.now, 'Tool Validations · Tool List'); assert.equal(question.after, 'Removed')
  assert.match(question.consequences.join(' '), /Tool Validations then reads “Tool Validations Signed documents” as its Tool List\./)
  assert.match(question.consequences.join(' '), /automatic merge of the master list stops/)
  assert.match(roleQuestion(streamRoleDiff([dp], []), 'dp', true).consequences.join(' '), /Digital Platform is then Not mapped/)
  const tree2 = roleQuestion(streamRoleDiff(all, without('cp-tree'), { cpNames: 'cp-names' }), 'cp-tree', true)
  assert.match(tree2.consequences.join(' '), /Clinical Platform then reads “CP Releases” as its Release tree/)
  assert.equal(streamRoleDiff(all, without('misc')).changes.length, 0, 'a view of no stream has no consequence for a stream')
})

test('CON-155: no removal of a stream’s connection uses window.confirm; the removal pop-up shows the consequence', () => {
  const source = readFileSync(new URL('../src/components/AzureConnections.tsx', import.meta.url), 'utf8')
  const mappingPanel = source.slice(source.indexOf('title="Stream mapping"'), source.indexOf('title="Other views"'))
  assert.doesNotMatch(mappingPanel, /window\.confirm/, 'Stream mapping asks in pop-ups only')
  assert.match(mappingPanel, /Remove for everyone…[\s\S]*Delete for everyone…/)
  assert.match(source, /const others = connectionProfiles\.filter\(\(profile\) => !mapped\.has\(profile\.id\) && !profile\.mine\)/, 'Other views lists only what Stream mapping does not')
  assert.match(source, /<RemoveViewForEveryone[^>]*consequence=\{removalConsequence\(removing\.view\)\}/)
  assert.match(source, /Shared with everyone<\/Pill> : <Pill tone="neutral">Only you<\/Pill>/)
  // CON-153: the question is a Modal with Cancel first; only its main action saves.
  const question = source.slice(source.indexOf('{asking && form && <Modal'), source.indexOf('{/* The connection editor'))
  assert.match(question, /eyebrow="AZURE DEVOPS · STREAM MAPPING"/)
  assert.match(question, /className="ghost" autoFocus onClick=\{\(\) => setAsking\(null\)\}>Cancel<\/button><button type="button" className="primary" onClick=\{\(\) => \{ setAsking\(null\); submit\(undefined, true\) \}\}/)
  const submit = source.slice(source.indexOf('function submit('), source.indexOf('const removalConsequence'))
  assert.ok(submit.indexOf('setAsking({') < submit.indexOf('azure.saveConnection(form)'), 'asked before anything is saved')
  assert.match(submit, /if \(rolesChanged\(diff\)\) \{\r?\n[\s\S]*?return\r?\n/, 'nothing saved while the question is open')
})

// ---- TVL-55, TVL-56 ----
const at = '2026-12-16T10:00:00Z'
const entry = (name, sources = { stream: { inSource: true } }) => ({ name, version: '1', manual: [], sources, addedAt: at, validationDate: '2026-01-10', notes: `Notes of ${name}` })
const listOf = (ref, toolsOf = [entry('Minitab'), entry('LabVIEW'), entry('JMP')]) => parseToolValidations(JSON.stringify({ schema: 2, kind: 'tool-validations', defaultDays: 60, owners: [], sources: [{ id: 'stream', kind: 'stream', name: 'Tool Validations', ...(ref ? { ref } : {}), mapping: { periodUnit: 'months', confirmed: false } }], tools: toolsOf, tabs: [] })).file
const toolRows = [{ name: 'Minitab', version: '1' }, { name: 'LabVIEW', version: '1' }, { name: 'JMP', version: '1' }]
const documentRows = [{ name: 'VAL-001 Minitab validation report', version: '' }, { name: 'VAL-002 LabVIEW protocol', version: '' }]
const known = (...ids) => (id) => ids.includes(id) ? `Connection ${id}` : undefined
// What the app does with a fetch (useToolValidations): the merge is shown and saved only when the guard says merge.
function append(file, rows, now, nameOf = known('tools', 'docs')) {
  const result = mergeSource(file, streamSourceId, rows, at, 'Diya')
  const guard = toolListGuard(file.sources.find((source) => source.id === streamSourceId).ref, now, nameOf, result)
  const pending = guard.state === 'merge' && result.file !== file ? result : null
  const saved = pending ? (guard.remember ? rememberToolList(markMerged(pending.file, streamSourceId, at), guard.remember) : markMerged(pending.file, streamSourceId, at)) : null
  return { guard, shown: pending?.file ?? file, saved }
}
const toolList = { id: 'tools', name: 'Tool Validations', shared: true }, documentsNow = { id: 'docs', name: 'Tool Validations Signed documents', shared: true }

test('TVL-55: the Tool List connection changed — nothing marked, nothing removed, nothing shown as merged, nothing saved', () => {
  const file = listOf('tools')
  // KB-339: the Tool List connection left the stream; the documents query is read as the tools.
  const skipped = append(file, documentRows, documentsNow)
  assert.equal(skipped.guard.state, 'skip'); assert.equal(skipped.guard.why, 'other')
  assert.equal(skipped.guard.now, 'Tool Validations Signed documents'); assert.equal(skipped.guard.remembered, 'Connection tools')
  assert.equal(skipped.shown, file, 'the list read from Git is shown: no in-memory result')
  assert.equal(skipped.saved, null, 'nothing is written to Git')
  assert.deepEqual(skipped.shown.tools.map((tool) => [tool.name, tool.sources.stream.inSource, tool.notes]), [['JMP', true, 'Notes of JMP'], ['LabVIEW', true, 'Notes of LabVIEW'], ['Minitab', true, 'Notes of Minitab']])
  assert.equal(skipped.guard.count, 3, 'the preview would mark or remove three tools')
  // Skipped as a whole also when the other connection's data would only add tools.
  const superset = append(file, [...toolRows, ...documentRows], documentsNow)
  assert.equal(superset.guard.state, 'skip'); assert.equal(superset.saved, null); assert.equal(superset.shown, file)
  // The remembered connection is removed everywhere (not set up here) and the stream reads another shared one.
  const removed = append(file, documentRows, documentsNow, known('docs'))
  assert.equal(removed.guard.state, 'skip'); assert.match(removed.guard.remembered, /the connection with the id tools \(not set up here\)/)
  // It cannot be told which connection the data comes from.
  assert.equal(append(file, toolRows, undefined).guard.why, 'unknown')
  assert.equal(append(file, toolRows, { id: '', name: '' }).saved, null)
  // Before any data is fetched the difference is known already.
  assert.equal(toolListGuard('tools', documentsNow, known('tools', 'docs'), null).state, 'skip')
})

test('TVL-55: the same connection merges as before — also after the name is given back; a confirmed connection is remembered in the same save', () => {
  const file = listOf('tools')
  // The same id (a rename keeps the id): the full merge, marks and removals included (TVL-04, TVL-39).
  const merged = append(file, [{ name: 'Minitab', version: '1' }, { name: 'Python', version: '3' }], { ...toolList, name: 'Tool Validations renamed back' })
  assert.deepEqual(merged.guard, { state: 'merge' })
  assert.deepEqual(merged.shown.tools.map((tool) => tool.name), ['Minitab', 'Python'], 'tools in no source any more are removed, as before')
  assert.equal(merged.saved.sources[0].ref, 'tools', 'every save of the append keeps the remembered connection')
  assert.match(serializeToolValidations(merged.saved), /"ref": ?"tools"/)
  // Renamed away (skipped), then renamed back: the normal merge again, nothing lost in between.
  const away = append(file, documentRows, documentsNow)
  const back = append(away.shown, [...toolRows, { name: 'Python', version: '3' }], toolList)
  assert.equal(back.guard.state, 'merge'); assert.deepEqual(back.shown.tools.map((tool) => tool.name), ['JMP', 'LabVIEW', 'Minitab', 'Python'])
  // Use this connection as the Tool List…: the merge and the new remembered connection in one file.
  const result = mergeSource(file, streamSourceId, toolRows, at)
  const confirmed = rememberToolList(markMerged(result.file, streamSourceId, at, 'Diya'), confirmedToolList('tools', { id: 'new', name: 'Tool Validations v2', shared: true }, known('tools', 'new')))
  assert.equal(confirmed.sources[0].ref, 'new'); assert.equal(confirmed.sources[0].mergedBy, 'Diya')
  assert.deepEqual(append(confirmed, toolRows, { id: 'new', name: 'Tool Validations v2', shared: true }).guard, { state: 'merge' })
  assert.equal(parseToolValidations(serializeToolValidations(confirmed)).file.sources[0].ref, 'new', 'round trip')
})

test('TVL-55: a connection set up on one computer only never flips the remembered connection', () => {
  const file = listOf('tools')
  // A local copy of the shared Tool List connection has its own id here; the shared one is not set up on this computer.
  const local = { id: 'local-copy', name: 'Tool Validations', shared: false }, here = known('local-copy')
  const agree = append(file, [...toolRows, { name: 'Python', version: '3' }], local, here)
  assert.deepEqual(agree.guard, { state: 'merge' }, 'the data agrees: merged')
  assert.equal(agree.saved.sources[0].ref, 'tools', 'the remembered shared connection is kept, not replaced by the local id')
  const lose = append(file, [{ name: 'Minitab', version: '1' }], local, here)
  assert.equal(lose.guard.state, 'skip'); assert.equal(lose.guard.why, 'local'); assert.equal(lose.saved, null); assert.equal(lose.shown, file)
  assert.equal(confirmedToolList('tools', local, here), 'tools', 'confirming there merges after the preview and keeps the remembered connection')
  // The other way round: a remembered id this computer does not know, read from a shared connection → asked, not merged.
  assert.equal(append(listOf('local-copy'), toolRows, toolList, known('tools')).guard.why, 'other')
  // A local connection is never adopted by itself (TVL-56), nor remembered by a confirm (SM-731): its id names nothing on
  // other computers, so the confirm saves the merge and remembers nothing (or keeps what was remembered).
  assert.deepEqual(append(listOf(), toolRows, local, here).guard, { state: 'merge' })
  assert.equal(confirmedToolList(undefined, local, here), undefined)
  assert.equal(confirmedToolList('tools', { ...local, id: 'tools-here' }, known('tools', 'tools-here')), 'tools', 'the remembered one set up here: still kept')
  const kept = parseToolValidations(serializeToolValidations(rememberToolList(listOf('tools'), undefined))).file
  assert.equal(kept.sources.find((source) => source.id === streamSourceId).ref, 'tools', 'nothing to remember: the file keeps its id')
})

test('TVL-56: an older file without the field — adopted by itself only when nothing would be marked or removed', () => {
  const older = listOf()
  assert.equal(older.sources[0].ref, undefined)
  // The data agrees with the list: merged as TVL-04 and the connection remembered in that save.
  const adopt = append(older, [...toolRows, { name: 'Python', version: '3' }], toolList)
  assert.deepEqual(adopt.guard, { state: 'merge', remember: 'tools' })
  assert.equal(adopt.saved.sources[0].ref, 'tools'); assert.equal(adopt.shown.tools.length, 4)
  // Nothing to add or update: no save only to remember it.
  const nothing = append(older, toolRows, toolList)
  assert.deepEqual(nothing.guard, { state: 'merge', remember: 'tools' }); assert.equal(nothing.saved, null); assert.equal(nothing.shown, older)
  // The documents query taken as the tools (the mapping was broken already at the update): skipped as a whole.
  const skipped = append(older, documentRows, documentsNow)
  assert.equal(skipped.guard.state, 'skip'); assert.equal(skipped.guard.why, 'unconfirmed'); assert.equal(skipped.guard.count, 3)
  assert.equal(skipped.saved, null); assert.equal(skipped.shown, older)
  // One tool gone from the real Tool List: also asked — a file without the field never loses a tool without a person.
  assert.equal(append(older, toolRows.slice(1), toolList).guard.state, 'skip')
  // A tool another source still holds would only be marked: asked too.
  const two = listOf(undefined, [entry('Minitab', { stream: { inSource: true }, other: { inSource: true } })])
  assert.equal(append(two, [{ name: 'Python', version: '3' }], toolList).guard.state, 'skip')
})

test('TVL-56: the file stays readable by an older app; a save without the field returns it to the state before TVL-55', () => {
  const withRef = serializeToolValidations(rememberToolList(listOf(), 'tools'))
  assert.equal(JSON.parse(withRef).schema, 2, 'no schema change')
  assert.equal(JSON.parse(withRef).sources[0].ref, 'tools')
  assert.deepEqual(parseToolValidations(withRef).refused, [], 'strict validation accepts the field')
  // A value that is not a text of at most 200 characters is read as no remembered connection (never refused).
  for (const bad of [5, '', 'x'.repeat(201), { id: 'tools' }]) {
    const raw = JSON.parse(withRef); raw.sources[0].ref = bad
    const parsed = parseToolValidations(JSON.stringify(raw))
    assert.deepEqual(parsed.refused, []); assert.equal(parsed.file.sources[0].ref, undefined)
  }
  // An older app reads `ref` of the source “stream” and drops it when it saves: the same file without the field.
  const olderSave = (() => { const raw = JSON.parse(withRef); delete raw.sources[0].ref; raw.sources[0].mergedAt = '2026-12-17T08:00:00Z'; return JSON.stringify(raw) })()
  assert.equal(parseToolValidations(olderSave).file.sources[0].ref, undefined)
  assert.deepEqual(append(parseToolValidations(olderSave).file, [...toolRows, { name: 'Python', version: '3' }], toolList).guard, { state: 'merge', remember: 'tools' }, 'adopted again by the rule above')
  // GIT-17: merged with a save by someone else that did not touch the source, the remembered connection stays.
  const base = serializeToolValidations(listOf())
  const theirs = (() => { const raw = JSON.parse(base); raw.defaultDays = 90; return JSON.stringify(raw) })()
  assert.equal(JSON.parse(mergeToolValidationsText(base, withRef, theirs, true)).sources[0].ref, 'tools')
  assert.equal(JSON.parse(mergeToolValidationsText(base, theirs, withRef, true)).sources[0].ref, 'tools')
  // Both changed the source: the later save's (an older app's, without the field: back to TVL-56 — never a wrong id).
  assert.equal(JSON.parse(mergeToolValidationsText(base, withRef, olderSave, false)).sources[0].ref, undefined)
})

test('TVL-55: the hook shows and saves the append only through the guard', () => {
  const hook = readFileSync(new URL('../src/useToolValidations.ts', import.meta.url), 'utf8')
  assert.match(hook, /const pending = guard\?\.state === 'merge' && auto && auto\.file !== state\.file \? auto : null/, 'no pending merge — shown or saved — unless the guard says merge')
  assert.match(hook, /shown: pending\?\.file \?\? state\.file/)
  assert.match(hook, /if \(!tv \|\| !pending \|\| !allowed \|\| !loaded\) return\r?\n/, 'the save needs a pending merge')
  const env = readFileSync(new URL('../src/useToolValidationsEnv.ts', import.meta.url), 'utf8')
  assert.match(env, /connection: toolProfile && \{ id: toolProfile\.id, name: toolProfile\.viewName \|\| toolProfile\.reason, shared: toolProfile\.shared \}/)
})

test('CON-153: a rename out of a stream is not written to the shared setup — Git keeps the connection and applies it again at the next sync', () => {
  const data = new Map(), storage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }
  const shared = { id: 'tools', url, baseUrl, reason: 'Tool Validations', viewName: 'Tool Validations', role: 'release-source', query: 'SELECT 1' }
  syncViewsFromGit([shared], storage)
  assert.equal(listAzureConnectionProfiles(storage)[0].shared, true, 'a connection from the shared setup: the same id on every computer')
  // The Tool Owner renames it here so that it leaves the stream: it is then an Other view, which shareViews never writes…
  saveAzureConnectionProfile({ ...loadAzureConnectionProfile('tools', storage), reason: 'Tools master', viewName: 'Tools master' }, storage)
  const here = listAzureConnectionProfiles(storage)
  assert.equal(isStreamMapping(here[0]), false); assert.equal(isOtherView(here[0]), true)
  // …so the next write of the shared setup keeps Git's version (the old name), for everyone else unchanged.
  assert.deepEqual(mergeViews([shared], here.filter((entry) => !isOtherView(entry))).map((entry) => entry.viewName), ['Tool Validations'])
  // At the next start the shared mapping is applied here again.
  assert.deepEqual(syncViewsFromGit([shared], storage).enforced, ['Tool Validations'])
  assert.equal(loadAzureConnectionProfile('tools', storage).viewName, 'Tool Validations')
})
