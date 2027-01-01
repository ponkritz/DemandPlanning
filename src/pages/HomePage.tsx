import { useEffect, useRef, useState, Suspense, lazy } from 'react'
import { filterTiles, type HomeTile } from '../homeTiles'
import type { HomeCard, HomeFigures } from '../homeCards'
import type { HomeFiguresInput } from '../homeFigures'
import type { Page as PageId } from './registry'
import type { HomeCardsEnv } from '../components/HomeCardsDialog'
import { usePiReviewNear } from './usePiReviewNear'
import { Page } from '../components/ui'

// At most this many links per tile; “+n more” shows the rest in the tile, as does a search.
const maxLinks = 6

// NAV-42…44, NAV-106, NAV-107 Home: a dark head with the greeting and the search; the cards of the person's roles and
// pins (one large, two medium, four small), each with its live figure; the Record and page buttons; then every page in quiet groups, one per
// area. A search shows only the matching groups and links.

// RSK-01, IMP-01, AII-01: Record Risk, Record Improvement and Record AI Initiative under the cards — always, for every
// role, with any search text; they run on to a further line when the page is too narrow.
// NAV-61: ＋ Add page… (onAddPage, for those who may add pages) opens Add page with Show a button on Home ticked.
// NAV-62: pageButtons — a button for each page with Show a button on Home, next to the Record buttons (＋ and its label).
type HomeButton = { key: string; label: string; detail: string; onClick: () => void }
const Icon = ({ path }: { path: string }) => <span className="home-card-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d={path} /></svg></span>

// NAV-112
const HomeCardsDialog = lazy(() => import('../components/HomeCardsDialog').then((module) => ({ default: module.HomeCardsDialog })))
// NAV-106: the first card is large, the next two medium, the others small. The size is part of the key: Chromium keeps the old
// text size when only the class of a card changes.
function Card({ card, figure, size }: { card: HomeCard; figure?: HomeFigures[keyof HomeFigures]; size: 'lead' | 'medium' | 'small' }) {
  const lead = size === 'lead'
  const title = lead ? card.text.lead : card.name, line = figure?.line ?? card.text.detail
  const chip = lead && title !== card.name && !figure?.chip ? card.name : figure?.chip
  return <button type="button" role="listitem" className={`home-card home-card-${size}`} onClick={card.open} aria-label={`Open ${card.name}`} aria-description={[figure?.chip, line].filter(Boolean).join('. ')}>
    <span className="home-card-top">{card.text.icon ? <Icon path={card.text.icon} /> : <span className="home-card-icon home-card-sign" aria-hidden="true">{card.symbol}</span>}{chip && <span className={`home-chip${figure?.warn ? ' home-chip-warn' : ''}`}>{chip}</span>}</span>
    <span className="home-card-text">
      <strong className="home-card-title">{title}</strong>
      {lead && figure?.of ? <progress className="home-progress" aria-hidden="true" max={figure.of} value={figure.done} /> : null}
      <small className="home-card-line">{line}</small>
    </span>
  </button>
}

export function HomePage({ tiles, cards: cardsFor, figuresFrom, name, records, onAddPage, pageButtons = [], customize }: { customize?: HomeCardsEnv; tiles: HomeTile[]; cards: (near: boolean) => HomeCard[]; figuresFrom: Omit<HomeFiguresInput, 'pages'>; name?: string; records: HomeButton[]; onAddPage?: () => void; pageButtons?: HomeButton[] }) {
  // NAV-111: the PI review pages come up only while a review is near.
  const cards = cardsFor(usePiReviewNear())
  const [query, setQuery] = useState('')
  const [customizing, setCustomizing] = useState(false)
  const [opened, setOpened] = useState<string[]>([])
  const [figures, setFigures] = useState<HomeFigures>({})
  // NAV-107: counted after Home is drawn, again when the loaded data, the month or the person changes.
  const input = useRef(figuresFrom), pages = cards.map((card) => card.key).join()
  useEffect(() => { input.current = figuresFrom })
  useEffect(() => {
    let current = true
    const timer = setTimeout(() => void import('../homeFigures').then(({ homeFigures }) => { if (current) setFigures(homeFigures({ ...input.current, pages: pages.split(',') as PageId[] })) }).catch(() => { if (current) setFigures({}) }))
    return () => { current = false; clearTimeout(timer) }
  }, [pages, figuresFrom.items, figuresFrom.reportItems, figuresFrom.month, figuresFrom.state, figuresFrom.team, figuresFrom.me.email, figuresFrom.me.name, figuresFrom.known, figuresFrom.pending])
  const shown = filterTiles(tiles, query), searching = Boolean(query.trim())
  return <Page>
    <div className="home">
      <div className="home-head">
        <svg className="home-art" viewBox="0 0 600 140" preserveAspectRatio="xMaxYMid slice" aria-hidden="true"><path d="M0 120C80 120 90 80 160 84S250 110 310 70 400 20 460 44 540 60 600 14" /><path d="M0 132C90 128 130 108 200 110S330 96 380 84 500 90 600 58" /></svg>
        <div className="home-greeting"><p className="home-hello">{name ? `Hello ${name.split(' ')[0]}` : 'Hello'}</p><p className="home-sub">Plan, book and review the team’s work</p></div>
        <label className="home-search"><span className="sr-only">Search pages</span><input type="search" aria-label="Search pages" placeholder="Search pages, streams and settings…" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      </div>
      {!searching && cards.length > 0 && <div className="home-cards" role="list" aria-label="Most important for your role">{cards.map((card, index) => { const size = index === 0 ? 'lead' : index < 3 ? 'medium' : 'small'; return <Card key={`${card.key} ${size}`} card={card} figure={figures[card.key as PageId]} size={size} /> })}</div>}
      <div className="home-actions">
        <div className="home-records">{records.map((record) => <button key={record.key} type="button" className={`ghost home-record home-record-${record.key}`} title={record.detail} aria-label={record.label} onClick={record.onClick}>{record.label.replace(/^Record /, '')}</button>)}</div>
        {pageButtons.length > 0 && <div className="home-records home-page-buttons">{pageButtons.map((entry) => <button key={entry.key} type="button" className="ghost home-record home-record-page" title={entry.detail} onClick={entry.onClick}>＋ {entry.label}</button>)}</div>}
        {onAddPage && <button type="button" className="ghost" onClick={onAddPage}>＋ Add page…</button>}
        {customize && <button type="button" className="ghost home-customize" onClick={() => setCustomizing(true)}>Customize Home…</button>}
      </div>
      {shown.length ? <div className="home-grid" role="list" aria-label="All pages">{shown.map((tile) => <article key={tile.key} role="listitem" className="home-tile" aria-label={tile.title}>
        <button type="button" className="home-tile-main" onClick={tile.open} title={tile.detail} aria-label={`Open ${tile.title}${tile.badge ? ` (${tile.badge})` : ''}`}>
          <span className="home-tile-title">{tile.title}</span>
          {tile.badge && <span className="home-tile-badge">{tile.badge}</span>}
        </button>
        {tile.links.length > 0 ? <div className="home-links" aria-label={`${tile.title} pages`}>
          {(searching || opened.includes(tile.key) ? tile.links : tile.links.slice(0, maxLinks)).map((link) => <button key={link.key} type="button" className={`home-link${link.note ? ' home-link-note' : ''}`} title={link.note ? `${link.label} — ${link.note}` : link.label} aria-label={link.label} onClick={link.open}><span aria-hidden="true" className="home-link-icon">{link.icon}</span><span className="home-link-label">{link.label}</span></button>)}
          {!searching && !opened.includes(tile.key) && tile.links.length > maxLinks && <button type="button" className="home-link home-link-more" onClick={() => setOpened((now) => [...now, tile.key])} aria-label={`Show ${tile.links.length - maxLinks} more ${tile.title} pages`}>+{tile.links.length - maxLinks} more</button>}
        </div> : <small className="home-tile-detail">{tile.detail}</small>}
      </article>)}</div> : <p className="muted home-empty">Nothing matches “{query.trim()}”.</p>}
      {customize && customizing && <Suspense fallback={null}><HomeCardsDialog {...customize} shown={cards.map((card) => card.key)} onClose={() => setCustomizing(false)} /></Suspense>}
    </div>
  </Page>
}
