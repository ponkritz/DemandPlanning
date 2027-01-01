import { useEffect, useEffectEvent, useMemo, useState } from 'react'
import { Modal, Notice, WriteBlocked } from './ui'
import { PiGroupsEditorFor, PiMeetingSettingsEditorFor, saveGroupDividerCounts } from './PiMeetingSettingsPanel'
import { groupDividerCountsHelp, groupDividerCountsLabel } from '../piMeetingSettings'
import { type ConfirmSource, continueWhy, insightsLineText, epicNameOf, everyFeatureGrouped, featuresIn, hiddenAgendaText, hiddenGroupsText, hiddenTeamText, meetingConfirmModel, movedReadKey, noGroupsText, notIncludedRow, notIncludedText, notOnAgenda, readingText, savedOnContinueText, savingWhy, notSavedText, saveTickFirst, sharedRead } from '../piMeetingConfirm'
import { movedHere, movedReadBlock, movedResult, movedUnread, readMovedFeatures, withMoved } from '../piMeetingPrepare'
import { movedReadNote } from '../piMeetingMoved'
import { meetingPi } from '../piMeeting'
import type { MeetingSettings } from '../piMeetingSettings'
import type { PiFormStore } from '../usePiFormSetup'

// PIR-234…PIR-238: the confirmation of the Agenda and the groups before the FULL PI Review Meeting is built — opened by
// Conduct PI Meeting, Download .pptx and Open PI Meeting with the whole deck (PI Review) and Open PI Meeting with the whole
// deck (PI Review Testing). It reads nothing but the history of the moved Features (PIR-238, the build's own read, which
// the build then does not repeat), builds nothing and writes nothing but the one tick of PIR-280, which Continue saves first (the editor's own saver); Continue then runs the clicked action. Loaded on demand.
// PIR-237: the editors' right — the form setup store, why it cannot be changed (formSetupBlock: required, fails closed) and
// the saver's name.
export type { ConfirmSource }
export interface ConfirmEditors { store?: PiFormStore; block: string; by: string }
type Editing = 'groups' | 'presentation' | null

export default function PiMeetingConfirm({ source, editors, actionWhy, onContinue, onClose }: { source: ConfirmSource; editors: ConfirmEditors; actionWhy: string; onContinue: () => void; onClose: () => void }) {
  const { pi, rows, settings, context, config, pat, readBlocked } = source
  const name = meetingPi(pi)
  const [at] = useState(() => new Date())
  const [editing, setEditing] = useState<Editing>(null)
  const withGroups = Boolean(settings?.teams.length)
  // PIR-238: the candidates exactly as the build finds them (movedOf.here); none without groups (nothing is counted).
  const candidates = useMemo(() => withGroups ? movedHere({ pi, rows, context }) : [], [withGroups, pi, rows, context])
  // PIS-04: the Insight slides the panel gives, read once when the pop-up opens (a read of the Insights file, nothing written).
  const [insightCount, setInsightCount] = useState<number | null>(null)
  const readInsights = useEffectEvent(() => source.insightSlides?.())
  useEffect(() => { let live = true; void readInsights()?.then((value) => { if (live) setInsightCount(value) }, () => undefined); return () => { live = false } }, [])
  const key = candidates.length ? movedReadKey(pi, candidates) : ''
  const blocked = movedReadBlock({ config, readBlocked })
  const [progress, setProgress] = useState<{ key: string; done: number; total: number } | null>(null)
  const [finished, setFinished] = useState<{ key: string; note: string } | null>(null)
  const done = finished?.key === key ? finished : null
  const lists = useMemo(() => [{ pi, candidates }], [pi, candidates])
  // A read is needed while a candidate's history is not in memory and the history can be read; once this pop-up's read
  // ended (read, failed or refused) its result stands.
  const reading = Boolean(key && !blocked && !done && movedUnread(lists).length)
  const startRead = useEffectEvent((at: string) => {
    let live = true
    const { promise, stop } = sharedRead(at, (onProgress) => readMovedFeatures(lists, { config, pat, readBlocked, iterations: context?.iterations }, onProgress), (count, total) => { if (live) setProgress({ key: at, done: count, total }) })
    promise.then((result) => { if (live) setFinished({ key: at, note: result.note }) }, () => { if (live) setFinished({ key: at, note: movedReadNote(movedUnread(lists).length, 'the history could not be read') }) })
    return () => { live = false; stop() }
  })
  useEffect(() => { if (reading) return startRead(key) }, [key, reading])
  // From the histories in memory (re-derived on every render: after the read they hold what was read).
  const result = movedResult(lists, blocked, context?.iterations)
  const note = done ? done.note : result.note
  const counted = withMoved(rows, result.moved[0]?.moved ?? [], context)
  const titles = useMemo(() => new Map((context?.items ?? []).filter((item) => item.workItemType === 'Epic').map((item) => [item.id, item.title])), [context])
  const model = meetingConfirmModel({ pi: name, settings, rows: counted, epicTitle: epicNameOf(titles), at, builtBy: source.builtBy, team: source.team })
  const editBlock = editors.block || (editors.store ? '' : 'The PI Review form setup is not available on this page.')
  // PIR-280: the tick is a pending choice (the saved value until it is touched); Continue saves it first, and only after a
  // successful save — once the page has the saved setup, so the build reads it, not a stale one — runs the clicked build.
  const saved = Boolean(source.settings?.groupDividerCounts)
  const [pending, setPending] = useState<boolean | null>(null)
  const ticked = pending ?? saved, changed = ticked !== saved
  const [saving, setSaving] = useState(false)
  const [notSaved, setNotSaved] = useState('')
  const [after, setAfter] = useState<{ before: MeetingSettings | undefined } | null>(null)
  const goOn = useEffectEvent(() => onContinue())
  useEffect(() => { if (after && source.settings !== after.before) goOn() }, [after, source.settings])
  const why = saving || after ? savingWhy : continueWhy({ pi: name, reading, actionWhy })
  async function cont() {
    if (!changed) return onContinue()
    // Fail closed at the click too (the right may have gone since the tick): no write, no build.
    if (editBlock || !editors.store) return setNotSaved(notSavedText(editBlock || 'The PI Review form setup is not available on this page.'))
    const { store, by } = editors, value = ticked
    setSaving(true); setNotSaved('')
    const result = await saveTickFirst(true, () => saveGroupDividerCounts(store, by, value))
    setSaving(false)
    if (!result.proceed) return setNotSaved(notSavedText(result.reason))
    if (result.saved) setAfter({ before: source.settings }); else onContinue()
  }
  const count = progress?.key === key ? progress : null
  const editGroups = <button type="button" className="ghost" disabled={Boolean(editBlock)} title={editBlock || undefined} onClick={() => setEditing('groups')}>Edit teams…</button>
  return <Modal wide eyebrow="PI REVIEW · MEETING" title={`Check the Agenda and the teams of ${name}`} onClose={onClose} form={false}>
    <div className="pir-confirm">
      <p>The meeting is built when you continue. Check the Agenda and which Epics fall under its teams first.</p>
      <WriteBlocked reason={editBlock} />
      {insightCount != null && insightCount > 0 && <p className="muted" role="status">{insightsLineText(insightCount)}</p>}
      {model.groupNotes && <Notice tone="warning">{model.groupNotes}</Notice>}
      {model.noGroups ? <>
        <p>{noGroupsText}</p>
        <div className="button-row">{editGroups}</div>
      </> : <>
        {model.hiddenAgenda && <Notice tone="warning">{hiddenAgendaText}</Notice>}
        {model.hiddenGroups && <Notice tone="warning">{hiddenGroupsText}</Notice>}
        <div className="pir-confirm-head"><h3>Agenda</h3><button type="button" className="ghost" disabled={Boolean(editBlock)} title={editBlock || undefined} onClick={() => setEditing('presentation')}>Edit meeting presentation…</button></div>
        <p className="pir-confirm-agenda">{model.agenda}</p>
        <div className="pir-confirm-head"><h3>Teams</h3>{editGroups}</div>
        {reading ? <p className="muted" role="status">{readingText(name, count?.done ?? 0, count?.total ?? movedUnread(lists).length)}</p> : <>
          {note && <Notice tone="warning">{note.trim()}</Notice>}
          <div className="azure-table pir-teams"><table aria-label="Teams"><thead><tr><th className="num">Order</th><th>Team</th><th>Epics</th><th className="num">{featuresIn(name)}</th></tr></thead><tbody>
            {model.groups.map((group) => <tr key={group.order}><td className="num">{group.order}</td><td>{group.label}</td><td>{group.epics.join(', ')}</td><td className="num">{group.count}</td></tr>)}
            <tr className="pir-general-row"><td className="num">Last</td><td>{model.general.name}</td><td>{model.general.epics.join(', ')}</td><td className="num">{model.general.included ? model.general.shown ? model.general.count : notOnAgenda(name) : notIncludedRow(model.general.name)}</td></tr>
          </tbody></table></div>
          <label className="check"><input type="checkbox" aria-describedby="pi-divider-counts-help" checked={ticked} disabled={Boolean(editBlock) || saving || Boolean(after)} title={editBlock || undefined} onChange={(event) => { setPending(event.target.checked); setNotSaved('') }} />{groupDividerCountsLabel}</label>
          {changed && <small className="muted" role="status">{savedOnContinueText}</small>}
          <small id="pi-divider-counts-help">{groupDividerCountsHelp}</small>
          {model.hiddenTeam && <Notice tone="warning">{hiddenTeamText}</Notice>}
          {notSaved && <Notice tone="error">{notSaved}</Notice>}
          <h3>Epics of {name} in no team</h3>
          {model.noGroupEpics.length ? <ul className="pir-confirm-list">{model.noGroupEpics.map((epic) => <li key={epic.id ?? 'none'}>{epic.name}: {epic.count} Feature{epic.count === 1 ? '' : 's'}</li>)}</ul> : <p className="muted">{everyFeatureGrouped(name)}</p>}
          {model.noGroupEpics.length > 0 && model.general.included && <small className="muted">Their Features fall into {model.general.name}.</small>}
          {model.general.leftOut && <p className="pir-confirm-left" role="status">{notIncludedText(model.general.leftOut)}</p>}
        </>}
      </>}
    </div>
    <div className="modal-actions"><WriteBlocked reason={why} /><button type="button" className="ghost" onClick={onClose}>Cancel</button><button type="button" className="primary" disabled={Boolean(why)} onClick={() => void cont()}>Continue</button></div>
    {editing === 'groups' && editors.store && <PiGroupsEditorFor store={editors.store} block={editBlock} by={editors.by} items={context?.items} onClose={() => setEditing(null)} />}
    {editing === 'presentation' && editors.store && <PiMeetingSettingsEditorFor store={editors.store} block={editBlock} by={editors.by} items={context?.items} onClose={() => setEditing(null)} />}
  </Modal>
}
