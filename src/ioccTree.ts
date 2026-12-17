import type { AzureWorkItem } from './domain'
import { approvalMonthOf } from './releaseSource.ts'
import { inDays, utcDateOf, type DayRange } from './businessTime.ts'
import { ioccCompleting, ioccDocumentNames, ioccDocumentOf, type IoccDocument } from './ioccMilestones.ts'
import { ioccReleaseType } from './releasePath.ts'
import { matchPatterns, type NamingPattern } from './namingPatterns.ts'
import { approverSlotReader, defaultCpReportingSettings, fieldReader, isReleaseContainer, qualifyingRoles, qualifyingSlots, releaseAncestry, signatureDate, type CpContainer, type CpIssue, type CpReportingSettings, type FieldColumns } from './cpReporting.ts'

// QV-90…QV-94, QV-98: Interoperability (IOCC) counted from a release tree query (FROM WorkItemLinks), as Clinical
// Platform (cpReporting) for the tree and the signature. Each work item belongs to its nearest Release container (CP's
// release-container finder) when that is a release (QV-100); a qualifying signature is CP's (a role on the QA/QE allow-list, a name and a valid date in
// the same approver slot; the month in UTC). Only the work item types of ioccTreeDocumentTypes are documents (folders,
// nested Release containers, Tasks, Bugs and every other type are ignored). QV-98 (the owner's rule of 17 Dec 2026,
// replacing the every-document rule of QV-92): Completed as the IOCC title rule (QV-36) — the release's Release Notes or
// Verification Report (ioccDocumentOf on the Title, else on the Type field) signed by QA/QE; the first of those
// signatures decides the month.
// - Supported(M): at least one qualifying signature in M on a document under the release.
// - Completed(M): the first qualifying signature on a Release Notes or Verification Report under it falls in M.
// The Type of Release is the Area Path segment after the stream's area (ioccReleaseType, as the title rule): the Release
// container's Area Path, else its first document's that has one.
// Shared containers use CP's exclusion mechanism (settings.excluded), with none excluded by default.
// QV-100 (the owner's rule of 17 Dec 2026, "Take the lowest Release item as the release"): only a Release item with no
// other Release item below it in the tree read is a release. A Release item that holds other Release items is a container:
// not listed, not counted, and the documents directly under it (not under a lower Release) count for no release — one
// data issue line names them. CP keeps the nearest Release container (releaseAncestry unchanged).

export const ioccTreeDocumentTypes = ['Document', 'Artifact', 'Artifact Review']
const documentTypes = new Set(ioccTreeDocumentTypes.map((type) => type.toLowerCase()))
export const ioccTreeSettings: CpReportingSettings = { ...defaultCpReportingSettings, excluded: {} }

export interface IoccTreeSignature { documentId: number; documentTitle: string; url: string; slot: number; name: string; role: string; date: string; month: string }
export interface IoccTreeDocument { id: number; title: string; workItemType: string; state: string; url: string; areaPath: string; path: string[]; completing?: IoccDocument; signatures: IoccTreeSignature[]; first?: IoccTreeSignature }

// The tree as read: containers, the documents of each, their qualifying signatures, the data issues.
export function ioccTreeSignatures(items: AzureWorkItem[], columns: FieldColumns, settings: CpReportingSettings = ioccTreeSettings, timeZone?: string) {
  const field = fieldReader(columns)
  const byId = new Map(items.map((item) => [item.id, item]))
  const roles = qualifyingRoles(settings.roles)
  const slotsOf = approverSlotReader(columns, field)
  const ancestry = releaseAncestry(byId)
  const containers = new Map<number, CpContainer>(), areaPaths = new Map<number, string>()
  const documents = new Map<number, IoccTreeDocument[]>()
  const issues: CpIssue[] = []
  // QV-100: the Release items that hold another Release item (an ancestor of one, through any types) are not releases.
  const holders = new Set<number>()
  for (const item of items) {
    if (!isReleaseContainer(item)) continue
    const seen = new Set([item.id])
    for (let parent = item.parentId == null ? undefined : byId.get(item.parentId); parent && !seen.has(parent.id); parent = parent.parentId == null ? undefined : byId.get(parent.parentId)) {
      seen.add(parent.id)
      if (isReleaseContainer(parent)) holders.add(parent.id)
    }
  }
  for (const item of items) if (isReleaseContainer(item) && !holders.has(item.id)) { containers.set(item.id, { id: item.id, title: item.title, url: item.url, ...(settings.excluded[String(item.id)] ? { excluded: settings.excluded[String(item.id)] } : {}) }); documents.set(item.id, []); areaPaths.set(item.id, item.areaPath) }
  const missing: number[] = [], cycles: number[] = [], orphans: number[] = [], held: number[] = []
  for (const item of items) {
    if (!documentTypes.has(item.workItemType.trim().toLowerCase())) continue
    const { release, path, problem } = ancestry(item)
    if (problem === 'missing-parent') { missing.push(item.id); continue }
    if (problem === 'cycle') { cycles.push(item.id); continue }
    if (!release) { orphans.push(item.id); continue }
    if (holders.has(release.id)) { held.push(item.id); continue }
    const slots = slotsOf(item).filter((entry) => entry.rawDate)
    for (const entry of slots) if (!entry.name || !entry.role || !signatureDate(entry)) issues.push({ kind: 'slot-incomplete', ids: [item.id], text: `${item.workItemType} ${item.id} “${item.title}”: approver slot ${entry.slot} has a date but ${!signatureDate(entry) ? 'the date cannot be read' : !entry.name ? 'no name' : 'no role'}.` })
    const signatures = qualifyingSlots(slots, roles).map((entry) => { const date = signatureDate(entry)!; return { documentId: item.id, documentTitle: item.title, url: item.url, slot: entry.slot, name: entry.name, role: entry.role, date, month: approvalMonthOf(date, timeZone) ?? date.slice(0, 7) } })
      .sort((a, b) => Date.parse(a.date) - Date.parse(b.date) || a.slot - b.slot)
    const kind = [ioccDocumentOf(item.title), ioccDocumentOf(field(item, 'Type'))].find((found) => found && ioccCompleting.includes(found))
    documents.get(release.id)!.push({ id: item.id, title: item.title, workItemType: item.workItemType, state: item.state, url: item.url, areaPath: item.areaPath, path: path.map((step) => step.title), ...(kind ? { completing: kind } : {}), signatures, ...(signatures[0] ? { first: signatures[0] } : {}) })
  }
  if (missing.length) issues.push({ kind: 'missing-parent', ids: missing, text: `${missing.length} document${missing.length === 1 ? '' : 's'} with a Parent that is not in the data set; not counted: ${missing.slice(0, 20).join(', ')}${missing.length > 20 ? ', …' : ''}.` })
  if (cycles.length) issues.push({ kind: 'cycle', ids: cycles, text: `${cycles.length} document${cycles.length === 1 ? '' : 's'} in a Parent loop; not counted: ${cycles.slice(0, 20).join(', ')}.` })
  if (orphans.length) issues.push({ kind: 'no-release', ids: orphans, text: `${orphans.length} document${orphans.length === 1 ? '' : 's'} without a Release container above them; not counted: ${orphans.slice(0, 20).join(', ')}${orphans.length > 20 ? ', …' : ''}.` })
  if (held.length) issues.push({ kind: 'release-holder', ids: held, text: `${held.length} document${held.length === 1 ? '' : 's'} under a Release that holds other Releases; not counted: ${held.slice(0, 20).join(', ')}${held.length > 20 ? ', …' : ''}.` })
  return { containers, areaPaths, documents, issues }
}
export type IoccTree = ReturnType<typeof ioccTreeSignatures>

// Name and release number from the container's title: the last version in it (outside brackets) is the release number,
// the rest without the word "Release" the name ("Mobile Release 2.3.1" → Mobile, 2.3.1); else the whole title.
export function ioccTreeName(title: string) {
  const text = title.replace(/\s+/g, ' ').trim()
  const versions = [...text.replace(/\([^)]*\)/g, (found) => ' '.repeat(found.length)).matchAll(/(?<![\d.])v?(\d+(?:\.\d+){1,3})(?![\d.])/gi)]
  const last = versions[versions.length - 1]
  if (!last || last.index === undefined) return { name: text, release: '', label: text }
  const name = `${text.slice(0, last.index)} ${text.slice(last.index + last[0].length)}`.replace(/\brelease\b/gi, ' ').replace(/\s+/g, ' ').replace(/^[\s\-–—_|:]+|[\s\-–—_|:]+$/g, '').trim()
  return { name: name || text, release: last[1], label: name ? `${name} ${last[1]}` : text }
}

// QV-99: the stream's naming patterns (QV-55) on the Release container's title. A title a pattern fits takes the name the
// pattern gives (without the container's version and the word "Release") and the pattern's label as its group; the
// version stays the container's (the last one in its title, as ioccTreeName), so two containers fitting one pattern stay
// two releases. A title no pattern fits, or a pattern name with no letter or digit left, keeps ioccTreeName.
export function ioccTreeNaming(title: string, patterns: NamingPattern[] = []) {
  const own = ioccTreeName(title)
  const matched = patterns.length ? matchPatterns(title, patterns) : undefined
  if (!matched) return { ...own, group: '' }
  const at = own.release ? matched.name.lastIndexOf(own.release) : -1
  const bare = at >= 0 ? `${matched.name.slice(0, at)} ${matched.name.slice(at + own.release.length)}` : matched.name
  const name = bare.replace(/\bv(?=\s|$)/gi, ' ').replace(/\brelease\b/gi, ' ').replace(/\s+/g, ' ').replace(/^[\s\-–—_|:]+|[\s\-–—_|:]+$/g, '').trim()
  if (!/[\p{L}\p{N}]/u.test(name)) return { ...own, group: '' }
  return { name, release: own.release, label: own.release ? `${name} ${own.release}` : name, group: matched.group }
}

export interface IoccTreeRow { container: CpContainer; type: string; group: string; name: string; release: string; label: string; completed: boolean; completedBy?: string; documents: number; signedByMonth: number; signedInMonth: number; completedDate?: string; completedMonth?: string; firstDate?: string; signatures: IoccTreeSignature[]; unsigned: IoccTreeDocument[] }
export const ioccTreeAllMonths = 'all'
// The month's report: one row per release with a qualifying signature in the month (all: in any month), shared apart.
// days (QV-96, Pulse Check's Date range and a PI's own dates, as CP's cpMonthReport): only the signatures on a day of
// the range, each by its own UTC date — a release without one is left out; Completed only when the first Release Notes /
// Verification Report signature is on a day of the range; "n of m" and the unsigned documents are those by the range's
// last day. area: a custom stream "Like IOCC" (STR-03) reads its Type of Release after its own name.
// patterns (QV-99): the stream's naming patterns for the names; the Type of Release is the Area Path's, else the group of
// the pattern that named the release. Names never change the counts (each Release container is one release).
export function ioccTreeReport(tree: IoccTree, month: string, days?: DayRange, area?: string[], patterns: NamingPattern[] = []) {
  const all = month === ioccTreeAllMonths
  const by = (first: { month: string; date: string } | undefined) => Boolean(first && (all ? !days || (utcDateOf(first.date) ?? '') <= days.to : first.month < month || (first.month === month && (!days || (utcDateOf(first.date) ?? '') <= days.to))))
  const rows: IoccTreeRow[] = []
  for (const [releaseId, documents] of tree.documents) {
    const signatures = documents.flatMap((document) => document.signatures).filter((entry) => (all || entry.month === month) && inDays(entry.date, days))
    if (!signatures.length) continue
    const container = tree.containers.get(releaseId)!
    // QV-98: the first QA/QE signature on a Release Notes or Verification Report decides the completion month.
    const closing = documents.filter((document) => document.completing && document.first).sort((a, b) => Date.parse(a.first!.date) - Date.parse(b.first!.date))[0]
    const done = closing && by(closing.first) ? closing.first! : undefined
    const completed = Boolean(done && (all || done.month === month) && inDays(done.date, days))
    const naming = ioccTreeNaming(container.title, patterns)
    const type = [tree.areaPaths.get(releaseId), ...documents.map((document) => document.areaPath)].map((path) => ioccReleaseType(path, area)).find(Boolean) || naming.group
    const signedByMonth = documents.filter((document) => by(document.first)).length
    const unsigned = documents.filter((document) => !by(document.first))
    rows.push({ container, type, ...naming, completed, ...(done ? { completedBy: ioccDocumentNames[closing!.completing!], completedDate: done.date, completedMonth: done.month } : {}), documents: documents.length, signedByMonth, signedInMonth: new Set(signatures.map((entry) => entry.documentId)).size, firstDate: signatures.map((entry) => entry.date).sort((a, b) => Date.parse(a) - Date.parse(b))[0], signatures, unsigned })
  }
  rows.sort((a, b) => Number(b.completed) - Number(a.completed) || b.signedInMonth - a.signedInMonth || b.container.id - a.container.id)
  const counted = rows.filter((row) => !row.container.excluded), shared = rows.filter((row) => row.container.excluded)
  return { month, rows: counted, shared, supported: counted.length, completed: counted.filter((row) => row.completed).length, signedDocuments: counted.reduce((sum, row) => sum + row.signedInMonth, 0), issues: tree.issues }
}
export type IoccTreeReport = ReturnType<typeof ioccTreeReport>
// QV-93: the Details text of a counted release ("4 of 5 documents QA/QE-signed").
export const ioccTreeSignedText = (row: Pick<IoccTreeRow, 'signedByMonth' | 'documents'>) => `${row.signedByMonth} of ${row.documents} document${row.documents === 1 ? '' : 's'} QA/QE-signed`
// QV-98: the release's label with its Type of Release in front ("Core Mobile 2.3.1"), unless the name already starts with it.
// QV-99: every Completed and Supported row of the release shows this text (ReleaseDetail.label).
export const ioccTreeLabel = (row: Pick<IoccTreeRow, 'type' | 'label'>) => row.type && !row.label.toLowerCase().startsWith(row.type.toLowerCase()) ? `${row.type} ${row.label}` : row.label
