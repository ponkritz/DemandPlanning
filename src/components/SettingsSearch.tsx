import { useState } from 'react'
import { searchByName, settingsIndex, type SettingsEntry } from '../adminOverview'
import type { Page } from '../pages/registry'
import type { SettingsTab } from '../settingsTabs'
import { Modal } from './ui'

// ADM-03, NAV-105 Search pages and settings (Ctrl K / ⌘ K): a page, a tab of a page, a document, or a settings page or
// section — by name or by what it is about; Enter opens the first. An empty search lists the settings.
// AR-080: one row per place, keyed by its page and name (never two rows with one key).
export interface SearchPlace { page: Page; tab?: string; label: string; words: string }
export function SettingsSearch({ allowed, onOpen, places, pageName, onOpenPlace, onClose }: { allowed: (entry: SettingsEntry) => boolean; onOpen: (tab: SettingsTab, section?: string) => void; places: SearchPlace[]; pageName: (page: Page) => string; onOpenPlace: (page: Page, tab?: string) => void; onClose: () => void }) {
  const [query, setQuery] = useState('')
  const settings = settingsIndex.filter(allowed).map((entry) => ({ label: entry.label, page: entry.page, words: entry.words, open: () => onOpen(entry.tab, entry.section) }))
  const named = places.map((entry) => ({ label: entry.label, page: entry.tab ? pageName(entry.page) : 'Page', words: entry.words, open: () => onOpenPlace(entry.page, entry.tab) }))
  const found = query.trim() ? searchByName(query, [...named, ...settings]) : settings
  const open = (entry: { open: () => void }) => { entry.open(); onClose() }
  return <Modal title="Search pages and settings" eyebrow="SEARCH" form={false} onClose={onClose}>
    <input className="search settings-search-input" aria-label="Search pages and settings" autoFocus placeholder="e.g. Monthly pack, PAT, Interoperability, DoD" value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && found[0]) { event.preventDefault(); open(found[0]) } }} />
    <ul className="settings-search-results" role="listbox" aria-label="Places found">{found.map((entry) => <li key={`${entry.page}:${entry.label}`}><button type="button" role="option" aria-selected="false" onClick={() => open(entry)}><strong>{entry.label}</strong><small>{entry.page}</small></button></li>)}</ul>
    {!found.length && <p className="muted">Nothing matches “{query}”.</p>}
  </Modal>
}
