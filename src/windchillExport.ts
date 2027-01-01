// Windchill exports: a search run in Windchill and exported to a file (CSV, or tab-separated text), imported under
// Release Details. The columns are taken from the file's header row as they are; each export is kept like a Windchill
// view's results and, with Git storage connected, saved to Git for the other app.
// wide: rows with more values than the header has columns (the extra values are left out; the import names them).
export interface WindchillExport { columns: string[]; rows: Record<string, string>[]; wide?: number }

// The text of an export file: UTF-8, UTF-16 (Excel's "Unicode text", with its mark) or, when it is no valid UTF-8, the
// Windows code page (1252). Anything with zero characters left is not a text file.
export function decodeExport(bytes: ArrayBuffer | Uint8Array): string {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  const as = (encoding: string, fatal = false) => new TextDecoder(encoding, { fatal }).decode(data)
  let text: string
  if (data[0] === 0xff && data[1] === 0xfe) text = as('utf-16le')
  else if (data[0] === 0xfe && data[1] === 0xff) text = as('utf-16be')
  else { try { text = as('utf-8', true) } catch { text = as('windows-1252') } }
  // An Excel file (PK…) is named as one by parseWindchillExport.
  if (text.includes('\0') && !text.startsWith('PK')) throw new Error('This file is not a text export. Export the Windchill list as CSV and import that.')
  return text
}
export const readExportFile = async (file: Blob) => decodeExport(await file.arrayBuffer())

// Rows and cells of delimited text: quoted cells may hold the delimiter, line breaks and doubled quotes.
export function parseDelimited(text: string, delimiter: string): string[][] {
  const rows: string[][] = []
  let row: string[] = [], cell = '', quoted = false
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') { cell += '"'; index += 1 }
      else if (char === '"') quoted = false
      else cell += char
    } else if (char === '"' && /^[ \u00a0]*$/.test(cell)) { quoted = true; cell = '' }
    else if (char === delimiter) { row.push(cell); cell = '' }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index += 1
      row.push(cell); rows.push(row); row = []; cell = ''
    } else cell += char
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row) }
  return rows
}

// The delimiter used most outside quotes in the first lines: comma, semicolon or tab.
function delimiterOf(text: string) {
  const sample = text.split(/\r?\n/).filter((line) => line.trim()).slice(0, 20).join('\n').replace(/"[^"]*"/g, '')
  return [',', ';', '\t'].map((delimiter) => ({ delimiter, count: sample.split(delimiter).length - 1 })).sort((a, b) => b.count - a.count)[0].delimiter
}

export function parseWindchillExport(input: string): WindchillExport {
  const text = input.replace(/^﻿/, '')
  if (text.startsWith('PK')) throw new Error('This is an Excel file. Export the Windchill list as CSV (or save the Excel file as CSV) and import that.')
  if (/^\s*</.test(text)) throw new Error('This is a web page (HTML), not a CSV export. Export the Windchill list as CSV and import that.')
  const table = parseDelimited(text, delimiterOf(text)).filter((row) => row.some((cell) => cell.trim()))
  // The header is the first row as wide as most rows (Windchill may put a title line above it).
  const widths = new Map<number, number>()
  for (const row of table) if (row.length > 1) widths.set(row.length, (widths.get(row.length) ?? 0) + 1)
  const width = [...widths.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? 0
  const start = table.findIndex((row) => row.length === width && row.filter((cell) => cell.trim()).length > 1)
  if (start < 0) throw new Error('No header row found. Import the CSV file exported from the Windchill search results.')
  // A second column of one name gets a number; never the name of another column of the file ("Name (2)").
  const names = table[start].map((cell, index) => cell.trim() || `Column ${index + 1}`), taken = new Set<string>()
  const columns = names.map((name) => {
    let unique = name
    for (let count = 2; taken.has(unique) || (unique !== name && names.includes(unique)); count += 1) unique = `${name} (${count})`
    taken.add(unique)
    return unique
  })
  const wide = table.slice(start + 1).filter((row) => row.slice(columns.length).some((cell) => cell.trim())).length
  const rows = table.slice(start + 1).map((row) => Object.fromEntries(columns.map((column, index) => [column, (row[index] ?? '').trim()])))
  if (!rows.length) throw new Error('The export has a header row but no results.')
  if (rows.length > 20000) throw new Error('The export has more than 20,000 results. Narrow the Windchill search.')
  return { columns, rows, ...(wide ? { wide } : {}) }
}
