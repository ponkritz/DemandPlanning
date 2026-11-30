import test from 'node:test'
import assert from 'node:assert/strict'
import { arrangementTarget, meetingWriteRefusal, meetingWriteRights, setMeetingWriteGuard, templateFileOf, writeMeetingFile, writeTemplateBytes } from '../src/meetingWrites.ts'
import { setViewAsGuard } from '../src/viewAs.ts'
import { arrangementPath, meetingPath, meetingTemplateFile } from '../src/piMeetingFile.ts'
import { packTemplateFile } from '../src/pptxTemplate.ts'
import { mergeArrangementText } from '../src/piMeetingArrange.ts'
import { saveStamp, writeQueuedText } from '../src/gitSaveQueue.ts'
import { fakeGitHub } from '../e2e/fakeGitHub.mjs'

// PM-49 (KB-190; SM-273, SM-430; TC-PIR-200): the three PI Review Meeting writers of Git storage — the meeting file, the
// slide arrangement and the PowerPoint templates — check the right themselves, with the same refusals, before anything is
// sent. A fake GitHub (e2e/fakeGitHub.mjs) counts the writes. Synthetic data only.
const repo = { owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }
const html = '<!doctype html><title>Synthetic meeting</title>'
const path = meetingPath('PI 26.4', new Date(2026, 10, 30, 10, 0))
const bytes = new TextEncoder().encode('synthetic template')
function setup(rights = ['pireview.conduct', 'pireview.setup', 'pack.setup']) {
  const gh = fakeGitHub({ files: {} })
  const writes = []
  const fetch = async (url, init = {}) => { if (['PUT', 'DELETE', 'POST', 'PATCH'].includes(init.method ?? 'GET')) writes.push({ method: init.method, url }); return gh.fetch(url, init) }
  setMeetingWriteGuard((right) => rights.includes(right))
  return { gh, writes, writer: (extra = {}) => ({ config: repo, token: 't', isSample: false, readOnly: false, fetchImpl: fetch, ...extra }) }
}
// The arrangement goes through Git storage's queue in the app; here straight to the queued write.
const saveArrangement = async (writer, pi, text) => { const { target, token } = arrangementTarget(writer, pi); return writeQueuedText(target, token, { text, base: null, at: saveStamp(), message: 'arrangement', merge: mergeArrangementText }, writer.fetchImpl) }
const writers = {
  meeting: (writer) => writeMeetingFile(writer, path, html, 'PI Review Meeting — PI 26.4'),
  arrangement: (writer) => saveArrangement(writer, 'PI 26.4', '{"schema":1}'),
  meetingTemplate: (writer) => writeTemplateBytes(writer, 'meetingTemplate', bytes, 'PI Review Meeting template'),
  packTemplate: (writer) => writeTemplateBytes(writer, 'packTemplate', bytes, 'Monthly pack template'),
}

test('PIR-47, PIR-110, PIR-187, PCK-08: every meeting writer refuses — no Git, sample data, View as, a read-only token, no right — before anything reaches Git (TC-PIR-200)', async (t) => {
  t.after(() => { setViewAsGuard(''); setMeetingWriteGuard(() => false) })
  assert.deepEqual(meetingWriteRights, { meeting: 'pireview.conduct', arrangement: 'pireview.conduct', meetingTemplate: 'pireview.setup', packTemplate: 'pack.setup' })
  for (const [kind, write] of Object.entries(writers)) {
    const { writes, writer } = setup()
    await assert.rejects(write(writer({ config: null })), /Connect Git storage first/, `${kind}: no Git`)
    await assert.rejects(write(writer({ isSample: true })), /Synthetic sample data/, `${kind}: sample`)
    // KB-190: before, the template writer saved with a read-only token (only the meeting and arrangement refused it).
    await assert.rejects(write(writer({ readOnly: true })), /read-only/, `${kind}: read-only token`)
    setViewAsGuard('the role Team Member')
    await assert.rejects(write(writer()), /Read only while viewing as the role Team Member/, `${kind}: View as`)
    setViewAsGuard('')
    // The right is checked by the writer itself, whatever the caller showed (before: only by the panel or button).
    const others = Object.values(meetingWriteRights).filter((right) => right !== meetingWriteRights[kind])
    setMeetingWriteGuard((right) => others.includes(right))
    await assert.rejects(write(writer()), new RegExp(`Not saved: only the holders of “[^”]+” may save`), `${kind}: without its right`)
    assert.equal(writes.length, 0, `${kind}: nothing was sent to Git`)
  }
  // Fail closed: before the roles are loaded the guard allows nothing.
  setMeetingWriteGuard(() => false)
  assert.match(meetingWriteRefusal({ config: repo, token: 't', isSample: false, readOnly: false }, 'meeting'), /PI Review Meeting: conduct/)
  assert.match(meetingWriteRefusal({ config: repo, token: 't', isSample: false, readOnly: false }, 'meetingTemplate'), /PI Review: set up the review form/)
})

test('PIR-47, PIR-110, PIR-187: with the right each writer saves only its own file — a meeting path, the PI’s arrangement, the template of its kind (TC-PIR-200)', async (t) => {
  t.after(() => setMeetingWriteGuard(() => false))
  const { gh, writer } = setup()
  await writers.meeting(writer())
  assert.equal(gh.read(path), html)
  await assert.rejects(writeMeetingFile(writer(), 'access.json', html, 'x'), /Not a PI Review Meeting file/)
  await assert.rejects(writeMeetingFile(writer(), 'pi-review/meetings/PI-26.4/../../access.json', html, 'x'), /Not a PI Review Meeting file/)
  assert.equal(gh.read('access.json'), null)
  await writers.arrangement(writer())
  assert.equal(gh.read(arrangementPath('PI 26.4')), '{"schema":1}')
  // The template path is fixed by its kind (no file name is passed in): only the two template files.
  assert.equal(templateFileOf('meetingTemplate'), meetingTemplateFile)
  assert.equal(templateFileOf('packTemplate'), packTemplateFile)
  const saved = await writers.meetingTemplate(writer())
  assert.equal(saved.target.path, meetingTemplateFile)
  assert.equal(gh.read(meetingTemplateFile), 'synthetic template')
  await writers.packTemplate(writer())
  assert.equal(gh.read(packTemplateFile), 'synthetic template')
  // A holder of only one right saves only its files.
  const only = setup(['pireview.setup'])
  await writers.meetingTemplate(only.writer())
  await assert.rejects(writers.packTemplate(only.writer()), /Monthly pack: setup/)
  await assert.rejects(writers.meeting(only.writer()), /PI Review Meeting: conduct/)
  assert.equal(only.writes.filter((entry) => entry.method === 'PUT').length, 1)
})
