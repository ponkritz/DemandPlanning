import { useState } from 'react'
import type { LinkPage } from '../broadcasts'
import { maxCards } from '../roleHome'
import { recordJob } from '../backgroundJobs'
import { PageOrder, sameOrder, sizeOf } from './PageOrder'
import { Modal, WriteBlocked } from './ui'

// NAV-112: Home → Customize Home… — the person's own cards, in order (large, medium, small), instead of those of their role and
// pins. Kept with their own views (MYD-07). own: what they chose before; shown: the cards of Home now.
export interface HomeCardsEnv { pages: LinkPage[]; own: string[]; onSave: (cards: string[]) => void }
export function HomeCardsDialog({ pages, own, onSave, shown, onClose }: HomeCardsEnv & { shown: string[]; onClose: () => void }) {
  const start = own.length ? own : shown
  const [cards, setCards] = useState(start)
  const nameOf = (key: string) => pages.find((entry) => entry.key === key)?.label ?? `${key} (you cannot open it)`
  const why = !cards.length ? 'Add at least one card, or use the cards of your role.' : sameOrder(cards, start) ? 'Nothing is changed yet.' : ''
  const save = (next: string[], text: string) => { onSave(next); recordJob('home-cards', 'Customize Home', { text }); onClose() }
  return <Modal eyebrow="HOME" title="Customize Home" onClose={onClose}>
    <form onSubmit={(event) => { event.preventDefault(); if (!why) save(cards, 'Your Home cards are saved.') }}>
      <PageOrder title="Your cards" one="card" tag={sizeOf} max={maxCards} value={cards} onChange={setCards} pages={pages} nameOf={nameOf} opens={(key) => pages.some((entry) => entry.key === key)} help="Only for you. PI Review and My PI Review show only while a PI review is near." />
      <div className="modal-actions"><WriteBlocked reason={why} />{own.length > 0 && <button type="button" className="ghost" onClick={() => save([], 'Home shows the cards of your role and pins again.')}>Use the cards of my role</button>}<button type="button" className="ghost" onClick={onClose}>Cancel</button><button className="primary" disabled={Boolean(why)}>Save</button></div>
    </form>
  </Modal>
}
