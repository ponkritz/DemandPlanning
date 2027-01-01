import { useEffect, useState } from 'react'
import type { AzureWorkItem } from '../domain'
import { answeredMonth, parseRiskAsked, riskAskedKey, riskMonth, riskMonthName, riskQuestionDue, riskRecords, withAnswered } from '../risks'
import type { GitStorage } from '../useGitStorage'
import type { RecordFields } from '../records'
import { useRisks } from '../useRisks'
import { RecordDialog } from './RecordDialog'
import { Modal } from './ui'

// RSK-01…RSK-11 Project risks in the app: the monthly question and the Record risk pop-up (REC-03: the form only) — the
// shared records' pop-up (RecordDialog) for the risks — with its saves. One component, loaded on demand (NFR-08) and kept mounted by the app, which only says when the pop-up is open
// and what the question waits for.
export interface RiskCenterProps {
  git: GitStorage
  open: boolean; onOpen: () => void; onClose: () => void
  // The person: the display name Azure DevOps has for their work e-mail ('' = not known) and that e-mail — the e-mail
  // only keys the monthly mark in this browser; it is never saved with a risk.
  name: string; email: string
  viewingAs: boolean; isSample: boolean
  // REC-06: Risks are turned on — off, the monthly question is not asked and the month is not marked answered.
  on: boolean
  // REC-07: the fields of the form as set up; REC-03: opens the Risks page (absent: no "See all risks" link).
  fields?: RecordFields
  onSeeAll?: () => void
  // REC-36: opens My settings → Your work email, for a person whose name is not known yet.
  onMySettings?: () => void
  onRecorded?: () => void
  items: readonly AzureWorkItem[]
  // RCF-04: the team's display names for an Assigned To field.
  people?: readonly string[]
  // RSK-10: the guided tour, Get started or the Streams update prompt is open (or about to open): the question waits.
  waiting: boolean
  // PIR-214: whether the question is open (the PI review reminder waits for it).
  onAsking?: (open: boolean) => void
}

// RSK-11: the answered month per person, in this browser's local storage only; a mark that cannot be written is kept
// for the page load.
const answeredHere = new Map<string, string>()
// RSK-10: asked once per page load.
let askedThisLoad = false
function answeredOf(email: string): string {
  const here = answeredHere.get(email)
  if (here) return here
  try { return answeredMonth(parseRiskAsked(localStorage.getItem(riskAskedKey)), email) } catch { return '' }
}
function markAnswered(email: string, month: string) {
  if (!email) return
  answeredHere.set(email, month)
  try { localStorage.setItem(riskAskedKey, JSON.stringify(withAnswered(parseRiskAsked(localStorage.getItem(riskAskedKey)), email, month))) } catch { /* kept for this page load */ }
}

export function RiskCenter({ git, open, onOpen, onClose, name, email, viewingAs, isSample, on, fields, onSeeAll, onMySettings, onRecorded, items, people, waiting, onAsking }: RiskCenterProps) {
  const store = useRisks(git, { name, viewingAs, isSample })
  const [month] = useState(() => riskMonth())
  const person = email.trim().toLowerCase()
  const [asked, setAsked] = useState(askedThisLoad)
  const [question, setQuestion] = useState(false)
  // Read again when it changes: an answer given in this page load.
  const [, setAnswers] = useState(0)
  const answered = answeredOf(person)
  const due = riskQuestionDue({ on, blocked: store.blocked, email: person, month, answered, askedThisLoad: asked, waiting: waiting || open })
  useEffect(() => { if (due) { askedThisLoad = true; setAsked(true); setQuestion(true) } }, [due])
  const answer = () => { markAnswered(person, month); setAnswers((count) => count + 1) }
  const asking = question && on && !open
  useEffect(() => { onAsking?.(asking) }, [asking, onAsking])
  return <>
    {question && on && !open && <Modal eyebrow={`RISKS · ${riskMonthName(month).toUpperCase()}`} title="Do you see any risks in the projects you work on?" form={false} onClose={() => setQuestion(false)}>
      <p>The risks you record are saved to Git storage, and everyone who uses the app sees them with your name.</p>
      <div className="modal-actions">
        <button type="button" className="ghost" onClick={() => setQuestion(false)}>Not now</button>
        <button type="button" className="ghost" onClick={() => { answer(); setQuestion(false) }}>No risks this month</button>
        <button type="button" className="primary" autoFocus onClick={() => { setQuestion(false); onOpen() }}>Record a risk</button>
      </div>
    </Modal>}
    {open && on && <RecordDialog kind={riskRecords.any} store={store} name={name} email={person} fields={fields} people={people} onSeeAll={onSeeAll} onMySettings={onMySettings} items={items} onClose={onClose} onSaved={() => { answer(); onRecorded?.() }} />}
  </>
}
