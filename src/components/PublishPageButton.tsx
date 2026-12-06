import { useEffect, useMemo, useRef, useState } from 'react'
import { exportStamp } from '../printExport'
import { collectPage } from '../publishCollect'
import { cutReportPage, readPageFilters, hasPeople, minPeople, noScheduleNote, otherNamesNote, rememberPeopleChoices, rememberedPeopleChoices, reportCounts, reportTargetId, type CollectedPage, type PageFilter, type PeopleChoices } from '../publishReport'
import { runPublish } from '../publishRun'
import { chooseTarget, currentTarget, targetKind } from '../publishTarget'
import { publishFileName } from '../standaloneHtml'
import { Modal, Notice, WriteBlocked } from './ui'

// PUB-01, PUB-02, PUB-12…PUB-14 Publish interactive HTML… of a report page: a ghost button in the page actions (Page draws
// it first), disabled with the reason when the person may not publish the page (UI-STANDARDS §6: a disabled button says
// why). It reads what the page shows (src/publishCollect.ts) when it is pressed and opens the pop-up (UI-STANDARDS §4):
// what the file contains, the filters, what is left out, People's figures where the page has them (PUB-08), the file
// it overwrites, and Cancel / Publish now. Published now only (PUB-13), as a Background job (UI-STANDARDS §8).

export interface PublishPage { key: string; name: string; group: string; month?: string; publishedBy: string; reason: string; sample: boolean }
export function PublishPageButton({ page }: { page: PublishPage }) {
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState<{ collected: CollectedPage; filters: PageFilter[] } | null>(null)
  const start = () => {
    const root = button.current?.closest('section.content') ?? null
    let filters: PageFilter[] = []
    try { filters = readPageFilters(JSON.parse(root?.getAttribute('data-publish-filters') ?? '[]')) } catch { filters = [] }
    setOpen({ collected: collectPage(root), filters })
  }
  return <>
    <button ref={button} type="button" className="ghost publish-page-button" disabled={Boolean(page.reason)} title={page.reason || 'Publish what this page shows as one offline interactive HTML file'} onClick={start}>Publish interactive HTML…</button>
    <WriteBlocked reason={page.reason} />
    {open && <PublishReportDialog page={page} collected={open.collected} filters={open.filters} onClose={() => setOpen(null)} />}
  </>
}

function PublishReportDialog({ page, collected, filters, onClose }: { page: PublishPage; collected: CollectedPage; filters: PageFilter[]; onClose: () => void }) {
  const id = reportTargetId(page.key)
  const how = targetKind()
  const [target, setTarget] = useState<string | null | undefined>(undefined)
  const [again, setAgain] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const people = hasPeople(collected)
  const [choice, setChoice] = useState<PeopleChoices>(() => rememberedPeopleChoices(page.key))
  const choose = (change: Partial<PeopleChoices>) => setChoice((current) => ({ ...current, ...change }))
  useEffect(() => { let live = true; void currentTarget(id).then((value) => { if (live) setTarget(value) }, () => { if (live) setTarget(null) }); return () => { live = false } }, [id])
  const prepare = (now: Date) => cutReportPage(collected, { name: page.name, group: page.group, month: page.month, filters, publishedBy: page.publishedBy, now, at: exportStamp(now), choices: choice })
  const [opened] = useState(() => new Date())
  // eslint-disable-next-line react-hooks/exhaustive-deps -- worked out again only when the choices change
  const preview = useMemo(() => prepare(opened), [opened, choice.names, choice.hideSmall])
  const { tables, rows, tiles } = reportCounts(preview)
  // PUB-14: nothing to publish, or the synthetic sample.
  const problem = page.sample ? `Sample data is shown: load your Azure DevOps data to publish ${page.name}.` : !collected.tiles.length && !collected.tables.length ? `Nothing to publish on ${page.name}: it shows no table or tile.` : ''
  const publish = async () => {
    setBusy(true); setError('')
    try {
      if (how !== 'download' && (!target || again)) { const chosen = await chooseTarget(id, page.name); if (!chosen) { setBusy(false); return } setTarget(chosen) }
      if (people) rememberPeopleChoices(page.key, choice)
      runPublish({ pageId: id, name: page.name, prepare, interactive: true })
      onClose()
    } catch (failure) { setError(`The file could not be chosen: ${failure instanceof Error ? failure.message : String(failure)}`); setBusy(false) }
  }
  return <Modal eyebrow={`PUBLISH · ${page.name.toUpperCase()}`} title="Publish interactive HTML" onClose={() => { if (!busy) onClose() }}>
    <form className="pgb-form publish-form" noValidate onSubmit={(event) => { event.preventDefault(); void publish() }}>
      {problem ? <Notice tone="error">{problem}</Notice>
        : <Notice tone="warning" className="publish-warning"><strong>This file contains {tables} table{tables === 1 ? '' : 's'} ({rows} row{rows === 1 ? '' : 's'}) and {tiles} tile{tiles === 1 ? '' : 's'} of {page.name} as shown, with your filters.</strong> Anyone who receives it can read them. (Your filters: {preview.meta.cut.length ? preview.meta.cut.join(' · ') : 'as shown, no filter'}.) An offline file in the viewer of the On-Demand pages — sort, search and Export in each table; no network, no PAT.</Notice>}
      {!problem && preview.meta.notes.filter((note) => note !== otherNamesNote).map((note) => <p key={note} className="muted">{note}</p>)}
      {!problem && people && <fieldset className="publish-schedule publish-hours publish-people"><legend>People’s figures</legend>
        <div className="publish-modes">
          <label className="check"><input type="radio" name="publish-people" checked={!choice.names} onChange={() => choose({ names: false })} />Totals only</label>
          <label className="check"><input type="radio" name="publish-people" checked={choice.names} onChange={() => choose({ names: true })} />By team member, with names</label>
        </div>
        {choice.names && <Notice tone="warning" className="publish-names-warning"><strong>This file will contain the figures of named team members (their hours, capacity and utilization).</strong> Anyone who receives the file can read each person’s figures — also people who may not see this page in the app. Its header says so.</Notice>}
        <label className="check"><input type="checkbox" checked={choice.hideSmall && !choice.names} disabled={choice.names} onChange={(event) => choose({ hideSmall: event.target.checked })} />Hide figures from fewer than {minPeople} people</label>
        <small>{choice.names ? 'Not with names: the file holds each person’s figures.' : `Totals only: a table of team members keeps only its Total row; a figure from fewer than ${minPeople} people reads “fewer than ${minPeople} people” when ticked.`}</small>
        <small>Remembered for this page on this computer. {otherNamesNote}</small>
      </fieldset>}
      {!problem && !people && <p className="muted">{otherNamesNote}</p>}
      <div className="publish-target">
        <strong>File</strong>
        {how === 'download' ? <p>This browser cannot write to a chosen file (or its policy blocks it): Publish now downloads <code>{publishFileName(page.name)}</code> to your Downloads folder instead.</p>
          : target === undefined ? <p className="muted" role="status">Looking for the file…</p>
          : target && !again ? <p><code>{target}</code> — overwritten by each publish.{' '}<button type="button" className="text-button" onClick={() => setAgain(true)}>Choose another file…</button></p>
          : <p>{again ? 'Publish now asks for the file again.' : 'Not chosen yet: Publish now asks where to save it'} (suggested <code>{publishFileName(page.name)}</code>); {how === 'desktop' ? 'the app remembers the folder and name for this page on this computer.' : 'this browser remembers it for this page.'}</p>}
      </div>
      <p className="muted">{noScheduleNote}</p>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions"><button type="button" className="ghost" disabled={busy} onClick={onClose}>Cancel</button><button className="primary" disabled={busy || Boolean(problem)} title={problem || undefined}>{busy ? 'Publishing…' : 'Publish now'}</button></div>
    </form>
  </Modal>
}
