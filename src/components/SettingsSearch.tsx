import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { searchByName, settingsIndex, type SettingsEntry } from '../adminOverview'
import { faqOf, findQuestions, findWorkItems, troubleshootingAnchor, type FaqEntry, type PlaceLink } from '../appSearch'
import type { AzureWorkItem } from '../domain'
import type { Page } from '../pages/registry'
import type { SettingsTab } from '../settingsTabs'
import { Modal } from './ui'

// ADM-03, NAV-105, NAV-113…NAV-115 Search the app (the search bar, Ctrl K / ⌘ K): a page, a tab of a page, an added
// page, a stream, a document or a setting — by name or by what it is about —, a work item by ID or title, and a problem
// of the User guide's Troubleshooting chapter with its answer. Enter opens the first; ↓ and ↑ move over the results. An empty search lists the settings.
// AR-080: one row per place, keyed by its page and name (never two rows with one key).
export interface SearchPlace { page: Page; tab?: string; label: string; words: string }
interface SearchProps {
  allowed: (entry: SettingsEntry) => boolean; onOpen: (tab: SettingsTab, section?: string) => void
  places: SearchPlace[]; pageName: (page: Page) => string; onOpenPlace: (page: Page, tab?: string) => void
  added: PlaceLink[]; workItems: readonly AzureWorkItem[]
  // Absent when the person may not open the Tool Documentation page.
  help?: { ask: (question: string) => void; openGuide: (anchor: string) => void }
  onClose: () => void
}
export function SettingsSearch({ allowed, onOpen, places, pageName, onOpenPlace, added, workItems, help, onClose }: SearchProps) {
  const [query, setQuery] = useState('')
  const [shown, setShown] = useState('')
  const box = useRef<HTMLDivElement>(null)
  // The guide is loaded once the search is open, so that the pop-up itself opens at once (NFR-08).
  const [entries, setEntries] = useState<FaqEntry[]>([])
  useEffect(() => { let live = true; void import('../docs').then(({ projectDocs }) => { if (live) setEntries(faqOf(projectDocs.find((doc) => doc.file === 'USER-GUIDE.md')?.source ?? '')) }).catch(() => { /* the other results stay */ }); return () => { live = false } }, [])
  const asked = query.trim()
  const settings = settingsIndex.filter(allowed).map((entry) => ({ label: entry.label, page: entry.page, words: entry.words, open: () => onOpen(entry.tab, entry.section) }))
  const placed = (list: SearchPlace[]) => list.map((entry) => ({ label: entry.label, page: entry.tab ? pageName(entry.page) : 'Page', words: entry.words, open: () => onOpenPlace(entry.page, entry.tab) }))
  const own = added.map((entry) => ({ label: entry.label, page: entry.group, words: '', open: entry.open }))
  // DOC-35: a role guide comes after a setting of the same name (Product Owner: the Product Owners first).
  const isGuide = (entry: SearchPlace) => entry.page === 'roles' && Boolean(entry.tab)
  const found = asked ? searchByName(query, [...placed(places.filter((entry) => !isGuide(entry))), ...own, ...settings, ...placed(places.filter(isGuide))]) : settings
  const items = findWorkItems(workItems, query)
  const questions = help ? findQuestions(entries, query) : []
  const open = (entry: { open: () => void }) => { onClose(); entry.open() }
  const move = (event: KeyboardEvent) => {
    // An open answer closes first, as an open list does; the next Escape closes the pop-up (UI-18).
    if (event.key === 'Escape' && shown && (event.target as HTMLElement).getAttribute('aria-expanded') === 'true') { event.preventDefault(); setShown(''); return }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    const all = [...(box.current?.querySelectorAll<HTMLElement>('input, .settings-search-results button, .settings-search-results a') ?? [])]
    const next = all[all.indexOf(document.activeElement as HTMLElement) + (event.key === 'ArrowDown' ? 1 : -1)]
    if (next) { event.preventDefault(); next.focus() }
  }
  const byId = /^#?\d+$/.test(asked)
  const enter = () => {
    if (byId && items[0]) { window.open(items[0].url, '_blank', 'noopener,noreferrer'); onClose() }
    else if (found[0]) open(found[0])
    else if (questions[0]) setShown(questions[0].question)
  }
  const work = items.length > 0 && <section key="work" aria-label="Work items"><h3>Work items</h3><ul className="settings-search-results">{items.map((item) => <li key={item.key}><a href={item.url} target="_blank" rel="noreferrer" onClick={onClose}><strong>#{item.id} {item.title}</strong><small>{item.workItemType} · {item.state}</small></a></li>)}</ul></section>
  const pages = found.length > 0 && <section key="pages" aria-label="Pages and settings">{asked && <h3>Pages and settings</h3>}<ul className="settings-search-results" role="listbox" aria-label="Places found">{found.map((entry, at) => <li key={`${entry.page}:${entry.label}:${at}`}><button type="button" role="option" aria-selected="false" onClick={() => open(entry)}><strong>{entry.label}</strong><small>{entry.page}</small></button></li>)}</ul></section>
  return <Modal title="Search the app" eyebrow="SEARCH" form={false} onClose={onClose}>
    <div ref={box} className="app-search" onKeyDown={move}>
      <input className="search settings-search-input" aria-label="Search the app" autoFocus placeholder="A page, a setting, a work item (#ID or title) or a question" value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); enter() } }} />
      {byId ? [work, pages] : [pages, work]}
      {questions.length > 0 && help && <section aria-label="Troubleshooting"><h3>Troubleshooting</h3><ul className="settings-search-results">{questions.map((entry) => <li key={entry.question}><button type="button" aria-expanded={shown === entry.question} onClick={() => setShown(shown === entry.question ? '' : entry.question)}><strong>{entry.question}</strong><small>{entry.group}</small></button>{shown === entry.question && <p className="app-search-answer">{entry.answer}</p>}</li>)}</ul></section>}
      {asked && !found.length && !items.length && !questions.length && <p className="muted">Nothing matches “{query}”.</p>}
      {help && <div className="button-row">{asked && <button type="button" className="ghost" onClick={() => { onClose(); help.ask(asked) }}>Ask the app: “{asked}”</button>}<button type="button" className="text-button" onClick={() => { onClose(); help.openGuide(troubleshootingAnchor) }}>Troubleshooting and FAQ →</button></div>}
    </div>
  </Modal>
}
