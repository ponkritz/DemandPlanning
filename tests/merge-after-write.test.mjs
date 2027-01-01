import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fetchAfterSave } from '../src/connectionSpeed.ts'
import { mergeAzureWorkItems, readAzureWorkItems, updateAzureTimeWritingEffort, updateAzureWorkItem } from '../src/azureDevOps.ts'
import { activateAfterHours, activateFeatureOf, closeRelated } from '../src/closeChain.ts'
import { syncTitlesAfterSave } from '../src/monthTaskAction.ts'
import { appLockRules } from '../src/planningLock.ts'
// These tests are not about the month locks (MON-25): every month is open for them, whatever today's date; the locks
// of the hour and Task writers are tested in month-lock-writers.test.mjs with rules of their own.
Object.assign(appLockRules, { planningLocked: () => false, actualsLocked: () => false })

// SPD-09, SPD-10 (TC-SPD-07, TC-SPD-08): after a save the page merges the items read back (azure.applyWorkItems) and
// fetches the Time Writing connection again (azure.refresh) only when fetchAfterSave(outcome) says so. The saves below
// run the real write helpers on a fake Azure DevOps (a transport over a map of work items) with the page's own sequence;
// the page functions themselves need React, so their wiring is checked on the source text at the end of each test.
const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const between = (text, from, to) => { const start = text.indexOf(from), end = text.indexOf(to, start + from.length); assert.ok(start >= 0 && end > start, `${from} … ${to}`); return text.slice(start, end) }
const count = (text, part) => text.split(part).length - 1
const config = { organization: 'org', project: 'Quality', team: 'T' }
const raw = (id, type, title, parent, state, fields = {}) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Quality', 'System.WorkItemType': type, 'System.Title': title, 'System.State': state, 'System.AreaPath': 'Quality\\A', 'System.IterationPath': 'Quality\\PI 2026.4\\Sprint 1', ...(parent ? { 'System.Parent': parent } : {}), ...fields } })
const newWorld = () => new Map([
  raw(1, 'Epic', 'Quality Epic', undefined, 'Active'),
  // An Active Feature with open stories, its Time Writing story (Active) and month Tasks.
  raw(10, 'Feature', 'DP | Core | 5.2', 1, 'Active', { 'System.IterationPath': 'Quality\\PI 2026.3' }),
  raw(11, 'User Story', 'Draft the plan', 10, 'New'),
  raw(12, 'User Story', 'Review the plan', 10, 'Active', { 'System.IterationPath': 'Quality\\PI 2026.3\\Sprint 6' }),
  raw(13, 'User Story', 'DP | Core | 5.2 - Time Writing', 10, 'Active'),
  raw(14, 'Task', 'December 2026 | DP | Core | 5.2', 13, 'Active', { 'Microsoft.VSTS.Scheduling.OriginalEstimate': 8 }),
  raw(16, 'Task', 'Check the references', 12, 'Active', { 'System.IterationPath': 'Quality\\PI 2026.3\\Sprint 6' }),
  // A New Feature with a New story: the story set to Active makes the Feature Active (ATM-28).
  raw(20, 'Feature', 'CP | Care | 3.1', 1, 'New'),
  raw(21, 'User Story', 'Start CP', 20, 'New'),
  // A Feature whose only open story is closed: the follow-up offers to close the Feature too.
  raw(30, 'Feature', 'XY | Solo | 1.0', 1, 'Active'),
  raw(31, 'User Story', 'Last story', 30, 'Active'),
  // A Feature whose Time Writing story and month Task are still New: hours make both Active (ACT-24, ACT-25).
  raw(40, 'Feature', 'NW | Fresh | 2.0', 1, 'Active'),
  raw(43, 'User Story', 'NW | Fresh | 2.0 - Time Writing', 40, 'New'),
  raw(44, 'Task', 'December 2026 | NW | Fresh | 2.0', 43, 'New'),
].map((entry) => [entry.id, entry]))
// Azure DevOps: reads by ID, the children query of one parent, the two writes the saves use. fail(request) may throw
// (a write that fails or cannot be confirmed) or return a reply of its own.
function fakeAzure(world, fail = () => undefined) {
  const calls = []
  const transport = async (request) => {
    calls.push(request)
    const own = fail(request)
    if (own !== undefined) return own
    if (request.operation === 'items') return { value: request.ids.map((id) => world.get(id)).filter(Boolean) }
    if (request.operation === 'query') { const parent = Number(/\[System\.Parent\] = (\d+)/.exec(request.query)[1]); return { workItems: [...world.values()].filter((entry) => entry.fields['System.Parent'] === parent).map((entry) => ({ id: entry.id })) } }
    if (request.operation === 'update-work-item') { const entry = world.get(request.workItemId); if (request.state) entry.fields['System.State'] = request.state; if (request.iterationPath) entry.fields['System.IterationPath'] = request.iterationPath; entry.rev += 1; return {} }
    if (request.operation === 'update-time-writing-effort') { const entry = world.get(request.workItemId); if (request.planHours != null) entry.fields['Microsoft.VSTS.Scheduling.OriginalEstimate'] = request.planHours; if (request.actualHours != null) entry.fields['Microsoft.VSTS.Scheduling.CompletedWork'] = request.actualHours; entry.rev += 1; return structuredClone(entry) }
    throw new Error(`unexpected ${request.operation}`)
  }
  return { transport, calls }
}
const notConfirmed = (id) => (request) => { if (request.operation === 'update-work-item' && request.workItemId === id) throw new Error(`The update of #${id} could not be confirmed. Check it in Azure DevOps before retrying.`) }
// What the fake Azure DevOps was asked: "PATCH 11", "GET 11", "QUERY children of 10".
const asked = (calls) => calls.map((call) => call.operation === 'items' ? `GET ${call.ids.join(',')}` : call.operation === 'query' ? `QUERY children of ${/\[System\.Parent\] = (\d+)/.exec(call.query)[1]}` : `PATCH ${call.workItemId}`)

// The page after a fetch: the loaded Time Writing data, applyWorkItems (merge by ID + one audit entry, as
// useAzureWorkspace does with mergeAzureWorkItems) and refresh (the new fetch of the Time Writing connection).
async function opened(fail) {
  const world = newWorld(), setup = fakeAzure(world)
  const loaded = await readAzureWorkItems(config, 'pat', [...world.keys()], setup.transport)
  const azure = fakeAzure(world, fail)
  const page = {
    world, loaded, items: loaded, audits: [], refreshes: 0, calls: azure.calls, transport: azure.transport,
    write: (c, p, id, update, _transport, seen) => updateAzureWorkItem(c, p, id, update, azure.transport, seen),
    applyWorkItems: (incoming, action) => { if (!incoming.length) return; page.items = mergeAzureWorkItems(page.items, incoming); page.audits.push(`${action}: ${incoming.map((item) => `#${item.id}`).join(', ')}`) },
    refresh: async () => { page.refreshes += 1 },
    item: (id) => page.items.find((entry) => entry.id === id),
  }
  return page
}
// My Tasks [Board] Set to Active / Close of one item and a Sprint check state check (MyWorkPage finish, SprintCheckPage applyState).
async function changeState(page, id, state, confirm = () => true) {
  const outcome = { failed: 0, others: 0 }
  try {
    const updated = await page.write(config, 'pat', id, { state }); page.applyWorkItems([updated], 'Close item')
    if (state === 'Active') { try { const feature = await activateFeatureOf(config, 'pat', page.items, updated, page.write); if (feature) { outcome.others += 1; page.applyWorkItems([feature], 'Set Active') } } catch { outcome.failed += 1 } }
    if (state === 'Closed') { const related = await closeRelated(config, 'pat', page.items, updated, confirm, page.write); outcome.others += related.closed.length; outcome.failed += related.failed.length; page.applyWorkItems(related.closed, 'Close item') }
    if (fetchAfterSave(outcome)) await page.refresh()
  } catch { outcome.failed += 1; if (fetchAfterSave(outcome)) await page.refresh() }
  return outcome
}
// Sprint check: Move to the current Sprint, and Move Time Writing items to the current Sprint (Iteration Path only).
async function moveAll(page, ids, target) {
  const updated = [], failed = []
  for (const id of ids) { try { updated.push(await page.write(config, 'pat', id, { iterationPath: target })) } catch (failure) { failed.push(`#${id}: ${failure.message}`) } }
  page.applyWorkItems(updated, 'Move to current sprint')
  if (fetchAfterSave({ failed: failed.length })) await page.refresh()
  return { updated, failed }
}
// Time Writing Save of the hours of one existing Task (useAzureWorkspace saveTimeWritingEffort, then MyActivitiesPage).
async function saveHours(page, id, plan, actual, added = 0) {
  const failed = []
  let others = 0, unconfirmed = 0
  try {
    const updated = await updateAzureTimeWritingEffort(config, 'pat', id, plan, actual, false, page.transport)
    const titles = await syncTitlesAfterSave(config, 'pat', page.items, updated, page.transport)
    const hours = await activateAfterHours(config, 'pat', page.items, updated, page.write)
    const saved = hours.activated.find((entry) => entry.id === updated.id) ?? updated
    const changed = [saved, ...hours.activated.filter((entry) => entry.id !== updated.id), ...titles.renamed]
    page.applyWorkItems(changed, 'Update Azure effort')
    others += changed.length - 1; unconfirmed += hours.failed.length + (titles.failed ? 1 : 0)
  } catch (failure) { failed.push(`#${id}: ${failure.message}`) }
  const outcome = { created: added, others, failed: failed.length + unconfirmed }
  if (fetchAfterSave(outcome)) await page.refresh()
  return outcome
}
// Only the items named changed in the loaded data; every other item is the very object that was loaded.
function onlyChanged(page, ids) {
  assert.deepEqual(page.items.map((item) => item.id), page.loaded.map((item) => item.id), 'no item added, dropped or reordered')
  assert.deepEqual(page.items.filter((item, index) => item !== page.loaded[index]).map((item) => item.id), ids)
  assert.equal(new Set(page.items.map((item) => item.key)).size, page.items.length)
}
const myWork = source('src/pages/MyWorkPage.tsx'), sprintCheck = source('src/pages/SprintCheckPage.tsx'), activities = source('src/pages/MyActivitiesPage.tsx'), moveTimeWriting = source('src/components/MoveTimeWritingItems.tsx'), editor = source('src/components/WorkItemEditor.tsx'), hook = source('src/useAzureWorkspace.ts')
const guardedRefresh = /if \(fetchAfterSave\(([^\n]*?)\)\) (?:\{ (?:note|progress)\([^\n]*?\); await azure\.refresh\(\) \}|void azure\.refresh\(\))/g

test('SPD-09: each merge-only save merges the items read back by ID and does not fetch the Time Writing connection again (TC-SPD-07)', async () => {
  // (1) My Tasks [Board], (3) Sprint check — a New User Story set to Active whose Feature is already Active.
  const active = await opened()
  assert.deepEqual(await changeState(active, 11, 'Active'), { failed: 0, others: 0 })
  assert.deepEqual(asked(active.calls), ['GET 11', 'PATCH 11', 'GET 11'], 'the write and the read-back of the one item, nothing else')
  assert.deepEqual([active.calls[1].state, active.calls[1].iterationPath], ['Active', undefined], 'only the State is written')
  assert.equal(active.refreshes, 0)
  assert.equal(active.item(11).state, 'Active'); onlyChanged(active, [11])
  assert.deepEqual(active.audits, ['Close item: #11'], 'one audit entry, as before')
  // Close of one item with nothing related to close (other stories of the Feature are still open; a Task has none).
  const closed = await opened()
  assert.deepEqual(await changeState(closed, 12, 'Closed', () => { throw new Error('no question is asked') }), { failed: 0, others: 0 })
  assert.deepEqual(await changeState(closed, 16, 'Closed'), { failed: 0, others: 0 })
  assert.deepEqual(asked(closed.calls), ['GET 12', 'PATCH 12', 'GET 12', 'GET 16', 'PATCH 16', 'GET 16'])
  assert.equal(closed.refreshes, 0); onlyChanged(closed, [12, 16])
  assert.deepEqual([closed.item(12).state, closed.item(16).state], ['Closed', 'Closed'])
  // The follow-up question refused: nothing else was written, so nothing is fetched again.
  const refused = await opened()
  assert.deepEqual(await changeState(refused, 31, 'Closed', () => false), { failed: 0, others: 0 })
  assert.deepEqual(asked(refused.calls), ['GET 31', 'PATCH 31', 'GET 31']); assert.equal(refused.refreshes, 0)

  // (3) Sprint check — Move Feature to <PI>: only the Feature's Iteration Path.
  const pi = await opened()
  const feature = await pi.write(config, 'pat', 10, { iterationPath: 'Quality\\PI 2026.4' }); pi.applyWorkItems([feature], 'State check')
  assert.deepEqual(asked(pi.calls), ['GET 10', 'PATCH 10', 'GET 10']); assert.deepEqual([pi.calls[1].state, pi.calls[1].iterationPath], [undefined, 'Quality\\PI 2026.4'])
  assert.deepEqual([pi.item(10).iterationPath, pi.item(10).state], ['Quality\\PI 2026.4', 'Active']); onlyChanged(pi, [10])

  // (4) Sprint check — Move to the current Sprint, Move Time Writing items: every move confirmed.
  const moved = await opened()
  const result = await moveAll(moved, [12, 16, 13], 'Quality\\PI 2026.4\\Sprint 2')
  assert.deepEqual([result.updated.length, result.failed.length], [3, 0])
  assert.deepEqual(asked(moved.calls), ['GET 12', 'PATCH 12', 'GET 12', 'GET 16', 'PATCH 16', 'GET 16', 'GET 13', 'PATCH 13', 'GET 13'])
  assert.equal(moved.refreshes, 0); onlyChanged(moved, [12, 13, 16])
  assert.ok([12, 13, 16].every((id) => moved.item(id).iterationPath === 'Quality\\PI 2026.4\\Sprint 2'))
  assert.deepEqual(moved.audits, ['Move to current sprint: #12, #16, #13'])

  // (5) Time Writing — the hours of a public holiday: the Task is read, written, and merged as it was read back.
  const holiday = await opened()
  const task = await updateAzureTimeWritingEffort(config, 'pat', 14, 16, undefined, false, holiday.transport); holiday.applyWorkItems([task], 'Update Azure effort')
  assert.deepEqual(asked(holiday.calls), ['GET 14', 'PATCH 14']); assert.equal(holiday.calls[1].operation, 'update-time-writing-effort')
  assert.equal(holiday.item(14).originalEstimate, 16); onlyChanged(holiday, [14])

  // (6) Time Writing — Save of the hours of an existing Task: its Task and story are Active, no title is stale.
  const hours = await opened()
  assert.deepEqual(await saveHours(hours, 14, undefined, 6.5), { created: 0, others: 0, failed: 0 })
  assert.equal(hours.refreshes, 0); onlyChanged(hours, [14])
  assert.deepEqual([hours.item(14).completedWork, hours.item(14).originalEstimate], [6.5, 8])
  assert.deepEqual(hours.calls.filter((call) => call.operation.startsWith('update')).map((call) => [call.operation, call.workItemId]), [['update-time-writing-effort', 14]], 'one write')

  // Merged by ID: the item read back replaces the loaded one in its place; an item not loaded yet is added; an empty
  // list changes nothing; the loaded list itself is never changed.
  const list = (await opened()).loaded, copy = [...list]
  const replaced = mergeAzureWorkItems(list, [{ ...list[3], title: 'Changed' }])
  assert.deepEqual(replaced.map((item) => item.id), list.map((item) => item.id)); assert.equal(replaced[3].title, 'Changed')
  assert.ok(replaced.every((item, index) => index === 3 || item === list[index]))
  assert.deepEqual(mergeAzureWorkItems(list, [{ ...list[3], id: 999, key: `${list[3].key}9` }]).map((item) => item.id), [...list.map((item) => item.id), 999])
  assert.deepEqual(mergeAzureWorkItems(list, []), list); assert.deepEqual(list, copy)

  // The decision: nothing failed, nothing else changed, nothing created — no fetch (missing parts count as 0).
  for (const outcome of [{}, { failed: 0 }, { failed: 0, others: 0 }, { created: 0, others: 0, failed: 0 }]) assert.equal(fetchAfterSave(outcome), false, JSON.stringify(outcome))

  // --- The pages ---
  // azure.applyWorkItems merges by ID into the saved data with one audit entry and fetches nothing.
  const apply = between(hook, 'function applyWorkItems(', 'async function saveTimeWritingEffort(')
  assert.match(apply, /draft\.azureWorkItems = mergeAzureWorkItems\(draft\.azureWorkItems \?\? \[\], incoming\)/)
  assert.equal(count(apply, 'draft.audits.unshift('), 1)
  assert.doesNotMatch(apply, /refresh\(|fetchConnection|fetchAzureWorkItems|runWorkItemQuery|requestAzure|transport/)
  // (1) My Tasks [Board] finish and (3) Sprint check applyState: the item read back is merged, then the refresh only
  // when fetchAfterSave(outcome) — "Refreshing data…" is said only with it.
  const finish = between(myWork, 'async function finish(', 'finally { setBusy(\'\') }'), applyState = between(sprintCheck, 'async function applyState(', 'finally { setBusy(\'\') }')
  for (const [name, body] of [['My Tasks [Board]', finish], ['Sprint check', applyState]]) {
    assert.match(body, /const outcome = \{ failed: 0, others: 0 \}/, name)
    assert.match(body, /const updated = await updateAzureWorkItem\(config, pat, item\.id, \{ state \}, undefined, item\); azure\.applyWorkItems\(\[updated\], /, name)
    assert.equal(count(body, 'azure.refresh()'), count(body, "if (fetchAfterSave(outcome)) { note({ tone: 'info', text: 'Refreshing data…' }); await azure.refresh() }"), `${name}: every refresh is behind fetchAfterSave(outcome)`)
    assert.equal(count(body, 'Refreshing data…'), count(body, 'azure.refresh()'), name)
    assert.ok(count(body, 'azure.refresh()') >= 1, name)
  }
  // (2) The Edit form: the page fetches again only on the outcome the form reports.
  assert.ok(myWork.includes('onDone={(text, _item, outcome) => { note({ tone: \'success\', text }); if (fetchAfterSave(outcome)) void azure.refresh() }}'))
  assert.match(between(myWork, '<WorkItemEditor ', '<StoryEditor '), /onUpdated=\{azure\.featureCreated\}/, 'the items the form read back are merged')
  // (3) Move Feature to <PI>: merged, never a refresh.
  const moveToPi = between(sprintCheck, 'async function moveToPi(', 'finally { setBusy(\'\') }')
  assert.match(moveToPi, /const updated = await updateAzureWorkItem\(config, pat, item\.id, \{ iterationPath: pi \}, undefined, item\); azure\.applyWorkItems\(\[updated\], /)
  assert.doesNotMatch(moveToPi, /Refreshing data…/)
  // (4) Both moves: merged, the refresh only on a failed move.
  const moveSprint = between(sprintCheck, "runInBackground('bulk:move'", 'return { text, failed: failed.length > 0 }'), moveTw = between(moveTimeWriting, "runInBackground('bulk:move-time-writing'", 'return { text, failed: failed.length > 0 }')
  assert.match(moveSprint, /azure\.applyWorkItems\(updated, 'Move to current sprint'/); assert.match(moveTw, /if \(moved\.length\) azure\.applyWorkItems\(moved, 'Move Time Writing items'/)
  for (const body of [moveSprint, moveTw]) {
    assert.equal(count(body, 'azure.refresh()'), 1)
    assert.ok(body.includes("if (fetchAfterSave({ failed: failed.length })) { progress('Refreshing the backlog…'); await azure.refresh() }"))
    assert.match(body, /await updateAzureWorkItem\(config, pat, item\.id, \{ iterationPath: (?:target|to) \}, undefined, (?:item|fresh)\)/, 'only the Iteration Path is written')
  }
  // (5) The holiday hours: merged, no refresh in that job.
  const holidayJob = between(activities, 'runInBackground(\'activities:save\', `Holiday ', 'return { text, failed: false }')
  assert.match(holidayJob, /const updated = await updateAzureTimeWritingEffort\(config, pat, entry\.id, effort\.plan, effort\.actual, false, undefined, undefined, azure\.items\.find\(\(item\) => item\.id === entry\.id\)\); azure\.applyWorkItems\(\[updated\], 'Update Azure effort'/)
  // Nothing is fetched again on the success path: the only refresh of the job is inside its catch (SPD-10).
  const holidayCatch = holidayJob.slice(holidayJob.indexOf('catch (failure) {'), holidayJob.indexOf('const text = `${entry.name} (#${entry.id}) is now'))
  assert.ok(holidayCatch.startsWith('catch (failure) {') && holidayCatch.includes('return { text, failed: true }'), 'the failure path returns before the success path')
  assert.doesNotMatch(holidayJob.replace(holidayCatch, ''), /azure\.refresh\(\)|Refreshing/)
  // (6) Save: one refresh, behind the outcome of the whole save.
  const save = between(activities, 'runInBackground(\'activities:save\', `Save ${chosen.length + changed.length}', 'return { text, failed: problems }')
  assert.equal(count(save, 'azure.refresh()'), 1)
  assert.ok(save.includes("if (fetchAfterSave({ created: chosen.length, others, failed: failed.length + unconfirmed })) { progress('Refreshing your work…'); await azure.refresh() }"))
  assert.match(save, /others \+= result\.others; unconfirmed \+= result\.failed/)
  const saveEffort = between(hook, 'async function saveTimeWritingEffort(', '// Connection sets:')
  assert.match(saveEffort, /draft\.azureWorkItems = mergeAzureWorkItems\(draft\.azureWorkItems \?\? \[\], changed\)/)
  assert.match(saveEffort, /others: changed\.length - 1, failed: hours\.failed\.length \+ \(titles\.failed \? 1 : 0\)/)
  assert.doesNotMatch(saveEffort, /refresh\(|fetchConnection/)
  // Each of the six kinds of save decides with fetchAfterSave.
  assert.deepEqual([myWork, sprintCheck, moveTimeWriting, activities].map((text) => (text.match(guardedRefresh) ?? []).length), [3, 3, 1, 1])
})

test('SPD-10: each save that changes more than its item still fetches the Time Writing connection again (TC-SPD-08)', async () => {
  // A User Story set to Active whose Feature is New: the Feature is set to Active with it (ATM-28).
  const started = await opened()
  assert.deepEqual(await changeState(started, 21, 'Active'), { failed: 0, others: 1 })
  assert.deepEqual(asked(started.calls), ['GET 21', 'PATCH 21', 'GET 21', 'GET 20', 'PATCH 20', 'GET 20'])
  assert.equal(started.refreshes, 1, 'fetched again'); onlyChanged(started, [20, 21])
  assert.deepEqual([started.item(20).state, started.item(21).state], ['Active', 'Active'], 'both are merged before the refresh')
  // The last open User Story closed and its Feature closed with it (the follow-up confirmed).
  const last = await opened()
  assert.deepEqual(await changeState(last, 31, 'Closed', () => true), { failed: 0, others: 1 })
  assert.equal(last.refreshes, 1); assert.deepEqual([last.item(30).state, last.item(31).state], ['Closed', 'Closed'])
  // A Feature closed with its open stories: one refresh for the whole save.
  const tree = await opened()
  const closedTree = await changeState(tree, 20, 'Closed', () => true)
  assert.ok(closedTree.others >= 1); assert.equal(tree.refreshes, 1)
  // Time Writing Save: hours on a New month Task whose Time Writing story is New too — the story is set to Active
  // with it (ACT-24, ACT-25): another item changed, so the refresh stays.
  const hours = await opened()
  assert.deepEqual(await saveHours(hours, 44, 8, undefined), { created: 0, others: 1, failed: 0 })
  assert.equal(hours.refreshes, 1); assert.deepEqual([hours.item(43).state, hours.item(44).state], ['Active', 'Active'])
  // Time Writing Save with an activity added (a created Task), also when the hours of the others were only saved.
  const added = await opened()
  assert.deepEqual(await saveHours(added, 14, 4, undefined, 1), { created: 1, others: 0, failed: 0 })
  assert.equal(added.refreshes, 1)

  // The decision: any other item changed or any item created — fetch again, whatever the rest.
  for (const outcome of [{ others: 1 }, { created: 1 }, { failed: 0, others: 3 }, { created: 2, others: 0, failed: 0 }, { others: 1, created: 1 }]) assert.equal(fetchAfterSave(outcome), true, JSON.stringify(outcome))

  // --- The pages ---
  // The close pop-up (BKL-39 / BKL-42 / BKL-43) on My Tasks [Board] and Sprint check: always the full refresh.
  for (const [name, text] of [['My Tasks [Board]', myWork], ['Sprint check', sprintCheck]]) {
    const body = between(text, 'async function closeSelected(', 'finally { setBusy(\'\') }')
    assert.ok(body.includes("note({ tone: 'info', text: 'Refreshing data…' }); await azure.refresh()"), name)
    assert.doesNotMatch(body, /fetchAfterSave/, `${name}: not behind a condition`)
    assert.match(body, /const result = await closeChosen\(config, pat, selection\)/, name)
  }
  // A state change counts the Feature set to Active and the related items closed as other items.
  const finish = between(myWork, 'async function finish(', 'finally { setBusy(\'\') }'), applyState = between(sprintCheck, 'async function applyState(', 'finally { setBusy(\'\') }')
  for (const [name, body] of [['My Tasks [Board]', finish], ['Sprint check', applyState]]) {
    assert.match(body, /if \(feature\) \{ outcome\.others \+= 1; azure\.applyWorkItems\(\[feature\], /, name)
    assert.match(body, /outcome\.others \+= (?:related|result)\.closed\.length; outcome\.failed \+= (?:related|result)\.failed\.length/, name)
  }
  // The Edit form reports every other item it changed: User Stories moved, the Feature set to Active, items set to
  // Active by hours, Time Writing titles renamed.
  assert.ok(editor.includes('onDone?.(text, current, { failed: failed.length + (titles.failed ? 1 : 0), others: moved.length + (activated ? 1 : 0) + hours.activated.filter((entry) => entry.id !== updated.id).length + titles.renamed.length })'))
  // ＋ User Story, ＋ New Feature and Complete children (done or partly done): always the full refresh.
  const storyEditor = between(myWork, '<StoryEditor ', '<FeatureEditor '), featureEditor = between(myWork, '<FeatureEditor ', '</Page>')
  assert.match(storyEditor, /onDone=\{\(done\) => \{ note\([^\n]*?\); void azure\.refresh\(\) \}\}/)
  assert.match(featureEditor, /onDone=\{\(done\) => \{ setEditor\(null\); note\([^\n]*?\); void azure\.refresh\(\) \}\}/)
  assert.match(featureEditor, /onPartial=\{\(text\) => \{ setEditor\(null\); note\(\{ tone: 'error', text \}\); void azure\.refresh\(\) \}\}/)
  for (const body of [storyEditor, featureEditor]) assert.doesNotMatch(body, /fetchAfterSave/)
  // Time Writing: a new Task, a new User Story, a Feature added for the month and New Feature always refresh; Save
  // counts every activity added as created.
  for (const [name, from, to] of [['new Task', 'await addTask(config, pat, ', 'const text = `Task #'], ['new User Story', 'await addUserStory(config, pat, ', 'const text = `User Story #'], ['Feature added for the month', 'const result = await ensureMonthTask(config, pat, feature.id, ', 'const text = result.status ===']]) {
    const body = between(activities, from, to)
    assert.equal(count(body, 'await azure.refresh()'), 1, name); assert.doesNotMatch(body, /fetchAfterSave/, name)
  }
  assert.match(activities, /onDone=\{\(done\) => \{ setFeatureOpen\(false\); setMessage\([^\n]*?\); void azure\.refresh\(\) \}\}/)
  assert.match(activities, /onPartial=\{\(text\) => \{ setFeatureOpen\(false\); setMessage\(\{ tone: 'error', text \}\); void azure\.refresh\(\) \}\}/)
  assert.ok(activities.includes('fetchAfterSave({ created: chosen.length, others, failed: failed.length + unconfirmed })'), 'an activity added counts as created, also when it ended partly done')
})

test('SPD-10: a write that failed or could not be confirmed fetches again (TC-SPD-08)', async () => {
  // Move to the current Sprint: the second of two moves cannot be confirmed — fetched again, though one was confirmed.
  const moved = await opened(notConfirmed(16))
  const result = await moveAll(moved, [12, 16], 'Quality\\PI 2026.4\\Sprint 2')
  assert.deepEqual([result.updated.map((item) => item.id), result.failed], [[12], ['#16: The update of #16 could not be confirmed. Check it in Azure DevOps before retrying.']])
  assert.equal(moved.refreshes, 1); onlyChanged(moved, [12])
  assert.equal(moved.item(16).iterationPath, 'Quality\\PI 2026.3\\Sprint 6', 'the item whose write was not confirmed is not merged')
  // A write Azure DevOps accepted but did not apply (the read-back shows the old value) is a failed write.
  const stubborn = await opened((request) => request.operation === 'update-work-item' && request.workItemId === 12 ? {} : undefined)
  const ignored = await moveAll(stubborn, [12], 'Quality\\PI 2026.4\\Sprint 2')
  assert.equal(ignored.failed.length, 1); assert.equal(stubborn.refreshes, 1); onlyChanged(stubborn, [])
  // … and one that cannot be read back.
  const unread = await opened((request) => request.operation === 'items' && request.ids[0] === 12 ? { value: [] } : undefined)
  assert.match((await moveAll(unread, [12], 'Quality\\PI 2026.4\\Sprint 2')).failed[0], /could not be read/); assert.equal(unread.refreshes, 1)

  // The story is Active, its Feature could not be set to Active: fetched again.
  const feature = await opened(notConfirmed(20))
  assert.deepEqual(await changeState(feature, 21, 'Active'), { failed: 1, others: 0 })
  assert.equal(feature.refreshes, 1); onlyChanged(feature, [21])
  // The write of the one item itself could not be confirmed (it may have reached Azure DevOps): fetched again, nothing merged.
  const own = await opened(notConfirmed(11))
  assert.deepEqual(await changeState(own, 11, 'Active'), { failed: 1, others: 0 })
  assert.deepEqual(asked(own.calls), ['GET 11', 'PATCH 11']); assert.equal(own.refreshes, 1); onlyChanged(own, []); assert.deepEqual(own.audits, [])
  // The story is Closed, the Feature that should close with it could not be: fetched again.
  const related = await opened(notConfirmed(30))
  assert.deepEqual(await changeState(related, 31, 'Closed', () => true), { failed: 1, others: 0 })
  assert.equal(related.refreshes, 1)
  // Time Writing Save: the hours are saved, the Time Writing story could not be set to Active.
  const hours = await opened(notConfirmed(43))
  const saved = await saveHours(hours, 44, 8, undefined)
  assert.equal(saved.failed, 1); assert.equal(hours.refreshes, 1); assert.equal(hours.item(44).originalEstimate, 8)
  // … the title check of the save failed (the Feature's children could not be read).
  const titles = await opened((request) => request.operation === 'query' ? {} : undefined)
  assert.deepEqual(await saveHours(titles, 14, 4, undefined), { created: 0, others: 0, failed: 1 }); assert.equal(titles.refreshes, 1)
  // … and the hours themselves were not saved.
  const effort = await opened((request) => { if (request.operation === 'update-time-writing-effort') throw new Error('The update of #14 could not be confirmed. Check it in Azure DevOps before retrying.') })
  assert.deepEqual(await saveHours(effort, 14, 4, undefined), { created: 0, others: 0, failed: 1 }); assert.equal(effort.refreshes, 1); onlyChanged(effort, [])

  // The decision: one failed or unconfirmed write is enough, whatever else was confirmed.
  for (const outcome of [{ failed: 1 }, { failed: 1, others: 0, created: 0 }, { failed: 2, others: 5 }]) assert.equal(fetchAfterSave(outcome), true, JSON.stringify(outcome))

  // --- The pages ---
  // The moves count every failed move; Save counts failed saves and writes not confirmed inside a save; the Edit
  // form counts its failed parts and a failed title check.
  assert.ok(between(sprintCheck, "runInBackground('bulk:move'", 'return { text, failed: failed.length > 0 }').includes('catch (failure) { failed.push(`#${item.id}: '))
  assert.ok(between(moveTimeWriting, "runInBackground('bulk:move-time-writing'", 'return { text, failed: failed.length > 0 }').includes('catch (failure) { failed.push(`#${item.id}: '))
  assert.ok(activities.includes('failed: failed.length + unconfirmed })'))
  assert.match(source('src/monthTaskAction.ts'), /Time Writing titles not updated: \$\{[^\n]*?\}\.`, failed: true \}/)
  assert.ok(editor.includes('{ failed: failed.length + (titles.failed ? 1 : 0), others: '))
  // A state change: the Feature that could not be set to Active is a failed write on both pages (Sprint check lets
  // the failure reach its catch, which fetches again on the outcome).
  const finish = between(myWork, 'async function finish(', 'finally { setBusy(\'\') }'), applyState = between(sprintCheck, 'async function applyState(', 'finally { setBusy(\'\') }')
  assert.match(finish, /catch \(failure\) \{ outcome\.failed \+= 1; note\(\{ tone: 'error', text: `The Feature could not be set to Active: /)
  assert.match(applyState, /try \{ const feature = await activateFeatureOf\(config, pat, azure\.items, updated\);[^\n]*catch \(failure\) \{ outcome\.failed \+= 1;[^\n]*The Feature could not be set to Active/)
  // The write of the item itself failed: it is counted first thing in the catch of both pages, which then fetches again.
  for (const [name, body] of [['My Tasks [Board]', finish], ['Sprint check', applyState]]) assert.match(body.slice(body.lastIndexOf('catch (failure) {')), /^catch \(failure\) \{ outcome\.failed \+= 1; note\(\{ tone: 'error', text: `#\$\{item\.id\}: [^\n]*?\}\); if \(fetchAfterSave\(outcome\)\) \{ note\(\{ tone: 'info', text: 'Refreshing data…' \}\); await azure\.refresh\(\) \} \}/, name)

  // "Every save in which a write failed or could not be confirmed, whatever the page": also when the write of the one
  // item itself failed (TC-SPD-08 step 6 — a close the process rejects; an update that could not be confirmed may have
  // reached Azure DevOps). The failure path of each single-item save must fetch again.
  const failurePath = (body) => body.slice(body.lastIndexOf('catch (failure) {'))
  // Move Feature to <PI> and the holiday hours have one write: their catch fetches again without a condition.
  const piCatch = failurePath(between(sprintCheck, 'async function moveToPi(', 'finally { setBusy(\'\') }'))
  assert.match(piCatch, /^catch \(failure\) \{ note\(\{ tone: 'error', [^\n]*?\}\); await azure\.refresh\(\) \}/); assert.doesNotMatch(piCatch, /fetchAfterSave/)
  const holidayCatch = failurePath(between(activities, 'runInBackground(\'activities:save\', `Holiday ', 'const text = `${entry.name} (#${entry.id}) is now'))
  assert.match(holidayCatch, /setMessage\(\{ tone: 'error', text \}\); progress\('Refreshing your work…'\); await azure\.refresh\(\); return \{ text, failed: true \}/); assert.doesNotMatch(holidayCatch, /fetchAfterSave/)
})
