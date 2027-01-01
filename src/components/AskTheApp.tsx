import { actionGroups, matchActions, type ActionGroup, type AskSources } from '../askActions'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { adminActions, type Guidance, type HelpContext } from '../askHelp'
import { pageMeta } from '../pages/registry'
import { Drawer, EmptyState } from './ui'
import { mediaUrl, projectDocs } from '../docs'
import readme from '../../README.md?raw'
import { answer, askSourceWeights, buildIndex, whereFrom, type AskAnswer, type AskHit, type AskSource, type AskTarget, type Concept } from '../askTheApp'

// HLP-01…HLP-21: Ask the app — a drawer that answers "how do I…", "where do I find…" and "what can the app do?" from
// the documents of this build, searched in the browser (src/askTheApp.ts). Loaded on demand with its index (NFR-08).
// Answers are the documents' own passages as plain text; nothing is sent anywhere.
export interface AskNav {
  context: HelpContext
  can: Parameters<typeof adminActions>[1]
  edit: (id: import('../pageSettings').SettingId) => void
  launch: Record<NonNullable<import('../settingsTabs').AdminCommand['launch']>, () => void>
  canOpen: (target: AskTarget) => boolean
  open: (target: AskTarget) => void
  // Absent when the person cannot open the Tool Documentation page.
  openDoc?: (file: string, anchor: string) => void
}
interface Turn { id: number; question: string; reply: AskAnswer | { kind: 'actions' } }

const askSources = (): AskSource[] => {
  const doc = (file: string) => projectDocs.find((entry) => entry.file === file)
  const guide = doc('USER-GUIDE.md'), requirements = doc('REQUIREMENTS-SPECIFICATION.md')
  return [
    ...(guide ? [{ file: guide.file, label: guide.label, source: guide.source, weight: askSourceWeights[guide.file], inDocs: true }] : []),
    { file: 'README.md', label: 'README', source: readme, weight: askSourceWeights['README.md'], inDocs: false },
    ...(requirements ? [{ file: requirements.file, label: requirements.label, source: requirements.source, weight: askSourceWeights[requirements.file], inDocs: true }] : []),
  ]
}

// Only static content is cached. Queries and answers live in the open drawer.
const pending = import.meta.glob(['../../docs/changes/*.md', '!../../docs/changes/README.md'], { eager: true, query: '?raw', import: 'default' }) as Record<string, string>
const changes = [...Object.values(pending), projectDocs.find(doc => doc.file === 'RELEASE-NOTES.md')?.source ?? '']
let cachedIndex: ReturnType<typeof buildIndex> | undefined
export function AskTheApp({ nav, onClose, sources, currentKey, first = '' }: { first?: string; nav: AskNav; onClose: () => void; sources: () => AskSources; currentKey: string }) {
  const groups = actionGroups(sources())
  const [question, setQuestion] = useState('')
  const [turns, setTurns] = useState<Turn[]>([])
  const next = useRef(1)
  const input = useRef<HTMLInputElement>(null)
  const ask = (query = question) => {
    const text = query.trim()
    if (!text) { input.current?.focus(); return }
    const id = next.current++
    const reply = matchActions(groups, text) ? { kind: 'actions' as const } : answer(cachedIndex ??= buildIndex(askSources(), changes), text, nav.context)
    setTurns((list) => [{ id, question: text, reply }, ...list])
    setQuestion('')
    input.current?.focus()
  }
  // NAV-115: the question typed in Search the app is asked at once.
  const started = useRef(false)
  useEffect(() => { if (first && !started.current) { started.current = true; ask(first) } })
  const go = (target: AskTarget) => { if (nav.canOpen(target)) { onClose(); nav.open(target) } }
  const openDoc = nav.openDoc
  const hit = (entry: AskHit, key: string) => entry.concept ? <ConceptCard key={key} entry={entry} concept={entry.concept} nav={nav} go={go} onClose={onClose} /> : <PassageCard key={key} entry={entry} nav={nav} go={go} onClose={onClose} />
  return <Drawer eyebrow="HELP · DOCUMENTS OF THIS BUILD" title="Ask the app" onClose={onClose} guard={false} className="ask-drawer">
    <form className="ask-form" onSubmit={(event) => { event.preventDefault(); ask() }}>
      <label><span className="field-label">Your question</span><input ref={input} type="text" autoFocus autoComplete="off" maxLength={300} value={question} placeholder="How do I add a reminder?" onChange={(event) => setQuestion(event.target.value)} /></label>
      <div className="button-row"><button type="submit" className="primary">Ask</button></div>
    </form>
    <p className="muted">Offline help · {pageMeta(nav.context.page).label}. Your questions stay on this device.</p>
    <div className="ask-turns" aria-live="polite">
      {!turns.length && <div className="button-row ask-links">{['What can I do here?', 'App actions', 'Why is Save disabled?', 'Why is my data missing?', ...(nav.canOpen({ kind: 'page', page: 'admin', label: 'Admin' }) ? ['Admin settings'] : [])].map(choice =>
        <button type="button" className="text-button" key={choice} onClick={() => ask(choice)}>{choice}</button>)}</div>}
      {turns.map((turn) => <section key={turn.id} className="ask-turn" aria-label={`Answer to: ${turn.question}`}>
        <p className="ask-question"><strong>You asked:</strong> {turn.question}</p>
        {(turn.reply.kind === 'passages' || turn.reply.kind === 'guidance') && turn.reply.corrected && <p className="muted">Read as: {turn.reply.corrected}</p>}
        {turn.reply.kind === 'actions' && <ActionsPanel groups={matchActions(groups, turn.question) ?? []} onClose={onClose} admin={nav.canOpen({ kind: 'page', page: 'admin', label: 'Settings' }) ? () => ask('Admin settings') : undefined} />}
        {turn.reply.kind === 'guidance' && <HelpCard onClose={onClose} reply={turn.reply} nav={nav} go={go} ask={ask} />}
        {turn.reply.kind === 'guidance' && turn.reply.source.startsWith('Current page') && /^what can i do here\??$/i.test(turn.question) &&
          (nav.context.page === 'admin' ? <button type="button" className="text-button" onClick={() => ask('Admin settings')}>Admin settings</button>
            : <ActionsPanel groups={groups.filter(group => group.key === (currentKey === 'home' ? 'profile' : currentKey))} onClose={onClose} here />)}
        {turn.reply.kind === 'passages' && <Passages hits={turn.reply.hits} first={turn.reply.compared ? 2 : 1} render={(entry, at) => hit(entry, `${turn.id}-${at}`)} />}
        {turn.reply.kind === 'passages' && turn.reply.related && <div className="button-row ask-links" role="group" aria-label="Related concepts">
          <span className="muted">Related concepts:</span>
          {turn.reply.related.map((area) => <button type="button" className="text-button" key={area} onClick={() => ask(`What is ${area}?`)}>{area}</button>)}
        </div>}
        {turn.reply.kind === 'capabilities' && <>
          {turn.reply.intro && hit(turn.reply.intro, `${turn.id}-intro`)}
          <article className="ask-passage">
            <p className="ask-source">README › what the app does, area by area</p>
            <ul className="ask-features">{turn.reply.features.map((feature) => <li key={feature}>{feature}</li>)}</ul>
            <button type="button" className="text-button" onClick={() => ask('App actions')}>App actions</button>
          </article>
        </>}
        {turn.reply.kind === 'none' && <EmptyState title="Nothing in the documents of this build matches your question." detail={openDoc ? 'Try other words, e.g. the name of the page or the button, or read the User guide and find the words on the Tool Documentation page (Ctrl F).' : 'Try other words, e.g. the name of the page or the button.'} />}
        {turn.reply.kind === 'none' && openDoc && <div className="button-row ask-links"><button type="button" className="text-button" onClick={() => { onClose(); openDoc('USER-GUIDE.md', '') }}>Open the User guide →</button></div>}
      </section>)}
    </div>
  </Drawer>
}

// Rebuild from live rights on every render. Stored turns contain no action handlers or private page names.
function ActionsPanel({ groups, onClose, here, admin }: { groups: ActionGroup[]; onClose: () => void; here?: boolean; admin?: () => void }) {
  const [filter, setFilter] = useState('')
  const many = groups.length > 1
  const shown = groups.filter(group => [group.label, ...group.tasks, ...group.buttons.map(b => b.label), ...group.settings.map(b => b.label)]
    .some(label => label.toLowerCase().includes(filter.trim().toLowerCase())))
  return <article className="ask-passage">
    {many && <input type="search" aria-label="Filter actions" placeholder="Find a page or action" value={filter} onChange={event => setFilter(event.target.value)} />}
    {many && admin && 'admin settings'.includes(filter.trim().toLowerCase()) && <button type="button" className="text-button" onClick={admin}>Admin settings</button>}
    {!shown.length && !(many && admin && 'admin settings'.includes(filter.trim().toLowerCase())) && <p className="muted">{groups.length ? 'No matching actions.' : 'No available actions in this view.'}</p>}
    {shown.map(group => {
      const buttons = (items: ActionGroup['buttons']) => <div className="button-row ask-links">{items.map(button =>
        <button type="button" key={button.label} className="text-button" onClick={() => { onClose(); button.run() }}>{button.label}</button>)}</div>
      const content = <>
        {buttons(group.buttons.filter(button => !here || !button.label.startsWith('Go to ')))}
        {group.tasks.length > 0 && <p className="muted">{group.tasks.join(' · ')}</p>}
        {group.settings.length > 0 && <details><summary>Page settings</summary>{buttons(group.settings)}</details>}
      </>
      return many ? <details key={group.key} open={Boolean(filter.trim())}><summary>{group.label}</summary>{content}</details>
        : <div key={group.key}><p className="ask-source">{group.label}</p>{content}</div>
    })}
  </article>
}

type Actions = { nav: AskNav; go: (target: AskTarget) => void; onClose: () => void }

function TargetActions({ target, nav, go, onClose, compact }: Actions & { target: AskTarget; compact?: boolean }) {
  if (!nav.canOpen(target)) return null
  if (target.kind === 'settings') {
    const actions = adminActions(target, nav.can)
    const buttons = actions.map(action => <button type="button" className="text-button" key={action.label} onClick={() => {
      if (!nav.canOpen(target) || !adminActions(target, nav.can).some(current => current.label === action.label)) return
      if (action.kind === 'open') return go(target)
      onClose()
      if (action.kind === 'editor') nav.edit(action.id)
      else nav.launch[action.kind]()
    }}>{action.label}</button>)
    if (compact && actions.some(action => action.kind === 'editor')) return <details><summary>{target.label.split(' → ').at(-1)}</summary><div className="button-row ask-links">{buttons}</div></details>
    return <>{buttons}</>
  }
  return <button type="button" className="text-button" onClick={() => go(target)}>{compact ? target.label.split(' → ').at(-1) : 'Go to ' + target.label + ' →'}</button>
}

function HelpCard({ reply, nav, go, ask, onClose }: { onClose: () => void; reply: Guidance; nav: AskNav; go: (target: AskTarget) => void; ask: (query: string) => void }) {
  const allowed = reply.targets.filter(nav.canOpen)
  if (reply.adminMenu) return <article className="ask-passage">
    <p className="ask-source">{reply.source}</p>
    {!allowed.length && <p className="muted">Admin settings are unavailable in this view.</p>}
    {allowed.map(tab => {
      if (tab.kind !== 'settings' || tab.section) return null
      const sections = allowed.filter(t => t.kind === 'settings' && t.tab === tab.tab && t.section)
      if (!sections.length) return <TargetActions key={tab.tab} target={tab} nav={nav} go={go} onClose={onClose} compact />
      return <details key={tab.tab} open={reply.source === tab.label}>
        <summary>{tab.label}</summary>
        <div className="ask-settings">{sections.map(t => <TargetActions key={t.label} target={t} nav={nav} go={go} onClose={onClose} compact />)}</div>
      </details>
    })}
  </article>
  return <article className="ask-passage">
    <p className="ask-source">{reply.source}</p>
    {(!reply.targets.length || allowed.length > 0) && <p className="ask-text">{reply.text}</p>}
    {reply.targets.length > 0 && !allowed.length && <p className="muted">This destination is unavailable in your current view.</p>}
    <div className="button-row ask-links">
      {allowed.map(target => <TargetActions key={target.label} target={target} nav={nav} go={go} onClose={onClose} />)}
      {reply.choices.map(choice => <button key={choice} type="button" className="text-button" onClick={() => ask(choice)}>{choice}</button>)}
    </div>
  </article>
}

// HLP-06: the best passage first — of a comparison both sides (HLP-19) —, the others behind "More answers (n)".
function Passages({ hits, first, render }: { hits: AskHit[]; first: number; render: (entry: AskHit, at: number) => ReactNode }) {
  const [more, setMore] = useState(false)
  return <>
    {hits.slice(0, first).map(render)}
    {hits.length > first && !more && <div className="button-row"><button type="button" className="text-button" aria-expanded={false} onClick={() => setMore(true)}>More answers ({hits.length - first})</button></div>}
    {more && hits.slice(first).map((entry, at) => render(entry, at + first))}
  </>
}

// HLP-06, HLP-10: one passage — its source, its screenshot (User guide only, a file of this build), its lead line and
// steps with "Show all" for the whole passage, then where to go. Text only: never HTML from the documents.
function PassageCard({ entry, nav, go, onClose }: { entry: AskHit; nav: AskNav; go: (target: AskTarget) => void; onClose: () => void }) {
  const [all, setAll] = useState(false)
  const places = entry.targets.filter(nav.canOpen)
  const openDoc = entry.passage.inDocs ? nav.openDoc : undefined
  const src = entry.passage.image ? mediaUrl(entry.passage.image.src) : undefined
  const longer = entry.text.length > entry.brief.length + 20
  return <article className="ask-passage">
    <p className="ask-source">{whereFrom(entry.passage)}</p>
    {src && <a className="ask-image" href={src} target="_blank" rel="noreferrer" title="Open the picture full size"><img src={src} alt={entry.passage.image?.alt ?? ''} loading="lazy" /></a>}
    <p className="ask-text">{all ? entry.text : entry.brief}</p>
    {(longer || places.length > 0 || openDoc) && <div className="button-row ask-links">
      {longer && <button type="button" className="text-button" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show less' : 'Show all'}</button>}
      {places.map(target => <TargetActions key={target.label} target={target} nav={nav} go={go} onClose={onClose} />)}
      {openDoc && <button type="button" className="text-button" onClick={() => { onClose(); openDoc(entry.passage.file, entry.passage.anchor) }}>Open in Tool Documentation →</button>}
    </div>}
  </article>
}

// HLP-17: a concept of the User guide — its heading, the sentence of what it is, the bullets with their bold term and
// the closing sentence, then the places it names and Open in the User guide → at its section. Text only: the parts are
// the guide's words as plain text in elements of this component, never HTML from the document.
function ConceptCard({ entry, concept, nav, go, onClose }: { entry: AskHit; concept: Concept; nav: AskNav; go: (target: AskTarget) => void; onClose: () => void }) {
  const places = concept.targets.filter(nav.canOpen)
  const openDoc = nav.openDoc
  return <article className="ask-passage ask-concept">
    <p className="ask-source">{whereFrom(entry.passage)}</p>
    <p className="ask-concept-title" role="heading" aria-level={3}>{concept.title}</p>
    {concept.lead && <p className="ask-concept-text">{concept.lead}</p>}
    <ul className="ask-concept-list">{concept.items.map((item, at) => <li key={at}>{item.term && <strong>{item.term}:</strong>} {item.text}</li>)}</ul>
    {concept.closing && <p className="ask-concept-text">{concept.closing}</p>}
    {(places.length > 0 || openDoc) && <div className="button-row ask-links">
      {places.map(target => <TargetActions key={target.label} target={target} nav={nav} go={go} onClose={onClose} />)}
      {openDoc && <button type="button" className="text-button" onClick={() => { onClose(); openDoc('USER-GUIDE.md', concept.anchor) }}>Open in the User guide →</button>}
    </div>}
  </article>
}
