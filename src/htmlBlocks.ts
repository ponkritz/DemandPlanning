// Rich text from Azure DevOps read as text without freezing on crafted input (KB-03, PT-23): each function reads every
// character a bounded number of times. A tag never spans another "<".
export const anyTag = /<[^<>]*>/g
// The text without its script and style blocks. A block that is never closed stays (only its tag is removed later), and
// its closing tag is then not looked for again.
export function withoutScripts(html: string) {
  const opening = /<(script|style)\b[^<>]*>/gi, closing: Record<string, RegExp> = { script: /<\/script>/gi, style: /<\/style>/gi }
  const neverClosed = new Set<string>()
  let text = '', at = 0
  for (let match = opening.exec(html); match; match = opening.exec(html)) {
    const name = match[1].toLowerCase(), close = closing[name]
    if (neverClosed.has(name)) continue
    close.lastIndex = opening.lastIndex
    if (!close.exec(html)) { neverClosed.add(name); continue }
    text += html.slice(at, match.index)
    at = opening.lastIndex = close.lastIndex
  }
  return text + html.slice(at)
}
