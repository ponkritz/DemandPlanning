import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { projectApiBase, readAzureWorkItems, readChildItems } from '../azureDevOps'
import type { AzureWorkItem } from '../domain'
import type { FieldSetup } from '../recordFields'
import { closeOffer, createBlocked, featureEpicEvent, offersCreateFeature, storyProgress, type FeatureKind } from '../recordFeature'
import type { AnyRecords, RecordItem } from '../records'
import { useWriteBlock } from '../useCan'
import type { AzureWorkspace } from '../useAzureWorkspace'
import { useSettingGear } from '../usePageSettingsGear'
import type { RecordsStore } from '../useRecords'
import type { DataColumn } from './DataTable'
import { CreateFeatureDialog, EndFromFeature } from './RecordFeatureDialogs'
import { Notice, WriteBlocked } from './ui'

// RFE-01…RFE-08 Create Feature on the pages Improvements and AI Initiatives (not Risks): per open entry without a Feature
// the row action Create Feature… for the holders of the kind's manage permission with the right to create work items
// (azure.write, CON-102) — the pop-up (RFE-03), the background job that creates the Feature and its User Stories by the
// app's one write path and links the Feature to the entry in the kind's file (RFE-05) — and the column Feature with its
// ID (a link to Azure DevOps), State and User Stories progress, read with the person's PAT (RFE-06), and the offer to
// end the entry once the Feature is finished (RFE-07). Part of the lazy Records chunk (NFR-08).
export type RecordsAzure = Pick<AzureWorkspace, 'config' | 'pat' | 'isSample' | 'items' | 'featureCreated'>
interface Tracked { feature?: AzureWorkItem; stories: AzureWorkItem[] }
// At most this many Features are read per visit (one batch, then the children of each).
const maxTracked = 50

export function useRecordFeatures({ kindKey, kind, store, name, manage, setup, azure }: { kindKey: string; kind: AnyRecords; store: RecordsStore; name: string; manage: boolean; setup: FieldSetup; azure?: RecordsAzure }) {
  const { spec } = kind
  const on = Boolean(spec.createFeature) && (kindKey === 'improvements' || kindKey === 'initiatives')
  const featureKind = kindKey as FeatureKind
  const block = useWriteBlock()
  const gear = useSettingGear()
  const [creating, setCreating] = useState<RecordItem | null>(null)
  const [ending, setEnding] = useState<RecordItem | null>(null)
  const [read, setRead] = useState<{ key: string; byId: Map<number, Tracked>; error: string } | null>(null)
  const [round, setRound] = useState(0)
  const epic = on ? kind.featureEpicOf(store.file) : null
  const config = azure?.config ?? null, pat = azure?.pat ?? '', items = azure?.items
  const connected = Boolean(config && pat)
  const linked = useMemo(() => on ? [...new Set(kind.live(store.file).flatMap((entry) => entry.feature ? [entry.feature.id] : []))].sort((a, b) => a - b).slice(0, maxTracked) : [], [on, kind, store.file])
  const key = `${linked.join(',')}#${round}`
  // RFE-02: the Epic saved in Admin or with the item ⚙ — the kind's file read again.
  const { reload } = store
  useEffect(() => {
    if (!on) return
    const follow = (event: Event) => { if ((event as CustomEvent).detail === kindKey) void reload() }
    window.addEventListener(featureEpicEvent, follow)
    return () => window.removeEventListener(featureEpicEvent, follow)
  }, [on, kindKey, reload])
  // RFE-06: the created Features and their children, read when the page shows them (and after ↻ or a create).
  useEffect(() => {
    if (!on || !config || !pat || azure?.isSample || !linked.length) return
    let active = true
    void (async () => {
      const byId = new Map<number, Tracked>()
      try {
        const features = await readAzureWorkItems(config, pat, linked)
        for (const feature of features) byId.set(feature.id, { feature, stories: await readChildItems(config, pat, feature.id) })
        if (active) setRead({ key, byId, error: '' })
      } catch (failure) { if (active) setRead({ key, byId, error: failure instanceof Error ? failure.message : String(failure) }) }
    })()
    return () => { active = false }
  }, [on, config, pat, azure?.isSample, linked, key])
  // What the page knows of a Feature: the read above, else the loaded data (the board, or what this visit created).
  const tracked = useCallback((id: number): Tracked => {
    const fresh = read?.byId.get(id)
    if (fresh) return fresh
    return { feature: items?.find((item) => item.id === id && item.workItemType === 'Feature'), stories: items?.filter((item) => item.parentId === id) ?? [] }
  }, [read, items])
  if (!on) return null
  const rightReason = !manage ? block.noteFor(`for ${spec.many}`, `${kindKey}.manage` as 'improvements.manage') : block.why('azure.write')
  const reason = createBlocked({ rightReason, fileReason: store.blocked, isSample: Boolean(azure?.isSample), connected, epicId: epic?.id ?? null, kind: featureKind })
  const reading = connected && !azure?.isSample && linked.length > 0 && read?.key !== key
  const urlOf = (id: number) => tracked(id).feature?.url ?? (config ? `${projectApiBase(config)}/_workitems/edit/${id}` : '')
  const textOf = (entry: RecordItem) => {
    if (!entry.feature) return ''
    const { feature, stories } = tracked(entry.feature.id)
    return [`#${entry.feature.id}`, feature?.state, feature ? storyProgress(stories, entry.feature.id).text : ''].filter(Boolean).join(' · ')
  }
  const column: DataColumn<RecordItem> = {
    id: 'feature', label: 'Feature', value: (entry) => entry.feature?.id ?? '', shown: textOf, groupable: false,
    render: (entry) => {
      if (!entry.feature) return '—'
      const id = entry.feature.id, { feature, stories } = tracked(id)
      const offer = manage ? closeOffer(spec, entry, feature?.state, setup) : null
      return <span className="record-feature">
        <a href={urlOf(id)} target="_blank" rel="noreferrer" aria-label={`Open Feature #${id} in Azure DevOps`}>#{id}</a>
        {feature ? <> · <span className="record-feature-state">{feature.state}</span> · <span className="muted">{storyProgress(stories, id).text}</span></> : reading ? <span className="muted"> · reading…</span> : connected ? <span className="muted"> · not readable</span> : null}
        {offer && <small className="record-feature-offer">Feature {feature?.state}: <button type="button" className="text-button" disabled={Boolean(store.blocked)} title={store.blocked || undefined} aria-label={`${offer.button.replace(/…$/, '')} ${entry.title}…`} onClick={() => setEnding(entry)}>{offer.button}</button></small>}
      </span>
    },
  }
  // RFE-01: only on an open entry without a Feature — an ended one (Closed, Stopped) is reopened first.
  const action = (entry: RecordItem): ReactNode => offersCreateFeature({ manage, hasFeature: Boolean(entry.feature), ended: kind.isEnded(entry) })
    ? <button type="button" className="ghost" disabled={Boolean(reason)} title={reason || undefined} aria-label={`Create Feature for ${entry.title}…`} onClick={() => setCreating(entry)}>Create Feature…</button>
    : null
  // Above the table (UI-STANDARDS §5, §8): the one reason line of the row buttons — why Create Feature… is disabled, the
  // item ⚙ that sets a missing Epic beside it — and a warning when the created Features cannot be read.
  const failed = read?.error && read.key === key ? read.error : ''
  const note: ReactNode = manage && (reason || failed) ? <>
    {reason && <div className="button-row record-feature-note" role="group" aria-label="Created Features">
      <WriteBlocked reason={`Create Feature: ${reason}`} />
      {!epic && !rightReason && gear('featureEpic')}
    </div>}
    {failed && <Notice tone="warning">The created Features could not be read: {failed}</Notice>}
  </> : null
  // RFE-06 with UI-40: ↻ among the table's actions on its one line (DataTable actions), no longer a line of its own.
  const tableAction: ReactNode = manage && connected && linked.length > 0
    ? <button type="button" className="ghost" aria-label="Read the created Features again" title="Read the created Features again" onClick={() => setRound((value) => value + 1)}>↻</button>
    : null
  // The panel's ⓘ: what the column Feature shows and what ↻ does.
  const info = `The column Feature shows each Feature created with Create Feature…: its ID (a link to Azure DevOps), its State and how many of its User Stories are closed, read with your PAT when the page opens; ↻ reads them again. Create Feature… is offered on open ${spec.many} without a Feature — ${spec.statuses ? `set an ended one to another status with Change… first` : 'reopen a closed one first'}.`
  const dialogs = <>
    {creating && epic && azure && config && <CreateFeatureDialog kind={kind} featureKind={featureKind} entry={creating} epicId={epic.id} store={store} name={name} setup={setup} azure={azure} stillBlocked={() => createBlocked({ rightReason, fileReason: store.blocked, isSample: azure.isSample, connected, epicId: epic.id, kind: featureKind })}
      onCreated={() => setRound((value) => value + 1)} onClose={() => setCreating(null)} />}
    {ending && <EndFromFeature kind={kind} entry={ending} store={store} name={name} manage={manage} setup={setup} state={ending.feature ? tracked(ending.feature.id).feature?.state : undefined} onClose={() => setEnding(null)} />}
  </>
  // The column once the kind is set up for Create Feature (an Epic) or holds a created Feature; else the page is as before.
  return { column: epic || linked.length ? column : null, action, note, tableAction: epic || linked.length ? tableAction : null, info: epic || linked.length ? info : '', dialogs }
}
