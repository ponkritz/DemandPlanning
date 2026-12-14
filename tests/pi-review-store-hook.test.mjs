import test from 'node:test'
import assert from 'node:assert/strict'

// M10-049 (TC-DSC-50): the usePiReviewStore hook rendered in node — React DOM's client renderer into a stub container
// (the component renders nothing, so no real DOM is needed; this file runs in its own process, so the globals below
// touch no other test). The hook reads the PI's folder and checked.json from a fake PI review Git and lists their
// problems in its own words. Synthetic names and data only.
globalThis.window = globalThis
globalThis.HTMLIFrameElement = class {}
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const React = (await import('react')).default
const { createRoot } = await import('react-dom/client')
const { ReviewEnvContext } = await import('../src/reviewEnv.ts')
const { checkedPath, resetStore, usePiReviewStore } = await import('../src/piReviewStore.ts')

const doc = { nodeType: 9, addEventListener() {}, removeEventListener() {}, defaultView: globalThis }
const container = () => ({ nodeType: 1, nodeName: 'DIV', tagName: 'DIV', localName: 'div', namespaceURI: 'http://www.w3.org/1999/xhtml', ownerDocument: doc, childNodes: [], firstChild: null, addEventListener() {}, removeEventListener() {}, appendChild() {}, removeChild() {} })
// The hook's result after every render, in a component that renders nothing.
async function render(env, pi) {
  const seen = []
  const Probe = () => { seen.push(usePiReviewStore(pi)); return null }
  const root = createRoot(container())
  await React.act(async () => { root.render(React.createElement(ReviewEnvContext.Provider, { value: env }, React.createElement(Probe))) })
  // The reads settle (fake Git answers at once) and the store's change re-renders the component.
  await React.act(async () => { for (let turn = 0; turn < 20; turn += 1) await new Promise((resolve) => setImmediate(resolve)) })
  return { last: () => seen.at(-1), unmount: () => React.act(async () => root.unmount()) }
}
const env = (git, extra = {}) => ({ email: '', name: 'Ana Silva', viewingAs: '', isSample: false, config: null, pat: '', items: [], addAudit: () => undefined, reviewGit: git, ...extra })
const git = (scope, { list, read }) => ({ scope, writeBlock: '', list, read, readBlobs: async () => new Map(), readAt: async () => null, queue: async () => undefined, commit: async () => undefined })

test('DSC-08: usePiReviewStore — a folder that cannot be read and an unusable checked.json are both in its problems, in its words; nothing is ready; with sample data the store is off (TC-DSC-50)', async () => {
  resetStore()
  const broken = git('repo-a', { list: async () => { throw new Error('GitHub answered 500.') }, read: async () => ({ text: '{"schema":1}' }) })
  const view = await render(env(broken), 'Project\\PI 2026.4')
  const result = view.last()
  assert.equal(result.off, '')
  assert.equal(result.folder, 'PI-26.4')
  assert.equal(result.ready, false)
  assert.equal(result.record, null)
  assert.deepEqual(result.problems, [
    `${checkedPath} is not used: it is not a check record (schema 1, kind pi-review-checked). The weekly check does not start until it is repaired; Check now still works.`,
    'The PI reviews could not be read from Git storage (GitHub answered 500): they are read from Azure DevOps as before.',
  ])
  assert.equal(result.stored({ id: 201 }, '2026-09-21'), undefined, 'not ready: nothing from the store')
  assert.equal(result.hint({ id: 201 }), '')
  await view.unmount()

  // A readable folder and record: no problem, ready.
  resetStore()
  const fine = git('repo-b', { list: async () => [], read: async () => ({ text: null }) })
  const ok = await render(env(fine), 'Project\\PI 2026.4')
  assert.deepEqual([ok.last().problems, ok.last().ready], [[], true])
  await ok.unmount()

  // Sample data: the store is off and nothing is read.
  resetStore()
  let reads = 0
  const counted = git('repo-c', { list: async () => { reads += 1; return [] }, read: async () => { reads += 1; return { text: null } } })
  const sample = await render(env(counted, { isSample: true }), 'Project\\PI 2026.4')
  assert.equal(sample.last().off, 'Synthetic sample data is loaded: the PI reviews are not read from Git storage.')
  assert.deepEqual([sample.last().problems, sample.last().ready, reads], [[], false, 0])
  await sample.unmount()
  resetStore()
})
