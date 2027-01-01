import { formatDate, monthName } from '../format'
import { Notice } from './ui'

// ACT-57, ACT-58: one line at the top of every page while last month's actuals are open and not marked as done. No pop-up.
export interface ActualsReminder { month: string; until: string; onOpen?: () => void; onDone: () => void }
export function ActualsNotice({ month, until, onOpen, onDone }: ActualsReminder) {
  return <section className="data-notices" aria-label="Actuals reminder">
    <Notice tone="info"><strong>Complete your actuals of {monthName(month)}.</strong> You can change them until {formatDate(until)}. <span className="button-row">{onOpen && <button type="button" className="text-button" onClick={onOpen}>Open Actuals →</button>}<button type="button" className="text-button" title="Hides the page Actuals and this message" onClick={onDone}>Mark as done</button></span></Notice>
  </section>
}
