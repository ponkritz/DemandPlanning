// UI-84: no browser confirmation pop-ups. Every confirmation is the app's own pop-up (askConfirm in src/confirm.ts,
// shown by ConfirmHost in src/components/ui.tsx): eyebrow, the question as title, what will happen, Cancel first and the
// action last. These tests fail when window.confirm (or a bare confirm()) comes back anywhere in src/.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { askChoice, askConfirm, confirmParagraphs, watchConfirm } from '../src/confirm.ts'

const root = fileURLToPath(new URL('..', import.meta.url))
// Line endings as checked out (CRLF on Windows) are read as LF.
const read = (file) => readFileSync(join(root, file), 'utf8').replace(/\r\n/g, '\n')
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)])

// The browser's confirmation in a file's text: window.confirm( / globalThis.confirm( / self.confirm(, and a bare
// confirm( unless the file declares a confirm of its own (a pop-up's own "confirm" handler).
export function browserConfirms(text) {
  const own = /\b(?:function|const|let)\s+confirm\b/.test(text)
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  return lines.flatMap((line, index) => /\b(?:window|globalThis|self)\s*\.\s*confirm\s*\(/.test(line) || (!own && /(?<![\w.$])confirm\s*\(/.test(line)) ? [index + 1] : [])
}

test('UI-84: no window.confirm or bare confirm() in src/ — every confirmation is the app’s pop-up (TC-UI-68)', () => {
  const hits = walk(join(root, 'src')).filter((file) => /\.(ts|tsx|js|mjs)$/.test(file)).flatMap((file) => {
    const name = relative(root, file).split('\\').join('/')
    return browserConfirms(read(name)).map((line) => `${name}:${line}`)
  })
  assert.deepEqual(hits, [], `use askConfirm (src/confirm.ts) instead of the browser's confirmation:\n${hits.join('\n')}`)
})

test('UI-84: the check finds the browser confirmation in every spelling and leaves the app’s own alone (TC-UI-68)', () => {
  assert.deepEqual(browserConfirms("if (window.confirm('Remove?')) remove()\r\nok()"), [1])
  assert.deepEqual(browserConfirms("x()\nif (!confirm(`Remove ${a}?`)) return"), [2])
  assert.deepEqual(browserConfirms('globalThis.confirm("x")'), [1])
  assert.deepEqual(browserConfirms("if (await askConfirm({ eyebrow: 'A', title: 'B?', body: 'C', action: 'Remove D' })) d()"), [])
  assert.deepEqual(browserConfirms('// never window.confirm.\nasync function confirm() {}\nvoid confirm()'), [], 'a pop-up’s own confirm handler')
})

test('UI-84: askConfirm answers yes only from the action, one question at a time, and no without a pop-up host (TC-UI-68)', async () => {
  assert.equal(await askConfirm({ eyebrow: 'X', title: 'Nobody to ask?', body: 'b', action: 'Do it' }), false, 'no ConfirmHost: nothing is confirmed')
  const shown = []
  const stop = watchConfirm((question) => shown.push(question))
  assert.equal(shown.at(-1), null)
  const first = askConfirm({ eyebrow: 'SETTINGS · A', title: 'Remove A?', body: 'A is removed.', action: 'Remove A', danger: true })
  const second = askConfirm({ eyebrow: 'SETTINGS · B', title: 'Remove B?', body: 'B is removed.', action: 'Remove B' })
  assert.equal(shown.at(-1).title, 'Remove A?', 'the first question is shown first')
  shown.at(-1).answer(false)
  assert.equal(await first, false, 'Cancel, × or Escape: no')
  assert.equal(shown.at(-1).title, 'Remove B?', 'then the next question')
  shown.at(-1).answer(true)
  assert.equal(await second, true, 'the action: yes')
  const choice = askChoice({ eyebrow: 'C', title: 'Upload?', body: 'b', action: 'Add', other: 'Replace' })
  shown.at(-1).answer('other')
  assert.equal(await choice, 'other', 'the second action is told apart from the main one')
  const plain = askConfirm({ eyebrow: 'D', title: 'D?', body: 'b', action: 'D', other: 'E' })
  shown.at(-1).answer('other')
  assert.equal(await plain, false, 'askConfirm is yes only from the main action')
  assert.equal(shown.at(-1), null, 'nothing left to ask')
  stop()
  assert.deepEqual(confirmParagraphs('One?\r\n\r\n1. a\n2. b\n\n'), ['One?', '1. a\n2. b'])
})

test('UI-84: the pop-up is a Modal with Cancel first and the action last, mounted once in App (TC-UI-68)', () => {
  const ui = read('src/components/ui.tsx')
  const host = /export function ConfirmHost\(\) \{([\s\S]*?)\n\}\n/.exec(ui)?.[1] ?? ''
  assert.match(host, /<Modal key=\{question\.id\} eyebrow=\{question\.eyebrow\} title=\{question\.title\} guard=\{false\} onClose=\{\(\) => question\.answer\(false\)\}>/, 'Escape and × answer no; a click beside it does nothing (UI-19)')
  assert.doesNotMatch(host, /form=\{false\}/)
  assert.match(host, /<div className="modal-actions"><button type="button" className="ghost" onClick=\{\(\) => question\.answer\(false\)\}>Cancel<\/button>\{question\.other && <button type="button" className="danger-button" onClick=\{\(\) => question\.answer\('other'\)\}>\{question\.other\}<\/button>\}<button ref=\{action\} type="button" className=\{question\.danger \? 'danger-button' : 'primary'\} onClick=\{\(\) => question\.answer\(true\)\}>\{question\.action\}<\/button><\/div>/)
  assert.match(host, /event\.key === 'Enter' && box && event\.target === box/, 'Enter on the pop-up itself is the action; Enter on Cancel stays Cancel')
  assert.doesNotMatch(host, /autoFocus/, 'the focus lands on the pop-up, not on the action')
  assert.equal(read('src/App.tsx').match(/<ConfirmHost \/>/g)?.length, 1)
  assert.match(read('src/fresh.css'), /\.modal-backdrop:has\(\.streams-update\)\{z-index:1001\}\.modal-backdrop:has\(\.confirm-body\)\{z-index:1002\}/, 'above every other pop-up, also the blocking Load latest Release Details')
})
