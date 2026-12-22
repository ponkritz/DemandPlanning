import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { alsoUsedBy, canChangeSetting, changeSettingLabel, countedStreams, fixedCountsStream, insightSettings, itemSettingFor, itemSettings, pageSettingLists, settingsCatalogue, settingsEyebrow, settingTitle } from '../src/pageSettings.ts'
import { applyCapacityPart, capacityPartFields, capacityPartProblem, capacityParts, capacityPartValues, mergeThresholdGroups, settingValueText, thresholdFieldsOf, thresholdProblems, thresholdSave } from '../src/settingSaves.ts'
import { normalizeCapacitySettings } from '../src/capacity.ts'
import { defaultInsightThresholds, thresholdFields } from '../src/insightThresholds.ts'
import { defaultPolicy } from '../src/access.ts'
import { countStreams } from '../src/releaseSource.ts'

// SET-46…SET-54: targeted settings — the catalogue of shared settings (one definition, one editor each), the item ⚙s
// per page, who sees which ⚙, and the per-setting saves (a save writes only that setting). Synthetic data only.
const roleCan = (role) => { const actions = defaultPolicy().roles[role].actions; return (action) => actions.includes(action) }
const toolOwner = roleCan('Tool Owner'), teamMember = roleCan('Team Member')
const only = (...rights) => (action) => rights.includes(action)

test('SET-47: the catalogue — every setting once, with its name, its shared fields, its Admin place and the rights that change it', () => {
  const ids = Object.keys(settingsCatalogue)
  for (const id of ids) {
    const setting = settingsCatalogue[id]
    assert.equal(setting.id, id)
    assert.ok(setting.label && setting.fields.length && setting.tab && setting.section && setting.scope, `${id}: complete`)
    assert.ok(setting.change.length > 0, `${id}: a right changes it`)
  }
  assert.equal(new Set(ids.map((id) => settingsCatalogue[id].label)).size, ids.length, 'no two settings share a name')
  const rights = Object.fromEntries(ids.map((id) => [settingsCatalogue[id].label, settingsCatalogue[id].change]))
  for (const name of ['Standard deductions', 'Funded hours per day', 'Team Holidays and Training Epic', 'Utilization bands', 'NPRA maximum', 'Calculation profiles']) assert.deepEqual(rights[name], ['capacity.settings'], name)
  assert.deepEqual(rights['Hour classification'], ['capacity.rules'])
  assert.deepEqual(rights['Holidays and common activities'], ['capacity.time'])
  assert.deepEqual(rights['Capacity roles'], ['people.capacityRoles'])
  assert.deepEqual(rights['Month locks'], ['capacity.periods'])
  assert.deepEqual(rights['Release counts'], ['release.counts'])
  assert.deepEqual(rights['Stream mapping'], ['streams.manage', 'streams.options'])
  assert.deepEqual(rights['Release Classification'], ['setup.feature', 'setup.epic'])
  assert.deepEqual(rights['Setup per Epic'], ['setup.feature', 'setup.epic'])
  assert.deepEqual(rights['User Story templates'], ['setup.values'])
  assert.deepEqual(rights['Monthly pack setup'], ['pack.setup'])
  // The eight insights: one setting each, holding the thresholds of that insight only; together every threshold once.
  const groups = Object.keys(insightSettings).map((id) => settingsCatalogue[id].groups)
  assert.deepEqual(groups.flat(), [...new Set(thresholdFields.map((field) => field.group))], 'the insights of insightThresholds.ts, in its order')
  for (const id of Object.keys(insightSettings)) { assert.deepEqual(settingsCatalogue[id].change, ['capacity.rules']); assert.equal(settingsCatalogue[id].label, `Insight thresholds: ${insightSettings[id]}`) }
  assert.deepEqual(settingsCatalogue['thr:monitor'].groups, ['Persistent overload', 'Concentration'], 'one pop-up for the panel that shows both')
  // The shared fields of the five capacity settings do not overlap: a save of one cannot write another's.
  const fields = capacityParts.flatMap((part) => settingsCatalogue[part].fields)
  assert.equal(new Set(fields).size, fields.length)
  assert.deepEqual([...fields].sort(), ['absenceEpicId', 'availableBelow', 'hoursPerDay', 'npraHoursPerMonth', 'overloadedAt', 'teamCapacityDeductions'])
})

test('SET-48…SET-51: the item ⚙ of each tile / panel opens the setting behind it', () => {
  const label = (page, item) => settingsCatalogue[itemSettings[page][item]].label
  assert.deepEqual(Object.entries(itemSettings.activities).map(([item]) => [item, label('activities', item)]), [['capacity', 'Standard deductions'], ['lastDay', 'Month locks'], ['holidays', 'Holidays and common activities']])
  assert.deepEqual(itemSettings.mywork, { tasksMissing: 'absenceEpic' })
  assert.deepEqual(itemSettings.mydash, { planned: 'deductions', utilization: 'bands', openWork: 'absenceEpic' })
  assert.deepEqual(itemSettings.overview, { plannedUtilization: 'bands', unplannedCapacity: 'deductions', health: 'thr:health', forecast: 'thr:forecast', accuracy: 'thr:accuracy', momentum: 'thr:momentum', resilience: 'thr:resilience', unusual: 'thr:unusual', monitor: 'thr:monitor', profileLine: 'profiles' })
  assert.deepEqual(itemSettings.teamcapacity, { deductions: 'deductions', fullCapacity: 'hoursPerDay', holidays: 'sharedTime', pto: 'bucketRules', actual: 'bands',
    health: 'thr:health', forecast: 'thr:forecast', accuracy: 'thr:accuracy', momentum: 'thr:momentum', resilience: 'thr:resilience', unusual: 'thr:unusual', monitor: 'thr:monitor' }, 'CAP-82: the Actual work tile → Utilization bands (with Actuals not completed below); CAP-89: the panels of Team overview’s tabs as there')
  assert.deepEqual(Object.keys(itemSettings), ['activities', 'mywork', 'mydash', 'overview', 'teamcapacity', 'pulse', 'release', 'risks', 'improvements', 'initiatives'], 'no item ⚙ of the removed Planning Overview and Capacity vs Actual (NAV-56)')
  assert.deepEqual(itemSettings.pulse, { releases: 'counts', pack: 'pack', npra: 'npra' })
  assert.deepEqual(itemSettings.release, { counts: 'counts' })
  // Every item ⚙ of a page opens a setting the page ⚙ lists too (thr:monitor: its two insights) — one click either way.
  for (const [page, items] of Object.entries(itemSettings)) for (const id of Object.values(items)) {
    const listed = id === 'thr:monitor' ? ['thr:persistent', 'thr:concentration'] : [id]
    for (const entry of listed) assert.ok(pageSettingLists[page].includes(entry), `${page}: ${entry} is in the page ⚙ list`)
  }
  assert.equal(changeSettingLabel('deductions'), 'Change Standard deductions')
  assert.equal(changeSettingLabel('counts', 'DP'), 'Change Release counts of Digital Platform', 'a row of a table names its stream')
  assert.equal(settingTitle('thr:health'), 'Insight thresholds: Plan health')
  assert.equal(settingsEyebrow('Time Writing'), 'SETTINGS · TIME WRITING')
})

test('SET-53: an item ⚙ only with a right that changes its setting; none without a role; streams without the setting have none', () => {
  for (const [page, items] of Object.entries(itemSettings)) for (const item of Object.keys(items)) {
    const stream = page === 'release' || item === 'releases' ? 'DP' : undefined
    assert.equal(itemSettingFor(page, item, toolOwner, stream)?.id, items[item], `${page} · ${item}: a Tool Owner`)
    assert.equal(itemSettingFor(page, item, teamMember, stream), null, `${page} · ${item}: not a Team Member`)
    assert.equal(itemSettingFor(page, item, () => false, stream), null, `${page} · ${item}: not without a loaded roles file`)
  }
  // The right of THAT setting decides, not a right of its Admin section's neighbour.
  assert.equal(itemSettingFor('teamcapacity', 'holidays', only('capacity.time'))?.label, 'Holidays and common activities')
  assert.equal(itemSettingFor('teamcapacity', 'holidays', only('capacity.rules')), null)
  assert.equal(itemSettingFor('teamcapacity', 'pto', only('capacity.rules'))?.label, 'Hour classification')
  assert.equal(itemSettingFor('teamcapacity', 'deductions', only('people.capacityRoles')), null, 'Capacity roles is another setting of the same Admin section')
  assert.equal(itemSettingFor('activities', 'lastDay', only('capacity.periods'))?.label, 'Month locks')
  assert.equal(itemSettingFor('activities', 'capacity', only('capacity.periods')), null)
  // An item the page does not have, and a page without settings: nothing.
  assert.equal(itemSettingFor('mywork', 'capacity', toolOwner), null)
  assert.equal(itemSettingFor(null, 'capacity', toolOwner), null)
  // Release counts exist for CP, DP and IOCC only — on a Release Details page and on a row of Pulse Check.
  for (const stream of ['CP', 'DP', 'IOCC']) { assert.ok(itemSettingFor('release', 'counts', toolOwner, stream)); assert.ok(itemSettingFor('pulse', 'releases', toolOwner, stream)) }
  for (const stream of ['Content', 'S&S IT', 'Tool Validations']) { assert.equal(itemSettingFor('release', 'counts', toolOwner, stream), null, stream); assert.equal(itemSettingFor('pulse', 'releases', toolOwner, stream), null, stream) }
  assert.equal(itemSettingFor('release', 'counts', toolOwner), null, 'a Release Details page needs its stream')
  assert.equal(canChangeSetting('releaseClass', toolOwner, 'release', 'CP'), false)
  assert.equal(canChangeSetting('mapping', only('streams.options'), 'release', 'CP'), true, 'the Epics to match Features in')
})

test('SET-46: "Also used by" names the other pages whose list has the setting', () => {
  assert.equal(alsoUsedBy('deductions', 'activities'), 'Also used by My dashboard, Team overview and Team Capacity.')
  assert.equal(alsoUsedBy('locks', 'activities'), '', 'used on Time Writing only')
  assert.equal(alsoUsedBy('pack', 'pulse'), '')
  assert.equal(alsoUsedBy('counts', 'pulse'), 'Also used by Team overview, Team Capacity and the Release Details pages.', 'CAP-89: the Delivery tile on Team Capacity too')
  assert.equal(alsoUsedBy('thr:monitor', 'overview'), 'Also used by Team Capacity.', 'CAP-89: the Workload tab shows the panel too')
  assert.equal(alsoUsedBy('absenceEpic', 'mywork'), 'Also used by Time Writing, My dashboard and Team Capacity.')
})

// A saved setup with every other shared setting set, to see that a save of one part keeps them (KB-41).
const saved = () => normalizeCapacitySettings({
  absenceEpicId: 4242, hoursPerDay: 7.5, overloadedAt: 110, availableBelow: 70, npraHoursPerMonth: 12, teamCapacityDeductions: { travel: 4, breaks: 6, meetings: 8 },
  planLockDay: 7, actualsLockDay: 3, monthLocks: { '2026-11': { planOn: '2026-11-09', actualsLocked: true, reason: 'Close of the month' } },
  sharedTime: [{ id: 's1', title: 'Team day', scope: 'everyone', kind: 'holiday', date: '2026-11-12', hours: 8 }],
  insightThresholds: { ...defaultInsightThresholds, forecastOnTrack: 15, healthGreen: 80, healthAmber: 60 },
  capacityRoles: { excludedResourceRoles: ['Lead'], excludedAccessRoles: ['People Manager'] }, defaultProfileId: 'old', standardHours: [{ id: 'a', label: 'Meetings', hours: 10 }],
})
const partInput = { deductions: { capacityTravel: '3', capacityBreaks: '1.5', capacityMeetings: '0.5' }, hoursPerDay: { hoursPerDay: '8' }, absenceEpic: { absenceEpicId: '5151' }, bands: { overloadedAt: '105', availableBelow: '75' }, npra: { npraHoursPerMonth: '0' } }

test('SET-47: a save of one capacity setting writes only its fields and keeps every other shared setting (KB-41)', () => {
  for (const part of capacityParts) {
    const before = saved()
    const { settings, detail } = applyCapacityPart(before, part, partInput[part])
    const own = settingsCatalogue[part].fields
    for (const key of new Set([...Object.keys(before), ...Object.keys(settings)])) {
      if (own.includes(key)) assert.notDeepEqual(settings[key], before[key], `${part}: ${key} is written`)
      else assert.deepEqual(settings[key], before[key], `${part}: ${key} is kept`)
    }
    assert.ok(detail.startsWith(part === 'deductions' ? 'Standard deductions per person per month' : settingsCatalogue[part].label), `${part}: the Changes entry names the setting — ${detail}`)
    assert.deepEqual(before, saved(), 'the saved settings object is not changed in place')
  }
  assert.deepEqual(applyCapacityPart(saved(), 'deductions', partInput.deductions).settings.teamCapacityDeductions, { travel: 3, breaks: 1.5, meetings: 0.5 })
  assert.equal(applyCapacityPart(saved(), 'deductions', partInput.deductions).detail, 'Standard deductions per person per month: travel 3h, breaks 1.5h, meetings 0.5h')
  assert.equal(applyCapacityPart(saved(), 'bands', partInput.bands).detail, 'Utilization bands: overloaded above 105%, has capacity below 75%; planning not completed below 50% of available; actuals not completed below 50% of plan')
  assert.equal(applyCapacityPart(saved(), 'npra', partInput.npra).settings.npraHoursPerMonth, 0, '0 = no maximum')
  // Nothing saved before (a fresh install): the part is written onto the built-in values.
  assert.equal(applyCapacityPart(undefined, 'hoursPerDay', { hoursPerDay: 6 }).settings.hoursPerDay, 6)
  // A field of another setting sent along (a crafted form) is ignored.
  const crafted = applyCapacityPart(saved(), 'hoursPerDay', { hoursPerDay: '8', overloadedAt: '1', planLockDay: '28', teamCapacityDeductions: { travel: 99 } }).settings
  assert.equal(crafted.overloadedAt, 110); assert.equal(crafted.planLockDay, 7); assert.equal(crafted.teamCapacityDeductions.travel, 4)
})

test('SET-47: a value that cannot be saved is refused with the reason — never replaced by a built-in default', () => {
  assert.equal(capacityPartProblem('deductions', partInput.deductions), '')
  assert.match(capacityPartProblem('deductions', { capacityTravel: '', capacityBreaks: '1', capacityMeetings: '1' }), /Travel/)
  assert.match(capacityPartProblem('deductions', { capacityTravel: '-1', capacityBreaks: '1', capacityMeetings: '1' }), /Travel/)
  assert.match(capacityPartProblem('hoursPerDay', { hoursPerDay: '0' }), /Funded hours per day/)
  assert.match(capacityPartProblem('absenceEpic', { absenceEpicId: '12.5' }), /whole number/)
  assert.match(capacityPartProblem('absenceEpic', { absenceEpicId: 'abc' }), /Epic/)
  assert.equal(capacityPartProblem('bands', { overloadedAt: '100', availableBelow: '100' }), 'Has capacity below must be lower than Overloaded above.')
  assert.throws(() => applyCapacityPart(saved(), 'bands', { overloadedAt: '80', availableBelow: '90' }), /lower than/)
  assert.throws(() => applyCapacityPart(saved(), 'npra', {}), /NPRA/)
  // The editor starts from the saved values, by field name.
  assert.deepEqual(capacityPartValues('deductions', saved()), { capacityTravel: 4, capacityBreaks: 6, capacityMeetings: 8 })
  assert.deepEqual(capacityPartValues('bands', saved()), { overloadedAt: 110, availableBelow: 70, planningNotCompletedBelow: 50, actualsNotUpdatedBelow: 50 })
  for (const part of capacityParts) assert.deepEqual(Object.keys(capacityPartValues(part, saved())), capacityPartFields[part].fields.map((field) => field.name), part)
})

test('SET-47: the thresholds of one insight are saved merged with the others', () => {
  const before = saved().insightThresholds
  assert.deepEqual(thresholdFieldsOf(['Plan health']).map((field) => field.key), ['healthGreen', 'healthAmber'])
  assert.equal(thresholdFieldsOf().length, thresholdFields.length)
  const merged = mergeThresholdGroups(before, ['Plan accuracy'], { accuracyReliable: 25, accuracyBias: 12, forecastOnTrack: 99 })
  assert.equal(merged.accuracyReliable, 25); assert.equal(merged.accuracyBias, 12)
  assert.equal(merged.forecastOnTrack, 15, 'a threshold of another insight is kept as saved, even if sent')
  assert.equal(merged.healthGreen, 80)
  const { stored, detail } = thresholdSave(merged, ['Plan accuracy'])
  assert.equal(stored.forecastOnTrack, 15)
  assert.match(detail, /^Insight thresholds \(Plan accuracy\) changed: Plan accuracy Reliable at an error of at most 25 %; Plan accuracy /)
  assert.ok(!detail.includes('Month-end forecast'), 'the Changes entry names the saved insight only')
  // Out of range, and Plan health's amber ≥ green, stop the save.
  assert.deepEqual(thresholdProblems(mergeThresholdGroups(before, ['Plan accuracy'], { accuracyReliable: 0 }), ['Plan accuracy']).wrong, ['accuracyReliable'])
  assert.deepEqual(thresholdProblems(mergeThresholdGroups(before, ['Plan accuracy'], { accuracyReliable: NaN }), ['Plan accuracy']).wrong, ['accuracyReliable'])
  assert.equal(thresholdProblems(mergeThresholdGroups(before, ['Plan health'], { healthGreen: 50, healthAmber: 60 }), ['Plan health']).amberAboveGreen, true)
  // "Use built-in values" of one insight keeps the changed values of the others; all built-in stores nothing.
  const reset = thresholdSave(mergeThresholdGroups(before, ['Month-end forecast'], { forecastOnTrack: defaultInsightThresholds.forecastOnTrack }), ['Month-end forecast'])
  assert.equal(reset.stored.healthGreen, 80); assert.match(reset.detail, /set to the built-in values/)
  assert.equal(thresholdSave(defaultInsightThresholds).stored, undefined)
  assert.match(thresholdSave(defaultInsightThresholds).detail, /^Insight thresholds set to the built-in values: /)
})

test('SET-52: the current value of a setting in short', () => {
  const context = { settings: saved(), month: '2026-11', stream: 'DP', counts: { DP: { '2026-11': { completed: 3 } } } }
  assert.equal(settingValueText('deductions', context), 'Travel 4 h · Breaks 6 h · Meetings 8 h')
  assert.equal(settingValueText('hoursPerDay', context), '7.5 h')
  assert.equal(settingValueText('absenceEpic', context), '#4242')
  assert.equal(settingValueText('bands', context), 'Overloaded above 110% · has capacity below 70% · planning not completed below 50% of available · actuals not completed below 50% of plan')
  assert.equal(settingValueText('npra', context), '12 h per person per month')
  assert.equal(settingValueText('locks', context), 'Plan: last day 2026-11-09 · actuals: 2026-12-03')
  assert.equal(settingValueText('thr:health', context), '80 points · 60 points')
  assert.equal(settingValueText('counts', context), 'Completed 3 · Supported — entered')
  assert.equal(settingValueText('counts', { ...context, month: '2026-10' }), 'None entered')
  assert.equal(settingValueText('counts', { ...context, stream: undefined }), '')
  for (const id of Object.keys(settingsCatalogue)) assert.equal(typeof settingValueText(id, context), 'string', id)
})

test('SET-54: every ⚙ that opens settings shares one class, drawn with the settings-icon tokens only', () => {
  const css = readFileSync(new URL('../src/fresh.css', import.meta.url), 'utf8')
  const rules = css.split('\n').filter((line) => line.includes('.settings-gear'))
  assert.ok(rules.some((line) => line.includes('color:var(--settings-icon)') && line.includes('border-color:var(--settings-icon)')), 'the glyph (and the border) in --settings-icon')
  assert.ok(rules.some((line) => line.includes(':hover') && line.includes('color:var(--settings-icon-hover)') && line.includes('background:var(--settings-icon-soft)')), 'hover / focus: --settings-icon-hover on --settings-icon-soft')
  for (const line of rules.filter((rule) => !rule.trim().startsWith('/*') && !rule.trim().startsWith('@media'))) { assert.ok(line.includes(':not(:disabled)'), `a disabled ⚙ keeps the muted colour: ${line}`); assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(line), 'no hard-coded colour'); assert.deepEqual((line.match(/var\(--[a-z0-9-]+\)/g) ?? []).filter((token) => !/^var\(--settings-icon(-hover|-soft)?\)$/.test(token) && !(line.includes('.page-settings-gear') && token === 'var(--surface)')), [], `only the settings-icon tokens (SET-57: the solid page ⚙ its glyph in --surface): ${line}`) }
  const source = (file) => readFileSync(new URL(`../src/components/${file}`, import.meta.url), 'utf8')
  assert.equal(source('PageSettings.tsx').match(/className="ghost settings-gear /g).length, 2, 'the item ⚙ and the page ⚙')
  assert.match(source('PiFormSetupPanel.tsx'), /className="ghost settings-gear pir-setup-gear"/, '⚙ PI Review Setup')
})

test('SET-51: Release counts fixed to a stream without counts show nothing — never the counts of another stream', () => {
  // One list: the streams with a counts ⚙ are the streams Release counts are kept for (releaseSource.ts).
  assert.deepEqual([...countedStreams], [...countStreams])
  for (const stream of countStreams) assert.equal(fixedCountsStream(stream), stream)
  for (const stream of ['Content', 'S&S IT', 'Tool Validations', 'cp', '', undefined, 'constructor']) assert.equal(fixedCountsStream(stream), null, `${stream}: no editor`)
  // The editor uses it: fixed to such a stream it renders nothing instead of falling back to the first stream.
  const source = readFileSync(new URL('../src/components/ReleaseCounts.tsx', import.meta.url), 'utf8')
  assert.ok(source.includes('if (fixed && !fixedCountsStream(initialStream)) return null'))
  // A Release Details page's ⚙ passes the month its tiles show, as Pulse Check's Releases does.
  assert.ok(readFileSync(new URL('../src/components/ReleasePage.tsx', import.meta.url), 'utf8').includes("gear('counts', { month })"))
})

test('SET-47: the Changes entry of a capacity setting states the value as stored, not rounded', () => {
  const deductions = applyCapacityPart(saved(), 'deductions', { capacityTravel: '1.005', capacityBreaks: '0.333', capacityMeetings: '2' })
  assert.deepEqual(deductions.settings.teamCapacityDeductions, { travel: 1.005, breaks: 0.333, meetings: 2 })
  assert.equal(deductions.detail, 'Standard deductions per person per month: travel 1.005h, breaks 0.333h, meetings 2h')
  const hours = applyCapacityPart(saved(), 'hoursPerDay', { hoursPerDay: '7.625' })
  assert.equal(hours.settings.hoursPerDay, 7.625); assert.equal(hours.detail, 'Funded hours per day: 7.625h')
  const bands = applyCapacityPart(saved(), 'bands', { overloadedAt: '102.125', availableBelow: '79.999' })
  assert.equal(bands.detail, `Utilization bands: overloaded above ${bands.settings.overloadedAt}%, has capacity below ${bands.settings.availableBelow}%; planning not completed below 50% of available; actuals not completed below 50% of plan`)
  assert.equal(bands.detail, 'Utilization bands: overloaded above 102.125%, has capacity below 79.999%; planning not completed below 50% of available; actuals not completed below 50% of plan')
  const npra = applyCapacityPart(saved(), 'npra', { npraHoursPerMonth: '12.345' })
  assert.equal(npra.detail, `NPRA maximum: ${npra.settings.npraHoursPerMonth}h per person per month`)
  assert.equal(applyCapacityPart(saved(), 'absenceEpic', { absenceEpicId: '5151' }).detail, 'Team Holidays and Training Epic: #5151')
})

test('SET-53: an item ⚙ only for the page’s own items — a name inherited from Object.prototype is no item', () => {
  for (const page of Object.keys(itemSettings)) for (const item of ['constructor', 'toString', 'hasOwnProperty', '__proto__', 'valueOf']) {
    assert.equal(itemSettingFor(page, item, toolOwner, 'CP'), null, `${page} · ${item}`)
    assert.equal(itemSettingFor(page, item, () => true, 'CP'), null, `${page} · ${item}: not with every right either`)
  }
  assert.equal(itemSettingFor('teamcapacity', 'deductions', toolOwner)?.id, 'deductions', 'the page’s own items are found as before')
})

test('SET-53: in View as every editor of a ⚙ pop-up is read only — disabled, and its saves write nothing', () => {
  const admin = readFileSync(new URL('../src/pages/AdminPage.tsx', import.meta.url), 'utf8')
  const popUp = admin.slice(admin.indexOf('  if (only) {'), admin.indexOf('  // SET-42: PI Review setup says in one sentence'))
  assert.ok(popUp.includes('<fieldset disabled={Boolean(only.blocked)} className="plain-fieldset">'))
  // Every way out of the pop-up branch goes through the read-only wrapper; the capacity form takes `blocked` itself.
  const returns = popUp.split('\n').filter((line) => /\breturn\b/.test(line))
  assert.equal(returns.length, 9, 'REC-08: the setup of a kind of records is one more; RCF-06: its fields one more; RFE-02: the Epic for created Features one more')
  for (const line of returns) assert.ok(line.includes('return readOnly(') || (line.includes('{readOnly(gitBar)}') && line.includes('blocked={only.blocked}')), line.trim().slice(0, 80))
  for (const save of ['saveCapacityRoles', 'setLocks', 'saveProfiles', 'saveProfileTerms', 'saveBucketRules', 'saveInsightThresholds', 'saveCapacityPart', 'saveSharedTime']) {
    // PAL-04: the Capacity roles are saved to Git at once (an async save).
    const at = Math.max(admin.indexOf(`  function ${save}(`), admin.indexOf(`  async function ${save}(`))
    assert.ok(at > 0, save)
    assert.ok(admin.slice(admin.indexOf('\n', at) + 1).trimStart().startsWith('if (only?.blocked) return'), `${save}: refuses in View as`)
  }
  assert.ok(/\.plain-fieldset\{[^}]*border:0[^}]*\}/.test(readFileSync(new URL('../src/fresh.css', import.meta.url), 'utf8')))
  const form = readFileSync(new URL('../src/components/CapacitySettingEditors.tsx', import.meta.url), 'utf8')
  assert.ok(form.includes('disabled={Boolean(blocked)}') && form.includes('<WriteBlocked reason={blocked} />'))
})

// SET-54: the WCAG 2 contrast ratio of two colour tokens (#rgb or #rrggbb), from the real values of src/index.css.
const luminance = (hex) => { const [r, g, b] = [0, 2, 4].map((at) => parseInt(hex.slice(1 + at, 3 + at), 16) / 255).map((part) => part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const contrast = (first, second) => { const [low, high] = [luminance(first), luminance(second)].sort((a, b) => a - b); return (high + 0.05) / (low + 0.05) }
const tokenIn = (block, name) => { const hex = new RegExp(`--${name}:\\s*#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\\b`).exec(block)?.[1]; return hex && `#${hex.length === 3 ? [...hex].map((digit) => digit + digit).join('') : hex}` }

test('SET-54: the orange of a ⚙ keeps a contrast of at least 3:1 on a tile or panel, on the page background and on hover, in the light theme and both dark-theme blocks', () => {
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
  // The light theme, the chosen dark theme and the system's dark theme (the same values twice).
  const blocks = [css.split(':root[data-theme="dark"]')[0], ...css.split(/:root\[data-theme="dark"\]|:root:not\(\[data-theme="light"\]\)/).slice(1, 3)]
  assert.equal(blocks.length, 3)
  // The figures SET-54 records: [on --surface (a tile, a panel, the page ⚙'s own background), on --bg, hover / focus].
  const recorded = [['4.30', '4.01', '6.60'], ['7.69', '8.35', '8.63'], ['7.69', '8.35', '8.63']]
  blocks.forEach((block, index) => {
    const theme = ['light', 'dark (chosen)', 'dark (system)'][index]
    const token = Object.fromEntries(['settings-icon', 'settings-icon-hover', 'settings-icon-soft', 'surface', 'bg', 'accent', 'warning'].map((name) => [name, tokenIn(block, name)]))
    for (const [name, value] of Object.entries(token)) assert.ok(value, `${theme}: --${name} is a colour of src/index.css`)
    const pairs = [['settings-icon', 'surface'], ['settings-icon', 'bg'], ['settings-icon-hover', 'settings-icon-soft']]
    const ratios = pairs.map(([glyph, behind]) => contrast(token[glyph], token[behind]))
    pairs.forEach(([glyph, behind], at) => assert.ok(ratios[at] >= 3, `${theme}: --${glyph} ${token[glyph]} on --${behind} ${token[behind]} is ${ratios[at].toFixed(2)}:1, below 3:1`))
    assert.deepEqual(ratios.map((ratio) => ratio.toFixed(2)), recorded[index], `${theme}: the ratios SET-54 records`)
    // Its own colour: not the accent of links and primary buttons, not the amber of warnings.
    assert.notEqual(token['settings-icon'].toLowerCase(), token.accent.toLowerCase(), `${theme}: --settings-icon differs from --accent`)
    assert.notEqual(token['settings-icon'].toLowerCase(), token.warning.toLowerCase(), `${theme}: --settings-icon differs from --warning`)
  })
  // The ⚙ takes no colour of its own: fresh.css redefines none of these tokens (a second definition would not be measured here).
  const fresh = readFileSync(new URL('../src/fresh.css', import.meta.url), 'utf8')
  for (const name of ['settings-icon', 'settings-icon-hover', 'settings-icon-soft', 'surface', 'bg']) assert.ok(!new RegExp(`--${name}:`).test(fresh), `fresh.css does not redefine --${name}`)
  // And the surfaces the ⚙ sits on are those tokens: a tile and a panel on --surface, a ghost button too.
  assert.match(fresh, /\.panel,\.metric-grid article\{background:var\(--surface\)/)
  assert.match(fresh, /\.ghost\{background:var\(--surface\)/)
})
