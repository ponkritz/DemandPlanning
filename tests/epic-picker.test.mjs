import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { boardEpics, epicOptions, typedEpic } from '../src/epicChoices.ts'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const epic = (id, title, state = 'Active', workItemType = 'Epic') => ({ id, title, state, workItemType })

test('UI-85: the Epic picker lists the Epics of the board by title as "#id title"; a chosen Epic that is not loaded is kept (TC-UI-70)', () => {
  const epics = boardEpics([epic(2, 'Beta'), epic(1, 'Alpha'), epic(3, 'Old', ' Removed '), epic(4, 'A Feature', 'Active', 'Feature')])
  assert.deepEqual(epicOptions(epics, [2, 9]), [['1', '#1 Alpha'], ['2', '#2 Beta'], ['9', '#9 (not on the loaded board)']])
  assert.deepEqual(epicOptions([{ id: 5, title: 'Tools', note: 'has fields' }]), [['5', '#5 Tools · has fields']])
  assert.deepEqual(typedEpic(' #300 ', epicOptions(epics)), ['300', '#300 (not on the loaded board)'])
  for (const typed of ['1', 'Alpha', '0', '-4', '1.5', '1234567890']) assert.equal(typedEpic(typed, epicOptions(epics)), undefined, typed)
})

test('UI-85: every Epic is chosen with the Epic picker — no typed ID field, plain select or checkbox list of its own (TC-UI-70)', () => {
  for (const name of ['FeatureEpicsPanel', 'BulkEpicsPanel', 'MonthlyPackSetupPanel', 'EpicSetupPanel', 'FeatureEditor']) {
    const code = read(`src/components/${name}.tsx`)
    assert.match(code, /<(EpicSelect|EpicsSelect|SearchSelect)\b/, name)
    assert.doesNotMatch(code, /placeholder="Epic ID"|Add Epic…|epic-copy-list|feature-epics-list|<option[^>]*>#\{epic\.id\}/, name)
  }
  assert.match(read('src/pages/PiReviewPage.tsx'), /<MultiSelect label="Epic" search /)
  assert.match(read('src/components/PiMeetingSettingsPanel.tsx'), /<MultiSelect label="Epics" [^\n]*epicOption\(epic, epicTitle\)[^\n]* search /)
})
