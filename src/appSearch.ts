import type { AzureWorkItem } from './domain.ts'
import type { HomeTile } from './homeTiles.ts'
import { isMine, myNames, type Me } from './myWork.ts'

// NAV-113…NAV-115 Search the app: what the search bar finds besides the built-in pages and the settings — added pages
// and streams, work items of the fetched data, and the questions of the User guide's Troubleshooting chapter. Nothing is
// stored: every search reads what the person sees now.
export const maxWorkItems = 8, maxQuestions = 5
export const troubleshootingAnchor = 'troubleshooting-and-faq'
const wordsOf = (text: string) => text.toLowerCase().split(/\s+/).filter(Boolean)

// The links of Home that are no built-in page and no settings page: added pages, the streams of Release Details.
export interface PlaceLink { key: string; label: string; group: string; open: () => void }
export function extraPlaces(tiles: readonly HomeTile[]): PlaceLink[] {
  const seen = new Set<string>()
  return tiles.flatMap((tile) => tile.links.filter((link) => /^(ondemand|stream|windchill):/.test(link.key) && !seen.has(link.key) && Boolean(seen.add(link.key)))
    .map((link) => ({ key: link.key, label: link.label, group: tile.title, open: link.open })))
}

// NAV-114: by ID (#123 or 123: that item first, then IDs starting with it) or by every word in the title.
export function findWorkItems(items: readonly AzureWorkItem[], query: string, limit = maxWorkItems): AzureWorkItem[] {
  const text = query.trim(), id = /^#?(\d+)$/.exec(text)?.[1], words = wordsOf(text.replace(/^#/, ''))
  if (id ? id.length < 2 : text.length < 3) return []
  const seen = new Set<string>()
  const rank = (item: AzureWorkItem) => {
    if (id && String(item.id) === id) return 3
    if (id && String(item.id).startsWith(id)) return 2
    const title = item.title.toLowerCase()
    return words.every((word) => title.includes(word)) ? title.startsWith(words[0]) ? 1.5 : 1 : 0
  }
  return items.filter((item) => /^https:\/\//i.test(item.url) && item.state !== 'Removed' && !seen.has(item.key) && Boolean(seen.add(item.key)))
    .map((item) => ({ item, score: rank(item) })).filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || b.item.id - a.item.id).slice(0, limit).map((entry) => entry.item)
}

// NAV-115: the questions of the chapter — each a bold lead-in under its ### group.
export interface FaqEntry { question: string; answer: string; group: string }
export function faqOf(guide: string): FaqEntry[] {
  const chapter = guide.replace(/\r\n/g, '\n').split(/^## /m).find((part) => part.startsWith('Troubleshooting and FAQ')) ?? ''
  return chapter.split(/^### /m).slice(1).flatMap((part) => {
    const group = part.slice(0, part.indexOf('\n')).trim()
    // The text under a #### heading is a section of its own, not an answer.
    return [...part.split(/^#### /m)[0].matchAll(/^\*\*(.+?)\*\* (.+)$/gm)].map((match) => ({ question: match[1].replace(/\.$/, ''), answer: match[2].replace(/\*\*|\[|\]\([^)]*\)/g, ''), group }))
  })
}
const small = new Set(['a', 'an', 'the', 'is', 'are', 'i', 'my', 'do', 'does', 'why', 'how', 'to', 'of', 'in', 'on', 'not', 'can', 'cannot', 'and', 'it', 'what', 'app'])
export function findQuestions(entries: readonly FaqEntry[], query: string, limit = maxQuestions): FaqEntry[] {
  const words = wordsOf(query.replace(/[^\p{L}\p{N}]+/gu, ' ')).filter((word) => !small.has(word) && word.length > 1)
  if (!words.length) return []
  const scored = entries.map((entry) => { const title = entry.question.toLowerCase(), all = `${title} ${entry.group} ${entry.answer}`.toLowerCase(); return { entry, ok: words.every((word) => all.includes(word)), score: words.filter((word) => title.includes(word)).length } })
  return scored.filter((item) => item.ok).sort((a, b) => b.score - a.score).slice(0, limit).map((item) => item.entry)
}

// NAV-114, as MYD-16: a person's own items — assigned to them by any of their names.
export function ownItems(items: AzureWorkItem[], me: Me): AzureWorkItem[] {
  const names = new Set(myNames(items, me).map((name) => name.toLowerCase()))
  return items.filter((item) => isMine(item, me) || names.has(item.assignedTo.trim().toLowerCase()))
}
