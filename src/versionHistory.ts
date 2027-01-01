// DOC-15: the release notes of
// this build (docs/RELEASE-NOTES.md, written by CI's release commit, CI-11) as rows — one per change of a version (versionReleases groups them by release), newest
// first — for the Version history on the Tool Documentation page. Pure: no DOM, Git or network.

export interface VersionChange {
  // The version without its "v" (e.g. "15.5.0"), or the range of the versions released without notes.
  version: string
  // The release date (YYYY-MM-DD), or the period of the versions released without notes.
  date: string
  // Added, Changed, Fixed, Removed, Security, … (older names read as the current ones: New → Added, Updated → Changed,
  // Fixes → Fixed); empty when the version has no kinds.
  kind: string
  // The bold title of the change (without its markdown), and the rest of its text.
  title: string
  text: string
  // The pull request that brought the version, when the entry names one.
  pr?: number
  prs?: number[]
  // Who made it (the author of the pull request's commit), when the entry says so.
  author?: string
  // Its order in the file (0 = newest), to keep the file's order when sorted by version or date.
  order: number
}

const kindNames: Record<string, string> = { New: 'Added', Updated: 'Changed', Fixes: 'Fixed' }
// Inline markdown to plain text: **bold**, *em*, `code`, [text](link).
export const plainMarkdown = (text: string) => text.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/(^|[^*])\*([^*]+)\*/g, '$1$2').replace(/`([^`]*)`/g, '$1').replace(/\s+/g, ' ').trim()

// "**Title** — text", "**Title:** text", "**Title**: text" → title and text; a change without a bold start has no title.
export function splitChange(line: string): { title: string; text: string } {
  const match = /^\*\*(.+?)\*\*\s*(?:[—–:-]\s*)?(.*)$/s.exec(line.trim())
  if (!match) return { title: '', text: plainMarkdown(line) }
  return { title: plainMarkdown(match[1]).replace(/[:.]$/, ''), text: plainMarkdown(match[2]) }
}

// The heading of a version: "v15.5.0 — 2026-12-02", or "Before v1.3.0 — 17 October to 1 November 2026".
function headingOf(text: string): { version: string; date: string } | null {
  const release = /^v(\d+\.\d+\.\d+)\s*[—–-]\s*(\d{4}-\d{2}-\d{2})\s*$/.exec(text)
  if (release) return { version: release[1], date: release[2] }
  const before = /^Before v(\d+\.\d+\.\d+)\s*[—–-]\s*(.+)$/.exec(text)
  if (before) return { version: `before ${before[1]}`, date: before[2].trim() }
  return null
}

// The line CI ends an entry with: "PR #335 by Ana Costa." (CI-11); older entries may have no author.
const prLine = /(?:^|\s)PR #(\d+)(?: by (.{1,80}?))?\.?\s*$/
export function versionHistory(markdown: string): VersionChange[] {
  const rows: VersionChange[] = []
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n')
  let current: { version: string; date: string; kind: string; changes: { kind: string; line: string }[]; paragraphs: string[]; prs: number[]; author?: string } | null = null
  const flush = () => {
    if (!current) return
    const entry = current
    const changes = entry.changes.length ? entry.changes : entry.paragraphs.length ? [{ kind: '', line: entry.paragraphs.join(' ') }] : []
    for (const change of changes) rows.push({ version: entry.version, date: entry.date, kind: change.kind, ...splitChange(change.line), ...(entry.prs.length ? { pr: entry.prs[entry.prs.length - 1], prs: [...entry.prs] } : {}), ...(entry.author ? { author: entry.author } : {}), order: rows.length })
  }
  for (const raw of lines) {
    const line = raw.trimEnd()
    if (line.startsWith('## ')) {
      flush()
      const heading = headingOf(line.slice(3).trim())
      current = heading ? { ...heading, kind: '', changes: [], paragraphs: [], prs: [] } : null
      continue
    }
    if (!current || line.startsWith('# ')) continue
    const kind = /^\*\*([A-Z][A-Za-z ]*)\*\*$/.exec(line.trim())
    if (kind) { current.kind = kindNames[kind[1]] ?? kind[1]; continue }
    const pr = prLine.exec(line)
    if (pr) {
      const number = Number(pr[1])
      if (!current.prs.includes(number)) current.prs.push(number)
    }
    // Several notes in one version: every author once. "Author: Ana Costa." alone: pushed without a pull request.
    const author = pr?.[2] ?? /^Author: (.+?)\.$/.exec(line)?.[1]
    if (author && !current.author?.split(', ').includes(author)) current.author = current.author ? `${current.author}, ${author}` : author
    if (/^- /.test(line)) { current.changes.push({ kind: current.kind, line: line.slice(2) }); continue }
    // A wrapped line continues the change above it.
    if (/^\s{2,}\S/.test(line) && current.changes.length) { const last = current.changes[current.changes.length - 1]; last.line = `${last.line} ${line.trim()}`; continue }
    // Paragraphs: the IDs and PR line of the entry are not changes; another paragraph is kept for an entry without bullets.
    const rest = line.replace(prLine, '').replace(/^Author: .+\.$/, '').trim()
    if (rest && !/^(?:(?:[A-Z]{2,5}|TC-[A-Z]+)-[\dA-Z…]+[^a-z]*)$/.test(rest)) current.paragraphs.push(rest)
  }
  flush()
  return rows
}

// DOC-15: the changes grouped by version — one row per release with
// its date, the kinds of its changes, the changes themselves and all its pull requests — in the file's order (0 = newest).
export interface VersionRelease { version: string; date: string; kinds: string[]; changes: VersionChange[]; pr?: number; prs: number[]; author?: string; order: number }
export function versionReleases(changes: VersionChange[]): VersionRelease[] {
  const releases: VersionRelease[] = []
  for (const change of changes) {
    let last = releases.find((entry) => entry.version === change.version)
    if (!last) { last = { version: change.version, date: change.date, kinds: [], changes: [], prs: [], ...(change.author ? { author: change.author } : {}), order: releases.length }; releases.push(last) }
    last.changes.push(change)
    for (const number of change.prs ?? (change.pr ? [change.pr] : [])) if (!last.prs.includes(number)) last.prs.push(number)
    if (last.prs.length) last.pr = last.prs[last.prs.length - 1]
    if (change.kind && !last.kinds.includes(change.kind)) last.kinds.push(change.kind)
  }
  return releases
}
// One change as text: "Title — text", the title alone, or the text without a title.
export const changeText = (change: Pick<VersionChange, 'title' | 'text'>) => `${change.title}${change.title && change.text ? ' — ' : ''}${change.text}`
