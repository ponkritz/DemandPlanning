import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

// NFR-08 (TC-PERF-01): the main script of the built web app stays under 1 MB (300 KB compressed). It needs no browser,
// only the build (`pnpm build:web`), so it runs with the end-to-end suite in CI after the build.
const assets = new URL('../dist/assets/', import.meta.url)

test('NFR-08: the main script index-*.js of the build stays under 1,000,000 bytes (300,000 compressed) (TC-PERF-01)', () => {
  assert.ok(existsSync(assets), 'dist/assets is missing: run `pnpm build:web` before `pnpm test:e2e`.')
  const mains = readdirSync(assets).filter((file) => /^index-.*\.js$/.test(file))
  assert.equal(mains.length, 1, `exactly one main script in dist/assets (found ${mains.join(', ') || 'none'})`)
  const bytes = readFileSync(new URL(mains[0], assets))
  const compressed = gzipSync(bytes, { level: 9 }).length
  assert.ok(bytes.length < 1_000_000, `${mains[0]} is ${bytes.length} bytes, NFR-08 allows less than 1,000,000: load the new code on demand`)
  assert.ok(compressed < 300_000, `${mains[0]} is ${compressed} bytes compressed, NFR-08 allows less than 300,000`)
})
