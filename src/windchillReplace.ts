// CON-108, CON-277, CON-279: a newer file is added to the results of a Windchill export, or replaces them, for everyone
// (Git). The question counts what is new, updated and kept, names both files and the columns that go, and says when the
// new file looks like an old one. True when the results were changed.
import { askChoice } from './confirm'
import { utcToday } from './businessTime'
import { formatDate, formatInteger } from './format'
import { labelForView } from './streams'
import type { WindchillWorkspace } from './useWindchill'
import { parseWindchillExport } from './windchillExport'
import { mergeExport } from './windchillMerge'
import { looksOld, newestDocument } from './windchillReminder'
import { exportNameNote } from './windchillReleases'
import { maxWindchillRows, type WindchillSource } from './windchillSnapshots'
import type { WindchillView } from './windchillViews'

// readGit: the results of the export in Git now (null: none there yet); left out without Git storage.
export async function replaceExport(windchill: WindchillWorkspace, view: WindchillView, file: { text: string; name: string }, readGit?: () => Promise<{ source: WindchillSource } | null>, now = new Date()): Promise<boolean> {
  const here = windchill.sources.find((entry) => entry.viewId === view.id)
  // Someone else may have uploaded meanwhile: rows are added to the newest results, here or in Git.
  const latest = async () => { const shared = (await readGit?.())?.source; return shared && (!here || Date.parse(shared.fetchedAt) > Date.parse(here.fetchedAt)) ? shared : here }
  const next = parseWindchillExport(file.text)
  let source = here, offline = ''
  try { source = await latest() } catch (failure) { offline = failure instanceof Error ? failure.message : String(failure) }
  const columns = source?.columns.length ? source.columns : view.columns, gone = columns.filter((column) => !next.columns.includes(column)), today = utcToday(now)
  const newest = newestDocument(next.rows, next.columns, today), old = looksOld(newest, today)
  const count = (value: number, noun = 'row') => `${formatInteger(value)} ${noun}${value === 1 ? '' : 's'}`
  const merged = source?.rows.length && !offline ? mergeExport({ columns, rows: source.rows }, next) : null, full = Boolean(merged && merged.rows.length > maxWindchillRows)
  let add = false
  if (source?.rows.length || old) {
    const everyone = readGit ? ', here and in Git for everyone' : ''
    const why = offline ? `The rows cannot be added now, because Git cannot be read: ${offline}` : full ? `The rows cannot be added: more than ${formatInteger(maxWindchillRows)} rows in total.` : 'The rows cannot be added: there is no Number column to recognise a document by.'
    const body = [
      merged && !full ? `Add to the results: ${count(merged.added, 'new document')}, ${formatInteger(merged.updated)} updated (same Number and revision), ${formatInteger(merged.kept)} kept as they are. ${count(merged.rows.length)} in total${everyone}.` : source?.rows.length ? why : '',
      source?.rows.length ? `Replace results: ${count(source.rows.length)}${view.exportFile ? ` from ${view.exportFile}` : ''} are replaced with ${count(next.rows.length)} from ${file.name}${everyone}.` : '',
      gone.length ? `Columns that are not in the new file: ${gone.join(', ')}.` : '',
      old ? `Check the file: its newest document is dated ${formatDate(newest)}, before last month. The reminder of this month ends with any upload.` : '',
    ].filter(Boolean).join('\n\n')
    const question = { eyebrow: 'WINDCHILL · EXPORTS', title: `Upload to “${labelForView(view.name, 'windchill')}”?`, body }
    const answer = await askChoice(merged && !full ? { ...question, action: 'Add to the results', other: 'Replace results' } : { ...question, action: 'Replace results', danger: true })
    if (!answer) return false
    add = Boolean(merged && !full) && answer === true
  }
  if (!add) { windchill.importExport(file.text, file.name, exportNameNote, '', view.id); return true }
  const held = await latest()
  const result = held && mergeExport({ columns: held.columns.length ? held.columns : view.columns, rows: held.rows }, next)
  if (!result || result.rows.length > maxWindchillRows) throw new Error('Someone changed the results meanwhile. Nothing was added; upload the file again.')
  windchill.importExport(file.text, file.name, exportNameNote, '', view.id, undefined, { columns: result.columns, rows: result.rows, text: `${count(result.added, 'document')} added and ${formatInteger(result.updated)} updated from ${file.name}. ${count(result.rows.length, 'result')} in total.` })
  return true
}
