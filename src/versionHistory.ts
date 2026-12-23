// DOC-15: the release notes of
// this build (docs/RELEASE-NOTES.md, written by CI's release commit, CI-11) as rows — one per change of a version (versionReleases groups them by release), newest
// first — for the Version history on the Documentation page. Pure: no DOM, Git or network.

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
  // All PRs named by the release, in their original order.
  prs?: number[]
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

export function versionHistory(markdown: string): VersionChange[] {
  const rows: VersionChange[] = []
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n')
  let current: { version: string; date: string; kind: string; changes: { kind: string; line: string }[]; paragraphs: string[]; prs: number[] } | null = null
  const flush = () => {
    if (!current) return
    const entry = current
    const changes = entry.changes.length ? entry.changes : entry.paragraphs.length ? [{ kind: '', line: entry.paragraphs.join(' ') }] : []
    for (const change of changes) rows.push({ version: entry.version, date: entry.date, kind: change.kind, ...splitChange(change.line), ...(entry.prs.length ? { pr: entry.prs[0], prs: entry.prs } : {}), order: rows.length })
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
    const pr = /(?:^|\s)PR #(\d+)\.?\s*$/.exec(line)
    if (pr && !current.prs.includes(Number(pr[1]))) current.prs.push(Number(pr[1]))
    if (/^- /.test(line)) { current.changes.push({ kind: current.kind, line: line.slice(2) }); continue }
    // A wrapped line continues the change above it.
    if (/^\s{2,}\S/.test(line) && current.changes.length) { const last = current.changes[current.changes.length - 1]; last.line = `${last.line} ${line.trim()}`; continue }
    // Paragraphs: the IDs and PR line of the entry are not changes; another paragraph is kept for an entry without bullets.
    const rest = line.replace(/(?:^|\s)PR #\d+\.?\s*$/, '').trim()
    if (rest && !/^(?:(?:[A-Z]{2,5}|TC-[A-Z]+)-[\dA-Z…]+[^a-z]*)$/.test(rest)) current.paragraphs.push(rest)
  }
  flush()
  return rows
}

// DOC-15: the changes grouped by version — one row per release with
// its date, the kinds of its changes, the changes themselves and its pull request — in the file's order (0 = newest).
export interface VersionRelease { version: string; date: string; kinds: string[]; changes: VersionChange[]; pr?: number; prs?: number[]; order: number }
export function versionReleases(changes: VersionChange[]): VersionRelease[] {
  const releases: VersionRelease[] = []
  for (const change of changes) {
    let last = releases[releases.length - 1]
    if (!last || last.version !== change.version) { last = { version: change.version, date: change.date, kinds: [], changes: [], ...(change.pr ? { pr: change.pr, prs: change.prs ?? [change.pr] } : {}), order: releases.length }; releases.push(last) }
    last.changes.push(change)
    if (change.kind && !last.kinds.includes(change.kind)) last.kinds.push(change.kind)
  }
  return releases
}
// One change as text: "Title — text", the title alone, or the text without a title.
export const changeText = (change: Pick<VersionChange, 'title' | 'text'>) => `${change.title}${change.title && change.text ? ' — ' : ''}${change.text}`
