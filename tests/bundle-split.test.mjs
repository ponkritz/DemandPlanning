import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { appShellSource } from './app-shell-source.mjs'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('NFR-08: pages load on demand — the shell imports only the Home page; the documents come with the Tool Documentation page (TC-PERF-01)', () => {
  const app = appShellSource()
  const eager = [...app.matchAll(/^import \{([^}]*)\} from '\.\/pages\/([A-Za-z]+)'/gm)].map((m) => m[2]).filter((name) => name !== 'registry')
  assert.deepEqual(eager.filter((name) => name !== 'HomePage'), [], 'only the Home page is imported eagerly')
  const pages = readdirSync(new URL('../src/pages/', import.meta.url)).filter((file) => file.endsWith('Page.tsx')).map((file) => file.replace('.tsx', ''))
  for (const page of pages.filter((name) => name !== 'HomePage' && app.includes(`<${name}`))) assert.match(app, new RegExp(`const ${page} = lazy\\(`), `${page} loads on demand`)
  assert.match(app, /<Suspense fallback=\{<p className="muted page-loading"/, 'a loading note while a page loads')
  // The bundled documents are imported only by the Tool Documentation page and Ask the app (HLP-09), both loaded on demand.
  const users = [...readdirSync(new URL('../src/', import.meta.url), { recursive: true })].filter((file) => /\.tsx?$/.test(file) && read(`src/${file}`).match(/from '(\.\.?\/)+docs'/)).map((file) => String(file).replaceAll('\\', '/')).sort()
  assert.deepEqual(users, ['components/AskTheApp.tsx', 'pages/DocsPage.tsx'], 'any OS path separator')
  assert.match(app, /export const AskTheApp = lazy\(\(\) => import\('\.\/components\/AskTheApp'\)/, 'Ask the app loads on demand')
  // The README is bundled only by Ask the app (HLP-09).
  const readmeUsers = [...readdirSync(new URL('../src/', import.meta.url), { recursive: true })].filter((file) => /\.tsx?$/.test(file) && read(`src/${file}`).includes("README.md?raw")).map((file) => String(file).replaceAll('\\', '/'))
  assert.deepEqual(readmeUsers, ['components/AskTheApp.tsx'])
})
