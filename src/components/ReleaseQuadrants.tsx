import { streamLabel } from '../streams'
import { formatDate, formatDateTime, monthName } from '../format'
import { completedCount, supportedCount, uncounted, type ReleaseStream } from '../releaseOverview'
import { Panel, Pill } from './ui'

// Overview Releases tab: the summary lines first ("CP [2] : Care Pathways 3.1, Care Pathways 3.2"), next to them the
// Supported summary in the same format (DP's Supported Releases, S&S IT's releases with a document dated in the month —
// QV-33), then a 2x2 with one quadrant per stream (counts and the Titles of its documents approved in the month) and a
// last quadrant with the totals.
export interface SupportedLine { name: string; releases: string[]; stream?: ReleaseStream; why?: string }
const whyOf = (line: SupportedLine) => line.releases.length ? '' : line.why || (line.stream ? uncounted(line.stream) : '')
const nothingYet = 'no stream has data yet'
// QV-133: the streams without data, named under the total: they are not a 0.
function Missing({ entries }: { entries: { name: string; why: string }[] }) {
  const reasons = [...new Set(entries.map((entry) => entry.why))]
  return entries.length ? <p className="warning-text release-missing">Not in the total: {reasons.map((why) => `${entries.filter((entry) => entry.why === why).map((entry) => streamLabel(entry.name)).join(', ')} (${why})`).join('; ')}.</p> : null
}
// QV-66: a stream the Streams filter leaves out stays listed, greyed and marked "Not counted"; the totals ignore it.
type Counted = (name: string) => boolean
const all: Counted = () => true
export const NotCounted = () => <Pill>Not counted</Pill>
export function SupportedSummary({ lines, month, counted = all, note = '' }: { lines: SupportedLine[]; month: string; counted?: Counted; note?: string }) {
  const total = lines.filter((line) => counted(line.name)).reduce((sum, line) => sum + line.releases.length, 0)
  const missing = lines.filter((line) => counted(line.name) && whyOf(line)).map((line) => ({ name: line.name, why: whyOf(line) }))
  const none = missing.length > 0 && missing.length === lines.filter((line) => counted(line.name)).length
  return <Panel className="release-summary supported-summary" eyebrow="SUPPORTED" title={`${monthName(month)} · ${none ? nothingYet : `${total} supported release${total === 1 ? '' : 's'}`}`} info={`Supported releases of the month. Digital Platform: a milestone Done. Interoperability: a Release Plan, Release Notes or Verification Report signed. Tool Validations: tools with a validation document. Service Platform: a document last modified in the month.${note ? ` ${note}` : ''}`}>
    <Missing entries={missing} />
    <ul>{lines.map((line) => <li key={line.name} className={counted(line.name) ? undefined : 'not-counted'}>{!counted(line.name) && <><NotCounted />{' '}</>}<strong>{streamLabel(line.name)} [{whyOf(line) ? '—' : line.releases.length}]</strong> : {whyOf(line) ? <span className="muted">{whyOf(line)}</span> : line.releases.length ? line.releases.join(', ') : <span className="muted">none</span>}</li>)}</ul>
  </Panel>
}
export function ReleaseQuadrants({ streams, month, supported = [], counted = all, note = '' }: { streams: ReleaseStream[]; month: string; supported?: SupportedLine[]; counted?: Counted; note?: string }) {
  // SET-46: the item ⚙ of the figure a shared setting drives (null on other pages and without the right, SET-53).
  // QV-66: only the counted streams.
  const releases = streams.filter((stream) => counted(stream.name)).reduce((sum, stream) => sum + completedCount(stream), 0)
  const documents = streams.filter((stream) => counted(stream.name)).reduce((sum, stream) => sum + stream.documents, 0)
  // QV-133: a stream without data shows — instead of 0; with none of them the total is — too.
  const missing = streams.filter((stream) => counted(stream.name) && uncounted(stream) && !completedCount(stream)).map((stream) => ({ name: stream.name, why: uncounted(stream) }))
  const none = missing.length > 0 && missing.length === streams.filter((stream) => counted(stream.name)).length
  const shown = (stream: ReleaseStream, count: number) => uncounted(stream) && !count ? '—' : count
  const totals = none && !releases ? '—' : String(releases), documentTotals = none && !documents ? '—' : String(documents)
  const out = (stream: ReleaseStream) => counted(stream.name) ? undefined : 'not-counted'
  return <>
    <div className="release-summaries">
    <Panel className="release-summary" eyebrow="RELEASES" title={`${monthName(month)} · ${none && !releases ? nothingYet : `${releases} release${releases === 1 ? '' : 's'}`}`} info={`Releases with documents approved in the month (UTC), per stream. Digital Platform counts Completed Releases (DT Done) and Supported Releases (DT, SFV, PRD or RPE Done). Model releases come from the Service Platform Windchill export, under Content / Model. Each release counts once.${note ? ` ${note}` : ''}`}>
      <Missing entries={missing} />
      <ul>{streams.map((stream) => <li key={stream.id} className={out(stream)}>{!counted(stream.name) && <><NotCounted />{' '}</>}<strong>{streamLabel(stream.name)} [{shown(stream, completedCount(stream))}]</strong> : {uncounted(stream) && !stream.releases.length ? <span className="muted">{uncounted(stream)}</span> : stream.releases.length ? stream.releases.map((entry) => `${[entry.name, entry.release].filter(Boolean).join(' ')}${entry.type ? ` (${entry.type})` : ''}`).join(', ') : <span className="muted">—</span>}</li>)}</ul>
    </Panel>
    {supported.length > 0 && <SupportedSummary lines={supported} month={month} counted={counted} note={note} />}
    </div>
    <section className="release-quadrants" aria-label={`Release counts in ${monthName(month)}`}>
      {streams.map((stream) => <Panel key={stream.id} className={`release-quadrant${counted(stream.name) ? '' : ' not-counted'}`} eyebrow={counted(stream.name) ? 'STREAM' : 'STREAM · NOT COUNTED'} title={streamLabel(stream.name)} detail={!counted(stream.name) ? 'Not counted: left out by the Streams filter (the totals ignore it)' : stream.about ? `${stream.about}${stream.fetchedAt ? ` · Data fetched ${formatDateTime(stream.fetchedAt)}` : ''}` : stream.notSetUp ? `Not set up: add a connection named “${stream.name}” (Admin → Streams → Default connections)` : stream.fetchedAt ? `Data fetched ${formatDateTime(stream.fetchedAt)}` : 'Not fetched yet'}>
        <div className="quadrant-counts"><div><strong>{shown(stream, completedCount(stream))}</strong><span>{supportedCount(stream) != null ? 'completed' : `release${completedCount(stream) === 1 ? '' : 's'}`}</span></div><div><strong>{shown(stream, supportedCount(stream) ?? stream.documents)}</strong><span>{supportedCount(stream) != null ? 'supported' : `document${stream.documents === 1 ? '' : 's'}`}</span></div></div>
        {stream.noData && <p className="warning-text">No data ({stream.noData}).</p>}
        {uncounted(stream) && !stream.titles.length ? null : stream.titles.length ? <ul className="quadrant-titles">{stream.titles.map((doc) => <li key={`${doc.id}:${doc.release}`}>{doc.url ? <a href={doc.url} target="_blank" rel="noreferrer">{doc.title}</a> : <span>{doc.title}</span>}<small>{[doc.release, doc.approvalDate ? formatDate(doc.approvalDate) : ''].filter(Boolean).join(' · ')}</small></li>)}</ul> : <p className="muted">{stream.about ? `No Feature closed in ${monthName(month)}.` : stream.supported != null ? `No DT, SFV, PRD or RPE Done in ${monthName(month)}.` : `No documents approved in ${monthName(month)}.`}</p>}
      </Panel>)}
      <Panel className="release-quadrant release-quadrant-total" eyebrow="ALL STREAMS" title={none && !releases && !documents ? 'No stream has data yet' : `${releases} release${releases === 1 ? '' : 's'} · ${documents} document${documents === 1 ? '' : 's'}`} detail={`${monthName(month)}, per stream${streams.some((stream) => !counted(stream.name)) ? '; the streams not counted are left out of the total' : ''}.`}>
        <table><thead><tr><th>Stream</th><th>Releases</th><th>Documents</th></tr></thead><tbody>{streams.map((stream) => <tr key={stream.id} className={out(stream)}><td>{streamLabel(stream.name)}{!counted(stream.name) && <small>Not counted</small>}</td><td>{shown(stream, completedCount(stream))}{supportedCount(stream) != null && <small> completed</small>}</td><td>{supportedCount(stream) != null ? <>{shown(stream, supportedCount(stream)!)}<small> supported</small></> : shown(stream, stream.documents)}</td></tr>)}<tr className="matrix-total"><td>Total</td><td>{totals}</td><td>{documentTotals}</td></tr></tbody></table>
      </Panel>
    </section>
  </>
}
