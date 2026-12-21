// UI lint (CI-16): the checklist scan of the UI design skills, run by `pnpm test` in CI so that every coding agent —
// Claude Code, Codex or a person — is held to the same rules of docs/UI-STANDARDS.md. Each rule counts its hits per
// file; `tests/fixtures/ui-lint-baseline.json` records the hits that existed when the check came in. A file may never go
// above its baseline and a new file starts at zero, so the old exceptions can only shrink.
//   node scripts/ui-lint.mjs            print the hits per rule and file
//   node scripts/ui-lint.mjs --baseline write the current counts as the new baseline (only after removing hits)
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

export const root = fileURLToPath(new URL('..', import.meta.url))
export const baselineFile = join(root, 'tests', 'fixtures', 'ui-lint-baseline.json')

// The type scale of UI-STANDARDS §11 (ui-tokens): the only font sizes in px.
export const typeScale = new Set([11, 12, 13, 14, 16, 20, 24])

const count = (text, pattern) => [...text.matchAll(pattern)].length

// Each rule: the files it reads, and how many hits a file's text has. Line breaks are normalised first.
export const rules = {
  'window-confirm': {
    why: 'A write or a removal is confirmed in a Modal that names what changes (UI-STANDARDS §4, ui-popups).',
    files: /\.(ts|tsx)$/,
    hits: (text) => count(text, /\bwindow\.(confirm|alert)\s*\(/g),
  },
  h4: {
    why: 'Headings are the panel title (h2) and sub-headings (h3); never h4 (UI-STANDARDS §2, ui-panels).',
    files: /\.tsx$/,
    hits: (text) => count(text, /<h4[\s>]/g),
  },
  'hex-colour': {
    why: 'Colours come from the tokens of src/index.css as var(--token), never a hex (UI-STANDARDS §11, ui-tokens).',
    files: /\.tsx$/,
    hits: (text) => count(text, /['"`]#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})['"`]/g),
  },
  'inline-style': {
    why: 'Layout goes in a CSS class in src/fresh.css; style is only for computed geometry (UI-STANDARDS §11, ui-tokens).',
    files: /\.tsx$/,
    hits: (text) => count(text, /\bstyle=\{\{/g),
  },
  'font-size': {
    why: 'Font sizes in px come only from the type scale 11, 12, 13, 14, 16, 20, 24 (UI-STANDARDS §11, ui-tokens).',
    files: /\.css$/,
    hits: (text) => [...text.matchAll(/font-size\s*:\s*([0-9.]+)px/g)].filter(([, px]) => !typeScale.has(Number(px))).length,
  },
}

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
  entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)])

// Hits per rule and file of `src`, as { rule: { 'src/…': n } } with files in name order and no zero entries.
export function scan(files = walk(join(root, 'src'))) {
  const result = Object.fromEntries(Object.keys(rules).map((rule) => [rule, {}]))
  for (const file of [...files].sort()) {
    const text = readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
    const name = relative(root, file).split('\\').join('/')
    for (const [rule, { files: match, hits }] of Object.entries(rules)) {
      if (!match.test(name)) continue
      const n = hits(text)
      if (n) result[rule][name] = n
    }
  }
  return result
}

// What breaks the rule "never more than the baseline": one line per file and rule.
export function overBaseline(current, baseline) {
  const lines = []
  for (const [rule, byFile] of Object.entries(current)) {
    for (const [file, n] of Object.entries(byFile)) {
      const allowed = baseline[rule]?.[file] ?? 0
      if (n > allowed) lines.push(`${file}: ${n} × ${rule} (baseline ${allowed}). ${rules[rule].why}`)
    }
  }
  return lines
}

// Baseline entries higher than the code: hits were removed, so the baseline must come down with them.
export function staleBaseline(current, baseline) {
  const lines = []
  for (const [rule, byFile] of Object.entries(baseline)) {
    for (const [file, allowed] of Object.entries(byFile)) {
      const n = current[rule]?.[file] ?? 0
      if (n < allowed) lines.push(`${file}: ${rule} baseline ${allowed}, now ${n}`)
    }
  }
  return lines
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const current = scan()
  if (process.argv.includes('--baseline')) {
    writeFileSync(baselineFile, `${JSON.stringify(current, null, 2)}\n`)
    console.log(`UI lint baseline written: ${baselineFile}`)
  } else {
    for (const [rule, byFile] of Object.entries(current)) {
      const total = Object.values(byFile).reduce((sum, n) => sum + n, 0)
      console.log(`${rule}: ${total} in ${Object.keys(byFile).length} files`)
    }
  }
}
