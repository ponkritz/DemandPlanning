import type { ReactNode } from 'react'
import { formatDateTime } from '../format'

// OND-21, PAL-07 (UI-STANDARDS §4a: a drawer's body ends with its History): the one History block of a record — per
// change "{head} · {time in the viewer's time zone} · {who}" (with an optional small note, e.g. "from Git history"),
// then one line per field "{Field}: ~~old~~ → new" (or a sentence of its own: a value added, "Added to Admin"), and an
// optional comment; newest first, as the caller orders them. Used by the On-Demand row drawer and the person's drawer
// in People & access. Every value is text: nothing read from a file is shown as markup.
export interface ChangeHistoryLine { key: string; field?: string; old?: string; new?: string; text?: string }
export interface ChangeHistoryItem { id: string; head: string; at: string; by: string; lines: ChangeHistoryLine[]; note?: string; comment?: string }

export function ChangeHistory({ items, empty, footer, className = '' }: { items: ChangeHistoryItem[]; empty: ReactNode; footer: ReactNode; className?: string }) {
  return <section className={`od-history${className ? ` ${className}` : ''}`} aria-label="History">
    <h3>History</h3>
    {items.length ? <ol>{items.map((item) => <li key={item.id}>
      <p className="od-history-head"><strong>{item.head}</strong> · {formatDateTime(item.at)} · {item.by}{item.note && <> <small className="od-history-note">{item.note}</small></>}</p>
      {item.lines.length > 0 && <ul>{item.lines.map((line) => <li key={line.key}>{line.field != null && <><span className="od-history-field">{line.field}</span>: </>}{line.text != null ? line.text : <><del>{line.old}</del> → <ins>{line.new}</ins></>}</li>)}</ul>}
      {item.comment && <p className="od-history-comment">{item.comment}</p>}
    </li>)}</ol> : <p className="muted">{empty}</p>}
    <small className="muted">{footer}</small>
  </section>
}
